// The place to write a query: large, coloured, with what could come next below it.
//
// The text is written in a real field, whose letters cannot be seen. The same text lies exactly
// below it, in colours. Both are set in the same way, so every letter is where the caret expects it.
import { h, value } from "../shared/js/dom.js";
import { EASE, enter, leave, quiet } from "../shared/js/motion.js";
import { complete, shades } from "./words.js";

const paints = {};
for (const kind of ["keyword", "given", "sign", "aside"]) { paints[kind] = new Highlight(); CSS.highlights.set(`sql-${kind}`, paints[kind]); }

export function editor({ known, onRun, onWrite, history }) {
  const letters = document.createTextNode("\n");
  const shown = h("pre", { "aria-hidden": "true" }, letters);
  const field = h("textarea", { spellcheck: "false", autocomplete: "off", rows: 1, placeholder: "Write a query", "aria-label": "Query", "aria-autocomplete": "list" });
  const mark = h("i.sql-mark", { "aria-hidden": "true" });
  const sheet = h("div.sql", null, shown, field, mark);
  const node = h("div.sql-room", null, sheet);
  const text = value("");
  let wrong = null, list = null, at = 0, chosen = false, walk = -1, draft = "", auto = false;

  function paint() {
    const now = field.value;
    letters.data = `${now}\n`;
    for (const one of Object.values(paints)) one.clear();
    if (now.length < 60000) for (const one of shades(now)) paints[one.kind]?.add(new StaticRange({ startContainer: letters, startOffset: one.start, endContainer: letters, endOffset: one.end }));
  }
  const rectOf = (from, to) => { const range = document.createRange(); range.setStart(letters, Math.min(from, letters.length)); range.setEnd(letters, Math.min(Math.max(from, to), letters.length)); const all = range.getClientRects(); return all.length ? all[all.length > 1 && from === to ? all.length - 1 : 0] : range.getBoundingClientRect(); };

  // Where a query went wrong: a line under it, that is gone with the next letter.
  function blame(place) {
    wrong = place;
    if (!place) { mark.dataset.none = ""; return; }
    const box = sheet.getBoundingClientRect(), rect = rectOf(place[0], place[1]), high = parseFloat(getComputedStyle(shown).lineHeight);
    delete mark.dataset.none;
    mark.style.left = `${rect.left - box.left}px`;
    mark.style.top = `${rect.top - box.top + (rect.height + high) / 2 - high * 0.16}px`;
    mark.style.width = `${Math.max(place[1] > place[0] ? rect.width : high * 0.5, 6)}px`;
    if (!quiet()) mark.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 900, easing: EASE });
  }

  // What could come next.
  const options = h("div.sheet.offers.scrolls", { role: "listbox", data: { over: "" } });
  function offer() {
    list = document.activeElement === field && field.selectionStart === field.selectionEnd ? complete(field.value, field.selectionStart, known) : null;
    if (!list) { hush(); return; }
    at = 0; chosen = false;
    options.replaceChildren(...list.list.map((one, i) => h("button", { type: "button", role: "option", tabIndex: -1, onPointerdown: (event) => { event.preventDefault(); take(i); }, onPointermove: () => { if (at !== i || !chosen) point(i); } }, h("span", null, one.name), one.about && h("small", null, one.about))));
    const fresh = !options.isConnected || options.dataset.leaving != null;
    if (!options.isConnected) document.body.append(options);
    const rect = rectOf(list.from, list.from), high = parseFloat(getComputedStyle(shown).lineHeight), below = rect.top + (rect.height + high) / 2 + 4;
    const up = below + options.offsetHeight > innerHeight - 8;
    options.style.left = `${Math.max(8, Math.min(rect.left - 14, innerWidth - options.offsetWidth - 8))}px`;
    options.style.top = `${up ? rect.top - options.offsetHeight - 8 : below}px`;
    options.scrollTop = 0;
    point(0, true);
    if (fresh) enter(options, { y: -8, long: 420 });
  }
  function hush() { list = null; if (options.isConnected && options.dataset.leaving == null) leave(options, { y: -4, long: 120 }); }
  function point(to, soft) {
    at = (to + list.list.length) % list.list.length; chosen = !soft;
    [...options.children].forEach((one, i) => { one.toggleAttribute("data-at", i === at); one.toggleAttribute("data-soft", Boolean(soft)); });
    options.children[at].scrollIntoView({ block: "nearest" });
  }
  function take(i) {
    const one = list.list[i], { from, to } = list;
    field.focus(); field.setSelectionRange(from, to);
    document.execCommand("insertText", false, one.text + (one.kind === "word" ? " " : ""));
    hush();
  }

  // The keys of the original: Enter runs, Up brings back the last query, Down clears, Escape goes back.
  const line = (which) => { const all = field.value, here = field.selectionStart; return which === "first" ? !all.slice(0, here).includes("\n") : !all.slice(field.selectionEnd).includes("\n"); };
  function put(next, { reveal = false, own = false, end = true } = {}) {
    if (next !== field.value) {
      const had = document.activeElement;
      field.focus({ preventScroll: true }); field.select();
      if (!(next ? document.execCommand("insertText", false, next) : document.execCommand("delete"))) { field.value = next; written(); }
      if (had !== field && had?.isConnected && own) had.focus({ preventScroll: true });
      if (end) field.setSelectionRange(next.length, next.length);
      if (reveal && !quiet()) shown.animate([{ clipPath: "inset(-20% 100% -20% 0)" }, { clipPath: "inset(-20% -2% -20% 0)" }], { duration: 900, easing: EASE });
    }
    auto = own;
    hush();
  }
  function written() { paint(); blame(null); auto = false; text.set(field.value); onWrite?.(field.value); }
  field.addEventListener("input", (event) => { written(); if (event.inputType === "insertText" || event.inputType === "deleteContentBackward") offer(); else hush(); if (!walking) walk = -1; });
  let walking = false, cleared = "";
  function step(way) {
    const past = history();
    if (walk < 0) { if (way < 0) return false; draft = field.value; }
    const next = walk + way;
    if (next >= past.length) return true;
    walking = true;
    walk = next;
    put(walk < 0 ? (draft === past[0] ? "" : draft) : past[walk]);
    walking = false;
    return true;
  }
  field.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const plain = !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
    if (list && plain && (event.key === "ArrowDown" || event.key === "ArrowUp")) { point(event.key === "ArrowDown" ? (chosen ? at + 1 : 0) : at - 1); event.preventDefault(); }
    else if (list && plain && (event.key === "Tab" || event.key === "Enter" && chosen)) { take(at); event.preventDefault(); }
    else if (list && event.key === "Escape") { hush(); event.preventDefault(); event.stopPropagation(); }
    else if (event.key === "Enter" && !event.shiftKey && !event.altKey) { event.preventDefault(); hush(); onRun(field.value); }
    else if (plain && event.key === "ArrowUp" && line("first") && (walk >= 0 || !field.value.trim())) { if (step(1)) event.preventDefault(); }
    else if (plain && event.key === "ArrowDown" && line("last")) {
      if (walk >= 0) step(-1); else if (field.value) { draft = field.value; walking = true; put(""); walking = false; cleared = draft; }
      event.preventDefault();
    }
  });
  // Down cleared the field, so Up brings back exactly that.
  field.addEventListener("keydown", (event) => { if (event.key === "ArrowUp" && cleared && !field.value) { event.preventDefault(); event.stopImmediatePropagation(); const was = cleared; cleared = ""; put(was); } else if (event.key.length === 1) cleared = ""; }, true);
  field.addEventListener("blur", hush);
  field.addEventListener("pointerdown", hush);
  new ResizeObserver(() => { if (wrong) blame(wrong); }).observe(sheet);
  paint(); blame(null);

  return {
    node, field, text, put, blame, rectOf,
    get auto() { return auto || !field.value.trim(); }, // may be replaced by a click on a table
    focus: () => field.focus({ preventScroll: true }),
    swap(from, to, next) { field.focus(); field.setSelectionRange(from, to); document.execCommand("insertText", false, next); hush(); },
    insert(next) {
      const { selectionStart: a, selectionEnd: b, value: now } = field;
      const left = a && !/[\s(.,]$/.test(now.slice(0, a)) ? " " : "", right = now[b] && !/^[\s),.;]/.test(now.slice(b)) ? " " : "";
      field.focus(); document.execCommand("insertText", false, left + next + right); hush();
    },
  };
}
