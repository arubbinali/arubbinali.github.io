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
uniform sampler3D rough, bend, placeNear, placeWide;
uniform vec4 blockNear, blockWide; uniform vec2 nearFrom, wideFrom, cells;
uniform vec3 eye, right, up, ahead; uniform vec2 screen, shift; uniform float pixel;
uniform vec4 cuts; // where the first layer begins and where each of the three ends, in front of the camera
uniform float finest, wisps, hollow, still, catching, dense, rim, skin, body, glow, aura, dark, fibres, grain, relief, stride, reach, inner, enough, longest; uniform vec4 sizes, folds;
layout(location = 0) out vec4 layer0; layout(location = 1) out vec4 layer1; layout(location = 2) out vec4 layer2; // light, what is left of the light from behind, distance
${VEIL}
vec3 starAt[2]; // for the fibres: where the stars are, and how much each counts
vec2 share;

// Everything finer than the blocks of numbers: what they had to leave out, fibres that point away from
// the star, folds, and grain. x is all of it, y only what matters for the relief. If only that is asked
// for, the rest is not worked out.
vec2 fine(vec3 p, vec3 u, float level, float left, float torn, float much, float soft, bool relieved) {
  float loosely = 1. + max(soft - .03, 0.) * wisps; // the deeper one can see into the dust, the larger its folds have to be
  float sum = dot(textureLod(rough, u * .6, max(0., level - .74)) - .5, sizes) + dot(textureLod(rough, u.yzx * 2.6875, level + 1.43) - .5, folds) * loosely;
  float fibre = 0.;
  for (int k = 0; k < 2; k++) {
    if (share[k] < .08) continue;
    vec3 d = p - starAt[k]; float r = length(d);
    fibre += share[k] * (textureLod(rough, d / r * 3.3 + u * .22, level + .4 + log2(3.3 / max(r, .3))).g - .5) * min(r, 1.5);
  }
  float main = sum * much + fibre * fibres * (1. + 2.4 * torn);
  // What only shows from close by.
  if (level < -.9) main += (textureLod(rough, u.yxz * 15.7 + .37, level + 3.97).a - .5) * finest * much * loosely * smoothstep(-.9, -2.2, level);
  if (relieved) return vec2(main);
  return vec2(main + much * ((textureLod(rough, u.zxy * 6.4, level + 2.68).a - .5) * grain * loosely - dot(textureLod(rough, u * .6, left) - .5, sizes)), main);
}
float blockAt(vec3 p, float near) {
  vec2 c = centre(p.z); float s = 0.;
  if (near > 0.) s += near * textureLod(placeNear, vec3((p.xy - c) * blockNear.xy + .5, p.z * blockNear.z), 0.).r;
  if (near < 1.) s += (1. - near) * textureLod(placeWide, vec3((p.xy - c) * blockWide.xy + .5, p.z * blockWide.z), 0.).r;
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
  float along = 1. / dot(dir, ahead), t = cuts.x * along, end = cuts.y * along, last = cuts.w * along; int which = 0; vec4 done[3]; done[0] = done[1] = done[2] = vec4(0., 1., 0., 0.);
  // Where the ray is inside a veil: there the steps are small.
  vec4 hung = vec4(1e3);
  for (int i = 0; i < 2; i++) if (veilAcross[i].w > 0.) { float d = dot(dir, veilAcross[i].xyz), m = dot(veilAt[i].xyz - eye, veilAcross[i].xyz); vec2 w = vec2(m - THICK * 2., m + THICK * 2.) / (abs(d) < .05 ? .05 : d); if (i == 0) hung.xy = vec2(min(w.x, w.y), max(w.x, w.y)); else hung.zw = vec2(min(w.x, w.y), max(w.x, w.y)); }
  float left = 1., sum = 0., was = -1., h = 0., steps = 0., mistWas = 0., thinWas = 0.; vec2 far = vec2(0.); int back = 0; bool fresh = true, finished = false;
  for (int i = 0; i < 260; i++) {
    vec3 p = eye + dir * t; vec2 c = centre(p.z);
    vec3 a = vec3((p.xy - c) * blockNear.xy + .5, p.z * blockNear.z), b = vec3((p.xy - c) * blockWide.xy + .5, p.z * blockWide.z);
    vec2 rim2 = abs(a.xy * 2. - 1.); float near = 1. - smoothstep(.8, .97, max(max(rim2.x, rim2.y), (p.z - nearFrom.x) / (nearFrom.y - nearFrom.x)));
    vec2 rim3 = abs(b.xy * 2. - 1.); float inside = 1. - smoothstep(.8, .99, max(rim3.x, rim3.y));
    vec4 place = vec4(0.);
    if (near > 0.) place += near * textureLod(placeNear, a, 0.);
    if (near < 1.) place += (1. - near) * textureLod(placeWide, b, 0.);
    float s = place.x, gas = place.w, loose = smoothstep(.42, .8, gas);
    float fade = inside * (1. - smoothstep(wideFrom.y * .55, wideFrom.y, t));
    s = mix(-1., s, inside);
    // Nothing finer than a point of the picture, nor than the last step can catch.
    float foot = t * pixel, level = log2(max(foot, h * catching) * 128.);
    // The light that gets here, and from where.
    vec3 from = vec3(0.); float power = 0., light = 0.;
    for (int k = 0; k < 2; k++) {
      float counts; vec4 star = starFor(p.z, k, counts); vec3 way = star.xyz - p; float r2 = dot(way, way), flux = counts * star.w / (r2 + NEAREST);
      starAt[k] = star.xyz; share[k] = flux; power += flux; light += flux * place[k + 1]; from += way * inversesqrt(r2) * flux * (place[k + 1] + .02);
    }
    share /= power + 1e-5; from = normalize(from);
    float base = s, lit = light / (power + 1e-5), torn = smoothstep(.5, .05, lit), vary = 1., cell = mix(cells.y, cells.x, near), leftOut = log2(cell * 76.8) + .8;
    vec3 u = p; vec2 detail = vec2(0.);
    float closer = clamp(t * .36, .22, 1.), soft = mix(.022, .3 * closer, max(torn * .6, loose * loose)) + foot, w = max(skin * clamp(t * .3, .3, 1.), foot), deepest = inner + soft;
    bool close = s > -reach && s < deepest;
    if (close) { vec4 v = textureLod(bend, p * .53125, 0.) - .5; u += v.rgb * .22; vary = max(.3 + 1.1 * smoothstep(-.16, .2, v.a), .95 * smoothstep(4.2, 1.5, t)); detail = fine(p, u, level, leftOut, max(torn, loose), vary, soft, false) * (1. - smoothstep(deepest * .4, deepest, s)); s += detail.x; }
    // Jumped too deep into the dust? Back to where it began.
    if (!fresh && was < 0. && s > .3 * soft && h > foot * 3. && back < 3) { back++; float to = max(h * clamp(was / (was - s), .1, .9), foot * 2.); t += to - h; h = to; continue; }
    back = 0;
    float cosine = dot(from, dir), phase = .8 * towards(cosine, .5) + .2;
    float cloudy = smoothstep(still, .95, gas), mist = glow * light * cloudy * cloudy * 3. * (.3 + exp(min(base, 0.) * 2.6)) * fade, thin = 0.;
    bool gauze = (t > hung.x && t < hung.y) || (t > hung.z && t < hung.w);
    if (gauze) thin = veil(p, foot);
    if (!fresh) {
      float d = dust(was, s, soft) * dense * mix(1., .45, loose) * fade, gone = .5 * (thin + thinWas), full = d + gone;
      // Near a surface: does it look at the star, and is there a fold in between?
      // Where the star does not get to, ridges still get more light from all around than hollows.
      float faces = 1., own = 1., around = clamp(1. + detail.y * hollow, .12, 2.8);
      if (close && s > -4. * w && light * left > 1e-3) {
        float e = clamp(foot * 6., .006, .018), wide = cell * 1.1, s3 = blockAt(p + from * wide, near);
        float large = (base - s3) / wide, small = (detail.y - fine(p + from * e, u + from * e, level, leftOut, max(torn, loose), vary, soft, true).y) / e;
        faces = clamp(.12 + large + small * relief, 0., 1.6);
        own = 1. / (1. + 6. * smoothstep(-.02, .07, s3));
      }
      float shine = light * (edge(was, s, w) * rim * faces * own + air(was, s, .06) * aura * (.15 + 1.4 * gas * gas)) + .5 * (mist + mistWas)
        + d * (body * light * phase * own * (.12 * around + .88 * faces) * mix(.45, 1.25, gas) + dark * power * around) + gone * light * phase * .22;
      if (shine > 0. || full > 0.) {
        float hold = exp(-full * h), came = left * shine * (full * h > 1e-3 ? (1. - hold) / full : h);
        sum += came; far += vec2(t, 1.) * (came + .3 * left * (1. - hold));
        left *= hold;
      }
    }
    steps += 1.;
    was = s; mistWas = mist; thinWas = thin; fresh = false;
    // The end of a layer, or nothing left to see behind this: on to the next one.
    if (left < enough || t >= end - 1e-4) {
      done[which] = vec4(sum, left < enough ? 0. : left, far.y > 1e-9 ? far.x / far.y / along : 0., steps);
      which++; if (which > 2 || end >= last - 1e-3) { finished = true; break; }
      bool jump = t < end - 1e-4; float to = end; end = cuts[which + 1] * along; left = 1.; sum = 0.; far = vec2(0.);
      if (jump) { t = to; fresh = true; continue; }
    }
    // Large steps where there is nothing, small ones at the surface.
    float room = -base - reach;
    h = room > 0. ? clamp(room * stride + foot * 3., foot * 4., clamp(t * longest, .12, .8)) : clamp(abs(s) * .65, max(foot * 1.5, .004 + soft * .035), .04) * (1. + float(i) * .006);
    if (gauze) h = min(h, .045); else if (t < hung.x) h = min(h, max(hung.x - t, .01)); else if (t < hung.z) h = min(h, max(hung.z - t, .01));
    h = min(h, max(end - t, 1e-4));
    t += h;
  }
  if (which < 3 && !finished) done[which] = vec4(sum, left, far.y > 1e-9 ? far.x / far.y / along : 0., steps); // out of steps: what we have is what counts
  layer0 = done[0]; layer1 = done[1]; layer2 = done[2];
}`;
