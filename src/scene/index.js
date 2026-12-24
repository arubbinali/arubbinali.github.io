// The living scene: one canvas, driven by scroll. See README.md for how it works.
import {
  LinearSRGBColorSpace, Mesh, NodeMaterial, NoToneMapping, PlaneGeometry, QuadMesh, Vector2, Vector3, WebGPURenderer,
} from "three/webgpu";
import {
  Fn, dot, exp, float, length, max, mix, positionGeometry, pow, screenCoordinate, screenUV, select, smoothstep, texture, uint, uniform, uvec2, vec2, vec3, vec4,
} from "three/tsl";
import { bakeFlow, bakeRough, bakeSky, pcg2 } from "./noise.js";
import { bakeGalaxy, traceGalaxy } from "./galaxy.js";
import { THREADS, aizawaPaths } from "./threads.js";
import { traceHole } from "./hole.js";
import { Lens } from "./lens.js";
import { FULL, Particles } from "./particles.js";
import { Glow, film, target } from "./post.js";
import { paperAt } from "./paper.js";
import { BURST, ease, fronts, shotAt } from "./timeline.js";

const DEG = Math.PI / 180;

// Follows a value the way something heavy does: starts slowly, arrives without bouncing.
class Follow {
  constructor(rate, value = 0) { this.rate = rate; this.value = value; this.speed = 0; }
  jump(value) { this.value = value; this.speed = 0; }
  step(goal, dt) {
    const e = Math.exp(-this.rate * dt), away = this.value - goal, k = (this.speed + this.rate * away) * dt;
    this.speed = (this.speed - this.rate * k) * e;
    this.value = goal + (away + k) * e;
    return this.value;
  }
}

function sceneUniforms() {
  const v3 = () => uniform(new Vector3()), v2 = () => uniform(new Vector2()), n = (x = 0) => uniform(x);
  return {
    eye: v3(), right: v3(), up: v3(), ahead: v3(), eyeWas: v3(), rightWas: v3(), upWas: v3(), aheadWas: v3(),
    fast: n(), slow: n(), time: n(), clock: n(), wind: n(), fastWas: n(), slowWas: n(), timeWas: n(), clockWas: n(), windWas: n(),
    inner: n(3), outer: n(30), gain: n(4), falloff: n(3), mass: n(), tear: n(), disc: n(1), ring: n(), sky: n(), lift: n(), thickness: n(0.1),
    unwind: n(), turn: n(), flash: n(), galaxy: n(), core: n(0.3), paper: n(-4), dark: n(-6),
    screen: v2(), pixel: n(0.001), trace: n(0.001), shift: v2(), plane: v2(), dot: n(1), focus: n(50), aperture: n(0), widest: n(30), longest: n(90),
    share: n(1), hush: n(0.06), gap: n(0), grain: n(1), frame: n(), exposure: n(1), threads: n(120), reach: n(0.0003), bar: n(90),
  };
}

export class LivingScene {
  constructor({ canvas, count = 262144, traceScale = 0.75, scale = 1, forceWebGL = false, track = false, breathe = true }) {
    this.canvas = canvas;
    this.options = { count, traceScale, scale, track };
    this.renderer = new WebGPURenderer({ canvas, antialias: false, depth: false, stencil: false, alpha: false, trackTimestamp: track, forceWebGL });
    this.u = sceneUniforms();
    this.goal = 0;
    this.camera = new Follow(8);
    this.fast = new Follow(13);
    this.slow = new Follow(4.2);
    this.pointer = { x: 0, y: 0, fx: new Follow(5), fy: new Follow(5), near: new Follow(3) };
    this.time = 0;
    this.clock = 0;
    this.breathing = breathe;
    this.breathTime = 0;
    this.width = this.height = 0;
  }

  async init() {
    const { renderer, u, options } = this;
    await renderer.init();
    this.webgpu = renderer.backend.isWebGPUBackend === true;
    renderer.toneMapping = NoToneMapping;
    renderer.outputColorSpace = LinearSRGBColorSpace;
    renderer.autoClear = false;
    const big = options.count >= 200000;
    const maps = {
      rough: bakeRough(renderer, 512).texture,
      gas: bakeFlow(renderer, big ? 2048 : 1024, this.webgpu || big ? 8 : 4).texture,
      sky: bakeSky(renderer, big ? 2048 : 1024).texture,
      galaxy: bakeGalaxy(renderer, big ? 2048 : 1024).texture,
    };
    this.maps = maps;
    this.lens = new Lens();
    this.traced = target(1, 1);
    this.main = target(1, 1);
    const roughMap = texture(maps.rough);

    const hole = new NodeMaterial();
    hole.depthTest = hole.depthWrite = false;
    const steps = big ? 16 : 12;
    this.stepsPerRay = steps * 2 + 14; // two crossings of the disc, then out to the sky
    hole.fragmentNode = traceHole({ gas: maps.gas, sky: maps.sky, u, steps, slices: big ? 3 : 2 });
    this.holeQuad = new QuadMesh(hole);
    const disc = new NodeMaterial();
    disc.depthTest = disc.depthWrite = false;
    disc.fragmentNode = traceGalaxy({ map: maps.galaxy, gas: maps.gas, sky: maps.sky, u, steps: big ? 3 : 2 });
    this.galaxyQuad = new QuadMesh(disc);

    this.particles = new Particles({ count: options.count, u, lens: this.lens, maps: { ...maps, rough: roughMap, paths: aizawaPaths(), bent: this.traced.texture } });
    renderer.compute(this.particles.settle);

    // The ground under the particles: the traced picture, and where it is a negative.
    const ground = new NodeMaterial();
    ground.depthTest = ground.depthWrite = false;
    ground.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    ground.fragmentNode = Fn(() => {
      const ndc = vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2)));
      const q = ndc.sub(u.shift).mul(u.plane).toVar();
      const paper = select(u.paper.greaterThan(-3.99).and(u.dark.lessThan(97.9)), paperAt(q, screenCoordinate.xy.div(u.dot), u, roughMap), float(0));
      const heart = exp(length(q).div(u.plane.y).mul(-9)).mul(u.flash);
      return vec4(texture(this.traced.texture, screenUV).x.add(heart.mul(14)), 0, 0, paper);
    })();
    this.ground = new Mesh(new PlaneGeometry(2, 2), ground);
    this.ground.frustumCulled = false;
    this.ground.renderOrder = -1;
    this.particles.scene.add(this.ground);

    this.glow = new Glow(this.main.texture);

    const final = new NodeMaterial();
    final.depthTest = final.depthWrite = false;
    final.fragmentNode = Fn(() => {
      const raw = texture(this.main.texture, screenUV).toVar();
      const halo = texture(this.glow.texture, screenUV).toVar();
      const ndc = screenUV.mul(2).sub(1);
      const vignette = float(1).sub(dot(ndc, ndc).mul(0.16));
      // Calmer along the top and the bottom, where the page has its words.
      const y = screenCoordinate.y;
      const calm = float(1).sub(max(smoothstep(u.bar, u.bar.mul(0.3), y), smoothstep(u.bar, u.bar.mul(0.3), u.screen.y.sub(y))).mul(0.62));
      const seen = pow(film(raw.x.add(halo.x.mul(0.06)).mul(u.exposure).mul(vignette).mul(calm)), 1 / 2.2).toVar();
      // The negative: the same light, printed dark on paper.
      const pixel = screenCoordinate.xy;
      const fibre = roughMap.sample(pixel.mul(0.0061)).level(0).x.sub(0.5).mul(0.02).add(roughMap.sample(pixel.mul(0.031)).level(0).y.sub(0.5).mul(0.018));
      const print = float(0.945).add(fibre).sub(dot(ndc, ndc).mul(0.018)).mul(float(1).sub(pow(seen, 1.12).mul(0.985)));
      const shown = mix(seen, print, raw.w).toVar();
      // Grain like silver in film: strongest in the greys, gone in pure black.
      const h = vec2(pcg2(uvec2(pixel).add(uvec2(uint(u.frame).mul(uint(157)), uint(u.frame).mul(uint(269)))))).mul(1 / 4294967296).toVar();
      const speck = h.x.add(h.y).sub(1).toVar();
      const body = shown.mul(shown.oneMinus()).mul(4).mul(0.055).add(0.006);
      shown.addAssign(speck.mul(body).mul(u.grain));
      return vec4(vec3(shown), 1);
    })();
    this.finalQuad = new QuadMesh(final);
    this.ready = true;
    return this;
  }

  resize(width, height, ratio = 1) {
    if (!this.ready) return;
    const { renderer, options, u } = this;
    this.width = width; this.height = height; this.ratio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    const w = Math.max(2, Math.round(width * ratio * options.scale)), h = Math.max(2, Math.round(height * ratio * options.scale));
    this.main.setSize(w, h);
    this.traced.setSize(Math.max(2, Math.round(w * options.traceScale)), Math.max(2, Math.round(h * options.traceScale)));
    this.glow.setSize(w, h);
    u.screen.value.set(w, h);
    u.bar.value = (100 * h) / height;
  }

  setCount(count) {
    const n = Math.min(count, this.particles.count);
    this.particles.setCount(n);
    this.u.share.value = FULL / n;
    // Enough threads for the grains to touch along each of them.
    const threads = Math.min(THREADS, Math.max(24, Math.round(n / 3400)));
    this.u.threads.value = threads;
    this.u.reach.value = (0.8 * threads) / (n * 0.725);
  }

  aim(shot, sway, set) {
    const { u } = this, a = (shot.tilt + sway.tilt) * DEG, y = (shot.yaw + sway.yaw) * DEG, r = shot.roll * DEG;
    const ca = Math.cos(a), sa = Math.sin(a), cy = Math.cos(y), sy = Math.sin(y), cr = Math.cos(r), sr = Math.sin(r);
    const spin = (x, yy, z) => [x * cy - yy * sy, x * sy + yy * cy, z];
    const back = spin(0, -sa, ca), right0 = spin(1, 0, 0), up0 = spin(0, ca, sa);
    const right = right0.map((v, i) => v * cr + up0[i] * sr), up = up0.map((v, i) => v * cr - right0[i] * sr);
    const tan = Math.tan((shot.fov * DEG) / 2), aspect = this.width / this.height;
    u[`eye${set}`].value.set(back[0] * shot.distance, back[1] * shot.distance, back[2] * shot.distance);
    u[`right${set}`].value.set(...right).multiplyScalar(tan * aspect);
    u[`up${set}`].value.set(...up).multiplyScalar(tan);
    u[`ahead${set}`].value.set(-back[0], -back[1], -back[2]);
    if (!set) {
      u.pixel.value = (2 * tan) / u.screen.value.y;
      u.trace.value = (2 * tan) / this.traced.height;
      u.plane.value.set(tan * aspect * shot.distance, tan * shot.distance);
    }
  }

  // Everything that changes from frame to frame.
  update(dt) {
    const { pointer } = this;
    const last = { p: this.camera.value, fast: this.fast.value, slow: this.slow.value };
    this.camera.step(this.goal, dt);
    this.fast.step(this.goal, dt);
    this.slow.step(this.goal, dt);
    pointer.fx.step(pointer.x, dt);
    pointer.fy.step(pointer.y, dt);
    if (this.breathing) { this.time += dt; this.breathTime += dt; }
    this.state(last, dt);
  }

  state(last, dt) {
    const { u } = this, p = this.camera.value, aspect = this.width / this.height;
    const shot = shotAt(p, aspect);
    this.shot = shot;
    const moving = this.breathing ? 1 : 0;
    if (this.breathing) this.clock += dt * 2.1 * shot.run;
    // In for a little under half the time, out for the rest.
    const phase = (this.breathTime / 5.6) % 1;
    const breath = 0.5 - 0.5 * Math.cos(Math.PI * (phase < 0.42 ? phase / 0.42 : 1 + (phase - 0.42) / 0.58));
    this.breath = breath;
    const t = this.time;
    const loose = ease(0.5, 1.6, p); // the camera floats once there is something to look around
    const sway = (time) => ({
      tilt: (Math.sin(time * 0.21) * 0.5 + Math.sin(time * 0.13 + 1) * 0.4 - this.pointer.fy.value * 2.2) * loose,
      yaw: (Math.sin(time * 0.17 + 2) * 0.7 + Math.sin(time * 0.11) * 0.5 + this.pointer.fx.value * 2.6) * loose,
    });
    this.aim(shot, sway(t), "");
    this.aim(shotAt(last.p, aspect), sway(t - (moving * dt)), "Was");

    const shutter = 0.6; // how much of the frame the shutter is open
    const back = (now, was) => now - (now - was) * shutter;
    u.fast.value = this.fast.value; u.slow.value = this.slow.value;
    u.fastWas.value = back(this.fast.value, last.fast); u.slowWas.value = back(this.slow.value, last.slow);
    u.time.value = t; u.timeWas.value = t - 0.02;
    u.clock.value = this.clock; u.clockWas.value = this.clock;
    const windWas = shotAt(back(p, last.p), aspect).wind;
    u.wind.value = shot.wind; u.windWas.value = windWas;
    for (const key of ["inner", "outer", "falloff", "mass", "tear", "ring", "sky", "lift", "galaxy", "unwind", "disc", "flash"]) u[key].value = shot[key];
    const { paper, dark } = fronts(shot);
    u.paper.value = paper; u.dark.value = dark;
    u.gain.value = shot.gain * (0.93 + 0.14 * breath);
    u.core.value = 1.25 * (0.92 + 0.16 * breath);
    u.turn.value = t * 0.0022 + 0.4;
    u.focus.value = shot.distance;
    const h = u.screen.value.y;
    u.dot.value = h / 900;
    u.aperture.value = 0.03 * Math.min(1, shot.distance / 20);
    u.widest.value = h / 26; u.longest.value = h / 8;
    u.frame.value = Math.floor(t * 24) % 4096;
    this.lens.update(u.eye.value.length(), shot.mass);
  }

  draw() {
    const { renderer } = this;
    renderer.compute(this.particles.place);
    renderer.setRenderTarget(this.traced);
    // Both trace the same empty sky at the moment of the burst, so the change cannot be seen.
    (this.camera.value > BURST ? this.galaxyQuad : this.holeQuad).render(renderer);
    renderer.setRenderTarget(this.main);
    renderer.clear();
    renderer.render(this.particles.scene, this.particles.camera);
    this.glow.render(renderer);
    renderer.setRenderTarget(null);
    this.finalQuad.render(renderer);
  }

  // A still at an exact place and time, for pictures and tests.
  still({ p = 0, time = 40, clock = 60, breath = 1.2, pointer = [0, 0] }) {
    this.goal = p;
    for (const f of [this.camera, this.fast, this.slow]) f.jump(p);
    this.pointer.x = pointer[0]; this.pointer.y = pointer[1];
    this.pointer.fx.jump(pointer[0]); this.pointer.fy.jump(pointer[1]);
    this.time = time; this.clock = clock; this.breathTime = breath;
    this.state({ p, fast: p, slow: p }, 0);
    this.draw();
  }

  dispose() { this.renderer.dispose(); }
}

