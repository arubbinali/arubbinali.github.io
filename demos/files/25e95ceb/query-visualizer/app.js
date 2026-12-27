import { call, onSite } from "../shared/js/bridge.js";
import { h } from "../shared/js/dom.js";
import { pass } from "../shared/js/dust/heading.js";
import { openField } from "../shared/js/field.js";
import { frame, ready } from "../shared/js/frame.js";
import { icon } from "../shared/js/icons.js";
import { enter, enterAll, leave } from "../shared/js/motion.js";
import { opening } from "../shared/js/opening.js";
import { finder } from "../shared/js/parts.js";
import { connection } from "./connect.js";
import { workspace } from "./workspace.js";

const stage = h("main.stage"), field = openField(stage, { forms: new URL("./forms.js", import.meta.url), count: 42000 });
const work = workspace({ field, onLeave: toWay }), search = finder({ list: () => (at === "work" ? work.list() : [{ name: "Explore with demo data", about: "Sample data inside the app", run: () => way.demo.click() }, ...(onSite ? [] : [{ name: "Connect", about: "To a MySQL server", run: () => way.focus() }])]), hint: "Search tables, databases and queries" });
const find = h("button", { type: "button", "aria-label": "Search", "data-tip": "Search (Ctrl K)", onClick: () => search() }, icon("search"));
document.body.append(stage, frame({ name: "Query Visualizer", right: [find] }));
field.light(0.42, 1.2);
ready();

let at = "way", way = null;
// The dust keeps away from what there is to read.
const calm = (said) => { if (at === "way" && way) field.calm([[way.node.querySelector("form"), 0.7], [way.node.querySelector(".way-head"), 0.6], ...(said ? [[said, 0.92]] : [])]); };
const horizon = () => field.form("plane", { left: parseFloat(getComputedStyle(stage).paddingLeft), level: 0.46, high: innerHeight * 0.3 }, { pace: 1.7 });

// From the way in to the work: the ground stands up and is the table, the name turns into the first
// answer, and everything else makes room.
async function toWork(about) {
  if (at === "work") return;
  at = "work"; way.node.inert = true;
  way.parts().forEach((one, i) => leave(one, { x: -26, y: 0, long: 260, delay: 18 * i, keep: true }));
  if (about) work.begin(about);
  work.node.inert = false; delete work.node.dataset.away;
  if (!work.node.isConnected) stage.append(work.node);
  enterAll(work.parts(), { x: -16, y: 0, step: 34, delay: 80 });
  if (about) await work.first(); else work.again();
  pass(way.title, work.title);
  setTimeout(() => { if (at === "work") way.node.dataset.away = ""; }, 500);
}
function toWay() {
  if (at === "way") return;
  at = "way"; work.node.inert = true; way.node.inert = false;
  delete way.node.dataset.away;
  way.still(work.space); way.tell(null);
  leave(work.node, { y: 0, long: 260, keep: true }).then(() => { if (at === "way") { work.node.dataset.away = ""; } });
  pass(work.title, way.title);
  way.enter(); horizon(); calm();
  way.focus();
}
function back() { enter(work.node, { y: 0, long: 300 }); toWork(null); }

const known = call("before").then((before) => {
  way = connection({ before, onOpen: (about) => { if (work.node.isConnected) enter(work.node, { y: 0, long: 300 }); toWork(about); }, onBack: back, onSaid: calm });
  way.still(null);
  way.node.dataset.waiting = "";
  stage.append(way.node);
  horizon();
});
addEventListener("keydown", (event) => { if (event.key === "Escape" && at === "way" && !event.defaultPrevented && work.space) back(); });
let width = innerWidth;
addEventListener("resize", () => { if (at === "way" && Math.abs(innerWidth - width) > 1) { width = innerWidth; horizon(); } });
opening("Query Visualizer", {
  after: known,
  heading: () => way.title,
  leaving() {
    delete way.node.dataset.waiting;
    field.light(1, 1.8);
    way.enter(); calm();
    way.focus();
  },
});
window.app = { work, field, toWork, toWay, get way() { return way; } };
