// Tries every command of the terminal in both window styles, follows everything one can click on
// in its output, and fails on anything that does not work.
// Usage: npm run terminal:check  (node scripts/terminal-check.mjs)
import { readFileSync } from "node:fs";
import { LOCKED, isLocked, lockOf } from "../src/data/locks.mjs";
import { PLACES, findPlaces, gamePlaces } from "../src/data/find.mjs";
import { CERTIFICATIONS, DOC_GROUPS, LEARNING_GROUPS, PROJECT_ENTRIES } from "../src/data/works.mjs";
import { calc, isSum, shown } from "../src/terminal/calc.mjs";
import {
  CITIES, COMMANDS, GROUPS, MAX_TABS, PROFILE, UNAME_ALL, VERSION, closest, commandNames, detectBrowser, detectOS, everything, findCommand,
  linesOf, mapOf, pageAt, promptFor, runLine, seek, welcome,
} from "../src/terminal/engine.mjs";
import { ghostFor, lit, suggestFor } from "../src/terminal/suggest.mjs";

const games = JSON.parse(readFileSync(new URL("../public/games/games.json", import.meta.url), "utf8"));
const map = mapOf(games), pages = everything(map), ROUTES = new Set([map, ...pages].map((node) => node.route));
const NOW = new Date(2026, 11, 25, 21, 30);
const CHANGES = [["edf1c1f", "2026-12-25T07:19", "deploy: something new"], ["cffbf93", "2026-12-24T06:57", "docs: a word about it"], ["116fb1c", "2026-12-23T06:42", "feat: more"]];
const ENV = { site: "doaor.com", built: "React 19", system: "Windows", browser: "Chrome 143", screen: "1440 x 900", uptime: "42s" };
const places = [...PLACES, ...gamePlaces(games)];

const results = [];
const record = (ok, label, detail = "") => results.push({ ok: Boolean(ok), label, detail });
const base = { map, path: "", history: ["help"], picks: [], open: true, here: "/works/", light: false, changes: CHANGES, total: 790, find: (words) => findPlaces(words, places), read: () => ({ length: "900 words", begins: "In the beginning." }) };
const run = (theme, line, patch = {}) => runLine({ ...base, theme, ...patch }, line, { env: ENV, now: NOW, random: () => 0.5 });
const textOf = (out) => out.entries.flatMap(linesOf).join("\n");
const isError = (out) => out.entries.some((entry) => entry.tone === "error");
const effect = (out, type) => out.effects.find((one) => one.type === type);
const partsOf = (entry) => [entry, ...(entry.segments || []), ...(entry.groups || []).flatMap((group) => group.rows), ...(entry.link ? [entry.link] : [])];

// Everything in an output that can be clicked: a line that runs, or a page that is there.
function follow(theme, label, out, patch = {}) {
  for (const part of out.entries.flatMap(partsOf)) {
    if (part.run) record(!isError(run(theme, part.run, { history: ["ls"], ...patch, ...out.patch })), `${theme}: ${label} → "${part.run}"`, textOf(run(theme, part.run, patch)));
    if (part.route) record(ROUTES.has(part.route) || places.some((one) => one.href === part.route), `${theme}: ${label} → page ${part.route}`);
    if (part.href) record(/^(https:\/\/|mailto:|\/)/.test(part.href), `${theme}: ${label} → ${part.href}`);
  }
}

for (const theme of ["windows", "mac"]) {
  // 1. Every command and every other name for it, with its own example, and whatever that shows.
  for (const command of COMMANDS) {
    for (const name of [command.name, ...(command.also || [])]) {
      const line = (command.example || command.name).replace(/^\S+/, name), out = run(theme, line);
      record(!isError(out), `${theme}: ${line}`, textOf(out));
      record(out.entries.length || out.effects.length, `${theme}: ${line} does something`);
      follow(theme, line, out);
    }
    const help = textOf(run(theme, `help ${command.name}`));
    record(help.includes(command.line) && /Usage/.test(help) && /Example/.test(help), `${theme}: help ${command.name}`, help);
    record(GROUPS.some(([id]) => id === command.group), `${command.name} is in a group`);
    if (command.needs) record(!isError(run(theme, command.name)) && /Like this/.test(textOf(run(theme, command.name))), `${theme}: ${command.name} alone says how it works`);
  }
  const help = textOf(run(theme, "help"));
  for (const { name, line } of COMMANDS) record(help.includes(name) && help.includes(line), `${theme}: help has ${name}`);
  record(isError(run(theme, "help nope")), `${theme}: help for something unknown`);
  record(textOf(run(theme, "ver")) === VERSION && textOf(run(theme, "uname -a")) === UNAME_ALL && textOf(run(theme, "uname")) === "doaor", `${theme}: ver and uname`);

  // 2. Every page: it opens by its path, its address, its name and from the folder it is in.
  for (const node of pages) {
    for (const way of [node.path, node.route, `https://doaor.com${node.route}`]) {
      const out = run(theme, `open ${way}`, { here: "/nowhere" });
      record(effect(out, "open")?.route === node.route, `${theme}: open ${way}`, JSON.stringify(out.effects));
    }
    record(effect(run(theme, `open ${node.id}`, { path: node.parent.path, here: "/nowhere" }), "open")?.route === node.route, `${theme}: open ${node.id} in ${node.parent.path || "~"}`);
    record(seek(map, node.parent.path, node.name)?.id === node.id, `${node.name} is known by its name`, seek(map, node.parent.path, node.name)?.path);
    const about = run(theme, `cat ${node.path}`);
    record(textOf(about).includes(node.name) && textOf(about).includes(node.route), `${theme}: cat ${node.path}`, textOf(about));
    follow(theme, `cat ${node.path}`, about);
    record(textOf(run(theme, "ls", { path: node.parent.path })).includes(node.id), `${theme}: ls shows ${node.path}`);
    record(textOf(run(theme, "tree")).includes(node.route), `${theme}: tree shows ${node.route}`);
    if (node.children.length) {
      const inside = run(theme, `cd ${node.path}`);
      record(inside.patch.path === node.path, `${theme}: cd ${node.path}`);
      record(inside.patch.picks.length === node.children.length, `${theme}: cd ${node.path} lists it`);
      record(run(theme, "cd ..", { path: node.path }).patch.path === node.parent.path, `${theme}: cd .. from ${node.path}`);
      record(run(theme, "cd ~", { path: node.path }).patch.path === "" && run(theme, "cd", { path: node.path }).patch.path === "", `${theme}: cd ~ from ${node.path}`);
      record(promptFor(theme, node.path).includes(node.id), `${theme}: the prompt says ${node.id}`);
    } else record(!isError(run(theme, `cd ${node.path}`)) && !("path" in run(theme, `cd ${node.path}`).patch), `${theme}: ${node.path} is no folder`);
  }
  record(pages.length > 30 && new Set(pages.map((node) => node.path)).size === pages.length, "every path is there once");

  // 3. What is locked asks for the password, does what was wanted after it, and hides what is inside.
  const shut = { open: false, here: "/" };
  for (const node of pages.filter((one) => one.locked)) {
    for (const line of [`open ${node.path}`, node.path, `start ${node.path}`, ...(!node.parent.path ? [node.name, `open ${node.name}`] : seek(map, "", node.id) === node ? [`open ${node.id}`] : [])]) {
      const out = run(theme, line, shut), asked = effect(out, "ask");
      record(asked?.id === lockOf(node.route) && asked.then === line && out.effects.length === 1, `${theme}: "${line}" asks for the password`, JSON.stringify(out.effects));
      if (asked) record(effect(run(theme, asked.then, { here: "/" }), "open")?.route === node.route, `${theme}: "${line}" opens after it`);
    }
    if (node.parent.path) record(!textOf(run(theme, "tree", shut)).includes(node.route), `${theme}: tree hides ${node.route}`);
    else record(new RegExp(`${node.route}  locked`).test(textOf(run(theme, "tree", shut))) && !/locked/.test(textOf(run(theme, "tree"))), `${theme}: tree marks ${node.route}`);
  }
  for (const line of ["cd light", "ls light", "tree light", "cat signs"]) record(effect(run(theme, line, shut), "ask")?.then === line, `${theme}: ${line} asks for the password`);
  record(effect(run(theme, "unlock", shut), "ask") && !effect(run(theme, "unlock"), "ask"), `${theme}: unlock`);
  record(effect(run(theme, "lock"), "lock") && !effect(run(theme, "lock", shut), "lock"), `${theme}: lock`);
  record(run(theme, "lock", { path: "light" }).patch.path === "", `${theme}: lock leaves a locked folder`);
  for (const line of ["help", "ls", "tree", "projects", "certs", "docs", "games", "bio", "contact", "find light", "find notes"]) {
    const out = run(theme, line, shut);
    record(!isError(out), `${theme}: ${line} while locked`);
    follow(theme, `${line} (locked)`, out, shut);
    for (const part of out.entries.flatMap(partsOf)) if (part.route && lockOf(part.route)) record(out.entries.some((entry) => entry.locked || entry.segments?.some((one) => /locked/.test(one.text))), `${theme}: ${line} says that ${part.route} is locked`);
  }

  // 4. A number answers the last list.
  for (const line of ["projects", "certs", "docs", "games", "ls", "find python", "history"]) {
    const out = run(theme, line), { picks } = out.patch;
    record(picks?.length === out.entries.filter((entry) => entry.n).length, `${theme}: ${line} can be answered with a number`);
    picks.forEach((pick, i) => record(JSON.stringify(run(theme, String(i + 1), { picks })) === JSON.stringify({ ...run(theme, pick, { picks }), ran: String(i + 1) }), `${theme}: ${i + 1} after ${line}`));
    record(isError(run(theme, String(picks.length + 1), { picks })), `${theme}: too high a number after ${line}`);
  }
  const hello = welcome({ ...base, theme });
  hello.picks.forEach((pick) => record(effect(run(theme, pick), "open"), `${theme}: from the start to ${pick}`));

  // 5. The facts.
  const says = (line) => textOf(run(theme, line));
  for (const one of PROFILE.projects) record(says("projects").includes(one.title) && says("projects").includes(one.stack), `${theme}: projects has ${one.id}`);
  record(PROJECT_ENTRIES.length === run(theme, "projects").patch.picks.length, `${theme}: all projects`);
  for (const one of CERTIFICATIONS) record(says("certs").includes(one.title) && says("certs").includes(one.date), `${theme}: certs has ${one.id}`);
  for (const one of DOC_GROUPS) record(says("docs").includes(one.note), `${theme}: docs has ${one.id}`);
  for (const [name] of LEARNING_GROUPS.flatMap((group) => group.items)) record(says("sources").includes(name), `${theme}: sources has ${name}`);
  for (const [label, text] of PROFILE.skills) record(says("skills").includes(text), `${theme}: skills has ${label}`);
  for (const [label, text] of PROFILE.contact) record(says("contact").includes(text), `${theme}: contact has ${label}`);
  // Neither the name nor the headline is said anywhere.
  for (const line of [...commandNames().map((name) => name), ...pages.map((node) => `cat ${node.path}`)]) {
    const text = says(line);
    record(!text.includes(PROFILE.name) && !text.includes(PROFILE.headline) && !/monash|university/i.test(text), `${theme}: ${line} says no name`, text);
  }

  // 6. Lines with more than one command, and what goes through a pipe.
  record(says("echo a; echo b") === "a\nb" && says("echo a && echo b") === "a\nb", `${theme}: one after the other`);
  record(!says("nope && echo b").endsWith("b") && says("nope; echo b").endsWith("b"), `${theme}: && stops where something failed`);
  record(says('echo "a && b | c"') === "a && b | c" && says("echo it's fine") === "it's fine", `${theme}: quotes`);
  record(says("cd works && pwd").includes("works"), `${theme}: cd counts for what comes after it`);
  record(says("ls | count") === "8" && says("projects | head 2 | count") === "2" && says("projects | tail 1").includes("Type a number"), `${theme}: head, tail and count`);
  record(says("help | find page").split("\n").every((line) => /page/.test(line)) && /No line/.test(says("ls | find zzz")), `${theme}: a pipe finds lines`);
  record(says("ls | sort").split("\n")[0].includes("about"), `${theme}: a pipe sorts`, says("ls | sort"));
  record(effect(run(theme, "ls | copy"), "copy")?.text.includes("works"), `${theme}: a pipe copies`);
  record(isError(run(theme, "ls | frobnicate")), `${theme}: an unknown pipe`);
  record(run(theme, "!!", { history: ["ver"] }).ran === "ver" && run(theme, "!pro", { history: ["ver", "projects"] }).ran === "projects" && isError(run(theme, "!!", { history: [] })), `${theme}: !! and !word`);

  // 7. The window.
  record(effect(run(theme, "theme mac"), "theme")?.value === "mac" && effect(run(theme, "clear"), "clear") && effect(run(theme, "exit"), "exit") && effect(run(theme, "mode visual"), "exit"), `${theme}: theme, clear, exit`);
  record(effect(run(theme, "mode light"), "light")?.value === true && !effect(run(theme, "mode light", { light: true }), "light") && effect(run(theme, "theme dark", { light: true }), "light")?.value === false, `${theme}: mode light and dark`);
  record(effect(run(theme, "size larger"), "size")?.by === 1 && effect(run(theme, "size smaller"), "size")?.by === -1 && effect(run(theme, "size reset"), "size")?.by === 0, `${theme}: size`);
  record(effect(run(theme, "find"), "finder") && effect(run(theme, "map"), "map") && effect(run(theme, "copy all"), "copy")?.all && effect(run(theme, "visits all"), "visits")?.range === "all", `${theme}: find, map, copy, visits`);
  record(effect(run(theme, "back"), "step")?.by === -1 && effect(run(theme, "forward"), "step")?.by === 1 && effect(run(theme, "home"), "open")?.route === "/" && effect(run(theme, "home", { here: "/" }), "exit"), `${theme}: back, forward and home`);

  // 8. Mistakes.
  record(isError(run(theme, "frobnicate")) && isError(run(theme, "open nowhere")) && isError(run(theme, "cat nowhere")) && isError(run(theme, "cal smarch")) && isError(run(theme, "time atlantis")), `${theme}: what is not there`);
  for (const [typo, right] of [["projcts", "projects"], ["opne mathlab", "open mathlab"], ["open sttas", "open stats"], ["hlep", "help"]]) record(says(typo).includes(`Did you mean ${right}?`), `${theme}: ${typo}`, says(typo));
  for (const text of ["", "   ", ";", "&&", "|", "| find a", '"', "'", "((((", "a".repeat(5000), "<b>x</b>", "../../../..", "open ../..", "cd /", "0", "000", "-", "=", "!", "!!!", "\\", "C:\\", "ls ls ls", "echo", "٣", "日本"]) {
    let fine = true;
    try { run(theme, text); suggestFor({ ...base, theme }, text); lit(text); } catch (error) { fine = error.message; }
    record(fine === true, `${theme}: survives ${JSON.stringify(text.slice(0, 20))}`, String(fine));
  }
}

// 9. While somebody types: every suggestion is a line that works, and says what it does.
const state = { ...base, theme: "windows", history: [] };
for (const line of ["p", "pro", "c", "l", "o", "s", "g", "w", "ma", "open ", "open m", "open works/", "open works/docs/p", "cd ", "cd w", "cat s", "ls ", "play ", "theme ", "mode ", "help ", "help c", "time ", "time to", "cal ", "visits ", "echo a && pro", "size "]) {
  const all = suggestFor(state, line);
  record(all.length, `something is suggested for "${line}"`);
  record(all.length <= 6 && new Set(all.map((one) => one.insert)).size === all.length, `no more than six for "${line}", each once`);
  for (const one of all) {
    record(one.insert.toLowerCase().startsWith(line.slice(0, line.search(/\S+$/) < 0 ? line.length : line.search(/\S+$/))), `"${line}" stays in "${one.insert}"`);
    if (!one.more) record(!isError(run("windows", one.insert)), `"${line}" → "${one.insert}"`, textOf(run("windows", one.insert)));
    if (one.kind === "command") record(one.line, `"${one.label}" says what it does`);
  }
}
for (const { name } of COMMANDS) record(suggestFor(state, name)[0]?.label === name || findCommand(name).also?.includes(suggestFor(state, name)[0]?.label), `"${name}" comes first for itself`, suggestFor(state, name)[0]?.label);
record(!suggestFor({ ...state, open: false }, "open sig").length && suggestFor(state, "open sig")[0]?.insert === "open signs", "what is locked is not suggested before it is open");
record(suggestFor(state, "ls | f")[0]?.insert === "ls | find ", "a pipe is suggested");
record(ghostFor(state, "proj") === "ects" && ghostFor(state, "open ma") === "thlab" && ghostFor({ ...state, history: ["theme mac"] }, "the") === "me mac" && ghostFor(state, "") === "" && ghostFor(state, "projects") === "", "the grey rest of the line");
record(lit("ls | find a && nope").filter((one) => one.kind === "command").map((one) => one.text).join() === "ls,find", "commands light up", JSON.stringify(lit("ls | find a && nope")));
record(lit("  echo  hi ; ls").map((one) => one.text).join("") === "  echo  hi ; ls", "no letter gets lost");
record(closest("frobnicate", commandNames()) === null && closest("projcts", commandNames()) === "projects", "no wild guesses");

// 10. Sums.
for (const [sum, value] of [["2+2", "4"], ["2 * (3 + 4)", "14"], ["2(3+4)", "14"], ["-2^2", "-4"], ["2^3^2", "512"], ["10 % 4", "2"], ["0.1 + 0.2", "0.3"], ["sqrt(16) / 2", "2"], ["max(1, 5, 3)", "5"], ["6 ÷ 2 × 3", "9"], ["1e3 + 1", "1001"], [".5 + .5", "1"]]) {
  record(shown(calc(sum)) === value, `${sum} = ${value}`, shown(calc(sum)));
  record(isSum(sum) && textOf(run("windows", sum)).endsWith(`= ${value}`), `${sum} works without calc`, textOf(run("windows", sum)));
}
for (const text of ["5", "mathlab", "2 apples", "1 +", "constructor(1)", "window.close()", "e", "alert(1)"]) record(!isSum(text), `${text} is no sum`);

// 11. Odds and ends.
record(MAX_TABS === 4 && LOCKED.length === 4 && LOCKED.every(isLocked), "four tabs, four locked pages");
for (const [address, id] of [["/main", "light"], ["/light", "light"], ["/light/signs", "light"], ["/software/", "software"], ["/notes", "notes"], ["/trl", "trl"], ["/", null], ["/works/projects.html", null], ["/lightning", null], ["/stats", null]]) record(lockOf(address) === id, `the lock of ${address}`, String(lockOf(address)));
record(pageAt(map, "https://doaor.com/works/projects.html")?.path === "works/projects" && pageAt(map, "/nowhere") === null, "a page by its address");
for (const [line, route] of [["go to projects", "/works/projects.html"], ["open the docs", "/works/docs.html"], ["go to the stats", "/stats"]]) record(run("windows", line).effects[0]?.route === route, line, run("windows", line).effects);
record(!isError(run("windows", "time in tokyo")) && suggestFor(state, "time in tok")[0]?.insert === "time in tokyo" && suggestFor(state, "go to sta")[0]?.insert === "go to stats", "small words do not matter", [suggestFor(state, "time in tok")[0], suggestFor(state, "go to sta")[0]]);
// A project leads to its newest version, and each version can be asked for.
for (const { id, title, short, versions = [] } of PROJECT_ENTRIES.filter((entry) => entry.versions)) {
  const name = id.split("#")[1], [newest] = versions, opens = (line) => effect(run("windows", line, { here: "/nowhere" }), "open")?.route;
  record(newest.id === String(Math.max(...versions.map((one) => Number(one.id)))), `${title}: the newest version comes first`);
  for (const said of [name, title, short]) record(opens(`open ${said}`) === `/works/${id}`, `open ${said}`, opens(`open ${said}`));
  for (const one of versions) {
    for (const said of [`${name}/${one.id}`, `${name} ${one.id}`, `${title}, ${one.name}`, `${short} ${one.name}`]) record(opens(`open ${said}`) === `/works/${id}-${one.id}`, `open ${said}`, opens(`open ${said}`));
    record(findPlaces(`${title} ${one.id}`, places)[0]?.href.startsWith(one === newest ? `/works/${id}` : `/works/${id}-${one.id}`), `the search finds ${title} ${one.id}`, JSON.stringify(findPlaces(`${title} ${one.id}`, places).slice(0, 3)));
  }
}
for (const city of CITIES) record(!isError(run("windows", `time ${city}`)), `time ${city}`);
record(detectBrowser("Mozilla/5.0 Chrome/143.0 Safari/537.36 Edg/143.0") === "Edge 143" && detectBrowser("Version/18.1 Safari/605") === "Safari 18" && detectOS("Win32", "Windows NT 10") === "Windows", "browser and system");

const failed = results.filter((item) => !item.ok);
failed.forEach((item) => console.log(`FAIL  ${item.label}${item.detail ? `\n      ${String(item.detail).slice(0, 400).replace(/\n/g, "\n      ")}` : ""}`));
console.log(`\n${results.length - failed.length}/${results.length} checks passed (${COMMANDS.length} commands, ${pages.length} pages, 2 window styles).`);
if (failed.length) process.exit(1);
