// The dust of this app: the estate as a woven star that divides into its shares, what is taken off it
// as loose rings around, a line of dust to everyone who receives something, and the same pattern very
// faintly over the whole window. Runs in the worker of the dust (shared/js/field.worker.js).
import { around, middle } from "./pattern.js";

const FULL = Math.PI * 2, GOLD = 0.6180339887498949;
const near = (now, to, much) => to + (now - to) * much;
const soft = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Which grain belongs where never changes. Every first part of them is a fair sample of all, so that
// a small window or a slow computer can do with fewer.
const KINDS = [["star", 0.34], ["fill", 0.12], ["rim", 0.05], ["rings", 0.07], ["lines", 0.07], ["far", 0.32], ["loose", 0.03]];
let home = null, wide = "";
const along = (lines) => { const ends = []; let sum = 0; for (const [a, b, c, d] of lines) { sum += Math.hypot(c - a, d - b); ends.push(sum); } return { lines, ends, sum }; };
const on = ({ lines, ends, sum }, t) => { const goal = t * sum; let lo = 0, hi = ends.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (ends[mid] < goal) lo = mid + 1; else hi = mid; } const [a, b, c, d] = lines[lo], long = Math.hypot(c - a, d - b), s = long ? 1 - (ends[lo] - goal) / long : 0; return [a + (c - a) * s, b + (d - b) * s]; };
function lay(count, random) {
  if (home?.count === count) return home;
  const kind = new Uint8Array(count), x = new Float32Array(count), y = new Float32Array(count), turn = new Float32Array(count), away = new Float32Array(count), dice = new Float32Array(count), nth = new Uint32Array(count);
  const star = along(middle(0.036));
  const numbers = KINDS.map(() => 0), edges = []; let sum = 0;
  for (const [, part] of KINDS) edges.push(sum += part);
  for (let i = 0; i < count; i += 1) {
    const u = (i * GOLD) % 1; let k = 0; while (k < KINDS.length - 1 && u >= edges[k]) k += 1;
    const n = nth[i] = numbers[k]++; kind[i] = k; dice[i] = random();
    const t = (n * GOLD) % 1;
    if (k === 0) [x[i], y[i]] = on(star, t);
    else { const r = Math.sqrt(0.075 + 0.925 * random()), a = random() * FULL; x[i] = r * Math.cos(a); y[i] = r * Math.sin(a); }
    turn[i] = (Math.atan2(y[i], x[i]) + FULL) % FULL; away[i] = Math.hypot(x[i], y[i]);
  }
  wide = "";
  return (home = { count, kind, x, y, turn, away, dice, nth });
}
// The pattern around the star reaches as far as the window does.
function layFar(g, box) {
  const key = box.map((one) => one.toFixed(2)).join();
  if (key === wide) return;
  wide = key;
  const lines = around(box, 0.036).filter(([a, b, c, d]) => Math.max(Math.hypot(a, b), Math.hypot(c, d)) > 1.02), far = along(lines);
  for (let i = 0; i < g.count; i += 1) if (g.kind[i] === 5) { [g.x[i], g.y[i]] = on(far, (g.nth[i] * GOLD) % 1); g.away[i] = Math.hypot(g.x[i], g.y[i]); }
}

// What the picture shows at this moment. It heads for what is asked of it.
const seen = { size: {}, glow: {}, rings: [0, 0, 0, 0], ring: [0, 0, 0, 0], empty: 0, start: 0, some: 0, split: 0, over: 0, dim: 0 };
let before = null, first = true;

function estate({ count, put, random, room, given, now }) {
  const { order, sectors = {}, left = 0, start = 0, cx, cy, radius: R, rings = [0, 0, 0, 0], lines = {}, at = null, quietly = [], still = false, nothing = false, ring = -1 } = given;
  const g = lay(count, random);
  layFar(g, [-cx / R, -cy / R, (room.width - cx) / R, (room.height - cy) / R]);
  const dt = before == null ? 0.016 : Math.min(0.05, Math.max(0.001, now - before));
  before = now;
  const jump = first || still, slow = jump ? 0 : Math.exp(-dt * 6.5), quick = jump ? 0 : Math.exp(-dt * 11);
  let moves = 0;
  const go = (hold, key, to, much) => { const next = near(hold[key] ?? (much ? 0 : to), to, much), off = Math.abs(next - to); hold[key] = off < 4e-4 ? to : next; moves = Math.max(moves, off); return hold[key]; };

  // The sizes of the shares, and where one ends and the next begins.
  const names = [...order, "nobody"], sizes = names.map((who) => go(seen.size, who, who === "nobody" ? left : sectors[who]?.share || 0, slow));
  const all = sizes.reduce((a, b) => a + b, 0), some = names.filter((who, i) => sizes[i] > 0.002).length;
  let turnTo = start; while (turnTo - seen.start > Math.PI) turnTo -= FULL; while (turnTo - seen.start < -Math.PI) turnTo += FULL;
  const from = go(seen, "start", turnTo, slow);
  const apart = go(seen, "split", some > 1 ? 1 : 0, slow), dim = go(seen, "dim", at || ring >= 0 ? 1 : 0, quick), empty = go(seen, "empty", nothing ? 1 : 0, slow), over = go(seen, "over", Math.min(1, given.over || 0), slow);
  const lit = [0, 1, 2, 3].map((k) => go(seen.ring, k, ring === k ? 1 : 0, quick));
  const parts = [];
  let a = from;
  names.forEach((who, i) => {
    const wide = all > 1e-6 ? (sizes[i] / all) * FULL : 0, glow = go(seen.glow, who, at === who ? 1 : 0, quick);
    if (wide > 1e-4) parts.push({ tone: parts.length % 2 ? 0.62 : 1, who, from: a, wide, mid: a + wide / 2, x: Math.cos(a + wide / 2), y: Math.sin(a + wide / 2), many: sectors[who]?.count || 1, glow, none: who === "nobody" });
    a += wide;
  });
  if (parts.length > 2 && parts.length % 2) parts[parts.length - 1].tone = 0.8;
  // What is taken off lies around the star, each ring as large as its part of the wealth.
  const off = rings.map((one, i) => go(seen.rings, i, one, slow)), rest = Math.max(0, 1 - off.reduce((p, q) => p + q, 0));
  const inner = R * Math.sqrt(rest), bounds = []; let edge = rest;
  for (const one of off) { bounds.push([Math.sqrt(edge), Math.sqrt(edge + one), one]); edge += one; }
  const step = R * 0.05 * apart, cut = Math.max(1.6, R * 0.009);

  // A line sets out where the share is nearest to whoever it goes to.
  const leaves = (part, face) => {
    const room = Math.max(0, part.wide / 2 - Math.min(0.13, part.wide * 0.2)), off = ((face - part.mid) % FULL + FULL + Math.PI) % FULL - Math.PI, turn = part.mid + Math.max(-room, Math.min(room, off));
    return turn;
  };
  for (let i = 0; i < count; i += 1) {
    const kind = g.kind[i], dice = g.dice[i], bright = 0.45 + 0.55 * dice, late = first ? g.away[i] * 0.34 + dice * 0.35 : 0;
    if (kind <= 2) {
      // The star itself, a little dust in its fields, and its rim.
      let x, y, light, size = 1.05 + 0.55 * dice, loose = 0.45, turn = g.turn[i];
      if (kind === 0) { x = g.x[i]; y = g.y[i]; light = 0.95 * bright; }
      else if (kind === 1) { x = g.x[i]; y = g.y[i]; light = 0.4 * bright; loose = 2.2; size = 0.95; }
      else if (over > 0.002 && g.nth[i] % 2) {
        // The shares are more than the whole: so much more goes round once again, further out.
        const a = from + ((g.nth[i] * GOLD) % 1) * FULL * over, r = R * 1.135 + step;
        put(i, cx + r * Math.cos(a), cy + r * Math.sin(a), 0, 0.85 * bright * (1 - 0.5 * dim), 1.2, 0.4, late, first ? 1 : 2.4);
        continue;
      } else { const r = 1.045 + (g.nth[i] % 2) * 0.018; turn = ((g.nth[i] * GOLD) % 1) * FULL; x = r * Math.cos(turn); y = r * Math.sin(turn); light = 0.8 * bright; loose = 0.3; }
      const r = Math.hypot(x, y);
      let px = x * inner, py = y * inner;
      if (parts.length) {
        const w = ((turn - from) % FULL + FULL) % FULL;
        let part = parts[parts.length - 1], begins = 0;
        for (const one of parts) { if (w < begins + one.wide) { part = one; break; } begins += one.wide; }
        begins = part.from - from;
        const in1 = w - begins, in2 = part.wide - in1, close = Math.min(in1, in2) * r * inner;
        if (some > 1 && close < cut) light *= 1 - apart;
        // Several people in a group: thin lines between them.
        if (part.many > 1 && !part.none && (part.wide / part.many) * inner > 14) { const one = part.wide / part.many, k = Math.round(in1 / one); if (k > 0 && k < part.many && Math.abs(in1 - k * one) * r * inner < cut * 0.8) light *= 0.05; }
        px += part.x * step; py += part.y * step;
        if (part.none) { loose = 7 + 9 * dice; light *= 0.34; }
        light *= (1 - (1 - part.tone) * apart * (1 - part.glow)) * (1 - 0.62 * dim * (1 - part.glow));
        if (part.glow > dice) light = -Math.min(1, light * 1.25);
      }
      if (empty > 0.001) {
        // Nothing is left to divide: no star, only dust where it would have been.
        const far = R * 1.02 * Math.sqrt((g.nth[i] * 0.7548776662466927) % 1), to = turn * 7.3 + dice * FULL;
        px += (far * Math.cos(to) - px) * empty; py += (far * Math.sin(to) - py) * empty; loose += 7 * empty; light *= 1 - 0.62 * empty;
      }
      put(i, cx + px, cy + py, 0, light, size, loose, late, first ? 1 : 2.4);
    } else if (kind === 3) {
      const k = g.nth[i] % 4, [r0, r1, one] = bounds[k], a0 = ((g.nth[i] * GOLD) % 1) * FULL + now * 0;
      if (one > 0.0015) {
        const thin = (r1 - r0) * R, r = R * (r0 + (r1 - r0) * dice) + step + R * 0.075 + thin * 0.12 + k * 2.5;
        put(i, cx + r * Math.cos(a0), cy + r * Math.sin(a0), 0, lit[k] > dice ? -0.95 * bright : 0.7 * bright * (1 - 0.5 * dim), 1.15, 2.4 + Math.min(5, thin * 0.1), late, 1.3);
      } else { const r = inner * (1.045 + (g.nth[i] % 3 === 0 ? 0.018 : 0)); put(i, cx + r * Math.cos(a0), cy + r * Math.sin(a0), 0, 0.12 * bright * (1 - empty), 1, 0.4, late, 1.3); }
    } else if (kind === 4) {
      // From a share to whoever receives it. Without a line to go to, a grain lies in the star.
      const who = order[g.nth[i] % order.length], line = lines[who];
      const t = (Math.floor(g.nth[i] / order.length) * GOLD) % 1;
      if (line) {
        const part = parts.find((one) => one.who === who);
        const [x, y] = follow(line, t, part ? leaves(part, line.face) : line.face, part ? [part.x * step, part.y * step] : [0, 0], cx, cy, Math.max(inner, R * 0.3));
        const glow = part?.glow || 0, light = (line.faint ? 0.2 : 0.72) * bright * (1 - 0.5 * dim * (1 - glow)) * (1 - empty);
        put(i, x, y, 0, glow > dice ? -Math.min(1, light * 1.3) : light, 1.15, 0.75, first ? 1.1 + t * 0.5 : t * 0.22, 1.5);
      } else { const wide = Math.max(inner, R * empty); put(i, cx + g.x[i] * wide, cy + g.y[i] * wide, 0, 0.12 * bright, 0.9, 2.4 + 6 * empty, late, 1.6); }
    } else if (kind === 5) {
      const x = cx + g.x[i] * R, y = cy + g.y[i] * R, r = g.away[i];
      let light = r < 1.06 ? 0 : 0.4 * bright * (1 - soft(1.1, 4.4, r));
      if (x < -20 || y < -20 || x > room.width + 20 || y > room.height + 20) light = 0;
      for (const [l, t, w, h] of quietly) if (light && x > l && x < l + w && y > t && y < t + h) light *= 0.16;
      put(i, x, y, 0, light, 1.15, 0.5, late, 1);
    } else {
      put(i, random() * room.width, random() * room.height, (random() - 0.35) * 800, 0.08 + random() * 0.26, 0.9 + random() * 0.9, 12, random() * 0.6, 0.6);
    }
  }
  first = false;
  estate.live = moves > 5e-4;
}
estate.live = true;
estate.need = (room, given) => 30000 + 95 * (given.radius || 200) + room.width * room.height * 0.014;

// From the star to a ring: round the star, never across it, and out to the ring on the way. Then,
// for some, along a soft line of four points to the next ring.
function follow({ to, end, more, face }, t, leave, shift, cx, cy, inner) {
  if (more) { if (t > 0.5) { const s = t * 2 - 1, o = 1 - s, w = [o * o * o, 3 * o * o * s, 3 * o * s * s, s * s * s]; return [0, 1].map((k) => more[0][k] * w[0] + more[1][k] * w[1] + more[2][k] * w[2] + more[3][k] * w[3]); } t *= 2; }
  const far = Math.hypot(to[0] - cx, to[1] - cy) - end, off = ((face - leave) % FULL + FULL + Math.PI) % FULL - Math.PI;
  const a = leave + off * soft(0.04, 0.96, t), r = inner * 1.075 + (far - inner * 1.075) * t;
  return [cx + r * Math.cos(a) + shift[0] * (1 - t), cy + r * Math.sin(a) + shift[1] * (1 - t)];
}

export default { estate };
