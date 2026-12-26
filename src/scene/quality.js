// How much the device can do. That is found out by trying, not by asking its name: the scene is
// drawn a few times before anyone sees it, and timed. After that the pace is watched all the
// time, and the scene asks for less when pictures keep coming late.
//
// The picture always has as many points as the screen. What is given up first is grains, and
// only the weakest devices get fewer points.
import { track } from "./timeline.js";

// The share of a picture's time the spiral may need, the heaviest part but for the flash. The rest is for the
// page itself, for everything else on the computer, and for the day it gets warm.
const ROOM = 0.5;

// From a weak phone to a strong PC. `count` is the grains, `pixels` how many points are drawn at
// most, in millions.
export const RUNGS = [
  { name: "lowest", count: 65536, pixels: 0.9 },
  { name: "lower", count: 98304, pixels: 2 },
  { name: "low", count: 131072, pixels: 3.2 },
  { name: "fair", count: 163840, pixels: 9 },
  { name: "medium", count: 229376, pixels: 9 },
  { name: "good", count: 294912, pixels: 9 },
  { name: "high", count: 393216, pixels: 9 },
  { name: "higher", count: 524288, pixels: 9 },
  { name: "very high", count: 720896, pixels: 12 },
  { name: "ultra", count: 1048576, pixels: 15 },
];
const FINE = 6; // from here on, more pictures are worth more than more grains

// Where to start, and what never to go beyond.
export async function limitsHere() {
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const phone = touch && Math.min(window.screen.width, window.screen.height) < 900;
  const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
  if (!adapter && !document.createElement("canvas").getContext("webgl2")) throw new Error("There is nothing to draw with");
  // Today's phones can do as much as a laptop. Older ones are found out by the timing.
  if (phone) return adapter ? { phone, start: 4, top: 6 } : { phone, start: 2, top: 4 };
  if (!adapter) return { phone, start: 3, top: 5 }; // WebGL 2
  return { phone, start: 7, top: touch ? 7 : RUNGS.length - 1 };
}

// Drawn points per CSS pixel. More than three nobody sees, and a coarse screen gets half as many
// more than it has, for finer edges.
export function ratioFor(rung, width, height, screen = window.devicePixelRatio || 1) {
  const finest = rung.count > 300000 ? Math.max(1.5, screen) : screen;
  return Math.max(0.5, Math.min(finest, 3, Math.sqrt((rung.pixels * 1e6) / (width * height))));
}

// Work per picture. Measured on a laptop, in milliseconds there, but only the shares count.
const work = (rung, width, height) => {
  const grains = rung.count / 262144, pixels = (width * height * ratioFor(rung, width, height) ** 2) / 1e6;
  return 0.2 + 1.25 * grains + 0.27 * pixels;
};
// How heavy each part of the scroll is, compared with the spiral. The flash needs much more, but only
// for a moment, and there is room for that.
const weight = track([0, 1.06], [0.5, 1], [0.9, 1], [1.3, 1.12], [1.4, 1.6], [1.7, 1.55], [1.78, 0.85], [1.86, 1.25], [2.6, 1.2], [2.75, 0.8], [2.9, 0.8]);

// How many steps of the screen a picture stays when there is no hurry: 60 a second, or a little more.
const evenSteps = (interval) => Math.max(1, Math.ceil(9.5 / interval - 0.01));

// Draws a heavy moment, and answers with the rung to begin on, the highest one worth trying
// later, and how many steps of the screen each picture stays. `interval` is how long one step is.
export async function tryOut(scene, { start, top, phone }, interval, use) {
  const { width, height } = scene;
  let from = start, ms = 0;
  const measure = async (i) => { from = i; use(RUNGS[i]); ms = await scene.cost(0.9); };
  const guess = (i) => (ms * work(RUNGS[i], width, height)) / work(RUNGS[from], width, height);
  const best = (budget) => { let i = top; while (i > 0 && guess(i) > budget) i -= 1; return i; };
  // A picture on every step of the screen, if it can still be a fine one. On a phone that would
  // only make it warm.
  const even = evenSteps(interval);
  const choose = () => {
    let steps = phone ? even : 1;
    while (steps < even && best(interval * steps * ROOM) < Math.min(top, FINE)) steps += 1;
    return { steps, rung: best(interval * steps * ROOM) };
  };
  await measure(start);
  let { steps, rung } = choose();
  if (Math.abs(rung - start) > 1) { await measure(rung); const again = choose(); steps = Math.max(steps, again.steps); rung = Math.min(rung, again.rung); }
  return { rung, top, steps, even, quick: !phone, ms: guess(rung) };
}

// Watches how the pictures arrive. frame() answers with another rung when it is time for one.
//
// How long the graphics card works on a picture says little: with time to spare it slows its
// clock down until it is just quick enough. So what counts against a rung are late pictures.
export class Pace {
  constructor({ rung, top, steps, even, quick }) {
    this.rung = this.home = rung; this.top = top;
    this.steps = steps; this.even = even; // how many steps of the screen a picture stays, and at rest
    this.quick = quick; // may it be fewer than that?
    this.size = [1440, 900];
    this.hold = RUNGS.map(() => 5); // seconds before it tries a rung again that was too much
    this.wait = RUNGS.map(() => 0); // and how many of them are left
    this.walk = 0; // and the same for a picture on every step
    this.tired = 30;
    this.settle();
  }

  // Another rung: what was seen until now says little about it.
  settle() { this.calm = this.rough = this.limp = 0; this.takes = []; this.count(12); }

  count(skip = 0) { this.skip = skip; this.seen = this.late = this.missed = this.time = 0; }

  move(by) {
    // Each rung remembers for itself how often it was too much. So when something else kept the
    // computer busy for a while, the way back up is short.
    if (by < 0) { this.wait[this.rung] = this.hold[this.rung]; this.hold[this.rung] = Math.min(160, this.hold[this.rung] * 2); }
    this.rung += by;
    this.settle();
    return RUNGS[this.rung];
  }

  // How long the graphics card needed for a picture at p, told now and then.
  took(ms, p) { this.takes = [...this.takes.slice(-11), ms / weight(p)]; }

  // What the heaviest picture of the scroll takes on some rung at most, going by the middle one
  // of those.
  heaviest(rung) {
    if (this.takes.length < 6) return Infinity;
    const usual = [...this.takes].sort((a, b) => a - b)[this.takes.length >> 1];
    return (usual * work(RUNGS[rung], ...this.size)) / work(RUNGS[this.rung], ...this.size);
  }

  // `gap` is how long ago the last picture was, `goal` how long that should be.
  frame(gap, goal) {
    if (gap > 400) { this.count(12); return null; } // the tab was away
    if (this.skip > 0) { this.skip -= 1; return null; }
    this.seen += 1;
    this.time += gap / 1000;
    if (gap > Math.max(goal * 1.45, 20.5)) this.late += 1;
    if (gap > goal * 1.45) this.missed += 1;
    if (this.time < 0.6 || this.seen < 12) return null;
    const share = this.late / this.seen, uneven = this.missed / this.seen, slow = this.time / this.seen > 0.034, { time } = this;
    this.count();
    this.wait = this.wait.map((left) => left - time);
    this.walk -= time;
    if (share > 0.25) {
      // Once can be the page itself, or something else on the computer. Twice in a row is not.
      this.calm = 0;
      this.rough += 1;
      return this.rung === 0 || (this.rough < 2 && !slow) ? null : this.move(-1);
    }
    this.rough = 0;
    this.calm = share < 0.05 ? this.calm + time : 0;
    // A picture on every step only looks better if nearly all of them make it. If not, an even
    // pace does.
    this.limp = this.steps < this.even && uneven > 0.22 ? this.limp + 1 : 0;
    if (this.limp > 1) { this.steps = this.even; this.walk = this.tired; this.tired = Math.min(600, this.tired * 2); this.limp = 0; this.count(6); return null; }
    if (this.quick && this.steps > 1 && this.walk <= 0 && this.calm > 2.5) { this.steps = 1; this.count(6); return null; }
    if (this.rung >= this.top || this.wait[this.rung + 1] > 0 || this.calm < 1.5) return null;
    // Back to where it began, or beyond, if there is time for it: soon if there is plenty.
    const next = this.heaviest(this.rung + 1) / (goal * ROOM);
    return this.rung < this.home || (this.calm > 8 && next < 1) || (this.calm > 2.5 && next < 0.6) ? this.move(1) : null;
  }
}
