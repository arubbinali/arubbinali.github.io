// What there is on the way, and the way itself. Everything here is a function of a seed and a place, so
// the same moment of the flight always looks the same, and there is no end to it.
//
// One unit is about the height of a mountain of dust. z is how far we have come; x is right and y is up.
export const APART = 7; // from one star to the next
const TURN = Math.PI * 2;

export function chanceOf(seed) {
  return (i, k = 0) => {
    let t = (Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b) ^ Math.imul(seed | 0, 0xc2b2ae35)) | 0;
    t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d); t = Math.imul(t ^ (t >>> 12), 0x297a2d39); t ^= t >>> 15;
    return (t >>> 0) / 4294967296;
  };
}
const mix = (a, b, t) => a + (b - a) * t;
const soft = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.chance = chanceOf(seed);
    this.turns = [0, 1, 2, 3].map((k) => this.chance(-77, k) * TURN); // where the curves of the way begin
  }

  // The middle of the way at z. The graphics card works out the same (`centre` in dust.js).
  centre(z) {
    const [a, b, c, d] = this.turns;
    return [1.5 * Math.sin(z * 0.093 + a) + 0.5 * Math.sin(z * 0.171 + b), 0.7 * Math.sin(z * 0.117 + c) + 0.3 * Math.sin(z * 0.213 + d)];
  }

  // Where it leads, and how much it bends there.
  slope(z) { const e = 0.05, a = this.centre(z - e), b = this.centre(z + e); return [(b[0] - a[0]) / (2 * e), (b[1] - a[1]) / (2 * e)]; }
  bend(z) { const e = 0.4, a = this.slope(z - e), b = this.slope(z + e); return [(b[0] - a[0]) / (2 * e), (b[1] - a[1]) / (2 * e)]; }

  // Two banks of dust go along with us, a close one and one on the other side, mostly far away. How they
  // lie changes from stretch to stretch: `angle` is where the bank is, mostly somewhere below, but there
  // is no ground here, so it can as well come from the side. `far` is how far from the way it begins.
  // Never are both close at once: that would be a tunnel.
  bank(i, side) {
    const { chance } = this, open = chance(i, 10) < 0.36;
    if (side === 0) return { angle: -Math.PI / 2 + (chance(i, 11) - 0.5) * 2.7, far: open ? 2.2 + chance(i, 12) * 0.9 : 1.25 + chance(i, 12) * 0.6 };
    const near = open && chance(i, 13) < 0.5;
    return { angle: this.bank(i, 0).angle + Math.PI + (chance(i, 14) - 0.5) * 1.5, far: near ? 3 + chance(i, 15) * 0.8 : 6.5 + chance(i, 15) * 2.5 };
  }

  banksAt(z) {
    const at = z / APART, i = Math.floor(at), t = soft(at - i);
    return [0, 1].map((side) => {
      const a = this.bank(i, side), b = this.bank(i + 1, side), angle = mix(a.angle, b.angle, t);
      return [Math.cos(angle), Math.sin(angle), mix(a.far, b.far, t)];
    });
  }

  // The star of stretch i: on the open side of the bank, and never right in the way.
  star(i) {
    const { chance } = this, z = i * APART + (chance(i, 20) - 0.5) * 2, [cx, cy] = this.centre(z), { angle } = this.bank(i, 0);
    const to = angle + Math.PI + (chance(i, 21) - 0.5) * 2.2, far = 1.2 + chance(i, 22) * 1.1;
    return { at: [cx + Math.cos(to) * far * 1.3, cy + Math.sin(to) * far, z], power: 4 + chance(i, 23) * 2.5, room: 1.1 + chance(i, 24) * 0.5 };
  }

  // Now and then a thin veil hangs across the way, between two stars: a long band, a little off to one side.
  veils(i) {
    const { chance } = this;
    if (chance(i, 60) > 0.7) return [];
    const z = (i + 0.45) * APART + (chance(i, 61) - 0.5) * 2, a = chance(i, 62) * TURN, lean = 0.2 + chance(i, 63) * 0.4, l = Math.hypot(lean, 1);
    const across = [(Math.cos(a) * lean) / l, (Math.sin(a) * lean) / l, 1 / l], roll = chance(i, 65) * TURN, tilt = Math.cos(roll) * across[0] + Math.sin(roll) * across[1];
    const along = [Math.cos(roll) - across[0] * tilt, Math.sin(roll) - across[1] * tilt, -across[2] * tilt], long = Math.hypot(...along), off = (chance(i, 66) - 0.5) * 0.7, [x, y] = this.centre(z);
    return [{ at: [x - Math.sin(roll) * off, y + Math.cos(roll) * off, z], across, along: along.map((v) => v / long), much: 0.75 + chance(i, 64) * 0.35 }];
  }
}

// Where the camera is after some way, and how it stands: it looks along the way, a little ahead, and
// leans into the curves.
export function cameraAt(world, z) {
  const [x, y] = world.centre(z), [ax, ay] = world.centre(z + 1.6), lean = -world.bend(z + 0.4)[0] * 2.2;
  const norm = (v) => { const l = Math.hypot(...v); return v.map((n) => n / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const ahead = norm([ax - x, ay - y, 1.6]), side = norm(cross([0, 1, 0], ahead)), above = cross(ahead, side);
  const c = Math.cos(lean), s = Math.sin(lean);
  return { eye: [x, y, z], ahead, right: side.map((v, i) => v * c + above[i] * s), up: above.map((v, i) => v * c - side[i] * s) };
}

// The stars at the end of the world, as directions and how bright they are: many weak ones, few bright.
export function starsOf(seed, many = 9000) {
  const chance = chanceOf(seed + 5), all = new Float32Array(many * 4);
  for (let i = 0; i < many; i += 1) {
    // Only what can come into view: the way never turns back.
    const x = (chance(i, 1) - 0.5) * 3.4, y = (chance(i, 2) - 0.5) * 2.6, l = Math.hypot(x, y, 1);
    all.set([x / l, y / l, 1 / l, Math.min(24, 0.034 * (chance(i, 3) + 0.0001) ** -0.88)], i * 4);
  }
  return all;
}
