// The pages of this site, as the directory of the main page shows them. Everything comes from
// the lists the pages themselves use: a new project, or certificate is in there by itself,
// and what needs the password has a lock.
import { LOCKED, lockName, lockRoute } from "./locks.mjs";
import { CERTIFICATIONS, PROJECT_ENTRIES, WORKS_PAGES } from "./works.mjs";

const worksPage = (key) => WORKS_PAGES.find((page) => page.key === key);
const shorten = (text) => text.replace(/^(.{40,}?)[.:]\s.*$/, "$1.");

// What is behind the locks.
const BEHIND = {
  light: "Notes, reflection, and reminders worth returning to.",
  software: "A desktop workspace designed around returning.",
  notes: "Notes, with verses in the language you choose.",
  trl: "A workspace of widgets: calculator, notes, history, and timezones.",
};
export const lockedPlaces = () => LOCKED.map((id) => ({ id, name: lockName(id), line: BEHIND[id], route: lockRoute(id), locked: true }));

export function placesOf() {
  const works = (key) => ({ id: key, name: worksPage(key).title, line: worksPage(key).summary, route: `/works/${worksPage(key).id}`, parent: "works" });
  // A project, and in it its versions, if there is more than one.
  const projects = PROJECT_ENTRIES.flatMap((entry) => {
    const id = entry.id.split("#")[1];
    return [
      { id, name: entry.title, short: entry.short, line: entry.summary, route: `/works/${entry.id}`, parent: "projects" },
      ...(entry.versions || []).map((one) => ({ id: `${id}-${one.id}`, version: one.id, name: one.name, brief: one.short, line: one.summary, route: `/works/${entry.id}-${one.id}`, parent: id })),
    ];
  });
  const certificates = [...CERTIFICATIONS].reverse().flatMap((item) => [{
    id: item.id, name: item.title.split(" – ")[0], short: item.short, line: shorten(item.body), route: `/works/certifications.html#${item.id}`, parent: "certifications",
  }, ...(item.courses || []).map((one) => ({
    id: `${item.id}-${one.slug}`, course: one.slug, name: one.title, short: one.short, line: `A course of the ${item.title}, ${one.date}.`, route: `/works/certifications.html#${item.id}-${one.slug}`, parent: item.id,
  }))]);
  return [
    { id: "works", name: "My works", line: "Projects, docs, certifications, and learning sources.", route: "/works/" },
    works("projects"), ...projects, works("certifications"), ...certificates, works("docs"), works("learningsources"),
    { id: "simulator", name: "Simulator", line: "Fly an F-22 in your browser.", route: "/simulator/" },
    { id: "raptor", name: "Raptor", line: "Over a chain of islands, alone or online.", route: "/simulator/fly/", parent: "simulator" },
    { id: "about", name: "About", line: "A little context behind this space and its maker.", route: "/about" },
    { id: "stats", name: "Stats", line: "A live record of visits and page activity.", route: "/stats" },
    { id: "history", name: "History", line: "The commit history behind doaor.", route: "/history", parent: "stats" },
    ...lockedPlaces(),
  ];
}
