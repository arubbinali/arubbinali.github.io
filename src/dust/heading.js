import { afterIntro, introPlays } from "../intro/playing";
import { measure, scaleOf } from "./grains";
import { Word, dustDraws } from "./letters";
import { dustType } from "./type";

const LAYERS = ".veil, .site-terminal, .lock-gate, .tm-finder, .viewer, .primary-menu[data-open], .site-search[data-open]"; // what can lie over a heading
const quiet = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const flies = () => dustDraws() && !quiet();

// From how far the dust comes, and how much room that needs beside the letters. In the terminal it
// is a little more than its window, so it is less for smaller type.
const field = (size) => [420 + 2.8 * size, 70 + 0.87 * size];
function roomFor(node, { size, left, top, width, height }) {
  const box = node.getBoundingClientRect(), page = document.documentElement, ratio = window.devicePixelRatio || 1, [wide, high] = field(size), [x, y] = [wide * 0.36, high * 0.62 + 12];
  const down = box.top + window.scrollY, sharp = (at) => Math.round(at * ratio) / ratio; // on the points of the screen
  const from = Math.max(0, box.left + left - x), to = Math.min(page.clientWidth, box.left + left + width + x), over = Math.max(0, down + top - y);
  return { left: sharp(from) - box.left, top: sharp(over) - down, width: Math.max(1, to - from), height: height + down + top - over + y };
}

// Where a heading is on the screen once everything around it has come to rest.
function placeOf(node) {
  let { left, top } = node.getBoundingClientRect();
  for (let one = node; one; one = one.parentElement) {
    const { transform, translate } = window.getComputedStyle(one), [x, y] = (translate === "none" ? "0" : translate || "0").split(" ").map(parseFloat);
    if (transform !== "none") { const { m41, m42 } = new DOMMatrixReadOnly(transform); left -= m41; top -= m42; }
    left -= x || 0; top -= y || 0;
  }
  return [left, top];
}

// The headings on the page, the ones the pointer may be at, and where it was last.
const all = new Set();
let pointer = null;
const point = (event) => { pointer = event.pointerType === "touch" ? null : event; feel(); }, away = () => { pointer = null; feel(); };
function feel() {
  const layer = pointer?.target.closest?.(LAYERS);
  for (const one of all) one.feel(pointer && (!layer || layer.contains(one.node)) ? pointer : null);
}
function listen(on) {
  const act = on ? "addEventListener" : "removeEventListener";
  window[act]("pointermove", point, { passive: true });
  window[act]("scroll", feel, { passive: true });
  document.documentElement[act]("pointerleave", away);
}

// The heading the dust of the intro turns into: the first one on the screen, on a locked page that of
// the lock.
export function landing() {
  const seen = [...all].filter((one) => { const { top, bottom } = one.node.getBoundingClientRect(); return one.word && top > 0 && bottom < window.innerHeight; });
  return seen.find((one) => one.node.closest(".lock-gate")) || (document.querySelector(".lock-gate") ? null : seen.find((one) => one.node.tagName === "H1") || seen[0]) || null;
}

export const headingOf = (node) => [...all].find((one) => one.node === node);

// Turns the letters of a heading into dust, exactly like the word at the top of the terminal. The
// letters stay where they are, to be read aloud, found and copied, and are not to be seen any more.
// It gathers when it comes into view. `own` says that somebody else decides when, and how.
export class HeadingOfDust {
  constructor(node, { own = false, hear = () => {} } = {}) {
    Object.assign(this, { node, own, told: hear, word: null, stood: false, near: own, seen: false, ready: false, at: null, small: 1, look: "", off: [], landed: null });
    if (!dustDraws()) { this.none = true; return; }
    node.dataset.dust = "";
    if (!all.size) listen(true);
    all.add(this);
    const fits = () => { if (this.near) this.lay(); }, size = new ResizeObserver(fits);
    size.observe(node);
    window.addEventListener("resize", fits);
    this.off.push(() => size.disconnect(), () => window.removeEventListener("resize", fits));
    const type = dustType().catch(() => {});
    // The word doaor needs no font. For all others that has to be there, or their letters would be
    // others a moment later.
    if (own) { this.ready = true; this.lay(); return; }
    type.then(() => { this.ready = true; if (this.near) this.lay(); });
    // It is made ready shortly before it is seen, and far away it needs no canvas.
    const watch = (margin, run) => { const eye = new IntersectionObserver((seen) => run(seen[seen.length - 1].isIntersecting), { rootMargin: margin }); eye.observe(node); this.off.push(() => eye.disconnect()); };
    watch("50% 0px 50% 0px", (is) => { this.near = is; if (is) this.lay(); });
    watch("200% 0px 200% 0px", (is) => { if (!is) this.leave(); });
    watch("0px 0px -6% 0px", (is) => { this.seen = is; this.begin(); });
    if (introPlays()) this.off.push(afterIntro(() => this.begin()));
  }

  lay() {
    if (this.none || !this.ready || !this.node.offsetWidth) return;
    const { node } = this, text = node.textContent, look = [text, node.offsetWidth, node.offsetHeight, window.devicePixelRatio, document.documentElement.clientWidth, window.getComputedStyle(node).fontSize].join();
    if (this.word && look === this.look) return;
    delete node.dataset.dust; // so that its colours can be asked for
    const plan = measure(node);
    node.dataset.dust = "";
    if (!plan) return;
    const known = this.word, others = known && text !== this.text;
    Object.assign(this, { look, plan, text });
    this.word ||= new Word(node, (news) => this.hear(news));
    this.word.lay(plan, roomFor(node, plan));
    if (known && this.begun) {
      this.here();
      if (others && !quiet()) this.word.gather(field(plan.size)); else this.word.stand();
    }
    this.begin();
  }

  begin() {
    if (this.none || this.own || this.begun || !this.word || !this.seen || introPlays()) return;
    this.begun = true;
    if (this.stood || quiet()) this.word.stand(); else this.word.gather(field(this.plan.size));
  }

  // From all over the screen, or out of the dust of another word. On its way it is drawn on the air.
  // When somebody scrolls meanwhile, it hurries and goes along with the heading. It may not go on in its
  // own canvas before it stands: that is small, and would cut off all the dust still on its way.
  // `landed` runs once it is there.
  fly(wide, high, landed) { this.onAir((at) => this.word.gather([wide, high], at), landed); }
  follow(other, from, wide, high, landed) { this.onAir((at) => this.word.follow(other, at, [from[0] - at[0], from[1] - at[1]], [wide, high]), landed); }
  onAir(go, landed) {
    const from = this.own ? 0 : window.scrollY;
    let along = 0;
    const lead = () => {
      if (!this.landed || !this.word) return;
      const { left, top } = this.node.getBoundingClientRect();
      this.word.ask("move", [left, top]);
      along = window.requestAnimationFrame(lead);
    };
    // A page that has just been left is still scrolled back to its top. Nobody scrolled then.
    const scrolled = () => { if (along || !this.landed || Math.abs(window.scrollY - from) < 4) return; this.word?.ask("hurry", 2.8); lead(); };
    this.begun = true; this.landed = landed;
    this.word.show(false);
    go(placeOf(this.node));
    window.addEventListener("scroll", scrolled, { passive: true });
    this.off.push(() => { window.removeEventListener("scroll", scrolled); window.cancelAnimationFrame(along); });
  }
  home() { this.word?.ask("land"); }
  // It is drawn in both places by now. A few pictures later the browser has both of them, and the
  // page turns from the one to the other in one go, so that there is nothing to be seen of it.
  turn(wait = 3) {
    if (wait) { window.requestAnimationFrame(() => this.turn(wait - 1)); return; }
    if (!this.landed) return;
    this.here();
    this.word?.ask("home");
  }
  here() { const { landed } = this; this.landed = null; this.word?.show(true); landed?.(); }

  hear(news) {
    if (news === "stands") this.stood = true;
    if (news === "lost") { this.none = true; delete this.node.dataset.dust; this.word?.drop(); this.word = null; }
    if (news === "near") this.turn();
    if (news === "lost") this.here();
    this.told(news);
  }

  // Drawn smaller, around its middle, without being made anew.
  shrink(to) { this.small = to; this.word?.shrink([this.node.offsetWidth / 2, this.node.offsetHeight / 2, to]); }

  // Dust makes way for the pointer, and comes back once it has gone.
  feel(where) {
    if (!this.word || !this.begun || quiet()) return;
    let at = null;
    if (where) {
      const box = this.node.getBoundingClientRect(), scale = (box.width / this.node.offsetWidth || 1) * this.small, reach = 58 * scaleOf(this.plan.size), { left, top, width, height } = this.plan;
      const x = (where.clientX - box.left - box.width / 2) / scale + this.node.offsetWidth / 2, y = (where.clientY - box.top - box.height / 2) / scale + this.node.offsetHeight / 2;
      if (x > left - reach && x < left + width + reach && y > top - reach && y < top + height + reach) at = [x, y];
    }
    if (at || this.at) this.word.ask("point", at);
    this.at = at;
  }

  // Too far away to be seen: when it comes near again, it stands there.
  leave() { if (!this.word) return; this.here(); this.word.drop(); this.word = null; this.begun = false; }

  end() {
    this.off.forEach((off) => off());
    this.here();
    this.word?.drop();
    this.word = null;
    if (all.delete(this) && !all.size) listen(false);
    delete this.node.dataset.dust;
  }
}
