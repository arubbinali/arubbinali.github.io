import { h } from "../shared/js/dom.js";
import { frame, ready } from "../shared/js/frame.js";
import { enterAll } from "../shared/js/motion.js";
import { opening } from "../shared/js/opening.js";
import { note } from "../shared/js/parts.js";
import { ledger } from "./ledger.js";
import { picture } from "./picture.js";
import { report } from "./report.js";
import { amounts, chosen, family } from "./state.js";

const stage = h("main.stage");
document.body.append(stage, frame({ name: "Inheritance Calculator" }));

const sum = ledger({ onReport: () => paper.open(), onClear: () => clear() });
const view = picture(stage);
view.node.before(sum.node); // the keyboard comes to the amounts first
const paper = report({ from: () => sum.save, start: () => view.start });
view.field.calm([[sum.node, 0.72]]);

// Everything back to the beginning, and the way back from there.
function clear() {
  const was = { family: family.now, amounts: amounts.now };
  sum.clear();
  note("Everything is cleared", { action: "Undo", onAction: () => { sum.fill(was.amounts); family.set(was.family); } });
}
addEventListener("keydown", (event) => { if (event.key === "Escape" && chosen.now) chosen.set(null); });

stage.dataset.waiting = "";
view.field.light(0.5, 1.2);
ready();
opening("Inheritance", {
  heading: sum.title,
  leaving() {
    delete stage.dataset.waiting;
    view.field.light(1, 2.2);
    enterAll(sum.parts(), { x: -18, y: 0, step: 60 });
    enterAll(view.people(), { y: 0, step: 40, delay: 200, long: 1200 });
  },
});
window.app = { family, amounts, chosen, fill: sum.fill, field: view.field, paper };
