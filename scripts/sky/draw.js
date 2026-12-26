// Draws a nebula in a page, with nothing but numbers: dust in space, stars hidden in it that light it
// up, and the shadows it throws on itself. make.mjs runs this. What the dust looks like as a whole is
// said by `shape` and `extra` (form.mjs), everything finer comes from here.
const HASH = `
uvec3 pcg3(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(ivec3 c, uint seed) { return vec3(pcg3(uvec3(c + 8192) + seed * uvec3(7919u, 104729u, 1299709u)) >> 8u) / 16777215.; }
float perlin(vec3 p, float period, uint seed) {
  vec3 c = floor(p), f = p - c, w = f * f * f * (f * (f * 6. - 15.) + 10.); float v[8];
  for (int i = 0; i < 8; i++) { vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2); vec3 k = c + o; if (period > 0.) { k = mod(k, period); } v[i] = dot(rnd(ivec3(k), seed) * 2. - 1., f - o); }
  return mix(mix(mix(v[0], v[1], w.x), mix(v[2], v[3], w.x), w.y), mix(mix(v[4], v[5], w.x), mix(v[6], v[7], w.x), w.y), w.z);
}
float worley(vec3 p, float period, uint seed) {
  vec3 c = floor(p), f = p - c; float best = 9.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 o = vec3(x, y, z), k = c + o; if (period > 0.) k = mod(k, period); vec3 d = o + rnd(ivec3(k), seed) - f; best = min(best, dot(d, d)); }
  return sqrt(best);
}
float fbm(vec3 p, int n, float gain, uint seed) { float s = 0., a = 1., t = 0.; for (int i = 0; i < n; i++) { s += a * perlin(p, 0., seed + uint(i)); t += a; a *= gain; p = p * 2.03 + 11.7; } return s / t; }
`;
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;
`;
// A block of noise that repeats: soft, puffy, puffier, creased.
const NOISE = `${HEAD}${HASH}
uniform float slice; uniform float size; out vec4 o;
float puffs(vec3 p, float f, uint s) { return (1. - worley(p * f, f, s)) * .58 + (1. - worley(p * f * 2., f * 2., s + 1u)) * .28 + (1. - worley(p * f * 4., f * 4., s + 2u)) * .14; }
void main() {
  vec3 p = vec3(gl_FragCoord.xy, slice + .5) / size;
  float soft = 0., crease = 0., a = 1., t = 0., f = 4.;
  for (int i = 0; i < 5; i++) { soft += a * perlin(p * f, f, uint(i)); crease += a * (1. - 2.4 * abs(perlin(p * f, f, uint(i + 20)))); t += a; a *= .55; f *= 2.; }
  o = vec4(soft / t * 1.3 + .5, puffs(p, 4., 40u), puffs(p, 8., 50u), clamp(crease / t, 0., 1.));
}`;
const BOX = `const vec3 BOX = vec3(2.1, 1.35, 1.);`;
const FORM = (shape) => `${HEAD}${HASH}${BOX}
uniform float slice; uniform vec3 size; uniform sampler3D noise; uniform vec4 stars[4]; out vec4 o;
${shape}
void main() { vec3 p = (vec3(gl_FragCoord.xy, slice + .5) / size * 2. - 1.) * BOX; o = vec4(form(p), 0., 0., 1.); }`;
// How much lies between each place and each of the stars.
const LIGHT = `${HEAD}${BOX}
uniform float slice; uniform vec3 size; uniform sampler3D shape; uniform vec4 stars[4]; uniform float thick; out vec4 o;
void main() {
  vec3 p = (vec3(gl_FragCoord.xy, slice + .5) / size * 2. - 1.) * BOX;
  vec4 all = vec4(0.);
  for (int s = 0; s < 4; s++) {
    vec3 way = stars[s].xyz - p; float sum = 0.;
    for (int i = 0; i < 96; i++) { float t = (float(i) + .5) / 96.; t *= t; sum += smoothstep(0., .22, texture(shape, (p + way * t) / BOX * .5 + .5).r) * 2. * sqrt(t); }
    all[s] = sum / 96. * length(way) * thick;
  }
  o = all;
}`;
const LOOK = (extra) => `${HEAD}${HASH}${BOX}
uniform sampler3D noise, shape, shade; uniform vec4 stars[4]; uniform vec4 view; uniform vec2 screen; uniform vec2 slab; uniform float thick, steps, far, shift, rim, body, haze, fibre, rough, aura, near2; out vec4 o;
// The wind of the stars at some place: away from them, from the brighter and nearer ones more.
vec3 wind(vec3 p) { vec3 sum = vec3(0.); for (int k = 0; k < 3; k++) { vec3 a = p - stars[k].xyz; float r2 = dot(a, a) + .02; sum += a / r2 * stars[k].w / sqrt(r2); } sum += (texture(noise, p * .6 + .77).rgb - .5) * 1.6 * length(sum); return normalize(sum); }
// Noise drawn out along it.
vec4 drawn(vec3 p, vec3 w, float len) { vec4 sum = vec4(0.); for (int j = -3; j <= 3; j++) sum += texture(noise, p + w * float(j) * len) * (4. - abs(float(j))); return sum / 16.; }
float puff(vec3 p, float s, vec3 w, float fine) {
  vec3 bent = p + (texture(noise, p * .9 + .2).rgb - .5) * .07;
  float a = texture(noise, bent * 1.15).g - .5, b = texture(noise, bent.zxy * 2.6 + .37).b - .45, more = 0.;
  if (fine > 0.) {
    vec4 one = drawn(bent * 2.3 + .13, w, .034), two = drawn(bent.yzx * 5.9 + .71, w.yzx, .03), three = texture(noise, bent.zxy * 13.7 + .23);
    more = (one.b - .45) * .36 * fibre + (one.a - .42) * .3 * fibre + (two.b - .45) * .24 + (two.a - .42) * .2 * fibre + (three.b - .45) * .075 + (three.a - .42) * .06;
  }
  return s + (a * .32 + b * .2 * (1. - .4 * fibre) + more) * rough * (1. - smoothstep(.3, .9, s) * .4);
}
float thickness(float s) { return smoothstep(0., .1, s) * (.3 + .7 * smoothstep(.02, .45, s)); }
float henyey(float c, float g) { float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5) * .25; }
void main() {
  vec2 at = ((gl_FragCoord.xy + shift) / screen * 2. - 1.) * view.zw + view.xy;
  vec3 eye = vec3(0., 0., far), dir = normalize(vec3(at, 0.) - eye);
  float from = (far - slab.x) / -dir.z, to = (far - slab.y) / -dir.z, h = (to - from) / steps;
  float jitter = rnd(ivec3(gl_FragCoord.xy, 77 + int(shift * 64.)), 5u).x, seen = 1., sum = 0.; vec2 deep = vec2(0.);
  for (float i = 0.; i < steps; i++) {
    vec3 p = eye + dir * (from + (i + jitter) * h), u = p / BOX * .5 + .5, w = wind(p);
    float s = texture(shape, u).r, d = 0., skin = 0., air = 0.;
    vec4 tau = texture(shade, u);
    if (s > -.4) { s = puff(p, s, w, 1.); d = thickness(s); skin = smoothstep(-.05, .02, s) * (1. - smoothstep(.02, .15, s)); air = s < 0. ? exp(s * 16.) : exp(-s * 40.); }
    ${extra}
    float lit = 0., burn = 0.;
    for (int k = 0; k < 4; k++) {
      if (stars[k].w <= 0.) continue;
      vec3 way = stars[k].xyz - p; float r2 = dot(way, way), r = sqrt(r2); way /= r;
      float t = tau[k], flux = stars[k].w / (r2 + near2);
      if (k < 3 && d > 0.) { float close = 0.; for (float j = 1.; j <= 5.; j++) { vec3 q = p + way * (.0035 * j * j); close += thickness(puff(q, texture(shape, q / BOX * .5 + .5).r, w, 0.)) * (j * 2. - 1.); } t += close * .0035 * thick; }
      float c = dot(dir, -way), a = 1., b = 1., part = 0.;
      for (int m = 0; m < 5; m++) { part += b * henyey(c, .5 * a) * exp(-t * a); a *= .42; b *= .5; }
      lit += part * flux;
      burn += exp(-t * 1.4) * flux;
    }
    float o2 = d * thick, full = o2 + gas * 3., hold = exp(-full * h);
    float light = lit * o2 * body + burn * (skin * rim * 14. + gas * haze * 10. + air * aura);
    float came = seen * light * (full > 1e-4 ? (1. - hold) / full : h), there = came + .3 * seen * (1. - hold);
    sum += came; deep += vec2(there * p.z, there);
    seen *= hold;
    if (seen < .002) { seen = 0.; break; }
  }
  o = vec4(sum, seen, deep);
}`;

window.makeNebula = async ({ shape, extra, stars, rim = 1, body = 0.6, haze = 1, fibre = 0.6, rough = 1, aura = 0.6, near2 = 0.18, thick = 60, volume = [448, 288, 208], noise = 128, view = [0, 0, 1.6, 1], far = 4.4, steps = 260 }) => {
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });
  if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("no float targets");
  gl.getExtension("OES_texture_float_linear");
  gl.bindVertexArray(gl.createVertexArray());
  const program = (frag) => {
    const p = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + code.split("\n").map((l, i) => `${i + 1}: ${l}`).slice(0, 80).join("\n")); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const block = ([w, h, d], format, wrap) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, format, w, h, d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_WRAP_R, wrap]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    return t;
  };
  const frame = gl.createFramebuffer(), pause = () => new Promise((r) => setTimeout(r));
  const bind = (p, maps, set) => {
    gl.useProgram(p);
    Object.entries(maps).forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_3D, t); gl.uniform1i(gl.getUniformLocation(p, name), i); });
    for (const [name, v] of Object.entries(set)) { const at = gl.getUniformLocation(p, name); if (name === "stars") gl.uniform4fv(at, v.flat()); else if (Array.isArray(v)) gl[`uniform${v.length}f`](at, ...v); else gl.uniform1f(at, v); }
  };
  const fill = async (p, target, [w, h, d], maps, set) => {
    bind(p, maps, set); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, w, h);
    const at = gl.getUniformLocation(p, "slice");
    for (let z = 0; z < d; z += 1) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, target, 0, z); gl.uniform1f(at, z); gl.drawArrays(gl.TRIANGLES, 0, 3); if (z % 8 === 7) { gl.finish(); await pause(); } }
  };
  const all = [...stars, ...Array(4).fill([0, 0, 50, 0])].slice(0, 4), n3 = [noise, noise, noise];
  const N = block(n3, gl.RGBA8, gl.REPEAT); await fill(program(NOISE), N, n3, {}, { size: noise });
  const S = block(volume, gl.RGBA16F, gl.CLAMP_TO_EDGE); await fill(program(FORM(shape)), S, volume, { noise: N }, { size: volume, stars: all });
  const half = volume.map((v) => v / 2), L = block(half, gl.RGBA16F, gl.CLAMP_TO_EDGE); await fill(program(LIGHT), L, half, { shape: S }, { size: half, stars: all, thick });
  const look = program(LOOK(extra));
  // One slab of it as numbers: [light, how much is seen through] for every point.
  return async ({ width, height, slab = [0.95, -0.95], samples = 1, tile = 256, seen = view, count = steps }) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, width, height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (samples > 1 && !gl.getExtension("EXT_float_blend")) throw new Error("no blending of floats");
    gl.enable(gl.SCISSOR_TEST); if (samples > 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
    for (let s = 0; s < samples; s += 1) {
      bind(look, { noise: N, shape: S, shade: L }, { stars: all, view: seen, screen: [width, height], slab, thick, steps: count, far, rim, body, haze, fibre, rough, aura, near2, shift: samples > 1 ? (s + 0.5) / samples - 0.5 : 0 });
      for (let y = 0; y < height; y += tile) for (let x = 0; x < width; x += tile) { gl.scissor(x, y, tile, tile); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); await pause(); }
    }
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    const raw = new Float32Array(width * height * 4), out = new Float32Array(width * height * 3); gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, raw);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) { const a = ((height - 1 - y) * width + x) * 4, b = (y * width + x) * 3; out[b] = raw[a] / samples; out[b + 1] = raw[a + 1] / samples; out[b + 2] = raw[a + 3] > 1e-9 ? raw[a + 2] / raw[a + 3] : 9; }
    gl.deleteTexture(t);
    return out;
  };
};
