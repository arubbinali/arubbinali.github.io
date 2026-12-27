// Elements in one line each, and values that tell whoever uses them when they change.

const SVG = "http://www.w3.org/2000/svg";

function dress(node, props) {
  for (const [name, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (name.startsWith("on") && typeof value === "function") node.addEventListener(name.slice(2).toLowerCase(), value);
    else if (name === "class") { if (value) node.classList.add(...String(value).split(/\s+/).filter(Boolean)); }
    else if (name === "style" && typeof value === "object") for (const [key, one] of Object.entries(value)) node.style.setProperty(key, one);
    else if (name === "data") for (const [key, one] of Object.entries(value)) { if (one != null && one !== false) node.dataset[key] = one === true ? "" : one; }
    else if (name === "use") value(node);
    else if (name in node && ["value", "checked", "disabled", "textContent", "innerHTML", "tabIndex", "indeterminate"].includes(name)) node[name] = value;
    else node.setAttribute(name, value === true ? "" : value);
  }
  return node;
}
function fill(node, children) {
  for (const child of children) {
    if (child == null || child === false || child === true) continue;
    if (Array.isArray(child)) fill(node, child); else node.append(child);
  }
  return node;
}
function make(space, tag, props, children) {
  const [name, ...classes] = tag.split(".");
  const node = space ? document.createElementNS(space, name) : document.createElement(name || "div");
  if (classes.length) node.classList.add(...classes);
  const plain = props == null || (typeof props === "object" && !(props instanceof Node) && !Array.isArray(props));
  dress(node, plain ? props : null);
  return fill(node, plain ? children : [props, ...children]);
}
// h("button.pill", { onClick }, "Run")
export const h = (tag, props, ...children) => make(null, tag, props, children);
export const svg = (tag, props, ...children) => make(SVG, tag, props, children);
export const change = dress;

// A value others can follow. `follow` runs at once and again after every change.
export function value(now) {
  const ears = new Set();
  const one = {
    get now() { return now; },
    set(next) { if (typeof next === "function") next = next(now); if (Object.is(next, now)) return; const was = now; now = next; for (const ear of [...ears]) ear(now, was); },
    on(ear) { ears.add(ear); return () => ears.delete(ear); },
    follow(ear) { ear(now); return one.on(ear); },
  };
  return one;
}

export const later = (ms, run) => { const timer = setTimeout(run, ms); return () => clearTimeout(timer); };
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export const nextFrame = () => new Promise((done) => requestAnimationFrame(done));

// Runs only once things have been quiet for a moment.
export function settled(ms, run) {
  let timer = 0;
  const call = (...args) => { clearTimeout(timer); timer = setTimeout(() => run(...args), ms); };
  call.now = (...args) => { clearTimeout(timer); run(...args); };
  call.off = () => clearTimeout(timer);
  return call;
}

// Text for a screen reader only.
export const heard = (text, props) => h("span.heard", props, text);
let voice = null;
export function announce(text) {
  if (!voice) { voice = h("div.heard", { role: "status", "aria-live": "polite" }); document.body.append(voice); }
  voice.textContent = "";
  setTimeout(() => { voice.textContent = text; }, 30);
}
