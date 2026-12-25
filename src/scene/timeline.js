// The shot, as numbers over scroll. One unit of p is one screen of scrolling.
//
//  0 ─ dust ─ 0.4 ─ winding up ─ 1.9 ─ black hole ─ 3.2 ─ collapse ─ 4.7 ─ burst ─ 5.6 ─ galaxy ─ 6.5

export const LENGTH = 6.5;
export const BURST = 4.7; // everything is in one point here

export const CHAPTERS = [
  { id: "dust", label: "Dust", at: 0, to: 0.55 },
  { id: "hole", label: "Black hole", at: 2.5, to: 3.35 },
  { id: "collapse", label: "Collapse", at: 4.05, to: 5 },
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
const distance = power([0, 53], [0.35, 51], [1, 34], [1.55, 21], [2, 18], [2.6, 17], [3.25, 16], [3.95, 36], [4.7, 40], [5.25, 58], [5.9, 66], [6.5, 58]);
const tilt = track([0.2, 0], [1, 38], [1.9, 80], [2.6, 83], [3.25, 82], [3.95, 62], [4.7, 58], [5.7, 63], [6.5, 60]);
const roll = track([0.15, 90], [1.1, 24], [1.9, -14], [2.6, -19], [3.25, -20], [3.95, -8], [4.7, 4], [5.7, 13], [6.5, 15]);
const yaw = track([1, 0], [1.9, 14], [3.25, 30], [3.95, 44], [4.7, 62], [6.5, 96]);
// The same shot on a tall screen: farther back, and leaning along the diagonal.
const tallDistance = power([0, 60], [0.35, 58], [1, 44], [1.55, 32], [2, 27], [2.6, 25], [3.25, 24], [3.95, 72], [4.7, 70], [5.25, 92], [5.9, 110], [6.5, 104]);
const tallRoll = track([0.15, 90], [1.1, 52], [1.9, 28], [2.6, 24], [3.25, 24], [3.95, 14], [4.7, 10], [5.7, 24], [6.5, 26]);
const tallTilt = track([0.2, 0], [1, 34], [1.9, 76], [2.6, 79], [3.25, 78], [3.95, 58], [4.7, 52], [5.7, 50], [6.5, 48]);

const mass = track([0.7, 0], [1.6, 1], [3.9, 1], [4.28, 0.16], [4.46, 0]); // gone before everything is in one point
const wind = track([0.15, 0], [0.6, 26], [1.1, 110], [1.9, 300]);
const inner = track([0.7, 0.3], [1.6, 2.95], [3.6, 2.95], [4.4, 1.2], [4.7, 0.2]);
const outer = track([0.7, 3], [1.3, 17], [1.9, 30], [3.2, 30], [4.1, 15], [4.6, 3]);
const gain = track([0.75, 0], [1.25, 1.3], [1.8, 4.4], [3.2, 4.4], [3.6, 5.4], [4.2, 2.4], [4.5, 0]);
const falloff = track([0.8, 1.6], [1.8, 3.1], [3.2, 3.1], [4, 2]);
const tear = track([0.75, 1], [1.75, 0], [3.25, 0], [4.3, 1]);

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
    run: ease(1.55, 1.85, p) * (1 - ease(4.5, 4.7, p)),
    inner: inner(p),
    outer: outer(p),
    gain: gain(p),
    falloff: falloff(p),
    tear: tear(p),
    disc: ease(0.7, 1.1, p) * (1 - ease(3.5, 4.1, p)),
    ring: 2.2 * ease(1.15, 1.75, p) * (1 - ease(3.35, 3.85, p)),
    sky: 0.3 * ease(0.8, 1.9, p) * (1 - 0.45 * ease(3.7, 4.5, p)),
    lift: ease(3.25, 4.05, p),
    // The smaller the ball gets, the more it glows. Then it bursts.
    flash: 0.1 * ease(4.2, 4.6, p) * (1 - ease(BURST, 4.85, p)) + Math.exp(-(((p - BURST - 0.035) / 0.05) ** 2)),
    flood: ease(BURST, 5.06, p), // the burst bleaches the screen to paper
    window: ease(5.2, 5.86, p), // and the dark comes back through the middle
    galaxy: ease(5.05, 5.9, p),
  };
}

// How far out the paper and the dark behind it have come, in world units around the middle.
export const fronts = (shot) => ({ paper: shot.flood * shot.flood * 96 - 4, dark: shot.window * shot.window * 104 - 6 });
