// The bar at the top of the window: where you are, a few things that are always there, and the three
// buttons of the window. Everything between them moves the window.
import { call, inWindow, on, onSite, tell } from "./bridge.js";
import { h, svg, value } from "./dom.js";
import { prepareInk, themeToggle } from "./theme.js";

export const windowState = value({ maximised: false, active: true, fullscreen: false });
on("window", (state) => windowState.set(state));

const line = (d) => svg("svg", { viewBox: "0 0 12 12", fill: "none", stroke: "currentColor", "stroke-width": "1", "aria-hidden": "true" }, svg("path", { d }));

export function frame({ name, middle, right = [] }) {
  const least = h("button.bar-min", { type: "button", tabIndex: -1, "aria-label": "Minimise", onClick: () => tell("shell.minimise") }, line("M1 6.5h10"));
  const most = h("button.bar-max", { type: "button", tabIndex: -1, "aria-label": "Maximise", onClick: () => tell("shell.maximise") },
    line("M2.500 1.500h7a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z"), line("M3.500 3V2.500a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H9M2.500 3.500h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z"));
  const close = h("button.bar-close", { type: "button", tabIndex: -1, "aria-label": "Close", onClick: () => tell("shell.close") }, line("m1.500 1.500 9 9m0-9-9 9"));
  // Alone on the screen, an app on doaor.com shows the way back to its page.
  const title = h("div.bar-name", null, onSite && !("inside" in document.documentElement.dataset) && h("a", { href: document.documentElement.dataset.back }, "doaor"), name);
  const tools = h("div.bar-tools", null, ...right, themeToggle());
  const bar = h("header.bar", null, title, middle || h("span.bar-middle"), tools, onSite ? null : h("div.bar-window", null, least, most, close));
  // Windows shows its layouts for snapping at the real maximise button, so it has to know where that is.
  const place = () => { const { left, top, width, height } = most.getBoundingClientRect(), r = devicePixelRatio; tell("shell.frame", { maximise: [left * r, top * r, width * r, height * r].map(Math.round) }); };
  if (inWindow) { new ResizeObserver(place).observe(bar); addEventListener("resize", place); }
  on("maximise", (what) => { most.classList.toggle("is-over", what !== "out"); most.classList.toggle("is-down", what === "down"); });
  windowState.follow((state) => {
    bar.toggleAttribute("data-maximised", state.maximised);
    bar.toggleAttribute("data-asleep", !state.active);
    document.documentElement.toggleAttribute("data-fullscreen", Boolean(state.fullscreen));
    most.setAttribute("aria-label", state.maximised ? "Restore" : "Maximise");
    document.documentElement.toggleAttribute("data-asleep", !state.active);
  });
  prepareInk();
  addEventListener("dragover", (event) => event.preventDefault());
  addEventListener("drop", (event) => event.preventDefault());
  if (onSite) return bar;
  addEventListener("keydown", (event) => {
    if (event.altKey && event.code === "Space") { event.preventDefault(); tell("shell.menu"); }
    if (event.altKey && event.key === "F4") tell("shell.close");
    if (event.key === "F11") { event.preventDefault(); tell("shell.fullscreen", { on: !windowState.now.fullscreen }); }
  });
  // There is no page to go back from or to reload.
  addEventListener("contextmenu", (event) => event.preventDefault());
  return bar;
}
// The window is there and the first picture has been drawn.
export const ready = () => requestAnimationFrame(() => requestAnimationFrame(() => call("shell.ready").catch(() => {})));
