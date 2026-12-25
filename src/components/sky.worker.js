/* eslint-disable no-restricted-globals */
import { CURRENTS, EVEN, smokeAt } from "../scene/smoke";

// Draws the moving clouds behind the pages, away from the page itself. What moves is worked out for
// the corners of a coarse net only; between them the graphics card looks things up in the picture.
const WIDE = 96, HIGH = 60, PACE = 1000 / 31, SKY = 1.6;
const PLACE = `#version 300 es
in vec2 at; uniform vec2 zoom; uniform float time; uniform vec4 one, two, three; out vec2 a, b, c;
${CURRENTS}
vec2 from(vec2 p, vec4 which) { return (carried(p, which.w, time) + which.xy) / vec2(${SKY}, 1.); }
void main() {
  vec2 p = (vec2(.5) + at * zoom) * vec2(${SKY}, 1.);
  a = from(p, one); b = from(p, two); c = from(p, three);
  gl_Position = vec4(at, 0., 1.);
}`;
const CLOUD = `#version 300 es
precision highp float;
in vec2 a, b, c; uniform sampler2D sky; uniform vec4 one, two, three; out vec4 light;
void main() {
  float seen = texture(sky, a).r * one.z + texture(sky, b).r * two.z + texture(sky, c).r * three.z;
  light = vec4(vec3(max(0., .13 + (seen - .13) * ${EVEN})), 1.);
}`;

let gl, canvas, spots, last = -1e9, start = 0;
function make(sheet) {
  canvas = sheet;
  gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) throw new Error("No WebGL2 in here");
  const program = gl.createProgram();
  for (const [kind, code] of [[gl.VERTEX_SHADER, PLACE], [gl.FRAGMENT_SHADER, CLOUD]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "The clouds cannot be drawn");
  gl.useProgram(program);
  const net = [];
  for (let y = 0; y < HIGH; y += 1) for (let x = 0; x < WIDE; x += 1) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) net.push(((x + u) / WIDE) * 2 - 1, ((y + v) / HIGH) * 2 - 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(net), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, "at")); gl.vertexAttribPointer(gl.getAttribLocation(program, "at"), 2, gl.FLOAT, false, 0, 0);
  spots = { many: net.length / 2, ...Object.fromEntries(["zoom", "time", "one", "two", "three"].map((name) => [name, gl.getUniformLocation(program, name)])) };
}
function hang(picture) {
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, picture);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  picture.close();
}
function room([wide, high]) {
  canvas.width = wide; canvas.height = high;
  gl.viewport(0, 0, wide, high);
  gl.uniform2f(spots.zoom, 0.446 * Math.min(1, wide / high / SKY), 0.446 * Math.min(1, (SKY * high) / wide));
  last = -1e9;
}
// Smoke this slow needs no more than thirty pictures a second.
function draw(now) {
  if (gl.isContextLost()) { self.postMessage("lost"); return; }
  requestAnimationFrame(draw);
  if (now - last < PACE - 3) return;
  last = now;
  start ||= now;
  const time = (now - start) / 1000;
  gl.uniform1f(spots.time, time);
  smokeAt(time).forEach((one, i) => gl.uniform4f(spots[["one", "two", "three"][i]], ...one));
  gl.drawArrays(gl.TRIANGLES, 0, spots.many);
  if (start === now) self.postMessage("here");
}
let size = null;
self.onmessage = async ({ data }) => {
  if (Array.isArray(data)) { size = data; if (start) room(size); return; }
  try {
    size = data.room;
    make(data.sheet);
    const file = await (await fetch(data.picture)).blob();
    hang(await createImageBitmap(file, { imageOrientation: "flipY" }));
    room(size);
    requestAnimationFrame(draw);
  } catch { self.postMessage("lost"); }
};
