// The living dust behind an app. A worker moves and draws it (field.worker.js), so that nothing the
// page has to do can disturb it, and it can disturb nothing on the page.
//
//   const field = openField(host, { forms: new URL("./forms.js", import.meta.url), count: 24000 });
//   field.form("rows", { ... });   the dust orders itself into this shape, from wherever it is
//   field.calm([[node, much], …]); it is fainter where there is something to read
import { value } from "./dom.js";
import { quiet } from "./motion.js";
import { around, light, wet } from "./theme.js";

// The one colour of the page. In light mode the canvas is turned around as a whole, so there it is
// the colour that becomes the right one by that. So it is inside a light page of doaor.com, `around`.
const accents = { dark: [0, 1, 0.933], light: [1, 0.522, 0.553], around: [0.945, 0.467, 0.498], wet: [0.957, 0.961, 0.973] };

export function openField(host, { forms, count = 24000, strength = 1 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "field";
  canvas.setAttribute("aria-hidden", "true");
  host.prepend(canvas);
  const alive = value(true);
  let worker = null;
  try {
    const drawn = canvas.transferControlToOffscreen();
    worker = new Worker(new URL("./field.worker.js", import.meta.url), { type: "module" });
    worker.postMessage({ do: "open", canvas: drawn, forms: String(forms), count, still: quiet(), strength }, [drawn]);
    worker.onerror = () => { alive.set(false); };
  } catch { alive.set(false); }
  const tell = (name, given) => { if (alive.now) worker?.postMessage({ do: name, ...given }); };
  const fit = () => { const box = host.getBoundingClientRect(); tell("room", { width: box.width, height: box.height, ratio: Math.min(devicePixelRatio || 1, 3) }); };
  new ResizeObserver(fit).observe(host);
  const colour = () => tell("accent", { accent: wet.now ? accents.wet : light.now ? accents.light : around.now ? accents.around : accents.dark });
  light.on(colour); wet.on(colour); around.on(colour); colour();
  addEventListener("pointermove", (event) => { if (event.pointerType !== "touch") tell("point", { x: event.clientX, y: event.clientY }); }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => tell("point", { x: null }));
  document.addEventListener("visibilitychange", () => tell("sleep", { on: document.hidden }));
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => tell("still", { on: quiet() }));

  // Things to read, and the dust keeps away from them. Asked again after every change of the page.
  let watched = [];
  const look = () => {
    const rects = [];
    for (const [node, most, within = 0] of watched) {
      if (!node.isConnected) continue;
      const { left, top, width, height } = node.getBoundingClientRect();
      if (width && height) rects.push([left, top, left + width, top + height - within, most]);
    }
    tell("calm", { rects });
  };
  const eye = new ResizeObserver(() => look());
  return {
    canvas,
    form: (name, given = {}, how = {}) => tell("form", { name, given, how }),
    give: (given, pace) => tell("give", { given, pace }), // new numbers for the shape it has, and how fast it follows them
    pulse: (x, y, much = 1, far = 420) => tell("pulse", { x, y, much, far }),
    light: (to, pace = 1.6) => tell("light", { to, pace }), // how much of it is to be seen
    calm(nodes) { eye.disconnect(); watched = nodes.map((one) => (Array.isArray(one) ? one : [one, 0.85])); watched.forEach(([node]) => eye.observe(node)); look(); },
    look,
    alive,
  };
}
