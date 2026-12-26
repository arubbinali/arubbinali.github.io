// The machine: keeps the blocks of numbers filled around the camera and draws what it sees.
import { APART, cameraAt, starsOf } from "./world.js";
import { BEND, EDDY, FIELD, PUSH, ROUGH, SHADE, VERTEX } from "./dust.js";
import { COMPOSE, LOOK, PRINT, STARS } from "./light.js";

export class Graphics {
  constructor(canvas, options = {}) {
    const gl = this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", ...options });
    if (!gl) throw new Error("WebGL 2 is needed");
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("No half floats to draw into");
    this.plain = gl.createVertexArray(); gl.bindVertexArray(this.plain);
    this.later = gl.getExtension("KHR_parallel_shader_compile");
    this.frames = new Map();
  }

  program(fragment, vertex = VERTEX) {
    const { gl } = this, made = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([kind, code]) => { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(made, s); return [s, code]; });
    gl.linkProgram(made);
    return { made, parts };
  }

  async done(one) {
    const { gl } = this, { made, parts } = one;
    while (this.later && !gl.getProgramParameter(made, this.later.COMPLETION_STATUS_KHR)) await new Promise((r) => { setTimeout(r, 15); });
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
      const say = parts.map(([s, code]) => { const log = gl.getShaderInfoLog(s); if (!log) return ""; const at = Number(/ERROR: \d+:(\d+)/.exec(log)?.[1] || 0); return `${log}\n${code.split("\n").slice(Math.max(0, at - 2), at + 1).join("\n")}`; }).join("\n");
      throw new Error(say || gl.getProgramInfoLog(made));
    }
    one.set = {};
    for (let i = 0, n = gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); i < n; i += 1) { const { name, type } = gl.getActiveUniform(made, i); one.set[name.replace("[0]", "")] = [gl.getUniformLocation(made, name), type]; }
    return one;
  }

  use(one, maps, values) {
    const { gl } = this;
    gl.useProgram(one.made);
    let unit = 0;
    for (const [name, map] of Object.entries(maps)) {
      if (!one.set[name]) continue;
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(map.flat ? gl.TEXTURE_2D : gl.TEXTURE_3D, map.id); gl.uniform1i(one.set[name][0], unit); unit += 1;
    }
    this.say(one, values);
  }

  say(one, values) {
    const { gl } = this;
    for (const [name, v] of Object.entries(values)) {
      if (!one.set[name]) continue;
      const [at, type] = one.set[name];
      if (type === gl.INT || type === gl.BOOL) gl.uniform1i(at, v);
      else if (type === gl.FLOAT) { if (v.length) gl.uniform1fv(at, v); else gl.uniform1f(at, v); }
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v); else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, v); else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, v);
    }
  }

  block([w, h, d], format, { repeat = [0, 0, 1], levels = 1 } = {}) {
    const { gl } = this, id = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, id); gl.texStorage3D(gl.TEXTURE_3D, levels, gl[format], w, h, d);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R].forEach((k, i) => gl.texParameteri(gl.TEXTURE_3D, k, repeat[i] ? gl.REPEAT : gl.CLAMP_TO_EDGE));
    return { id, size: [w, h, d] };
  }

  sheet(w, h, format, { smooth = true, data = null } = {}) {
    const { gl } = this, id = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, id); gl.texStorage2D(gl.TEXTURE_2D, 1, gl[format], w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return { id, flat: true, size: [w, h] };
  }

  // Draw into slices of blocks, or into sheets. No targets: onto the canvas.
  into(targets, slice = 0) {
    const { gl } = this;
    if (!targets) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.canvas.width, gl.canvas.height); return; }
    const key = targets.map((t) => t.name ||= `t${this.many = (this.many || 0) + 1}`).join();
    let frame = this.frames.get(key), fresh = !frame;
    if (fresh) { frame = gl.createFramebuffer(); this.frames.set(key, frame); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    targets.forEach((t, i) => { if (!t.flat) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t.id, 0, slice); else if (fresh) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.id, 0); });
    if (fresh) { gl.drawBuffers(targets.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (ok !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Cannot draw into this: ${ok}`); }
    gl.viewport(0, 0, targets[0].size[0], targets[0].size[1]);
  }

  draw() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
}

export const LOOKS = { dense: 34, rim: 0.03, skin: 0.004, body: 0.5, glow: 0.018, aura: 0.07, veils: 1.4, dark: 0.0004, fibres: 0.03, grain: 0.004,
  // How much of each kind of roughness (soft, stirred, knobbly, fine): first in the large, then in the small.
  sizes: [0.16, 0.03, 0.2, 0], folds: [0.02, 0.008, 0.02, 0], exposure: 1.7, contrast: 1.35, middle: 0.5, shadows: 13, backdrop: 0.6, front: 1, points: 0.75, free: 0.75 };

// One world of dust around the camera, kept in blocks of numbers. Near: fine. Wide: coarse, and far
// enough for everything there is to be seen. The world far away has only a wide one.
export class Surroundings {
  constructor(graphics, tools, world, { near = true, sway = 1 } = {}) {
    this.g = graphics; this.tools = tools; this.world = world; this.sway = sway;
    const block = (cell, reach, back, ahead, beyond) => {
      const size = reach.map((r) => Math.round((2 * r) / cell)), deep = Math.ceil((back + ahead + beyond) / cell) + 6, full = [...size, deep];
      return { cell, reach, back, ahead, beyond, size, deep, full, numbers: [1 / (2 * reach[0]), 1 / (2 * reach[1]), 1 / (cell * deep), 0], done: [Infinity, Infinity],
        raw: graphics.block(full, "R16F"), kind: graphics.block(full, "RGBA8"), true: graphics.block(full, "R16F"), shade: graphics.block(full, "RGBA8") };
    };
    this.wide = block(0.1, [9, 6], 0.4, 14.5, 5);
    this.near = near ? block(0.04, [3.2, 2.4], 0.4, 5.4, 0.3) : null;
    this.score = graphics.sheet(256, 2, "RGBA32F", { smooth: false }); this.scored = -Infinity;
  }

  // Where the banks are, for the next stretch of the way.
  write(to) {
    const { gl } = this.g, step = 0.25, end = Math.ceil(to / step) + 2;
    if (end <= this.scored) return;
    const from = Math.max(this.scored, end - 200);
    gl.bindTexture(gl.TEXTURE_2D, this.score.id);
    for (let i = from; i < end; i += 1) { const [a, b] = this.world.banksAt(i * step); gl.texSubImage2D(gl.TEXTURE_2D, 0, i & 255, 0, 1, 2, gl.RGBA, gl.FLOAT, new Float32Array([...a, 0, ...b, 0])); }
    this.scored = end;
  }

  // What the programs have to know about the stretch around z.
  around(z) {
    const first = Math.floor(z / APART / 2) * 2 - 2, stars = [], rooms = [];
    for (let i = 0; i < 8; i += 1) { const s = this.world.star(first + i); stars.push(...s.at, s.power); rooms.push(s.room); }
    return { apart: APART, sway: this.sway, turns: this.world.turns, stars, rooms, first };
  }

  // The two veils that are next in front of z.
  veils(z) {
    const at = [], across = [];
    if (this.near) for (let k = Math.floor(z / APART) - 2; at.length < 8 && k < z / APART + 3; k += 1) for (const v of this.world.veils(k)) if (v.at[2] > z - 1.5) { at.push(...v.at, 0); across.push(...v.across, v.much); }
    const pad = (list) => { while (list.length < 8) list.push(0); return list.slice(0, 8); };
    return { veilAt: pad(at), veilAcross: pad(across) };
  }

  reachOf(z) { const { near } = this; return near ? [z - near.back, z + near.ahead + near.beyond - near.cell * 2] : [1e9, 2e9]; }

  // Works out slices until z is covered. With `most`, only so many of them.
  fill(z, looks, most = Infinity) {
    const { g, near, wide } = this, { programs, rough, bend } = this.tools; let left = most;
    this.write(z + wide.ahead + wide.beyond + 3);
    const shared = (b, i, zz) => ({ ...this.around(zz), slice: i, thick: b.cell, size: b.size, reach: b.reach, cell: b.cell });
    for (const [b, what] of near ? [[wide, 0], [near, 0], [wide, 1], [near, 1]] : [[wide, 0], [wide, 1]]) {
      const start = Math.floor((z - b.back) / b.cell) - 1, stop = Math.ceil((z + b.ahead + (what ? 0 : b.beyond)) / b.cell);
      if (!(b.done[what] >= start - 1 && b.done[what] <= stop + 4)) b.done[what] = start - 1;
      while (b.done[what] < stop && left > 0) {
        const i = b.done[what] += 1, zz = (i + 0.5) * b.cell, at = ((i % b.deep) + b.deep) % b.deep;
        if (!what) {
          g.into([b.raw, b.kind], at);
          g.use(programs.field, { rough, bend, score: this.score }, { ...shared(b, i, zz), free: looks.free, sizes: looks.sizes });
        } else {
          g.into([b.true, b.shade], at);
          g.use(programs.shade, { rawNear: (near || wide).raw, rawWide: wide.raw }, { ...shared(b, i, zz), blockNear: (near || wide).numbers, blockWide: wide.numbers, nearFrom: this.reachOf(z), wide: b === wide ? 1 : 0, texel: b.full.map((n) => 1 / n), shadows: looks.shadows });
        }
        g.draw(); left -= 1;
      }
    }
    return left > 0;
  }

  // Everything that LOOK needs to see this world from there.
  seenFrom(z, view, looks) {
    const { near, wide } = this, n = near || wide, [from, to] = this.reachOf(z);
    return [{ ...this.tools.noise, deepNear: n.true, kindNear: n.kind, shadeNear: n.shade, deepWide: wide.true, kindWide: wide.kind, shadeWide: wide.shade },
      { ...this.around(z), ...this.veils(z), ...view, ...looks, cells: [n.cell, wide.cell], blockNear: n.numbers, blockWide: wide.numbers, nearFrom: [from, near ? to - near.beyond : to], wideFrom: [z - wide.back, wide.ahead - 0.5], slab: [0.05, wide.ahead - 0.5] }];
  }
}

export const AWAY = 10; // how much larger the world far away is

export class Flight {
  constructor(graphics, world, away) { this.g = graphics; this.world = world; this.away = away; this.looks = { ...LOOKS }; }

  async init() {
    const { g } = this, { gl } = g;
    const all = { push: PUSH, eddy: EDDY, rough: ROUGH, bend: BEND, field: FIELD, shade: SHADE, look: LOOK, compose: COMPOSE, print: PRINT };
    this.programs = Object.fromEntries(Object.entries(all).map(([name, code]) => [name, g.program(code)]));
    this.programs.stars = g.program(STARS[1], STARS[0]);
    const began = performance.now(); this.took = {};
    await Promise.all(Object.entries(this.programs).map(async ([name, one]) => { await g.done(one); this.took[name] = Math.round(performance.now() - began); }));
    this.rough = g.block([128, 128, 128], "RGBA8", { repeat: [1, 1, 1], levels: 8 });
    this.bend = g.block([64, 64, 64], "RGBA8", { repeat: [1, 1, 1] });
    const [pushes, morePushes, eddies, small] = [0, 1, 2, 3].map(() => g.block([64, 64, 64], "RGBA16F", { repeat: [1, 1, 1] }));
    for (const [block, name, n, about, maps] of [[pushes, "push", 64, 3, {}], [morePushes, "push", 64, 10, {}], [eddies, "eddy", 64, 3, { pushes }], [small, "eddy", 64, 10, { pushes: morePushes }], [this.rough, "rough", 128, 0, { eddies, small }], [this.bend, "bend", 64, 0, {}]])
      for (let i = 0; i < n; i += 1) { g.into([block], i); g.use(this.programs[name], maps, { slice: i, size: n, about }); g.draw(); if (i % 8 === 7) gl.flush(); }
    for (const one of [pushes, morePushes, eddies, small]) gl.deleteTexture(one.id);
    gl.bindTexture(gl.TEXTURE_3D, this.rough.id); gl.generateMipmap(gl.TEXTURE_3D);
    this.noise = { rough: this.rough, bend: this.bend };
    // Four corners for every star.
    const stars = starsOf(this.world.seed); this.many = stars.length / 4; this.starry = gl.createVertexArray();
    gl.bindVertexArray(this.starry); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, stars, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(g.plain);
    this.here = new Surroundings(g, this, this.world);
    this.there = new Surroundings(g, this, this.away, { near: false, sway: 0 });
    return this;
  }

  size(width, height) {
    const { g } = this;
    for (const k of ["seen", "behind", "whole"]) if (this[k]) g.gl.deleteTexture(this[k].id);
    this.width = width; this.height = height;
    this.seen = g.sheet(width, height, "RGBA16F"); this.behind = g.sheet(width, height, "RGBA16F"); this.whole = g.sheet(width, height, "RGBA16F");
  }

  view(z, fov = 52) {
    const { eye, ahead, right, up } = cameraAt(this.world, z), tall = Math.tan((fov * Math.PI) / 360), wide = (tall * this.width) / this.height;
    return { eye, ahead, right: right.map((v) => v * wide), up: up.map((v) => v * tall), pixel: (2 * tall) / this.height, screen: [this.width, this.height], shift: [0, 0] };
  }

  still(z) {
    const { g, programs, looks, here, there } = this, view = this.view(z), far = z / AWAY + 40;
    here.fill(z, looks); there.fill(far, looks);
    g.into([this.behind]); g.use(programs.look, ...there.seenFrom(far, { ...view, eye: [view.eye[0] / AWAY, view.eye[1] / AWAY, far] }, looks)); g.draw();
    g.into([this.seen]); g.use(programs.look, ...here.seenFrom(z, view, looks)); g.draw();
    g.into([this.whole]); g.use(programs.compose, { seen: this.seen, behind: this.behind }, looks); g.draw();
    this.starlight(view); 
    g.into(null); g.use(programs.print, { whole: this.whole }, { ...looks, moment: 0 }); g.draw();
  }

  starlight(view) {
    const { g } = this, { gl } = g;
    if (!this.looks.points) return;
    g.use(this.programs.stars, { seen: this.seen, behind: this.behind }, { ...view, sharpness: this.looks.points * Math.max(0.8, this.height / 1300) });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.starry);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.many);
    gl.bindVertexArray(g.plain); gl.disable(gl.BLEND);
  }
}
