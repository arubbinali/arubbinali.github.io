/* eslint-disable no-restricted-globals */
import { DIM, PLACES, STARS, starsOf, wander, windowOn } from "../scene/nebula";

// Draws the nebula behind the pages, away from the page itself. What moves is worked out for the
// corners of a coarse net only; between them the graphics card looks things up in the pictures.
const WIDE = 96, HIGH = 60;
const NET = `#version 300 es
in vec2 at; uniform vec2 half_; out vec2 a, b, c; out vec3 bright;
${PLACES}
void main() {
  vec2 p = middle + at * half_;
  a = place(p, 0); b = place(p, 1); c = place(p, 2);
  bright = vec3(shine(p, 0.), shine(p, 1.), shine(p, 2.));
  gl_Position = vec4(at, 0., 1.);
}`;
// From behind to the front: each layer lets through some of what is behind it.
const CLOUDS = `#version 300 es
precision highp float;
in vec2 a, b, c; in vec3 bright; uniform sampler2D light, through; out vec4 seen;
void main() {
  vec3 l = vec3(texture(light, a).r, texture(light, b).g, texture(light, c).b); l *= l * bright;
  float all = l.x + texture(through, a).r * (l.y + texture(through, b).g * l.z);
  float speck = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; // hides the steps in the dark
  seen = vec4(vec3(sqrt(min(all, 1.)) * ${DIM} + speck / 255.), 1.);
}`;
const STAR = `#version 300 es
in vec4 star; uniform vec2 half_; uniform float dot_; uniform sampler2D through; out vec2 how;
${PLACES}
void main() {
  vec2 p = star.xy + (eye.xy + (star.xy - middle) * eye.z) * star.w;
  float left = textureLod(through, place(p, 0), 0.).r * textureLod(through, place(p, 1), 0.).g * textureLod(through, place(p, 2), 0.).b;
  float own = fract(sin(dot(star.xy, vec2(127.1, 311.7))) * 43758.5453), many = own * 6.2831;
  how = vec2(star.z * left * (1. + (own < .25 ? .3 : .1) * sin(time * (1. + 2.4 * fract(own * 57.)) + many)), dot_ * (.52 + .24 * star.z));
  gl_Position = vec4((p - middle) / half_, 0., 1.);
  gl_PointSize = how.x < .02 ? 0. : ceil(how.y * (star.z > .55 ? 26. : 8.)) + 2.;
}`;
const POINT = `#version 300 es
precision highp float;
in vec2 how; uniform float size_; out vec4 seen;
void main() {
  vec2 d = (gl_PointCoord - .5) * (ceil(how.y * (how.x > .5 ? 26. : 8.)) + 2.);
  float r = length(d) / how.y;
  seen = vec4(vec3(how.x * (exp(-r * r * .5) + (how.x > .5 ? .09 * (how.x - .5) * exp(-r * .42) : 0.))), 0.);
}`;

let gl, canvas, clouds, stars, wide = 1.6, last = -1e9, start = 0, still = 0;
const goal = { x: 0, y: 0, down: 0 }, at = { x: 0, y: 0, down: 0 };
function program(vertex, fragment) {
  const made = gl.createProgram();
  for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) || "The nebula cannot be drawn");
  const names = Array.from({ length: gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS) }, (_, i) => gl.getActiveUniform(made, i).name);
  gl.useProgram(made);
  for (const [i, name] of ["light", "through", "deep"].entries()) gl.uniform1i(gl.getUniformLocation(made, name), i);
  return { made, sheet: gl.createVertexArray(), set: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(made, name)])) };
}
function lay(one, name, size, numbers) {
  gl.bindVertexArray(one.sheet);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.STATIC_DRAW);
  const spot = gl.getAttribLocation(one.made, name);
  gl.enableVertexAttribArray(spot); gl.vertexAttribPointer(spot, size, gl.FLOAT, false, 0, 0);
  one.many = numbers.length / size;
}
function make(sheet) {
  canvas = sheet;
  gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) throw new Error("No WebGL2 in here");
  clouds = program(NET, CLOUDS); stars = program(STAR, POINT);
  const net = [];
  for (let y = 0; y < HIGH; y += 1) for (let x = 0; x < WIDE; x += 1) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) net.push(((x + u) / WIDE) * 2 - 1, ((y + v) / HIGH) * 2 - 1);
  lay(clouds, "at", 2, Float32Array.from(net));
  gl.blendFunc(gl.ONE, gl.ONE);
}
function hang(i, picture, fine) {
  gl.activeTexture(gl.TEXTURE0 + i);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, picture);
  if (fine) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fine ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  picture.close();
}
const plain = { premultiplyAlpha: "none", colorSpaceConversion: "none" };
async function pictures([light, through]) {
  const [one, two] = await Promise.all([light, through].map(async (url) => (await fetch(url)).blob()));
  const all = await createImageBitmap(one, plain), below = await createImageBitmap(two, plain), high = all.height / 2;
  wide = all.width / all.height;
  hang(0, all, true);
  hang(1, await createImageBitmap(below, 0, 0, below.width, high), true);
  hang(2, await createImageBitmap(below, 0, high, 96, 60), false);
  below.close();
  lay(stars, "star", 4, starsOf(wide, STARS(wide)));
}
function room([across, high]) {
  canvas.width = across; canvas.height = high;
  gl.viewport(0, 0, across, high);
  const { middle, half } = windowOn(wide, across / high);
  for (const one of [clouds, stars]) {
    gl.useProgram(one.made);
    gl.uniform1f(one.set.wide, wide); gl.uniform2f(one.set.middle, ...middle); gl.uniform2f(one.set.half_, ...half);
  }
  gl.uniform1f(stars.set.dot_, Math.max(1, high / 900));
  last = -1e9;
}
// Clouds this slow need no more than thirty pictures a second, except while they follow the pointer.
function draw(now) {
  if (gl.isContextLost()) { self.postMessage("lost"); return; }
  requestAnimationFrame(draw);
  if (now - last < (still > 0.4 ? 29 : 13)) return;
  const gone = Math.min(0.1, (now - last) / 1000);
  last = now;
  start ||= now;
  const time = (now - start) / 1000, soon = 1 - Math.exp(-gone * 2.6);
  let away = 0;
  for (const key of Object.keys(at)) { const d = goal[key] - at[key]; at[key] += d * soon; away += Math.abs(d); }
  still = away > 0.004 ? 0 : still + gone;
  const [x, y, near] = wander(time), eye = [x - at.x * 0.013, y + at.y * 0.011 + at.down * 0.03, near];
  for (const one of [clouds, stars]) {
    gl.useProgram(one.made); gl.bindVertexArray(one.sheet);
    gl.uniform1f(one.set.time, time); gl.uniform3f(one.set.eye, ...eye);
    if (one === stars) gl.enable(gl.BLEND);
    gl.drawArrays(one === stars ? gl.POINTS : gl.TRIANGLES, 0, one.many);
  }
  gl.disable(gl.BLEND);
  if (start === now) self.postMessage("here");
}
let size = null;
self.onmessage = async ({ data }) => {
  if (data.at) { Object.assign(goal, data.at); return; }
  if (data.room) size = data.room;
  if (!data.sheet) { if (start) room(size); return; }
  try {
    make(data.sheet);
    await pictures(data.pictures);
    room(size);
    requestAnimationFrame(draw);
  } catch { self.postMessage("lost"); }
};
