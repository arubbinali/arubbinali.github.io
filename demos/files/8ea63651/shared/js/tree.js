// A tree as in the directory of doaor.com. Whatever unfolds comes out of its branch, and everything
// below it makes room.
//   const places = tree({ label: "Databases", onPick(item) { … } });
//   places.show([{ id, name, depth, folder }, …], "id that is chosen")
import { h } from "./dom.js";
import { enter, leave, rearrange } from "./motion.js";

export function tree({ label, onPick, onMenu, onPoint }) {
  const list = h("ul.tree", { role: "tree", "aria-label": label });
  const rows = new Map();
  let items = [], at = null;
  const buttonOf = (id) => rows.get(id)?.firstChild;
  function make(item) {
    const words = h("span"), row = h("li", { role: "none" }, h("button", { type: "button", role: "treeitem", tabIndex: -1, onClick: () => onPick(row.item, row), onContextmenu: (event) => { if (onMenu) { event.preventDefault(); onMenu(row.item, event); } } }, words));
    if (onPoint) { row.firstChild.addEventListener("pointerenter", () => onPoint(row.item)); row.firstChild.addEventListener("pointerleave", () => onPoint(null)); row.firstChild.addEventListener("focus", () => onPoint(row.item)); row.firstChild.addEventListener("blur", () => onPoint(null)); }
    return row;
  }
  function show(next, chosen = at) {
    items = next; at = chosen;
    const ids = new Set(items.map((one) => one.id)), first = !rows.size, gone = [], fresh = [];
    for (const [id, row] of rows) if (!ids.has(id)) { rows.delete(id); gone.push(row); }
    // What folds up goes on the spot, out of the way of what moves up.
    const box = list.getBoundingClientRect();
    for (const row of gone) { const { top } = row.getBoundingClientRect(); row.style.cssText += `;position:absolute;top:${top - box.top}px;left:0;right:0`; leave(row, { x: -10, y: 0, long: 200 }); }
    rearrange(() => [...rows.values()], () => {
      const last = []; // the nearest row above on every level
      items.forEach((item, i) => {
        let row = rows.get(item.id);
        if (!row) { row = make(item); rows.set(item.id, row); fresh.push(row); }
        row.item = item;
        const depth = item.depth || 0, button = row.firstChild;
        const above = Math.max(last[depth] ?? -1, last[depth - 1] ?? -1);
        row.style.setProperty("--depth", depth); row.style.setProperty("--up", above < 0 ? 1 : i - above);
        last[depth] = i; last.length = depth + 1;
        if (button.firstChild.textContent !== item.name) button.firstChild.textContent = item.name;
        row.toggleAttribute("data-folder", Boolean(item.folder)); row.toggleAttribute("data-at", item.id === at); row.toggleAttribute("data-near", Boolean(item.near));
        button.setAttribute("aria-level", depth + 1); button.setAttribute("aria-selected", item.id === at);
        if (item.folder) button.setAttribute("aria-expanded", Boolean(items[i + 1] && (items[i + 1].depth || 0) > depth)); else button.removeAttribute("aria-expanded");
        if (list.children[i] !== row) list.insertBefore(row, [...list.children].filter((one) => !gone.includes(one))[i] || null);
      });
    }, { long: 750 });
    if (!first) fresh.forEach((row, i) => enter(row, { x: -12, y: 0, long: 700, delay: Math.min(260, 26 * i) }));
    const walk = buttonOf(at) || rows.values().next().value?.firstChild;
    for (const row of rows.values()) row.firstChild.tabIndex = row.firstChild === walk ? 0 : -1;
  }
  list.addEventListener("keydown", (event) => {
    const now = items.findIndex((one) => buttonOf(one.id) === document.activeElement), item = items[now];
    if (now < 0) return;
    let to = { ArrowDown: now + 1, ArrowUp: now - 1, Home: 0, End: items.length - 1 }[event.key];
    const open = buttonOf(item.id).getAttribute("aria-expanded");
    if (event.key === "ArrowRight") { if (open === "false") onPick(item, rows.get(item.id)); else to = now + 1; }
    if (event.key === "ArrowLeft") { if (open === "true" && item.depth) onPick(item, rows.get(item.id)); else to = items.findLastIndex((one, i) => i < now && (one.depth || 0) < (item.depth || 0)); }
    if (to == null && !["ArrowRight", "ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    const next = items[to] && buttonOf(items[to].id);
    if (next) { document.activeElement.tabIndex = -1; next.tabIndex = 0; next.focus(); }
  });
  return { node: list, show, row: (id) => rows.get(id), rows: () => [...rows.values()], get at() { return at; } };
}
