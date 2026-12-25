// The link between the page and the scene. It knows how far the page is scrolled, starts
// the scene once the page itself is there, and tells everyone who asks about each frame.
import { CHAPTERS, LENGTH, ease, fronts } from "./timeline.js";
import { DUST, Pace, RUNGS, limitsHere, ratioFor, tryOut } from "./quality.js";
import { buildFirst } from "../idle.js";
import { jumpTo } from "../smoothScroll.js";

// While working on it: a running scene cannot take over new code, so the page starts over.
if (process.env.NODE_ENV !== "production" && module.hot) module.hot.decline();

const idle = (run) => (window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 600 }) : window.setTimeout(run, 120));
const code = () => import("./index.js");

// There is one scene, and it outlives the page a little: whoever opens another page often
// comes back soon, and then finds it as it was.
let making = null, farewell = 0;
async function make() {
  const [{ LivingScene }, limits] = await Promise.all([code(), limitsHere()]);
  const canvas = document.createElement("canvas"), { count } = RUNGS[limits.top];
  const scene = new LivingScene({ canvas, count: Math.max(count, DUST[limits.dust.top].count), big: count >= 200000, small: limits.phone });
  try { await scene.init(); } catch (error) { scene.dispose(); throw error; }
  return { scene, canvas, limits, found: null, interval: 0, moment: { time: 0, clock: 0, breath: 0 } };
}
function borrow() {
  window.clearTimeout(farewell);
  if (!making) { making = make(); making.catch(() => { making = null; }); }
  return making;
}
function letGo() { const was = making; making = null; was?.then(({ scene }) => scene.dispose(), () => {}); }
function giveBack() { window.clearTimeout(farewell); farewell = window.setTimeout(letGo, 120000); }

// How the page shows the scene, and how many screens of scrolling that takes:
//   live   it moves with the scroll and by itself
//   still  one still for each chapter, for whoever asked their device for less motion, and
//          for devices that are too slow for the real thing
//   flat   a picture, where there is no graphics card to draw with
export const SCREENS = { live: LENGTH + 1, still: CHAPTERS.length, flat: 1 };

// With stills, each chapter has the same share of the way.
const STOPS = CHAPTERS.map((chapter) => chapter.at), PARTS = STOPS.length - 1;
const placeAt = (part) => { const i = Math.min(PARTS - 1, Math.floor(part)); return STOPS[i] + (STOPS[i + 1] - STOPS[i]) * (part - i); };
const partAt = (p) => { let i = 0; while (i < PARTS - 1 && p > STOPS[i + 1]) i += 1; return i + (p - STOPS[i]) / (STOPS[i + 1] - STOPS[i]); };

export class Stage {
  constructor() {
    this.p = 0; // 0 … LENGTH
    this.kind = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "still" : "live";
    this.onKind = () => {};
    this.scene = null;
    this.behind = false; // the terminal is in front of it
    this.holding = false; // the visitor asked it to hold its breath
    this.breath = 0.5; // 0 out … 1 in
    this.watchers = new Set();
    this.pointer = { x: 0, y: 0 };
    this.top = null; // of the page, as far as it is scrolled
    this.way = 0;
    this.kept = null;
    this.stale = false; // a still has to be drawn again, because the words over it have moved
  }

  become(kind) { if (kind !== this.kind) { this.keep(400); this.kind = kind; this.way = 0; this.onKind(kind); } }

  // The page is about to get longer or shorter. The story stays where it is.
  keep(ms = 0) {
    const kept = { p: this.scrolled() };
    this.kept = kept;
    window.setTimeout(() => { if (this.kept === kept) this.kept = null; }, ms);
  }

  // Calls back once per frame. Returns how to stop.
  watch(fn) { this.watchers.add(fn); return () => this.watchers.delete(fn); }

  // How far the page can scroll, and how far it is. Asking the browser makes it finish its
  // layout there and then, so it is only asked when something changed.
  room() { return this.way || (this.way = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)); }

  scrolled() {
    if (this.top === null) this.top = window.scrollY;
    const share = this.kind === "flat" ? 0 : Math.min(1, Math.max(0, this.top / this.room()));
    return this.kind === "still" ? placeAt(share * PARTS) : share * LENGTH;
  }

  scrollTop(p) { return (this.kind === "still" ? partAt(p) / PARTS : p / LENGTH) * this.room(); }

  // Is the screen paper at this place, and is the edge of the paper passing there right now?
  // `away` is in pixels from the middle of the screen.
  groundAt(away) {
    const { shot, height } = this.scene, { paper, dark } = fronts(shot);
    const far = away * ((2 * Math.tan((shot.fov * Math.PI) / 360) * shot.distance) / height);
    const passing = (front) => Math.min(1, Math.max(0, 4 - (3 * Math.abs(far - front)) / (0.45 * Math.max(0, front) + 5)));
    return { onPaper: paper > far && dark < far, firm: Math.max(passing(paper), passing(dark)) };
  }

  // The words over the scene. Keeps data-tone on each part of the page in step with what is
  // behind it: "dark", or "paper" while the scene shows as a negative. And it asks the scene
  // for some quiet there. `look` says which elements have the words, if not the marked one,
  // and `solid` that they bring their own ground.
  tint(root, parts) {
    const marks = parts.map((part) => ({ look: part.mark, ...part, tone: "", at: null, spot: { x: 0, y: 0, w: 0, h: 0 }, here: 0, ground: 0 }));
    const places = () => marks.map(({ at }) => at && [at.x, at.y, at.w].map(Math.round)).join(";");
    let fresh = 0; // seconds until the words are looked for again, because they can move
    const measure = () => {
      const { width, height } = this.scene;
      for (const m of marks) m.at = null;
      for (const m of marks) {
        const seen = [...root.querySelectorAll(m.look)].filter((node) => window.getComputedStyle(node).visibility !== "hidden");
        const boxes = seen.map((node) => node.getBoundingClientRect()).filter((box) => box.width);
        if (!boxes.length) continue;
        const [left, top] = ["left", "top"].map((side) => Math.min(...boxes.map((box) => box[side])));
        const [right, bottom] = ["right", "bottom"].map((side) => Math.max(...boxes.map((box) => box[side])));
        const x = (left + right - width) / 2, y = (top + bottom - height) / 2, w = (right - left) / 2, h = (bottom - top) / 2;
        // Words close together turn at the same moment.
        const beside = marks.find(({ at }) => at && Math.abs(at.x - x) < at.w + w && Math.abs(at.y - y) < at.h + h + 40);
        // Most of these are higher than their words, to be easy to touch.
        m.at = { x, y, w, h: Math.min(h, Math.max(8, h - 12)), away: beside ? beside.at.away : Math.hypot(x, y) };
      }
    };
    const forget = () => { fresh = 0; };
    window.addEventListener("resize", forget);
    let left = 0, marked = false;
    const stop = this.watch((_, dt) => {
      const { scene } = this, shot = !this.behind && scene?.shot, flipping = shot && shot.flood > 0 && shot.window < 1;
      left = flipping ? 0.5 : left - dt;
      if ((left > 0) !== marked) { marked = left > 0; root.toggleAttribute("data-flipping", marked); }
      // At first the words are in the middle, with their own shade behind them.
      const calm = shot ? 0.62 * ease(0.8, 1.2, this.p) : 0;
      fresh -= dt;
      if (calm && fresh <= 0) {
        const was = places();
        measure();
        fresh = 0.5;
        if (was !== places()) this.stale = true;
      }
      // The quiet moves along with the words, and comes and goes as softly as they do.
      const soon = this.kind === "still" ? 1 : 1 - Math.exp(-dt * 9);
      marks.forEach((m, i) => {
        const { at, spot } = m, ground = flipping && at ? this.groundAt(at.away) : null, tone = ground?.onPaper ? "paper" : "dark";
        const firm = ground ? ground.firm : 0;
        if (at) for (const side in spot) spot[side] += (at[side] - spot[side]) * (m.here < 0.05 ? 1 : soon);
        m.here += ((at ? 1 : 0) - m.here) * soon;
        m.ground += ((ground?.onPaper ? 1 : 0) - m.ground) * (1 - Math.exp(-dt * 14));
        if (scene?.ready) scene.keepQuiet(i, spot, (m.ground * 5 - 2.5) * firm, m.solid ? 0 : m.here * Math.max(calm, 0.85 * firm));
        if (tone === m.tone) return;
        const node = root.querySelector(m.mark);
        if (node) { node.dataset.tone = tone; m.tone = tone; }
      });
    });
    return () => { stop(); window.removeEventListener("resize", forget); };
  }

  mount(host) {
    let gone = false, frame = 0, last = 0, resized = false, starts = 0;
    let interval = 1000 / 60, quick = Infinity, phone = false, pace = null, dustPace = null, touched = 0;
    let moving = null, finest = null; // the rungs for a scene that moves, and for a still
    let dust = null, early = true; // the rung for the dust, and whether that is all there is right now
    if (process.env.NODE_ENV !== "production") window.doaorStage = this; // for measuring

    const fit = () => {
      const { clientWidth: w, clientHeight: h } = host, { scene, level } = this;
      resized = false;
      if (!scene?.ready || !w || !h) return;
      // What is traced keeps its size, however sharp the dust is.
      const ratio = ratioFor(level, w, h), sharp = early ? Math.max(ratio, ratioFor(dust, w, h)) : ratio;
      scene.resize(w, h, sharp, (level.trace * ratio) / sharp);
      if (pace) pace.size = dustPace.size = [w, h];
    };
    const use = (level) => { this.level = level; host.dataset.level = level.name; this.scene.setCount(level.count, dust.count); fit(); };
    const tell = (dt) => { for (const fn of this.watchers) fn(this, dt); };
    // Screens faster than about 90 Hz are not filled, unless there is time to spare. On a
    // phone that would only make it warm.
    const spacing = () => (interval > 9.5 || (quick < interval * 0.55 && !phone) ? 0 : 9.5);
    // The time there is for one picture: a whole number of the screen's own steps.
    const goal = () => interval * Math.max(1, Math.ceil(spacing() / interval - 0.01));

    const resting = (now) => phone && now - touched > 40000; // half as many pictures keep a phone cool
    let drawn = 0;
    const live = (now, gap, dt) => {
      const { scene } = this;
      const watching = early ? dustPace : pace, next = resting(now) ? null : watching.frame(gap, goal());
      if (next && early) dust = next;
      if (next) use(early ? this.level : next);
      scene.goal = this.scrolled();
      scene.pointer.x = this.pointer.x;
      scene.pointer.y = this.pointer.y;
      scene.breathing = !this.holding;
      scene.update(dt);
      if (scene.early !== early) { early = scene.early; (early ? dustPace : pace).count(12); fit(); }
      this.p = scene.camera.value;
      this.breath = scene.breath;
      tell(dt);
      drawn += 1;
      const { p } = this, { rung } = watching;
      if (drawn % 15 || !scene.canTime) scene.draw();
      else scene.timed().then((ms) => { if (watching.rung === rung && ms > 0 && scene.early === early) watching.took(ms, p); });
    };

    // Stills change with a soft fade. Whoever lets them breathe gets the idle motion too.
    let shown = null, fading = 0;
    const still = (now, dt) => {
      const { scene } = this, { guest, stars } = scene, level = this.holding ? finest : moving;
      if (level !== this.level) { use(level); resized = true; }
      const want = { p: STOPS[Math.round(partAt(this.scrolled()))], visit: guest.id, point: stars.pointed };
      const other = shown && (want.p !== shown.p || want.visit !== shown.visit);
      if (other && !fading) { fading = now + 340; host.dataset.fading = ""; }
      const turn = !shown || (other && now >= fading), again = !other && (want.point !== shown?.point || this.stale);
      if (turn || resized || (again && this.holding)) {
        if (turn && (want.p < 1) !== early) { early = want.p < 1; resized = true; }
        if (turn) { shown = want; fading = 0; delete host.dataset.fading; }
        shown.point = want.point;
        if (resized) fit();
        scene.pose({ ...shown, time: scene.time, clock: scene.clock, breath: scene.breathTime });
        this.p = shown.p;
        tell(dt);
        scene.draw();
        this.stale = false;
      } else if (!this.holding && !other) {
        scene.goal = shown.p;
        scene.breathing = true;
        scene.update(dt);
        this.breath = scene.breath;
        tell(dt);
        scene.draw();
      } else tell(dt);
    };

    // The time between two steps of this screen. While the page is busy it looks longer than
    // it is, so it keeps being measured, and only ever gets shorter.
    let before = 0, gaps = [], heard = null;
    const listening = new Promise((done) => { heard = done; });
    const listen = (now) => {
      if (before) gaps.push(now - before);
      before = now;
      if (gaps.length < 30) return;
      const step = Math.min(34, Math.max(4, gaps.sort((a, b) => a - b)[4]));
      interval = heard ? step : Math.min(interval, step);
      heard?.();
      heard = null;
      gaps = [];
    };

    const loop = (now) => {
      frame = window.requestAnimationFrame(loop);
      listen(now);
      const gap = now - last;
      if (gap < (resting(now) ? 28 : spacing())) return;
      last = now;
      const dt = Math.min(0.2, gap / 1000 || 0);
      if (!this.scene?.ready || document.hidden) {
        if (this.kind !== "still" || !this.scene) this.p = this.scrolled();
        tell(dt);
      } else if (this.kind === "still") still(now, dt);
      else { if (resized) fit(); live(now, gap, dt); }
    };

    const clear = () => {
      this.scene = shown = null;
      fading = 0;
      for (const mark of ["ready", "level", "fading", "failed"]) delete host.dataset[mark];
      host.replaceChildren();
    };
    let one = null;
    // A graphics driver can start over, after sleep for example. Then so does the scene.
    const startOver = () => {
      clear();
      letGo();
      starts += 1;
      if (starts < 3) start(); else fail(new Error("The graphics card keeps going away"));
    };
    const start = async () => {
      if (gone) return;
      let lost = false;
      try {
        one = await borrow();
        // A browser in the background takes its time with this, and it can also be found out later.
        if (one.interval) interval = one.interval; else await Promise.race([listening, new Promise((done) => { window.setTimeout(done, 700); })]);
        if (gone) return;
        const { scene, canvas, limits } = one;
        scene.renderer.onDeviceLost = () => { lost = true; if (!gone && this.scene === scene) startOver(); };
        phone = limits.phone;
        host.replaceChildren(canvas);
        if (!one.found) {
          one.found = await tryOut(scene, limits, goal(), (level, grains) => {
            const { clientWidth: w, clientHeight: h } = host;
            scene.setCount(level.count, grains?.count);
            scene.resize(w || 1, h || 1, ratioFor(grains || level, w || 1, h || 1), level.trace);
          });
          if (gone) return;
          if (lost) { startOver(); return; }
        }
        const { found } = one;
        if (found.ms > 600) throw new Error(`One picture takes ${Math.round(found.ms)} ms`);
        if (found.ms > 45) this.become("still");
        quick = found.ms;
        pace = this.pace = new Pace(found.rung, found.top);
        dustPace = this.dustPace = new Pace(found.dust, found.dustTop, true);
        dust = DUST[this.kind === "still" ? found.dustTop : found.dust];
        moving = RUNGS[found.rung];
        finest = RUNGS[limits.top];
        this.scene = scene;
        early = this.kind === "still" || this.scrolled() < 1;
        use(this.kind === "still" ? finest : moving);
        scene.pose(this.kind === "still" ? {} : { p: this.scrolled(), ...one.moment });
        touched = performance.now();
        host.dataset.ready = "";
      } catch (error) { if (gone) return; if (lost) startOver(); else fail(error); }
    };
    const fail = (error) => {
      clear();
      letGo();
      host.dataset.failed = "";
      this.become("flat");
      if (process.env.NODE_ENV !== "production") console.warn("The scene could not start:", error);
    };
    const leave = () => {
      const { scene } = this;
      if (scene) {
        one.moment = { time: scene.time, clock: scene.clock, breath: scene.breathTime };
        one.found.rung = pace.rung;
        one.found.dust = dustPace.rung;
        one.interval = interval;
        scene.visit(null);
        scene.stars.point(null);
        scene.renderer.onDeviceLost = letGo;
      }
      clear();
      giveBack();
    };

    const move = (event) => {
      touched = performance.now();
      if (event.pointerType === "touch") return;
      this.pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = 1 - (event.clientY / window.innerHeight) * 2;
    };
    const touch = () => { touched = performance.now(); };
    const scroll = () => { touch(); this.top = window.scrollY; };
    const size = new ResizeObserver(() => {
      resized = true;
      this.way = 0;
      this.top = null;
      if (this.kept) jumpTo(this.scrollTop(this.kept.p));
    });
    size.observe(host);
    size.observe(document.documentElement);
    const keep = () => this.keep(); // comes just before the page has its new size
    window.addEventListener("resize", keep);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pointerdown", touch, { passive: true });
    frame = window.requestAnimationFrame(loop);
    code().catch(() => {}); // on its way while the page settles
    if (making) start(); else buildFirst(new Promise((done) => { idle(() => start().then(done)); }));

    return () => {
      gone = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", keep);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pointerdown", touch);
      size.disconnect();
      leave();
    };
  }
}
