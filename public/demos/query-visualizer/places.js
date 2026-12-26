// Lists of places to go to: databases, tables, and the queries of before.
import { h } from "../shared/js/dom.js";
import { enterAll } from "../shared/js/motion.js";
import { scrolls } from "../shared/js/parts.js";
import { shades } from "./words.js";

const many = (count, word) => `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`;
export { many };

// Large names under each other. items: [{ name, about, run }]
export function names(items, { empty }) {
  const list = h("div.names.scrolls", { role: "list" }, items.length ? items.map((one) => h("button", { type: "button", role: "listitem", onClick: (event) => one.run(event.currentTarget.querySelector("strong")) }, h("strong", null, one.name), h("span", null, one.about))) : h("p.nothing", null, empty));
  const node = h("div.view", null, list);
  scrolls(list, { host: node });
  walks(list);
  return { node, come: () => enterAll(list.children, { y: 20, step: 40 }) };
}
// The queries of before, the last one first.
export function past(items, { onPick, onRun, onClear }) {
  const list = h("div.past.scrolls", { role: "list" }, items.length ? items.map((one) => h("button", { type: "button", role: "listitem", data: { bad: !one.ok }, onClick: () => onPick(one), onDblclick: () => onRun(one) },
    h("code", null, shades(one.query.length > 400 ? `${one.query.slice(0, 400)}…` : one.query).map((part) => (part.kind === "keyword" || part.kind === "given" ? h(`b.${part.kind}`, null, part.text) : part.text))), h("span", null, one.said))) : h("p.nothing", null, "Nothing has been asked yet. Every query you run is kept here until you leave."));
  const node = h("div.view", null, list);
  scrolls(list, { host: node });
  walks(list);
  return { node, clear: items.length ? onClear : null, come: () => enterAll([...list.children].slice(0, 30), { y: 18, step: 34 }) };
}
function walks(list) {
  list.addEventListener("keydown", (event) => {
    const all = [...list.querySelectorAll("button")], at = all.indexOf(document.activeElement), to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (to == null || !all[to]) return;
    event.preventDefault(); all[to].focus();
  });
}
