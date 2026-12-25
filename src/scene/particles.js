// Every particle, in every chapter.
//
// One question is answered for each of them: where is particle i, at this scroll position
// and this time? It is asked twice per frame, for now and for a moment ago, and the particle
// is drawn as a stroke between the two answers. Nothing is remembered from frame to frame.
//
// Two programs share the work, each for one stretch of the scroll: `dust` until the disc is
// complete, `disc` from there on, all the way out into the galaxy. Every grain follows the scroll at
// its own pace, so while it passes from one to the next both run, and each leaves the grains
// of the other alone. As one program it took the graphics driver seconds to build.
import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, Mesh, NodeMaterial, OneFactor, Scene, OrthographicCamera,
} from "three/webgpu";
import {
  Fn, If, Loop, abs, atan, clamp, cos, cross, exp, float, floor, fract, instanceIndex, instancedArray, int, length, log, max, min, mix,
  normalize, positionGeometry, pow, select, sin, smoothstep, sqrt, texture, uint, uniform, varying, vec2, vec3, vec4,
} from "three/tsl";
import { onScreen } from "./lens.js";
import { bell, rand4, wrapAngle } from "./random.js";
import { REACH, WINDING } from "./galaxy.js";

export const FULL = 524288; // the count the brightness is tuned for
const TAU = Math.PI * 2;
const LINE = 36; // half the length of the line of dust
const TURNS = 32; // of the grains of one ring, one behind the other
const COMPLETE = 2.3; // the disc: every grain has found its place

// Slow start, long settling: 0 at a, 1 at a + b.
const settleIn = (a, b, x) => { const t = clamp(x.sub(a).div(b), 0, 1).toVar(); return t.mul(t).mul(t).mul(t.mul(t.mul(6).sub(15)).add(10)); };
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
  // the disc.
  const rank = select(isStar, kind.sub(0.725).div(0.26), kind.div(0.725)).toVar();
  const ring = floor(rank.mul(u.rings)).toVar(), run = fract(rank.mul(u.rings)).toVar();
  const a = rand4(i, 1).toVar(), b = rand4(i, 2).toVar(), c = rand4(i, 3).toVar();
  const g = bell(rand4(i, 4).xy).toVar();
  return { i, isMote: kind.greaterThanEqual(0.985), isStar, rank, ring, run, a, b, c, g };
}

// Its seat along the line: 0 in the middle, 1 at the end. And what it is part of there.
function seatOf({ rank, a }) {
  return { fibre: a.w.lessThan(0.2), veil: a.w.greaterThanEqual(0.2).and(a.w.lessThan(0.9)), seat: rank };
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
  const light = magnitude.mul(5).add(pow(b.y, 8).mul(0.42)).add(0.016).mul(sin(time.mul(b.z.mul(2.4).add(0.7)).add(b.w.mul(40))).mul(0.16).add(1));
  return { pos, size: magnitude.mul(0.9).add(0.36), light, far: float(1) };
}

// 1 · Dust, drawn together into a line. 2 · Gravity winds the line up: the inside turns faster
// than the outside, so a straight line becomes a spiral, and the spiral a disc.
const FIBRES = 9, RIBBONS = 6, HAIRS = 60;
function dust(grain, u, { rough, silk }) {
  const { isStar, ring, run, a, b, c, g } = grain, { fibre, veil, seat } = seatOf(grain);
  const side = select(a.x.lessThan(0.5), float(-1), float(1)).toVar();
  const home = orbit(seat.add(a.z.sub(0.5).mul(0.04))).toVar();
  // Which fibre of the thread, or which ribbon.
  const one = select(fibre, floor(a.y.mul(FIBRES)), floor(a.y.mul(RIBBONS)).add(40)).toVar(), own = rand4(uint(one), 51).toVar();
  const soft = (x, y) => silk.sample(vec2(x, y)).level(0).sub(0.5);
  return ({ time, clock, wind }, q) => {
    const pos = vec3(0).toVar(), size = float(0.012).toVar(), light = float(0).toVar(), far = float(0).toVar(), lie = vec3(0).toVar();
    // Grains creep along the line toward the middle, where they are lost, and start again.
    const reached = fract(seat.sub(select(veil, time.mul(c.z.mul(0.0016).add(0.0006)), time.mul(c.z.mul(0.004).add(0.002))))).toVar();
    const kept = smoothstep(0, 0.003, reached).mul(smoothstep(1, 0.96, reached));
    const x0 = reached.mul(side).mul(LINE).toVar();
    const sag = soft(x0.mul(0.006).add(time.mul(0.003)), 0.27).x.mul(0.7).toVar();
    const open = (x) => smoothstep(u.gap.mul(0.55), u.gap.add(8), abs(x)).mul(0.88).add(0.12); // behind the words it stays together
    // Asked twice, here and a little farther along: a grain is a short stroke on its fibre.
    const drawn = (body) => rounds(2, "far", ({ far: next }) => {
      const x = x0.add(select(int(next).equal(int(1)), u.hair, float(0))).toVar();
      const twist = soft(x.mul(0.0095).sub(time.mul(0.002)), 0.61).toVar();
      const at = body(x, twist, pow(twist.y.mul(1.7).add(0.5).max(0), 2.6).mul(2.2).mul(open(x)).add(0.015).toVar());
      If(int(next).equal(int(1)), () => { lie.assign(at.sub(pos)); }).Else(() => { pos.assign(at); });
    });
    If(fibre, () => {
      // The thread is spun of fibres. They run together, and apart again.
      drawn((x, twist, loose) => {
        const n = soft(x.mul(0.016).add(own.x), own.y.add(time.mul(0.0016))), m = soft(x.mul(0.05).add(own.z), own.w.sub(time.mul(0.002)));
        return vec3(x, n.xy.mul(2.1).add(m.xy.mul(0.5)).mul(loose).add(g.mul(vec2(0.007, 0.02)))).add(vec3(0, sag, 0)).toVar();
      });
      const glint = pow(soft(x0.mul(0.03).add(time.mul(0.011)).add(own.x), own.w).z.add(0.5).max(0), 5).mul(9);
      light.assign(pow(c.y, 3).mul(2.4).add(0.35).mul(glint.add(0.5)).mul(0.028));
      size.assign(pow(c.x, 9).mul(0.012).add(0.0085));
    }).ElseIf(veil, () => {
      // Around it, ribbons of the finest fibres. They turn as they go, and where one is seen
      // from its edge, or folds, its fibres lie close and shine like silk.
      const hem = floor(b.y.mul(HAIRS)).toVar(), hair = rand4(uint(one.mul(HAIRS).add(hem)), 52).toVar();
      const s = hem.add(0.5).div(HAIRS).mul(2).sub(1).toVar(), shine = float(0).toVar(), broad = float(0).toVar();
      const free = c.z.greaterThan(0.78).toVar(), off = select(free, pow(c.z.sub(0.78).div(0.22), 3).mul(0.75), float(0)).toVar(); // these have come off
      drawn((x, twist, loose) => {
        const n = soft(x.mul(0.0105).add(own.x), own.y.add(time.mul(0.0013))).toVar(), m = soft(x.mul(0.018).add(own.z), own.w.add(s.mul(0.045)).sub(time.mul(0.0017))).toVar();
        const wide = pow(n.x.mul(1.8).add(0.64).max(0), 1.8).mul(2.7).add(0.08).mul(open(x)).toVar();
        const turn = own.x.mul(TAU).add(x.mul(own.y.mul(0.09).add(0.06))).add(n.y.mul(3.8)).add(time.mul(own.z.sub(0.5).mul(0.05))).toVar();
        const over = s.add(m.x.mul(2.1)).add(hair.x.sub(0.5).mul(0.05)).toVar(), deep = m.y.mul(1.8).toVar();
        const at = vec2(over.mul(cos(turn)).sub(deep.mul(sin(turn))), over.mul(sin(turn)).add(deep.mul(cos(turn)))).mul(wide).toVar();
        at.addAssign(n.zw.mul(loose.add(0.12)).mul(1.4));
        at.addAssign(g.mul(off.mul(wide.add(0.15)).add(0.005)));
        shine.assign(pow(m.z.mul(1.5).add(0.62).max(0), 3).mul(2).add(0.2)); broad.assign(wide);
        return vec3(x, at.x.add(sag), at.y).toVar();
      });
      lie.mulAssign(select(free, float(0), float(1)));
      light.assign(pow(hair.y, 3).mul(2.6).add(0.25).mul(shine).mul(pow(c.y, 3).mul(1.5).add(0.6)).mul(broad.mul(0.3).add(0.5)).mul(select(free, float(0.4), float(0.058))));
      size.assign(select(free, pow(c.x, 12).mul(0.02).add(0.0085), float(0.0075)));
    }).Else(() => {
      const spread = pow(log(max(a.z, 1e-5)).negate(), 1.9).mul(select(b.x.lessThan(0.5), float(-0.5), float(0.5))).toVar();
      const n = rough.sample(vec2(x0.mul(0.02).add(time.mul(0.005)), a.y.mul(0.3).add(time.mul(0.00365)))).level(0).sub(0.5);
      pos.assign(vec3(x0.add(n.x.mul(3)), spread.add(n.y.mul(abs(spread))).add(sag), g.y.mul(abs(spread)).mul(0.6)));
      light.assign(pow(c.y, 7).mul(0.8).add(0.03));
      size.assign(pow(c.x, 14).mul(0.03).add(0.0085));
    });
    // Before it is wound up, the pull draws it tight.
    const slack = smoothstep(0.2, 0.62, q).mul(-0.82).add(1).toVar();
    pos.assign(vec3(pos.x, pos.y.sub(sag).mul(slack).add(sag), pos.z.mul(slack)));
    lie.assign(vec3(lie.x, lie.yz.mul(slack)));
    // Arriving: out of the dark, slower and slower.
    const age = clamp(time.sub(b.z.mul(1.1)).div(b.y.mul(2).add(1.9)), 0, 1).toVar();
    const left = pow(age.oneMinus(), 3.2).toVar();
    const from = rough.sample(vec2(a.x, a.z)).level(0).sub(0.5);
    pos.addAssign(vec3(g.x.mul(5), g.y.mul(9), c.z.sub(0.5).mul(22)).add(from.xyz.mul(16)).mul(left));
    light.mulAssign(kept.mul(smoothstep(0, 0.16, age)).mul(left.mul(4).add(1)));
    // The line steps back where the words are.
    light.mulAssign(mix(float(1), u.hush, smoothstep(u.gap.add(1.6), u.gap.sub(0.8), abs(x0)).mul(smoothstep(0.001, 0.2, u.gap))));

    If(q.greaterThan(0.15), () => {
      const r0 = length(pos.xy).toVar(), t0 = atan(pos.y, pos.x.add(1e-6)).toVar();
      const near = mix(orbit(reached.add(a.z.sub(0.5).mul(0.04))), home, smoothstep(1.1, 1.75, q)).toVar();
      const w = settleIn(home.mul(0.014).add(b.w.mul(0.2)).add(0.2), 1.15, q).toVar();
      const r = mix(r0, near, w).toVar(), speed = omega(r, smoothstep(1.4, 0.3, q).mul(4).add(0.4)).toVar();
      // Wound up, the grains of a ring stand in order, each a little farther around.
      const goal = run.mul(TAU * TURNS).add(ring.mul(2.4)), start = select(side.lessThan(0), float(Math.PI), float(0));
      const spread = settleIn(b.w.mul(0.35).add(0.9), 0.78, q);
      const wound = t0.add(wrapAngle(start.sub(t0)).add(wrapAngle(goal.sub(start).sub(omega(home, 0.4).mul(300)))).mul(spread)).add(speed.mul(wind));
      const turn = wound.add(wrapAngle(omega(orbit(ring.add(0.5).div(u.rings)), 0.4).mul(clock)).mul(u.unwind)).toVar();
      pos.assign(vec3(cos(turn).mul(r), sin(turn).mul(r), mix(pos.z, g.x.mul(near).mul(0.016), w)));
      lie.assign(mix(lie.mul(smoothstep(0.2, 0, w)), vec3(sin(turn).negate(), cos(turn), 0).mul(r.mul(speed).mul(0.62)), smoothstep(0.35, 1, w)));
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

// 3 · The gas thins out, and every grain moves away along a spiral, to its own place in the
// galaxy. What was near the hole stays near the middle.
function disc(grain, u, { homes }) {
  const { i, ring, run, a, b, c, g } = grain, { seat } = seatOf(grain);
  const near = orbit(seat.add(a.z.sub(0.5).mul(0.04))).toVar(), pace = omega(orbit(ring.add(0.5).div(u.rings)), 0.4).toVar();
  const start = wrapAngle(run.mul(TAU * TURNS).add(ring.mul(2.4))).toVar();
  const home = homes.element(i).toVar();
  const far = max(length(home.xy), 0.05).toVar(), goal = atan(home.y, home.x.add(1e-6)).add(u.turn).toVar();
  const along = (r) => log(max(r, 0.5).div(4)).mul(-WINDING); // how an arm runs, see armAngle
  const arm = goal.sub(along(far)).toVar();
  // Stars are points. Very few are bright, and only light, not size, sets them apart.
  const spun = vec3(cos(goal).mul(far), sin(goal).mul(far), home.z).toVar();
  const away = length(spun.sub(u.eye)).toVar();
  const flux = pow(max(c.x, 1e-6), -0.84).mul(0.0052).min(7).mul(home.w.mul(1.4).add(1)).toVar();
  const wide = log(flux.mul(3).add(1)).mul(0.2).add(0.42).mul(u.dot).mul(u.pixel).mul(away).toVar();
  const shine = flux.mul(clamp(float(48).div(away), 0.6, 2.4)).toVar();
  const spark = sparkle(c, near).toVar();
  return ({ clock }, q) => {
    const t0 = start.add(wrapAngle(pace.mul(clock)).mul(u.unwind)).toVar();
    const w = settleIn(near.div(30).oneMinus().mul(0.3).add(b.w.mul(0.3)).add(3.05), 1.2, q).toVar();
    // The hole gets smaller, and the disc closes in around it.
    const r = exp(mix(log(near.sub(u.mass.oneMinus().mul(2.95)).max(0.06)), log(far), w)).toVar();
    // First each finds its arm, then it moves out along it.
    const found = smoothstep(0, 0.45, w).toVar();
    const turn = t0.add(wrapAngle(arm.add(along(r)).sub(t0)).mul(found)).toVar();
    const pos = vec3(cos(turn).mul(r), sin(turn).mul(r), mix(g.x.mul(near).mul(0.016), home.z, w)).toVar();
    const lie = vec3(sin(turn).negate(), cos(turn), 0).mul(near.mul(omega(near, 0.4)).mul(0.62)).mul(w.oneMinus()).toVar();
    // On the way they carry the light of the gas that is gone.
    const bright = u.carry.mul(smoothstep(0, 0.3, w)).mul(smoothstep(1, 0.7, w)).add(1);
    return { pos, lie, size: mix(float(SPARK), wide, smoothstep(0, 0.6, w)), light: mix(spark, shine, w).mul(bright) };
  };
}

const PARTS = [
  { form: dust, from: -1, to: COMPLETE },
  { form: disc, from: COMPLETE, to: 99 },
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
        if (form === dust) {
          others.Else(() => ask(dust(grain, u, maps)));
          // The dust has more grains than the rest. The extra ones hand their light over in time.
          const over = smoothstep(0.45, 0.95, here), base = float(grain.i).lessThan(u.base);
          now.light.mulAssign(select(base, mix(u.few, float(1), over), u.few.mul(over.oneMinus())));
        }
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
    const least = u.dot.mul(u.fine);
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
