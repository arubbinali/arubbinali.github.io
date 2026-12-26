// The living scene: one canvas, driven by scroll. See README.md for how it works.
import {
  LinearSRGBColorSpace, Mesh, NodeMaterial, NoToneMapping, PlaneGeometry, QuadMesh, Vector2, Vector3, Vector4, WebGPURenderer,
} from "three/webgpu";
import {
  Fn, If, Loop, abs, cos, dot, float, int, length, max, mix, positionGeometry, pow, screenCoordinate, screenUV, smoothstep, texture, uniform, varying, vec2, vec3, vec4,
} from "three/tsl";
import { Builder, breathe } from "./build.js";
import { SKY, bakeRough, bakeSky } from "./noise.js";
import { FULL, Particles } from "./particles.js";
import { Glow, film, target } from "./post.js";
import { chance, paperAt, paperFibre, quietSpots } from "./paper.js";
import { EVEN, RISE, STEPS, WAVES, smokeAt } from "./smoke.js";
import { CLEAR, FLASH, ease, fronts, shotAt, wound } from "./timeline.js";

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

// The currents that carry the clouds (smoke.js): how fast, and where something was `age` seconds ago.
const currents = Fn(([p, t]) => WAVES.reduce((sum, [x, y, speed, change, from]) => {
  const k = Math.hypot(x, y);
  return sum.add(vec2((-y / k) * speed, (x / k) * speed).mul(cos(dot(p, vec2(x, y)).add(t.mul(change)).add(from))));
}, vec2(...RISE))).setLayout({ name: "currents", type: "vec2", inputs: [{ name: "p", type: "vec2" }, { name: "t", type: "float" }] });
const carried = Fn(([p, age, t]) => {
  const at = vec2(p).toVar();
  Loop({ start: int(0), end: int(STEPS), type: "int", condition: "<" }, () => { at.subAssign(currents(at, t).mul(age).div(STEPS)); });
  return at;
}).setLayout({ name: "carried", type: "vec2", inputs: [{ name: "p", type: "vec2" }, { name: "age", type: "float" }, { name: "t", type: "float" }] });

function sceneUniforms() {
  const v3 = () => uniform(new Vector3()), v2 = () => uniform(new Vector2()), n = (x = 0) => uniform(x);
  return {
    eye: v3(), right: v3(), up: v3(), ahead: v3(), eyeWas: v3(), rightWas: v3(), upWas: v3(), aheadWas: v3(),
    fast: n(), slow: n(), time: n(), wind: n(), coil: n(), fastWas: n(), slowWas: n(), timeWas: n(), windWas: n(), coilWas: n(),
    sky: n(), skyAt: uniform(new Vector4(0.5, 0.5, 0.5, 0.5)), smoke: [0, 1, 2].map(() => uniform(new Vector4())), drift: n(), bloom: n(0.06), flash: n(), paper: n(9), dark: n(-9), light: n(), still: n(),
    screen: v2(), pixel: n(0.001), shift: v2(), plane: v2(), dot: n(1), fine: n(0.35), focus: n(50), aperture: n(0), widest: n(30), longest: n(90),
    share: n(1), hush: n(0.06), gap: n(0), grain: n(1), toss: v2(), looks: uniform(2, "int"), exposure: n(1), hair: n(0.05), bar: n(90), room: n(110), calm: n(),
    threads: n(4), points: n(1), pitch: n(2.6), beside: n(0.8), wide: n(5), tiny: n(1), largest: n(1e3),
  };
}

export class LivingScene {
  constructor({ canvas, count = 262144, forceWebGL = false, track = false, moves = true, fine = true, light = false }) {
    this.canvas = canvas;
    this.options = { count, track, fine };
    this.renderer = new WebGPURenderer({ canvas, antialias: false, depth: false, stencil: false, alpha: false, trackTimestamp: true, forceWebGL });
    this.u = sceneUniforms();
    this.goal = 0;
    this.camera = new Follow(8);
    this.fast = new Follow(13);
    this.slow = new Follow(4.2);
    this.late = 0; // where the flash is
    this.sky = new Follow(1.7); // how much is to be seen of the clouds
    this.pointer = { x: 0, y: 0, fx: new Follow(5), fy: new Follow(5) };
    this.time = 0;
    this.moves = moves;
    this.width = this.height = 0;
    this.quiet = quietSpots();
    this.turnTo(light);
  }

  async init() {
    const { renderer, u, options } = this;
    await renderer.init();
    const { backend } = renderer;
    this.webgpu = backend.isWebGPUBackend === true;
    this.canTime = this.webgpu && backend.trackTimestamp === true; // some graphics cards tell how long they work
    backend.trackTimestamp = options.track && backend.trackTimestamp;
    renderer.toneMapping = NoToneMapping;
    renderer.outputColorSpace = LinearSRGBColorSpace;
    renderer.autoClear = false;
    const make = new Builder(renderer);
    const baked = [bakeRough(512), bakeRough(512, 2, 0.4), bakeSky(options.fine ? 1 : 0.5)];
    for (const one of baked) await make.drawing(one.quad, one.quad.camera, one.target);
    const [rough, silk, sky] = baked.map((one) => one.texture);
    this.main = target(1, 1);
    const roughMap = texture(rough), silkMap = texture(silk), specks = chance();

    this.particles = new Particles({ count: options.count, u, maps: { rough: roughMap, silk: silkMap, specks: specks.value }, bunch: this.webgpu ? 256 : 1 });
    await make.computing(this.particles.program);

    // The ground under the particles: the clouds far behind.
    const ground = new NodeMaterial();
    ground.depthTest = ground.depthWrite = false;
    ground.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    // A place on the screen, measured in the world around the middle.
    const on = () => vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2)));
    const around = () => on().sub(u.shift).mul(u.plane).toVar();
    // They move like smoke. Where to is worked out for the corners of a coarse net only.
    const clouds = texture(sky), wide = vec2(SKY, 1), here = u.skyAt.xy.add(positionGeometry.xy.mul(u.skyAt.zw)).mul(wide);
    const parts = u.smoke.map((one) => [varying(carried(here, one.w, u.drift).add(one.xy).div(wide)), one.z]);
    ground.fragmentNode = Fn(() => {
      const all = parts.reduce((sum, [at, share]) => sum.add(clouds.sample(at).level(0).x.mul(share)), float(0));
      const seen = max(all.sub(0.13).mul(EVEN).add(0.13), 0).toVar();
      return vec4(seen.mul(seen).mul(u.sky), 0, 0, 0);
    })();
    this.ground = new Mesh(new PlaneGeometry(2, 2, 96, 60), ground);
    this.ground.frustumCulled = false;
    this.ground.renderOrder = -1;
    this.particles.scene.add(this.ground);
    await make.drawing(this.particles.scene, this.particles.camera, this.main);

    this.glow = new Glow(this.main.texture);
    for (const { quad, target: into } of [...this.glow.down, ...this.glow.up]) await make.drawing(quad, quad.camera, into);

    const final = new NodeMaterial();
    final.depthTest = final.depthWrite = false;
    final.fragmentNode = Fn(() => {
      const raw = texture(this.main.texture, screenUV).x.toVar(), halo = texture(this.glow.texture, screenUV).x.toVar();
      const ndc = screenUV.mul(2).sub(1), edge = dot(ndc, ndc).toVar();
      const vignette = float(1).sub(edge.mul(0.16));
      // Calmer along the top and the bottom, where the page has its words.
      const y = screenCoordinate.y;
      const calm = float(1).sub(max(smoothstep(u.bar, u.bar.mul(0.3), y), smoothstep(u.bar, u.bar.mul(0.3), u.screen.y.sub(y))).mul(0.62));
      const pixel = screenCoordinate.xy, place = screenUV.mul(u.screen), at = place.div(u.dot);
      const word = vec2(0).toVar();
      If(u.calm.greaterThan(0), () => {
        const slanted = vec2(at.x.mul(0.0041).add(at.y.mul(0.0027)), at.y.mul(0.0041).sub(at.x.mul(0.0027)));
        word.assign(this.quiet.at(place, u.dot.mul(46), max(roughMap.sample(slanted).level(0).x.sub(0.5).mul(2.4).add(1), 0.45)));
      });
      const seen = pow(film(raw.add(halo.mul(u.bloom)).mul(u.exposure).mul(vignette).mul(calm)), 1 / 2.2).mul(word.y.oneMinus()).toVar();
      const shown = seen.toVar();
      If(u.light.greaterThan(0).or(u.flash.greaterThan(0)), () => {
        const paper = float(0).toVar();
        If(u.flash.greaterThan(0), () => { paper.assign(paperAt(around().div(length(u.plane)), at, u, roughMap, word.x, specks)); });
        paper.assign(mix(paper, paper.oneMinus(), u.light)); // light mode is the same picture as a negative
        // The negative: the same light, printed dark on paper. While ink runs over the page it is
        // the plain negative instead, because that is what the ink makes of the dark one.
        const fibre = paperFibre(pixel, roughMap, silkMap, specks);
        const print = mix(abs(float(0.945).sub(seen)), float(0.945).add(fibre).sub(edge.mul(0.018)).mul(float(1).sub(pow(seen, 1.12).mul(0.985))), u.still);
        shown.assign(mix(seen, print, paper));
      });
      // Grain like silver in film: strongest in the greys, gone in pure black. It is thrown
      // anew 24 times a second.
      const h = specks.sample(pixel.add(u.toss).mul(1 / 256)).level(0);
      const speck = h.x.add(h.y).sub(1).toVar();
      shown.addAssign(speck.mul(shown.mul(shown.oneMinus()).mul(4).mul(0.032).add(0.005)).mul(u.grain));
      return vec4(vec3(shown), 1);
    })();
    this.finalQuad = new QuadMesh(final);
    await make.drawing(this.finalQuad, this.finalQuad.camera);

    await make.done();
    for (const one of baked) await one.draw(renderer, Math.ceil(one.target.height / 160), async () => { await this.finished(); await breathe(); });
    this.ready = true;
    return this;
  }

  resize(width, height, ratio = 1) {
    if (!this.ready) return;
    const { renderer, u } = this;
    this.width = width; this.height = height; this.ratio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    const w = Math.max(2, Math.floor(width * ratio)), h = Math.max(2, Math.floor(height * ratio));
    this.main.setSize(w, h);
    this.glow.setSize(w, h);
    u.screen.value.set(w, h);
    u.bar.value = (100 * h) / height;
  }

  setCount(count) {
    const { u } = this;
    this.count = Math.min(count, this.particles.count);
    this.particles.setCount(this.count);
    this.share = FULL / this.count;
    this.many = (this.count / 65536) ** 0.14;
    u.threads.value = this.count > 400000 ? 4 : this.count > 200000 ? 3 : 2;
    this.hair = [Math.min(0.2, 48000 / this.count), Math.min(0.3, 0.15 * Math.sqrt(720896 / this.count))]; // half a stroke: so long that those of one fibre meet, and at home
    this.room = 110 * Math.min(4, Math.max(0.5, 262144 / this.count)); // how much one stroke may cover, in pixels
  }

  // Keeps it quiet behind a word on the page. Its place is in CSS pixels from the middle of
  // the screen. `lean` is above 0 for paper and below for black, `calm` goes from 0 to 1.
  keepQuiet(i, { x, y, w, h }, lean, calm) {
    const { x: across, y: down } = this.u.screen.value, k = down / this.height;
    this.quiet.set(i, across / 2 + x * k, down / 2 + y * k, w * k, h * k, lean, calm);
  }

  // How long one picture at p takes, in milliseconds.
  async cost(p) {
    let best = Infinity;
    for (let i = 0; i < 6 && (i < 2 || best < 200); i += 1) {
      const from = performance.now();
      this.pose({ p, time: 40 + i / 60 });
      this.u.looks.value = 2; // as heavy as it gets
      let ms = this.canTime ? await this.timed() : null;
      if (ms === null) { for (let j = 0; j < 3; j += 1) this.draw(); await this.finished(); ms = (performance.now() - from) / 3; await breathe(); }
      if (i > 0) best = Math.min(best, ms); // the first one is always slower
    }
    return best;
  }

  // Draws, and answers with how long the graphics card worked on it. Or with null, if it went
  // away meanwhile.
  async timed() {
    const { renderer } = this, { backend } = renderer, before = backend.trackTimestamp;
    let times = [];
    backend.trackTimestamp = true;
    try {
      this.draw();
      times = ["render", "compute"].map((kind) => renderer.resolveTimestampsAsync(kind));
    } finally { backend.trackTimestamp = before; }
    const both = await Promise.all(times).catch(() => null);
    if (!both) { this.canTime = false; return null; }
    for (const kind of ["render", "compute"]) backend.timestampQueryPool[kind]?.timestamps.clear();
    return both[0] + (this.dusty ? both[1] : 0);
  }

  // Waits until the graphics card has done everything it was asked.
  async finished() {
    const { device, gl } = this.renderer.backend;
    if (device) await device.queue.onSubmittedWorkDone();
    else gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  aim(shot, sway, set) {
    const { u } = this, a = (shot.tilt + sway.tilt) * DEG, y = sway.yaw * DEG, r = shot.roll * DEG;
    const ca = Math.cos(a), sa = Math.sin(a), cy = Math.cos(y), sy = Math.sin(y), cr = Math.cos(r), sr = Math.sin(r);
    const spin = (x, yy, z) => [x * cy - yy * sy, x * sy + yy * cy, z];
    const back = spin(0, -sa, ca), right0 = spin(1, 0, 0), up0 = spin(0, ca, sa);
    const right = right0.map((v, i) => v * cr + up0[i] * sr), up = up0.map((v, i) => v * cr - right0[i] * sr);
    const tan = Math.tan((shot.fov * DEG) / 2), aspect = this.width / this.height;
    u[`eye${set}`].value.set(...back).multiplyScalar(shot.distance);
    u[`right${set}`].value.set(...right).multiplyScalar(tan * aspect);
    u[`up${set}`].value.set(...up).multiplyScalar(tan);
    u[`ahead${set}`].value.set(-back[0], -back[1], -back[2]);
    if (!set) {
      u.pixel.value = (2 * tan) / u.screen.value.y;
      u.plane.value.set(tan * aspect * shot.distance, tan * shot.distance);
    }
  }

  // Light mode or dark mode, at once: the ink over the page (theme/ink.js) is what makes it look
  // like more than that. The fibres of the paper come out a little later.
  turnTo(light) { this.light = light; this.u.light.value = light ? 1 : 0; this.u.still.value = 0; }

  // Everything that changes from frame to frame.
  update(dt) {
    const { pointer } = this, last = { p: this.camera.value, fast: this.fast.value, slow: this.slow.value };
    this.camera.step(this.goal, dt);
    this.fast.step(this.goal, dt);
    this.slow.step(this.goal, dt);
    pointer.fx.step(pointer.x, dt);
    pointer.fy.step(pointer.y, dt);
    const step = Math.min(dt, 0.05), p = this.camera.value;
    // Down to the directory the flash is never hurried, however fast somebody scrolls: the white
    // is there soon, but the dark takes two seconds.
    this.late = p <= this.late ? p : Math.min(p, Math.max(this.late, FLASH) + step * (this.late < CLEAR ? 1.5 : 0.5));
    if (this.moves) this.time += step;
    this.u.still.value = Math.max(0, Math.min(1, this.u.still.value + (this.wet ? -step : step) / 1.2));
    // The clouds come out slowly, and are out of the way sooner.
    const seen = shotAt(p, 1, this.late).sky;
    this.sky.rate = seen < this.sky.value ? 5 : 1.7;
    this.sky.step(seen, step);
    this.state(last, step);
  }

  state(last, dt) {
    const { u } = this, p = this.camera.value, aspect = this.width / this.height;
    const shot = shotAt(p, aspect, this.late);
    this.shot = shot;
    this.dusty = this.late < CLEAR; // there is something to follow
    const moving = this.moves ? 1 : 0;
    const t = this.time;
    const loose = ease(0.5, 1.6, p); // the camera floats once there is something to look around
    const sway = (time) => ({
      tilt: (Math.sin(time * 0.21) * 0.5 + Math.sin(time * 0.13 + 1) * 0.4 - this.pointer.fy.value * 2.2) * loose,
      yaw: (Math.sin(time * 0.17 + 2) * 0.7 + Math.sin(time * 0.11) * 0.5 + this.pointer.fx.value * 2.6) * loose,
    });
    // A slow device moves further from one picture to the next. Its streaks may not grow with
    // that: past a 45th of a second they would turn the silk into splinters.
    const brief = Math.min(1, 1 / 45 / Math.max(dt, 1e-4));
    const since = (now, was, open = 1) => now - (now - was) * open * brief;
    this.aim(shot, sway(t), "");
    this.aim(shotAt(since(p, last.p, 0.5), aspect), sway(t - moving * dt * brief * 0.5), "Was");

    const shutter = 0.3; // how much of the frame the shutter is open: short, so that all stays sharp
    const before = (now, was) => since(now, was, shutter);
    u.fast.value = wound(this.fast.value); u.slow.value = wound(this.slow.value);
    u.fastWas.value = wound(before(this.fast.value, last.fast)); u.slowWas.value = wound(before(this.slow.value, last.slow));
    u.time.value = t; u.timeWas.value = t - 0.02;
    const was = shotAt(before(p, last.p), aspect);
    u.wind.value = shot.wind; u.windWas.value = was.wind; u.coil.value = shot.coil; u.coilWas.value = was.coil;
    u.sky.value = this.sky.value * 0.13 * (1 - 0.2 * shot.tall);
    const { paper, dark } = fronts(shot);
    u.paper.value = paper; u.dark.value = dark; u.flash.value = shot.flood > 0 && shot.window < 1 ? 1 : 0;
    // The clouds are far away: they drift, and hardly follow the camera.
    const turned = sway(t), fits = Math.min(1, aspect / SKY), high = Math.min(1, SKY / aspect), zoom = 0.446;
    u.drift.value = t;
    smokeAt(t).forEach((one, i) => u.smoke[i].value.set(...one));
    u.skyAt.value.set(0.5 + turned.yaw * DEG * 0.2, 0.5 - turned.tilt * DEG * 0.2, zoom * fits, zoom * high);
    u.focus.value = shot.distance;
    // At home the strokes of the dust are rows of points. While they are wound up they become lines.
    u.points.value = 1 - ease(0.42, 0.8, p);
    u.hair.value = this.hair[0] + (this.hair[1] - this.hair[0]) * u.points.value;
    // On a tall screen the forms are smaller and the grains are not, so each gives less light.
    // And many faint points look darker than a few bright ones with the same light.
    u.share.value = this.share * (1 - (0.55 - 0.15 * u.points.value) * shot.tall) * shot.dust * (1 + (this.many - 1) * u.points.value);
    const h = u.screen.value.y;
    u.dot.value = h / 900;
    const finer = 1 - ease(0.5, 1.4, p); // the dust is finer than what is wound of it
    u.fine.value = 0.55 - 0.2 * finer;
    u.room.value = this.room * u.dot.value ** 2;
    u.aperture.value = 0.03 * Math.min(1, shot.distance / 20) * (1 - 0.8 * finer);
    u.widest.value = (h / 26) * (1 - 0.95 * u.points.value); u.largest.value = h * (0.05 - 0.0491 * u.points.value ** 0.25);
    u.beside.value = u.dot.value * 0.4; u.wide.value = u.dot.value * 2.2; u.longest.value = h / 8;
    const toss = Math.imul(Math.floor(t * 24) + 1, 2654435761) >>> 16;
    u.toss.value.set(toss & 255, toss >>> 8);
    // Standing still, the dust need not be asked where it was a moment ago.
    u.looks.value = Math.abs(u.fast.value - u.fastWas.value) + Math.abs(u.slow.value - u.slowWas.value) > 1e-6 ? 2 : 1;
  }

  draw() {
    const { renderer, particles } = this;
    particles.mesh.visible = this.dusty;
    this.ground.visible = this.u.sky.value > 1e-4;
    if (this.dusty) renderer.compute(particles.program);
    renderer.setRenderTarget(this.main);
    renderer.clear();
    renderer.render(particles.scene, particles.camera);
    this.glow.render(renderer);
    renderer.setRenderTarget(null);
    this.finalQuad.render(renderer);
  }

  // A still at an exact place and time.
  still(moment) { this.pose(moment); this.draw(); }

  pose({ p = 0, time = 40, pointer = [0, 0] }) {
    this.goal = p;
    for (const f of [this.camera, this.fast, this.slow]) f.jump(p);
    this.late = p;
    this.sky.jump(shotAt(p, 1).sky);
    this.pointer.x = pointer[0]; this.pointer.y = pointer[1];
    this.pointer.fx.jump(pointer[0]); this.pointer.fy.jump(pointer[1]);
    this.time = time;
    this.u.still.value = 1;
    this.state({ p, fast: p, slow: p }, 0);
  }

  // three.js leaves the graphics card as it is, so that is given back here.
  dispose() {
    const { renderer } = this, { device, gl } = renderer.backend;
    renderer.onDeviceLost = () => {};
    renderer.dispose();
    device?.destroy();
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
