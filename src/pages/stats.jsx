import React, { useEffect, useRef, useState } from "react";
import { FiRefreshCw } from "react-icons/fi";
import { PageFoot, PageHead, useRise } from "../components/Page";
import TrafficChart, { AnimatedNumber } from "../components/TrafficChart";
import { cachedTraffic, fetchTraffic, normalizeTraffic, TRAFFIC_RANGES } from "../data/traffic";
import "./stats.css";

const RANGES = TRAFFIC_RANGES;
const FORMS = [["area", "Area"], ["line", "Line"], ["bars", "Intervals"]];

// One of a few, as words with a line under the one that is chosen.
function Choice({ label, of, value, onChange }) {
  return <div className="choice" role="group" aria-label={label}>{of.map(([key, name]) => <button type="button" key={key} aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>)}</div>;
}

export default function Stats() {
  const [range, setRange] = useState("all");
  // A prefetched response paints real numbers on the first render.
  const [counts, setCounts] = useState(() => cachedTraffic("all")?.counts ?? { visits: null, pageLoads: null });
  const [points, setPoints] = useState(() => cachedTraffic("all")?.points ?? []);
  const [loading, setLoading] = useState(() => !cachedTraffic("all"));
  const [mode, setMode] = useState("area");
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState(false);
  const [updated, setUpdated] = useState(null);
  const [displayRange, setDisplayRange] = useState('all');
  const hasData = useRef(false);

  useEffect(() => { document.title = "Stats | doaor"; }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    fetchTraffic(range, controller.signal, { fresh: refresh > 0 })
      .then((normalized) => {
        if (controller.signal.aborted) return;
        setCounts(normalized.counts);
        setPoints(normalized.points);
        setDisplayRange(range);
        hasData.current = true;
        setUpdated(new Date());
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError(true);
        let cached = null;
        try {
          const stored = JSON.parse(sessionStorage.getItem("doaor-counter-preview"));
          if (Number.isSafeInteger(stored?.visits) && Number.isSafeInteger(stored?.pageLoads)) cached = stored;
        } catch { /* No cached live total is available. */ }
        if (cached && !hasData.current) setCounts(normalizeTraffic(cached).counts);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [range, refresh]);

  const page = useRef(null);
  useRise(page);
  const period = RANGES.find(([key]) => key === displayRange)?.[1];
  const added = points.length > 1 ? Math.max(0, points.at(-1).views - points[0].views) : null;
  const number = (value, prefix) => (value == null && !loading ? "–" : <AnimatedNumber value={value} prefix={prefix} />);
  const chart = { points, mode, range: displayRange, loading, transitionKey: updated?.getTime() };
  return <main className="page stats" id="top" ref={page}>
    <PageHead title="Stats">A quiet look at who passed through. The small signals of a living space, exactly as they were counted.</PageHead>
    <dl className="stats-numbers">
      <div><dt>Views</dt><dd>{number(counts.pageLoads)}</dd><dd>Every page load, including returns.</dd></div>
      <div><dt>Visits</dt><dd>{number(counts.visits)}</dd><dd>One visit per browser session.</dd></div>
      <div><dt>{displayRange === "all" ? "Views on record" : `Last ${period}`}</dt><dd>{number(added, "+")}</dd><dd>Between the first and the last record.</dd></div>
      <div><dt>Records</dt><dd>{number(points.length || null)}</dd><dd>{error ? "Not connected right now." : updated ? `Updated ${updated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Connecting"}</dd></div>
    </dl>
    <div className="stats-tools" data-rise="">
      <Choice label="Traffic period" of={RANGES} value={range} onChange={setRange} />
      <Choice label="Graph representation" of={FORMS} value={mode} onChange={setMode} />
      <button type="button" className="pill" disabled={loading} aria-busy={loading} onClick={() => setRefresh((value) => value + 1)}><FiRefreshCw aria-hidden="true" />Refresh</button>
    </div>
    {error && <p className="stats-error" role="status">Could not update this period. {hasData.current ? `Showing the last available ${period.toLowerCase()} history.` : "Any totals shown are the last available values."} Try Refresh to reconnect.</p>}
    <div className="stats-charts">
      <section data-rise=""><TrafficChart label="Views" value={counts.pageLoads} metric="views" {...chart} /></section>
      <section data-rise="" style={{ "--i": 1 }}><TrafficChart label="Visits" value={counts.visits} metric="visits" {...chart} /></section>
    </div>
    <PageFoot />
  </main>;
}
