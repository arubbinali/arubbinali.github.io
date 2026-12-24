// The black hole, traced per pixel.
//
// Light near a black hole travels in a plane through its centre, along a path
// r(φ). With u = 1/r that path obeys u'' = 3/2 r_s u² − u. For every pixel this
// starts at the camera, walks φ forward, and lands exactly on each point where the
// path meets the disc, so the disc edge stays razor sharp. A second equation is
// carried along (how u changes when the pixel moves a little), which gives the size
// of the pixel on the disc and keeps the fine gas from shimmering.
import {
  Break, Fn, If, Loop, PI, abs, atan, clamp, cos, cross, dot, exp, float, fract, int, length, log, max, min, mix,
  normalize, pow, screenUV, sign, sin, smoothstep, sqrt, texture, vec2, vec3, vec4,
} from "three/tsl";
import { foldSky } from "./noise.js";

export function traceHole({ gas, iris, sky, u, steps = 16, slices = 3 }) {
  const gasMap = texture(gas);
  const irisMap = texture(iris);
  const skyMap = texture(sky);

  // Gas at p, carried round by its orbit for `age`. The inside laps the outside, which
  // is what draws the gas out into streaks. `repeat` is how often the texture goes
  // round the hole; g1 and g2 say how far p moves from one pixel to the next.
  const gasAt = (p, g1, g2, r, repeat, age, shift, pitch) => {
    const omega = sqrt(float(0.5).div(r.mul(r).mul(r)));
    const lean = omega.mul(age).mul(1.5).add(pitch);
    const turns = repeat / (Math.PI * 2), rings = repeat / Math.PI;
    const out = p.div(r), side = vec2(out.y.negate(), out.x);
    const radius = log(r);
    const place = vec2(atan(p.y, p.x).sub(omega.mul(age)).add(radius.mul(pitch)).mul(turns), radius.mul(rings)).add(shift);
    const grad = (g) => {
      const dr = dot(out, g).div(r), da = dot(side, g).div(r);
      return vec2(da.add(lean.mul(dr)).mul(turns), dr.mul(rings));
    };
    return gasMap.sample(place).grad(grad(g1), grad(g2));
  };

  return Fn(() => {
    const ndc = vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2))).sub(u.shift);
    const dir = normalize(u.ahead.add(u.right.mul(ndc.x)).add(u.up.mul(ndc.y))).toVar();
    const eye = u.eye.sub(vec3(u.gaze, 0)).toVar(); // the iris moves with the gaze
    const far = length(eye).toVar();
    const e1 = eye.div(far).toVar();
    const ca = dot(dir, e1).negate().toVar();
    const across = dir.add(e1.mul(ca)).toVar();
    const sa = max(length(across), 1e-5).toVar();
    const e2 = across.div(sa).toVar();
    const e3 = cross(e1, e2).toVar();
    const m = u.mass;

    const u0 = float(1).div(far).toVar();
    const lapse = sqrt(float(1).sub(m.mul(u0))).toVar();
    const w = u0.toVar(); // 1/r
    const v = u0.mul(ca).div(sa).mul(lapse).toVar(); // dw/dφ
    const dw = float(0).toVar(); // the same two, per radian of view angle
    const dv = u0.div(sa.mul(sa)).mul(lapse).negate().toVar();
    const b = far.mul(sa).div(lapse).toVar(); // impact parameter

    const phi = float(0).toVar();
    const goal = atan(e1.z.negate(), e2.z).toVar();
    If(goal.lessThanEqual(1e-4), () => { goal.addAssign(PI); });

    const light = float(0).toVar();
    const clear = float(1).toVar();
    const state = int(0).toVar(); // 0 travelling, 1 swallowed, 2 gone to the sky
    const leave = float(0).toVar();

    const bend = (x) => m.mul(1.5).mul(x).mul(x).sub(x);
    const bendSlope = (x, dx) => m.mul(3).mul(x).sub(1).mul(dx);

    Loop({ start: int(0), end: int(2), type: "int", condition: "<", name: "k" }, ({ k }) => {
      const h = goal.sub(phi).div(steps).toVar();
      Loop({ start: int(0), end: int(steps), type: "int", condition: "<", name: "j" }, () => {
        // Runge–Kutta–Nyström, fourth order.
        const k1 = bend(w).toVar(), d1 = bendSlope(w, dw).toVar();
        const w2 = w.add(h.mul(0.5).mul(v)).add(h.mul(h).mul(0.125).mul(k1)).toVar();
        const dw2 = dw.add(h.mul(0.5).mul(dv)).add(h.mul(h).mul(0.125).mul(d1)).toVar();
        const k2 = bend(w2).toVar(), d2 = bendSlope(w2, dw2).toVar();
        const w3 = w.add(h.mul(v)).add(h.mul(h).mul(0.5).mul(k2)).toVar();
        const dw3 = dw.add(h.mul(dv)).add(h.mul(h).mul(0.5).mul(d2)).toVar();
        const k3 = bend(w3).toVar(), d3 = bendSlope(w3, dw3).toVar();
        const next = w.add(h.mul(v)).add(h.mul(h).div(6).mul(k1.add(k2.mul(2)))).toVar();
        If(next.lessThan(0), () => {
          leave.assign(phi.add(h.mul(w).div(w.sub(next))));
          state.assign(2);
          Break();
        });
        dw.addAssign(h.mul(dv).add(h.mul(h).div(6).mul(d1.add(d2.mul(2)))));
        v.addAssign(h.div(6).mul(k1.add(k2.mul(4)).add(k3)));
        dv.addAssign(h.div(6).mul(d1.add(d2.mul(4)).add(d3)));
        w.assign(next);
        phi.addAssign(h);
        If(w.mul(m).greaterThan(1), () => { state.assign(1); Break(); });
      });
      If(state.notEqual(int(0)), () => { Break(); });

      const r = float(1).div(w).toVar();
      If(r.greaterThan(u.inner.mul(0.9)).and(r.lessThan(u.outer.mul(1.1))), () => {
        const c = cos(phi).toVar(), s = sin(phi).toVar();
        const out = e1.mul(c).add(e2.mul(s)).toVar();
        const along = e2.mul(c).sub(e1.mul(s)).toVar();
        const drop = along.z.toVar(); // how steeply the path crosses the disc
        const steep = sign(drop).mul(max(abs(drop), 0.004)).toVar();
        const tangent = out.mul(v.negate().mul(r).mul(r)).add(along.mul(r)).toVar();

        // One pixel over, in both directions, measured on the disc.
        const g1 = out.xy.mul(dw.negate().mul(r).mul(r)).mul(u.trace).toVar();
        const spin = u.trace.div(sa).toVar();
        const g2 = tangent.xy.mul(s.mul(e3.z).mul(spin).div(steep).negate()).add(e3.xy.mul(r.mul(s).mul(spin))).toVar();
        const blur = abs(dot(out.xy, g1)).add(abs(dot(out.xy, g2))).toVar(); // how far r moves per pixel

        // Doppler and gravity: g > 1 on the side coming toward us.
        const omega = sqrt(m.mul(0.5).div(r.mul(r).mul(r)));
        const lz = b.mul(e3.z).negate();
        const shift = sqrt(max(float(1).sub(m.mul(1.5).div(r)), 0.02)).div(max(float(1).sub(omega.mul(lz)), 0.05)).toVar();
        const beam = pow(shift, 3).toVar();

        // Two copies of the flow, half a cycle apart. Each fades out before the shear
        // would tear it, so the gas keeps streaming for ever.
        const period = 34;
        const t1 = fract(u.clock.div(period)).toVar(), t2 = fract(u.clock.div(period).add(0.5)).toVar();
        const fade = float(1).sub(abs(t1.mul(2).sub(1))).toVar();
        const sharpen = float(1).div(sqrt(fade.mul(fade).add(fade.oneMinus().mul(fade.oneMinus())))).toVar();
        const flow = (p, q, repeat, shift, pitch) => mix(
          gasAt(p, g1, g2, q, repeat, t2.mul(period), vec2(shift, shift * 1.7), pitch),
          gasAt(p, g1, g2, q, repeat, t1.mul(period), vec2(shift + 0.43, shift * 1.7 + 0.29), pitch), fade).sub(0.5).mul(sharpen).toVar();

        // The iris: the same disc before it was wound up. Its fibres turn with the
        // orbits, faster inside than outside, until they are streaks of gas.
        If(u.iris.greaterThan(0.001), () => {
          const p = out.xy.mul(r).toVar();
          const spinRate = sqrt(float(0.5).div(r.mul(r).mul(r))).toVar();
          const lean = spinRate.mul(u.wind).mul(1.5).div(r);
          const spread = u.outer.sub(u.inner).toVar();
          const side = vec2(out.y.negate(), out.x);
          const grad = (g) => { const dr = dot(out.xy, g), da = dot(side, g).div(r); return vec2(da.add(lean.mul(dr)).div(Math.PI * 2), dr.div(spread)); };
          const place = vec2(atan(p.y, p.x).sub(spinRate.mul(u.wind)).div(Math.PI * 2), clamp(r.sub(u.inner).div(spread), 0.004, 0.996));
          const fibre = irisMap.sample(place).grad(grad(g1), grad(g2)).x.toVar();
          const inside = smoothstep(-0.5, 0.5, r.sub(u.inner).div(max(blur, 0.05))).mul(smoothstep(0.5, -0.5, r.sub(u.outer).div(max(blur, 0.12))));
          light.addAssign(clear.mul(inside).mul(u.iris).mul(fibre.mul(fibre).mul(0.36).add(fibre.mul(0.05)).add(0.002).mul(smoothstep(-9, 9, dot(p, vec2(0.55, -0.83))).mul(1.1).add(0.45))).mul(u.irisLight));
          clear.mulAssign(inside.mul(u.iris).oneMinus());
        });

        // Walk through the thickness of the disc, top to bottom along the light path.
        // The clouds stand at different heights, so they slide over each other.
        const seen = float(0).toVar(), relief = float(0).toVar(), body = float(0).toVar();
        const through = float(1).toVar();
        const solid = smoothstep(u.outer.mul(0.75), u.inner.mul(2.6), r).toVar();
        Loop({ start: int(0), end: int(slices), type: "int", condition: "<", name: "i" }, ({ i }) => {
          const level = float(1).sub(float(i).add(0.5).mul(2 / slices)).toVar(); // 1 … -1
          const reach = level.mul(u.thickness).negate().div(abs(steep)).toVar();
          const slide = reach.div(abs(reach).mul(5).add(1));
          const p = out.xy.mul(r).add(tangent.xy.mul(slide)).toVar();
          const q = length(p).toVar();
          const wide = flow(p, q, 2, 0.13, 0.55);
          const mass = wide.x.mul(1.9).add(wide.y.mul(0.55)).toVar();
          const edgeOut = float(1).sub(smoothstep(u.outer.mul(0.2), u.outer, q.add(wide.x.mul(20))));
          const thick = max(smoothstep(-0.55, 0.5, mass.sub(abs(level).mul(0.5))), solid);
          const cover = float(1).sub(exp(thick.mul(-8 / slices))).mul(edgeOut).mul(smoothstep(u.tear.mul(2.4).sub(1.5), u.tear.mul(2.4).sub(0.7), mass.add(wide.y))).mul(u.iris.oneMinus()).toVar();
          const part = through.mul(cover).toVar();
          relief.addAssign(wide.w.mul(part));
          body.addAssign(mass.mul(part));
          seen.addAssign(part);
          through.mulAssign(cover.oneMinus());
        });
        const edge = smoothstep(-0.5, 0.5, r.sub(u.inner).div(max(blur, 0.03))).toVar();
        seen.mulAssign(edge);
        through.assign(mix(float(1), through, edge));
        If(seen.greaterThan(0.002), () => {
          const near = flow(out.xy.mul(r), r, 7, 0.61, 0.35);
          const grain = body.div(seen).mul(edge).mul(1.15).add(near.y.mul(1.25)).add(near.z.mul(1.05)).toVar();
          const hot = pow(u.inner.div(r), u.falloff);
          const rim = exp(r.sub(u.inner).div(-0.3)).mul(1.5).add(1);
          // Clumps are lit from the hot middle, so the side facing it is brighter.
          const facing = max(float(1).sub(relief.div(seen).mul(edge).mul(2.6)), 0.1);
          light.addAssign(clear.mul(seen).mul(hot).mul(rim).mul(facing).mul(exp(grain.mul(2.2).sub(0.55))).mul(beam).mul(u.gain).mul(u.disc));
        });
        clear.mulAssign(through);
      });
      goal.addAssign(PI);
    });

    const open = clear.toVar();

    // On to the sky, along whatever is left of the bend.
    If(state.equal(int(0)).and(clear.greaterThan(0.01)), () => {
      const h = float(0.28).toVar();
      Loop({ start: int(0), end: int(14), type: "int", condition: "<", name: "n" }, () => {
        const k1 = bend(w).toVar();
        const k2 = bend(w.add(h.mul(0.5).mul(v)).add(h.mul(h).mul(0.125).mul(k1))).toVar();
        const k3 = bend(w.add(h.mul(v)).add(h.mul(h).mul(0.5).mul(k2))).toVar();
        const next = w.add(h.mul(v)).add(h.mul(h).div(6).mul(k1.add(k2.mul(2)))).toVar();
        If(next.lessThan(0), () => { leave.assign(phi.add(h.mul(w).div(w.sub(next)))); state.assign(2); Break(); });
        v.addAssign(h.div(6).mul(k1.add(k2.mul(4)).add(k3)));
        w.assign(next);
        phi.addAssign(h);
        If(w.mul(m).greaterThan(1), () => { state.assign(1); Break(); });
      });
    });
    If(state.equal(int(2)), () => {
      const d = e1.mul(cos(leave)).add(e2.mul(sin(leave)));
      light.addAssign(skyMap.sample(foldSky(d)).level(0).x.mul(clear).mul(u.sky));
    }).Else(() => { clear.assign(0); });

    // Light that circled the hole once or more: thinner than a pixel, so it is drawn
    // as a line of the right brightness instead of being sampled.
    const critical = m.mul(2.598);
    const width = max(u.trace.mul(far).mul(1.1), m.mul(0.006));
    const line = exp(pow(b.sub(critical.mul(1.004)).div(width), 2).negate());
    const turning = pow(max(float(1).add(e3.z.mul(-0.55)), 0), 2.2);
    light.addAssign(line.mul(turning).mul(open).mul(u.ring));

    return vec4(light, clear, 0, 1);
  })();
}
