// Loads a CDN script once and shares the promise, so the heavy runtimes
// (Python, SQLite) are only fetched when a visitor actually starts a demo.
const pending = new Map();

// Fingerprints of the exact files the demos were tested with. If a CDN ever
// serves something else, the browser refuses to run it.
const INTEGRITY = {
  "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/pyodide.js": "sha384-4X7gSPzQ4pHfjTE5aBEPJAQcHu55sciq+NWO3OUOZ3zHSJhn4te9CBjUyRSr+nei",
  "https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/lib/xterm.min.js": "sha384-J4qzUjBl1FxyLsl/kQPQIOeINsmp17OHYXDOMpMxlKX53ZfYsL+aWHpgArvOuof9",
  "https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/css/xterm.min.css": "sha384-tStR1zLfWgsiXCF3IgfB3lBa8KmBe/lG287CL9WCeKgQYcp1bjb4/+mwN6oti4Co",
  "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/sql-wasm.js": "sha384-DJiKBv+LC78e5InEB+MvFIAH079ynMK/ERTtFUCpDzXhH1Bht7aVfpg3yOVsuYl9",
};

export function loadScript(src) {
  if (!pending.has(src)) {
    pending.set(src, new Promise((resolve, reject) => {
      const node = document.createElement("script");
      node.src = src;
      node.async = true;
      node.crossOrigin = "anonymous";
      if (INTEGRITY[src]) node.integrity = INTEGRITY[src];
      node.onload = () => resolve();
      node.onerror = () => {
        pending.delete(src);
        node.remove();
        reject(new Error("The demo runtime could not be downloaded. Check your connection and try again."));
      };
      document.head.appendChild(node);
    }));
  }
  return pending.get(src);
}

export function loadStyle(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const node = document.createElement("link");
  node.rel = "stylesheet";
  node.crossOrigin = "anonymous";
  if (INTEGRITY[href]) node.integrity = INTEGRITY[href];
  node.href = href;
  document.head.appendChild(node);
}
