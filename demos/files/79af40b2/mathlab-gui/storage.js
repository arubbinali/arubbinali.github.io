// Digital storage: the same size in all units at once. Each of them can be written in, and a block
// of dust shows how much of the next larger unit that is.
import { call, copyText } from "../shared/js/bridge.js";
import { h } from "../shared/js/dom.js";
import { icon } from "../shared/js/icons.js";
import { enter } from "../shared/js/motion.js";
import { choice, note, rolls } from "../shared/js/parts.js";
import { number, written } from "./math.js";
import { boxOf } from "./place.js";

const ORDER = ["bit", "byte", "kilo", "mega", "giga", "tera", "peta", "exa"];
const NAMES = { 1000: ["Bit", "Byte", "Kilobyte", "Megabyte", "Gigabyte", "Terabyte", "Petabyte", "Exabyte"], 1024: ["Bit", "Byte", "Kibibyte", "Mebibyte", "Gibibyte", "Tebibyte", "Pebibyte", "Exbibyte"] };

export function storage(tool) {
  let { step = 1000, unit = "giga", text = "256" } = tool.chosen.storage || {}, turn = 0, part = null, shown = new Map();
  const about = h("p.st-about"), tale = h("p.st-tale", { "aria-live": "polite" }), wrong = h("p.st-wrong", { role: "alert" });
  const steps = choice([["1000", "Steps of 1,000"], ["1024", "Steps of 1,024"]], String(step), (id) => { step = Number(id); names(); send(); }, { "aria-label": "How many of one unit make the next" });
  const rows = new Map(ORDER.map((id) => {
    const name = h("span.st-name"), sign = h("span.st-sign"), seen = rolls("", { class: "st-seen" }), input = h("input.figures", { type: "text", inputmode: "decimal", spellcheck: "false", autocomplete: "off" });
    const copy = h("button.round.st-copy", { type: "button", "aria-label": "Copy", "data-tip": "Copy", onClick: () => { copyText(shown.get(id)?.plain || "0"); note(`${name.textContent} is copied`); } }, icon("copy"));
    const row = h("div.st-row", { data: { id } }, h("label", null, name, h("span.st-number", null, seen, input)), sign, copy);
    input.addEventListener("focus", () => { input.value = unit === id ? text : written(shown.get(id) || { text: "0", power: null }); row.dataset.at = ""; if (input.matches(":focus-visible")) input.select(); });
    input.addEventListener("blur", () => { delete row.dataset.at; });
    input.addEventListener("input", () => { unit = id; text = input.value; send(); });
    input.addEventListener("keydown", (event) => { const next = event.key === "ArrowDown" || event.key === "Enter" ? 1 : event.key === "ArrowUp" ? -1 : 0; if (next) { event.preventDefault(); const one = rows.get(ORDER[ORDER.indexOf(id) + next]); one?.input.focus(); one?.input.select(); } });
    return [id, { row, name, sign, seen, input }];
  }));
  const place = h("div.st-place"), list = h("div.st-list", null, [...rows.values()].map((one) => one.row));
  const node = h("div.tool-body.st", null, h("div.st-left", null, h("div.st-way", null, steps, about), list, wrong), h("div.st-right", null, place, tale));

  function names() {
    const kind = step === 1000 ? 0 : 1, signs = [["b", "B", "kB", "MB", "GB", "TB", "PB", "EB"], ["b", "B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"]][kind];
    ORDER.forEach((id, i) => { const { name, sign } = rows.get(id); if (name.textContent !== NAMES[step][i]) { name.textContent = NAMES[step][i]; sign.textContent = signs[i]; if (i > 1 && node.isConnected) { enter(name, { y: 8, delay: i * 25, long: 600 }); enter(sign, { y: 8, delay: i * 25, long: 600 }); } } });
    const says = step === 1000 ? "As it is written on a drive, and as the first version of this app counted." : "As Windows counts. These units have names of their own.";
    if (about.textContent !== says) { about.textContent = says; if (node.isConnected) enter(about, { y: 8, long: 600 }); }
  }
  async function send() {
    const mine = (turn += 1), found = await call("convert", { text, unit, step }).catch((error) => ({ wrong: error.message }));
    if (mine !== turn) return;
    rows.forEach((one, id) => one.row.toggleAttribute("data-wrong", Boolean(found.wrong) && !found.open && id === unit));
    if (found.wrong) { wrong.textContent = found.open ? "" : found.wrong; return; }
    wrong.textContent = "";
    const up = !shown.size || ORDER.some((id, i) => Number(found.rows[i].plain) > Number(shown.get(id)?.plain));
    for (const row of found.rows) {
      const { seen, input } = rows.get(row.id);
      shown.set(row.id, row);
      if (row.power == null) seen.set(row.text, { up }); else { seen.set(""); seen.replaceChildren(number(row, { short: true })); }
      seen.toggleAttribute("data-near", !row.exact);
      input.setAttribute("aria-label", `${rows.get(row.id).name.textContent}s`);
      if (document.activeElement === input && row.id !== unit) input.value = written(row);
    }
    part = found.part;
    fit(); say();
    tool.give(page, figure());
    tool.keep("storage", { step, unit, text });
  }
  // A very long number becomes a little smaller instead of being cut off.
  function fit() {
    const wide = [...rows.values()].map(({ seen }) => { seen.style.removeProperty("--fits"); return seen; }).map((seen) => seen.parentElement.clientWidth / Math.max(1, seen.scrollWidth, seen.offsetWidth));
    [...rows.values()].forEach(({ seen }, i) => { if (wide[i] < 1) seen.style.setProperty("--fits", (wide[i] * 0.98).toFixed(3)); });
  }
  function say() {
    const i = ORDER.indexOf(part.of), of = NAMES[step][i].toLowerCase(), by = `${NAMES[step][i - 1].toLowerCase()}s`, all = part.all.toLocaleString("en"), a = /^[aeiou]/.test(of) ? "an" : "a";
    const many = part.full >= 100 ? Math.floor(part.full) : Math.floor(part.full * 100) / 100, exact = many === part.full;
    const says = part.over ? `More than ${a} ${of}, the largest unit here.` : part.full === 0 ? `${all} ${by} make ${a} ${of}.` : part.full < 1 ? `Less than one of the ${all} ${by} that make ${a} ${of}.` : `${exact ? "" : "About "}${many.toLocaleString("en")} of the ${all} ${by} that make ${a} ${of}.`;
    if (tale.textContent !== says) { tale.textContent = says; enter(tale, { y: 8, long: 600 }); }
  }
  function figure() {
    const box = boxOf(place), by = !part || part.all === 1000 ? [10, 10, 10] : part.all === 8 ? [2, 2, 2] : [16, 8, 8];
    return { figure: "storage", cx: box.left + box.width / 2, cy: box.top + box.height / 2, r: Math.min(box.width, box.height) / 2, data: { by, full: !part ? 0 : part.full > 0 ? Math.max(0.6, part.full) : 0 } };
  }
  names();
  const page = { node, calm: [[list, 0.85]], figure, parts: () => [steps, about, ...[...rows.values()].map((one) => one.row), tale], come() { send(); if (matchMedia("(pointer: fine)").matches) page.focus(); }, fit, focus: () => rows.get(unit).input.focus({ preventScroll: true }), escape() { const one = document.activeElement; if (one?.closest?.(".st-row")) { one.blur(); return true; } return false; } };
  return page;
}
