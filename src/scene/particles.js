// Every particle, in every chapter.
//
// One question is answered for each of them: where is particle i, at this scroll position
// and this time? It is asked twice per frame, for now and for a moment ago, and the particle
// is drawn as a stroke between the two answers. Nothing is remembered from frame to frame.
//
// Three programs share the work, each for one stretch of the scroll: `dust` until the disc is
// complete, `disc` until the burst, `burst` from there on. Every grain follows the scroll at
// its own pace, so while it passes from one to the next both run, and each leaves the grains
// of the other alone. As one program it took the graphics driver seconds to build.
import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, Mesh, NodeMaterial, OneFactor, Scene, OrthographicCamera,
} from "three/webgpu";
import {
  Fn, If, Loop, abs, atan, clamp, cos, cross, dot, exp, float, floor, fract, instanceIndex, instancedArray, int, ivec2, length, log, max, min, mix,
  normalize, positionGeometry, pow, select, sin, smoothstep, sqrt, texture, textureLoad, uint, uniform, varying, vec2, vec3, vec4,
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
const COMPLETE = 2.3; // the disc: every grain has found its place

// Slow start, long settling: 0 at a, 1 at a + b.
const settleIn = (a, b, x) => { const t = clamp(x.sub(a).div(b), 0, 1).toVar(); return t.mul(t).mul(t).mul(t.mul(t.mul(6).sub(15)).add(10)); };
const turnBy = (v, a) => { const c = cos(a), s = sin(a); return vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c))); };
const orbit = (x) => pow(abs(x), 2.1).mul(27).add(3);
// Kepler's law, softened in the middle so that the line bends instead of breaking.
const omega = (r, soft) => sqrt(float(0.5).div(pow(r.mul(r).add(soft), 1.5)));
const share = (i, step) => float(i.mul(uint(step))).mul(1 / 4294967296); // golden ratio steps, exact for any count
// The number of rounds is handed over while it runs. Known before, the driver would write
// the loop out round by round, and be busy with that for a long time.
const rounds = (n, name, body) => Loop({ start: int(0), end: uniform(n, "int"), type: "int", condition: "<", name }, body);

// Who particle i is, whatever the time.
function whois(i, u) {
  const kind = share(i, 2654435769).toVar();
  const isStar = kind.greaterThanEqual(0.725);
  // Its rank, from the middle of the line to the ends. One stretch of ranks makes a ring of
  // the disc, and later that ring is one thread.
  const rank = select(isStar, kind.sub(0.725).div(0.26), kind.div(0.725)).toVar();
  const ring = floor(rank.mul(u.threads)).toVar(), run = fract(rank.mul(u.threads)).toVar();
  const a = rand4(i, 1).toVar(), b = rand4(i, 2).toVar(), c = rand4(i, 3).toVar();
  const g = bell(rand4(i, 4).xy).toVar();
  return { i, isMote: kind.greaterThanEqual(0.985), isStar, rank, ring, run, a, b, c, g };
}

// Its seat along the line, and the wisp it belongs to: 0 in the middle, 1 at the end.
function seatOf({ rank, a }) {
  const core = a.w.lessThan(0.2), strand = core.not().and(a.w.lessThan(0.93));
  const group = floor(rank.mul(1500)).toVar(), h = rand4(uint(group), 21).toVar();
  return { core, strand, group, h, seat: select(strand, group.add(h.x).div(1500), rank).toVar() };
}

// Each of these prepares what stays the same, and returns where the grain is at a moment
// { time, clock, wind }, with the scroll at q for this grain.

// Loose dust hangs in the air around the camera in every chapter.
function motes({ a, b, c }, u, { rough }) {
  const box = vec3(34, 34, 26), size = pow(c.x, 6).mul(0.035).add(0.005);
  return ({ time }) => {
    const at = vec3(a.xyz).add(vec3(time.mul(b.x.sub(0.5)).mul(0.012), time.mul(b.y.sub(0.3)).mul(0.014), time.mul(b.z.sub(0.5)).mul(0.01)));
    const pos = u.eye.add(u.ahead.mul(12)).add(fract(at.sub(u.eye.div(box))).sub(0.5).mul(box)).toVar();
    pos.addAssign(rough.sample(pos.xy.mul(0.02).add(vec2(time.mul(0.004), time.mul(0.00292)))).level(0).sub(0.5).xyz.mul(2));
    // In shoals, not evenly spread.
    const shoal = smoothstep(0.52, 0.8, rough.sample(pos.xy.mul(0.013).add(pos.z.mul(0.02))).level(0).w);
    return { pos, size, light: pow(c.y, 4).mul(0.55).add(0.05).mul(shoal).mul(smoothstep(0, 3, time.sub(b.w.mul(2)))) };
  };
}

// About a quarter is thrown clear while the rest falls in: the stars behind it all. More of
// them, and fainter ones, along the band of the sky. Which way, how wide, and how bright.
function star({ a, b, g }, time) {
  const axis = normalize(vec3(0.42, 0.55, 0.72));
  const z = select(a.w.lessThan(0.55), g.x.mul(0.2), a.y.mul(2).sub(1)).toVar();
  const e = normalize(cross(axis, vec3(0, 0, 1))).toVar(), f = cross(axis, e);
  const ring = sqrt(max(float(1).sub(z.mul(z)), 0.0001)), turn = a.z.mul(TAU);
  const pos = normalize(axis.mul(z).add(e.mul(cos(turn)).add(f.mul(sin(turn))).mul(ring))).toVar();
  const magnitude = pow(b.x, 60);
  const light = magnitude.mul(5).add(pow(b.y, 9).mul(0.3)).add(0.014).mul(sin(time.mul(b.z.mul(2.4).add(0.7)).add(b.w.mul(40))).mul(0.16).add(1));
  return { pos, size: magnitude.mul(0.9).add(0.36), light, far: float(1) };
}

// 1 · Dust, drawn together into a line. 2 · Gravity winds the line up: the inside turns faster
// than the outside, so a straight line becomes a spiral, and the spiral a disc.
function dust(grain, u, { rough }) {
  const { isStar, ring, run, a, b, c, g } = grain, { core, strand, group, h, seat } = seatOf(grain);
  const h2 = rand4(uint(group), 22).toVar();
  const side = select(select(strand, fract(h.x.mul(61)), a.x).lessThan(0.5), float(-1), float(1)).toVar();
  const home = orbit(seat.add(a.z.sub(0.5).mul(0.04))).toVar();
  return ({ time, clock, wind }, q) => {
    const pos = vec3(0).toVar(), size = float(0.012).toVar(), light = float(0).toVar(), far = float(0).toVar();
    // Grains creep along the line toward the middle, where they are lost, and start again.
    const reached = fract(seat.sub(select(strand, float(0), time.mul(c.z.mul(0.005).add(0.0035))))).toVar();
    const kept = select(strand, float(1), smoothstep(0, 0.02, reached).mul(smoothstep(1, 0.96, reached)));
    const x0 = reached.mul(side).mul(LINE).toVar();
    const sag = rough.sample(vec2(x0.mul(0.006).add(time.mul(0.006)), 0.27)).level(0).x.sub(0.5).mul(0.5).toVar();
    If(core, () => {
      const n = rough.sample(vec2(x0.mul(0.045), time.mul(0.01))).level(0).toVar();
      pos.assign(vec3(x0, g.x.mul(pow(max(n.y, 0), 3).mul(0.13).add(0.008)).add(sag), g.y.mul(0.05)));
      light.assign(pow(max(n.x, 0), 3).mul(0.14).add(0.006).mul(pow(c.y, 3).mul(2.4).add(0.3)));
      size.assign(pow(c.x, 6).mul(0.018).add(0.0095));
    }).ElseIf(strand, () => {
      // Threads of powder that peel off the line and are carried away.
      const age = fract(b.y.add(time.mul(h.w.mul(0.012).add(0.006)))).toVar();
      const way = select(h.y.lessThan(0.5), float(-1), float(1));
      const reach = pow(h.z, 3.4).mul(11).add(0.8).mul(age).toVar();
      const at = vec2(x0, sag).toVar();
      rounds(7, "n", () => {
        const v = rough.sample(at.mul(vec2(0.021, 0.034)).add(vec2(h2.x.mul(0.05), time.mul(0.0035)))).level(0).xy.sub(0.5);
        at.addAssign(v.mul(vec2(3.6, 1.9)).add(vec2(h2.y.mul(1.5).add(0.25), way.mul(0.34))).mul(reach.div(7)));
      });
      const loose = age.mul(age).mul(0.16).add(0.006);
      pos.assign(vec3(at.add(g.mul(loose)), h2.z.sub(0.5).mul(reach).mul(1.6)));
      light.assign(pow(age.oneMinus(), 1.7).mul(smoothstep(0, 0.02, age)).mul(pow(h2.w, 2.4).mul(0.42).add(0.035)).mul(pow(c.y, 2).mul(1.6).add(0.3)));
      size.assign(pow(c.x, 8).mul(0.022).add(0.0095));
    }).Else(() => {
      const spread = pow(log(max(a.z, 1e-5)).negate(), 1.9).mul(select(b.x.lessThan(0.5), float(-0.5), float(0.5))).toVar();
      const n = rough.sample(vec2(x0.mul(0.02).add(time.mul(0.005)), a.y.mul(0.3).add(time.mul(0.00365)))).level(0).sub(0.5);
      pos.assign(vec3(x0.add(n.x.mul(3)), spread.add(n.y.mul(abs(spread))).add(sag), g.y.mul(abs(spread)).mul(0.6)));
      light.assign(pow(c.y, 5).mul(0.6).add(0.03));
      size.assign(pow(c.x, 8).mul(0.03).add(0.01));
    });
    // Arriving: out of the dark, slower and slower.
    const age = clamp(time.sub(b.z.mul(1.5)).div(b.y.mul(2.8).add(2.2)), 0, 1).toVar();
    const left = pow(age.oneMinus(), 3.2).toVar();
    const from = rough.sample(vec2(a.x, a.z)).level(0).sub(0.5);
    pos.addAssign(vec3(g.x.mul(5), g.y.mul(9), c.z.sub(0.5).mul(22)).add(from.xyz.mul(16)).mul(left));
    light.mulAssign(kept.mul(smoothstep(0, 0.16, age)).mul(left.mul(4).add(1)));
    // The line steps back where the words are.
    light.mulAssign(mix(float(1), u.hush, smoothstep(u.gap.add(1.6), u.gap.sub(0.8), abs(x0)).mul(smoothstep(0.001, 0.2, u.gap))));

    const lie = vec3(0).toVar();
    If(q.greaterThan(0.15), () => {
      const r0 = length(pos.xy).toVar(), t0 = atan(pos.y, pos.x.add(1e-6)).toVar();
      const near = mix(orbit(reached.add(a.z.sub(0.5).mul(0.04))), home, smoothstep(1.1, 1.75, q)).toVar();
      const w = settleIn(home.mul(0.014).add(b.w.mul(0.2)).add(0.2), 1.15, q).toVar();
      const r = mix(r0, near, w).toVar(), speed = omega(r, smoothstep(1.4, 0.3, q).mul(4).add(0.4)).toVar();
      // Wound up, the grains of a ring stand in order, each a little farther around.
      const goal = run.mul(TAU * TURNS).add(ring.mul(2.4)), start = select(side.lessThan(0), float(Math.PI), float(0));
      const spread = settleIn(b.w.mul(0.35).add(0.9), 0.78, q);
      const wound = t0.add(wrapAngle(start.sub(t0)).add(wrapAngle(goal.sub(start).sub(omega(home, 0.4).mul(300)))).mul(spread)).add(speed.mul(wind));
      const turn = wound.add(wrapAngle(omega(orbit(ring.add(0.5).div(u.threads)), 0.4).mul(clock)).mul(u.unwind)).toVar();
      pos.assign(vec3(cos(turn).mul(r), sin(turn).mul(r), mix(pos.z, g.x.mul(near).mul(0.016), w)));
      lie.assign(vec3(sin(turn).negate(), cos(turn), 0).mul(r.mul(speed).mul(0.62).mul(smoothstep(0.35, 1, w))));
      const lit = smoothstep(b.w.mul(0.4).add(0.9), b.w.mul(0.4).add(1.5), q);
      size.assign(mix(size, float(SPARK), lit));
      light.assign(mix(light.mul(w.mul(1.5).add(1)), sparkle(c, near), lit));
    });

    If(isStar, () => {
      const { pos: way, size: wide, light: shine } = star(grain, time);
      const w = settleIn(b.w.mul(0.55).add(0.32), 1.35, q).toVar();
      If(w.greaterThan(0.9999), () => {
        far.assign(1); lie.assign(vec3(0)); pos.assign(way); size.assign(wide); light.assign(shine);
      }).Else(() => {
        pos.addAssign(way.mul(exp(w.mul(11.5)).sub(1)));
        const there = smoothstep(0, 0.4, w).toVar();
        lie.mulAssign(smoothstep(0.08, 0, w));
        size.assign(mix(size, wide.mul(u.dot).mul(u.pixel).mul(length(pos.sub(u.eye))), there));
        light.assign(mix(light, shine, there));
        far.assign(there.mul(0.99));
      });
    });
    return { pos, lie, size, light, far };
  };
}

// Once the gas of the disc glows by itself, only sparks are left of the dust.
const SPARK = 0.0062;
const sparkle = (c, r) => pow(max(c.y, 1e-5), -0.8).mul(0.0011).min(0.7).mul(pow(float(3).div(r), 1.15)).mul(1.6);

// 3 · Each ring of the disc lifts out of its plane and becomes one long thread of the
// attractor. Then the threads are wound up into a point.
function disc(grain, u, { paths }) {
  const { rank, ring, run, a, c, g } = grain, { seat } = seatOf(grain);
  const home = orbit(seat.add(a.z.sub(0.5).mul(0.04))).toVar();
  const own = rand4(uint(ring), 31).toVar();
  const goal = run.mul(TAU * TURNS).add(ring.mul(2.4)), pace = omega(orbit(ring.add(0.5).div(u.threads)), 0.4);
  const start = wrapAngle(goal).toVar(), speed = pace.toVar();
  return ({ time, clock }, q) => {
    const t0 = start.add(wrapAngle(speed.mul(clock)).mul(u.unwind)).toVar();
    const pos = vec3(cos(t0).mul(home), sin(t0).mul(home), g.x.mul(home).mul(0.016)).toVar();
    const lie = vec3(sin(t0).negate(), cos(t0), 0).mul(home.mul(omega(home, 0.4)).mul(0.62)).toVar();
    const size = float(SPARK).toVar(), light = sparkle(c, home).toVar();
    If(q.greaterThan(BURST - 1.55), () => {
      const here = fract(run.add(time.mul(0.0024)).add(own.z)).toVar();
      const at = here.mul(STEPS - 2).toVar(), j = floor(at).toVar();
      const p0 = textureLoad(paths, ivec2(j, ring)).xy.toVar(), p1 = textureLoad(paths, ivec2(j.add(1), ring)).xy.toVar();
      const thread = mix(p0, p1, fract(at)).sub(vec2(0, 0.62)).mul(CAGE).toVar();
      const w = settleIn(own.x.mul(0.34).add(rank.mul(0.12)).add(BURST - 1.52), 0.72, q).toVar();
      const tight = settleIn(own.y.mul(0.16).add(BURST - 0.75), 0.56, q).oneMinus().mul(0.9995).add(0.0005).toVar();
      const turn = t0.add(log(tight).mul(-1.15)).toVar(); // the smaller, the faster it turns
      const r = mix(home, thread.x.add(g.x.mul(0.02)), w).toVar();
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
      light.assign(mix(light, shine, w).mul(mix(float(1), min(float(0.5).div(tight), 9), smoothstep(BURST - 0.8, BURST - 0.1, q))));
    });
    return { pos, lie, size, light };
  };
}

// 4 · Thrown out, and settling into the galaxy.
const HAIRS = 12;
function burst({ i, rank, b, c, g }, u, { rough, homes }) {
  const home = homes.element(i).toVar();
  const spun = vec3(turnBy(home.xy, u.turn), home.z).toVar();
  const ball = vec3(g, bell(rand4(i, 5).xy).x).toVar();
  // The threads fly apart as long lines of ink. A few are far stronger than the rest, and
  // all of them curl at the head, like ink dropped into water.
  const strand = uint(floor(rank.mul(u.strands))).toVar(), along = fract(rank.mul(u.strands)).toVar();
  const own = rand4(strand, 41).toVar(), aim = bell(rand4(strand, 42).xy).toVar();
  const axis = normalize(vec3(aim, bell(rand4(strand, 43).xy).x.mul(0.6))).toVar();
  // At first it is a fine spray: a thread leaves as a tuft of hairs, which then run together.
  const hair = rand4(strand.mul(uint(HAIRS)).add(uint(floor(c.z.mul(HAIRS)))), 44).toVar();
  const speed = pow(own.x, 2.4).mul(60).add(own.z.mul(9)).add(5).toVar(), base = axis.xy.mul(0.5).add(axis.z.mul(0.31)).toVar();
  const head = pow(along, 14).toVar();
  // Stars are points. Very few are bright, and only light, not size, sets them apart.
  const away = length(spun.sub(u.eye)).toVar();
  const flux = pow(max(c.x, 1e-6), -0.86).mul(0.0042).min(9).mul(home.w.mul(1.4).add(1)).toVar();
  const wide = log(flux.mul(3).add(1)).mul(0.42).add(0.5).mul(u.dot).mul(u.pixel).mul(away).toVar();
  const shine = flux.mul(clamp(float(48).div(away), 0.6, 2.4)).toVar();
  const flare = pow(own.w, 4).mul(2.2).add(0.1).mul(smoothstep(0, 0.3, along)).mul(head.mul(1.2).add(0.35)).mul(c.y.mul(0.8).add(0.6)).toVar();
  return (moment, q, past) => {
    const age = q.sub(BURST).toVar(), slowed = float(1).sub(exp(age.mul(-6.5))).toVar(), curl = smoothstep(0, 0.42, age).toVar();
    const apart = pow(clamp(age.div(0.15).oneMinus(), 0, 1), 2).toVar(), way = axis.add(hair.xyz.sub(0.5).mul(apart).mul(0.55)).toVar();
    const quick = speed.mul(mix(float(1), hair.w.mul(1.1).add(0.35), apart)).toVar();
    const line = (t) => {
      const gone = quick.mul(pow(t, 0.8)).mul(slowed).toVar();
      const spot = base.add(vec2(gone.mul(0.011), gone.mul(0.007))).toVar();
      const bend = rough.sample(spot).level(0).yzw.sub(0.5).mul(1.1).add(rough.sample(spot.mul(2.3)).level(0).yzw.sub(0.5).mul(0.3));
      return way.add(bend.mul(curl).mul(t)).mul(gone);
    };
    const pos = line(along).toVar(), lie = vec3(0).toVar();
    const w = settleIn(own.y.mul(0.2).add(b.w.mul(0.12)).add(BURST + 0.14), 0.85, q).toVar();
    // Each stroke reaches for the next one along its thread, until the thread turns to powder.
    If(past.not().and(w.lessThan(0.006)), () => {
      const toNext = line(along.add(u.strands.mul(u.reach).div(u.threads).mul(mix(float(2), float(HAIRS * 1.5), sqrt(apart))))).sub(pos).mul(0.5).toVar();
      lie.assign(toNext.add(normalize(toNext.add(axis.mul(1e-6))).mul(speed).mul(exp(age.mul(-19)).mul(0.12))).mul(head.oneMinus()).mul(smoothstep(0.006, 0, w)));
    });
    pos.addAssign(ball.mul(head.mul(0.55).add(0.02)).mul(slowed));
    pos.assign(vec3(turnBy(pos.xy, w.mul(-1.4).add(age.mul(0.5))), pos.z));
    pos.assign(mix(pos, spun, w));
    // Where the hairs lie close together they share the light.
    const thin = mix(smoothstep(0.08, 0.21, age).mul(0.6).add(0.4), slowed.mul(length(pos).div(length(pos).add(6))), smoothstep(0, 0.3, apart));
    return { pos, lie, size: mix(float(0.02), wide, w), light: mix(exp(age.mul(-8)).mul(0.42).add(0.1).mul(flare).mul(thin), shine, w) };
  };
}

const PARTS = [
  { form: dust, from: -1, to: COMPLETE },
  { form: disc, from: COMPLETE, to: BURST },
  { form: burst, from: BURST, to: 99 },
];

export class Particles {
  constructor({ count, u, lens, maps }) {
    this.count = count;
    this.home = instancedArray(count, "vec4"); // place in the galaxy
    this.spot = instancedArray(count, "vec4"); // on screen: centre, half stroke
    this.look = instancedArray(count, "vec2"); // radius, light
    this.settle = this.buildHomes(maps).compute(count);
    this.parts = PARTS.map((part) => ({ ...part, program: this.buildPart(part, u, lens, { ...maps, homes: this.home }).compute(count) }));
    this.build(u, maps);
  }

  setCount(count) {
    for (const { program } of this.parts) program.count = count;
    this.mesh.count = count;
  }

  // The programs with something to do while the grains are spread between a and b.
  running(a, b) {
    const low = Math.min(a, b) - 1e-3, high = Math.max(a, b) + 1e-3;
    return this.parts.filter((part) => high >= part.from && low < part.to).map((part) => part.program);
  }

  // Done once: a place in the galaxy for every particle, with more of them where it is
  // bright. Each one looks at a handful of random places and keeps one, by brightness.
  buildHomes({ galaxy }) {
    return Fn(() => {
      const best = vec4(0).toVar(), sum = float(1e-6).toVar();
      rounds(14, "i", ({ i }) => {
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

  buildPart({ form, from, to }, u, lens, maps) {
    return Fn(() => {
      const grain = whois(instanceIndex, u);
      // Heavy particles follow the scroll later than light ones.
      const place = (fast, slow) => mix(fast, slow, grain.c.w);
      const here = place(u.fast, u.slow).toVar();
      If(here.greaterThanEqual(from).and(here.lessThan(to)), () => {
        const now = { pos: vec3(0).toVar(), lie: vec3(0).toVar(), size: float(0.03).toVar(), light: float(0).toVar(), far: float(0).toVar() };
        const was = { pos: vec3(0).toVar(), far: float(0).toVar() };
        const keep = (into, it) => { for (const key of Object.keys(into)) if (it[key]) into[key].assign(it[key]); };
        const ask = (answer) => rounds(2, "k", ({ k }) => {
          const past = int(k).equal(int(1)).toVar();
          const at = (key) => select(past, u[`${key}Was`], u[key]).toVar();
          const it = answer({ time: at("time"), clock: at("clock"), wind: at("wind") }, clamp(place(at("fast"), at("slow")), from, to - 1e-4).toVar(), past);
          If(past, () => keep(was, it)).Else(() => keep(now, it));
        });
        const others = If(grain.isMote, () => ask(motes(grain, u, maps)));
        if (form === dust) others.Else(() => ask(dust(grain, u, maps)));
        else others.ElseIf(grain.isStar, () => { const it = star(grain, u.time); keep(now, it); keep(was, it); }).Else(() => ask(form(grain, u, maps)));
        this.draw(grain, now, was, u, lens);
      });
    })();
  }

  // From the world to the screen: the stroke of one grain, and its light.
  draw({ i, isMote }, now, then, u, lens) {
    const was = { right: u.rightWas, up: u.upWas, ahead: u.aheadWas };
    // Three places are looked at: where it is, where it was, and a little along its stroke.
    const lies = length(now.lie).toVar(), part = min(float(0.03).mul(length(now.pos).add(1)).div(max(lies, 1e-5)), 1).toVar();
    const dirA = vec4(0).toVar(), dirB = vec3(0).toVar(), dirC = vec3(0).toVar();
    rounds(3, "k", ({ k }) => {
      const past = int(k).equal(int(1)).toVar(), ahead = int(k).equal(int(2)).toVar();
      const eye = select(past, u.eyeWas, u.eye).toVar(), d = vec4(0, 0, 0, 1e4).toVar();
      const pos = select(past, then.pos, now.pos.add(select(ahead, now.lie.mul(part), vec3(0)))).toVar();
      // A star at the end of its flight is infinitely far away.
      If(select(past, then.far, now.far).greaterThan(0.995), () => { d.assign(vec4(lens.lookFar(pos, eye), 1e4)); }).Else(() => { d.assign(lens.look(pos, eye)); });
      If(past, () => { dirB.assign(d.xyz); }).ElseIf(ahead, () => { dirC.assign(d.xyz); }).Else(() => { dirA.assign(d); });
    });
    const away = dirA.w;
    const A = onScreen(dirA.xyz, u).toVar(), B = onScreen(dirB, was).toVar(), C = onScreen(dirC, u).toVar();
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
    const spread = radius.add(lying).div(radius.add(max(long, lying))); // the faster, the fainter

    // Over the galaxy, a lone grain right in front of the lens would look like dirt on it.
    const dirt = smoothstep(5, 12, soft.div(u.dot)).mul(u.galaxy).mul(0.9);
    const amount = now.light.mul(given).mul(spread).mul(u.share).mul(dirt.oneMinus()).toVar();
    // Long and wide strokes are what keeps a graphics card busy. Above a certain size only
    // some are drawn, and they carry the light of the others. The loose motes are spared.
    const drawn = min(long, u.longest).add(radius).add(0.75).mul(radius.add(0.75)).mul(4);
    const keep = u.room.div(drawn).toVar(), draw = share(i, 3242174889).toVar();
    amount.mulAssign(select(isMote, float(1), smoothstep(draw, draw.mul(1.3).add(1e-4), keep).mul(max(float(1.12).div(keep), 1))));
    const out = max(abs(centre.x).mul(half.x).sub(half.x), abs(centre.y).mul(half.y).sub(half.y)).greaterThan(radius.add(min(long, u.longest)));
    const hidden = A.z.lessThan(0.05).or(B.z.lessThan(0.05)).or(out).or(amount.lessThan(1e-5));
    this.spot.element(i).assign(vec4(centre, stroke));
    // Less than nothing marks a star, which can be hidden by what is in front of it.
    this.look.element(i).assign(vec2(select(hidden, float(0), radius), amount.mul(select(now.far.greaterThan(0.5), float(-1), float(1)))));
  }

  build(u, { behind }) {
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
        light.assign(light.negate().mul(behind.sample(at).level(0).y));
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
