import { whenIdle } from "../idle";

// Dust on a transparent canvas. Each grain knows by itself where it is at any moment: the graphics
// chip works it out from the time, so a hundred thousand of them cost next to nothing. The lock
// (src/locks/padlock.js) and the intro (src/intro/word.js) are made of it.
const HEAD = `#version 300 es
precision highp float;
`;
const GRAIN = `${HEAD}
in float shade; in float lit; out vec4 color; uniform vec3 ink, accent;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float a = shade * smoothstep(1., .3, r);
  if (a < .004) discard;
  color = vec4(mix(ink, accent, lit) * a, a);
}`;
// Or drawn out along its way, like on a photograph of something fast. The vertex shader calls
// draw() with where the grain was and where it is, in pixels, and how thick it is.
const LINE = `${HEAD}
in float shade; in float lit; in vec3 line; in vec2 on; out vec4 color; uniform vec3 ink, accent;
void main() {
  float r = length(vec2(max(abs(on.x) - line.x, 0.), on.y)) / line.y;
  float a = shade * smoothstep(1., line.z, r);
  if (a < .003) discard;
  color = vec4(mix(ink, accent, lit) * a, a);
}`;
const DRAW = `
out vec3 line; out vec2 on;
void draw(vec2 was, vec2 is, float thick, float soft, vec2 screen) {
  vec2 along = is - was; float far = length(along), r = max(thick, 1.2) * .5;
  vec2 way = far > .01 ? along / far : vec2(1., 0.), corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  line = vec3(far * .5, r, soft); on = corner * vec2(far * .5 + r, r);
  gl_Position = vec4(((was + is) * .5 + way * on.x + vec2(-way.y, way.x) * on.y) / screen * 2. - 1., 0., 1.);
}
`;

export class Dust {
  // `vertex` is the shader that puts a grain in its place: it writes gl_Position, gl_PointSize and
  // the two numbers shade and lit. `parts` are its inputs: { name: [numbers per grain, Float32Array] }.
  // They can also be a function that makes them, while the graphics chip learns its part; then
  // `names` says what they will be. With `lines` the shader calls draw() instead, see above.
  // Throws when there is nothing to draw with.
  constructor(canvas, vertex, parts, { lines = false, names = Object.keys(parts) } = {}) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("No WebGL2 here");
    this.gl = gl; this.canvas = canvas; this.at = {}; this.lost = false; this.lines = lines;
    canvas.addEventListener("webglcontextlost", () => { this.lost = true; });
    const program = this.program = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, `${HEAD}out float shade; out float lit;${lines ? DRAW : ""}\n${vertex}`], [gl.FRAGMENT_SHADER, lines ? LINE : GRAIN]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    names.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    gl.flush();
    const made = typeof parts === "function" ? parts() : parts, all = names.map((name) => made[name]);
    this.array = gl.createVertexArray();
    gl.bindVertexArray(this.array);
    this.count = Math.min(...all.map(([size, data]) => data.length / size));
    all.forEach(([size, data], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
      if (lines) gl.vertexAttribDivisor(i, 1);
    });
    gl.bindVertexArray(null);
    this.checked = false;
    this.later = gl.getExtension("KHR_parallel_shader_compile");
  }

  // Whether the graphics chip knows its part by now. Until then drawing would hold up the page.
  get ready() { return this.checked || this.lost || !this.later || this.gl.getProgramParameter(this.program, this.later.COMPLETION_STATUS_KHR); }

  // In CSS pixels, and how many points of the screen one of them is.
  room(width, height, ratio = window.devicePixelRatio || 1) {
    this.ratio = Math.min(ratio, 3, Math.sqrt(8e6 / Math.max(1, width * height)));
    const across = Math.round(width * this.ratio), down = Math.round(height * this.ratio);
    if (this.canvas.width !== across || this.canvas.height !== down) { this.canvas.width = across; this.canvas.height = down; }
  }

  // One picture. `values`: { name: a number, or a list of up to four }.
  draw(values, count = this.count) {
    const { gl, program, at } = this;
    if (this.lost) return;
    if (!this.checked) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { this.lost = true; throw new Error(gl.getProgramInfoLog(program) || [...gl.getAttachedShaders(program)].map((one) => gl.getShaderInfoLog(one)).join(" ") || "The dust does not run"); }
      this.checked = true;
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    for (const [name, value] of Object.entries({ ...values, screen: [this.canvas.width, this.canvas.height] })) {
      if (!(name in at)) at[name] = gl.getUniformLocation(program, name);
      const list = Array.isArray(value) ? value : [value];
      gl[`uniform${list.length}f`](at[name], ...list);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.array);
    if (this.lines) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(count, this.count)); else gl.drawArrays(gl.POINTS, 0, Math.min(count, this.count));
    gl.bindVertexArray(null);
  }

  // Giving the memory back takes a moment too, so that waits for a quiet one.
  free() {
    this.lost = true;
    const drop = () => this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    if (typeof window === "undefined") drop(); else whenIdle(drop, 3000);
  }
}

// A colour as CSS knows it, for the canvas.
export function inks(value) {
  const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  pen.fillStyle = value.trim(); pen.fillRect(0, 0, 1, 1);
  return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((part) => part / 255);
}

// Chance that comes out the same every time.
export function randomFrom(seed) {
  let at = seed >>> 0;
  return () => { at = (at + 0x6d2b79f5) >>> 0; let t = Math.imul(at ^ (at >>> 15), at | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
