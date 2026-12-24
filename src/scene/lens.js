// Bent light for particles.
//
// The tracer in hole.js goes from the eye outward. A particle needs the opposite: it
// knows where it is, and has to find the one direction in which the eye sees it. For
// the current camera distance this shoots a fan of rays once, notes how far out each
// one is at every angle around the hole, and turns that into a small table:
// (angle around the hole, 1/radius) → how much farther off-centre the particle appears
// than it would without the hole. The last row, 1/radius = 0, is for the stars.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three/webgpu";
import { Fn, If, acos, clamp, dot, float, floor, ivec2, length, max, min, mix, sqrt, textureLoad, uniform, vec2, vec3, vec4 } from "three/tsl";

const ANGLES = 96, RADII = 40, RAYS = 88, STEPS = 190, U_MAX = 0.42;

export class Lens {
  constructor() {
    this.data = new Float32Array(ANGLES * RADII * 4);
    this.texture = new DataTexture(this.data, ANGLES, RADII, RGBAFormat, FloatType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.texture.generateMipmaps = false;
    this.key = "";
    this.on = uniform(0);
    this.cot = new Float64Array(RAYS);
    this.rows = Array.from({ length: ANGLES }, () => new Float64Array(RAYS));
  }

  // distance: camera to hole. mass: the hole's radius, 0 for none.
  update(distance, mass) {
    this.on.value = mass > 0.002 ? 1 : 0;
    const key = `${distance.toFixed(3)} ${mass.toFixed(4)}`;
    if (!this.on.value || key === this.key) return;
    this.key = key;
    const lapse = Math.sqrt(1 - mass / distance);
    const widest = (distance / lapse) * 0.9999;
    const h = Math.PI / STEPS;
    const cot = this.cot;
    for (let i = 0; i < RAYS; i += 1) {
      const t = i / (RAYS - 1);
      // More rays where they bend most, close to the edge of the shadow.
      const edge = 2.598 * mass;
      const b = t < 0.3 ? edge * (1 - (1 - t / 0.3) ** 2) + 1e-4 : edge + (widest - edge) * ((t - 0.3) / 0.7) ** 2.2 + 1e-4;
      const sine = Math.min(0.99999, (b * lapse) / distance);
      cot[i] = Math.sqrt(1 - sine * sine) / sine;
      let u = 1 / distance;
      let v = Math.sqrt(Math.max(0, 1 / (b * b) - u * u * (1 - mass * u)));
      let done = 0; // 1 fell in, 2 left
      for (let s = 0; s <= STEPS; s += 1) {
        const at = (s * (ANGLES - 1)) / STEPS;
        if (Number.isInteger(at)) this.rows[at][i] = done === 1 ? 9 : done === 2 ? -(s * h) : u;
        else if (Math.floor(at) !== Math.floor(((s + 1) * (ANGLES - 1)) / STEPS)) {
          const g = Math.floor(at) + 1, left = ((g * STEPS) / (ANGLES - 1) - s) * h;
          if (g < ANGLES) this.rows[g][i] = done === 1 ? 9 : done === 2 ? -1 : u + v * left;
        }
        if (done) continue;
        const k1 = 1.5 * mass * u * u - u;
        const u2 = u + 0.5 * h * v + 0.125 * h * h * k1;
        const k2 = 1.5 * mass * u2 * u2 - u2;
        const u3 = u + h * v + 0.5 * h * h * k2;
        const k3 = 1.5 * mass * u3 * u3 - u3;
        u += h * v + ((h * h) / 6) * (k1 + 2 * k2);
        v += (h / 6) * (k1 + 4 * k2 + k3);
        if (u * mass > 1) done = 1;
        else if (u <= 0) done = 2;
      }
    }
    for (let a = 0; a < ANGLES; a += 1) {
      const row = this.rows[a], angle = (a * Math.PI) / (ANGLES - 1), cos = Math.cos(angle), sin = Math.sin(angle);
      let i = 1;
      for (let k = RADII - 1; k >= 0; k -= 1) {
        const u = (k / (RADII - 1)) * U_MAX;
        // Along the fan u falls as the ray passes farther out. Find where it crosses.
        while (i < RAYS - 1 && row[i] > u) i += 1;
        const above = row[i - 1], below = row[i], o = (k * ANGLES + a) * 4;
        // Without a hole: where a straight line to the same point would leave the eye.
        const x = sin, y = distance * u - cos;
        const flat = (distance * x) / Math.max(1e-6, Math.sqrt(x * x + y * y));
        let seen = flat;
        if (above >= u && below <= u) {
          const f = above > 8 ? 1 : (above - u) / Math.max(1e-9, above - below);
          const c = cot[i - 1] + (cot[i] - cot[i - 1]) * f;
          seen = distance / Math.sqrt(1 + c * c);
        }
        this.data[o] = y > 0 || cos < 0 ? seen - flat : 0;
      }
    }
    this.texture.needsUpdate = true;
  }

  // How much farther out than a straight line, at angle acos(c) and 1/radius u.
  push(c, u) {
    const map = this.texture;
    const x = acos(c).mul((ANGLES - 1) / Math.PI).toVar();
    const y = clamp(u.div(U_MAX), 0, 0.9999).mul(RADII - 1).toVar();
    const ix = min(floor(x), ANGLES - 2).toVar(), iy = floor(y).toVar();
    const at = (i, j) => textureLoad(map, ivec2(ix.add(i), iy.add(j)), 0).x;
    const fx = x.sub(ix).toVar(), fy = y.sub(iy).toVar();
    return mix(mix(at(0, 0), at(1, 0), fx), mix(at(0, 1), at(1, 1), fx), fy);
  }

  // Which way the eye has to look to see `p`. xyz: direction, w: distance.
  look(p, eye) {
    return Fn(() => {
      const straight = p.sub(eye).toVar();
      const away = max(length(straight), 1e-4).toVar();
      const far = length(eye).toVar();
      const e1 = eye.div(far).toVar();
      const dir = straight.div(away).toVar();
      const r = max(length(p), 1e-3).toVar();
      const c = clamp(dot(p, e1).div(r), -1, 1).toVar();
      If(this.on.greaterThan(0.5).and(dot(dir, e1).lessThan(-0.02)), () => {
        const side = p.sub(e1.mul(c.mul(r))).toVar();
        const e2 = side.div(max(length(side), 1e-5)).toVar();
        const sine = clamp(dot(dir, e2).add(this.push(c, float(1).div(r)).div(far)), 0, 0.9999).toVar();
        dir.assign(e2.mul(sine).sub(e1.mul(sqrt(float(1).sub(sine.mul(sine))))));
      });
      return vec4(dir, away);
    })();
  }

  // The same for something infinitely far away in direction d (a star).
  lookFar(d, eye) {
    return Fn(() => {
      const far = length(eye).toVar();
      const e1 = eye.div(far).toVar();
      const c = clamp(dot(d, e1), -1, 1).toVar();
      const dir = vec3(d).toVar();
      If(this.on.greaterThan(0.5).and(c.lessThan(-0.02)), () => {
        const side = d.sub(e1.mul(c)).toVar();
        const e2 = side.div(max(length(side), 1e-5)).toVar();
        const sine = clamp(dot(d, e2).add(this.push(c, float(0)).div(far)), 0, 0.9999).toVar();
        dir.assign(e2.mul(sine).sub(e1.mul(sqrt(float(1).sub(sine.mul(sine))))));
      });
      return dir;
    })();
  }
}

// A direction → place on screen (-1 … 1), z is the cosine to the axis: ≤ 0 is behind us.
export const onScreen = (dir, cam) => Fn(() => {
  const z = dot(dir, cam.ahead).toVar();
  const x = dot(dir, cam.right).div(dot(cam.right, cam.right));
  const y = dot(dir, cam.up).div(dot(cam.up, cam.up));
  return vec3(vec2(x, y).div(max(z, 0.02)), z);
})();
