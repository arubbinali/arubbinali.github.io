// The curve of an equation with its axes, or the plane of the complex numbers with its roots in it.
// The thin exact line is drawn here, and the dust gathers along it (forms.js).
import { h, svg } from "../shared/js/dom.js";
import { enter, springs } from "../shared/js/motion.js";
import { choice } from "../shared/js/parts.js";
import { boxOf } from "./place.js";

export const value = (c, x) => { let y = 0; for (const one of c) y = y * x + one; return y; };
const size = (c, x, y) => { let p = 0, q = 0; for (const one of c) [p, q] = [p * x - q * y + one, p * y + q * x]; return Math.hypot(p, q); };
const nice = (room) => { const ten = 10 ** Math.floor(Math.log10(room)), r = room / ten; return ten * (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10); };
export function told(x, step = 0.001) {
  if (Math.abs(x) < step * 1e-6) return "0";
  const far = Math.abs(x) >= 1e7 || Math.abs(x) < 1e-5;
  const text = far ? x.toPrecision(4).replace(/\.?0+(?=e|$)/, "").replace("e+", " × 10^").replace("e", " × 10^") : x.toLocaleString("en", { maximumFractionDigits: Math.max(0, Math.min(8, Math.ceil(-Math.log10(step) - 1e-9))) });
  return text.replaceAll("-", "−");
}

export function plot(tool, { onWay }) {
  const lines = svg("g.plot-axes"), across = svg("line"), up = svg("line"), marks = svg("g.plot-marks"), curve = svg("path.plot-curve"), turns = svg("g.plot-turns"), dots = svg("g.plot-roots"), here = svg("g.plot-here", null, svg("line"), svg("circle", { r: 4 }));
  lines.append(across, up);
  const drawn = svg("svg", { "aria-hidden": "true" }, lines, marks, curve, turns, dots, here);
  const readout = h("div.plot-tip.figures", { "aria-hidden": "true" }), says = h("p.plot-says");
  const way = choice([["curve", "Curve"], ["plane", "Complex plane"]], "curve", (id) => show(id), { "aria-label": "What to see" });
  const fitted = h("button.word.plot-fit", { type: "button", onClick: () => { free = false; aim(); } }, "Fit");
  const node = h("div.plot", { tabIndex: 0, role: "img", "aria-label": "The curve" }, drawn, readout, says);
  const head = h("div.plot-head", null, fitted, way);

  let c = [1, 0, 0], found = null, free = false, over = null, W = 1, H = 1, box = null, lit = -1;
  const view = springs({ x0: -4, x1: 4, y0: -4, y1: 4 }, () => draw(), 6.5), shape = springs({ c0: 0, c1: 0, c2: 1, c3: 0, c4: 0 }, () => draw(), 13);
  const plane = () => way.at === "plane";
  const X = (x) => ((x - view.now.x0) / (view.now.x1 - view.now.x0)) * W, Y = (y) => H - ((y - view.now.y0) / (view.now.y1 - view.now.y0)) * H;
  const coefficients = () => { const s = shape.now; return [s.c0, s.c1, s.c2, s.c3, s.c4].map((one) => (Math.abs(one) < 1e-12 ? 0 : one)); };

  const turn = (goals, at) => { if (Object.values(goals).every(Number.isFinite) && goals.x1 > goals.x0 && goals.y1 > goals.y0) view.to(goals, at); };
  // Which part of the plane shows what matters
  function aim(at = false) {
    fitted.toggleAttribute("data-on", free);
    fitted.inert = !free;
    if (free) return;
    const roots = found?.roots || [], real = roots.filter((one) => one.real).map((one) => one.re), rest = roots.filter((one) => !one.real);
    if (plane()) {
      const xs = roots.map((one) => one.re), ys = roots.map((one) => one.im), mid = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
      const far = Math.max(1e-6, ...ys.map(Math.abs), ...xs.map((x) => (Math.abs(x - mid) * H) / W), xs.length > 1 ? 0 : Math.abs(mid) / 2 || 1) * 1.75, wide = (far * W) / H;
      turn({ x0: mid - wide, x1: mid + wide, y0: -far, y1: far }, at);
      return;
    }
    const bends = found?.turns || [], xs = [...real, ...bends.map(([x]) => x), ...rest.flatMap((one) => [one.re - Math.abs(one.im) * 0.7, one.re + Math.abs(one.im) * 0.7])];
    if (!xs.length) xs.push(0);
    let lo = Math.min(...xs), hi = Math.max(...xs), span = hi - lo;
    if (span < 1e-9 * Math.max(1, Math.abs(lo))) { span = Math.max(2, Math.abs(lo) * 1.2); lo -= span / 2; hi += span / 2; }
    if (lo > 0 && lo < span * 0.7) lo = 0; else if (hi < 0 && -hi < span * 0.7) hi = 0;
    lo -= span * 0.42; hi += span * 0.42;
    const all = [0, ...bends.map(([, y]) => y), ...(c.slice(0, -1).some(Boolean) ? [] : [c.at(-1)])], ends = [value(c, lo), value(c, hi)];
    let low = Math.min(...all), high = Math.max(...all), tall = high - low;
    if (tall < 1e-9 * Math.max(...ends.map(Math.abs), 1e-300)) tall = Math.max(...ends.map(Math.abs)) * 0.7 || 2;
    // As far as the arms of the curve reach there is more room.
    if (ends.some((y) => y > high)) high += tall * 0.75; else high += tall * 0.3;
    if (ends.some((y) => y < low)) low -= tall * 0.75; else low -= tall * 0.3;
    turn({ x0: lo, x1: hi, y0: low, y1: high }, at);
  }

  const pool = (host, make) => { const all = []; return (n) => { while (all.length < n) { const one = make(); all.push(one); host.append(one); } all.forEach((one, i) => { one.style.display = i < n ? "" : "none"; }); return all; }; };
  const labels = pool(marks, () => svg("text")), bendDots = pool(turns, () => svg("circle", { r: 2.6 })), rootDots = pool(dots, () => svg("g", null, svg("circle", { r: 5.5 }), svg("text")));
  const put = (one, x, y, text, anchor) => { one.setAttribute("x", x.toFixed(1)); one.setAttribute("y", y.toFixed(1)); if (one.textContent !== text) one.textContent = text; one.setAttribute("text-anchor", anchor); };

  function draw() {
    if (W < 2 || !shape || !node.isConnected) return;
    const { x0, x1, y0, y1 } = view.now, now = coefficients(), em = parseFloat(getComputedStyle(node).fontSize), ox = X(0), oy = Y(0), flat = plane();
    // Axes with a few numbers
    across.setAttribute("x2", W); across.setAttribute("y1", oy); across.setAttribute("y2", oy);
    up.setAttribute("y2", H); up.setAttribute("x1", ox); up.setAttribute("x2", ox);
    const sx = nice(((x1 - x0) / W) * em * 7), sy = nice(((y1 - y0) / H) * em * 5.4), list = [];
    const ly = Math.max(em * 1.2, Math.min(H - em * 0.7, oy + em * 1.35)), lx = Math.max(em * 2.6, Math.min(W - em * 0.4, ox - em * 0.6)), under = oy + em * 1.35 < H - em * 0.7;
    for (let k = Math.ceil(x0 / sx); k <= x1 / sx; k += 1) if (k && X(k * sx) > em && X(k * sx) < W - em) list.push([X(k * sx), ly, told(k * sx, sx), "middle"]);
    for (let k = Math.ceil(y0 / sy); k <= y1 / sy; k += 1) if (k && Y(k * sy) > em * 1.4 && Y(k * sy) < H - em * 1.6 && (Math.abs(Y(k * sy) - ly) > em * 1.2 || !under)) list.push([lx, Y(k * sy) + em * 0.3, told(k * sy, sy) + (flat ? "i" : ""), "end"]);
    const roots = (found?.roots || []).filter((one) => flat || one.real), spots = roots.map((one) => [X(one.re), flat ? Y(one.im) : oy]);
    const free_ = list.filter(([x, y, , end]) => !spots.some(([a, b]) => Math.abs(x - (end === "end" ? em : 0) - a) < em * 1.7 && Math.abs(y - b) < em * 1.9));
    labels(free_.length).forEach((one, i) => { if (free_[i]) put(one, ...free_[i]); });
    // The curve
    let d = "";
    if (!flat) for (let px = 0, pen = "M"; px <= W + 3; px += 3) { const y = Y(value(now, x0 + (px / W) * (x1 - x0))), inside = y > -H && y < 2 * H; if (inside) { d += `${pen}${px.toFixed(1)} ${y.toFixed(1)}`; pen = "L"; } else pen = "M"; }
    curve.setAttribute("d", d);
    const bends = flat ? [] : found?.turns || [];
    bendDots(bends.length).forEach((one, i) => { if (bends[i]) { one.setAttribute("cx", X(bends[i][0])); one.setAttribute("cy", Y(bends[i][1])); } });
    rootDots(roots.length).forEach((one, i) => {
      if (!roots[i]) return;
      const { re, im, short } = roots[i], x = X(re), y = flat ? Y(im) : oy, [dot, text] = one.children;
      dot.setAttribute("cx", x); dot.setAttribute("cy", y);
      one.toggleAttribute("data-lit", roots[i].n === lit);
      // Above the axis, on the side where the curve is not.
      const near = (x1 - x0) / 400, side = flat ? 0 : Math.sign(value(now, re + near)) - Math.sign(value(now, re - near)), touch = !flat && !side, high = touch && value(now, re + near) > 0;
      put(text, side ? x - side * 0.36 * em : x, (flat && im < 0) || high ? y + em * 2.3 : y - em * (side ? 1.05 : 1.5), short, side > 0 ? "end" : side < 0 ? "start" : "middle");
    });
    point();
    // Once it has come in, the dust stays close behind the hand.
    tool.give(page(), figure(), performance.now() - since > 1500 ? 5.2 : undefined);
  }
  let since = 0;
  const page = () => node.page;
  // The same for the dust: its circle is as high as half of the plot.
  const figure = () => {
    box ||= boxOf(node);
    const roots = (found?.roots || []).filter((one) => plane() || one.real), { x0, x1, y0, y1 } = view.now;
    return { figure: plane() ? "plane" : "curve", cx: box.left + W / 2, cy: box.top + H / 2, r: H / 2, data: { c: coefficients(), view: [x0, x1, y0, y1], roots: roots.map((one) => one.re), ims: roots.map((one) => one.im), wide: W / H, tall: 1 } };
  };

  // What is under the pointer
  function point() {
    const on = over && !held?.moved;
    here.toggleAttribute("data-on", Boolean(on)); readout.toggleAttribute("data-on", Boolean(on));
    if (!on) return;
    const { x0, x1, y0, y1 } = view.now, now = coefficients(), x = x0 + (over[0] / W) * (x1 - x0), step = nice((x1 - x0) / W), [line, dot] = here.children;
    const y = plane() ? y1 - (over[1] / H) * (y1 - y0) : value(now, x), py = Y(y);
    line.setAttribute("x1", over[0]); line.setAttribute("x2", over[0]); line.setAttribute("y1", plane() ? py : Math.max(0, Math.min(H, py))); line.setAttribute("y2", Math.max(0, Math.min(H, Y(0))));
    dot.setAttribute("cx", over[0]); dot.setAttribute("cy", py);
    const lines = plane() ? [`${told(x, step)} ${y < 0 ? "−" : "+"} ${told(Math.abs(y), step)}i`, `size ${told(size(now, x, y), nice((y1 - y0) / H))}`] : [`x  ${told(x, step)}`, `y  ${told(y, nice((y1 - y0) / H))}`];
    readout.replaceChildren(...lines.map((one) => h("span", null, one)));
    const w = readout.offsetWidth, t = readout.offsetHeight, py2 = plane() ? over[1] : Math.max(0, Math.min(H, py));
    readout.style.transform = `translate(${Math.round(over[0] + 16 + w > W ? over[0] - w - 16 : over[0] + 16)}px, ${Math.round(Math.max(4, Math.min(H - t - 4, py2 - t - 10)))}px)`;
  }

  // Moving it about: dragging, the wheel, and the keyboard
  let held = null;
  const away = () => { free = true; aim(); };
  const zoom = (much, px = W / 2, py = H / 2) => {
    const goal = target(), fx = goal.x0 + (px / W) * (goal.x1 - goal.x0), fy = goal.y1 - (py / H) * (goal.y1 - goal.y0), wide = (goal.x1 - goal.x0) * much;
    if (wide > 1e9 || wide < 1e-7) return;
    away();
    to({ x0: fx - (fx - goal.x0) * much, x1: fx + (goal.x1 - fx) * much, y0: fy - (fy - goal.y0) * much, y1: fy + (goal.y1 - fy) * much });
  };
  const pan = (dx, dy, at) => { const goal = target(), mx = (dx / W) * (goal.x1 - goal.x0), my = (dy / H) * (goal.y1 - goal.y0); away(); to({ x0: goal.x0 - mx, x1: goal.x1 - mx, y0: goal.y0 + my, y1: goal.y1 + my }, at); };
  let goal = null;
  const target = () => goal || { ...view.now }, to = (next, at) => { goal = next; turn(next, at); clearTimeout(to.off); to.off = setTimeout(() => { goal = null; }, 900); };
  node.addEventListener("wheel", (event) => { event.preventDefault(); const { left, top } = node.getBoundingClientRect(); zoom(Math.exp(Math.max(-120, Math.min(120, event.deltaY)) * 0.0022), event.clientX - left, event.clientY - top); }, { passive: false });
  node.addEventListener("pointerdown", (event) => { if (event.button || event.target.closest("button")) return; held = { x: event.clientX, y: event.clientY, moved: false }; node.setPointerCapture(event.pointerId); });
  node.addEventListener("pointermove", (event) => {
    const { left, top } = node.getBoundingClientRect();
    over = event.pointerType === "touch" && !held ? null : [event.clientX - left, event.clientY - top];
    if (held) { const dx = event.clientX - held.x, dy = event.clientY - held.y; if (held.moved || Math.hypot(dx, dy) > 4) { if (!held.moved) node.dataset.held = ""; held = { x: event.clientX, y: event.clientY, moved: true }; pan(dx, dy, true); } }
    point();
  });
  const drop = () => { held = null; delete node.dataset.held; point(); };
  node.addEventListener("pointerup", drop); node.addEventListener("pointercancel", drop);
  node.addEventListener("pointerleave", () => { over = null; point(); });
  node.addEventListener("dblclick", () => { free = false; aim(); });
  node.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[event.key];
    if (step) pan(...step); else if (event.key === "+" || event.key === "=") zoom(0.8); else if (event.key === "-") zoom(1.25); else if (event.key === "0") { free = false; aim(); } else return;
    event.preventDefault(); event.stopPropagation();
  });
  const measure = () => { if (node.clientWidth < 2 || node.clientHeight < 2) return; box = boxOf(node); const was = W; W = node.clientWidth; H = node.clientHeight; drawn.setAttribute("viewBox", `0 0 ${W} ${H}`); aim(was < 2); draw(); };
  const eye = new ResizeObserver(measure);
  eye.observe(node);

  function show(id) {
    way.set(id);
    free = false;
    node.dataset.way = id;
    node.setAttribute("aria-label", id === "plane" ? "The complex plane with the roots" : "The curve");
    aim();
    draw();
    since = performance.now();
    tool.form(page(), { pace: 2.4 });
    explain();
    onWay?.(id);
  }
  function explain() { const text = plane() ? "Along each ring the equation has the same size. The rings close in on its roots, where it is zero." : ""; if (says.textContent !== text) { says.textContent = text; if (text) enter(says, { y: 8, delay: 400 }); } }
  return {
    node, head, figure, show,
    get at() { return way.at; },
    // Numbers that are known at once, and what Python found out about them a moment later.
    set(next, at = false) { c = next; const five = [...Array(5 - next.length).fill(0), ...next]; shape.to(Object.fromEntries(five.map((one, i) => [`c${i}`, one])), at); },
    about(next, at) { found = next; aim(at); draw(); },
    light(n) { if (lit !== n) { lit = n; draw(); } },
    free() { free = false; }, begin() { since = performance.now(); },
    measure, end() { eye.disconnect(); view.stop(); shape.stop(); },
  };
}
