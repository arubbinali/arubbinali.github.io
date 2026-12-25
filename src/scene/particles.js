// Every particle there is.
//
// One question is answered for each of them: where is particle i, at this scroll position
// and this time? It is asked twice per frame, for now and for a moment ago, and the particle
// is drawn as a stroke between the two answers. Nothing is remembered from frame to frame.
import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, Mesh, NodeMaterial, OneFactor, Scene, OrthographicCamera,
} from "three/webgpu";
import {
  Fn, If, Loop, abs, atan, clamp, cos, cross, dot, exp, float, floor, fract, instanceIndex, instancedArray, int, length, log, max, min, mix,
  normalize, positionGeometry, pow, select, sin, smoothstep, sqrt, storage, uint, uniform, varying, vec2, vec3, vec4, vertexIndex,
} from "three/tsl";
import { bell, rand4, wrapAngle } from "./random.js";

export const FULL = 524288; // the count the brightness is tuned for
const TAU = Math.PI * 2;
const LINE = 36; // half the length of the line of dust
const TURNS = 32; // of the grains of one ring, one behind the other

// Slow start, long settling: 0 at a, 1 at a + b.
const settleIn = (a, b, x) => { const t = clamp(x.sub(a).div(b), 0, 1).toVar(); return t.mul(t).mul(t).mul(t.mul(t.mul(6).sub(15)).add(10)); };
const orbit = (x) => pow(abs(x), 2.1).mul(27).add(3);
// Kepler's law, softened in the middle so that the line bends instead of breaking.
const omega = (r, soft) => sqrt(float(0.5).div(pow(r.mul(r).add(soft), 1.5)));
const share = (i, step) => float(i.mul(uint(step))).mul(1 / 4294967296); // golden ratio steps, exact for any count
// The number of rounds is handed over while it runs. Known before, the driver would write
// the loop out round by round, and be busy with that for a long time.
const rounds = (n, name, body) => Loop({ start: int(0), end: typeof n === "number" ? uniform(n, "int") : n, type: "int", condition: "<", name }, body);

// A direction → place on screen (-1 … 1), z is the cosine to the axis: ≤ 0 is behind us.
const onScreen = (dir, cam) => Fn(() => {
  const z = dot(dir, cam.ahead).toVar();
  const x = dot(dir, cam.right).div(dot(cam.right, cam.right));
  const y = dot(dir, cam.up).div(dot(cam.up, cam.up));
  return vec3(vec2(x, y).div(max(z, 0.02)), z);
})();

// Who particle i is, whatever the time.
function whois(i, u) {
  const kind = share(i, 2654435769).toVar();
  const isStar = kind.greaterThanEqual(0.725);
  // Its rank, from the middle of the line to the ends. One stretch of ranks makes a
  // ring.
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
// { time, wind }, with the scroll at q for this grain.

// Loose dust hangs in the air around the camera.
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

// About a quarter is thrown clear while the rest falls in: the stars around it. More of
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

const SPARK = 0.0062;
const sparkle = (c, r) => pow(max(c.y, 1e-5), -0.8).mul(0.0011).min(0.7).mul(pow(float(3).div(r), 1.15)).mul(1.6);


// Dust, drawn together into a line. Then gravity winds the line up: the inside turns faster than
// the outside, so a straight line becomes a spiral.
const FIBRES = 9, RIBBONS = 6, HAIRS = 60;
function dust(grain, u, { rough, silk }) {
  const { isStar, ring, run, a, b, c, g } = grain, { fibre, veil, seat } = seatOf(grain);
  const side = select(a.x.lessThan(0.5), float(-1), float(1)).toVar();
  const home = orbit(seat.add(a.z.sub(0.5).mul(0.04))).toVar();
  // Which fibre of the thread, or which ribbon.
  const one = select(fibre, floor(a.y.mul(FIBRES)), floor(a.y.mul(RIBBONS)).add(40)).toVar(), own = rand4(uint(one), 51).toVar();
  const soft = (x, y) => silk.sample(vec2(x, y)).level(0).sub(0.5);
  return ({ time, wind, past }, q) => {
    const pos = vec3(0).toVar(), size = float(0.012).toVar(), light = float(0).toVar(), far = float(0).toVar(), lie = vec3(0).toVar();
    // Grains creep along the line toward the middle, where they are lost, and start again.
    const reached = fract(seat.sub(select(veil, time.mul(c.z.mul(0.0016).add(0.0006)), time.mul(c.z.mul(0.004).add(0.002))))).toVar();
    const kept = smoothstep(0, 0.003, reached).mul(smoothstep(1, 0.96, reached));
    const x0 = reached.mul(side).mul(LINE).toVar();
    const sag = soft(x0.mul(0.006).add(time.mul(0.003)), 0.27).x.mul(0.7).toVar();
    const open = (x) => smoothstep(u.gap.mul(0.55), u.gap.add(8), abs(x)).mul(0.88).add(0.12); // behind the words it stays together
    // Asked twice, here and a little farther along: a grain is a short stroke on its fibre. Where
    // it was a moment ago, only the place counts.
    const drawn = (body) => rounds(select(past, int(1), int(2)).toVar(), "far", ({ far: next }) => {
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
      const turn = t0.add(wrapAngle(start.sub(t0)).add(wrapAngle(goal.sub(start).sub(omega(home, 0.4).mul(300)))).mul(spread)).add(speed.mul(wind)).toVar();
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
export class Particles {
  constructor({ count, u, maps, bunch = 1 }) {
    this.count = count;
    this.bunch = bunch; // how many grains are handed over in one piece
    this.spot = instancedArray(count, "vec4"); // on screen: centre, half stroke
    this.look = instancedArray(count, "vec2"); // radius, light
    this.program = this.follow(u, maps).compute(count);
    this.build(u);
  }

  setCount(count) { this.program.count = count; this.mesh.count = Math.ceil(count / this.bunch); }

  follow(u, maps) {
    return Fn(() => {
      const grain = whois(instanceIndex, u);
      const now = { pos: vec3(0).toVar(), lie: vec3(0).toVar(), size: float(0.03).toVar(), light: float(0).toVar(), far: float(0).toVar() };
      const was = { pos: vec3(0).toVar(), far: float(0).toVar() };
      const keep = (into, it) => { for (const key of Object.keys(into)) if (it[key]) into[key].assign(it[key]); };
      const ask = (answer) => rounds(u.looks, "k", ({ k }) => {
        const past = int(k).equal(int(1)).toVar();
        const at = (key) => select(past, u[`${key}Was`], u[key]).toVar();
        // Heavy particles follow the scroll later than light ones.
        const it = answer({ time: at("time"), wind: at("wind"), past }, mix(at("fast"), at("slow"), grain.c.w).toVar());
        If(past, () => keep(was, it)).Else(() => keep(now, it));
      });
      If(grain.isMote, () => ask(motes(grain, u, maps))).Else(() => ask(dust(grain, u, maps)));
      If(u.looks.lessThan(2), () => keep(was, now));
      this.draw(grain, now, was, u);
    })();
  }

  // From the world to the screen: the stroke of one grain, and its light.
  draw({ i, isMote }, now, then, u) {
    const was = { right: u.rightWas, up: u.upWas, ahead: u.aheadWas };
    // Three places are looked at: where it is, where it was, and a little along its stroke.
    const lies = length(now.lie).toVar(), part = min(float(0.03).mul(length(now.pos).add(1)).div(max(lies, 1e-5)), 1).toVar();
    const dirA = vec4(0).toVar(), dirB = vec3(0).toVar(), dirC = vec3(0).toVar();
    rounds(3, "k", ({ k }) => {
      const past = int(k).equal(int(1)).toVar(), ahead = int(k).equal(int(2)).toVar();
      const eye = select(past, u.eyeWas, u.eye).toVar(), d = vec4(0, 0, 0, 1e4).toVar();
      const pos = select(past, then.pos, now.pos.add(select(ahead, now.lie.mul(part), vec3(0)))).toVar();
      // A star at the end of its flight is infinitely far away.
      If(select(past, then.far, now.far).greaterThan(0.995), () => { d.assign(vec4(pos, 1e4)); }).Else(() => { const way = pos.sub(eye).toVar(), long = max(length(way), 1e-4).toVar(); d.assign(vec4(way.div(long), long)); });
      If(past, () => { dirB.assign(d.xyz); }).ElseIf(ahead, () => { dirC.assign(d.xyz); }).Else(() => { dirA.assign(d); });
    });
    const away = dirA.w;
    const A = onScreen(dirA.xyz, u).toVar(), B = onScreen(dirB, was).toVar(), C = onScreen(dirC, u).toVar();
    const half = u.screen.mul(0.5);
    const moved = A.xy.sub(B.xy).mul(0.5).toVar();
    const centre = A.xy.sub(moved).add(u.shift).toVar();
    // The mark's own length.
    const along = C.xy.sub(A.xy).div(part).mul(half).toVar();
    along.mulAssign(min(float(1), u.longest.div(max(length(along), 1e-3))));
    const stroke = along.add(moved.mul(half)).toVar();
    const long = length(stroke).toVar();
    stroke.mulAssign(min(long, u.longest).div(max(long, 1e-3)));

    // Size on screen, plus the blur of being out of focus.
    const perUnit = float(1).div(u.pixel.mul(away));
    const sharp = select(now.far.greaterThan(0.995), now.size.mul(u.dot), now.size.mul(perUnit)).toVar();
    const soft = min(abs(float(1).div(away).sub(float(1).div(u.focus))).mul(u.aperture).div(u.pixel), u.widest).mul(now.far.oneMinus()).toVar();
    const least = max(u.dot.mul(u.fine), 0.45);
    const radius = max(sqrt(sharp.mul(sharp).add(soft.mul(soft))), least).toVar();
    const given = min(sharp.mul(sharp).add(0.04).div(radius.mul(radius)), 1);
    const lying = length(along);
    const spread = radius.add(lying).div(radius.add(max(long, lying))); // the faster, the fainter

    const amount = now.light.mul(given).mul(spread).mul(u.share).toVar();
    // Long and wide strokes are what keeps a graphics card busy. Above a certain size only
    // some are drawn, and they carry the light of the others. The loose motes are spared.
    const drawn = min(long, u.longest).add(radius).add(0.75).mul(radius.add(0.75)).mul(4);
    const keep = u.room.div(drawn).toVar(), draw = share(i, 3242174889).toVar();
    amount.mulAssign(select(isMote, float(1), smoothstep(draw, draw.mul(1.3).add(1e-4), keep).mul(max(float(1.12).div(keep), 1))));
    const out = max(abs(centre.x).mul(half.x).sub(half.x), abs(centre.y).mul(half.y).sub(half.y)).greaterThan(radius.add(min(long, u.longest)));
    const hidden = A.z.lessThan(0.05).or(B.z.lessThan(0.05)).or(out).or(amount.lessThan(1e-5));
    this.spot.element(i).assign(vec4(centre, stroke));
    this.look.element(i).assign(vec2(select(hidden, float(0), radius), amount));
  }

  build(u) {
    // A graphics card starts anew for every piece it is given, and that takes longer than to draw
    // a grain. So they come in bunches, where a shader may look a grain up by its number.
    const { bunch, count } = this, corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], sides = [0, 1, 2, 0, 2, 3];
    const times = (list, step) => Array.from({ length: bunch }, (_, i) => list.map((n) => n + i * step)).flat();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(times(corners, 0)), 3));
    geometry.setIndex(times(sides, 4));
    const which = instanceIndex.mul(uint(bunch)).add(vertexIndex.shiftRight(uint(2)));
    const [spot, look] = [[this.spot, "vec4"], [this.look, "vec2"]].map(([list, type]) => (bunch > 1 ? storage(list.value, type, count).toReadOnly().element(which) : list.toAttribute()));
    const material = new NodeMaterial();
    const radius = look.x, long = length(spot.zw);
    const grown = radius.add(0.75); // room for a soft edge
    const local = varying(vec2(positionGeometry.x.mul(long.add(grown)), positionGeometry.y.mul(grown)), "vLocal");
    const shape = varying(vec2(long, radius), "vShape");
    const amount = varying(look.y, "vAmount");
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
    this.mesh.count = Math.ceil(count / bunch);
    this.scene = new Scene();
    this.scene.add(this.mesh);
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
}
