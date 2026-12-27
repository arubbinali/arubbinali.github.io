// The calculator: one line for whole expressions, what it would be below it, and what was worked out
// before above it. The keys are rings of dust.
import { call, copyText } from "../shared/js/bridge.js";
import { announce, h, settled, svg } from "../shared/js/dom.js";
import { enter, enterAll, glide, leave, quiet } from "../shared/js/motion.js";
import { note, scrolls, sheet } from "../shared/js/parts.js";
import { fractionOf, math, number, raised, typed, written } from "./math.js";
import { boxOf } from "./place.js";

const DELETE = "delete", CLEAR = "clear", EQUALS = "equals";
// Label, what it writes, and how it is read aloud.
const KEYS = [["("], [")"], ["%"], [DELETE, DELETE, "Delete the last sign"], ["C", CLEAR, "Clear"], ["7"], ["8"], ["9"], ["÷", "÷", "divided by"], ["√", "√(", "square root"], ["4"], ["5"], ["6"], ["×", "×", "times"], [["x", ["sup", ["y"]]], "^", "to the power of"], ["1"], ["2"], ["3"], ["−", "−", "minus"], ["x²", "²", "squared"], ["0"], [".", ".", "point"], ["π", "π", "pi"], ["+", "+", "plus"], ["=", EQUALS, "equals"]];
const WORDS = [["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["ln", "ln("], ["log", "log("], ["e", "e"], ["!", "!", "factorial"], ["°", "°", "degrees"], ["Ans", "Ans", "the last answer"]];
const TRY = ["2(3 + 4)²", "200 + 10%", "sin(30°) + √2"];
const SIGNS = { "*": "×", "/": "÷", "-": "−" };
const pretty = (text) => text.replace(/[*/-]/g, (one) => SIGNS[one]).replace(/\^(\d{1,4})(?![\d.^])/g, (_, n) => raised(n)).replace(/\s+/g, " ").replace(/(?<=[\d)!%°²³⁰-⁹πes])\s*([+−×÷])\s*/g, " $1 ");

export function calculator(tool) {
  let lines = [], fresh = null, turn = 0, back = 0, nth = 0, hits = 0;
  const input = h("input.calc-in", { type: "text", spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": "What to work out", inputmode: "text" });
  const mark = h("div.calc-mark", { "aria-hidden": "true" }), ghost = h("span.calc-hint", { "aria-hidden": "true" }, "0");
  const answer = h("output.calc-is", { "aria-live": "off" }), wrong = h("p.calc-wrong", { role: "alert" });
  const roll = h("div.calc-roll", { role: "list", "aria-label": "What was worked out" }), hold = h("div.calc-hold", null, roll);
  const empty = h("div.calc-try", null, h("p", null, "Whole expressions, with brackets, percent and roots. For example"), h("div", null, TRY.map((one) => h("button", { type: "button", onClick: () => put(one) }, one))));
  const clear = h("button.word.calc-clear", { type: "button", onClick: forget }, "Clear history");
  const left = h("div.calc-left", null, h("div.calc-past", null, hold, empty), h("div.calc-now", null, h("div.calc-field", null, mark, ghost, input), h("div.calc-under", null, answer, wrong)));
  const keys = h("div.calc-keys", { role: "group", "aria-label": "Keys" }, KEYS.map(([label, writes = label, says], i) => {
    const one = h("button", { type: "button", tabIndex: i ? -1 : 0, "aria-label": says || null, data: { key: writes }, onClick: () => press(writes) }, label === DELETE ? erase() : typeof label === "string" ? label : math(label));
    return one;
  }));
  const words = h("div.calc-words", { role: "group", "aria-label": "Functions" }, WORDS.map(([label, writes, says], i) => h("button", { type: "button", tabIndex: i ? -1 : 0, "aria-label": says || null, onClick: () => press(writes) }, label)));
  const node = h("div.tool-body.calc", null, left, h("div.calc-right", null, words, keys));
  // The line keeps the keyboard, whatever is clicked.
  for (const one of [keys, words]) {
    one.addEventListener("pointerdown", (event) => event.preventDefault());
    one.addEventListener("keydown", (event) => {
      const all = [...one.children], i = all.indexOf(document.activeElement), wide = one === keys ? 5 : 1, step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: wide, ArrowUp: -wide }[event.key];
      if (!step || i < 0) return;
      event.preventDefault();
      const next = all[i + step];
      if (next) { all[i].tabIndex = -1; next.tabIndex = 0; next.focus(); }
    });
  }
  scrolls(hold);

  // What is typed
  function put(text, at = text.length) { input.value = text; input.setSelectionRange(at, at); fresh = null; changed(); input.focus({ preventScroll: true }); }
  function type(text) {
    const { selectionStart: from, selectionEnd: to, value } = input;
    if (fresh && from === value.length) {
      // After a result an operator goes on with it, and anything else begins again. What has more
      // figures than are shown goes on as Ans, which is exact.
      const goes = /^[+−×÷^!%²°]/.test(text);
      put(goes ? (fresh.exact || fresh.fraction ? fresh.plain.replace("-", "−") : "Ans") + text : text);
      return;
    }
    put(value.slice(0, from) + text + value.slice(to), from + text.length);
  }
  function press(what) {
    hit(KEYS.findIndex(([label, writes = label]) => writes === what));
    if (what === EQUALS) take();
    else if (what === CLEAR) put("");
    else if (what === DELETE) { const { selectionStart: from, selectionEnd: to, value } = input; if (fresh) put(""); else if (from !== to) put(value.slice(0, from) + value.slice(to), from); else if (from) { const less = /(?:sin|cos|tan|asin|acos|atan|ln|log|exp|sqrt|cbrt|√)\($/.exec(value.slice(0, from))?.[0].length || (value.slice(0, from).endsWith("Ans") ? 3 : 1); put(value.slice(0, from - less) + value.slice(from), from - less); } }
    else type(what);
  }
  const hit = (key) => { if (key >= 0) tool.give(page, { data: { keys: true, hit: [key, hits += 1] } }); };

  // What it would be
  const complain = settled(650, (text) => { wrong.textContent = text; enter(wrong, { y: 6, long: 500 }); });
  function show(found, now = false) {
    complain.off();
    const bad = found?.wrong && !(found.open && !now);
    mark.replaceChildren();
    if (bad) mark.append(h("span", null, input.value.slice(0, found.start)), h("mark", null, input.value.slice(found.start, Math.max(found.end, found.start + 1)) || " "));
    follow();
    if (!bad) wrong.textContent = ""; else if (now) { complain.now(found.wrong); announce(found.wrong); } else complain(found.wrong);
    if (found?.wrong) { answer.toggleAttribute("data-old", true); if (bad) answer.replaceChildren(); return; }
    answer.toggleAttribute("data-old", false);
    const same = found && !found.power && found.plain === input.value.trim().replaceAll(",", "").replace("−", "-");
    answer.replaceChildren(...(found && !same ? [h("span.calc-equals", null, found.exact || found.fraction ? "= " : ""), number(found)] : []));
  }
  async function changed() {
    const mine = (turn += 1), text = input.value;
    ghost.toggleAttribute("data-on", !text);
    fit();
    if (fresh) return;
    const found = await call("calculator.look", { text }).catch(() => null);
    if (mine === turn) show(found);
  }
  async function take() {
    const text = input.value;
    if (!text.trim() || fresh) return;
    const mine = (turn += 1), line = await call("calculator.take", { text }).catch((error) => ({ wrong: error.message, start: 0, end: 0 }));
    if (mine !== turn) return;
    if (line.wrong) { show(line, true); input.setSelectionRange(line.start, line.end); return; }
    const from = input.getBoundingClientRect(), was = answer.getBoundingClientRect();
    lines.push(line);
    const row = add(line);
    settle();
    fresh = line.shown; back = 0;
    input.value = written(line.shown);
    fit(); show(null); ghost.removeAttribute("data-on");
    // What has no end as a decimal number is a fraction all the same.
    if (line.shown.fraction && !line.shown.exact) { answer.replaceChildren(h("span.calc-equals", null, "= "), h("span.math", null, fractionOf(line.shown))); enter(answer, { y: 10, long: 700 }); }
    input.setSelectionRange(input.value.length, input.value.length);
    // The expression goes up into the history, and its result takes its place.
    const to = row.getBoundingClientRect();
    glide(row, 0, from.top - to.top + from.height * 0.3, { long: 1000 });
    if (!quiet() && was.height) input.animate([{ transform: `translateY(${was.top - from.top}px) scale(.62)`, opacity: 0.7 }, { transform: "none", opacity: 1 }], { duration: 800, easing: "cubic-bezier(.16,1,.3,1)" });
    announce(`${typed(line.shown)}`);
  }

  // What was worked out before
  function add(line) {
    const text = h("button.calc-text", { type: "button", "data-tip": "Work on it again", onClick: () => put(line.text) }, pretty(line.text)), out = h("button.calc-out", { type: "button", "data-tip": "Use this result", onClick: () => { if (fresh) put(""); type(bare(line.shown)); } }, number(line.shown, { short: true }));
    const row = h("div.calc-line", { role: "listitem", onContextmenu: (event) => { event.preventDefault(); event.stopPropagation(); sheet(event, [["Copy the result", () => copy(line)], ["Copy all of it", () => copyText(`${pretty(line.text)} ${line.shown.exact ? "=" : "≈"} ${typed(line.shown).replace("≈ ", "")}`)], null, ["Work on it again", () => put(line.text)], ["Take it out", () => drop(line, row)]]); } }, text, h("i", { "aria-hidden": "true" }, line.shown.exact ? "=" : "≈"), out);
    roll.append(row);
    return row;
  }
  const bare = (shown) => { const text = shown.plain.replace("-", "−"); return /^[−(]/.test(text) && input.value ? `(${text})`.replace("((", "(").replace("))", ")") : text; };
  function copy(line) { copyText(line.shown.plain); note("The result is copied"); }
  function settle() { const some = lines.length > 0; empty.toggleAttribute("data-off", some); empty.inert = some; clear.toggleAttribute("data-on", some); clear.inert = !some; hold.scrollTop = hold.scrollHeight; }
  async function drop(line, row) { lines = lines.filter((one) => one !== line); await call("calculator.forget", { key: line.key }); leave(row, { long: 220 }); settle(); }
  async function forget() {
    const all = [...roll.children];
    lines = [];
    await call("calculator.forget");
    all.forEach((row, i) => leave(row, { y: -14, long: 260, delay: Math.max(0, all.length - 1 - i) < 12 ? (all.length - 1 - i) * 22 : 0 }));
    settle();
    note("The history is cleared", { action: "Undo", onAction: async () => fill(await call("calculator.back")) });
  }
  function fill(all) { lines = all; roll.replaceChildren(); const rows = lines.map(add); settle(); enterAll(rows.slice(-14), { y: 16, step: 26, long: 800 }); }

  input.addEventListener("input", () => {
    const { value, selectionStart: at } = input;
    if (fresh) {
      // Typed right behind a result
      const was = written(fresh), more = value.startsWith(was) ? value.slice(was.length) : null;
      if (more) { input.value = was; input.setSelectionRange(was.length, was.length); type(more.replace(/[*/-]/g, (one) => SIGNS[one])); return; }
      fresh = null;
    }
    const nicer = (text) => text.replace(/[*/-]/g, (one) => SIGNS[one]).replace(/\r?\n/g, " ").replace(/sqrt/gi, "√").replace(/pi/gi, "π"), nice = nicer(value);
    if (nice !== value) { const place = nicer(value.slice(0, at)).length; input.value = nice; input.setSelectionRange(place, place); }
    changed();
  });
  input.addEventListener("beforeinput", (event) => { const key = KEYS.findIndex(([label, writes = label]) => (SIGNS[event.data] || event.data) === writes); if (key >= 0) hit(key); else if (event.inputType === "deleteContentBackward") hit(3); });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === "=") { event.preventDefault(); hit(24); take(); }
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const next = Math.max(0, Math.min(lines.length, back + (event.key === "ArrowUp" ? 1 : -1)));
      event.preventDefault();
      if (next !== back) { back = next; const keep = back; put(back ? lines[lines.length - back].text : ""); back = keep; }
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c" && input.selectionStart === input.selectionEnd && lines.length && fresh) { event.preventDefault(); copy(lines[lines.length - 1]); }
    else back = back && event.key.length > 1 ? back : 0;
  });
  const follow = () => { mark.style.transform = `translateX(${-input.scrollLeft}px)`; };
  input.addEventListener("scroll", follow);
  document.addEventListener("selectionchange", follow);

  // As large as it fits
  const pen = document.createElement("canvas").getContext("2d");
  function fit() {
    const style = getComputedStyle(input), most = parseFloat(getComputedStyle(left).getPropertyValue("--large")) * parseFloat(getComputedStyle(document.documentElement).fontSize) || 48;
    pen.font = `500 100px ${style.fontFamily}`;
    const wide = (pen.measureText(input.value || "0").width / 100) * 0.985, size = Math.max(most * 0.42, Math.min(most, (input.clientWidth - 6) / Math.max(0.1, wide)));
    left.style.setProperty("--size", `${size}px`);
  }

  const page = {
    node, head: clear, calm: [[left, 0.9]],
    parts: () => [clear, left, words, ...keys.children],
    figure() { const box = boxOf(keys); return { figure: "calculator", cx: box.left + box.width / 2, cy: box.top + box.height / 2, r: box.width / 2, data: { keys: true, hit: null } }; },
    fit,
    async come() { fit(); ghost.dataset.on = ""; input.focus({ preventScroll: true }); fill(await call("calculator.lines").catch(() => [])); },
    go() { document.removeEventListener("selectionchange", follow); },
    focus: () => input.focus({ preventScroll: true }),
    escape() { if (!input.value) return false; put(""); return true; },
    // Whatever is typed goes into the line.
    key(event) { if (!event.ctrlKey && !event.altKey && !event.metaKey && event.key.length === 1 && event.key !== " " && !event.target.closest?.("input")) { input.focus({ preventScroll: true }); input.setSelectionRange(input.value.length, input.value.length); } },
  };
  return page;
}
const erase = () => svg("svg.calc-erase", { viewBox: "0 0 28 20", fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linejoin": "round", "stroke-linecap": "round", "aria-hidden": "true" }, svg("path", { d: "M9 2.500h16.500v15H9L2.500 10zM14 7l6 6m0-6-6 6" }));
