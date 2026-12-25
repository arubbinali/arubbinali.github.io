// What could come next while somebody types: commands with what they do, pages with their names,
// and lines typed before.
import { CITIES } from "./clock.mjs";
import { COMMANDS, PIPES, commandNames, findCommand } from "./engine.mjs";
import { pieces } from "./line.mjs";
import { at, everything, plain, seek } from "./map.mjs";

// How well a word fits: it begins like that, one of its words does, or it is in there somewhere.
const fit = (wanted, ...names) => Math.min(...names.map((name) => {
  const text = String(name || "").toLowerCase(), at = text.indexOf(wanted);
  if (!text || at < 0) return 9;
  if (at === 0) return text === wanted ? 0 : 1;
  return /[^\p{L}\p{N}]/u.test(text[at - 1]) ? 2 : wanted.length > 2 ? 3 : 9;
}));
const best = (all) => all.filter(([rank]) => rank < 9).sort((a, b) => a[0] - b[0]).map(([, one]) => one);

// The part of the line that is being typed right now, and what stands before it.
export function current(line) {
  const all = pieces(line), last = all[all.length - 1], text = last.text.trimStart();
  return { before: line.slice(0, line.length - text.length), text, piped: last.by === "|" };
}

const pagesFor = (state, typed, only) => {
  const cut = Math.max(typed.lastIndexOf("/"), typed.lastIndexOf("\\")), base = cut < 0 ? "" : typed.slice(0, cut + 1), word = typed.slice(cut + 1).toLowerCase();
  const here = only === "game" ? seek(state.map, "", "games") : at(state.map, state.path), from = base ? seek(state.map, state.path, base) : here, open = (node) => state.open || !node.parent?.locked;
  if (!from) return [];
  const near = from.children.filter(open), rest = base ? [] : everything(state.map).filter((node) => open(node) && node.parent !== here);
  const rank = (node, far) => fit(word, node.id, node.name, node.short) + (far ? 0.5 : 0);
  const folder = (node) => node.children.length > 0;
  return best([...near.map((node) => [word ? rank(node, false) : 0, node]), ...(word || !near.length ? rest.map((node) => [rank(node, true), node]) : [])])
    .filter((node) => (only === "folder" ? folder(node) : only !== "game" || node.parent === here))
    .map((node) => ({ word: base ? `${base}${node.id}` : only === "game" || seek(state.map, state.path, node.id) === node ? node.id : node.path, label: base || only === "game" || seek(state.map, state.path, node.id) === node ? node.id : `${node.parent.id}/${node.id}`, line: plain(node.name) === plain(node.id) ? node.line : node.name, kind: folder(node) ? "folder" : "page", locked: node.locked && !state.open }));
};

// Each one is { line of the list, insert: the whole line with it, more: there is more to type }.
export function suggestFor(state, value, many = 6) {
  const { before, text, piped } = current(value);
  if (!text) return [];
  const gap = text.search(/\s/), typed = text.toLowerCase();
  const give = (list, stem) => list.map((one) => ({ ...one, insert: `${before}${stem}${one.word}${one.more ? " " : ""}` }));
  if (piped) return gap < 0 ? give(best(Object.entries(PIPES).map(([word, line]) => [fit(typed, word), { word, label: word, line, kind: "command", more: word === "find" }])), "") : [];

  if (gap < 0) {
    if (/^[\d!]/.test(text)) return [];
    const commands = best(COMMANDS.map((command) => {
      const alias = command.also?.find((name) => name.startsWith(typed)), named = fit(typed, command.name);
      return [named < 2 ? named : alias ? 1.2 : named, { word: named < 2 || !alias ? command.name : alias, label: named < 2 || !alias ? command.name : alias, line: command.line, kind: "command", more: Boolean(command.takes || command.needs || command.name === "find") }];
    }));
    // A page that is called like a command is opened by that command's word already.
    const pages = pagesFor(state, text).filter((page) => !commandNames().includes(page.word)).map((page) => (/^(works|games|stats|light)$/.test(page.word) || page.kind === "page" ? page : { ...page, word: `cd ${page.word}` }));
    const near = (one) => one.label.toLowerCase().startsWith(typed);
    const all = [...commands.filter(near), ...pages.filter(near), ...commands.filter((one) => !near(one)), ...pages.filter((one) => !near(one))];
    return [...give(all.slice(0, many), ""), ...past(state, value, many - all.length)].slice(0, many);
  }

  const verb = text.slice(0, gap), command = findCommand(verb), { takes } = command || {};
  let said = text.slice(gap + 1).trimStart();
  if (["place", "folder", "game", "city"].includes(takes)) said = said.replace(/^((at|in|into|of|the|to)\s+)+/i, ""); // go to the …
  const stem = text.slice(0, text.length - said.length);
  let all = [];
  if (Array.isArray(takes)) all = best(takes.map((word) => [said ? fit(said.toLowerCase(), word) : 0, { word, label: word, line: "", kind: "value" }]));
  else if (takes === "place" || takes === "folder" || takes === "game") all = pagesFor(state, said, takes);
  else if (takes === "command") all = best(COMMANDS.map(({ name, line }) => [said ? fit(said.toLowerCase(), name) : 0, { word: name, label: name, line, kind: "command" }]));
  else if (takes === "city") all = best(CITIES.map((word) => [said ? fit(said.toLowerCase(), word) : 0, { word: word.toLowerCase(), label: word, line: "", kind: "value" }]));
  const given = give(all.slice(0, many), stem), known = new Set(given.map((one) => one.insert.trimEnd()));
  return [...given, ...past(state, value, many - all.length).filter((one) => !known.has(one.insert))].slice(0, many);
}

const past = (state, value, room) => (room > 0 ? (state.history || []).filter((line) => line.length > value.length && line.toLowerCase().startsWith(value.toLowerCase())).slice(0, Math.min(2, room)).map((line) => ({ word: line, label: line, line: "typed before", kind: "past", insert: line })) : []);

// The rest of the line in grey: what was typed before, or else the first suggestion.
export function ghostFor(state, value, suggestions = suggestFor(state, value)) {
  if (!current(value).text) return "";
  const before = (state.history || []).find((line) => line.length > value.length && line.startsWith(value));
  const line = before || suggestions.find((one) => one.insert.startsWith(value) && one.insert.trimEnd().length > value.length)?.insert.trimEnd();
  return line ? line.slice(value.length) : "";
}

// Which words of a line are commands, to light them up: [{ text, kind: "command" | "" }].
export function lit(line) {
  return pieces(line).flatMap(({ text, by }) => {
    const [, gap, word, rest] = text.match(/^(\s*)(\S*)([^]*)$/), known = by === "|" ? word.toLowerCase() in PIPES || ["grep", "wc"].includes(word) : Boolean(findCommand(word));
    return [...(by ? [{ text: by, kind: "join" }] : []), ...(gap ? [{ text: gap, kind: "" }] : []), ...(word ? [{ text: word, kind: known ? "command" : "" }] : []), ...(rest ? [{ text: rest, kind: "" }] : [])];
  });
}
