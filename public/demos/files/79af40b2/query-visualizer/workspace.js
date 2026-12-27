// Where the work is done: the places on the side, the query on top, and below it what it answered.
import { Refused, Stopped, call, copyText, onSite } from "../shared/js/bridge.js";
import { announce, h, later } from "../shared/js/dom.js";
import { dustText } from "../shared/js/dust/heading.js";
import { icon } from "../shared/js/icons.js";
import { EASE, enter, enterAll, leave, quiet } from "../shared/js/motion.js";
import { ask, choice, isCovered, note, over, scrolls } from "../shared/js/parts.js";
import { tree } from "../shared/js/tree.js";
import { editor } from "./editor.js";
import { many, names, past } from "./places.js";
import { scrub } from "./scrub.js";
import { structure } from "./structure.js";
import { dataTable } from "./table.js";
import { quoted } from "./words.js";

const DONE = { INSERT: "added", REPLACE: "written", UPDATE: "changed", DELETE: "deleted" };
const SHAPED = { CREATE: "created", DROP: "dropped", ALTER: "altered", TRUNCATE: "emptied", RENAME: "renamed" };
const pen = document.createElement("canvas").getContext("2d");
const time = (ms) => (ms < 1 ? "under 1 ms" : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`);

export function workspace({ field, onLeave }) {
  let space = null, base = null, table = null, current = null, running = null, log = [], view = "answer", seen = null, form = null;
  const schemas = new Map(), loading = new Map(), open = new Set();

  // What there is.
  const known = { get databases() { return space?.databases || []; }, get database() { return base; }, get table() { return table; }, tables(name) { if (!name) return null; if (!schemas.has(name)) load(name); return schemas.get(name)?.tables || null; } };
  function load(name, fresh) {
    if (fresh) loading.delete(name);
    if (!loading.has(name)) loading.set(name, call("schema", { database: name }).then((one) => { schemas.set(name, one); branches(); return one; }, () => { loading.delete(name); return null; }));
    return loading.get(name);
  }

  // On the side.
  const places = tree({ label: "Databases and tables", onPick: pick });
  const foot = h("div.side-foot"), side = h("nav.side", null, h("div.side-places.scrolls", null, places.node), foot);
  scrolls(side.firstChild, { host: side });
  function branches() {
    if (!space) return;
    const items = [{ id: "root", name: space.label, folder: true, kind: "root" }];
    for (const name of space.databases) {
      items.push({ id: `d:${name}`, name, depth: 1, folder: true, kind: "database" });
      if (open.has(name)) for (const one of schemas.get(name)?.tables || []) {
        items.push({ id: `t:${name}.${one.name}`, name: one.name, depth: 2, folder: true, kind: "table", database: name });
        if (name === base && one.name === table) for (const column of one.columns) items.push({ id: `c:${name}.${one.name}.${column.name}`, name: column.name, depth: 3, kind: "column" });
      }
    }
    places.show(items, table ? `t:${base}.${table}` : base ? `d:${base}` : "root");
  }
  function pick(item, row) {
    if (item.kind === "root") atRoot();
    else if (item.kind === "database") { if (base === item.name && !table && open.has(item.name)) { open.delete(item.name); branches(); } else atBase(item.name); }
    else if (item.kind === "table") openTable(item.database, item.name, row.querySelector("span"));
    else edit.insert(quoted(item.name));
  }

  // The query.
  const edit = editor({ known, onRun: (text) => run(text), onWrite: () => stale(), history: () => log.map((one) => one.query).filter((one, i, all) => one !== all[i - 1]) });
  const words = h("span", null, "Run"), go = h("button.pill.run", { type: "button", "data-tip": "Enter runs the query. Shift and Enter begins a new line.", onClick: () => (go.dataset.stop != null ? stop() : (edit.focus(), run(edit.field.value))) }, words, icon("arrow"));
  const write = h("section.write", { "aria-label": "Query" }, edit.node, go);
  scrolls(edit.node, { host: write });

  // The answer.
  const title = dustText("h1", " ", { own: true, class: "answer-title" }), about = h("p.answer-about"), extra = h("div.answer-extra");
  const grid = dataTable({ onLay: lay, onSort: (sort) => arrange(sort, grid.about.find) });
  const shape = structure({ field, heading: title, isSeen: () => seen === shape, onTable: (name) => { table = name; branches(); showShape(); } });
  const slide = scrub({ onMove: (p) => grid.play(p, true), onEnd: (p) => grid.play(p) });
  grid.onTurn = (p) => slide.set(p);
  grid.onOpen = whole;
  const ways = choice([["answer", "Rows"], ["structure", "Structure"], ["history", "History"]], "answer", (to) => turn(to), { "aria-label": "What to look at" });
  const look = h("input", { type: "text", placeholder: "Find in these rows", "aria-label": "Find in these rows", spellcheck: "false", autocomplete: "off" }), looking = h("div.look", null, look);
  const findIt = h("button.round", { type: "button", "data-tip": "Find in these rows (Ctrl F)", "aria-label": "Find in these rows", onClick: () => find(looking.dataset.open == null) }, icon("search"));
  const copyIt = h("button.round", { type: "button", "data-tip": "Copy all rows", "aria-label": "Copy all rows", onClick: () => grid.copy({ all: true, names: true }) }, icon("copy")), saveIt = h("button.round", { type: "button", "data-tip": "Save as CSV", "aria-label": "Save as CSV", onClick: save }, icon("save"));
  const tools = h("div.answer-tools", null, looking, findIt, copyIt, saveIt);
  const head = h("header.answer-head", null, title, h("div.answer-ways", null, ways, tools), about, extra);
  const body = h("div.answer-body"), answer = h("section.answer", { "aria-label": "Answer" }, head, body);
  const node = h("div.work", null, side, h("div.desk", null, write, answer));
  const plain = (...content) => { const one = h("div.view", null, h("div.said.scrolls", null, ...content)); return { node: one, come: () => enterAll(one.firstChild.children, { y: 18, step: 60 }) }; };

  // One thing at a time in the answer. What was there goes, and what comes does not wait for it.
  function swap(next, how = {}) {
    const old = seen;
    seen = next;
    if (old && old !== next) leave(old.node, { y: -10, long: 200, keep: true }).then(() => { if (seen !== old) old.node.remove(); });
    if (!next) return;
    if (!next.node.isConnected) body.append(next.node);
    if (old !== next) { next.node.inert = false; next.node.style.removeProperty("pointer-events"); enter(next.node, { y: 0, long: 260 }); }
    next.come?.(how);
  }
  // As large as there is room for beside the words on the right, once they are there.
  let wanted = "";
  function entitle(text) { wanted = text; queueMicrotask(() => { if (wanted === text) headline(text); }); }
  function headline(text) {
    const room = head.clientWidth - head.children[1].offsetWidth - (looking.dataset.open != null && !looking.offsetWidth ? 240 : 0) - 40;
    for (const [long, longer] of [[false, false], [true, false], [true, true]]) {
      title.toggleAttribute("data-long", long); title.toggleAttribute("data-longer", longer);
      const size = parseFloat(getComputedStyle(title).fontSize);
      pen.font = `600 ${size}px "Montserrat"`; pen.letterSpacing = "0px";
      if (pen.measureText(text).width < room || !head.clientWidth) break;
    }
    if (title.dust.begun || title.dust.none) title.dust.say(text); else { title.textContent = text; title.dust.lay(); }
  }
  function say(text, sub = "") {
    entitle(text);
    const line = h("span", null, sub);
    for (const old of about.children) if (old.dataset.leaving == null) { old.style.position = "absolute"; leave(old, { y: -6, long: 180 }); }
    about.append(line); enter(line, { y: 10, long: 800 });
    announce(text);
  }
  function offer({ rows = false, changes = false, structured = Boolean(table), name = changes ? "Changes" : rows ? "Rows" : "Answer" } = {}) {
    ways.button("answer").textContent = name;
    ways.button("structure").disabled = !structured;
    ways.set(view);
    findIt.hidden = !rows; copyIt.hidden = !rows; saveIt.hidden = !rows && !changes;
    if (!rows) find(false, true);
    if (changes && slide.node.parentNode !== extra) { extra.replaceChildren(slide.node); enter(slide.node, { y: 10 }); } else if (!changes) extra.replaceChildren();
  }
  // The editor holds something else by now than what the answer is about.
  function stale() {
    const other = current && view === "answer" && edit.field.value.trim() !== current.text.trim() && current.text;
    const line = about.querySelector(".answer-query");
    if (!other) { if (line) leave(line, { y: 0, x: -8 }); return; }
    if (line && line.dataset.leaving == null) return;
    const now = h("button.answer-query", { type: "button", "data-tip": "Bring this query back", onClick: () => { edit.put(current.text, { reveal: true }); } }, current.text.replace(/\s+/g, " "));
    about.append(now); enter(now, { x: 10, y: 0, long: 700 });
  }

  // The dust below goes on where the real rows end.
  function lay(now) {
    if (seen !== grid || !now.view.clientWidth) return;
    const box = now.view.getBoundingClientRect(), from = box.top + now.count * now.high - now.view.scrollTop;
    dust("table", { lefts: now.lefts, widths: now.widths, kinds: now.kinds, high: now.high, x: box.left, right: box.right, from: Math.max(box.top, from) });
  }
  function below(list) {
    requestAnimationFrame(() => {
      if (seen?.node.firstChild !== list) return;
      const box = list.getBoundingClientRect(), last = list.lastElementChild?.getBoundingClientRect(), high = last?.height || 50;
      dust("table", { lefts: [0, box.width * 0.62], widths: [box.width * 0.4, box.width * 0.3], kinds: ["text", "text"], high, x: box.left, right: box.right, from: last ? last.bottom : box.top });
    });
  }
  function dust(name, given, pace = 2.7) { form = name; field.form(name, given, { pace }); }
  // The dust keeps away from what there is to read.
  const calm = () => field.calm([[edit.node.firstChild, 0.9], [side, 0.8], [head, 0.9], seen === grid ? [grid.body, 0.88, 44] : seen === shape ? [body, 0] : [seen?.node.firstChild || body, form === "table" ? 0 : 0.7]]);

  // Where one is: at the server, in a database, or in a table.
  function atRoot() {
    view = "answer"; base = null; table = null; current = null; halt();
    branches();
    const list = names(space.databases.map((name) => ({ name, about: schemas.get(name) ? many(schemas.get(name).tables.length, "table") : "", run: () => atBase(name) })), { empty: "There is no database yet. CREATE DATABASE makes one." });
    swap(list); say(many(space.databases.length, "database"), space.demo ? "Sample data, kept in memory" : space.label);
    if (edit.auto) edit.put("", { own: true });
    offer({ name: "Databases" }); below(list.node.firstChild); calm();
  }
  async function atBase(name) {
    view = "answer"; base = name; table = null; current = null; open.add(name); halt();
    branches();
    const one = await load(name);
    if (base !== name || table || current) return;
    if (!one) { say(`${name} cannot be opened`, ""); return; }
    const list = names(one.tables.map((each) => ({ name: each.name, about: `${each.view ? "a view, " : each.rows == null ? "" : `${many(each.rows, "row")}, `}${many(each.columns.length, "column")}`, run: (from) => openTable(name, each.name, from) })), { empty: "There is no table in here yet. CREATE TABLE makes one." });
    swap(list); say(one.tables.length ? many(one.tables.length, "table") : "No tables", name);
    if (edit.auto) edit.put("", { own: true });
    offer({ name: "Tables", structured: one.tables.length > 0 }); below(list.node.firstChild); calm();
  }
  function openTable(database, name, from) {
    const text = `SELECT * FROM ${quoted(name)}`;
    base = database; open.add(database);
    if (edit.auto || edit.field.value === text) { edit.put(text, { own: true, reveal: true }); if (from) fly(from, text.length - quoted(name).length, text.length); }
    return run(text);
  }
  // The name that was clicked goes to its place in the query.
  function fly(from, a, b) {
    if (quiet() || !from.isConnected) return;
    const was = from.getBoundingClientRect(), to = edit.rectOf(a, b), copy = h("div.flies", { "aria-hidden": "true" }, from.textContent), old = parseFloat(getComputedStyle(from).fontSize), size = parseFloat(getComputedStyle(edit.field).fontSize);
    Object.assign(copy.style, { left: `${to.left}px`, top: `${to.top}px`, fontSize: `${size}px`, lineHeight: `${to.height}px` });
    document.body.append(copy);
    copy.animate([{ transform: `translate(${was.left - to.left}px, ${was.top + was.height / 2 - to.top - to.height / 2}px) scale(${old / size})`, opacity: 1 }, { opacity: 1, offset: 0.72 }, { transform: "none", opacity: 0 }], { duration: 950, easing: EASE }).finished.finally(() => copy.remove());
  }

  // Running. A new query always takes the place of the one before.
  function halt() { const was = running; running = null; was?.abort(); busy(false); }
  function stop() { halt(); say("Stopped", "Nothing was kept of this query."); current = null; swap(plain(h("p", null, "The query was stopped before it was done."))); offer(); field.form("loose", {}, {}); form = "loose"; }
  let slow = [];
  function busy(on) {
    slow.forEach((off) => off()); slow = [];
    delete go.dataset.stop; words.textContent = "Run"; delete node.dataset.busy;
    if (!on) return;
    const start = performance.now();
    slow.push(later(320, () => {
      go.dataset.stop = ""; words.textContent = "Stop"; node.dataset.busy = "";
      const count = h("span.figures"), tick = setInterval(() => { count.textContent = `Running for ${((performance.now() - start) / 1000).toFixed(1)} s`; }, 100);
      about.replaceChildren(count);
      slow.push(() => { clearInterval(tick); count.remove(); });
    }));
  }
  async function run(text, { sure = false } = {}) {
    if (!text.trim()) { edit.focus(); return; }
    running?.abort();
    const mine = running = new AbortController();
    edit.blame(null); busy(true);
    const box = go.getBoundingClientRect();
    field.pulse(box.left, box.bottom + 40, 0.8, 620);
    try {
      const said = await call("run", { text, database: base, sure }, { signal: mine.signal });
      if (mine !== running) return;
      running = null; busy(false);
      if (said.nothing) { edit.focus(); return; }
      if (said.ask) { if (await ask({ title: said.ask.title, text: [...said.ask.text, h("p.ask-query", null, said.query)], yes: said.ask.yes })) await run(text, { sure: true }); else edit.focus(); return; }
      await show(said, text);
    } catch (error) {
      if (mine !== running && !(error instanceof Refused)) return;
      running = null; busy(false);
      if (error instanceof Stopped) return;
      failed({ title: error.message, help: error.help || "", original: error.original || "" }, text);
    }
  }
  async function show(said, text) {
    view = "answer"; current = { said, text };
    base = said.database || null;
    if (base) open.add(base);
    call("history").then((all) => { log = [...all].reverse(); }, () => {});
    if (said.shape) { schemas.clear(); loading.clear(); space.databases = (await call("databases").catch(() => space)).databases; if (base && !space.databases.includes(base)) base = null; for (const one of [...open]) if (!space.databases.includes(one)) open.delete(one); await Promise.all([...open].map((one) => load(one))); }
    const own = base && (await load(base)), named = said.table && own?.tables.find((one) => one.name.toLowerCase() === said.table.toLowerCase());
    table = named ? named.name : said.table ? null : table && own?.tables.some((one) => one.name === table) && !said.error ? null : table;
    branches();
    const after = said.steps > 1 ? `, the last of ${said.steps} queries` : "", took = `${time(said.ms)}${after}`, where = named ? `${named.name} in ${base}, ` : "", kept = said.open ? ". The transaction is still open: COMMIT keeps it, ROLLBACK takes it back." : "";
    if (said.error) { failed(said.error, text, said); return; }
    if (said.changes?.length) { changed(said, 0, where + took + kept); return; }
    if (said.result) {
      const one = said.result, none = !one.all;
      swap(grid); grid.show(one, said.first); grid.come();
      say(none ? "No rows" : many(one.all, "row"), `${where}${took}${one.more ? ". There are more, only the first 200,000 are fetched" : ""}${kept}`);
      offer({ rows: !none }); find(false, true);
    } else if (said.kind === "change") {
      if (table) { const one = own?.tables.find((each) => each.name === table); if (one && base) load(base, true); }
      const zero = !said.affected;
      swap(plain(...(said.why ? [h("p.said-large", null, "Which rows these are cannot be shown for certain."), h("p", null, said.why)] : zero ? [h("p.said-large", null, said.verb === "UPDATE" ? "No row fits the condition, or all of them had these values already." : said.verb === "DELETE" ? "No row fits the condition." : "Nothing new was written.")] : []), named && h("button.pill.is-soft", { type: "button", onClick: () => openTable(base, named.name) }, `Show ${named.name}`)));
      say(`${zero ? "No rows" : many(said.affected, "row")} ${DONE[said.verb] || "changed"}`, where + took + kept);
      offer(); loose();
    } else if (said.verb === "USE") { atBase(base); return; } else if (said.shape && table) { say(`Table ${SHAPED[said.verb] || "changed"}`, where + took); offer(); turn("structure", true); } else if (said.shape) {
      const what = /^\s*\w+\s+(?:or\s+replace\s+|temporary\s+)?(\w+)/i.exec(said.query)?.[1]?.toLowerCase() || "query";
      if (base) await atBase(base); else atRoot();
      say(`${what[0].toUpperCase()}${what.slice(1)} ${SHAPED[said.verb] || "changed"}`, took);
    } else { swap(plain(h("p.said-large", null, said.open ? "A transaction is open. Nothing is kept until COMMIT, and ROLLBACK takes everything back." : "The server did it, and there is nothing to show for it."))); say("Done", took); offer(); loose(); }
    stale(); calm();
  }
  const loose = () => { form = "loose"; field.form("loose", {}, {}); };

  // What a query has changed, first as it was, and then as it is now.
  function changed(said, which, sub) {
    const all = said.changes, one = all[which], kinds = Object.keys(one.of), word = kinds.length === 1 ? { added: "added", removed: "deleted", changed: "changed" }[kinds[0]] : "changed";
    swap(grid); grid.play(0, true); grid.show(one, said.firsts[which]); grid.come();
    say(`${many(one.count, "row")} ${word}`, sub || "");
    if (one.along) about.append(h("span", null, ` in ${one.table}, along with ${all[0].table}`));
    if (said.note) about.append(h("span", null, ` ${said.note}`));
    offer({ changes: true });
    // More than one table: which of them to look at.
    const tables = extra.querySelector(".is-tables");
    if (tables && tables.of !== all) tables.remove();
    if (all.length > 1 && tables?.of !== all) { const those = choice(all.map((each, i) => [String(i), each.table]), String(which), (to) => changed(said, Number(to), sub), { class: "is-tables", "aria-label": "Tables that changed" }); those.of = all; extra.prepend(those); }
    later(quiet() ? 0 : 620, () => { if (grid.about === one) grid.play(1); });
    if (base) load(base, true);
    stale(); calm();
  }
  function failed(error, text, said) {
    const same = edit.field.value === text, at = error.at && said ? error.at.map((one) => one + said.start) : null;
    if (same && at) edit.blame(at);
    swap(plain(error.help && h("p.said-large", null, error.help), error.fix && same && at && h("button.pill", { type: "button", onClick: () => { edit.swap(at[0], at[1], error.fix); run(edit.field.value); } }, `Use ${error.fix}`), error.original && h("p.can-read.said-original", null, error.original), said?.waiting > 0 && h("p", null, `${many(said.waiting, "more query").replace("querys", "queries")} after it ${said.waiting === 1 ? "was" : "were"} not run.`)));
    current = null;
    say(error.title.replace(/\.$/, ""), said ? time(said.ms) : "");
    offer(); loose(); calm();
  }

  // Rows in another order, or only those that hold a word.
  async function arrange(sort, text) {
    const one = grid.about;
    if (!one || one.changes) return;
    try {
      const count = await call("arrange", { result_id: one.id, sort, find: text });
      if (grid.about !== one) return;
      await grid.arrange({ ...one, sort, find: (text || "").trim().toLowerCase(), count });
      const all = many(one.all, "row");
      entitle(text?.trim() ? (count ? `${count.toLocaleString("en")} of ${all}` : "Nothing found") : all);
    } catch (error) { if (!(error instanceof Stopped)) note(error.message); }
  }
  let typing = null;
  look.addEventListener("input", () => { typing?.(); typing = later(140, () => arrange(grid.about.sort, look.value)); });
  look.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); find(false); grid.view.focus({ preventScroll: true }); } else if (event.key === "Enter" || event.key === "ArrowDown") { event.preventDefault(); grid.view.focus({ preventScroll: true }); } });
  function find(on, quietly) {
    if (on === (looking.dataset.open != null)) { if (on) look.focus(); return; }
    if (on) { looking.dataset.open = ""; look.focus({ preventScroll: true }); } else { delete looking.dataset.open; const had = look.value; look.value = ""; if (had && !quietly) arrange(grid.about.sort, ""); }
    look.tabIndex = on ? 0 : -1;
  }
  async function save() { try { const name = await call("export", { result_id: grid.about.id, name: grid.about.table || table || "result" }); if (name) note(`Saved as ${name}`); } catch (error) { note(error.message, { long: 6000 }); } }
  // A value as a whole, however long it is.
  async function whole(one, row, column) {
    let text;
    try { text = await call("cell", { result_id: one.id, row, column }); } catch (error) { note(error.message); return; }
    const [was, is] = Array.isArray(text) ? text : [undefined, text];
    const words = h("div.can-read.scrolls", null, was !== undefined && [h("small", null, "Before"), h("pre.was", null, was ?? "NULL"), h("small", null, "After")], h("pre", null, is ?? "NULL"));
    const content = h("div.whole", null, h("h2", null, one.names[column]), h("div.whole-room", null, words), h("div.pills", null, h("button.pill.is-still", { type: "button", onClick: async () => { await copyText(is ?? "NULL"); note("Copied"); layer.close(); } }, "Copy"), h("button.pill.is-still.is-soft", { type: "button", onClick: () => layer.close() }, "Close")));
    const layer = over(content, {});
    scrolls(words, { host: words.parentElement });
  }

  // Structure and history, beside the answer.
  function turn(to, quietly) {
    if (to === view && !quietly) return;
    view = to; ways.set(to);
    if (to === "structure") showShape();
    else if (to === "history") {
      const list = past(log, { onPick: (one) => { edit.put(one.query, { reveal: true }); edit.focus(); }, onRun: (one) => { edit.put(one.query, { reveal: true }); if (one.database) base = one.database; run(one.query); }, onClear: async () => { await call("clear_history").catch(() => {}); log = []; turn("history", true); } });
      swap(list); say(log.length ? many(log.length, "query").replace("querys", "queries") : "No queries", "A click brings one back, a double click runs it");
      find(false, true); [findIt, copyIt, saveIt].forEach((one) => { one.hidden = true; });
      extra.replaceChildren(...(list.clear ? [h("button.word", { type: "button", onClick: list.clear }, icon("trash"), "Clear history")] : []));
      below(list.node.firstChild); calm();
    } else if (current) show(current.said, current.text); else if (base) atBase(base); else atRoot();
  }
  async function showShape() {
    const one = base && (await load(base)), name = one?.tables.some((each) => each.name === table) ? table : one?.tables[0]?.name;
    if (!name) { if (base) atBase(base); else atRoot(); return; }
    view = "structure"; table = name; ways.set("structure"); ways.button("structure").disabled = false;
    swap(shape);
    const now = shape.show(one, name);
    [findIt, copyIt, saveIt].forEach((each) => { each.hidden = true; }); extra.replaceChildren(); find(false, true);
    say(name, `${many(now.columns.length, "column")}, in ${base}`);
    form = "links"; branches(); calm();
  }

  // Back, one step at a time.
  function back() {
    if (running) { stop(); return; }
    if (view !== "answer") { turn("answer"); return; }
    if (table || current) { if (base) atBase(base); else atRoot(); return; }
    if (base) { atRoot(); return; }
    onLeave();
  }
  function keys(event) {
    if (!node.isConnected || node.inert || isCovered()) return;
    const ctrl = (event.ctrlKey || event.metaKey) && !event.altKey, key = event.key.toLowerCase();
    if (event.key === "Escape" && !event.defaultPrevented) back();
    else if (ctrl && key === "f" && !findIt.hidden) find(true);
    else if (ctrl && key === "s" && !saveIt.hidden) save();
    else if (event.key === "F5" || ctrl && event.key === "Enter") run(edit.field.value);
    else if (ctrl && key === "l") { edit.focus(); edit.field.select(); }
    else return;
    event.preventDefault();
  }
  addEventListener("keydown", keys);
  new ResizeObserver(() => { if (seen && seen !== grid && seen !== shape && form === "table") below(seen.node.firstChild); }).observe(body);

  return {
    node, title, edit, grid,
    parts: () => [...places.rows(), foot, write, head.querySelector(".answer-ways")],
    // A connection has been made, or taken up again.
    begin(about_) {
      space = about_; schemas.clear(); loading.clear(); open.clear(); log = []; base = about_.database || null; table = null; current = null; seen = null; body.replaceChildren(); view = "answer";
      foot.replaceChildren(space.demo ? h("p", null, "This is sample data. It lives in memory only, so try anything.") : h("p", null, `MySQL ${space.version}`), h("button.word", { type: "button", onClick: () => onLeave() }, onSite ? "Start again" : space.demo ? "Connect to a server" : "Connect to another server"));
      edit.put("", { own: true }); branches();
    },
    async first() {
      if (space.demo) { base = "space"; await load("space"); if (!running && !current) await openTable("space", "planets"); } else if (base) await atBase(base); else atRoot();
      for (const name of space.databases.slice(0, 12)) if (!["information_schema", "performance_schema", "mysql", "sys"].includes(name)) load(name).then(() => { if (seen && !base && !current) { const at = space.databases.indexOf(name), row = seen.node.querySelectorAll(".names button span")[at]; if (row && !row.textContent) { row.textContent = many(schemas.get(name)?.tables.length || 0, "table"); enter(row, { y: 0 }); } } });
      edit.focus();
    },
    get space() { return space; },
    run, openTable, turn, atBase, atRoot, calm,
    again() { if (seen === grid) grid.tellLay(); else if (seen === shape) shape.lines(); else if (seen) below(seen.node.firstChild); calm(); },
    list: () => [
      ...(space?.databases || []).flatMap((name) => (schemas.get(name)?.tables || []).map((one) => ({ name: one.name, about: `Table in ${name}`, run: () => openTable(name, one.name) }))),
      ...(space?.databases || []).map((name) => ({ name, about: "Database", run: () => atBase(name) })),
      { name: "Structure", about: table ? `Columns and links of ${table}` : "Columns and links", words: "schema describe keys", run: () => turn("structure") },
      { name: "History", about: "The queries of before", run: () => turn("history") },
      ...log.slice(0, 12).map((one) => ({ name: one.query.replace(/\s+/g, " ").slice(0, 90), about: one.said, run: () => { edit.put(one.query, { reveal: true }); run(one.query); } })),
      { name: onSite ? "Start again" : space?.demo ? "Connect to a server" : "Connect to another server", about: "Back to the beginning", words: "leave disconnect", run: () => onLeave() },
    ],
  };
}
