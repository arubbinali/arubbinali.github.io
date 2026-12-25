// Light or dark, for the whole site. Dark is what the pages are made for, and whoever prefers
// light finds it light again next time. ink.js draws how one becomes the other: the page keeps
// its colours until the ink has covered all of it, and changes them underneath.
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { whenIdle } from "../idle";
import { Ink } from "./ink";
import "./theme.css";

const KEPT = "doaor-light";
const root = document.documentElement;
const quiet = window.matchMedia("(prefers-reduced-motion: reduce)");
const read = () => { try { return localStorage.getItem(KEPT) === "1"; } catch { return false; } };

let light = read(); // how the page looks
let wish = light; // what was asked for last
const looks = new Set(), wishes = new Set();
const tell = (all) => all.forEach((fn) => fn());

const paint = () => {
  root.dataset.ground = light ? "paper" : "dark";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#f1f1f1" : "#000000");
};
const ask = () => { root.dataset.wish = wish ? "paper" : "dark"; };
const develop = () => { root.dataset.print = light ? "paper" : "dark"; }; // the pictures on the page
paint(); ask(); develop();

export const isLight = () => light;
export const isTurning = () => "inked" in root.dataset; // there is ink on the page
// Calls back when the page has to change its colours. It is covered with ink at that moment, so
// all of it has to be done right there.
export function onLight(fn) { looks.add(fn); return () => looks.delete(fn); }
const onWish = (fn) => { wishes.add(fn); return () => wishes.delete(fn); };
export const useLight = () => useSyncExternalStore(onLight, isLight);
export const useWish = () => useSyncExternalStore(onWish, () => wish);

// Now the page takes its new colours itself, everything at once and without any fading.
function settle(cover) {
  if (light !== wish) {
    light = wish;
    root.dataset.settling = "";
    paint();
    flushSync(() => tell(looks));
    root.getBoundingClientRect(); // so that nothing fades from what it was
  }
  cover.remove();
  window.requestAnimationFrame(() => {
    delete root.dataset.settling;
    window.requestAnimationFrame(() => { develop(); if (!running) delete root.dataset.inked; }); // and the colours come back
  });
}

// The canvas of the ink, over everything. It is only part of the page while there is something
// on it.
let ink = null, sheet = null, dry = false, running = false, fading = null;
const fit = () => {
  const { innerWidth: width, innerHeight: height } = window;
  ink.size(width, height, Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(6e6 / (width * height))));
};
function lay() {
  if (ink?.lost) ink = null; else if (ink || dry) return;
  try {
    sheet = document.createElement("canvas");
    sheet.className = "ink";
    sheet.setAttribute("aria-hidden", "true");
    ink = new Ink(sheet);
    if (process.env.NODE_ENV !== "production") window.doaorInk = ink; // for measuring
    fit();
  } catch (error) { ink = null; dry = true; if (process.env.NODE_ENV !== "production") console.warn(error); }
}
// The next drops, before they are needed.
const refill = () => whenIdle(() => {
  if (quiet.matches || running) return;
  lay();
  if (!ink) return;
  try {
    fit();
    ink.prepare();
    const more = () => { if (ink?.falling && ink.throwSome(1.2e6)) window.requestAnimationFrame(more); };
    window.requestAnimationFrame(more);
  } catch { ink = null; dry = true; }
}, 700);

function run() {
  if (running) return;
  running = true;
  let last = performance.now();
  const next = (now) => {
    if (ink.lost) { ink = null; running = false; settle(sheet); refill(); return; }
    const full = ink.step(Math.min(0.04, Math.max(0, now - last) / 1000));
    last = now;
    if (!full) { window.requestAnimationFrame(next); return; }
    running = false;
    settle(sheet);
    ink.clear();
    refill();
  };
  window.requestAnimationFrame(next);
}

// Without ink, or for whoever asked for less motion, one simply fades into the other.
function fade() {
  if (fading) { fading.off(); fading = null; return; }
  const cover = document.createElement("i");
  cover.className = "ink ink-plain";
  document.body.append(cover);
  cover.getBoundingClientRect();
  cover.style.opacity = "1";
  const long = quiet.matches ? 260 : 700;
  cover.style.transitionDuration = `${long}ms`;
  const later = window.setTimeout(() => { fading = null; settle(cover); }, long + 40);
  fading = { off() { window.clearTimeout(later); cover.style.opacity = "0"; window.setTimeout(() => { cover.remove(); delete root.dataset.inked; }, long); } };
}

export function turnLight() {
  wish = !wish;
  ask();
  try { localStorage.setItem(KEPT, wish ? "1" : "0"); } catch { /* Storage may be disabled. */ }
  root.dataset.inked = ""; // the one colour of the page is washed out while it is wet
  tell(wishes);
  if (!quiet.matches) lay();
  if (quiet.matches || !ink) { fade(); return; }
  try {
    if (!running) fit();
    if (!running) ink.wash = light ? 1 : 0.42;
    ink.start();
    ink.step(0);
  } catch { ink = null; dry = true; fade(); return; }
  document.body.append(sheet);
  run();
}

// Once per page load, when the page itself is done.
let begun = false;
export function prepareInk() {
  if (begun) return;
  begun = true;
  let wait = 0;
  refill();
  window.addEventListener("resize", () => { window.clearTimeout(wait); wait = window.setTimeout(refill, 400); });
  // Another tab of the site.
  window.addEventListener("storage", (event) => { if (event.key === KEPT && read() !== wish) turnLight(); });
}
