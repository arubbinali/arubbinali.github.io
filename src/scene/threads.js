// Paths of the Aizawa attractor, worked out once:
//   x' = (z − 0.7)x − 3.5y
//   y' = 3.5x + (z − 0.7)y
//   z' = 0.6 + 0.95z − z³/3 − (x² + y²)(1 + z/4) + zx³/10
// Every path turns around the axis at one steady rate, as the disc does. It climbs through
// the middle, falls around the outside like the peel of an apple, and is drawn in again.
// So each ring of the disc can become one thread: it keeps turning and only leaves its plane.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three/webgpu";

export const THREADS = 256, STEPS = 768, TURNS = 32; // turns around the axis in one thread

export function aizawaPaths(threads = THREADS) {
  const data = new Float32Array(threads * STEPS * 4);
  let seed = 1234567;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const h = (Math.PI * 2 * TURNS) / 3.5 / STEPS / 2, turn = 3.5 * h;
  const climb = (r, z, x) => 0.6 + 0.95 * z - (z * z * z) / 3 - r * r * (1 + 0.25 * z) + 0.1 * z * x * x * x;
  for (let k = 0; k < threads; k += 1) {
    let r = 0.3 + random() * 0.6, z = random() * 1.2, angle = 0;
    const step = () => {
      const c0 = Math.cos(angle), c1 = Math.cos(angle + turn / 2), c2 = Math.cos(angle + turn);
      const r1 = (z - 0.7) * r, z1 = climb(r, z, r * c0);
      let a = r + (h / 2) * r1, b = z + (h / 2) * z1;
      const r2 = (b - 0.7) * a, z2 = climb(a, b, a * c1);
      a = r + (h / 2) * r2; b = z + (h / 2) * z2;
      const r3 = (b - 0.7) * a, z3 = climb(a, b, a * c1);
      a = r + h * r3; b = z + h * z3;
      const r4 = (b - 0.7) * a, z4 = climb(a, b, a * c2);
      r += (h / 6) * (r1 + 2 * r2 + 2 * r3 + r4);
      z += (h / 6) * (z1 + 2 * z2 + 2 * z3 + z4);
      angle += turn;
    };
    for (let i = 300 + Math.floor(random() * 900); i > 0; i -= 1) step();
    angle = 0; // each thread is turned to start in the same direction
    for (let j = 0; j < STEPS; j += 1) {
      const o = (k * STEPS + j) * 4;
      data[o] = r; data[o + 1] = z;
      step(); step();
    }
  }
  const texture = new DataTexture(data, STEPS, threads, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
