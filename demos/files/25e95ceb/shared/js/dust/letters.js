import { Press } from "./press.js";

// The page's side of all words made of dust (press.js). One worker draws them, and only while they move.
const words = new Set(), ids = new Map();
let next = 0, line = null, air = null, plain = false, lost = 0;

export const dustDraws = () => Boolean(window.WebGL2RenderingContext) && lost < 4;
const works = () => !plain && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && "transferControlToOffscreen" in HTMLCanvasElement.prototype;

function hear(what, id) { if (what === "lost") again(); else ids.get(id)?.hear(what); }

function reach() {
  if (line) return line;
  if (works()) {
    try {
      const worker = new Worker(new URL("./letters.worker.js", import.meta.url), { type: "module" });
      let drawn = false;
      const broken = () => { if (!drawn) plain = true; again(); };
      worker.onmessage = ({ data }) => { if (data[0] === "lost") broken(); else { drawn = true; hear(...data); } };
      worker.onerror = broken;
      line = { ask: (message, give) => worker.postMessage(message, give), end: () => worker.terminate(), hands: (canvas) => canvas.transferControlToOffscreen() };
      return line;
    } catch { plain = true; }
  }
  const press = new Press((...news) => window.setTimeout(hear, 0, ...news));
  line = { ask: (message) => press.take(message), end: () => press.end(), hands: (canvas) => canvas };
  return line;
}

// A browser can lose what it draws with, after sleep for example, and some can hand a canvas to a
// worker but not draw on it there. Then everything is begun again, and after a few times left alone.
function again() {
  line?.end();
  line = null;
  lost += 1;
  const all = [...words];
  if (!dustDraws()) { all.forEach((word) => word.hear("lost")); return; }
  air?.open();
  all.forEach((word) => word.begin());
}

const give = (canvas) => { const hand = line.hands(canvas); return [hand, hand === canvas ? undefined : [hand]]; };
const sharp = (width, height) => Math.min(3, window.devicePixelRatio || 1, Math.sqrt(9e6 / Math.max(1, width * height)));

// A canvas as large as the screen in `host`, for words that come from far away.
export function openAir(host) {
  const room = () => ({ width: window.innerWidth, height: window.innerHeight, ratio: sharp(window.innerWidth, window.innerHeight) });
  const mine = {
    open() { reach(); const canvas = document.createElement("canvas"), [hand, list] = give(canvas); host.replaceChildren(canvas); line.ask(["air", 0, hand, room()], list); },
    fit() { if (air === mine) line?.ask(["room", 0, room()]); },
    end() { if (air !== mine) return; air = null; line?.ask(["clear"]); host.replaceChildren(); },
  };
  air?.end();
  air = mine;
  mine.open();
  return mine;
}

export class Word {
  // `host` is what its own canvas lies in, if it is to have one. `hear` is told how far it is.
  constructor(host, hear) { this.id = next += 1; this.host = host; this.hear = hear; this.last = null; ids.set(this.id, this); words.add(this); }

  // `plan` is what grains.js measured, `room` where the canvas lies around the host.
  lay(plan, room) {
    this.plan = plan; this.room = room && { ...room, ratio: sharp(room.width, room.height) };
    if (!this.laid) { this.laid = true; this.begin(); return; }
    this.fit();
    reach().ask(["lay", this.id, plan, this.room]);
  }
  begin() {
    if (!this.plan) return;
    reach();
    let hand = null, list;
    this.canvas?.remove();
    if (this.host) {
      this.canvas = document.createElement("canvas");
      this.canvas.setAttribute("aria-hidden", "true");
      this.fit();
      this.host.append(this.canvas);
      [hand, list] = give(this.canvas);
    }
    line.ask(["word", this.id, hand, this.plan, this.room || null], list);
    if (this.small) this.shrink(this.small);
    if (this.last) line.ask(this.last);
  }
  // Other letters in the host have pushed the canvas out of it: it goes back to its place.
  fit() { if (this.canvas && this.canvas.parentNode !== this.host) this.host.append(this.canvas); if (this.canvas) Object.assign(this.canvas.style, { left: `${this.room.left}px`, top: `${this.room.top}px`, width: `${this.room.width}px`, height: `${this.room.height}px`, opacity: this.faint ? 0.002 : "" }); }
  // While it is on the air, its own canvas is there but too faint to be seen.
  show(on) { this.faint = !on; if (this.canvas) this.canvas.style.opacity = on ? "" : 0.002; }

  ask(what, ...rest) { reach().ask([what, this.id, ...rest]); }
  // Once it stands, that is all there is to do again.
  stand(at) { this.last = ["stand", this.id, at]; this.ask("stand", at); }
  gather(field, at, slow) { this.last = ["gather", this.id, field, at, slow]; this.ask("gather", field, at, slow); }
  follow(other, at, apart, field) { this.last = ["stand", this.id]; other.last = null; this.ask("follow", other.id, at, apart, field); }
  scatter(field) { this.last = null; this.ask("scatter", field); }
  shrink(small) { this.small = small; this.ask("shrink", small); }
  drop() { if (this.laid) line?.ask(["drop", this.id]); this.canvas?.remove(); ids.delete(this.id); words.delete(this); }
}
