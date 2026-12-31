// The smoke behind the directory. It is a real volume and no picture: a cloud of density that
// curls and drifts, and through it the light of one lamp beyond the upper right corner. What lies
// nearer to the lamp throws its shadow on what lies behind it.
//
// For each point a ray goes through the volume. A few steps are enough, for each picture takes them
// at other depths, and is laid over the ones before. Smoke is soft, so it has fewer points than the screen.
import {
  ClampToEdgeWrapping, Data3DTexture, HalfFloatType, LinearFilter, Mesh, NodeMaterial, PlaneGeometry, QuadMesh, RGBAFormat, RedFormat, RenderTarget, RepeatWrapping, UnsignedByteType, Vector2, Vector3,
} from "three/webgpu";
import {
  Break, Fn, If, Loop, dot, exp, float, fract, int, length, mix, normalize, positionGeometry, screenCoordinate, screenUV, smoothstep, texture, texture3D, uniform, vec2, vec3, vec4,
} from "three/tsl";
import { breathe } from "./build.js";
import { lightFor } from "./post.js";

const SIDE = 64; // of the block of noise, which repeats in every direction
const DEEP = 1.5; // how thick the smoke is, in heights of the picture
const STEPS = 22, SHADES = 4;
const BRIGHT = 0.8; // of the brightest smoke on the screen, 1 being white
const KEPT = 0.9; // of the pictures before
const LAMP = [0.86, 0.74, 0.34]; // from the upper right corner of the picture: how far right, up and in front

// Soft noise, worked out by the processor a slice at a time. Three channels say where the smoke is
// pushed to, the last one how dense it is: round billows with creases between them.
async function noise() {
  const data = new Uint8Array(SIDE ** 3 * 4), size = 4096, hash = new Uint8Array(size);
  let seed = 9176;
  for (let i = 0; i < size; i += 1) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; hash[i] = seed >>> 24; }
  const ways = Int8Array.from([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1]);
  const soft = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const one = (x, y, z, period, k) => {
    const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), a = x - i, b = y - j, c = z - l, u = soft(a), v = soft(b), w = soft(c);
    let sum = 0;
    for (let n = 0; n < 8; n += 1) {
      const p = n & 1, q = (n >> 1) & 1, r = n >> 2;
      const g = (hash[((i + p) % period + hash[((j + q) % period + hash[((l + r) % period + k * 37) & 255] * 7) & 4095] * 11) & 4095] % 12) * 3;
      sum += (ways[g] * (a - p) + ways[g + 1] * (b - q) + ways[g + 2] * (c - r)) * (p ? u : 1 - u) * (q ? v : 1 - v) * (r ? w : 1 - w);
    }
    return sum;
  };
  const byte = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let z = 0, n = 0; z < SIDE; z += 1) {
    for (let y = 0; y < SIDE; y += 1) for (let x = 0; x < SIDE; x += 1, n += 4) {
      const px = x / SIDE, py = y / SIDE, pz = z / SIDE;
      for (let k = 0; k < 3; k += 1) data[n + k] = byte(0.5 + 0.62 * (one(px * 4, py * 4, pz * 4, 4, k + 1) + 0.4 * one(px * 8, py * 8, pz * 8, 8, k + 5)));
      const billow = (cells) => Math.abs(one(px * cells, py * cells, pz * cells, cells, cells)), sum = 0.5 * billow(4) + 0.29 * billow(8) + 0.17 * billow(16);
      data[n + 3] = byte(1 - sum * 2.1);
    }
    await breathe();
  }
  const map = new Data3DTexture(data, SIDE, SIDE, SIDE);
  map.format = RGBAFormat; map.type = UnsignedByteType;
  map.minFilter = map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = map.wrapR = RepeatWrapping;
  map.unpackAlignment = 1; map.needsUpdate = true;
  return map;
}

const layer = () => new RenderTarget(1, 1, { format: RedFormat, type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, generateMipmaps: false });

export class Smoke {
  async init(make) {
    const v = (x = 0) => uniform(x);
    this.u = { eye: uniform(new Vector3()), aspect: v(1.6), time: v(), toss: v(), kept: v(), seen: v(), texel: uniform(new Vector2(1, 1)) };
    this.map = await noise();
    this.layers = [layer(), layer()];
    this.fresh = this.many = this.late = this.took = 0; // how many pictures lie over each other by now
    this.most = this.can = 0.6;
    this.before = texture(this.layers[1].texture);
    this.shown = texture(this.layers[0].texture);
    const material = new NodeMaterial();
    material.depthTest = material.depthWrite = false;
    material.fragmentNode = this.march();
    this.quad = new QuadMesh(material);
    await make.drawing(this.quad, this.quad.camera, this.layers[0]);
    this.mesh = this.drawn();
    return this;
  }

  // How dense the smoke is at p. The large shapes are pushed about by slow currents, and the small
  // ones by theirs, so it curls. `fine` is left out for the shadows.
  density(p, fine) {
    const { time } = this.u, map = texture3D(this.map), at = (q) => map.sample(q).level(0);
    const slow = p.mul(0.3).add(vec3(time.mul(0.0052), time.mul(-0.0083), time.mul(0.0061))).toVar();
    const q = p.add(at(slow).xyz.sub(0.5).mul(1.25)).toVar();
    if (fine) q.addAssign(at(q.mul(0.82).add(vec3(time.mul(-0.009), time.mul(-0.0125), time.mul(0.007)))).yzx.sub(0.5).mul(0.42));
    const rise = vec3(time.mul(0.006), time.mul(-0.017), time.mul(0.004));
    const body = at(q.mul(vec3(0.43, 0.36, 0.43)).add(rise)).w.toVar();
    const where = at(q.mul(0.17).add(vec3(0.31, 0.12, time.mul(0.0031)))).x; // it comes in banks, with clear air between them
    const thick = body.sub(0.62).mul(1.9).add(where.sub(0.5).mul(1.7)).toVar();
    if (fine) {
      const small = at(q.mul(1.27).add(rise.mul(2.1))).w, least = at(q.mul(3.1).add(rise.mul(3.4))).w;
      thick.subAssign(small.oneMinus().mul(0.42).add(least.oneMinus().mul(0.2)));
      thick.addAssign(0.1);
    }
    return smoothstep(0, 0.62, thick);
  }

  march() {
    const { eye, aspect, toss, kept } = this.u;
    return Fn(() => {
      const on = screenUV.mul(vec2(2, -2)).add(vec2(-1, 1)).toVar(), flat = vec2(on.x.mul(aspect), on.y).mul(0.5).toVar();
      const lamp = vec3(aspect.mul(0.5).add(LAMP[0] - 0.5), LAMP[1], LAMP[2]).toVar();
      // The camera is two heights away from the front of it.
      const from = vec3(eye.x, eye.y, 2).toVar(), way = normalize(vec3(flat, 0).sub(from)).toVar(), step = float(DEEP / STEPS).toVar();
      // Every point begins somewhere else, and at another place in each picture.
      const pixel = screenCoordinate.xy, jitter = fract(fract(dot(pixel, vec2(0.06711056, 0.00583715))).mul(52.9829189).add(toss)).toVar();
      const light = float(0).toVar(), through = float(1).toVar(), far = from.z.div(way.z.negate()).add(jitter.mul(step)).toVar();
      Loop({ start: int(0), end: uniform(STEPS, "int"), type: "int", condition: "<", name: "s" }, () => {
        const p = from.add(way.mul(far)).toVar(), dense = this.density(p, true).toVar();
        If(dense.greaterThan(0.004), () => {
          const to = lamp.sub(p).toVar(), away = length(to).toVar(), beam = to.div(away).toVar(), shade = float(0).toVar(), reach = float(0.05).toVar();
          Loop({ start: int(0), end: uniform(SHADES, "int"), type: "int", condition: "<", name: "l" }, () => {
            shade.addAssign(this.density(p.add(beam.mul(reach)), false).mul(reach));
            reach.mulAssign(1.75);
          });
          // Light that is thrown forward by the smoke, and a little that has wandered about in it.
          const lean = dot(way, beam), thrown = float(0.55).add(float(0.75).mul(float(1.36).sub(lean.mul(1.2)).pow(-1.5)));
          const lit = exp(shade.mul(-7.5)).add(exp(shade.mul(-1.7)).mul(0.16)).mul(thrown).div(away.mul(away).mul(2.5).add(0.22));
          const stops = exp(dense.mul(step).mul(-7)).toVar();
          light.addAssign(through.mul(stops.oneMinus()).mul(lit.add(0.012)));
          through.mulAssign(stops);
          If(through.lessThan(0.02), () => { Break(); });
        });
        far.addAssign(step);
      });
      const before = this.before.sample(screenUV).x;
      return vec4(mix(light, before, kept), 0, 0, 0);
    })();
  }

  // On the screen, smoothed over its own points.
  drawn() {
    const { seen, texel } = this.u, material = new NodeMaterial();
    material.depthTest = material.depthWrite = false;
    material.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    material.fragmentNode = Fn(() => {
      const uv = screenUV, near = (x, y) => this.shown.sample(uv.add(texel.mul(vec2(x, y)))).x;
      const all = near(0.5, 0.5).add(near(-0.5, 0.5)).add(near(0.5, -0.5)).add(near(-0.5, -0.5)).mul(0.25).toVar();
      const soft = float(1).sub(exp(all.mul(-1.9)));
      return vec4(lightFor(soft.pow(0.8).mul(seen)), 0, 0, 0);
    })();
    const mesh = new Mesh(new PlaneGeometry(2, 2), material);
    mesh.frustumCulled = false; mesh.renderOrder = -1;
    return mesh;
  }

  // `most` is how many points it may have, in millions.
  resize(width, height, most = this.most) {
    Object.assign(this, { width, height, most: Math.min(most, this.can) });
    most = this.most;
    const share = Math.min(0.75, Math.sqrt((most * 1e6) / (width * height))), w = Math.max(2, Math.round(width * share)), h = Math.max(2, Math.round(height * share));
    this.u.aspect.value = width / height;
    this.u.texel.value.set(1 / w, 1 / h);
    for (const one of this.layers) one.setSize(w, h);
    this.fresh = 0;
  }

  // Not every device can do this much sixty times a second. `gap` is how long ago the last picture was,
  // `goal` how long that should be. When they keep coming late, it gets fewer points. If that does not
  // help, something else is the reason, and it gets them back.
  pace(gap, goal) {
    if (gap > 400 || !this.mesh.visible) { this.many = this.late = this.took = 0; return; }
    this.many += 1; this.took += gap;
    if (gap > Math.max(goal * 1.45, 20.5)) this.late += 1;
    if (this.many < 40) return;
    const each = this.took / this.many, { late, tried } = this;
    this.many = this.late = this.took = 0;
    if (tried && each > tried.each * 0.88) { this.can = this.most = tried.most; this.settled = true; } else if (late > 12 && this.most > 0.05 && !this.settled) {
      this.tried = { each, most: this.most };
      this.can = this.most * 0.55;
      this.resize(this.width, this.height);
      return;
    } else { this.tried = null; return; }
    this.tried = null;
    this.resize(this.width, this.height);
  }

  // How bright it is there, about: it is brightest near the lamp. x and y go from -1 to 1, y up.
  brightness(x, y) {
    const wide = this.u.aspect.value / 2, away = Math.hypot((1 - x) * wide + LAMP[0] - 0.5, LAMP[1] - y / 2, LAMP[2] + 0.4);
    return Math.min(1, 0.42 / (away * away * 1.2 + 0.3));
  }

  // How much there is to be seen of it, from 0 to 1, and from where it is looked at.
  show(seen, time, [x, y]) {
    this.u.seen.value = BRIGHT * seen; this.u.time.value = time; this.u.eye.value.set(x * 5, y * 5, 0);
    this.mesh.visible = seen > 1e-3;
    if (!this.mesh.visible) this.fresh = 0;
  }

  // Moving, it gathers from picture to picture. That begins under the flash, where nobody sees it. A
  // still has to be there at once.
  render(renderer, whole) {
    if (!this.mesh.visible) return;
    for (let i = whole ? 24 : 1; i > 0; i -= 1) {
      this.fresh += 1;
      this.count = (this.count || 0) + 1;
      this.u.toss.value = (this.count * 0.61803398875) % 1;
      this.u.kept.value = Math.min(whole ? 1 : KEPT, 1 - 1 / this.fresh);
      const [now, last] = this.layers;
      this.before.value = last.texture;
      renderer.setRenderTarget(now);
      this.quad.render(renderer);
      this.shown.value = now.texture;
      this.layers = [last, now];
    }
  }

  end() { this.map?.dispose(); this.layers?.forEach((one) => one.dispose()); }
}
