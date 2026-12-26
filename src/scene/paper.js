// The paper of light mode, and the flash before the directory.
import { DataTexture, LinearFilter, RGFormat, RepeatWrapping, UnsignedByteType } from "three/webgpu";
import { Fn, If, dot, exp, float, floor, log, mix, sin, smoothstep, texture, vec2 } from "three/tsl";
import { besideLine } from "./particles.js";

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

// The flash is light and nothing else. First it is the light of the line of dust itself: it shines,
// and the stronger it gets the farther it reaches, until no dark is left between its turns. Then
// it goes down again, and stays longest on what is bright: the clouds. This says how much of the
// picture is light, from 0 to 1. `at` is the place in the world, `seen` how bright the picture is
// there anyway. The edge of the light is never a line, it thins out in grains.
const half = (x) => float(1).div(exp(x.negate()).add(1)); // what film makes of light: hardly anything, more and more, all
const across = vec2(Math.cos(0.47), Math.sin(0.47)).div(0.8 * 256), down = vec2(-Math.sin(0.47), Math.cos(0.47)).div(0.8 * 256); // off the grid of the screen
export const flashAt = (at, pixel, u, seen, specks) => Fn(() => {
  const less = float(0).toVar(), h = specks.sample(vec2(dot(pixel, across), dot(pixel, down))).level(0).x.clamp(0.002, 0.998).toVar();
  If(u.dust.greaterThan(0), () => { const beside = besideLine(at, u).toVar(); less.assign(log(beside.mul(beside).mul(100).add(1))); })
    .Else(() => { less.assign(seen.mul(-11).add(2)); });
  return half(u.flash.sub(less).mul(1.4).add(log(h.div(h.oneMinus())).mul(0.22)));
})();
// The same for the words on the page, worked out by the processor. In front of the dust they all
// turn at once, when about half of the page is light.
export const flashThere = (cloud, { flash, dust }) => 1 / (1 + Math.exp(-1.4 * (flash - (dust ? 3.7 : 2 - cloud * 4.2))));
