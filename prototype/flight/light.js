// What a camera sees of the dust: a ray for every point of the picture, and the light along it.
import { HEAD, PLACE } from "./dust.js";

// Now and then a thin veil hangs across the way: a slab of torn gauze with an inside of its own, so that
// its threads move against each other when we go through.
export const VEIL = `
uniform vec4 veilAt[2], veilAcross[2]; uniform float veils;
const float THICK = .3;
float veil(vec3 p, float foot) {
  float sum = 0.;
  for (int i = 0; i < 2; i++) {
    if (veilAcross[i].w <= 0.) continue;
    vec3 n = veilAcross[i].xyz, from = p - veilAt[i].xyz; float off = dot(from, n); if (abs(off) > THICK * 2.) continue;
    vec3 u = p + (textureLod(bend, p * .37, 0.).rgb - .5) * .5; float level = log2(foot * 128.);
    off += (textureLod(bend, p * .21 + .3, 0.).r - .5) * 1.1;
    float side = length(from - n * dot(from, n)) + (textureLod(bend, p * .3 + .6, 0.).g - .5) * 2.;
    vec4 a = textureLod(rough, u * .31, max(0., level - 1.7)), b = textureLod(rough, u.yzx * .87 + .2, max(0., level - .2)), c = textureLod(rough, u.zxy * 2.3, max(0., level + 1.2));
    float gauze = smoothstep(.46, .95, a.g * .55 + a.r * .45 + (b.g - .5) * .5 + (c.g - .5) * .22);
    sum += veilAcross[i].w * gauze * exp(-off * off / (THICK * THICK) * 9.) * smoothstep(2.4, 1., side);
  }
  return sum * veils;
}
`;

export const LOOK = `${HEAD}${PLACE}
uniform sampler3D rough, bend, deepNear, kindNear, shadeNear, deepWide, kindWide, shadeWide;
uniform vec4 blockNear, blockWide; uniform vec2 nearFrom, wideFrom, cells;
uniform vec3 eye, right, up, ahead; uniform vec2 screen, shift; uniform float pixel;
uniform vec2 slab; // from where to where, in front of the camera
uniform float dense, rim, skin, body, glow, aura, dark, fibres, grain; uniform vec4 sizes, folds;
layout(location = 0) out vec4 seen;
${VEIL}
vec3 starAt[2]; // for the fibres: where the stars are, and how much each counts
vec2 share;

// Everything finer than the blocks of numbers: what they had to leave out, fibres that point away from
// the star, folds, and grain.
float fine(vec3 p, vec3 u, float level, float left, float torn) {
  vec4 a = textureLod(rough, u * .6, max(0., level - .74)), b = textureLod(rough, u * .6, left);
  vec4 c = textureLod(rough, u.yzx * 2.6875, level + 1.43) - .5;
  float sum = dot(a - b, sizes) + dot(c, folds);
  for (int k = 0; k < 2; k++) {
    if (share[k] < .05) continue;
    vec3 d = p - starAt[k]; float r = length(d);
    sum += share[k] * fibres * (1. + 1.6 * torn) * (textureLod(rough, d / r * 3.3 + u * .22, level + log2(3.3 / max(r, .3))).g - .5) * min(r, 1.5);
  }
  return sum + (textureLod(rough, u.zxy * 6.4, level + 2.68).a - .5) * grain;
}
float blockAt(vec3 p, float near) {
  vec2 c = centre(p.z); float s = 0.;
  if (near > 0.) s += near * textureLod(deepNear, vec3((p.xy - c) * blockNear.xy + .5, p.z * blockNear.z), 0.).r;
  if (near < 1.) s += (1. - near) * textureLod(deepWide, vec3((p.xy - c) * blockWide.xy + .5, p.z * blockWide.z), 0.).r;
  return s;
}
// The dust gets dense within a short way under the surface. What lies between two samples is worked out
// exactly, as if the depth went up or down evenly from one to the other. So nothing thin is missed.
float dust(float a, float b, float w) {
  float d = b - a;
  if (abs(d) < 1e-4) return clamp(a / w, 0., 1.);
  vec2 s = vec2(a, b), m = clamp(s, 0., w), sum = m * m / (2. * w) + max(s - w, 0.);
  return (sum.y - sum.x) / d;
}
float edge(float a, float b, float w) { float d = b - a; if (abs(d) < 1e-4) { float c = cosh(clamp(a / w, -20., 20.)); return .5 / (w * c * c); } return .5 * (tanh(clamp(b / w, -20., 20.)) - tanh(clamp(a / w, -20., 20.))) / d; }
float air(float a, float b, float w) { a = min(a, 0.); b = min(b, 0.); float d = b - a; if (abs(d) < 1e-4) return exp(a / w); return w * (exp(b / w) - exp(a / w)) / d; }
float towards(float c, float g) { float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }

void main() {
  vec2 at = (gl_FragCoord.xy + shift) / screen * 2. - 1.;
  vec3 dir = normalize(ahead + right * at.x + up * at.y);
  float along = 1. / dot(dir, ahead), t = slab.x * along, end = slab.y * along;
  // Where the ray is inside a veil: there the steps are small.
  vec4 hung = vec4(1e3);
  for (int i = 0; i < 2; i++) if (veilAcross[i].w > 0.) { float d = dot(dir, veilAcross[i].xyz), m = dot(veilAt[i].xyz - eye, veilAcross[i].xyz); vec2 w = vec2(m - THICK * 2., m + THICK * 2.) / (abs(d) < .05 ? .05 : d); if (i == 0) hung.xy = vec2(min(w.x, w.y), max(w.x, w.y)); else hung.zw = vec2(min(w.x, w.y), max(w.x, w.y)); }
  float left = 1., sum = 0., was = -1., h = 0., steps = 0., mistWas = 0., thinWas = 0.; vec2 far = vec2(0.); int back = 0;
  for (int i = 0; i < 220; i++) {
    vec3 p = eye + dir * t; vec2 c = centre(p.z);
    vec3 a = vec3((p.xy - c) * blockNear.xy + .5, p.z * blockNear.z), b = vec3((p.xy - c) * blockWide.xy + .5, p.z * blockWide.z);
    vec2 rim2 = abs(a.xy * 2. - 1.); float near = 1. - smoothstep(.8, .97, max(max(rim2.x, rim2.y), (p.z - nearFrom.x) / (nearFrom.y - nearFrom.x)));
    vec2 rim3 = abs(b.xy * 2. - 1.); float inside = 1. - smoothstep(.8, .99, max(rim3.x, rim3.y));
    float s = 0.; vec4 kind = vec4(0.), shade = vec4(0.);
    if (near > 0.) { s += near * textureLod(deepNear, a, 0.).r; kind += near * textureLod(kindNear, a, 0.); shade += near * textureLod(shadeNear, a, 0.); }
    if (near < 1.) { s += (1. - near) * textureLod(deepWide, b, 0.).r; kind += (1. - near) * textureLod(kindWide, b, 0.); shade += (1. - near) * textureLod(shadeWide, b, 0.); }
    float fade = inside * (1. - smoothstep(wideFrom.y * .55, wideFrom.y, t));
    s = mix(-1., s, inside);
    float foot = t * pixel, level = log2(foot * 128.);
    // The light that gets here, and from where.
    vec3 from = vec3(0.); float power = 0., light = 0.;
    for (int k = 0; k < 2; k++) {
      float counts; vec4 star = starFor(p.z, k, counts); vec3 way = star.xyz - p; float r2 = dot(way, way), flux = counts * star.w / (r2 + 1.2);
      starAt[k] = star.xyz; share[k] = flux; power += flux; light += flux * shade[k]; from += way * inversesqrt(r2) * flux * (shade[k] + .02);
    }
    share /= power + 1e-5; from = normalize(from);
    float reach = .12, base = s, lit = light / (power + 1e-5), torn = smoothstep(.5, .05, lit), detail = 0., cell = mix(cells.y, cells.x, near), leftOut = log2(cell * 76.8) + .8;
    vec3 u = p;
    bool close = s > -reach;
    if (close) { u += (textureLod(bend, p * .53125, 0.).rgb - .5) * .22; detail = fine(p, u, level, leftOut, torn); s += detail; }
    float soft = mix(.02, .12, max(torn, kind.y * kind.y)) + foot, w = max(skin, foot);
    // Jumped too deep into the dust? Back to where it began.
    if (was < 0. && s > .3 * soft && h > foot * 3. && back < 3) { back++; float to = max(h * clamp(was / (was - s), .1, .9), foot * 2.); t += to - h; h = to; continue; }
    back = 0;
    float cosine = dot(from, dir), phase = .8 * towards(cosine, .5) + .2;
    float mist = glow * light * kind.x * (.25 + exp(min(base, 0.) * 2.6)) * fade, thin = 0.;
    bool gauze = (t > hung.x && t < hung.y) || (t > hung.z && t < hung.w);
    if (gauze) thin = veil(p, foot);
    if (i > 0) {
      float d = dust(was, s, soft) * dense * mix(1., .4, kind.y) * fade, gone = .5 * (thin + thinWas), full = d + gone;
      // Near a surface: does it look at the star, and is there a fold in between?
      float faces = 1., own = 1.;
      if (close && s > -4. * w) {
        float e = max(.018, foot * 2.), wide = cell * 1.1; float s3 = blockAt(p + from * wide, near);
        faces = clamp((base - s3) / wide + (detail - fine(p + from * e, u + from * e, level, leftOut, torn)) / e, 0., 1.5);
        own = 1. / (1. + 6. * smoothstep(-.02, .07, s3));
      }
      float shine = light * (edge(was, s, w) * rim * faces * own + air(was, s, .07) * aura * (.3 + kind.x)) + .5 * (mist + mistWas)
        + d * (body * light * phase * own * (.12 + .88 * faces) * mix(.45, 1.25, kind.x) + dark * power) + gone * light * phase * .22;
      if (shine > 0. || full > 0.) {
        float hold = exp(-full * h), came = left * shine * (full * h > 1e-3 ? (1. - hold) / full : h);
        sum += came; far += vec2(t, 1.) * (came + .3 * left * (1. - hold));
        left *= hold;
      }
    }
    steps += 1.;
    if (left < .004) { left = 0.; break; }
    if (t >= end) break;
    was = s; mistWas = mist; thinWas = thin;
    // Large steps where there is nothing, small ones at the surface.
    float room = -base - reach;
    h = room > 0. ? clamp(room * .6 + foot * 3., foot * 4., .2) : clamp(max(abs(s) * .6, soft * .25), max(foot * 1.5, .004), .04);
    if (gauze) h = min(h, .045); else if (t < hung.x) h = min(h, max(hung.x - t, .01)); else if (t < hung.z) h = min(h, max(hung.z - t, .01));
    h = min(h, max(end - t, 1e-4));
    t += h;
  }
  seen = vec4(sum, left, far.y > 1e-9 ? far.x / far.y : 99., steps);
}`;

// All worlds on top of each other, and how much of the stars behind them is left.
export const COMPOSE = `${HEAD}
uniform sampler2D seen, behind; uniform float backdrop, front; out vec4 o;
void main() { ivec2 at = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(seen, at, 0), b = texelFetch(behind, at, 0); s = mix(vec4(0., 1., 0., 0.), s, front); o = vec4(s.r + s.g * b.r * backdrop, s.g * b.g, 0., 1.); }`;

// The stars: points at the end of the world. The dust in front of them dims them.
export const STARS = [`${HEAD}
layout(location = 0) in vec4 star; // where, and how bright
uniform sampler2D seen, behind; uniform vec3 right, up, ahead; uniform vec2 screen; uniform float sharpness;
flat out float bright; out vec2 off; flat out float wide;
void main() {
  float d = dot(star.xyz, ahead); vec2 at = vec2(dot(star.xyz, right) / dot(right, right), dot(star.xyz, up) / dot(up, up)) / d;
  if (d < .1 || abs(at.x) > 1.02 || abs(at.y) > 1.02) { gl_Position = vec4(9., 9., 9., 1.); return; }
  vec2 uv = at * .5 + .5; float through = textureLod(seen, uv, 0.).g * textureLod(behind, uv, 0.).g;
  wide = sharpness * (1. + .5 * smoothstep(.5, 4., star.w)); float size = ceil(wide * 9.);
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2. - 1.;
  off = corner * size * .5; bright = star.w * pow(through, 1.3);
  gl_Position = bright < .002 ? vec4(9., 9., 9., 1.) : vec4(at + corner * size / screen, 0., 1.);
}`, `${HEAD}
flat in float bright; in vec2 off; flat in float wide; out vec4 o;
void main() { float r2 = dot(off, off) / (wide * wide); o = vec4(bright * (exp(-r2 * .9) + .012 * exp(-r2 * .09)), 0., 0., 0.); }`];

// The print: light to grey, like film. The noise is too weak to be seen; it only hides the steps between
// one grey and the next.
export const PRINT = `${HEAD}
uniform sampler2D whole; uniform float exposure, moment, contrast, middle; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float x = pow(max(texelFetch(whole, ivec2(gl_FragCoord.xy), 0).r * exposure, 0.), contrast), y = x / (x + middle);
  o = vec4(vec3(pow(y, 1. / 2.2) + (hash(gl_FragCoord.xy + moment) + hash(gl_FragCoord.yx + moment + 7.) - 1.) / 255.), 1.);
}`;
