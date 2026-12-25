// The living scene: one canvas, driven by scroll. See README.md for how it works.
import {
  LinearSRGBColorSpace, Mesh, NodeMaterial, NoToneMapping, PlaneGeometry, QuadMesh, Vector2, Vector3, WebGPURenderer,
} from "three/webgpu";
import {
  Fn, If, clamp, dot, exp, float, length, max, min, mix, positionGeometry, pow, screenCoordinate, screenUV, smoothstep, texture, uint, uniform, uvec2, vec2, vec3, vec4,
} from "three/tsl";
import { Builder, breathe } from "./build.js";
import { bakeFlow, bakeRough, bakeSky, pcg2 } from "./noise.js";
import { bakeGalaxy, traceGalaxy } from "./galaxy.js";
import { traceHole } from "./hole.js";
import { Lens } from "./lens.js";
import { Stars } from "./stars.js";
import { FULL, Particles } from "./particles.js";
import { Glow, film, release, target } from "./post.js";
import { paperAt, quietSpots } from "./paper.js";
import { LENGTH, SWAP, ease, fronts, shotAt } from "./timeline.js";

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

// How many rings of grains the disc has.
const ringsFor = (count) => Math.min(256, Math.max(24, Math.round(count / 3400)));

function sceneUniforms() {
  const v3 = () => uniform(new Vector3()), v2 = () => uniform(new Vector2()), n = (x = 0) => uniform(x);
  return {
    eye: v3(), right: v3(), up: v3(), ahead: v3(), eyeWas: v3(), rightWas: v3(), upWas: v3(), aheadWas: v3(),
    fast: n(), slow: n(), time: n(), clock: n(), wind: n(), fastWas: n(), slowWas: n(), timeWas: n(), clockWas: n(), windWas: n(),
    inner: n(3), outer: n(30), gain: n(4), falloff: n(3), mass: n(), tear: n(), disc: n(1), ring: n(), sky: n(), thickness: n(0.1),
    unwind: n(), turn: n(), heart: n(), galaxy: n(), core: n(0.3), carry: n(5), bloom: n(0.06), paper: n(-4), dark: n(-6),
    screen: v2(), pixel: n(0.001), trace: n(0.001), shift: v2(), plane: v2(), dot: n(1), fine: n(0.55), focus: n(50), aperture: n(0), widest: n(30), longest: n(90),
    share: n(1), hush: n(0.06), gap: n(0), grain: n(1), frame: n(), exposure: n(1), crisp: n(0), grid: v2(), base: n(1), few: n(1), rings: n(120), hair: n(0.05), bar: n(90), room: n(110),
  };
}

export class LivingScene {
  constructor({ canvas, count = 262144, traceScale = 0.75, scale = 1, forceWebGL = false, track = false, breathe = true, big = count >= 200000, small = false }) {
    this.canvas = canvas;
    this.options = { count, traceScale, scale, track, big, small };
    this.renderer = new WebGPURenderer({ canvas, antialias: false, depth: false, stencil: false, alpha: false, trackTimestamp: true, forceWebGL });
    this.u = sceneUniforms();
    this.goal = 0;
    this.camera = new Follow(8);
    this.fast = new Follow(13);
    this.slow = new Follow(4.2);
    this.pointer = { x: 0, y: 0, fx: new Follow(5), fy: new Follow(5), near: new Follow(3) };
    this.early = true; // there is only dust yet
    this.time = 0;
    this.clock = 0;
    this.breathing = breathe;
    this.breathTime = 0;
    this.width = this.height = 0;
    this.stars = new Stars(this.u);
    this.quiet = quietSpots();
    // A visit to one of the named stars: how far we are there, and where it is.
    this.guest = { id: null, near: new Follow(2.7), at: [new Follow(3.4), new Follow(3.4), new Follow(3.4)] };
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
    const { big, small } = options, fine = big && !small; // a small screen shows less of the maps
    const baked = [bakeRough(512), bakeRough(512, 2, 0.4), bakeFlow(big ? 2048 : 1024, this.webgpu || fine ? 8 : 4), bakeSky(fine ? 2048 : 1024), bakeGalaxy(fine ? 3072 : 2048)];
    for (const one of baked) await make.drawing(one.quad, one.quad.camera, one.target);
    const [rough, silk, gas, sky, galaxy] = baked.map((one) => one.texture);
    const maps = { rough, gas, sky, galaxy };
    this.lens = new Lens();
    // The galaxy is quicker to trace than the hole, so it gets a finer picture of its own.
    this.traced = { hole: target(), galaxy: target() };
    this.tracing = this.traced.hole; // the one in use, see state()
    this.behind = texture(this.tracing.texture);
    this.main = target(1, 1);
    const roughMap = texture(rough);

    const hole = new NodeMaterial();
    hole.depthTest = hole.depthWrite = false;
    const steps = fine ? 16 : 12;
    this.stepsPerRay = steps * 2 + 14; // two crossings of the disc, then out to the sky
    hole.fragmentNode = traceHole({ gas: maps.gas, sky: maps.sky, u, steps, slices: big ? 3 : 2 });
    this.holeQuad = new QuadMesh(hole);
    await make.drawing(this.holeQuad, this.holeQuad.camera, this.traced.hole);
    const disc = new NodeMaterial();
    disc.depthTest = disc.depthWrite = false;
    disc.fragmentNode = traceGalaxy({ map: maps.galaxy, rough: maps.rough, sky: maps.sky, u, steps: fine ? 3 : 2 });
    this.galaxyQuad = new QuadMesh(disc);
    await make.drawing(this.galaxyQuad, this.galaxyQuad.camera, this.traced.galaxy);

    this.particles = new Particles({ count: options.count, u, lens: this.lens, maps: { ...maps, rough: roughMap, silk: texture(silk), behind: this.behind } });
    for (const { program } of this.particles.parts) await make.computing(program);
    await make.computing(this.particles.settle);

    // The ground under the particles: the traced picture, and the light in the middle.
    const ground = new NodeMaterial();
    ground.depthTest = ground.depthWrite = false;
    ground.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    // A place on the screen, measured in the world around the middle.
    const around = () => vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2))).sub(u.shift).mul(u.plane).toVar();
    ground.fragmentNode = Fn(() => {
      const heart = exp(length(around()).div(min(u.plane.y, u.plane.x.mul(1.3))).mul(-9)).mul(u.heart).mul(max(this.behind.sample(screenUV).level(0).y, smoothstep(0.35, 0.9, u.heart))); // not in the hole's shadow, until it flares up
      const at = (away) => this.behind.sample(screenUV.add(away.mul(u.grid))).level(0).x.toVar();
      const kept = at(vec2(0));
      // Where it is smaller than the rest it gets enlarged here, and that makes its streaks soft
      // and jagged. So it is smoothed along them and sharpened across, and nothing gets brighter
      // or darker than what is there.
      If(u.crisp.greaterThan(0), () => {
        const [a, b, c, d] = [[1, 0], [-1, 0], [0, 1], [0, -1]].map((away) => at(vec2(...away)));
        const streak = vec2(d.sub(c), a.sub(b)).toVar(), clear = length(streak).toVar(), along = streak.div(max(clear, 1e-4)).toVar();
        const smooth = mix(kept, at(along).add(at(along.negate())).mul(0.5), smoothstep(0, 0.02, clear).mul(u.crisp));
        const sharp = smooth.add(kept.sub(a.add(b).add(c).add(d).mul(0.25)).mul(u.crisp));
        kept.assign(clamp(sharp, min(kept, min(min(a, b), min(c, d))), max(kept, max(max(a, b), max(c, d)))));
      });
      return vec4(release(kept).add(heart.mul(3)), 0, 0, 0);
    })();
    this.ground = new Mesh(new PlaneGeometry(2, 2), ground);
    this.ground.frustumCulled = false;
    this.ground.renderOrder = -1;
    const { dots, lines } = this.stars;
    this.particles.scene.add(this.ground, dots, lines);
    dots.visible = lines.visible = true;
    await make.drawing(this.particles.scene, this.particles.camera, this.main);
    dots.visible = lines.visible = false;

    this.glow = new Glow(this.main.texture);
    for (const { quad, target: into } of [...this.glow.down, ...this.glow.up]) await make.drawing(quad, quad.camera, into);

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
      const seen = pow(film(raw.x.add(halo.x.mul(u.bloom)).mul(u.exposure).mul(vignette).mul(calm)), 1 / 2.2).toVar();
      const pixel = screenCoordinate.xy, place = screenUV.mul(u.screen);
      const at = place.div(u.dot), slanted = vec2(at.x.mul(0.0041).add(at.y.mul(0.0027)), at.y.mul(0.0041).sub(at.x.mul(0.0027)));
      const ragged = max(roughMap.sample(slanted).level(0).x.sub(0.5).mul(2.4).add(1), 0.45);
      const word = this.quiet.at(place, u.dot.mul(46), ragged).toVar(), paper = float(0).toVar();
      seen.mulAssign(word.y.oneMinus());
      If(u.paper.greaterThan(-3.99), () => { paper.assign(paperAt(around(), at, u, roughMap, word.x)); });
      // The negative: the same light, printed dark on paper.
      const fibre = roughMap.sample(pixel.mul(0.0061)).level(0).x.sub(0.5).mul(0.02).add(roughMap.sample(pixel.mul(0.031)).level(0).y.sub(0.5).mul(0.018));
      const print = float(0.945).add(fibre).sub(dot(ndc, ndc).mul(0.018)).mul(float(1).sub(pow(seen, 1.12).mul(0.985)));
      const shown = mix(seen, print, paper).toVar();
      // Grain like silver in film: strongest in the greys, gone in pure black.
      const h = vec2(pcg2(uvec2(pixel).add(uvec2(uint(u.frame).mul(uint(157)), uint(u.frame).mul(uint(269)))))).mul(1 / 4294967296).toVar();
      const speck = h.x.add(h.y).sub(1).toVar();
      const body = shown.mul(shown.oneMinus()).mul(4).mul(0.055).add(0.006);
      shown.addAssign(speck.mul(body).mul(u.grain));
      // The one colour there is.
      const accent = pow(film(raw.y.add(halo.y.mul(0.05))), 1 / 2.2).mul(paper.oneMinus()).toVar();
      return vec4(vec3(1).sub(vec3(shown).oneMinus().mul(vec3(1).sub(vec3(0.03, 1, 0.94).mul(accent)))), 1);
    })();
    this.finalQuad = new QuadMesh(final);
    await make.drawing(this.finalQuad, this.finalQuad.camera);

    await make.done();
    for (const one of baked) { one.draw(renderer); await breathe(); }
    renderer.compute(this.particles.settle);
    this.ready = true;
    return this;
  }

  resize(width, height, ratio = 1, trace = this.options.traceScale) {
    if (!this.ready) return;
    const { renderer, options, u } = this;
    options.traceScale = trace;
    this.width = width; this.height = height; this.ratio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    const w = Math.max(2, Math.round(width * ratio * options.scale)), h = Math.max(2, Math.round(height * ratio * options.scale));
    this.main.setSize(w, h);
    const size = (scale) => [w, h].map((side) => Math.max(2, Math.round(side * scale)));
    this.traced.hole.setSize(...size(trace));
    this.traced.galaxy.setSize(...size(Math.min(1, trace * 1.35)));
    this.glow.setSize(w, h);
    this.empty = false;
    u.screen.value.set(w, h);
    u.bar.value = (100 * h) / height;
  }

  // More or fewer particles. In the beginning there can be more of them than later.
  setCount(count, dust = count) {
    const { u } = this;
    this.count = Math.min(count, this.particles.count);
    this.dust = Math.min(Math.max(dust, this.count), this.particles.count);
    this.particles.setCount(this.early ? this.dust : this.count);
    this.share = FULL / this.count;
    u.base.value = this.count; u.few.value = this.count / this.dust;
    u.hair.value = Math.min(0.2, 48000 / this.dust); // so long that the strokes of one fibre meet
    this.room = 110 * Math.min(4, Math.max(0.5, 262144 / this.count)); // how much one stroke may cover, in pixels
    this.spin(true);
  }

  // How many rings the disc has. Each grain belongs to one and would jump to another, so that
  // only changes where there is no disc to see.
  spin(anew) {
    const { rings } = this.u, wanted = ringsFor(this.count), p = this.camera.value;
    if (anew && !(p > 0.1 && p < LENGTH - 0.05)) rings.value = wanted;
    this.spun = rings.value === wanted;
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
      this.pose({ p, time: 40 + i / 60, clock: 60 + i / 30 });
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
    for (const kind of ["render", "compute"]) backend.timestampQueryPool[kind].timestamps.clear();
    return both[0] + both[1];
  }

  // Waits until the graphics card has done everything it was asked.
  async finished() {
    const { device, gl } = this.renderer.backend;
    if (device) await device.queue.onSubmittedWorkDone();
    else gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  aim(shot, sway, set) {
    const { u } = this, a = (shot.tilt + sway.tilt) * DEG, y = (shot.yaw + sway.yaw) * DEG, r = shot.roll * DEG;
    const ca = Math.cos(a), sa = Math.sin(a), cy = Math.cos(y), sy = Math.sin(y), cr = Math.cos(r), sr = Math.sin(r);
    const spin = (x, yy, z) => [x * cy - yy * sy, x * sy + yy * cy, z];
    const back = spin(0, -sa, ca), right0 = spin(1, 0, 0), up0 = spin(0, ca, sa);
    const right = right0.map((v, i) => v * cr + up0[i] * sr), up = up0.map((v, i) => v * cr - right0[i] * sr);
    const tan = Math.tan((shot.fov * DEG) / 2), aspect = this.width / this.height;
    u[`eye${set}`].value.set(...back.map((v, i) => v * shot.distance + shot.at[i]));
    u[`right${set}`].value.set(...right).multiplyScalar(tan * aspect);
    u[`up${set}`].value.set(...up).multiplyScalar(tan);
    u[`ahead${set}`].value.set(-back[0], -back[1], -back[2]);
    if (!set) {
      u.pixel.value = (2 * tan) / u.screen.value.y;
      u.trace.value = (2 * tan) / this.tracing.height;
      u.plane.value.set(tan * aspect * shot.distance, tan * shot.distance);
    }
  }

  // Fly to one of the named stars, or back out.
  visit(id) {
    const star = this.stars.index.get(id);
    this.guest.id = star ? id : null;
    if (star && this.guest.near.value < 0.02) this.guest.at.forEach((f, i) => f.jump(star.at[i]));
  }

  // The shot at p, drawn toward the star that is being visited.
  frame(p, near, at) {
    const shot = shotAt(p, this.width / this.height), { tall } = shot;
    const to = (a, b) => a + (b - a) * near;
    shot.at = at.map((v) => v * near);
    if (near > 0) {
      shot.distance = Math.exp(to(Math.log(shot.distance), Math.log(13 + 5 * tall)));
      shot.tilt = to(shot.tilt, 67 - 8 * tall);
      shot.roll = to(shot.roll, 7);
      shot.yaw += near * 16;
    }
    return shot;
  }

  // Everything that changes from frame to frame.
  update(dt) {
    const { pointer } = this;
    const { guest } = this;
    const last = { p: this.camera.value, fast: this.fast.value, slow: this.slow.value, near: guest.near.value, at: guest.at.map((f) => f.value) };
    this.camera.step(this.goal, dt);
    this.fast.step(this.goal, dt);
    this.slow.step(this.goal, dt);
    pointer.fx.step(pointer.x, dt);
    pointer.fy.step(pointer.y, dt);
    const star = this.stars.index.get(guest.id);
    guest.near.step(star ? 1 : 0, dt);
    if (star) guest.at.forEach((f, i) => f.step(star.at[i], dt));
    const step = Math.min(dt, 0.05);
    if (this.breathing) { this.time += step; this.breathTime += step; }
    this.state(last, step);
  }

  state(last, dt) {
    const { u, guest } = this, p = this.camera.value, aspect = this.width / this.height;
    if (!this.spun && (p < 0.1 || p > LENGTH - 0.05)) this.spin(true);
    const farthest = Math.max(p, this.fast.value, this.slow.value, last.p, last.fast, last.slow), early = farthest < (this.early ? 1.1 : 1);
    if (early !== this.early) { this.early = early; this.particles.setCount(early ? this.dust : this.count); }
    this.nothing = Math.max(p, last.p) < 0.65; // to trace: no hole, no gas, no sky
    const near = Math.max(0, guest.near.value);
    const shot = this.frame(p, near, guest.at.map((f) => f.value));
    this.shot = shot;
    // Both show the same empty sky at this moment, so the change cannot be seen.
    this.tracing = p > SWAP ? this.traced.galaxy : this.traced.hole;
    this.behind.value = this.tracing.texture;
    u.grid.value.set(1 / this.tracing.width, 1 / this.tracing.height);
    u.crisp.value = Math.min(0.9, 2.4 * (1 - this.tracing.height / this.main.height));
    const moving = this.breathing ? 1 : 0;
    if (this.breathing) this.clock += dt * 2.1 * shot.run;
    // In for a little under half the time, out for the rest.
    const phase = (this.breathTime / 5.6) % 1;
    const breath = 0.5 - 0.5 * Math.cos(Math.PI * (phase < 0.42 ? phase / 0.42 : 1 + (phase - 0.42) / 0.58));
    this.breath = breath;
    const t = this.time;
    const loose = ease(0.5, 1.6, p) * (1 - 0.4 * near); // the camera floats once there is something to look around
    const sway = (time) => ({
      tilt: (Math.sin(time * 0.21) * 0.5 + Math.sin(time * 0.13 + 1) * 0.4 - this.pointer.fy.value * 2.2) * loose,
      yaw: (Math.sin(time * 0.17 + 2) * 0.7 + Math.sin(time * 0.11) * 0.5 + this.pointer.fx.value * 2.6) * loose,
    });
    this.aim(shot, sway(t), "");
    this.aim(this.frame(last.p, Math.max(0, last.near), last.at), sway(t - (moving * dt)), "Was");
    // Whoever visits a star needs room for its card: beside it, or below on a tall screen.
    u.shift.value.set(-0.3 * near * (1 - shot.tall), 0.34 * near * shot.tall);

    const shutter = 0.6; // how much of the frame the shutter is open
    const back = (now, was) => now - (now - was) * shutter;
    u.fast.value = this.fast.value; u.slow.value = this.slow.value;
    u.fastWas.value = back(this.fast.value, last.fast); u.slowWas.value = back(this.slow.value, last.slow);
    u.time.value = t; u.timeWas.value = t - 0.02;
    u.clock.value = this.clock; u.clockWas.value = this.clock;
    const windWas = shotAt(back(p, last.p), aspect).wind;
    u.wind.value = shot.wind; u.windWas.value = windWas;
    for (const key of ["inner", "outer", "falloff", "mass", "tear", "ring", "sky", "galaxy", "unwind", "disc", "heart", "bloom"]) u[key].value = shot[key];
    const { paper, dark } = fronts(shot);
    u.paper.value = paper; u.dark.value = dark;
    u.gain.value = shot.gain * (0.93 + 0.14 * breath);
    u.core.value = 1.25 * (0.92 + 0.16 * breath);
    u.turn.value = t * 0.0022 + 0.4;
    this.stars.place(p, u.turn.value, shot.tall);
    this.stars.draw(u, p, dt, t);
    u.focus.value = shot.distance;
    // On a tall screen the forms are smaller and the grains are not, so each gives less light.
    u.share.value = this.share * (1 - 0.55 * shot.tall);
    const h = u.screen.value.y;
    u.dot.value = h / 900;
    const finer = 1 - ease(0.5, 1.4, p); // the dust is finer than the stars
    u.fine.value = 0.55 - 0.2 * finer;
    u.room.value = this.room * u.dot.value ** 2;
    u.aperture.value = 0.03 * Math.min(1, shot.distance / 20) * (1 - 0.8 * finer);
    u.widest.value = h / 26; u.longest.value = h / 8;
    u.frame.value = Math.floor(t * 24) % 4096;
    this.lens.update(u.eye.value.length(), shot.mass);
  }

  draw() {
    const { renderer } = this;
    renderer.compute(this.particles.running(this.fast.value, this.slow.value));
    if (!(this.nothing && this.empty)) {
      renderer.setRenderTarget(this.tracing);
      (this.tracing === this.traced.hole ? this.holeQuad : this.galaxyQuad).render(renderer);
    }
    this.empty = this.nothing;
    renderer.setRenderTarget(this.main);
    renderer.clear();
    renderer.render(this.particles.scene, this.particles.camera);
    this.glow.render(renderer);
    renderer.setRenderTarget(null);
    this.finalQuad.render(renderer);
  }

  // A still at an exact place and time.
  still(moment) { this.pose(moment); this.draw(); }

  pose({ p = 0, time = 40, clock = 60, breath = 1.2, pointer = [0, 0], visit = null, point = null }) {
    this.goal = p;
    for (const f of [this.camera, this.fast, this.slow]) f.jump(p);
    this.pointer.x = pointer[0]; this.pointer.y = pointer[1];
    this.pointer.fx.jump(pointer[0]); this.pointer.fy.jump(pointer[1]);
    this.time = time; this.clock = clock; this.breathTime = breath;
    const { guest, stars } = this, star = stars.index.get(visit);
    stars.place(p, time * 0.0022 + 0.4, shotAt(p, this.width / this.height).tall);
    guest.id = star ? visit : null;
    guest.near.jump(star ? 1 : 0);
    if (star) guest.at.forEach((f, i) => f.jump(star.at[i]));
    stars.point(point || visit);
    for (const link of stars.links) link.age = 2;
    this.state({ p, fast: p, slow: p, near: guest.near.value, at: guest.at.map((f) => f.value) }, 0);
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

