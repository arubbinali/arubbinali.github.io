// The film of the Query Visualizer. picture(t) draws the second t, always the same way, so it can be drawn in any order and at any speed.
import { D, HIGH, K, LENS, TURN, WIDE, bitmap, canvas, develop, drawn, glow, grainUniforms, loadSky, motesAt, partOf, seeds, moved, shadow, sheet, sparks, v3, watch, word } from "../draw.js";
const { texture, points } = K;

// ---- Numbers that move
const clamp = (x) => Math.min(1, Math.max(0, x)), mix = (a, b, k) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : a + (b - a) * k);
const ramp = (t, from, long) => clamp((t - from) / long);
const soft = (x) => x * x * x * (x * (6 * x - 15) + 10), out = (x) => 1 - (1 - x) ** 4, glide = (x) => { const a = soft(x), b = out(x); return a + (b - a) * 0.45; };
const between = (t, from, to, come = 0.5, go = 0.45) => soft(ramp(t, from, come)) * (1 - soft(ramp(t, to, go)));
const pulse = (t, at, long) => (t < at ? 0 : Math.exp(-(t - at) / long) * clamp((t - at) / 0.03));
const track = (t, first, moves) => { let v = first; for (const [at, to, long, ease = soft] of moves) { if (t <= at) break; v = mix(v, to, ease(ramp(t, at, long))); } return v; };
const chance = (i, k = 1) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// ---- Pictures of the real app
const marks = await (await fetch(new URL("./cut/marks.json", import.meta.url))).json(), pics = {}, faint = {}, inks = {};
const names = ["dml-0", "dml-1", "dml-2", "dml-3", "dql-0", "dql-1", "dql-2", "dql-3", "dql-4", "tab-0", "tab-1", "tab-2"].map((n) => `win-${n}`);
for (const [name, many] of Object.entries(marks.typed)) for (let i = 0; i < many; i += 1) names.push(`key-${name}-${String(i).padStart(3, "0")}`);
names.push(...Object.keys(marks.pieces));
const last = (name) => `key-${name}-${String(marks.typed[name] - 1).padStart(3, "0")}`, INK = [..."abcdtu"].map(last).concat("table-dml-1", "table-dml-3", "error", "chosen", "list", "table-dql-3", "table-dql-4", "description", "tables", "pick-tables-2");
const small = new OffscreenCanvas(1280, 720).getContext("2d", { willReadFrequently: true });
await Promise.all([loadSky(), ...["500", "600", "700"].map((w) => document.fonts.load(`${w} 40px Montserrat`, "Query"))]);
for (let i = 0; i < names.length; i += 12) await Promise.all(names.slice(i, i + 12).map(async (name) => {
  const one = await bitmap(new URL(`./cut/${name}.webp`, import.meta.url)); pics[name] = texture(one);
  if (["win-dml-0", "win-dml-3", "win-dql-4", "win-tab-2"].includes(name)) { small.drawImage(one, 0, 0, 1280, 720); const p = small.getImageData(0, 0, 1280, 720).data, l = new Uint8Array(1280 * 720); for (let k = 0; k < l.length; k += 1) l[k] = p[k * 4 + 1]; faint[name] = l; }
  if (INK.includes(name)) { // where its letters are, for the dust
    const wide = Math.min(1300, one.width), high = Math.round((one.height * wide) / one.width), pen = new OffscreenCanvas(wide, high).getContext("2d", { willReadFrequently: true }); pen.drawImage(one, 0, 0, wide, high);
    const p = pen.getImageData(0, 0, wide, high).data, all = []; for (let i = 0; i < wide * high; i += 1) if (p[i * 4 + 1] > 125) all.push([((i % wide) + 0.5) / wide, (Math.floor(i / wide) + 0.5) / high]); inks[name] = all;
  }
  one.close();
}));

// ---- The space: three windows beside each other. One is 16 wide and 9 high; 1560 by 877.5 in the app's own measure.
const APP = [1560, 877.5], light = (r, g, b) => [r, g, b].map((x) => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), BOX = light(29, 30, 30), ERROR = [1, 0.33, 0.26], MINT = [0, 1, 0.87];
const windows = [0, 1, 2].map((k) => { const turn = 0, c = [k * 17.5, 0, 0]; return { c, r: [8 * Math.cos(turn), 0, 8 * Math.sin(turn)], u: [0, 4.5, 0] }; });
const front = (k, { away = 15.4, yaw = 0, pitch = 0, x = 0, y = 0 } = {}) => { const c = windows[k].c; return [c[0] + x + away * Math.sin(yaw) * Math.cos(pitch), c[1] + y + away * Math.sin(pitch), c[2] + away * Math.cos(yaw) * Math.cos(pitch), c[0] + x, c[1] + y, c[2]]; };
const HERO = [-13.2, 2.6, 24.6, 6.9, -1.9, 0]; // all three windows, whole

// ---- When things happen
const typist = (name, start, rate) => { const at = []; let t = start; for (let i = 1; i < marks.typed[name]; i += 1) { at.push(t); t += (0.7 + 0.6 * chance(i, name.charCodeAt(0))) / rate; } return { name, at, start, end: at[at.length - 1] }; };
const T = { break: 0.35, title: 1.7, form: 2.95 };
T.lift = 4.8;
const a = typist("a", T.lift + 0.78, 15.5); T.enter1 = a.end + 0.32;
T.up1 = T.enter1 + 3.1; const b = typist("b", T.up1 + 0.75, 15); T.enter2 = b.end + 0.32;
T.up2 = T.enter2 + 2.6; const c = { name: "c", start: T.up2 + 0.2, at: [0, 0.12, 0.24, 0.36, 0.48].map((x) => T.up2 + 0.85 + x) }; c.at.push(T.up2 + 1.72); c.end = c.at[5]; T.enter3 = c.end + 0.42;
T.back1 = T.enter3 + 3.4; T.fly1 = T.back1 + 0.3;
const d = typist("d", T.fly1 + 2.0, 11); T.enter4 = d.end + 0.3; T.click = T.enter4 + 1.5; T.swapA = T.click + 1.75;
const e = typist("t", T.swapA + 0.5, 11); T.enter5 = e.end + 0.3; T.swapB = T.enter5 + 1.75;
const u = typist("u", T.swapB + 0.5, 17); T.enter6 = u.end + 0.5;
T.back2 = T.enter6 + 2.9; T.fly2 = T.back2 + 0.3;
T.pick1 = T.fly2 + 2.0; T.pick2 = T.pick1 + 0.85; T.back3 = T.pick2 + 3.6; T.pull = T.back3 + 0.3; T.last = T.pull + 1.45;
const LONG = Math.round((T.last + 3.3) * 60) / 60;

// ---- The camera
function camera(t) {
  const sway = (k) => Math.sin(TURN * (t / LONG) * k[0] + k[1]) * k[2];
  const p = track(t, HERO, [[T.break + 1.0, front(0, { away: 19, yaw: -0.16, pitch: 0.05 }), 1.5], [T.form + 0.3, front(0, { away: 15.5, yaw: -0.03, pitch: 0.015 }), 1.9], [T.lift + 0.2, front(0, { away: 16.4, yaw: 0.05, pitch: 0.03 }), 6], [T.back1 - 0.1, front(0, { away: 15.6, yaw: 0.02 }), 0.8],
    [T.fly1, front(1, { away: 15.6, yaw: -0.02 }), 1.45], [T.fly1 + 1.2, front(1, { away: 16.4, yaw: 0.06, pitch: 0.03 }), 7], [T.back2 - 0.1, front(1, { away: 15.6, yaw: 0.02 }), 0.8],
    [T.fly2, front(2, { away: 15.6, yaw: -0.02 }), 1.45], [T.fly2 + 1.2, front(2, { away: 16.4, yaw: -0.05, pitch: 0.03 }), 4], [T.back3 - 0.1, front(2, { away: 15.6 }), 0.8], [T.pull, HERO, 2.1]]);
  const hop = Math.sin(Math.PI * ramp(t, T.fly1, 1.45)) ** 2 + Math.sin(Math.PI * ramp(t, T.fly2, 1.45)) ** 2, eye = [p[0] + sway([3, 0, 0.22]) - hop * 1.6, p[1] + sway([4, 1, 0.12]) + hop * 0.5, p[2] + sway([2, 2, 0.14]) + hop * 5.2], to = p.slice(3);
  const back = v3.unit(v3.add(eye, to, -1)), right = v3.unit(v3.cross([0, 1, 0], back)), up = v3.cross(back, right);
  return { eye, right, up, back };
}
const seen = (cam, p) => { const q = v3.add(p, cam.eye, -1); return [v3.dot(q, cam.right), v3.dot(q, cam.up), v3.dot(q, cam.back)]; };
const along = (cam, p) => [v3.dot(p, cam.right), v3.dot(p, cam.up), v3.dot(p, cam.back)];
const poseOf = (cam, k) => [...seen(cam, windows[k].c), ...along(cam, windows[k].r), ...along(cam, windows[k].u)];
// Where something sits in the picture: from the left, from the top, its size, and how much nearer it is. All of it sways a little, together.
function seat(t, x, y, w, h, near = 0) {
  const yaw = 0.034 * Math.sin((TURN * t * 2) / LONG + 0.6), pitch = 0.02 * Math.sin((TURN * t * 3) / LONG), [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  const turned = ([px, py, pz]) => { const qy = py * cp - pz * sp, qz = py * sp + pz * cp; return [px * cy + qz * sy, qy, -px * sy + qz * cy]; };
  const m = turned([x + w / 2 - 8, 4.5 - y - h / 2, near]);
  return [m[0], m[1], m[2] - D, ...turned([w / 2, 0, 0]), ...turned([0, h / 2, 0])];
}

// ---- Words
const words = (text, size, weight, gap = 0) => {
  const probe = new OffscreenCanvas(8, 8).getContext("2d"); probe.font = `${weight} 100px Montserrat`; probe.letterSpacing = `${-1.2}px`;
  const list = text.split(" ").map((one) => ({ one, w: (probe.measureText(one).width / 100) * size })), space = (probe.measureText(" ").width / 100) * size, all = list.reduce((s, x) => s + x.w, 0) + space * (list.length - 1); let x = 0;
  return { size, wide: all, list: list.map(({ one, w }) => { const pad = size * 0.5, made = { x: x - pad, w: w + pad * 2, h: size * 2, picture: drawn(w + pad * 2, size * 2, (pen) => { pen.font = `${weight} ${size}px Montserrat`; pen.letterSpacing = `${-0.012 * size}px`; pen.fillStyle = "#fff"; pen.textBaseline = "alphabetic"; pen.fillText(one, pad, size * 1.32); }, 1.5) }; x += w + space; return made; }) };
};
// Each word comes a moment after the one before, out of a blur.
function say(t, what, from, to, x, y, colour, { after = 0.045, middle = true } = {}) {
  if (t < from || t > to + 0.5) return;
  const start = middle ? x - what.wide / 2 : x;
  what.list.forEach((one, i) => {
    const come = out(ramp(t, from + i * after, 0.75)), go = soft(ramp(t, to, 0.42)), s = come * (1 - go);
    const pose = [start + one.x + one.w / 2 - 8, 4.5 - (y - what.size * 0.32 + (1 - come) * 0.22 - go * 0.1), -D, one.w / 2, 0, 0, 0, one.h / 2, 0];
    word(pose, one.picture, { seen: s, blur: ((1 - come) * 26 + go * 14) * (HIGH / 1440), colour });
  });
}
const CAPTIONS = [
  [T.lift + 0.15, T.enter1 - 0.05, "Type a query, press Enter.", "This one asks for every column of the table planets."],
  [T.enter1 + 0.45, T.up1 - 0.55, "MySQL answers in the same window.", "Eight rows, under the names of their columns."],
  [T.up1 - 0.3, T.enter2 - 0.1, "Arrow up brings the last query back.", "The history keeps everything you ran."],
  [T.enter2 + 0.4, T.up2 - 0.45, "A typo? MySQL says what is wrong.", "There is no column called moon."],
  [T.up2 - 0.15, T.enter3 - 0.05, "Bring it back, fix it, run it again.", "It is moons, with an s."],
  [T.enter3 + 0.45, T.back1 - 0.1, "Sorted: the most moons first.", "That is what order by moons desc does."],
  [T.fly1 + 1.05, T.swapA - 0.1, "Open a database, see its tables.", "The second tool stays inside one database."],
  [T.swapA + 0.3, T.swapB - 0.1, "Open a table by its name.", "All of its rows, without writing a query."],
  [T.swapB + 0.3, T.enter6 - 0.1, "Change the data with one line.", "Update, insert and delete are saved right away."],
  [T.enter6 + 0.4, T.back2 - 0.1, "And see the change at once.", "Saturn went from 146 moons to 274."],
  [T.fly2 + 1.05, T.back3 - 0.1, "Look up how a table is built.", "Every column with its type, key and default."],
  [T.last, LONG - 0.8, "Three tools in one window.", "Made with Python, CustomTkinter and MySQL."],
].map(([from, to, main, more]) => [from, to, words(main, 0.52, 600), words(more, 0.275, 500)]);
const under = words("MySQL in a window of its own", 0.36, 500);

// ---- Keys, the pointer
const stroke = (pen, path, x, y, size, width = 2) => { pen.save(); pen.translate(x, y); pen.scale(size / 24, size / 24); pen.translate(-12, -12); pen.lineWidth = width; pen.lineCap = pen.lineJoin = "round"; pen.strokeStyle = "#0a0b0d"; pen.stroke(new Path2D(path)); pen.restore(); };
const signs = Object.fromEntries(Object.entries({ enter: "M9 10 4 15 9 20 M20 4v7a4 4 0 0 1-4 4H4", up: "M12 19V5 M5 12l7-7 7 7", left: "M19 12H5 M12 19l-7-7 7-7" }).map(([k, path]) => [k, drawn(0.8, 0.8, (pen) => stroke(pen, path, 0.4, 0.4, 0.56), 2)]));
const pointer = drawn(1, 1, (pen) => { pen.translate(0.2, 0.12); pen.scale(0.03, 0.03); const p = new Path2D("M0 0 L0 17.2 L4.1 13.5 L6.9 20 L10 18.7 L7.2 12.3 L12.6 12.3 Z"); pen.shadowColor = "rgba(0,0,0,.55)"; pen.shadowBlur = 0.09 * (HIGH / 9) * 2; pen.shadowOffsetY = 0.03 * (HIGH / 9) * 2; pen.fillStyle = "#fff"; pen.fill(p); pen.shadowColor = "transparent"; pen.lineWidth = 1.3; pen.lineJoin = "round"; pen.strokeStyle = "#0a0b0d"; pen.stroke(p); }, 2);
function key(t, sign, x, y, w, h, from, presses, to) {
  const come = glide(ramp(t, from, 0.5)), go = soft(ramp(t, to, 0.3)), s = come * (1 - go); if (s <= 0.003) return;
  const down = Math.max(0, ...presses.map((at) => (t < at - 0.07 ? 0 : t < at ? (t - at + 0.07) / 0.07 : 1 - out(ramp(t, at + 0.05, 0.28))))), high = 0.095 * (1 - down * 0.85), lift = (1 - come) * 0.35;
  const base = seat(t, x, y + lift, w, h, 0.25), half = [w * 60, h * 60];
  shadow(base, half, { soft: 26, dark: 0.55 * s, corner: 15 });
  sheet(base, half, { corner: 15, fill: [...light(142, 146, 158), 1], seen: s });
  const top = seat(t, x, y + lift - high, w, h, 0.25 + high);
  sheet(top, half, { corner: 15, fill: [...light(244, 245, 248), 1], seen: s, shade: 1 - down * 0.12, rim: [0.1, 0.1, 0.1] });
  const side = Math.min(w, h) * 0.86; word(seat(t, x + (w - side) / 2, y + lift - high + (h - side) / 2, side, side, 0.27 + high), signs[sign], { seen: s, colour: [0.004, 0.004, 0.005] });
  for (const at of presses) { const k = ramp(t, at, 0.6); if (k > 0 && k < 1) glow(seat(t, x - k * 0.35, y - high * 0.5 - k * 0.35, w + k * 0.7, h + k * 0.7, 0.2), [half[0] + k * 21, half[1] + k * 21], [0.9, 0.95, 1].map((v) => v * (1 - k) ** 2 * 0.8 * s), { kind: 2, soft: 2.4, corner: 15 + k * 18 }); }
}

// ---- A box that is typed into
const LEFT = 2, COLUMN = 12, TYPED = 10.32, KEY = 1.4, boxHigh = (w) => (w * marks.rects.dml.entry[3] * 9) / (marks.rects.dml.entry[2] * 16);
const typedAt = (one, t) => { let k = 0; while (k < one.at.length && one.at[k] <= t) k += 1; const c_ = marks.carets[one.name], since = k ? t - one.at[k - 1] : t - one.start; return { k, caret: k ? mix(c_[k - 1], c_[k], soft(ramp(since, 0, 0.075))) : c_[0], since }; };
function typed(pose, one, t, { s = 1, shade = 1, dark = 0.6, rim = 0.12, blank = 0, bare = `key-${one.name}-000` } = {}) {
  const { k, caret, since } = typedAt(one, t), half = [175.1, 13.92], name = `key-${one.name}-${String(k).padStart(3, "0")}`;
  // While the caret moves on, the new letter comes to light behind it.
  const moving = k > 0 && since < 0.075, was = `key-${one.name}-${String(k - 1).padStart(3, "0")}`;
  shadow(pose, half, { soft: 22, dark: dark * s }); sheet(pose, half, { picture: pics[moving ? was : name], next: pics[bare], turn: blank, seen: s, shade, corner: 6.2, rim: [rim, rim, rim], line: 0.8 });
  if (moving && !blank) sheet(partOf(pose, 0.02, 0.12, caret - 0.02, 0.76, 0.002), [half[0] * (caret - 0.02), half[1] * 0.76], { picture: pics[name], part: [0.02, 0.12, caret - 0.02, 0.76], corner: 0, seen: s, shade });
  const blink = since > 0.55 ? (Math.cos((since - 0.55) * 7) > -0.2 ? 1 : 0.1) : 1;
  if (t > one.start - 0.4 && blank < 1) glow(partOf(pose, caret + 0.0012, 0.2, 0.0028, 0.6, 0.004), [0.49, 8.3], MINT.map((v) => (0.3 + v * 0.7) * 0.9 * s * (1 - blank) * blink * clamp((t - one.start + 0.4) / 0.2)), { soft: 0.22, corner: 0.4 });
}

const flash = (t, at) => 1 + 0.9 * pulse(t, at, 0.22);
function ran(pose, name, t, { s = 1, shade = 1, tint } = {}) {
  const half = [175.1, 13.92]; if (s <= 0.003) return;
  shadow(pose, half, { soft: 22, dark: 0.6 * s }); sheet(pose, half, { fill: [...BOX, 1], seen: s, shade, corner: 6.2, rim: tint || [0.11, 0.11, 0.115], line: 0.8 });
  sheet(partOf(pose, 0.012, 0.1, 0.976, 0.8, 0.001), [half[0] * 0.976, half[1] * 0.8], { picture: pics[`ran-${name}`], part: [0.012, 0.1, 0.976, 0.8], corner: 0, seen: s, shade });
}

// ---- A box with lines of an answer. In the window it looks as the app drew it. Lifted out, its columns move closer together and the lines of dashes go.
const SCALE = 3.78 / 160; // units of the picture for one of the app
function answer(name, lines, { wide = COLUMN, single = false } = {}) {
  const [rx, ry, rw, rh] = marks.pieces[name].rect, head = lines[0].cells, LINE = 20.31, side = 15, top = single ? 10.5 : 9;
  const cells = lines.flatMap((line, row) => line.cells.map(([text, x0, x1]) => ({ row, col: head.reduce((best, h, i) => (Math.abs(h[1] - x0) < Math.abs(head[best][1] - x0) ? i : best), 0), x: (x0 - rx) * APP[0] - 1.5, w: (x1 - x0) * APP[0] + 3, y: (line.y - ry) * APP[1], text })));
  const most = head.map((_, i) => Math.max(...cells.filter((one) => one.col === i).map((one) => one.w))), sum = most.reduce((x, y) => x + y, 0), W = single ? sum + side * 2 : wide / SCALE, w = single ? Math.min(COLUMN, W * SCALE * 1.25) : wide, gap = head.length > 1 ? (W - side * 2 - sum) / (head.length - 1) : 0;
  const column = most.map((_, i) => side + most.slice(0, i).reduce((x, y) => x + y, 0) + gap * i), rowAt = (row) => top + row * LINE + (row > 0 ? 9 : 0), H = rowAt(lines.length - 1) + LINE + top;
  return { name, lines, cells, column, rowAt, LINE, W, H, w, h: (H * w) / W, was: [rw * APP[0], rh * APP[1]], rect: [rx, ry, rw, rh], rows: lines.length - 1, single };
}
const real = (list) => list.filter((l) => l.text.trim() && !l.text.startsWith("***") && !l.text.startsWith("---") && !l.text.startsWith("Connected") && l.text !== "Initialization");
const L = marks.lines, one = answer("table-dml-1", real(L["dml-1"].result)), three = answer("table-dml-3", real(L["dml-3"].result)), wrong = answer("error", real(L["dml-2"].result), { single: true });
const list = answer("list", real(L["dql-2"].result), { wide: COLUMN }), before = answer("table-dql-3", real(L["dql-3"].result)), after = answer("table-dql-4", real(L["dql-4"].result)), built = answer("description", real(L["tab-2"].description)), chosen = answer("chosen", real(L["dql-1"].result), { single: true });

const order = three.lines.slice(1).map((l) => one.lines.findIndex((o) => o.cells[0][0] === l.cells[0][0])); // where each line was before it was sorted
// Where the letters of an answer are once it is lifted out.
const landing = (what, place = (row) => row, only = () => true) => inks[what.name].flatMap(([x, y]) => {
  const px = x * what.was[0], py = y * what.was[1], cell = what.cells.find((o) => px >= o.x && px <= o.x + o.w && py >= o.y - 1 && py <= o.y + what.LINE);
  return cell && only(cell) ? [[(what.column[cell.col] + px - cell.x) / what.W, (what.rowAt(place(cell.row)) + py - cell.y) / what.H]] : [];
});
function flight(from, to, many = 56000) {
  const dice = seeds(many * 6, 1, from.length + to.length), A = new Float32Array(many * 4); let n = 0; const roll = () => dice[n++ % dice.length];
  const take = (l, across, down) => { const all = Array.from({ length: many }, () => { const p = l[Math.floor(roll() * l.length)]; return [p[0] + (roll() - 0.5) * across, p[1] + (roll() - 0.5) * down]; }).sort((x, y) => x[0] - y[0]), wide = many / 80; return Array.from({ length: 80 }, (_, i) => all.slice(i * wide, (i + 1) * wide).sort((x, y) => x[1] - y[1])).flat(); };
  const a_ = take(from, 0.0009, 0.012), b_ = take(to, 0.0009, 0.0015); for (let i = 0; i < many; i += 1) A.set([...a_[i], ...b_[i]], i * 4);
  return points([[A, 4], [seeds(many, 4, 5), 4]]);
}
const SATURN = 6, moonsCell = after.cells.find((x) => x.row === SATURN && x.col === 4), CHIP = [34, 20.31];
const inChip = inks["table-dql-4"].map(([x, y]) => [(x * after.was[0] - moonsCell.x + 5) / CHIP[0], (y * after.was[1] - moonsCell.y) / CHIP[1]]).filter(([x, y]) => x > 0 && x < 1 && y > 0 && y < 1);
const FLY = { one: flight(inks[last("a")], landing(one)), wrong: flight(inks[last("b")], landing(wrong), 44000), three: flight(inks[last("c")], landing(three, (row) => (row ? order[row - 1] : 0))), chosen: flight(inks[last("d")], landing(chosen), 24000), list: flight(inks.tables, landing(list), 32000), before: flight(inks[last("t")], landing(before)), change: flight(inks[last("u")], inChip, 40000), built: flight(inks["pick-tables-2"].filter(([x]) => x < 0.8), landing(built)) };

// k: 0 in the window, 1 lifted out. show(row): how much there is of a line, place(row): its place, up(row): how much nearer, lit(row): light on it.
function box(pose, what, k, { s = 1, shade = 1, show = () => 1, place = (row) => row, up = () => 0, lit = () => 0, rim = [0.1, 0.1, 0.1], dark = 0.6, next, turn = 0, less = () => 0 } = {}) {
  if (s <= 0.003) return;
  const W = mix(what.was[0], what.W, k), H = mix(what.was[1], what.H, k), half = [W / 2, H / 2];
  shadow(pose, half, { soft: 34, dark: dark * s * k, corner: 8 }); sheet(pose, half, { corner: mix(3, 8, k), fill: [...BOX, 1], seen: s, shade, rim: rim.map((v) => v * k) });
  const bar = what.rowAt(1) - 5.5; if (!what.single && what.rows) glow(partOf(pose, 12 / W, (bar - 0.35) / H, 1 - 24 / W, 0.7 / H), [W / 2 - 12, 0.35], [0.12, 0.12, 0.125].map((v) => v * k * s * shade * show(0.5)), { soft: 0.35, corner: 0.3 });
  const rows = what.lines.map((_, row) => row).sort((x, y) => up(x) - up(y));
  for (const row of rows) {
    const there = show(row) * s; if (there <= 0.003) continue;
    const near = up(row), y1 = what.rowAt(Math.floor(place(row))), y2 = what.rowAt(Math.ceil(place(row))), yy = mix(y1, y2, place(row) % 1);
    if (near > 0.001) { const strip = partOf(pose, 7 / W, (yy - 0.5) / H, 1 - 14 / W, (what.LINE + 1) / H, near); shadow(strip, [W / 2 - 7, 10.6], { soft: 9, dark: 0.7 * there * clamp(near * 5), corner: 4 }); sheet(strip, [W / 2 - 7, 10.6], { corner: 4, fill: [...BOX.map((v) => v * (1 + near * 3)), 1], seen: there * clamp(near * 8), rim: [0.05, 0.05, 0.05] }); }
    for (const cell of what.cells) {
      if (cell.row !== row) continue;
      const x = mix(cell.x, what.column[cell.col], k), y = mix(cell.y, yy, k), put = partOf(pose, x / W, y / H, cell.w / W, what.LINE / H, near + 0.003);
      sheet(put, [cell.w / 2, what.LINE / 2], { picture: pics[what.name], next: next && pics[next.name], turn, part: [cell.x / what.was[0], cell.y / what.was[1], cell.w / what.was[0], what.LINE / what.was[1]], corner: 0, seen: there * (1 - less(cell)), shade });
    }
    const shine = lit(row); if (shine > 0.002) glow(partOf(pose, 7 / W, (yy - 0.6) / H, 1 - 14 / W, (what.LINE + 1.2) / H, near + 0.004), [W / 2 - 7, 10.75], [0.075, 0.09, 0.095].map((v) => v * shine * s), { soft: 0.6, corner: 4 });
  }
}
// A line of light that goes down over a box, and the lines behind it.
const reveal = (t, at, long = 0.5) => (row, rows) => soft(ramp(t, at + 0.52 + (row / Math.max(1, rows)) * long, 0.24)); // as soon as its dust is there
function sweep(pose, what, t, at, colour, s = 1, long = 0.75) { const k = ramp(t, at - 0.05, long + 0.3); if (k <= 0 || k >= 1) return; glow(partOf(pose, 0.004, k * 1.04 - 0.09, 0.992, 0.14, 0.006), [what.W / 2, what.H * 0.07], colour.map((v) => v * 0.09 * Math.sin(Math.PI * k) * s), { kind: 1 }); }

// ---- The grains, once
const GRAINS = 460000, TITLE = "Query Visualizer";
const grainList = (() => {
  const dice = seeds(GRAINS * 12, 1, 99), hero = camera(T.break + 0.2), A = new Float32Array(GRAINS * 4), B = new Float32Array(GRAINS * 4), E = new Float32Array(GRAINS * 4), S = new Float32Array(GRAINS * 4); let n = 0;
  const roll = () => dice[n++ % dice.length], sources = [["win-dml-3", 0], ["win-dql-4", 1], ["win-tab-2", 2]], pick = (name) => { const f = faint[name]; for (let i = 0; i < 40; i += 1) { const x = roll(), y = roll(), l = f[Math.floor(y * 720) * 1280 + Math.floor(x * 1280)]; if (roll() < 0.16 + (l > 70 ? 0.84 : 0)) return [x, y]; } return [roll(), roll()]; };
  // The title, as a crowd of places inside its letters.
  const pen = new OffscreenCanvas(2560, 1440).getContext("2d", { willReadFrequently: true }); pen.font = "700 212px Montserrat"; pen.letterSpacing = "-3px"; pen.textAlign = "center"; pen.fillStyle = "#fff"; pen.fillText(TITLE, 1280, 770);
  const ink = pen.getImageData(0, 0, 2560, 1440).data, spots = []; for (let i = 0; i < 2560 * 1440; i += 1) if (ink[i * 4 + 3] > 127) spots.push(i);
  const from = Array.from({ length: GRAINS }, (_, i) => { const r = i / GRAINS, k = r < 0.56 ? 0 : r < 0.84 ? 1 : 2, uv = pick(sources[k][0]), w = windows[k], p = seen(hero, v3.add(v3.add(w.c, w.r, uv[0] * 2 - 1), w.u, 1 - uv[1] * 2)); return [uv[0], uv[1], k, clamp((p[0] * LENS * 0.5625) / -p[2] * 0.5 + 0.5)]; });
  const LETTERS = 0.17, title = Array.from({ length: GRAINS }, (_, i) => {
    if (i < GRAINS * LETTERS) { const s = spots[Math.floor(roll() * spots.length)], fuzz = roll() < 0.12 ? 0.05 : 0.006; return [((s % 2560) + roll()) / 160 - 8 + (roll() - 0.5) * fuzz, 4.5 - (Math.floor(s / 2560) + roll()) / 160 + (roll() - 0.5) * fuzz, D + (roll() - 0.5) * 0.1, 0]; }
    const bell = () => (roll() + roll() + roll() - 1.5) * 1.15, z = D + bell() * 5.5, x = (roll() * 1.3 - 0.65) * 16; return [x * (z / D), (bell() * (1.5 + Math.cos(x * 0.35) * 0.9) + 0.35 * Math.sin(x * 0.55)) * (z / D), z, 1];
  });
  const to = Array.from({ length: GRAINS }, () => pick("win-dml-0")), sorted = (l, across, down) => { // neighbours stay neighbours: column by column, and in each of them from top to bottom
    const rows = l.map((v) => [across(v) + (roll() - 0.5) * 0.03, down(v) + (roll() - 0.5) * 0.06, v]).sort((x, y) => x[0] - y[0]), wide = Math.ceil(rows.length / 260), all = [];
    for (let i = 0; i < rows.length; i += wide) all.push(...rows.slice(i, i + wide).sort((x, y) => x[1] - y[1]).map((x) => x[2]));
    return all;
  };
  const [f, m, g] = [sorted(from, (v) => v[3], (v) => v[1]), sorted(title, (v) => v[0] / v[2], (v) => -v[1] / v[2] * 3), sorted(to, (v) => v[0], (v) => v[1])];
  for (let i = 0; i < GRAINS; i += 1) { A.set(f[i], i * 4); B.set(m[i], i * 4); E.set([g[i][0], g[i][1], 0, 0], i * 4); S.set([roll(), roll(), roll(), roll()], i * 4); }
  return points([[A, 4], [B, 4], [E, 4], [S, 4]]);
})();
const SPAN = [0.75, 0.55];
function dust(cam, t) {
  if (t < T.break || t > T.form + 2.2) return;
  if (watch.list) { watch.dust = true; return; }
  const flat = (n) => new Float32Array(windows.flatMap((w) => w[n]));
  grainUniforms.use({ eye: cam.eye, right: cam.right, up: cam.up, back: cam.back, C: flat("c"), R: flat("r"), U: flat("u"), w0: pics["win-dml-3"], w1: pics["win-dql-4"], w2: pics["win-tab-2"], w3: pics["win-dml-0"], lens: LENS, high: HIGH, time: t, breaks: T.break, forms: T.form, spanA: SPAN[0], spanB: SPAN[1], jitter: [0, 0], sway: [0.004 * Math.sin(t * 0.9), 0.003 * Math.cos(t * 0.8)] }); grainList();
}

// ---- What the windows show
const states = [
  [[0, "dml-3"], [T.break + 1.5, "dml-0"], [T.enter1, "dml-1"], [T.enter2, "dml-2"], [T.enter3, "dml-3"]],
  [[0, "dql-4"], [T.break + 1.5, "dql-0"], [T.enter4, "dql-1"], [T.click, "dql-2"], [T.enter5, "dql-3"], [T.enter6, "dql-4"]],
  [[0, "tab-2"], [T.break + 1.5, "tab-0"], [T.pick1, "tab-1"], [T.pick2, "tab-2"]],
];
const LIFTS = [[T.lift, T.back1], [T.fly1 + 1.05, T.back2], [T.fly2 + 1.05, T.back3]], SINK = 0.72;
function showWindows(cam, t) {
  const melting = t < T.break + 1.6 ? [1, t, T.break, SPAN[0]] : t < T.form + 2.4 ? [2, t, T.form + 0.86, SPAN[1]] : [0, 0, 0, 0];
  [0, 1, 2].map((k) => [k, poseOf(cam, k)]).sort((x, y) => x[1][2] - y[1][2]).forEach(([k, pose]) => {
    if (pose[2] - pose[3] > 6) return;
    let now = 0; while (now < states[k].length - 1 && states[k][now + 1][0] <= t) now += 1;
    const [since, name] = states[k][now], was = now ? states[k][now - 1][1] : name, turn = now ? 1 - soft(ramp(t, since, 0.25)) : 0, out_ = soft(ramp(t, LIFTS[k][0], 0.7)) * (1 - soft(ramp(t, LIFTS[k][1] + 0.12, SINK - 0.1)));
    const glare = [mix(-2.6, 2.6, ((cam.eye[0] - windows[k].c[0]) / 18) * 0.5 + 0.5), 0.55, 0.012];
    shadow(pose, [780, 438.75], { soft: 120, dark: melting[0] ? 0 : 0.5, corner: 14 });
    sheet(pose, [780, 438.75], { corner: 13, line: 1.5, picture: pics[`win-${name}`], next: pics[`win-${was}`], turn, blur: out_ * 9, shade: 1 - out_ * 0.74, rim: [0.1, 0.1, 0.105].map((v) => v * (1 - out_ * 0.6)), melt: k ? (melting[0] === 2 ? [0, 0, 0, 0] : melting) : melting, shine: glare, seen: k && melting[0] === 2 ? soft(ramp(t, T.form + 0.9, 0.8)) : 1 });
  });
}

// ---- The three tools
const topY = 0.62, H1 = boxHigh(TYPED), KEYX = LEFT + TYPED + 0.28, under1 = topY + H1 + 0.3;
const lifted = (cam, t, k, rect, place, from, to) => { const home = partOf(poseOf(cam, k), ...rect), up = glide(ramp(t, from, 0.85)) * (1 - glide(ramp(t, to, SINK))); const pose = mix(home, place, up); pose[2] += Math.sin(Math.PI * up) * 0.5; return [pose, up]; };
function past(t, h, from, flies, y) { // the history opens below the box, and its last line flies up into it
  const open = glide(ramp(t, from, 0.5)) * (1 - soft(ramp(t, flies + 0.4, 0.4))); if (open <= 0.003) return;
  const rect = marks.pieces[h.picture].rect, high = (TYPED * rect[3] * 9) / (rect[2] * 16), pose = seat(t, LEFT, y - 0.35 * (1 - open), TYPED, high, 0.18), half = [rect[2] * 780, rect[3] * 438.75], pad = 0.0088 / rect[3], line = 0.023148 / rect[3];
  shadow(pose, half, { soft: 30, dark: 0.75 * open }); sheet(pose, half, { picture: pics[h.picture], seen: open, corner: 5, rim: [0.12, 0.12, 0.12], line: 0.8 });
  const lastY = pad + line * (h.rows - 1), chosen = soft(ramp(t, from + 0.35, 0.25)) * (1 - ramp(t, flies + 0.05, 0.2));
  glow(partOf(pose, 0.008, lastY - 0.02 / h.rows, 0.984, line + 0.04 / h.rows, 0.004), [half[0] * 0.984, 10.5], [0.07, 0.085, 0.09].map((v) => v * chosen), { soft: 0.6, corner: 4 });
  const fly = ramp(t, flies, 0.34); if (fly > 0 && fly < 1) {
    const at = partOf(pose, 0.012, lastY, 0.976, line, 0.05), to = partOf(seat(t, LEFT, y - H1 - 0.12, TYPED, H1, 0.05), 0.026, 0.15, 0.976, 0.7, 0.06), g = soft(fly);
    sheet(mix(at, to, g), [half[0] * 0.976, 10], { picture: pics[h.picture], part: [0.012, lastY, 0.976, line], corner: 3, seen: Math.min(1, fly * 6) * (1 - ramp(fly, 0.8, 0.2)), shade: 1.25, rim: [0.02, 0.02, 0.02] });
  }
}

function toolOne(cam, t) {
  const R = marks.rects.dml, end = T.back1; if (t < T.lift || t > end + SINK + 0.05) return;
  const up = soft(ramp(t, T.enter1 + 0.02, 0.75)), back = soft(ramp(t, T.up1 - 0.45, 0.5)) * (1 - soft(ramp(t, T.enter3 + 0.02, 0.6))), fade = 1 - ramp(t, end + SINK - 0.12, 0.12);
  const [top] = lifted(cam, t, 0, t < T.enter3 ? R.entry : marks.pieces["ran-dml-3"].rect, seat(t, LEFT, mix(3.35, topY, up), TYPED, H1, 0.05), T.lift, end); let flying = null;
  // the answers
  if (t > T.enter1 && t < T.enter2 + 0.8) {
    const [pose, k] = lifted(cam, t, 0, one.rect, seat(t, LEFT, under1, one.w, one.h, -2.6 * back), T.enter1 + 0.02, end), gone = soft(ramp(t, T.enter2 + 0.02, 0.26)), show = reveal(t, T.enter1 + 0.1);
    box(pose, one, k, { s: ramp(t, T.enter1 + 0.02, 0.25) * (1 - gone), shade: 1 - back * 0.62, show: (row) => show(row, one.rows), lit: (row) => 0.55 * pulse(t, T.enter1 + 0.66 + (row / 8) * 0.5, 0.3) });
    sweep(pose, one, t, T.enter1 + 0.5, MINT, 1, 0.6); flying = [t - T.enter1 - 0.1, FLY.one, pose, {}];
  }
  if (t > T.enter3 - 0.02) {
    const s0 = T.enter3 + 1.25, turn = (row) => soft(ramp(t, s0 + (row - 1) * 0.045, 0.85)), from = (row) => (row < 1 ? 0 : order[row - 1]), show = reveal(t, T.enter3 + 0.1, 0.35);
    const [pose, k] = lifted(cam, t, 0, three.rect, seat(t, LEFT, under1, three.w, three.h, -2.6 * (1 - soft(ramp(t, T.enter3 + 0.02, 0.6)))), T.enter3 - 1.5, end);
    box(pose, three, k, { s: ramp(t, T.enter3 + 0.16, 0.24) * fade, show: (row) => show(from(row), three.rows), place: (row) => (row < 1 ? row : mix(from(row), row, turn(row))), up: (row) => (row < 1 ? 0 : Math.sin(Math.PI * turn(row)) * (0.12 + 0.05 * Math.max(0, from(row) - row))), lit: (row) => (row === 1 ? 0.62 * between(t, s0 + 0.8, end - 0.35, 0.4, 0.3) : 0) });
    flying = [t - T.enter3 - 0.1, FLY.three, pose, { lag: [0, 0.35] }];
  }
  // the mistake
  if (t > T.enter2 && t < T.enter3 + 0.6) {
    const come = glide(ramp(t, T.enter2 + 0.2, 0.55)), go = soft(ramp(t, T.enter3, 0.24)), away = soft(ramp(t, T.up2 - 0.45, 0.45)), y = 3.35, shake = Math.sin((t - T.enter2 - 0.75) * 38) * 0.06 * pulse(t, T.enter2 + 0.75, 0.14), show = reveal(t, T.enter2 + 0.1, 0);
    const pose = seat(t, LEFT + shake, y + (1 - come) * 0.7 + away * 0.55, wrong.w, wrong.h, 0.35 * come - 2.2 * away), glowing = 0.35 + 0.65 * pulse(t, T.enter2 + 0.75, 0.5);
    box(pose, wrong, 1, { s: come * (1 - go), shade: 1 - away * 0.6, show: () => show(0, 1), rim: ERROR.map((v) => v * (0.5 + glowing * 0.5) * (1 - away * 0.6)), dark: 0.7 });
    glow(pose, [wrong.W / 2, wrong.H / 2], ERROR.map((v) => v * 0.05 * glowing * come * (1 - go) * (1 - away)), { soft: 14, corner: 8 });
    if (t < T.enter3) flying = [t - T.enter2 - 0.1, FLY.wrong, pose, { lag: [0.22, 0], tint: [1, 0.42, 0.34] }];
  }
  // the box for the query, and the key beside it. Once a query runs, its words stand in the box for the current query, and dust goes from them to the answer.
  past(t, { picture: "history-dml-1", rows: 1 }, T.up1 - 0.5, T.up1 + 0.05, topY + H1 + 0.12); past(t, { picture: "history-dml-2", rows: 2 }, T.up2 - 0.5, T.up2 + 0.05, topY + H1 + 0.12);
  const s = Math.min(1, ramp(t, T.lift, 0.12)) * fade, filled = 0.33, clears = 0.95, rest = { s, rim: 0.1 };
  const runs = [[T.enter1, "dml-1", T.up1], [T.enter2 + 0.62, "dml-2", T.up2], [T.enter3, "dml-3", 1e9]], typing = t < T.up1 + filled ? a : t < T.up2 + filled ? b : c, hidden = (t > T.enter1 + 0.4 && t < T.up1 + filled) || (t > T.enter2 + 1 && t < T.up2 + filled);
  if (hidden) typed(top, { name: "a", at: [], start: (t < T.enter2 ? T.up1 : T.up2) - 0.5, end: 0 }, t, rest); else typed(top, typing, Math.min(t, typing.end + 5), { ...rest, shade: flash(t, T.enter2) });
  for (const [at, name, until] of runs) { const on = soft(ramp(t, at + 0.03, 0.2)) * (1 - soft(ramp(t, until - clears, 0.3))); ran(top, name, t, { s: on * s, shade: name === "dml-2" ? 1 : flash(t, at), tint: name === "dml-2" ? ERROR.map((v) => 0.06 + v * 0.3) : undefined }); }
  const ky = mix(3.35, topY, up);
  key(t, "enter", KEYX, ky, KEY, H1, a.end - 0.75, [T.enter1], T.enter1 + 0.45); key(t, "up", KEYX, ky, KEY, H1, T.up1 - 0.55, [T.up1], T.up1 + 0.3); key(t, "enter", KEYX, ky, KEY, H1, b.end - 0.6, [T.enter2], T.enter2 + 0.4);
  key(t, "up", KEYX, ky, KEY, H1, T.up2 - 0.55, [T.up2], T.up2 + 0.28); key(t, "left", KEYX, ky, KEY, H1, c.at[0] - 0.4, c.at.slice(0, 5), c.at[4] + 0.2); key(t, "enter", KEYX, ky, KEY, H1, c.end - 0.05, [T.enter3], T.enter3 + 0.45);
  if (flying) sparks(flying[0], flying[1], top, flying[2], flying[3]);
}

function toolTwo(cam, t) {
  const R = marks.rects.dql, from = LIFTS[1][0], end = T.back2; if (t < from || t > end + SINK + 0.05) return;
  const gone = (at) => soft(ramp(t, at, 0.4)), fade = 1 - ramp(t, end + SINK - 0.12, 0.12), bigW = 7.4, small_ = boxHigh(bigW), y1 = topY + 0.35, fromAbove = (at) => 1 - glide(ramp(t, at, 0.6)), after_ = [];
  const emptied = (at) => soft(ramp(t, at + 0.04, 0.3));
  // what the database said, and the list of its tables
  if (t > T.enter4 && t < T.click + 0.7) {
    const come = glide(ramp(t, T.enter4 + 0.05, 0.6)), go = soft(ramp(t, T.click + 0.02, 0.26)), pose = seat(t, LEFT, under1 + 0.55 + (1 - come) * 0.6 + go * 0.4, chosen.w, chosen.h, -go * 1.5), show = reveal(t, T.enter4 + 0.1, 0);
    box(pose, chosen, 1, { s: come * (1 - go), show: () => show(0, 1) }); after_.push([t - T.enter4 - 0.1, FLY.chosen, null, pose, { lag: [0.15, 0] }]);
  }
  if (t > T.click && t < T.enter5 + 0.7) {
    const [pose, k] = lifted(cam, t, 1, list.rect, seat(t, LEFT, under1 + 0.55, list.w, list.h, 0), T.click + 0.02, 1e9), show = reveal(t, T.click + 0.1, 0.3), go = soft(ramp(t, T.enter5, 0.26));
    pose[1] -= go * 0.5; pose[2] -= go * 1.5;
    box(pose, list, k, { s: ramp(t, T.click + 0.2, 0.22) * (1 - go), show: (row) => show(row, 2), lit: (row) => 0.5 * pulse(t, T.click + 0.66 + row * 0.13, 0.3) + (row === 2 ? 0.75 * between(t, e.at[1], T.enter5 + 0.3, 0.3, 0.3) : 0) });
    after_.push([t - T.click - 0.1, FLY.list, "button", pose, { lag: [0, 0.3] }]);
  }
  // the table, and the change in it
  let chip = null;
  if (t > T.enter5) {
    const [pose, k] = lifted(cam, t, 1, before.rect, seat(t, LEFT, under1, before.w, before.h, 0), T.enter5 + 0.02, end), show = reveal(t, T.enter5 + 0.1), cell = before.cells.find((x) => x.row === SATURN && x.col === 4), found = u.at[u.at.length - 1], lands = T.enter6 + 0.72;
    const changed = soft(ramp(t, lands, 0.2)), pop = between(t, T.enter6 - 0.35, end - 0.55, 0.45, 0.5), W = mix(before.was[0], before.W, k), H = mix(before.was[1], before.H, k);
    box(pose, before, k, { s: ramp(t, T.enter5 + 0.2, 0.22) * fade, show: (row) => show(row, before.rows), lit: (row) => 0.55 * pulse(t, T.enter5 + 0.66 + (row / 8) * 0.5, 0.3) + (row === SATURN ? 0.7 * between(t, found - 0.05, end - 0.5, 0.3, 0.35) + 1.6 * pulse(t, lands, 0.35) : 0), next: after, turn: changed, less: (c_) => (c_.col === 4 && Math.abs(c_.row - SATURN) === 1 ? pop * 0.94 : 0) });
    sweep(pose, before, t, T.enter5 + 0.5, MINT, 1, 0.6); after_.push([t - T.enter5 - 0.1, FLY.before, null, pose, {}]);
    // The number comes nearer while it changes.
    const x = mix(cell.x, before.column[4], k), y = mix(cell.y, before.rowAt(SATURN), k), big = 1 + pop * 0.7, [w, h] = CHIP; chip = partOf(pose, (x - 5 - (w * (big - 1)) / 2) / W, (y - (h * (big - 1)) / 2) / H, (w * big) / W, (h * big) / H, 0.35 * pop + 0.01);
    if (pop > 0.003) {
      const hot = pulse(t, lands, 0.45);
      shadow(chip, [w / 2, h / 2], { soft: 9, dark: 0.7 * pop, corner: 5 });
      sheet(chip, [w / 2, h / 2], { corner: 5, line: 0.6, fill: [...BOX, 1], picture: pics["table-dql-3"], next: pics["table-dql-4"], turn: changed, part: [(cell.x - 5) / before.was[0], cell.y / before.was[1], w / before.was[0], h / before.was[1]], rim: MINT.map((v) => (0.12 + v * 0.55) * pop), shade: 1 + hot * 0.35, seen: Math.min(1, pop * 6) });
      glow(chip, [w / 2, h / 2], MINT.map((v) => (0.12 + v) * (0.03 * pop + 0.24 * hot)), { soft: 14, corner: 5 });
    }
  }
  // the boxes: the database, the table, the query
  let top = null, button = null;
  if (t < T.swapA + 0.5) {
    const go = gone(T.swapA), [pose] = lifted(cam, t, 1, R.database, seat(t, LEFT, y1, bigW, small_, 0.05), from, 1e9), s = ramp(t, from, 0.12) * (1 - go); pose[1] += go * 0.6; top = pose;
    typed(pose, d, Math.min(t, d.end + 5), { s, shade: flash(t, T.enter4), blank: emptied(T.enter4) });
    key(t, "enter", LEFT + bigW + 0.28, y1, 1.1, small_, d.start - 0.1, [T.enter4], T.enter4 + 0.4);
    const rise = T.enter4 + 0.45, over = soft(ramp(t, T.click - 0.22, 0.14)) * (1 - soft(ramp(t, T.click + 0.55, 0.3))), press = pulse(t, T.click, 0.12), bw = COLUMN - bigW - 0.28, bh = (bw * R.tables[3] * 9) / (R.tables[2] * 16); [button] = lifted(cam, t, 1, R.tables, seat(t, LEFT + bigW + 0.28 + press * 0.04, y1 + (small_ - bh) / 2 + press * 0.02, bw - press * 0.08, bh - press * 0.04, 0.05), rise, 1e9); button[1] += go * 0.6;
    if (t > rise) { const on = ramp(t, rise, 0.15) * (1 - go); shadow(button, [70, 13.92], { soft: 20, dark: 0.6 * on }); sheet(button, [70, 13.92], { picture: pics.tables, next: pics["tables-over"], turn: over, corner: 6, seen: on, rim: [0.14, 0.14, 0.15], line: 0.8, shade: flash(t, T.click) }); }
  }
  if (t > T.swapA && t < T.swapB + 0.5) {
    const go = gone(T.swapB), pose = seat(t, LEFT, topY - 0.55 * fromAbove(T.swapA + 0.1) - go * 0.6, TYPED, H1, 0.05), s = soft(ramp(t, T.swapA + 0.1, 0.35)) * (1 - go); if (t > T.enter5) top = pose;
    typed(pose, e, Math.min(t, e.end + 5), { s, shade: flash(t, T.enter5), blank: emptied(T.enter5) }); key(t, "enter", KEYX, topY, KEY, H1, e.start - 0.1, [T.enter5], T.enter5 + 0.4);
  }
  if (t > T.swapB) {
    const [pose] = lifted(cam, t, 1, marks.pieces["ran-dql-4"].rect, seat(t, LEFT, topY - 0.55 * fromAbove(T.swapB + 0.1), TYPED, H1, 0.05), 0, end), s = soft(ramp(t, T.swapB + 0.1, 0.35)) * fade; if (t > T.enter6 - 0.1) top = pose;
    typed(pose, u, Math.min(t, u.end + 5), { s }); ran(pose, "dql-4", t, { s: soft(ramp(t, T.enter6 + 0.03, 0.2)) * s, shade: flash(t, T.enter6) }); key(t, "enter", KEYX, topY, KEY, H1, u.end - 0.7, [T.enter6], T.enter6 + 0.45);
  }
  if (chip && t > T.enter6) after_.push([t - T.enter6 - 0.08, FLY.change, null, chip, { lag: [0.12, 0] }]);
  for (const [time, dust_, source, pose, how] of after_) if (source === "button" ? button : top) sparks(time, dust_, source === "button" ? button : top, pose, how);
  // the pointer
  const there = between(t, T.enter4 + 0.4, T.click + 0.75, 0.35, 0.4); if (there > 0.003) { const go = glide(ramp(t, T.enter4 + 0.5, 0.75)), away = soft(ramp(t, T.click + 0.55, 0.6)); point(t, mix(15.2, 12.35, go) + away * 1.4, mix(6.4, topY + 0.75, go) + away * 1.6 - Math.sin(Math.PI * go) * 0.25, there, [T.click]); }
}

function point(t, x, y, seen_, clicks) {
  for (const at of clicks) { const k = ramp(t, at, 0.5); if (k > 0 && k < 1) glow(seat(t, x - 0.1 - k * 0.45, y - 0.1 - k * 0.45, 0.2 + k * 0.9, 0.2 + k * 0.9, 0.3), [6 + k * 27, 6 + k * 27], [0.9, 0.95, 1].map((v) => v * (1 - k) ** 2 * 0.7), { kind: 2, soft: 2, corner: 99 }); }
  const size = 1.15 * (1 - 0.1 * clicks.reduce((s, at) => s + pulse(t, at, 0.1), 0)); word(seat(t, x - 0.2 * size, y - 0.12 * size, size, size, 0.32), pointer, { seen: seen_, whole: true });
}

function toolThree(cam, t) {
  const R = marks.rects.tab, from = LIFTS[2][0], end = T.back3; if (t < from || t > end + SINK + 0.05) return;
  const fade = 1 - ramp(t, end + SINK - 0.12, 0.12), w = 5.86, h = (w * R.bases[3] * 9) / (R.bases[2] * 16), half = [R.bases[2] * 780, R.bases[3] * 438.75]; let target = null, source = null;
  if (t > T.pick2) { const [pose, k] = lifted(cam, t, 2, built.rect, seat(t, LEFT, under1 + 0.45, built.w, built.h, 0), T.pick2 + 0.05, end), show = reveal(t, T.pick2 + 0.18, 0.45); target = pose; box(pose, built, k, { s: ramp(t, T.pick2 + 0.05, 0.25) * fade, show: (row) => show(row, built.rows), lit: (row) => 0.55 * pulse(t, T.pick2 + 0.74 + (row / 5) * 0.45, 0.3) }); sweep(pose, built, t, T.pick2 + 0.55, MINT, 1, 0.5); }
  [["bases", LEFT, 0, T.pick1], ["tables", LEFT + COLUMN - w, 0.1, T.pick2]].forEach(([name, x, wait, at]) => {
    const [pose] = lifted(cam, t, 2, R[name], seat(t, x, topY + 0.35, w, h, 0.05), from + wait, end), hit = pulse(t, at, 0.25), first = name === "bases" ? "pick-bases-0" : t < T.pick1 ? "pick-tables-0" : "pick-tables-1", then = name === "bases" ? "pick-bases-1" : "pick-tables-2", s = ramp(t, from + wait, 0.12) * fade; source = pose;
    shadow(pose, half, { soft: 22, dark: 0.6 * s }); sheet(pose, half, { picture: pics[first], next: pics[then], turn: soft(ramp(t, at + 0.05, 0.16)), corner: 6, seen: s, rim: [0.1, 0.1, 0.1].map((v) => v + hit * 0.35), line: 0.8 });
  });
  if (target) sparks(t - T.pick2 - 0.18, FLY.built, source, target, { lag: [0, 0.45] });
  const there = between(t, from + 0.5, T.pick2 + 0.45, 0.35, 0.4); if (there > 0.003) {
    const p1 = [LEFT + w - 0.42, topY + 0.72], p2 = [LEFT + COLUMN - 0.42, topY + 0.72], go = glide(ramp(t, T.pick1 - 0.75, 0.65)), next = glide(ramp(t, T.pick1 + 0.15, 0.55)), away = soft(ramp(t, T.pick2 + 0.3, 0.6));
    point(t, mix(mix(10.5, p1[0], go), p2[0], next) + away * 1.2, mix(6.6, p1[1], go) + Math.sin(Math.PI * next) * 0.35 + away * 1.8, there, [T.pick1, T.pick2]);
  }
}

// ---- One moment
const shade = drawn(16, 9, (pen) => { const g = pen.createLinearGradient(0, 5.6, 0, 9); for (let i = 0; i <= 10; i += 1) g.addColorStop(i / 10, `rgba(255,255,255,${(0.86 * soft(i / 10) ** 0.8).toFixed(3)})`); pen.fillStyle = g; pen.fillRect(0, 5.6, 16, 3.4); }, 0.25);
function scene(t) {
  const cam = camera(t), loop = t / LONG;
  showWindows(cam, t); dust(cam, t); motesAt(cam, loop);
  toolOne(cam, t); toolTwo(cam, t); toolThree(cam, t);
  const talk = Math.max(...CAPTIONS.map(([from, to]) => between(t, from - 0.1, to + 0.15, 0.6, 0.5))); if (talk > 0.003) word([0, 0, -D, 8.02, 0, 0, 0, 4.51, 0], shade, { seen: talk, colour: [0, 0, 0] });
  say(t, under, T.title + 0.15, T.form + 0.05, 8, 5.95, [0.62, 0.64, 0.68]);
  for (const [from, to, main, more] of CAPTIONS) { say(t, main, from, to, 8, 7.78, [0.93, 0.94, 0.96]); say(t, more, from + 0.22, to, 8, 8.35, [0.36, 0.37, 0.4], { after: 0.02 }); }
}
// How far the fastest thing moves while the shutter is open: then so many moments that they are only half a dot apart.
function momentsAt(t, open) {
  const places = (time) => { watch.list = []; scene(time); const l = watch.list; watch.list = null; return l; }; watch.dust = false; let far = null;
  for (const aside of [0, 0.5, -0.5, 1, -1, 1.5]) { const at = t + aside / 60; far = moved(places(at - open / 120), places(at + open / 120)); if (far !== null) break; }
  const many = Math.round(Math.min(72, Math.max(watch.dust ? 24 : 8, (far ?? 24) / 0.55)));
  return [many, 1 - 0.55 * soft(ramp(far ?? 24, 2, 8))];
}
function picture(t, { moments, open = 0.6, fine = false } = {}) {
  const [many, spread] = moments ? [moments, 1] : momentsAt(t, open), cam = camera(t), x = cam.eye[0] / 17.5 - 1, turn = -cam.back[0] / cam.back[2];
  const eye = [x * 0.05 + turn * 0.03, (cam.eye[1] / 20) * 0.05, -0.02 - ((cam.eye[2] - 16) / 40) * 0.05], calm = 16 * (1 - Math.cos((TURN * t) / LONG)) * 0.5;
  return develop(Array.from({ length: many }, (_, i) => t + (((i + 0.5) / many - 0.5) * open) / 60), [eye, calm, t / LONG, 0.92], scene, { fine, spread });
}
// For the encoder: how much a picture may lose (0 calm, 1 dust everywhere, between them where dust or windows fly), and where a player can start: when something happens anyway.
const flies = [T.enter1, T.enter2, T.enter3, T.enter4, T.click, T.enter5, T.enter6, T.pick2 + 0.1];
const rough = (t) => Math.max(between(t, T.break + 0.1, T.form + 0.95, 0.45, 0.45) * (1 - 0.34 * between(t, 2.2, 2.95, 0.3, 0.3)), 0.74 * Math.max(...flies.map((at) => between(t, at + 0.05, at + 1.05, 0.25, 0.4))), 0.35 * Math.max(...[T.back1, T.back2, T.back3].map((at) => between(t, at, at + 1.7, 0.2, 0.3))));
// The parts of the film, for the buttons below it.
const parts = [0, T.lift, T.up1 - 0.55, T.fly1 + 0.7, T.swapB, T.fly2 + 0.7].map((t) => Math.round(t * 60) / 60);
const starts = [...parts, T.enter1, T.enter2, T.up2, T.enter3, T.enter4, T.click, T.swapA, T.enter5, T.enter6, T.pick1, T.pick2, T.back3, T.pull + 1];
window.film = { picture, LONG, K, canvas, WIDE, HIGH, rough, starts, parts };
