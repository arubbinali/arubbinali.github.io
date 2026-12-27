// The timer: written in where it stands, and then it runs out like sand.
import { h } from "../shared/js/dom.js";
import { eachFrame, enter } from "../shared/js/motion.js";
import { boxOf } from "./place.js";
import { rests } from "./rest.js";
import { tellTimer, timeLeft, timer } from "./time.js";

const QUICK = [[60, "1 min"], [180, "3 min"], [300, "5 min"], [600, "10 min"], [900, "15 min"], [1800, "30 min"], [3600, "1 hour"]];
const two = (n) => String(n).padStart(2, "0");
export function timerPage(tool) {
  let typing = null, off = [], written = "";
  const fields = [["hours", 99], ["minutes", 59], ["seconds", 59]].map(([name, most], i) => {
    const input = h("input", { type: "text", inputmode: "numeric", maxlength: "2", spellcheck: "false", autocomplete: "off", "aria-label": name });
    input.addEventListener("focus", () => { if (input.readOnly) return; typing = input; input.select(); });
    input.addEventListener("blur", () => { typing = null; const n = Math.min(most, Number(input.value) || 0); input.value = two(n); take(); });
    input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, ""); if (input.value.length === 2 && input.selectionStart === 2) { if (fields[i + 1]) fields[i + 1].focus(); else input.select(); } });
    input.addEventListener("keydown", (event) => {
      const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
      if (step && !input.readOnly) { event.preventDefault(); input.value = two((Number(input.value) + step + most + 1) % (most + 1)); input.select(); take(); }
      else if ((event.key === "ArrowRight" && input.selectionStart === 2 || event.key === ":") && fields[i + 1]) { event.preventDefault(); fields[i + 1].focus(); }
      else if (event.key === "ArrowLeft" && input.selectionEnd === 0 && fields[i - 1]) { event.preventDefault(); fields[i - 1].focus(); }
      else if (event.key === "Enter") { event.preventDefault(); input.blur(); go(); }
    });
    return input;
  });
  const digits = h("div.time-digits.is-timer", { role: "group", "aria-label": "Time" }, fields[0], h("i", null, ":"), fields[1], h("i", null, ":"), fields[2]);
  const start = h("button.pill.is-still", { type: "button", onClick: () => go() }), reset = h("button.pill.is-still.is-soft", { type: "button", onClick: () => tellTimer("reset") }, "Reset");
  const quick = h("div.time-quick", { role: "group", "aria-label": "Set it to" }, QUICK.map(([s, name]) => h("button.word", { type: "button", data: { s }, onClick: () => set(s) }, name)));
  const says = h("p.time-says", { "aria-live": "assertive" });
  const place = h("div.time-place"), node = h("div.tool-body.time.is-timer", null, h("div.time-left", null, digits, says, quick, h("div.pills", null, start, reset)), place);
  const written_ = () => Number(fields[0].value) * 3600 + Number(fields[1].value) * 60 + Number(fields[2].value);
  function take() { const s = written_(); if (!timer.now.running && (s !== Math.ceil(timer.now.left - 0.02) || timer.now.over)) set(s); }
  function set(s) { tool.keep("timer", s); return tellTimer("set", s); }
  async function go() {
    if (typing) typing.blur();
    const { running, over, left } = timer.now;
    if (over) return tellTimer("reset");
    if (running) return tellTimer("pause");
    const s = written_();
    if (s !== Math.ceil(left - 0.02)) await set(s);
    if (!s) { fields[1].focus(); return null; }
    return tellTimer("start");
  }
  // The figures, whenever another second is reached.
  function draw() {
    if (typing) return;
    const s = Math.ceil(timeLeft() - 0.02), text = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(two);
    if (text.join() === written) return;
    written = text.join();
    text.forEach((one, i) => { if (fields[i].value !== one) fields[i].value = one; });
  }
  let loop = null;
  function state() {
    const { running, over, total, left } = timer.now;
    written = ""; draw();
    node.toggleAttribute("data-runs", running); node.toggleAttribute("data-over", over);
    fields.forEach((one) => { one.readOnly = running || over; one.tabIndex = running || over ? -1 : 0; });
    start.textContent = over ? "Stop" : running ? "Pause" : left < total && left > 0 ? "Go on" : "Start";
    start.disabled = !over && total === 0;
    reset.toggleAttribute("data-off", over || (!running && left === total)); reset.inert = over || (!running && left === total);
    const text = over ? "Time is up" : "";
    if (says.textContent !== text) { says.textContent = text; if (text) enter(says, { y: 10, long: 700 }); }
    for (const one of quick.children) one.toggleAttribute("data-at", Number(one.dataset.s) === total);
    quick.toggleAttribute("data-off", running || over); quick.inert = running || over;
    loop?.(); loop = null;
    if (running) loop = eachFrame(draw);
    tool.give(page, figure());
  }
  function figure() {
    const box = boxOf(place), { running, total, over } = timer.now, left = timeLeft();
    return { figure: "timer", cx: box.left + box.width / 2, cy: box.top + box.height / 2, r: Math.min(box.width, box.height) / 2.08, data: running ? { until: Date.now() + left * 1000, total: total || 1, left: null } : { until: null, left: over ? 0 : total ? left / total : 0 } };
  }
  const rest = rests(tool);
  const page = {
    name: "time", node, head: rest.button, calm: [[node.firstChild, 0.75]], figure,
    parts() { state(); return [digits, quick, start, reset]; },
    come() { off = [timer.follow(state)]; if (!timer.now.running && !timer.now.over && timer.now.left === 300 && tool.chosen.timer) tellTimer("set", tool.chosen.timer); tellTimer("about"); },
    go() { off.forEach((one) => one()); loop?.(); rest.end(); }, focus: () => start.focus(),
    escape() { if (typing) { typing.blur(); return true; } return rest.escape(); },
    key(event) {
      if (event.ctrlKey || event.altKey || event.metaKey || typing) return;
      if (event.key === " " && !event.target.closest?.("button")) { event.preventDefault(); go(); }
      else if (event.key.toLowerCase() === "r" && !timer.now.over) tellTimer("reset");
      else if (/^\d$/.test(event.key) && !timer.now.running && !timer.now.over) { fields[1].focus(); }
    },
  };
  return page;
}
