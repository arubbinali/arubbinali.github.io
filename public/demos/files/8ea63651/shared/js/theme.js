// Light or dark. Dark is what the apps are made for, and whoever prefers light finds it light again
// the next time. ink.js draws how one becomes the other: the page keeps its colours until the ink
// has covered all of it, and changes them underneath.
import { onSite, tell } from "./bridge.js";
import { h, svg, value } from "./dom.js";
import { Ink } from "./ink.js";
import { quiet } from "./motion.js";

const root = document.documentElement;
export const light = value(root.dataset.ground === "paper"); // how the page looks
export const wish = value(light.now); // what was asked for last
export const wet = value(false); // there is ink on the page
export const around = value(false); // the page around this one is light, and turns this one into its negative

const paint = () => { root.dataset.ground = light.now ? "paper" : "dark"; };
const ask = () => { root.dataset.wish = wish.now ? "paper" : "dark"; };
paint(); ask();

// On a page of doaor.com the site itself decides. It turns all of itself into its negative, this app
// with it, so the app stays dark there and only the one colour has to fit. Alone on the screen it is
// not part of that any more, and light in its own right.
const inside = "inside" in root.dataset;
if (inside) {
  const outer = window.parent.document, page = outer.documentElement;
  const look = () => {
    const paper = page.dataset.ground === "paper", alone = Boolean(outer.fullscreenElement);
    root.toggleAttribute("data-inked", "inked" in page.dataset); root.toggleAttribute("data-settling", "settling" in page.dataset);
    root.dataset.around = paper && !alone ? "paper" : "dark";
    wet.set("inked" in page.dataset); around.set(paper && !alone);
    if (light.now === (paper && alone)) return;
    light.set(paper && alone); wish.set(light.now); paint(); ask();
  };
  new MutationObserver(look).observe(page, { attributeFilter: ["data-ground", "data-inked", "data-settling"] });
  outer.addEventListener("fullscreenchange", look);
  look();
}

// Now the page takes its new colours itself, everything at once and without any fading.
function settle(cover) {
  if (light.now !== wish.now) {
    root.dataset.settling = "";
    root.dataset.ground = wish.now ? "paper" : "dark";
    light.set(wish.now);
    root.getBoundingClientRect(); // so that nothing fades from what it was
    tell("shell.theme", { light: light.now });
  }
  cover.remove();
  requestAnimationFrame(() => {
    delete root.dataset.settling;
    requestAnimationFrame(() => { if (!running) { delete root.dataset.inked; wet.set(false); } }); // and the one colour comes back
  });
}

// The canvas of the ink, over everything. It is only part of the page while there is something on it.
let ink = null, sheet = null, dry = false, running = false, fading = null;
const fit = () => ink.size(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 3, Math.sqrt(6e6 / (innerWidth * innerHeight))));
function lay() {
  if (ink?.lost) ink = null; else if (ink || dry) return;
  try {
    sheet = h("canvas.ink", { "aria-hidden": "true" });
    ink = new Ink(sheet);
    fit();
  } catch { ink = null; dry = true; }
}
// The next drops, before they are needed.
const refill = () => requestIdleCallback(() => {
  if (quiet() || running) return;
  lay();
  if (!ink) return;
  try {
    fit();
    ink.prepare();
    const more = () => { if (ink?.falling && ink.throwSome(1.2e6)) requestAnimationFrame(more); };
    requestAnimationFrame(more);
  } catch { ink = null; dry = true; }
}, { timeout: 2500 });

function run() {
  if (running) return;
  running = true;
  let last = performance.now();
  const next = (now) => {
    if (ink.lost) { ink = null; running = false; settle(sheet); refill(); return; }
    const full = ink.step(Math.min(0.04, Math.max(0, now - last) / 1000));
    last = now;
    if (!full) { requestAnimationFrame(next); return; }
    running = false;
    settle(sheet);
    ink.clear();
    refill();
  };
  requestAnimationFrame(next);
}

// Without ink, or for whoever asked Windows for less motion, one simply fades into the other.
function fade() {
  if (fading) { fading(); fading = null; return; }
  const cover = h("i.ink.ink-plain");
  document.body.append(cover);
  cover.getBoundingClientRect();
  cover.style.opacity = "1";
  const long = quiet() ? 260 : 700;
  cover.style.transitionDuration = `${long}ms`;
  const timer = setTimeout(() => { fading = null; settle(cover); }, long + 40);
  fading = () => { clearTimeout(timer); cover.style.opacity = "0"; setTimeout(() => { cover.remove(); delete root.dataset.inked; wet.set(false); }, long); };
}

export function turnLight() {
  wish.set(!wish.now);
  ask();
  if (onSite) try { localStorage.setItem("doaor-light", wish.now ? "1" : "0"); } catch { /* closed */ }
  root.dataset.inked = ""; // the one colour of the page is washed out while it is wet
  wet.set(true);
  if (!quiet()) lay();
  if (quiet() || !ink) { fade(); return; }
  try {
    if (!running) { fit(); ink.wash = light.now ? 1 : 0.42; }
    ink.start();
    ink.step(0);
  } catch { ink = null; dry = true; fade(); return; }
  document.body.append(sheet);
  run();
}
export const prepareInk = () => inside || setTimeout(refill, 2600);
let resize = 0;
if (!inside) addEventListener("resize", () => { clearTimeout(resize); resize = setTimeout(refill, 700); });

// The moon becomes a sun: its shadow slides off, and the rays come out.
export function themeToggle() {
  const node = h("button.theme-toggle", { type: "button", onClick: turnLight },
    svg("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-linecap": "round", "stroke-width": "1.7", "aria-hidden": "true" },
      svg("mask", { id: "moon" }, svg("rect", { width: 24, height: 24, fill: "#fff", stroke: "none" }), svg("circle.theme-toggle-shadow", { cx: 17, cy: 7.5, r: 7.2, fill: "#000", stroke: "none" })),
      svg("circle.theme-toggle-disc", { cx: 12, cy: 12, r: 8, fill: "currentColor", stroke: "none", mask: "url(#moon)" }),
      svg("g.theme-toggle-rays", null, ...[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => svg("path", { d: "M12 1.6v2.5", transform: `rotate(${turn} 12 12)` })))));
  wish.follow((is) => { const label = is ? "Switch to dark mode" : "Switch to light mode"; node.setAttribute("aria-label", label); node.dataset.tip = label; });
  return node;
}
