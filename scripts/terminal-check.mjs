// Runs every documented command in both themes and fails on any error output.
// Usage: npm run terminal:check  (node scripts/terminal-check.mjs)
import {
  COMMANDS, MAX_TABS, SITE, UNAME_ALL, VERSION, commandNames, completionPool, findPage,
  helpFor, helpTable, makeSections, runCommand, treeLines,
} from "../src/terminal/engine.mjs";

const THEMES = ["windows", "mac"];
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
  record(tree.includes(section.route), `tree lists ${section.route}`, "");
  for (const page of section.pages) record(tree.includes(page.route), `tree lists ${page.route}`, "");
  record(tree.includes(section.id), `tree names ${section.id}`, "");
}

// 5. cat/type print each section's own description.
for (const theme of THEMES) {
  for (const [id, description] of Object.entries(DESCRIPTIONS)) {
    record(run(theme, `cat ${id}`).entries.map(textOf).join("") === description, `${theme}: cat ${id}`, "");
    record(run(theme, `type ${id}`).entries.map(textOf).join("") === description, `${theme}: type ${id}`, "");
  }
  record(isError(run(theme, "cat nowhere").entries.map(textOf).join("\n")), `${theme}: cat unknown`, "");
  record(isError(run(theme, "type nowhere").entries.map(textOf).join("\n")), `${theme}: type unknown`, "");
}

// 6. cd + ls + open work inside each section, and the prompt path follows.
for (const theme of THEMES) {
  for (const section of SITE) {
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
  for (const section of SITE) {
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

const failed = results.filter((item) => !item.ok);
results.forEach((item) => {
  if (!item.ok) console.log(`FAIL  ${item.label}${item.detail ? `\n      ${String(item.detail).replace(/\n/g, "\n      ")}` : ""}`);
});
console.log(`\n${results.length - failed.length}/${results.length} checks passed (${COMMANDS.length} commands × 2 themes).`);
if (failed.length) {
  console.log(`${failed.length} failed.`);
  process.exit(1);
}
