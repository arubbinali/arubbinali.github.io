// Paths of the Rössler attractor, worked out once: x' = −y − z, y' = x + y/5, z' = 1/5 + z(x − 5.7).
// It circles in a flat band and then throws itself up and folds back in, which is
// what the disc does when it tears.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three/webgpu";

export const THREADS = 448, STEPS = 256;

export function rosslerPaths() {
  const data = new Float32Array(THREADS * STEPS * 4);
  let seed = 1234567;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const slope = ([x, y, z]) => [-y - z, x + 0.2 * y, 0.2 + z * (x - 5.7)];
  const step = (p, h) => {
    const a = slope(p), b = slope(p.map((v, i) => v + 0.5 * h * a[i])), c = slope(p.map((v, i) => v + 0.5 * h * b[i])), d = slope(p.map((v, i) => v + h * c[i]));
    return p.map((v, i) => v + (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
  };
  for (let k = 0; k < THREADS; k += 1) {
    let p = [-4 - random() * 4, random() * 2, 0.02];
    const settle = 900 + Math.floor(random() * 700);
    for (let i = 0; i < settle; i += 1) p = step(p, 0.025);
    for (let j = 0; j < STEPS; j += 1) {
      const o = (k * STEPS + j) * 4;
      data[o] = p[0]; data[o + 1] = p[1]; data[o + 2] = p[2]; data[o + 3] = 1;
      for (let i = 0; i < 2; i += 1) p = step(p, 0.024);
    }
  }
  const texture = new DataTexture(data, STEPS, THREADS, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
