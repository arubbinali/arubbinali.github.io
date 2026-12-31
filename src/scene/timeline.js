// The shot, as numbers over scroll.
//
//  0 ─ dust ─ 0.3 ─ the line winds up into a spiral ─ 1 ─ and shines, until there is only light ─ 1.42 ─ which goes down onto the clouds and the words ─ 1.92 ─ directory

export const LENGTH = 1.92;
export const SPAN = 2.38; // screens of scrolling for all of it
export const FLASH = 1; // from here on the line shines
export const WHITE = 1.42; // there is only light. In it the clouds take the place of the dust, and the words of the directory come, as white as it is

export const CHAPTERS = [
  { id: "home", label: "Home", at: 0, to: WHITE },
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

// How far the line is wound at p. The curves above say what it looks like on the way, but going through
// them evenly the arms would suddenly turn six times as fast. So this asks how much they turn, and
// goes on so that they get faster little by little, and slower again under the light. It is finest
// while its arms still run off the screen, and never closes into a disc: it stays below 1.05.
const FREE = 0.3, SWIFT = 36.64, STEP = 0.002;
const turning = (s) => { const by = (f) => (f(s + STEP) - f(s - STEP)) / (2 * STEP); return Math.max(1.5, by(wind) * 0.14 + by(coil) * 2 - (by(roll) * Math.PI) / 180); };
const WAY = [FREE];
for (let p = FREE, first = turning(FREE); p < WHITE; p += STEP) {
  const s = WAY[WAY.length - 1], swift = first + (SWIFT - first) * ease(0.2, 1.1, p) * (1 - 0.85 * ease(1, WHITE, p));
  WAY.push(Math.min(1.049, s + (STEP * swift) / turning(s)));
}
export const wound = (p) => {
  if (p <= FREE) return p;
  const at = Math.min(WAY.length - 1.001, (p - FREE) / STEP), i = Math.floor(at);
  return WAY[i] + (WAY[i + 1] - WAY[i]) * (at - i);
};

// How strong the light of the flash is, the way film sees it (paper.js): there is none of it at -9,
// and at 9 there is nothing else.
const flash = track([FLASH, -9], [1.06, -2], [1.16, 1], [1.24, 2.8], [1.32, 4.6], [1.38, 6.4], [WHITE, 9], [1.46, 4.8], [1.52, 2.6], [1.6, 1], [1.68, -0.4], [1.76, -1.8], [1.84, -3.6], [LENGTH, -9]);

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
    coil: coil(s),
    flash: flash(p),
    left: 1 - ease(1.32, WHITE, p), // of the dust, in its own light
    near: ease(WHITE, LENGTH, p), // on the way down one flies into the clouds
  };
}
