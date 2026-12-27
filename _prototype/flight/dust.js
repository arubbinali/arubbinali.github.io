// The dust, as programs for the graphics card: blocks of noise, and what there is at some place.
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D; precision highp sampler2DArray;
`;
export const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;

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
float layers(vec3 p, float f, int n, float gain, uint seed) { float s = 0., a = 1., t = 0.; for (int i = 0; i < n; i++) { s += a * perlin(p * f, f, seed + uint(i)); t += a; a *= gain; f *= 2.; } return s / t; }
// Each layer is turned against the one before it, or straight edges would show along the axes.
const mat3 TURN = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float fbm(vec3 p, int n, float gain, uint seed) { float s = 0., a = 1., t = 0.; for (int i = 0; i < n; i++) { p = TURN * p; s += a * perlin(p, 0., seed + uint(i)); t += a; a *= gain; p = p * 2.03 + 11.7; } return s / t; }
`;

// Eddies, for stirring: first a soft field of three numbers, then its curl. That is a wind which never
// piles anything up. Large eddies and small ones.
export const PUSH = `${HEAD}${HASH}
uniform float slice, size, about; out vec4 o;
void main() { vec3 p = vec3(gl_FragCoord.xy, slice + .5) / size, s = vec3(0.); for (int i = 0; i < 6; i++) { float f = about * (i < 3 ? 1. : 2.); s[i % 3] += perlin(p * f, f, uint(i + 1)) * (i < 3 ? 1. : .5); } o = vec4(s, 1.); }`;
export const EDDY = `${HEAD}
uniform sampler3D pushes; uniform float slice, size, about; out vec4 o;
void main() {
  vec3 p = vec3(gl_FragCoord.xy, slice + .5) / size; vec2 e = vec2(1. / size, 0.);
  vec3 x = textureLod(pushes, p + e.xyy, 0.).rgb - textureLod(pushes, p - e.xyy, 0.).rgb, y = textureLod(pushes, p + e.yxy, 0.).rgb - textureLod(pushes, p - e.yxy, 0.).rgb, z = textureLod(pushes, p + e.yyx, 0.).rgb - textureLod(pushes, p - e.yyx, 0.).rgb;
  o = vec4(vec3(y.z - z.y, z.x - x.z, x.y - y.x) / (2. * e.x * about), 1.);
}`;
// A block of noise that repeats: soft, stirred, knobbly, and stirred more finely. Stirred is what gas looks
// like that has been in motion for a long time: each place asks where its dust has come from, along the
// eddies, and so what was a spot becomes a fibre.
export const ROUGH = `${HEAD}${HASH}
uniform sampler3D eddies, small; uniform float slice, size; out vec4 o;
void main() {
  vec3 p = vec3(gl_FragCoord.xy, slice + .5) / size, q = p;
  for (int i = 0; i < 12; i++) q -= textureLod(eddies, q, 0.).rgb * .0105;
  vec3 r = q; for (int i = 0; i < 8; i++) r -= textureLod(small, r, 0.).rgb * .0045;
  float knobs = (1. - worley(p * 4., 4., 51u)) * .62 + (1. - worley(p * 8., 8., 52u)) * .26 + (1. - worley(p * 16., 16., 53u)) * .12;
  o = clamp(vec4(layers(p, 4., 4, .5, 31u) * 1.35, layers(q, 6., 3, .55, 41u) * 1.35, (knobs - .5) * 1.5, layers(r, 14., 2, .6, 61u) * 1.3) + .5, 0., 1.);
}`;
// And a small, soft one that bends all others, so that nobody sees them repeat.
export const BEND = `${HEAD}${HASH}
uniform float slice, size; out vec4 o;
void main() { vec3 p = vec3(gl_FragCoord.xy, slice + .5) / size; o = clamp(vec4(layers(p, 4., 2, .45, 101u), layers(p, 4., 2, .45, 111u), layers(p, 4., 2, .45, 121u), layers(p, 3., 3, .5, 131u)) * 1.25 + .5, 0., 1.); }`;

// Where we are: the middle of the way, the stars, and the blocks of numbers around us (close, near and wide),
// of which each slice is worked out once and stays until it is behind us.
export const PLACE = `
uniform float apart, sway; uniform vec4 turns; uniform vec4 stars[8]; uniform float rooms[8]; uniform int first;
vec2 centre(float z) { return sway * vec2(1.5 * sin(z * .093 + turns.x) + .5 * sin(z * .171 + turns.y), .7 * sin(z * .117 + turns.z) + .3 * sin(z * .213 + turns.w)); }
// The star of the even stretches (0) or of the odd ones (1) that shines here, and how much of it counts.
// A star lights mostly what lies between it and us. So we see dark dust with bright edges.
const float LEAD = 4.2;
int whichStar(float z, int side) { return int(round(((z + LEAD) / apart - float(side)) * .5)) * 2 + side; }
vec4 starFor(float z, int side, out float counts) { int c = whichStar(z, side); counts = smoothstep(apart, apart * .35, abs(z + LEAD - float(c) * apart)); return stars[clamp(c - first, 0, 7)]; }
const float NEAREST = 3.6; // so near to a star it does not get any brighter
vec3 inBlock(vec3 p, vec4 block) { return vec3((p.xy - centre(p.z)) * block.xy + .5, p.z * block.z); }
`;

// How much dust there is: above 0 there is some, and the number is about how deep inside we are.
export const FIELD = `${HEAD}${HASH}${PLACE}
uniform sampler3D rough, bend; uniform sampler2D score;
uniform float slice, thick; uniform vec2 size, reach; uniform float cell, free, fuller, ragged; uniform vec4 sizes;
out vec4 deep;
float both(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
float less(float a, float b, float k) { return -both(-a, -b, k); }
vec4 line(float z, int row) { float t = z * 4.; int i = int(floor(t)); return mix(texelFetch(score, ivec2(i & 255, row), 0), texelFetch(score, ivec2((i + 1) & 255, row), 0), t - float(i)); }
vec4 grit(vec3 p, float f) { return textureLod(rough, p * f, max(0., log2(cell * f * 128.) + .8)); } // nothing finer than four cells: LOOK adds the rest
void main() {
  float z = (slice + .5) * thick; vec2 c = centre(z);
  vec3 p = vec3((gl_FragCoord.xy / size * 2. - 1.) * reach + c, z);
  // Large and slow bends first: they turn straight walls into something that has grown.
  vec3 w = vec3(fbm(p * .3 + 3.1, 2, .5, 1u), fbm(p * .3 + 17.7, 2, .5, 5u), fbm(p * .3 + 41.3, 2, .5, 9u));
  vec3 v = vec3(fbm(p * .95 + 7.1, 3, .5, 13u), fbm(p * .95 + 27.7, 3, .5, 17u), fbm(p * .95 + 61.3, 3, .5, 21u));
  vec3 q = p + w * 1.2 + v * .2;
  vec2 o = q.xy - c;
  vec4 a = line(q.z, 0), b = line(q.z, 1);
  // Hills of all sizes, and gaps between them.
  float hills = fbm(q * .17 + 30., 2, .5, 27u) * 2.6 + fbm(q * .5 + 80., 3, .5, 31u) * 1.1;
  // The stars wear the dust away. Where it is dense it withstands, and all that stands in its shadow
  // stays too: so mountains and pillars point at the star, and valleys run away from it.
  float relief = 0., all = 1e-4, rooms2 = 9.; vec2 up = -a.xy;
  for (int k = 0; k < 2; k++) {
    float counts; vec4 star = starFor(z, k, counts); int n = whichStar(z, k); vec3 away = p + w * .5 + v * .3 - star.xyz; float r = length(away); vec3 d = away / r + v * .05 + vec3(.37, .61, .83) * float(n);
    float weight = counts * star.w / (r * r + .5), l = log2(cell / max(r, .5) * 128.) + 1.2;
    float big = textureLod(rough, d * .46 + r * .012, max(0., l - 1.1)).r, mid = textureLod(rough, d * 1.15 + r * .02, max(0., l + .2)).r, lines = textureLod(rough, d * 1.7 + v * .06 + r * .03, max(0., l + .8)).r;
    float tall = max(big - .48, 0.) * 2.6; tall = tall * tall * (1.2 + tall);
    // Right behind a star we would look at all of this from the tip, and see curls. There it is calmer.
    float tip = 1. - .85 * smoothstep(.5, .93, away.z / r);
    relief += weight * tip * (tall * 2.1 + (mid - .5) * .75 + (lines - .5) * .2); all += weight;
    // Around a star there is no dust. This room is a bay, not a cave: it is open on the side away from the
    // bank, so nobody ever looks through a round hole at a light.
    vec3 inside = away; inside.xy -= up * max(dot(away.xy, up), 0.) * .74;
    rooms2 = less(rooms2, length(inside) - rooms[clamp(n - first, 0, 7)] * ragged + (big - .5) * ragged * 2.6 + (mid - .5) * .9 + (1. - counts) * 9., .3);
  }
  relief /= all;
  // The way lies in a valley of the bank: low under us, high on both sides, and open above.
  float over = dot(o, up), side = abs(dot(o, vec2(-up.y, up.x)));
  float s = less(-over - a.z + hills + relief + fuller * .55, -over - .72 + 1.25 * (sqrt(max(side - .55, 0.) * max(side - .55, 0.) + .16) - .4) + hills * .18, .55);
  s = both(s, dot(o, b.xy) - b.z + hills * .8 + relief * .8 + fuller * .7, .6);
  s = less(s, rooms2, .35);
  // Smaller things: knobs, and dust that was stirred.
  vec3 u = p + (textureLod(bend, p * .53125, 0.).rgb - .5) * .22; vec4 g = grit(u, .6);
  s += dot(g - .5, sizes);
  // The way itself stays free, and more so towards the open side: never a tube.
  vec2 off = p.xy - c; float above = dot(off, up); off = vec2(dot(off, vec2(-up.y, up.x)), above > 0. ? above * .42 : above);
  s = less(s, length(off) - free - fbm(p * .7 + 5., 2, .5, 71u) * .5 * ragged - .1, .35);
  // Thin gas in between. Where there is much of it, the dust has soft edges too.
  deep = vec4(clamp(s, -1.5, 1.5), clamp(.5 + fuller * .12 + fbm(p * .4 + w + 9., 4, .55, 81u) * 1.1 + (grit(u, .3).g - .5) * .5, 0., 1.), 0., 1.);
}`;

// How much light gets to each place from the two stars that count there. And the depth again, now as a
// true distance to the surface. And the corona: the gas that streams away from the edges a star shines on.
// And how much of the glowing sky a place sees: hollows less than ridges, and most of it is towards the star.
export const SHADE = `${HEAD}${PLACE}
uniform sampler3D rawOwn, rawNear, rawWide; uniform vec4 blockOwn, blockNear, blockWide; uniform vec2 nearFrom, ownFrom;
uniform float slice, thick; uniform vec2 size, reach; uniform vec3 texel; uniform float shadows;
layout(location = 0) out vec4 place; // depth, light of the even star, light of the odd one, gas
layout(location = 1) out vec2 air; // corona, sky
float raw(vec3 p) {
  vec3 o = inBlock(p, blockOwn);
  if (p.z > ownFrom.x && p.z < ownFrom.y && all(greaterThan(o.xy, vec2(.01))) && all(lessThan(o.xy, vec2(.99)))) return textureLod(rawOwn, o, 0.).r;
  vec3 a = inBlock(p, blockNear);
  if (p.z > nearFrom.x && p.z < nearFrom.y && all(greaterThan(a.xy, vec2(.01))) && all(lessThan(a.xy, vec2(.99)))) return textureLod(rawNear, a, 0.).r;
  vec3 b = inBlock(p, blockWide);
  return any(lessThan(b.xy, vec2(0.))) || any(greaterThan(b.xy, vec2(1.))) ? -1. : textureLod(rawWide, b, 0.).r;
}
float own(vec3 u) { return textureLod(rawOwn, u, 0.).r; }
void main() {
  float z = (slice + .5) * thick; vec2 c = centre(z);
  vec3 p = vec3((gl_FragCoord.xy / size * 2. - 1.) * reach + c, z), u = inBlock(p, blockOwn), cell = vec3(2. * reach / size, thick);
  vec3 g = vec3(own(u + vec3(texel.x, 0., 0.)) - own(u - vec3(texel.x, 0., 0.)), own(u + vec3(0., texel.y, 0.)) - own(u - vec3(0., texel.y, 0.)), own(u + vec3(0., 0., texel.z)) - own(u - vec3(0., 0., texel.z))) / (2. * cell);
  vec2 s = textureLod(rawOwn, u, 0.).rg;
  vec2 through = vec2(1.); float corona = 0.; vec3 to = vec3(0.);
  for (int k = 0; k < 2; k++) {
    float counts; vec4 star = starFor(z, k, counts);
    if (counts <= 0.) continue;
    vec3 way = star.xyz - p; float sum = 0.; to += counts * star.w * way / pow(dot(way, way) + .1, 1.5);
    for (int i = 0; i < 48; i++) { float t = (float(i) + .5) / 48.; sum += clamp(raw(p + way * t * t) / .12, 0., 1.) * 2. * t; }
    through[k] = exp(-sum / 48. * length(way) * shadows);
    corona += counts * star.w / (dot(way, way) + NEAREST) * through[k] * smoothstep(-.1, .7, dot(-g, way) / (length(g) * length(way) + 1e-4)) * exp(min(s.x, 0.) / .2);
  }
  // A ray goes as far at once as this number allows. Next to a thin sheet the slope promises too much. So
  // the neighbours are asked too: where one of them is near the dust, we are not far from it either.
  // Farther away the slope right here says nothing any more, and the number would only jump about.
  float room = s.x / mix(clamp(length(g), .8, 6.), 1.1, smoothstep(.08, .4, -s.x)); vec2 sky = vec2(.5, 1.) * 1e-3; to = normalize(to + 1e-5);
  // (On steep flanks the depth grows so fast that this has to count in cells. Else the place right behind the
  // surface has no number of its own, and the surface shows the grid.)
  float steep = 3. * cell.z * length(g);
  if ((s.x > -1.2 || -s.x < steep) && (s.x < .6 || s.x < steep)) for (int i = 0; i < 28; i++) {
    int k = i % 14; float far = i < 14 ? 2. : 4.5;
    vec3 way = k < 6 ? vec3(k == 0, k == 1, k == 2) - vec3(k == 3, k == 4, k == 5) : normalize(vec3(k & 1, (k >> 1) & 1, k > 9) * 2. - 1.), d = way * far; float there = own(u + d * texel), l = length(d * cell);
    if (s.x < 0.) room = max(room, min(there, 0.) * .6 - l);
    float counts = .6 + .5 * dot(way, to); sky += vec2(clamp(.5 - (there - s.x) / l * .7, 0., 1.), 1.) * counts;
  }
  place = vec4(room, through, s.y); air = vec2(corona, sky.x / sky.y);
}`;
