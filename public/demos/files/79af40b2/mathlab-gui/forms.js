// The dust of this app: curves that draw themselves, and a figure for every tool, which becomes the
// tool once it is opened. Runs in the worker of the dust (shared/js/field.worker.js).
//
// A figure says for its grain number n where it belongs, in a circle of radius 1 around the middle:
//   out.x, out.y, out.z   and   out.light (below zero: the one colour), out.size, out.loose

const FULL = Math.PI * 2, GOLD = 0.6180339887498949, UP = -Math.PI / 2;
const part = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const soft = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const out = { x: 0, y: 0, z: 0, light: 0, size: 1.2, loose: 0.6 };
const at = (x, y, light, size = 1.2, loose = 0.5, z = 0) => { out.x = x; out.y = y; out.z = z; out.light = light; out.size = size; out.loose = loose; };

// Every grain keeps its own few chances, so that it is always the same one.
let own = null;
function chances(count) {
  if (own?.count === count) return own;
  const u = new Float32Array(count), a = new Float32Array(count), b = new Float32Array(count), c = new Float32Array(count);
  for (let i = 0; i < count; i += 1) { u[i] = (i * GOLD) % 1; a[i] = part(i * 1.17); b[i] = part(i * 2.31 + 5); c[i] = part(i * 3.73 + 9); }
  return (own = { count, u, a, b, c });
}

// Strokes that look like writing: see the Query Visualizer. x runs along the line, y is above or below it.
function stroke(seed, long, size, u, v, w) {
  const pitch = size * 0.36, many = Math.max(2, Math.floor(long / pitch)), k = Math.floor(u * many), dice = part(seed * 13.7 + k * 3.1);
  if (dice < 0.14 && k > 1 && k < many - 1) return false;
  const tall = dice > 0.8 ? 1.5 : 1, x = k * pitch;
  if (dice < 0.45) { const a = v * FULL; out.x = x + pitch * 0.42 + Math.cos(a) * pitch * 0.4; out.y = Math.sin(a) * size * 0.27; } else { out.x = x + pitch * 0.2 + (w - 0.5) * pitch * 0.12; out.y = (0.5 - v * tall) * size * 0.56; }
  return true;
}

// Curves for the time in between. t runs from 0 to 1 along each of them.
const CURVES = [
  { axes: 1, f: (t) => { const x = t * 2.5 - 1.25; return [x, -0.62 * Math.sin(x * 7.2)]; } },
  { f: (t) => { const a = t * FULL; return [0.95 * Math.sin(3 * a + 0.6), -0.86 * Math.sin(2 * a)]; } },
  { axes: 1, f: (t) => { const x = t * 2.5 - 1.25; return [x, 0.62 - 1.35 * Math.exp(-x * x * 5.2)]; }, low: 0.62 },
  { f: (t) => { const a = t * FULL * 3, r = 0.98 * Math.cos((5 * a) / 3); return [r * Math.cos(a), r * Math.sin(a)]; } },
  { axes: 1, f: (t) => { const x = t * 2.3 - 1.15; return [x, -(2.4 * x * x * x - 2.1 * x)]; } },
  { f: (t) => { const a = t * FULL * 4.2, r = 0.075 * Math.exp(a * 0.0985); return [r * Math.cos(a), r * Math.sin(a)]; } },
  { axes: 1, f: (t) => { const x = t * 2.5 - 1.25, a = x * 5; return [x, -0.62 * (4 / Math.PI) * (Math.sin(a) + Math.sin(3 * a) / 3 + Math.sin(5 * a) / 5 + Math.sin(7 * a) / 7)]; } },
  { f: (t) => { const a = t * FULL, r = 0.52 * (1 - Math.sin(a)); return [r * Math.cos(a) * 1.08, -r * Math.sin(a) - 0.42]; } },
];
const LONG = 15;
function idle(n, g, now, data) {
  const from = data.first || 0, turn = Math.floor((now - from) / LONG), age = now - from - turn * LONG, one = CURVES[((turn + (data.start || 0)) % CURVES.length + CURVES.length) % CURVES.length];
  const u = g.u[n], drawn = soft(0, 1, age / 6.4), gone = 1 - soft(LONG - 2.4, LONG - 0.4, age);
  if (one.axes && g.a[n] < 0.11) {
    // Thin axes, that come in first.
    const across = g.b[n] < 0.56, t = u * 2.6 - 1.3, seen = soft(0, 1.4, age - Math.abs(t));
    at(across ? t : 0, across ? one.low || 0 : t * 0.82, 0.26 * seen * gone * (1 - Math.abs(t) / 1.5), 1, 0.3);
    return;
  }
  // The dust lies loosely around its place and comes together on the line as the pen gets there.
  const [x, y] = one.f(u), ahead = u - drawn, near = Math.max(0, 1 - Math.abs(ahead) * 22), loose = 0.13 * soft(-0.012, 0.07, ahead), turnTo = g.a[n] * FULL, off = (g.b[n] + g.c[n] - 1) * 0.011;
  at(x + off + Math.cos(turnTo) * loose * g.b[n], y + (g.a[n] > 0.5 ? off : -off) + Math.sin(turnTo) * loose * g.b[n],
    (ahead < 0 ? 0.4 + 0.5 * g.a[n] + 0.35 * near : 0.3 * g.c[n] * soft(0.075, 0, ahead) * (drawn < 1 ? 1 : 0)) * gone, 1.15 + 0.5 * g.c[n] + 0.35 * near, 0.7);
}

// Hands and rings.
const ray = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r];
function clock(n, g, now, data) {
  const u = g.u[n], v = g.a[n], w = g.b[n], kind = g.c[n], light = 0.45 + 0.55 * v;
  if (kind < 0.36) { const a = u * FULL, r = 1 + (w - 0.5) * 0.012; at(...ray(a, r), 0.72 * light, 1.2, 0.35); return; }
  if (kind < 0.62) {
    const k = Math.floor(u * 60), big = k % 5 === 0, fine = !big && w > 0.62, a = (k / 60) * FULL + UP, r = big ? 0.8 + 0.13 * v : 0.895 + 0.035 * v, side = (w - 0.5) * (big ? 0.022 : 0.005);
    const [x, y] = ray(a, r); at(x - Math.sin(a) * side, y + Math.cos(a) * side, (big ? 0.85 : 0.42) * (fine ? 0 : 1) * light, 1.15, 0.3); return;
  }
  const time = data.time ?? Date.now() / 1000 - (data.off || 0), h = (time / 43200) % 1, m = (time / 3600) % 1, s = (time / 60) % 1;
  const [turn, long, wide, lit] = kind < 0.76 ? [h, 0.52, 0.034, 0.95] : kind < 0.92 ? [m, 0.76, 0.024, 0.95] : [s, 0.88, 0.006, -1];
  const a = turn * FULL + UP, r = -0.12 + (long + 0.12) * u, side = (w + v - 1) * wide;
  const [x, y] = ray(a, r); at(x - Math.sin(a) * side, y + Math.cos(a) * side, lit * (lit < 0 ? 1 : light), 1.15, 0.35);
}
// The time that is left is the ring. What is over has run into it from above, like sand.
const heap = new Float32Array(257);
for (let i = 0; i <= 256; i += 1) { let lo = -1, hi = 1; const want = i / 256; for (let k = 0; k < 24; k += 1) { const y = (lo + hi) / 2, seg = (Math.acos(y) - y * Math.sqrt(1 - y * y)) / Math.PI; if (seg < want) hi = y; else lo = y; } heap[i] = (lo + hi) / 2; }
function timer(n, g, now, data) {
  const left = data.until ? Math.max(0, Math.min(1, (data.until - Date.now()) / 1000 / data.total)) : data.left ?? 1 - ((now * 0.022) % 1), u = g.u[n], v = g.a[n], w = g.b[n], kind = g.c[n], light = 0.45 + 0.55 * v;
  if (kind < 0.1) { at(...ray(u * FULL, 1.035), 0.3 * light, 1, 0.25); return; }
  if (u < left) { const r = 0.9 + 0.105 * Math.sqrt(w), edge = Math.max(0, 1 - (left - u) * 60); at(...ray(u * FULL + UP, r), edge > v ? -1 : 0.8 * light, 1.2 + 0.4 * edge, 0.6); return; }
  // Where it lies in the heap: the first grain that fell lies at the bottom.
  const y = heap[Math.min(256, Math.round((1 - u) * 256))], half = Math.sqrt(Math.max(0, 1 - y * y)), fresh = Math.max(0, 1 - (u - left) * 40);
  at((v * 2 - 1) * half * 0.8, (y + (w - 0.5) * 0.02) * 0.8, 0.5 * light + 0.4 * fresh, 1.1, 0.9);
}
function stopwatch(n, g, now, data) {
  const time = data.from ? (Date.now() - data.from) / 1000 : data.time ?? now * 1.0, u = g.u[n], v = g.a[n], w = g.b[n], kind = g.c[n], light = 0.45 + 0.55 * v, turn = (time / 60) % 1, laps = data.laps || [];
  if (kind < 0.42) {
    // Fine marks all around. Those that this minute has passed are lit.
    const k = Math.floor(u * 120), a = (k / 120) * FULL + UP, big = k % 10 === 0, over = k / 120 <= turn, r = (big ? 0.82 : 0.88) + (big ? 0.18 : 0.12) * v, side = (w - 0.5) * 0.006;
    const [x, y] = ray(a, r); at(x - Math.sin(a) * side, y + Math.cos(a) * side, (over ? 0.95 : 0.3) * light, 1.15, 0.3); return;
  }
  if (kind < 0.56) { at(...ray(u * FULL, 1.04 + (w - 0.5) * 0.008), 0.55 * light, 1.1, 0.3); return; }
  if (kind < 0.72) { const a = turn * FULL + UP, r = 0.62 + 0.38 * u, [x, y] = ray(a, r), side = (w + v - 1) * 0.008; at(x - Math.sin(a) * side, y + Math.cos(a) * side, -1, 1.25, 0.35); return; }
  if (laps.length && kind < 0.8) { const lap = laps[n % laps.length], a = ((lap / 60) % 1) * FULL + UP; at(...ray(a, 1.08 + 0.05 * v), 0.9 * light, 1.2, 0.4); return; }
  // Smaller circle: the minutes.
  const a = u * FULL + UP, over = u <= (time / 3600) % 1; at(...ray(a, 0.56 + (w - 0.5) * 0.012), (over ? 0.9 : 0.24) * light, 1.1, 0.35);
}

// A curve with its axes and its roots. `c` are the coefficients, the highest first; `view` says which
// part of the plane fills the figure: [left, right, bottom, top].
const DEMO = { quadratic: (t) => { const p = 0.9 + 0.35 * Math.sin(t * 0.5), q = -0.7 - 0.3 * Math.sin(t * 0.37); return { c: [1, -(p + q), p * q], roots: [p, q], view: [-2.1, 2.1, -1.7, 2.3] }; }, cubic: (t) => { const p = 1.15 + 0.2 * Math.sin(t * 0.47), q = 0.1 + 0.25 * Math.sin(t * 0.33), r = -1.2 + 0.16 * Math.sin(t * 0.41); return { c: [1, -(p + q + r), p * q + p * r + q * r, -p * q * r], roots: [p, q, r], view: [-2, 2, -2, 2] }; }, quartic: (t) => { const a = 1.32 + 0.1 * Math.sin(t * 0.43), b = 0.55 + 0.14 * Math.sin(t * 0.31), s = 0.1 * Math.sin(t * 0.21), r = [a + s, -a + s, b - s, -b - s]; let c = [1]; for (const x of r) { const next = [...c, 0]; c.forEach((one, i) => { next[i + 1] -= one * x; }); c = next; } return { c, roots: r, view: [-1.8, 1.8, -1.15, 1.85] }; } };
const value = (c, x) => { let y = 0; for (let i = 0; i < c.length; i += 1) y = y * x + c[i]; return y; };
let plot = null;
function curve(which) {
  return (n, g, now, data) => {
    const given = data.c ? data : (plot && plot.now === now && plot.which === which ? plot : (plot = { ...DEMO[which](now), now, which }));
    const { c, view, roots } = given, [x0, x1, y0, y1] = view, wide = data.wide || 1, tall = data.tall || 1;
    const u = g.u[n], v = g.a[n], w = g.b[n], kind = g.c[n], light = 0.45 + 0.55 * v;
    const px = (x) => ((x - x0) / (x1 - x0)) * 2 * wide - wide, py = (y) => tall - ((y - y0) / (y1 - y0)) * 2 * tall;
    if (kind < 0.13) {
      const across = w < 0.55, mid = across ? py(0) : px(0), fade = 1 - Math.abs(u * 2 - 1) ** 3;
      if (Math.abs(mid) > (across ? tall : wide)) { at(0, 0, 0); return; }
      at(across ? (u * 2 - 1) * wide : mid, across ? mid : (u * 2 - 1) * tall, 0.34 * fade * light, 1.05, 0.25); return;
    }
    if (kind < 0.2 && roots.length) {
      const x = roots[n % roots.length], a = u * FULL, r = 0.026 + 0.016 * v; at(px(x) + Math.cos(a) * r, py(0) + Math.sin(a) * r, x >= x0 && x <= x1 ? -1 : 0, 1.3, 0.4); return;
    }
    // Even along the curve, not along x: where it is steep there are more grains.
    const x = steps(given, view, wide, tall)(u), y = value(c, x), py1 = py(y);
    const inside = py1 > -tall && py1 < tall, edge = Math.min(tall - Math.abs(py1), wide - Math.abs(px(x))) / 0.2;
    at(px(x) + (w - 0.5) * 0.014, py1 + (v - 0.5) * 0.014, inside ? 0.95 * light * Math.max(0, Math.min(1, edge)) : 0, 1.25 + 0.3 * w, 0.55);
  };
}
let laid = null;
function steps(given, [x0, x1, y0, y1], wide, tall) {
  if (laid?.c === given.c && laid.x0 === x0 && laid.x1 === x1 && laid.y0 === y0 && laid.y1 === y1) return laid.at;
  const many = 220, ends = new Float32Array(many + 1); let sum = 0, was = null;
  for (let i = 0; i <= many; i += 1) {
    const x = x0 + ((x1 - x0) * i) / many, y = Math.max(y0 - 0.3 * (y1 - y0), Math.min(y1 + 0.3 * (y1 - y0), value(given.c, x)));
    if (was != null) sum += Math.hypot((2 * wide) / many, ((y - was) / (y1 - y0)) * 2 * tall);
    was = y; ends[i] = sum;
  }
  const find = (u) => { const goal = u * sum; let lo = 0, hi = many; while (lo < hi) { const mid = (lo + hi) >> 1; if (ends[mid] < goal) lo = mid + 1; else hi = mid; } const a = ends[Math.max(0, lo - 1)], b = ends[lo]; return x0 + ((x1 - x0) * (Math.max(0, lo - 1) + (b > a ? (goal - a) / (b - a) : 0))) / many; };
  laid = { c: given.c, x0, x1, y0, y1, at: find };
  return find;
}

// The keys of a calculator, pressed one after the other.
let struck = [-1, 0, -9];
function keys(n, g, now, data) {
  const k = n % 25, col = k % 5, row = Math.floor(k / 5), v = g.a[n], a = g.u[n] * FULL, inner = g.c[n] < 0.16;
  let hit, age;
  if (data.keys) { if (data.hit && data.hit[1] !== struck[1]) struck = [data.hit[0], data.hit[1], now]; [hit, , age] = struck; age = (now - age) * 1.9; }
  else { const beat = Math.floor(now * 1.7); hit = Math.floor(part(beat * 3.3) * 25); age = now * 1.7 - beat; }
  const press = hit === k ? Math.exp(-age * 3.2) * (1 - Math.exp(-age * 26)) : 0, equals = k === 24;
  const r = inner ? 0.166 * Math.sqrt(g.b[n]) : 0.166 + 0.01 * (g.b[n] - 0.5) + press * 0.024, x = (col - 2) * 0.4, y = (row - 2) * 0.4;
  at(x + Math.cos(a) * r, y + Math.sin(a) * r, inner ? (equals ? -0.5 : (data.keys ? 0 : 0.1) + press * 0.8) : equals ? -1 : (0.3 + 0.5 * v) * (0.8 + press), 1.12 + press * 0.6, 0.4);
}
// A thousand small ones make one of the next size: ten times ten times ten. `full` of them are there.
function cube(n, g, now, data) {
  const by = data.by || [10, 10, 10], all = by[0] * by[1] * by[2], k = n % all, i = k % by[0], j = Math.floor(k / by[0]) % by[1], l = Math.floor(k / (by[0] * by[1]));
  const a = (data.turn ?? now * 0.16) + 0.6, tilt = 0.5, size = 1.16, gap = size / Math.max(...by), v = g.a[n], loose = 0.13 * gap;
  const x = (i - (by[0] - 1) / 2) * gap + (g.b[n] - 0.5) * loose, y = (j - (by[1] - 1) / 2) * gap + (g.c[n] - 0.5) * loose, z = (l - (by[2] - 1) / 2) * gap + (v - 0.5) * loose;
  const rx = x * Math.cos(a) - z * Math.sin(a), rz = x * Math.sin(a) + z * Math.cos(a), ry = y * Math.cos(tilt) - rz * Math.sin(tilt), rz2 = y * Math.sin(tilt) + rz * Math.cos(tilt);
  // Filled from below, layer on layer.
  const nth = (by[1] - 1 - j) * by[0] * by[2] + l * by[0] + i, full = data.full, there = full == null || nth < full;
  const deep = 0.5 - rz2 * 0.55, edge = [i === 0 || i === by[0] - 1, j === 0 || j === by[1] - 1, l === 0 || l === by[2] - 1].filter(Boolean).length > 1;
  at(rx, ry, (there ? (full != null && nth > full - 1.5 ? -1 : (edge ? 0.95 : 0.6) * (0.35 + 0.75 * deep)) : (edge ? 0.26 : 0.13) * (0.4 + 0.7 * deep)), there ? 1.35 : 1.05, 0.25, rz2 * 260);
}
// Lines that somebody is writing.
function notes(n, g, now, data) {
  if (data.lines) {
    // Lines as on paper. They move along with the text.
    const { gap, off, wide, high } = data, many = Math.max(1, Math.ceil(high / gap) + 1), k = n % many, u = (Math.floor(n / many) * GOLD) % 1, y = k * gap - off, inside = y > 0 && y < high;
    at(-wide / 2 + u * wide, -high / 2 + y + (g.a[n] - 0.5) * 0.004, inside ? 0.1 + 0.2 * g.b[n] ** 2 : 0, 0.95 + 0.3 * g.c[n], 0.3); return;
  }
  const lines = 9, k = n % lines, long = [1.5, 1.72, 1.6, 0.9, 0, 1.66, 1.75, 1.42, 0.7][k], u = g.u[n], speed = 0.34, all = 13, age = ((now * speed) % (all + 5)), done = Math.max(0, Math.min(1, age - k * 1.15));
  if (!long || !stroke(k * 7.7 + 3, long, 0.115, u, g.a[n], g.b[n])) { at(0, 0, 0); return; }
  const x = out.x, y = out.y, seen = x / long < done, gone = 1 - soft(all + 2.6, all + 4.6, age), tip = seen && done < 1 && done - x / long < 0.05;
  at(x - 0.88, y - 0.86 + k * 0.215, seen ? (tip ? -1 : 0.4 + 0.5 * g.c[n]) * gone : 0, tip ? 1.5 : 1.15, 0.4);
}
// People in rows: a head line and what was entered below it.
function rows(n, g, now, data) {
  if (data.lines) {
    const { gap, wide, high, first } = data, many = Math.max(1, Math.floor((high - first) / gap) + 1), k = n % many, u = (Math.floor(n / many) * GOLD) % 1;
    at(-wide / 2 + u * wide, -high / 2 + first + k * gap + (g.a[n] - 0.5) * 0.004, (k === 0 ? 0.3 : 0.12) * (0.35 + 0.65 * g.b[n]), 0.95 + 0.3 * g.c[n], 0.3); return;
  }
  const lines = 8, k = n % lines, wide = [0.42, 0.3, 0.26, 0.5], column = Math.floor(g.c[n] * 4), from = [-0.95, -0.34, 0.12, 0.48][column], u = g.u[n];
  if (n % 5 === 0) { at(u * 1.98 - 0.98, -0.74 + (k % 8) * 0.235, (k === 0 ? 0.75 : 0.26) * (0.5 + 0.5 * g.a[n]), 1.05, 0.25); return; }
  const long = wide[column] * (0.55 + 0.45 * part(k * 5.1 + column * 2.3));
  if (!stroke(k * 11.3 + column * 4.1, long, 0.1, u, g.a[n], g.b[n])) { at(0, 0, 0); return; }
  at(out.x + from, out.y - 0.86 + k * 0.235, (k === 0 ? 0.95 : 0.62) * (0.45 + 0.55 * g.c[n]) , 1.15, 0.4);
}
// An open book.
function book(n, g, now) {
  const right = n % 2, u = g.u[n], v = g.a[n], w = g.b[n], bend = (x) => 0.13 * Math.sin(Math.min(1, x * 1.15) * Math.PI) * (1 - x * 0.35), side = right ? 1 : -1;
  const lift = 0.012 * Math.sin(now * 0.5 + (right ? 0 : 1));
  if (g.c[n] < 0.3) {
    // The edges of the pages.
    const k = Math.floor(w * 3), x = k < 2 ? u : 1, y = k === 0 ? -0.66 : k === 1 ? 0.62 : u * 1.28 - 0.66;
    at(side * x * 0.98, y - bend(x) - lift * x + (v - 0.5) * 0.008, 0.75 * (0.5 + 0.5 * v), 1.15, 0.3); return;
  }
  const lines = 9, k = Math.floor(v * lines), long = k === 8 ? 0.4 : 0.66 + 0.1 * part(k + right * 20);
  if (!stroke(k * 3.9 + right * 40, long, 0.075, u, w, part(n * 0.7))) { at(0, 0, 0); return; }
  const x = 0.12 + out.x; at(side > 0 ? x : x - 1.0, out.y - 0.5 + k * 0.125 - bend(side > 0 ? x : 1 - x) - lift, 0.62 * (0.45 + 0.55 * w), 1.05, 0.35);
}
// Three who did it together.
function three(n, g, now, data) {
  if (data.at) {
    const k = n % data.at.length, [x, y, size] = data.at[k], lit = data.lit === k, a = g.u[n] * FULL + now * (0.05 + 0.02 * k) * (k % 2 ? 1 : -1), kind = g.a[n];
    // A ring, a finer one that breathes around it, and a little dust inside.
    const r = kind < 0.5 ? 1 + (g.b[n] + g.c[n] - 1) * 0.03 : kind < 0.8 ? 1.12 + 0.05 * Math.sin(a * 3 + now * 0.35 + k * 2) + (g.b[n] - 0.5) * 0.02 : Math.sqrt(g.b[n]) * 0.96;
    at(x + Math.cos(a) * r * size, y + Math.sin(a) * r * size, kind < 0.5 ? (lit ? -1 : 0.4 + 0.5 * g.c[n]) : kind < 0.8 ? 0.16 + 0.24 * g.c[n] : 0.07, 1.15, kind < 0.8 ? 0.5 : 1.6); return;
  }
  const k = n % 3, a0 = (k / 3) * FULL + UP, a = g.u[n] * FULL + now * (0.05 + 0.02 * k) * (k % 2 ? 1 : -1), r = 0.6 + (g.b[n] + g.c[n] - 1) * 0.02, thick = g.a[n] < 0.16;
  const [cx, cy] = ray(a0, 0.4), rr = thick ? 0.6 * Math.sqrt(g.b[n]) : r;
  at(cx + Math.cos(a) * rr, cy + 0.08 + Math.sin(a) * rr, thick ? 0.16 : 0.5 + 0.5 * g.c[n], 1.2, thick ? 1.6 : 0.5);
}

// Where the equation has the same size: rings around its roots, in the plane of the complex numbers.
function plane(n, g, now, data) {
  const { c, view: [x0, x1, y0, y1], roots, ims, wide = 1, tall = 1 } = data, u = g.u[n], v = g.a[n], w = g.b[n], kind = g.c[n];
  const px = (x) => ((x - x0) / (x1 - x0)) * 2 * wide - wide, py = (y) => tall - ((y - y0) / (y1 - y0)) * 2 * tall;
  if (kind < 0.09) {
    const across = w < 0.6, mid = across ? py(0) : px(0), fade = 1 - Math.abs(u * 2 - 1) ** 3;
    if (Math.abs(mid) > (across ? tall : wide)) { at(0, 0, 0); return; }
    at(across ? (u * 2 - 1) * wide : mid, across ? mid : (u * 2 - 1) * tall, 0.3 * fade * (0.45 + 0.55 * v), 1.05, 0.25); return;
  }
  if (kind < 0.17 && roots.length) { const k = n % roots.length, a = u * FULL, r = 0.026 + 0.016 * v; at(px(roots[k]) + Math.cos(a) * r, py(ims[k]) + Math.sin(a) * r, -1, 1.3, 0.4); return; }
  let x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * w, level = 0;
  for (let turn = 0; turn < 2; turn += 1) {
    // The size there and how it grows, and from that the way to the next ring.
    let p = 0, q = 0, dp = 0, dq = 0;
    for (let i = 0; i < c.length; i += 1) { const a = dp * x - dq * y + p, b = dp * y + dq * x + q, e = p * x - q * y + c[i]; q = p * y + q * x; p = e; dp = a; dq = b; }
    const size = p * p + q * q, most = Math.max(1e-30, size);
    const lx = (dp * p + dq * q) / most, ly = (dp * q - dq * p) / most, long = lx * lx + ly * ly, height = 0.5 * Math.log(most) * 1.9;
    if (turn === 0) level = Math.round(height);
    if (long < 1e-12) break;
    const step = (level - height) / 1.9 / long; let mx = lx * step, my = ly * step; const far = Math.hypot(mx, my), room = (x1 - x0) * 0.09;
    if (far > room) { mx *= room / far; my *= room / far; }
    x += mx; y += my;
  }
  const X = px(x), Y = py(y), edge = Math.min(tall - Math.abs(Y), wide - Math.abs(X)) / 0.3;
  at(X, Y, Math.abs(X) > wide || Math.abs(Y) > tall ? 0 : (0.22 + 0.5 * v) * (level % 3 === 0 ? 1.25 : 0.72) * Math.max(0, Math.min(1, edge)), 1.05 + 0.25 * g.c[n], 0.5);
}

const FIGURES = { idle, curve: curve("quadratic"), plane, clock, timer, stopwatch, quadratic: curve("quadratic"), cubic: curve("cubic"), quartic: curve("quartic"), calculator: keys, storage: cube, notepad: notes, students: rows, documentation: book, credits: three };
const LIVE = new Set(["idle", "clock", "timer", "stopwatch", "quadratic", "cubic", "quartic", "calculator", "storage", "notepad", "documentation", "credits"]);

function stage({ count, put, room, given, now }) {
  const g = chances(count), { figure = "idle", cx = room.width / 2, cy = room.height / 2, r = 200, data = {}, strength = 1, air = 1 } = given, draw = FIGURES[figure] || idle, W = room.width, H = room.height;
  const many = Math.floor(count * 0.84);
  for (let i = 0; i < count; i += 1) {
    // Every first part of the grains is a fair sample: one in six floats in the air.
    if (i % 25 < 21) {
      const n = i - Math.floor(i / 25) * 4 - 0;
      draw(n, g, now, data);
      const delay = 0.32 * g.c[i] + 0.0 * many;
      put(i, cx + out.x * r, cy + out.y * r, out.z, out.light * strength, out.size, out.loose, delay, figure === "stopwatch" || figure === "clock" || figure === "timer" ? 2.2 : 1.5);
    } else put(i, W * (g.a[i] * 1.2 - 0.1), H * (g.b[i] * 1.2 - 0.1), (g.c[i] - 0.3) * 900, (0.05 + 0.2 * g.u[i] ** 2) * air, 0.9 + 0.8 * g.c[i], 11, 0.5 * g.a[i], 0.55);
  }
  stage.live = given.live ?? LIVE.has(figure);
}
stage.live = true;
stage.need = (room, given) => 9000 + 42 * (given.r || 200) + room.width * room.height * 0.004;

export default { stage };
