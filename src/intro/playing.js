import { isInner } from "../data/pages.mjs";

// Once per visit, whoever comes straight to one of the pages is led in by the word doaor. The main
// page has a beginning of its own. While the word is there, the page waits behind it: everything
// that comes in by itself does so once the word has gone.
// Without a window (scripts/render-pages.cjs) there is nothing to be led into.
const KEY = "doaor-intro-seen", html = typeof document === "undefined" ? null : document.documentElement, waiting = new Set();

function firstTime() {
  if (!html || !isInner(window.location.pathname)) return false;
  try {
    if (window.sessionStorage.getItem(KEY) === "true") return false;
    window.sessionStorage.setItem(KEY, "true");
    return true;
  } catch { return false; } // without a memory it would come every time
}

let plays = firstTime();
html?.classList.toggle("has-intro", plays);
export const introPlays = () => plays;

// Runs as soon as the page may come in: at once, if there is nothing to wait for. Returns how to
// call it off.
export function afterIntro(run) {
  if (!plays) { run(); return () => {}; }
  waiting.add(run);
  return () => waiting.delete(run);
}

export function letPageIn() {
  if (!plays) return;
  plays = false;
  html.classList.replace("has-intro", "after-intro");
  window.setTimeout(() => html.classList.remove("after-intro"), 2600);
  for (const run of waiting) run();
  waiting.clear();
}
