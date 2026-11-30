// Pure terminal engine: no React, no DOM. The component renders what this
// returns, and scripts/terminal-check.mjs runs every command in both themes.
import { SITE } from "./site.mjs";

export { SITE };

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
  { name: "help", aliases: [], usage: "help [command]", example: "help tree", description: "show every command, or the usage for one" },
  { name: "ls", aliases: ["dir"], usage: "ls | dir", example: "ls", description: "list the sections, or the pages inside one" },
  { name: "cd", aliases: [], usage: "cd <section> | cd .. | cd ~", example: "cd light", description: "enter a section; .. and ~ return home" },
  { name: "pwd", aliases: [], usage: "pwd", example: "pwd", description: "print the current directory" },
  { name: "open", aliases: ["start"], usage: "open <page> | start <page>", example: "open stats", description: "open a section or one of its pages" },
  { name: "cat", aliases: ["type"], usage: "cat <section> | type <section>", example: "cat works", description: "print a section's one-line description" },
  { name: "tree", aliases: [], usage: "tree", example: "tree", description: "print the site map of real routes" },
  { name: "history", aliases: [], usage: "history", example: "history", description: "list the commands typed in this tab" },
  { name: "clear", aliases: ["cls"], usage: "clear | cls", example: "clear", description: "clear the screen (Ctrl+L)" },
  { name: "whoami", aliases: [], usage: "whoami", example: "whoami", description: "print the current user" },
  { name: "hostname", aliases: [], usage: "hostname", example: "hostname", description: "print the host name" },
  { name: "date", aliases: [], usage: "date", example: "date", description: "print the current date and time" },
  { name: "time", aliases: [], usage: "time", example: "time", description: "print the current time" },
  { name: "echo", aliases: [], usage: "echo <text>", example: "echo hello", description: "print the text back" },
  { name: "ver", aliases: ["version"], usage: "ver | version", example: "ver", description: "print the doaor version" },
  { name: "uname", aliases: [], usage: "uname [-a]", example: "uname -a", description: "print the system string" },
  { name: "neofetch", aliases: ["fastfetch"], usage: "neofetch | fastfetch", example: "neofetch", description: "show the doaor system card" },
  { name: "theme", aliases: [], usage: "theme [windows|mac|auto]", example: "theme mac", description: "switch the window theme" },
  { name: "mode", aliases: [], usage: "mode visual", example: "mode visual", description: "return to Visual mode" },
  { name: "exit", aliases: [], usage: "exit", example: "exit", description: "close the window, back to Visual mode" },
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

export function helpFor(name) {
  const command = findCommand(name);
  if (!command) return null;
  return [`usage:   ${command.usage}`, `example: ${command.example}`, command.description];
}

export function treeLines(sections = SITE) {
  const lines = ["doaor"];
  sections.forEach((section, sectionIndex) => {
    const last = sectionIndex === sections.length - 1;
    lines.push(`${`${last ? "└── " : "├── "}${section.id}/`.padEnd(30)}${section.route}`);
    section.pages.forEach((page, pageIndex) => {
      const branch = `${last ? "    " : "│   "}${pageIndex === section.pages.length - 1 ? "└── " : "├── "}`;
      lines.push(`${`${branch}${page.title}`.padEnd(30)}${page.route}`);
    });
  });
  return lines;
}

export function completionPool(sections = SITE, path = null) {
  const section = sections.find((item) => item.id === path);
  const pages = section ? section.pages.map((page) => page.id) : [];
  return [...commandNames(), ...sections.map((item) => item.id), ...pages];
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

function windowsListing(sections, path) {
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
    ...items.map((item) => `${day}  ${clock}    <DIR>          ${item.id}`),
    "",
    `               ${items.length} Dir(s)   0 bytes free`,
  ];
  return rows.map((text) => ({ text, tone: "out" }));
}

function macListing(sections, path) {
  const section = sections.find((item) => item.id === path);
  const items = section ? section.pages : sections;
  if (!items.length) return [];
  return [{ text: items.map((item) => item.id).join("   "), tone: "dir" }];
}

// Returns { entries, patch, effect }. The caller owns tabs, theme and routing.
export function runCommand(state, raw, options = {}) {
  const theme = state.theme === "mac" ? "mac" : "windows";
  const sections = state.sections && state.sections.length ? state.sections : SITE;
  const path = state.path || null;
  const entries = [];
  const push = (text, tone = "out") => entries.push({ text, tone });

  const notFound = (name) => push(theme === "mac"
    ? `zsh: command not found: ${name}`
    : `'${name}' is not recognized as an internal or external command, operable program or batch file.`, "error");
  const missing = (name, kind) => push(theme === "mac"
    ? `${kind}: ${name}: No such file or directory`
    : "The system cannot find the file specified.", "error");

  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return { entries, effect: null, patch: null };

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const name = tokens[0].toLowerCase();
  const args = tokens.slice(1);
  const argument = args[0] || "";
  const flag = argument.toLowerCase();

  if (name === "help") {
    if (!argument) {
      helpTable().forEach((line) => push(line));
      return { entries, effect: null, patch: null };
    }
    const lines = helpFor(argument);
    if (lines) lines.forEach((line) => push(line));
    else notFound(argument);
    return { entries, effect: null, patch: null };
  }

  if (name === "ls" || name === "dir") {
    const listing = theme === "mac" ? macListing(sections, path) : windowsListing(sections, path);
    listing.forEach((item) => entries.push(item));
    return { entries, effect: null, patch: null };
  }

  if (name === "cd") {
    if (!argument || argument === "~" || argument === "/" || argument === "\\" || argument === "..") {
      return { entries, effect: null, patch: { path: null } };
    }
    if (argument === ".") return { entries, effect: null, patch: null };
    const section = findSection(sections, argument);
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
    const target = nearby || (!here ? section : null) || page || section;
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
    treeLines(sections).forEach((line) => push(line));
    return { entries, effect: null, patch: null };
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

  const bare = findSection(sections, name);
  if (bare) {
    push(`opening ${bare.route}…`, "hint");
    return { entries, effect: { type: "navigate", route: bare.route }, patch: null };
  }

  notFound(tokens[0]);
  return { entries, effect: null, patch: null };
}
