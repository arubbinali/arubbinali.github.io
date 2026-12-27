import { h } from "../dom.js";
import { quiet } from "../motion.js";
import { measure, scaleOf } from "./grains.js";
import { Word, dustDraws, openAir } from "./letters.js";
import { dustType } from "./type.js";

// From how far the dust comes, and how much room that needs beside the letters.
export const field = (size) => [420 + 2.8 * size, 70 + 0.87 * size];
function roomFor(node, { size, left, top, width, height }) {
  const box = node.getBoundingClientRect(), ratio = devicePixelRatio || 1, [wide, high] = field(size), [x, y] = [wide * 0.36, high * 0.62 + 12];
  const sharp = (at) => Math.round(at * ratio) / ratio; // on the points of the screen
  const from = Math.max(0, box.left + left - x), to = Math.min(innerWidth, box.left + left + width + x), over = Math.max(-y, box.top + top - y);
  return { left: sharp(from) - box.left, top: sharp(over) - box.top, width: Math.max(1, to - from), height: height + box.top + top - over + y };
}

// Where a heading is on the screen once everything around it has come to rest.
export function placeOf(node) {
  let { left, top } = node.getBoundingClientRect();
  for (let one = node; one; one = one.parentElement) {
    const { transform, translate } = getComputedStyle(one), [x, y] = (translate === "none" ? "0" : translate || "0").split(" ").map(parseFloat);
    if (transform !== "none") { const { m41, m42 } = new DOMMatrixReadOnly(transform); left -= m41; top -= m42; }
    left -= x || 0; top -= y || 0;
  }
  return [left, top];
}

// The headings there are, and where the pointer was last.
const all = new Set();
let pointer = null;
const point = (event) => { pointer = event.pointerType === "touch" ? null : event; feel(); }, away = () => { pointer = null; feel(); };
function feel() {
  const layer = pointer?.target.closest?.("[data-over]"); // something that lies over the page
  for (const one of all) one.feel(pointer && (!layer || layer.contains(one.node)) ? pointer : null);
}
addEventListener("pointermove", point, { passive: true });
document.documentElement.addEventListener("pointerleave", away);

// A canvas over the whole window for words on their way from one place to another.
let sky = null, inAir = 0;
function air() {
  if (!sky) {
    const host = h("div.air", { "aria-hidden": "true" });
    document.body.append(host);
    sky = openAir(host);
    addEventListener("resize", () => sky?.fit());
  }
  return sky;
}
export { air };

// Turns the letters of a heading into dust, exactly like the headings of doaor.com. The letters stay
// where they are, to be read aloud and found, and are not to be seen any more. `own` says that
// somebody else decides when it comes in, and how.
export class HeadingOfDust {
  constructor(node, { own = false, hear = () => {}, slow = 1 } = {}) {
    Object.assign(this, { node, own, told: hear, slow, word: null, stood: false, begun: false, look: "", landed: null, off: [], at: null });
    node.dust = this;
    if (!dustDraws()) { this.none = true; return; }
    node.dataset.dust = "";
    all.add(this);
    const size = new ResizeObserver(() => this.lay());
    size.observe(node);
    const fits = () => this.lay();
    addEventListener("resize", fits);
    this.off.push(() => size.disconnect(), () => removeEventListener("resize", fits));
    dustType().catch(() => {}).then(() => { this.ready = true; this.lay(); });
  }

  lay() {
    const { node } = this;
    if (this.none || this.gone || !this.ready || !node.isConnected || !node.offsetWidth || !node.textContent.trim()) return;
    const text = node.textContent, look = [text, node.offsetWidth, node.offsetHeight, devicePixelRatio, innerWidth, getComputedStyle(node).fontSize].join();
    if (this.word && look === this.look) return;
    delete node.dataset.dust; // so that its colours can be asked for
    const plan = measure(node);
    node.dataset.dust = "";
    if (!plan) return;
    const known = this.word, others = known && text !== this.text;
    if (others && this.begun && !quiet()) {
      // Its dust becomes the new word.
      Object.assign(this, { look, plan, text });
      const next = new Word(node, (news) => this.hear(news, next));
      next.lay(plan, roomFor(node, plan));
      known.hear = (news) => { if (news === "gone") known.drop(); };
      this.word = next;
      next.follow(known, null, [0, 0], field(plan.size));
      setTimeout(() => known.drop(), 3000);
      return;
    }
    Object.assign(this, { look, plan, text });
    if (!known) { const word = this.word = new Word(node, (news) => this.hear(news, word)); }
    this.word.lay(plan, roomFor(node, plan));
    if (known && this.begun) { this.here(); this.word.stand(); }
    this.begin();
  }
  begin() {
    if (this.none || this.own || this.begun || !this.word) return;
    this.begun = true;
    if (quiet()) this.word.stand(); else this.word.gather(field(this.plan.size), null, this.slow);
  }
  // It is there, without coming in.
  stand() { this.own = false; if (this.word && !this.begun) { this.begun = true; this.word.stand(); } }
  come() { if (this.gone) this.word?.show(true); this.own = this.gone = false; this.lay(); this.begin(); }

  // Another text, whose letters are made of the same dust.
  say(text) {
    if (this.node.textContent === text) return;
    this.node.textContent = text;
    this.lay();
  }

  // Out of the dust of another word, which stands with its corner at `from` on the screen. On its
  // way it is drawn on the air. `landed` runs once it is there.
  follow(other, from, landed) {
    if (this.none || !this.word) { landed?.(); return; }
    air();
    this.own = false; this.begun = true; this.landed = landed;
    this.word.show(false);
    inAir += 1;
    const at = placeOf(this.node);
    this.word.follow(other, at, [from[0] - at[0], from[1] - at[1]], [innerWidth, innerHeight]);
  }
  // Moves on the air to where the heading is by now.
  turn(wait = 3) {
    if (wait) { requestAnimationFrame(() => this.turn(wait - 1)); return; }
    if (!this.landed) return;
    this.here();
    this.word?.ask("home");
  }
  here() { const { landed } = this; if (!landed) return; this.landed = null; inAir -= 1; this.word?.show(true); landed(); }

  hear(news, word) {
    if (word !== this.word) return;
    if (news === "stands") this.stood = true;
    if (news === "lost") { this.none = true; delete this.node.dataset.dust; this.word?.drop(); this.word = null; this.here(); }
    if (news === "near") this.turn();
    this.told(news);
  }

  // Dust makes way for the pointer, and comes back once it has gone.
  feel(where) {
    if (!this.word || !this.begun || quiet()) return;
    let at = null;
    if (where) {
      const box = this.node.getBoundingClientRect(), scale = box.width / this.node.offsetWidth || 1, reach = 58 * scaleOf(this.plan.size), { left, top, width, height } = this.plan;
      const x = (where.clientX - box.left) / scale, y = (where.clientY - box.top) / scale;
      if (x > left - reach && x < left + width + reach && y > top - reach && y < top + height + reach) at = [x, y];
    }
    if (at || this.at) this.word.ask("point", at);
    this.at = at;
  }

  // It scatters. The letters themselves are gone with it, until it is told to `come` again.
  go() {
    if (!this.word || !this.begun) return;
    if (quiet()) this.word.show(false); else this.word.scatter(field(this.plan.size));
    Object.assign(this, { begun: false, own: true, stood: false, gone: true });
  }

  end() {
    this.off.forEach((off) => off());
    this.off = [];
    this.landed = null;
    this.word?.drop();
    this.word = null;
    all.delete(this);
  }
}

// The dust of one heading becomes another one, somewhere else on the screen. The first one can be
// used again later, and then waits to be told how it comes in.
export function pass(from, to) {
  const a = from.dust, b = to.dust, other = a?.word, stood = other && a.begun;
  if (a) Object.assign(a, { word: null, begun: false, own: true, look: "", stood: false });
  if (!stood || b.none || quiet()) { other?.drop(); b.come(); return; }
  const at = placeOf(from);
  other.hear = (news) => { if (news === "gone") other.drop(); };
  setTimeout(() => other.drop(), 3400);
  const land = (tries = 0) => {
    if (b.begun) return;
    if (b.word) b.follow(other, at, () => {}); else if (tries < 40) requestAnimationFrame(() => land(tries + 1)); else { other.scatter([innerWidth, innerHeight]); b.come(); }
  };
  b.lay();
  land();
}

// dustText("h1", "Projects")
export function dustText(tag, text, { own, hear, slow, ...props } = {}) {
  const node = h(`${tag}.in-dust`, props, text);
  new HeadingOfDust(node, { own, hear, slow });
  return node;
}
