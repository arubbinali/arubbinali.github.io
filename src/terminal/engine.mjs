// Pure terminal engine: no React, no DOM. The component renders what this
// returns, and scripts/terminal-check.mjs runs every command in both themes.
import { isLocked, lockName, lockOf } from "../data/locks.mjs";
import { PROFILE, SITE } from "./site.mjs";

export { PROFILE, SITE };

export const GUEST = "guest";
export const HOST = "doaor";
export const VERSION = "doaor [Version 1.0]";
export const UNAME_ALL = "doaor 1.0 guest x86_64";
export const MAX_TABS = 4;
export const THEMES = ["windows", "mac"];

export const themeLabel = (theme) => (theme === "windows" ? "Windows" : "macOS");
export const tabTitleFor = (theme) => (theme === "windows" ? "Command Prompt" : "zsh");

export const promptFor = (theme, path) => (theme === "windows"
  ? `C:\\Users\\${GUEST}${path ? `\\${path}` : ""}>`
  : `${GUEST}@${HOST}${path ? ` ${path}` : " ~"} % `);

export const pathFor = (theme, path) => (theme === "windows"
  ? `C:\\Users\\${GUEST}${path ? `\\${path}` : ""}`
  : `/Users/${GUEST}${path ? `/${path}` : ""}`);

const normalise = (value) => String(value || "").toLowerCase().replace(/\.html$/, "").replace(/[\s_]+/g, "-");

export const findSection = (sections, name) => {
  const key = normalise(name);
  return (sections || []).find((section) => section.id === key || normalise(section.label) === key) || null;
};

export const findPage = (section, name) => {
  const key = normalise(name);
  return ((section && section.pages) || []).find((page) => normalise(page.id) === key || normalise(page.title) === key) || null;
};

export const findPageAny = (sections, name) => {
  for (const section of sections || []) {
    const page = findPage(section, name);
    if (page) return { section, page };
  }
  return null;
};

// Descriptions come from the main page's own destinations, so cat/type print
// exactly the text shown there.
export function makeSections(destinations) {
  const byId = new Map((destinations || []).map((item) => [item.id, item]));
  return SITE.map((section) => ({ ...section, description: byId.get(section.id) ? byId.get(section.id).description : "" }));
}

export const COMMANDS = [
  { name: "bio", aliases: [], group: "arub", usage: "bio", example: "bio", description: "who Arub is, in three lines" },
  { name: "projects", aliases: [], group: "arub", usage: "projects", example: "projects", description: "list his projects; open one by name" },
  { name: "certs", aliases: ["certifications"], group: "arub", usage: "certs", example: "certs", description: "list his certifications with credential links" },
  { name: "skills", aliases: [], group: "arub", usage: "skills", example: "skills", description: "languages, frameworks and tools" },
  { name: "contact", aliases: ["socials"], group: "arub", usage: "contact", example: "contact", description: "email, LinkedIn, GitHub and Discord" },
  { name: "help", aliases: [], group: "window", usage: "help [command]", example: "help tree", description: "show every command, or the usage for one" },
  { name: "ls", aliases: ["dir"], group: "site", usage: "ls | dir", example: "ls", description: "list the sections, or the pages inside one" },
  { name: "cd", aliases: [], group: "site", usage: "cd <section> | cd .. | cd ~", example: "cd light", description: "enter a section; .. and ~ return home" },
  { name: "pwd", aliases: [], group: "site", usage: "pwd", example: "pwd", description: "print the current directory" },
  { name: "open", aliases: ["start"], group: "site", usage: "open <page> | start <page>", example: "open stats", description: "open a section, page or project" },
  { name: "cat", aliases: ["type"], group: "site", usage: "cat <section> | type <section>", example: "cat works", description: "print a section's one-line description" },
  { name: "tree", aliases: [], group: "site", usage: "tree", example: "tree", description: "print the site map of real routes" },
  { name: "unlock", aliases: [], group: "site", usage: "unlock", example: "unlock", description: "enter the password for the locked pages" },
  { name: "lock", aliases: [], group: "site", usage: "lock", example: "lock", description: "lock them again" },
  { name: "history", aliases: [], group: "window", usage: "history", example: "history", description: "list the commands typed in this tab" },
  { name: "clear", aliases: ["cls"], group: "window", usage: "clear | cls", example: "clear", description: "clear the screen (Ctrl+L)" },
  { name: "whoami", aliases: [], group: "system", usage: "whoami", example: "whoami", description: "print the current user" },
  { name: "hostname", aliases: [], group: "system", usage: "hostname", example: "hostname", description: "print the host name" },
  { name: "date", aliases: [], group: "system", usage: "date", example: "date", description: "print the current date and time" },
  { name: "time", aliases: [], group: "system", usage: "time", example: "time", description: "print the current time" },
  { name: "echo", aliases: [], group: "system", usage: "echo <text>", example: "echo hello", description: "print the text back" },
  { name: "ver", aliases: ["version"], group: "system", usage: "ver | version", example: "ver", description: "print the doaor version" },
  { name: "uname", aliases: [], group: "system", usage: "uname [-a]", example: "uname -a", description: "print the system string" },
  { name: "neofetch", aliases: ["fastfetch"], group: "system", usage: "neofetch | fastfetch", example: "neofetch", description: "show the doaor system card" },
  { name: "theme", aliases: [], group: "window", usage: "theme [windows|mac|auto]", example: "theme mac", description: "switch the window theme" },
  { name: "mode", aliases: [], group: "window", usage: "mode visual", example: "mode visual", description: "return to Visual mode" },
  { name: "exit", aliases: [], group: "window", usage: "exit", example: "exit", description: "close the window, back to Visual mode" },
];

export const findCommand = (name) => {
  const key = String(name || "").toLowerCase();
  return COMMANDS.find((command) => command.name === key || command.aliases.includes(key)) || null;
};

export const commandNames = () => COMMANDS.flatMap((command) => [command.name, ...command.aliases]);

export function helpTable() {
  const rows = COMMANDS.map((command) => [
    command.aliases.length ? `${command.name}, ${command.aliases.join(", ")}` : command.name,
    command.description,
  ]);
  const width = Math.max(...rows.map((row) => row[0].length)) + 4;
  return rows.map(([name, description]) => `${name.padEnd(width)}${description}`);
}

const HELP_GROUPS = [["arub", "About Arub"], ["site", "Get around"], ["window", "This window"], ["system", "System"]];

// One row: a label column (runnable or linked) and a description beside it.
const row = (label, description, action = {}, width = 14) => ({
  kind: "row", width, segments: [{ text: label, ...action }, { text: description }],
});

export function helpEntries() {
  return HELP_GROUPS.flatMap(([group, title], index) => [
    { text: `${index ? "\n" : ""}${title}`, tone: "title" },
    ...COMMANDS.filter((command) => command.group === group).map((command) => row(
      [command.name, ...command.aliases].join(", "),
      command.description,
      { run: /[<]/.test(command.usage) && command.name !== "cd" ? `help ${command.name}` : command.name },
      24,
    )),
    ...(index === HELP_GROUPS.length - 1 ? [{ text: "\nTab completes, \u2191 brings back earlier commands, \u2192 accepts the grey suggestion.", tone: "muted" }] : []),
  ]);
}

export const findProject = (name) => {
  const key = normalise(name);
  return PROFILE.projects.find((project) => project.id === key || normalise(project.title) === key) || null;
};

function distance(left, right) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      const swapped = i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1];
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1), swapped ? Math.max(1, previous[j - 1]) : Infinity);
    }
    previous = current;
  }
  return previous[right.length];
}

// The closest known word to a typo, or null when nothing is close enough.
export function closest(word, words) {
  const key = String(word || "").toLowerCase();
  if (key.length < 3) return null;
  const best = [...new Set(words)].map((item) => [distance(key, item), item]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] > 0 && best[0] <= (key.length > 5 ? 2 : 1) ? best[1] : null;
}

// The rest of the line shown in grey after the caret: the latest matching
// command from history first, then a completion for the word being typed.
export function suggestFor(value, history = [], sections = SITE, path = null) {
  if (!value.trim()) return "";
  const past = history.find((item) => item.length > value.length && item.startsWith(value));
  if (past) return past.slice(value.length);
  const word = value.match(/(\S*)$/)[1];
  if (!word) return "";
  const first = !/\S\s/.test(value);
  const names = commandNames();
  const pool = completionPool(sections, path).filter((item) => first || !names.includes(item));
  const match = pool.find((item) => item.length > word.length && item.startsWith(word));
  return match ? match.slice(word.length) : "";
}

export function helpFor(name) {
  const command = findCommand(name);
  if (!command) return null;
  return [`usage:   ${command.usage}`, `example: ${command.example}`, command.description];
}

export function treeLines(sections = SITE, open = false) {
  const lines = ["doaor"];
  sections.forEach((section, sectionIndex) => {
    const last = sectionIndex === sections.length - 1;
    const shut = !open && isLocked(section.id);
    lines.push(`${`${last ? "└── " : "├── "}${section.id}/`.padEnd(30)}${section.route}${shut ? "  locked" : ""}`);
    if (shut) return;
    section.pages.forEach((page, pageIndex) => {
      const branch = `${last ? "    " : "│   "}${pageIndex === section.pages.length - 1 ? "└── " : "├── "}`;
      lines.push(`${`${branch}${page.title}`.padEnd(30)}${page.route}`);
    });
  });
  return lines;
}

// The same tree with every name clickable; routes sit in their own column.
export function treeEntries(sections = SITE, open = false) {
  return treeLines(sections, open).map((line) => {
    const match = line.match(/^([\u2502\u251c\u2514\u2500 ]*)(.*?)(\s{2,})(\/\S*)(\s{2}locked)?$/);
    if (!match) return { text: line };
    return { segments: [{ text: match[1] }, { text: match[2], ...(match[5] ? { run: `open ${match[2].replace(/\/$/, "")}` } : { route: match[4] }) }, { text: `${match[3]}${match[4]}${match[5] || ""}`, tone: "route" }] };
  });
}

export function completionPool(sections = SITE, path = null) {
  const section = sections.find((item) => item.id === path);
  const pages = section ? section.pages.map((page) => page.id) : [];
  return [...new Set([...commandNames(), ...sections.map((item) => item.id), ...pages, ...PROFILE.projects.map((project) => project.id)])];
}

export const NEOFETCH_ART = (() => {
  const glyphs = {
    d: ["    #", "    #", " ####", "#   #", " ####"],
    o: ["     ", "     ", " ### ", "#   #", " ### "],
    a: ["     ", "     ", " ### ", "#  ##", " ####"],
    r: ["     ", "     ", "#### ", "##   ", "#    "],
  };
  return Array.from({ length: 5 }, (_, row) => "doaor".split("").map((letter) => glyphs[letter][row]).join("  "));
})();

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
  const ua = String(userAgent);
  const version = (pattern) => {
    const match = ua.match(pattern);
    return match ? match[1] : null;
  };
  const edge = version(/Edg(?:A)?\/([\d.]+)/);
  if (edge) return `Edge ${edge.split(".")[0]}`;
  const opera = version(/OPR\/([\d.]+)/);
  if (opera) return `Opera ${opera.split(".")[0]}`;
  const firefox = version(/Firefox\/([\d.]+)/);
  if (firefox) return `Firefox ${firefox.split(".")[0]}`;
  const chrome = version(/Chrome\/([\d.]+)/);
  if (chrome) return `Chrome ${chrome.split(".")[0]}`;
  const safari = version(/Version\/([\d.]+).*Safari/);
  if (safari) return `Safari ${safari.split(".")[0]}`;
  return "Unknown";
}

export function formatUptime(ms) {
  const total = Math.max(0, Math.floor(Number(ms) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function neofetchInfo(env = {}) {
  return [
    `${GUEST}@${HOST}`,
    "-----------",
    `Site:           ${env.site || HOST}`,
    "Mode:           Terminal",
    `Sections:       ${env.sections ?? SITE.length}`,
    `Built with:     React ${env.react || ""}`.trim(),
    `OS:             ${env.os || "Unknown"}`,
    `Browser:        ${env.browser || "Unknown"}`,
    `Terminal theme: ${themeLabel(env.theme)}`,
    `Resolution:     ${env.resolution || ""}`.trim(),
    `Uptime:         ${env.uptime || "0s"}`,
  ];
}

const pad2 = (value) => String(value).padStart(2, "0");

// Folders with pages open in place; everything else opens its page.
const itemLink = (item, section, open) => ({ text: item.id, run: !section && item.pages && item.pages.length && (open || !isLocked(item.id)) ? `cd ${item.id}` : `open ${item.id}` });
const mark = (item, section, open) => (!section && !open && isLocked(item.id) ? [{ text: "  locked", tone: "soon" }] : []);

function windowsListing(sections, path, open) {
  const section = sections.find((item) => item.id === path);
  const items = section ? section.pages : sections;
  const now = new Date();
  const day = `${pad2(now.getMonth() + 1)}/${pad2(now.getDate())}/${now.getFullYear()}`;
  const clock = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  const rows = [
    " Volume in drive C has no label.",
    " Volume Serial Number is 0A0R-2026",
    "",
    ` Directory of ${pathFor("windows", path)}`,
    "",
    ...items.map((item) => ({ segments: [{ text: `${day}  ${clock}    <DIR>          ` }, itemLink(item, section, open), ...mark(item, section, open)] })),
    "",
    `               ${items.length} Dir(s)   0 bytes free`,
  ];
  return rows.map((item) => (typeof item === "string" ? { text: item, tone: "out" } : item));
}

function macListing(sections, path, open) {
  const section = sections.find((item) => item.id === path);
  const items = section ? section.pages : sections;
  if (!items.length) return [];
  return [{ segments: items.flatMap((item, index) => [...(index ? [{ text: "   " }] : []), itemLink(item, section, open)]), tone: "dir" }];
}

// Returns { entries, patch, effect }. The caller owns tabs, theme, routing and the password:
// `state.open` says whether the locked pages are open, and the effect "ask" wants them to be.
export function runCommand(state, raw, options = {}) {
  const theme = state.theme === "mac" ? "mac" : "windows";
  const sections = state.sections && state.sections.length ? state.sections : SITE;
  const path = state.path || null;
  const entries = [];
  const push = (text, tone = "out") => entries.push({ text, tone });

  const notFound = (name) => push(theme === "mac"
    ? `zsh: command not found: ${name}`
    : `'${name}' is not recognized as an internal or external command, operable program or batch file.`, "error");
  const suggest = (word, words, before = "") => {
    const match = closest(word, words);
    if (match) entries.push({ segments: [{ text: "Did you mean " }, { text: `${before}${match}`, run: `${before}${match}` }, { text: "?" }], tone: "muted" });
  };
  const shut = (route) => !state.open && lockOf(route);
  const ask = (id, then = {}) => ({ entries, effect: { type: "ask", id, name: lockName(id), ...then }, patch: null });
  const missing = (name, kind) => {
    push(theme === "mac"
      ? `${kind}: ${name}: No such file or directory`
      : "The system cannot find the file specified.", "error");
    const places = sections.map((section) => section.id);
    const here = sections.find((section) => section.id === path);
    suggest(name, kind === "open" || kind === "start"
      ? [...places, ...(here ? here.pages.map((page) => page.id) : []), ...PROFILE.projects.map((project) => project.id)]
      : places, `${kind} `);
  };

  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return { entries, effect: null, patch: null };

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const name = tokens[0].toLowerCase();
  const args = tokens.slice(1);
  const argument = args[0] || "";
  const flag = argument.toLowerCase();

  if (name === "help") {
    if (!argument) {
      helpEntries().forEach((item) => entries.push(item));
      return { entries, effect: null, patch: null };
    }
    const lines = helpFor(argument);
    if (lines) lines.forEach((line) => push(line));
    else notFound(argument);
    return { entries, effect: null, patch: null };
  }

  if (name === "bio") {
    push(PROFILE.name, "title");
    push(PROFILE.headline);
    PROFILE.bio.forEach((line) => push(line));
    entries.push({ segments: [{ text: "Next: " }, { text: "projects", run: "projects" }, { text: ", " }, { text: "skills", run: "skills" }, { text: " or " }, { text: "contact", run: "contact" }], tone: "muted" });
    return { entries, effect: null, patch: null };
  }

  if (name === "projects") {
    PROFILE.projects.forEach((project) => entries.push(row(project.id, `${project.title} (${project.year})\n${project.stack}`, { run: `open ${project.id}` })));
    push("Open one by name, like open mathlab. Most run live in the browser.", "muted");
    return { entries, effect: null, patch: null };
  }

  if (name === "certs" || name === "certifications") {
    PROFILE.certifications.forEach((cert) => entries.push({ kind: "row", width: 11, segments: [{ text: cert.date }, { text: cert.title, href: cert.href }] }));
    return { entries, effect: null, patch: null };
  }

  if (name === "skills") {
    PROFILE.skills.forEach(([label, list]) => entries.push(row(label, list, {}, 12)));
    return { entries, effect: null, patch: null };
  }

  if (name === "contact" || name === "socials") {
    PROFILE.contact.forEach(([label, text, href]) => {
      const entry = row(label, text, {}, 11);
      if (href) entry.segments[1].href = href;
      entries.push(entry);
    });
    return { entries, effect: null, patch: null };
  }

  if (name === "ls" || name === "dir") {
    const listing = theme === "mac" ? macListing(sections, path, state.open) : windowsListing(sections, path, state.open);
    listing.forEach((item) => entries.push(item));
    return { entries, effect: null, patch: null };
  }

  if (name === "cd") {
    if (!argument || argument === "~" || argument === "/" || argument === "\\" || argument === "..") {
      return { entries, effect: null, patch: { path: null } };
    }
    if (argument === ".") return { entries, effect: null, patch: null };
    const section = findSection(sections, argument);
    if (section && shut(section.route)) return ask(section.id, { path: section.id });
    if (section) return { entries, effect: null, patch: { path: section.id } };
    missing(argument, "cd");
    return { entries, effect: null, patch: null };
  }

  if (name === "pwd") {
    push(pathFor(theme, path));
    return { entries, effect: null, patch: null };
  }

  if (name === "open" || name === "start") {
    if (!argument) {
      push(`usage: ${name} <page>`, "muted");
      return { entries, effect: null, patch: null };
    }
    // Inside a section, a page name wins over a section name: inside /works,
    // "about.html" is the portfolio's About page, not the site's About section.
    const here = sections.find((item) => item.id === path);
    const nearby = here ? findPage(here, argument) : null;
    const page = nearby || (!here ? (findPageAny(sections, argument) || {}).page : null);
    const section = findSection(sections, argument);
    const target = nearby || (!here ? section : null) || page || section || findProject(args.join(" "));
    if (target && shut(target.route)) return ask(shut(target.route), { route: target.route });
    if (target) {
      push(`opening ${target.route}…`, "hint");
      return { entries, effect: { type: "navigate", route: target.route }, patch: null };
    }
    missing(argument, name);
    return { entries, effect: null, patch: null };
  }

  if (name === "cat" || name === "type") {
    if (!argument) {
      push(`usage: ${name} <section>`, "muted");
      return { entries, effect: null, patch: null };
    }
    const section = findSection(sections, argument);
    if (!section) {
      missing(argument, name);
      return { entries, effect: null, patch: null };
    }
    push(section.description || `${section.label} has no description yet.`, section.description ? "out" : "muted");
    return { entries, effect: null, patch: null };
  }

  if (name === "tree") {
    treeEntries(sections, state.open).forEach((item) => entries.push(item));
    return { entries, effect: null, patch: null };
  }

  if (name === "unlock") {
    if (!state.open) return ask(null);
    push("The locked pages are open already. Type lock to lock them again.", "muted");
    return { entries, effect: null, patch: null };
  }

  if (name === "lock") {
    push(state.open ? "Locked. The pages need the password again." : "They are locked already.", state.open ? "hint" : "muted");
    return { entries, effect: state.open ? { type: "lock" } : null, patch: state.open && isLocked(path) ? { path: null } : null };
  }

  if (name === "history") {
    const past = [...(state.history || [])].reverse();
    if (!past.length) push("no commands yet", "muted");
    past.forEach((command, index) => push(`${String(index + 1).padStart(4)}  ${command}`));
    return { entries, effect: null, patch: null };
  }

  if (name === "clear" || name === "cls") {
    return { entries, effect: { type: "clear" }, patch: null };
  }

  if (name === "whoami") { push(GUEST); return { entries, effect: null, patch: null }; }
  if (name === "hostname") { push(HOST); return { entries, effect: null, patch: null }; }
  if (name === "date") { push(new Date().toLocaleString()); return { entries, effect: null, patch: null }; }
  if (name === "time") { push(new Date().toLocaleTimeString()); return { entries, effect: null, patch: null }; }
  if (name === "echo") { push(args.join(" ")); return { entries, effect: null, patch: null }; }

  if (name === "ver" || name === "version") {
    push(VERSION);
    return { entries, effect: null, patch: null };
  }

  if (name === "uname") {
    push(args.includes("-a") ? UNAME_ALL : HOST);
    return { entries, effect: null, patch: null };
  }

  if (name === "neofetch" || name === "fastfetch") {
    entries.push({ kind: "neofetch", art: NEOFETCH_ART, info: neofetchInfo(options.env) });
    return { entries, effect: null, patch: null };
  }

  if (name === "theme") {
    if (!argument) {
      push(`current theme: ${themeLabel(theme)}`);
      push("values: windows, mac, auto", "muted");
      return { entries, effect: null, patch: null };
    }
    if (["windows", "mac", "auto"].includes(flag)) {
      push(flag === "auto" ? "theme set to auto" : `theme set to ${themeLabel(flag)}`, "hint");
      return { entries, effect: { type: "theme", value: flag }, patch: null };
    }
    push("usage: theme [windows|mac|auto]", "muted");
    return { entries, effect: null, patch: null };
  }

  if (name === "mode") {
    if (flag === "visual") return { entries, effect: { type: "exit" }, patch: null };
    push("usage: mode visual", "muted");
    return { entries, effect: null, patch: null };
  }

  if (name === "exit") {
    return { entries, effect: { type: "exit" }, patch: null };
  }

  const bare = findSection(sections, name) || findProject(trimmed);
  if (bare && shut(bare.route)) return ask(shut(bare.route), { route: bare.route });
  if (bare) {
    push(`opening ${bare.route}…`, "hint");
    return { entries, effect: { type: "navigate", route: bare.route }, patch: null };
  }

  notFound(tokens[0]);
  suggest(tokens[0], [...commandNames(), ...sections.map((section) => section.id), ...PROFILE.projects.map((project) => project.id)]);
  return { entries, effect: null, patch: null };
}
