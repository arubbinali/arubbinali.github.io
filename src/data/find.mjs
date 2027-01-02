// Everything there is to find on this site: its name, where it is, and what it says. The search in
// the header and the terminal both look through this list.
import { CERTIFICATIONS, DOC_GROUPS, LEARNING_GROUPS, PROJECT_ENTRIES, WORKS_PAGES } from "./works.mjs";
import { lockedPlaces } from "./places.mjs";

// Whoever looks for a project finds the newest version first, and then the ones before it.
const older = (versions = []) => versions.slice(1);

export const PLACES = [
  ...WORKS_PAGES.map((page) => ({ href: `/works/${page.id}`, name: page.title, where: "My works", text: page.summary })),
  ...PROJECT_ENTRIES.map((entry) => ({ href: `/works/${entry.id}`, name: entry.title, where: "My works / Projects", text: entry.summary, also: entry.versions?.[0].name })),
  ...PROJECT_ENTRIES.flatMap((entry) => older(entry.versions).map((one) => ({ href: `/works/${entry.id}-${one.id}`, name: `${entry.title}, ${one.name}`, where: "My works / Projects", text: `${one.summary} ${one.stack}` }))),
  ...CERTIFICATIONS.map((one) => ({ href: `/works/certifications.html#${one.id}`, name: one.title, where: "My works / Certifications", text: `${one.issuer} ${one.body}` })),
  ...CERTIFICATIONS.flatMap((one) => (one.courses || []).map((course) => ({ href: `/works/certifications.html#${one.id}-${course.slug}`, name: course.title, where: `My works / Certifications / ${one.short}`, text: `${one.issuer} course certificate` }))),
  ...DOC_GROUPS.map((group) => ({ href: `/works/docs.html#${group.id}`, name: /^certification/i.test(group.eyebrow) ? `${group.title} notes` : group.title, where: "My works / Docs", text: group.note, also: group.versions?.[0].name })),
  ...DOC_GROUPS.flatMap((group) => older(group.versions).map((one) => ({ href: `/works/docs.html#${group.id}-${one.id}`, name: `${group.title}, ${one.name}`, where: "My works / Docs", text: one.note }))),
  ...LEARNING_GROUPS.flatMap((group) => group.items.map(([name]) => ({ href: "/works/learningsources.html", name, where: `My works / Learning Sources / ${group.title}`, text: "" }))),
  { href: "/about", name: "About this space", where: "This site", text: "Who made it, Discord, GitHub, LinkedIn" },
  { href: "/stats", name: "Stats", where: "This site", text: "Views and visits" },
  { href: "/history", name: "Commit history", where: "This site", text: "Every published change on GitHub" },
  { href: "/simulator/", name: "Simulator", where: "This site", text: "Fly an F-22 in your browser", also: "game games flight plane jet" },
  { href: "/simulator/fly/", name: "Raptor", where: "Simulator", text: "The flight simulator itself, alone or online", also: "game games f-22 fly play" },
  ...lockedPlaces().map(({ route, name, line }) => ({ href: route, name, where: "This site", text: line, locked: true })),
];

// What a search offers before anybody has typed something.
export const FIRST = ["/works/projects.html", "/works/docs.html", "/works/certifications.html", "/works/learningsources.html", "/simulator/", "/about", "/stats", "/history"]
  .map((href) => PLACES.find((place) => place.href === href)).filter(Boolean);

// The name itself first, then names that begin with it, then all others, and last what has every one of the words somewhere.
export function findPlaces(words, places = PLACES) {
  const wanted = String(words || "").trim().toLowerCase();
  if (!wanted) return [];
  const each = wanted.split(/[\s,]+/).filter(Boolean);
  const rank = ({ name, where, text, also = "" }) => {
    const at = name.toLowerCase().indexOf(wanted);
    if (at === 0) return name.length === wanted.length ? 0 : 1;
    if (at > 0) return /\W/.test(name[at - 1]) ? 2 : 3;
    if (`${where} ${text}`.toLowerCase().includes(wanted)) return 4;
    const all = `${name} ${where} ${text} ${also}`.toLowerCase();
    return each.every((word) => all.includes(word)) ? 5 : 9;
  };
  return places.map((place) => [rank(place), place]).filter(([at]) => at < 9).sort((a, b) => a[0] - b[0]).map(([, place]) => place);
}
