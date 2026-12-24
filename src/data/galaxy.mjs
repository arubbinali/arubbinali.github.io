// The pages of this site as the stars of the main page's galaxy. Everything comes from the
// lists the pages themselves use: a new project, certificate or game gets its star by
// itself, and a locked section stays dim for as long as it is locked.
import { PROFILE, SITE } from "../terminal/site.mjs";
import { isComingSoon } from "./comingSoon.mjs";
import { REPOS } from "./repos.mjs";
import { CERTIFICATIONS, DOC_GROUPS, PROJECT_ENTRIES, WORKS_PAGES } from "./works.mjs";

const TOOLS = PROFILE.skills.flatMap(([, names]) => names.split(", "));
const worksPage = (key) => WORKS_PAGES.find((page) => page.key === key);
const shorten = (text) => text.replace(/^(.{40,}?)[.:]\s.*$/, "$1.");

// `games` is what /games/games.json holds. `arm` and `step` say where on the galaxy's arms
// a star sits: 0 is nearest to the middle.
export function placesOf(games = []) {
  const section = (id, name, line, route, more) => ({ id, name, line, route, main: true, tools: [], ...more });
  const works = (key, id = key) => ({ id, name: worksPage(key).title, line: worksPage(key).summary, route: `/works/${worksPage(key).id}`, tools: [], parent: "works" });
  const locked = (id) => SITE.filter((part) => part.id === id && isComingSoon(id)).map((part) => ({ id, name: part.label, line: "Coming soon.", soon: true, tools: [] }));

  const projects = PROJECT_ENTRIES.map((entry) => {
    const id = entry.id.split("#")[1], known = PROFILE.projects.find((project) => project.id === id);
    return {
      id, name: known?.title || entry.title, line: entry.summary, route: `/works/${entry.id}`, parent: "projects", kind: "Project",
      when: known?.year, tools: known ? known.stack.split(", ") : ["JavaScript"], source: REPOS[id]?.url,
    };
  });
  const certificates = [...CERTIFICATIONS].reverse().map((item) => ({
    id: item.id, name: item.title.split(" – ")[0], line: shorten(item.body), route: `/works/certifications.html#${item.id}`, parent: "certifications",
    kind: "Certificate", when: item.date, tools: TOOLS.filter((tool) => new RegExp(`\\b${tool.replace(/\W/g, "\\$&")}\\b`).test(item.body)),
  }));
  const playable = games.filter((game) => game.ready).map((game) => ({
    id: `game-${game.id}`, name: game.name, line: `${game.line}.`, route: `/games/${game.id}/`, parent: "games", kind: "Game", tools: [],
  }));

  const arms = [
    [section("works", "My works", "Projects, docs, certifications, and learning sources.", "/works/"), works("projects"), ...projects],
    [section("games", "Games", "Little games that run in your browser.", "/games/"), ...playable, works("learningsources"), works("docs")],
    [{ ...works("certifications"), main: true }, ...certificates],
    [section("about", "About", "A little context behind this space and its maker.", "/about"), section("stats", "Stats", "A live record of visits and page activity.", "/stats"),
      section("history", "History", "The commit history behind doaor.", "/history", { main: false, parent: "stats" })],
  ];
  const places = arms.flatMap((arm, a) => arm.map((place, step) => ({ ...place, arm: a, step })));
  [...locked("light"), ...locked("software")].forEach((place, i) => places.push({ ...place, arm: 2 + i, step: 12, far: true }));

  // Two stars are related if one holds the other, if one documents the other, if both were
  // made with, or are about, the same tool, or if they are sections of the menu.
  const documented = DOC_GROUPS.map((group) => group.project);
  const related = (a, b) => a.parent === b.id || b.parent === a.id || (a.main && b.main)
    || (a.id === "docs" && documented.includes(b.route)) || (b.id === "docs" && documented.includes(a.route))
    || (a.kind && b.kind && a.tools.some((tool) => b.tools.includes(tool)));
  return places.map((place) => ({ ...place, links: places.filter((other) => other !== place && related(place, other)).map((other) => other.id) }));
}
