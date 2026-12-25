// The word doaor out of dust. It hangs in the air all over the screen, is drawn in from every side,
// and becomes the word. Then a light goes through it: before a page it goes off as smoke, and on the
// main page it stays. Everything follows from two clocks, so it can be let go at any moment.
import { Dust } from "../dust/dust";
import { strew, WIDE } from "./letters";

// Seconds: until the word stands, how long it is left alone, and until the last of it is gone.
export const COME = 2.5, STAND = 0.35, LEAVE = 1.9;
const EYE = 3.4, THICK = 0.018;

const PLACE = `
in vec2 spot; in vec2 face; in vec4 luck;
uniform vec2 screen, mid, span, turn, hand; uniform vec3 to; uniform float unit, wide, eye, grain, full, clock, gone, shutter, light, stay;
const float PI = 3.14159265;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

// A wind that blows in eddies: waves across each other, each finer than the last.
vec2 eddy(vec2 p, float t) {
  vec2 v = vec2(0.), d = vec2(.8, .6); float k = 1.5, a = .66;
  for (int i = 0; i < 5; i++) { v += vec2(-d.y, d.x) * a * cos(dot(d, p) * k + t * (.6 + .25 * float(i)) + float(i) * 2.4); k *= 1.9; a *= .76; d = mat2(-.36, .933, -.933, -.36) * d; }
  return v;
}

// Where a grain is at a moment of the first clock, and a moment of the second. k is how far away it
// still is, g for how long it has been flying.
vec3 place(float T, float G, bool air, vec4 more, out float k, out float g) {
  // All over the screen and beyond its edges, near and far, as many on every side. A grain comes from
  // the side its place in the word faces, so those beside each other also fly beside each other. One
  // in five comes from anywhere, or the middle would be empty.
  float round = more.x * 2. * PI, far = sqrt(mix(.0, 3.6, more.y));
  vec2 side = vec2(cos(round), sin(round));
  if (!air && luck.z < .8) side = normalize(vec2(spot.x + .07, spot.y * 4.6) + face * .3 + side * .3 * more.z);
  else far *= .85;
  vec3 p = vec3(side * far * span, (more.z * 2. - 1.) * 1.7 * wide);
  p.xy += eddy(p.xy / wide * .4 + p.z / wide * .7, T * .5) * .17 * wide;
  if (air) {
    k = 0.; p *= (1. + .22 * (1. - smoothstep(.2, ${COME.toFixed(1)}, T))) * vec3(.62, .62, 1.);
  } else {
    // Each sets off in its own time, on a bent way, and takes long to come to rest.
    float u = clamp((T - .1 - .66 * more.w) / ${(COME - 0.8).toFixed(2)}, 0., 1.), s = u * u * (3. - 2. * u);
    k = pow(1. - s, 1.8);
    p = mix(vec3(spot, sqrt(max(0., 1. - dot(face, face))) * ${THICK}), p, k);
    p.xy += eddy(p.xy / wide * .55 + p.z / wide * .6, T * .4) * .62 * wide * k * (1. - k);
    p += vec3(face, 0.) * .0012 * sin(T * 2.3 + luck.x * 50.);
  }
  g = max(0., G - (air ? .1 : .46 * (spot.x * .5 + .5)) - .17 * luck.x);
  if (g > 0. && stay < .5) {
    if (to.z > .5) { // all of it is drawn to one place
      float e = smoothstep(0., .8, g); vec2 d = p.xy - to.xy;
      vec3 stray = vec3(luck.y + luck.z, luck.z + luck.w, luck.w + luck.y) - 1.;
      p.xy = to.xy + rot(-2.6 * e) * d * (1. - e) + stray.xy * .2 * e; p.z = mix(p.z, stray.z * .2, e);
    } else {
      float s = g * g * (.3 + 1.8 * luck.y * luck.y) / 6.;
      for (int i = 0; i < 6; i++) { p.xy += (eddy(p.xy + p.z * .4, T * .4) + vec2(.62, .2)) * s; p.z += (.9 + .7 * sin(p.x * 2.7 + p.y * 4.3 + 1.)) * s; }
    }
  }
  return p;
}

void main() {
  bool air = spot.x > 5.; float k, g, k0, g0;
  vec4 more = fract(luck.yzwx * 91.73 + luck.zwxy * 37.31);
  vec3 p = place(clock, gone, air, more, k, g), q = place(clock - shutter * (gone > 0. ? 1. : 1.8), max(0., gone - shutter), air, more, k0, g0);
  float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
  mat3 look = mat3(1, 0, 0, 0, cx, sx, 0, -sx, cx) * mat3(cy, 0, -sy, 0, 1, 0, sy, 0, cy);
  vec3 n = look * vec3(face, sqrt(max(0., 1. - dot(face, face)))); p = look * p; q = look * q;

  // The word has a light above it, one in the visitor's hand, and one that goes past.
  vec3 key = normalize(vec3(-.42, .82, .66)), lamp = normalize(vec3(hand * 1.4, .8)), beam = vec3(light, .2, .3) - p;
  float far = dot(beam, beam); beam = normalize(beam);
  float day = max(dot(n, key), 0.), rim = pow(1. - clamp(n.z, 0., 1.), 2.5);
  float shine = pow(max(reflect(-lamp, n).z, 0.), 20.) * .16 + pow(max(reflect(-beam, n).z, 0.), 7.) * .7 / (1. + far * 9.);
  float body = (.1 + .86 * day * day + .08 * rim + shine + .22 * max(dot(n, beam), 0.) / (1. + far * 12.)) * (.45 + 1.1 * luck.y * luck.y);
  float line = smoothstep(0., .22, k), smoke = stay > .5 ? 0. : smoothstep(0., .25, g);
  // On its way the dust lies in clouds, and a few grains are much brighter than all others.
  vec2 lies = eddy(p.xy / wide * .5 + p.z / wide * .5 + 7., 0.); float cloud = smoothstep(-1.1, 1.3, lies.x + lies.y * .4), star = pow(luck.y, 5.);
  shade = air ? .1 + .34 * luck.w * luck.w : mix(mix(body, (.13 + 1.3 * star) * mix(.16, 1.55, cloud), line), .26 + .74 * luck.w * luck.w, smoke);
  shade *= smoothstep(0., .4, clock - .1 * luck.z);
  shade *= stay > .5 ? 1. - smoothstep(.1, .6, g) : to.z > .5 ? 1. - smoothstep(.45, .95, g) : pow(1. - clamp(g / 1.5, 0., 1.), .95);
  lit = air ? 0. : exp(-pow((g - .04) / .05, 2.)) * step(.0001, g) * .9;
  shade = min(1., shade * (1. + lit * 1.6));

  float near = eye / max(.3, eye - p.z), thick = grain * near * (.7 + .6 * luck.z + .9 * line * star) * (1. - .3 * smoke), soft = .3;
  vec2 is = mid + p.xy * near * unit, was = mid + q.xy * eye / max(.3, eye - q.z) * unit, along = is - was;
  float pace = length(along), most = grain * mix(16., 44., line);
  if (pace > most) { was = is - along * (most / pace); pace = most; }
  shade /= 1. + .3 * pace / thick;
  // What is near the eye is out of focus, and a few grains carry the glow for all the others.
  float blur = max(0., p.z / wide - .5) * grain * 3.4; shade *= thick * thick / ((thick + blur) * (thick + blur)); thick += blur;
  if (luck.w > .97 && !air) { thick = unit * (.07 + .2 * luck.y * luck.y); shade = .0062 * (1. - .5 * smoke) * smoothstep(0., .45, clock) * (1. - smoothstep(0., 1., g)); soft = 0.; was = is; }
  if (thick < 1.2) shade *= thick * thick / 1.44;
  shade = 1. - pow(1. - min(shade, .995), full); // fewer grains have to do the work of all of them
  draw(was, is, thick, soft, screen);
  if (shade < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;

// How large the type is, in CSS pixels, when it has the screen to itself, and how many grains there
// are: enough for the letters, and for the air of the whole screen.
const typeSize = (width, height) => Math.min(width * 0.218, height * 0.25, 60 + width * 0.08);
const grainsFor = (size, width, height, ratio) => Math.round(Math.max(48000, Math.min(260000, Math.max((size * Math.min(ratio, 3)) ** 2 * 1.7 + 30000, width * height * Math.min(ratio, 3) ** 2 * 0.026))));

export class Word {
  // `at` is where it is to stand: the middle of an o in the middle of the word, across and down, and
  // the size of the type. Without it, it stands in the middle of the screen.
  constructor(canvas, { width, height, ratio, at }) {
    this.dust = new Dust(canvas, PLACE, () => strew(grainsFor(at?.[2] || typeSize(width, height), width, height, ratio)), { lines: true, names: ["spot", "face", "luck"] });
    this.many = this.dust.count;
    this.clock = this.gone = this.stay = 0; this.leaving = false; this.to = [0, 0, 0];
    this.pointer = [0, 0]; this.turn = [-0.42, 0.1]; this.hand = [-0.3, 0.5];
    this.room(width, height, ratio, at);
  }

  get ready() { return this.dust.ready; }
  get lost() { return this.dust.lost; }
  // The size of the screen in CSS pixels, and how many points one of them has.
  room(width, height, ratio, at) {
    this.dust.room(width, height, ratio);
    this.width = width; this.height = height;
    const [x, y, size] = this.at = at || [width / 2, height / 2, typeSize(width, height)];
    this.unit = size * WIDE / 2;
    this.span = [Math.max(x, width - x) / this.unit, Math.max(y, height - y) / this.unit];
    this.wide = Math.max(1, Math.max(...this.span) / 2.5); // how much more there is around it than around a word that fills the screen
  }
  // The grains lie in no order, so any part of them is the whole word.
  thin() { this.many = Math.max(30000, Math.round(this.many * 0.72)); }
  point(x, y) { this.pointer = [(x / this.width) * 2 - 1, 1 - (y / this.height) * 2]; }
  // Off it goes: past the visitor, or all of it to one place.
  leave(x, y) {
    if (this.leaving) return;
    this.leaving = true;
    if (x !== undefined) this.to = [(x - this.at[0]) / this.unit, (this.at[1] - y) / this.unit, 1];
  }
  // Or the light goes through it, and there are letters where it has been.
  settle() { if (!this.leaving) { this.leaving = true; this.stay = 1; } }
  get over() { return this.gone > (this.stay ? 1.25 : LEAVE); }

  step(seconds) {
    this.clock += seconds; this.shutter = Math.min(1 / 60, seconds);
    if (this.leaving) this.gone += seconds;
    // Its last turn it makes to where the visitor points. What is to become part of a page ends flat on it.
    const soon = 1 - Math.exp(-seconds * 2.6), free = this.wide > 1 ? 0 : 1, first = Math.exp(-this.clock * 1.5);
    const goal = [this.pointer[0] * 0.3 * free - 0.42 * first, -this.pointer[1] * 0.2 * free + 0.05 * (free || first)];
    this.turn = this.turn.map((at, i) => at + (goal[i] - at) * soon);
    this.hand = this.hand.map((at, i) => at + (this.pointer[i] - at) * soon);
  }

  draw(ink, accent) {
    const { ratio } = this.dust, past = (this.clock - COME * 0.72) / 1.1, [x, y] = this.at;
    this.dust.draw({
      mid: [x * ratio, (this.height - y) * ratio], unit: this.unit * ratio, span: this.span, wide: this.wide, eye: EYE * this.wide, grain: Math.max(1.2, 0.82 * ratio),
      turn: this.turn, hand: this.hand, to: this.to, stay: this.stay, clock: this.clock, gone: this.gone, shutter: this.shutter || 1 / 120, light: -1.5 + 3.2 * past, full: this.dust.count / this.many, ink, accent,
    }, this.many);
  }
  free() { this.dust.free(); }
}
