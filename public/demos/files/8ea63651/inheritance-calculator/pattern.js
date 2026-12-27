// The star pattern of the estate, worked out like the old craftsmen did it: the plane is laid out in
// figures of twelve, six and four sides, and from the middle of every side two bands set out at the
// same angle. Where they meet they turn or pass over and under each other, always in turn.
//
// A length of 1 is from the middle of a figure of twelve to the middle of its side. All fixed shares
// of the rules are multiples of 1/24, and the star in the middle has twelve points: half a point each.

const RAD = Math.PI / 180;
const at = (r, turn) => [r * Math.cos(turn * RAD), r * Math.sin(turn * RAD)];
const SIDE = 2 * Math.tan(15 * RAD); // of every figure
const LEAN = 30; // of the bands, away from straight ahead

// The bands of one figure around (0, 0), each as [points]. All run the same way round.
function star(sides, reach, rich) {
  const step = 360 / sides, bands = [];
  for (let i = 0; i < sides; i += 1) {
    const from = i * step;
    if (rich) bands.push([at(reach, from), at(reach * 0.51764, from + 45), at(reach * 0.51764, from + 165), at(reach, from + 210)]);
    else bands.push([at(reach, from), at((reach * Math.sin(LEAN * RAD)) / Math.sin((180 / sides + LEAN) * RAD), from + step / 2), at(reach, from + step)]);
  }
  return bands;
}

const minus = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const unit = (a) => { const l = Math.hypot(a[0], a[1]); return [a[0] / l, a[1] / l]; };
const meet = (p, d, q, e) => { const t = cross(minus(q, p), e) / cross(d, e); return [p[0] + d[0] * t, p[1] + d[1] * t]; };

// One edge of a band, `off` to the side of its middle.
function beside(points, off) {
  const ways = points.slice(1).map((p, i) => unit(minus(p, points[i]))), out = [];
  const shift = (p, d) => [p[0] - d[1] * off, p[1] + d[0] * off];
  points.forEach((p, i) => {
    if (i === 0) out.push(shift(p, ways[0])); else if (i === points.length - 1) out.push(shift(p, ways[i - 1]));
    else out.push(meet(shift(p, ways[i - 1]), ways[i - 1], shift(p, ways[i]), ways[i]));
  });
  return out;
}

// Both edges of all bands of a figure, interrupted where another band lies above.
function woven(bands, wide, reach, levels) {
  const half = wide / 2, room = half * 1.7, out = [];
  // Counted from the rim inwards a band lies above, below, above … and on its way out the other way round.
  const level = (p) => { const r = Math.hypot(p[0], p[1]); let best = 0; levels.forEach((one, i) => { if (Math.abs(one - r) < Math.abs(levels[best] - r)) best = i; }); return best; };
  const parts = bands.map((points) => points.slice(1).map((p, i) => ({ p: points[i], q: p, d: unit(minus(p, points[i])), long: Math.hypot(...minus(p, points[i])) })));
  const covers = parts.map((mine, a) => mine.map((one) => {
    const list = [];
    parts.forEach((others, b) => { if (a !== b) for (const other of others) {
      const turn = cross(one.d, other.d);
      if (Math.abs(turn) < 0.05) continue;
      const m = meet(one.p, one.d, other.p, other.d), t = dot(minus(m, one.p), one.d), u = dot(minus(m, other.p), other.d);
      if (t < -1e-6 || t > one.long + 1e-6 || u < -1e-6 || u > other.long + 1e-6) continue;
      const inward = dot(one.d, m) < 0;
      if (inward !== (level(m) % 2 === 0)) list.push({ m, d: other.d });
    } });
    return list;
  }));
  bands.forEach((points, a) => {
    for (const off of [-half, half]) {
      const edge = beside(points, off);
      for (let i = 0; i + 1 < edge.length; i += 1) {
        const p = edge[i], d = unit(minus(edge[i + 1], p)), long = Math.hypot(...minus(edge[i + 1], p));
        let left = [[0, long]];
        // The band above may lie across the bend, so the covers of the whole band count.
        for (const { m, d: e } of covers[a].flat()) {
          const slope = cross(e, d), base = cross(e, minus(p, m));
          if (Math.abs(slope) < 1e-6) continue;
          const [from, to] = [(-room - base) / slope, (room - base) / slope].sort((x, y) => x - y);
          const mid = p[0] + (d[0] * (from + to)) / 2 - m[0], up = p[1] + (d[1] * (from + to)) / 2 - m[1];
          if (Math.hypot(mid, up) > wide * 3) continue;
          left = left.flatMap(([x, y]) => [[x, Math.min(y, from)], [Math.max(x, to), y]].filter(([x1, y1]) => y1 - x1 > wide * 0.12));
        }
        for (const [x, y] of left) out.push([p[0] + d[0] * x, p[1] + d[1] * x, p[0] + d[0] * y, p[1] + d[1] * y]);
      }
    }
  });
  return out;
}

const RICH = [1, 0.70711, 0.57735, 0.51764, 0.36603, 0.29886, 0.26795];

// The star in the middle, as lines [x0, y0, x1, y1].
export const middle = (wide = 0.034) => woven(star(12, 1, true), wide, 1, RICH);

// Everything around it that lies in a window: [left, top, right, bottom], seen from the middle.
export function around([left, top, right, bottom], wide = 0.034, rich = false) {
  const gap = 2 + SIDE, out = [], high = (gap * Math.sqrt(3)) / 2;
  const twelve = rich ? middle(wide) : woven(star(12, 1, false), wide, 1, [1]);
  const four = woven(star(4, SIDE / 2, false), wide, SIDE / 2, [SIDE / 2]);
  const six = woven(star(6, (SIDE * Math.sqrt(3)) / 2, false), wide, (SIDE * Math.sqrt(3)) / 2, [(SIDE * Math.sqrt(3)) / 2]);
  const place = (lines, x, y, turn) => {
    const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD);
    for (const [a, b, d, e] of lines) out.push([x + a * c - b * s, y + a * s + b * c, x + d * c - e * s, y + d * s + e * c]);
  };
  for (let k = Math.floor(top / high) - 1; k <= Math.ceil(bottom / high) + 1; k += 1) for (let i = Math.floor(left / gap - k / 2) - 1; i <= Math.ceil(right / gap - k / 2) + 1; i += 1) {
    const x = gap * (i + k / 2), y = high * k;
    if (i || k) place(twelve, x, y, 0);
    for (const turn of [0, 60, 120]) { const [dx, dy] = at(gap / 2, turn); place(four, x + dx, y + dy, turn); }
    for (const turn of [30, 90]) { const [dx, dy] = at(1 + (SIDE * Math.sqrt(3)) / 2, turn); place(six, x + dx, y + dy, 30); }
  }
  return out.filter(([a, b, d, e]) => Math.max(a, d) > left && Math.min(a, d) < right && Math.max(b, e) > top && Math.min(b, e) < bottom);
}
