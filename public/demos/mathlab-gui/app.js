import { call } from "../shared/js/bridge.js";
import { h } from "../shared/js/dom.js";
import { dustText, pass } from "../shared/js/dust/heading.js";
import { openField } from "../shared/js/field.js";
import { frame, ready } from "../shared/js/frame.js";
import { icon } from "../shared/js/icons.js";
import { enter, enterAll, leave } from "../shared/js/motion.js";
import { opening } from "../shared/js/opening.js";
import { finder, isCovered } from "../shared/js/parts.js";
import { credits, documentation } from "./about.js";
import { calculator } from "./calculator.js";
import { clock } from "./clock.js";
import { equation } from "./equation.js";
import { home } from "./home.js";
import { notepad } from "./notepad.js";
import { stopwatch } from "./stopwatch.js";
import { storage } from "./storage.js";
import { students } from "./students.js";
import { eachMoment, exact, short, tellTimer, timeLeft, timer, watch } from "./time.js";
import { timerPage } from "./timer.js";
import { TOOLS } from "./tools.js";

const PAGES = { calculator, storage, quadratic: equation, cubic: equation, quartic: equation, clock, timer: timerPage, stopwatch, notepad, students, documentation, credits };
const stage = h("main.stage"), field = openField(stage, { forms: new URL("./forms.js", import.meta.url), count: 34000 });

// What runs on while something else is open stands in the middle of the bar.
const runs = { timer: h("button.bar-runs", { type: "button", "data-live": "", onClick: () => open("timer") }), stopwatch: h("button.bar-runs", { type: "button", "data-live": "", onClick: () => open("stopwatch") }) };
const middle = h("div.bar-middle.is-times", null, runs.timer, runs.stopwatch);

const search = finder({ list: () => [...(at ? [{ name: "All tools", about: "Back to the beginning", words: "home start", run: back }] : []), ...[...TOOLS.values()].filter((one) => one.id !== at).map((one) => ({ ...one, run: () => open(one.id) }))], hint: "Search a tool" });
const find = h("button", { type: "button", "aria-label": "Search", "data-tip": "Search (Ctrl K)", onClick: () => search() }, icon("search"));
document.body.append(stage, frame({ name: "MathLab GUI", middle, right: [find] }));

let at = null, now = null, chosen = {}; // the tool that is open, its page, and what was chosen the last time
const start = Math.floor(Math.random() * 5);
const first = home({ onPoint: (id) => show(id), onOpen: (id) => open(id) });

// The figure of a tool on the first screen, or the curves that draw themselves.
function show(id, how) {
  if (at) return;
  const place = first.place();
  field.form("stage", { figure: id || "idle", ...place, r: place.r * (id ? 1 : 0.88), data: id ? { off: new Date().getTimezoneOffset() * 60 } : { start }, strength: 1, air: 1 }, { pace: 2.5, force: 700, reach: 120, ...how });
}

const tool = {
  field, stage,
  open: (id) => open(id), back: () => back(),
  get chosen() { return chosen; },
  keep(name, value) { chosen[name] = value; call("keep", { name, value }).catch(() => {}); },
  // The dust of the page that is open. `form` gives it another figure, `give` only new numbers.
  form(page, how) { if (now && now.page === page) field.form("stage", { strength: 1, air: 0.7, ...page.figure() }, { pace: 2.6, force: 420, reach: 90, ...page.how, ...how }); },
  give(page, given, pace) { if (now && now.page === page) field.give(given || page.figure(), pace); },
};

function open(id) {
  if (!TOOLS.has(id)) return;
  if (id === at) { now.page.focus?.(); return; }
  const was = now, about = TOOLS.get(id);
  // The equations are one page, that can become the next one.
  if (was && PAGES[id] === PAGES[at] && was.page.turn) { at = id; was.page.turn(id); say(was, about); return; }
  const page = PAGES[id](tool, id), title = dustText("h1", about.name, { own: true, class: "tool-title" }), group = h("span", null, about.group);
  const path = h("p.tool-path", null, h("button", { type: "button", "data-tip": "All tools (Esc)", onClick: () => back() }, "MathLab GUI"), h("i", null, "/"), group, h("i", null, "/"));
  const node = h("section.tool", { data: { id: page.name || id }, "aria-label": about.name }, h("header.tool-head", null, h("div", null, path, title), page.head), page.node);
  stage.append(node);
  at = id;
  now = { node, title, group, page };
  if (was) { pass(was.title, title); shut(was); } else first.go(id, title);
  document.title = `${about.name} · MathLab GUI`;
  tool.form(page);
  field.calm(page.calm || []);
  enter(path, { y: 12, delay: 60 });
  enterAll((page.parts?.() || [page.head, ...page.node.children]).filter((one) => one && !one.hasAttribute("data-off")), { y: 24, step: 70, delay: 90, long: 1150 });
  page.come?.();
  moments();
}
function say(one, about) { one.title.dust.say(about.name); one.group.textContent = about.group; one.node.setAttribute("aria-label", about.name); document.title = `${about.name} · MathLab GUI`; }
function shut(one) { one.page.go?.(); leave(one.node, { y: -14, long: 300 }); }
function back() {
  if (!now) return;
  const was = now, id = at;
  at = now = null;
  field.calm([]);
  document.title = "MathLab GUI";
  first.back(id, was.title);
  shut(was);
  moments();
}

addEventListener("keydown", (event) => {
  if (isCovered() || event.defaultPrevented) return;
  if (event.key === "Escape" && at) { if (!now.page.escape?.()) back(); event.preventDefault(); return; }
  if (event.altKey && event.key === "ArrowLeft" && at) { back(); event.preventDefault(); return; }
  now?.page.key?.(event);
});
addEventListener("mouseup", (event) => { if (event.button === 3 && at) back(); });
addEventListener("resize", () => { if (at) { now.page.fit?.(); tool.give(now.page); field.look(); } else show(first.at); });

// What runs, in the bar and beside its word on the first screen.
const say2 = (node, text) => { if (node.textContent !== text) node.textContent = text; };
function moments() {
  const { running, over, total } = timer.now, left = timeLeft(), some = running || over || (left < total && left > 0);
  const time = over ? "Time is up" : some ? short(left) : "", clocked = watch.used ? exact(watch.long(performance.now()))[0] : "";
  say2(first.words.get("timer").live, time); say2(first.words.get("stopwatch").live, clocked);
  for (const [id, text, name] of [["timer", time, "Timer"], ["stopwatch", clocked, "Stopwatch"]]) {
    const seen = Boolean(text) && at !== id && at != null;
    say2(runs[id], seen ? (over && id === "timer" ? text : `${name} ${text}`) : runs[id].textContent);
    runs[id].toggleAttribute("data-on", seen); runs[id].toggleAttribute("data-over", over && id === "timer"); runs[id].inert = !seen;
  }
}
timer.on((state, was) => { moments(); if (state.over && !was.over) { const { width } = stage.getBoundingClientRect(); field.pulse(width / 2, 0, 1.2, 900); } });
eachMoment(moments);

field.light(0.4, 1.2);
first.node.dataset.waiting = "";
stage.append(first.node);
ready();
show(null);
call("kept").then((kept) => { chosen = kept || {}; }).catch(() => {});
tellTimer("about").catch(() => {});
opening("MathLab GUI", {
  heading: () => (at ? null : first.title),
  leaving() { delete first.node.dataset.waiting; field.light(1, 1.6); if (!at) { first.come(); show(null); } },
});
window.app = { field, first, show, open, back, tool, get now() { return now; }, get at() { return at; } };
