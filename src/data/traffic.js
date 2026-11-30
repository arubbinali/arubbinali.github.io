export const TRAFFIC_API = "https://visits.doaor.com/";

export const TRAFFIC_RANGES = [
  ["24h", "24 hours", 86400],
  ["7d", "7 days", 604800],
  ["30d", "30 days", 2592000],
  ["all", "All time", Infinity],
];

export function normalizeTraffic(data) {
  const visits = Number(data?.visits);
  const pageLoads = Number(data?.pageLoads);
  const counts = {
    visits: Number.isFinite(visits) ? visits : null,
    pageLoads: Number.isFinite(pageLoads) ? pageLoads : null,
  };
  const points = Array.isArray(data?.series)
    ? data.series
      .map((point) => ({ at: Number(point.at), visits: Number(point.visits), views: Number(point.views) }))
      .filter((point) => Number.isFinite(point.at) && Number.isFinite(point.visits) && Number.isFinite(point.views))
      .sort((a, b) => a.at - b.at)
    : [];
  const last = points.at(-1);
  if (Number.isFinite(counts.visits) && Number.isFinite(counts.pageLoads) &&
      (!last || last.visits !== counts.visits || last.views !== counts.pageLoads)) {
    points.push({ at: Math.floor(Date.now() / 1000), visits: counts.visits, views: counts.pageLoads });
  }
  return { counts, points };
}

// One cache shared by the main page (the Stats row and its peek) and the Stats
// page, so a prefetched response renders immediately and the network is asked
// for the same range once.
const cache = new Map();
const STALE_AFTER = 60000;

async function request(range, signal) {
  const response = await fetch(`${TRAFFIC_API}?range=${range}`, {
    cache: "no-store",
    credentials: "include",
    signal,
  });
  if (!response.ok) throw new Error(`Traffic request failed with ${response.status}`);
  let data = await response.json();
  if (range === "all" && (data.series?.length || 0) < 80) {
    try {
      const recentResponse = await fetch(`${TRAFFIC_API}?range=30d`, {
        cache: "no-store",
        credentials: "include",
        signal,
      });
      if (recentResponse.ok) {
        const recent = await recentResponse.json();
        const merged = new Map([...(data.series || []), ...(recent.series || [])].map((point) => [Number(point.at), point]));
        data = { ...data, series: [...merged.values()].sort((a, b) => Number(a.at) - Number(b.at)) };
      }
    } catch {
      // The all-time response remains authoritative if the supplementary request fails.
    }
  }
  return normalizeTraffic(data);
}

function remember(range, promise) {
  const entry = { at: Date.now(), promise, value: null };
  cache.set(range, entry);
  promise.then((value) => { entry.value = value; }).catch(() => {
    if (cache.get(range) === entry) cache.delete(range);
  });
  return promise;
}

// The last value that finished loading for a range, or null. Used as the
// initial state so a prefetched page paints real numbers on first render.
export function cachedTraffic(range = "all") {
  return cache.get(range)?.value ?? null;
}

export function prefetchTraffic(range = "all") {
  const hit = cache.get(range);
  if (hit && Date.now() - hit.at < STALE_AFTER) return hit.promise;
  return remember(range, request(range));
}

export function fetchTraffic(range = "30d", signal, { fresh = false } = {}) {
  const hit = cache.get(range);
  if (!fresh && hit && Date.now() - hit.at < STALE_AFTER) return hit.promise;
  return remember(range, request(range, signal));
}
