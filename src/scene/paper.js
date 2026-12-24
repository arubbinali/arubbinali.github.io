// The burst is so bright that it turns the picture into its own negative, the way stars
// come out black on an astronomer's glass plate. This says where the screen is paper (1)
// and where it is the black world (0). `q` is a place on the screen, measured in world
// units around the burst.
import { Fn, atan, length, smoothstep, vec2 } from "three/tsl";

export const paperAt = (q, u, rough) => Fn(() => {
  const r = length(q).toVar();
  const round = atan(q.y, q.x).div(Math.PI * 2);
  const rays = rough.sample(vec2(round.mul(2), 0.37)).level(0).toVar();
  const fine = rough.sample(vec2(round.mul(9), 0.71)).level(0).toVar();
  const torn = rough.sample(q.mul(0.03)).level(0).toVar();
  const edge = rough.sample(q.mul(0.21)).level(0).toVar();
  // In rays, like the burst itself.
  const paper = smoothstep(0, 0.9, u.paper.mul(rays.x.sub(0.5).mul(0.9).add(fine.x.sub(0.5).mul(0.5)).add(1)).add(torn.x.sub(0.5).mul(7)).add(edge.x.sub(0.5).mul(2.4)).sub(r));
  // The dark returns like ink spreading through a wet sheet.
  const dark = smoothstep(0, 0.9, u.dark.mul(rays.y.sub(0.5).mul(0.35).add(1)).add(torn.y.sub(0.5).mul(u.dark.mul(0.32).add(7).max(0))).add(edge.y.sub(0.5).mul(5)).sub(r));
  return paper.mul(dark.oneMinus());
})();
