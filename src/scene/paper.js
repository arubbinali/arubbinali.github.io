// The burst is so bright that it turns the picture into its own negative, the way stars
// come out black on an astronomer's glass plate. This says where the screen is paper (1)
// and where it is the black world (0). `q` is a place on the screen, measured in world
// units around the burst, `pixel` the same place in screen pixels, and `lean` pushes the
// grains there toward paper (above 0) or toward black (below).
import { Vector2, Vector4 } from "three/webgpu";
import { Fn, Loop, abs, atan, float, floor, length, log, max, smoothstep, uniformArray, uvec2, vec2 } from "three/tsl";
import { pcg2 } from "./noise.js";

export const paperAt = (q, pixel, u, rough, lean) => Fn(() => {
  const r = length(q).toVar();
  const round = atan(q.y, q.x).div(Math.PI * 2);
  const rays = rough.sample(vec2(round.mul(2), 0.37)).level(0).toVar();
  const spikes = rough.sample(vec2(round.mul(13), r.mul(0.004).add(0.71))).level(0).toVar();
  const drift = rough.sample(q.mul(0.012)).level(0).toVar();
  // The edge is never a line: it is where the grains of one world thin out into the other,
  // with a few lost ones far from home.
  const loose = (cell) => { const h = float(pcg2(uvec2(floor(cell).add(4096))).x).mul(1 / 4294967296).clamp(0.002, 0.998); return log(h.div(h.oneMinus())); };
  const grain = loose(pixel.div(1.25)).mul(0.2).add(loose(pixel.div(3.1).add(rays.zw.mul(3))).mul(0.12)).toVar();
  const paper = smoothstep(-0.12, 0.12, u.paper.mul(rays.x.sub(0.5).mul(0.7).add(spikes.x.sub(0.5).mul(0.55)).add(1)).sub(r).div(6).add(grain).add(lean));
  const dark = smoothstep(-0.12, 0.12, u.dark.mul(rays.y.sub(0.5).mul(0.3).add(drift.y.sub(0.5).mul(0.6)).add(1)).sub(r).div(9).add(grain).sub(lean));
  return paper.mul(dark.oneMinus());
})();

// The words on the page need some quiet behind them. The light is a little calmer there. And
// while the edge of the paper passes, with grains as big as the letters, the grains thin out
// toward the word and leave one ground or the other. For each word: its middle and half its
// size in pixels, then how much it leans toward paper or black, and how calm the light is.
export function quietSpots(count = 8) {
  const box = uniformArray(Array.from({ length: count }, () => new Vector4()), "vec4");
  const hold = uniformArray(Array.from({ length: count }, () => new Vector2()), "vec2");
  return {
    set(i, x, y, w, h, lean, calm) { box.array[i].set(x, y, w, h); hold.array[i].set(lean, calm); },
    // The same two answers for any place. `ragged` keeps the clearing from looking cut out.
    at: (pixel, soft, ragged) => Fn(() => {
      const sum = vec2(0).toVar();
      Loop(count, ({ i }) => {
        const spot = box.element(i), how = hold.element(i);
        const past = length(max(abs(pixel.sub(spot.xy)).sub(spot.zw), 0).div(soft)).toVar();
        const near = smoothstep(0, 1, past.mul(ragged)).oneMinus(), calm = smoothstep(0, 1.5, past).oneMinus();
        sum.assign(vec2(sum.x.add(near.mul(near).mul(how.x)), max(sum.y, calm.mul(how.y))));
      });
      return sum;
    })(),
  };
}
