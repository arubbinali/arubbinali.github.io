// How much the device can do. `trace` is the size of the black hole's picture against the
// screen, `ratio` the most pixels drawn per CSS pixel.
export const LEVELS = {
  ultra: { name: "ultra", count: 1048576, trace: 1, ratio: 1.5 },
  high: { name: "high", count: 524288, trace: 0.8, ratio: 1.25 },
  medium: { name: "medium", count: 262144, trace: 0.75, ratio: 1 },
  low: { name: "low", count: 131072, trace: 0.6, ratio: 0.8 },
  phone: { name: "phone", count: 98304, trace: 0.6, ratio: 1.25 },
};

export async function pickLevel() {
  if (window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 900) return LEVELS.phone;
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" }).catch(() => null);
  if (!adapter) return LEVELS.low;
  const { vendor = "" } = adapter.info || {};
  return /nvidia|apple/.test(vendor) ? LEVELS.high : LEVELS.medium;
}
