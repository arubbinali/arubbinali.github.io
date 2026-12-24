// The eye: where the lids are, how dark the ink is, what the iris looks like, and
// where the paper stops and the black world begins. It lies in the same plane as the
// disc of the black hole, and the pupil is exactly where the hole will be.
import {
  Fn, abs, clamp, cos, exp, float, length, max, mix, normalize, pow, select, sin, smoothstep, sqrt, uv, vec2, vec4,
} from "three/tsl";
import { RepeatWrapping, RGFormat } from "three/webgpu";
import { bake, fbm, ridged } from "./noise.js";

export const IRIS = 8.7; // radius of the iris
export const LEFT = -23.5, RIGHT = 21.5; // the corners
export const SHEET = { x: -38, y: -25, w: 76, h: 54 }; // the part of the paper with drawing on it

// Upper lid, lower lid and the line between the corners, fully open.
export const lidsOpen = (x) => {
  const s = clamp(x.sub(LEFT).div(RIGHT - LEFT), 0, 1).toVar();
  const base = mix(float(-2.3), float(1.3), s).toVar();
  const top = pow(max(sin(pow(s, 0.8).mul(Math.PI)), 1e-4), 0.7).mul(8.5);
  const low = pow(max(sin(pow(s, 1.2).mul(Math.PI)), 1e-4), 0.86).mul(7.9);
  return { s, base, top: base.add(top).toVar(), low: base.sub(low).toVar() };
};

// The same with the lids partly shut. open: 0 … 1, arc: 0 straight line, 1 curved lid.
export const lidsNow = (x, u) => {
  const wide = lidsOpen(x);
  const shut = mix(wide.base, wide.low, 0.8).mul(u.arc).toVar();
  return { ...wide, shut, topNow: mix(shut, wide.top, u.open).toVar(), lowNow: mix(shut, wide.low, u.open).toVar() };
};

// Paper (1) or black world (0) at a place on the eye's plane.
export const paperAt = (q, u, rough) => Fn(() => {
  const n = rough.sample(q.mul(0.011).add(vec2(0.31, 0.77))).level(0).toVar();
  const n2 = rough.sample(q.mul(0.06).add(vec2(0.13, 0.41))).level(0).toVar();
  const n3 = rough.sample(q.mul(0.31)).level(0).toVar();
  const lids = lidsNow(q.x, u);
  // White soaks outward from the opening, in fingers, like bleach through ink.
  const middle = mix(lids.shut, float(0), 0.4);
  const away = sqrt(pow(q.y.sub(middle), 2).add(pow(max(abs(q.x).sub(15), 0).mul(0.75), 2)));
  const front = u.flood.mul(u.flood).mul(76).sub(5).toVar();
  const ragged = n.x.sub(0.5).mul(front.mul(0.42).add(7)).add(n2.x.sub(0.5).mul(front.mul(0.1).add(3.4))).add(n3.x.sub(0.5).mul(1.5));
  const paper = smoothstep(0, 0.55, front.sub(away).add(ragged)).toVar();
  // The iris is a window: behind it is the black world. It grows until it is everything.
  const reach = u.window.mul(u.window).mul(46).add(IRIS + 0.05).toVar();
  const torn = n2.y.sub(0.5).mul(u.window.mul(9)).add(n3.y.sub(0.5).mul(u.window.mul(2.4).add(0.14)));
  const r = length(q.sub(u.gaze)).toVar();
  const hole = float(1).sub(smoothstep(reach.sub(0.55), reach.add(0.12), r.add(torn))).toVar();
  const between = smoothstep(-0.12, 0.1, lids.topNow.sub(q.y)).mul(smoothstep(-0.12, 0.1, q.y.sub(lids.lowNow)));
  hole.mulAssign(max(between, smoothstep(0.02, 0.3, u.window)));
  return paper.mul(hole.oneMinus());
})();

// Ink density of the drawing with the eye open, r: ink, g: softness of the mark.
export function bakeInk(renderer, width) {
  const fragment = Fn(() => {
    const p = uv().toVar();
    const q = vec2(p.x.mul(SHEET.w).add(SHEET.x), p.y.mul(SHEET.h).add(SHEET.y)).toVar();
    const lids = lidsOpen(q.x);
    const near = lidsOpen(q.x.add(0.05));
    const lean = (a, b) => float(1).div(sqrt(pow(b.sub(a).div(0.05), 2).add(1)));
    const middle = smoothstep(0, 0.07, lids.s).mul(smoothstep(1, 0.93, lids.s)).toVar(); // the slope means nothing right at the corners
    const cosT = mix(float(1), max(lean(lids.top, near.top), 0.3), middle).toVar(), cosL = mix(float(1), max(lean(lids.low, near.low), 0.3), middle).toVar();
    const above = q.y.sub(lids.top).mul(cosT).toVar(); // distance above the upper lid's edge
    const below = lids.low.sub(q.y).mul(cosL).toVar();
    const s = lids.s;
    const arch = pow(max(sin(s.mul(Math.PI)), 0), 0.6).toVar();
    const cloud = fbm(p, [5, 4], 5, 0.55, 5).toVar();
    const pores = fbm(p, [90, 64], 3, 0.75, 9).toVar();
    const hair = fbm(p.add(vec2(cloud.mul(0.03), 0)), [26, 120], 4, 0.7, 33).toVar();
    const inside = above.lessThan(0).and(below.lessThan(0));
    const outside = max(max(q.x.sub(RIGHT), float(LEFT).sub(q.x)), 0).toVar();

    // Skin above: the lid itself, the fold, and the hollow under the brow.
    const foldAt = pow(max(sin(pow(s, 0.92).mul(Math.PI)), 0), 0.7).mul(2.7).add(1.75).add(cloud.mul(0.5)).toVar();
    const fold = above.sub(foldAt).toVar();
    const lash = exp(max(above, 0).div(arch.mul(0.75).add(0.2)).negate()).mul(2.6);
    const lidSkin = smoothstep(0, 1, max(above, 0).div(foldAt)).pow(2.2).mul(0.55).add(0.1).mul(smoothstep(0.25, -0.1, fold));
    const foldLine = exp(pow(fold.sub(0.02).div(arch.mul(0.2).add(0.11)), 2).negate()).mul(arch.mul(2.6).add(0.45));
    const hollow = exp(max(fold, 0).div(1.9).negate()).mul(0.8).mul(smoothstep(-0.05, 0.12, fold));
    const nose = exp(pow(q.x.add(25).div(6.5), 2).add(pow(q.y.sub(6).div(8.5), 2)).negate()).mul(0.85);
    const temple = exp(pow(q.x.sub(23).div(8), 2).add(pow(q.y.sub(6.5).div(4.5), 2)).negate()).mul(0.42);
    const second = exp(pow(fold.sub(1.55).sub(cloud).div(0.16), 2).negate()).mul(0.4).mul(smoothstep(0.35, 0.9, s));
    const up = max(lash, 0).add(lidSkin).add(foldLine).add(hollow).add(second).add(nose).add(temple);

    // Skin below: the rim, then the soft pouch and its lines.
    const rim = exp(pow(below.sub(0.62).div(0.2), 2).negate()).mul(arch.mul(0.75).add(0.35));
    const root = exp(pow(below.sub(1.15).div(0.5), 2).negate()).mul(0.5).mul(smoothstep(0.15, 0.8, s));
    const pouchAt = arch.mul(3.3).add(0.8).add(cloud.mul(1.2)).toVar();
    const pouch = exp(pow(below.sub(pouchAt).div(0.85), 2).negate()).mul(0.42).add(exp(pow(below.sub(pouchAt.mul(1.65)).div(1.4), 2).negate()).mul(0.2));
    const trough = exp(pow(q.x.add(17.5).add(below.mul(-0.9)).div(2.6), 2).negate()).mul(0.5).mul(smoothstep(0.4, 3, below)).mul(exp(below.div(6).negate()));
    const down = rim.add(root).add(pouch.mul(arch)).add(trough).add(nose);

    // The white: round, shaded by the lid and the lashes, wet at the bottom.
    const under = above.negate().toVar(), over = below.negate().toVar();
    const shade = exp(under.div(1.35).negate()).mul(1.7).add(exp(under.div(3.6).negate()).mul(0.2));
    const corners = pow(abs(q.x.sub(-0.5)).div(21), 4).mul(0.55);
    const wet = exp(over.div(0.32).negate()).mul(0.55);
    const limbus = exp(max(length(q).sub(IRIS), 0).div(0.75).negate()).mul(0.7);
    const vein = ridged(p.add(vec2(cloud.mul(0.05), 0)), [22, 26], 3, 0.6, 61).pow(5).mul(1.6).mul(smoothstep(10, 19, abs(q.x)));
    const pit = vec2(q.x.sub(LEFT + 2.4).div(2.4), q.y.sub(-2.4).div(1.5)).toVar();
    const tear = smoothstep(1.15, 0.35, length(pit)).mul(0.55).add(exp(pow(length(pit).sub(1.05).div(0.16), 2).negate()).mul(0.8));
    const white = shade.add(corners).add(wet).add(limbus).add(vein).add(tear).mul(smoothstep(IRIS - 0.15, IRIS + 0.15, length(q)));

    const reachUp = exp(pow(max(fold.sub(2.5), 0).div(5), 2).negate()), reachDown = exp(pow(max(below.sub(2.5), 0).div(4), 2).negate());
    const ends = exp(pow(outside.div(5.5), 2).negate());
    // Beyond the corners there is no lid to divide above from below, so blend the two.
    const across = smoothstep(outside.mul(-1.3).sub(0.02), outside.mul(1.3).add(0.02), q.y.sub(lids.base));
    const skin = mix(down.mul(reachDown), up.mul(reachUp), select(outside.greaterThan(0), across, select(above.greaterThan(0), float(1), float(0)))).mul(ends);
    const fade = smoothstep(1, 0.72, length(p.sub(0.5).mul(2)));
    // Two lines run on from the corners: the outer fold and the tear duct.
    const tail = exp(pow(q.y.sub(1.3).add(q.x.sub(RIGHT).mul(0.42)).add(cloud).div(0.22), 2).negate()).mul(1.5)
      .mul(smoothstep(-0.8, 0.4, q.x.sub(RIGHT))).mul(exp(max(q.x.sub(RIGHT), 0).div(2.2).negate()));
    const ink = select(inside, white, skin.mul(fade)).add(tail).mul(cloud.mul(0.9).add(1)).mul(pores.mul(0.75).add(1)).mul(hair.mul(0.55).add(1));
    return vec4(clamp(ink.div(3.2), 0, 1), clamp(hair.add(0.5), 0, 1), 0, 1);
  })();
  return bake(renderer, width, Math.round((width * SHEET.h) / SHEET.w), fragment, { mipmaps: false, format: RGFormat });
}

// The iris unrolled: across is around the pupil, up is from the pupil to the white.
export function bakeIris(renderer, width) {
  const fragment = Fn(() => {
    const p = uv().toVar();
    const v = p.y.toVar();
    const sway = fbm(p, [18, 2], 4, 0.55, 3).toVar();
    const fine = fbm(p, [60, 5], 3, 0.6, 11).toVar();
    const a = p.x.add(sway.mul(0.017)).add(fine.mul(0.0035)).toVar();
    const strands = ridged(vec2(a, v), [46, 1], 3, 0.72, 23).toVar();
    const threads = ridged(vec2(a.add(sway.mul(0.006)), v), [118, 2], 3, 0.8, 37).toVar();
    const bundles = fbm(vec2(a, v), [21, 1], 4, 0.6, 51).toVar();
    // The collarette: a ragged ring where the inner fibres are gathered up.
    const collar = float(0.27).add(fbm(p, [15, 1], 5, 0.62, 71).mul(0.16)).toVar();
    const ring = exp(pow(v.sub(collar).div(0.045), 2).negate()).toVar();
    const zone = smoothstep(-0.03, 0.05, v.sub(collar)).toVar(); // 0 inner part, 1 outer part
    const crypts = smoothstep(0.12, 0.34, fbm(vec2(a, v.mul(0.8)), [27, 4], 3, 0.5, 83)).mul(zone).mul(smoothstep(0.8, 0.35, v));
    const furrow = (at, width2, seed) => exp(pow(v.sub(at).add(fbm(p, [7, 1], 3, 0.5, seed).mul(0.05)).div(width2), 2).negate()).mul(smoothstep(-0.25, 0.25, fbm(p, [5, 1], 3, 0.5, seed + 7)));
    const furrows = furrow(0.6, 0.014, 101).add(furrow(0.72, 0.016, 131)).add(furrow(0.83, 0.014, 151));
    const inner = strands.mul(0.6).add(threads.mul(0.65)).add(0.12);
    const outer = strands.mul(0.95).add(threads.mul(0.5)).add(bundles.mul(0.75)).add(0.12);
    const body = mix(inner, outer, zone).add(ring.mul(strands.mul(0.62).add(0.12)));
    const ruff = smoothstep(0, 0.035, v.sub(fbm(p, [70, 1], 2, 0.6, 171).mul(0.03)));
    const rim = float(1).sub(smoothstep(0.76, 1, v.add(fbm(p, [30, 2], 3, 0.6, 191).mul(0.1))));
    const glow = body.sub(0.1).mul(crypts.mul(-0.72).add(1)).mul(furrows.mul(-0.5).add(1)).mul(ruff).mul(rim.mul(0.96).add(0.04));
    return vec4(clamp(pow(max(glow, 0), 2.1).mul(0.9), 0, 1), clamp(strands, 0, 1), 0, 1);
  })();
  return bake(renderer, width, width / 8, fragment, { format: RGFormat, wrap: RepeatWrapping, anisotropy: 4 });
}

// One hair. root: 0 … 1 along the lid, t: 0 root … 1 tip. Gives its place, direction and width.
export const LASHES = [168, 96]; // upper, lower
export const lashAt = (upper, root, t, h, u) => {
  const x = mix(float(LEFT + 3), float(RIGHT - 0.3), root).toVar();
  const lids = lidsNow(x, u);
  const edge = select(upper, lids.topNow.add(0.15), lids.lowNow.sub(0.55));
  const lift = select(upper, mix(float(-0.75), float(1), smoothstep(0.1, 0.9, u.open)), float(1));
  const aim = select(upper, mix(float(2.12), float(0.5), pow(root, 0.85)), mix(float(-2.3), float(-0.62), root)).add(h.x.sub(0.5).mul(0.34)).toVar();
  const long = select(upper,
    mix(float(2.6), float(7.6), smoothstep(0, 0.72, root)).mul(smoothstep(1.12, 0.8, root)).mul(h.y.mul(0.85).add(0.38)),
    mix(float(1), float(2.9), smoothstep(0, 0.75, root)).mul(h.y.mul(0.7).add(0.45))).toVar();
  const curl = select(upper, float(-1.05), float(0.6)).mul(h.z.mul(0.9).add(0.6));
  const turn = select(cos(aim).greaterThan(0), float(1), float(-1)).mul(curl).toVar();
  const a0 = aim.add(turn).toVar(), a1 = aim.toVar();
  const d0 = vec2(cos(a0), sin(a0)).toVar(), d1 = vec2(cos(a1), sin(a1)).toVar();
  const at = d0.mul(t.mul(t.oneMinus()).mul(0.95)).add(d1.mul(t.mul(t))).mul(long).toVar();
  const dir = normalize(d0.mul(t.mul(-2).add(1).mul(0.95)).add(d1.mul(t.mul(2)))).toVar();
  const flip = vec2(1, lift);
  return { at: vec2(x, edge).add(at.mul(flip)), dir: normalize(dir.mul(flip).add(vec2(1e-4, 0))), width: pow(t.oneMinus(), 0.7).mul(select(upper, float(0.13), float(0.07))).mul(h.y.mul(0.8).add(0.5)).add(0.012) };
};
