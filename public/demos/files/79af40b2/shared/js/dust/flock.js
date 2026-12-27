import { scaleOf } from "./grains.js";

const REACH = 58, TURN = Math.PI * 2; // how far around the pointer the dust makes way, for type of 104 pixels
const mix = (a, b, k) => a + (b - a) * k;

// The grains in the order of where they are from left to right, and by chance from top to bottom.
function inOrder(spots) {
  const many = spots.length / 4, keys = new Float64Array(many);
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < spots.length; i += 4) { low = Math.min(low, spots[i]); high = Math.max(high, spots[i]); }
  for (let i = 0; i < many; i += 1) keys[i] = Math.floor(((spots[i * 4] - low) / (high - low || 1)) * 4000 + Math.random() * 40) * 131072 + i;
  return keys.sort().map((key) => key % 131072);
}

// The grains of a word and how they move, exactly as in the terminal: loose dust that comes in from
// all sides and stands as letters, and makes way for the pointer. All in CSS pixels, from the corner
// of the word. `now` is where they are: across, down, how large and how bright.
export class Flock {
  constructor(spots, size) { this.lay(spots, size); }

  // They stand, at once.
  lay(spots, size) {
    this.spots = spots; this.now = spots.slice(); this.count = spots.length / 4; this.scale = scaleOf(size);
    this.from = new Float32Array(spots.length); this.trip = new Float32Array(this.count * 3); this.push = new Float32Array(spots.length);
    this.time = this.end = 0; this.fresh = this.off = this.pushed = false; this.home = null;
  }
  // The letters it was before it scattered.
  recall() { if (this.home) { this.spots = this.home; this.home = null; } }

  // From the side each one faces, or now and then from anywhere. `wide` and `high` say from how far.
  // Called back while it still scatters, it turns around where it is.
  gather(wide, high, slow = 1) {
    const flying = this.off && this.time < this.end;
    this.recall();
    this.around(wide, high, slow);
    if (flying) { this.from.set(this.now); for (let i = 0; i < this.count; i += 1) this.trip[i * 3 + 1] *= 0.3; }
    this.time = 0; this.end = 2.21 * slow; this.fresh = !flying; this.off = false;
  }
  around(wide, high, slow = 1) {
    const { spots, from, trip, count } = this;
    let left = Infinity, right = -Infinity, top = Infinity, foot = -Infinity;
    for (let i = 0; i < spots.length; i += 4) { left = Math.min(left, spots[i]); right = Math.max(right, spots[i]); top = Math.min(top, spots[i + 1]); foot = Math.max(foot, spots[i + 1]); }
    const midX = (left + right) / 2, midY = (top + foot) / 2, bend = 120 * Math.max(1, wide / 900);
    for (let i = 0; i < count; i += 1) {
      const s = i * 4, x = spots[s], y = spots[s + 1], far = 0.55 + Math.random() * 0.6;
      const turn = Math.random() < 0.22 ? Math.random() * TURN : Math.atan2(y - midY, (x - midX) * 0.6) + (Math.random() - 0.5) * 1.5;
      from[s] = x + Math.cos(turn) * wide * far * 0.7; from[s + 1] = y + Math.sin(turn) * high * far; from[s + 2] = spots[s + 2] * 0.7; from[s + 3] = 0;
      trip[i * 3] = (Math.random() - 0.5) * bend; trip[i * 3 + 1] = Math.random() * 0.5 * slow; trip[i * 3 + 2] = (0.95 + Math.random() * 0.75) * slow;
    }
  }

  // Or from where another word stands, whose corner is `x`, `y` away: the dust of the one becomes the
  // other, and what is left over goes off.
  follow(other, x, y, wide, high) {
    this.recall(); other.recall();
    const { spots, from, trip, count } = this, mine = inOrder(spots), theirs = inOrder(other.spots), used = new Uint8Array(other.count);
    for (let i = 0; i < count; i += 1) {
      const s = mine[i] * 4, along = i / Math.max(1, count - 1), one = theirs[Math.round(along * (other.count - 1))], o = one * 4, again = used[one] ? 1 : 0;
      from[s] = other.now[o] + x + again * (Math.random() - 0.5) * 2; from[s + 1] = other.now[o + 1] + y + again * (Math.random() - 0.5) * 2; from[s + 2] = other.now[o + 2]; from[s + 3] = other.now[o + 3];
      used[one] = 1;
      trip[mine[i] * 3] = (Math.random() - 0.5) * 260; trip[mine[i] * 3 + 1] = along * 0.34 + Math.random() * 0.3; trip[mine[i] * 3 + 2] = 0.95 + Math.random() * 0.7;
    }
    this.time = 0; this.end = 2.3; this.fresh = this.off = false;
    other.scatter(wide, high, used);
  }

  // Off they go, to where they came from. Those that are `gone` belong to another word by now.
  scatter(wide, high, gone) {
    const { now, count } = this;
    this.recall();
    this.home = this.spots;
    this.around(wide, high);
    const spots = this.spots = this.home.slice();
    for (let i = 0; i < count; i += 1) {
      const s = i * 4, [x, y] = [this.from[s], this.from[s + 1]];
      this.from.set(now.subarray(s, s + 4), s);
      spots[s] = x; spots[s + 1] = y;
      if (gone?.[i]) this.from[s + 3] = 0;
    }
    this.push.fill(0); this.pushed = false;
    this.time = 0; this.end = 2.21; this.fresh = false; this.off = true;
  }

  get stands() { return this.time >= this.end; }

  // Some time later. Returns whether anything still moves.
  step(seconds) {
    this.time += seconds;
    const { spots, from, trip, push, now, count, time, fresh, off, pointer } = this, flies = time < this.end, step = Math.min(0.032, seconds);
    const reach = REACH * this.scale, force = 5200 * this.scale, springs = Boolean(pointer) || this.pushed;
    let pushed = false;
    for (let i = 0; i < count; i += 1) {
      const s = i * 4;
      let x = spots[s], y = spots[s + 1], r = spots[s + 2], a = off ? 0 : spots[s + 3], there = true;
      if (flies) {
        const t = Math.min(1, Math.max(0, (time - trip[i * 3 + 1]) / trip[i * 3 + 2]));
        if (t < 1) {
          const k = off ? t * t * t : 1 - (1 - t) ** 4, swing = Math.sin(Math.PI * k) * trip[i * 3] * (1 - k);
          there = false;
          x = mix(from[s], x, k) + swing * 0.5; y = mix(from[s + 1], y, k) - swing * 0.4; r = mix(from[s + 2], r, k);
          a = fresh ? Math.min(1, t * 2.4) * a * (0.5 + 0.5 * t * t * (3 - 2 * t)) : off ? from[s + 3] * (1 - t) : mix(from[s + 3], a, k);
        }
      }
      if (springs) {
        let ox = push[s], oy = push[s + 1], vx = push[s + 2], vy = push[s + 3];
        if (pointer && there) {
          const dx = x + ox - pointer[0], dy = y + oy - pointer[1], d = Math.hypot(dx, dy) || 1;
          if (d < reach) { const away = (1 - d / reach) ** 2 * force * step; vx += (dx / d) * away; vy += (dy / d) * away; }
        }
        if (ox || oy || vx || vy) {
          vx += (-ox * 95 - vx * 13) * step; vy += (-oy * 95 - vy * 13) * step;
          ox += vx * step; oy += vy * step;
          if (Math.abs(ox) + Math.abs(oy) < 0.04 && Math.abs(vx) + Math.abs(vy) < 0.6) { ox = 0; oy = 0; vx = 0; vy = 0; } else pushed = true;
          push[s] = ox; push[s + 1] = oy; push[s + 2] = vx; push[s + 3] = vy;
          x += ox; y += oy;
        }
      }
      now[s] = x; now[s + 1] = y; now[s + 2] = r; now[s + 3] = a;
    }
    this.pushed = pushed;
    return flies || pushed || Boolean(pointer);
  }
}
