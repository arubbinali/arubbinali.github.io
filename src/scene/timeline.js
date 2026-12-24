// The shot, as numbers over scroll. One unit of p is one screen of scrolling.
//
//  0 ─ dust ─ 1.3 ─ eye ─ 2.1 ─ fall ─ 3.3 ─ hole ─ 4.7 ─ collapse ─ 6.2 ─ burst ─ 7.2 ─ galaxy ─ 8

export const LENGTH = 8;

export const CHAPTERS = [
  { id: "dust", label: "Dust", at: 0, from: 0, to: 0.55 },
  { id: "eye", label: "Eye", at: 1.7, from: 0.55, to: 2.45 },
  { id: "hole", label: "Black hole", at: 4, from: 2.45, to: 4.85 },
  { id: "collapse", label: "Collapse", at: 5.55, from: 4.85, to: 6.45 },
  { id: "galaxy", label: "Galaxy", at: 8, from: 6.45, to: 8.01 },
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
const distance = power([0, 53], [1.3, 50], [1.9, 47], [2.35, 26], [2.75, 12.5], [3.35, 18.5], [4.1, 17], [4.75, 16], [5.45, 36], [6.2, 40], [6.75, 58], [7.4, 66], [8, 58]);
const tilt = track([2.55, 0], [3.35, 80], [4.1, 83], [4.75, 82], [5.45, 62], [6.2, 58], [7.2, 63], [8, 60]);
const roll = track([0.12, 90], [1.25, -3], [2.2, 0], [2.7, 6], [3.35, -15], [4.1, -19], [4.75, -20], [5.45, -8], [6.2, 4], [7.2, 13], [8, 15]);
const yaw = track([2.6, 0], [3.35, 14], [4.75, 30], [5.45, 44], [6.2, 62], [8, 96]);
// The same shot on a tall screen: farther back, the eye laid along the diagonal.
const tallDistance = power([0, 60], [1.3, 88], [1.9, 82], [2.35, 40], [2.75, 15], [3.35, 27], [4.1, 25], [4.75, 24], [5.45, 58], [6.2, 62], [6.75, 88], [7.4, 104], [8, 96]);
const tallRoll = track([0.12, 90], [1.25, 38], [2.2, 36], [2.7, 24], [3.35, 28], [4.1, 24], [4.75, 24], [5.45, 14], [6.2, 10], [7.2, 24], [8, 26]);
const tallTilt = track([2.55, 0], [3.35, 76], [4.1, 79], [4.75, 78], [5.45, 58], [6.2, 52], [7.2, 50], [8, 48]);

const open = track([0.1, 0], [0.5, 0.12], [0.85, 0.62], [1.25, 1]);
const mass = track([2.15, 0], [2.95, 1], [5.4, 1], [6.05, 0.08], [6.22, 0]);
const wind = track([2.05, 0], [2.45, 3], [2.8, 22], [3.2, 70]);
const inner = track([0, 2.4], [1.5, 2.5], [2.05, 3.3], [2.6, 3.1], [3, 2.95], [5.1, 2.95], [5.9, 1.2], [6.2, 0.2]);
const outer = track([1, 8.7], [2.2, 8.7], [2.95, 24], [3.5, 30], [4.7, 30], [5.6, 15], [6.1, 3]);
const gain = track([2.1, 0.5], [2.8, 1.1], [3.3, 4.4], [4.7, 4.4], [5.1, 7], [5.7, 5], [6, 0]);
const falloff = track([2.1, 0.2], [2.7, 2], [3.3, 3.1], [4.7, 3.1], [5.5, 2]);

export function shotAt(p, aspect) {
  const tall = 1 - ease(0.75, 1.25, aspect);
  const mixTall = (a, b) => a(p) + (b(p) - a(p)) * tall;
  // Very wide screens step in, narrow landscape ones step back, so the forms still fit.
  const fit = 1 + 0.22 * clamp01((1.6 - aspect) / 0.6) * (1 - tall);
  return {
    tall,
    distance: mixTall(distance, tallDistance) * fit,
    tilt: mixTall(tilt, tallTilt),
    roll: mixTall(roll, tallRoll),
    yaw: yaw(p),
    fov: 38,
    open: open(p),
    arc: ease(0.15, 0.8, p), // the shut lids are straight as dust, curved as an eye
    flood: ease(0.12, 1.2, p), // paper taking over
    window: ease(2.15, 2.95, p), // and being swallowed again
    mass: mass(p),
    wind: wind(p),
    unwind: ease(2.1, 2.7, p),
    run: ease(2.7, 2.95, p) * (1 - ease(6, 6.2, p)),
    inner: inner(p),
    outer: outer(p),
    gain: gain(p),
    falloff: falloff(p),
    iris: 1 - ease(2.35, 3, p),
    irisLight: ease(0.35, 1, p),
    disc: ease(0.3, 0.7, p) * (1 - ease(5.35, 5.95, p)),
    tear: ease(4.75, 5.8, p),
    ring: 2.2 * ease(2.5, 3.1, p) * (1 - ease(4.85, 5.35, p)),
    sky: 0.3 * ease(2.6, 3.4, p) * (1 - 0.45 * ease(5.2, 6, p)),
    lift: ease(4.75, 5.55, p),
    shrink: ease(5.5, 6.17, p),
    flash: Math.exp(-(((p - 6.235) / 0.05) ** 2)),
    burst: clamp01((p - 6.2) / 1.35),
    settle: ease(6.35, 7.45, p),
    galaxy: ease(6.55, 7.4, p),
  };
}
