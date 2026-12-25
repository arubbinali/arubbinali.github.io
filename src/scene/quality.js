// How much the device can do. That is found out by trying, not by asking its name: the
// scene is drawn a few times before anyone sees it, and timed. After that the pace is
// watched all the time, and the scene asks for less as soon as pictures come late.
import { track } from "./timeline.js";

// The share of a picture's time the heaviest part of the scroll may need: for a start, to
// climb, to climb after a while without any trouble, and before it is too much. The browser
// has its own work to do on the same graphics card, and laptops get slower as they warm up.
// Measured: up to 0.77 hardly a picture comes late, and from 0.82 on every third one does.
const START = 0.65, UP = 0.68, TRY = 0.74, DOWN = 0.79;

// From a weak phone to a strong PC. `count` is the particles, `trace` the size of the traced
// picture (hole, galaxy) against the rest, `pixels` how many are drawn, in millions.
export const RUNGS = [
  { name: "lowest", count: 65536, trace: 0.5, pixels: 0.4 },
  { name: "lower", count: 98304, trace: 0.55, pixels: 0.6 },
  { name: "low", count: 131072, trace: 0.6, pixels: 0.85 },
  { name: "fair", count: 196608, trace: 0.68, pixels: 1.15 },
  { name: "medium", count: 262144, trace: 0.75, pixels: 1.5 },
  { name: "good", count: 393216, trace: 0.8, pixels: 2 },
  { name: "high", count: 524288, trace: 0.85, pixels: 2.7 },
  { name: "higher", count: 786432, trace: 0.95, pixels: 3.6 },
  { name: "ultra", count: 1048576, trace: 1, pixels: 5 },
];

// Where to start, and what never to go beyond.
export async function limitsHere() {
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const phone = touch && Math.min(window.screen.width, window.screen.height) < 900;
  const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
  if (!adapter && !document.createElement("canvas").getContext("webgl2")) throw new Error("There is nothing to draw with");
  if (phone) return { phone, start: 1, top: 2 };
  if (!adapter) return { phone, start: 2, top: 4 }; // WebGL 2
  return { phone, start: 4, top: touch ? 5 : RUNGS.length - 1 };
}

// Drawn pixels per CSS pixel. A strong PC may draw more than the screen shows, for finer edges.
export function ratioFor(rung, width, height, screen = window.devicePixelRatio || 1) {
  const finest = rung.pixels > 2.5 ? Math.max(1.5, screen) : screen;
  return Math.max(0.5, Math.min(finest, 2, Math.sqrt((rung.pixels * 1e6) / (width * height))));
}

// Work per picture, compared with the medium rung on a full budget of pixels. Measured.
const work = (rung, width, height) => {
  const grains = rung.count / 262144, pixels = (width * height * ratioFor(rung, width, height) ** 2) / 1.5e6;
  return 0.08 + 0.26 * grains + 0.08 * grains * pixels + 0.24 * pixels + 0.34 * pixels * (rung.trace / 0.75) ** 2;
};

// How heavy each part of the scene is, compared with the heaviest. Measured too.
const weight = track([0, 0.56], [0.6, 0.53], [0.9, 0.6], [1.2, 0.81], [1.5, 0.96], [2, 0.94], [2.5, 0.88], [3.1, 0.89], [3.8, 1], [4.1, 0.83], [4.5, 0.59], [4.69, 0.95], [4.78, 0.7], [4.95, 0.46], [5.15, 0.66]);

// Draws two heavy moments, and answers with the rung to begin on, the highest one worth
// trying later, and how long the heaviest picture takes there. `goal` is the time there is.
export async function tryOut(scene, { start, top }, goal, use) {
  const { width, height } = scene;
  let from = start, ms = 0;
  const measure = async (i) => {
    from = i;
    use(RUNGS[i]);
    ms = (await scene.cost(2.5)) / weight(2.5);
    if (ms < 200) ms = Math.max(ms, (await scene.cost(3.8)) / weight(3.8));
  };
  const guess = (i) => (ms * work(RUNGS[i], width, height)) / work(RUNGS[from], width, height);
  const best = (budget) => { let i = top; while (i > 0 && guess(i) > budget) i -= 1; return i; };
  await measure(start);
  let rung = best(goal * START);
  if (Math.abs(rung - start) > 1) { await measure(rung); rung = Math.min(rung, best(goal * START)); }
  use(RUNGS[rung]);
  return { rung, top, ms: guess(rung) };
}

// Watches how the pictures arrive. frame() answers with another rung when it is time for one.
export class Pace {
  constructor(rung, top) {
    this.rung = rung; this.top = top;
    this.size = [1440, 900];
    this.wait = 0; // seconds before it tries a higher rung again
    this.penalty = 20; // how long that is after the next time it has to go down
    this.settle();
  }

  // Another rung: what was seen until now says little about it.
  settle() { this.calm = this.rough = 0; this.takes = []; this.busy = null; this.count(12); }

  count(skip = 0) { this.skip = skip; this.seen = this.late = this.time = 0; }

  move(by) {
    this.rung += by;
    if (by < 0) { this.wait = this.penalty; this.penalty = Math.min(600, this.penalty * 3); }
    this.settle();
    return RUNGS[this.rung];
  }

  // How long the graphics card needed for a picture at p, told now and then.
  took(ms, p) {
    this.busy = this.busy === null ? ms : this.busy + (ms - this.busy) * 0.5;
    this.takes = [...this.takes.slice(-11), ms / weight(p)];
  }

  // What the heaviest picture of the scroll takes on some rung, going by the middle one of those.
  heaviest(rung) {
    if (this.takes.length < 6) return null;
    const usual = [...this.takes].sort((a, b) => a - b)[this.takes.length >> 1];
    return (usual * work(RUNGS[rung], ...this.size)) / work(RUNGS[this.rung], ...this.size);
  }

  frame(gap, goal) {
    if (gap > 400) { this.count(12); return null; } // the tab was away
    if (this.skip > 0) { this.skip -= 1; return null; }
    this.seen += 1;
    this.time += gap / 1000;
    if (gap > Math.max(goal * 1.45, 20.5)) this.late += 1;
    if (this.seen < 40) return null;
    const share = this.late / this.seen, { time } = this;
    this.count();
    this.wait -= time;
    if (share > 0.25) {
      this.calm = 0;
      this.rough += 1;
      // Late, although the graphics card has time left? Then the page itself is busy, and a
      // simpler picture would not help. Unless it goes on like that.
      const spare = this.busy !== null && this.busy < goal * 0.55;
      return this.rung === 0 || (spare && this.rough < 4) ? null : this.move(-1);
    }
    this.rough = 0;
    // When the heaviest part of the scroll has become too much, it is better to step down now
    // than there. (A card with little to do slows itself down as well, so this only counts for
    // one that is busy.)
    if (this.rung > 0 && this.busy > goal * 0.45 && this.heaviest(this.rung) > goal * DOWN) return this.move(-1);
    this.calm = share < 0.05 ? this.calm + time : 0;
    if (this.rung >= this.top || this.wait > 0 || this.calm < 1.5) return null;
    const next = this.heaviest(this.rung + 1), patient = this.calm > 8;
    if (next === null ? !patient : next > goal * (patient ? TRY : UP)) return null;
    return this.move(1);
  }
}
