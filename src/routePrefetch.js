import { prefetchTraffic } from "./data/traffic";
import { lockedSection } from "./data/comingSoon.mjs";

// Lazy routes in App.js. Prefetching the module here means the Suspense
// boundary usually resolves in the same frame as the navigation.
const CHUNKS = {
  "/software": () => import("./pages/software"),
  "/stats": () => import("./pages/stats"),
  "/trl": () => import("./pages/trl"),
};

const started = new Set();

export function prefetchRoute(pathname) {
  if (!pathname || typeof pathname !== "string") return;
  const key = pathname.replace(/\/+$/, "") || "/";
  const load = CHUNKS[key];
  if (!load || started.has(key) || lockedSection(key)) return;
  started.add(key);
  load().catch(() => started.delete(key));
}

export function prefetchRoutes() {
  Object.keys(CHUNKS).forEach(prefetchRoute);
}

// Chunks and traffic data for hovered/focused links, then everything on idle.
export function installRoutePrefetch() {
  const onLink = (event) => {
    const anchor = event.target?.closest?.("a[href]");
    if (!anchor) return;
    try {
      const url = new URL(anchor.href, window.location.href);
      if (url.origin === window.location.origin) prefetchRoute(url.pathname);
    } catch {
      // Ignore URLs that cannot be parsed.
    }
  };
  document.addEventListener("pointerover", onLink, { passive: true });
  document.addEventListener("focusin", onLink);

  const idle = () => {
    prefetchRoutes();
    prefetchTraffic("all");
  };
  let idleHandle = 0;
  let timer = 0;
  if (typeof window.requestIdleCallback === "function") {
    idleHandle = window.requestIdleCallback(idle, { timeout: 2200 });
  } else {
    timer = window.setTimeout(idle, 1200);
  }

  return () => {
    document.removeEventListener("pointerover", onLink);
    document.removeEventListener("focusin", onLink);
    if (idleHandle && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleHandle);
    window.clearTimeout(timer);
  };
}
