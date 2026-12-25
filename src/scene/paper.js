// Before the directory there is a flash. It is so bright that it turns the picture into its own
// negative, the way stars come out black on an astronomer's glass plate. This says where the
// screen is paper (1) and where it is the black world (0). `q` is a place on the screen, measured in world units
// around its middle, `pixel` the same place in screen pixels, and `lean` pushes the grains
// there toward the new ground (above 0) or toward the old one (below).
import { DataTexture, LinearFilter, RGFormat, RepeatWrapping, UnsignedByteType, Vector2, Vector4 } from "three/webgpu";
import { Fn, Loop, abs, atan, dot, floor, fwidth, length, log, max, mix, sin, smoothstep, texture, uniformArray, vec2 } from "three/tsl";

// Pure chance, smoothed between its points. Cut off at some height, it makes round specks.
export function chance(side = 256) {
  const data = new Uint8Array(side * side * 2);
  let seed = 7654321;
  for (let i = 0; i < data.length; i += 1) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; data[i] = seed >>> 24; }
  const map = new DataTexture(data, side, side, RGFormat, UnsignedByteType);
  map.minFilter = map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.needsUpdate = true;
  return texture(map);
}

// What the paper itself looks like up close: hardly anything. A small tile laid out again and
// again would still show as a grid on so even a ground. So it is laid in patches with soft edges,
// each of them cut from another place of the tile.
export const paperFibre = (pixel, rough, silk, specks) => {
  const patch = silk.sample(pixel.mul(0.00071)).level(0).z.mul(9).toVar(), one = floor(patch).toVar();
  const cutFrom = (n) => rough.sample(pixel.mul(0.0043).add(sin(vec2(3, 7).mul(n)))).level(0).x;
  const soft = mix(cutFrom(one), cutFrom(one.add(1)), smoothstep(0.15, 0.85, patch.sub(one)));
  return soft.sub(0.5).mul(0.024).add(specks.sample(pixel.mul(0.5 / 256)).level(0).y.sub(0.5).mul(0.012));
};

// The edge is never a line: it is where the grains of one world thin out into the other, with
// a few lost ones far from home.
const grainAt = (pixel, specks) => {
  const loose = (size, angle, channel) => {
    const c = Math.cos(angle) / size / 256, s = Math.sin(angle) / size / 256; // off the grid of the screen
    const h = specks.sample(vec2(dot(pixel, vec2(c, s)), dot(pixel, vec2(-s, c)))).level(0)[channel].clamp(0.002, 0.998).toVar();
    return log(h.div(h.oneMinus()));
  };
  return loose(1.6, 0.47, "x").mul(0.24).add(loose(3.5, 1.13, "y").mul(0.17));
};
const cut = (height) => { const h = height.toVar(), soft = max(fwidth(h).mul(0.75), 0.12).toVar(); return smoothstep(soft.negate(), soft, h); };

// A flood of light, `reach` far out, that shoots ahead in rays.
const flood = (q, r, reach, rough, grain, lean) => {
  const round = atan(q.y, q.x).div(Math.PI * 2);
  const rays = rough.sample(vec2(round.mul(2), 0.37)).level(0).x, spikes = rough.sample(vec2(round.mul(13), r.mul(0.004).add(0.71))).level(0).x;
  return cut(reach.mul(rays.sub(0.5).mul(0.7).add(spikes.sub(0.5).mul(0.55)).add(1)).sub(r).div(6).add(grain).add(lean));
};

// The other way: it does not shoot out, but opens like a hole that is burnt into the paper.
const fall = (q, r, reach, rough, grain, lean) => {
  const drift = rough.sample(q.mul(0.012)).level(0).y, wave = rough.sample(vec2(atan(q.y, q.x).div(Math.PI), 0.37)).level(0).y;
  return cut(reach.mul(wave.sub(0.5).mul(0.3).add(drift.sub(0.5).mul(0.6)).add(1)).sub(r).div(9).add(grain).add(lean));
};
export const paperAt = (q, pixel, u, rough, lean, specks) => Fn(() => {
  const r = length(q).toVar(), grain = grainAt(pixel, specks).toVar();
  const dark = fall(q, r, u.dark, rough, grain, lean.negate());
  return flood(q, r, u.paper, rough, grain, lean).mul(dark.oneMinus());
})();

// The words on the page need some quiet behind them. The light is a little calmer there. And
// while the edge of the paper passes, with grains as big as the letters, the grains thin out
// toward the word and leave one ground or the other. For each word: its middle and half its
// size in pixels, then how much it leans toward paper or black, and how calm the light is.
export function quietSpots(count = 10) {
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
