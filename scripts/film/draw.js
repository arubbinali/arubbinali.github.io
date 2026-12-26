// What the film is drawn with. Lengths: the picture is 16 wide and 9 high. Light is linear here and becomes a picture in the last step.
import { DIM, PLACES, STARS, starsOf } from "../../src/scene/nebula.js";
import { WHOLE, kit } from "./gl.js";

export const WIDE = 2560, HIGH = 1440;
export const canvas = document.querySelector("canvas"); canvas.width = WIDE; canvas.height = HIGH;
export const K = kit(canvas);
const { gl, program, texture, target, into, all, quad, points } = K;
export const D = 14, LENS = D / 4.5, TURN = Math.PI * 2; // at the distance D the picture shows 16 by 9
let jitter = [0, 0];

const PLANE = `uniform vec3 c, r, u; uniform float lens; uniform vec2 jitter, grow; out vec2 q;
void main() { q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * grow; vec3 p = c + r * q.x + u * q.y; float w = -p.z; gl_Position = vec4((p.x * lens * .5625 + jitter.x * w), p.y * lens + jitter.y * w, 0., w); }`;
const BOX = `float box(vec2 p, vec2 h, float r) { vec2 d = abs(p) - h + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float chance(vec2 p) { vec3 k = fract(vec3(p.xyx) * .1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }`;

// A flat thing with round corners: a window, or a piece of one. Around it is a line that is brighter at the top.
const sheetOf = program(PLANE, `in vec2 q; out vec4 o; ${BOX}
uniform vec2 half_, grow; uniform float corner, line, seen, pic, turn, blur, bias; uniform vec4 fill, part; uniform vec3 shade, rim, shine; uniform sampler2D map, over; uniform vec4 melt; uniform vec2 screen;
vec3 look(sampler2D m, vec2 uv) {
  if (blur <= 0.) return texture(m, uv, bias).rgb;
  vec3 sum = vec3(0.); vec2 reach = blur * part.zw / (half_ * 2.); float lod = log2(max(1., blur * part.z * float(textureSize(m, 0).x) / (half_.x * 2.) * .34));
  for (int i = 0; i < 28; i++) { float a = float(i) * 2.39996, d = sqrt((float(i) + .5) / 28.); sum += textureLod(m, clamp(uv + vec2(cos(a), sin(a)) * d * reach, part.xy + .001, part.xy + part.zw - .001), lod).rgb; }
  return sum / 28.;
}
void main() {
  vec2 p = q * half_; float d = box(p, half_, corner), w = max(fwidth(d), 1e-4), a = clamp(.5 - d / w, 0., 1.);
  if (a <= 0.) discard;
  vec2 uv = part.xy + vec2(.5 + .5 * q.x, .5 - .5 * q.y) * part.zw; vec3 col = fill.rgb;
  if (pic > 0.) { vec3 t = look(map, uv); if (turn > 0.) t = mix(t, look(over, uv), turn); col = mix(col, t, pic); }
  col *= shade;
  col += rim * clamp(.5 + (d + line) / w, 0., 1.) * (.3 + .7 * smoothstep(-1., 1., q.y + q.x * .25));
  // Light that glides over it, as over glass.
  float far = q.x * .8 - q.y * .35 - shine.x; col += shine.z * exp(-far * far / (shine.y * shine.y)) * (.5 + .5 * smoothstep(-1., 1., q.y));
  a *= seen * max(fill.a, pic);
  // Falling to dust, and out of dust.
  if (melt.x > 0.) { float n = chance(floor(uv * vec2(1100., 620.))); a *= melt.x < 1.5 ? 1. - smoothstep(0., .1, melt.y - melt.z - gl_FragCoord.x / screen.x * melt.w - n * .13) : smoothstep(0., .16, melt.y - melt.z - uv.x * melt.w - n * .22); }
  o = vec4(col * a, a);
}`);
const shadowOf = program(PLANE, `in vec2 q; out vec4 o; ${BOX} uniform vec2 half_; uniform float corner, soft, dark;
void main() { float d = box(q * half_, half_, corner + soft * .5), k = clamp(.5 - d / (2. * soft), 0., 1.); o = vec4(0., 0., 0., dark * k * k * (3. - 2. * k)); }`);
const glowOf = program(PLANE, `in vec2 q; out vec4 o; ${BOX} uniform vec2 half_; uniform float corner, soft, kind; uniform vec3 colour;
void main() {
  float a, d = box(q * half_, half_, corner);
  if (kind < .5) a = 1. - smoothstep(-soft, soft, d);                         // a soft patch
  else if (kind < 1.5) a = exp(-q.y * q.y * 5.) * smoothstep(1., .82, abs(q.x)); // a line of light
  else a = exp(-abs(d) / soft) * smoothstep(-soft * 6., 0., -abs(d));          // a ring
  o = vec4(colour * a, 0.);
}`);
const wordOf = program(PLANE, `in vec2 q; out vec4 o; uniform sampler2D map; uniform float blur, seen, whole; uniform vec3 colour;
void main() {
  vec2 uv = vec2(.5 + .5 * q.x, .5 - .5 * q.y); vec4 t = vec4(0.);
  if (blur <= .01) t = texture(map, uv, -.7);
  else { vec2 size = vec2(textureSize(map, 0)); float lod = log2(max(1., blur * .5)); for (int i = 0; i < 24; i++) { float a = float(i) * 2.39996, d = sqrt((float(i) + .5) / 24.); t += textureLod(map, uv + vec2(cos(a), sin(a)) * d * blur / size, lod); } t /= 24.; }
  o = whole > .5 ? vec4(t.rgb * t.a, t.a) * seen : vec4(colour * t.a, t.a) * seen;
}`);

const v3 = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], by: (a, k) => [a[0] * k, a[1] * k, a[2] * k], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit: (a) => v3.by(a, 1 / Math.hypot(...a)) };
export { v3 };
// A pose is nine numbers: the middle, the way to the right edge, and the way to the upper edge, as the camera sees them.
export const partOf = (pose, x, y, w, h, near = 0) => {
  const c = pose.slice(0, 3), r = pose.slice(3, 6), u = pose.slice(6, 9);
  let m = v3.add(v3.add(c, r, (x + w / 2) * 2 - 1), u, 1 - (y + h / 2) * 2);
  if (near) m = v3.add(m, v3.unit(v3.cross(r, u)), near);
  return [...m, ...v3.by(r, w), ...v3.by(u, h)];
};
// To know how fast things move, a moment can be drawn without drawing: then only the places of all things are written down.
export const watch = { list: null, dust: false };
const note = (p) => { for (const k of [-1, 1]) { const w = -(p[2] + p[5] * k + p[8] * k); watch.list.push(w > 0.5 ? ((p[0] + p[3] * k + p[6] * k) * LENS * 0.5625) / w : 9, w > 0.5 ? ((p[1] + p[4] * k + p[7] * k) * LENS) / w : 9); } };
export function moved(a, b) { let most = 0; if (a.length !== b.length) return null; for (let i = 0; i < a.length; i += 2) if (Math.abs(a[i]) < 1.3 && Math.abs(a[i + 1]) < 1.3) most = Math.max(most, Math.hypot(((a[i] - b[i]) * WIDE) / 2, ((a[i + 1] - b[i + 1]) * HIGH) / 2)); return most; }
const plane = (p) => ({ c: p.slice(0, 3), r: p.slice(3, 6), u: p.slice(6, 9), lens: LENS, jitter });
export function sheet(pose, half, { corner = 6, line = 1, seen = 1, fill = [0, 0, 0, 0], picture, next, turn = 0, part = [0, 0, 1, 1], pic = picture ? 1 : 0, blur = 0, bias = -0.9, shade = 1, rim = [0, 0, 0], shine = [9, 1, 0], melt = [0, 0, 0, 0] } = {}) {
  if (watch.list) { if (seen > 0.05) note(pose); return; }
  if (seen <= 0.002) return;
  sheetOf.use({ ...plane(pose), grow: [1, 1], half_: half, corner: Math.min(corner, half[0], half[1]), line, seen, fill, map: picture || blank, over: next || picture || blank, turn, part, pic, blur, bias, shade: Array.isArray(shade) ? shade : [shade, shade, shade], rim, shine, melt, screen: [WIDE, HIGH] }); quad();
}
export function shadow(pose, half, { soft = 40, dark = 0.6, corner = 6, down = 0.5 } = {}) {
  if (dark <= 0.002 || watch.list) return;
  const grow = [1 + (soft * 1.2) / half[0], 1 + (soft * 1.2) / half[1]], at = pose.slice(); const low = v3.by(pose.slice(6, 9), (-down * soft) / half[1]);
  at[0] += low[0]; at[1] += low[1]; at[2] += low[2];
  shadowOf.use({ ...plane(at), grow, half_: half, corner, soft, dark }); quad();
}
export function glow(pose, half, colour, { soft = 8, corner = 6, kind = 0 } = {}) {
  if (Math.max(...colour) <= 0.0005 || watch.list) return;
  const more = kind === 1 ? 0 : soft * (kind === 2 ? 6 : 1.05);
  glowOf.use({ ...plane(pose), grow: [1 + more / half[0], 1 + more / half[1]], half_: half, corner: Math.min(corner, half[0], half[1]), soft, colour, kind }); quad();
}
export function word(pose, picture, { blur = 0, seen = 1, colour = [1, 1, 1], whole = false } = {}) {
  if (watch.list) { if (seen > 0.05) note(pose); return; }
  if (seen <= 0.002) return;
  wordOf.use({ ...plane(pose), grow: [1, 1], map: picture, blur, seen, colour, whole: whole ? 1 : 0 }); quad();
}

// ---- Pictures
export const blank = texture(new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1), { mips: false });
export const bitmap = async (url) => createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
// Something drawn with a pen: `size` is in units of the picture. It is drawn large enough to be sharp.
export function drawn(wide, high, pen, fine = 1) {
  const scale = (HIGH / 9) * fine, sheet_ = new OffscreenCanvas(Math.ceil(wide * scale), Math.ceil(high * scale)), x = sheet_.getContext("2d");
  x.scale(scale, scale); pen(x);
  return { ...texture(sheet_), w: wide, h: high };
}

// ---- The sky: the nebula of the site, once for each picture
const sky = { map: target(WIDE, HIGH) }, WIDTH = 1.6;
const half = [0.5 / 1.12 * WIDTH, 0.5 / 1.12 * (WIDTH * 9) / 16];
export async function loadSky() {
  const [light, below] = await Promise.all(["wide-light", "wide-through"].map((n) => bitmap(`/src/assets/sky/${n}.avif`))), high = light.height / 2, plainly = { premultiplyAlpha: "none", colorSpaceConversion: "none" };
  const through = await createImageBitmap(below, 0, 0, below.width, high, plainly), deep = await createImageBitmap(below, 0, high, 96, 60, plainly), as = { colour: false, repeat: gl.MIRRORED_REPEAT };
  Object.assign(sky, { light: texture(light, as), through: texture(through, as), deep: texture(deep, { ...as, mips: false }) });
  sky.stars = points([[starsOf(WIDTH, STARS(WIDTH)), 4]]);
}
const clouds = program(WHOLE, `in vec2 at; out vec4 o; uniform sampler2D light, through; uniform vec2 half_; uniform float dim; ${PLACES}
void main() {
  vec2 p = middle + (at * 2. - 1.) * half_, a = place(p, 0), b = place(p, 1), c = place(p, 2);
  vec3 seen = vec3(texture(light, a).r, texture(light, b).g, texture(light, c).b), lit = seen * seen * vec3(shine(p, 0.), shine(p, 1.), shine(p, 2.));
  float s = sqrt(min(1., lit.x + texture(through, a).r * (lit.y + texture(through, b).g * lit.z)));
  o = vec4(vec3(pow(s * dim, 2.2)), 1.);
}`);
const stars = program(`layout(location = 0) in vec4 star; out float bright, size; uniform vec2 half_; uniform float unit, loop; uniform sampler2D through; ${PLACES}
void main() {
  vec2 p = star.xy + (eye.xy + (star.xy - middle) * eye.z) * star.w; float left = 1.;
  left *= textureLod(through, place(p, 0), 0.).r; left *= textureLod(through, place(p, 1), 0.).g; left *= textureLod(through, place(p, 2), 0.).b;
  float own = fract(sin(dot(star.xy, vec2(127.1, 311.7))) * 43758.5453);
  bright = star.z * left * (1. + (own < .25 ? .3 : .1) * sin(6.2831853 * (loop * floor(7. + fract(own * 57.) * 15.) + own)));
  size = unit * (star.z * .24 + .52); gl_PointSize = 2. * (size * (star.z > .5 ? 13. : 4.) + 1.); gl_Position = vec4((p - middle) / half_, 0., 1.);
}`, `in float bright, size; out vec4 o; uniform float dim; void main() { float r = length(gl_PointCoord - .5) * (2. * (size * (bright > .5 ? 13. : 4.) + 1.)) / size; float s = bright * (exp(-r * r * .5) + max(0., bright - .5) * .09 * exp(-r * .42)); o = vec4(vec3(pow(s, 2.2)) * dim, 0.); }`);
function drawSky(eye, time, loop, bright) {
  const seat = { deep: sky.deep, eye, middle: [WIDTH / 2, 0.5], half_: half, time, wide: WIDTH, through: sky.through };
  into(sky.map); gl.disable(gl.BLEND); clouds.use({ ...seat, light: sky.light, dim: DIM * bright }); all();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); stars.use({ ...seat, unit: HIGH / 900, loop, dim: 0.8 }); sky.stars();
}

// ---- Dust that floats in front of it, in the same space as the windows
const seeds = (many, each, start) => { let s = start; const one = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const l = new Float32Array(many * each); for (let i = 0; i < l.length; i += 1) l[i] = one(); return l; };
export { seeds };
const motes = points([[seeds(4200, 4, 7), 4]]);
const moteOf = program(`layout(location = 0) in vec4 s; uniform vec3 eye, right, up, back; uniform float lens, high, loop; uniform vec2 jitter; out float light;
void main() {
  vec3 room = vec3(52., 30., 46.), way = vec3(sin(6.2831853 * (loop * floor(1. + s.w * 2.9) + s.y)), cos(6.2831853 * (loop * floor(1. + s.x * 2.9) + s.z)), sin(6.2831853 * (loop + s.x))) * .7;
  vec3 p = (fract(s.xyz + (way - eye) / room) - vec3(.5, .5, .93)) * room; p = vec3(dot(p, right), dot(p, up), dot(p, back)); float w = -p.z;
  float size = (.008 + .013 * s.w * s.w * s.w) * lens * high * .5 / max(w, .1); light = min(1., size * size / 1.7) * (.05 + .32 * pow(fract(s.w * 91.7), 2.)) * smoothstep(1.2, 4., w) * (1. - smoothstep(20., 42., w));
  gl_PointSize = max(size, 1.4) * 2.; gl_Position = w < .5 ? vec4(9., 9., 9., 1.) : vec4(p.x * lens * .5625 + jitter.x * w, p.y * lens + jitter.y * w, 0., w);
}`, "in float light; out vec4 o; uniform float seen; void main() { float r = length(gl_PointCoord - .5) * 2.; o = vec4(vec3(light * seen * exp(-r * r * 3.) * step(r, 1.)), 0.); }");
export function motesAt(cam, loop, seen = 1) { if (watch.list) return; moteOf.use({ eye: cam.eye, right: cam.right, up: cam.up, back: cam.back, lens: LENS, high: HIGH, loop, jitter, seen }); motes(); }

// ---- The grains that windows and the title are made of for a moment
const grainOf = program(`layout(location = 0) in vec4 a; layout(location = 1) in vec4 b; layout(location = 2) in vec4 d; layout(location = 3) in vec4 s;
uniform vec3 eye, right, up, back, C[3], R[3], U[3]; uniform sampler2D w0, w1, w2, w3; uniform float lens, high, time, breaks, forms, spanA, spanB; uniform vec2 jitter; uniform vec2 sway; out vec4 light;
vec3 cam(vec3 p) { p -= eye; return vec3(dot(p, right), dot(p, up), dot(p, back)); }
vec3 on(int k, vec2 uv) { return cam(C[k] + R[k] * (uv.x * 2. - 1.) + U[k] * (1. - uv.y * 2.)); }
vec3 flow(vec3 p, float t) { return vec3(sin(p.y * .55 + t * .9) + .5 * sin(p.z * 1.1 + p.y * 1.3 - t * 1.3), sin(p.x * .42 - t * .8) + .5 * sin(p.x * 1.05 + p.z * .8 + t * 1.1), sin(p.x * .38 + p.y * .6 + t * .7)); }
void main() {
  int k = int(a.z); float t1 = breaks + a.w * spanA + s.x * .13, t2 = forms + d.x * spanB + s.y * .1, x1 = clamp((time - t1) / (.8 + .38 * s.z), 0., 1.), x2 = clamp((time - t2) / (.72 + .26 * s.w), 0., 1.);
  float e1 = 1. - pow(1. - x1, 3.), e2 = x2 * x2 * (3. - 2. * x2); e2 = mix(e2, e2 * e2, .3);
  vec3 p = on(k, a.xy), q = vec3(b.xy, -b.z), z = on(0, d.xy);
  vec3 c1 = (k == 0 ? textureLod(w0, a.xy, 1.) : k == 1 ? textureLod(w1, a.xy, 1.) : textureLod(w2, a.xy, 1.)).rgb, c2 = textureLod(w3, d.xy, 1.).rgb;
  q.xy += sway * (q.z + 14.) + .05 * vec2(sin(time * .9 + s.x * 40.), cos(time * .8 + s.y * 40.)) * b.w;
  vec3 here = mix(mix(p, q, e1), z, e2); float air = sin(3.14159 * x1), air2 = sin(3.14159 * x2);
  vec3 drift = flow(here * .8, time * 1.1); drift += .55 * flow(here * 2.1 + drift * 1.7, -time * 1.5); drift += .2 * flow(here * 5.3 + drift * 2.4, time * 1.9);
  here += drift * (air * 1.05 + air2 * .75) + (s.xyz - .5) * vec3(.45, .45, 3.) * (air * .8 + air2 * .7);
  bool haze = b.w > .5; float w = -here.z;
  vec3 star = vec3(haze ? .012 + .9 * pow(s.x, 13.) : .22 + .78 * s.x * s.x);
  vec3 col = mix(c1 * 1.15 + .012, star, smoothstep(0., .45, x1)); col = mix(col, c2 * 1.15 + .012, smoothstep(.55, 1., x2)); col = mix(col, vec3(.018 + 1.15 * pow(s.w, 11.)), .85 * max(air2, air));
  float seen = smoothstep(0., .06, time - t1) * (1. - smoothstep(0., .16, time - t2 - (.72 + .26 * s.w) - .05));
  float size = (haze ? .0068 + .0046 * pow(s.y, 4.) : .0064 + .003 * s.y) * lens * high * .5 * 14. / max(w, 1.) / 14.; size *= 1.;
  light = vec4(col * seen * min(1., size * size * 1.2), 0.); gl_PointSize = max(size, .9) * 2.4;
  gl_Position = seen <= 0. || w < .5 ? vec4(9., 9., 9., 1.) : vec4(here.x * lens * .5625 + jitter.x * w, here.y * lens + jitter.y * w, 0., w);
}`, "in vec4 light; out vec4 o; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; o = vec4(light.rgb * exp(-r * r * 2.4), 0.); }");
export const grains = (cam, windows, pictures, values, draw) => {
  grainOf.use({ eye: cam.eye, right: cam.right, up: cam.up, back: cam.back, C: null, lens: LENS, high: HIGH, jitter, ...pictures, ...values, ...windows }); draw();
};
export const grainUniforms = grainOf;

// ---- And the dust that a question turns into on its way to become the answer
const sparkOf = program(`layout(location = 0) in vec4 a; layout(location = 1) in vec4 s; uniform vec3 c0, r0, u0, c1, r1, u1, tint; uniform vec2 jitter, lag; uniform float lens, high, time; out vec4 light;
vec3 flow(vec3 p, float t) { return vec3(sin(p.y * 1.3 + t * .9) + .5 * sin(p.z * 1.9 + p.y * 2.3 - t * 1.3), sin(p.x * 1.1 - t * .8) + .5 * sin(p.x * 2.2 + p.z * 1.4 + t * 1.1), sin(p.x * .9 + p.y * 1.2 + t * .7)); }
void main() {
  float start = a.z * lag.x + a.w * lag.y + s.x * s.x * .3, long_ = .4 + .34 * s.y, x = clamp((time - start) / long_, 0., 1.), e = mix(x * x * (3. - 2. * x), 1. - pow(1. - x, 3.), .4), air = sin(3.14159 * x);
  vec3 p = c0 + r0 * (a.x * 2. - 1.) + u0 * (1. - a.y * 2.), q = c1 + r1 * (a.z * 2. - 1.) + u1 * (1. - a.w * 2.), here = mix(p, q, e);
  vec3 drift = flow(here * 1.1, time * 1.6); drift += .5 * flow(here * 2.6 + drift, -time * 1.9);
  here += drift * air * (.12 + .3 * s.w) + vec3(0., 0., air * (.3 + 1.5 * s.z) + .06) + (fract(s.wzy * 7.31) - .5) * vec3(.7, .42, .9) * air * (.35 + s.x);
  float w = -here.z, seen = smoothstep(0., .05, time - start) * (1. - smoothstep(.02, .2, time - start - long_));
  float size = (.0052 + .0034 * s.w * s.w) * lens * high * .5 * 14. / max(w, 1.) / 14.;
  light = vec4(mix(vec3(.95), tint, .12 + .62 * s.z * s.z) * (.1 + .9 * pow(fract(s.w * 13.7), 4.)) * seen * min(1., size * size * 1.2), 0.); gl_PointSize = max(size, .9) * 2.4;
  gl_Position = seen <= 0. ? vec4(9., 9., 9., 1.) : vec4(here.x * lens * .5625 + jitter.x * w, here.y * lens + jitter.y * w, 0., w);
}`, "in vec4 light; out vec4 o; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; o = vec4(light.rgb * exp(-r * r * 2.4), 0.); }");
export function sparks(time, draw, from, to, { lag = [0, 0.5], tint = [0, 1, 0.87] } = {}) {
  if (time < 0 || time > lag[0] + lag[1] + 1.1) return;
  if (watch.list) { watch.dust = true; return; }
  const [a, b] = [plane(from), plane(to)]; sparkOf.use({ c0: a.c, r0: a.r, u0: a.u, c1: b.c, r1: b.r, u1: b.u, lens: LENS, high: HIGH, jitter, time, lag, tint }); draw();
}

// ---- From many moments to one picture
const now = target(WIDE, HIGH), sum = target(WIDE, HIGH, gl.RGBA32F), steps = [2, 4, 8, 16, 32].map((k) => [target(Math.ceil(WIDE / k), Math.ceil(HIGH / k)), target(Math.ceil(WIDE / k), Math.ceil(HIGH / k))]);
const copy = program(WHOLE, "in vec2 at; out vec4 o; uniform sampler2D map; uniform float much; void main() { o = texture(map, at) * much; }");
const smaller = program(WHOLE, `in vec2 at; out vec4 o; uniform sampler2D map; uniform vec2 dot_; uniform float first;
void main() { vec3 s = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); vec3 c = texture(map, at + vec2(x, y) * dot_).rgb; s += (first > .5 ? min(c, 4.) : c) * w; } o = vec4(s / 16., 1.); }`);
const larger = program(WHOLE, `in vec2 at; out vec4 o; uniform sampler2D map, own; uniform vec2 dot_; uniform float share;
void main() { vec3 s = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(map, at + vec2(x, y) * dot_).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); o = vec4(texture(own, at).rgb + s / 16. * share, 1.); }`);
const print = program(WHOLE, `in vec2 at; out vec4 o; uniform sampler2D sum, soft; uniform float bloom, grain;
vec3 screen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float speck(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  vec3 c = texelFetch(sum, ivec2(gl_FragCoord.xy), 0).rgb + texture(soft, at).rgb * bloom; vec2 k = (at - .5) * vec2(1., .72);
  c *= 1. - .55 * smoothstep(.28, .72, length(k)); c = mix(c, .8 + .2 * (1. - exp(-(c - .8) / .2)), step(.8, c));
  c = screen(c); c += (speck(gl_FragCoord.xy) - speck(gl_FragCoord.xy + 47.)) * grain / 255.; o = vec4(c, 1.);
}`);
// `moments` are the times to draw, `scene(time)` draws one of them.
export function develop(moments, behind, scene, { bloom = 0.05, fine = false, spread = 1 } = {}) { // spread: how far the moments are set apart, in dots, against steps
  drawSky(...behind);
  into(sum); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  moments.forEach((time, i) => {
    jitter = [((((i + 0.5) * 0.7548776662) % 1) - 0.5) * 2 * spread / WIDE, ((((i + 0.5) * 0.5698402909) % 1) - 0.5) * 2 * spread / HIGH];
    into(now); gl.disable(gl.BLEND); copy.use({ map: sky.map, much: 1 }); all();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); scene(time);
    into(sum); gl.blendFunc(gl.ONE, gl.ONE); copy.use({ map: now, much: 1 / moments.length }); all();
  });
  gl.disable(gl.BLEND);
  steps.forEach(([to], i) => { const from = i ? steps[i - 1][0] : sum; into(to); smaller.use({ map: from, dot_: [1 / from.wide, 1 / from.high], first: i ? 0 : 1 }); all(); });
  for (let i = steps.length - 2; i >= 0; i -= 1) { const from = i === steps.length - 2 ? steps[i + 1][0] : steps[i + 1][1]; into(steps[i][1]); larger.use({ map: from, own: steps[i][0], dot_: [1 / from.wide, 1 / from.high], share: 0.85 }); all(); }
  if (fine) { into(exact.map ||= target(WIDE, HIGH, gl.RGBA16F, false)); print.use({ sum, soft: steps[0][1], bloom, grain: 0 }); all(); return exact.map; }
  into(null); print.use({ sum, soft: steps[0][1], bloom, grain: 0.75 }); all(); return null;
}
const exact = {};
