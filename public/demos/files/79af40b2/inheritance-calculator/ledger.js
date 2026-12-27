// The calculation, from what was left behind down to what everyone receives.
import { h } from "../shared/js/dom.js";
import { dustText } from "../shared/js/dust/heading.js";
import { icon } from "../shared/js/icons.js";
import { enter, enterAll, leave, quiet, rearrange } from "../shared/js/motion.js";
import { rolls, scrolls } from "../shared/js/parts.js";
import { amountField, fraction, tidy } from "./figures.js";
import { ORDER, amounts, chosen, count, family, pointed, result, taken as looking } from "./state.js";

const LINES = [["wealth", "Wealth", "Everything that was left behind"], ["zakat", "Zakat", "Zakat that has not been paid yet"], ["mehr", "Mehr", "Mehr that has not been paid to the wife yet"], ["loan", "Loan", "Loans that have not been paid back yet"], ["will", "Will", "For people who do not inherit, a third at most"]];

export function ledger({ onReport, onClear }) {
  const title = dustText("h1", "Inheritance", { own: true, class: "ledger-title" });

  // What was left behind, and what is taken off it first.
  const fields = new Map();
  const taken = h("div.taken", null, ...LINES.map(([name, label, about]) => {
    const input = h("input.figures", { type: "text", inputmode: "decimal", autocomplete: "off", spellcheck: "false", placeholder: "0", "aria-label": `${label}. ${about}` });
    const line = h("label.taken-line", { data: { name, tip: about } }, h("span.taken-name", null, label), input, name !== "wealth" && h("span.taken-minus.figures", { "aria-hidden": "true" }, h("b", null, "− "), h("i")));
    amountField(input, (text) => amounts.set({ ...amounts.now, [name]: text }));
    input.addEventListener("keydown", (event) => {
      const all = [...fields.values()], at = all.indexOf(input), next = { Enter: at + 1, ArrowDown: at + 1, ArrowUp: at - 1 }[event.key];
      if (next == null) return;
      event.preventDefault();
      if (all[next]) { all[next].focus(); all[next].select(); } else if (event.key === "Enter") input.blur();
    });
    fields.set(name, input);
    line.addEventListener("pointerenter", () => looking.set(name)); line.addEventListener("pointerleave", () => looking.set(document.activeElement?.closest?.(".taken-line")?.dataset.name || null));
    input.addEventListener("focus", () => looking.set(name)); input.addEventListener("blur", () => looking.set(null));
    line.addEventListener("pointerdown", (event) => { if (event.target !== input) { event.preventDefault(); input.focus(); input.select(); } });
    return line;
  }));
  const remark = h("p.ledger-remark", { "aria-live": "polite" });
  const divided = rolls("");
  const whole = h("div.whole", null, h("span", null, "To divide"), h("strong", null, divided));

  // Who receives what.
  const rows = new Map();
  const list = h("ul.shares", { "aria-label": "Shares" });
  const other = h("div.ledger-other");
  function row(who) {
    const name = h("span.share-name"), part = h("span.share-part"), percent = rolls(""), amount = rolls("");
    const line = h("button.share-line", { type: "button", "aria-expanded": "false", onClick: () => chosen.set(chosen.now === who ? null : who), onFocus: () => pointed.set(who), onBlur: () => pointed.set(null) }, name, part, h("span.share-percent", null, percent), h("span.share-amount", null, amount));
    const each = h("div.share-each.figures"), more = h("div.share-more");
    const node = h("li.share", { data: { who }, onPointerenter: () => pointed.set(who), onPointerleave: () => { if (pointed.now === who) pointed.set(null); } }, line, each, h("div.share-fold", null, more));
    return { node, line, name, part, percent, amount, each, more, said: "", open: false };
  }
  function tellRow(one, known) {
    const mine = rows.get(one.who), { node, name, part, percent, amount, each, more } = mine;
    name.textContent = one.count > 1 ? `${one.count} ${one.name}` : one.name;
    const text = one.share.join("/");
    if (part.dataset.text !== text) {
      const next = one.share[0] ? fraction(one.share) : h("span.share-none", null, "nothing");
      if (part.dataset.text && node.isConnected) enter(next, { y: 9, long: 700 });
      part.replaceChildren(next); part.dataset.text = text;
    }
    percent.set(one.share[0] ? `${Number(one.percent).toFixed(2)}%` : "", { up: Number(one.percent) >= (mine.was || 0) }); mine.was = Number(one.percent);
    amount.set(known && one.share[0] ? one.amount : "");
    const many = one.count > 1 && one.share[0];
    each.toggleAttribute("data-on", Boolean(many));
    if (many) each.replaceChildren(h("span", null, "each"), fraction(one.each), h("span", null, `${Number(one.eachPercent).toFixed(2)}%`), h("span", null, known ? one.eachAmount : ""));
    const said = JSON.stringify([one.why, one.first, one.share, one.changed]);
    if (said === mine.said) return;
    mine.said = said;
    const change = one.changed ? h("div.change", null, ...[["before", one.first], ["now", one.share]].map(([word, [over, under]]) => h("div.change-line", { data: { word } }, h("span", null, word), fraction([over, under]), h("i", { style: { "--long": `${((over / under) * 100) / Math.max(one.first[0] / one.first[1], one.share[0] / one.share[1])}%` } })))) : null;
    more.replaceChildren(...one.why.map((text) => h("p", null, text)), ...(change ? [change] : []));
  }
  // Long amounts, or little room: then every row has two lines, and the sum is smaller.
  function fit() {
    const room = page.clientWidth / parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!room) return;
    let most = 0;
    for (const { amount } of rows.values()) most = Math.max(most, (amount.getAttribute("aria-label") || "").length);
    page.toggleAttribute("data-tight", room < 19.2 + Math.max(0, most * 0.6 - 5.4));
    whole.style.setProperty("--fit", Math.min(1, (room - 6.4) / Math.max(1, (divided.getAttribute("aria-label") || "").length * 1.12)).toFixed(3));
  }
  function show(said) {
    if (!said) return;
    const { estate, people } = said, known = estate.known;
    // The amounts.
    for (const input of fields.values()) { const line = input.closest(".taken-line"), minus = line.querySelector(".taken-minus i"); line.toggleAttribute("data-some", Boolean(input.value && input.value !== "0")); if (minus) minus.textContent = input.value; }
    divided.set(known ? estate.divided : "");
    whole.toggleAttribute("data-on", known);
    const words = !known ? "" : !estate.enough ? (estate.short ? `Zakat, mehr and loan are ${estate.short} more than the wealth, so nothing is left to divide.` : "Zakat, mehr and loan take the whole wealth, so nothing is left to divide.") : estate.willCut ? `A will can give away a third of what is left after the debts, and not more. So ${estate.willPaid} of it is paid.` : "";
    if (remark.textContent !== words) { remark.textContent = words; if (words) enter(remark, { y: 8, long: 700 }); }
    // The people. Rows that stay glide to their new place, new ones come in.
    const there = people.map((one) => one.who), fresh = [];
    const change = () => {
      for (const [who, one] of [...rows]) if (!there.includes(who)) { rows.delete(who); const box = one.node.offsetTop; one.node.style.cssText = `position:absolute;left:0;right:0;top:${box}px`; leave(one.node, { x: -16, y: 0, long: 240 }); }
      for (const one of people) { if (!rows.has(one.who)) { rows.set(one.who, row(one.who)); fresh.push(one.who); } tellRow(one, known); }
      const wanted = ORDER_OF_LIST.filter((who) => rows.has(who)).map((who) => rows.get(who).node);
      let last = null;
      for (const node of wanted) { const at = last ? last.nextElementSibling : list.firstElementChild; if (at !== node) list.insertBefore(node, last ? last.nextSibling : list.firstChild); last = node; }
    };
    rearrange(() => [...rows.values()].map((one) => one.node).concat(other, foot), change, { long: 800 });
    enterAll(fresh.map((who) => rows.get(who).node), { x: -16, y: 0, long: 850 });
    // What belongs to nobody, and what has to be said about it.
    const parts = [];
    if (!people.length) {
      if (known && estate.enough) parts.push(h("p.ledger-note", null, "No relative is entered. In these rules the inheritance then goes to the Islamic government."));
      else parts.push(h("p.ledger-note", null, "Add the relatives who are left behind: choose them in the picture."));
    }
    if (said.people.length && said.left[0]) parts.push(h("div.share-line.is-left", null, h("span.share-name", null, "Not divided"), h("span.share-part", null, fraction(said.left)), h("span.share-percent.figures", null, `${Number(said.leftPercent).toFixed(2)}%`), h("span.share-amount.figures", null, known ? said.leftAmount : "")));
    if (said.over[0]) parts.push(h("div.share-line.is-left", null, h("span.share-name", null, "All together"), h("span.share-part", null, fraction(said.total)), h("span.share-percent.figures", null, `${Number(said.totalPercent).toFixed(2)}%`), h("span.share-amount.figures", null, known ? said.totalAmount : "")));
    for (const text of said.notes) parts.push(h("p.ledger-note.is-odd", null, icon("info"), h("span", null, text)));
    const key = JSON.stringify([people.length === 0, known, said.left, said.over, said.notes, estate.divided]);
    if (key !== other.dataset.key) { const was = other.dataset.key; other.dataset.key = key; other.replaceChildren(...parts); if (was && !quiet()) enterAll(parts, { y: 12, long: 800 }); }
    fit();
    save.disabled = !people.length;
    clear.disabled = !people.length && !Object.values(amounts.now).some(Boolean);
  }
  const ORDER_OF_LIST = ["husband", "wives", "father", "mother", "sons", "daughters", "paternal_grandfather", "paternal_grandmother", "maternal_grandmother", "brothers", "sisters", "grandsons", "granddaughters"];

  const save = h("button.pill", { type: "button", onClick: () => onReport() }, "Save as PDF", icon("arrow"));
  const clear = h("button.word", { type: "button", onClick: () => onClear() }, "Start again");
  const foot = h("div.ledger-foot", null, h("div.pills", null, save, clear), h("p.ledger-quiet", null, "This is an aid for calculating. For a real case, please ask a scholar."));
  const page = h("div.ledger-page", null, taken, remark, whole, list, other, foot);
  const view = h("div.ledger-view", null, page), node = h("aside.ledger", null, title, view);
  scrolls(page, { host: view });
  new ResizeObserver(fit).observe(page);

  function mark() {
    for (const [who, one] of rows) {
      const open = chosen.now === who;
      one.node.toggleAttribute("data-at", (pointed.now || chosen.now) === who);
      if (open === one.open) continue;
      one.open = open;
      one.node.toggleAttribute("data-open", open);
      one.line.setAttribute("aria-expanded", String(open));
      if (open) setTimeout(() => { if (one.open) one.node.scrollIntoView({ block: "nearest", behavior: quiet() ? "auto" : "smooth" }); }, 320);
    }
  }
  result.on((said) => { show(said); mark(); });
  pointed.on(mark); chosen.on(mark);
  if (result.now) show(result.now);

  return {
    node, title, save,
    parts: () => [...taken.children, whole, list, other, foot],
    clear() { for (const input of fields.values()) input.value = ""; amounts.set(Object.fromEntries(LINES.map(([name]) => [name, ""]))); family.set({}); chosen.set(null); },
    fill(values) { for (const [name, input] of fields) input.value = tidy(String(values[name] || "")); amounts.set(Object.fromEntries([...fields].map(([name, input]) => [name, input.value]))); },
    count,
    order: ORDER,
  };
}
