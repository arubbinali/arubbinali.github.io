// The time, large enough to leave it on the screen. Hours and minutes are dust, and each minute
// becomes the next one.
import { h, later } from "../shared/js/dom.js";
import { dustText } from "../shared/js/dust/heading.js";
import { choice, rolls } from "../shared/js/parts.js";
import { boxOf } from "./place.js";
import { rests } from "./rest.js";

const two = (n) => String(n).padStart(2, "0");
export function clock(tool) {
  let twelve = tool.chosen.clock === "12", off = null, open = true;
  const big = dustText("p", "", { own: true, class: "time-dust", "aria-hidden": "true" }), seconds = rolls("", { class: "clock-seconds", "aria-hidden": "true" }), half = h("span.clock-half", { "aria-hidden": "true" });
  const date = h("p.clock-date"), whole = h("time.heard", { role: "timer" });
  const ways = choice([["24", "24 hours"], ["12", "12 hours"]], twelve ? "12" : "24", (id) => { twelve = id === "12"; tool.keep("clock", id); tick(); }, { "aria-label": "How the hours are counted" });
  const place = h("div.time-place"), node = h("div.tool-body.time.is-clock", null, h("div.time-left", null, whole, h("div.clock-line", null, big, h("div.clock-side", null, half, seconds)), date, h("div.time-ways", null, ways)), place);
  function tick() {
    if (!open) return;
    const now = new Date(), hours = now.getHours(), text = `${twelve ? hours % 12 || 12 : two(hours)}:${two(now.getMinutes())}`;
    if (big.textContent !== text) { if (big.textContent) big.dust.say(text); else { big.textContent = text; big.dust.come(); } whole.textContent = `${text}${twelve ? (hours < 12 ? " AM" : " PM") : ""}`; }
    seconds.set(two(now.getSeconds()));
    half.textContent = twelve ? (hours < 12 ? "AM" : "PM") : "";
    const day = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(",", "");
    if (date.textContent !== day) date.textContent = day;
    off?.();
    off = later(1000 - now.getMilliseconds() + 4, tick);
  }
  const rest = rests(tool);
  return {
    name: "time", node, head: rest.button, calm: [[node.firstChild, 0.75]],
    parts: () => [seconds, half, date, ways],
    figure() { const box = boxOf(place); return { figure: "clock", cx: box.left + box.width / 2, cy: box.top + box.height / 2, r: Math.min(box.width, box.height) / 2, data: { off: new Date().getTimezoneOffset() * 60 }, air: 1 }; },
    come: tick, go() { open = false; off?.(); rest.end(); }, escape: rest.escape,
  };
}
