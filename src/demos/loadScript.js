// Loads a CDN script once and shares the promise, so the heavy runtimes
// (Python, SQLite) are only fetched when a visitor actually starts a demo.
const pending = new Map();

export function loadScript(src) {
  if (!pending.has(src)) {
    pending.set(src, new Promise((resolve, reject) => {
      const node = document.createElement("script");
      node.src = src;
      node.async = true;
      node.crossOrigin = "anonymous";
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
  node.href = href;
  document.head.appendChild(node);
}
