// What a camera sees of the dust: a ray for every point of the picture, and the light along it.
import { HEAD, PLACE } from "./dust.js";

// Now and then a thin veil hangs across the way: a long, torn band of dust with an inside of its own, so
// that its parts move against each other when we go through. From far away nobody sees it.
export const VEIL = `
uniform vec4 veilAt[2], veilAcross[2], veilAlong[2]; uniform float veils;
const float THICK = .34;
float veil(vec3 p, float foot, float away) {
  float sum = 0.;
  for (int i = 0; i < 2; i++) {
    if (veilAcross[i].w <= 0.) continue;
    vec3 n = veilAcross[i].xyz, from = p - veilAt[i].xyz; float off = dot(from, n); if (abs(off) > THICK * 2.) continue;
    float level = log2(foot * 128.), deep = off, a = dot(from, veilAlong[i].xyz), b = dot(from, cross(n, veilAlong[i].xyz));
    vec4 slow = textureLod(bend, p * .19 + .3, 0.) - .5, quick = textureLod(bend, p * .61, 0.) - .5;
    off += slow.r * .9 + quick.r * .16; b += slow.g * .5 + quick.g * .1; a += slow.b * .8;
    // Long along the band and narrow across it, so that the noise makes streaks and never rings. (Bent more
    // than this, they would close to rings.) And each veil is cut from another piece of it.
    vec3 u = vec3(a, b, deep * .45) + fract(veilAt[i].z * vec3(.7373, .1719, .6371)) * 16.;
    float cloth = textureLod(rough, u * vec3(.17, .5, .5), max(0., level - 1.)).r * .61 + textureLod(rough, u.yzx * vec3(1.4, 1.4, .44), max(0., level + .5)).b * .16 + textureLod(rough, u.zxy * vec3(2.9, .8, 2.9), max(0., level + 1.54)).r * .18 + textureLod(rough, p * 5.3, max(0., level + 2.4)).a * .05;
    float torn = abs(b) / .85, ends = abs(a) / 3.2;
    sum += veilAcross[i].w * smoothstep(.0, .21, cloth - .42 - .16 * torn * torn - .2 * ends * ends) * exp(-off * off / (THICK * THICK) * 7.);
  }
  return sum * veils * smoothstep(4.2, 1.8, away);
}
`;

export const LOOK = `${HEAD}${PLACE}
uniform sampler3D rough, bend, placeClose, placeNear, placeWide, airClose, airNear, airWide;
uniform vec4 blockClose, blockNear, blockWide; uniform vec2 closeFrom, nearFrom, wideFrom; uniform vec3 cells;
uniform vec3 eye, right, up, ahead; uniform vec2 screen, shift; uniform float pixel, odd;
uniform vec4 cuts; // where the first layer begins and where each of the three ends, in front of the camera
uniform float folded, growing, leap, widest, inward, dim, weave, tearing, passing, thread, curtains, plain, uneven, nearer, brushed, finest, wisps, hollow, still, haze, catching, dense, rim, skin, body, glow, aura, dark, fibres, grain, relief, stride, reach, inner, enough, longest; uniform vec4 sizes, folds;
layout(location = 0) out vec4 layer0; layout(location = 1) out vec4 layer1; layout(location = 2) out vec4 layer2; // light, what is left of the light from behind, distance, how much veil was in the way
${VEIL}
vec3 starAt[2]; // for the fibres: where the stars are, and how much each counts
vec2 share;
float calm; // far away the finest things are quiet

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
    float turn = -log2(max(r, .3)); vec3 way = d / r;
    fibre += share[k] * min(r, 1.5) * ((textureLod(rough, way * 3.3 + u * .22, level + 2.1 + turn).r - .5) + (textureLod(rough, way * 10.7 + u.yzx * .6, level + 3.7 + turn).r - .5) * brushed * calm);
  }
  float main = sum * much + fibre * fibres * (1. + 2.4 * torn) * calm;
  // What only shows from close by.
  if (level < -.9) main += (textureLod(rough, u.yxz * 15.7 + .37, level + 3.97).a - .5) * finest * much * loosely * smoothstep(-.9, -2.2, level);
  if (relieved) return vec2(main);
  return vec2(main + much * ((textureLod(rough, u.zxy * 6.4, level + 2.68).a - .5) * grain * loosely - dot(textureLod(rough, u * .6, left) - .5, sizes)), main);
}
// What the blocks say about a place: the finest one that has it, and at its rim more and more the next one.
// The two numbers say how much the close one and the near one count.
vec2 blocksAt(vec3 p) {
  vec2 o = p.xy - centre(p.z), a = abs(o * blockClose.xy * 2.), b = abs(o * blockNear.xy * 2.);
  return 1. - smoothstep(vec2(.8), vec2(.97), vec2(max(max(a.x, a.y), (p.z - closeFrom.x) / (closeFrom.y - closeFrom.x)), max(max(b.x, b.y), (p.z - nearFrom.x) / (nearFrom.y - nearFrom.x))));
}
vec4 placeAt(vec3 p, vec2 finer) {
  vec4 s = vec4(0.);
  if (finer.x > 0.) s += finer.x * textureLod(placeClose, inBlock(p, blockClose), 0.);
  if (finer.x < 1.) {
    if (finer.y > 0.) s += (1. - finer.x) * finer.y * textureLod(placeNear, inBlock(p, blockNear), 0.);
    if (finer.y < 1.) s += (1. - finer.x) * (1. - finer.y) * textureLod(placeWide, inBlock(p, blockWide), 0.);
  }
  return s;
}
// The corona and the sky there, in the same way.
vec2 airAt(vec3 p, vec2 finer) {
  vec2 s = vec2(0.);
  if (finer.x > 0.) s += finer.x * textureLod(airClose, inBlock(p, blockClose), 0.).rg;
  if (finer.x < 1.) {
    if (finer.y > 0.) s += (1. - finer.x) * finer.y * textureLod(airNear, inBlock(p, blockNear), 0.).rg;
    if (finer.y < 1.) s += (1. - finer.x) * (1. - finer.y) * textureLod(airWide, inBlock(p, blockWide), 0.).rg;
  }
  return s;
}
// The mean of two numbers when all in between falls by the same share again and again, like the glow at an edge.
float falling(float a, float b) { a += 1e-6; b += 1e-6; float d = log(a / b); return abs(d) < .02 ? .5 * (a + b) : (a - b) / d; }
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
  // Only every second point, like the black fields of a chessboard. The others follow from them (STORE).
  vec2 point = vec2(floor(gl_FragCoord.x) * 2. + mod(floor(gl_FragCoord.y) + odd, 2.) + .5, gl_FragCoord.y) + shift, at = point / screen * 2. - 1.;
  vec3 dir = normalize(ahead + right * at.x + up * at.y);
  float along = 1. / dot(dir, ahead), t = cuts.x * along, end = cuts.y * along, last = cuts.w * along; int which = 0; vec4 done[3]; done[0] = done[1] = done[2] = vec4(0., 1., 0., 0.);
  // At the dust, no two rays next to each other take the same steps, or their steps would show as lines.
  // (Counted in rays: at every second point this pattern would hardly change along a row.)
  float stagger = 1. + uneven * (fract(52.9829189 * fract(dot(vec2(floor(point.x * .5), point.y), vec2(.06711056, .00583715)))) - .5);
  // Where the ray is inside a veil: there the steps are small.
  vec4 hung = vec4(1e3);
  for (int i = 0; i < 2; i++) if (veilAcross[i].w > 0. && veilAt[i].z - eye.z < 4.6) { float d = dot(dir, veilAcross[i].xyz), m = dot(veilAt[i].xyz - eye, veilAcross[i].xyz); vec2 w = vec2(m - THICK * 2., m + THICK * 2.) / (abs(d) < .05 ? .05 : d); if (i == 0) hung.xy = vec2(min(w.x, w.y), max(w.x, w.y)); else hung.zw = vec2(min(w.x, w.y), max(w.x, w.y)); }
  float left = 1., sum = 0., was = -1., h = 0., veiled = 0., sloped = 1., mistWas = 0., thinWas = 0., gasWas = 0., lightWas = 0., baseWas = -1., corona = 0., coronaWas = 0., streaks = 0., streaksWas = 0.; vec2 lag = vec2(0., 1e-4), far = vec2(0.); int back = 0; bool fresh = true, finished = false;
  for (int i = 0; i < 420; i++) {
    vec3 p = eye + dir * t; vec2 finer = blocksAt(p), side = abs((p.xy - centre(p.z)) * blockWide.xy * 2.);
    vec4 place = placeAt(p, finer);
    // The world ends at the sides, but never with a straight border.
    float s = place.x, gas = place.w, inside = 1. - smoothstep(.74, .97, max(side.x, side.y) + (gas - .5) * .3), loose = smoothstep(.42, .8, gas);
    float fade = inside * (1. - smoothstep(wideFrom.y * .55, wideFrom.y, t));
    s = mix(-1., s, inside);
    // Nothing finer than a point of the picture, nor than the last step can catch.
    float foot = t * pixel, level = log2(max(foot, h * catching) * 128.); calm = mix(.4, 1., smoothstep(9., 3.5, t));
    // The light that gets here, and from where.
    vec3 from = vec3(0.); float power = 0., light = 0.;
    for (int k = 0; k < 2; k++) {
      float counts; vec4 star = starFor(p.z, k, counts); vec3 way = star.xyz - p; float r2 = dot(way, way), flux = counts * star.w / (r2 + NEAREST);
      starAt[k] = star.xyz; share[k] = flux; power += flux; light += flux * place[k + 1]; from += way * inversesqrt(r2) * flux * (place[k + 1] + .02);
    }
    share /= power + 1e-5; from = normalize(from);
    float base = s, lit = light / (power + 1e-5), torn = smoothstep(.5, .05, lit), vary = 1., cell = mix(mix(cells.z, cells.y, finer.y), cells.x, finer.x), leftOut = log2(cell * 76.8) + .8;
    vec3 u = p; vec2 detail = vec2(0.);
    float closer = clamp(t * nearer, .16, 1.), soft = mix(.022, .3, max(torn * tearing, loose * loose)) * closer + foot, w = max(skin * clamp(t * .3, .3, 1.), foot), deepest = inner + soft;
    bool close = s > -reach && s < deepest;
    if (close) { vec4 v = textureLod(bend, p * .53125, 0.) - .5; u += v.rgb * .22; vary = max(.3 + 1.1 * smoothstep(-.16, .2, v.a), .95 * smoothstep(4.2, 1.5, t)); detail = fine(p, u, level, leftOut, max(torn, loose), vary, soft, false) * (1. - smoothstep(deepest * .4, deepest, s)); s += detail.x; }
    // How fast the dust comes closer (or goes away).
    float slope = fresh ? 1. : (base - baseWas) / h, rise = fresh ? 1. : max(max(slope, (s - was) / h), .01), steepest = 1.5 * max(abs(slope), abs(sloped));
    // Jumped too deep into the dust? Back to where it began.
    if (!fresh && was < 0. && s > .3 * soft && h > foot * 3. && back < 3) { back++; float to = max(h * clamp(was / (was - s), .1, .5), foot * 2.); t += to - h; h = to; continue; }
    // Could it have been closer still in between, as far as such slopes allow? Then look there too, or we
    // miss what is thin.
    if (!fresh && .5 * (base + baseWas + steepest * h) > max(-reach, max(base, baseWas) + .03) && h > foot * 4. && back < 3) { back++; h *= .5; t -= h; continue; }
    back = 0; baseWas = base; sloped = slope;
    // How steeply we go into the dust, over about one cell: 0 where we only touch it. That is the outline.
    // (Worked out exactly for a depth that grows evenly between two samples, or it would depend on where the steps fall.)
    float steep = 1.;
    if (fresh) lag = vec2(0., 1e-4);
    else { float over = cell * 1.2, kept = exp(-h / over); lag = lag * kept + vec2(slope, 1.) * over * (1. - kept); steep = lag.x / lag.y; }
    float cosine = dot(from, dir), phase = .8 * towards(cosine, .5) + .2;
    float cloudy = smoothstep(still, .95, gas), mist = (glow * light * cloudy * cloudy * 3. * (.3 + exp(min(base, 0.) * 2.6)) + haze * light * light * (.35 + gas) * smoothstep(0., 6., t)) * fade, thin = 0.;
    bool gauze = (t > hung.x - .001 && t < hung.y) || (t > hung.z - .001 && t < hung.w); // a step may end a hair before it
    if (gauze) thin = veil(p, foot, t);
    corona = streaks = 0.;
    if (!fresh) {
      float d = dust(was, s, soft) * dense * inversesqrt(closer) * mix(1., .45, loose) * fade, gone = .5 * (thin + thinWas), full = d + gone;
      // Near a surface: does it look at the star, and is there a fold in between?
      // Where the star does not get to, there is still the light of the sky, more for ridges than for hollows.
      vec2 aired = base > -1.1 && left > .02 ? airAt(p, finer) : vec2(0.);
      float faces = 1., own = 1., around = clamp(1. + mix(detail.x, detail.y, .35) * hollow, .12, 2.8) * aired.y * aired.y * 2.6, wide = cell * 1.1, s3 = 0., large = 0., outline = mix(plain, 1.2, smoothstep(.85, .1, abs(steep)));
      // What we see of the dust is where the ray gets into it, however deep the step went.
      float entry = s > was ? (was < .01 ? clamp((.01 - was) / (s - was), 0., 1.) : .35) : 1., arrives = mix(lightWas, light, entry);
      bool bright = arrives * left > dim;
      if (bright && s > -.2) { s3 = placeAt(p + from * wide, finer).x; large = (base - s3) / wide; own = 1. / (1. + 6. * smoothstep(-.02, .07, s3)); faces = clamp(.12 + large, 0., 1.6) * smoothstep(-.75, .15, large); }
      // Gas streams away from the edges that the star shines on, in fine rays. They are only seen from the
      // side: along them there is nothing but an even glow.
      if (base > -1.1 && s < .02 && left > .02) {
        // Where both stars count, the rays of both: with only the stronger one there would be a straight border.
        float rays = 0., both = 1e-4;
        if (aired.x > 1e-4) for (int k = 0; k < 2; k++) {
          float counts = smoothstep(.2, .5, share[k]); if (counts <= 0.) continue;
          vec3 d = p - starAt[k]; float r = length(d), sight = dot(d, dir) / r; both += counts;
          rays += counts * (.25 + 1.5 * mix(.4, 1., smoothstep(.05, .4, 1. - sight * sight)) * smoothstep(.32, .75, textureLod(rough, d / r * 3.1 + u * .1, max(0., log2(3.1 / max(r, .3) * max(foot, h * .8) * 128.))).r));
        }
        corona = aired.x; streaks = rays / both * mix(1., smoothstep(.75, .1, steep), passing) * fade;
      }
      if (close && s > -4. * w && bright) {
        float e = clamp(foot * 6., .006, .018), small = (detail.y - fine(p + from * e, u + from * e, level, leftOut, max(torn, loose), vary, soft, true).y) / e;
        // A small fold can't shine where the whole slope looks away from the star.
        faces = clamp(.12 + large + small * relief, 0., 1.6) * smoothstep(-.75, .15, large);
        // A bright edge needs dust behind it. A thin sheet has none, and is only a wisp.
        outline *= mix(thread, 1., smoothstep(-.12, .14, placeAt(p - from * .3, finer).x));
        // Nor is it that bright where it is only a fold and the same dust goes on right behind it.
        outline *= mix(folded, 1., smoothstep(-.01, -.11, placeAt(p + dir * .32, finer).x));
      }
      // Thin gas also gathers in sheets, never whole ones. Where we look along one, it is a bright thread.
      float half1 = h > .1 ? placeAt(p - dir * h * .5, finer).w : gas;
      float torn2 = sin(p.x * 1.1 + 1.7 * sin(p.z * .6 + p.y * .8)) * sin(p.y * 1.3 + 1.9 * sin(p.x * .7 - p.z * .5)) + .4 * sin(p.z * 1.7 + p.x);
      float sheet = curtains * .12 * (h > .1 ? .5 * (edge(gasWas - .56, half1 - .56, .06) + edge(half1 - .56, gas - .56, .06)) : edge(gasWas - .56, gas - .56, .06)) * smoothstep(-.35, .9, torn2) * smoothstep(1., 5., t) * fade;
      float shine = arrives * edge(was, s, w) * rim * outline * faces * own * fade + light * sheet + falling(coronaWas, corona) * .5 * (streaks + streaksWas) * aura + .5 * (mist + mistWas)
        + d * (body * arrives * phase * own * (.12 * around + .88 * faces) * mix(.45, 1.25, gas) + dark * power * around) + gone * light * phase * .21 * exp(-gone * .35);
      if (shine > 0. || full > 0.) {
        float hold = exp(-full * h), came = left * shine * (full * h > 1e-3 ? (1. - hold) / full : h);
        sum += came; far += vec2(t, 1.) * (came + .3 * left * (1. - hold));
        left *= hold; veiled += gone * h;
      }
    }
    was = s; mistWas = mist; thinWas = thin; gasWas = gas; lightWas = light; coronaWas = corona; streaksWas = streaks; fresh = false;
    // The end of a layer, or nothing left to see behind this: on to the next one.
    if (left < enough || t >= end - 1e-4) {
      done[which] = vec4(sum, left < enough ? 0. : left, far.y > 1e-9 ? far.x / far.y / along : 0., veiled);
      which++; if (which > 2 || end >= last - 1e-3) { finished = true; break; }
      bool jump = t < end - 1e-4; float to = end; end = cuts[which + 1] * along; left = 1.; sum = 0.; far = vec2(0.);
      if (jump) { t = to; fresh = true; continue; }
    }
    // Large steps where there is nothing, small ones at the surface, and smaller ones right in front of us.
    float room = -base - reach, near = min(t * .7, 1.);
    h = room > 0. ? clamp(room * min(stride, .85 / rise) + foot * 3., foot * 4., clamp(t * longest, leap * near, .8)) : clamp(abs(s) * (s > 0. ? .65 : min(.65, .8 / rise)), max(foot * (s > 0. ? inward : 1.5), (.004 + soft * .035) * near), widest * near) * (1. + max(float(i) - growing, 0.) * .015);
    if (gauze) h = min(h, clamp(t * weave, .045, .16)); else if (t < hung.x) h = min(h, max(hung.x - t, .01)); else if (t < hung.z) h = min(h, max(hung.z - t, .01));
    h = min(room > 0. ? h : h * stagger, max(end - t, 1e-4));
    t += h;
  }
  if (which < 3 && !finished) done[which] = vec4(sum, left, far.y > 1e-9 ? far.x / far.y / along : 0., veiled); // out of steps: what we have is what counts
  layer0 = done[0]; layer1 = done[1]; layer2 = done[2];
}`;
