import { prefetchTraffic } from "./data/traffic";
import { lockOf } from "./data/locks.mjs";
import { isOpen } from "./locks/locks";
import { whenIdle } from "./idle";

// Lazy routes in App.js. Prefetching the module here means the Suspense
// boundary usually resolves in the same frame as the navigation.
const CHUNKS = {
  "/main": () => import("./pages/main"),
  "/light": () => import("./pages/light"),
  "/software": () => import("./pages/software"),
  "/stats": () => import("./pages/stats"),
  "/trl": () => import("./pages/trl"),
};

const started = new Set();

// `anyway`: the password was right, so a locked page may be fetched a moment before it opens.
export function prefetchRoute(pathname, anyway = false) {
  if (!pathname || typeof pathname !== "string") return;
  const key = pathname.replace(/[?#].*$/, "").replace(/^(\/light)\/.*/, "$1").replace(/\/+$/, "") || "/";
  const load = CHUNKS[key];
  if (!load || started.has(key) || (!anyway && lockOf(key) && !isOpen())) return;
  started.add(key);
  load().catch(() => started.delete(key));
}

export function prefetchRoutes() {
  Object.keys(CHUNKS).forEach((path) => prefetchRoute(path));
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

  const stop = whenIdle(() => {
    prefetchRoutes();
    prefetchTraffic("all");
  });

  return () => {
    document.removeEventListener("pointerover", onLink);
    document.removeEventListener("focusin", onLink);
    stop();
  };
}
