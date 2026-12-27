// "Before" and "After" with a line between them. The knob can be dragged through the whole change.
import { h } from "../shared/js/dom.js";

export function scrub({ onMove, onEnd }) {
  let at = 0;
  const knob = h("i"), line = h("div.scrub-line", null, h("b"), knob);
  const before = h("button", { type: "button", tabIndex: -1, onClick: () => onEnd(0) }, "Before"), after = h("button", { type: "button", tabIndex: -1, onClick: () => onEnd(1) }, "After");
  const node = h("div.scrub", { role: "slider", tabIndex: 0, "aria-label": "From before to after", "aria-valuemin": 0, "aria-valuemax": 100 }, before, line, after);
  const set = (p) => { at = p; node.style.setProperty("--p", p.toFixed(4)); node.setAttribute("aria-valuenow", Math.round(p * 100)); node.setAttribute("aria-valuetext", p < 0.02 ? "Before" : p > 0.98 ? "After" : `${Math.round(p * 100)} %`); before.toggleAttribute("data-at", p < 0.5); after.toggleAttribute("data-at", p >= 0.5); };
  line.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    const box = line.getBoundingClientRect(), move = (e) => onMove(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)));
    event.preventDefault(); node.focus({ preventScroll: true });
    line.setPointerCapture(event.pointerId); node.dataset.held = ""; move(event);
    line.onpointermove = move;
    line.onpointerup = line.onpointercancel = () => { delete node.dataset.held; line.onpointermove = null; };
  });
  node.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1 }[event.key];
    if (step) onMove(Math.max(0, Math.min(1, at + step))); else if (event.key === "Home") onEnd(0); else if (event.key === "End") onEnd(1); else if (event.key === " " || event.key === "Enter") onEnd(at < 0.5 ? 1 : 0); else return;
    event.preventDefault();
  });
  set(0);
  return { node, set };
}
