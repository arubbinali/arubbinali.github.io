// The student form: seven fields, and the entries that become a spreadsheet.
import { call } from "../shared/js/bridge.js";
import { h } from "../shared/js/dom.js";
import { icon } from "../shared/js/icons.js";
import { EASE, enter, enterAll, leave, quiet, rearrange } from "../shared/js/motion.js";
import { note, scrolls } from "../shared/js/parts.js";
import { boxOf } from "./place.js";

const HINTS = { name: "Full name", number: "For example 1024", grade: "11", section: "A", phone: "+966 50 000 0000", email: "name@example.com", address: "Street and city" };
export function students(tool) {
  let entries = [], key = null, rows = new Map();
  const fields = new Map(["name", "number", "grade", "section", "phone", "email", "address"].map((id) => {
    const label = { number: "Student ID" }[id] || id[0].toUpperCase() + id.slice(1);
    const input = h("input", { type: "text", spellcheck: "false", autocomplete: "off", placeholder: HINTS[id], name: id }), says = h("span.entry-note", { id: `says-${id}` }), entry = h("label.entry", null, h("span", null, label), input);
    input.setAttribute("aria-describedby", says.id);
    input.addEventListener("input", () => { delete entry.dataset.wrong; says.textContent = ""; });
    return [id, { label, input, says, entry, node: h("div.sf-field", { data: { id } }, entry, says) }];
  }));
  const save = h("button.pill.is-still", { type: "submit" }, "Save entry"), stop = h("button.word.sf-stop", { type: "button", onClick: () => { edit(null); fields.get("name").input.focus(); } }, "Do not change it"), heading = h("h2.sf-doing", { "aria-live": "polite" }, "A new entry");
  const form = h("form.sf-form", { novalidate: "", onSubmit: (event) => { event.preventDefault(); send(); } }, heading, h("div.sf-fields", null, [...fields.values()].map((one) => one.node)), h("div.pills", null, save, stop));
  const table = h("div.sf-rows", { role: "table", "aria-label": "Saved entries" }), hold = h("div.sf-hold", null, table), head = h("div.sf-row.sf-head", { role: "row" }, [...fields.values()].map((one) => h("span", { role: "columnheader" }, one.label)), h("span"));
  const empty = h("p.sf-empty", null, "Nobody is entered yet. Whoever you save stands here, and can become a spreadsheet.");
  const out = h("button.pill.is-still.is-soft.sf-out", { type: "button", onClick: () => take() }, icon("save"), "Export to Excel"), many = h("p.sf-many.figures", { "aria-live": "polite" });
  const node = h("div.tool-body.sf", null, form, h("div.sf-list", null, h("div.sf-frame", null, hold), empty));
  table.append(head);
  scrolls(hold, { ways: ["down", "across"], onScroll: () => tool.give(page, figure()) });

  const told = () => { many.textContent = entries.length ? `${entries.length.toLocaleString("en")} ${entries.length === 1 ? "entry" : "entries"}` : ""; empty.toggleAttribute("data-off", entries.length > 0); table.toggleAttribute("data-none", !entries.length); out.toggleAttribute("data-off", !entries.length); out.inert = !entries.length; };
  const ids = [...fields.keys()];
  function cells(row, entry) { ids.forEach((id, i) => { const cell = row.children[i], text = entry[id] || ""; if (cell.textContent !== text) { const old = cell.textContent; cell.textContent = text; if (old && !quiet() && row.isConnected) cell.animate([{ opacity: 0, transform: "translateY(.6em)" }, { opacity: 1, transform: "none" }], { duration: 700, easing: EASE }); } }); }
  function make(entry) {
    const row = h("div.sf-row", { role: "row", tabIndex: 0, data: { key: entry.key }, "aria-label": `Change the entry of ${entry.name}`, onClick: () => edit(row.entry), onKeydown: (event) => { if (event.target !== row) return; if (event.key === "Enter") edit(row.entry, true); else if (event.key === "Delete") drop(row.entry); else if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); (event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling)?.focus?.(); } } },
      ids.map(() => h("span", { role: "cell" })), h("span", { role: "cell" }, h("button.round", { type: "button", "aria-label": `Delete the entry of ${entry.name}`, "data-tip": "Delete", onClick: (event) => { event.stopPropagation(); drop(row.entry); } }, icon("trash"))));
    // A text that had to be cut says all of itself.
    row.addEventListener("pointerover", (event) => { const cell = event.target.closest("[role=cell]"); if (cell && !cell.firstElementChild) { if (cell.scrollWidth > cell.clientWidth) cell.dataset.tip = cell.textContent; else delete cell.dataset.tip; } }, { capture: true });
    row.entry = entry; cells(row, entry); rows.set(entry.key, row);
    return row;
  }
  function draw() { table.replaceChildren(head, ...entries.map(make)); told(); }
  function edit(entry, focus = true) {
    key = entry?.key ?? null;
    for (const [id, one] of fields) { one.input.value = entry?.[id] || ""; delete one.entry.dataset.wrong; one.says.textContent = ""; if (entry && one.input.value) enter(one.input, { y: 8, long: 500 }); }
    for (const [id, row] of rows) row.toggleAttribute("data-at", id === key);
    const text = entry ? `Changing ${entry.name}` : "A new entry";
    if (heading.textContent !== text) { heading.textContent = text; enter(heading, { y: 8, long: 600 }); }
    save.textContent = entry ? "Save the change" : "Save entry"; stop.toggleAttribute("data-on", Boolean(entry)); stop.inert = !entry;
    if (entry && focus) fields.get("name").input.focus({ preventScroll: true });
  }
  async function send() {
    const entry = Object.fromEntries([...fields].map(([id, one]) => [id, one.input.value]));
    const answer = await call("students.save", { entry, key }).catch((error) => ({ wrong: { name: error.message } }));
    let first = null;
    for (const [id, one] of fields) { const wrong = answer.wrong[id]; one.entry.toggleAttribute("data-wrong", Boolean(wrong)); one.input.setAttribute("aria-invalid", String(Boolean(wrong))); if (one.says.textContent !== (wrong || "")) { one.says.textContent = wrong || ""; if (wrong) enter(one.says, { y: 6, long: 500 }); } if (wrong && !first) first = one; }
    if (first) { first.input.focus(); return; }
    const saved = answer.entry, old = rows.get(saved.key);
    if (old) { entries = entries.map((one) => (one.key === saved.key ? saved : one)); old.entry = saved; cells(old, saved); edit(null); old.scrollIntoView({ block: "nearest" }); return; }
    // What was typed goes over into its row.
    const from = new Map([...fields].map(([id, one]) => [id, one.input.getBoundingClientRect()]));
    entries.push(saved); told();
    const row = make(saved);
    table.append(row); hold.scrollTop = hold.scrollHeight; hold.scrollLeft = 0;
    if (!quiet()) ids.forEach((id, i) => { const cell = row.children[i], to = cell.getBoundingClientRect(), was = from.get(id); if (saved[id]) cell.animate([{ transform: `translate(${was.left - to.left}px, ${was.top - to.top}px)`, opacity: 0.2 }, { transform: "none", opacity: 1 }], { duration: 950, delay: i * 35, easing: EASE, fill: "backwards" }); });
    edit(null); fields.get("name").input.focus({ preventScroll: true });
  }
  async function drop(entry) {
    await call("students.remove", { key: entry.key });
    entries = entries.filter((one) => one.key !== entry.key);
    const row = rows.get(entry.key); rows.delete(entry.key);
    if (key === entry.key) edit(null);
    if (row) { const next = row.nextElementSibling || row.previousElementSibling; row.style.height = `${row.offsetHeight}px`; await leave(row, { x: 24, y: 0, long: 200, keep: true }); rearrange(() => [...rows.values()].slice(0, 60), () => row.remove(), { long: 700 }); if (next?.matches?.(".sf-row:not(.sf-head)")) next.focus({ preventScroll: true }); }
    told();
    note(`${entry.name} is deleted`, { action: "Undo", onAction: async () => { const back = await call("students.back"); if (!back) return; entries = (await call("students.all")).entries; draw(); const again = rows.get(back.key); again?.scrollIntoView({ block: "nearest" }); if (again) enter(again, { x: 24, y: 0, long: 700 }); } });
  }
  async function take() { try { const path = await call("students.export"); if (path) note(`Saved as ${path.split(/[\\/]/).pop()}`); } catch (error) { note(error.message); } }
  function figure() {
    const box = boxOf(hold), r = 100, line = head.offsetHeight || 40;
    return { figure: "students", cx: box.left + box.width / 2, cy: box.top + box.height / 2, r, data: { lines: true, gap: line / r, first: (line - (hold.scrollTop % line)) / r, wide: box.width / r, high: box.height / r }, live: false, air: 0.6 };
  }
  const page = {
    node, head: h("div.sf-tools", null, many, out), figure, how: { pace: 4 }, calm: [[form, 0.9]],
    parts: () => [page.head, ...form.children, node.lastChild],
    async come() { edit(null); entries = (await call("students.all")).entries; draw(); enterAll([...rows.values()].slice(0, 20), { y: 14, step: 28, long: 800 }); tool.give(page, figure()); fields.get("name").input.focus({ preventScroll: true }); },
    fit: () => tool.give(page, figure()), focus: () => fields.get("name").input.focus(),
    escape() { if (key != null) { edit(null); return true; } if (document.activeElement?.closest?.(".sf-form") && [...fields.values()].some((one) => one.input.value)) { document.activeElement.blur(); return true; } return false; },
    key(event) { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); if (entries.length) take(); } },
  };
  return page;
}
