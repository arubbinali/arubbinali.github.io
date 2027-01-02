// The terminal without a screen: no React, no DOM. The component shows what comes back from here,
// and scripts/terminal-check.mjs tries every command in both window styles.
import { lockName, lockOf } from "../data/locks.mjs";
import { CERTIFICATIONS, DOC_GROUPS, LEARNING_GROUPS, PROJECT_ENTRIES } from "../data/works.mjs";
import { REPOS } from "../data/repos.mjs";
import { calc, isSum, shown } from "./calc.mjs";
import { CITIES, clocks, month } from "./clock.mjs";
import { steps, words } from "./line.mjs";
import { at, everything, mapOf, pageAt, plain, seek } from "./map.mjs";
import { PROFILE } from "./site.mjs";

export const GUEST = "guest", HOST = "doaor";
export const VERSION = "doaor [Version 2.0]", UNAME_ALL = "doaor 2.0 guest web";
export const MAX_TABS = 4, THEMES = ["windows", "mac"];
export const themeLabel = (theme) => (theme === "mac" ? "macOS" : "Windows");
export const pathFor = (theme, path) => (theme === "mac" ? `~${path ? `/${path}` : ""}` : `C:\\${HOST}${path ? `\\${path.replace(/\//g, "\\")}` : ""}`);
export const promptFor = (theme, path, short) => {
  const folder = path ? path.split("/").pop() : "";
  if (theme === "mac") return `${short ? "" : `${GUEST}@${HOST} `}${folder || "~"} %`;
  return `${short ? folder || HOST : pathFor(theme, path)}>`;
};

/* ---------------------------------- What is said ---------------------------------- */

const say = (text, tone = "out") => ({ text, tone });
const said = (segments, tone = "out") => ({ segments, tone });
const row = (label, value, more = {}) => ({ kind: "row", width: 13, segments: [{ text: label, tone: "dim" }, { text: value, ...more }] });

// A list one can answer with a number. Every row has a command in `run`.
function list(out, rows) {
  const width = Math.max(...rows.map(({ label }) => label.length));
  rows.forEach((one, i) => out.entries.push({ kind: "item", n: i + 1, width, ...one }));
  out.patch.picks = rows.map(({ run }) => run);
}

const isShut = (node, state) => node.locked && !state.open;
const inside = (node, state) => (isShut(node, state) ? [] : node.children);
const address = (route) => `doaor.com${route === "/" ? "" : route}`;

// A page as a row: a folder leads into itself, a page opens.
const rowOf = (node, state) => ({
  label: `${node.id}${inside(node, state).length ? "/" : ""}`, run: `${inside(node, state).length ? "cd" : "open"} ${node.path}`, route: node.route,
  meta: plain(node.name) === plain(node.id) || plain(node.name).startsWith("learn") || node.id === "works" ? node.line : node.name, locked: isShut(node, state),
});

// The text of what was shown, for copying and for the pipes.
export function linesOf(entry) {
  if (entry.kind === "item") return [`${entry.n ? `${String(entry.n).padStart(2)}  ` : ""}${entry.label.padEnd(entry.width || 0)}  ${[entry.strong, entry.meta, entry.locked && "locked", entry.link?.text].filter(Boolean).join("  ")}`.trimEnd()];
  if (entry.kind === "row") return entry.segments[1].text.split("\n").map((text, i) => `${(i ? "" : entry.segments[0].text).padEnd(entry.width)}  ${text}`.trimEnd());
  if (entry.kind === "sheet") return entry.groups.flatMap(({ title, rows }, i) => [...(i ? [""] : []), title, ...rows.map(({ label, line }) => `  ${label.padEnd(12)}${line}`)]);
  if (entry.kind === "card") return entry.info.map(([label, value]) => `${label.padEnd(14)}${value}`);
  if (entry.kind === "month") return [entry.title, ...[["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], ...entry.rows].map((days) => days.map((day) => day.padStart(2)).join("  "))];
  if (entry.kind === "visits") return entry.lines || [];
  if (entry.kind === "flow") return [`${entry.title}: ${entry.segments.map(({ text }) => text).join(", ")}`];
  if (entry.segments) return [entry.segments.map(({ text }) => text).join("")];
  return String(entry.text ?? "").split("\n");
}

/* ---------------------------------- The commands ---------------------------------- */

export const GROUPS = [["site", "The site"], ["move", "Get around"], ["tools", "Small tools"], ["window", "This window"], ["system", "System"]];

const wrong = (out, text) => { out.entries.push(say(text, "error")); out.failed = true; };
const hint = (out, before, run, after = "") => out.entries.push(said([{ text: before }, { text: run, run }, { text: after }], "dim"));

// Asks for the password, and does what was wanted once it is right.
const ask = (out, node, then) => { const id = node ? lockOf(node.route) : null; out.effects.push({ type: "ask", id, name: lockName(id), then }); };

function lost(out, state, name, verb) {
  wrong(out, state.theme === "mac" ? `${verb}: ${name}: no such page` : `There is no page called "${name}".`);
  const like = closest(name, everything(state.map).filter((node) => !node.parent?.locked || state.open).map((node) => node.id));
  if (like) hint(out, "Did you mean ", `${verb} ${like}`, "?"); else hint(out, "Look for it with ", `find ${name}`);
}

function open(out, state, node, again) {
  if (isShut(node, state)) { ask(out, node, again); return; }
  if (node.route.split("#")[0].replace(/\/$/, "") === String(state.here || "").replace(/\/$/, "") && !node.route.includes("#")) {
    out.entries.push(say(node.route === "/" ? "This is the main page." : "You are on that page already.", "hint"));
    out.effects.push({ type: "exit" });
    return;
  }
  out.entries.push(say(`Opening ${address(node.route)}`, "hint"));
  out.effects.push({ type: "open", route: node.route });
}

// What a page is about.
function about(out, state, node) {
  const top = node.path.split("/"), project = PROFILE.projects.find((one) => one.id === node.id), entry = PROJECT_ENTRIES.find((one) => one.id.endsWith(`#${node.id}`));
  const certificate = CERTIFICATIONS.find((one) => one.id === node.id), course = top[1] === "certifications" && top[3] && CERTIFICATIONS.find((one) => one.id === top[2])?.courses?.find((one) => one.slug === node.id);
  const doc = DOC_GROUPS.find((one) => node.route.endsWith(`#${one.id}`)), kids = inside(node, state);
  // One version of a project, or of its docs: works/projects/mysql/2024.
  const of = top[3] && node.parent, sources = of && DOC_GROUPS.find((one) => (top[1] === "docs" ? of.route.endsWith(`#${one.id}`) : one.project?.endsWith(`#${of.id}`)));
  const version = of && PROJECT_ENTRIES.find((one) => one.id.endsWith(`#${of.id}`))?.versions?.find((one) => one.id === node.id);
  out.entries.push(say(of && !course ? `${of.name}, ${node.name}` : node.name, "title"));
  if (top[1] === "certifications" && certificate) {
    out.entries.push(say(certificate.body), row("Issued by", certificate.issuer), row("In", certificate.date), row("Proof", new URL(certificate.href).hostname.replace("www.", ""), { href: certificate.href }));
  } else if (course) {
    out.entries.push(row("Part of", of.name, { run: `open ${of.path}`, route: of.route }), row("In", course.date), row("Proof", new URL(course.href).hostname.replace("www.", ""), { href: course.href }));
  } else {
    if (node.line) out.entries.push(say(node.line));
    if (version) {
      const newest = PROJECT_ENTRIES.find((one) => one.id.endsWith(`#${of.id}`)), files = sources?.versions?.find((one) => one.id === node.id), source = files?.source || sources?.source;
      if (top[1] === "projects") out.entries.push(row("With", version.stack || newest.stack), ...(version.time ? [row("Time", version.time)] : []), row("Source", files?.note || sources.note, { href: source }));
      else out.entries.push(row("On GitHub", source.replace(/^https:\/\//, ""), { href: source }));
    } else if (top[1] === "projects" && entry) {
      if (project) out.entries.push(row("Made in", project.year), row("With", project.stack));
      if (entry.time) out.entries.push(row("Time", entry.time));
      const source = DOC_GROUPS.find((one) => one.project?.endsWith(`#${node.id}`));
      if (source) out.entries.push(row("Source", source.note, source.source ? { href: source.source } : { run: `open works/docs/${node.id}` }));
    } else if (doc?.source) out.entries.push(row("On GitHub", doc.source.replace(/^https:\/\/(github\.com\/[^/]+\/[^/]+).*/, "$1"), { href: doc.source }));
    const text = top[0] === "light" && top[1] && state.open ? state.read?.(node.id) : null;
    if (text) out.entries.push(row("Length", text.length), row("Begins", text.begins));
  }
  if (kids.length) out.entries.push({ kind: "row", width: 13, segments: [{ text: "Inside", tone: "dim" }, { text: kids.map((kid) => kid.id).join(", "), run: `ls ${node.path}` }] });
  out.entries.push(row("Address", address(node.route), { run: `open ${node.path || "~"}`, route: node.route }));
  if (isShut(node, state)) out.entries.push(said([{ text: "It is locked. " }, { text: "unlock", run: "unlock" }], "dim"));
}

function tree(out, state, from) {
  const add = (node, before) => inside(node, state).forEach((kid, i, all) => {
    const last = i === all.length - 1, folder = inside(kid, state).length > 0;
    const branch = `${before}${last ? "└─ " : "├─ "}`, name = `${kid.id}${folder ? "/" : ""}`;
    out.entries.push(said([{ text: branch, tone: "faint" }, { text: name, run: `${folder ? "cd" : "open"} ${kid.path}`, route: kid.route }, { text: `${" ".repeat(Math.max(2, 30 - branch.length - name.length))}${kid.route}${isShut(kid, state) ? "  locked" : ""}`, tone: "route" }]));
    add(kid, `${before}${last ? "   " : "│  "}`);
  });
  out.entries.push(say(from.path ? pathFor(state.theme, from.path) : "doaor.com", "title"));
  add(from, "");
}

const day = (text) => new Date(`${text.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const usage = (out, name) => { const command = findCommand(name); out.entries.push(say(`${command.line[0].toUpperCase()}${command.line.slice(1)}.`), said([{ text: "Like this: " }, { text: command.example, run: command.example }], "dim")); };
const MONTHS = ["next", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export const COMMANDS = [
  { name: "projects", group: "site", line: "everything built so far", run({ out, state }) {
    const all = at(state.map, "works/projects").children;
    list(out, all.map((node) => {
      const known = PROFILE.projects.find((one) => one.id === node.id), entry = PROJECT_ENTRIES.find((one) => one.id.endsWith(`#${node.id}`));
      return { label: node.name, meta: known ? `${known.year} · ${known.stack}` : entry?.time, run: `open ${node.path}`, route: node.route };
    }));
    out.entries.push(say("Type a number to open one. Most of them run right here in the browser.", "dim"));
  } },
  { name: "certs", also: ["certifications"], group: "site", line: "certifications, with the proof", run({ out }) {
    const at = (text) => new Date(`1 ${text}`).getTime();
    list(out, [...CERTIFICATIONS].sort((a, b) => at(b.date) - at(a.date)).map((one) => ({ label: one.title, meta: one.date, run: `open works/certifications/${one.id}`, route: `/works/certifications.html#${one.id}`, link: { text: "proof", href: one.href } })));
    CERTIFICATIONS.filter((one) => one.courses).forEach((one) => hint(out, `${one.short} has ${one.courses.length} course certificates in it: `, `ls works/certifications/${one.id}`));
  } },
  { name: "docs", group: "site", line: "source code and notes", run({ out, state }) {
    list(out, DOC_GROUPS.map((one) => ({ label: one.title, meta: one.note, run: `open ${pageAt(state.map, `/works/docs.html#${one.id}`).path}`, route: `/works/docs.html#${one.id}`, ...(one.source && { link: { text: "GitHub", href: one.source } }) })));
  } },
  { name: "simulator", also: ["games"], group: "site", line: "the flight simulator, with a film of it", run({ out, state }) { open(out, state, seek(state.map, "", "simulator"), ""); } },
  { name: "fly", also: ["play"], group: "site", line: "straight into the F-22", run({ out, state }) { open(out, state, seek(state.map, "", "simulator/raptor"), ""); } },
  { name: "skills", group: "site", line: "languages, frameworks and tools", run({ out }) { PROFILE.skills.forEach(([label, text]) => out.entries.push(row(label, text))); } },
  { name: "sources", also: ["learning"], group: "site", line: "the tools and places behind it all", run({ out }) {
    LEARNING_GROUPS.forEach(({ title, items }) => out.entries.push({ kind: "flow", title, segments: items.map(([text, href]) => ({ text, href })) }));
  } },
  { name: "bio", group: "site", line: "the portfolio in a line or two", run({ out }) {
    PROFILE.bio.forEach((text) => out.entries.push(say(text)));
    out.entries.push(said([{ text: "Next: " }, { text: "projects", run: "projects" }, { text: ", " }, { text: "skills", run: "skills" }, { text: " or " }, { text: "contact", run: "contact" }], "dim"));
  } },
  { name: "contact", also: ["socials"], group: "site", line: "email, LinkedIn, GitHub and Discord", run({ out }) { PROFILE.contact.forEach(([label, text, href]) => out.entries.push(row(label, text, href ? { href } : {}))); } },
  { name: "visits", also: ["traffic"], group: "site", takes: ["24h", "7d", "30d", "all"], usage: "visits [24h|7d|30d|all]", example: "visits 30d", line: "views and visits, drawn", run({ out, args }) {
    const range = (args[0] || "30d").toLowerCase();
    if (!["24h", "7d", "30d", "all"].includes(range)) { out.failed = true; usage(out, "visits"); return; }
    out.effects.push({ type: "visits", range });
  } },
  { name: "log", also: ["changes"], group: "site", usage: "log [how many]", example: "log 5", line: "what changed on the site lately", run({ out, state, args }) {
    const all = state.changes || [], many = Math.min(60, Math.max(1, Number(args[0]) || 8));
    if (!all.length) { open(out, state, seek(state.map, "", "history"), ""); return; }
    all.slice(0, many).forEach(([hash, date, text]) => out.entries.push({ kind: "item", width: 12, label: day(date), meta: text, link: { text: hash, href: `${REPOS.portfolio.url}/commit/${hash}` } }));
    hint(out, "All of it: ", "open history");
  } },

  { name: "open", also: ["start", "go"], group: "move", takes: "place", needs: true, usage: "open <page>", example: "open mathlab", line: "open a page or a project", run({ out, state, text, raw }) {
    const [page, words] = text.split("?"), node = seek(state.map, state.path, page); // /light/signs?find=word leads to that word
    if (node) open(out, state, words ? { ...node, route: `${node.route}?${words}` } : node, raw); else lost(out, state, text, "open");
  } },
  { name: "find", also: ["search", "grep"], group: "move", usage: "find <words>", example: "find python", line: "search the whole site", run({ out, state, text }) {
    if (!text) { out.effects.push({ type: "finder" }); return; }
    const found = (state.find?.(text) || []).slice(0, 12);
    if (!found.length) { wrong(out, `Nothing on this site matches "${text}".`); return; }
    list(out, found.map((one) => ({ label: one.name, meta: one.where, line: one.line, run: `open ${pageAt(state.map, one.href)?.path || one.href}`, route: one.href, locked: one.locked && !state.open })));
    out.entries.push(say(`${found.length === 12 ? "The first 12" : found.length === 1 ? "One" : found.length} found. Type ${found.length === 1 ? "1" : "a number"} to open ${found.length === 1 ? "it" : "one"}.`, "dim"));
  } },
  { name: "ls", also: ["dir"], group: "move", takes: "folder", usage: "ls [folder]", example: "ls works", line: "what is in a folder", run({ out, state, text, raw }) {
    const node = text ? seek(state.map, state.path, text) : at(state.map, state.path);
    if (!node) { lost(out, state, text, "ls"); return; }
    if (isShut(node, state)) { ask(out, node, raw); return; }
    if (!node.children.length) { about(out, state, node); return; }
    list(out, node.children.map((kid) => rowOf(kid, state)));
    if (node.path) hint(out, "The page itself: ", `open ${node.path}`);
  } },
  { name: "cd", group: "move", takes: "folder", usage: "cd <folder> | cd .. | cd ~", example: "cd works", line: "go into a folder", run({ out, state, text, raw }) {
    const node = text ? seek(state.map, state.path, text) : state.map;
    if (!node) { lost(out, state, text, "cd"); return; }
    if (isShut(node, state)) { ask(out, node, raw); return; }
    if (!node.children.length && node.path) { out.entries.push(said([{ text: `${node.id} is a page, not a folder: ` }, { text: `open ${node.path}`, run: `open ${node.path}` }], "dim")); return; }
    out.patch.path = node.path;
    if (node.children.length && text) list(out, node.children.map((kid) => rowOf(kid, state)));
  } },
  { name: "pwd", group: "move", line: "where you are", run({ out, state }) { out.entries.push(say(pathFor(state.theme, state.path)), say(address(at(state.map, state.path).route), "dim")); } },
  { name: "tree", group: "move", takes: "folder", usage: "tree [folder]", example: "tree works", line: "the whole site at a glance", run({ out, state, text, raw }) {
    const node = text ? seek(state.map, state.path, text) : state.map;
    if (!node) lost(out, state, text, "tree"); else if (isShut(node, state)) ask(out, node, raw); else tree(out, state, node);
  } },
  { name: "cat", also: ["type", "info"], group: "move", takes: "place", needs: true, usage: "cat <page>", example: "cat mathlab", line: "what a page is about", run({ out, state, text, raw }) {
    const node = seek(state.map, state.path, text);
    if (!node) lost(out, state, text, "cat"); else if (node.parent?.locked && !state.open) ask(out, node, raw); else about(out, state, node);
  } },
  { name: "home", group: "move", line: "to the main page", run({ out, state }) { open(out, state, state.map, ""); } },
  { name: "back", group: "move", line: "to the page before", run({ out }) { out.entries.push(say("Going back", "hint")); out.effects.push({ type: "step", by: -1 }); } },
  { name: "forward", group: "move", line: "and forward again", run({ out }) { out.entries.push(say("Going forward", "hint")); out.effects.push({ type: "step", by: 1 }); } },
  { name: "random", group: "move", line: "open something by chance", run({ out, state, options }) {
    const all = everything(state.map).filter((node) => !node.children.length && !isShut(node, state) && node.route !== state.here);
    open(out, state, all[Math.floor((options.random || Math.random)() * all.length)], "");
  } },
  { name: "unlock", group: "move", line: "open the locked pages with the password", run({ out, state }) { if (state.open) hint(out, "They are open already. Close them again with ", "lock"); else ask(out, null, ""); } },
  { name: "lock", group: "move", line: "and lock them again", run({ out, state }) {
    out.entries.push(say(state.open ? "Locked. The pages need the password again." : "They are locked already.", state.open ? "hint" : "dim"));
    if (state.open) { out.effects.push({ type: "lock" }); if (at(state.map, state.path).locked) out.patch.path = ""; }
  } },

  { name: "calc", also: ["="], group: "tools", needs: true, usage: "calc <sum>", example: "calc 12 * (3 + 4)", line: "work out a sum, or just type it", run({ out, text }) {
    try { out.entries.push(said([{ text: `${text} = `, tone: "dim" }, { text: shown(calc(text)), tone: "strong" }])); } catch (error) { wrong(out, `That does not work out: ${error.message}.`); }
  } },
  { name: "time", group: "tools", takes: "city", usage: "time [city]", example: "time tokyo", line: "the time, here or in another city", run({ out, args, options }) {
    const now = options.now || new Date();
    if (!args.length) {
      out.entries.push(said([{ text: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" }), tone: "strong" }, { text: `  ${Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ")}`, tone: "dim" }]));
      return;
    }
    const found = clocks(args.join(" "), now);
    if (!found.length) wrong(out, `No city called "${args.join(" ")}" is known here. Try a larger one nearby.`);
    const width = Math.max(0, ...found.map((one) => one.city.length));
    found.forEach((one) => out.entries.push({ kind: "item", width, label: one.city, strong: one.time, meta: `${one.day}, ${one.apart}` }));
  } },
  { name: "date", group: "tools", line: "today", run({ out, options }) { out.entries.push(say((options.now || new Date()).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }))); } },
  { name: "cal", also: ["calendar"], group: "tools", takes: MONTHS, usage: "cal [month] [year]", example: "cal march", line: "a month at a glance", run({ out, args, options }) {
    const found = month(args, options.now);
    if (found) out.entries.push({ kind: "month", ...found }); else wrong(out, "Which month? Like this: cal march 2027");
  } },
  { name: "echo", group: "tools", usage: "echo <text>", example: "echo hello", line: "say it back", run({ out, args }) { out.entries.push(say(args.join(" "))); } },

  { name: "help", also: ["man"], group: "window", takes: "command", usage: "help [command]", example: "help open", line: "every command, or how one works", run({ out, args }) {
    if (!args.length) { out.entries.push(helpSheet(), said([{ text: "help open", run: "help open" }, { text: " says how one works. The list that opens while you type knows them all too." }], "dim")); return; }
    const command = findCommand(args[0]);
    if (!command) { wrong(out, `There is no command called "${args[0]}".`); return; }
    out.entries.push(say(`${command.name}: ${command.line}`, "title"), row("Usage", command.usage || command.name), { ...row("Example", command.example || command.name, { run: command.example || command.name }) });
    if (command.also?.length) out.entries.push(row("Also", command.also.join(", ")));
  } },
  { name: "history", group: "window", line: "what was typed before", run({ out, state }) {
    const past = [...(state.history || [])].slice(0, 30).reverse();
    if (!past.length) { out.entries.push(say("Nothing yet.", "dim")); return; }
    list(out, past.map((text) => ({ label: text, run: text })));
    hint(out, "Type a number to run one again, or ", "!!", " for the last one.");
  } },
  { name: "copy", group: "window", takes: ["all"], usage: "copy [all] | <command> | copy", example: "copy", line: "copy the last output", run({ out, args }) { out.effects.push({ type: "copy", all: args[0] === "all" }); } },
  { name: "clear", also: ["cls"], group: "window", line: "empty the window", run({ out }) { out.effects.push({ type: "clear" }); } },
  { name: "theme", group: "window", takes: ["windows", "mac", "auto"], usage: "theme [windows|mac|auto]", example: "theme mac", line: "the style of this window", run({ out, state, args }) {
    const which = (args[0] || "").toLowerCase();
    if (["light", "dark"].includes(which)) { look(out, state, which); return; }
    if (!["windows", "mac", "auto"].includes(which)) { out.entries.push(said([{ text: `It looks like ${themeLabel(state.theme)}. Or ` }, { text: `theme ${state.theme === "mac" ? "windows" : "mac"}`, run: `theme ${state.theme === "mac" ? "windows" : "mac"}` }], "dim")); return; }
    out.entries.push(say(which === "auto" ? "The window looks like your system." : `The window looks like ${themeLabel(which)}.`, "hint"));
    out.effects.push({ type: "theme", value: which });
  } },
  { name: "mode", group: "window", takes: ["light", "dark", "visual"], usage: "mode [light|dark|visual]", example: "mode light", line: "light, dark, or back to Visual", run({ out, state, args }) {
    const which = (args[0] || "").toLowerCase();
    if (which === "visual") { out.effects.push({ type: "exit" }); return; }
    if (which === "light" || which === "dark") { look(out, state, which); return; }
    out.entries.push(said([{ text: `It is ${state.light ? "light" : "dark"}. ` }, { text: `mode ${state.light ? "dark" : "light"}`, run: `mode ${state.light ? "dark" : "light"}` }, { text: " or " }, { text: "mode visual", run: "mode visual" }], "dim"));
  } },
  { name: "size", group: "window", takes: ["larger", "smaller", "reset"], usage: "size [larger|smaller|reset]", example: "size larger", line: "the size of the letters", run({ out, args }) {
    const by = { larger: 1, up: 1, "+": 1, smaller: -1, down: -1, "-": -1, reset: 0 }[(args[0] || "larger").toLowerCase()];
    if (by === undefined) { out.failed = true; usage(out, "size"); } else out.effects.push({ type: "size", by });
  } },
  { name: "map", group: "window", line: "show or hide the map of the site", run({ out }) { out.effects.push({ type: "map" }); } },
  { name: "keys", also: ["shortcuts"], group: "window", line: "every shortcut", run({ out, options }) {
    const ctrl = options.apple ? "⌘" : "Ctrl";
    [[`${ctrl} K`, "find anything"], [`${ctrl} B`, "show or hide the map"], ["Tab", "take the suggestion"], ["→", "take the grey rest of the line"], ["↑ ↓", "earlier commands, or through the suggestions"],
      ["Ctrl L", "empty the window"], ["Ctrl C", "give up the line"], ["Alt T, Alt W", "open a tab, close it"], ["Page Up, Down", "scroll"], ["`", "open the terminal on any page"], ["Esc", "close what is open"]]
      .forEach(([label, text]) => out.entries.push({ ...row(label, text), width: 14 }));
  } },
  { name: "exit", also: ["quit"], group: "window", line: "close the terminal", run({ out }) { out.effects.push({ type: "exit" }); } },

  { name: "whoami", group: "system", line: "who you are here", run({ out }) { out.entries.push(say(GUEST)); } },
  { name: "hostname", group: "system", line: "the name of this place", run({ out }) { out.entries.push(say(HOST)); } },
  { name: "ver", also: ["version"], group: "system", line: "the version", run({ out }) { out.entries.push(say(VERSION)); } },
  { name: "uname", group: "system", usage: "uname [-a]", example: "uname -a", line: "the system in one line", run({ out, args }) { out.entries.push(say(args.includes("-a") ? UNAME_ALL : HOST)); } },
  { name: "neofetch", also: ["fastfetch"], group: "system", line: "the site and your browser on a card", run({ out, state, options }) { out.entries.push({ kind: "card", info: cardOf(state, options.env) }); } },
];

function look(out, state, which) {
  const already = Boolean(state.light) === (which === "light");
  out.entries.push(say(already ? `It is ${which} already.` : which === "light" ? "Let there be light." : "Lights out.", already ? "dim" : "hint"));
  if (!already) out.effects.push({ type: "light", value: which === "light" });
}

export const findCommand = (name) => {
  const key = String(name || "").toLowerCase();
  return COMMANDS.find((command) => command.name === key || command.also?.includes(key)) || null;
};
export const commandNames = () => COMMANDS.flatMap((command) => [command.name, ...(command.also || [])]);
export const helpSheet = () => ({ kind: "sheet", groups: GROUPS.map(([id, title]) => ({ title, rows: COMMANDS.filter((command) => command.group === id).map(({ name, line, needs }) => ({ label: name, line, run: needs ? `help ${name}` : name })) })) });

function cardOf(state, env = {}) {
  return [
    ["Site", env.site || "doaor.com"], ["Page", address(state.here || "/")], ["Pages", String(everything(state.map).length + 1)], ["Changes", state.total ? state.total.toLocaleString("en-US") : ""], ["Built with", env.built || ""],
    ["System", env.system || ""], ["Browser", env.browser || ""], ["Screen", env.screen || ""], ["Look", `${state.light ? "light" : "dark"}, ${themeLabel(state.theme)} window`], ["Open for", env.uptime || ""],
  ].filter(([, value]) => value);
}

/* ---------------------------------- A line ---------------------------------- */

function distance(left, right) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index), before = previous;
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      const swapped = i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1];
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1), swapped ? before[j - 2] + 1 : Infinity);
    }
    before = previous;
    previous = current;
  }
  return previous[right.length];
}

// The closest known word to a typo, or null when nothing is close enough.
export function closest(word, all) {
  const key = String(word || "").toLowerCase();
  if (key.length < 3) return null;
  const best = [...new Set(all)].map((item) => [distance(key, item), item]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] > 0 && best[0] <= (key.length > 5 ? 2 : 1) ? best[1] : null;
}

// What an output can be sent through: ls | find git, log 40 | head 5, projects | copy.
export const PIPES = { find: "only the lines with a word in them", head: "the first few lines", tail: "the last few lines", sort: "in alphabetical order", count: "how many lines", copy: "copy it" };
function through(out, text) {
  const [name = "", ...rest] = words(text), verb = { grep: "find", findstr: "find", wc: "count", more: "", less: "" }[name.toLowerCase()] ?? name.toLowerCase();
  const all = out.entries.flatMap((entry) => (["sheet", "card", "month"].includes(entry.kind) ? linesOf(entry).filter(Boolean).map((line) => say(line)) : [entry]));
  const textOf = (entry) => linesOf(entry).join("\n");
  if (verb === "") return;
  if (verb === "find") { const key = rest.join(" ").toLowerCase(); out.entries = all.filter((entry) => textOf(entry).toLowerCase().includes(key)); if (!out.entries.length) out.entries = [say(`No line has "${rest.join(" ")}" in it.`, "dim")]; }
  else if (verb === "head") out.entries = all.slice(0, Math.abs(Number(rest.at(-1))) || 5);
  else if (verb === "tail") out.entries = all.slice(-(Math.abs(Number(rest.at(-1))) || 5));
  else if (verb === "sort") out.entries = [...all].sort((a, b) => (a.label || textOf(a)).localeCompare(b.label || textOf(b)));
  else if (verb === "count") out.entries = [say(String(all.length))];
  else if (verb === "copy") out.effects.push({ type: "copy", text: all.map(textOf).join("\n") });
  else wrong(out, `Nothing can go through "${name}". These work: ${Object.keys(PIPES).join(", ")}.`);
}

function one(state, text, options) {
  const out = { entries: [], patch: {}, effects: [], failed: false };
  if (/^\d{1,3}$/.test(text)) {
    const picked = state.picks?.[Number(text) - 1];
    if (picked) return one(state, picked, options);
    wrong(out, state.picks?.length ? `The last list ends at ${state.picks.length}.` : "There is no list to pick from yet.");
    return out;
  }
  const args = words(text), name = (args.shift() || "").toLowerCase(), command = findCommand(name);
  // "go to the docs", "time in tokyo": the small words do not matter.
  if (["place", "folder", "city"].includes(command?.takes)) while (args.length > 1 && SMALL.test(args[0])) args.shift();
  const rest = args.join(" ");
  if (command && !(name === "=" && !rest)) {
    if (command.needs && !rest) usage(out, command.name);
    else command.run({ out, state, options, args, text: command.name === "calc" ? text.slice(text.indexOf(" ") + 1).trim() : rest, raw: text });
    return out;
  }
  if (name === "git" && args[0] === "log") return one(state, `log ${args.slice(1).join(" ")}`, options);
  if (isSum(text)) return one(state, `calc ${text}`, options);
  // The name of a page is enough to open it.
  const node = seek(state.map, state.path, text);
  if (node && node.path) { open(out, state, node, text); return out; }
  if (/^(\.\.?|~|\/)$/.test(text)) return one(state, `cd ${text}`, options);
  wrong(out, state.theme === "mac" ? `zsh: command not found: ${text.split(" ")[0]}` : `'${text.split(" ")[0]}' is not recognized as a command or a page.`);
  const like = closest(name, [...commandNames(), ...everything(state.map).filter((page) => !page.parent?.locked).map((page) => page.id)]);
  if (like) hint(out, "Did you mean ", [like, ...args].join(" "), "?"); else hint(out, "All commands: ", "help");
  return out;
}

const SMALL = /^(at|in|into|of|the|to)$/i;

// Runs a line and gives back what to show, what changes in this tab ({ path, picks }), and what
// is left to do for the window: { type: "open" | "ask" | "exit" | "clear" | … }.
// `state` is { theme, path, map, history, picks, open, here, light, changes, total, find, read }.
export function runLine(state, raw, options = {}) {
  const now = { map: state.map || mapOf(), theme: "windows", path: "", picks: [], history: [], ...state }, all = { entries: [], patch: {}, effects: [], ran: "" };
  // !! is the last line again, !find the last one that began like that.
  let line = String(raw ?? "").trim();
  const past = line.match(/^!(!|\S+)$/);
  if (past) {
    const found = past[1] === "!" ? now.history[0] : now.history.find((text) => text.startsWith(past[1]));
    if (!found) { all.entries.push(say("Nothing like that was typed before.", "error")); return all; }
    line = found;
  }
  all.ran = line;
  for (const { text, by, through: pipes } of steps(line)) {
    if (by === "&&" && all.failed) break;
    const out = one(now, text, options);
    pipes.forEach((pipe) => through(out, pipe));
    all.entries.push(...out.entries);
    all.effects.push(...out.effects);
    Object.assign(all.patch, out.patch);
    Object.assign(now, out.patch);
    all.failed = out.failed;
    if (out.effects.some(({ type }) => ["ask", "open", "exit"].includes(type))) break;
  }
  return all;
}

// What a new tab says: where one can go from here.
export function welcome(state) {
  const out = { entries: [], patch: {}, effects: [] }, map = state.map || mapOf();
  const pages = ["works/projects", "works/docs", "works/certifications", "works/learning", "simulator", "about", "stats", "light"].map((path) => at(map, path)).filter((node) => node.path);
  list(out, pages.map((node) => ({ label: node.name, meta: node.line, run: `open ${node.path}`, route: node.route, locked: isShut(node, state) })));
  return { entries: out.entries, picks: out.patch.picks };
}

export { CITIES, MONTHS, PROFILE, at, everything, mapOf, pageAt, plain, seek };

/* ---------------------------------- Your browser ---------------------------------- */

export function detectOS(platform = "", userAgent = "") {
  const value = `${platform} ${userAgent}`;
  if (/windows/i.test(value)) return "Windows";
  if (/android/i.test(value)) return "Android";
  if (/iphone|ipad|ipod/i.test(value)) return "iOS";
  if (/mac os|macintosh|macintel/i.test(value)) return "macOS";
  if (/linux|x11/i.test(value)) return "Linux";
  return "Unknown";
}

export function detectBrowser(userAgent = "") {
  for (const [name, pattern] of [["Edge", /Edg(?:A)?\/(\d+)/], ["Opera", /OPR\/(\d+)/], ["Firefox", /Firefox\/(\d+)/], ["Chrome", /Chrome\/(\d+)/], ["Safari", /Version\/(\d+).*Safari/]]) {
    const found = String(userAgent).match(pattern);
    if (found) return `${name} ${found[1]}`;
  }
  return "Unknown";
}

export function formatUptime(ms) {
  const total = Math.max(0, Math.floor(Number(ms) / 1000)), hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m ${total % 60}s` : `${total}s`;
}
