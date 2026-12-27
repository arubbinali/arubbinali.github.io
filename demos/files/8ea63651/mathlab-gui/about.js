// What the project was made of, and who made it. The numbers and names are those of the first version.
import { h } from "../shared/js/dom.js";
import { enter } from "../shared/js/motion.js";
import { scrolls } from "../shared/js/parts.js";
import { boxOf } from "./place.js";

const NUMBERS = [["2.5", "months of work"], ["2,300+", "lines of code"], ["117", "functions"], ["95", "conditions"], ["141", "validations"], ["18", "pages"], ["67", "buttons"], ["242", "color codes"], ["98", "grids"], ["80", "labels"], ["25", "entry boxes"], ["8", "frames"], ["10", "libraries imported"]];
const KEYS = [["Ctrl K", "Search a tool"], ["Esc", "Back to all tools"], ["F11", "Full screen"], ["Enter", "Work it out, in the calculator"], ["↑  ↓", "Earlier expressions, or the next number of an equation"], ["Space", "Start and stop the timer and the stopwatch"], ["L", "A lap on the stopwatch"], ["R", "Reset both of them"], ["Ctrl N, O, S", "New note, open one, save it as a file"]];

export function documentation(tool) {
  const place = h("div.doc-place"), text = h("div.doc-text", null,
    h("p.doc-lead", null, "MathLab GUI began as a school project in Python. Shariq, Arub and Ahmed made it in grade 11, and it placed second at the school's science and art exhibition in November 2023."),
    h("h2", null, "The first version in numbers"), h("dl.doc-numbers", null, NUMBERS.map(([n, what]) => h("div", null, h("dt", null, what), h("dd", null, n)))),
    h("h2", null, "This version"), h("p", null, "December 2026. Every tool of the first one is still here, written anew. What you enter stays on this computer."),
    h("dl.doc-keys", null, KEYS.map(([key, what]) => h("div", null, h("dt", null, key), h("dd", null, what)))));
  const hold = h("div.doc-hold", { tabIndex: 0, role: "region", "aria-label": "Documentation" }, text), node = h("div.tool-body.doc", null, h("div.doc-frame", null, hold), place);
  scrolls(hold);
  return {
    node, calm: [[node.firstChild, 0.85]], parts: () => [...text.children],
    figure() { const box = boxOf(place); return { figure: "documentation", cx: box.left + box.width / 2, cy: box.top + box.height / 2, r: Math.min(box.width, box.height) / 2, data: {} }; },
    come() { this.focus(); }, focus() { hold.focus({ preventScroll: true }); },
  };
}

const PEOPLE = [
  ["Shariq", [["Modules", "Calculator, Quadratic, Cubic, Quartic, Conversions, Clock, Timer, Stopwatch"], ["Core skills", "Frames, Grids, Validations, Nests & Logic"]]],
  ["Arub", [["Modules", "Student Form, Notepad"], ["Structure", "Pages, Buttons, Sounds, Backgrounds, Design, XLSX link, Functions, Incased modules, Paths, Labels"]]],
  ["Ahmed", [["Representation", "Structure Diagram, Flowchart, Docs, Credits, Chart, Presentation, Project research, Testing, Flyers"]]],
];
export function credits(tool) {
  let lit = -1;
  const rings = PEOPLE.map(([name], i) => h("div.cr-ring", null, h("strong", null, name)));
  const people = PEOPLE.map(([name, parts], i) => h("section.cr-one", { "aria-label": name, tabIndex: 0, onPointerenter: () => light(i), onPointerleave: () => light(-1), onFocus: () => light(i), onBlur: () => light(-1) }, rings[i], parts.map(([what, list]) => [h("h2", null, what), h("p", null, list)])));
  const node = h("div.tool-body.cr", null, people);
  const light = (i) => { if (i === lit) return; lit = i; node.toggleAttribute("data-lit", i >= 0); people.forEach((one, k) => one.toggleAttribute("data-at", k === i)); tool.give(page, figure()); };
  function figure() {
    const box = boxOf(node), r = 100, cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    return { figure: "credits", cx, cy, r, data: { lit, at: rings.map((one) => { const b = boxOf(one); return [(b.left + b.width / 2 - cx) / r, (b.top + b.height / 2 - cy) / r, Math.min(b.width, b.height) / 2 / r / 1.17]; }) } };
  }
  const page = { node, calm: people.map((one) => [one, 0.4]), figure, parts: () => people, fit: () => tool.give(page, figure()), focus() {} };
  return page;
}
