// Are the projects on the GitHub profile the same as on the site: the same names, in the same order, with links to the right places?
//   npm run github:check                  what is online now
//   npm run github:check -- <README.md>   a copy on this computer, before it goes online
import { readFileSync } from "node:fs";
import { DOC_GROUPS, PROJECT_ENTRIES } from "../src/data/works.mjs";

const PROFILE = "https://raw.githubusercontent.com/arubbinali/arubbinali/main/README.md", SITE = "https://doaor.com/works/", file = process.argv[2];
const plain = (text) => text.replaceAll("&amp;", "&"), readme = file ? readFileSync(file, "utf8") : await (await fetch(PROFILE)).text();
const linked = (label) => new Map([...readme.matchAll(new RegExp(`<a href="([^"]+)">(?:(?!</a>).)*?alt="${label}: ([^"]+)"`, "gs"))].map(([, href, title]) => [plain(title), plain(href)]));
const projects = linked("View project"), docs = linked("View docs"), wrong = [];

const here = PROJECT_ENTRIES.filter((one) => !one.id.endsWith("#bonus")), there = [...projects.keys()]; // the bonus projects have a line of their own there
if (there.join("\n") !== here.map((one) => one.title).join("\n")) wrong.push(`The projects differ.\n  Site:   ${here.map((one) => one.title).join(", ")}\n  GitHub: ${there.join(", ")}`);
for (const { id, title } of here) {
  if (projects.has(title) && projects.get(title) !== SITE + id) wrong.push(`${title}: its project button leads to ${projects.get(title)} and not to ${SITE + id}`);
  const doc = DOC_GROUPS.find((one) => one.project === `/works/${id}`), right = doc && `${SITE}docs.html#${doc.id}`;
  if (docs.has(title) && docs.get(title) !== right) wrong.push(`${title}: its docs button leads to ${docs.get(title)} and not to ${right}`);
}
if (wrong.length) { console.error(wrong.join("\n")); process.exitCode = 1; } else console.log(`The same ${here.length} projects in the same order on the site and on GitHub, and every button leads to the right place.`);
