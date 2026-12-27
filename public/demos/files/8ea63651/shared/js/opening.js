// The way into an app: dust comes in from everywhere and stands as its name. Then it goes on and
// becomes the heading of the first screen, while that comes in around it. Any key or click goes on
// at once, and nobody has to wait for the end of it.
import { onSite, tell, there } from "./bridge.js";
import { h } from "./dom.js";
import { air } from "./dust/heading.js";
import { Word, dustDraws } from "./dust/letters.js";
import { DUST_TYPE, dustType } from "./dust/type.js";
import { quiet } from "./motion.js";

const HIGH = 0.76, HOLD = 1500;

function planOf(text) {
  const pen = document.createElement("canvas").getContext("2d");
  pen.font = `600 100px "${DUST_TYPE}"`;
  const wide = pen.measureText(text).width / 100;
  const size = Math.min((innerWidth * 0.66) / wide, innerHeight * 0.24, 66 + innerWidth * 0.052);
  return { size, left: 0, top: 0, width: size * wide, height: size * 1.219, words: [[text, 0, 0, 1]] };
}

// `heading` is a heading of dust (see heading.js, made with `own`) or a function that finds it.
// `leaving` runs as soon as the screen may come in, and not before `after` is done.
export async function opening(text, { heading, leaving, after }) {
  const cover = h("div.opening", { "aria-hidden": "true" });
  document.body.append(cover);
  let left = false, asked = false, held = onSite || Boolean(after), word = null, go = null, slow = null;
  const gone = new Promise((done) => { go = done; });
  const leave = () => { asked = true; if (left || held) return; left = true; go(); };
  // On a website Python has to come first, and the first time that takes a few seconds.
  if (held) {
    const words = onSite && h("p.opening-words");
    if (words) cover.append(words);
    slow = () => { if (held && words && !("on" in words.dataset)) { words.textContent = "Loading Python. The first time takes a few seconds."; words.dataset.on = ""; } };
    Promise.all([there, after]).then(() => { held = false; if (words) delete words.dataset.on; if (asked) leave(); }, () => {
      if (!words) { held = false; leave(); return; }
      cover.removeAttribute("aria-hidden"); cover.dataset.lost = "";
      words.replaceChildren("Python could not be loaded. Please check the connection.", h("button.pill", { type: "button", onClick: () => location.reload() }, "Try again"));
      words.dataset.on = "";
    });
  }
  const ways = ["pointerdown", "keydown", "wheel"];
  ways.forEach((way) => addEventListener(way, leave, { capture: true, passive: true }));
  let at = [0, 0];
  if (dustDraws() && !quiet()) {
    try {
      await dustType();
      const plan = planOf(text);
      at = [(innerWidth - plan.width) / 2, innerHeight * 0.485 - plan.height * (HIGH / 1.219) * 0.72];
      air();
      word = new Word(null, (news) => { if (news === "lost") leave(); });
      word.lay(plan, null);
      if (!left) word.gather([innerWidth, innerHeight], at, 0.78);
      const point = (event) => { if (!left) word.ask("point", [event.clientX - at[0], event.clientY - at[1]]); };
      addEventListener("pointermove", point, { passive: true });
      gone.then(() => removeEventListener("pointermove", point));
    } catch { word = null; }
  }
  const timer = setTimeout(leave, word ? HOLD : 0), waits = slow && setTimeout(slow, word ? HOLD : 300);
  await gone;
  clearTimeout(timer); clearTimeout(waits);
  ways.forEach((way) => removeEventListener(way, leave, { capture: true }));
  cover.dataset.out = "";
  setTimeout(() => cover.remove(), 900);
  tell("shell.mark", { name: "opened" });
  leaving?.();
  const target = typeof heading === "function" ? heading() : heading;
  if (!word) { target?.dust?.come(); return; }
  // The heading needs its letters laid out before the dust can fly there.
  const land = (tries = 0) => {
    if (target?.dust?.word) target.dust.follow(word, at, () => {});
    else if (target?.dust && tries < 30 && !target.dust.none) { requestAnimationFrame(() => land(tries + 1)); return; }
    else { word.scatter([innerWidth, innerHeight]); target?.dust?.come(); }
    setTimeout(() => word.drop(), 3400);
  };
  land();
}
