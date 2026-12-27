// How things move here: quick to answer, slow to settle, never bouncing, and always ready to turn
// around. Nothing waits for an animation, and none is ever queued behind another.

export const EASE = "cubic-bezier(.16, 1, .3, 1)";
export const AWAY = "cubic-bezier(.55, 0, .8, .3)";
const still = window.matchMedia("(prefers-reduced-motion: reduce)");
export const quiet = () => still.matches;

// One loop for everything that is worked out picture by picture. It sleeps when nothing moves.
const running = new Set();
let frame = 0, last = 0;
function run(now) {
  const dt = Math.min(0.034, last ? (now - last) / 1000 : 1 / 120);
  last = now;
  for (const one of [...running]) if (one(dt, now) === false) running.delete(one);
  if (running.size) frame = requestAnimationFrame(run); else { frame = 0; last = 0; }
}
export function eachFrame(step) {
  running.add(step);
  if (!frame) frame = requestAnimationFrame(run);
  return () => running.delete(step);
}

// A number on a heavy, soft spring: it heads for `to` from wherever it is, with the speed it has.
export class Spring {
  constructor(now = 0, pace = 7) { this.now = this.to = now; this.speed = 0; this.pace = pace; }
  set(now) { this.now = this.to = now; this.speed = 0; return this; }
  step(dt) {
    const w = this.pace, off = this.now - this.to, push = (this.speed + w * off) * dt, fade = Math.exp(-w * dt);
    this.speed = (this.speed - w * push) * fade;
    this.now = this.to + (off + push) * fade;
    return !this.rests();
  }
  rests(near = 1e-4) {
    const scale = Math.max(1, Math.abs(this.to));
    if (Math.abs(this.now - this.to) > near * scale || Math.abs(this.speed) > near * 10 * scale) return false;
    this.now = this.to; this.speed = 0;
    return true;
  }
}

// Several numbers with names on one set of springs. `draw` gets all of them after each step.
export function springs(first, draw, pace = 7) {
  const all = new Map(Object.entries(first).map(([name, now]) => [name, new Spring(now, pace)]));
  const now = {};
  const show = () => { for (const [name, one] of all) now[name] = one.now; draw(now); };
  let off = null;
  const step = (dt) => { let moves = false; for (const one of all.values()) if (one.step(dt)) moves = true; show(); if (!moves) off = null; return moves; };
  const go = () => { off ||= eachFrame(step); };
  show();
  return {
    now,
    to(goals, at = false) {
      for (const [name, goal] of Object.entries(goals)) {
        if (!all.has(name)) all.set(name, new Spring(goal, pace));
        const one = all.get(name);
        if (at || quiet()) one.set(goal); else one.to = goal;
      }
      if (at || quiet()) show(); else go();
    },
    stop() { off?.(); off = null; },
  };
}

// Moves an element back to where it was and lets it come from there. The place it has in the page
// is already the new one, so a second call in the middle simply adds to the first: no jump, no wait.
export function glide(node, dx, dy, { long = 900, ease = EASE, delay = 0 } = {}) {
  if (quiet() || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)) return null;
  return node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: long, easing: ease, delay, fill: "backwards", composite: "add" });
}

// Does `change`, and lets everything in `nodes` that has moved glide into its new place.
export function rearrange(nodes, change, options) {
  const before = new Map([...nodes()].map((node) => [node, node.getBoundingClientRect()]));
  const back = change();
  for (const node of nodes()) {
    const was = before.get(node);
    if (!was) continue;
    const is = node.getBoundingClientRect();
    glide(node, was.left - is.left, was.top - is.top, options);
  }
  return back;
}

const moving = new WeakMap();
// Comes in: from a little below, or wherever `x` and `y` say.
export function enter(node, { x = 0, y = 20, delay = 0, long = 1000 } = {}) {
  moving.get(node)?.cancel();
  node.style.removeProperty("pointer-events");
  if (node.dataset.leaving != null) node.inert = false;
  if (quiet()) { const one = node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay, fill: "backwards" }); moving.set(node, one); return one; }
  const from = getComputedStyle(node).opacity;
  const one = node.animate([{ opacity: node.dataset.leaving != null ? from : 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, transform: "none" }], { duration: long, delay, easing: EASE, fill: "backwards" });
  delete node.dataset.leaving;
  moving.set(node, one);
  return one;
}
// Goes, and is removed afterwards. From the first moment on it is not in anyone's way.
export function leave(node, { x = 0, y = -10, long = 260, delay = 0, keep = false } = {}) {
  if (!node.isConnected) return Promise.resolve();
  const from = getComputedStyle(node);
  const start = { opacity: from.opacity, transform: from.transform === "none" ? "translate(0, 0)" : from.transform };
  moving.get(node)?.cancel();
  node.style.pointerEvents = "none";
  node.dataset.leaving = "";
  node.inert = true;
  const one = node.animate([start, { opacity: 0, transform: `translate(${x}px, ${y}px)` }], { duration: quiet() ? 100 : long, delay, easing: quiet() ? "linear" : AWAY, fill: "forwards" });
  moving.set(node, one);
  return one.finished.then(() => { if (!keep) { undust(node); node.remove(); } }, () => { node.inert = false; });
}
// Whatever is made of dust in here is let go of first.
export function undust(node) {
  for (const one of [node, ...node.querySelectorAll?.(".in-dust") || []]) one.dust?.end();
}

// Several, one shortly after the other. However many there are, the last one is not late.
export function enterAll(nodes, { step = 45, most = 480, ...options } = {}) {
  const all = [...nodes], gap = Math.min(step, most / Math.max(1, all.length));
  all.forEach((node, i) => enter(node, { ...options, delay: (options.delay || 0) + i * gap }));
}
