// The woods in the scene of the main page. They are drawn by themselves (woods.js) and laid in here as a
// picture, so that the flash, the grain and light mode work on them like on everything else.
import { CanvasTexture, LinearFilter, Mesh, NoColorSpace, NodeMaterial, PlaneGeometry } from "three/webgpu";
import { Fn, positionGeometry, screenUV, texture, uniform, vec4 } from "three/tsl";
import { lightFor } from "./post.js";
import { Woods } from "./woods.js";

const BRIGHT = 0.92;
const EVERY = 1 / 75; // seconds that at least go by between two pictures: they move slowly
const COMES = 1.6; // seconds until they are there, should they not have been loaded in time

export class Valley {
  // Loading goes on beside the page: until it is done there is nothing to see of them.
  init(aspect) {
    this.sheet = document.createElement("canvas");
    this.sheet.width = this.sheet.height = 2;
    this.seen = uniform(0);
    this.eye = [0, 0]; this.last = 0; this.time = this.here = this.day = 0; this.aspect = aspect || 1.6;
    try {
      this.woods = new Woods(this.sheet, { bright: BRIGHT });
      this.ready = this.woods.fill(this.aspect).then(() => { this.filled = true; }).catch((error) => { this.woods = null; if (process.env.NODE_ENV !== "production") console.warn(error); });
    } catch (error) { this.ready = Promise.resolve(); if (process.env.NODE_ENV !== "production") console.warn(error); }
    this.map = texture(this.picture());
    const material = new NodeMaterial();
    material.depthTest = material.depthWrite = false;
    material.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    material.fragmentNode = Fn(() => vec4(lightFor(this.map.sample(screenUV).x.mul(this.seen)), 0, 0, 0))();
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
    return this;
  }

  picture() {
    const map = new CanvasTexture(this.sheet);
    map.minFilter = map.magFilter = LinearFilter;
    map.generateMipmaps = false; map.flipY = false; map.colorSpace = NoColorSpace;
    this.size = `${this.sheet.width} ${this.sheet.height}`;
    return map;
  }

  // `most` is how many points it may have, `soft` how many of them the mist has, both in millions.
  resize(width, height, most, soft) { this.aspect = width / height; this.woods?.resize(width, height, most, soft); }
  pace(gap, goal) { if (this.mesh.visible && this.filled) this.woods?.pace(gap, goal); }

  // How bright it is there, about: most in the upper right. x and y go from -1 to 1, y up.
  brightness(x, y) { return (0.15 + 0.4 * Math.exp(-(((x - 0.75) / 0.85) ** 2) - ((y - 1) / 1.05) ** 2)) * this.here; }

  // How much there is to be seen of it, from 0 to 1, where it is looked at from, and how much of a day it is.
  // Answers with how much is really there.
  show(seen, time, eye, day, step) {
    const drawn = this.filled && seen > 0;
    this.here = drawn ? Math.min(1, this.here + (step > 0 ? step / COMES : 1)) : this.filled ? 1 : 0;
    Object.assign(this, { time, eye, day });
    const much = seen * this.here ** 2 * (3 - 2 * this.here);
    this.seen.value = much; this.mesh.visible = much > 1e-3;
    return this.mesh.visible ? much : 0;
  }

  render(whole) {
    const now = performance.now() / 1000;
    if (!this.mesh.visible || (!whole && now - this.last < EVERY) || !this.woods?.draw(this.time, this.eye, this.day, whole)) return;
    this.last = now;
    if (this.size !== `${this.sheet.width} ${this.sheet.height}`) { const old = this.map.value; this.map.value = this.picture(); old.dispose(); }
    this.map.value.needsUpdate = true;
  }

  end() { this.woods?.end(); this.map.value.dispose(); }
}
