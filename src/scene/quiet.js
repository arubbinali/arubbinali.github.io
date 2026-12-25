// The words on the page need some quiet behind them: the light is a little calmer there. For
// each word: its middle and half its size in pixels, and how calm the light is.
import { Vector4 } from "three/webgpu";
import { Fn, Loop, abs, float, length, max, smoothstep, uniformArray } from "three/tsl";

export function quietSpots(count = 8) {
  const box = uniformArray(Array.from({ length: count }, () => new Vector4()), "vec4");
  const hold = uniformArray(new Array(count).fill(0), "float");
  return {
    set(i, x, y, w, h, calm) { box.array[i].set(x, y, w, h); hold.array[i] = calm; },
    at: (pixel, soft) => Fn(() => {
      const most = float(0).toVar();
      Loop(count, ({ i }) => {
        const spot = box.element(i), past = length(max(abs(pixel.sub(spot.xy)).sub(spot.zw), 0).div(soft));
        most.assign(max(most, smoothstep(0, 1.5, past).oneMinus().mul(hold.element(i))));
      });
      return most;
    })(),
  };
}
