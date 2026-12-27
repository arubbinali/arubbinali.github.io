// How a table is made: its columns in the middle, the tables it points to on the right, those that
// point to it on the left, and lines of dust from key to key.
import { h } from "../shared/js/dom.js";
import { EASE, enter, enterAll, quiet } from "../shared/js/motion.js";
import { scrolls } from "../shared/js/parts.js";

const plain = (column, link) => [
  column.key === "PRI" ? "key" : column.key === "UNI" ? "unique" : "",
  column.extra.includes("auto_increment") ? "counts up" : column.extra && !column.extra.includes("auto_increment") ? column.extra : "",
  column.default != null ? `starts as ${column.default === "" ? "empty text" : column.default}` : "",
  link ? `points to ${link.to}` : "",
  column.null ? "may be empty" : "",
].filter(Boolean).join(", ");

export function structure({ field, heading, isSeen, onTable }) {
  const left = h("div.shape-side"), right = h("div.shape-side", { data: { side: "right" } }), middle = h("div.shape-middle"), room = h("div.shape.scrolls", null, left, middle, right), node = h("div.view", null, room);
  let links = [], shown = null;
  scrolls(room, { host: node, onScroll: () => lines(true) });

  // The lines, from the edge of one key to the edge of the other.
  function lines(at = null) {
    if (!node.isConnected || !isSeen()) return;
    const box = room.getBoundingClientRect();
    const drawn = links.map(({ from, to, side }) => {
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), y0 = a.top + a.height / 2, y1 = b.top + b.height / 2;
      const x0 = side === "right" ? a.right + 6 : a.left - 6, x1 = side === "right" ? b.left - 8 : b.right + 8, bend = (x1 - x0) * 0.5;
      const out = y0 < box.top || y0 > box.bottom || y1 < box.top || y1 > box.bottom;
      return { points: [[x0, y0], [x0 + bend, y0], [x1 - bend, y1], [x1, y1]], faint: out };
    });
    field.form("links", { lines: drawn, at: typeof at === "number" ? at : null }, { pace: at === null ? 2.6 : 9 });
  }
  const point = (i) => field.give({ at: i });

  function near(name, all, side) {
    const known = shown.schema.tables.find((one) => one.name === name), keys = all.map((link) => (side === "right" ? link.toColumn : link.column));
    const rows = keys.map((key, i) => h("li", { data: { key: "" } }, h("span", null, key), h("em", null, known?.columns.find((one) => one.name === key)?.type || "")));
    all.forEach((link, i) => { const from = middle.querySelector(`[data-column="${CSS.escape(side === "right" ? link.column : link.toColumn)}"]`); if (from) links.push({ from, to: rows[i], side, name }); });
    const others = known ? known.columns.length - new Set(keys).size : 0;
    const one = h("button.shape-near", { type: "button", data: { table: name }, onClick: () => onTable(name) }, h("strong", null, name), h("ul", null, rows), others > 0 && h("small", null, `and ${others} more`));
    const lit = () => { const i = links.findIndex((link) => link.name === name && link.side === side); if (i >= 0) point(i); }, off = () => point(null);
    one.addEventListener("pointerenter", lit); one.addEventListener("pointerleave", off); one.addEventListener("focus", lit); one.addEventListener("blur", off);
    return one;
  }

  // The name of the table is the heading above, so that is where names come from and go to.
  function show(schema, name) {
    const before = new Map([...node.querySelectorAll("[data-table] strong")].map((one) => [one.parentNode.dataset.table, one.getBoundingClientRect()]));
    const table = schema.tables.find((one) => one.name === name), fresh = shown?.name !== name || !before.size;
    if (shown && before.size) before.set(shown.name, heading.getBoundingClientRect());
    shown = { schema, name }; links = [];
    middle.replaceChildren(h("ul", null, table.columns.map((column) => h("li", { data: { column: column.name, key: column.key === "PRI" || column.points } }, h("strong", null, column.name), h("em", null, column.type), h("span", null, plain(column, schema.links.find((one) => one.table === name && one.column === column.name)))))));
    const group = (list, key) => { const all = new Map(); for (const one of list) all.set(one[key], [...(all.get(one[key]) || []), one]); return [...all]; };
    const out = group(schema.links.filter((one) => one.table === name), "to"), into = group(schema.links.filter((one) => one.to === name && one.table !== name), "table");
    left.replaceChildren(...into.map(([other, all]) => near(other, all, "left")));
    right.replaceChildren(...out.map(([other, all]) => near(other, all, "right")));
    room.dataset.sides = `${into.length ? "l" : ""}${out.length ? "r" : ""}`;
    room.scrollTop = 0;
    // A name that was there already goes to its new place, and takes its size on the way.
    if (fresh) enterAll(middle.querySelectorAll("li"), { y: 16, step: 34 });
    for (const one of node.querySelectorAll("[data-table]")) {
      const words = one.querySelector("strong"), was = before.get(one.dataset.table), is = words.getBoundingClientRect();
      if (was && !quiet()) words.animate([{ transformOrigin: "0 0", transform: `translate(${was.left - is.left}px, ${was.top - is.top}px) scale(${was.height / is.height})` }, { transformOrigin: "0 0", transform: "none" }], { duration: 1000, easing: EASE });
      else enter(words, { y: 14 });
      enterAll(one.querySelectorAll("li, small"), { y: 14, step: 30, delay: was ? 120 : 40 });
    }
    requestAnimationFrame(() => lines());
    return table;
  }
  new ResizeObserver(() => lines()).observe(room);
  return { node, show, lines, come() {} };
}
