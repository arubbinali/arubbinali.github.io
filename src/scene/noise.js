// Noise, baked once on the GPU into small repeating textures.
import {
  ClampToEdgeWrapping, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NodeMaterial, QuadMesh, RedFormat, RenderTarget, RepeatWrapping, RGBAFormat,
  UnsignedByteType,
} from "three/webgpu";
import {
  Fn, abs, cos, dot, exp, float, floor, fract, ivec3, max, mix, mod, normalize, pow, screenCoordinate, select, sin, smoothstep, uint, uv, uvec2, uvec3, vec2, vec3, vec4,
} from "three/tsl";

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

// Layers of noise. `cells` is [along, across]: unequal numbers give streaks.
export const fbm = (p, cells, octaves, gain, seed) => {
  let sum = float(0), amplitude = 1, total = 0, scale = 1;
  for (let i = 0; i < octaves; i += 1) {
    const period = vec2(cells[0] * scale, cells[1] * scale);
    sum = sum.add(gradientNoise(p.mul(period), period, float(seed + i * 13)).mul(amplitude));
    total += amplitude;
    amplitude *= gain;
    scale *= 2;
  }
  return sum.div(total);
};

// Thin bright creases: where the noise crosses zero.
export const ridged = (p, cells, octaves, gain, seed) => {
  let sum = float(0), amplitude = 1, total = 0, scale = 1;
  for (let i = 0; i < octaves; i += 1) {
    const period = vec2(cells[0] * scale, cells[1] * scale);
    sum = sum.add(pow(max(float(1).sub(abs(gradientNoise(p.mul(period), period, float(seed + i * 17))).mul(2.6)), 0), 2.2).mul(amplitude));
    total += amplitude;
    amplitude *= gain;
    scale *= 2;
  }
  return sum.div(total);
};

// Soft repeating noise in all four channels, for drifting, tearing and rough edges.
export function bakeRough(renderer, size) {
  const fragment = Fn(() => {
    const p = uv();
    return vec4(fbm(p, [4, 4], 6, 0.58, 201), fbm(p, [4, 4], 6, 0.58, 233), fbm(p, [4, 4], 6, 0.58, 271), fbm(p, [4, 4], 6, 0.58, 307)).mul(1.5).add(0.5);
  })();
  return bake(renderer, size, size, fragment, { mipmaps: false, type: HalfFloatType });
}

// Eight bits per channel filter several times faster than half floats on laptop chips.
// The dither hides the steps, which would otherwise show up as contour lines.
const dithered = (colour) => colour.add(float(pcg2(uvec2(screenCoordinate.xy)).x).mul(UNIT).sub(0.5).div(255));

export function bake(renderer, width, height, fragment, { mipmaps = true, wrap = RepeatWrapping, anisotropy = 1, type = UnsignedByteType, format = RGBAFormat } = {}) {
  const target = new RenderTarget(width, height, {
    type, format, depthBuffer: false, generateMipmaps: mipmaps,
    minFilter: mipmaps ? LinearMipmapLinearFilter : LinearFilter, magFilter: LinearFilter,
    wrapS: wrap, wrapT: wrap, anisotropy,
  });
  const material = new NodeMaterial();
  material.fragmentNode = type === UnsignedByteType ? dithered(fragment) : fragment;
  material.depthTest = false;
  material.depthWrite = false;
  const quad = new QuadMesh(material);
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  quad.render(renderer);
  renderer.setRenderTarget(previous);
  material.dispose();
  return target;
}

// Gas in orbit. Across the texture is once along the orbit, up is outward, and the
// streaks are already in it, so a texel covers a square patch of the disc.
// r: clouds, g: streaks, b: fine fibres, a: how the clouds rise toward the light.
export function bakeFlow(renderer, width, anisotropy) {
  const texel = 2 / width;
  const fragment = Fn(() => {
    const p = uv().toVar();
    const wave = fbm(p, [3, 6], 5, 0.55, 91).toVar();
    const curl = fbm(p, [5, 22], 4, 0.6, 57).toVar();
    const q = p.add(vec2(curl.mul(0.06), wave.mul(0.075).add(curl.mul(0.012)))).toVar();
    const cloudAt = (v) => fbm(v, [3, 11], 7, 0.6, 3);
    const clouds = cloudAt(q).toVar();
    const streaks = fbm(q, [5, 58], 5, 0.7, 21).mul(1.75).add(0.5);
    const fibres = fbm(q.add(vec2(0, curl.mul(0.006))), [11, 190], 3, 0.85, 41).mul(1.9).add(0.5);
    const rise = clouds.sub(cloudAt(q.sub(vec2(0, texel * 6)))).mul(7).add(0.5);
    return vec4(clouds.mul(1.5).add(0.5), streaks, fibres, rise);
  })();
  return bake(renderer, width, width / 2, fragment, { anisotropy });
}

export const pcg3 = Fn(([p]) => {
  const v = p.mul(uint(1664525)).add(uint(1013904223)).toVar();
  v.x.addAssign(v.y.mul(v.z)); v.y.addAssign(v.z.mul(v.x)); v.z.addAssign(v.x.mul(v.y));
  v.assign(v.bitXor(v.shiftRight(uvec3(16, 16, 16))));
  v.x.addAssign(v.y.mul(v.z)); v.y.addAssign(v.z.mul(v.x)); v.z.addAssign(v.x.mul(v.y));
  return v;
}).setLayout({ name: "pcg3", type: "uvec3", inputs: [{ name: "p", type: "uvec3" }] });

// Gradient noise in space. Roughly -0.7 … 0.7.
export const noise3 = Fn(([p]) => {
  const cell = floor(p).toVar();
  const f = fract(p).toVar();
  const w = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const corner = (x, y, z) => {
    const h = pcg3(uvec3(ivec3(cell.add(vec3(x, y, z))).add(ivec3(4096))));
    const g = vec3(h.bitAnd(uvec3(65535, 65535, 65535))).div(32767.5).sub(1);
    return dot(g, f.sub(vec3(x, y, z)));
  };
  return mix(
    mix(mix(corner(0, 0, 0), corner(1, 0, 0), w.x), mix(corner(0, 1, 0), corner(1, 1, 0), w.x), w.y),
    mix(mix(corner(0, 0, 1), corner(1, 0, 1), w.x), mix(corner(0, 1, 1), corner(1, 1, 1), w.x), w.y), w.z);
}).setLayout({ name: "noise3", type: "float", inputs: [{ name: "p", type: "vec3" }] });

const layers3 = (p, octaves, gain, shape = (n) => n) => {
  let sum = float(0), amplitude = 1, total = 0, scale = 1;
  for (let i = 0; i < octaves; i += 1) {
    sum = sum.add(shape(noise3(p.mul(scale).add(i * 17.3))).mul(amplitude));
    total += amplitude;
    amplitude *= gain;
    scale *= 2.03;
  }
  return sum.div(total);
};

// The whole sky folded into one square (an octahedron laid flat), so there are no poles.
export const foldSky = Fn(([d]) => {
  const n = d.div(abs(d.x).add(abs(d.y)).add(abs(d.z))).toVar();
  const lower = vec2(float(1).sub(abs(n.y)), float(1).sub(abs(n.x))).mul(vec2(select(n.x.lessThan(0), float(-1), float(1)), select(n.y.lessThan(0), float(-1), float(1))));
  return select(n.z.lessThan(0), lower, n.xy).mul(0.498).add(0.5);
}).setLayout({ name: "foldSky", type: "vec2", inputs: [{ name: "d", type: "vec3" }] });

const unfoldSky = (p) => {
  const q = p.sub(0.5).div(0.498).toVar();
  const z = float(1).sub(abs(q.x)).sub(abs(q.y)).toVar();
  const back = max(z.negate(), 0);
  return normalize(vec3(q.x.sub(select(q.x.lessThan(0), back.negate(), back)), q.y.sub(select(q.y.lessThan(0), back.negate(), back)), z));
};

// Smoke far behind the hole: a band of lit cloud, torn filaments, and black gaps.
export function bakeSky(renderer, size) {
  const fragment = Fn(() => {
    const d = unfoldSky(uv()).toVar();
    const band = dot(d, normalize(vec3(0.42, 0.55, 0.72))).toVar();
    const warp = vec3(layers3(d.mul(2.3), 5, 0.6), layers3(d.mul(2.3).add(31), 5, 0.6), layers3(d.mul(2.3).add(67), 5, 0.6)).toVar();
    const q = d.mul(2.4).add(warp.mul(0.85)).toVar();
    const cloud = layers3(q, 9, 0.62).mul(1.75).add(0.5).toVar();
    const lines = layers3(q.mul(1.9).add(warp.mul(0.5)), 7, 0.68, (n) => pow(max(float(1).sub(abs(n).mul(2.6)), 0), 4)).toVar();
    const dust = smoothstep(0.3, 0.62, layers3(d.mul(3.4).add(warp.mul(1.3)).add(11), 7, 0.64).mul(1.6).add(0.5)).toVar();
    const spread = exp(band.add(warp.x.mul(0.6)).div(0.36).pow(2).negate()).toVar();
    const patches = smoothstep(0.42, 0.85, layers3(d.mul(1.5).add(warp.mul(0.4)).add(91), 3, 0.5).mul(1.6).add(0.5));
    const smoke = pow(max(cloud, 0), 3.6).mul(spread.mul(1.25).add(0.05));
    const threads = lines.mul(lines).mul(patches).mul(max(cloud, 0)).mul(spread.mul(2.6).add(0.5)).mul(2.2);
    return vec4(vec3(smoke.add(threads).mul(dust.mul(0.93).add(0.07)).mul(0.6)), 1);
  })();
  return bake(renderer, size, size, fragment, { mipmaps: false, wrap: ClampToEdgeWrapping, format: RedFormat });
}
