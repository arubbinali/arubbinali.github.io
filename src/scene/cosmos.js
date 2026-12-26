// The nebula on the main page (nebula.js): its clouds and its stars, behind everything else.
import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, InstancedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, MirroredRepeatWrapping, NodeMaterial, NoColorSpace, OneFactor, PlaneGeometry, RGBAFormat, Scene, Texture, Vector2, Vector3,
} from "three/webgpu";
import {
  Fn, Loop, cos, dot, exp, float, fract, int, length, min, positionGeometry, select, sin, texture, uniform, varying, vec2, vec3, vec4, instancedBufferAttribute,
} from "three/tsl";
import { BILLOWS, DIM, NEAR, SHINE, STARS, starsOf, windowOn } from "./nebula.js";
import { lightFor, target } from "./post.js";
import tallLight from "../assets/sky/tall-light.avif";
import tallThrough from "../assets/sky/tall-through.avif";
import wideLight from "../assets/sky/wide-light.avif";
import wideThrough from "../assets/sky/wide-through.avif";

const dressed = (map, fine) => {
  map.wrapS = map.wrapT = MirroredRepeatWrapping;
  map.magFilter = LinearFilter; map.minFilter = fine ? LinearMipmapLinearFilter : LinearFilter;
  map.generateMipmaps = fine; map.flipY = false; map.colorSpace = NoColorSpace; map.needsUpdate = true;
  return map;
};
const blank = (shade) => dressed(new DataTexture(new Uint8Array([shade, shade, shade, 255]), 1, 1, RGBAFormat), false);
const upright = () => window.innerWidth / window.innerHeight <= 13 / 20;

// The clouds once more for the processor, very small: how bright they are, from 0 to 1.
async function inSmall({ light, through }, wide) {
  const high = 100, across = Math.round(high * wide), canvas = document.createElement("canvas"), all = new Float32Array(across * high);
  canvas.width = across; canvas.height = high;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  const [a, b] = await Promise.all([light, through].map((one) => createImageBitmap(one, { resizeWidth: across, resizeHeight: high, resizeQuality: "medium" })));
  const [seen, past] = [a, b].map((one) => { pen.drawImage(one, 0, 0); one.close(); return pen.getImageData(0, 0, across, high).data; });
  for (let i = 0; i < all.length; i += 1) {
    const [x, y, z] = [0, 1, 2].map((k) => (seen[i * 4 + k] / 255) ** 2);
    all[i] = Math.sqrt(Math.min(1, x + (past[i * 4] / 255) * (y + (past[i * 4 + 1] / 255) * z)));
  }
  return { all, across, high };
}

export class Cosmos {
  constructor() {
    const v = (x = 0) => uniform(x);
    this.u = { eye: uniform(new Vector3()), middle: uniform(new Vector2(0.8, 0.5)), half: uniform(new Vector2(0.7, 0.45)), screen: uniform(new Vector2(1, 1)), time: v(), wide: v(1.6), dot: v(1), clouds: v(), stars: v() };
    this.maps = { light: texture(blank(0)), through: texture(blank(255)), deep: texture(blank(128)) };
    this.clouds = this.drawClouds(this.u.clouds);
    this.stars = this.drawStars(1.6);
    // The flash asks how bright the clouds are, whatever there is to be seen of them. So for that
    // they are drawn once more. (Drawing them once for both takes longer while there is no flash.)
    this.flare = target();
    this.apart = new Scene();
    this.apart.add(this.drawClouds());
    for (const mesh of [this.clouds, this.stars, this.apart.children[0]]) { mesh.frustumCulled = false; mesh.renderOrder = -1; }
  }

  // Which part of layer i can be seen at p, as a place in the picture.
  place(p, i) {
    const { eye, middle, time, wide } = this.u;
    return Fn(() => {
      const q = vec2(p).toVar(), flat = eye.xy.add(p.sub(middle).mul(eye.z)).toVar();
      Loop({ start: int(0), end: int(3), type: "int", condition: "<" }, () => {
        const far = this.maps.deep.sample(vec2(q.x.div(wide), q.y.oneMinus())).level(0)["xyz"[i]];
        const billow = BILLOWS.reduce((sum, [x, y, reach, speed, from]) => {
          const k = Math.hypot(x, y), a = dot(q, vec2(x, y)).add(from + i * 2.1);
          return sum.add(vec2((-y / k) * reach, (x / k) * reach).mul(cos(a.add(time.mul(speed))).sub(cos(a))));
        }, vec2(0));
        q.assign(p.sub(flat.mul(float(NEAR).div(float(NEAR + 1).sub(far.mul(2))))).sub(billow));
      });
      return vec2(q.x.div(wide), q.y.oneMinus());
    })();
  }

  drawClouds(much) {
    const { light, through } = this.maps, { middle, half, time } = this.u, material = new NodeMaterial();
    material.depthTest = material.depthWrite = false;
    material.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    // Worked out for the corners of a coarse net only.
    const p = middle.add(positionGeometry.xy.mul(half)), [a, b, c] = [0, 1, 2].map((i) => varying(this.place(p, i)));
    const bright = varying(vec3(...[0, 1, 2].map((i) => SHINE.reduce((sum, [x, y, much, speed]) => { const at = dot(p, vec2(x, y)).add(i * 2); return sum.add(sin(at.add(time.mul(speed))).sub(sin(at)).mul(much)); }, float(1)))));
    // From behind to the front: each layer lets through some of what is behind it.
    material.fragmentNode = Fn(() => {
      const seen = vec3(light.sample(a).x, light.sample(b).y, light.sample(c).z).toVar(), lit = seen.mul(seen).mul(bright).toVar();
      const all = min(lit.x.add(through.sample(a).x.mul(lit.y.add(through.sample(b).y.mul(lit.z)))), 1).sqrt();
      return vec4(much ? lightFor(all.mul(much)) : all, 0, 0, 0);
    })();
    return new Mesh(new PlaneGeometry(2, 2, 96, 60), material);
  }

  drawStars(wide) {
    const { through } = this.maps, { eye, middle, half, screen, time, dot: unit, stars } = this.u, material = new NodeMaterial();
    const geometry = new BufferGeometry(), many = STARS(wide);
    geometry.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.list = new InstancedBufferAttribute(starsOf(wide, many), 4);
    const star = instancedBufferAttribute(this.list);
    const how = varying(Fn(() => {
      const p = star.xy.add(eye.xy.add(star.xy.sub(middle).mul(eye.z)).mul(star.w));
      const left = [0, 1, 2].reduce((all, i) => all.mul(through.sample(this.place(p, i)).level(0)["xyz"[i]]), float(1));
      const own = fract(sin(dot(star.xy, vec2(127.1, 311.7))).mul(43758.5453)).toVar();
      const twinkle = select(own.lessThan(0.25), float(0.3), float(0.1)).mul(sin(time.mul(fract(own.mul(57)).mul(2.4).add(1)).add(own.mul(6.2831)))).add(1);
      return vec2(star.z.mul(left).mul(twinkle), unit.mul(star.z.mul(0.24).add(0.52)));
    })()), size = unit.mul(star.z.mul(0.24).add(0.52)).mul(select(star.z.greaterThan(0.5), float(13), float(4))).add(1);
    const local = varying(positionGeometry.xy.mul(size));
    material.vertexNode = Fn(() => {
      const p = star.xy.add(eye.xy.add(star.xy.sub(middle).mul(eye.z)).mul(star.w));
      return vec4(p.sub(middle).div(half).add(positionGeometry.xy.mul(size).div(screen.mul(0.5))), 0.5, 1);
    })();
    // A sharp point. Around the bright ones there is a little glow.
    material.fragmentNode = Fn(() => {
      const r = length(local).div(how.y).toVar(), glow = how.x.sub(0.5).max(0).mul(0.09).mul(exp(r.mul(-0.42)));
      const shown = how.x.mul(exp(r.mul(r).mul(-0.5)).add(glow));
      return vec4(lightFor(shown.mul(stars)), 0, 0, 0);
    })();
    material.transparent = true;
    material.depthTest = material.depthWrite = false;
    material.blending = CustomBlending;
    material.blendEquation = AddEquation;
    material.blendSrc = material.blendDst = material.blendSrcAlpha = material.blendDstAlpha = OneFactor;
    const mesh = new Mesh(geometry, material);
    mesh.count = many;
    return mesh;
  }

  // The pictures, for a wide screen or for an upright one.
  async load(renderer) {
    const tall = upright(), plain = { premultiplyAlpha: "none", colorSpaceConversion: "none" };
    if (this.tall === tall) return;
    this.tall = tall;
    try {
      const files = await Promise.all((tall ? [tallLight, tallThrough] : [wideLight, wideThrough]).map(async (url) => (await fetch(url)).blob()));
      const [light, below] = await Promise.all(files.map((file) => createImageBitmap(file, plain))), high = light.height / 2;
      const parts = { light, through: await createImageBitmap(below, 0, 0, below.width, high), deep: await createImageBitmap(below, 0, high, 96, 60) };
      below.close();
      if (this.gone || this.tall !== tall) return;
      for (const [name, picture] of Object.entries(parts)) {
        const map = dressed(new Texture(picture), name !== "deep"), old = this.maps[name].value;
        renderer.initTexture(map);
        this.maps[name].value = map;
        old.dispose();
      }
      const wide = light.width / light.height, many = STARS(wide);
      this.small = await inSmall(parts, wide);
      this.list.array.set(starsOf(wide, many)); this.list.needsUpdate = true;
      this.stars.count = many;
      this.u.wide.value = wide;
      this.frame();
    } catch { this.tall = undefined; }
  }

  resize(renderer, width, height) {
    this.u.screen.value.set(width, height);
    this.u.dot.value = Math.max(1, height / 900);
    this.flare.setSize(width, height); this.empty = true;
    this.frame();
    if (this.tall !== undefined && this.tall !== upright()) this.load(renderer);
  }

  // How bright the clouds are there, about. x and y go from -1 to 1 over the screen, y up.
  brightness(x, y) {
    if (!this.small) return 0;
    const { all, across, high } = this.small, { eye, middle, half, wide } = this.u, near = 0.7;
    const [u, v] = [["x", x], ["y", y]].map(([k, n]) => middle.value[k] + n * half.value[k] * (1 - eye.value.z * near) - eye.value[k] * near);
    const at = (t, many) => Math.min(many - 1, Math.max(0, Math.floor(t * many)));
    return all[at(1 - v, high) * across + at(u / wide.value, across)];
  }

  frame() {
    const { screen, wide, middle, half } = this.u, now = windowOn(wide.value, screen.value.x / screen.value.y);
    middle.value.set(...now.middle); half.value.set(...now.half);
  }

  // How much there is to be seen of it, from 0 to 1, and from where it is looked at.
  show(seen, time, [x, y, near]) {
    const { u } = this;
    u.clouds.value = DIM * seen; u.stars.value = seen;
    u.time.value = time; u.eye.value.set(x, y, near);
    this.clouds.visible = this.stars.visible = seen > 1e-3;
  }

  // For the flash. And once after every change of size: the last step of a picture asks for it,
  // whether there is a flash or not.
  flareUp(renderer, camera, flash) {
    if (!flash && !this.empty) return;
    this.empty = false;
    renderer.setRenderTarget(this.flare);
    renderer.render(this.apart, camera);
  }

  end() { this.gone = true; this.flare.dispose(); for (const map of Object.values(this.maps)) map.value.dispose(); }
}
