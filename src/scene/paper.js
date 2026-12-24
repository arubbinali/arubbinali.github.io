// The burst is so bright that it turns the picture into its own negative, the way stars
// come out black on an astronomer's glass plate. This says where the screen is paper (1)
// and where it is the black world (0). `q` is a place on the screen, measured in world
// units around the burst, `pixel` the same place in screen pixels.
import { Fn, atan, float, floor, length, log, smoothstep, uvec2, vec2 } from "three/tsl";
import { pcg2 } from "./noise.js";

export const paperAt = (q, pixel, u, rough) => Fn(() => {
  const r = length(q).toVar();
  const round = atan(q.y, q.x).div(Math.PI * 2);
  const rays = rough.sample(vec2(round.mul(2), 0.37)).level(0).toVar();
  const spikes = rough.sample(vec2(round.mul(13), r.mul(0.004).add(0.71))).level(0).toVar();
  const drift = rough.sample(q.mul(0.012)).level(0).toVar();
  // The edge is never a line: it is where the grains of one world thin out into the other,
  // with a few lost ones far from home.
  const loose = (cell) => { const h = float(pcg2(uvec2(floor(cell).add(4096))).x).mul(1 / 4294967296).clamp(0.002, 0.998); return log(h.div(h.oneMinus())); };
  const grain = loose(pixel.div(1.25)).mul(0.2).add(loose(pixel.div(3.1).add(rays.zw.mul(3))).mul(0.12)).toVar();
  const paper = smoothstep(-0.12, 0.12, u.paper.mul(rays.x.sub(0.5).mul(0.7).add(spikes.x.sub(0.5).mul(0.55)).add(1)).sub(r).div(6).add(grain));
  const dark = smoothstep(-0.12, 0.12, u.dark.mul(rays.y.sub(0.5).mul(0.3).add(drift.y.sub(0.5).mul(0.6)).add(1)).sub(r).div(9).add(grain));
  return paper.mul(dark.oneMinus());
})();
