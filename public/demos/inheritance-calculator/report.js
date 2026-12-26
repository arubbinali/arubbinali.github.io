// The calculation on paper. The button grows into the sheet and the sheet goes back into the button;
// what is printed is exactly what is seen here.
import { Stopped, call, inWindow, onSite, tell } from "../shared/js/bridge.js";
import { h, svg } from "../shared/js/dom.js";
import { icon } from "../shared/js/icons.js";
import { EASE, enter, enterAll, quiet, springs } from "../shared/js/motion.js";
import { isCovered, note } from "../shared/js/parts.js";
import { fraction } from "./figures.js";
import { middle } from "./pattern.js";
import { ORDER, amounts, result } from "./state.js";

const FULL = Math.PI * 2;
const day = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

// The star in lines, cut where one share ends and the next begins, like the one of dust.
function star(said, start) {
  const list = [];
  for (const who of ORDER) { const one = said.people.find((other) => other.who === who); if (one?.share[0]) list.push({ who, name: one.count > 1 ? `${one.count} ${one.name}` : one.name, share: one.share, part: one.share[0] / one.share[1], many: one.count }); }
  if (said.left[0]) list.push({ who: "nobody", name: "Not divided", share: said.left, part: said.left[0] / said.left[1], many: 1 });
  const all = list.reduce((sum, one) => sum + one.part, 0) || 1, R = 38, apart = list.length > 1 ? 2.1 : 0, cut = 0.42, lines = middle(0.036), groups = [];
  let turn = start;
  for (const one of list) { one.from = turn; one.wide = (one.part / all) * FULL; one.mid = turn + one.wide / 2; one.x = Math.cos(one.mid); one.y = Math.sin(one.mid); one.d = ""; turn += one.wide; one.lines = (one.wide / one.many) * R > 2.4 ? one.many : 1; }
  const owner = (x, y) => {
    const r = Math.hypot(x, y) * R, angle = Math.atan2(y, x);
    for (const one of list) {
      const inside = ((angle - one.from) % FULL + FULL) % FULL;
      if (inside >= one.wide) continue;
      if (list.length > 1 && Math.min(inside, one.wide - inside) * r < cut) return null;
      if (one.lines > 1) { const each = one.wide / one.many, k = Math.round(inside / each); if (k > 0 && k < one.many && Math.abs(inside - k * each) * r < cut * 0.7) return null; }
      return one;
    }
    return null;
  };
  const f = (n) => n.toFixed(2);
  const add = (pieces) => {
    let now = null, from = null, last = null;
    const end = () => { if (now && now.who !== "nobody") now.d += `M${f(from[0] * R)} ${f(from[1] * R)}L${f(last[0] * R)} ${f(last[1] * R)}`; };
    for (const [x, y, x1, y1] of pieces) { const one = owner((x + x1) / 2, (y + y1) / 2); if (one !== now) { end(); now = one; from = [x, y]; } last = [x1, y1]; }
    end();
  };
  for (const [a, b, c, d] of lines) add(Array.from({ length: 40 }, (_, i) => { const s = i / 40, t = (i + 1) / 40; return [a + (c - a) * s, b + (d - b) * s, a + (c - a) * t, b + (d - b) * t]; }));
  // Its rim, as real arcs.
  for (const r of [1.045, 1.063]) for (const one of list) {
    if (one.who === "nobody") continue;
    const each = one.wide / one.lines, gap = list.length > 1 || one.lines > 1 ? cut / (r * R) : 0;
    for (let k = 0; k < one.lines; k += 1) {
      const s = one.from + k * each + gap, t = one.from + (k + 1) * each - gap, half = (s + t) / 2, p = (a) => `${f(r * R * Math.cos(a))} ${f(r * R * Math.sin(a))}`;
      if (t > s) one.d += `M${p(s)}A${f(r * R)} ${f(r * R)} 0 0 1 ${p(half)}A${f(r * R)} ${f(r * R)} 0 0 1 ${p(t)}`;
    }
  }
  list.forEach((one, i) => {
    const place = `translate(${f(one.x * apart)} ${f(one.y * apart)})`;
    if (one.who === "nobody") {
      // Nobody receives it, so it is only loose dust.
      let seed = 7; const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const dots = Array.from({ length: Math.round(900 * (one.part / all)) }, () => { const a = one.from + one.wide * chance(), r = R * Math.sqrt(0.08 + 0.92 * chance()); return `M${f(r * Math.cos(a))} ${f(r * Math.sin(a))}h.01`; }).join("");
      groups.push(svg("path", { d: dots, transform: place, "stroke-width": ".28", "stroke-linecap": "round", opacity: ".5" }));
    } else groups.push(svg("path", { d: one.d, transform: place, "stroke-width": ".17", opacity: i % 2 && list.length > 2 ? ".62" : "1" }));
  });
  // The names around it, moved apart where they are close to each other.
  const labels = list.map((one) => ({ ...one, side: one.x < 0 ? -1 : 1, at: one.y * (R + 9) }));
  for (const side of [-1, 1]) {
    const here = labels.filter((one) => one.side === side).sort((a, b) => a.at - b.at), gap = 10.4;
    for (let pass = 0; pass < 40; pass += 1) for (let i = 1; i < here.length; i += 1) { const close = gap - (here[i].at - here[i - 1].at); if (close > 0) { here[i].at += close / 2; here[i - 1].at -= close / 2; } }
    for (const one of here) one.at = Math.max(-52, Math.min(52, one.at));
  }
  const names = labels.map((one) => {
    const x = one.side * 48.5, edge = [one.x * (R * 1.075 + apart), one.y * (R * 1.075 + apart)];
    return svg("g", null, svg("path", { d: `M${f(edge[0])} ${f(edge[1])}C${f(edge[0] + one.x * 5)} ${f(edge[1] + one.y * 5)} ${f(x - one.side * 6)} ${f(one.at)} ${f(x - one.side * 1.4)} ${f(one.at)}`, "stroke-width": ".16", opacity: ".55" }),
      svg("text", { x: f(x), y: f(one.at - 1), "text-anchor": one.side < 0 ? "end" : "start", class: "paper-star-name" }, one.name),
      svg("text", { x: f(x), y: f(one.at + 5), "text-anchor": one.side < 0 ? "end" : "start", class: "paper-star-share" }, one.share[1] === 1 ? String(one.share[0]) : one.share.join("/")));
  });
  return svg("svg", { viewBox: "-76 -55 152 110", class: "paper-star", fill: "none", stroke: "currentColor", "aria-hidden": "true" }, ...groups, ...names);
}

const LINES = [["zakat", "Zakat"], ["mehr", "Mehr"], ["loan", "Loan"]];
function write(said, start, whose) {
  const { estate, people } = said, known = estate.known, page = () => h("section.paper-page");
  const sum = known ? h("dl.paper-sum.figures", null,
    ...[["Wealth", estate.wealth], ...LINES.filter(([name]) => estate[name]).map(([name, label]) => [label, `− ${estate[name]}`]), estate.will && [estate.willCut ? "Will, a third at most" : "Will", `− ${estate.willPaid}`], ["To divide", estate.divided, true]]
      .filter(Boolean).map(([label, text, strong]) => h("div", { data: { strong } }, h("dt", null, label), h("dd", null, text)))) : null;
  const row = (name, share, percent, amount, kind) => h("tr", { data: { kind } }, h("th", { scope: "row" }, name), h("td", null, share), h("td", null, percent), known && h("td", null, amount));
  const part = (share) => (share[0] ? fraction(share) : "nothing"), many = (text) => `${Number(text).toFixed(2)}%`;
  const rows = people.flatMap((one) => {
    const some = one.share[0], name = one.count > 1 ? `${one.count} ${one.name}` : one.name;
    return [row(name, part(one.share), some ? many(one.percent) : "", some ? one.amount : ""), one.count > 1 && some ? row("each", fraction(one.each), many(one.eachPercent), one.eachAmount, "each") : null].filter(Boolean);
  });
  if (said.left[0]) rows.push(row("Not divided", fraction(said.left), many(said.leftPercent), said.leftAmount, "odd"));
  if (said.over[0]) rows.push(row("All together", fraction(said.total), many(said.totalPercent), said.totalAmount, "odd"));
  const blocks = [
    h("header.paper-head", null, h("h1", null, "Inheritance"), h("p", null, whose && h("strong", null, `The estate of ${whose}`), h("span", null, day()))),
    h("div.paper-top", { data: { bare: !known } }, sum, star(said, start)),
    h("table.paper-table.figures", null, h("thead", null, h("tr", null, h("th", null, "Relative"), h("th", null, "Share"), h("th", null, "Percent"), known && h("th", null, "Amount"))), h("tbody", null, ...rows)),
    ...said.notes.map((text) => h("p.paper-note", null, text)),
    h("h2.paper-why", null, "How these shares came to be"),
    ...people.map((one) => h("div.paper-reason", null, h("h3", null, one.count > 1 ? `${one.count} ${one.name}` : one.name), h("div", null, ...one.why.map((text) => h("p", null, text)), null))),
    h("p.paper-last", null, "Worked out with the Inheritance Calculator. It is an aid for calculating. For a real case, please ask a scholar."),
  ];
  return { blocks, page };
}

export function report({ from, start }) {
  let layer = null;
  const pages = h("div.paper-pages"), sheet = h("div.paper-back", { "aria-hidden": "true" });
  const whose = h("input", { type: "text", maxlength: "60", spellcheck: "false", autocomplete: "off" });
  const save = h("button.pill", { type: "button", onClick: () => keep() }, onSite ? "Print or save" : "Save", icon("save"));
  const back = h("button.pill.is-soft.is-still", { type: "button", onClick: () => close() }, "Back");
  const side = h("div.paper-side", null, h("label.entry", null, h("span", null, "Whose estate is it?"), whose), h("p.entry-note", null, "Only if it should stand on the page. It is not kept."), h("div.pills", null, save, back));
  const view = h("div.paper-view.scrolls", null, pages), node = h("div.paper", { role: "dialog", "aria-modal": "true", "aria-label": "The calculation on paper", data: { over: "" } }, sheet, view, side);

  function lay() {
    const said = result.now; if (!said) return;
    const { blocks, page } = write(said, start(), whose.value.trim());
    // Block by block onto the page, and onto the next one once it is full.
    let now = page(); pages.replaceChildren(now);
    const full = () => now.scrollHeight > now.clientHeight + 1;
    for (const [i, block] of blocks.entries()) {
      now.append(block);
      const next = blocks[i + 1];
      if (block.matches(".paper-why") && next) { now.append(next); const over = full(); next.remove(); if (!over) continue; } else if (!full()) continue;
      if (now.children.length === 1) continue;
      now = page(); pages.append(now); now.append(block);
    }
    if (pages.children.length > 1) [...pages.children].forEach((one, i) => { one.dataset.page = `${i + 1} of ${pages.children.length}`; });
  }

  let motion = null;
  const box = () => { const one = pages.firstElementChild.getBoundingClientRect(); return { x: one.left, y: one.top, w: one.width, h: one.height, r: 3 }; };
  const button = () => { const one = from().getBoundingClientRect(); return { x: one.left, y: one.top, w: one.width, h: one.height, r: one.height / 2 }; };
  // The words lie still on the page, and the sheet uncovers them as it grows.
  const draw = ({ x, y, w, h: high, r, on }) => {
    sheet.style.cssText = `width:${w}px;height:${high}px;border-radius:${r}px;transform:translate(${x}px,${y}px)`;
    node.style.setProperty("--on", Math.max(0, Math.min(1, on)).toFixed(3));
    const page = pages.firstElementChild, goal = page?.getBoundingClientRect(), cut = goal && [y - goal.top, goal.right - x - w, goal.bottom - y - high, x - goal.left].map((one) => Math.max(0, one));
    if (page) page.style.clipPath = cut.some((one) => one > 0.6) ? `inset(${cut.map((one) => `${one.toFixed(1)}px`).join(" ")} round ${r}px)` : "";
  };

  function open() {
    if (layer) return;
    layer = node; delete node.dataset.out; node.inert = false;
    document.body.append(node);
    lay();
    motion ||= springs({ ...button(), on: 0 }, draw, 8.5);
    motion.to({ ...button(), on: 0 }, true);
    motion.to({ ...box(), on: 1 });
    from().style.visibility = "hidden";
    const first = [...pages.firstElementChild.children];
    enterAll(first, { y: 14, step: 45, delay: 170, long: 900 });
    enterAll(side.children, { x: 18, y: 0, step: 60, delay: 200, long: 900 });
    const picture = pages.querySelector(".paper-star");
    if (!quiet()) picture.animate([{ clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(72% at 50% 50%)" }], { duration: 1500, delay: 260, easing: EASE, fill: "backwards" });
    // What stands on the page comes in on the sheet, not before it.
    setTimeout(() => save.focus({ preventScroll: true }), 30);
  }
  function close() {
    if (!layer) return;
    layer = null; node.dataset.out = ""; node.inert = true;
    view.scrollTop = 0;
    motion.to({ ...button(), on: 0 });
    setTimeout(() => { if (layer) return; node.remove(); from().style.visibility = ""; from().focus({ preventScroll: true }); }, quiet() ? 60 : 460);
  }
  async function keep() {
    const name = whose.value.trim(), date = new Date(), file = ["Inheritance", name.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim(), `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`].filter(Boolean).join(" ");
    const title = document.title;
    document.title = file;
    if (!inWindow) { print(); document.title = title; return; }
    save.disabled = true;
    try {
      const path = await call("report", { name: `${file}.pdf` });
      if (path) { note("The PDF is saved", { action: "Open", onAction: () => tell("shell.open", { path }) }); close(); }
    } catch (problem) { if (!(problem instanceof Stopped)) note(problem.message); } finally { save.disabled = false; document.title = title; }
  }
  whose.addEventListener("input", () => lay());
  whose.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); keep(); } });
  view.addEventListener("pointerdown", (event) => { if (event.target === view || event.target === pages) close(); });
  addEventListener("keydown", (event) => {
    if (!layer || isCovered()) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    if (event.key === "Tab") { const all = [whose, save, back], at = all.indexOf(document.activeElement); event.preventDefault(); all[(at + (event.shiftKey ? -1 : 1) + all.length) % all.length].focus(); }
  }, true);
  addEventListener("resize", () => { if (layer) { lay(); motion.to({ ...box(), on: 1 }, true); } });
  view.addEventListener("scroll", () => { if (layer) motion.to({ ...box(), on: 1 }, true); }, { passive: true });
  return { open, close, get isOpen() { return Boolean(layer); }, amounts, enter };
}
