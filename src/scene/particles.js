// Every particle, in every chapter.
//
// place() answers one question: where is particle i, at this scroll position and this
// time? It is asked twice per frame, for now and for a moment ago, and the particle is
// drawn as a stroke between the two answers. Nothing is remembered from frame to frame.
import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, Mesh, NodeMaterial, OneFactor, Scene, OrthographicCamera,
} from "three/webgpu";
import {
  Fn, If, Loop, abs, atan, clamp, cos, cross, dot, exp, float, floor, fract, instanceIndex, instancedArray, int, ivec2, length, log, max, min, mix,
  normalize, positionGeometry, pow, select, sin, smoothstep, sqrt, texture, textureLoad, uint, varying, vec2, vec3, vec4,
} from "three/tsl";
import { onScreen } from "./lens.js";
import { bell, rand4, wrapAngle } from "./random.js";
import { IRIS, LASHES, LEFT, RIGHT, SHEET, lashAt, lidsNow, lidsOpen, paperAt } from "./eye.js";
import { REACH } from "./galaxy.js";
import { STEPS, THREADS } from "./threads.js";

export const FULL = 524288; // the count the brightness is tuned for

// Slow start, long settling.
const settleIn = (a, b, x) => { const t = clamp(x.sub(a).div(b), 0, 1).toVar(); return t.mul(t).mul(t).mul(t.mul(t.mul(6).sub(15)).add(10)); };
const turnBy = (v, a) => { const c = cos(a), s = sin(a); return vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c))); };

export class Particles {
  constructor({ count, u, lens, maps }) {
    this.count = count;
    this.seat = instancedArray(count, "vec4"); // place in the eye
    this.home = instancedArray(count, "vec4"); // place in the galaxy
    this.spot = instancedArray(count, "vec4"); // on screen: centre, half stroke
    this.look = instancedArray(count, "vec4"); // radius, light, ink, accent
    this.settle = this.buildSeats(maps, u).compute(count);
    this.place = this.buildPlace(u, lens, maps).compute(count);
    this.build(u, maps);
  }

  setCount(count) {
    this.place.count = count;
    this.mesh.count = count;
  }

  // Done once: pick a place in the eye and in the galaxy for every particle, with more
  // of them where the drawing is dark or the galaxy is bright. Each one looks at a
  // handful of random places and keeps one of them, weighted by how much it is needed.
  buildSeats({ ink, iris, galaxy }, u) {
    return Fn(() => {
      const kind = fract(float(instanceIndex).mul(0.61803398875)).toVar();
      const chosen = vec4(0).toVar(), total = float(1e-6).toVar();
      const onIris = kind.greaterThanEqual(0.7);
      Loop({ start: int(0), end: int(20), type: "int", condition: "<" }, ({ i }) => {
        const h = rand4(instanceIndex, uint(i).add(uint(100))).toVar();
        const spot = vec2().toVar(), need = float().toVar();
        If(onIris, () => {
          const r = sqrt(mix(float(2.3 * 2.3), float(IRIS * IRIS), h.x)).toVar();
          const v = r.sub(2.5).div(IRIS - 2.5);
          spot.assign(vec2(h.y.mul(Math.PI * 2), r));
          need.assign(pow(texture(iris, vec2(h.y, clamp(v, 0.004, 0.996))).level(0).x, 1.6).add(0.01));
        }).Else(() => {
          spot.assign(vec2(h.x.mul(SHEET.w).add(SHEET.x), h.y.mul(SHEET.h).add(SHEET.y)));
          need.assign(pow(max(texture(ink, h.xy).level(0).x.sub(0.012), 0), 1.12).add(0.00002));
        });
        total.addAssign(need);
        If(h.z.mul(total).lessThan(need), () => { chosen.assign(vec4(spot, need, h.w)); });
      });
      this.seat.element(instanceIndex).assign(chosen);

      const best = vec4(0).toVar(), sum = float(1e-6).toVar();
      Loop({ start: int(0), end: int(14), type: "int", condition: "<" }, ({ i }) => {
        const h = rand4(instanceIndex, uint(i).add(uint(200))).toVar();
        const r = pow(h.x, 0.75).mul(REACH), a = h.y.mul(Math.PI * 2);
        const q = vec2(cos(a), sin(a)).mul(r).toVar();
        const map = texture(galaxy, q.div(REACH * 2).add(0.5)).level(0).toVar();
        const need = map.x.mul(map.x).mul(map.y.mul(-0.6).add(1)).add(map.z.mul(map.z).mul(1.6)).mul(pow(max(r.div(REACH), 0.02), 0.66)).toVar();
        sum.addAssign(need);
        If(h.z.mul(sum).lessThan(need), () => { best.assign(vec4(q, map.z, h.w)); });
      });
      const g = bell(rand4(instanceIndex, 300).xy);
      const r = length(best.xy);
      const thick = exp(r.div(-3.2)).mul(1.7).add(0.22).add(r.mul(0.006));
      this.home.element(instanceIndex).assign(vec4(best.xy, g.x.mul(thick), best.z));
    })();
  }

  // Where is it? `s` is the moment asked about: { fast, slow, time, clock }.
  where(i, s, u, { rough, paths }) {
    const kind = fract(float(i).mul(0.61803398875)).toVar();
    const a = rand4(i, 1).toVar(), b = rand4(i, 2).toVar(), c = rand4(i, 3).toVar();
    const g = bell(rand4(i, 4).xy).toVar();
    const seat = this.seat.element(i).toVar(), home = this.home.element(i).toVar();
    // Heavy particles follow the scroll later than light ones.
    const q = mix(s.fast, s.slow, c.w).toVar();
    const time = s.time;

    const pos = vec3(0).toVar(), lie = vec3(0).toVar();
    const size = float(0.03).toVar(), light = float(0).toVar(), far = float(0).toVar(), inky = float(0).toVar();
    const drift = (at, speed) => rough.sample(at.add(vec2(time.mul(speed), time.mul(speed * 0.73)))).level(0).sub(0.5);

    const isMote = kind.greaterThanEqual(0.985), isStar = kind.greaterThanEqual(0.44).and(kind.lessThan(0.7));

    // Loose dust hangs in the air around the camera in every chapter.
    If(isMote, () => {
      const box = vec3(34, 34, 26);
      const float3 = vec3(a.xyz).add(vec3(time.mul(b.x.sub(0.5)).mul(0.012), time.mul(b.y.sub(0.3)).mul(0.014), time.mul(b.z.sub(0.5)).mul(0.01)));
      pos.assign(u.eye.add(u.ahead.mul(12)).add(fract(float3.sub(u.eye.div(box))).sub(0.5).mul(box)));
      pos.addAssign(drift(pos.xy.mul(0.02), 0.004).xyz.mul(2));
      size.assign(pow(c.x, 6).mul(0.035).add(0.005));
      // In shoals, not evenly spread.
      const shoal = smoothstep(0.52, 0.8, rough.sample(pos.xy.mul(0.013).add(pos.z.mul(0.02))).level(0).w);
      inky.assign(-1); // light only: on paper they vanish
      light.assign(pow(c.y, 4).mul(0.55).add(0.05).mul(shoal).mul(smoothstep(0, 3, time.sub(b.w.mul(2)))));
    }).ElseIf(isStar.and(q.greaterThan(2.6)), () => {
      // Stars: more of them, and fainter ones, along the band of the sky.
      const axis = normalize(vec3(0.42, 0.55, 0.72));
      const z = select(a.w.lessThan(0.55), g.x.mul(0.2), a.x.mul(2).sub(1)).toVar();
      const e = normalize(cross(axis, vec3(0, 0, 1))).toVar(), f = cross(axis, e);
      const ring = sqrt(max(float(1).sub(z.mul(z)), 0.0001)), turn = a.y.mul(Math.PI * 2);
      pos.assign(normalize(axis.mul(z).add(e.mul(cos(turn)).add(f.mul(sin(turn))).mul(ring))));
      far.assign(1);
      const magnitude = pow(b.x, 60);
      size.assign(magnitude.mul(0.9).add(0.36));
      light.assign(magnitude.mul(5).add(pow(b.y, 9).mul(0.3)).add(0.014).mul(smoothstep(2.6, 3.25, q)));
      light.mulAssign(sin(time.mul(b.z.mul(2.4).add(0.7)).add(b.w.mul(40))).mul(0.16).add(1));
    }).Else(() => {
      // 1 · Dust, drawn together into a line.
      const x0 = a.x.mul(72).sub(36).toVar();
      const dustTo = settleIn(abs(x0).mul(0.007).add(b.w.mul(0.3)).add(0.08), 0.72, q).toVar();
      If(q.lessThan(1.35), () => {
        const core = a.w.lessThan(0.2), strand = a.w.lessThan(0.93);
        const still = vec3(0).toVar(), glow = float(0).toVar(), grain = float(0.012).toVar();
        const sag = (x) => rough.sample(vec2(x.mul(0.006).add(time.mul(0.006)), 0.27)).level(0).x.sub(0.5).mul(0.5);
        If(core, () => {
          const n = rough.sample(vec2(x0.mul(0.045), time.mul(0.01))).level(0).toVar();
          still.assign(vec3(x0, g.x.mul(pow(max(n.y, 0), 3).mul(0.13).add(0.008)).add(sag(x0)), g.y.mul(0.05)));
          glow.assign(pow(max(n.x, 0), 3).mul(0.14).add(0.006).mul(pow(c.y, 3).mul(2.4).add(0.3)));
          grain.assign(pow(c.x, 6).mul(0.018).add(0.0095));
        }).ElseIf(strand, () => {
          // Threads of powder that peel off the line and are carried away.
          const h = rand4(uint(floor(a.x.mul(1500))), 21).toVar(), h2 = rand4(uint(floor(a.x.mul(1500))), 22).toVar();
          const age = fract(b.y.add(time.mul(h.w.mul(0.012).add(0.006)))).toVar();
          const way = select(h.y.lessThan(0.5), float(-1), float(1));
          const reach = pow(h.z, 3.4).mul(11).add(0.8).mul(age).toVar();
          const at = vec2(h.x.mul(72).sub(36), 0).toVar();
          at.y.assign(sag(at.x));
          Loop({ start: int(0), end: int(7), type: "int", condition: "<", name: "n" }, () => {
            const v = rough.sample(at.mul(vec2(0.021, 0.034)).add(vec2(h2.x.mul(0.05), time.mul(0.0035)))).level(0).xy.sub(0.5);
            at.addAssign(v.mul(vec2(3.6, 1.9)).add(vec2(h2.y.mul(1.5).add(0.25), way.mul(0.34))).mul(reach.div(7)));
          });
          const loose = age.mul(age).mul(0.16).add(0.006);
          still.assign(vec3(at.add(g.mul(loose)), h2.z.sub(0.5).mul(reach).mul(1.6)));
          glow.assign(pow(age.oneMinus(), 1.7).mul(smoothstep(0, 0.02, age)).mul(pow(h2.w, 2.4).mul(0.42).add(0.035)).mul(pow(c.y, 2).mul(1.6).add(0.3)));
          grain.assign(pow(c.x, 8).mul(0.022).add(0.0095));
        }).Else(() => {
          const spread = pow(log(max(a.z, 1e-5)).negate(), 1.9).mul(select(b.x.lessThan(0.5), float(-0.5), float(0.5)));
          const n = drift(vec2(x0.mul(0.02), a.y.mul(0.3)), 0.005);
          still.assign(vec3(x0.add(n.x.mul(3)), spread.add(n.y.mul(abs(spread))).add(sag(x0)), g.y.mul(abs(spread)).mul(0.6)));
          glow.assign(pow(c.y, 5).mul(0.6).add(0.03));
          grain.assign(pow(c.x, 8).mul(0.03).add(0.01));
        });
        // Arriving: out of the dark, slower and slower.
        const age = clamp(time.sub(b.z.mul(2.4)).sub(0.1).div(b.y.mul(2.6).add(2.2)), 0, 1).toVar();
        const left = pow(age.oneMinus(), 3.2).toVar();
        const from = rough.sample(vec2(a.x, a.z)).level(0).sub(0.5);
        pos.assign(still.add(vec3(g.x.mul(5), g.y.mul(9), c.z.sub(0.5).mul(22)).add(from.xyz.mul(16)).mul(left)));
        size.assign(grain);
        light.assign(glow.mul(smoothstep(0, 0.3, age)).mul(left.mul(1.5).add(1)));
        // The line steps back where the words are.
        light.mulAssign(mix(float(1), u.hush, smoothstep(u.gap.add(1.6), u.gap.sub(0.8), abs(x0)).mul(smoothstep(0.001, 0.2, u.gap))));
      });

      // 2 · The eye.
      const eyePos = vec3(0).toVar(), eyeLie = vec3(0).toVar(), eyeSize = float(0.05).toVar(), eyeMark = float(1).toVar();
      If(q.lessThan(3.45), () => {
        If(kind.lessThan(0.17), () => {
          const upper = a.y.lessThan(0.8);
          const hairs = select(upper, float(LASHES[0]), float(LASHES[1]));
          const k = floor(a.x.mul(hairs)).toVar();
          const h = rand4(uint(k).add(select(upper, uint(0), uint(500))), 11).toVar();
          const pair = rand4(uint(floor(k.div(3))).add(select(upper, uint(0), uint(500))), 12).toVar(); // hairs lean together in threes
          const root = k.add(0.5).add(h.w.sub(0.5).mul(2.6)).div(hairs);
          const hair = lashAt(upper, clamp(root, 0.01, 0.995), pow(b.x, 0.85), mix(h.xyz, pair.xyz, vec3(0.45, 0.4, 0.4)), u);
          const across = vec2(hair.dir.y.negate(), hair.dir.x);
          eyePos.assign(vec3(hair.at.add(across.mul(hair.width.mul(b.y.sub(0.5).mul(1.7)))), b.x.mul(2.2).add(0.4)));
          eyeLie.assign(vec3(hair.dir.mul(0.2), 0));
          eyeSize.assign(0.03);
          eyeMark.assign(0.95);
        }).ElseIf(kind.lessThan(0.3), () => {
          // Brushed lines along the lids: many bristles, each one running dry in places.
          const x = mix(float(LEFT + 0.1), float(RIGHT - 0.1), a.x).toVar();
          const lids = lidsNow(x, u), next = lidsNow(x.add(0.1), u);
          const arch = pow(max(sin(lids.s.mul(Math.PI)), 0), 0.55).toVar();
          const bristle = floor(b.x.mul(34)).div(34).toVar();
          const run = rough.sample(vec2(x.mul(0.021).add(bristle.mul(3.7)), bristle.mul(0.83))).level(0).x.toVar();
          const top = a.y.lessThan(0.6);
          const tilt = select(top, next.topNow.sub(lids.topNow), next.lowNow.sub(lids.lowNow)).mul(10);
          const along = normalize(vec2(1, tilt)).toVar();
          const lift = select(top, lids.topNow.add(bristle.mul(arch.mul(0.62).add(0.12)).sub(0.12)), lids.lowNow.sub(bristle.mul(0.32).add(0.36)));
          eyePos.assign(vec3(x, lift.add(g.x.mul(0.03)), 0.3));
          eyeLie.assign(vec3(along.mul(0.34), 0));
          eyeSize.assign(0.036);
          const edge = select(top, bristle.mul(0.42).add(0.2), float(0.52));
          eyeMark.assign(smoothstep(edge.sub(0.06), edge.add(0.12), run).mul(select(top, float(0.9), float(0.5))).mul(smoothstep(0, 0.05, lids.s).mul(smoothstep(1, 0.95, lids.s)).mul(0.6).add(0.4)));
        }).ElseIf(kind.lessThan(0.66), () => {
          // Tone: stippled skin and the shaded white of the eye.
          const lids = lidsNow(seat.x, u);
          const wide = lidsOpen(seat.x);
          const over = seat.y.sub(wide.top).toVar(), under = wide.low.sub(seat.y).toVar();
          const y = select(over.greaterThan(0), seat.y.add(lids.topNow.sub(wide.top).mul(exp(over.div(-6.5)))),
            select(under.greaterThan(0), seat.y.add(lids.lowNow.sub(wide.low).mul(exp(under.div(-5)))), seat.y)).toVar();
          const inside = over.lessThan(0).and(under.lessThan(0));
          const later = lidsNow(seat.x.add(0.4), u);
          const lean = select(under.greaterThan(0), later.lowNow.sub(lids.lowNow), later.topNow.sub(lids.topNow)).div(0.4);
          const flow = normalize(vec2(1, clamp(lean, -1.6, 1.6).mul(select(inside, float(0.35), exp(max(over, under).div(-9))))));
          eyePos.assign(vec3(seat.x.add(g.x.mul(0.04)), y.add(g.y.mul(0.04)), select(inside, float(0), float(0.5))));
          eyeLie.assign(vec3(flow.mul(pow(c.y, 2).mul(select(inside, float(0.05), float(0.17)))), 0));
          eyeSize.assign(pow(c.x, 6).mul(select(inside, float(0.012), float(0.03))).add(0.026));
          eyeMark.assign(select(inside, smoothstep(-0.05, 0.1, lids.topNow.sub(y)).mul(smoothstep(-0.05, 0.1, y.sub(lids.lowNow))), float(1)));
          eyeMark.mulAssign(seat.w.mul(0.55).add(0.6));
        }).ElseIf(kind.lessThan(0.7), () => {
          // Drops flicked off the tips of the lashes.
          const upper = a.y.lessThan(0.72);
          const root = a.x.mul(0.94).add(0.03);
          const tip = lashAt(upper, root, float(1), c.xyz, u);
          const flick = log(max(b.y, 1e-4)).negate().mul(select(upper, float(2.3), float(1.5))).toVar();
          const drop = pow(b.x, 22).toVar();
          eyePos.assign(vec3(tip.at.add(tip.dir.mul(flick)).add(g.mul(flick.mul(0.22).add(0.1))), 0.8));
          eyeLie.assign(vec3(tip.dir.mul(drop.mul(0.14)), 0));
          eyeSize.assign(drop.mul(0.13).div(flick.mul(0.12).add(1)).add(0.021));
          eyeMark.assign(select(drop.greaterThan(0.12).or(b.z.lessThan(0.16)), float(1.7), float(0)));
        }).Else(() => {
          // Light caught on the fibres of the iris. The pupil pulls them in and out.
          const v = clamp(seat.y.sub(2.5).div(IRIS - 2.5), 0, 1);
          const r = mix(min(u.inner, 6), float(IRIS), v).toVar();
          const out = vec2(cos(seat.x), sin(seat.x)).toVar();
          const lids = lidsNow(out.x.mul(r).add(u.gaze.x), u);
          const y = out.y.mul(r).add(u.gaze.y);
          eyePos.assign(vec3(out.mul(r).add(u.gaze), c.z.mul(0.3)));
          eyeLie.assign(vec3(out.mul(0.13), 0));
          eyeSize.assign(0.022);
          eyeMark.assign(seat.z.mul(0.11).add(0.008).mul(float(1).sub(exp(y.sub(lids.topNow).div(2.4)).mul(0.85))).mul(max(smoothstep(-0.1, 0.2, lids.topNow.sub(y)).mul(smoothstep(-0.1, 0.2, y.sub(lids.lowNow))), smoothstep(0.05, 0.3, u.window))));
        });
        pos.assign(mix(pos, eyePos, dustTo));
        // On the way the dust swirls a little instead of marching.
        const swirl = drift(pos.xy.mul(0.016), 0.01).xyz.mul(sin(dustTo.mul(Math.PI))).mul(5);
        pos.addAssign(swirl);
        lie.assign(eyeLie.mul(smoothstep(0.55, 1, dustTo)));
        size.assign(mix(size, eyeSize, dustTo));
        light.assign(mix(light, eyeMark, smoothstep(0.2, 0.9, dustTo)));
        // Ink is black: over the dark iris it cannot be seen. As dust again it can.
        inky.assign(select(kind.lessThan(0.7), smoothstep(0.05, 0.4, dustTo).mul(smoothstep(0.55, 0.12, u.window)), float(0)));
      });

      // 3 · Gas in orbit. Everything keeps the angle it had, so nothing jumps.
      If(q.greaterThan(2.1).and(q.lessThan(6.2)), () => {
        const r0 = length(pos.xy).toVar(), t0 = atan(pos.y, pos.x).toVar();
        const near = pow(a.z, 2.1).mul(27).add(3).toVar();
        const w = settleIn(near.mul(0.012).add(b.w.mul(0.22)).add(2.2), 0.7, q).toVar();
        const r = mix(r0, near, w).toVar();
        const omega = sqrt(float(0.5).div(near.mul(near).mul(near)));
        const goal = a.y.mul(Math.PI * 2);
        const turn = select(q.lessThan(3.45), t0.add(wrapAngle(goal.sub(t0)).mul(w)), goal).add(omega.mul(s.wind.add(wrapAngle(omega.mul(s.clock)).div(omega).mul(u.unwind)))).toVar();
        const z = mix(pos.z, g.x.mul(near).mul(0.016), w);
        pos.assign(vec3(cos(turn).mul(r), sin(turn).mul(r), z));
        const fly = vec3(sin(turn).negate(), cos(turn), 0).mul(r.mul(omega).mul(0.62).mul(u.unwind));
        lie.assign(mix(lie.mul(smoothstep(0.35, 0, w)), fly, smoothstep(0.5, 1, w)));
        const hot = pow(float(3).div(near), 1.15);
        const spark = pow(c.y, 40).mul(1.5).add(pow(c.x, 5).mul(0.03)).add(0.002);
        size.assign(mix(size, pow(c.x, 9).mul(0.012).add(0.007), w));
        light.assign(mix(light, spark.mul(hot).mul(1.6), w));
      });

      // 4 · Torn into threads, then wound up into a point.
      If(q.greaterThan(4.65).and(q.lessThan(6.2)), () => {
        const k = floor(b.x.mul(THREADS)).toVar();
        const along = fract(b.y.add(time.mul(0.012))).toVar();
        const at = along.mul(STEPS - 2).toVar();
        const j = floor(at).toVar();
        const p0 = textureLoad(paths, ivec2(j, k), 0).xyz.toVar(), p1 = textureLoad(paths, ivec2(j.add(1), k), 0).xyz.toVar();
        const lifted = vec3(1.32, 1.32, u.lift.mul(0.5).add(0.02));
        const third = floor(b.z.mul(3)).mul(Math.PI * 2 / 3).add(time.mul(0.03));
        const p = mix(p0, p1, fract(at)).mul(lifted).toVar(), d = p1.sub(p0).mul(lifted).toVar();
        const thread = vec3(turnBy(p.xy, third), p.z).toVar();
        thread.addAssign(vec3(g, a.w.sub(0.5)).mul(0.05));
        const w = settleIn(length(pos.xy).mul(0.008).add(c.z.mul(0.42)).add(4.68), 0.62, q).toVar();
        // Turn toward the thread rather than cutting across the middle.
        const r1 = mix(length(pos.xy), length(thread.xy), w), t1 = atan(pos.y, pos.x).toVar();
        const t = t1.add(wrapAngle(atan(thread.y, thread.x).sub(t1)).mul(w));
        const tight = settleIn(b.w.mul(0.16).add(5.45), 0.56, q).oneMinus().mul(0.9995).add(0.0005).toVar();
        const spin = log(tight).mul(-1.15).toVar();
        const z = mix(pos.z, thread.z, w);
        pos.assign(vec3(cos(t.add(spin)).mul(r1), sin(t.add(spin)).mul(r1), z).mul(tight));
        lie.assign(lie.mul(smoothstep(0.35, 0, w)).add(vec3(turnBy(d.xy, third.add(spin)), d.z).mul(0.6).mul(smoothstep(0.6, 1, w))).mul(tight));
        size.assign(mix(size, float(0.012), w));
        const ends = sin(along.mul(Math.PI));
        light.assign(mix(light, pow(rand4(uint(k), 31).x, 5).mul(0.2).add(0.01).mul(ends), w).mul(mix(float(1), min(float(0.5).div(tight), 3), smoothstep(5.4, 6.1, q))));
      });

      // 5 · Thrown out, and settling into the galaxy.
      If(q.greaterThanEqual(6.2), () => {
        const age = q.sub(6.2).toVar();
        const spun = vec3(turnBy(home.xy, u.turn), home.z).toVar();
        const ball = vec3(g, bell(rand4(i, 5).xy).x).toVar();
        const way = normalize(vec3(spun.xy.mul(0.055), spun.z.mul(0.2)).add(ball.mul(0.75))).toVar();
        // Some directions are thrown harder: that makes the spikes and gaps of a real blast.
        const burst = rough.sample(vec2(atan(way.y, way.x).div(Math.PI * 2).mul(2), way.z.mul(0.31).add(0.5))).level(0).toVar();
        const speed = pow(max(burst.x, 0.02), 2.2).mul(62).add(9).mul(b.y.mul(0.75).add(0.35));
        const out = float(1).sub(exp(age.mul(-6.5)));
        const blast = way.mul(speed.mul(out)).toVar();
        const w = settleIn(b.w.mul(0.32).add(6.34), 0.85, q).toVar();
        blast.assign(vec3(turnBy(blast.xy, w.mul(-1.4).add(age.mul(0.5))), blast.z));
        lie.assign(way.mul(speed).mul(exp(age.mul(-6.5)).mul(0.085).add(0.004)).mul(w.oneMinus()));
        pos.assign(mix(blast, spun, w));
        const young = home.w;
        const magnitude = pow(c.x, 90).toVar();
        size.assign(mix(float(0.02), magnitude.mul(0.05).add(young.mul(0.016)).add(0.012), w));
        const shine = pow(c.y, 16).mul(0.42).add(0.012).add(magnitude.mul(4)).add(young.mul(young).mul(0.16));
        light.assign(mix(exp(age.mul(-7)).mul(0.9).add(0.02).mul(pow(c.y, 4).mul(3).add(0.25)), shine, w));
      });
    });
    return { pos, lie, size, light, far, inky };
  }

  buildPlace(u, lens, maps) {
    return Fn(() => {
      const i = instanceIndex;
      const now = this.where(i, { fast: u.fast, slow: u.slow, time: u.time, clock: u.clock, wind: u.wind }, u, maps);
      const then = this.where(i, { fast: u.fastWas, slow: u.slowWas, time: u.timeWas, clock: u.clockWas, wind: u.windWas }, u, maps);
      const was = { eye: u.eyeWas, right: u.rightWas, up: u.upWas, ahead: u.aheadWas };

      const dirA = vec3().toVar(), dirB = vec3().toVar(), dirC = vec3().toVar(), away = float(1e4).toVar();
      const lies = length(now.lie).toVar(), part = min(float(0.03).mul(length(now.pos).add(1)).div(max(lies, 1e-5)), 1).toVar();
      If(now.far.greaterThan(0.5), () => {
        dirA.assign(lens.lookFar(now.pos, u.eye));
        dirB.assign(lens.lookFar(then.pos, was.eye));
        dirC.assign(dirA);
      }).Else(() => {
        const la = lens.look(now.pos, u.eye).toVar();
        dirA.assign(la.xyz);
        away.assign(la.w);
        dirB.assign(lens.look(then.pos, was.eye).xyz);
        dirC.assign(lens.look(now.pos.add(now.lie.mul(part)), u.eye).xyz);
      });
      const A = onScreen(dirA, u).toVar(), B = onScreen(dirB, was).toVar(), C = onScreen(dirC, u).toVar();
      const half = u.screen.mul(0.5);
      const moved = A.xy.sub(B.xy).mul(0.5).toVar();
      const centre = A.xy.sub(moved).add(u.shift).toVar();
      // The mark's own length, and never so long that it would cut across the bend.
      const along = C.xy.sub(A.xy).div(part).mul(half).toVar();
      const bend = sqrt(length(A.xy.mul(half)).mul(3)).add(2);
      along.mulAssign(min(float(1), mix(u.longest, min(u.longest, bend), u.mass).div(max(length(along), 1e-3))));
      const stroke = along.add(moved.mul(half)).toVar();
      const long = length(stroke).toVar();
      stroke.mulAssign(min(long, u.longest).div(max(long, 1e-3)));

      // Size on screen, plus the blur of being out of focus.
      const perUnit = float(1).div(u.pixel.mul(away));
      const star = now.far.greaterThan(0.5);
      const sharp = select(star, now.size.mul(u.dot), now.size.mul(perUnit).mul(u.dotGrow)).toVar();
      const soft = select(star, float(0), min(abs(float(1).div(away).sub(float(1).div(u.focus))).mul(u.aperture).div(u.pixel), u.widest)).toVar();
      const least = u.dot.mul(0.55);
      const radius = max(sqrt(sharp.mul(sharp).add(soft.mul(soft))), least).toVar();
      const given = min(sharp.mul(sharp).add(0.04).div(radius.mul(radius)), 1).toVar();
      const lying = length(along);
      const spread = radius.add(lying).div(radius.add(max(min(long, u.longest), lying)));

      const paper = select(u.flood.greaterThan(0.0005).and(u.window.lessThan(0.9995)), paperAt(turnBy(centre.sub(u.shift).mul(u.plane), u.rolled), u, maps.rough), float(0)).toVar();
      const share = u.share;
      const amount = now.light.mul(given).mul(share).toVar();
      const out = max(abs(centre.x).mul(half.x).sub(half.x), abs(centre.y).mul(half.y).sub(half.y)).greaterThan(radius.add(min(long, u.longest)));
      const hidden = A.z.lessThan(0.05).or(B.z.lessThan(0.05)).or(out).or(amount.lessThan(1e-5));
      this.spot.element(i).assign(vec4(centre, stroke));
      this.look.element(i).assign(vec4(select(hidden, float(0), radius), amount.mul(spread).mul(paper.oneMinus()).mul(max(now.inky, 0).oneMinus()).mul(select(star, float(-1), float(1))), amount.mul(paper).mul(now.inky.add(1).clamp(0, 1)), 0));
    })();
  }

  build(u, { bent }) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const spot = this.spot.toAttribute(), look = this.look.toAttribute();
    const material = new NodeMaterial();
    const radius = look.x, long = length(spot.zw);
    const grown = radius.add(0.75); // room for a soft edge
    const local = varying(vec2(positionGeometry.x.mul(long.add(grown)), positionGeometry.y.mul(grown)), "vLocal");
    const shape = varying(vec2(long, radius), "vShape");
    const amount = varying(Fn(() => {
      const light = look.y.toVar();
      // Stars go out behind the gas and the hole. The tracer left how clear the way is.
      If(light.lessThan(0), () => {
        const at = spot.xy.mul(vec2(0.5, -0.5)).add(0.5);
        light.assign(light.negate().mul(texture(bent, at).level(0).y));
      });
      return vec3(light, look.z, look.w);
    })(), "vAmount");
    material.vertexNode = Fn(() => {
      const along = select(long.greaterThan(0.01), spot.zw.div(max(long, 0.001)), vec2(1, 0));
      const side = vec2(along.y.negate(), along.x);
      const at = along.mul(positionGeometry.x.mul(long.add(grown))).add(side.mul(positionGeometry.y.mul(grown)));
      return vec4(select(radius.lessThanEqual(0), vec2(3), spot.xy.add(at.div(u.screen.mul(0.5)))), 0.5, 1);
    })();
    material.fragmentNode = Fn(() => {
      const past = max(abs(local.x).sub(shape.x), 0);
      const d = length(vec2(past, local.y)).div(shape.y.add(0.7));
      const edge = pow(max(float(1).sub(d.mul(d)), 0), mix(float(1.6), float(0.9), smoothstep(3, 9, shape.y)));
      const inked = smoothstep(1, 0.6, d); // ink has a hard edge, light does not
      return vec4(amount.x.mul(edge), amount.z.mul(edge), amount.y.mul(inked), 0);
    })();
    material.transparent = true;
    material.depthTest = material.depthWrite = false;
    material.blending = CustomBlending;
    material.blendEquation = AddEquation;
    material.blendSrc = material.blendDst = material.blendSrcAlpha = material.blendDstAlpha = OneFactor;
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.count = this.count;
    this.scene = new Scene();
    this.scene.add(this.mesh);
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
}
