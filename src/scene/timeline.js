// The shot, as numbers over scroll.
//
//  0 ─ dust ─ 0.3 ─ the line winds up into a spiral ─ 1.3 ─ the nebula flares up: white ─ 1.75 ─ slowly dark again ─ 2.6 ─ directory ─ 2.9

export const LENGTH = 2.9;
export const SPAN = 3.6; // screens of scrolling for all of it
export const FLASH = 1.3; // from here on the screen turns white
export const CLEAR = 1.76; // it is white, and the dust is gone behind it

export const CHAPTERS = [
  { id: "home", label: "Home", at: 0, to: 1.8 },
  { id: "directory", label: "Directory", at: LENGTH, to: Infinity },
];

export const chapterAt = (p) => CHAPTERS.findIndex((c) => p < c.to);

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const ease = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };

// The same, but nearly as fast at its ends as in the middle.
const even = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return 0.6 * t + 0.4 * t * t * (3 - 2 * t); };

// A curve through the given points that never overshoots and never has a corner.
export function track(...points) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), n = xs.length;
  const slope = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]));
  const m = xs.map((_, i) => {
    if (i === 0 || i === n - 1 || slope[i - 1] * slope[i] <= 0) return 0;
    const a = xs[i] - xs[i - 1], b = xs[i + 1] - xs[i];
    return (3 * (a + b)) / ((2 * b + a) / slope[i - 1] + (b + 2 * a) / slope[i]);
  });
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i += 1;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, s = 1 - t;
    return ys[i] * (1 + 2 * t) * s * s + m[i] * h * t * s * s + ys[i + 1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * s;
  };
}
const power = (...points) => { const f = track(...points.map(([x, y]) => [x, Math.log(y)])); return (x) => Math.exp(f(x)); };

// The spiral is finest while its arms still run off the screen. So from there on the winding
// takes longer and longer, and it never closes into a disc: it stays below 1.05.
const FREE = 0.75, LEFT = 0.3;
export const wound = (p) => (p < FREE ? p : FREE + LEFT * (1 - Math.exp((FREE - p) / LEFT)));

// Camera, wide screen, over how far the line is wound.
const distance = power([0, 53], [0.35, 51], [1, 36], [1.55, 29]);
// It leans while the first turns are wound, and then looks at the spiral straight on, so that it is round.
const tilt = track([0.2, 0], [0.5, 8.7], [0.6, 14.2], [0.71, 19.6], [0.96, 0]);
const roll = track([0.15, 90], [1.1, 24], [1.9, -9]);
// The same shot on a tall screen: farther back, and leaning along the diagonal.
const tallDistance = power([0, 78], [0.35, 75], [1, 58], [1.55, 50]);
const tallRoll = track([0.15, 90], [1.1, 64], [1.9, 54]);
const tallTilt = track([0.2, 0], [0.5, 7.8], [0.6, 12.7], [0.71, 17.6], [0.96, 0]);
// Two ways to wind (particles.js). The first makes the first turns, the second all others.
const wind = track([0.15, 0], [0.6, 26], [0.66, 32.1], [0.72, 39.9], [1.05, 52]);
const coil = track([0.7, 0], [0.8, 1.7], [1.05, 9.4]);

// `late` is where the flash is. It can be behind the camera, because it is never hurried.
export function shotAt(p, aspect, late = p) {
  const tall = 1 - ease(0.75, 1.25, aspect), s = wound(p);
  const mixTall = (a, b) => a(s) + (b(s) - a(s)) * tall;
  // Narrow landscape screens step back, so the forms still fit.
  const fit = 1 + 0.22 * clamp01((1.6 - aspect) / 0.6) * (1 - tall);
  return {
    tall,
    distance: mixTall(distance, tallDistance) * fit,
    tilt: mixTall(tilt, tallTilt),
    roll: mixTall(roll, tallRoll),
    fov: 38,
    wind: wind(s),
    coil: coil(s),
    dust: 1 - ease(1.5, CLEAR - 0.02, late), // what is left of it, ink on the white
    // The flash. The nebula flares up, from the edges on, until all of the screen is paper. Then the dark comes back from the middle, and takes its time.
    flood: ease(FLASH, 1.62, late),
    window: even(CLEAR - 0.02, 2.72, late),
    sky: ease(1.8, 2.35, late), // and the clouds are there already when it does
  };
}

// Where the edge of the white is, and the edge of the dark that follows it. Both are measured from
// the middle of the screen, 1 being its corners: it is paper beyond the one, and black within
// the other.
export function fronts({ flood, window }) {
  if (flood <= 0 || window >= 1) return { paper: 9, dark: -9 };
  return { paper: 3.2 - 4.9 * flood, dark: 4.7 * window - 1.7 };
}
