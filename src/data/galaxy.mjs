// The pages of this site as the stars of the main page's galaxy. Everything comes from the
// lists the pages themselves use: a new project, certificate or game gets its star by
// itself, and a locked section stays grey, with a lock, for as long as it is locked.
import { PROFILE, SITE } from "../terminal/site.mjs";
import { isComingSoon } from "./comingSoon.mjs";
import { REPOS } from "./repos.mjs";
import { CERTIFICATIONS, DOC_GROUPS, PROJECT_ENTRIES, WORKS_PAGES } from "./works.mjs";

const TOOLS = PROFILE.skills.flatMap(([, names]) => names.split(", "));
const worksPage = (key) => WORKS_PAGES.find((page) => page.key === key);
const shorten = (text) => text.replace(/^(.{40,}?)[.:]\s.*$/, "$1.");

// How much is written about a project or certificate in the docs.
const docsOf = (route) => DOC_GROUPS.find((group) => group.project === route);
export const linesIn = (group) => group?.note.match(/([\d,]+) source lines/)?.[1];

// Pages that exist, but are not part of the menu yet. They are shown with a lock too.
const UNOPENED = [
  { id: "notes", name: "Notes" },
  { id: "trl", name: "TRL" },
];

// `games` is what /games/games.json holds. `arm` and `step` say where on the galaxy's arms
// a star sits: 0 is nearest to the middle. `facts` are what its card tells about it.
export function placesOf(games = []) {
  const section = (id, name, line, route, more) => ({ id, name, line, route, main: true, tools: [], facts: [], ...more });
  const works = (key, id = key) => ({ id, name: worksPage(key).title, line: worksPage(key).summary, route: `/works/${worksPage(key).id}`, tools: [], facts: [], parent: "works" });
  const locked = ({ id, name }) => ({ id, name, line: "This part of the site is not open yet.", soon: true, tools: [], facts: [] });

  const projects = PROJECT_ENTRIES.map((entry) => {
    const id = entry.id.split("#")[1], known = PROFILE.projects.find((project) => project.id === id), route = `/works/${entry.id}`;
    const tools = known ? known.stack.split(", ") : ["JavaScript"];
    return {
      id, name: known?.title || entry.title, short: entry.short, line: entry.summary, route, parent: "projects", kind: "Project", tools, source: REPOS[id]?.url,
      facts: [["Year", known?.year], ["Built with", tools.join(", ")], [known ? "Time spent" : "Made in", entry.time], ["Source", linesIn(docsOf(route)) && `${linesIn(docsOf(route))} lines`]].filter(([, fact]) => fact),
    };
  });
  const certificates = [...CERTIFICATIONS].reverse().map((item) => {
    const route = `/works/certifications.html#${item.id}`, lines = linesIn(docsOf(route));
    return {
      id: item.id, name: item.title.split(" – ")[0], short: item.short, line: shorten(item.body), route, parent: "certifications", kind: "Certificate", proof: item.href,
      tools: TOOLS.filter((tool) => new RegExp(`\\b${tool.replace(/\W/g, "\\$&")}\\b`).test(item.body)),
      facts: [["Issued by", item.issuer], ["Date", item.date], ["Notes", lines && `${lines} lines`]].filter(([, fact]) => fact),
    };
  });
  const playable = games.filter((game) => game.ready).map((game) => ({
    id: `game-${game.id}`, name: game.name, line: `${game.line}.`, route: `/games/${game.id}/`, parent: "games", kind: "Game", tools: [],
    facts: [["Runs in", "your browser"]], picture: game.cover && `/games/${game.cover}`, clip: game.clip && `/games/${game.clip}`,
  }));

  const arms = [
    [section("works", "My works", "Projects, docs, certifications, and learning sources.", "/works/"), works("projects"), ...projects],
    [section("games", "Games", "Little games that run in your browser.", "/games/"), ...playable, works("learningsources"), works("docs")],
    [{ ...works("certifications"), main: true }, ...certificates],
    [section("about", "About", "A little context behind this space and its maker.", "/about", { facts: PROFILE.skills }), section("stats", "Stats", "A live record of visits and page activity.", "/stats"),
      section("history", "History", "The commit history behind doaor.", "/history", { main: false, parent: "stats" })],
  ];
  const places = arms.flatMap((arm, a) => arm.map((place, step) => ({ ...place, arm: a, step })));
  const closed = [...SITE.filter((part) => isComingSoon(part.id)).map((part) => ({ id: part.id, name: part.label })), ...UNOPENED];
  closed.forEach((place, i) => places.push({ ...locked(place), arm: (i + 2) % 4, step: 12, far: true }));

  // Two stars are related if one holds the other, if one documents the other, if both were
  // made with, or are about, the same tool, or if they are sections of the menu.
  return places.map((place) => ({ ...place, links: places.filter((other) => other !== place && bond(place, other)).map((other) => other.id) }));
}

// What a star has to do with another one, in a word or two. Null if nothing.
export function bond(a, b) {
  const documented = (docs, other) => docs.id === "docs" && DOC_GROUPS.some((group) => group.project === other.route);
  if (b.parent === a.id) return b.kind || "Page";
  if (a.parent === b.id) return "Part of";
  if (documented(b, a)) return "Has its notes";
  if (documented(a, b)) return "Notes on it";
  const tool = a.kind && b.kind && a.tools.find((one) => b.tools.includes(one));
  if (tool) return `Also ${tool}`;
  return a.main && b.main ? "Section" : null;
}
