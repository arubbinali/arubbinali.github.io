// Notes that save themselves. The lines to write on are dust, and move along with the text.
import { atClosing, call, inWindow } from "../shared/js/bridge.js";
import { h, settled } from "../shared/js/dom.js";
import { icon } from "../shared/js/icons.js";
import { enter, enterAll, leave, rearrange } from "../shared/js/motion.js";
import { note as say, scrolls, sheet } from "../shared/js/parts.js";
import { boxOf } from "./place.js";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }), hour = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const when = (seconds) => { const at = new Date(seconds * 1000), now = new Date(); return at.toDateString() === now.toDateString() ? hour.format(at) : day.format(at) + (at.getFullYear() === now.getFullYear() ? "" : ` ${at.getFullYear()}`); };

export function notepad(tool) {
  let key = null, notes = [], kept = "", rows = new Map(), busy = false;
  const paper = h("textarea", { "aria-label": "The note", placeholder: "Write something", spellcheck: "false" }), hold = h("div.np-paper", null, paper);
  const list = h("div.np-list", { role: "list", "aria-label": "Notes" }), frame = h("div.np-frame", null, h("div.np-hold", null, list));
  const count = h("p.np-count.figures"), state = h("p.np-state", { "aria-live": "polite" });
  const fresh = h("button.word", { type: "button", onClick: () => add() }, icon("plus"), "New note"), open = h("button.word", { type: "button", onClick: () => bring() }, icon("folder"), "Open"), save = h("button.word", { type: "button", onClick: () => store() }, icon("save"), "Save as a file"), away = h("button.word", { type: "button", onClick: () => remove(key) }, icon("trash"), "Delete");
  const tools = h("div.np-tools", null, fresh, open, save, away);
  const node = h("div.tool-body.np", null, frame, h("div.np-right", null, hold, h("div.np-foot", null, count, state)));
  scrolls(frame.firstChild); scrolls(paper, { host: hold, onScroll: () => tool.give(page, figure()) });

  const title = (text) => text.split("\n").find((one) => one.trim())?.trim().slice(0, 80) || "";
  async function write() {
    if (key == null || paper.value === kept) return;
    kept = paper.value;
    await call("notes.write", { key, text: kept }).then(() => { state.textContent = "Saved"; }, () => { state.textContent = "This could not be saved"; });
  }
  const soon = settled(260, write);
  atClosing(() => { soon.off(); return write(); });
  function changed() {
    const one = notes.find((each) => each.key === key);
    if (one) { one.title = title(paper.value); one.changed = Date.now() / 1000; label(one); }
    state.textContent = "";
    size(); soon();
  }
  function size() { const text = paper.value, words = text.match(/[^\s]+/g)?.length || 0; count.textContent = text ? `${words.toLocaleString("en")} ${words === 1 ? "word" : "words"}, ${[...text].length.toLocaleString("en")} ${[...text].length === 1 ? "sign" : "signs"}` : ""; }
  function label(one) { const row = rows.get(one.key); if (!row) return; const [name, at] = row.firstChild.children, text = one.title || "An empty note"; if (name.textContent !== text) name.textContent = text; row.toggleAttribute("data-blank", !one.title); at.textContent = when(one.changed); }
  function draw(at) {
    for (const [id, row] of rows) if (!notes.some((one) => one.key === id)) { rows.delete(id); leave(row, { x: -14, y: 0, long: 240 }); }
    rearrange(() => [...rows.values()].filter((row) => row.isConnected), () => notes.forEach((one, i) => {
      let row = rows.get(one.key);
      if (!row) {
        row = h("div.np-row", { role: "listitem", onContextmenu: (event) => { event.preventDefault(); event.stopPropagation(); sheet(event, [["Save as a file", () => store(one.key), { icon: "save" }], ["Delete", () => remove(one.key), { icon: "trash" }]]); } }, h("button", { type: "button", onClick: () => show(one.key) }, h("strong"), h("span.figures")));
        rows.set(one.key, row);
        list.insertBefore(row, list.children[i] || null);
        enter(row, { x: -14, y: 0, long: 700 });
      }
      label(one); row.toggleAttribute("data-at", one.key === at);
    }), { long: 700 });
  }
  async function show(id, still = false) {
    if (id === key && !still) { paper.focus(); return; }
    soon.off(); await write();
    const text = await call("notes.text", { key: id });
    key = id; kept = text || "";
    tool.keep("note", id);
    paper.value = kept; paper.scrollTop = 0; paper.setSelectionRange(0, 0);
    state.textContent = ""; size(); draw(key);
    if (!still) { enter(paper, { y: 12, long: 700 }); paper.focus({ preventScroll: true }); if (kept.length < 4000) paper.setSelectionRange(kept.length, kept.length); }
  }
  async function load(id) { notes = await call("notes.list"); if (!notes.length) { await call("notes.new"); notes = await call("notes.list"); } await show(notes.some((one) => one.key === id) ? id : notes[0].key, true); }
  async function add() { soon.off(); await write(); const id = await call("notes.new"); notes = await call("notes.list"); key = null; await show(id); frame.firstChild.scrollTop = 0; paper.focus(); }
  async function bring() {
    soon.off(); await write();
    try {
      const id = inWindow ? await call("notes.open") : await pick();
      if (id == null) return;
      notes = await call("notes.list"); key = null; await show(id);
    } catch (error) { if (!error.stopped) say(error.message); }
  }
  const pick = () => new Promise((done, fail) => {
    const input = h("input", { type: "file", accept: ".txt,text/plain", onChange: async () => { const file = input.files[0]; if (!file) return done(null); if (file.size > 8e6) return fail(new Error("This file is too large for a note")); const bytes = new Uint8Array(await file.arrayBuffer()); let text = ""; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); return call("notes.bring", { data: btoa(text) }).then(done, fail); }, onCancel: () => done(null) });
    input.click();
  });
  async function store(id = key) {
    soon.off(); await write();
    try { const path = await call("notes.save", { key: id }); if (path) say(`Saved as ${path.split(/[\\/]/).pop()}`); } catch (error) { say(error.message); }
  }
  async function remove(id) {
    if (busy || id == null) return;
    busy = true;
    soon.off(); await write();
    const at = notes.findIndex((one) => one.key === id), blank = !notes[at]?.title;
    await call("notes.remove", { key: id });
    notes = notes.filter((one) => one.key !== id);
    if (id === key) { key = null; if (notes.length) await show(notes[Math.min(at, notes.length - 1)].key); else { await call("notes.new"); notes = await call("notes.list"); await show(notes[0].key); } } else draw(key);
    busy = false;
    if (!blank) say("The note is deleted", { action: "Undo", onAction: async () => { const back = await call("notes.back"); notes = await call("notes.list"); if (back != null) { key = null; await show(back); } } });
  }
  paper.addEventListener("input", changed);
  paper.addEventListener("blur", () => soon.now());
  paper.addEventListener("keydown", (event) => { if (event.key === "Tab" && !event.shiftKey && !event.ctrlKey) { event.preventDefault(); document.execCommand("insertText", false, "\t"); } });
  function figure() {
    const box = boxOf(hold), style = getComputedStyle(paper), gap = parseFloat(style.lineHeight), top = parseFloat(style.paddingTop), r = 100;
    return { figure: "notepad", cx: box.left + box.width / 2, cy: box.top + box.height / 2, r, data: { lines: true, gap: gap / r, off: (((paper.scrollTop - top) % gap) + gap) % gap / r, wide: box.width / r, high: box.height / r }, live: false, air: 0.5 };
  }
  const page = {
    node, head: tools, figure, how: { pace: 4 }, parts: () => [tools, ...frame.children, hold, count],
    async come() { await load(tool.chosen.note); if (!paper.value) paper.focus({ preventScroll: true }); enterAll([...list.children].slice(0, 12), { x: -14, y: 0, step: 40, long: 800 }); },
    fit: () => tool.give(page, figure()), go() { soon.now(); }, focus: () => paper.focus(),
    key(event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const run = { n: add, o: bring, s: store }[event.key.toLowerCase()];
      if (run) { event.preventDefault(); run(); }
    },
  };
  return page;
}
