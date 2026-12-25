import { isInner } from "../data/pages.mjs";

// Once per visit, whoever comes straight to one of the pages is led in by the word doaor. While it
// is there, the page waits behind it: everything that comes in by itself does so once the word has
// gone. On the main page the word is part of the page (WordOfDust), and only the first time does
// the rest wait for it.
// Without a window (scripts/render-pages.cjs) there is nothing to be led into.
const KEY = "doaor-intro-seen", html = typeof document === "undefined" ? null : document.documentElement, waiting = new Set();

function begins() {
  if (!html) return "";
  try {
    if (window.sessionStorage.getItem(KEY) === "true") return "";
    window.sessionStorage.setItem(KEY, "true");
    return isInner(window.location.pathname) ? "page" : "home";
  } catch { return ""; } // without a memory it would come every time
}

let plays = begins();
html?.classList.toggle("has-intro", plays === "page");
export const introPlays = () => plays === "page";
export const homeWaits = () => plays === "home";
export function homeIsIn() { if (homeWaits()) plays = ""; }

// Runs as soon as the page may come in: at once, if there is nothing to wait for. Returns how to
// call it off.
export function afterIntro(run) {
  if (!introPlays()) { run(); return () => {}; }
  waiting.add(run);
  return () => waiting.delete(run);
}

export function letPageIn() {
  if (!introPlays()) return;
  plays = "";
  html.classList.replace("has-intro", "after-intro");
  window.setTimeout(() => html.classList.remove("after-intro"), 2600);
  for (const run of waiting) run();
  waiting.clear();
}
