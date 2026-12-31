// A block of soft noise that repeats in every direction, worked out by the processor a slice at a time.
// Three channels are soft shapes, the last one is round billows with creases between them.
export const SIDE = 64;
const pause = () => new Promise((done) => { setTimeout(done, 0); });

export async function noise() {
  const data = new Uint8Array(SIDE ** 3 * 4), size = 4096, hash = new Uint8Array(size);
  let seed = 9176;
  for (let i = 0; i < size; i += 1) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; hash[i] = seed >>> 24; }
  const ways = Int8Array.from([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1]);
  const soft = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const one = (x, y, z, period, k) => {
    const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), a = x - i, b = y - j, c = z - l, u = soft(a), v = soft(b), w = soft(c);
    let sum = 0;
    for (let n = 0; n < 8; n += 1) {
      const p = n & 1, q = (n >> 1) & 1, r = n >> 2;
      const g = (hash[((i + p) % period + hash[((j + q) % period + hash[((l + r) % period + k * 37) & 255] * 7) & 4095] * 11) & 4095] % 12) * 3;
      sum += (ways[g] * (a - p) + ways[g + 1] * (b - q) + ways[g + 2] * (c - r)) * (p ? u : 1 - u) * (q ? v : 1 - v) * (r ? w : 1 - w);
    }
    return sum;
  };
  const byte = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let z = 0, n = 0; z < SIDE; z += 1) {
    for (let y = 0; y < SIDE; y += 1) for (let x = 0; x < SIDE; x += 1, n += 4) {
      const px = x / SIDE, py = y / SIDE, pz = z / SIDE;
      for (let k = 0; k < 3; k += 1) data[n + k] = byte(0.5 + 0.62 * (one(px * 4, py * 4, pz * 4, 4, k + 1) + 0.4 * one(px * 8, py * 8, pz * 8, 8, k + 5)));
      const billow = (cells) => Math.abs(one(px * cells, py * cells, pz * cells, cells, cells)), sum = 0.5 * billow(4) + 0.29 * billow(8) + 0.17 * billow(16);
      data[n + 3] = byte(1 - sum * 2.1);
    }
    await pause();
  }
  return data;
}
