// The land: a clearing high above a valley, hills from both sides, mountains behind. In metres from the eye,
// which is at 0, 0, 0. x to the right, y up, d ahead.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
  const at = (p, q) => { const t = hash(i + p, j + q) * 6.2831853; return Math.cos(t) * (a - p) + Math.sin(t) * (b - q); };
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}
const curve = (points) => (x) => { let i = 0; while (i < points.length - 2 && x > points[i + 1][0]) i += 1; const [a, p] = points[i], [b, q] = points[i + 1]; return p + (q - p) * smooth(a, b, x); };
export const floor_ = curve([[0, -27], [120, -33], [270, -56], [520, -98], [850, -132], [1500, -150], [2300, -120], [3200, 10], [4600, 420], [7000, 900]]);
const bell = (x) => Math.exp(-x * x);
export function ground(x, d) {
  const w = x + noise(d / 420, 3.3) * 170 + noise(d / 130 + 9, x / 260) * 40;
  let y = floor_(d + noise(x / 300, 7.7) * Math.min(120, d * 0.12));
  y += 14 * smooth(20, 100, -x) * bell((d - 130) / 110) + 9 * smooth(35, 120, x) * bell((d - 150) / 100);
  y += 190 * bell((d - 700) / 250) * smooth(10, 420, -w) + 78 * bell((d - 480) / 150) * smooth(50, 300, w);
  y += 390 * bell((d - 1330) / 380) * smooth(20, 640, w) + 640 * bell((d - 2250) / 520) * smooth(-200, 1000, -w);
  y += 760 * bell((d - 3300) / 600) * smooth(60, 1500, w) + 700 * bell((d - 5400) / 900) * bell((x + 500) / 1300);
  // Ridges and gullies, the larger the farther away.
  let ridge = 0, share = 1, long = 820;
  for (let i = 0; i < 4; i += 1) { ridge += share * (0.34 - Math.abs(noise(x / long + i * 5.1, d / long - i * 3.7))); share *= 0.5; long *= 0.47; }
  y += ridge * Math.min(520, Math.max(0, d - 230) * 0.15);
  return y + noise(x / 38, d / 38) * 3.2 + noise(x / 14, d / 14) * 0.9;
}
// From the front to the back. `apart`: how far the trees are from each other. `keep`: how fine they are.
export const LAYERS = [
  { from: 78, to: 235, apart: 5.6, keep: 1 },
  { from: 235, to: 430, apart: 5.4, keep: 0.5 },
  { from: 430, to: 860, apart: 5.4, keep: 0.3 },
  { from: 860, to: 1650, apart: 6.4, keep: 0.05 },
  { from: 1650, to: 2900, apart: 8, keep: 0.05 },
  { from: 2900, to: 7200, apart: 11.5, keep: 0.02 },
];
// The pictures. `tan`: half the height of what is seen, one ahead. `aspect`: with the room around the edges.
export const VIEWS = {
  wide: { width: 2752, height: 1536, tan: 0.225, up: 0.004 },
  tall: { width: 1088, height: 2048, tan: 0.29, up: 0.055 },
};
