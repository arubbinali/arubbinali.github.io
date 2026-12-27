// From finished pictures to the screen. Each picture was drawn for a place a little ahead of us, in three
// layers, and every point of it knows how far away it is. So it can be moved to where we really are, and
// the near things move more than the far ones. Two pictures, the last one and the next one, always fade
// into each other.
import { HEAD, PLACE } from "./dust.js";
import { VEIL } from "./light.js";

// Puts a finished tile away: light and what is left of the light from behind. Also how bright all of it is
// together, as the eye counts it, and how much veil is in front. Every second point has no ray of its own:
// it is between its four neighbours, and follows the two that are more alike, so that edges stay sharp...
export const STORE = `${HEAD}
uniform sampler2D tile0, tile1, tile2; uniform vec2 corner, wide; uniform float odd;
layout(location = 0) out vec2 print; layout(location = 1) out vec2 layer0; layout(location = 2) out vec2 layer1; layout(location = 3) out vec2 layer2;
struct Point { vec4 a; vec2 b, c; float bright; };
Point point(ivec2 at) {
  at.x >>= 1; Point p = Point(texelFetch(tile0, at, 0), texelFetch(tile1, at, 0).rg, texelFetch(tile2, at, 0).rg, 0.);
  p.bright = log((p.a.r + p.a.g * (p.b.r + p.b.g * p.c.r) + .003) * 30.); return p;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy - corner), end = ivec2(wide) - 1; Point p;
  if ((at.x & 1) == ((at.y + int(odd)) & 1)) p = point(at);
  else {
    Point l = point(at + ivec2(at.x > 0 ? -1 : 1, 0)), r = point(at + ivec2(at.x < end.x ? 1 : -1, 0)), d = point(at + ivec2(0, at.y > 0 ? -1 : 1)), u = point(at + ivec2(0, at.y < end.y ? 1 : -1));
    float x = l.bright - r.bright, y = d.bright - u.bright; vec2 w = vec2(y * y, x * x) + 1e-4; w *= .5 / (w.x + w.y);
    p = Point((l.a + r.a) * w.x + (d.a + u.a) * w.y, (l.b + r.b) * w.x + (d.b + u.b) * w.y, (l.c + r.c) * w.x + (d.c + u.c) * w.y, (l.bright + r.bright) * w.x + (d.bright + u.bright) * w.y);
  }
  layer0 = p.a.rg; layer1 = p.b; layer2 = p.c; print = vec2(p.bright, p.a.a);
}`;
// ...and the distances, at half the size. What can be seen well counts most.
export const STORE_DEPTH = `${HEAD}
uniform sampler2D tile0, tile1, tile2; uniform vec2 corner; uniform vec3 middle;
layout(location = 0) out float layer0; layout(location = 1) out float layer1; layout(location = 2) out float layer2;
float depth(sampler2D tile, float usual) {
  ivec2 at = ivec2(gl_FragCoord.xy - corner); vec2 sum = vec2(usual, 1.) * 1e-4;
  for (int i = 0; i < 2; i++) { vec4 v = texelFetch(tile, ivec2(at.x, at.y * 2 + i), 0); if (v.b > 0.) sum += vec2(v.b, 1.) * (1. - v.g + min(v.r * 4., 1.) * .3); }
  return sum.x / sum.y;
}
void main() { layer0 = depth(tile0, middle.x); layer1 = depth(tile1, middle.y); layer2 = depth(tile2, middle.z); }`;

// The distances once more, when a picture is finished. Single wrong ones, mostly at soft edges, would tear
// small holes into it when it is moved. So of nine around each point the two nearest and the two farthest
// don't count, and the others are averaged.
export const CALM = `${HEAD}
uniform highp sampler2DArray distances; uniform vec2 size;
layout(location = 0) out float layer0; layout(location = 1) out float layer1; layout(location = 2) out float layer2;
void main() {
  vec3 sum = vec3(0.), low = vec3(1e4), low2 = low, high = vec3(0.), high2 = high;
  for (int i = 0; i < 9; i++) {
    ivec2 at = clamp(ivec2(gl_FragCoord.xy) + (ivec2(i % 3, i / 3) - 1) * 2, ivec2(0), ivec2(size) - 1);
    vec3 v = vec3(texelFetch(distances, ivec3(at, 0), 0).r, texelFetch(distances, ivec3(at, 1), 0).r, texelFetch(distances, ivec3(at, 2), 0).r);
    sum += v; low2 = min(low2, max(low, v)); low = min(low, v); high2 = max(high2, min(high, v)); high = max(high, v);
  }
  sum = (sum - low - low2 - high - high2) / 5.; layer0 = sum.x; layer1 = sum.y; layer2 = sum.z;
}`;

// A finished picture gets developed, as photos of real nebulae are: folds and fibres that differ only a
// little from what is around them come out stronger, and edges stay as they are. Three rings around every
// point, and only what is about as bright as the point itself counts. Veils stay soft.
export const DEVELOP = `${HEAD}
uniform highp sampler2DArray light; uniform sampler2D print; uniform vec2 size, room; uniform float unit, alike; uniform vec3 more;
layout(location = 0) out vec2 layer0; layout(location = 1) out vec2 layer1; layout(location = 2) out vec2 layer2;
void main() {
  // First the dots that the uneven steps of the rays have left go: the mean of nine points has none.
  ivec2 at = ivec2(gl_FragCoord.xy); vec2 raw = texelFetch(print, at, 0).rg, mean = vec2(0.);
  for (int i = 0; i < 9; i++) { float v = texelFetch(print, clamp(at + ivec2(i % 3, i / 3) - 1, ivec2(0), ivec2(size) - 1), 0).r, d = (v - raw.r) / .35; mean += vec2(v, 1.) * exp(-d * d); }
  float own = mean.x / mean.y, last = own, gain = 0.;
  for (int k = 0; k < 3; k++) {
    float r = unit * (k == 0 ? 1.5 : k == 1 ? 4. : 10.), sum = last, n = 1.;
    for (int i = 0; i < 8; i++) {
      float turn = (float(i) + .5 * float(k)) * .7853982, v = textureLod(print, min(gl_FragCoord.xy + r * vec2(cos(turn), sin(turn)), size - .5) / room, max(0., log2(r) - 1.)).r, d = (v - own) / alike, w = exp(-d * d);
      sum += v * w; n += w;
    }
    sum /= n; gain += more[k] * (last - sum); last = sum;
  }
  gain = exp(own - raw.r + gain * exp(-raw.g * 3.));
  vec2 a = texelFetch(light, ivec3(at, 0), 0).rg, b = texelFetch(light, ivec3(at, 1), 0).rg, c = texelFetch(light, ivec3(at, 2), 0).rg;
  // What is hidden behind something else stays as it is: this says nothing about it.
  layer0 = vec2(a.r * gain, a.g); layer1 = vec2(b.r * mix(1., gain, a.g), b.g); layer2 = vec2(c.r * mix(1., gain, a.g * b.g), c.g);
}`;

// The world far away: the more light, the more of it gets lost on the long way.
const FAINT = `float fainter(float light) { return backdrop * light / (1. + 2.5 * light); }`;

// How a picture looks from where we are now. \`from\` and \`turn\` say where that is, seen from the picture,
// and \`parts\` how much of its sheet it uses.
const MOVE = `
uniform highp sampler2DArray lightA, lightB, depthA, depthB, farLightA, farLightB, farDepthA, farDepthB;
uniform vec3 fromA, fromB, farFromA, farFromB; uniform mat3 turnA, turnB, farTurnA, farTurnB; uniform float fade, farFade; uniform vec2 grid; uniform vec4 parts, farParts;
vec4 moved(highp sampler2DArray light, highp sampler2DArray depth, vec2 part, vec3 o, vec3 q, float layer, int tries) {
  vec2 uv = q.xy / q.z * .5 + .5, was = uv;
  for (int i = 0; i < tries; i++) { float d = max(textureLod(depth, vec3(clamp(uv, 0., .9995) * part, layer), 0.).r, .02); was = uv; uv = (o.xy + q.xy * ((d - o.z) / q.z)) / d * .5 + .5; }
  // Not sure about it where the search did not settle, because something was hidden there. And outside: that
  // fades in over a wide strip, or one could see the straight edge of the next picture, above all in a veil.
  vec2 miss = (uv - was) * grid, rim = smoothstep(-.002, .14, min(uv, 1. - uv));
  return vec4(textureLod(light, vec3(clamp(uv, 0., .9995) * part, layer), 0.).rg, exp(-dot(miss, miss) * .06), rim.x * rim.y);
}
// One picture with all its layers: light, what is left of the light from behind, how sure.
vec3 whole(highp sampler2DArray light, highp sampler2DArray depth, vec2 part, vec3 o, vec3 q) {
  vec4 a = moved(light, depth, part, o, q, 0., 3); float left = a.g, sum = a.r, sure = a.b, rim = a.a;
  if (left > .004) { vec4 b = moved(light, depth, part, o, q, 1., 2); sum += left * b.r; sure -= left * (1. - b.b); left *= b.g; rim = min(rim, b.a); }
  if (left > .004) { vec4 c = moved(light, depth, part, o, q, 2., 2); sum += left * c.r; sure -= left * (1. - c.b); left *= c.g; rim = min(rim, c.a); }
  return vec3(sum, left, max(sure, 0.) * rim);
}
vec2 weights(float a, float b, float t) { vec2 w = vec2((1. - t) * (a + .002), t * (b + .002)); return w / (w.x + w.y); }
`;

// How bright a finished picture is: four numbers for each point, for four places in it.
export const METER = `${HEAD}
uniform highp sampler2DArray light, farLight; uniform vec2 size, part, farPart; uniform float backdrop; out vec4 o;
${FAINT}
void main() {
  vec4 four = vec4(0.);
  for (int i = 0; i < 16; i++) {
    vec2 uv = (gl_FragCoord.xy - .5 + (vec2(i & 3, i >> 2) + .5) / 4.) / size, at = uv * part, a = textureLod(light, vec3(at, 0.), 0.).rg, b = textureLod(light, vec3(at, 1.), 0.).rg, c = textureLod(light, vec3(at, 2.), 0.).rg;
    float all = a.r + a.g * (b.r + b.g * (c.r + c.g * fainter(textureLod(farLight, vec3(uv * farPart, 0.), 0.).r))); int k = (i & 2) / 2 + (i >> 3) * 2;
    four += vec4(k == 0, k == 1, k == 2, k == 3) * all * .25;
  }
  o = four;
}`;

export const SHOW = `${HEAD}${MOVE}
uniform sampler2D nearby; uniform vec2 screen; uniform float exposure, contrast, middle, backdrop, moment, veiled, black;
uniform int part;
out vec4 o;
${FAINT}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / screen; vec3 at = vec3(uv * 2. - 1., 1.);
  vec3 a = whole(lightA, depthA, parts.xy, fromA, turnA * at), b = whole(lightB, depthB, parts.zw, fromB, turnB * at);
  vec2 w = weights(a.b, b.b, fade);
  if (veiled > 0.) { vec4 n = textureLod(nearby, uv, 0.); a.rg = vec2(n.r + n.g * a.r, n.g * a.g); b.rg = vec2(n.b + n.a * b.r, n.a * b.g); }
  vec2 seen = a.rg * w.x + b.rg * w.y;
  if (seen.g > .004) { vec4 c = moved(farLightA, farDepthA, farParts.xy, farFromA, farTurnA * at, 0., 2), d = moved(farLightB, farDepthB, farParts.zw, farFromB, farTurnB * at, 0., 2); vec2 v = weights(c.b * c.a, d.b * d.a, farFade); seen.r += seen.g * fainter(c.r * v.x + d.r * v.y); }
  float x = pow(max(seen.r * exposure, 0.), contrast), y = pow(x / (x + middle), 1. / 2.2) * (1. - black);
  if (part == 1) y = a.b * .5 + .5 * b.b; // where the pictures are not sure
  // The noise is too weak to be seen; it only hides the steps between one grey and the next.
  o = vec4(vec3(y + (hash(gl_FragCoord.xy + moment) + hash(gl_FragCoord.yx + moment + 7.) - 1.) / 255.), 1.);
}`;

// The stars: points at the end of the world. The dust in front of them dims them.
export const STARS = [`${HEAD}${MOVE}
layout(location = 0) in vec4 star; // where, and how bright
uniform sampler2D nearby; uniform vec3 right, up, ahead; uniform vec2 screen; uniform float sharpness, veiled, black;
flat out float bright; out vec2 off; flat out float wide;
void main() {
  float d = dot(star.xyz, ahead); vec2 at = vec2(dot(star.xyz, right) / dot(right, right), dot(star.xyz, up) / dot(up, up)) / d;
  gl_Position = vec4(9., 9., 9., 1.);
  if (d < .1 || abs(at.x) > 1.02 || abs(at.y) > 1.02) return;
  vec3 a = whole(lightA, depthA, parts.xy, fromA, turnA * vec3(at, 1.)), b = whole(lightB, depthB, parts.zw, fromB, turnB * vec3(at, 1.)); vec2 w = weights(a.b, b.b, fade);
  if (veiled > 0.) { vec4 n = textureLod(nearby, at * .5 + .5, 0.); a.g *= n.g; b.g *= n.a; }
  vec4 c = moved(farLightA, farDepthA, farParts.xy, farFromA, farTurnA * vec3(at, 1.), 0., 2), e = moved(farLightB, farDepthB, farParts.zw, farFromB, farTurnB * vec3(at, 1.), 0., 2); vec2 v = weights(c.b * c.a, e.b * e.a, farFade);
  float through = (a.g * w.x + b.g * w.y) * (c.g * v.x + e.g * v.y);
  // Every star is a point; only a bright one is seen as a small disc with a halo, as in any photo.
  wide = sharpness; float size = ceil(2. * wide * sqrt((pow(1. + star.w * 400., .4) - 1.) * 2.2) + 2.);
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2. - 1.;
  off = corner * size * .5; bright = star.w * pow(through, 1.3) * (1. - black);
  if (bright > .004) gl_Position = vec4(at + corner * size / screen, 0., 1.);
}`, `${HEAD}
flat in float bright; in vec2 off; flat in float wide; out vec4 o;
void main() { float r2 = dot(off, off) / (wide * wide); o = vec4(vec3(1. - exp(-bright * 1.6 * max(pow(1. + r2 * .45, -2.5) - .0015, 0.))), 0.); }`];

// The stars that give the light. How much dust is in front of them is worked out anew each time.
export const SUNS = [`${HEAD}${PLACE}
uniform sampler3D placeNear, placeWide; uniform vec4 blockNear, blockWide; uniform vec2 nearFrom, wideFrom;
uniform vec3 eye, right, up, ahead; uniform vec2 screen; uniform float sharpness, black; uniform vec4 suns[3];
flat out float bright; out vec2 off; flat out float wide;
void main() {
  vec4 sun = suns[gl_InstanceID]; vec3 way = sun.xyz - eye; float d = dot(way, ahead);
  gl_Position = vec4(9., 9., 9., 1.);
  if (d < .3 || d > wideFrom.y || sun.w <= 0.) return;
  vec2 at = vec2(dot(way, right) / dot(right, right), dot(way, up) / dot(up, up)) / d; if (abs(at.x) > 1.3 || abs(at.y) > 1.3) return;
  float sum = 0.;
  for (int i = 0; i < 40; i++) {
    vec3 p = eye + way * (float(i) + .5) / 40.; vec2 c = centre(p.z); vec3 a = vec3((p.xy - c) * blockNear.xy + .5, p.z * blockNear.z);
    bool near = p.z < nearFrom.y && abs(a.x - .5) < .48 && abs(a.y - .5) < .48;
    sum += clamp((near ? textureLod(placeNear, a, 0.).r : textureLod(placeWide, vec3((p.xy - c) * blockWide.xy + .5, p.z * blockWide.z), 0.).r) * 9. + .4, 0., 1.);
  }
  bright = exp(-sum / 40. * length(way) * 9.) * (1. - black) * sun.w * smoothstep(wideFrom.y, wideFrom.y * .6, d) * smoothstep(.3, 1.2, d) / (1. + d * .12);
  wide = sharpness * 1.5; float size = ceil(wide * 90.); vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2. - 1.;
  off = corner * size * .5; if (bright > .004) gl_Position = vec4(at + corner * size / screen, 0., 1.);
}`, `${HEAD}
flat in float bright; in vec2 off; flat in float wide; out vec4 o;
void main() { float r2 = dot(off, off) / (wide * wide), fall = max(0., 1. - r2 / 2025.); o = vec4(vec3(1. - exp(-bright * (2. * exp(-r2 * .7) + fall * fall * (.2 / (1. + r2 * .12) + .02 / (1. + r2 * .008))))), 0.); }`];

// What is so close that no picture has it: only veils, and only now and then. Up to where the last picture
// begins (r, g) and up to where the next one begins (b, a).
export const NEARBY = `${HEAD}${PLACE}
uniform sampler3D rough, bend, placeNear; uniform vec4 blockNear; uniform vec3 eye, right, up, ahead; uniform vec2 screen; uniform float pixel, begins;
uniform vec3 fromA, fromB; uniform mat3 turnA, turnB;
out vec4 o;
${VEIL}
float towards(float c, float g) { float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }
void main() {
  vec3 at = vec3(gl_FragCoord.xy / screen * 2. - 1., 1.), dir = ahead + right * at.x + up * at.y; float l = length(dir);
  vec2 ends = vec2((begins - fromA.z) / (turnA * at).z, (begins - fromB.z) / (turnB * at).z);
  // The steps are places that stay where they are while we fly past them, or the veil would flicker.
  float last = max(ends.x, ends.y), h = .034 / dir.z, first = (.5 - fract(eye.z / .034)) * h; vec2 sum = vec2(0.), left = vec2(1.);
  for (int i = 0; i < 34; i++) {
    float t = first + float(i) * h; if (t <= 0.) continue; if (t - .5 * h > last) break; vec3 p = eye + dir * t; float v = veil(p, t * l * pixel * 4., t * l);
    if (v <= 0.) continue;
    v *= smoothstep(.0, .22, t);
    vec4 place = textureLod(placeNear, vec3((p.xy - centre(p.z)) * blockNear.xy + .5, p.z * blockNear.z), 0.);
    // The same light as in the pictures (LOOK), or one could see where they begin.
    float light = 0.; vec3 from = vec3(0.);
    for (int k = 0; k < 2; k++) { float counts; vec4 star = starFor(p.z, k, counts); vec3 way = star.xyz - p; float r2 = dot(way, way), flux = counts * star.w / (r2 + NEAREST); light += flux * place[k + 1]; from += way * inversesqrt(r2) * flux * (place[k + 1] + .02); }
    light *= .8 * towards(dot(normalize(from), dir / l), .5) + .2;
    vec2 part = clamp((ends - (t - .5 * h)) / h, 0., 1.) * h * l, hold = exp(-v * part);
    sum += left * light * .21 * exp(-v * .35) * (1. - hold); left *= hold;
  }
  o = vec4(sum.x, left.x, sum.y, left.y);
}`;
