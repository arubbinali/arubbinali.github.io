// The way from dark to light and back: drops of ink fall on a sheet of paper, and you look at
// it from below. Each one lands somewhere by chance, splashes, and then soaks on through the
// fibres until the sheet is full.
//
// It is one canvas over the whole page that turns around the colours of all that lies below
// it (mix-blend-mode: difference), so a drop goes through the letters, the windows and the
// picture behind them alike. The page only has to change its own colours when all is covered,
// and then nobody can see it.
//
// How it is made: the drops are thrown as soon as the last ones have dried, long before anyone
// asks for them, into a map that knows for each point WHEN the ink will get there. After that
// a picture of any moment is only one look at the map.

const PAPER = 0.945; // #f1f1f1, the ground of light mode
export const SOAKED = 3.4; // seconds until the whole sheet is full
const POWER = 2.35; // ink creeps ever slower: r ~ t^(1/2.35)
const CORE = 0.1; // of its reach a drop has as soon as it lands
const LAYERS = 3; // that many changes of mind can be on their way at once

const HEAD = `#version 300 es
precision highp float;
`;
const NOISE = `
// In whole numbers. With fractions two cells can disagree about the corner they share, and
// that shows as a straight cut.
float hash(vec2 p) { uvec2 q = uvec2(ivec2(p) + 65536); uint h = (q.x * 1597334677u) ^ (q.y * 3812015801u); h = (h ^ (h >> 15u)) * 2654435769u; h ^= h >> 13u; h *= 1274126177u; h ^= h >> 16u; return float(h & 0xffffffu) / 16777215.; }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3; a *= .5; } return s / .9375 - .5; }
`;
const SHEET = `${HEAD}
const vec2 corner[3] = vec2[3](vec2(-1), vec2(3, -1), vec2(-1, 3));
out vec2 at; void main() { vec2 p = corner[gl_VertexID]; at = p * .5 + .5; gl_Position = vec4(p, 0, 1); }`;

// How the sheet itself pulls the ink about: the same for every drop on it.
const GRAIN = `${HEAD}${NOISE}
in vec2 at; out vec4 pull; uniform vec2 size; uniform vec2 seed;
void main() {
  vec2 p = at * size + seed;
  pull = vec4(fbm(p * 5.5), fbm(p * 5.5 + 51.7), fbm(p * 34.), fbm(p * 34. + 91.3));
}`;

const DROP = `${HEAD}
in vec2 corner; in vec4 where; in vec4 how; in vec2 lean;
uniform vec2 size; out vec2 from; flat out vec4 kind; flat out float tail; out vec2 at;
void main() {
  // where: its middle, its reach, and how far out it has to be drawn. how: when it lands, its
  // seed, how fast it soaks, and 1 for a splash that stays as small as it is.
  vec2 d = corner * where.w * vec2(1. + lean.y, 1.);
  from = corner * where.w; tail = min(lean.y, 1.); kind = how; kind.w = how.w > .5 ? -where.z : where.z;
  float c = cos(lean.x), s = sin(lean.x);
  vec2 p = (where.xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y)) / size;
  at = p; gl_Position = vec4(p * 2. - 1., 0, 1);
}`;
const ARRIVAL = `${HEAD}${NOISE}
in vec2 from; flat in vec4 kind; flat in float tail; in vec2 at; out vec4 when; uniform sampler2D grain;
// The outline of a blot: round, with a few soft bulges of its own. 0 … 1.
float bulge(vec2 way, float seed) {
  float a = atan(way.y, way.x);
  return .5 + .2 * sin(a * 2. + seed) + .17 * sin(a * 3. + seed * 2.7) + .1 * sin(a * 5. + seed * 5.1);
}
void main() {
  float reach = abs(kind.w), far = length(from) / reach;
  vec4 pull = texture(grain, at);
  if (kind.w < 0.) { // a splash. Thrown far, it has a tail that points back to where it came from.
    vec2 d = from / reach;
    d.y *= 1. + tail * 2.6 * smoothstep(.25, -1., d.x);
    float r = length(d);
    vec2 way = d / max(r, 1e-5);
    r /= .72 + .28 * bulge(way, kind.y) + .22 * smoothstep(.62, 1., noise(way * 3.7 + kind.y * 2.3));
    r *= 1. + pull.z * .32;
    if (r > 1.) discard;
    when = vec4(kind.x + kind.z * pow(r, 2.2)); return;
  }
  vec2 d = from + (pull.xy * .5 + pull.zw * .11) * reach * smoothstep(.06, .7, far);
  far = length(d) / reach;
  vec2 way = d / max(length(d), 1e-5);
  // The crown of the splash: a few long fingers and many short ones, that the soaking rounds off.
  float wide = bulge(way, kind.y), thin = noise(way * 4.1 + kind.y * 3.1), hair = noise(way * 11. + kind.y * 7.7);
  float finger = smoothstep(.62, 1., thin) * 1.5 + smoothstep(.72, 1., hair) * 1.1;
  far /= .8 + wide * .42 + finger * exp(-far * 2.4);
  when = vec4(kind.x + kind.z * pow(max(far - ${CORE}, 0.), ${POWER}));
}`;

const INK = `${HEAD}
in vec2 at; out vec4 ink;
uniform sampler2D a, b, c, fibres; uniform vec3 time; uniform vec2 screen; uniform vec2 texel; uniform float dot1; uniform float dotwash;
float soaked(sampler2D map, float now, float fine, float coarse) {
  if (now <= 0.) return 0.;
  if (now >= ${SOAKED.toFixed(2)}) return 1.;
  float t = texture(map, at).r, age = now - t;
  if (age < -.6) return 0.;
  if (age > 1.3) return 1.; // long dry, and that is most of the sheet
  // From time to way: how many pixels the edge is away from here.
  vec2 slope = vec2(texture(map, at + vec2(texel.x, 0)).r - texture(map, at - vec2(texel.x, 0)).r, texture(map, at + vec2(0, texel.y)).r - texture(map, at - vec2(0, texel.y)).r) / (2. * texel * screen);
  float way = age / max(length(slope), 1e-4) / dot1;
  // It runs ahead along the fibres.
  float edge = way + (fine - .5) * 7. + (coarse - .5) * 5.;
  float full = smoothstep(-.7, .9, edge);
  float damp = smoothstep(-9., 0., edge) * smoothstep(-.06, 0., age) * (.03 + .13 * fine);
  // Where it has just arrived it is darkest. Then it thins out, and slowly fills up.
  float thin = max(smoothstep(1.5, 13., way), smoothstep(.3, .8, age)) * smoothstep(1.25, .25, age) * (.05 + .16 * coarse + .07 * fine) * dotwash;
  float wet = max(full * (1. - thin), damp * (1. - full));
  return mix(wet, 1., smoothstep(${(SOAKED - 0.5).toFixed(2)}, ${(SOAKED - 0.05).toFixed(2)}, now));
}
void main() {
  vec2 p = gl_FragCoord.xy / dot1;
  float fine = texture(fibres, p / 512.).r, coarse = texture(fibres, p.yx / 1390. + .37).g;
  float x = soaked(a, time.x, fine, coarse), y = soaked(b, time.y, fine, coarse), z = soaked(c, time.z, fine, coarse);
  float on = x + y - 2. * x * y; on = on + z - 2. * on * z; // a second change of mind turns it back
  ink = vec4(vec3(${PAPER}) * on, on);
}`;

// Fine curved hairs, each a little lighter or darker than the sheet, that repeat at its edges.
// The second channel holds the same in soft.
function drawFibres(random, side = 512) {
  const sheet = document.createElement("canvas"), pen = sheet.getContext("2d", { willReadFrequently: true });
  sheet.width = sheet.height = side;
  pen.fillStyle = "#808080"; pen.fillRect(0, 0, side, side);
  for (let i = 0; i < 5200; i += 1) {
    const x = random() * side, y = random() * side, turn = random() * Math.PI * 2, long = 6 + random() ** 2 * 46, bend = (random() - 0.5) * 1.5;
    pen.strokeStyle = `rgba(${random() < 0.5 ? "0,0,0" : "255,255,255"},${0.08 + random() * 0.2})`;
    pen.lineWidth = 0.5 + random() * 1.1;
    for (const [dx, dy] of [[0, 0], [x < 60 ? side : -side, 0], [0, y < 60 ? side : -side]]) {
      if ((dx || dy) && x > 60 && x < side - 60 && y > 60 && y < side - 60) continue;
      pen.beginPath(); pen.moveTo(x + dx, y + dy);
      pen.quadraticCurveTo(x + dx + Math.cos(turn) * long * 0.5, y + dy + Math.sin(turn) * long * 0.5, x + dx + Math.cos(turn + bend) * long, y + dy + Math.sin(turn + bend) * long);
      pen.stroke();
    }
  }
  const { data } = pen.getImageData(0, 0, side, side), out = new Uint8Array(side * side * 2), at = (x, y) => data[(((y + side) % side) * side + ((x + side) % side)) * 4];
  for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) {
    const o = (y * side + x) * 2;
    let sum = 0;
    for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, 3], [3, -3], [-3, -3]]) sum += at(x + dx, y + dy);
    out[o] = Math.max(0, Math.min(255, 128 + (at(x, y) - 128) * 1.25)); out[o + 1] = Math.max(0, Math.min(255, 128 + (sum / 9 - 128) * 2.6));
  }
  return { side, data: out };
}

// Which drops fall, where and when. Everything in CSS pixels.
export function rain(width, height, random = Math.random) {
  const unit = Math.sqrt(width * height), drops = [], between = (a, b, r = random()) => a + (b - a) * r;
  const near = (x, y) => drops.reduce((least, d) => Math.min(least, Math.hypot(d.x - x, d.y - y) / d.reach), 9);
  const land = (x, y, reach, at) => drops.push({ x, y, reach, at, seed: random() * 90, pace: between(0.85, 1.2) });
  const many = 46;
  for (let i = 0; i < many; i += 1) {
    // A few heavy ones and many light ones. The first ones fall far from each other, and none
    // of them into the middle: nothing should look aimed.
    const reach = 0.94 * unit * (i < 7 ? [0.15, 0.06, 0.18, 0.09, 0.05, 0.15, 0.07][i] * between(0.85, 1.15) : between(0.035, 0.2, random() ** 1.9));
    let best = null;
    for (let k = 0; k < (i < 7 ? 7 : 3); k += 1) {
      const x = between(-0.02, 1.02) * width, y = between(-0.02, 1.02) * height;
      if (i < 8 && Math.hypot((x / width - 0.5) * 2, (y / height - 0.5) * 2) < 0.45) continue;
      const room = Math.min(near(x, y), 3);
      if (!best || room > best.room) best = { x, y, room };
    }
    if (!best) { i -= 1; continue; }
    land(best.x, best.y, reach, i < 7 ? [0, 0.01, 0.06, 0.1, 0.13, 0.2, 0.26][i] : 0.28 + 1.75 * ((i - 6) / (many - 7)) ** 0.9 + between(-0.05, 0.05));
  }
  // Is there a place the ink would not get to in time? Then one more falls there. When it gets
  // to each of them is kept, so that another drop only has to be looked at by itself.
  const places = [];
  for (let gy = 0; gy <= 12; gy += 1) for (let gx = 0; gx <= 18; gx += 1) places.push({ x: (gx / 18) * width, y: (gy / 12) * height, at: 99 });
  const soak = (d) => { for (const one of places) one.at = Math.min(one.at, d.at + d.pace * Math.max(0, Math.hypot(d.x - one.x, d.y - one.y) / d.reach / 0.8 - CORE) ** POWER); };
  drops.forEach(soak);
  for (let i = 0; i < 40; i += 1) {
    const late = places.reduce((a, b) => (b.at > a.at ? b : a));
    if (late.at < SOAKED - 0.75) break;
    land(late.x + between(-0.03, 0.03) * unit, late.y + between(-0.03, 0.03) * unit, unit * between(0.1, 0.18), between(0.9, 1.9));
    soak(drops[drops.length - 1]);
  }
  const parts = [];
  const splash = (x, y, size, at, turn = random() * 7, long = 0) => parts.push([x, y, size, size * 1.32, at, random() * 90, 0.1 + random() * 0.16, 1, turn, long]);
  for (const d of drops) {
    parts.push([d.x, d.y, d.reach, d.reach * 1.75 * (CORE + ((SOAKED - d.at) / d.pace) ** (1 / POWER)), d.at, d.seed, d.pace, 0, 0, 0]);
    // What it throws out goes farther to one side than to the other.
    const side = random() * Math.PI * 2, wide = between(0.9, Math.PI);
    const throwOne = (size, out) => {
      const turn = random() < 0.62 ? side + (random() + random() - 1) * wide : random() * Math.PI * 2, far = d.reach * out;
      splash(d.x + Math.cos(turn) * far, d.y + Math.sin(turn) * far, size, d.at + 0.012 + 0.05 * out, turn, random() < 0.5 ? random() * 1.7 : 0);
    };
    const spots = 9 + random() * 15, mist = 20 + random() * 34;
    for (let i = 0; i < spots; i += 1) throwOne(d.reach * between(0.02, 0.15, random() ** 2.8), between(0.42, 2.2, random() ** 1.25));
    for (let i = 0; i < mist; i += 1) throwOne(unit * between(0.0007, 0.0034, random() ** 1.6), between(0.35, 3.1, random() ** 1.3));
  }
  // And fine rain in between, everywhere.
  for (let i = 0; i < 190; i += 1) splash(random() * width, random() * height, unit * between(0.0012, 0.015, random() ** 3), random() ** 1.1 * 2.2);
  return parts;
}

export class Ink {
  // Throws when there is nothing to draw with. Then the caller fades instead.
  constructor(canvas) {
    this.wash = 1; // how much a drop thins out: black ink more than white
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) throw new Error("No ink here");
    this.canvas = canvas; this.gl = gl;
    this.lost = false;
    canvas.addEventListener("webglcontextlost", () => { this.lost = true; });
    const make = (vertex, fragment, names = []) => {
      const program = gl.createProgram();
      for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(program, shader);
      }
      names.forEach((name, i) => gl.bindAttribLocation(program, i, name));
      gl.linkProgram(program);
      return { program, at: {} };
    };
    this.grain = make(SHEET, GRAIN); this.drop = make(DROP, ARRIVAL, ["corner", "where", "how", "lean"]); this.ink = make(SHEET, INK);
    this.checked = false;
    this.empty = gl.createVertexArray();
    this.array = gl.createVertexArray(); this.data = gl.createBuffer();
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.data);
    [[1, 4, 0], [2, 4, 16], [3, 2, 32]].forEach(([i, n, offset]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, offset); gl.vertexAttribDivisor(i, 1); });
    gl.bindVertexArray(null);
    const { side, data } = drawFibres(Math.random);
    this.fibres = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.fibres);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, side, side, 0, gl.RG, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.maps = Array.from({ length: LAYERS }, () => ({ texture: gl.createTexture(), frame: gl.createFramebuffer(), ready: false, time: 0, way: 0 }));
    this.pulls = { texture: gl.createTexture(), frame: gl.createFramebuffer() };
    this.width = this.height = 0;
  }

  check() {
    const { gl } = this;
    for (const { program } of [this.grain, this.drop, this.ink]) if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "The ink does not run");
    this.checked = true;
  }

  use(one) {
    const { gl } = this;
    gl.useProgram(one.program);
    return (name, ...values) => {
      if (!(name in one.at)) one.at[name] = gl.getUniformLocation(one.program, name);
      if (values.length === 1 && Number.isInteger(values[0]) && !name.startsWith("dot")) gl.uniform1i(one.at[name], values[0]); else gl[`uniform${values.length}f`](one.at[name], ...values);
    };
  }

  room({ texture, frame }, width, height, format, kind) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, kind, gl.HALF_FLOAT, null);
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  }

  // The sheet has the size of the screen, in as many points.
  size(width, height, ratio) {
    if (width === this.width && height === this.height && ratio === this.ratio) return;
    this.falling = null;
    this.width = width; this.height = height; this.ratio = ratio;
    this.canvas.width = Math.round(width * ratio); this.canvas.height = Math.round(height * ratio);
    const scale = Math.min(1.25, ratio, Math.sqrt(2.6e6 / (width * height)));
    this.across = Math.round(width * scale); this.down = Math.round(height * scale);
    for (const map of this.maps) if (!map.way) { map.ready = false; this.room(map, this.across, this.down, this.gl.R16F, this.gl.RED); map.fits = true; } else map.fits = false;
    this.room(this.pulls, Math.round(this.across / 2), Math.round(this.down / 2), this.gl.RGBA16F, this.gl.RGBA);
  }

  // Throws the drops for the next change into a free map.
  throwDrops(map = this.maps.find((one) => !one.way && !one.ready)) {
    this.prepare(map);
    while (this.throwSome(1e9)) { /* all of them */ }
  }

  // The same little by little, so that nothing on the page has to wait for it: first prepare(),
  // then throwSome() for as long as it says that there is more.
  prepare(map = this.maps.find((one) => !one.way && !one.ready)) {
    this.falling = null;
    if (!map || !this.width || this.lost) return;
    const { gl, width, height, across, down } = this;
    if (!this.checked) this.check();
    if (map.fits === false) { this.room(map, across, down, gl.R16F, gl.RED); map.fits = true; }
    const parts = rain(width, height), unit = Math.sqrt(width * height);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pulls.frame);
    gl.viewport(0, 0, Math.round(across / 2), Math.round(down / 2));
    const pull = this.use(this.grain);
    pull("size", width / unit, height / unit + 1e-6); pull("seed", Math.random() * 60 + 0.01, Math.random() * 60 + 0.01);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.frame);
    gl.clearBufferfv(gl.COLOR, 0, [99, 0, 0, 0]);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.data);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(parts.flat()), gl.DYNAMIC_DRAW);
    this.falling = { map, parts, done: 0 };
  }

  // As many drops as cover `area` CSS pixels.
  throwSome(area) {
    const { gl, width, height, across, down, falling } = this;
    if (!falling) return false;
    const { map, parts, done } = falling;
    let end = done, sum = 0;
    while (end < parts.length && sum < area) { sum += Math.min(4 * parts[end][3] ** 2, width * height) + 400; end += 1; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.frame);
    gl.viewport(0, 0, across, down);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MIN); gl.blendFunc(gl.ONE, gl.ONE); // whoever is there first counts
    const fall = this.use(this.drop);
    fall("size", width + 0.001, height + 0.001); fall("grain", 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.pulls.texture);
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.data);
    [[1, 4, 0], [2, 4, 16], [3, 2, 32]].forEach(([i, n, offset]) => gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, done * 40 + offset));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, end - done);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
    falling.done = end;
    if (end < parts.length) return true;
    map.ready = true;
    this.falling = null;
    return false;
  }

  get busy() { return this.maps.some((map) => map.way); }

  // Another change. Whoever clicks more often than there are sheets sees the last one draw back.
  start() {
    while (this.throwSome(1e9)) { /* whatever is still in the air */ }
    let map = this.maps.find((one) => !one.way && one.ready);
    if (!map) { map = this.maps.find((one) => !one.way); if (map) this.throwDrops(map); }
    if (map) { map.way = 1; map.time = 0.03; return; }
    const last = this.maps.reduce((a, b) => (b.time < a.time ? b : a));
    last.way = last.way > 0 ? -2.4 : 1;
  }

  // One picture, `dt` seconds later. Answers with true once every sheet is full.
  step(dt) {
    const { gl, canvas, maps } = this;
    for (const map of maps) if (map.way) {
      map.time = Math.min(SOAKED, map.time + dt * map.way);
      if (map.time <= 0) { map.way = 0; map.time = 0; } // drawn back: these drops can fall again
    }
    const full = maps.every((map) => !map.way || map.time >= SOAKED);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const set = this.use(this.ink);
    maps.forEach((map, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, map.texture); set("abc"[i], i); });
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.fibres); set("fibres", 3);
    set("time", ...maps.map((map) => map.time)); set("screen", canvas.width + 1e-3, canvas.height + 1e-3); set("texel", 1 / this.across, 1 / this.down);
    set("dot1", this.ratio); set("dotwash", this.wash);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    return full;
  }

  // Dry: all of it is the page's own colour now.
  clear() { for (const map of this.maps) { if (map.way) map.ready = false; map.way = 0; map.time = 0; } }
}
