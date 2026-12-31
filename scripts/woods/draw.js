// Draws the woods, one layer at a time: every tree with all its twigs, in the light of the whole sky. For each
// of many passes the light comes from another part of the sky and throws its own shadows; together that is
// what the eye sees on a grey day. Without any mist, which is only added where it moves (src/scene/woods.js).
import { dice, mesh, spruce } from "./grow.js";
import { LAYERS, VIEWS, ground, noise } from "./land.js";

const KINDS = [
  { seed: 11, wide: 0.165, bare: 0.09, thin: 0.06, droop: 0.55 }, { seed: 23, wide: 0.145, bare: 0.12, thin: 0.1, droop: 0.7 },
  { seed: 37, wide: 0.19, bare: 0.05, thin: 0.05, droop: 0.42 }, { seed: 41, wide: 0.13, bare: 0.2, thin: 0.2, droop: 0.6 },
  { seed: 59, wide: 0.175, bare: 0.14, thin: 0.13, droop: 0.8 }, { seed: 67, wide: 0.12, bare: 0.3, thin: 0.32, droop: 0.5 },
  { seed: 73, wide: 0.21, bare: 0.03, thin: 0.03, droop: 0.35, whorls: 36, size: 0.036 }, // a young one
];
const VERT = `#version 300 es
layout(location=0) in vec3 place; layout(location=1) in vec3 face; layout(location=2) in vec3 pic; layout(location=3) in vec4 tree; layout(location=4) in vec4 how;
uniform mat4 view, sun; uniform bool dark;
out vec3 p, n, uv; out vec4 lit; out vec2 own;
void main() {
  float c = cos(how.x), s = sin(how.x); mat2 turn = mat2(c, s, -s, c);
  vec3 q = place * vec3(how.y, 1., how.y); q.xz = turn * q.xz; n = face; n.xz = turn * n.xz;
  p = tree.xyz + q * tree.w; uv = pic; own = vec2(how.z, place.y * tree.w);
  lit = sun * vec4(p + n * .05, 1.);
  gl_Position = dark ? lit : view * vec4(p, 1.);
}`;
const TREE = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 p, n, uv; in vec4 lit; in vec2 own; uniform sampler2D twigs; uniform sampler2DShadow shade; uniform vec3 to; uniform float much; uniform vec2 range; uniform bool dark, soil; out vec4 color;
void main() {
  float wood = step(uv.z, -.5), a = 1.; vec3 c = vec3(.055, .045, .036);
  if (wood < .5) { vec4 t = texture(twigs, uv.xy); a = t.a; c = pow(t.rgb / max(t.a, .3), vec3(2.2)) * mix(.26, 1., uv.z); }
  if (a < .42) discard;
  if (dark) { color = vec4(1.); return; }
  float seen = texture(shade, lit.xyz * .5 + .5), up = dot(normalize(n), to);
  // Needles let some light through.
  float light = seen * much * (max(up, 0.) * .85 + max(-up, 0.) * .42 + .16);
  float l = dot(c, vec3(.25, .65, .1)) * own.x * light;
  float d = -p.z;
  color = vec4(l, 1., log(d / range.x) / log(range.y / range.x), own.y / 36.);
}`;
const SOIL_V = `#version 300 es
layout(location=0) in vec3 place; layout(location=1) in vec3 face; uniform mat4 view, sun; uniform bool dark; out vec3 p, n; out vec4 lit;
void main() { p = place; n = face; lit = sun * vec4(p + n * .3, 1.); gl_Position = dark ? lit : view * vec4(p, 1.); }`;
const SOIL_F = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 p, n; in vec4 lit; uniform sampler2DShadow shade; uniform vec3 to; uniform float much; uniform vec2 range; uniform bool dark; out vec4 color;
void main() { if (dark) { color = vec4(1.); return; } float l = texture(shade, lit.xyz * .5 + .5) * max(dot(normalize(n), to), 0.) * much * .035; color = vec4(l, 1., clamp(log(-p.z / range.x) / log(range.y / range.x), 0., 1.), 0.); }`;
const FULL = `#version 300 es
out vec2 at; void main() { vec2 c = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); at = c * .5 + .5; gl_Position = vec4(c, 0., 1.); }`;
const ADD = `#version 300 es
precision highp float; in vec2 at; uniform sampler2D one; out vec4 color; void main() { color = texelFetch(one, ivec2(gl_FragCoord.xy), 0); }`;

const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) for (let k = 0; k < 4; k += 1) o[i * 4 + j] += b[i * 4 + k] * a[k * 4 + j]; return o; };
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Where the trees of a layer stand.
export function plant({ from, to, apart }, half) {
  const all = KINDS.map(() => []), r = dice(Math.round(from) + 5), high = [Infinity, -Infinity];
  for (let d = from; d < to; d += apart) {
    const reach = half * (d + apart) + 14, step = apart;
    for (let x = -reach; x < reach; x += step) {
      const px = x + (r() - 0.5) * step * 1.1, pd = d + (r() - 0.5) * step * 1.1, [a, b, c, e, f, g] = [r(), r(), r(), r(), r(), r()];
      const y = ground(px, pd), open = noise(px / 85 + 3, pd / 85) + 0.5 * noise(px / 30, pd / 30 + 8);
      if (a < 0.1 + Math.max(0, -open - 0.12) * 1.7) continue;
      if (from < 100 && pd < 135 && Math.abs(px + 3) < half * 84 + (135 - pd) * 0.3) continue; // the view is open in the middle
      const steep = Math.hypot(ground(px + 4, pd) - y, ground(px, pd + 4) - y) / 4;
      if (steep > 1.25 && b < 0.75) continue;
      const old = 0.62 + 0.5 * noise(px / 60 + 20, pd / 60) + 0.35 * (c - 0.5), young = e < 0.2, size = young ? 5 + 7 * f : (13 + 17 * Math.min(1.1, Math.max(0.05, old))) * (0.8 + 0.42 * f);
      const kind = young ? 6 : Math.floor(g * 5.999);
      all[kind].push(px, y - 0.4, -pd, size, b * 6.283, 0.86 + 0.34 * a, 0.72 + 0.5 * e, 0);
      high[0] = Math.min(high[0], y - 1); high[1] = Math.max(high[1], y + size);
    }
  }
  return { all: all.map((list) => new Float32Array(list)), high };
}

export async function begin(url) {
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });
  gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_float_blend"); const fine = gl.getExtension("EXT_texture_filter_anisotropic");
  const build = (v, f) => { const m = gl.createProgram(); for (const [k, c] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(k); gl.shaderSource(s, c); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(m, s); } gl.linkProgram(m); if (!gl.getProgramParameter(m, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(m)); return m; };
  const trees = build(VERT, TREE), soil = build(SOIL_V, SOIL_F), add = build(FULL, ADD), none = gl.createVertexArray();
  const set = (m, values) => { gl.useProgram(m); for (const [k, v] of Object.entries(values)) { const at = gl.getUniformLocation(m, k); if (!at) continue; if (v instanceof Float32Array) gl.uniformMatrix4fv(at, false, v); else if (Array.isArray(v)) gl[`uniform${v.length}f`](at, ...v); else if (typeof v === "boolean") gl.uniform1i(at, v ? 1 : 0); else if (typeof v === "string") gl.uniform1i(at, Number(v)); else gl.uniform1f(at, v); } };

  const picture = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" }), sheet = gl.createTexture();
  // Its small sizes keep as much of the needles as the large one has, or far trees would go bald.
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sheet);
  let side = picture.width; const pen = new OffscreenCanvas(side, side).getContext("2d", { willReadFrequently: true }); pen.drawImage(picture, 0, 0);
  let now = new Float32Array(pen.getImageData(0, 0, side, side).data); const share = (d, k) => { let c = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k >= 107) c += 1; return c / (d.length / 4); }, want = share(now, 1);
  for (let level = 0; side >= 4; level += 1) {
    let lo = 0.5, hi = 6; for (let i = 0; i < 14; i += 1) { const m = (lo + hi) / 2; if (share(now, m) < want) lo = m; else hi = m; }
    const k = level ? lo : 1, bytes = new Uint8Array(now.length); for (let i = 0; i < now.length; i += 4) { const a = Math.min(255, now[i + 3] * k); bytes[i] = now[i] * a / 255; bytes[i + 1] = now[i + 1] * a / 255; bytes[i + 2] = now[i + 2] * a / 255; bytes[i + 3] = a; }
    gl.texImage2D(gl.TEXTURE_2D, level, gl.RGBA8, side, side, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, level);
    const next = new Float32Array(now.length / 4), h = side / 2; for (let y = 0; y < h; y += 1) for (let x = 0; x < h; x += 1) { let a = 0; const s = [0, 0, 0]; for (const o of [0, 1, side, side + 1]) { const i = ((y * 2) * side + x * 2 + o) * 4, w = now[i + 3] + 0.01; a += now[i + 3]; for (let c = 0; c < 3; c += 1) s[c] += now[i + c] * w / 4; } const o = (y * h + x) * 4; for (let c = 0; c < 3; c += 1) next[o + c] = s[c] / (a / 4 + 0.01); next[o + 3] = a / 4; }
    now = next; side = h;
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 4);

  const buffer = (kind, data) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const lay = (at, size, stride = 0, off = 0, each = 0) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(at, each); };
  const forms = new Map();
  const formOf = (kind, keep) => { const key = `${kind} ${keep}`; if (!forms.has(key)) { gl.bindVertexArray(null); const m = mesh(spruce({ ...KINDS[kind], keep })); forms.set(key, { place: buffer(gl.ARRAY_BUFFER, m.place), face: buffer(gl.ARRAY_BUFFER, m.face), pic: buffer(gl.ARRAY_BUFFER, m.pic), index: buffer(gl.ELEMENT_ARRAY_BUFFER, m.index), quads: m.quads }); } return forms.get(key); };
  const layer = (w, h) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
  const DARK = 4096, shade = gl.createTexture(), below = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shade); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT32F, DARK, DARK);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, below); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0); gl.drawBuffers([gl.NONE]);
  const info = gl.getExtension("WEBGL_debug_renderer_info");

  // One layer of one view. Answers with four numbers for each point: light, how much is covered, how far, how high above the ground.
  async function draw(view, number, passes = 64, size = 1) {
    const V = VIEWS[view], w = Math.round(V.width * size), h = Math.round(V.height * size), aspect = w / h, L = LAYERS[number], started = performance.now();
    const { all, high } = plant(L, V.tan * aspect), half = V.tan * aspect * L.to + 20;
    const sets = all.map((list, kind) => {
      if (!list.length) return null;
      const form = formOf(kind, L.keep), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, form.place); lay(0, 3); gl.bindBuffer(gl.ARRAY_BUFFER, form.face); lay(1, 3); gl.bindBuffer(gl.ARRAY_BUFFER, form.pic); lay(2, 3); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, form.index);
      return { form, vao, own: buffer(gl.ARRAY_BUFFER, list), many: list.length / 8 };
    }).filter(Boolean);
    // The ground, in rows that get wider apart.
    const rows = 260, cols = 420, spots = new Float32Array((rows + 1) * (cols + 1) * 3), faces = new Float32Array(spots.length), index = new Uint32Array(rows * cols * 6);
    for (let j = 0, q = 0; j <= rows; j += 1) for (let i = 0; i <= cols; i += 1, q += 3) {
      const d = L.from * (L.to / L.from) ** (j / rows), x = (i / cols * 2 - 1) * (V.tan * aspect * d + 20), y = ground(x, d), e = d * 0.004;
      spots.set([x, y, -d], q); faces.set(unit([y - ground(x + e, d), e, ground(x, d + e) - y]), q);
    }
    for (let j = 0, q = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1, q += 6) { const a = j * (cols + 1) + i, b = a + cols + 1; index.set([a, a + 1, b, b, a + 1, b + 1], q); }
    const land = gl.createVertexArray(); gl.bindVertexArray(land); buffer(gl.ARRAY_BUFFER, spots); lay(0, 3); buffer(gl.ARRAY_BUFFER, faces); lay(1, 3); buffer(gl.ELEMENT_ARRAY_BUFFER, index);

    const one = layer(w, h), depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const sum = layer(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const near = L.from * 0.6, far = L.to * 1.3, c = Math.cos(V.up), s = Math.sin(V.up);
    const scene = () => {
      for (const { form, vao, own, many } of sets) {
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, own);
        const step = Math.max(1, Math.floor(2.5e6 / form.quads / 2));
        for (let at = 0; at < many; at += step) { lay(3, 4, 32, at * 32, 1); lay(4, 4, 32, at * 32 + 16, 1); gl.drawElementsInstanced(gl.TRIANGLES, form.quads * 6, gl.UNSIGNED_INT, 0, Math.min(step, many - at)); gl.flush(); }
      }
    };
    const r = dice(77), glow = unit([0.62, 0.42, -0.72]);
    const corners = [[-half, high[0], -L.from], [half, high[0], -L.from], [-half, high[0], -L.to], [half, high[0], -L.to], [-half, high[1], -L.from], [half, high[1], -L.from], [-half, high[1], -L.to], [half, high[1], -L.to]];
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    for (let k = 0; k < passes; k += 1) {
      // From where the light comes this time: anywhere in the sky, evenly over it.
      const a = (k * 0.61803398875 + r() * 0.02) % 1 * 6.2831853, y = 0.06 + 0.94 * ((k * 0.7548776662 + 0.31) % 1), f = Math.sqrt(1 - y * y), to = [Math.cos(a) * f, y, Math.sin(a) * f];
      const much = 0.42 + 0.5 * y + 5.2 * Math.max(0, dot(to, glow)) ** 7;
      const X = unit(cross([0, 1, 0.001], to)), Y = cross(to, X), range = [X, Y, to].map((axis) => { const v = corners.map((p) => dot(p, axis)); return [Math.min(...v), Math.max(...v)]; });
      const sun = new Float32Array(16); [X, Y, to].forEach((axis, i) => { const [lo, hi] = range[i], g = (i === 2 ? -2 : 2) / (hi - lo); for (let j = 0; j < 3; j += 1) sun[j * 4 + i] = axis[j] * g; sun[12 + i] = -(hi + lo) / 2 * g; }); sun[15] = 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, below); gl.viewport(0, 0, DARK, DARK); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sheet);
      set(trees, { sun, dark: true, twigs: "0", shade: "1", to, much, range: [L.from, L.to] }); scene();
      set(soil, { sun, dark: true, shade: "1" }); gl.bindVertexArray(land); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shade);
      // The picture, each time shifted by a part of a point: that makes the edges fine.
      const jx = (((k * 0.7548776662) % 1) - 0.5) * 2.2 / w, jy = (((k * 0.5698402910) % 1) - 0.5) * 2.2 / h, P = new Float32Array([1 / (V.tan * aspect), 0, 0, 0, 0, 1 / V.tan, 0, 0, jx, jy, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0]);
      const look = new Float32Array([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1]), eye = mul(P, look);
      gl.bindFramebuffer(gl.FRAMEBUFFER, one.f); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      set(trees, { sun, view: eye, dark: false, to, much }); scene();
      set(soil, { sun, view: eye, dark: false, shade: "1", to, much, range: [L.from, L.to] }); gl.bindVertexArray(land); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, one.t); set(add, { one: "2" }); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
      if (k % 4 === 3) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); await new Promise((done) => { setTimeout(done, 0); }); }
    }
    const out = new Float32Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, out);
    for (const x of [one, sum]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } gl.deleteRenderbuffer(depth); sets.forEach((x) => { gl.deleteBuffer(x.own); gl.deleteVertexArray(x.vao); });
    for (let i = 0; i < out.length; i += 1) out[i] /= passes;
    return { data: out, w, h, trees: sets.reduce((n, x) => n + x.many, 0), quads: sets.reduce((n, x) => n + x.many * x.form.quads, 0), ms: Math.round(performance.now() - started), error: gl.getError() };
  }
  return { draw, card: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL) };
}
