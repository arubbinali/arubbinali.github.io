// Repeatable random numbers for the GPU: same particle, same numbers, every frame.
import { Fn, cos, float, log, max, sin, sqrt, uint, uvec4, vec2, vec4 } from "three/tsl";

export const pcg4 = Fn(([p]) => {
  const v = p.mul(uint(1664525)).add(uint(1013904223)).toVar();
  v.x.addAssign(v.y.mul(v.w)); v.y.addAssign(v.z.mul(v.x)); v.z.addAssign(v.x.mul(v.y)); v.w.addAssign(v.y.mul(v.z));
  v.assign(v.bitXor(v.shiftRight(uvec4(16, 16, 16, 16))));
  v.x.addAssign(v.y.mul(v.w)); v.y.addAssign(v.z.mul(v.x)); v.z.addAssign(v.x.mul(v.y)); v.w.addAssign(v.y.mul(v.z));
  return v;
}).setLayout({ name: "pcg4", type: "uvec4", inputs: [{ name: "p", type: "uvec4" }] });

// Four numbers between 0 and 1. `k` picks which four.
export const rand4 = (i, k) => vec4(pcg4(uvec4(uint(i), uint(k), uint(i).bitXor(uint(77)), uint(9)))).mul(1 / 4294967296);

// Two numbers on a bell curve (Box–Muller): r = √(−2 ln u₁), θ = 2π u₂.
export const bell = (u) => {
  const r = sqrt(log(max(u.x, 1e-7)).mul(-2)), a = u.y.mul(Math.PI * 2);
  return vec2(cos(a), sin(a)).mul(r);
};

export const wrapAngle = (a) => a.sub(float(Math.PI * 2).mul(a.div(Math.PI * 2).add(0.5).floor()));
