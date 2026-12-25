// The link between the page and the scene. It knows how far the page is scrolled, starts
// the scene once the page itself is there, and tells everyone who asks about each frame.
import { CHAPTERS, CLEAR, LENGTH, SPAN, ease, fronts } from "./timeline.js";
import { Pace, RUNGS, limitsHere, ratioFor, tryOut } from "./quality.js";
import { buildFirst } from "../idle.js";
import { jumpTo } from "../smoothScroll.js";
import { isLight, isTurning } from "../theme/theme.js";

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
  const scene = new LivingScene({ canvas, count, fine: count >= 300000, light: isLight() });
  try { await scene.init(); } catch (error) { scene.dispose(); throw error; }
  return { scene, canvas, limits, found: null, interval: 0, moment: { time: 0, breath: 0 } };
}
function borrow() {
  window.clearTimeout(farewell);
  if (!making) { making = make(); making.catch(() => { making = null; }); }
  return making;
}
function letGo() { const was = making; making = null; was?.then(({ scene }) => scene.dispose(), () => {}); }
function giveBack() { window.clearTimeout(farewell); farewell = window.setTimeout(letGo, 120000); }

// How the page shows the scene, and how many screens of scrolling lead to the directory:
//   live   it moves with the scroll and by itself
//   still  one still for each chapter, for whoever asked their device for less motion, and
//          for devices that are too slow for the real thing
//   flat   a picture, where there is no graphics card to draw with
export const SPANS = { live: SPAN, still: 1, flat: 1 };

export class Stage {
  constructor() {
    this.p = 0; // 0 … LENGTH
    this.kind = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "still" : "live";
    this.onKind = () => {};
    this.scene = null;
    this.behind = false; // the terminal is in front of it
    this.light = isLight(); // light mode: black on white
    this.holding = false; // the visitor asked it to hold its breath
    this.breath = 0.5; // 0 out … 1 in
    this.watchers = new Set();
    this.pointer = { x: 0, y: 0 };
    this.top = null; // of the page, as far as it is scrolled
    this.track = null; // the part of the page that leads to the directory
    this.way = 0; // and how long that is
    this.kept = null;
    this.stale = false; // a still has to be drawn again, because the words over it have moved
    this.retone = () => {};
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

  // How long the way is, and how far the page is on it. Asking the browser makes it finish its
  // layout there and then, so it is only asked when something changed.
  room() { return this.way || (this.way = Math.max(1, this.track?.offsetHeight || window.innerHeight)); }

  scrolled() {
    if (this.top === null) this.top = window.scrollY;
    return Math.min(1, Math.max(0, this.top / this.room())) * LENGTH;
  }

  scrollTop(p) { return (p / LENGTH) * this.room(); }

  // The page has just changed between light and dark, under the ink. Everything has to be right
  // in this very moment.
  setLight(light) {
    this.light = light;
    this.retone();
    const { scene } = this;
    if (!scene?.ready) return;
    scene.turnTo(light);
    scene.draw();
  }

  // To the beginning at once, without the way back being seen.
  restart() {
    this.top = null;
    jumpTo(0);
    if (this.scene?.ready) this.scene.pose({ p: 0, time: this.scene.time, breath: this.scene.breathTime });
  }

  // While the flash goes over the page: is the screen paper at this place, has something already
  // passed there, and is an edge passing right now? `away` is in pixels from the middle.
  groundAt(away) {
    const { shot, height } = this.scene, { paper, dark } = fronts(shot);
    const far = away * ((2 * Math.tan((shot.fov * Math.PI) / 360) * shot.distance) / height);
    const passing = (front) => Math.min(1, Math.max(0, 4 - (3 * Math.abs(far - front)) / (0.45 * Math.max(0, front) + 5)));
    const flash = paper > far && dark < far;
    return { onPaper: flash !== this.light, over: flash, firm: Math.max(passing(paper), passing(dark)) };
  }

  // The words over the scene. Keeps data-tone on each part of the page in step with what is
  // behind it: "dark", or "paper" while the scene shows as a negative. And it asks the scene
  // for some quiet there. `look` says which elements have the words, if not the marked one,
  // `solid` that they bring their own ground, and `own` that they need nothing from the scene.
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
    const turn = (m, tone) => {
      if (tone === m.tone) return;
      const node = root.querySelector(m.mark);
      if (node) { node.dataset.tone = tone; m.tone = tone; }
    };
    let left = 0, marked = false;
    const flash = () => { const shot = this.scene?.shot; return Boolean(shot && !this.behind && shot.flood > 0 && shot.window < 1); };
    this.retone = () => { const flipping = flash(); for (const m of marks) turn(m, (flipping && m.at ? this.groundAt(m.at.away).onPaper : this.light) ? "paper" : "dark"); };
    const stop = this.watch((_, dt) => {
      const { scene } = this, flipping = flash();
      left = flipping ? 0.5 : left - dt;
      if ((left > 0) !== marked) { marked = left > 0; root.toggleAttribute("data-flipping", marked); }
      // At first the words are in the middle, with their own shade behind them.
      const calm = scene?.shot ? 0.62 * ease(0.8, 1.2, this.p) * (this.p > CLEAR ? 0.6 : 1) : 0;
      fresh -= dt;
      if (calm && fresh <= 0) {
        const was = places();
        measure();
        fresh = 0.5;
        if (was !== places()) this.stale = true;
      }
      if (scene?.ready) scene.u.calm.value = calm;
      // The quiet moves along with the words, and comes and goes as softly as they do.
      let i = 0;
      const soon = this.kind === "still" ? 1 : 1 - Math.exp(-dt * 9);
      for (const m of marks) {
        const { at, spot } = m, ground = flipping && at ? this.groundAt(at.away) : null;
        const firm = ground ? ground.firm : 0;
        if (at) for (const side in spot) spot[side] += (at[side] - spot[side]) * (m.here < 0.05 ? 1 : soon);
        m.here += ((at ? 1 : 0) - m.here) * soon;
        m.ground += ((ground?.over ? 1 : 0) - m.ground) * (1 - Math.exp(-dt * 14));
        if (scene?.ready && !m.own) scene.keepQuiet(i++, spot, (m.ground * 5 - 2.5) * firm, m.solid ? 0 : m.here * Math.max(calm, 0.85 * firm));
        turn(m, (ground ? ground.onPaper : this.light) ? "paper" : "dark");
      }
    });
    return () => { stop(); this.retone = () => {}; window.removeEventListener("resize", forget); };
  }

  mount(host) {
    let gone = false, frame = 0, last = 0, resized = false, starts = 0;
    let interval = 1000 / 60, phone = false, pace = null, touched = 0;
    let moving = null, finest = null; // the rungs for a scene that moves, and for a still
    if (process.env.NODE_ENV !== "production") window.doaorStage = this; // for measuring

    const fit = () => {
      const { clientWidth: w, clientHeight: h } = host, { scene, level } = this;
      resized = false;
      if (!scene?.ready || !w || !h) return;
      scene.resize(w, h, ratioFor(level, w, h));
      if (pace) pace.size = [w, h];
    };
    const use = (level) => { this.level = level; host.dataset.level = level.name; this.scene.setCount(level.count); fit(); };
    const tell = (dt) => { for (const fn of this.watchers) fn(this, dt); };
    // Nobody has done anything for a while. Half as many pictures keep a phone cool.
    const resting = (now) => now - touched > (phone ? 40000 : 90000);
    const steps = (now) => (!pace ? 1 : resting(now) ? pace.even * (phone ? 2 : 1) : pace.steps);
    let drawn = 0;
    const live = (now, gap, dt) => {
      const { scene } = this, dusty = scene.dusty !== false;
      // Behind the directory there are only clouds, which every device can do.
      // And while ink runs over the page there is more to draw than the scene, for three seconds.
      if (scene.wet) pace.count(30);
      const next = resting(now) || !dusty || scene.wet ? null : pace.frame(gap, interval * pace.steps);
      if (next) use(next);
      scene.goal = this.scrolled();
      scene.pointer.x = this.pointer.x;
      scene.pointer.y = this.pointer.y;
      scene.breathing = !this.holding;
      scene.wet = isTurning();
      scene.update(dt);
      if ((scene.dusty !== false) !== dusty) pace.count(12);
      this.p = scene.camera.value;
      this.breath = scene.breath;
      tell(dt);
      drawn += 1;
      const { p } = this, { rung } = pace;
      if (drawn % 24 || !scene.canTime || !scene.dusty || scene.wet) scene.draw();
      else scene.timed().then((ms) => { if (pace.rung === rung && ms > 0) pace.took(ms, p); });
    };

    // Stills change with a soft fade. Whoever lets them breathe gets the idle motion too.
    let shown = null, fading = 0;
    const still = (now, dt) => {
      const { scene } = this, level = this.holding ? finest : moving;
      if (level !== this.level) { use(level); resized = true; }
      const want = { p: CHAPTERS[this.scrolled() > LENGTH / 2 ? 1 : 0].at };
      const other = shown && want.p !== shown.p;
      if (other && !fading) { fading = now + 340; host.dataset.fading = ""; }
      const turn = !shown || (other && now >= fading);
      if (turn || resized || (this.stale && this.holding && !other)) {
        if (turn) { shown = want; fading = 0; delete host.dataset.fading; }
        if (resized) fit();
        scene.pose({ ...shown, time: scene.time, breath: scene.breathTime });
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
      if (gap < interval * (steps(now) - 0.4)) return;
      last = now;
      const dt = Math.min(0.2, gap / 1000 || 0);
      if (!this.scene?.ready || document.hidden) {
        // Nothing to draw with yet, or at all: the page itself moves all the same.
        const goes = this.scrolled();
        this.p += (goes - this.p) * (this.kind === "still" ? 1 : 1 - Math.exp(-dt * 8));
        if (Math.abs(goes - this.p) < 0.001) this.p = goes;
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
          one.found = await tryOut(scene, limits, interval, (level) => {
            const { clientWidth: w, clientHeight: h } = host;
            scene.setCount(level.count);
            scene.resize(w || 1, h || 1, ratioFor(level, w || 1, h || 1));
          });
          if (gone) return;
          if (lost) { startOver(); return; }
        }
        const { found } = one;
        if (found.ms > 600) throw new Error(`One picture takes ${Math.round(found.ms)} ms`);
        if (found.ms > 45) this.become("still");
        pace = this.pace = new Pace(found);
        moving = RUNGS[found.rung];
        finest = RUNGS[limits.top];
        this.scene = scene;
        use(this.kind === "still" ? finest : moving);
        scene.turnTo(this.light);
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
        one.moment = { time: scene.time, breath: scene.breathTime };
        Object.assign(one.found, { rung: pace.rung, steps: pace.steps });
        one.interval = interval;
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
    if (this.track) size.observe(this.track);
    const keep = () => { if (this.scrolled() < LENGTH) this.keep(); }; // comes just before the page has its new size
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
