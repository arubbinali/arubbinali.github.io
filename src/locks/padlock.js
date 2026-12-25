// The lock in front of the locked pages: a padlock made of dust. Its grains lie on the surface of a
// real body with a real bow, so it can be turned and lit like one. It comes together out of the
// place that was pressed, feels every letter, rattles at a wrong word, and springs open at the
// right one.
import { Dust, randomFrom } from "../dust/dust";
import { whenIdle } from "../idle";

// Everything in lengths of the lock, which is about 1.45 of them high.
const BODY = { y: -0.31, w: 0.5, h: 0.4, d: 0.17, round: 0.13, edge: 0.05 };
const BOW = { r: 0.292, tube: 0.064, legs: 0.17 };
const HOLE = { y: BODY.y + 0.075, r: 0.074, slot: 0.03, wide: 0.11, down: 0.2, deep: 0.13 };
const TOP = BODY.y + BODY.h, FULL = Math.PI * 2;

const inHole = (x, y) => {
  const down = HOLE.y - y;
  return x * x + down * down < HOLE.r * HOLE.r || (down > 0 && down < HOLE.down && Math.abs(x) < HOLE.slot + down * HOLE.wide);
};

// One grain somewhere on the body: its front, the walls with their rounded edge, or inside the
// keyhole. Nobody ever sees the back, so nothing is there.
const FRONT = 4 * BODY.w * BODY.h, WALL = (4 * (BODY.w + BODY.h) - (8 - FULL) * BODY.round) * (2 * BODY.d - BODY.edge * 0.43), INSIDE = 0.12;
const inX = BODY.w - BODY.round, inY = BODY.h - BODY.round, STRAIGHT = 4 * (inX + inY);
function onBody(random, put) {
  const where = random() * (FRONT + WALL + INSIDE);
  if (where < FRONT) {
    const w = BODY.w - BODY.edge, h = BODY.h - BODY.edge, r = BODY.round - BODY.edge;
    for (;;) {
      const x = (random() * 2 - 1) * w, y = (random() * 2 - 1) * h, qx = Math.abs(x) - inX, qy = Math.abs(y) - inY;
      if ((qx > 0 && qy > 0 && qx * qx + qy * qy > r * r) || inHole(x, BODY.y + y)) continue;
      put(x, BODY.y + y, BODY.d, 0, 0, 1);
      return;
    }
  }
  if (where < FRONT + WALL) { // once around, and somewhere from the front to the back
    const at = random() * (STRAIGHT + FULL * BODY.round), side = random() < 0.5 ? -1 : 1;
    let x, y, nx = 0, ny = 0;
    if (at < 4 * inX) { x = (random() * 2 - 1) * inX; y = side * BODY.h; ny = side; }
    else if (at < STRAIGHT) { x = side * BODY.w; y = (random() * 2 - 1) * inY; nx = side; }
    else { const a = random() * FULL; nx = Math.cos(a); ny = Math.sin(a); x = Math.sign(nx) * inX + nx * BODY.round; y = Math.sign(ny) * inY + ny * BODY.round; }
    const arc = BODY.edge * Math.PI / 2, deep = random() * (2 * BODY.d - BODY.edge + arc);
    if (deep > arc) { put(x, BODY.y + y, BODY.d - BODY.edge - (deep - arc), nx, ny, 0); return; }
    const turn = deep / BODY.edge, up = Math.cos(turn), out = Math.sin(turn), in1 = BODY.edge * (1 - out);
    put(x - nx * in1, BODY.y + y - ny * in1, BODY.d - BODY.edge * (1 - up), nx * out, ny * out, up);
    return;
  }
  const z = BODY.d - random() * HOLE.deep, kind = random();
  if (kind < 0.5) { const a = (random() * 0.86 - 0.18) * FULL; put(Math.cos(a) * HOLE.r, HOLE.y + Math.sin(a) * HOLE.r, z, -Math.cos(a), -Math.sin(a), 0.18); return; }
  const side = random() < 0.5 ? -1 : 1, down = 0.06 + random() * (HOLE.down - 0.06);
  if (kind < 0.9) put(side * (HOLE.slot + down * HOLE.wide), HOLE.y - down, z, -side, 0, 0.18);
  else put((random() * 2 - 1) * (HOLE.slot + HOLE.down * HOLE.wide), HOLE.y - HOLE.down, z, 0, 1, 0.18);
}
function onBow(random, put) {
  const round = Math.PI * BOW.r, legs = BOW.legs + 0.06, at = random() * (round + 2 * legs), a = random() * FULL, side = Math.cos(a), nz = Math.sin(a);
  let cx, cy, nx, ny; // the middle of the wire there, and the way out of the bend
  if (at < round) { const turn = at / BOW.r; nx = Math.cos(turn); ny = Math.sin(turn); cx = nx * BOW.r; cy = TOP + BOW.legs + ny * BOW.r; }
  else { nx = at - round < legs ? -1 : 1; ny = 0; cx = nx * BOW.r; cy = TOP - 0.06 + random() * legs; }
  put(cx + nx * side * BOW.tube, cy + ny * side * BOW.tube, nz * BOW.tube, nx * side, ny * side, nz);
}

// All grains, in no order. It takes a while, so it can be done a little at a time.
function* grow(count, seed = 7) {
  const random = randomFrom(seed), spot = new Float32Array(count * 3), face = new Float32Array(count * 3), part = new Float32Array(count), luck = new Float32Array(count * 4);
  let i = 0;
  const put = (x, y, z, nx, ny, nz) => { const o = i * 3; spot[o] = x; spot[o + 1] = y; spot[o + 2] = z; face[o] = nx; face[o + 1] = ny; face[o + 2] = nz; };
  for (; i < count; i += 1) {
    const kind = random();
    part[i] = kind < 0.63 ? 0 : kind < 0.95 ? 1 : 2;
    if (part[i] === 0) onBody(random, put); else if (part[i] === 1) onBow(random, put);
    else { const far = 0.75 + random() ** 1.6 * 1.7, turn = random() * FULL; put(Math.cos(turn) * far, (random() * 2 - 1) * 0.8 * far, Math.sin(turn) * far * 0.5, 0, 0, 1); } // and some of it hangs in the air
    for (let k = 0; k < 4; k += 1) luck[i * 4 + k] = random();
    if (i % 5000 === 4999) yield;
  }
  return { spot: [3, spot], face: [3, face], part: [1, part], luck: [4, luck] };
}
let growing = null, grown = null;
const more = () => {
  if (grown) return true;
  growing ||= grow(Math.min(window.innerWidth, window.innerHeight) < 560 ? 46000 : 96000);
  const { done, value } = growing.next();
  if (done) { grown = value; growing = null; }
  return done;
};
// Ahead of time, whenever the browser has nothing better to do.
export function prepareLock() {
  let stop = () => {};
  const next = () => { if (!more()) stop = whenIdle(next, 1500); };
  stop = whenIdle(next, 5000);
  return () => stop();
}

const PLACE = `
in vec3 spot; in vec3 face; in float part; in vec4 luck;
uniform vec2 screen, mid, turn, from, lamp; uniform vec4 beat; uniform float unit, grain, time, come, lift, swing, go, fall, flash;
const float PI = 3.14159265;
void main() {
  vec3 p = spot, n = face; bool air = part > 1.5; float out1 = 1.;
  if (part > .5 && !air) { // the bow jumps up, and swings round the leg that stays in
    p.y += lift * .15;
    out1 = smoothstep(${(TOP - 0.004).toFixed(4)}, ${(TOP + 0.008).toFixed(4)}, p.y); // what is still in the body cannot be seen
    float a = swing * 1.9, c = cos(a), s = sin(a);
    p.x -= ${BOW.r}; p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z); p.x += ${BOW.r}; n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z);
  }
  // Every key that is pressed goes through it as a ring, out of the keyhole.
  float far = length(p.xy - vec2(0., ${HOLE.y.toFixed(4)})), ring = 0.;
  for (int i = 0; i < 4; i++) { float age = beat[i]; if (age >= 0.) { float at = (far - age * 1.9) / .085; ring += exp(-at * at) * exp(-age * 3.4); } }
  float burst = (far - flash * 2.6) / .26; burst = flash > 0. ? exp(-burst * burst) * smoothstep(1., .25, flash) : 0.;
  p += n * (ring * .03 + burst * .012 + (air ? 0. : .0035 * sin(time * 1.9 + luck.x * 60.)));
  if (air) p += .06 * vec3(sin(time * .31 + luck.x * 40.), sin(time * .37 + luck.y * 40.), sin(time * .29 + luck.z * 40.));

  float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
  mat3 look = mat3(cy, 0, -sy, 0, 1, 0, sy, 0, cy); mat3 nod = mat3(1, 0, 0, 0, cx, sx, 0, -sx, cx);
  p = nod * (look * p); n = nod * (look * n);

  // It comes together out of one place, the foot of it first.
  float t = clamp(come * 1.75 - luck.x * .5 - (spot.y + .75) * .17, 0., 1.), e = 1. - pow(1. - t, 3.4);
  vec3 start = vec3(from, 0.) + (luck.yzw - .5) * vec3(1.1, 1.1, .8) * (.35 + 1.6 * luck.y * luck.z);
  vec2 way = p.xy - start.xy; vec3 q = mix(start, p, e);
  q.xy += vec2(-way.y, way.x) * sin(PI * e) * (.2 + .34 * (luck.w - .5));
  float a = smoothstep(0., .22, t);

  // Open: it flies apart, past you. Called off: it falls down.
  vec3 out3 = normalize(p + (luck.yzw - .5) * 1.1 + vec3(0., 0., .3));
  float g = go * (.45 + luck.x); q += out3 * (g * .35 + g * g * 5.5); a *= pow(1. - go, 1.6);
  float f = max(0., fall * 1.55 - luck.x * .55); q.y -= f * f * 1.5; q.x += f * (luck.y - .5) * .8; a *= 1. - smoothstep(.1, 1., f);

  // Light falls on it from above, and a second one follows the pointer.
  vec3 key = normalize(vec3(-.5, .85, .62)), hand = normalize(vec3(lamp.x * 1.5, lamp.y * 1.5 + .1, .75));
  float facing = n.z, day = max(dot(n, key), 0.), touch = max(dot(n, hand), 0.);
  float shine = pow(max(reflect(-hand, n).z, 0.), 22.) + .7 * pow(max(reflect(-key, n).z, 0.), 16.), rim = pow(1. - clamp(facing, 0., 1.), 2.6);
  shade = air ? .1 + .3 * luck.y * luck.y : (.07 + .34 * day + .17 * touch + .5 * rim + .62 * shine) * (.42 + .58 * luck.y) * smoothstep(-.16, .1, facing) * out1;
  shade = mix(shade * (1. + ring * 2.2 + burst * 3.), .5 * luck.y, .6 * (1. - e) + .5 * go) * a;
  shade = min(shade, 1.);
  lit = clamp(ring * .95 + burst, 0., 1.) * (1. - go);

  float near = 4.2 / max(.35, 4.2 - q.z);
  vec2 at = mid + q.xy * near * unit;
  gl_Position = vec4(at / screen * 2. - 1., 0., 1.);
  float wide = grain * near * (.72 + .56 * luck.z) * (air ? .8 : 1.) * (1. + go * luck.w * 2.4);
  gl_PointSize = max(wide, 1.);
  if (wide < 1.) shade *= wide * wide;
}`;

// A thing on a spring: where it is, how fast it goes, and where it wants to be.
class Spring {
  constructor(pull, drag) { this.pull = pull; this.drag = drag; this.at = 0; this.way = 0; this.to = 0; }
  step(dt) { this.way += (this.pull * (this.to - this.at) - this.drag * this.way) * dt; this.at += this.way * dt; }
}

export class Padlock {
  constructor(canvas, still = false) {
    while (!more()) { /* what is still missing */ }
    this.dust = new Dust(canvas, PLACE, grown);
    this.still = still;
    this.time = 0; this.come = still ? 1 : 0; this.go = 0; this.fall = 0; this.flash = 0;
    this.lift = new Spring(210, 15); this.swing = new Spring(62, 9.5); this.yaw = new Spring(46, 9); this.nod = new Spring(46, 9); this.shake = new Spring(520, 13);
    this.beats = [-1, -1, -1, -1]; this.next = 0;
    this.from = [0, -0.6]; this.pointer = [0.2, 0.3]; this.lamp = [0.2, 0.3];
    this.leaving = this.falling = this.lighting = false;
  }

  // Where on the screen it stands, in CSS pixels, and how high it may be.
  place(x, y, height) { this.x = x; this.y = y; this.unit = height / 1.62; }
  // The place it comes from.
  comeFrom(x, y) { this.from = [(x - this.x) / this.unit, (this.y - y) / this.unit]; }
  // The pointer, seen from the lock.
  point(x, y) { const far = Math.max(window.innerWidth, window.innerHeight) / 2; this.pointer = [Math.max(-1, Math.min(1, (x - this.x) / far)), Math.max(-1, Math.min(1, (this.y - y) / far))]; }

  press() { this.beats[this.next] = 0; this.next = (this.next + 1) % 4; this.nod.way -= 0.35; }
  wrong() { this.shake.way += 13; this.lift.way += 1.7; }
  light() { this.lighting = true; this.lift.to = 1; this.lift.way += 3; this.nod.way += 1.2; }
  spring() { this.swing.to = 1; }
  leave() { this.leaving = true; }
  dismiss() { this.falling = true; }

  step(seconds) {
    this.time += seconds;
    if (this.come < 1) this.come = Math.min(1, this.come + seconds / 1.5);
    if (this.leaving) this.go = Math.min(1, this.go + seconds / 1.15);
    if (this.falling) this.fall = Math.min(1, this.fall + seconds / 0.7);
    if (this.lighting) this.flash = Math.min(1, this.flash + seconds / 1.05);
    this.beats = this.beats.map((age) => (age < 0 || age > 1.6 ? -1 : age + seconds));
    this.yaw.to = this.pointer[0] * 0.62 + Math.sin(this.time * 0.47) * 0.13; this.nod.to = -this.pointer[1] * 0.4 + Math.sin(this.time * 0.61 + 1) * 0.05;
    const parts = Math.max(1, Math.ceil(seconds / 0.005));
    for (let i = 0; i < parts; i += 1) {
      for (const one of [this.lift, this.swing, this.yaw, this.nod, this.shake]) one.step(seconds / parts);
      if (this.lift.at < 0) { this.lift.at = 0; this.lift.way *= -0.35; } // it is held by the body
    }
    const soon = 1 - Math.exp(-seconds * 5);
    this.lamp = this.lamp.map((at, i) => at + (this.pointer[i] - at) * soon);
  }

  draw(ink, accent) {
    const { dust } = this, { ratio } = dust, high = dust.canvas.height;
    dust.draw({
      mid: [this.x * ratio, high - this.y * ratio], unit: this.unit * ratio, grain: Math.max(1.05, 1.18 * ratio * Math.min(1.25, this.unit / 130)), time: this.time,
      turn: [this.yaw.at + this.shake.at * 0.5, this.nod.at], from: this.from, lamp: this.lamp, beat: this.beats,
      come: this.come, lift: this.lift.at, swing: this.swing.at, go: this.go, fall: this.fall, flash: this.flash, ink, accent,
    });
  }

  get gone() { return this.go >= 1 || this.fall >= 1; }
  free() { this.dust.free(); }
}
