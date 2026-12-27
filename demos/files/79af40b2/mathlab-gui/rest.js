// Full screen for what is left on the screen: a clock, a timer, a stopwatch. When nobody touches
// anything, all but the time fades away.
import { call, inWindow } from "../shared/js/bridge.js";
import { h } from "../shared/js/dom.js";
import { windowState } from "../shared/js/frame.js";
import { icon } from "../shared/js/icons.js";

export function rests() {
  const root = document.documentElement, full = () => (inWindow ? windowState.now.fullscreen : Boolean(document.fullscreenElement));
  const set = (on) => (inWindow ? call("shell.fullscreen", { on }) : on ? root.requestFullscreen?.().catch(() => {}) : document.exitFullscreen?.().catch(() => {}));
  const button = h("button.round.time-full", { type: "button", "aria-label": "Full screen", "data-tip": "Full screen (F11)", onClick: () => set(!full()) }, icon("expand"));
  let timer = 0;
  const wake = () => { delete root.dataset.rest; clearTimeout(timer); timer = setTimeout(() => { if (full()) root.dataset.rest = ""; }, 2600); };
  const ways = ["pointermove", "pointerdown", "keydown", "wheel"];
  ways.forEach((way) => addEventListener(way, wake, { passive: true }));
  const draw = () => { button.replaceChildren(icon(full() ? "shrink" : "expand")); button.setAttribute("aria-label", full() ? "Leave full screen" : "Full screen"); button.dataset.tip = full() ? "Leave full screen (Esc)" : "Full screen (F11)"; wake(); };
  const off = windowState.on(draw);
  document.addEventListener("fullscreenchange", draw);
  return {
    button,
    escape() { if (!full()) return false; set(false); return true; },
    end() { off(); document.removeEventListener("fullscreenchange", draw); ways.forEach((way) => removeEventListener(way, wake)); clearTimeout(timer); delete root.dataset.rest; },
  };
}
