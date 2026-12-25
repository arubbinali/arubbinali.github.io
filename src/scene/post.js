// The camera's end of the scene: glow, film curve, grain.
import { HalfFloatType, LinearFilter, NodeMaterial, QuadMesh, RenderTarget, RGFormat } from "three/webgpu";
import { Fn, float, max, min, screenUV, texture, uniform, vec2, vec4 } from "three/tsl";
import { Vector2 } from "three/webgpu";

const pass = (fragment) => {
  const material = new NodeMaterial();
  material.fragmentNode = fragment;
  material.depthTest = false;
  material.depthWrite = false;
  return new QuadMesh(material);
};

// All that is drawn is light and a little accent, so two channels do. Four would mean twice
// the work for every grain that is added.
export const target = (width = 1, height = 1) => new RenderTarget(width, height, {
  format: RGFormat, type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false,
});

// Glow: halve the picture six times, then add the small ones back up. Wide, soft and
// without the hard halo a single blur gives.
export class Glow {
  constructor(source, levels = 6) {
    this.down = [];
    this.up = [];
    for (let i = 0; i < levels; i += 1) this.down.push({ target: target(), texel: uniform(new Vector2()) });
    for (let i = 0; i < levels - 1; i += 1) this.up.push({ target: target(), texel: uniform(new Vector2()) });
    this.down.forEach((level, i) => {
      const map = texture(i ? this.down[i - 1].target.texture : source);
      level.quad = pass(Fn(() => {
        const at = (x, y) => map.sample(screenUV.add(level.texel.mul(vec2(x, y))));
        const c = at(0, 0).mul(4).add(at(-1, -1)).add(at(1, -1)).add(at(-1, 1)).add(at(1, 1)).div(8);
        // One stray hot pixel must not flare the whole screen.
        return i ? c : min(max(c, 0), vec4(24));
      })());
    });
    this.up.forEach((level, i) => {
      const small = texture(i === levels - 2 ? this.down[levels - 1].target.texture : this.up[i + 1].target.texture);
      const same = texture(this.down[i].target.texture);
      level.quad = pass(Fn(() => {
        const at = (x, y) => small.sample(screenUV.add(level.texel.mul(vec2(x, y))));
        const tent = at(0, 0).mul(4).add(at(-1, 0).add(at(1, 0)).add(at(0, -1)).add(at(0, 1)).mul(2))
          .add(at(-1, -1)).add(at(1, -1)).add(at(-1, 1)).add(at(1, 1)).div(16);
        return same.sample(screenUV).mul(0.42).add(tent.mul(0.72));
      })());
    });
    this.texture = this.up[0].target.texture;
  }

  setSize(width, height) {
    let w = width, h = height;
    this.down.forEach((level, i) => {
      level.texel.value.set(1 / w, 1 / h);
      w = Math.max(1, Math.round(w / 2));
      h = Math.max(1, Math.round(h / 2));
      level.target.setSize(w, h);
      if (this.up[i]) this.up[i].target.setSize(w, h);
    });
    this.up.forEach((level, i) => {
      const small = this.down[i + 1].target;
      level.texel.value.set(1 / small.width, 1 / small.height);
    });
  }

  render(renderer) {
    for (const level of this.down) { renderer.setRenderTarget(level.target); level.quad.render(renderer); }
    for (let i = this.up.length - 1; i >= 0; i -= 1) { renderer.setRenderTarget(this.up[i].target); this.up[i].quad.render(renderer); }
  }
}

// The traced picture is kept squeezed, close to how bright the eye will see it in the end.
// The light can be many times brighter than white, and half of that is still white. So
// without this, an edge has steps again as soon as the picture is enlarged.
export const squeeze = (light) => light.div(light.mul(4).add(1));
export const release = (kept) => { const x = min(kept, 0.2495).toVar(); return x.div(x.mul(4).oneMinus()); };

// Film response: a gentle toe, a long shoulder, never a hard clip.
export const film = (x, contrast = 1.42, middle = 0.5) => {
  const lifted = max(x, float(0)).pow(contrast);
  return lifted.div(lifted.add(middle));
};
