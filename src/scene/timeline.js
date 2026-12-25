// The shot, as numbers over scroll. One unit of p is one screen of scrolling.
//
//  0 ─ dust ─ 0.4 ─ winding up ─ 1.9 ─ black hole ─ 3.1 ─ pulling back ─ 4.4 ─ galaxy ─ 5

export const LENGTH = 5;
export const DRAWN = 0.95; // seconds until a line between two stars has reached the other one
export const SWAP = 3.85; // the hole's gas has gone, the galaxy's light has not come yet

export const CHAPTERS = [
  { id: "dust", label: "Dust", at: 0, to: 0.55 },
  { id: "hole", label: "Black hole", at: 2.5, to: 3.75 },
  { id: "galaxy", label: "Galaxy", at: LENGTH, to: Infinity },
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

// Camera, wide screen.
const distance = power([0, 53], [0.35, 51], [1, 36], [1.55, 29], [2, 27.5], [2.6, 26], [3.1, 26.5], [4, 50], [4.6, 68], [5, 66]);
const tilt = track([0.2, 0], [1, 38], [1.9, 81], [2.6, 84.5], [3.1, 83.5], [4, 66], [5, 58]);
const roll = track([0.15, 90], [1.1, 24], [1.9, -9], [2.6, -13], [3.1, -14], [4, 2], [5, 15]);
const yaw = track([1, 0], [1.9, 14], [3.1, 30], [4, 62], [5, 96]);
// The same shot on a tall screen: farther back, and leaning along the diagonal.
const tallDistance = power([0, 78], [0.35, 75], [1, 58], [1.55, 50], [2, 46.5], [2.6, 45], [3.1, 46], [4, 92], [4.6, 132], [5, 128]);
const tallRoll = track([0.15, 90], [1.1, 64], [1.9, 54], [2.6, 52], [3.1, 50], [4, 40], [5, 34]);
const tallTilt = track([0.2, 0], [1, 34], [1.9, 78], [2.6, 82], [3.1, 81], [4, 58], [5, 46]);

const mass = track([0.7, 0], [1.6, 1], [3.4, 1], [3.82, 0]); // from far away it is too small to be seen
const wind = track([0.15, 0], [0.6, 26], [1.1, 110], [1.9, 300]);
const inner = track([0.7, 0.3], [1.6, 2.95], [3.4, 2.95], [3.82, 0.05]);
const outer = track([0.7, 3], [1.3, 13], [1.9, 16]);
const gain = track([0.75, 0], [1.25, 1.3], [1.8, 4.4], [3.2, 4.4], [3.5, 5.2], [3.9, 2.4]);
const falloff = track([0.8, 1.6], [1.8, 3.1], [3.2, 3.1], [3.9, 2.2]);
const tear = track([0.75, 1], [1.75, 0], [3.2, 0], [3.95, 0.85]);

export function shotAt(p, aspect) {
  const tall = 1 - ease(0.75, 1.25, aspect);
  const mixTall = (a, b) => a(p) + (b(p) - a(p)) * tall;
  // Narrow landscape screens step back, so the forms still fit.
  const fit = 1 + 0.22 * clamp01((1.6 - aspect) / 0.6) * (1 - tall);
  return {
    tall,
    distance: mixTall(distance, tallDistance) * fit,
    tilt: mixTall(tilt, tallTilt),
    roll: mixTall(roll, tallRoll),
    yaw: yaw(p),
    fov: 38,
    mass: mass(p),
    wind: wind(p),
    unwind: ease(1.55, 2.1, p), // from here on the orbits run by themselves
    run: ease(1.55, 1.85, p) * (1 - ease(4.6, 4.9, p)),
    inner: inner(p),
    outer: outer(p),
    gain: gain(p),
    falloff: falloff(p),
    tear: tear(p),
    disc: ease(0.7, 1.1, p) * (1 - ease(3.55, SWAP, p)),
    ring: 2.2 * ease(1.15, 1.75, p) * (1 - ease(3.1, 3.5, p)),
    sky: 0.12 * ease(0.8, 1.9, p),
    bloom: 0.06 + 0.06 * ease(1.2, 2, p) * (1 - ease(3.3, 3.8, p)), // hot gas shines into the lens
    // The light in the middle, from the one picture to the other. It flares up, bleaches the
    // screen to paper, and the dark comes back through the middle.
    heart: ease(3.5, 3.78, p) * (1 - 0.8 * ease(3.8, 3.96, p)) * (1 - ease(3.95, 4.4, p)) + 3.6 * Math.exp(-(((p - 3.8) / 0.075) ** 2)),
    flood: ease(3.72, 4.06, p),
    window: ease(4.1, 4.68, p),
    galaxy: ease(SWAP, 4.45, p),
  };
}

// How far out the paper and the dark behind it have come, in world units around the middle.
// On a tall screen the camera is farther away and sees more, so they go farther too.
export function fronts({ flood, window, distance }) {
  if (flood <= 0 || window >= 1) return { paper: -4, dark: -6 };
  const far = distance / 58;
  return { paper: flood * flood * 96 * far - 4, dark: window * window * 104 * far - 6 };
}
