// Before the directory there is a flash. It is so bright that it turns the picture into its own
// negative, the way stars come out black on an astronomer's glass plate. This says where the
// screen is paper (1) and where it is the black world (0). `q` is a place on the screen, measured from
// its middle, with the corners 1 away, `pixel` the same place in screen pixels, and `lean` pushes
// the grains there toward the new ground (above 0) or toward the old one (below).
import { DataTexture, LinearFilter, RGFormat, RepeatWrapping, UnsignedByteType, Vector2, Vector4 } from "three/webgpu";
import { Fn, Loop, abs, dot, floor, length, log, max, mix, select, sin, smoothstep, texture, uniformArray, vec2 } from "three/tsl";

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
// It is the nebula that flares up: `cloud` is how bright it is there, from 0 to 1. The white comes
// from the edges and catches its bright rims first, and the dark comes back from the middle, in
// the space between the clouds first. So neither has an edge, until nothing is left of the other.
export const paperAt = (q, pixel, u, cloud, lean, specks) => Fn(() => {
  const r = length(q).toVar(), grain = grainAt(pixel, specks).toVar(), glow = cloud.sub(0.35).toVar();
  const white = r.add(glow.mul(1.6)).sub(u.paper).div(0.42).toVar();
  const black = u.dark.sub(glow.mul(1.3)).sub(r).div(0.4).toVar();
  const much = (light) => smoothstep(-2.6, 2.2, light.add(grain.mul(0.2)));
  return much(white.add(lean)).mul(much(black.sub(lean)).oneMinus());
})();
// The same for the words on the page, worked out by the processor: `r` is how far from the middle.
export const paperThere = (r, cloud, { paper, dark }) => {
  const glow = cloud - 0.35, much = (light) => { const t = Math.min(1, Math.max(0, (light + 2.6) / 4.8)); return t * t * (3 - 2 * t); };
  return much((r + glow * 1.6 - paper) / 0.42) * (1 - much((dark - glow * 1.3 - r) / 0.4));
};

// The words on the page need some quiet behind them. The light is a little calmer there. And
// while the paper comes or goes, it comes a little later around them, or goes a little sooner, so
// that they are never grey on grey. For each word: its middle and half its size in pixels, then
// how much it leans toward paper or black, and how calm the light is.
export function quietSpots(count = 10) {
  const box = uniformArray(Array.from({ length: count }, () => new Vector4()), "vec4");
  const hold = uniformArray(Array.from({ length: count }, () => new Vector2()), "vec2");
  return {
    set(i, x, y, w, h, lean, calm) { box.array[i].set(x, y, w, h); hold.array[i].set(lean, calm); },
    // The same two answers for any place.
    at: (pixel, soft) => Fn(() => {
      const sum = vec2(0).toVar();
      Loop(count, ({ i }) => {
        const spot = box.element(i), how = hold.element(i);
        const past = length(max(abs(pixel.sub(spot.xy)).sub(spot.zw), 0).div(soft)).toVar();
        const lean = smoothstep(0, 3.2, past).oneMinus().mul(how.x).toVar(), calm = smoothstep(0, 1.5, past).oneMinus();
        sum.assign(vec2(select(abs(lean).greaterThan(abs(sum.x)), lean, sum.x), max(sum.y, calm.mul(how.y))));
      });
      return sum;
    })(),
  };
}
