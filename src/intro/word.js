// The way into the pages: dust that is wound up like the spiral of the main page, unwinds into the
// word, is passed by a light, and goes off as smoke while the page comes in behind it. Everything
// follows from two clocks, so it can be let go at any moment.
import { Dust } from "../dust/dust";
import { strew, WIDE } from "./letters";

// Seconds: until the word stands, how long it is left alone, and until the last of it is gone.
export const COME = 2.3, STAND = 0.4, LEAVE = 1.9;
const EYE = 3.4, THICK = 0.018;

const PLACE = `
in vec2 spot; in vec2 face; in vec4 luck; in float seat;
uniform vec2 screen, mid, turn, hand; uniform vec3 to; uniform float unit, grain, clock, gone, shutter, light;
const float PI = 3.14159265;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

// A wind that blows in eddies: waves across each other, each finer than the last.
vec2 eddy(vec2 p, float t) {
  vec2 v = vec2(0.), d = vec2(.8, .6); float k = 1.5, a = .66;
  for (int i = 0; i < 5; i++) { v += vec2(-d.y, d.x) * a * cos(dot(d, p) * k + t * (.6 + .25 * float(i)) + float(i) * 2.4); k *= 1.9; a *= .76; d = mat2(-.36, .933, -.933, -.36) * d; }
  return v;
}

// Where a grain is at a moment of the first clock, and a moment of the second. k is how far it is
// still wound up, g for how long it has been flying.
vec3 place(float T, float G, bool air, out float k, out float g) {
  float u = clamp((T - .12 * luck.x * luck.x) / ${(COME - 0.12).toFixed(3)}, 0., 1.);
  k = 1. - u * u * u * (u * (u * 6. - 15.) + 10.);
  vec3 stray = vec3(luck.y + luck.z, luck.z + luck.w, luck.w + luck.y) - 1., p;
  float wide = luck.x * luck.x * luck.x * luck.x;
  if (air) {
    float far = .3 + 3.4 * luck.y, at = luck.z * 2. * PI + 5. * k / pow(far * far + .11, .75) + T * .03;
    p = vec3(cos(at) * far, (luck.w - .5) * 2.4, -sin(at) * far);
  } else {
    // A ribbon that stands on its edge, wound around the middle: the inside the most. Unwound it is
    // the word.
    float r = abs(seat) * (1. + 2.6 * k), left = 5.6 * k / pow(r * r + .14, .75), shut = smoothstep(.0, 1.5, left), open = 1. - shut;
    float s = mix(spot.x, seat, shut); r = abs(s) * (1. + 2.6 * k); left = 5.6 * k / pow(r * r + .14, .75);
    float a = (s < 0. ? PI : 0.) + left;
    p = vec3(cos(a) * r, spot.y * open, -sin(a) * r) + stray * (.012 + .34 * wide) * smoothstep(0., .4, k);
    p.z += sqrt(max(0., 1. - dot(face, face))) * ${THICK} * open;
    p += vec3(face, 0.) * .0012 * sin(T * 2.3 + luck.x * 50.);
  }
  p.yz = rot(1.12 * smoothstep(0., 1., k)) * p.yz; // the eye comes down from above
  g = max(0., G - (air ? .1 : .46 * (spot.x * .5 + .5)) - .17 * luck.x);
  if (g > 0.) {
    if (to.z > .5) { // all of it is drawn to one place
      float e = smoothstep(0., .8, g); vec2 d = p.xy - to.xy;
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
  vec3 p = place(clock, gone, air, k, g), q = place(clock - shutter, max(0., gone - shutter), air, k0, g0);
  float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
  mat3 look = mat3(1, 0, 0, 0, cx, sx, 0, -sx, cx) * mat3(cy, 0, -sy, 0, 1, 0, sy, 0, cy);
  vec3 n = look * vec3(face, sqrt(max(0., 1. - dot(face, face)))); p = look * p; q = look * q;

  // The word has a light above it, one in the visitor's hand, and one that goes past.
  vec3 key = normalize(vec3(-.42, .82, .66)), lamp = normalize(vec3(hand * 1.4, .8)), beam = vec3(light, .2, .3) - p;
  float far = dot(beam, beam); beam = normalize(beam);
  float day = max(dot(n, key), 0.), rim = pow(1. - clamp(n.z, 0., 1.), 2.5), stray = luck.x * luck.x * luck.x * luck.x;
  float shine = pow(max(reflect(-lamp, n).z, 0.), 20.) * .16 + pow(max(reflect(-beam, n).z, 0.), 7.) * .7 / (1. + far * 9.);
  float body = (.1 + .86 * day * day + .08 * rim + shine + .22 * max(dot(n, beam), 0.) / (1. + far * 12.)) * (.45 + 1.1 * luck.y * luck.y);
  float line = smoothstep(0., .22, k), smoke = smoothstep(0., .25, g);
  shade = air ? .1 + .34 * luck.w * luck.w : mix(mix(body, (.2 + .9 * luck.y * luck.y) * (1. - .7 * stray), line), .26 + .74 * luck.w * luck.w, smoke);
  shade *= smoothstep(0., .45, clock - .2 * luck.z);
  shade *= to.z > .5 ? 1. - smoothstep(.45, .95, g) : pow(1. - clamp(g / 1.5, 0., 1.), .95);
  lit = air ? 0. : exp(-pow((g - .04) / .05, 2.)) * step(.0001, g) * .9;
  shade = min(1., shade * (1. + lit * 1.6));

  float near = ${EYE} / max(.3, ${EYE} - p.z), wide = grain * near * (.7 + .6 * luck.z) * (1. - .3 * smoke), soft = .3;
  vec2 is = mid + p.xy * near * unit, was = mid + q.xy * ${EYE} / max(.3, ${EYE} - q.z) * unit, along = is - was;
  float pace = length(along), most = grain * 16.;
  if (pace > most) { was = is - along * (most / pace); pace = most; }
  shade /= 1. + .3 * pace / wide;
  // What is near the eye is out of focus, and a few grains carry the glow for all the others.
  float blur = max(0., p.z - .5) * grain * 3.4; shade *= wide * wide / ((wide + blur) * (wide + blur)); wide += blur;
  if (luck.w > .97 && !air) { wide = unit * (.07 + .2 * luck.y * luck.y); shade = .0062 * (1. - .5 * smoke) * smoothstep(0., .45, clock) * (1. - smoothstep(0., 1., g)); soft = 0.; was = is; }
  if (wide < 1.2) shade *= wide * wide / 1.44;
  draw(was, is, wide, soft, screen);
  if (shade < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;

// How large the type is, in CSS pixels, and how many grains cover it.
const typeSize = (width, height) => Math.min(width * 0.218, height * 0.25, 60 + width * 0.08);
const grainsFor = (width, height, ratio) => Math.round(Math.max(48000, Math.min(260000, (typeSize(width, height) * Math.min(ratio, 3)) ** 2 * 1.7 + 30000)));

export class Word {
  constructor(canvas, width, height, ratio) {
    this.dust = new Dust(canvas, PLACE, () => strew(grainsFor(width, height, ratio)), { lines: true, names: ["spot", "face", "luck", "seat"] });
    this.many = this.dust.count;
    this.clock = this.gone = 0; this.leaving = false; this.to = [0, 0, 0];
    this.pointer = [0, 0]; this.turn = [-0.42, 0.1]; this.hand = [-0.3, 0.5];
    this.room(width, height, ratio);
  }

  get ready() { return this.dust.ready; }
  get lost() { return this.dust.lost; }
  // The size of the screen in CSS pixels, and how many points one of them has.
  room(width, height, ratio) {
    this.dust.room(width, height, ratio);
    this.width = width; this.height = height;
    this.unit = typeSize(width, height) * WIDE / 2;
  }
  // The grains lie in no order, so any part of them is the whole word.
  thin() { this.many = Math.max(30000, Math.round(this.many * 0.72)); }
  point(x, y) { this.pointer = [(x / this.width) * 2 - 1, 1 - (y / this.height) * 2]; }
  // Off it goes: past the visitor, or all of it to one place.
  leave(x, y) {
    if (this.leaving) return;
    this.leaving = true;
    if (x !== undefined) this.to = [(x - this.width / 2) / this.unit, (this.height / 2 - y) / this.unit, 1];
  }
  get over() { return this.gone > LEAVE; }

  step(seconds) {
    this.clock += seconds; this.shutter = Math.min(1 / 60, seconds);
    if (this.leaving) this.gone += seconds;
    const soon = 1 - Math.exp(-seconds * 2.6), goal = [this.pointer[0] * 0.3 - 0.42 * Math.exp(-this.clock * 1.5), -this.pointer[1] * 0.2 + 0.05];
    this.turn = this.turn.map((at, i) => at + (goal[i] - at) * soon);
    this.hand = this.hand.map((at, i) => at + (this.pointer[i] - at) * soon);
  }

  draw(ink, accent) {
    const { ratio, canvas } = this.dust, past = (this.clock - COME * 0.72) / 1.1;
    this.dust.draw({
      mid: [canvas.width / 2, canvas.height / 2], unit: this.unit * ratio, grain: Math.max(1.2, 0.82 * ratio), turn: this.turn, hand: this.hand, to: this.to,
      clock: this.clock, gone: this.gone, shutter: this.shutter || 1 / 120, light: -1.5 + 3.2 * past, ink, accent,
    }, this.many);
  }
  free() { this.dust.free(); }
}
