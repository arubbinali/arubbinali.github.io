// Runs every documented command in both themes and fails on any error output.
// Usage: npm run terminal:check  (node scripts/terminal-check.mjs)
import {
  COMMANDS, MAX_TABS, PROFILE, SITE, UNAME_ALL, VERSION, commandNames, closest, completionPool, findPage,
  helpFor, helpTable, makeSections, runCommand, suggestFor, treeLines,
} from "../src/terminal/engine.mjs";

import { isComingSoon, lockedSection } from "../src/data/comingSoon.mjs";

const THEMES = ["windows", "mac"];
const SOON = /is coming soon/;
const DESCRIPTIONS = {
  light: "Notes, reflection, and reminders worth returning to.",
  works: "Projects, docs, certifications, and learning sources.",
  software: "A desktop workspace designed around returning.",
  stats: "A live record of visits and page activity.",
  about: "A little context behind this space and its maker.",
};
const sections = makeSections(Object.entries(DESCRIPTIONS).map(([id, description]) => ({ id, description })));
const ENV = {
  site: "doaor.com", sections: 5, react: "19.2.0", os: "Windows", browser: "Chrome 143",
  theme: "windows", resolution: "1440x900", uptime: "42s",
};

const results = [];
const record = (ok, label, detail = "") => results.push({ ok, label, detail });

const textOf = (entry) => {
  if (!entry) return "";
  if (entry.kind === "neofetch") return [...entry.art, ...entry.info].join("\n");
  if (entry.segments) return entry.segments.map((segment) => segment.text).join("");
  return entry.text ?? "";
};
const isError = (text) => /not recognized|command not found|No such file or directory|cannot find the file/i.test(text);

const run = (theme, raw, patch = {}) => runCommand(
  { theme, path: null, sections, history: ["help"], ...patch },
  raw,
  { env: ENV },
);

// 1. Every command and alias, in both themes, using its documented example.
for (const theme of THEMES) {
  for (const command of COMMANDS) {
    for (const name of [command.name, ...command.aliases]) {
      const example = command.example.replace(/^[^\s]+/, name);
      const result = run(theme, example);
      const text = result.entries.map(textOf).join("\n");
      record(!isError(text), `${theme}: ${example}`, text);
    }
  }
}

// 2. Both themes answer ver, uname -a and version identically in value.
for (const theme of THEMES) {
  record(run(theme, "ver").entries.map(textOf).join("") === VERSION, `${theme}: ver`, "");
  record(run(theme, "version").entries.map(textOf).join("") === VERSION, `${theme}: version`, "");
  record(run(theme, "uname -a").entries.map(textOf).join("") === UNAME_ALL, `${theme}: uname -a`, "");
  record(run(theme, "uname").entries.map(textOf).join("") === "doaor", `${theme}: uname`, "");
}

// 3. Help covers everything and every entry has usage + example.
const table = helpTable().join("\n");
for (const name of commandNames()) {
  record(table.includes(name), `help lists ${name}`, "");
  const lines = helpFor(name);
  record(Boolean(lines && lines[0].startsWith("usage:") && lines[1].startsWith("example:")), `help ${name}`, String(lines));
}
for (const theme of THEMES) {
  const result = run(theme, "help nope");
  record(isError(result.entries.map(textOf).join("\n")), `${theme}: help for unknown command`, "");
}

// 4. tree prints every real route.
const tree = treeLines(sections).join("\n");
for (const section of SITE) {
  record(isComingSoon(section.id) ? !tree.includes(section.route) && /coming soon/.test(tree) : tree.includes(section.route), `tree lists ${section.route}`, "");
  if (!isComingSoon(section.id)) for (const page of section.pages) record(tree.includes(page.route), `tree lists ${page.route}`, "");
  record(tree.includes(section.id), `tree names ${section.id}`, "");
}

// 5. cat/type print each section's own description.
for (const theme of THEMES) {
  for (const [id, description] of Object.entries(DESCRIPTIONS)) {
    if (isComingSoon(id)) { record(SOON.test(run(theme, `cat ${id}`).entries.map(textOf).join("")), `${theme}: cat ${id} is coming soon`, ""); continue; }
    record(run(theme, `cat ${id}`).entries.map(textOf).join("") === description, `${theme}: cat ${id}`, "");
    record(run(theme, `type ${id}`).entries.map(textOf).join("") === description, `${theme}: type ${id}`, "");
  }
  record(isError(run(theme, "cat nowhere").entries.map(textOf).join("\n")), `${theme}: cat unknown`, "");
  record(isError(run(theme, "type nowhere").entries.map(textOf).join("\n")), `${theme}: type unknown`, "");
}

// 6. cd + ls + open work inside each section, and the prompt path follows.
for (const theme of THEMES) {
  // Locked sections: every way in says so, and none of them navigates.
  for (const section of SITE.filter((item) => isComingSoon(item.id))) {
    const ways = [section.id, section.label, `cd ${section.id}`, `open ${section.id}`, `start ${section.id}`, ...section.pages.flatMap((page) => [`open ${page.id}`, `open ${page.route.split("/").pop()}`])];
    for (const way of ways) {
      const result = run(theme, way);
      record(SOON.test(result.entries.map(textOf).join("")) && !result.effect && !result.patch, `${theme}: "${way}" is coming soon`, JSON.stringify(result));
    }
  }
  for (const section of SITE.filter((item) => !isComingSoon(item.id))) {
    const moved = run(theme, `cd ${section.id}`);
    record(moved.patch?.path === section.id, `${theme}: cd ${section.id}`, JSON.stringify(moved.patch));
    const listed = run(theme, "ls", { path: section.id }).entries.map(textOf).join(" ");
    for (const page of section.pages) record(listed.includes(page.id), `${theme}: ls inside ${section.id} shows ${page.id}`, "");
    for (const page of section.pages) {
      const opened = run(theme, `open ${page.id}`, { path: section.id });
      record(opened.effect?.route === page.route, `${theme}: open ${page.id} in ${section.id}`, JSON.stringify(opened.effect));
    }
    const home = run(theme, "cd ..", { path: section.id });
    record(home.patch?.path === null, `${theme}: cd .. from ${section.id}`, "");
  }
  for (const section of SITE.filter((item) => !isComingSoon(item.id))) {
    const opened = run(theme, `open ${section.id}`);
    record(opened.effect?.route === section.route, `${theme}: open ${section.id}`, "");
  }
}

// 7. history is numbered, in order, per tab.
const historyRun = runCommand(
  { theme: "windows", path: null, sections, history: ["tree", "ls", "help"] },
  "history",
  { env: ENV },
);
const historyText = historyRun.entries.map(textOf);
record(/^\s+1 {2}help$/.test(historyText[0]), "history numbering 1", historyText[0]);
record(/^\s+3 {2}tree$/.test(historyText[2]), "history numbering 3", historyText[2]);

// 8. Effects: theme, clear, exit, navigation.
for (const theme of THEMES) {
  record(run(theme, "theme mac").effect?.type === "theme", `${theme}: theme switch effect`, "");
  record(run(theme, "clear").effect?.type === "clear", `${theme}: clear effect`, "");
  record(run(theme, "exit").effect?.type === "exit", `${theme}: exit effect`, "");
  record(run(theme, "mode visual").effect?.type === "exit", `${theme}: mode visual effect`, "");
}

// 9. Unknown commands use the theme's own message.
const unknownWindows = run("windows", "frobnicate").entries.map(textOf).join("\n");
const unknownMac = run("mac", "frobnicate").entries.map(textOf).join("\n");
record(/is not recognized/.test(unknownWindows), "windows unknown message", unknownWindows);
record(/zsh: command not found/.test(unknownMac), "mac unknown message", unknownMac);

// 10. Neofetch carries the art and real environment values.
const fetch = run("mac", "neofetch").entries.find((entry) => entry.kind === "neofetch");
record(Boolean(fetch && fetch.art.length === 5), "neofetch art is five rows", "");
record(Boolean(fetch && fetch.info.some((line) => line.includes("Site:"))), "neofetch info", "");
record(Boolean(fetch && fetch.info.some((line) => line.includes("guest@doaor"))), "neofetch user@host", "");

// 11. Tab completion knows commands, aliases, sections and their pages.
const pool = completionPool(sections, "works");
for (const name of [...commandNames(), "works", ...(findPage(sections[1], "projects.html") ? ["projects.html"] : [])]) {
  record(pool.includes(name), `completion includes ${name}`, "");
}
record(MAX_TABS === 4, "tab limit is four", "");

// 12. Every section in the site map is reachable from the destinations list.
record(sections.length === SITE.length, "section count matches the site map", "");

// 13. Portfolio commands print every fact, and every clickable part works.
for (const theme of THEMES) {
  const text = (command) => run(theme, command).entries.map(textOf).join("\n");
  for (const project of PROFILE.projects) {
    record(text("projects").includes(project.title), `${theme}: projects lists ${project.id}`, "");
    record(run(theme, `open ${project.id}`).effect?.route === project.route, `${theme}: open ${project.id}`, "");
    record(run(theme, `open ${project.title}`).effect?.route === project.route, `${theme}: open ${project.title}`, "");
  }
  for (const cert of PROFILE.certifications) record(text("certs").includes(cert.title), `${theme}: certs lists ${cert.title}`, "");
  for (const [label, value] of [...PROFILE.skills, ...PROFILE.contact]) record(`${text("skills")}\n${text("contact")}`.includes(value), `${theme}: prints ${label}`, "");
  const routes = SITE.flatMap((section) => [section.route, ...section.pages.map((page) => page.route)]);
  for (const [command, path] of [["help", null], ["ls", null], ["ls", "works"], ["tree", null], ["bio", null], ["projects", null], ["projcts", null]]) {
    for (const segment of run(theme, command, { path }).entries.flatMap((entry) => entry.segments || [])) {
      if (segment.run) record(!isError(run(theme, segment.run, { path }).entries.map(textOf).join("\n")), `${theme}: ${command} link "${segment.run}"`, "");
      if (segment.route) record(routes.includes(segment.route) && !lockedSection(segment.route), `${theme}: ${command} route ${segment.route}`, "");
    }
  }
  record(/Did you mean projects/.test(run(theme, "projcts").entries.map(textOf).join("\n")), `${theme}: suggests projects`, "");
  record(/Did you mean open stats/.test(run(theme, "open sttas").entries.map(textOf).join("\n")), `${theme}: suggests open stats`, "");
}
record(closest("frobnicate", commandNames()) === null, "no wild suggestions", "");
record(suggestFor("proj") === "ects", "suggestion completes a command", suggestFor("proj"));
record(suggestFor("open ma") === "thlab", "suggestion completes a project", suggestFor("open ma"));
record(suggestFor("the", ["theme mac"]) === "me mac", "suggestion prefers history", "");
record(suggestFor("") === "" && suggestFor("open ") === "", "no suggestion on an empty word", "");

const failed = results.filter((item) => !item.ok);
results.forEach((item) => {
  if (!item.ok) console.log(`FAIL  ${item.label}${item.detail ? `\n      ${String(item.detail).replace(/\n/g, "\n      ")}` : ""}`);
});
console.log(`\n${results.length - failed.length}/${results.length} checks passed (${COMMANDS.length} commands × 2 themes).`);
if (failed.length) {
  console.log(`${failed.length} failed.`);
  process.exit(1);
}
