// The small things every app needs: words to choose from, a scrollbar, something said over the page,
// menus, a word about a button, notes, a search, and numbers that move.
import { pasteText, copyText } from "./bridge.js";
import { announce, h, later } from "./dom.js";
import { icon } from "./icons.js";
import { EASE, enter, enterAll, leave, quiet } from "./motion.js";

// One of a few, with a line that glides under the one that is chosen.
//   choice([["rows", "Rows"], ["structure", "Structure"]], "rows", (id) => …)
export function choice(list, at, chosen, props = {}) {
  const line = h("i", { "aria-hidden": "true" });
  const buttons = new Map(list.map(([id, label]) => [id, h("button", { type: "button", onClick: () => { if (node.at !== id) { node.set(id); chosen(id); } } }, label)]));
  const node = h("div.choice", { role: "group", ...props }, ...buttons.values(), line);
  const place = () => {
    const one = buttons.get(node.at);
    if (!one || !node.isConnected) return;
    line.style.setProperty("--from", `${one.offsetLeft}px`);
    line.style.setProperty("--long", one.offsetWidth);
  };
  node.set = (id) => { node.at = id; for (const [name, one] of buttons) one.setAttribute("aria-pressed", String(name === id)); place(); };
  node.button = (id) => buttons.get(id);
  new ResizeObserver(place).observe(node);
  document.fonts.ready.then(place);
  node.set(at);
  return node;
}

// scrolls(node) gives it a scrollbar of our own. The host is the element around it.
export function scrolls(node, { host = node.parentElement, ways = ["down"], onScroll } = {}) {
  node.classList.add("scrolls");
  const bars = ways.map((way) => {
    const thumb = h("i"), bar = h("div.scroll-bar", { data: { way }, "aria-hidden": "true" }, thumb), down = way === "down";
    const sizes = () => (down ? [node.clientHeight, node.scrollHeight, node.scrollTop, bar.clientHeight] : [node.clientWidth, node.scrollWidth, node.scrollLeft, bar.clientWidth]);
    let fade = 0;
    const draw = (moved) => {
      const [seen, all, at, room] = sizes();
      bar.toggleAttribute("data-none", all <= seen + 1);
      const long = Math.max(34, (room * seen) / all), off = ((room - long) * at) / Math.max(1, all - seen);
      thumb.style[down ? "height" : "width"] = `${long}px`;
      thumb.style.transform = down ? `translateY(${off}px)` : `translateX(${off}px)`;
      if (moved) { bar.dataset.on = ""; clearTimeout(fade); fade = setTimeout(() => delete bar.dataset.on, 900); }
    };
    bar.addEventListener("pointerdown", (event) => {
      const [seen, all, , room] = sizes(), long = thumb[down ? "offsetHeight" : "offsetWidth"], box = bar.getBoundingClientRect(), inside = thumb.getBoundingClientRect();
      const at = down ? event.clientY : event.clientX, from = down ? inside.top : inside.left, start = down ? box.top : box.left;
      const hold = at >= from && at <= from + long ? at - from : long / 2;
      const move = (e) => { const to = (((down ? e.clientY : e.clientX) - start - hold) / Math.max(1, room - long)) * (all - seen); if (down) node.scrollTop = to; else node.scrollLeft = to; };
      event.preventDefault();
      bar.setPointerCapture(event.pointerId); bar.dataset.held = "";
      move(event);
      bar.onpointermove = move;
      bar.onpointerup = bar.onpointercancel = () => { delete bar.dataset.held; bar.onpointermove = null; };
    });
    host.append(bar);
    return { bar, draw };
  });
  const draw = (moved) => bars.forEach((one) => one.draw(moved));
  node.addEventListener("scroll", () => { draw(true); onScroll?.(); }, { passive: true });
  const eye = new ResizeObserver(() => draw());
  eye.observe(node);
  for (const child of node.children) eye.observe(child);
  new MutationObserver(() => { for (const child of node.children) eye.observe(child); draw(); }).observe(node, { childList: true });
  if (getComputedStyle(host).position === "static") host.style.position = "relative";
  return { draw, bars: bars.map((one) => one.bar) };
}

// Something over the page. The Escape key and a click beside it close it, and the keyboard stays inside.
const layers = [];
export function over(content, { kind = "veil", onClose, focus } = {}) {
  const before = document.activeElement;
  const node = h(`div.${kind}`, { data: { over: "" } }, content);
  let open = true;
  const close = (why) => {
    if (!open) return;
    open = false;
    layers.splice(layers.indexOf(layer), 1);
    node.dataset.out = "";
    node.inert = true;
    leave(content, { y: 14, long: 280, keep: true });
    later(320, () => node.remove());
    if (before?.isConnected) before.focus({ preventScroll: true });
    onClose?.(why);
  };
  const layer = { close, node };
  node.addEventListener("pointerdown", (event) => { if (event.target === node) close(); });
  node.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const all = [...node.querySelectorAll("button, input, textarea, [tabindex='0']")].filter((one) => !one.disabled && one.offsetParent);
    if (!all.length) return;
    const first = all[0], last = all[all.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  document.body.append(node);
  layers.push(layer);
  enter(content, { y: 26, long: 900 });
  const target = typeof focus === "string" ? node.querySelector(focus) : focus || node.querySelector("button, input");
  target?.focus({ preventScroll: true });
  return layer;
}
export const isCovered = () => layers.length > 0;
addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !layers.length || event.defaultPrevented) return;
  event.preventDefault(); event.stopImmediatePropagation();
  layers[layers.length - 1].close();
}, true);

// A question before something that cannot be undone. Answers true or false.
export function ask({ title, text, yes, no = "Cancel", more }) {
  return new Promise((done) => {
    let answer = false;
    const sure = h("button.pill.is-still", { type: "button", onClick: () => { answer = true; layer.close(); } }, yes);
    const back = h("button.pill.is-still.is-soft", { type: "button", onClick: () => layer.close() }, no);
    const content = h("div.ask", { role: "alertdialog", "aria-modal": "true", "aria-label": title }, h("h2", null, title), ...[].concat(text || []).map((one) => (typeof one === "string" ? h("p", null, one) : one)), more, h("div.pills", null, sure, back));
    const layer = over(content, { focus: back, onClose: () => done(answer) });
  });
}

// A short list at a place on the screen, or under an element.
//   sheet(event, [["Copy", () => …, { icon: "copy", key: "Ctrl C", off: false }], null, …])
let sheetOpen = null;
export function sheet(where, items, { wide } = {}) {
  sheetOpen?.();
  const before = document.activeElement;
  const buttons = [];
  const node = h("div.sheet.scrolls", { role: "menu", data: { over: "" } }, ...items.map((item) => {
    if (!item) return h("hr");
    const [label, run, { icon: sign, key, off } = {}] = item;
    const one = h("button", { type: "button", role: "menuitem", tabIndex: -1, disabled: Boolean(off), onClick: () => { close(); run(); } }, sign && icon(sign), h("span", null, label), key && h("kbd", null, key));
    if (!off) buttons.push(one);
    return one;
  }));
  const close = () => {
    if (sheetOpen !== close) return;
    sheetOpen = null;
    removeEventListener("pointerdown", outside, true); removeEventListener("keydown", keys, true); removeEventListener("blur", close); removeEventListener("resize", close);
    leave(node, { y: -6, long: 160 });
    if (before?.isConnected) before.focus({ preventScroll: true });
  };
  const outside = (event) => { if (!node.contains(event.target)) close(); };
  const keys = (event) => {
    const at = buttons.indexOf(document.activeElement);
    if (event.key === "Escape" || event.key === "Tab") close();
    else if (event.key === "ArrowDown") buttons[(at + 1) % buttons.length]?.focus();
    else if (event.key === "ArrowUp") buttons[(at - 1 + buttons.length) % buttons.length]?.focus();
    else if (event.key === "Home") buttons[0]?.focus();
    else if (event.key === "End") buttons[buttons.length - 1]?.focus();
    else if (event.key !== "Enter" && event.key !== " ") return;
    else return;
    event.preventDefault(); event.stopImmediatePropagation();
  };
  document.body.append(node);
  if (wide) node.style.minWidth = `${wide}px`;
  const { offsetWidth: w, offsetHeight: t } = node;
  let x, y;
  if (where instanceof Element) { const box = where.getBoundingClientRect(); x = box.left; y = box.bottom + 6; if (y + t > innerHeight - 8) y = box.top - t - 6; } else { x = where.clientX; y = where.clientY; if (y + t > innerHeight - 8) y -= t; }
  node.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
  node.style.top = `${Math.max(8, Math.min(y, innerHeight - t - 8))}px`;
  sheetOpen = close;
  addEventListener("pointerdown", outside, true); addEventListener("keydown", keys, true); addEventListener("blur", close); addEventListener("resize", close);
  enter(node, { y: -8, long: 420 });
  if (!(where instanceof Element) || where.matches(":focus-visible")) buttons[0]?.focus({ preventScroll: true });
  return close;
}

// The usual things for a field to write in, on the right button.
addEventListener("contextmenu", (event) => {
  const field = event.target.closest?.("input, textarea");
  if (!field || event.defaultPrevented) return;
  const some = field.selectionStart !== field.selectionEnd, secret = field.type === "password";
  const put = (text) => { field.focus(); document.execCommand("insertText", false, text); };
  sheet(event, [
    ["Cut", () => { copyText(field.value.slice(field.selectionStart, field.selectionEnd)); put(""); }, { key: "Ctrl X", off: !some || field.readOnly || secret }],
    ["Copy", () => copyText(field.value.slice(field.selectionStart, field.selectionEnd)), { key: "Ctrl C", off: !some || secret }],
    ["Paste", async () => put(await pasteText()), { key: "Ctrl V", off: field.readOnly }],
    null,
    ["Select all", () => { field.focus(); field.select(); }, { key: "Ctrl A", off: !field.value }],
  ]);
}, true);

// data-tip="…" on anything says a word about it. In a list, data-tip-at="end" keeps it on its own line.
let tip = null, tipTimer = 0, tipFor = null;
const untip = () => { clearTimeout(tipTimer); tipFor = null; if (tip) { leave(tip, { y: 0, long: 120 }); tip = null; } };
function showTip(target) {
  const text = target.dataset.tip;
  if (!text || !target.isConnected) return;
  tip = h("div.tip", { role: "tooltip" }, text);
  document.body.append(tip);
  if (tip.offsetHeight > 40) tip.dataset.long = "";
  const box = target.getBoundingClientRect(), { offsetWidth: w, offsetHeight: t } = tip;
  if (target.dataset.tipAt === "end") {
    Object.assign(tip.style, { left: `${Math.min(box.right, innerWidth) - w - 10}px`, top: `${box.top + (box.height - t) / 2}px` });
    enter(tip, { x: 6, y: 0, long: 380 });
    return;
  }
  const above = box.bottom + t + 14 > innerHeight;
  // Under the middle of a button, but under the beginning of a whole line.
  tip.style.left = `${Math.max(8, Math.min(box.width > w * 1.3 ? box.left : box.left + box.width / 2 - w / 2, innerWidth - w - 8))}px`;
  tip.style.top = `${above ? box.top - t - 8 : box.bottom + 8}px`;
  enter(tip, { y: above ? 5 : -5, long: 380 });
}
addEventListener("pointerover", (event) => {
  const target = event.target.closest?.("[data-tip]");
  if (target === tipFor) return;
  const quick = Boolean(tip);
  untip();
  if (target && event.pointerType !== "touch") { tipFor = target; tipTimer = setTimeout(showTip, quick ? 60 : 480, target); }
});
addEventListener("focusin", (event) => { const target = event.target.closest?.("[data-tip]"); untip(); if (target?.matches(":focus-visible")) { tipFor = target; tipTimer = setTimeout(showTip, 480, target); } });
["pointerdown", "keydown", "wheel", "blur"].forEach((name) => addEventListener(name, untip, { capture: true, passive: true }));

// What just happened, at the foot of the window.
let notes = null;
export function note(text, { action, onAction, long = 3200 } = {}) {
  notes ||= document.body.appendChild(h("div.notes"));
  for (const old of notes.children) if (old.dataset.leaving == null) leave(old, { y: -8 });
  const node = h("div.note", null, h("span", null, text), action && h("button", { type: "button", onClick: () => { onAction(); leave(node, { y: 10 }); } }, action));
  notes.append(node);
  enter(node, { y: 24, long: 800 });
  announce(text);
  const timer = later(action ? long * 2 : long, () => leave(node, { y: 10 }));
  return () => { timer(); leave(node, { y: 10 }); };
}

// A search over everything, with Ctrl and K. `list` gives { name, about, words, run }.
export function finder({ list, hint = "Search", empty = "Nothing found" }) {
  let open = null;
  const score = (one, text) => {
    const name = one.name.toLowerCase(), all = `${name} ${(one.about || "").toLowerCase()} ${(one.words || "").toLowerCase()}`;
    if (name === text) return 0;
    if (name.startsWith(text)) return 1;
    if (name.split(/\s+/).some((word) => word.startsWith(text))) return 2;
    if (text.split(/\s+/).every((word) => all.includes(word))) return 3;
    return -1;
  };
  function show() {
    if (open) return;
    let found = [], at = 0;
    const input = h("input", { type: "text", placeholder: hint, "aria-label": hint, spellcheck: "false", autocomplete: "off" });
    const rows = h("div.find-found.scrolls", { role: "listbox" });
    const line = h("div.find-line", null, icon("search"), input);
    const box = h("div.find-box", null, line, rows);
    const point = (to) => { at = (to + found.length) % Math.max(1, found.length); [...rows.children].forEach((row, i) => { row.toggleAttribute("data-at", i === at); }); rows.children[at]?.scrollIntoView({ block: "nearest" }); };
    const draw = (first) => {
      const text = input.value.trim().toLowerCase();
      const all = list();
      found = (text ? all.map((one, i) => [score(one, text), i, one]).filter(([n]) => n >= 0).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , one]) => one) : all).slice(0, 40);
      rows.replaceChildren(...(found.length ? found.map((one, i) => h("button", { type: "button", role: "option", tabIndex: -1, onPointermove: () => { if (at !== i) point(i); }, onClick: () => take(one) }, h("strong", null, one.name), one.about && h("span", null, one.about))) : [h("p", null, empty)]));
      point(0);
      if (first) enterAll(rows.children, { y: 10, long: 550, step: 28 });
    };
    const take = (one) => { layer.close(); one.run(); };
    input.addEventListener("input", () => draw());
    box.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") point(at + 1); else if (event.key === "ArrowUp") point(at - 1); else if (event.key === "Enter") { if (found[at]) take(found[at]); } else return;
      event.preventDefault();
    });
    const layer = open = over(box, { focus: input, kind: "veil.find", onClose: () => { open = null; } });
    if (!quiet()) line.animate([{ clipPath: "inset(0 44% round 99px)" }, { clipPath: "inset(0 0% round 99px)" }], { duration: 650, easing: EASE });
    draw(true);
  }
  addEventListener("keydown", (event) => { if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") { event.preventDefault(); if (open) open.close(); else show(); } });
  return show;
}

// A number whose figures roll from the old one to the new one. Only those that are different move.
export function rolls(text = "", props) {
  const node = h("span.rolls", props);
  let now = "";
  node.set = (next, { up = true, plain = false } = {}) => {
    next = String(next);
    if (next === now) return;
    const was = now; now = next;
    node.setAttribute("aria-label", next);
    const shift = next.length - was.length; // figures are compared from the right
    const cells = [...next].map((sign, i) => {
      const old = was[i - shift];
      const cell = h("b", { "aria-hidden": "true" }, sign);
      if (!plain && was && old !== sign && !quiet() && node.isConnected) {
        const way = up ? 1 : -1;
        cell.animate([{ transform: `translateY(${0.62 * way}em)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 720, easing: EASE, delay: Math.min(120, (next.length - i) * 12), fill: "backwards" });
      }
      return cell;
    });
    node.replaceChildren(...cells);
  };
  node.set(text);
  return node;
}
