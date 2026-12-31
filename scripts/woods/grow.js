// Spruces, grown twig by twig. Lengths are in shares of the height of the tree.
// Each is a list of cards: a card is a spray of twigs, with its stem, the way it points, its width and its size.
export function dice(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mix = (a, b, k) => a + (b - a) * k;
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// `wide`: how far the lowest branches reach. `bare`: where the crown begins. `thin`: how much is missing.
// `droop`: how much the branches hang. `size`: how large a spray is. `keep`: how many of them are left, for far away.
export function spruce({ seed, wide = 0.17, bare = 0.1, thin = 0.1, droop = 0.5, size = 0.0245, whorls = 58, keep = 1 }) {
  if (keep < 0.1) return faraway({ seed, wide, bare, thin, droop, whorls: Math.round(whorls * (keep < 0.03 ? 0.36 : 0.56)) });
  const r = dice(seed), cards = [], wood = [];
  const lean = [(r() - 0.5) * 0.03, (r() - 0.5) * 0.03], bow = [(r() - 0.5) * 0.02, (r() - 0.5) * 0.02];
  const stem = (t) => [lean[0] * t + bow[0] * Math.sin(t * 5), t, lean[1] * t + bow[1] * Math.sin(t * 4 + 1)];
  const thick = (t) => 0.0105 * (1 - t) ** 0.9 + 0.0006;
  for (let i = 0; i < 24; i += 1) wood.push([stem(i / 24), stem((i + 1) / 24), thick(i / 24), thick((i + 1) / 24)]);
  const lumps = Array.from({ length: 5 }, () => [r() * 6.28, r() * 9, 0.1 + r() * 0.16]); // one side fuller than another
  const add = (at, along, over, s, inner) => {
    if (r() > keep) return;
    const grown = s * (keep < 1 ? 0.9 / Math.sqrt(keep) : 1);
    cards.push({ at, along, over, size: grown, which: Math.floor(r() * 3.35), inner });
  };
  for (let w = 0; w < whorls; w += 1) {
    const t = bare + (1 - bare) * ((w + r() * 0.7) / whorls) ** 0.92;
    if (t > 0.985) continue;
    const up = (t - bare) / (1 - bare), many = Math.round(mix(7.5, 4, up) + r() * 1.5), turn = r() * 6.28;
    // The outline: full below, a slender spire on top, and the very lowest branches shorter in the shade.
    const reach = wide * (1 - up) ** 0.98 * Math.min(1, 0.62 + up * 3.4) + 0.004, small = Math.min(1, 0.42 + reach * 9);
    for (let b = 0; b < many; b += 1) {
      if (r() < thin) continue;
      const a = turn + (b / many) * 6.2832 + (r() - 0.5) * 0.7;
      const full = lumps.reduce((sum, [from, k, much]) => sum + Math.sin(a + from + t * k) * much, 1);
      const long = reach * mix(0.62, 1.16, r()) * Math.max(0.45, full), foot = stem(t - (r() * 0.4) / whorls);
      // At the top they point up, in the middle out, below they hang. The tips turn up again.
      const rise = mix(-0.36 - droop * 0.6, 0.8, up ** 2.2) + (r() - 0.5) * 0.22, tip = 0.24 + droop * 0.3;
      const out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)];
      const swing = (r() - 0.5) * 0.35;
      const point = (k) => { const d = long * k; return [foot[0] + out[0] * d + side[0] * swing * d * k, foot[1] + long * (rise * k + tip * k * k * k - droop * 0.35 * k * (1 - k)), foot[2] + out[2] * d + side[2] * swing * d * k]; };
      const steps = Math.max(2, Math.round(long / (size * small * 0.34)));
      wood.push([foot, point(0.6), 0.0016, 0.0008]);
      for (let n = 0; n < steps; n += 1) {
        const k = (n + 0.45 + r() * 0.4) / steps, here = point(k), next = point(Math.min(1, k + 0.05)), ahead = unit([next[0] - here[0], next[1] - here[1], next[2] - here[2]]);
        if (k < 0.1 && r() < 0.6) continue; // bare near the trunk
        const spread = mix(1.05, 0.55, k), s = size * small * mix(1.12, 0.72, k) * mix(0.72, 1.2, r());
        for (const hand of [-1, 1]) {
          const hang = -droop * mix(0.95, 0.35, k) * mix(0.4, 1.3, r()) + 0.04, sideways = unit(cross([0, 1, 0], ahead));
          const along = unit([0, 1, 2].map((i) => ahead[i] * Math.cos(spread) + sideways[i] * hand * Math.sin(spread) + (i === 1 ? hang : 0)));
          const roll = (r() - 0.5) * 1.9, flat = unit(cross(along, [0, 1, 0])), stand = cross(flat, along);
          add(here, along, unit([0, 1, 2].map((i) => flat[i] * Math.cos(roll) + stand[i] * Math.sin(roll))), s, k);
        }
        if (r() < 0.6) { const flat = unit(cross(ahead, [0, 1, 0])), roll = (r() - 0.5) * 2.4, stand = cross(flat, ahead); add(here, ahead, unit([0, 1, 2].map((i) => flat[i] * Math.cos(roll) + stand[i] * Math.sin(roll))), s * 1.05, k); }
      }
      const end = point(0.93), ahead = unit([0, 1, 2].map((i) => point(1)[i] - point(0.9)[i]));
      add(end, ahead, unit(cross(ahead, [0.2, 1, 0.1])), size * small * 0.85, 1);
    }
  }
  for (let i = 0; i < 16; i += 1) { const t = 0.92 + (0.074 * i) / 16, a = i * 2.4, open = mix(0.75, 0.12, i / 16), along = unit([Math.cos(a) * open, 0.8, Math.sin(a) * open]); add(stem(t), along, unit(cross(along, [Math.sin(a), 0.1, Math.cos(a)])), size * mix(0.5, 0.42, i / 16) / (keep < 1 ? 0.9 / Math.sqrt(keep) : 1) * 1.1, 0.8); }
  return { cards, wood };
}

// Seen from far: each branch is one spray, hanging down at the bottom and pointing up at the top.
function faraway({ seed, wide, bare, thin, droop, whorls }) {
  const r = dice(seed), cards = [], wood = [[[0, 0, 0], [0, 0.96, 0], 0.009, 0.001]], lump = r() * 6.28;
  for (let w = 0; w < whorls; w += 1) {
    const up = ((w + r() * 0.7) / whorls) ** 0.92, t = bare + (0.985 - bare) * up, many = up > 0.8 ? 4 : 6, turn = r() * 6.28;
    const reach = wide * (1 - up) ** 0.98 * Math.min(1, 0.62 + up * 3.4) + 0.012;
    for (let b = 0; b < many; b += 1) {
      if (r() < thin * 0.8) continue;
      const a = turn + (b / many) * 6.2832 + (r() - 0.5) * 0.6, long = reach * mix(0.72, 1.3, r()) * (1 + 0.2 * Math.sin(a + lump + t * 5));
      const rise = mix(-0.4 - droop * 0.6, 1.5, up ** 2.4) + (r() - 0.5) * 0.3, along = unit([Math.cos(a), rise, Math.sin(a)]), roll = (r() - 0.5) * 1.5, flat = unit(cross(along, [0, 1, 0])), stand = cross(flat, along);
      cards.push({ at: [0, t, 0], along, over: unit([0, 1, 2].map((i) => flat[i] * Math.cos(roll) + stand[i] * Math.sin(roll))), size: long * 1.12, which: Math.floor(r() * 3), inner: 0.75 });
    }
  }
  for (let i = 0; i < 3; i += 1) { const a = i * 1.05; cards.push({ at: [0, 0.93, 0], along: [0, 1, 0], over: [Math.cos(a), 0, Math.sin(a)], size: 0.05, which: i, inner: 1 }); }
  return { cards, wood };
}

// What the graphics card needs: four corners for each card and for each piece of wood.
// place, picture, direction it faces, and how it moves (how far out on a branch).
export function mesh({ cards, wood }) {
  const n = cards.length + wood.length * 2, place = new Float32Array(n * 12), face = new Float32Array(n * 12), pic = new Float32Array(n * 12), index = new Uint32Array(n * 6);
  let q = 0;
  const quad = (corners, normals, pics) => {
    for (let c = 0; c < 4; c += 1) { place.set(corners[c], (q * 4 + c) * 3); face.set(normals[c], (q * 4 + c) * 3); pic.set(pics[c], (q * 4 + c) * 3); }
    index.set([0, 1, 2, 2, 1, 3].map((i) => i + q * 4), q * 6); q += 1;
  };
  for (const { at, along, over, size, which, inner } of cards) {
    const flat = cross(over, along), out = unit([at[0], 0.12, at[2]]), normal = unit([0, 1, 2].map((i) => flat[i] * (flat[1] < 0 ? -1 : 1) * 0.75 + out[i] * 0.55));
    const u = which % 2, v = which >> 1, corner = (x, y) => [0, 1, 2].map((i) => at[i] + over[i] * (x - 0.5) * size + along[i] * (y - 0.03) * size);
    // Round over its width, so that light changes across it.
    const bent = (x) => unit([0, 1, 2].map((i) => normal[i] + over[i] * (x - 0.5) * 0.9));
    quad([corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)], [bent(0), bent(1), bent(0), bent(1)], [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [(u + 0.004 + x * 0.992) / 2, 1 - (v + 1 - (0.004 + y * 0.992)) / 2, inner]));
  }
  for (const [a, b, ra, rb] of wood) for (const way of [[1, 0, 0], [0, 0, 1]]) {
    const other = way[0] ? [0, 0, 1] : [1, 0, 0];
    quad([a.map((x, i) => x - way[i] * ra), a.map((x, i) => x + way[i] * ra), b.map((x, i) => x - way[i] * rb), b.map((x, i) => x + way[i] * rb)], [-1, 1, -1, 1].map((s) => unit(way.map((x, i) => x * s + other[i] * 0.3))), Array(4).fill([0, 0, -1]));
  }
  return { place, face, pic, index, quads: n };
}
