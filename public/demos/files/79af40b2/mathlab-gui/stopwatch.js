// The stopwatch. Its times are those of the clicks themselves (watch.js).
import { h } from "../shared/js/dom.js";
import { eachFrame, enter, rearrange } from "../shared/js/motion.js";
import { scrolls } from "../shared/js/parts.js";
import { boxOf } from "./place.js";
import { rests } from "./rest.js";
import { exact, tellWatch, watch, watched } from "./time.js";

export function stopwatch(tool) {
  const main = h("span"), small = h("small"), digits = h("div.time-digits.is-watch", { role: "timer", "aria-label": "Stopwatch" }, main, small);
  const start = h("button.pill.is-still", { type: "button", onClick: (event) => tellWatch("toggle", event.timeStamp) });
  const lap = h("button.pill.is-still.is-soft", { type: "button", "data-tip": "L", onClick: (event) => tellWatch("lap", event.timeStamp) }, "Lap"), reset = h("button.pill.is-still.is-soft", { type: "button", "data-tip": "R", onClick: () => tellWatch("reset") }, "Reset");
  const list = h("div.laps", { role: "list", "aria-label": "Laps" }), hold = h("div.laps-hold", null, list);
  const place = h("div.time-place"), node = h("div.tool-body.time.is-watch", null, h("div.time-left", null, digits, h("div.pills", null, start, lap, reset), h("div.laps-frame", null, hold)), place);
  scrolls(hold);
  let loop = null, off = null, rows = [];
  function draw() { const [a, b] = exact(watch.long(performance.now())); if (main.textContent !== a) { main.textContent = a; digits.toggleAttribute("data-long", a.length > 5); } small.textContent = `.${b}`; }
  function state() {
    draw();
    start.textContent = watch.running ? "Stop" : watch.used ? "Go on" : "Start";
    lap.toggleAttribute("data-off", !watch.running); lap.inert = !watch.running;
    reset.toggleAttribute("data-off", !watch.used); reset.inert = !watch.used;
    loop?.(); loop = null;
    if (watch.running) loop = eachFrame(draw);
    laps();
    tool.give(page, figure());
  }
  function laps() {
    if (rows.length > watch.laps.length) { rows = []; list.replaceChildren(); }
    const [fast, slow] = watch.ends();
    while (rows.length < watch.laps.length) {
      const n = rows.length, { long, all } = watch.laps[n], row = h("div.lap", { role: "listitem" }, h("span", null, `Lap ${n + 1}`), h("b", null, exact(long).join(".")), h("em"), h("span", null, exact(all).join(".")));
      rows.push(row);
      rearrange(() => [...list.children], () => list.prepend(row), { long: 700 });
      enter(row, { y: -14, long: 700 });
    }
    rows.forEach((row, n) => { const text = n === fast ? "fastest" : n === slow ? "slowest" : "", word = row.children[2]; if (word.textContent !== text) { word.textContent = text; if (text) enter(word, { y: 0, x: -8, long: 600 }); } row.toggleAttribute("data-fast", n === fast); });
  }
  function figure() {
    const box = boxOf(place), long = watch.long(performance.now());
    return { figure: "stopwatch", cx: box.left + box.width / 2, cy: box.top + box.height / 2, r: Math.min(box.width, box.height) / 2.2, data: { from: watch.running ? Date.now() - long : null, time: long / 1000, laps: watch.laps.slice(-24).map((one) => one.all / 1000) } };
  }
  const rest = rests(tool);
  const page = {
    name: "time", node, head: rest.button, calm: [[node.firstChild, 0.75]], figure,
    parts() { state(); return [digits, start, lap, reset, hold]; },
    come() { off = watched.follow(state); }, go() { off?.(); loop?.(); rest.end(); }, focus: () => start.focus(), escape: rest.escape,
    key(event) {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const key = event.key.toLowerCase();
      if (event.key === " " && !event.target.closest?.("button")) { event.preventDefault(); tellWatch("toggle", event.timeStamp); }
      else if (key === "l" && watch.running) tellWatch("lap", event.timeStamp);
      else if (key === "r" && watch.used) tellWatch("reset");
    },
  };
  return page;
}
