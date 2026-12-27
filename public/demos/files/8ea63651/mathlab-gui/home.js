// The first screen: every tool as a large word, and beside them the figure of the one that is
// pointed at, made of dust.
import { h } from "../shared/js/dom.js";
import { dustText, pass, placeOf } from "../shared/js/dust/heading.js";
import { enter, enterAll, leave } from "../shared/js/motion.js";
import { GROUPS, TOOLS } from "./tools.js";

export function home({ onPoint, onOpen }) {
  const title = dustText("h1", "MathLab GUI", { own: true, class: "home-title" });
  const words = new Map(), about = h("p.home-about", { "aria-live": "off" });
  const list = h("div.home-list", null, GROUPS.map(([group, tools]) => h("section", { "aria-label": group }, h("h2", null, group), h("div", null, tools.map(([id, name, what]) => {
    const live = h("em", { "aria-hidden": "true" }), word = h("button", { type: "button", data: { id }, "aria-description": what, onClick: () => onOpen(id) }, h("span", null, name), live);
    word.addEventListener("pointerenter", () => point(id)); word.addEventListener("focus", () => { if (word.matches(":focus-visible")) point(id); });
    words.set(id, { word, live, name: word.firstChild });
    return word;
  })))));
  const node = h("div.home", null, h("div.home-head", null, title), list, about);
  let at = null, off = 0, away = false;
  list.addEventListener("pointerleave", () => point(null));
  // The words are close to each other, so the figure only turns once the pointer rests on one.
  function point(id, now = false) {
    clearTimeout(off);
    if (now) mark(id); else off = setTimeout(mark, id ? 70 : 420, id);
  }
  function mark(id) {
    if (id === at || away) return;
    at = id;
    list.toggleAttribute("data-pointed", Boolean(id));
    for (const [name, one] of words) one.word.toggleAttribute("data-at", name === id);
    const text = TOOLS.get(id)?.about || "";
    if (text) { about.textContent = text; enter(about, { y: 10, long: 700 }); }
    about.toggleAttribute("data-none", !text);
    onPoint(id);
  }
  // Up, down, left and right through the words.
  list.addEventListener("keydown", (event) => {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key], from = document.activeElement?.closest?.(".home-list button");
    if (!way || !from) return;
    event.preventDefault();
    const box = from.getBoundingClientRect(), x = box.left, y = box.top;
    let best = null, least = 1e9;
    for (const { word } of words.values()) {
      if (word === from) continue;
      const { left, top } = word.getBoundingClientRect(), dx = left - x, dy = top - y;
      if (way[0] ? dx * way[0] <= 2 || Math.abs(dy) > 8 : dy * way[1] <= 8) continue;
      const far = way[0] ? Math.abs(dx) : Math.abs(dy) * 10 + Math.abs(dx);
      if (far < least) { least = far; best = word; }
    }
    best?.focus();
  });

  // A word of the list made of dust, exactly over the one that is written there, or over where that
  // one will be once it is back.
  let ghost = null;
  const lay = (id, hear) => {
    ghost?.end();
    const { word, name } = words.get(id), box = name.getBoundingClientRect(), [left, top] = hear ? placeOf(name).map((one, i) => one + (i ? 0 : 6)) : [box.left, box.top], base = node.getBoundingClientRect();
    const copy = dustText("span", TOOLS.get(id).name, { own: true, hear, class: "home-ghost", style: { left: `${left - base.left}px`, top: `${top - base.top}px`, "font-size": getComputedStyle(name).fontSize } });
    node.append(copy);
    copy.dust.ready = true; copy.dust.lay();
    word.dataset.ghost = "";
    const timer = setTimeout(() => mine.end(), 3600);
    const mine = { copy, end(soft) { clearTimeout(timer); if (ghost === mine) ghost = null; delete word.dataset.ghost; if (soft) leave(copy, { y: 0, long: 420 }); else { copy.dust.end(); copy.remove(); } } };
    return (ghost = mine);
  };
  return {
    node, title, words, point,
    get at() { return at; },
    // Where the figure stands: to the right of the words.
    place() {
      const box = node.getBoundingClientRect(), right = Math.max(...[...list.querySelectorAll("section > div")].map((one) => one.lastElementChild.getBoundingClientRect().right));
      const room = box.right - right, r = Math.min(room * 0.46, box.height * 0.36, 460);
      return { cx: right + room * 0.54, cy: box.top + box.height * 0.47, r: Math.max(110, r) };
    },
    come(delay = 0) { enterAll(list.children, { y: 26, step: 70, delay, long: 1200 }); },
    // What was clicked becomes the heading of the tool, and the other words make room.
    go(id, heading) {
      const { copy } = lay(id);
      copy.dust.stand();
      pass(copy, heading);
      title.dust.go();
      away = true;
      clearTimeout(off);
      node.dataset.away = "";
      node.inert = true;
    },
    // And back again: the heading folds into its word.
    back(id, heading) {
      away = false;
      delete node.dataset.away;
      node.inert = false;
      const mine = lay(id, (news) => { if (news === "stands") mine.end(true); });
      if (mine.copy.dust.none || !mine.copy.dust.word) { heading.dust.go(); mine.end(); } else pass(heading, mine.copy);
      title.dust.come();
      at = null;
      mark(id);
      words.get(id).word.focus({ preventScroll: true });
    },
  };
}
