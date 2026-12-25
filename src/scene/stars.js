// The named stars of the galaxy, one for each page of the site, and the lines between them.
// Two kinds of lines: a faint map of the whole site, that grows out of the middle and
// follows the arms, and the ones that shoot out from a star to everything related to it. There are only a few dozen, so where
// they are is worked out here, and the page puts its links in the same places.
import {
  AddEquation, BufferAttribute, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NodeMaterial, OneFactor,
} from "three/webgpu";
import { Fn, abs, attribute, exp, float, length, max, mix, positionGeometry, pow, smoothstep, varying, vec2, vec4 } from "three/tsl";
import { armAngle } from "./galaxy.js";
import { DRAWN, LENGTH, ease } from "./timeline.js";

const MOST = 64, LINKS = 20, PIECES = 44, LINES = (MOST + LINKS) * PIECES;
const TAU = Math.PI * 2, HEART = 2.6; // where the lines come out of the middle
const ARMS = [0.15, 1.15, 0.68, 1.68].map((x) => x * Math.PI); // just behind the inner edge of each arm

// From one star to another around the middle, the shorter way. Or, from no star at all, out
// of the middle along an arm.
function wayTo(a, b) {
  const [bx, by, bz] = b.at, rb = Math.max(0.01, Math.hypot(bx, by)), tb = Math.atan2(by, bx);
  if (!a) {
    const start = Math.min(HEART, rb), bend = armAngle(start) - armAngle(rb);
    return (t) => {
      const r = start + (rb - start) * t, turn = tb + (bend > 1.9 ? (1.9 / bend) : 1) * (armAngle(r) - armAngle(rb));
      return [Math.cos(turn) * r, Math.sin(turn) * r, bz * t + Math.sin(Math.PI * t) * 0.25];
    };
  }
  const [ax, ay, az] = a.at, ra = Math.max(0.01, Math.hypot(ax, ay)), ta = Math.atan2(ay, ax);
  let round = (tb - ta) % TAU;
  if (round > Math.PI) round -= TAU; else if (round < -Math.PI) round += TAU;
  // The wider the way around, the farther it swings out, clear of the bright middle.
  const swing = Math.max(0, Math.abs(round) - 1.2) * 0.9;
  return (t) => {
    const r = ra + (rb - ra) * t + Math.sin(Math.PI * t) * swing, turn = ta + round * t;
    return [Math.cos(turn) * r, Math.sin(turn) * r, az + (bz - az) * t + Math.sin(Math.PI * t) * 0.5];
  };
}

// The same small unevenness for the same name, every time.
const hash = (text, salt) => {
  let h = 2166136261 ^ salt;
  for (const letter of text) h = Math.imul(h ^ letter.charCodeAt(0), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};

const quads = (names, count) => {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const name of names) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage));
  geometry.instanceCount = count;
  return geometry;
};

const added = (vertex, fragment) => {
  const material = new NodeMaterial();
  material.vertexNode = vertex;
  material.fragmentNode = fragment;
  material.transparent = true;
  material.depthTest = material.depthWrite = false;
  material.blending = CustomBlending;
  material.blendEquation = AddEquation;
  material.blendSrc = material.blendDst = material.blendSrcAlpha = material.blendDstAlpha = OneFactor;
  return material;
};

export class Stars {
  constructor(u) {
    this.places = [];
    this.index = new Map();
    this.pointed = null;
    this.links = []; // { a, b, age, going }: the bright ones
    this.map = []; // { a, b, depth }: the faint ones, a is null for the middle

    const half = u.screen.mul(0.5);
    {
      const geometry = quads(["spot", "look"], MOST);
      const spot = attribute("spot", "vec4"), look = attribute("look", "vec4"); // x, y, reach, light · core, spikes, accent
      const local = varying(positionGeometry.xy.mul(spot.z), "vStar"), shape = varying(vec4(spot.z, spot.w, look.xy), "vStarShape"), tint = varying(look.z, "vStarTint");
      this.dots = new Mesh(geometry, added(
        vec4(spot.xy.add(positionGeometry.xy.mul(spot.z).div(half)), 0.5, 1),
        Fn(() => {
          const core = shape.z, r = length(local).toVar();
          // The way a mirror telescope sees a star: a small disc, a halo, and a cross from
          // the struts that hold the second mirror.
          const v = vec2(local.x.mul(Math.cos(0.32)).sub(local.y.mul(Math.sin(0.32))), local.x.mul(Math.sin(0.32)).add(local.y.mul(Math.cos(0.32)))).abs().toVar();
          const thin = core.mul(0.42), long = shape.x.mul(0.2);
          const cross = exp(v.y.div(thin).pow(2).negate().sub(v.x.div(long))).add(exp(v.x.div(thin).pow(2).negate().sub(v.y.div(long))));
          const seen = exp(r.div(core).pow(2).negate()).add(pow(r.div(core.mul(1.5)).pow(2).add(1), -1.5).mul(0.16)).add(cross.mul(shape.w).mul(0.3));
          const light = seen.mul(shape.y).mul(smoothstep(shape.x, shape.x.mul(0.55), r));
          return vec4(light, light.mul(tint), 0, 0);
        })(),
      ));
    }
    {
      const geometry = quads(["ends", "glow"], LINES);
      const ends = attribute("ends", "vec4"), glow = attribute("glow", "vec4"); // from, to (in pixels) · light at both ends, half width, accent
      const way = ends.zw.sub(ends.xy), long = max(length(way), 0.001), along = way.div(long);
      const t = positionGeometry.x.mul(0.5).add(0.5), side = positionGeometry.y.mul(glow.z.add(1.2));
      const across = varying(vec2(side, glow.z), "vLine"), light = varying(vec2(mix(glow.x, glow.y, t), glow.w), "vLineLight");
      this.lines = new Mesh(geometry, added(
        vec4(ends.xy.add(way.mul(t)).add(vec2(along.y.negate(), along.x).mul(side)).div(half), 0.5, 1),
        Fn(() => {
          const d = abs(across.x).div(across.y.add(1.2));
          const seen = pow(max(float(1).sub(d.mul(d)), 0), 2).mul(light.x);
          return vec4(seen.mul(light.y.oneMinus()), seen.mul(light.y), 0, 0);
        })(),
      ));
      this.lines.visible = false;
    }
    for (const mesh of [this.dots, this.lines]) { mesh.frustumCulled = false; mesh.renderOrder = 1; }
    this.dots.visible = false;
  }

  set(places) {
    this.places = places.slice(0, MOST).map((place) => ({
      ...place, jitter: [hash(place.id, 1) - 0.5, hash(place.id, 2) - 0.5, hash(place.id, 3)], at: [0, 0, 0], x: 0, y: 0, away: 1, lit: 0, held: 0,
    }));
    this.index = new Map(this.places.map((place) => [place.id, place]));
    this.links = [];
    const depth = (place) => { const up = this.index.get(place.parent); return up ? depth(up) + 1 : 0; };
    this.map = this.places.map((place) => ({ a: this.index.get(place.parent) || null, b: place, depth: depth(place) }));
  }

  // Point at a star (or at none): its lines go out, those of the one before fade.
  point(id) {
    if (id === this.pointed) return;
    this.pointed = id;
    for (const link of this.links) link.going = true;
    const from = this.index.get(id);
    if (!from) return;
    const near = (id) => { const to = this.index.get(id); return to ? Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1]) : 0; };
    // The nearest first, one after the other.
    for (const [i, other] of [...from.links].sort((a, b) => near(a) - near(b)).entries()) {
      const to = this.index.get(other);
      if (!to) continue;
      const known = this.links.find((link) => link.a === from && link.b === to);
      if (known) known.going = false;
      else if (this.links.length < LINKS) this.links.push({ a: from, b: to, age: -0.055 * i, fade: 1, going: false });
    }
  }

  // Where every star is in the world. They come out of the middle like all the others.
  // The galaxy keeps turning, so none is so far out that it would drift behind the buttons.
  place(p, turn, tall) {
    const w = ease(3.3, LENGTH - 0.3, p);
    for (const star of this.places) {
      const [j1, j2, j3] = star.jitter;
      const wide = star.far ? 24 : 8.4 + star.step * 2.05, narrow = star.far ? 18.8 : 8 + star.step * 1.85;
      const r = wide + (narrow - wide) * tall + j1 * 1.1;
      const angle = armAngle(r) + ARMS[star.arm] + j2 * 0.16 + (star.far ? 0.5 + 0.8 * tall : 0) + turn - (1 - w) * 1.5;
      star.at[0] = Math.cos(angle) * r * w;
      star.at[1] = Math.sin(angle) * r * w;
      star.at[2] = (0.35 + j3 * 0.7) * w;
    }
    return w;
  }

  // Puts them on the screen as the camera sees them now.
  draw(u, p, dt, time) {
    const shown = ease(LENGTH - 0.7, LENGTH - 0.12, p);
    this.dots.visible = shown > 0.001 && this.places.length > 0;
    this.lines.visible = this.dots.visible;
    if (!this.dots.visible) return;
    const eye = u.eye.value, right = u.right.value, up = u.up.value, ahead = u.ahead.value, shift = u.shift.value;
    const rr = right.dot(right), uu = up.dot(up), size = u.dot.value, halfW = u.screen.value.x / 2, halfH = u.screen.value.y / 2;
    const look = (x, y, z) => {
      const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
      const away = dx * ahead.x + dy * ahead.y + dz * ahead.z;
      const k = 1 / Math.max(away, 0.05);
      return [((dx * right.x + dy * right.y + dz * right.z) / rr) * k + shift.x, ((dx * up.x + dy * up.y + dz * up.z) / uu) * k + shift.y, away];
    };
    const spot = this.dots.geometry.attributes.spot, dress = this.dots.geometry.attributes.look;
    const near = this.index.get(this.pointed);
    this.places.forEach((star, i) => {
      const [x, y, away] = look(...star.at);
      star.x = x; star.y = y; star.away = away;
      const chosen = star === near, kin = near?.links.includes(star.id);
      star.held += ((chosen ? 1 : kin ? 0.45 : near ? -0.35 : 0) - star.held) * (1 - Math.exp(-dt * 9));
      const twinkle = 1 + 0.1 * Math.sin(time * (1.3 + star.jitter[2]) + star.jitter[0] * 40) * Math.sin(time * 0.7 + star.jitter[1] * 30);
      const close = Math.min(2.2, Math.sqrt(58 / Math.max(away, 6)));
      const rank = star.soon ? 0.16 : star.main ? 1 : 0.52;
      star.lit = shown;
      const light = away < 0.3 ? 0 : 9 * rank * twinkle * shown * (1 + 0.9 * star.held);
      const core = (star.soon ? 1.5 : star.main ? 2.1 : 1.6) * size * close * (1 + 0.25 * star.held);
      const reach = (star.soon ? 16 : star.main ? 74 : 46) * size * close * (1 + 0.45 * Math.max(0, star.held));
      spot.setXYZW(i, x, y, reach, light);
      dress.setXYZW(i, core, star.soon ? 0 : star.main ? 0.62 : 0.36, chosen || kin ? 0.12 * Math.max(0, star.held) : 0, 0);
    });
    this.dots.geometry.instanceCount = this.places.length;
    spot.needsUpdate = dress.needsUpdate = true;

    // The lines follow the arms around the middle, like everything else here, and rise a
    // little out of the disc.
    const ends = this.lines.geometry.attributes.ends, glow = this.lines.geometry.attributes.glow;
    let n = 0;
    const draw = (way, shine, wide, accent) => {
      let from = null, was = 0;
      for (let i = 0; i <= PIECES; i += 1) {
        const t = i / PIECES, light = shine(t);
        if (light < 0.004 && was < 0.004) { from = null; continue; }
        const [x, y, away] = look(...way(t)), here = away > 0.4 ? [x * halfW, y * halfH] : null;
        if (from && here && n < LINES) {
          ends.setXYZW(n, from[0], from[1], here[0], here[1]);
          glow.setXYZW(n, was, light, wide * size, accent);
          n += 1;
        }
        from = here; was = light;
      }
    };
    const tips = (t) => Math.min(1, t * 12, (1 - t) * 12);

    // The map of the site. It steps back while somebody points at a star.
    this.back = (this.back ?? 1) + ((near ? 0.3 : 1) - (this.back ?? 1)) * (1 - Math.exp(-dt * 7));
    const grow = ease(LENGTH - 0.62, LENGTH - 0.03, p) * 1.9;
    this.map.forEach(({ a, b, depth }, k) => {
      const reach = Math.min(1, Math.max(0, grow - depth * 0.45)), head = 1 - (1 - reach) ** 3;
      if (head <= 0) return;
      // Now and then a light runs along it, from the middle outward.
      const run = ((time * 0.13 + k * 0.381966 - depth * 0.13) % 1) * 3.4;
      const bright = (b.soon ? 0.17 : depth ? 0.27 : 0.34) * this.back;
      draw(wayTo(a, b), (t) => {
        if (t > head || (b.soon && Math.floor(t * PIECES * 0.5) % 2)) return 0; // dashed: not open yet
        return tips(t) * (bright + 0.75 * this.back * Math.exp(-(((head - t) * 10) ** 2)) * (1 - reach) + (b.soon ? 0 : 0.34 * this.back * Math.exp(-(((run - t) * 9) ** 2))));
      }, 0.3, 0);
    });

    // And the bright ones. Light runs along them from the star pointed at.
    this.links = this.links.filter((link) => {
      link.age += dt;
      link.fade = Math.max(0, Math.min(1, link.fade + (link.going ? -dt / 0.36 : dt / 0.2)));
      if (link.going && link.fade <= 0) return false;
      const grown = Math.min(1, Math.max(0, link.age / DRAWN)), head = grown < 0.5 ? 4 * grown ** 3 : 1 - (2 - 2 * grown) ** 3 / 2;
      const run = ((link.age - DRAWN) * 0.5) % 2.2;
      draw(wayTo(link.a, link.b), (t) => (t > head ? 0 : link.fade * shown * tips(t)
        * (0.34 + 1.7 * (1 - grown) * Math.exp(-(((head - t) * 11) ** 2)) + (link.age > DRAWN ? 0.7 * Math.exp(-(((run - t) * 11) ** 2)) : 0))), 0.4, 1);
      return true;
    });
    this.lines.geometry.instanceCount = n;
    this.lines.visible = n > 0;
    ends.needsUpdate = glow.needsUpdate = true;
  }
}
