// Every particle, in every chapter.
//
// where() answers one question: where is particle i, at this scroll position and this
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
import { REACH } from "./galaxy.js";
import { STEPS, TURNS } from "./threads.js";
import { BURST } from "./timeline.js";

export const FULL = 524288; // the count the brightness is tuned for
const TAU = Math.PI * 2;
const LINE = 36; // half the length of the line of dust
const CAGE = 6.6; // size of the attractor

// Slow start, long settling: 0 at a, 1 at a + b.
const settleIn = (a, b, x) => { const t = clamp(x.sub(a).div(b), 0, 1).toVar(); return t.mul(t).mul(t).mul(t.mul(t.mul(6).sub(15)).add(10)); };
const turnBy = (v, a) => { const c = cos(a), s = sin(a); return vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c))); };

export class Particles {
  constructor({ count, u, lens, maps }) {
    this.count = count;
    this.home = instancedArray(count, "vec4"); // place in the galaxy
    this.spot = instancedArray(count, "vec4"); // on screen: centre, half stroke
    this.look = instancedArray(count, "vec2"); // radius, light
    this.settle = this.buildHomes(maps).compute(count);
    this.place = this.buildPlace(u, lens, maps).compute(count);
    this.build(u, maps);
  }

  setCount(count) {
    this.place.count = count;
    this.mesh.count = count;
  }

  // Done once: a place in the galaxy for every particle, with more of them where it is
  // bright. Each one looks at a handful of random places and keeps one, by brightness.
  buildHomes({ galaxy }) {
    return Fn(() => {
      const best = vec4(0).toVar(), sum = float(1e-6).toVar();
      Loop({ start: int(0), end: int(14), type: "int", condition: "<" }, ({ i }) => {
        const h = rand4(instanceIndex, uint(i).add(uint(200))).toVar();
        const r = pow(h.x, 0.75).mul(REACH), a = h.y.mul(TAU);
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

  // Where is it? `s` is the moment asked about: { fast, slow, time, clock, wind }.
  where(i, s, u, { rough, paths }) {
    const kind = float(uint(i).mul(uint(2654435769))).mul(1 / 4294967296).toVar(); // golden ratio steps, exact for any count
    const isStar = kind.greaterThanEqual(0.725);
    // Its rank, from the middle of the line to the ends. One stretch of ranks makes a ring of
    // the disc, and later that ring is one thread.
    const rank = select(isStar, kind.sub(0.725).div(0.26), kind.div(0.725)).toVar();
    const ring = floor(rank.mul(u.threads)).toVar(), run = fract(rank.mul(u.threads)).toVar();
    const a = rand4(i, 1).toVar(), b = rand4(i, 2).toVar(), c = rand4(i, 3).toVar();
    const g = bell(rand4(i, 4).xy).toVar();
    // Heavy particles follow the scroll later than light ones.
    const q = mix(s.fast, s.slow, c.w).toVar();
    const time = s.time;

    const pos = vec3(0).toVar(), lie = vec3(0).toVar();
    const size = float(0.03).toVar(), light = float(0).toVar(), far = float(0).toVar();
    const drift = (at, speed) => rough.sample(at.add(vec2(time.mul(speed), time.mul(speed * 0.73)))).level(0).sub(0.5);

    // Loose dust hangs in the air around the camera in every chapter.
    If(kind.greaterThanEqual(0.985), () => {
      const box = vec3(34, 34, 26);
      const float3 = vec3(a.xyz).add(vec3(time.mul(b.x.sub(0.5)).mul(0.012), time.mul(b.y.sub(0.3)).mul(0.014), time.mul(b.z.sub(0.5)).mul(0.01)));
      pos.assign(u.eye.add(u.ahead.mul(12)).add(fract(float3.sub(u.eye.div(box))).sub(0.5).mul(box)));
      pos.addAssign(drift(pos.xy.mul(0.02), 0.004).xyz.mul(2));
      size.assign(pow(c.x, 6).mul(0.035).add(0.005));
      // In shoals, not evenly spread.
      const shoal = smoothstep(0.52, 0.8, rough.sample(pos.xy.mul(0.013).add(pos.z.mul(0.02))).level(0).w);
      light.assign(pow(c.y, 4).mul(0.55).add(0.05).mul(shoal).mul(smoothstep(0, 3, time.sub(b.w.mul(2)))));
    }).Else(() => {
      const core = a.w.lessThan(0.2), strand = core.not().and(a.w.lessThan(0.93));
      const group = floor(rank.mul(1500)).toVar();
      const h = rand4(uint(group), 21).toVar(); // the wisp it belongs to
      const side = select(select(strand, fract(h.x.mul(61)), a.x).lessThan(0.5), float(-1), float(1)).toVar();
      const seat = select(strand, group.add(h.x).div(1500), rank).toVar(); // 0 in the middle, 1 at the end
      // Grains creep along the line toward the middle, where they are lost, and start again.
      const reached = fract(seat.sub(select(strand, float(0), time.mul(c.z.mul(0.005).add(0.0035))))).toVar();
      const along = reached.mul(side).toVar();
      const kept = select(strand, float(1), smoothstep(0, 0.02, reached).mul(smoothstep(1, 0.96, reached))).toVar();

      // 1 · Dust, drawn together into a line.
      If(q.lessThan(2.3), () => {
        const x0 = along.mul(LINE).toVar();
        const glow = float(0).toVar(), grain = float(0.012).toVar();
        const sag = (x) => rough.sample(vec2(x.mul(0.006).add(time.mul(0.006)), 0.27)).level(0).x.sub(0.5).mul(0.5);
        If(core, () => {
          const n = rough.sample(vec2(x0.mul(0.045), time.mul(0.01))).level(0).toVar();
          pos.assign(vec3(x0, g.x.mul(pow(max(n.y, 0), 3).mul(0.13).add(0.008)).add(sag(x0)), g.y.mul(0.05)));
          glow.assign(pow(max(n.x, 0), 3).mul(0.14).add(0.006).mul(pow(c.y, 3).mul(2.4).add(0.3)));
          grain.assign(pow(c.x, 6).mul(0.018).add(0.0095));
        }).ElseIf(strand, () => {
          // Threads of powder that peel off the line and are carried away.
          const h2 = rand4(uint(group), 22).toVar();
          const age = fract(b.y.add(time.mul(h.w.mul(0.012).add(0.006)))).toVar();
          const way = select(h.y.lessThan(0.5), float(-1), float(1));
          const reach = pow(h.z, 3.4).mul(11).add(0.8).mul(age).toVar();
          const at = vec2(x0, sag(x0)).toVar();
          Loop({ start: int(0), end: int(7), type: "int", condition: "<", name: "n" }, () => {
            const v = rough.sample(at.mul(vec2(0.021, 0.034)).add(vec2(h2.x.mul(0.05), time.mul(0.0035)))).level(0).xy.sub(0.5);
            at.addAssign(v.mul(vec2(3.6, 1.9)).add(vec2(h2.y.mul(1.5).add(0.25), way.mul(0.34))).mul(reach.div(7)));
          });
          const loose = age.mul(age).mul(0.16).add(0.006);
          pos.assign(vec3(at.add(g.mul(loose)), h2.z.sub(0.5).mul(reach).mul(1.6)));
          glow.assign(pow(age.oneMinus(), 1.7).mul(smoothstep(0, 0.02, age)).mul(pow(h2.w, 2.4).mul(0.42).add(0.035)).mul(pow(c.y, 2).mul(1.6).add(0.3)));
          grain.assign(pow(c.x, 8).mul(0.022).add(0.0095));
        }).Else(() => {
          const spread = pow(log(max(a.z, 1e-5)).negate(), 1.9).mul(select(b.x.lessThan(0.5), float(-0.5), float(0.5)));
          const n = drift(vec2(x0.mul(0.02), a.y.mul(0.3)), 0.005);
          pos.assign(vec3(x0.add(n.x.mul(3)), spread.add(n.y.mul(abs(spread))).add(sag(x0)), g.y.mul(abs(spread)).mul(0.6)));
          glow.assign(pow(c.y, 5).mul(0.6).add(0.03));
          grain.assign(pow(c.x, 8).mul(0.03).add(0.01));
        });
        // Arriving: out of the dark, slower and slower.
        const age = clamp(time.sub(b.z.mul(1.5)).div(b.y.mul(2.8).add(2.2)), 0, 1).toVar();
        const left = pow(age.oneMinus(), 3.2).toVar();
        const from = rough.sample(vec2(a.x, a.z)).level(0).sub(0.5);
        pos.addAssign(vec3(g.x.mul(5), g.y.mul(9), c.z.sub(0.5).mul(22)).add(from.xyz.mul(16)).mul(left));
        size.assign(grain);
        light.assign(glow.mul(kept).mul(smoothstep(0, 0.16, age)).mul(left.mul(4).add(1)));
        // The line steps back where the words are.
        light.mulAssign(mix(float(1), u.hush, smoothstep(u.gap.add(1.6), u.gap.sub(0.8), abs(x0)).mul(smoothstep(0.001, 0.2, u.gap))));
      });

      // 2 · Gravity winds the line up: the inside turns faster than the outside, so a
      // straight line becomes a spiral, and the spiral a disc.
      If(q.greaterThan(0.15).and(q.lessThan(select(isStar, float(2.3), float(BURST)))), () => {
        const r0 = length(pos.xy).toVar(), t0 = atan(pos.y, pos.x.add(1e-6)).toVar();
        const orbit = (x) => pow(abs(x), 2.1).mul(27).add(3);
        // Kepler's law, softened in the middle so that the line bends instead of breaking.
        const omega = (x, soft) => sqrt(float(0.5).div(pow(x.mul(x).add(soft), 1.5)));
        const home = orbit(seat.add(a.z.sub(0.5).mul(0.04))).toVar();
        const near = mix(orbit(reached.add(a.z.sub(0.5).mul(0.04))), home, smoothstep(1.1, 1.75, q)).toVar();
        const w = settleIn(home.mul(0.014).add(b.w.mul(0.2)).add(0.2), 1.15, q).toVar();
        const r = mix(r0, near, w).toVar();
        const omegaNow = omega(r, smoothstep(1.4, 0.3, q).mul(4).add(0.4)).toVar();
        // Wound up, the grains of a ring stand in order, each a little farther around.
        const goal = run.mul(TAU * TURNS).add(ring.mul(2.4)).toVar();
        const start = select(side.lessThan(0), float(Math.PI), float(0));
        const spread = settleIn(b.w.mul(0.35).add(0.9), 0.78, q);
        const wound = t0.add(wrapAngle(start.sub(t0)).add(wrapAngle(goal.sub(start).sub(omega(home, 0.4).mul(300)))).mul(spread)).add(omegaNow.mul(s.wind));
        const turn = select(q.lessThan(2.3), wound, goal)
          .add(wrapAngle(omega(orbit(ring.add(0.5).div(u.threads)), 0.4).mul(s.clock)).mul(u.unwind)).toVar();
        pos.assign(vec3(cos(turn).mul(r), sin(turn).mul(r), mix(pos.z, g.x.mul(near).mul(0.016), w)));
        lie.assign(vec3(sin(turn).negate(), cos(turn), 0).mul(r.mul(omegaNow).mul(0.62).mul(smoothstep(0.35, 1, w))));
        // Once the gas glows by itself, only sparks are left of the dust.
        const spark = pow(max(c.y, 1e-5), -0.8).mul(0.0011).min(0.7);
        const lit = smoothstep(b.w.mul(0.4).add(0.9), b.w.mul(0.4).add(1.5), q);
        size.assign(mix(size, float(0.0062), lit));
        light.assign(mix(light.mul(w.mul(1.5).add(1)), spark.mul(pow(float(3).div(near), 1.15)).mul(1.6), lit));
      });

      // About a quarter is thrown clear while the rest falls in: the stars behind it all.
      If(isStar, () => {
        // More of them, and fainter ones, along the band of the sky.
        const axis = normalize(vec3(0.42, 0.55, 0.72));
        const z = select(a.w.lessThan(0.55), g.x.mul(0.2), a.y.mul(2).sub(1)).toVar();
        const e = normalize(cross(axis, vec3(0, 0, 1))).toVar(), f = cross(axis, e);
        const ring = sqrt(max(float(1).sub(z.mul(z)), 0.0001)), turn = a.z.mul(TAU);
        const way = normalize(axis.mul(z).add(e.mul(cos(turn)).add(f.mul(sin(turn))).mul(ring))).toVar();
        const magnitude = pow(b.x, 60);
        const wide = magnitude.mul(0.9).add(0.36);
        const shine = magnitude.mul(5).add(pow(b.y, 9).mul(0.3)).add(0.014).mul(sin(time.mul(b.z.mul(2.4).add(0.7)).add(b.w.mul(40))).mul(0.16).add(1));
        const w = settleIn(b.w.mul(0.55).add(0.32), 1.35, q).toVar();
        If(w.greaterThan(0.9999), () => {
          far.assign(1);
          lie.assign(vec3(0));
          pos.assign(way);
          size.assign(wide);
          light.assign(shine);
        }).Else(() => {
          pos.addAssign(way.mul(exp(w.mul(11.5)).sub(1)));
          const there = smoothstep(0, 0.4, w).toVar();
          lie.mulAssign(smoothstep(0.08, 0, w));
          size.assign(mix(size, wide.mul(u.dot).mul(u.pixel).mul(length(pos.sub(u.eye))), there));
          light.assign(mix(light, shine, there));
          far.assign(there.mul(0.99));
        });
      }).Else(() => {
        // 3 · Each ring of the disc lifts out of its plane and becomes one long thread of the
        // attractor. Then the threads are wound up into a point.
        If(q.greaterThan(BURST - 1.55).and(q.lessThan(BURST)), () => {
          const own = rand4(uint(ring), 31).toVar();
          const here = fract(run.add(time.mul(0.0024)).add(own.z)).toVar();
          const at = here.mul(STEPS - 2).toVar(), j = floor(at).toVar();
          const p0 = textureLoad(paths, ivec2(j, ring), 0).xy.toVar(), p1 = textureLoad(paths, ivec2(j.add(1), ring), 0).xy.toVar();
          const thread = mix(p0, p1, fract(at)).sub(vec2(0, 0.62)).mul(CAGE).toVar();
          const w = settleIn(own.x.mul(0.34).add(rank.mul(0.12)).add(BURST - 1.52), 0.72, q).toVar();
          const r0 = length(pos.xy).toVar(), t0 = atan(pos.y, pos.x.add(1e-6)).toVar();
          const tight = settleIn(own.y.mul(0.16).add(BURST - 0.75), 0.56, q).oneMinus().mul(0.9995).add(0.0005).toVar();
          const turn = t0.add(log(tight).mul(-1.15)).toVar(); // the smaller, the faster it turns
          const r = mix(r0, thread.x.add(g.x.mul(0.02)), w).toVar();
          const out = vec3(cos(turn), sin(turn), 0).toVar(), round = vec3(sin(turn).negate(), cos(turn), 0).toVar();
          pos.assign(out.mul(r).add(vec3(0, 0, mix(pos.z, thread.y.add(g.y.mul(0.02)), w))).mul(tight));
          // Grain after grain, each stroke reaches the next: together they draw the thread.
          const slope = p1.sub(p0).mul(CAGE * (STEPS - 2)).toVar();
          const drawn = out.mul(slope.x).add(round.mul(r.mul(TAU * TURNS))).add(vec3(0, 0, slope.y)).mul(u.reach);
          lie.assign(mix(round.mul(length(lie)), drawn, w).mul(tight));
          size.assign(mix(size, float(0.011), w));
          // Light runs along the threads.
          const comet = pow(fract(here.mul(floor(own.w.mul(4)).add(3)).sub(time.mul(0.05)).add(own.x)), 14);
          const depth = exp(dot(pos, u.ahead).mul(-0.11));
          const ends = smoothstep(0, 0.015, here).mul(smoothstep(1, 0.985, here));
          const shine = pow(own.w, 12).mul(0.05).add(0.0022).add(comet.mul(0.075)).mul(ends).mul(depth);
          light.assign(mix(light, shine, w).mul(mix(float(1), min(float(0.5).div(tight), 3), smoothstep(BURST - 0.8, BURST - 0.1, q))));
        });

        // 4 · Thrown out, and settling into the galaxy.
        If(q.greaterThanEqual(BURST), () => {
          const home = this.home.element(i).toVar();
          const age = q.sub(BURST).toVar();
          const spun = vec3(turnBy(home.xy, u.turn), home.z).toVar();
          const ball = vec3(g, bell(rand4(i, 5).xy).x).toVar();
          const way = normalize(vec3(spun.xy.mul(0.055), spun.z.mul(0.2)).add(ball.mul(0.75))).toVar();
          // Some directions are thrown harder: that makes the spikes and gaps of a real blast.
          const burst = rough.sample(vec2(atan(way.y, way.x).div(TAU).mul(2), way.z.mul(0.31).add(0.5))).level(0).toVar();
          const speed = pow(max(burst.x, 0.02), 2.2).mul(62).add(9).mul(b.y.mul(0.75).add(0.35));
          const blast = way.mul(speed.mul(float(1).sub(exp(age.mul(-6.5))))).toVar();
          const w = settleIn(b.w.mul(0.32).add(BURST + 0.14), 0.85, q).toVar();
          blast.assign(vec3(turnBy(blast.xy, w.mul(-1.4).add(age.mul(0.5))), blast.z));
          lie.assign(way.mul(speed).mul(exp(age.mul(-6.5)).mul(0.085).add(0.004)).mul(w.oneMinus()));
          pos.assign(mix(blast, spun, w));
          const young = home.w;
          // Stars are points. Very few are bright, and only light, not size, sets them apart.
          const far1 = length(spun.sub(u.eye)).toVar();
          const flux = pow(max(c.x, 1e-6), -0.86).mul(0.0042).min(9).mul(young.mul(1.4).add(1)).toVar();
          const dotSize = log(flux.mul(3).add(1)).mul(0.42).add(0.5).mul(u.dot).mul(u.pixel).mul(far1);
          size.assign(mix(float(0.02), dotSize, w));
          const shine = flux.mul(clamp(float(48).div(far1), 0.6, 2.4));
          // Shock fronts: the blast is torn into bright sheets with empty space between them.
          const sheet = rough.sample(way.xy.mul(0.62).add(way.z.mul(0.37)).add(speed.mul(0.004))).level(0).toVar();
          const torn = pow(max(float(1).sub(abs(sheet.x.sub(0.5)).mul(4.2)), 0), 3).mul(2.6).add(pow(max(sheet.y, 0), 4).mul(1.1)).add(0.05);
          light.assign(mix(exp(age.mul(-9)).mul(0.3).add(0.03).mul(pow(c.y, 5).mul(4).add(0.2)).mul(torn), shine, w));
        });
      });
    });
    return { pos, lie, size, light, far };
  }

  buildPlace(u, lens, maps) {
    return Fn(() => {
      const i = instanceIndex;
      const now = this.where(i, { fast: u.fast, slow: u.slow, time: u.time, clock: u.clock, wind: u.wind }, u, maps);
      const then = this.where(i, { fast: u.fastWas, slow: u.slowWas, time: u.timeWas, clock: u.clockWas, wind: u.windWas }, u, maps);
      const was = { eye: u.eyeWas, right: u.rightWas, up: u.upWas, ahead: u.aheadWas };
      const seen = (it, cam, eye) => { // a star at the end of its flight is infinitely far away
        const d = vec4(0, 0, 0, 1e4).toVar();
        If(it.far.greaterThan(0.995), () => { d.assign(vec4(lens.lookFar(it.pos, eye), 1e4)); }).Else(() => { d.assign(lens.look(it.pos, eye)); });
        return d;
      };
      const dirA = seen(now, u, u.eye), dirB = seen(then, was, was.eye), dirC = dirA.xyz.toVar();
      const away = dirA.w;
      const lies = length(now.lie).toVar(), part = min(float(0.03).mul(length(now.pos).add(1)).div(max(lies, 1e-5)), 1).toVar();
      If(lies.greaterThan(1e-5), () => { dirC.assign(lens.look(now.pos.add(now.lie.mul(part)), u.eye).xyz); });

      const A = onScreen(dirA.xyz, u).toVar(), B = onScreen(dirB.xyz, was).toVar(), C = onScreen(dirC, u).toVar();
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
      const sharp = select(now.far.greaterThan(0.995), now.size.mul(u.dot), now.size.mul(perUnit)).toVar();
      const soft = min(abs(float(1).div(away).sub(float(1).div(u.focus))).mul(u.aperture).div(u.pixel), u.widest).mul(now.far.oneMinus()).toVar();
      const least = u.dot.mul(0.55);
      const radius = max(sqrt(sharp.mul(sharp).add(soft.mul(soft))), least).toVar();
      const given = min(sharp.mul(sharp).add(0.04).div(radius.mul(radius)), 1);
      const lying = length(along);
      const spread = radius.add(lying).div(radius.add(max(min(long, u.longest), lying)));

      const amount = now.light.mul(given).mul(spread).mul(u.share).toVar();
      const out = max(abs(centre.x).mul(half.x).sub(half.x), abs(centre.y).mul(half.y).sub(half.y)).greaterThan(radius.add(min(long, u.longest)));
      const hidden = A.z.lessThan(0.05).or(B.z.lessThan(0.05)).or(out).or(amount.lessThan(1e-5));
      this.spot.element(i).assign(vec4(centre, stroke));
      // Less than nothing marks a star, which can be hidden by what is in front of it.
      this.look.element(i).assign(vec2(select(hidden, float(0), radius), amount.mul(select(now.far.greaterThan(0.5), float(-1), float(1)))));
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
      return light;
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
      // Long strokes thin out toward their ends, like a light that passed by.
      const fade = local.x.div(shape.x.add(shape.y).add(0.7));
      const tail = mix(float(1), pow(max(float(1).sub(fade.mul(fade)), 0), 1.3).mul(1.5), smoothstep(2, 9, shape.x));
      return vec4(amount.mul(edge).mul(tail), 0, 0, 0);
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
