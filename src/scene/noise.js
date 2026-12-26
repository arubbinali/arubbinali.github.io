// Noise, baked once on the GPU into small repeating textures.
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NodeMaterial, QuadMesh, RenderTarget, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three/webgpu";
import { Fn, Loop, cos, dot, float, floor, fract, int, mix, mod, screenCoordinate, sin, uint, uniform, uv, uvec2, vec2, vec4 } from "three/tsl";

// PCG: an integer hash, so every browser and both renderers get the same numbers.
export const pcg2 = Fn(([p]) => {
  const v = p.mul(uint(1664525)).add(uint(1013904223)).toVar();
  v.x.addAssign(v.y.mul(uint(1664525)));
  v.y.addAssign(v.x.mul(uint(1664525)));
  v.assign(v.bitXor(v.shiftRight(uvec2(16, 16))));
  v.x.addAssign(v.y.mul(uint(1664525)));
  v.y.addAssign(v.x.mul(uint(1664525)));
  v.assign(v.bitXor(v.shiftRight(uvec2(16, 16))));
  return v;
}).setLayout({ name: "pcg2", type: "uvec2", inputs: [{ name: "p", type: "uvec2" }] });

const UNIT = 1 / 4294967296;

// Gradient noise that repeats every `period` cells. Roughly -0.7 … 0.7.
export const gradientNoise = Fn(([p, period, seed]) => {
  const cell = floor(p).toVar();
  const f = fract(p).toVar();
  const w = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const corner = (x, y) => {
    const c = mod(cell.add(vec2(x, y)), period);
    const angle = float(pcg2(uvec2(c).add(uvec2(uint(seed), uint(seed).mul(uint(7919))))).x).mul(UNIT * Math.PI * 2);
    return dot(vec2(cos(angle), sin(angle)), f.sub(vec2(x, y)));
  };
  return mix(mix(corner(0, 0), corner(1, 0), w.x), mix(corner(0, 1), corner(1, 1), w.x), w.y);
}).setLayout({
  name: "gradientNoise", type: "float",
  inputs: [{ name: "p", type: "vec2" }, { name: "period", type: "vec2" }, { name: "seed", type: "float" }],
});

// Noise on noise, each layer finer and fainter. How many layers is handed over in a uniform
// and not as a plain number: a graphics driver that knows the number writes every layer out
// in full before it starts, and that took twenty seconds on the first visit.
const count = (n) => uniform(n, "int");
const layered = (name, seedStep, shape) => Fn(([p, cells, octaves, gain, seed]) => {
  const sum = float(0).toVar(), amplitude = float(1).toVar(), total = float(0).toVar(), period = vec2(cells).toVar(), at = float(seed).toVar();
  Loop({ start: int(0), end: octaves, type: "int", condition: "<" }, () => {
    sum.addAssign(shape(gradientNoise(p.mul(period), period, at)).mul(amplitude));
    total.addAssign(amplitude);
    amplitude.mulAssign(gain);
    period.mulAssign(2);
    at.addAssign(seedStep);
  });
  return sum.div(total);
}).setLayout({
  name, type: "float",
  inputs: [{ name: "p", type: "vec2" }, { name: "cells", type: "vec2" }, { name: "octaves", type: "int" }, { name: "gain", type: "float" }, { name: "seed", type: "float" }],
});
const plainLayers = layered("plainLayers", 13, (n) => n);

// Soft repeating noise in all four channels, for drifting, tearing and rough edges. With
// fewer layers it is as smooth as silk.
export function bakeRough(size, layers = 6, gain = 0.58) {
  const fragment = Fn(() => {
    const four = vec4(0).toVar();
    Loop({ start: int(0), end: count(4), type: "int", condition: "<", name: "k" }, ({ k }) => {
      four.element(k).assign(plainLayers(uv(), vec2(4), count(layers), float(gain), vec4(201, 233, 271, 307).element(k)));
    });
    return four.mul(1.5).add(0.5);
  })();
  return bake(size, size, fragment, { mipmaps: false, type: HalfFloatType });
}

// Eight bits per channel filter several times faster than half floats on laptop chips.
// The dither hides the steps, which would otherwise show up as contour lines.
const dithered = (colour) => colour.add(float(pcg2(uvec2(screenCoordinate.xy)).x).mul(UNIT).sub(0.5).div(255));

// A picture that is drawn once and then kept.
class Baked {
  constructor(target, material) { this.target = target; this.quad = new QuadMesh(material); }

  get texture() { return this.target.texture; }

  // Strip by strip, each once the one before is `finished`: something else is moving on the screen
  // meanwhile, and gets its turn in between.
  async draw(renderer, strips, finished) {
    const { width, height, scissor } = this.target;
    renderer.setScissorTest(strips > 1);
    for (let i = 0, from = 0; i < strips; i += 1) {
      const to = Math.round(((i + 1) * height) / strips);
      scissor.set(0, from, width, to - from);
      renderer.setRenderTarget(this.target);
      this.quad.render(renderer);
      renderer.setRenderTarget(null);
      from = to;
      await finished();
    }
    renderer.setScissorTest(false);
    this.quad.material.dispose();
  }
}

export function bake(width, height, fragment, { mipmaps = true, wrap = RepeatWrapping, anisotropy = 1, type = UnsignedByteType, format = RGBAFormat } = {}) {
  const target = new RenderTarget(width, height, {
    type, format, depthBuffer: false, generateMipmaps: mipmaps,
    minFilter: mipmaps ? LinearMipmapLinearFilter : LinearFilter, magFilter: LinearFilter,
    wrapS: wrap, wrapT: wrap, anisotropy,
  });
  const material = new NodeMaterial();
  material.fragmentNode = type === UnsignedByteType ? dithered(fragment) : fragment;
  material.depthTest = false;
  material.depthWrite = false;
  return new Baked(target, material);
}
