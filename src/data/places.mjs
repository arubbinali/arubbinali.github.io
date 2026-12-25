// The pages of this site, as the directory of the main page shows them. Everything comes from
// the lists the pages themselves use: a new project, certificate or game is in there by itself,
// and a locked section keeps its lock for as long as it is locked.
import { PROFILE, SITE } from "../terminal/site.mjs";
import { isComingSoon } from "./comingSoon.mjs";
import { CERTIFICATIONS, PROJECT_ENTRIES, WORKS_PAGES } from "./works.mjs";

const worksPage = (key) => WORKS_PAGES.find((page) => page.key === key);
const shorten = (text) => text.replace(/^(.{40,}?)[.:]\s.*$/, "$1.");

// Pages that exist, but are not part of the menu yet. They are shown with a lock too.
const UNOPENED = [
  { id: "notes", name: "Notes" },
  { id: "trl", name: "TRL" },
];

// `games` is what /games/games.json holds.
export function placesOf(games = []) {
  const works = (key) => ({ id: key, name: worksPage(key).title, line: worksPage(key).summary, route: `/works/${worksPage(key).id}`, parent: "works" });
  const projects = PROJECT_ENTRIES.map((entry) => {
    const id = entry.id.split("#")[1];
    return { id, name: PROFILE.projects.find((project) => project.id === id)?.title || entry.title, short: entry.short, line: entry.summary, route: `/works/${entry.id}`, parent: "projects" };
  });
  const certificates = [...CERTIFICATIONS].reverse().map((item) => ({
    id: item.id, name: item.title.split(" – ")[0], short: item.short, line: shorten(item.body), route: `/works/certifications.html#${item.id}`, parent: "certifications",
  }));
  const closed = [...SITE.filter((part) => isComingSoon(part.id)).map((part) => ({ id: part.id, name: part.label })), ...UNOPENED];
  return [
    { id: "works", name: "My works", line: "Projects, docs, certifications, and learning sources.", route: "/works/" },
    works("projects"), ...projects, works("certifications"), ...certificates, works("docs"), works("learningsources"),
    { id: "games", name: "Games", line: "Little games that run in your browser.", route: "/games/" },
    ...games.filter((game) => game.ready).map((game) => ({ id: `game-${game.id}`, name: game.name, line: `${game.line}.`, route: `/games/${game.id}/`, parent: "games" })),
    { id: "about", name: "About", line: "A little context behind this space and its maker.", route: "/about" },
    { id: "stats", name: "Stats", line: "A live record of visits and page activity.", route: "/stats" },
    { id: "history", name: "History", line: "The commit history behind doaor.", route: "/history", parent: "stats" },
    ...closed.map((place) => ({ ...place, line: "This part of the site is not open yet.", soon: true })),
  ];
}
