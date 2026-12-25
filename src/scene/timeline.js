// The shot, as numbers over scroll.
//
//  0 ─ dust ─ 0.3 ─ the line winds up into a spiral ─ 1.3 ─ the flash ─ 2.3 ─ directory ─ 2.4

export const LENGTH = 2.4;
export const SPAN = 3; // screens of scrolling for all of it
export const CLEAR = 1.7; // the screen is white, and the dust is gone behind it

export const CHAPTERS = [
  { id: "home", label: "Home", at: 0, to: 1.6 },
  { id: "directory", label: "Directory", at: LENGTH, to: Infinity },
];

export const chapterAt = (p) => CHAPTERS.findIndex((c) => p < c.to);

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const ease = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };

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
// takes longer and longer, and it never closes into a disc.
const FREE = 0.75, LEFT = 0.3;
export const wound = (p) => (p < FREE ? p : FREE + LEFT * (1 - Math.exp((FREE - p) / LEFT)));

// Camera, wide screen, over how far the line is wound.
const distance = power([0, 53], [0.35, 51], [1, 36], [1.55, 29]);
const tilt = track([0.2, 0], [1, 38], [1.9, 81]);
const roll = track([0.15, 90], [1.1, 24], [1.9, -9]);
// The same shot on a tall screen: farther back, and leaning along the diagonal.
const tallDistance = power([0, 78], [0.35, 75], [1, 58], [1.55, 50]);
const tallRoll = track([0.15, 90], [1.1, 64], [1.9, 54]);
const tallTilt = track([0.2, 0], [1, 34], [1.9, 78]);
const wind = track([0.15, 0], [0.6, 26], [1.1, 110], [1.9, 300]);

export function shotAt(p, aspect) {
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
    dust: 1 - ease(1.44, 1.66, p), // what is left of it, ink on the white
    sky: p > 1.6 ? 1 : 0,
    // The flash. The light in the middle flares up and bleaches the screen to paper, and the
    // dark comes back through the middle.
    heart: ease(1.1, 1.38, p) * (1 - 0.8 * ease(1.4, 1.56, p)) * (1 - ease(1.55, 2, p)) + 3.6 * Math.exp(-(((p - 1.4) / 0.075) ** 2)),
    flood: ease(1.32, 1.66, p),
    window: ease(1.7, 2.28, p),
  };
}

// How far out the paper and the dark behind it have come, in world units around the middle.
// On a tall screen the camera is farther away and sees more, so they go farther too.
export function fronts({ flood, window, distance: away }) {
  if (flood <= 0 || window >= 1) return { paper: -4, dark: -6 };
  const far = away / 36;
  return { paper: flood * flood * 96 * far - 4, dark: window * window * 104 * far - 6 };
}
