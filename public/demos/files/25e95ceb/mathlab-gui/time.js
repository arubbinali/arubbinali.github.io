// The timer and the stopwatch run on, whatever is on the screen. The timer itself is on the Python
// side; here it is only known when it ends.
import { call, inWindow, on } from "../shared/js/bridge.js";
import { value } from "../shared/js/dom.js";
import { Watch } from "./watch.js";

export const timer = value({ total: 300, left: 300, running: false, over: false, at: 0 });
const take = (about) => { timer.set({ ...about, at: performance.now() }); return about; };
export const tellTimer = (what, seconds) => call("timer", seconds == null ? { do: what } : { do: what, seconds }).then(take);
export const timeLeft = () => { const { left, running, at } = timer.now; return running ? Math.max(0, left - (performance.now() - at) / 1000) : left; };
on("timer", take);

// In a browser the page rings.
let sound = null, quietly = 0;
timer.on((now, was) => {
  if (inWindow || now.over === was.over) return;
  clearTimeout(quietly);
  sound ||= Object.assign(new Audio(new URL("./sound/alarm.wav", import.meta.url).href), { loop: true });
  if (now.over) { sound.currentTime = 0; sound.play().catch(() => {}); quietly = setTimeout(() => sound.pause(), 60000); } else sound.pause();
});

export const watch = new Watch();
export const watched = value(0); // another number whenever something was done with it
export const tellWatch = (what, at = performance.now()) => { watch[what](at); watched.set((n) => n + 1); };

// Looks after both a few times a second, for the places where they are only mentioned.
const ears = new Set();
export function eachMoment(ear) { ears.add(ear); ear(); return () => ears.delete(ear); }
setInterval(() => {
  if (timer.now.running && timeLeft() <= 0 && performance.now() - timer.now.at > timer.now.left * 1000 + 400) tellTimer("end");
  for (const ear of ears) ear();
}, 200);
document.addEventListener("visibilitychange", () => { if (!document.hidden) tellTimer("about"); });

const two = (n) => String(n).padStart(2, "0");
// 5:00, or 1:05:00
export function short(seconds) { const s = Math.ceil(seconds - 0.02), hours = Math.floor(s / 3600), minutes = Math.floor(s / 60) % 60; return hours ? `${hours}:${two(minutes)}:${two(s % 60)}` : `${minutes}:${two(s % 60)}`; }
export function exact(ms) { const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, part = Math.floor(ms / 10) % 100; return [`${h ? `${h}:` : ""}${two(m)}:${two(s)}`, two(part)]; }
