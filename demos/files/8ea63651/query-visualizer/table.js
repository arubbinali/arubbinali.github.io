// Rows, however many there are. Only those that can be seen are on the page; the others are fetched
// from Python when somebody scrolls to them. The same table shows what a query has changed: then
// each changed cell holds the old value and the new one, and `play` moves the one out of the other.
import { call, copyText } from "../shared/js/bridge.js";
import { h } from "../shared/js/dom.js";
import { enter, glide, springs } from "../shared/js/motion.js";
import { note, scrolls, sheet } from "../shared/js/parts.js";

const PART = 120, KEEP = 80, AROUND = 8;
const found = new Highlight();
CSS.highlights.set("found", found);
const pen = document.createElement("canvas").getContext("2d");
const clean = (text) => (text.length > 200 ? text.slice(0, 200) : text).replace(/\s+/g, " ");
// How wide a text is in a cell. All figures there are of one width, which a canvas cannot be told.
let figure = 0.66;
document.fonts.load("500 100px Montserrat", "0").then(() => { const probe = h("span.figures", { style: { position: "absolute", visibility: "hidden", "font-size": "100px", "letter-spacing": "-.01em" } }, "0000000000"); document.body.append(probe); figure = probe.offsetWidth / 1000 || figure; probe.remove(); });
function wide(text, size) {
  text = clean(text ?? "NULL");
  const digits = text.match(/\d/g)?.length || 0;
  return pen.measureText(digits ? text.replace(/\d/g, "") : text).width + digits * figure * size;
}

export function dataTable({ onLay, onSort }) {
  const head = h("div.table-head", { role: "row", id: "table-head" }), above = h("div.table-above", null, head), mark = h("div.table-mark", { "aria-hidden": "true" }), body = h("div.table-body", { role: "rowgroup" }, mark);
  const view = h("div.table", { role: "grid", tabIndex: 0, "aria-label": "Rows", "aria-owns": "table-head" }, body), node = h("div.table-room", null, above, view);
  // The names of the columns stand above what scrolls. The style sheet moves them along sideways, where it can.
  const bound = CSS.supports("scroll-timeline: --across inline") && CSS.supports("timeline-scope: --across");
  const bars = scrolls(view, { host: node, ways: ["down", "across"], onScroll: () => { if (!bound) head.style.transform = `translateX(${-view.scrollLeft}px)`; draw(); } });
  above.addEventListener("wheel", (event) => { view.scrollBy(event.shiftKey ? event.deltaY : event.deltaX, event.shiftKey ? 0 : event.deltaY); }, { passive: true });
  let about = null, changes = false, parts = new Map(), asked = new Set(), live = new Map(), spare = [], widths = [], lefts = [], pairs = [], boxes = [], high = 40, now = 0, pick = null, api = null;
  const count = () => about?.count || 0;

  // How wide a column wants to be: as its longest text, within reason.
  function measure(rows) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), type = getComputedStyle(document.body).fontFamily;
    high = Math.round(2.62 * rem);
    node.style.setProperty("--high", `${high}px`);
    const size = 0.95 * rem;
    pairs = []; boxes = [];
    widths = about.names.map((name, i) => {
      pen.font = `600 ${0.84 * rem}px ${type}`;
      const label = wide(name, 0.84 * rem) + 1.5 * rem;
      pen.font = `500 ${size}px ${type}`;
      let most = 0;
      if (changes && about.touched.includes(i)) {
        let old = 0, next = 0;
        for (const [, was, is] of rows) { if (was) old = Math.max(old, wide(was[i], size)); if (is) next = Math.max(next, wide(is[i], size)); }
        pairs[i] = Math.ceil(Math.min(old, 15 * rem)) + 1;
        most = pairs[i] + 2.8 * rem + Math.min(next, 15 * rem);
      } else {
        for (const row of rows) most = Math.max(most, wide(changes ? (row[2] || row[1])[i] : row[i], size));
        // The first rows may be short ones. Python knows about the others.
        if (about.count > rows.length) most = Math.max(most, Math.min(about.wide[i], 60) * (about.kinds[i] === "number" ? figure : 0.55) * size);
        // Numbers stand one below the other, right behind the left edge of their column.
        if (about.kinds[i] === "number") boxes[i] = Math.ceil(most) + 1;
      }
      return Math.round(Math.min(26 * rem, Math.max(2.4 * rem, most, label)) + 2.2 * rem);
    });
    const all = widths.reduce((a, b) => a + b, 0), room = view.clientWidth;
    // A little more room for everyone when there is plenty, so that the columns breathe.
    if (all < room * 0.86 && widths.length > 1) { const more = Math.min(1.6, (room * 0.86) / all); widths = widths.map((one) => Math.round(one * more)); }
    lay();
  }
  function lay() {
    lefts = []; let sum = changes ? Math.round(high * 0.75) : 0;
    for (const one of widths) { lefts.push(sum); sum += one; }
    const wide = Math.max(sum, view.clientWidth);
    node.style.setProperty("--cols", `${changes ? `${Math.round(high * 0.75)}px ` : ""}${widths.map((one, i) => (i === widths.length - 1 ? `minmax(${one}px, 1fr)` : `${one}px`)).join(" ")}`);
    head.style.width = body.style.width = `${wide}px`;
    head.style.setProperty("--over", `${wide - view.clientWidth}px`);
    body.style.height = `${count() * high}px`;
    place();
    tellLay();
  }
  const tellLay = () => onLay?.({ lefts, widths, high, count: count(), kinds: about?.kinds || [], view });

  function heading() {
    const cells = about.names.map((name, i) => {
      const cell = h("div.table-name", { role: "columnheader", data: { kind: about.kinds[i], touched: changes && about.touched.includes(i) } });
      const button = h("button", { type: "button", tabIndex: -1, onClick: () => { if (!changes) sort(i); } }, h("span", null, name), h("i", { "aria-hidden": "true" }, "↓"));
      const grip = h("div.table-grip", { onPointerdown: (event) => resize(event, i), onDblclick: () => fit(i) });
      cell.append(button, grip);
      return cell;
    });
    head.replaceChildren(...(changes ? [h("div")] : []), ...cells);
    signs();
  }
  function signs() {
    const at = changes ? 1 : 0;
    about.names.forEach((_, i) => { const cell = head.children[i + at], way = about.sort?.[0] === i ? about.sort[1] : null; if (way) cell.dataset.sort = way; else delete cell.dataset.sort; cell.setAttribute("aria-sort", way === "up" ? "ascending" : way === "down" ? "descending" : "none"); });
  }
  function sort(i) {
    const way = about.sort?.[0] === i ? { up: "down", down: null }[about.sort[1]] : "up";
    onSort(way ? [i, way] : null);
  }
  function resize(event, i) {
    if (event.button) return;
    const start = event.clientX, was = widths[i], grip = event.currentTarget;
    event.preventDefault(); event.stopPropagation();
    grip.setPointerCapture(event.pointerId); grip.dataset.held = "";
    grip.onpointermove = (e) => { widths[i] = Math.max(44, Math.round(was + e.clientX - start)); lay(); };
    grip.onpointerup = grip.onpointercancel = () => { delete grip.dataset.held; grip.onpointermove = null; bars.draw(); };
  }
  function fit(i) {
    let most = head.children[i + (changes ? 1 : 0)].querySelector("span").scrollWidth + 30;
    const type = getComputedStyle(view), size = 0.95 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    pen.font = `500 ${size}px ${type.fontFamily}`;
    for (const part of parts.values()) for (const row of part.rows) most = Math.max(most, wide((changes ? (row[2] || row[1])[i] : row[i]), size));
    const to = Math.min(view.clientWidth * 0.8, Math.round(most + high * 0.9));
    springs({ wide: widths[i] }, ({ wide }) => { widths[i] = Math.round(wide); lay(); }, 14).to({ wide: to });
  }

  // Rows from Python, a part at a time.
  const rowAt = (i) => { const part = parts.get(Math.floor(i / PART)); return part && { cells: part.rows[i % PART], place: part.places ? part.places[i % PART] : i }; };
  function need(which) {
    if (parts.has(which) || asked.has(which) || asked.size > 3) return;
    const of = about;
    asked.add(which);
    call("rows", { result_id: about.id, first: which * PART, count: PART }).then((part) => {
      if (of !== about) return;
      parts.set(which, part);
      for (const old of parts.keys()) { if (parts.size <= KEEP) break; if (Math.abs(old - which) > KEEP / 2) parts.delete(old); }
    }, () => {}).finally(() => { if (of === about) { asked.delete(which); draw(true); } });
  }

  function make() {
    const row = h("div.table-row", { role: "row" });
    if (changes) row.append(h("div.table-sign"));
    for (let i = 0; i < widths.length; i += 1) {
      const cell = h("div.table-cell", { role: "gridcell", data: { kind: about.kinds[i] } });
      if (pairs[i] != null) { cell.classList.add("is-pair"); cell.style.setProperty("--was", `${pairs[i]}px`); }
      if (boxes[i]) cell.style.setProperty("--box", `${boxes[i]}px`);
      row.append(cell);
    }
    return row;
  }
  const put = (cell, text) => { if (text == null) { cell.dataset.null = ""; cell.textContent = "NULL"; } else { delete cell.dataset.null; cell.textContent = clean(text); } };
  function fill(row, i) {
    const data = rowAt(i);
    row.toggleAttribute("data-wait", !data);
    row.setAttribute("aria-rowindex", i + 2);
    if (!data) { need(Math.floor(i / PART)); if (row.filled !== null) { row.filled = null; for (const cell of row.children) { cell.textContent = ""; delete cell.dataset.null; } } return; }
    if (row.filled === data.cells) return;
    row.filled = data.cells; row.place = data.place;
    if (!changes) { data.cells.forEach((text, k) => put(row.children[k], text)); return; }
    const [kind, was, is] = data.cells;
    row.dataset.change = kind;
    row.children[0].textContent = kind === "added" ? "+" : "";
    about.names.forEach((_, k) => {
      const cell = row.children[k + 1], a = was?.[k], b = is?.[k];
      delete cell.dataset.turns;
      if (pairs[k] != null && kind === "changed" && a !== b) {
        const old = h("span.was"), next = h("span.is");
        put(old, a); put(next, b);
        cell.replaceChildren(old, h("i.path"), next);
        cell.dataset.turns = ""; delete cell.dataset.null;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        pen.font = `500 ${0.95 * rem}px ${getComputedStyle(view).fontFamily}`;
        const long = Math.min(pairs[k], wide(a, 0.95 * rem));
        cell.style.setProperty("--far", `${2.6 * rem + (about.kinds[k] === "number" ? long : pairs[k])}px`);
        // Whole numbers count from the old value to the new one on their way.
        next.count = /^-?\d{1,12}$/.test(a ?? "") && /^-?\d{1,12}$/.test(b ?? "") ? [Number(a), Number(b)] : null;
      } else put(cell, kind === "removed" ? a : b);
    });
    turn(row, i);
  }

  // How far a changed row is on its way from before to after.
  function turn(row, i) {
    const first = Math.floor(view.scrollTop / high), late = Math.min(0.55, 0.055 * Math.max(0, i - first)), p = Math.max(0, Math.min(1, now * (1 + 0.55) - late));
    row.style.setProperty("--p", p.toFixed(4));
    for (const cell of row.querySelectorAll(".is")) if (cell.count) { const [a, b] = cell.count, q = Math.min(1, p * 1.12); cell.textContent = String(q >= 1 ? b : Math.round(a + (b - a) * q)); }
  }
  const going = springs({ p: 0 }, ({ p }) => { now = p; if (changes) for (const [i, row] of live) turn(row, i); api?.onTurn?.(p); }, 2.9);

  let drawnAt = -1;
  function draw(refill) {
    if (!about) return;
    const top = view.scrollTop, tall = view.clientHeight;
    const from = Math.max(0, Math.floor(top / high) - AROUND), to = Math.min(count(), Math.ceil((top + tall) / high) + AROUND);
    if (!refill && from === drawnAt && live.size === to - from) return;
    drawnAt = from;
    for (const [i, row] of live) if (i < from || i >= to) { live.delete(i); if (row.getAnimations().length) row.getAnimations().forEach((one) => one.cancel()); row.remove(); if (spare.length < 60) spare.push(row); }
    const fresh = document.createDocumentFragment();
    for (let i = from; i < to; i += 1) {
      let row = live.get(i);
      if (!row) { row = spare.pop() || make(); row.style.top = `${i * high}px`; live.set(i, row); fresh.append(row); }
      fill(row, i);
    }
    if (fresh.childNodes.length) body.append(fresh);
    light();
  }
  // What was searched for, marked in the rows that can be seen.
  function light() {
    found.clear();
    const want = about.find;
    if (!want || changes) return;
    for (const row of live.values()) for (const cell of row.children) {
      const text = cell.firstChild; if (!text?.data || cell.dataset.null != null) continue;
      const low = text.data.toLowerCase();
      for (let at = low.indexOf(want); at >= 0; at = low.indexOf(want, at + want.length)) found.add(new StaticRange({ startContainer: text, startOffset: at, endContainer: text, endOffset: at + want.length }));
    }
  }

  // The cells that are picked, to copy them.
  function place() {
    mark.toggleAttribute("data-none", !pick);
    if (!pick) return;
    const [r0, r1] = [Math.min(pick.r, pick.r2), Math.max(pick.r, pick.r2)], [c0, c1] = [Math.min(pick.c, pick.c2), Math.max(pick.c, pick.c2)];
    const last = c1 === widths.length - 1 ? body.offsetWidth - lefts[c1] : widths[c1];
    Object.assign(mark.style, { left: `${lefts[c0]}px`, top: `${r0 * high}px`, width: `${lefts[c1] + last - lefts[c0]}px`, height: `${(r1 - r0 + 1) * high}px` });
  }
  function choose(r, c, more) {
    if (!count()) return;
    r = Math.max(0, Math.min(count() - 1, r)); c = Math.max(0, Math.min(widths.length - 1, c));
    pick = more && pick ? { ...pick, r2: r, c2: c } : { r, c, r2: r, c2: c };
    place();
    const top = r * high, tall = view.clientHeight;
    if (top < view.scrollTop) view.scrollTop = top; else if (top + high > view.scrollTop + tall) view.scrollTop = top + high - tall;
    if (lefts[c] < view.scrollLeft) view.scrollLeft = lefts[c]; else if (lefts[c] + widths[c] > view.scrollLeft + view.clientWidth) view.scrollLeft = Math.min(lefts[c], lefts[c] + widths[c] - view.clientWidth);
  }
  const cellAt = (event) => { const box = body.getBoundingClientRect(), x = event.clientX - box.left, r = Math.floor((event.clientY - box.top) / high); let c = lefts.findLastIndex((left) => x >= left); return r >= 0 && r < count() ? [r, Math.max(0, c)] : null; };
  body.addEventListener("pointerdown", (event) => {
    const at = cellAt(event);
    if (!at || event.button === 1) return;
    if (event.button === 2 && pick && at[0] >= Math.min(pick.r, pick.r2) && at[0] <= Math.max(pick.r, pick.r2)) return;
    choose(...at, event.shiftKey);
    if (event.button) return;
    const move = (e) => { const to = cellAt(e); if (to && (to[0] !== pick.r2 || to[1] !== pick.c2)) choose(...to, true); };
    body.setPointerCapture(event.pointerId);
    body.addEventListener("pointermove", move);
    const end = () => { body.removeEventListener("pointermove", move); body.removeEventListener("pointerup", end); body.removeEventListener("pointercancel", end); };
    body.addEventListener("pointerup", end); body.addEventListener("pointercancel", end);
  });
  body.addEventListener("dblclick", (event) => { const at = cellAt(event); if (at) api.onOpen?.(about, ...at); });
  view.addEventListener("keydown", (event) => {
    const page = Math.floor(view.clientHeight / high) - 1, ctrl = event.ctrlKey || event.metaKey, end = pick ? [pick.r2, pick.c2] : [-1, 0];
    const ways = { ArrowDown: [ctrl ? count() : 1, 0], ArrowUp: [ctrl ? -count() : -1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], PageDown: [page, 0], PageUp: [-page, 0], Home: [ctrl ? -count() : 0, -widths.length], End: [ctrl ? count() : 0, widths.length] };
    if (ways[event.key]) { const [r, c] = ways[event.key]; choose(Math.max(0, end[0] + r), end[1] + c, event.shiftKey); }
    else if (ctrl && event.key.toLowerCase() === "c" && pick) copy();
    else if (ctrl && event.key.toLowerCase() === "a" && count()) { pick = { r: 0, c: 0, r2: count() - 1, c2: widths.length - 1 }; place(); }
    else if (event.key === "Enter" && pick) api.onOpen?.(about, pick.r2, pick.c2);
    else if (event.key === "Escape" && pick) { pick = null; place(); event.stopPropagation(); }
    else return;
    event.preventDefault();
  });
  async function copy({ names = false, whole = false, all = false } = {}) {
    const box = all || !pick ? { r0: 0, r1: count() - 1, c0: 0, c1: widths.length - 1 } : { r0: Math.min(pick.r, pick.r2), r1: Math.max(pick.r, pick.r2), c0: whole ? 0 : Math.min(pick.c, pick.c2), c1: whole ? widths.length - 1 : Math.max(pick.c, pick.c2) };
    const columns = []; for (let i = box.c0; i <= box.c1; i += 1) columns.push(i);
    const single = box.r0 === box.r1 && box.c0 === box.c1 && !names, many = box.r1 - box.r0 + 1;
    try {
      const got = single ? await call("cell", { result_id: about.id, row: box.r0, column: box.c0 }) : await call("text", { result_id: about.id, first: box.r0, last: box.r1, columns, names });
      await copyText(Array.isArray(got) ? got.map((one) => one ?? "NULL").join(" → ") : got ?? "NULL");
      note(single ? "Copied" : `${many.toLocaleString("en")} ${many === 1 ? "row" : "rows"} copied`);
    } catch (error) { note(error.message); }
  }
  body.addEventListener("contextmenu", (event) => {
    if (!pick) return;
    event.preventDefault();
    sheet(event, [["Copy", () => copy(), { key: "Ctrl C" }], ["Copy with column names", () => copy({ names: true })], ["Copy whole rows", () => copy({ whole: true, names: true })], null, ["Show the whole value", () => api.onOpen?.(about, pick.r2, pick.c2), { key: "Enter" }]]);
  });

  let wideAt = 0;
  new ResizeObserver(() => { if (!about || !view.clientWidth) return; const rem = Math.round(2.62 * parseFloat(getComputedStyle(document.documentElement).fontSize)); if (rem !== high) { measure(parts.get(Math.floor(drawnAt / PART))?.rows || []); for (const [i, row] of live) row.style.top = `${i * high}px`; } else if (view.clientWidth !== wideAt) lay(); wideAt = view.clientWidth; draw(true); tellLay(); }).observe(view);

  api = {
    node, view, body, copy, going,
    get about() { return about; },
    get picked() { return pick; },
    // Another result. `first` are its first rows, which came along with it.
    show(next, first) {
      about = next; changes = Boolean(next.changes); parts = new Map(first ? [[0, first]] : []); asked = new Set(); pick = null; drawnAt = -1;
      for (const row of live.values()) row.remove();
      live.clear(); spare = [];
      node.toggleAttribute("data-changes", changes);
      view.scrollTop = view.scrollLeft = 0;
      heading(); measure((first?.rows || []).slice(0, PART)); draw(true);
    },
    // The rows come in one after the other.
    come({ delay = 0 } = {}) { let n = 0; const all = [...live].sort((a, b) => a[0] - b[0]).filter(([i]) => (i + 1) * high > view.scrollTop); const gap = Math.min(34, 520 / Math.max(1, all.length)); enter(head, { y: 0, delay }); for (const [, row] of all) enter(row, { y: 18, long: 1100, delay: delay + 60 + gap * n++ }); },
    // The same rows in another order, or fewer of them: those that stay glide to their new places.
    async arrange(next) {
      const was = new Map([...live].map(([i, row]) => [row.place, i * high - view.scrollTop]));
      about = next; parts = new Map(); asked = new Set(); pick = null;
      const part = await call("rows", { result_id: next.id, first: 0, count: PART });
      if (about !== next) return;
      parts.set(0, part);
      for (const row of live.values()) row.remove();
      spare = [...live.values(), ...spare].slice(0, 60); live.clear(); drawnAt = -1;
      view.scrollTop = 0;
      signs(); lay(); draw(true);
      let n = 0;
      for (const [i, row] of [...live].sort((a, b) => a[0] - b[0])) {
        const from = was.get(row.place), delay = Math.min(260, 14 * n++);
        if (from != null) glide(row, 0, from - i * high, { long: 950, delay: delay * 0.4 }); else enter(row, { y: 22, long: 900, delay: 40 + delay });
      }
    },
    // From before (0) to after (1).
    play(to, at) { going.to({ p: to }, at); },
    get turned() { return now; },
    draw, tellLay,
  };
  return api;
}
