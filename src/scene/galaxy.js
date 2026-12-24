// The galaxy seen from above, drawn once: where the light is and where the dust is.
import {
  Fn, If, Loop, abs, atan, clamp, cos, dot, exp, float, fract, int, length, log, max, min, normalize, pow, screenCoordinate, screenUV, sin, smoothstep, sqrt,
  texture, uv, vec2, vec3, vec4,
} from "three/tsl";
import { bake, fbm, foldSky, ridged } from "./noise.js";

export const REACH = 40; // the map covers −REACH … REACH
const WINDING = 1 / Math.tan(0.3);

// Angle of an arm at radius r. The same formula places the site's own stars.
export const armAngle = (r) => Math.log(Math.max(r, 0.5) / 4) * WINDING;

// r: light, g: dust, b: young bright knots.
export function bakeGalaxy(renderer, size) {
  const fragment = Fn(() => {
    const q = uv().sub(0.5).mul(REACH * 2).toVar();
    const r = max(length(q), 0.05).toVar();
    const turn = atan(q.y, q.x).toVar();
    const phase = turn.sub(log(max(r, 0.5).div(4)).mul(WINDING)).toVar();
    // Noise that follows the arms: around on one axis, outward on the other.
    const wound = vec2(phase.div(Math.PI * 2), log(max(r, 0.6)).mul(0.42)).toVar();
    const big = fbm(wound, [6, 5], 5, 0.58, 401).toVar();
    const mid = fbm(wound.add(vec2(big.mul(0.03), 0)), [18, 12], 5, 0.62, 431).toVar();
    const spurs = ridged(wound.add(vec2(wound.y.mul(2).add(mid.mul(0.02)), 0)), [22, 5], 4, 0.62, 461).toVar();
    const wave = (n, shift) => cos(phase.mul(n).add(shift).add(big.mul(2.3)).add(mid.mul(0.8))).mul(0.5).add(0.5);
    const main = pow(max(wave(2, 0), 0), 3.4).toVar();
    const minor = pow(max(wave(4, 1.7), 0), 4).mul(0.42).mul(smoothstep(7, 13, r));
    const arms = max(main, minor).toVar();
    const disc = exp(r.div(8.6).negate()).mul(smoothstep(REACH - 1, REACH * 0.62, r.add(big.mul(9)))).toVar();
    // A short bar through a round heart.
    const bar = vec2(q.x.mul(cos(0.5)).add(q.y.mul(sin(0.5))), q.y.mul(cos(0.5)).sub(q.x.mul(sin(0.5))));
    const heart = exp(pow(length(bar.div(vec2(3.4, 1.7))), 0.95).mul(-1.7)).mul(2.2);
    const lit = disc.mul(arms.mul(1.75).add(0.17)).mul(mid.mul(1.5).add(1)).mul(big.mul(0.7).add(1)).mul(smoothstep(0.5, 6, r).mul(0.75).add(0.25));
    const laneAt = wave(2, 0.75);
    const lanes = pow(max(laneAt, 0), 7).mul(ridged(wound, [9, 9], 5, 0.65, 491).mul(1.5).add(0.35)).mul(smoothstep(1.6, 4.5, r));
    const feathers = spurs.mul(spurs).mul(arms.mul(0.75).add(0.2)).mul(smoothstep(3, 8, r)).mul(1.1);
    const dust = min(lanes.add(feathers), 1.4).mul(smoothstep(REACH * 0.8, REACH * 0.35, r));
    const knots = smoothstep(0.2, 0.5, fbm(wound, [54, 40], 4, 0.65, 521)).mul(arms.mul(arms)).mul(disc).mul(2.6);
    return vec4(clamp(sqrt(max(lit.add(heart), 0).mul(0.42)), 0, 1), clamp(dust.mul(0.7), 0, 1), clamp(sqrt(max(knots, 0).mul(0.6)), 0, 1), 1);
  })();
  return bake(renderer, size, size, fragment, {});
}

// The glow between the stars: light and dust in a thin slab, marched front to back.
export function traceGalaxy({ map, sky, u, steps = 12 }) {
  const maps = texture(map), skyMap = texture(sky);
  const tall = 2.6;
  return Fn(() => {
    const ndc = vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2))).sub(u.shift);
    const dir = normalize(u.ahead.add(u.right.mul(ndc.x)).add(u.up.mul(ndc.y))).toVar();
    const light = float(0).toVar(), clear = float(1).toVar();
    If(u.galaxy.greaterThan(0.001), () => {
      const slope = dir.z.abs().max(0.02).mul(dir.z.sign()).toVar();
      const near = max(float(tall).mul(slope.sign().negate()).sub(u.eye.z).div(slope), 0).toVar();
      const deep = min(float(tall * 2).div(slope.abs()), 60).div(steps).toVar();
      const start = fract(dot(screenCoordinate.xy, vec2(0.75487766, 0.56984029))); // spreads the steps out as fine grain
      const c = cos(u.turn), s = sin(u.turn);
      Loop({ start: int(0), end: int(steps), type: "int", condition: "<" }, ({ i }) => {
        const p = u.eye.add(dir.mul(near.add(deep.mul(float(i).add(start))))).toVar();
        const q = vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s))).toVar();
        const at = maps.sample(q.div(REACH * 2).add(0.5)).level(u.eye.length().mul(u.trace).mul(1536 / REACH / 2).max(1).log2()).toVar();
        const r = length(q).toVar();
        const high = abs(p.z).toVar();
        const thin = exp(high.div(r.mul(0.012).add(0.34)).negate());
        const veil = exp(high.div(0.2).negate()).mul(at.y).mul(smoothstep(REACH, REACH * 0.8, r));
        const heart = exp(length(vec3(q.mul(0.62), p.z.mul(1.25))).mul(-1.05)).mul(1.5);
        const lit = at.x.mul(at.x).mul(thin).mul(0.62).add(at.z.mul(at.z).mul(thin).mul(1.1)).add(heart).mul(smoothstep(REACH, REACH * 0.85, r).max(heart.greaterThan(0.01).select(float(1), float(0))));
        const pass = exp(veil.mul(deep).mul(-3.4)).toVar();
        light.addAssign(clear.mul(lit).mul(deep).mul(pass));
        clear.mulAssign(pass);
      });
      light.mulAssign(u.galaxy.mul(u.core));
      clear.assign(clear.mul(u.galaxy).add(u.galaxy.oneMinus()));
    });
    light.addAssign(skyMap.sample(foldSky(dir)).level(0).x.mul(clear).mul(u.sky));
    return vec4(light, clear, 0, 1);
  })();
}
