// Chance that comes out the same every time.
export function randomFrom(seed) {
  let at = seed >>> 0;
  return () => { at = (at + 0x6d2b79f5) >>> 0; let t = Math.imul(at ^ (at >>> 15), at | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
