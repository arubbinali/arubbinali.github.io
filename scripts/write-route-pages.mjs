// GitHub Pages only knows about real files, so every client-side route used to
// come back as a 404 and bounce through 404.html. This writes a copy of the
// built index.html at each known route (with its own title and description),
// so those pages are served with a 200 and show proper link previews.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lockedSection } from "../src/data/comingSoon.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const build = join(root, "build");
const SITE = "https://doaor.com";

const ROUTES = [
  ["works/index.html", "/works/", "My Works | doaor", "Projects, docs, certifications and learning sources by Arub bin Ali."],
  ["works/projects.html", "/works/projects.html", "Projects | doaor", "Software projects by Arub bin Ali: Python GUI apps, a MySQL query visualizer, a school website revamp and more."],
  ["works/docs.html", "/works/docs.html", "Docs | doaor", "Source code and technical documentation for Arub bin Ali's projects and certifications."],
  ["works/certifications.html", "/works/certifications.html", "Certifications | doaor", "IBM AI Developer, PCAP, PCEP and Linux Unhatched certifications held by Arub bin Ali."],
  ["works/learningsources.html", "/works/learningsources.html", "Learning Sources | doaor", "The languages, platforms and tools that shaped how Arub bin Ali builds."],
  ["works/about.html", "/works/about.html", "About the portfolio | doaor", "About this portfolio and how to get in touch with Arub bin Ali."],
  ["about.html", "/about", "About | doaor", "About doaor and Arub bin Ali."],
  ["software.html", "/software", "Software | doaor", "Software by Arub bin Ali."],
  ["stats.html", "/stats", "Stats | doaor", "A live record of visits and page activity on doaor."],
  ["main.html", "/main", "Light | doaor", "Notes, reflection and reminders worth returning to."],
  ["history.html", "/history", "History | doaor", "The commit history behind doaor."],
  ["light/index.html", "/light/", "Light | doaor", "A library of writing and reminders."],
  ["notes.html", "/notes", "Notes | doaor", "Notes from doaor."],
  ["trl.html", "/trl", "TRL | doaor", "A widget workspace: calculator, notes, time zones and more."],
];

const esc = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const template = await readFile(join(build, "index.html"), "utf8");

for (const [file, path, openTitle, openDescription] of ROUTES) {
  const locked = lockedSection(path);
  const title = locked ? `${locked[0].toUpperCase()}${locked.slice(1)} is coming soon | doaor` : openTitle;
  const description = locked ? "This part of doaor isn't open yet." : openDescription;
  const html = template
    .replace("</head>", locked ? '<meta name="robots" content="noindex" /></head>' : "</head>")
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(description)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(description)}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${SITE}${path}$2`);
  const target = join(build, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, html);
}
console.log(`Route pages written for ${ROUTES.length} routes.`);
