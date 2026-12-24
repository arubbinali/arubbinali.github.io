// The link between the page and the scene. It knows how far the page is scrolled, starts
// the scene once the page itself is there, and tells everyone who asks about each frame.
import { LENGTH, fronts } from "./timeline.js";
import { pickLevel } from "./quality.js";

const idle = (run) => (window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 600 }) : window.setTimeout(run, 120));

export class Stage {
  constructor() {
    this.p = 0; // 0 … LENGTH
    this.scene = null;
    this.paused = false; // the terminal is in front
    this.holding = false; // the visitor asked it to hold its breath
    this.breath = 0.5; // 0 out … 1 in
    this.watchers = new Set();
    this.pointer = { x: 0, y: 0 };
  }

  // Calls back once per frame. Returns how to stop.
  watch(fn) { this.watchers.add(fn); return () => this.watchers.delete(fn); }

  room() { return Math.max(1, document.documentElement.scrollHeight - window.innerHeight); }

  scrolled() { return Math.min(LENGTH, Math.max(0, (window.scrollY / this.room()) * LENGTH)); }

  scrollTop(p) { return (p / LENGTH) * this.room(); }

  // Is the screen paper at this place? (Pixels from the middle of the screen.)
  onPaper(x, y) {
    const shot = this.scene?.shot;
    if (!shot || !shot.flood) return false;
    const far = Math.hypot(x, y) * ((2 * Math.tan((shot.fov * Math.PI) / 360) * shot.distance) / window.innerHeight);
    const { paper, dark } = fronts(shot);
    return paper > far && dark < far;
  }

  // Keeps data-tone on each part of the page in step with what is behind it: "dark", or
  // "paper" while the scene shows as a negative. A part is a selector, or a pair of the
  // element to mark and the element to look behind.
  tint(root, parts) {
    const marks = parts.map((part) => ({ mark: [].concat(part)[0], look: [].concat(part).pop(), tone: "", at: null }));
    const forget = () => { for (const m of marks) m.at = null; };
    window.addEventListener("resize", forget);
    const stop = this.watch(() => {
      const flipping = !this.paused && this.scene?.shot?.flood > 0;
      for (const m of marks) {
        let tone = "dark";
        if (flipping) {
          if (!m.at) {
            const box = root.querySelector(m.look)?.getBoundingClientRect();
            if (box) m.at = [box.left + box.width / 2 - window.innerWidth / 2, box.top + box.height / 2 - window.innerHeight / 2];
          }
          if (m.at && this.onPaper(...m.at)) tone = "paper";
        } else m.at = null;
        if (tone === m.tone) continue;
        const node = root.querySelector(m.mark);
        if (node) { node.dataset.tone = tone; m.tone = tone; }
      }
    });
    return () => { stop(); window.removeEventListener("resize", forget); };
  }

  mount(host) {
    let gone = false, frame = 0, last = 0;
    const canvas = document.createElement("canvas");
    host.append(canvas);

    const fit = () => {
      if (!this.scene?.ready) return;
      const { clientWidth: w, clientHeight: h } = host;
      if (w && h) this.scene.resize(w, h, Math.min(window.devicePixelRatio || 1, this.level.ratio));
    };
    const loop = (now) => {
      frame = window.requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      const goal = this.scrolled(), scene = this.scene;
      if (scene?.ready && !this.paused && !document.hidden) {
        scene.goal = goal;
        scene.pointer.x = this.pointer.x;
        scene.pointer.y = this.pointer.y;
        scene.breathing = !this.holding;
        scene.update(dt);
        this.p = scene.camera.value;
        this.breath = scene.breath;
        for (const fn of this.watchers) fn(this, dt);
        scene.draw();
      } else {
        this.p = goal;
        for (const fn of this.watchers) fn(this, dt);
      }
    };
    const move = (event) => {
      if (event.pointerType === "touch") return;
      this.pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = 1 - (event.clientY / window.innerHeight) * 2;
    };

    const start = async () => {
      try {
        const { LivingScene } = await import("./index.js");
        if (gone) return;
        this.level = await pickLevel();
        const scene = new LivingScene({ canvas, count: this.level.count, traceScale: this.level.trace, scale: 1 });
        await scene.init();
        if (gone) { scene.dispose(); return; }
        scene.setCount(this.level.count);
        this.scene = scene;
        fit();
        for (const f of [scene.camera, scene.fast, scene.slow]) f.jump(this.scrolled());
        host.dataset.ready = "";
      } catch (error) {
        host.dataset.failed = "";
        if (process.env.NODE_ENV !== "production") console.error("The scene could not start", error);
      }
    };

    const size = new ResizeObserver(fit);
    size.observe(host);
    window.addEventListener("pointermove", move, { passive: true });
    frame = window.requestAnimationFrame(loop);
    idle(start);

    return () => {
      gone = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      size.disconnect();
      this.scene?.dispose();
      this.scene = null;
      delete host.dataset.ready;
      canvas.remove();
    };
  }
}
