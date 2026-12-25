// The galaxy. Its map is drawn once, seen from above: where the light is and where the
// dust is. The stars are then placed by it, and the glow between them is traced through it.
import {
  Fn, If, Loop, abs, atan, clamp, cos, dot, exp, exp2, float, floor, fract, int, ivec2, length, log, log2, max, min, mix, normalize, pow, screenUV, select,
  sin, smoothstep, sqrt, texture, uint, uv, uvec2, vec2, vec3, vec4,
} from "three/tsl";
import { bake, fbm, foldSky, pcg2, ridged } from "./noise.js";
import { squeeze } from "./post.js";

export const REACH = 40; // the map covers −REACH … REACH
const TAU = Math.PI * 2;
export const WINDING = 1 / Math.tan(0.29); // how tightly the arms are wound

// Angle of an arm at radius r. The arms trail behind the rotation, like the first whirl
// of dust did. The same formula places the site's own stars.
export const armAngle = (r) => -Math.log(Math.max(r, 0.5) / 4) * WINDING;

// How far around from the nearest arm's sharp inner edge, 0 … 1. `arms` is how many there are.
const pastEdge = (phase, arms, shift) => fract(phase.mul(arms / TAU).add(shift));

// r: light, g: dust, b: young bright knots, a: how the dust rises toward the light.
export function bakeGalaxy(size) {
  const fragment = Fn(() => {
    const p = uv().toVar();
    const q0 = p.sub(0.5).mul(REACH * 2).toVar();
    // Nothing in a real galaxy is drawn with a compass.
    const warp = vec2(fbm(p, [5, 5], 4, 0.55, 611), fbm(p, [5, 5], 4, 0.55, 641)).toVar();
    const q = q0.add(warp.mul(length(q0).mul(0.13).add(0.3))).toVar();
    const r = max(length(q), 0.05).toVar();
    const lnr = log(max(r, 0.5).div(4)).toVar();
    const turn = atan(q.y, q.x).toVar();
    const phase = turn.add(lnr.mul(WINDING)).toVar();
    const wound = vec2(phase.div(TAU), lnr.mul(0.4)).toVar(); // follows the arms
    const loose = vec2(turn.add(lnr.mul(1.1)).div(TAU), lnr.mul(0.4)).toVar(); // nearly square cells, bigger farther out
    const big = fbm(wound, [5, 4], 4, 0.56, 401).toVar();
    const cloud = fbm(loose.add(warp.mul(0.02)), [17, 7], 7, 0.7, 431).toVar();
    const cloud2 = fbm(loose.add(vec2(cloud.mul(0.02), cloud.mul(0.013))), [31, 13], 6, 0.74, 451).toVar();

    // Two great arms, sharp on the inside and trailing off behind, and two torn ones between.
    const sway = big.mul(0.2).add(cloud.mul(0.11)).toVar();
    const s1 = pastEdge(phase, 2, sway).toVar(), s2 = pastEdge(phase, 2, sway.mul(1.8).add(0.44)).toVar();
    const crest = (s, soft) => smoothstep(0, 0.09, s).mul(exp(s.mul(-soft))).add(smoothstep(0.86, 1, s).mul(0.16));
    const strength = big.mul(1.9).add(1).clamp(0.18, 1.7).toVar(); // along the arm it comes and goes
    const great = crest(s1, 4.4).mul(strength);
    const lesser = crest(s2, 6).mul(float(1.65).sub(strength).max(0.05)).mul(smoothstep(6, 13, r)).mul(0.7);
    const arms = great.add(lesser).toVar();
    const inArms = smoothstep(2.2, 5, r).toVar();

    // Clouds of stars: clumps on clumps.
    const clumps = exp(cloud.mul(3.9).add(cloud2.mul(4.2))).mul(0.56).toVar();
    const fade = smoothstep(REACH - 1, REACH * 0.5, r.add(big.mul(16)).add(cloud.mul(10))).toVar();
    const disc = exp(r.div(-9.5)).mul(fade).toVar();
    const lit = disc.mul(mix(float(0.62), arms.mul(3.9).mul(clumps).add(clumps.mul(0.1).add(0.05)), inArms)).toVar();

    // Dust: a lane along the inside of each arm that frays into threads, feathers sweeping
    // back off it, and thin smoke everywhere.
    const nearEdge = (s, wide) => { const d = min(s, float(1).sub(s)); return exp(d.div(wide).pow(2).negate()); };
    const frayed = ridged(loose.add(vec2(cloud.mul(0.05), cloud2.mul(0.022))), [19, 9], 6, 0.66, 491).toVar();
    const threads = ridged(wound.add(vec2(cloud.mul(0.05), cloud2.mul(0.03))), [9, 15], 5, 0.64, 499).toVar();
    const wide = cloud2.mul(0.1).add(0.042).clamp(0.014, 0.1);
    const lane = nearEdge(s1.add(cloud2.mul(0.05)).fract(), wide).mul(strength.mul(0.7).add(0.3)).mul(frayed.mul(1.5).add(0.45))
      .add(nearEdge(s2.add(cloud2.mul(0.08)).fract(), wide.mul(0.8)).mul(frayed.mul(1.7)).mul(smoothstep(8, 14, r)).mul(0.75)).toVar();
    const behind = smoothstep(0.55, 0, s1).add(smoothstep(0.42, 0, s2).mul(0.5)).toVar();
    const feather = pow(max(frayed.mul(0.6).add(threads.mul(0.55)), 0), 2.1).mul(behind).mul(2.2);
    const smoke = pow(frayed, 1.9).mul(cloud.mul(1.6).add(0.42).max(0)).mul(1.5);
    const dust = lane.mul(1.2).add(feather).add(smoke).mul(smoothstep(1.2, 4.2, r)).mul(smoothstep(REACH * 0.86, REACH * 0.28, r)).toVar();

    // Star nurseries, like beads on a string just behind the dust. They are the same size
    // everywhere, near the middle and far out.
    const even = p.add(warp.mul(0.012)).toVar();
    const beads = smoothstep(0.1, 0.42, fbm(even, [230, 230], 3, 0.6, 521)).mul(smoothstep(-0.1, 0.14, cloud2)).mul(0.75)
      .add(smoothstep(0.2, 0.46, fbm(even, [520, 520], 2, 0.6, 547)).mul(smoothstep(-0.16, 0.1, cloud2)));
    const string = exp(s1.sub(0.13).div(0.13).pow(2).negate()).add(exp(s2.sub(0.13).div(0.1).pow(2).negate()).mul(0.7)).mul(inArms);
    const knots = beads.mul(string).mul(exp(r.div(-22))).mul(fade).mul(2.4);
    return vec4(clamp(sqrt(max(lit, 0).mul(0.62)), 0, 1), clamp(dust.mul(0.55), 0, 1), clamp(sqrt(max(knots, 0)), 0, 1), clamp(frayed.sub(0.2).mul(0.95), 0, 1));
  })();
  return bake(size, size, fragment);
}

// The light between the stars, traced along straight rays: half of it lies in front of the
// dust and half behind, which is what makes the lanes sink into the disc.
export function traceGalaxy({ map, rough, sky, u, steps = 3 }) {
  const maps = texture(map), skyMap = texture(sky), roughMap = texture(rough);
  return Fn(() => {
    const ndc = vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2))).sub(u.shift);
    const dir = normalize(u.ahead.add(u.right.mul(ndc.x)).add(u.up.mul(ndc.y))).toVar();
    const light = float(0).toVar(), clear = float(1).toVar();
    If(u.galaxy.greaterThan(0.001), () => {
      const slope = select(dir.z.lessThan(0), min(dir.z, -0.03), max(dir.z, 0.03)).toVar();
      const upper = select(u.eye.z.greaterThan(0), float(1), float(-1)).toVar(); // the side we are on
      const c = cos(u.turn), s = sin(u.turn);
      const steep = min(float(1).div(abs(slope)), 5).toVar();
      // Where the ray is at height z, in the galaxy's own frame.
      const at = (z) => {
        const t = z.sub(u.eye.z).div(slope).toVar();
        const w = u.eye.add(dir.mul(t)).toVar();
        return { t, q: vec2(w.x.mul(c).add(w.y.mul(s)), w.y.mul(c).sub(w.x.mul(s))).toVar() };
      };
      const middle = at(float(0)), below = middle.t.greaterThan(0); // the horizon: above it a ray never meets the plane
      const r = length(middle.q).toVar();
      const texel = middle.t.max(0).mul(u.trace).mul(maps.size(0).x.toFloat().div(REACH * 2)).toVar();
      const look = (q) => maps.sample(q.div(REACH * 2).add(0.5)).level(log(max(texel.mul(sqrt(steep)), 1)).div(Math.LN2)).toVar();
      const near = smoothstep(2.7, 0.7, texel).toVar(), close = smoothstep(1.4, 0.35, texel); // 1 when the camera is close
      const front = float(0).toVar(), back = float(0).toVar(), veil = float(0).toVar();
      const thick = r.mul(0.004).add(0.1).toVar();
      Loop({ start: int(0), end: int(steps), type: "int", condition: "<" }, ({ i }) => {
        const h = float(i).add(0.5).div(steps).toVar();
        const z = log(float(1).sub(h.mul(0.94))).negate().mul(thick).mul(upper).toVar(); // equal shares of the stars
        const a = look(at(z).q), b = look(at(z.negate()).q), d = look(at(z.mul(0.35)).q);
        front.addAssign(a.x.mul(a.x).add(a.z.mul(a.z).mul(1.6).mul(near.oneMinus())));
        back.addAssign(b.x.mul(b.x).add(b.z.mul(b.z).mul(0.8).mul(near.oneMinus())));
        // Thicker clouds reach higher, so they stand in front of the thin ones.
        veil.addAssign(d.y.mul(smoothstep(h.mul(0.8).sub(0.25), h.mul(0.8).add(0.2), d.w)).add(d.y.mul(0.35)));
      });
      const share = float(1).div(steps);
      veil.mulAssign(select(below, smoothstep(REACH, REACH * 0.8, r).mul(share), 0)); // the map repeats beyond its edge

      // Up close the map runs out of detail. Then come clouds and threads of dust that are too
      // fine for it, and stars that were too faint to be seen from farther away.
      const lumps = float(1).toVar();
      If(near.greaterThan(0.002).and(below), () => {
        const lnr = log(max(r, 0.5).div(4)).toVar();
        const patch = vec2(atan(middle.q.y, middle.q.x).add(lnr.mul(1.1)), lnr).div(TAU).toVar(); // nearly square cells
        const drift = roughMap.sample(patch.mul(9)).level(0).toVar();
        const cloud = roughMap.sample(patch.mul(31).add(drift.xy.sub(0.5).mul(0.5))).level(0).toVar();
        const wisp = roughMap.sample(patch.mul(108).add(cloud.zw.sub(0.5).mul(0.55))).level(0).toVar();
        wisp.assign(mix(vec4(0.5), wisp, close)); // too fine to be seen from farther away
        // The dust lies in patches of threads, with clear starlight between them.
        const crease = (x, sharp) => pow(max(float(1).sub(abs(x.sub(0.5)).mul(sharp)), 0), 2);
        const dusty = smoothstep(0.3, 0.72, drift.w.mul(0.7).add(cloud.w.mul(0.3))).toVar();
        const threads = crease(drift.z, 5.5).mul(0.8).add(crease(cloud.x, 4.6)).add(crease(wisp.x, 4).mul(0.42).mul(dusty));
        veil.mulAssign(mix(float(1), threads.mul(dusty.mul(1.9).add(0.25)).add(0.38), near));
        // The bright knots lie in the plane. Seen from the side their layers would come apart.
        const knots = look(middle.q).z;
        front.addAssign(knots.mul(knots).mul(2.2 * steps).mul(near));

        // Every star has a square of the plane to itself, and three sizes of squares take
        // turns, so that there are as many of them from any distance.
        const footprint = middle.t.max(0).mul(u.trace).toVar(); // of a pixel
        const level = log2(float(0.16).div(footprint).mul(sqrt(abs(slope)))).toVar(), whole = floor(level).toVar(), part = level.sub(whole).toVar();
        const away = normalize(vec2(dir.x.mul(c).add(dir.y.mul(s)), dir.y.mul(c).sub(dir.x.mul(s)))).toVar();
        const faint = float(0).toVar();
        for (const [k, weight] of [[-1, part.oneMinus()], [0, float(1)], [1, part]]) {
          const many = exp2(whole.add(k)).toVar(), place = middle.q.mul(many).toVar();
          const dice = pcg2(uvec2(ivec2(floor(place)).add(ivec2(65536)))).toVar();
          const spot = vec2(dice.bitAnd(uvec2(1023, 1023))).div(1023).sub(0.5).mul(0.56).add(0.5);
          const off = fract(place).sub(spot).div(many.mul(footprint)).toVar(), deep = dot(off, away);
          const far = dot(off, off).sub(deep.mul(deep).mul(float(1).sub(slope.mul(slope)))); // round on the screen
          faint.addAssign(exp(far.mul(-1.5)).mul(pow(float(dice.x.shiftRight(uint(10))).div(4194303), 13)).mul(weight));
        }
        const crowd = smoothstep(0.36, 0.74, cloud.y.mul(0.55).add(drift.y.mul(0.45))).mul(34).add(1.6);
        const soft = exp(drift.y.sub(0.5).mul(1.5).add(cloud.y.sub(0.5).mul(1.15)).add(wisp.z.sub(0.5).mul(0.5))).mul(0.95);
        lumps.assign(mix(float(1), soft, near).mul(faint.mul(crowd).mul(near).add(1)));
      });

      // The heart: a flattened ball of old stars. How much of it a ray crosses has a formula.
      const flat = vec3(1, 1, 1.9);
      const e = vec3(u.eye.x.mul(c).add(u.eye.y.mul(s)), u.eye.y.mul(c).sub(u.eye.x.mul(s)), u.eye.z).mul(flat).toVar();
      const v = normalize(vec3(dir.x.mul(c).add(dir.y.mul(s)), dir.y.mul(c).sub(dir.x.mul(s)), dir.z).mul(flat)).toVar();
      const miss = dot(e, e).sub(dot(e, v).pow(2)).max(0).toVar(); // squared distance at which it passes the centre
      const heart = pow(miss.div(0.32).add(1), -1.05).mul(2.6).add(pow(miss.div(9).add(1), -1.6).mul(0.42)).toVar();

      const pass = exp(veil.mul(steep.mul(0.6).add(0.4)).mul(-3.1)).toVar();
      const edge = smoothstep(REACH, REACH * 0.9, r).mul(steep.min(2.6)).mul(share);
      const even = select(below, front.mul(0.42).add(back.mul(0.62).mul(pass)).mul(edge), 0).toVar();
      const stars = pow(even, 1.4).mul(1.75).mul(lumps); // the eye of a big telescope: deep gaps, bright arms
      light.assign(stars.mul(0.62).add(heart.mul(pass.mul(0.6).add(0.4))).mul(u.galaxy).mul(u.core));
      clear.assign(mix(float(1), pass, u.galaxy));
    });
    light.addAssign(skyMap.sample(foldSky(dir)).level(0).x.mul(clear).mul(u.sky));
    return vec4(squeeze(light), clear, 0, 1);
  })();
}
