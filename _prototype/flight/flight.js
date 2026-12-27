// The flight: keeps the dust around the camera worked out, draws pictures of it for places a little ahead
// of us, tile by tile, and brings them to the screen on every frame.
import { APART, cameraAt, starsOf } from "./world.js";
import { BEND, EDDY, FIELD, PUSH, ROUGH, SHADE } from "./dust.js";
import { LOOK } from "./light.js";
import { CALM, DEVELOP, METER, NEARBY, SHOW, STARS, STORE, STORE_DEPTH, SUNS } from "./show.js";

export const LOOKS = {
  // The dust and its light.
  dense: 34, rim: 0.085, folded: 0.1, skin: 0.014, body: 0.2, relief: 0.6, glow: 0.03, still: 0.42, haze: 0.012, aura: 0.7, curtains: 0.04, plain: 0.35, thread: 0.1, tearing: 0.2, passing: 1, veils: 10.5, dark: 0.032, shadows: 26, free: 0.95, fuller: 0, ragged: 1,
  // How much of each kind of roughness (soft, stirred, knobbly, fine): first in the large, then in the small.
  sizes: [0.18, 0.05, 0.1, 0], folds: [0.02, 0.014, 0.008, 0], fibres: 0.055, brushed: 0.7, nearer: 0.24, grain: 0.005, finest: 0.005, wisps: 12, hollow: 70,
  // How the ray goes: how much of the free way at once, where it begins to look closely, where it stops doing so, and when there is nothing left to see.
  stride: 0.6, reach: 0.1, inner: 0.14, enough: 0.012, longest: 0.02, leap: 0.1, widest: 0.035, inward: 2.5, weave: 0.03, catching: 0.6, uneven: 0.4, growing: 50, dim: 0.005,
  // How much stronger faint structures get, from the finest to larger ones, and what counts as faint.
  more: [1.6, 1.4, 0.6], alike: 0.26,
  // The print. `calm` is how bright a picture is on the whole, and `eye` how much the camera does to get there.
  calm: 0.15, eye: 0.7,
  exposure: 1.7, contrast: 2, middle: 0.5, backdrop: 0.75, points: 0.75, suns: 0.8,
};
const AWAY = 10; // how much larger the world far away is
const FOV = 52, BEGINS = 0.7, TILE = [160, 120];
export const SPEED = 0.15; // units a second: a mountain is about one unit high
const SHARPEST = 1.08, LEAST = 0.45; // the pictures against the screen. A little finer than the screen, or they get softer whenever they are moved by half a point
const LOAD = 0.3; // how much of the time the graphics chip may spend on new pictures, at most
const BUSY = 0.8; // and how much of it on everything together
const FULL = 0.9; // how full a single frame may get, or it comes too late
const FIRST = 1200; // thousandths of a second for the first pictures, before we fly
const QUICK = 6.9; // and from one frame to the next, at least: nobody needs more than 144 a second
const MOST = 4.4e6; // no picture has more points than this, or they need too much memory
const PARTS = [16, 10]; // for each part of a picture, how long it takes
const START = 0.3; // so much of the time for a usual tile goes by for every tile, however small: it has to wait for its longest ray
const STRIPS = 8; // a finished picture is developed in so many strips

// One world of dust around the camera, kept in blocks of numbers. Close: the finest, right in front of us.
// Near: fine. Wide: coarse, and far enough for everything there is to be seen. The world far away has only
// a wide one.
class Surroundings {
  constructor(flight, world, { near = true, sway = 1, reach = 14 } = {}) {
    const { g } = flight; Object.assign(this, { g, flight, world, sway, reach });
    const block = (cell, sides, back, ahead, beyond) => {
      const size = sides.map((r) => Math.round((2 * r) / cell)), deep = Math.ceil((back + ahead + beyond) / cell) + 6, full = [...size, deep];
      return { cell, sides, back, ahead, beyond, size, deep, full, numbers: [1 / (2 * sides[0]), 1 / (2 * sides[1]), 1 / (cell * deep), 0], done: [Infinity, Infinity], raw: g.block(full, "RG16F", { repeat: "deep" }), place: g.block(full, "RGBA16F", { repeat: "deep" }), air: g.block(full, "RG16F", { repeat: "deep" }) };
    };
    this.wide = block(0.1, near ? [11, 6.4] : [9, 6], 0.9, reach + 0.5, 5);
    this.near = near ? block(0.04, [3.2, 2.4], 0.9, 5.4, 0.3) : this.wide;
    this.close = near ? block(0.02, [1.6, 1.16], 0.3, 2.2, 0.16) : this.wide;
    this.blocks = [...new Set([this.wide, this.near, this.close])];
    this.score = g.sheet(256, 2, "RGBA32F", { smooth: false }); this.scored = -Infinity;
  }

  // Where the banks are, for the next stretch of the way.
  write(to) {
    const { gl } = this.g, step = 0.25, end = Math.ceil(to / step) + 2;
    if (end <= this.scored && end > this.scored - 80) return;
    const from = end > this.scored ? Math.max(this.scored, end - 200) : end - 200;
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
    const at = [], across = [], along = [];
    if (this.near !== this.wide) for (let k = Math.floor(z / APART) - 2; at.length < 8 && k < z / APART + 3; k += 1) for (const v of this.world.veils(k)) if (v.at[2] > z - 1.5) { at.push(...v.at, 0); across.push(...v.across, v.much); along.push(...v.along, 0); }
    const pad = (list) => { while (list.length < 8) list.push(0); return list.slice(0, 8); };
    return { veilAt: pad(at), veilAcross: pad(across), veilAlong: pad(along) };
  }

  // From where to where a block has something to say.
  reaches(b, z, more = b.beyond) { return [z - b.back, z + b.ahead + more - b.cell * 2]; }

  // Works out slices until everything that is seen from z is there. With `most`, only so many of them.
  // Says whether all is done.
  fill(z, most = Infinity) {
    const { g, near, wide, blocks, flight } = this, { programs, noise, looks } = flight; let left = most;
    this.write(z + wide.ahead + wide.beyond + 3);
    const shared = (b, i, zz) => ({ ...this.around(zz), slice: i, thick: b.cell, size: b.size, reach: b.sides, cell: b.cell });
    for (const [b, what] of [0, 1].flatMap((what) => blocks.map((b) => [b, what]))) {
      const start = Math.floor((z - b.back) / b.cell) - 1, stop = Math.ceil((z + b.ahead + (what ? 0 : b.beyond)) / b.cell);
      if (!(b.done[what] >= start - 1 && b.done[what] <= stop + 6)) b.done[what] = start - 1;
      while (b.done[what] < stop) {
        if (left <= 0) return false;
        const i = b.done[what] += 1, zz = (i + 0.5) * b.cell, at = ((i % b.deep) + b.deep) % b.deep;
        if (!what) {
          g.into([[b.raw, at]]);
          g.use(programs.field, { ...noise, score: this.score }, { ...shared(b, i, zz), free: looks.free, fuller: looks.fuller, ragged: looks.ragged, sizes: looks.sizes });
        } else {
          g.into([[b.place, at], [b.air, at]]);
          g.use(programs.shade, { rawOwn: b.raw, rawNear: near.raw, rawWide: wide.raw }, { ...shared(b, i, zz), blockOwn: b.numbers, blockNear: near.numbers, blockWide: wide.numbers, ownFrom: this.reaches(b, z), nearFrom: this.reaches(near, z), texel: b.full.map((n) => 1 / n), shadows: looks.shadows });
        }
        g.draw(); left -= 1;
      }
    }
    return true;
  }

  // Everything a program needs to see this world from z.
  seen(z) {
    const { close, near, wide, flight } = this, { body, dark, rim, skin } = flight.looks;
    // Far away the dust is only dark shapes with soft, weak edges.
    const far = near === wide ? { body: body * 0.25, dark: dark * 0.5, rim: rim * 0.45, skin: skin * 3 } : {};
    return [{ ...flight.noise, placeClose: close.place, placeNear: near.place, placeWide: wide.place, airClose: close.air, airNear: near.air, airWide: wide.air },
      { ...this.around(z), ...this.veils(z), ...flight.looks, ...far, cells: [close.cell, near.cell, wide.cell], blockClose: close.numbers, blockNear: near.numbers, blockWide: wide.numbers, closeFrom: this.reaches(close, z, 0), nearFrom: this.reaches(near, z, 0), wideFrom: [z - wide.back, this.reach] }];
  }
}

// The pictures of one world. Two are shown, and a third one is drawn in the meantime.
class Pictures {
  constructor(flight, surroundings, { every, cuts, scale = 1, larger = 1.03, share = 1, offset = 0 }) { Object.assign(this, { flight, surroundings, every, cuts, scale, larger, share, offset, slots: [], times: new Float32Array(PARTS[0] * PARTS[1]).fill(1e-4) }); }

  // How large a picture of this sharpness is.
  measures(quality) { const { flight, share, larger } = this; return [flight.width, flight.height].map((v) => Math.ceil((v * quality * share * larger) / 2) * 2); }

  // All sheets, large enough for the sharpest pictures. New ones would hold up a frame, so a softer picture
  // only uses a part of them. Every picture is drawn on the first three, one after the other, and then
  // developed onto its own.
  clear() {
    const { flight, cuts } = this, { g } = flight, layers = cuts.length - 1, [w, h] = this.room = this.measures(flight.sharpest);
    for (const s of this.slots) g.free(s.light, s.depth); g.free(this.raw, this.print, this.distances);
    this.raw = g.pile(w, h, layers, "RG16F"); this.print = g.sheet(w, h, "RG16F", { levels: 6 }); this.distances = g.pile(w / 2, h / 2, layers, "R16F");
    this.slots = [0, 1, 2].map(() => ({ z: NaN, tiles: [], strips: 0, corners: [], light: g.pile(w, h, layers, "RG16F"), depth: g.pile(w / 2, h / 2, layers, "R16F") }));
    g.wipe(this.raw, this.print, this.distances, ...this.slots.flatMap((s) => [s.light, s.depth]));
  }

  // Every picture has a size of its own, so the sharpness can change from one to the next. As they fade into
  // each other, nobody sees it.
  fit(slot) {
    const [width, height] = this.measures(this.flight.quality), corners = [];
    if (slot.width === width && slot.height === height) return;
    Object.assign(slot, { width, height, part: [width / this.room[0], height / this.room[1]] });
    for (let y = 0; y < height; y += TILE[1]) for (let x = 0; x < width; x += TILE[0]) corners.push([x, y]);
    // In mixed order, so that every frame gets easy and hard ones.
    slot.corners = corners.map((c, i) => [((i + 1) * 0.618034) % 1, c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  }

  // Where a camera at z is, in the measures of this world.
  camera(z, larger = 1) {
    const { eye, ahead, right, up } = cameraAt(this.flight.world, z), tall = Math.tan((FOV * Math.PI) / 360) * larger, wide = tall * this.flight.aspect;
    return { eye: this.scale === 1 ? eye : [eye[0] / this.scale, eye[1] / this.scale, this.place(z)], ahead, right: right.map((v) => v * wide), up: up.map((v) => v * tall), tall };
  }

  place(z) { return z / this.scale + this.offset; }

  begin(slot, z) { if (this.scale === 1) this.flight.settle(); this.fit(slot); this.odd = 1 - (this.odd || 0); Object.assign(slot, { z, odd: this.odd, open: 0, tiles: [...slot.corners], strips: STRIPS, camera: this.camera(z, this.larger), filled: false, values: null, all: 0, done: 0, took: 0, timed: 0, drawn: 0 }); }

  // The parts of the picture that a tile covers.
  parts(slot, [x, y, high = TILE[1]]) {
    const from = [x / slot.width, y / slot.height], to = [Math.min(1, (x + TILE[0]) / slot.width), Math.min(1, (y + high) / slot.height)], list = [];
    for (let j = Math.floor(from[1] * PARTS[1]); j < to[1] * PARTS[1]; j += 1) for (let i = Math.floor(from[0] * PARTS[0]); i < to[0] * PARTS[0]; i += 1) list.push(j * PARTS[0] + i);
    return list;
  }

  points(slot, [x, y, high = TILE[1]]) { return Math.min(TILE[0], slot.width - x) * Math.min(high, slot.height - y); }

  // How long a tile will take, in thousandths of a second: about as long as in the picture before.
  cost(slot, tile) { const list = this.parts(slot, tile); return START * (this.flight.pace || 0) + (list.reduce((sum, i) => sum + this.times[i], 0) / list.length) * this.points(slot, tile); }

  // Draws one tile and remembers how long it took.
  one(slot) {
    const tile = slot.tiles[slot.tiles.length - 1], points = this.points(slot, tile), { flight } = this;
    flight.g.timed(() => this.work(slot, 1), (took) => {
      const each = Math.max(0.1 * took, took - START * (flight.pace || 0)) / points; for (const i of this.parts(slot, tile)) this.times[i] += (each - this.times[i]) * 0.6;
      slot.took += took; slot.timed += points; slot.drawn += 1; if (this.scale === 1 && slot.timed === slot.width * slot.height) flight.learn(slot.took / (START * slot.drawn + ((1 - START) * slot.timed) / (TILE[0] * TILE[1])));
    });
  }

  // Puts the tile that comes next at the end of the row and says how long it will take. The first one in a
  // frame is simply the next, or only half of it if it would take far too long. After that, one that still
  // fits into the time that is left, or none.
  pick(slot, room, first) {
    const { tiles } = slot, last = tiles.length - 1; let i = last, cost = this.cost(slot, tiles[i]);
    if (!first) {
      while (cost > room) { i -= 1; if (i < 0 || i < last - 8) return 0; cost = this.cost(slot, tiles[i]); }
      [tiles[i], tiles[last]] = [tiles[last], tiles[i]]; return cost;
    }
    while (cost > room * 1.4) {
      const [x, y, high = TILE[1]] = tiles.pop(), h = Math.min(high, slot.height - y), half = Math.round(h / 4) * 2;
      if (h < 50) { tiles.push([x, y, h]); break; }
      tiles.push([x, y + half, h - half], [x, y, half]); cost = this.cost(slot, tiles[tiles.length - 1]);
    }
    return cost;
  }

  // Works on a picture. Says how many tiles and strips are left.
  work(slot, tiles, slices = 2, wait = false) {
    const { flight, surroundings, cuts } = this, { g, programs } = flight, { width, height } = slot;
    if (!slot.filled && !(slot.filled = surroundings.fill(this.place(slot.z), slices))) return slot.tiles.length + slot.strips;
    slot.values ||= [surroundings.seen(this.place(slot.z)), { ...slot.camera, pixel: (2 * slot.camera.tall) / height, screen: [width, height], cuts: cuts.length === 4 ? cuts : [cuts[0], cuts[1], cuts[1], cuts[1]] }];
    const [[maps, values], camera] = slot.values, layers = cuts.slice(1), [tile0, tile1, tile2] = flight.tiles, middle = [0, 1, 2].map((i) => Math.sqrt((cuts[i] || 1) * (cuts[i + 1] || 1)));
    let left = tiles;
    for (; left > 0 && slot.tiles.length; left -= 1) {
      const [x, y, high = TILE[1]] = slot.tiles.pop(), w = Math.min(TILE[0], width - x), h = Math.min(high, height - y);
      g.into(flight.tiles, [0, 0, w / 2, h]); g.use(programs.look, maps, { ...values, ...camera, shift: [x, y], odd: slot.odd }); g.draw();
      g.into([this.print, ...layers.map((_, k) => [this.raw, k])], [x, y, w, h]); g.use(programs.store, { tile0, tile1, tile2 }, { corner: [x, y], wide: [w, h], odd: slot.odd }); g.draw();
      g.into(layers.map((_, k) => [this.distances, k]), [x / 2, y / 2, w / 2, h / 2]); g.use(programs.storeDepth, { tile0, tile1, tile2 }, { corner: [x / 2, y / 2], middle }); g.draw();
    }
    for (; left > 0 && slot.strips; left -= 1) this.develop(slot, wait);
    return slot.tiles.length + slot.strips;
  }

  // Develops the next strip of a picture.
  develop(slot, wait) {
    const { flight, raw, print, distances } = this, { g, programs, looks } = flight, { width, height } = slot, layers = this.cuts.slice(1), [low, high] = [slot.strips - 1, slot.strips].map((i) => Math.round((height * i) / STRIPS)), [from, to] = [low, high].map((v) => Math.floor(v / 2));
    if (slot.strips === STRIPS) { g.gl.bindTexture(print.kind, print.id); g.gl.generateMipmap(print.kind); }
    g.into(layers.map((_, k) => [slot.depth, k]), [0, from, width / 2, to - from]); g.use(programs.calm, { distances }, { size: [width / 2, height / 2] }); g.draw();
    g.into(layers.map((_, k) => [slot.light, k]), [0, low, width, high - low]);
    g.use(programs.develop, { light: raw, print }, { size: [width, height], room: this.room, unit: height / this.larger / 900, alike: looks.alike, more: looks.more }); g.draw();
    slot.strips -= 1; if (!slot.strips && this.scale === 1) flight.measure(slot, wait);
  }

  // Start anew at z: one picture right there, and the next one.
  start(z) { const [a, b, c] = this.slots; this.begin(a, z); this.begin(b, z + this.every); c.z = NaN; c.tiles = []; this.since = z; }

  // How much time there is for the tiles of a picture. After them it still has to be developed.
  time(speed) { return (this.every / speed) * 1000 - (STRIPS + 4) * this.flight.beat; }

  // How far the next picture should be by now, from 0 to 1, and by how much it is behind that.
  due(z) { const [a, b] = this.slots, speed = Math.max(this.flight.speed, SPEED / 2); return Math.min(1, (z - a.z) / Math.max(0.1 * this.every, b.z - a.z - this.every + (this.time(speed) * speed) / 1000)); }
  lag(z) { const c = this.slots[2]; return c.filled && !c.tiles.length ? -1 : this.due(z) - (c.all ? c.done / c.all : 0); }

  // Keeps up with the flight. The next picture has to be ready when we get to the one before it, so the
  // work is spread evenly over that time: by how long the tiles take, not by their number, as some take ten
  // times as long as others. `room` is how many thousandths of a second this frame has for it, and `first`
  // whether nothing else has been drawn in it yet. Says how long it will take.
  follow(z, room, first = true) {
    const [a, b, c] = this.slots;
    // If this ever comes too late, the one after that is for a place that still lies ahead of us.
    if (z >= b.z && !c.tiles.length && !c.strips && c.z > b.z) { this.slots = [b, c, a]; this.since = Math.max(b.z, z - this.every * 0.2); this.begin(a, Math.max(c.z, z) + this.every); return 0; }
    if (!(c.z > b.z)) this.begin(c, b.z + this.every);
    if (!c.filled) { this.work(c, 0, 6); return 2; }
    if (!c.tiles.length) { if (!c.strips) return 0; this.work(c, 1); return 1; }
    // How long they take changes on the way, so what is left is counted anew now and then. When the time is
    // up, everything that is still missing gets drawn, as much as fits in.
    if (!c.all || c.tiles.length % 10 === 0) c.all = c.done + c.tiles.reduce((sum, tile) => sum + this.cost(c, tile), 0);
    // Already too late: then it gets more time the longer it takes. Rather a late frame than an old picture.
    const due = this.due(z); let spent = 0; room *= 1 + (Math.max(0, z - b.z) / this.every) * 4;
    while (c.tiles.length) {
      const cost = this.pick(c, room - spent, first && !spent);
      if (!cost || (due < 1 && c.done + cost * 0.5 > c.all * due)) break;
      this.one(c); c.done += cost; spent += cost;
    }
    return spent;
  }

  // What the programs need to move the two pictures to where we are.
  moved(z, now) {
    const [a, b] = this.slots, dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const seen = ({ camera: c }) => { const axes = [[c.right, dot(c.right, c.right)], [c.up, dot(c.up, c.up)], [c.ahead, 1]], to = (v) => axes.map(([axis, l]) => dot(v, axis) / l); return { from: to(now.eye.map((v, i) => v - c.eye[i])), turn: [...to(now.right), ...to(now.up), ...to(now.ahead)] }; };
    const t = Math.min(1, Math.max(0, (z - this.since) / (b.z - this.since)));
    return { a: seen(a), b: seen(b), fade: t * t * (3 - 2 * t), lightA: a.light, lightB: b.light, depthA: a.depth, depthB: b.depth, parts: [...a.part, ...b.part] };
  }
}

export class Flight {
  constructor(graphics, world, away, looks = {}) {
    this.g = graphics; this.world = world; this.away = away; this.looks = { ...LOOKS, ...looks }; this.gl = graphics.gl; this.z = 0; this.speed = SPEED; this.black = 0; this.frame = 0; this.open = 1; this.bright = 1;
    this.beat = 1000 / 60; this.pass = 0; // thousandths of a second: from one frame to the next, and to bring the pictures to the screen
    this.dare = 0.8; // how much of the free time we use: less as soon as frames come late, and slowly more while they don't
  }

  async init() {
    const { g } = this, { gl } = g, began = performance.now(); this.took = {};
    // How often does this screen show a new frame? There is time to find out while everything gets ready.
    let last = 0, least = 40, waiting = true; const look = (now) => { if (last) least = Math.min(least, now - last); last = now; if (waiting) requestAnimationFrame(look); }; requestAnimationFrame(look);
    const all = { push: PUSH, eddy: EDDY, rough: ROUGH, bend: BEND, field: FIELD, shade: SHADE, look: LOOK, store: STORE, storeDepth: STORE_DEPTH, calm: CALM, develop: DEVELOP, show: SHOW, nearby: NEARBY, meter: METER };
    this.programs = Object.fromEntries(Object.entries(all).map(([name, code]) => [name, g.program(code)]));
    this.programs.stars = g.program(STARS[1], STARS[0]); this.programs.suns = g.program(SUNS[1], SUNS[0]);
    await Promise.all(Object.entries(this.programs).map(async ([name, one]) => { await g.done(one); this.took[name] = Math.round(performance.now() - began); }));
    // The blocks of noise.
    const cube = (n, format, levels = 1) => g.block([n, n, n], format, { repeat: true, levels }), rough = cube(128, "RGBA8", 8), bend = cube(64, "RGBA8");
    const [pushes, morePushes, eddies, small] = [0, 1, 2, 3].map(() => cube(64, "RGBA16F"));
    for (const [block, name, about, maps] of [[pushes, "push", 3, {}], [morePushes, "push", 10, {}], [eddies, "eddy", 3, { pushes }], [small, "eddy", 10, { pushes: morePushes }], [rough, "rough", 0, { eddies, small }], [bend, "bend", 0, {}]])
      for (let i = 0, n = block.size[0]; i < n; i += 1) { g.into([[block, i]]); g.use(this.programs[name], maps, { slice: i, size: n, about }); g.draw(); if (i % 8 === 7) gl.flush(); }
    g.free(pushes, morePushes, eddies, small);
    gl.bindTexture(gl.TEXTURE_3D, rough.id); gl.generateMipmap(gl.TEXTURE_3D);
    this.noise = { rough, bend };
    // Four corners for every star.
    const stars = starsOf(this.world.seed); this.many = stars.length / 4; this.starry = gl.createVertexArray();
    gl.bindVertexArray(this.starry); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, stars, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(g.plain);
    this.here = new Surroundings(this, this.world); this.there = new Surroundings(this, this.away, { near: false, sway: 0 });
    this.gauge = g.sheet(32, 20, "RGBA16F", { smooth: false });
    this.tiles = [0, 1, 2].map(() => g.sheet(TILE[0] / 2, TILE[1], "RGBA16F", { smooth: false }));
    this.pictures = new Pictures(this, this.here, { every: 0.28, cuts: [BEGINS, 1.6, 3.2, 14] });
    this.backdrop = new Pictures(this, this.there, { every: 1.2, cuts: [0.05, 14], scale: AWAY, larger: 1.07, share: 0.7, offset: 40 });
    waiting = false; if (least < 40) this.beat = Math.max(QUICK, least); this.beats = [this.beat, this.beat, 0];
    return this;
  }

  // The size of the screen in its own points, and how sharp the pictures are against it. Without that, the
  // flight finds out for itself what this graphics chip can do.
  size(width, height, quality) {
    const { g } = this, { gl } = g;
    gl.canvas.width = width; gl.canvas.height = height; this.width = width; this.height = height; this.aspect = width / height;
    this.fixed = quality !== undefined; this.sharpest = Math.min(quality ?? SHARPEST, Math.sqrt(MOST / (width * height))); this.quality = this.pace && !this.fixed ? this.sharpness() : this.sharpest;
    this.pictures.clear(); this.backdrop.clear();
    g.free(this.nearby); this.nearby = g.sheet(Math.ceil(width / 4), Math.ceil(height / 4), "RGBA16F");
  }

  // The best sharpness that leaves enough time for everything else. `pace` is how long a tile takes. When we
  // don't fly yet, all that counts is how long one has to wait for the first pictures.
  sharpness(flying = true) {
    const speed = Math.max(this.speed, SPEED / 2), load = Math.min(LOAD, Math.max(LOAD / 3, BUSY - this.pass / this.beat)) * this.dare;
    // How many tiles in a thousandth of a second, if the pictures were as sharp as the screen.
    const tiles = [this.pictures, this.backdrop].reduce((sum, p) => sum + (this.width * this.height * (p.larger * p.share) ** 2) / (TILE[0] * TILE[1]) / (flying ? Math.max(1, p.time(speed)) : FIRST / 2), 0);
    return Math.min(this.sharpest, Math.max(LEAST, Math.sqrt((flying ? load : 1) / (tiles * this.pace))));
  }

  // Draws some tiles and waits for them, to see how fast this graphics chip is.
  measurePace(pictures, slot) {
    const some = 12; pictures.work(slot, 2, Infinity, true); this.g.wait();
    const began = performance.now(), before = slot.tiles.length; pictures.work(slot, some, Infinity, true); this.g.wait();
    this.pace = (performance.now() - began) / Math.max(1, before - slot.tiles.length);
    for (const p of [this.pictures, this.backdrop]) p.times.fill(((1 - START) * this.pace) / (TILE[0] * TILE[1])); // until it is known for every part, all are alike
    if (!this.fixed) this.quality = this.sharpness(false);
  }

  // The same for the way to the screen, as soon as there is something to show. The first tries take longer,
  // until everything is in its place, and waiting takes time as well.
  measurePass() {
    const least = (work) => Math.min(...Array.from({ length: 5 }, () => { const from = performance.now(); work(); this.g.wait(); return performance.now() - from; }));
    this.pass = Math.max(0.2, least(() => this.show()) - least(() => {}));
  }

  // While flying, the pace is measured again with every picture, as a warm or a tired laptop gets slower.
  learn(took) { this.pace = this.pace ? this.pace + (took - this.pace) * 0.4 : took; }

  // The sharpness for the next picture: up only step by step, but down as far as it has to be.
  settle() { if (this.pass && !this.fixed) this.quality = Math.min(this.quality + 0.12, this.sharpness()); }

  // More dust (up to 1) or less (down to -1). Everything has to be worked out anew for it.
  density(much) {
    if (much === this.looks.fuller) return;
    this.looks.fuller = much;
    for (const s of [this.here, this.there]) for (const b of s.blocks) b.done = [Infinity, Infinity];
  }

  // Begin at z. `ready` draws the first pictures, some at a time, and says how far it is.
  start(z) { this.z = z; this.pictures.start(z); this.backdrop.start(z); }

  ready(tiles = Infinity, slices = Infinity) {
    let left = 0, all = 0; this.g.answers();
    // The far one first: how bright a picture is on the whole also depends on what is behind it. Tile by
    // tile, to know which parts take long before we fly.
    for (const p of [this.backdrop, this.pictures]) for (const s of p.slots.slice(0, 2)) {
      if (!left && (s.tiles.length || s.strips)) {
        if (this.pace && s.filled && s.tiles.length) for (let n = 0; n < tiles && s.tiles.length; n += 1) p.one(s); else p.work(s, tiles, slices, true);
        if (!this.pace && !this.fixed && s.filled) { this.measurePace(p, s); this.start(this.z); left = Infinity; break; }
      }
      all += s.corners.length + STRIPS; left += s.tiles.length + s.strips;
    }
    if (left === Infinity) return 0;
    if (!left) { this.open = this.pictures.slots[0].open; this.measurePass(); }
    return 1 - left / all;
  }

  // How far the camera has to open for this picture.
  measure(slot, wait) {
    const { g, programs, looks } = this, answer = (numbers) => {
      const middle = (open) => { let sum = 0; for (let i = 0; i < numbers.length; i += 1) { const x = Math.max(0, numbers[i] * looks.exposure * open) ** looks.contrast; sum += (x / (x + looks.middle)) ** (1 / 2.2); } return sum / numbers.length; };
      const goal = looks.calm * (middle(1) / looks.calm) ** (1 - looks.eye); let low = 0.2, high = 2.5;
      for (let i = 0; i < 9; i += 1) { const half = Math.sqrt(low * high); if (middle(half) > goal) high = half; else low = half; }
      slot.open = Math.sqrt(low * high);
    };
    const far = this.backdrop.slots[0]; g.into([this.gauge]); g.use(programs.meter, { light: slot.light, farLight: far.light }, { size: this.gauge.size, backdrop: looks.backdrop, part: slot.part, farPart: far.part }); g.draw();
    if (wait) answer(g.read(this.gauge)); else g.ask(this.gauge, answer);
  }

  // On by some seconds.
  tick(seconds, room) {
    this.z += this.speed * seconds; this.frame += 1;
    if (!seconds || !this.speed) return;
    this.listen(seconds);
    this.g.answers();
    // The camera opens and closes slowly, from what the last picture needed to what the next one needs.
    const [a, b] = this.pictures.slots, t = Math.min(1, Math.max(0, (this.z - a.z) / (b.z - a.z))), want = (a.open || this.open) * (1 - t) + (b.open || a.open || this.open) * t;
    this.open += (want - this.open) * (1 - Math.exp(-seconds * 1.5));
    // New pictures get what is left of a frame after the way to the screen. The world far away has a lot of
    // time, so it only goes first if it is further behind.
    room ??= Math.max(0.2 * this.beat, FULL * this.beat - this.pass) * this.dare;
    const { pictures: near, backdrop: far, z } = this, [one, other] = far.lag(z) > near.lag(z) + 0.02 ? [far, near] : [near, far];
    const spent = one.follow(z, room); other.follow(z, room - spent, !spent);
  }

  // The rhythm of the screen: the shortest time between two frames in the last five to ten seconds. (Not
  // the usual one, or we would take late frames for a slow screen, do more in each, and they would stay
  // late.) And if frames come late in spite of all the planning, because other programs need the graphics
  // chip too, we do less for a while.
  listen(seconds) {
    const { beats } = this, gap = Math.min(40, Math.max(QUICK, seconds * 1000));
    beats[2] += seconds; if (beats[2] > 5) { beats[0] = beats[1]; beats[1] = gap; beats[2] = 0; }
    if (gap < beats[1]) beats[1] += (gap - beats[1]) * 0.2;
    this.beat = Math.min(beats[0], beats[1]);
    this.dare = gap > this.beat * 1.5 ? Math.max(0.4, this.dare * 0.97) : Math.min(1, this.dare + 0.0001);
  }

  // Brings what we see from here to the screen, and measures now and then how long that takes.
  show(part = 0) { if (this.frame % 40 === 7) this.g.timed(() => this.draw(part), (took) => { this.pass += (took - this.pass) * 0.3; }); else this.draw(part); }

  draw(part) {
    const { g, programs, looks, z, width, height } = this, { gl } = g, now = this.pictures.camera(z), far = this.backdrop.camera(z), sharpness = Math.max(0.8, height / 1300);
    const p = this.pictures.moved(z, now), b = this.backdrop.moved(z, far), [maps, values] = this.here.seen(z);
    const pictures = { lightA: p.lightA, lightB: p.lightB, depthA: p.depthA, depthB: p.depthB, farLightA: b.lightA, farLightB: b.lightB, farDepthA: b.depthA, farDepthB: b.depthB, nearby: this.nearby };
    const veiled = [0, 1].some((i) => values.veilAcross[i * 4 + 3] > 0 && Math.abs(values.veilAt[i * 4 + 2] - z) < 2.6) ? 1 : 0;
    const said = { fromA: p.a.from, turnA: p.a.turn, fromB: p.b.from, turnB: p.b.turn, farFromA: b.a.from, farTurnA: b.a.turn, farFromB: b.b.from, farTurnB: b.b.turn, fade: p.fade, farFade: b.fade, parts: p.parts, farParts: b.parts, grid: [this.pictures.slots[0].width, this.pictures.slots[0].height], screen: [width, height], ...looks, exposure: looks.exposure * this.open * this.bright, veiled, black: this.black, moment: this.frame % 64, part };
    if (veiled) { g.into([this.nearby]); g.use(programs.nearby, maps, { ...values, ...said, ...now, screen: this.nearby.size, pixel: (2 * now.tall) / height, begins: BEGINS }); g.draw(); }
    g.into(null); g.use(programs.show, pictures, said); g.draw();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    if (looks.points) { gl.bindVertexArray(this.starry); g.use(programs.stars, pictures, { ...said, ...far, sharpness: looks.points * sharpness }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.many); gl.bindVertexArray(g.plain); }
    if (looks.suns) {
      const i = Math.floor(z / APART), suns = [0, 1, 2].flatMap((k) => { const s = this.world.star(i + k); return [...s.at, s.power * 0.16 * looks.suns]; });
      g.use(programs.suns, maps, { ...values, ...said, ...now, suns, sharpness }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 3);
    }
    gl.disable(gl.BLEND);
  }
}
