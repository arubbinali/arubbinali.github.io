// Quadratic, cubic and quartic equations on one page. The numbers are changed right in the equation:
// by typing, by dragging them, or with the arrow keys.
import { call, copyText } from "../shared/js/bridge.js";
import { announce, h, settled } from "../shared/js/dom.js";
import { enter, enterAll } from "../shared/js/motion.js";
import { choice, note, scrolls } from "../shared/js/parts.js";
import { math, plain } from "./math.js";
import { plot, told } from "./plot.js";

const WAYS = ["quadratic", "cubic", "quartic"], LETTERS = "abcde", SMALL = ["", "x", "x²", "x³", "x⁴"], INDEX = "₀₁₂₃₄";
const FIRST = { quadratic: ["1", "−1", "−6"], cubic: ["1", "−1", "−4", "4"], quartic: ["1", "0", "−5", "0", "4"] };
const MANY = { 2: "twice", 3: "three times", 4: "four times" };

export function equation(tool, first) {
  let at = first, texts = { ...FIRST, ...tool.chosen.equation }, turn = 0, was = "";
  const degree = () => WAYS.indexOf(at) + 2;
  const picture = plot(tool, {});
  const ways = choice(WAYS.map((id) => [id, tool_name(id)]), at, (id) => tool.open(id), { "aria-label": "Degree" });
  const line = h("div.eq-line", { role: "group", "aria-label": "The equation" }), hint = h("p.eq-hint", null, "Drag a number, type it, or use the arrow keys."), wrong = h("p.eq-wrong", { role: "alert" });
  const remark = h("p.eq-note"), kind = h("h2.eq-kind", { "aria-live": "polite" }), roots = h("div.eq-roots", { role: "list" }), factored = h("p.eq-factored"), more = h("h2.eq-more", null, "Step by step"), steps = h("ol.eq-steps");
  const text = h("div.eq-text", null, line, hint, wrong, remark, kind, roots, factored, more, steps), hold = h("div.eq-hold", null, text), left = h("div.eq-left", null, ways, h("div.eq-frame", null, hold));
  const node = h("div.tool-body.eq", null, left, picture.head, picture.node);
  scrolls(hold);

  // One number of the equation: its sign, its size, and what it belongs to.
  let numbers = [];
  function build() {
    numbers = Array.from({ length: degree() + 1 }, (_, i) => number(i));
    line.dataset.degree = degree();
    line.replaceChildren(...numbers.map((one) => one.node), h("span.eq-zero", null, "= 0"));
    numbers.forEach((one, i) => one.show(texts[at][i] ?? "0"));
    hint.append(); // stays where it is
  }
  function number(i) {
    const top = degree() - i, letter = LETTERS[i], sign = h("button.eq-sign", { type: "button", "aria-label": `Change the sign of ${letter}`, onClick: () => { flip(); send(); } });
    const input = h("input", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": `${letter}, the number ${top ? `with ${SMALL[top]}` : "alone"}` });
    const node = h("span.eq-number", null, sign, h("span.eq-value", null, input), top > 0 && h("span.eq-x", null, SMALL[top]));
    let less = false;
    const wide = () => { input.style.width = `${measure(input.value || "0", input)}px`; };
    const draw = () => { sign.textContent = less ? "−" : i ? "+" : ""; sign.toggleAttribute("data-none", !i && !less); input.placeholder = "0"; wide(); node.toggleAttribute("data-zero", !input.value || Number(input.value) === 0); };
    const flip = () => { less = !less; draw(); };
    const one = {
      node, input, i,
      get text() { const what = input.value.trim(); return !what ? "0" : less ? (/^[\d.]+$/.test(what) ? `−${what}` : `−(${what})`) : what; },
      show(next) { next = String(next).replace(/^-/, "−"); less = next.startsWith("−"); let rest = less ? next.slice(1) : next; if (/^\([^()]*\)$/.test(rest)) rest = rest.slice(1, -1); if (Number(rest) === 0) less = false; if (document.activeElement !== input || input.value !== rest) input.value = rest; draw(); },
      wrong(on) { node.toggleAttribute("data-wrong", on); },
      draw,
    };
    input.addEventListener("input", () => {
      // A sign in front belongs to the sign in front.
      const lead = /^\s*([+\-−])/.exec(input.value);
      if (lead) { const place = input.selectionStart - lead[0].length; less = lead[1] !== "+"; input.value = input.value.slice(lead[0].length); input.setSelectionRange(Math.max(0, place), Math.max(0, place)); }
      draw(); send();
    });
    const push = (step) => { const now = Number(one.text.replace("−", "-")); if (!Number.isFinite(now)) return; const digits = Math.max(places(step), places(now)); one.show((now + step).toFixed(Math.min(6, digits)).replace(/^-0(\.0+)?$/, "0")); input.select(); send(); };
    input.addEventListener("keydown", (event) => {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); push((event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 10 : event.altKey ? 0.1 : 1)); }
      else if (event.key === "Backspace" && less && input.selectionStart === 0 && input.selectionEnd === 0) { event.preventDefault(); flip(); send(); }
      else if (event.key === "Enter") { const next = numbers[i + 1] || numbers[0]; next.input.focus(); next.input.select(); }
    });
    input.addEventListener("focus", () => { if (!held) input.select(); });
    input.addEventListener("blur", () => { if (less && Number(input.value) === 0) { less = false; draw(); send(); } });
    // Dragged sideways it changes, pressed and let go of it is written in.
    let held = null;
    node.addEventListener("pointerdown", (event) => { if (event.button || event.target === sign || document.activeElement === input) return; event.preventDefault(); held = { x: event.clientX, from: Number(one.text.replace("−", "-")), moved: false }; node.setPointerCapture(event.pointerId); });
    node.addEventListener("pointermove", (event) => {
      if (!held) return;
      const dx = event.clientX - held.x;
      if (!held.moved && Math.abs(dx) < 4) return;
      if (!Number.isFinite(held.from)) return;
      if (!held.moved) { held.moved = true; node.dataset.held = ""; document.documentElement.dataset.dragging = ""; document.activeElement?.blur?.(); }
      const step = event.shiftKey ? 1 : event.altKey ? 0.01 : 0.1, next = Math.round((held.from + Math.sign(dx) * Math.max(0, Math.abs(dx) - 4) * (step / 6)) / step) * step;
      one.show(next.toFixed(places(step)).replace(/\.?0+$/, "").replace(/^-?$/, "0").replace(/^-0$/, "0")); send();
    });
    const drop = () => { if (held && !held.moved) input.focus(); if (held?.moved) { delete node.dataset.held; delete document.documentElement.dataset.dragging; } held = null; };
    node.addEventListener("pointerup", drop); node.addEventListener("pointercancel", drop);
    return one;
  }

  const store = settled(500, () => tool.keep("equation", { ...tool.chosen.equation, [at]: texts[at] }));
  async function send(fast = false) {
    const mine = (turn += 1), now = numbers.map((one) => one.text);
    texts = { ...texts, [at]: now };
    store();
    const quick = now.map((one) => Number(one.replaceAll("−", "-").replaceAll(",", "")));
    if (quick.every(Number.isFinite)) picture.set(quick, fast);
    const found = await call("solve", { c: now }).catch((error) => ({ wrong: error.message }));
    if (mine !== turn) return;
    numbers.forEach((one) => one.wrong(Boolean(found.wrong) && found.which === one.i));
    if (found.wrong) { wrong.textContent = found.open && document.activeElement === numbers[found.which]?.input ? "" : found.wrong; text.dataset.old = ""; return; }
    wrong.textContent = "";
    delete text.dataset.old;
    found.roots.forEach((one, n) => { one.n = n; one.short = one.real ? told(one.re, Math.abs(one.re) >= 100 ? 0.1 : 0.001) : complex(one); });
    picture.set(found.c, fast);
    picture.about(found, fast);
    tell(found);
  }
  const complex = ({ re, im }) => `${Math.abs(re) < 1e-9 ? "" : `${told(re, 0.01)} `}${im < 0 ? "−" : re && Math.abs(re) >= 1e-9 ? "+" : ""}${Math.abs(re) < 1e-9 ? "" : " "}${told(Math.abs(im), 0.01) === "1" ? "" : told(Math.abs(im), 0.01)}i`;

  function tell(found) {
    if (remark.textContent !== (found.note || "")) { remark.textContent = found.note || ""; if (found.note) enter(remark, { y: 8, long: 600 }); }
    const again = kind.textContent !== found.kind;
    if (again) { kind.textContent = found.kind; enter(kind, { y: 10, long: 700 }); }
    const rows = found.roots.map((one, n) => {
      const name = found.roots.length > 1 ? `x${INDEX[n + 1]}` : "x", exact = one.math && plain(one.math) !== plain(one.near || []);
      const row = h("button.eq-root", { type: "button", role: "listitem", "data-tip": "Copy", "data-tip-at": "end", onClick: () => { copyText(plain(one.near || one.math).replaceAll("−", "-")); note(`${name} is copied`); }, onPointerenter: () => picture.light(n), onPointerleave: () => picture.light(-1), onFocus: () => picture.light(n), onBlur: () => picture.light(-1) },
        h("span.eq-name", null, name), h("span.eq-is", null, one.math || one.sure ? "=" : "≈"), exact ? math(one.math) : math(one.near || one.math), exact && one.near && h("span.eq-near", null, one.sure ? "= " : "≈ ", math(one.near)), one.times > 1 && h("span.eq-times", null, MANY[one.times]));
      return row;
    });
    const fresh = rows.length !== roots.children.length;
    roots.replaceChildren(...rows);
    if (fresh) enterAll(rows, { y: 14, step: 60, long: 900 });
    factored.replaceChildren(...(found.factored ? [math(found.factored)] : []));
    // How it is solved, once the numbers have come to rest.
    const now = JSON.stringify(found.steps);
    if (now === was) { delete steps.dataset.old; explain.off(); return; }
    if (steps.children.length) steps.dataset.old = "";
    explain(found, now);
  }
  const explain = settled(160, (found, now) => {
    was = now;
    delete steps.dataset.old;
    more.toggleAttribute("data-none", !found.steps.length);
    const all = found.steps.map((one) => h("li", null, h("p", null, one.say), (one.lines || []).map((each) => math(each, "div.math"))));
    steps.replaceChildren(...all);
    enterAll(all, { y: 12, step: 40, long: 800 });
    announce(found.kind);
  });

  const page = {
    name: "equation", node, calm: [[left, 0.9]],
    parts: () => [ways, line, hint, kind, roots, more, steps, picture.head],
    figure: () => picture.figure(),
    come() { picture.begin(); build(); picture.measure(); send(true); },
    fit() { numbers.forEach((one) => one.draw()); picture.measure(); },
    go() { picture.end(); store.off(); tool.keep("equation", { ...tool.chosen.equation, [at]: texts[at] }); },
    focus: () => numbers[0].input.focus(),
    // From one degree to the next: the numbers of this one are there again.
    turn(id) { at = id; ways.set(id); was = ""; picture.free(); picture.begin(); build(); enterAll(line.children, { y: 16, step: 30, long: 800 }); hold.scrollTop = 0; send(); },
    escape() { const one = document.activeElement; if (one?.closest?.(".eq-number") || one === picture.node) { one.blur(); return true; } return false; },
  };
  picture.node.page = page;
  return page;
}
const tool_name = (id) => id[0].toUpperCase() + id.slice(1);
const places = (x) => (String(x).split(".")[1] || "").length;
// How wide a number is with figures that are all equally wide, so that nothing trembles while it is dragged.
const ruler = h("span", { "aria-hidden": "true", style: { position: "absolute", visibility: "hidden", "white-space": "pre", top: "0", left: "0" } });
function measure(text, node) { if (!ruler.isConnected) document.body.append(ruler); const { fontSize, fontWeight, letterSpacing } = getComputedStyle(node); Object.assign(ruler.style, { fontSize, fontWeight, letterSpacing, fontFeatureSettings: '"tnum", "lnum"' }); ruler.textContent = text; return ruler.getBoundingClientRect().width + 2; }
