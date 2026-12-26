// The family around what is left behind. Everyone there could be has a place; whoever is there is
// joined to a share of the star by a line of dust.
import { announce, h, settled } from "../shared/js/dom.js";
import { openField } from "../shared/js/field.js";
import { icon } from "../shared/js/icons.js";
import { quiet } from "../shared/js/motion.js";
import { note } from "../shared/js/parts.js";
import { fraction } from "./figures.js";
import { NAMES, ORDER, barred, chosen, count, family, looked, most, pointed, result, set, taken } from "./state.js";

// Where everyone has their place, in steps of the letter size from the middle, and where the name
// stands beside the ring. `through`: whoever the line passes on the way.
const PLACES = {
  paternal_grandfather: { x: -13.4, row: -2, side: "over", through: "father" }, paternal_grandmother: { x: 0, row: -2, side: "over", through: "father" }, maternal_grandmother: { x: 13.4, row: -2, side: "over", through: "mother" },
  father: { x: -6.7, row: -1, side: "left" }, mother: { x: 6.7, row: -1, side: "right" },
  husband: { row: 0, y: -1.75, side: "left" }, wives: { row: 0, y: 1.75, side: "left" }, brothers: { row: 0, y: -1.75, side: "right" }, sisters: { row: 0, y: 1.75, side: "right" },
  sons: { x: -6.7, row: 1, side: "left" }, daughters: { x: 6.7, row: 1, side: "right" }, grandsons: { x: -7, row: 2, side: "under" }, granddaughters: { x: 7, row: 2, side: "under" },
};
const RAD = Math.PI / 180, FULL = Math.PI * 2;

export function picture(stage) {
  const area = Math.max(screen.availWidth * screen.availHeight, innerWidth * innerHeight);
  const field = openField(stage, { forms: new URL("./forms.js", import.meta.url), count: Math.round(Math.min(105000, Math.max(56000, area * 0.026))) });
  const nodes = new Map();
  let plan = null, start = 0, shown = false;

  const heart = h("div.heart", null, h("span", null, "The deceased"), h("strong"));
  const host = h("div.picture", { role: "group", "aria-label": "The family" }, heart);
  for (const who of ORDER) {
    const single = most(who) === 1;
    const label = h("span.person-label"), share = h("span.person-share");
    const name = h("button.person-name", { type: "button", onClick: () => press(who), onFocus: () => pointed.set(count(who) ? who : null), onBlur: () => pointed.set(null) }, h("i"), h("span.person-text", null, label, share));
    const less = h("button.round.person-less", { type: "button", tabIndex: -1, "aria-label": single ? "Remove" : "One less", onClick: () => change(who, -1) }, icon(single ? "cross" : "minus"));
    const more = single ? null : h("button.round.person-more", { type: "button", tabIndex: -1, "aria-label": "One more", onClick: () => change(who, 1) }, icon("plus"));
    const node = h("div.person", { data: { who, side: PLACES[who].side }, onPointerenter: () => { if (count(who)) pointed.set(who); }, onPointerleave: () => { if (pointed.now === who) pointed.set(null); } }, name, h("span.person-count", null, less, more));
    name.addEventListener("keydown", (event) => keys(event, who));
    nodes.set(who, { node, name, label, share, less, more, shares: "" });
    host.append(node);
  }

  function press(who) {
    if (!count(who)) { change(who, 1); return; }
    chosen.set(chosen.now === who ? null : who);
  }
  function change(who, by) {
    const why = by > 0 ? barred(who) : "";
    if (why) { note(why); return; }
    if (!set(who, count(who) + by)) return;
    if (plan && by > 0) { const [x, y] = plan.rings[who]; field.pulse(x, y, 0.5, 120); }
    const now = count(who);
    if (now) pointed.set(who); else pointed.set(null);
    announce(now ? `${now} ${NAMES[who][+(now !== 1)]}` : `${NAMES[who][0]} removed`);
  }
  let typed = {};
  function keys(event, who) {
    const { key } = event;
    if (key === "+" || key === "=") change(who, 1);
    else if (key === "-") change(who, -1);
    else if (key === "Delete" || key === "Backspace") set(who, 0);
    else if (/^[0-9]$/.test(key) && most(who) > 1) {
      // Figures typed quickly one after the other are one number.
      const quick = typed.who === who && event.timeStamp - typed.at < 900, number = Number(quick ? typed.text + key : key);
      typed = { who, at: event.timeStamp, text: String(number) };
      if (number && !count(who) && barred(who)) note(barred(who)); else set(who, number);
    }
    else if (key.startsWith("Arrow")) {
      // To whoever is next in that direction.
      const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key], [x, y] = plan.rings[who];
      let best = null, least = Infinity;
      for (const other of ORDER) { if (other === who) continue; const [a, b] = plan.rings[other], along = (a - x) * dx + (b - y) * dy, off = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (along > 4 && along + off * 2.2 < least) { least = along + off * 2.2; best = other; } }
      if (best) nodes.get(best).name.focus();
    } else return;
    event.preventDefault();
  }

  // The places, for the room there is.
  function lay() {
    const box = host.getBoundingClientRect(), u = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (box.width < 10) return;
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const R = Math.max(70, Math.min((box.height / 2 - 9.3 * u) / 1.075, box.width / 2 - 10.4 * u, 27 * u)), rows = { 1: R * 1.07 + 1.9 * u, 2: R * 1.07 + 5 * u };
    const rings = {};
    for (const who of ORDER) {
      const p = PLACES[who], side = R * 1.075 + 1.7 * u;
      rings[who] = p.row ? [cx + p.x * u, cy + Math.sign(p.row) * rows[Math.abs(p.row)]] : [cx + (p.side === "left" ? -side : side), cy + p.y * u];
      Object.assign(nodes.get(who).node.style, { left: `${rings[who][0] - box.left}px`, top: `${rings[who][1] - box.top}px` });
    }
    Object.assign(heart.style, { left: `${cx - box.left}px`, top: `${cy - box.top}px` });
    heart.style.setProperty("--room", `${R * 0.47}px`);
    plan = { cx, cy, radius: R, rings, u, box };
    fit();
    show(true);
  }
  // The line from the star leads to a ring. For grandparents and grandchildren it goes on from
  // whoever stands between, softly.
  function lineTo(who) {
    const { rings, u } = plan, p = PLACES[who], to = rings[p.through || who];
    if (!p.through) return { to, end: u * 0.5 };
    const [x, y] = rings[who], [mx, my] = to, end = y + u * 0.55, far = (my - end) * 0.55;
    return { to, end: 0, more: [[mx, my], [mx, my - far], [x, end + far], [x, end]] };
  }
  const facing = (who) => { const { cx, cy, rings } = plan, p = PLACES[who], [x, y] = rings[p.through || who]; return Math.atan2(y - cy, x - cx); };

  // Turns the shares so that each lies as near as it can to whoever receives it.
  function turned(list, all) {
    if (!list.length) return start;
    let best = start, least = Infinity;
    for (let k = 0; k < 24; k += 1) {
      const from = k * 15 * RAD; let a = from, cost = 0;
      for (const [who, share] of list) { const wide = (share / all) * FULL; if (who !== "nobody") { const off = Math.abs(((a + wide / 2 - facing(who)) % FULL + FULL + Math.PI) % FULL - Math.PI); cost += (0.25 + share) * off * off; } a += wide; }
      const move = Math.abs(((from - start) % FULL + FULL + Math.PI) % FULL - Math.PI);
      cost += move * 0.02;
      if (cost < least - 1e-9) { least = cost; best = from; }
    }
    return best;
  }

  let now = null;
  function show(there = false) {
    if (!plan) return;
    const said = result.now, sectors = {}, list = [], u = plan.u;
    for (const one of said?.people || []) if (one.share[0]) sectors[one.who] = { share: one.share[0] / one.share[1], count: one.count };
    const left = said?.people.length ? said.left[0] / said.left[1] : 0;
    for (const who of ORDER) if (sectors[who]) list.push([who, sectors[who].share]);
    if (left) list.push(["nobody", left]);
    const all = list.reduce((sum, [, share]) => sum + share, 0);
    start = turned(list, all);
    const mids = {}, lines = {}; let a = start;
    for (const [who, share] of list) { const wide = (share / all) * FULL; mids[who] = [a, wide]; a += wide; }
    for (const one of said?.people || []) lines[one.who] = { ...lineTo(one.who), face: facing(one.who), faint: !sectors[one.who] };
    const { parts = {}, enough = true, known = false } = said?.estate || {};
    const rings = ["zakat", "mehr", "loan", "will"].map((name) => (known ? parts[name] || 0 : 0)), sum = rings.reduce((x, y) => x + y, 0);
    const nothing = known && !enough;
    if (nothing || sum > 0.985) rings.forEach((one, i) => { rings[i] = (one / sum) * (nothing ? 1 : 0.985); });
    const quietly = ORDER.map((who) => { const box = nodes.get(who).node.querySelector(".person-text").getBoundingClientRect(); return [box.left - 10, box.top - 8, box.width + 20, box.height + 16]; });
    now = { order: ORDER, sectors, left, over: said?.over ? said.over[0] / said.over[1] : 0, nothing, ring: ["zakat", "mehr", "loan", "will"].indexOf(taken.now), start, cx: plan.cx, cy: plan.cy, radius: plan.radius, rings, lines, quietly, at: at(), still: quiet() };
    now.mids = mids;
    if (!shown) { field.form("estate", now, { pace: 2.9, reach: 120, force: 800 }); shown = true; } else field.give(now);
  }
  const at = () => { const who = looked(); return who && count(who) ? who : null; };

  // The names, their numbers and what they receive.
  function tell() {
    const said = result.now, by = new Map((said?.people || []).map((one) => [one.who, one]));
    for (const who of ORDER) {
      const { node, name, label, share, less, more } = nodes.get(who), number = count(who), one = by.get(who), why = number ? "" : barred(who);
      node.toggleAttribute("data-here", number > 0);
      node.toggleAttribute("data-barred", Boolean(why));
      label.textContent = number > 1 ? `${number} ${NAMES[who][1]}` : NAMES[who][+(most(who) > 1 && !number)];
      const text = !number ? "" : one ? (one.share[0] ? one.share.join("/") : "nothing") : nodes.get(who).shares;
      if (text !== nodes.get(who).shares) { nodes.get(who).shares = text; share.replaceChildren(...(text ? [text === "nothing" ? text : fraction(one.share)] : [])); }
      if (why) name.dataset.tip = why; else delete name.dataset.tip;
      name.setAttribute("aria-label", number ? `${label.textContent}, ${text}` : `Add ${NAMES[who][0].toLowerCase()}`);
      node.style.setProperty("--wide", `${label.parentElement.offsetWidth}px`);
      less.disabled = !number; if (more) more.disabled = number >= most(who);
    }
    const { known, divided } = said?.estate || {};
    heart.querySelector("strong").textContent = known ? divided.replace(/\.00$/, "") : "";
    fit();
  }
  // What stands in the middle of the star has to have room there. If it has none, it is beside it anyway.
  function fit() {
    if (!plan) return;
    const strong = heart.querySelector("strong"), room = (plan.radius * 0.5) / plan.u, wide = strong.textContent.length * 0.6, size = Math.min(1.12, room / Math.max(1, wide));
    strong.style.fontSize = `${size.toFixed(3)}rem`;
    heart.toggleAttribute("data-small", room < 5.4);
    heart.toggleAttribute("data-none", size < 0.62);
  }
  const mark = () => { for (const [who, { node }] of nodes) node.toggleAttribute("data-at", at() === who); if (now) { now.at = at(); field.give({ at: now.at }); } };

  // The star can be pressed as well: whoever a share belongs to.
  function under(event) {
    if (!plan || !now || event.target.closest?.(".person")) return null;
    const x = event.clientX - plan.cx, y = event.clientY - plan.cy, r = Math.hypot(x, y) / plan.radius;
    if (r > 1.09 || r < 0.24) return null;
    const turn = Math.atan2(y, x);
    for (const [who, [from, wide]] of Object.entries(now.mids)) if (((turn - from) % FULL + FULL) % FULL < wide) return who === "nobody" ? null : who;
    return null;
  }
  host.addEventListener("pointermove", (event) => { if (event.target.closest?.(".person")) return; const who = under(event); host.style.cursor = who ? "pointer" : ""; if (pointed.now !== who) pointed.set(who); });
  host.addEventListener("pointerleave", () => pointed.set(null));
  host.addEventListener("click", (event) => { const who = under(event); if (who) chosen.set(chosen.now === who ? null : who); });

  family.on(tell);
  result.on(() => { tell(); show(); });
  pointed.on(mark); chosen.on(mark);
  taken.on((name) => { if (now) field.give({ ring: ["zakat", "mehr", "loan", "will"].indexOf(name) }); });
  document.fonts.ready.then(tell);
  tell();
  const eye = new ResizeObserver(settled(30, lay));
  eye.observe(host);
  stage.append(host);
  requestAnimationFrame(tell);
  lay();
  return { node: host, field, lay, get start() { return start; }, people: () => [...nodes.values()].map((one) => one.node), first: () => nodes.get("husband").name };
}
