// The dust of this app: grains that order themselves into rows, columns and links. Runs in the
// worker of the dust (shared/js/field.worker.js).

const GOLD = 0.6180339887498949;
const part = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Something that looks like writing from a little away: the strokes of a line of letters. `u` and `v`
// say which grain of it is asked for. Gives a place along the line and one above or below it.
function writing(seed, long, size, u, v, w) {
  const pitch = size * 0.36, many = Math.max(2, Math.floor(long / pitch)), k = Math.floor(u * many), dice = part(seed * 13.7 + k * 3.1);
  if (dice < 0.13 && k > 1 && k < many - 1) return null; // a space between two words
  const tall = dice > 0.8 ? 1.5 : 1, x = k * pitch;
  if (dice < 0.45) { const a = v * Math.PI * 2; return [x + pitch * 0.42 + Math.cos(a) * pitch * 0.4, Math.sin(a) * size * 0.27]; }
  return [x + pitch * 0.2 + (w - 0.5) * 0.7, (0.5 - v * tall) * size * 0.56];
}

// An endless table that lies on the ground and reaches to the horizon.
let ground = null;
function plane({ count, put, random, room, given }) {
  const { left = 0, level = 0.5, high = 230 } = given, W = room.width, H = room.height;
  const key = [count, W, H, left, level, high].join();
  if (ground?.key !== key) {
    // Laid out once: which column and row each grain belongs to.
    const grains = new Float32Array(count * 5), far = 4600, gap = 104, wide = [90, 250, 150, 210, 120, 270, 180, 140, 230, 160, 200, 130];
    const all = wide.reduce((a, b) => a + b, 0) + wide.length * 60;
    for (let i = 0; i < count; i += 1) {
      const line = i % 9 === 0;
      let x = 0, y = 0, z = 0, light = 0, size = 1.2;
      for (let tries = 0; tries < 6; tries += 1) {
        // Near rows are seen larger, so they need more grains, far ones fewer.
        const t = random(), row = Math.floor((far / gap) * (t ** 2.7 * 0.94 + t * 0.06)); z = -540 + row * gap;
        const near = 1100 / (1100 + z), span = W / near + 400, from = W / 2 - span / 2;
        if (line) { x = from + random() * span; y = 0; z -= gap * 0.5; light = 0.16 + 0.16 * random(); size = 1.2; break; }
        const where = random() * span + from - left, turn = Math.floor(where / all), rest = where - turn * all;
        let c = 0, sum = 0; while (c < wide.length - 1 && rest > sum + wide[c] + 60) { sum += wide[c] + 60; c += 1; }
        const seed = row * 31.7 + c * 7.3 + turn * 91.1, long = wide[c] * (0.4 + 0.6 * part(seed)), got = writing(seed, long, 44, random(), random(), random());
        if (!got) continue;
        x = left + turn * all + sum + got[0]; y = 0; z += got[1];
        light = 0.5 + 0.5 * random(); size = 1.35 + 0.5 * random();
        break;
      }
      grains.set([x, y, z, light, size], i * 5);
    }
    ground = { key, grains };
  }
  const { grains } = ground;
  for (let i = 0; i < count; i += 1) {
    const o = i * 5, z = grains[o + 2], near = 1100 / Math.max(60, 1100 + z), far = Math.max(0, Math.min(1, (z + 540) / 4900));
    put(i, grains[o], H * level + high, z, grains[o + 3] * (1 - far) ** 1.5 * 0.95, grains[o + 4] * (0.7 + 0.42 * near) / near ** 0.62, 0.9, 0.5 * far + 0.3 * random(), 1);
  }
}

// The rows below the real ones: the table goes on as dust, column under column.
function table({ count, put, random, room, given }) {
  const { lefts = [40], widths = [200], kinds = [], high = 40, from = 300, x: left = 0, right = room.width, strength = 1 } = given;
  const W = room.width, H = room.height, rows = Math.max(0, Math.ceil((H + high - from) / high)), columns = lefts.length;
  // How many grains the rows can use. The others lie in the air.
  const used = rows > 0 ? 0.9 : 0;
  for (let i = 0; i < count; i += 1) {
    const u = (i * GOLD) % 1;
    if (u < used) {
      const line = i % 7 === 0, row = Math.floor((random() ** 1.25) * rows), fade = Math.max(0, 1 - row / Math.max(3, rows * 1.04));
      if (line) { const x = left + random() * (right - left); put(i, x, from + (row + 1) * high, 0, 0.3 * fade ** 1.4 * strength * (0.5 + 0.5 * random()), 1, 0.35, random() * 0.25 + row * 0.03, 1.5); continue; }
      const c = Math.floor(random() * columns), seed = row * 17.3 + c * 5.7 + widths[c] * 0.01, box = Math.min(widths[c] - high * 0.9, right - lefts[c] - left);
      const size = high * 0.31, long = Math.min(box, kinds[c] === "number" ? size * (1.1 + 1.4 * part(seed)) : box * (0.32 + 0.5 * part(seed)));
      const got = long > 8 && writing(seed, long, size, random(), random(), random());
      if (got) { put(i, left + lefts[c] + got[0], from + (row + 0.5) * high + got[1], 0, 0.62 * fade ** 1.5 * strength * (0.45 + 0.55 * random()), 1.02 + 0.3 * random(), 0.4, random() * 0.3 + row * 0.03, 1.4); continue; }
    }
    // Loose dust, in front of the page and far behind it.
    const deep = (random() - 0.3) * 900;
    put(i, W * (random() * 1.2 - 0.1), H * (random() * 1.2 - 0.1), deep, 0.04 + 0.17 * random() ** 2, 0.9 + random() * 0.8, 11, random() * 0.6, 0.55);
  }
}
table.need = (room) => 9000 + room.width * room.height * 0.011;

// The lines between tables: grains that run from one key to the other.
function links({ count, put, random, room, given, now }) {
  const { lines = [], at = null } = given, W = room.width, H = room.height, many = lines.length;
  const strand = many ? Math.min(count * 0.8, many * 5 * Math.max(...lines.map(({ points: [a, , , d] }) => Math.hypot(d[0] - a[0], d[1] - a[1])))) : 0;
  for (let i = 0; i < count; i += 1) {
    if (i < strand) {
      const which = i % many, { points: [a, b, c, d], faint } = lines[which], dice = part(i * 0.77), run = i % 4 < many && i % 7 < 2;
      const t = run ? (dice + now * (0.035 + 0.05 * part(i * 1.3))) % 1 : dice, s = 1 - t, w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
      // A strand of a few grains beside each other, closer together where it leaves and arrives.
      const wide = (part(i * 5.3) + part(i * 9.1) - 1) * (1.2 + 5.5 * Math.sin(t * Math.PI));
      const x = a[0] * w[0] + b[0] * w[1] + c[0] * w[2] + d[0] * w[3], y = a[1] * w[0] + b[1] * w[1] + c[1] * w[2] + d[1] * w[3] + wide;
      const light = (faint ? 0.25 : run ? 0.95 : 0.5) * (0.4 + 0.6 * part(i * 2.1)) * (at == null || at === which ? 1 : 0.35);
      put(i, x, y, 0, at === which ? -light : light, run ? 1.6 : 1.1, run ? 1.1 : 0.6, 0.12 * dice, run ? 4 : 1.6);
      continue;
    }
    put(i, W * (random() * 1.2 - 0.1), H * (random() * 1.2 - 0.1), (random() - 0.3) * 900, 0.04 + 0.15 * random() ** 2, 0.9 + random() * 0.8, 11, random() * 0.6, 0.55);
  }
}
links.live = true;
links.need = (room, given) => 7000 + 900 * (given.lines?.length || 0);

// Nothing to order: the dust drifts.
function loose({ count, put, random, room }) {
  for (let i = 0; i < count; i += 1) put(i, room.width * (random() * 1.2 - 0.1), room.height * (random() * 1.2 - 0.1), (random() - 0.3) * 900, 0.04 + 0.2 * random() ** 2, 0.9 + random() * 0.9, 12, random() * 0.7, 0.55);
}
loose.need = (room) => 5000 + room.width * room.height * 0.004;

export default { plane, table, links, loose };
