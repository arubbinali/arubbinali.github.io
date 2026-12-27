import { randomFrom } from "./dust/chance.js";

// Where the dust is and how fast is kept on the graphics card and worked out there, for each grain
// from one picture to the next: a heavy, soft spring pulls it to its place, and on its way it swirls
// a little. A new shape only gives it a new place. So it can change its mind at any moment.
const MOVE = `#version 300 es
precision highp float;
in vec4 at, way, goal, mood; // place and light; speed and size; where to; size, looseness, delay, pull
uniform float dt, now, age, pace; uniform vec4 push[5]; uniform vec2 wind;
out vec4 at1, way1;
void main() {
  float ready = smoothstep(mood.z, mood.z + .5, age), w = pace * mood.w * mix(.05, 1., ready);
  vec3 d = at.xyz - goal.xyz, v = way.xyz;
  float far = length(d), s = float(gl_VertexID % 997) * .37;
  vec2 p = at.xy * .0062;
  vec3 swirl = vec3(sin(p.y * 1.7 + now * .31 + s * .02) + sin(p.y * 3.1 - p.x * 1.3 + s * .05), cos(p.x * 1.9 - now * .27 + s * .02) + sin(p.x * 2.7 + p.y * 1.1 + s * .04), sin(s + now * .4));
  v += swirl * min(far, 260.) * .85 * dt;
  vec3 t = (v + w * d) * dt; float e = exp(-w * dt);
  v = (v - w * t) * e; vec3 to = goal.xyz + (d + t) * e;
  for (int i = 0; i < 5; i++) if (push[i].w != 0.) {
    vec2 off = to.xy - push[i].xy; float r = length(off) + .001, k = max(0., 1. - r / push[i].z);
    v.xy += off / r * k * k * push[i].w * dt;
  }
  at1 = vec4(to, mix(at.w, goal.w, 1. - exp(-dt * mix(.4, 2.6, ready))));
  way1 = vec4(v, mix(way.w, mood.x, 1. - exp(-dt * mix(.4, 2.6, ready))));
}`;
const NONE = `#version 300 es
precision highp float; out vec4 c; void main() { c = vec4(0); }`;

// Each grain is a round spot, or drawn out along its way like on a photograph of something fast.
const PLACE = `#version 300 es
precision highp float;
in vec4 at, way, mood;
uniform vec2 screen, middle; uniform float ratio, now, shine, deep; uniform vec4 calm[8]; uniform float much[8]; uniform vec2 lean;
out vec2 on; out vec3 line; flat out float shade; flat out float lit;
vec2 seen(vec3 p, out float near) { near = deep / max(60., deep + p.z); return (p.xy - middle + lean * p.z * .05) * near + middle; }
void main() {
  float s = float(gl_InstanceID), loose = abs(mood.y), near, was;
  vec3 p = at.xyz + loose * vec3(sin(now * .21 + s * 1.7) + sin(now * .13 + s * .31), cos(now * .17 + s * 2.3) + sin(now * .11 + s * .77), sin(now * .15 + s));
  vec2 is = seen(p, near) * ratio, from = seen(p - way.xyz * .021, was) * ratio;
  float size = max(way.w * near * ratio, 0.), thick = max(size, 1.25);
  shade = abs(at.w) * shine * min(1., size / 1.25) * smoothstep(.0, .28, near); lit = mood.y < 0. ? 1. : 0.;
  vec2 css = is / ratio;
  float drift = sin(css.x * .0041 + now * .23 + 1.7 * sin(css.y * .0033 - now * .15)) * sin(css.y * .0047 - now * .19 + 1.9 * sin(css.x * .0029 + now * .13));
  shade *= mix(1. + .6 * drift, 1., smoothstep(.3, .62, abs(at.w)));
  for (int i = 0; i < 8; i++) if (much[i] > 0.) {
    vec2 edge = max(calm[i].xy - css, css - calm[i].zw);
    shade *= 1. - much[i] * smoothstep(46., -10., max(edge.x, edge.y));
  }
  vec2 along = is - from; float far = min(length(along), 90. * ratio), r = thick * .5 + .5;
  shade *= mix(1., .42, min(1., far / (26. * ratio)));
  vec2 dir = far > .3 ? normalize(along) : vec2(1, 0), corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  line = vec3(far * .5, r, 0.); on = corner * vec2(far * .5 + r, r);
  vec2 mid = is - dir * far * .5, place = mid + dir * on.x + vec2(-dir.y, dir.x) * on.y;
  gl_Position = shade > .003 ? vec4(place.x / screen.x * 2. - 1., 1. - place.y / screen.y * 2., 0., 1.) : vec4(2, 2, 2, 1);
}`;
const SPOT = `#version 300 es
precision highp float;
in vec2 on; in vec3 line; flat in float shade; flat in float lit; out vec4 light; uniform vec3 accent;
void main() {
  float d = length(vec2(max(abs(on.x) - line.x, 0.), on.y)), a = shade * clamp(line.y - d, 0., 1.);
  if (a < .003) discard;
  light = vec4(mix(vec3(.957, .961, .973), accent, lit) * a, a);
}`;

let gl, canvas, forms = {}, count = 0, room = { width: 1, height: 1, ratio: 1 }, still = false;
let moving, drawing, here = 0, states = [], goals, moods, arraysMove = [], arraysDraw = [];
let shape = null, begun = false, asleep = false, frame = 0, last = 0, now = 0, age = 99, busy = 0;
let shine = 0, shineTo = 1, shinePace = 1.6, accent = [0, 1, 0.933], accentTo = accent, strength = 1;
let pointer = null, pulses = [], calm = [], lean = [0, 0], leanTo = [0, 0], lively = false, slow = 0, skip = false, share = 1;

function program(vertex, fragment, names, outs) {
  const p = gl.createProgram();
  for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); }
  names.forEach((name, i) => gl.bindAttribLocation(p, i, name));
  if (outs) gl.transformFeedbackVaryings(p, outs, gl.SEPARATE_ATTRIBS);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getShaderInfoLog(gl.getAttachedShaders(p)[0]));
  const at = {};
  return { p, u: (name) => (name in at ? at[name] : (at[name] = gl.getUniformLocation(p, name))) };
}
const buffer = (data, use) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };

async function open(message) {
  ({ canvas, count, still, strength } = message);
  forms = (await import(message.forms)).default;
  gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("No WebGL2 here");
  moving = program(MOVE, NONE, ["at", "way", "goal", "mood"], ["at1", "way1"]);
  drawing = program(PLACE, SPOT, ["at", "way", "mood"]);
  const empty = new Float32Array(count * 4);
  goals = buffer(empty, gl.DYNAMIC_DRAW); moods = buffer(empty, gl.DYNAMIC_DRAW);
  states = [0, 1].map(() => ({ at: buffer(empty, gl.DYNAMIC_COPY), way: buffer(empty, gl.DYNAMIC_COPY), feed: gl.createTransformFeedback() }));
  for (const state of states) {
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, state.feed);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, state.at); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, state.way);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    const reads = (list, divisor) => {
      const array = gl.createVertexArray(); gl.bindVertexArray(array);
      list.forEach((b, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(i, divisor); });
      return array;
    };
    arraysMove.push(reads([state.at, state.way, goals, moods], 0));
    arraysDraw.push(reads([state.at, state.way, moods], 1));
  }
  gl.bindVertexArray(null);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  lively = true;
}

// Where every grain of the shape belongs. `put` takes: number, place, light, size, how loosely it
// lies there, how long it waits, how strongly it is pulled. A light below zero is the one colour.
let goalData, moodData;
function shapeUp() {
  if (!shape || !lively || room.width < 2) return;
  goalData ||= new Float32Array(count * 4); moodData ||= new Float32Array(count * 4);
  const random = randomFrom(shape.seed || 7);
  const put = (i, x, y, z, light, size, loose = 1.2, delay = 0, pull = 1) => {
    const o = i * 4, lit = light < 0;
    goalData[o] = x; goalData[o + 1] = y; goalData[o + 2] = z; goalData[o + 3] = Math.abs(light) * strength;
    moodData[o] = size; moodData[o + 1] = lit ? -Math.max(0.001, loose) : loose; moodData[o + 2] = delay; moodData[o + 3] = pull;
  };
  forms[shape.name]({ count, put, random, room, given: shape.given, now });
  gl.bindBuffer(gl.ARRAY_BUFFER, goals); gl.bufferSubData(gl.ARRAY_BUFFER, 0, goalData);
  gl.bindBuffer(gl.ARRAY_BUFFER, moods); gl.bufferSubData(gl.ARRAY_BUFFER, 0, moodData);
  if (!begun) {
    // The first shape comes out of loose dust, or is simply there.
    begun = true;
    const random2 = randomFrom(3), first = goalData.slice(), ways = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      const o = i * 4;
      if (!still && !shape.how.there) { first[o] = room.width * (random2() * 1.3 - 0.15); first[o + 1] = room.height * (random2() * 1.4 - 0.2); first[o + 2] += (random2() - 0.5) * 500; first[o + 3] = 0; }
      ways[o + 3] = moodData[o];
    }
    for (const state of states) { gl.bindBuffer(gl.ARRAY_BUFFER, state.at); gl.bufferSubData(gl.ARRAY_BUFFER, 0, first); gl.bindBuffer(gl.ARRAY_BUFFER, state.way); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ways); }
  }
  if (still) for (const state of states) { gl.bindBuffer(gl.ARRAY_BUFFER, state.at); gl.bufferSubData(gl.ARRAY_BUFFER, 0, goalData); }
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  busy = 4;
  wake();
}

// How many grains this window needs. A shape can say so, if every first part of its grains is a fair
// sample of all; and a slow computer draws fewer.
const used = () => { const need = forms[shape?.name]?.need?.(room, shape.given); return Math.round(Math.min(count, need || count) * share); };

function step(dt) {
  const { p, u } = moving, from = here, to = 1 - here;
  gl.useProgram(p);
  gl.uniform1f(u("dt"), dt); gl.uniform1f(u("now"), now); gl.uniform1f(u("age"), age); gl.uniform1f(u("pace"), shape?.how.pace || 2.7);
  const push = new Float32Array(20);
  if (pointer && !still) push.set([pointer[0], pointer[1], shape?.how.reach || 130, shape?.how.force ?? 900], 0);
  pulses.slice(-4).forEach((one, i) => { const k = one.age / one.long; push.set([one.x, one.y, one.far * (0.25 + 0.75 * k), one.much * 2600 * (1 - k) ** 2], 4 + i * 4); });
  gl.uniform4fv(u("push"), push);
  gl.bindVertexArray(arraysMove[from]);
  gl.enable(gl.RASTERIZER_DISCARD);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, states[to].feed);
  gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, used()); gl.endTransformFeedback();
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
  gl.disable(gl.RASTERIZER_DISCARD);
  here = to;
}
function draw() {
  const { p, u } = drawing, wide = Math.round(room.width * room.ratio), high = Math.round(room.height * room.ratio);
  if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
  gl.viewport(0, 0, wide, high);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (shine < 0.004) return;
  gl.useProgram(p);
  gl.uniform2f(u("screen"), wide, high); gl.uniform2f(u("middle"), room.width / 2, room.height / 2); gl.uniform1f(u("ratio"), room.ratio);
  gl.uniform1f(u("now"), still ? 0 : now); gl.uniform1f(u("shine"), shine); gl.uniform1f(u("deep"), 1100); gl.uniform2f(u("lean"), ...lean); gl.uniform3f(u("accent"), ...accent);
  const rects = new Float32Array(32), much = new Float32Array(8);
  calm.slice(0, 8).forEach((one, i) => { rects.set(one.slice(0, 4), i * 4); much[i] = one[5]; });
  gl.uniform4fv(u("calm"), rects); gl.uniform1fv(u("much"), much);
  gl.bindVertexArray(arraysDraw[here]);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, used());
}

function run(time) {
  frame = 0;
  if (asleep || !lively) { last = 0; return; }
  const gap = last ? (time - last) / 1000 : 1 / 60;
  // On a screen with more than 90 pictures a second every second one is enough while it is calm.
  if (last && busy <= 0 && !pointer && !pulses.length && gap < 0.0125) { wake(); return; }
  last = time;
  const dt = Math.min(0.034, gap);
  now += dt; age += dt; busy -= dt;
  // A slow graphics card gets less to do.
  if (gap < 0.1) slow += ((gap > 0.026 ? 1 : 0) - slow) * 0.02;
  if (slow > 0.6 && share > 0.4) { share -= 0.15; slow = 0.2; }
  const ease = 1 - Math.exp(-dt * shinePace);
  shine += (shineTo - shine) * ease;
  accent = accent.map((one, i) => one + (accentTo[i] - one) * (1 - Math.exp(-dt * 9)));
  for (const one of calm) one[5] += (one[4] - one[5]) * (1 - Math.exp(-dt * 5));
  leanTo = pointer ? [(pointer[0] / room.width - 0.5) * -2, (pointer[1] / room.height - 0.5) * -2] : [0, 0];
  lean = lean.map((one, i) => one + (leanTo[i] - one) * (1 - Math.exp(-dt * 1.8)));
  pulses = pulses.filter((one) => (one.age += dt) < one.long);
  if (news && (still || now - again >= 1 / 70)) { news = false; again = now; shapeUp(); }
  else if (shape && forms[shape.name].live && !still) shapeAgain();
  step(dt); draw();
  if (!still || news || busy > 0 || Math.abs(shine - shineTo) > 0.004) wake();
}
let again = 0, news = false;
// Shapes that change by themselves are worked out anew, but not for every picture.
function shapeAgain() {
  if (now - again < 1 / 70) return;
  again = now;
  const random = randomFrom(shape.seed || 7);
  const put = (i, x, y, z, light, size, loose = 1.2, delay = 0, pull = 1) => {
    const o = i * 4, lit = light < 0;
    goalData[o] = x; goalData[o + 1] = y; goalData[o + 2] = z; goalData[o + 3] = Math.abs(light) * strength;
    moodData[o] = size; moodData[o + 1] = lit ? -Math.max(0.001, loose) : loose; moodData[o + 2] = delay; moodData[o + 3] = pull;
  };
  forms[shape.name]({ count, put, random, room, given: shape.given, now });
  gl.bindBuffer(gl.ARRAY_BUFFER, goals); gl.bufferSubData(gl.ARRAY_BUFFER, 0, goalData);
  gl.bindBuffer(gl.ARRAY_BUFFER, moods); gl.bufferSubData(gl.ARRAY_BUFFER, 0, moodData);
}
function wake() { if (!frame && lively && !asleep) frame = requestAnimationFrame(run); }

const deeds = {
  room({ width, height, ratio }) { room = { width, height, ratio: Math.min(ratio, Math.sqrt(9e6 / Math.max(1, width * height))) }; if (begun) { const was = still; shapeUp(); still = was; } else shapeUp(); },
  form({ name, given, how }) { shape = { name, given, how, seed: how.seed }; age = 0; news = false; shapeUp(); },
  // Several of these can come between two pictures. Only what is there at the next one counts.
  give({ given, pace }) { if (!shape) return; Object.assign(shape.given, given); if (pace) shape.how = { ...shape.how, pace }; age = 9; news = true; busy = Math.max(busy, 2); wake(); },
  light({ to, pace }) { shineTo = to; shinePace = pace; busy = Math.max(busy, 2); wake(); },
  calm({ rects }) { calm = rects.map((one, i) => [...one.slice(0, 4), one[4], calm[i]?.[5] ?? 0]); busy = Math.max(busy, 1); wake(); },
  point({ x, y }) { pointer = x == null ? null : [x, y]; wake(); },
  pulse({ x, y, much, far }) { if (still) return; pulses.push({ x, y, much, far, age: 0, long: 0.9 }); busy = Math.max(busy, 2.5); wake(); },
  accent(message) { accentTo = message.accent; wake(); },
  sleep({ on }) { asleep = on; last = 0; if (!on) wake(); },
  still({ on }) { still = on; shapeUp(); },
};
const waiting = [];
let opened = false;
self.onmessage = async ({ data }) => {
  if (data.do === "open") {
    await open(data);
    opened = true;
    shine = 0;
    for (const one of waiting) deeds[one.do](one);
    waiting.length = 0;
    wake();
  } else if (!opened) waiting.push(data); else deeds[data.do](data);
};
