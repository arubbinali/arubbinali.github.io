// Runs after the React build. GitHub Pages only serves real files, so this
// writes one for every route: with its own title and description, the page's
// words as plain HTML (for AI assistants and search engines, which rarely run
// JavaScript) and the security policy. Also writes llms.txt, llms-full.txt and
// sitemap.xml.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { REPOS } from "../src/data/repos.mjs";
import { lockOf } from "../src/data/locks.mjs";
import { PROFILE } from "../src/terminal/site.mjs";
import { contentSecurityPolicy } from "./security.mjs";

const { renderPage } = createRequire(import.meta.url)("./render-pages.cjs");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const build = process.env.BUILD_PATH ? resolve(process.env.BUILD_PATH) : join(root, "build");
const SITE = "https://doaor.com";

const ROUTES = [
  ["index.html", "/", "doaor | Arub bin Ali", "The portfolio of Arub bin Ali, a Software Engineering student at Monash University Malaysia. Projects, docs, certifications and software."],
  ["works/index.html", "/works/", "My Works | doaor", "Projects, docs, certifications and learning sources by Arub bin Ali."],
  ["works/projects.html", "/works/projects.html", "Projects | doaor", "Software projects by Arub bin Ali: a MySQL query visualizer, Python apps, a school website revamp, Discord bot scripts and more."],
  ["works/docs.html", "/works/docs.html", "Docs | doaor", "Source code and technical documentation for Arub bin Ali's projects and certifications."],
  ["works/certifications.html", "/works/certifications.html", "Certifications | doaor", "IBM AI Developer, PCAP, PCEP and Linux Unhatched certifications held by Arub bin Ali."],
  ["works/learningsources.html", "/works/learningsources.html", "Learning Sources | doaor", "The languages, platforms and tools that shaped how Arub bin Ali builds."],
  ["works/about.html", "/works/about.html", "About the portfolio | doaor", "About this portfolio and how to get in touch with Arub bin Ali."],
  ["about.html", "/about", "About | doaor", "About doaor and Arub bin Ali."],
  ["stats.html", "/stats", "Stats | doaor", "A live record of visits and page activity on doaor."],
  ["history.html", "/history", "History | doaor", "The commit history behind doaor."],
  ["software.html", "/software", "Software | doaor", "Software by Arub bin Ali."],
  ["main.html", "/main", "Light | doaor", "Notes, reflection and reminders worth returning to."],
  ["light/index.html", "/light/", "Light | doaor", "A library of writing and reminders."],
  ["notes.html", "/notes", "Notes | doaor", "Notes from doaor."],
  ["trl.html", "/trl", "TRL | doaor", "A widget workspace: calculator, notes, time zones and more."],
];

const esc = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const link = (path, text) => `<a href="${path.startsWith("/") ? SITE + path : path}">${esc(text)}</a>`;
const list = (items) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;

const homeHtml = `<h1>${PROFILE.name}</h1><p>${PROFILE.headline}. ${PROFILE.bio.join(" ")}</p>
<h2>Projects</h2>${list(PROFILE.projects.map((item) => `${link(item.route, item.title)} (${item.year}): ${esc(item.stack)}`))}
<h2>Certifications</h2>${list(PROFILE.certifications.map((item) => `${link(item.href, item.title)}, ${item.date}`))}
<h2>Skills</h2>${list(PROFILE.skills.map(([label, value]) => `${label}: ${esc(value)}`))}
<h2>Contact</h2>${list(PROFILE.contact.map(([label, value, href]) => `${label}: ${href ? link(href, value) : value}`))}`;
const homeMarkdown = [
  `## ${PROFILE.name}`, `${PROFILE.headline}. ${PROFILE.bio.join(" ")}`,
  "### Projects", PROFILE.projects.map((item) => `- [${item.title}](${SITE}${item.route}) (${item.year}): ${item.stack}`).join("\n"),
  "### Certifications", PROFILE.certifications.map((item) => `- [${item.title}](${item.href}), ${item.date}`).join("\n"),
  "### Skills", PROFILE.skills.map(([label, value]) => `- ${label}: ${value}`).join("\n"),
  "### Contact", PROFILE.contact.map(([label, value, href]) => `- ${label}: ${href ? `[${value}](${href})` : value}`).join("\n"),
].join("\n\n");

const person = {
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  url: `${SITE}/`,
  mainEntity: {
    "@type": "Person",
    name: PROFILE.name,
    url: `${SITE}/`,
    description: PROFILE.headline,
    affiliation: { "@type": "CollegeOrUniversity", name: "Monash University Malaysia" },
    knowsAbout: PROFILE.skills.flatMap(([, value]) => value.split(", ")),
    hasCredential: PROFILE.certifications.map((item) => ({ "@type": "EducationalOccupationalCredential", name: item.title, url: item.href })),
    sameAs: PROFILE.contact.map(([, , href]) => href).filter((href) => href?.startsWith("http")),
  },
};

const HEAD = `<script>document.documentElement.classList.add("js")</script><style>.js .static-copy{display:none}.static-copy{background:#000;color:#e8eaee;font:400 1.05rem/1.7 Montserrat,Arial,sans-serif;margin:0 auto;max-width:760px;min-height:100vh;padding:48px 20px}.static-copy a{color:#7fb4ff}.static-copy nav a{margin-right:1rem}</style>`;
// What is behind the password is not advertised to search engines or assistants, and its words are not in here.
const open = ROUTES.filter(([, path]) => !lockOf(path));
const siteNav = `<nav>${open.map(([, path, title]) => link(path, path === "/" ? "Home" : title.split(" | ")[0])).join(" ")}</nav>`;

const template = await readFile(join(build, "index.html"), "utf8");
if (!template.includes('<div id="root"></div>')) throw new Error("build/index.html has changed shape, or this script already ran. Run npm run build again.");
const full = [];

for (const [file, path, title, about] of ROUTES) {
  const locked = lockOf(path), description = locked ? "This page opens with a password." : about;
  const rendered = path === "/" ? { html: homeHtml, markdown: homeMarkdown } : locked ? null : renderPage(path);
  const body = rendered?.html || `<h1>${esc(title.split(" | ")[0])}</h1><p>${esc(description)}</p>`;
  if (!locked) full.push(`# ${title}\n\nURL: ${SITE}${path}\n\n${rendered?.markdown || description}`);

  let html = template
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, (_, a, b) => a + esc(description) + b)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, (_, a, b) => a + esc(title) + b)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, (_, a, b) => a + esc(description) + b)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, (_, a, b) => `${a}${SITE}${path}${b}`)
    .replace(/<noscript>[\s\S]*?<\/noscript>/, "")
    .replace('<div id="root"></div>', () => `<div id="root"><div class="static-copy">${siteNav}${body}</div></div>`)
    .replace("</head>", () => `${HEAD}<link rel="canonical" href="${SITE}${path}"/>${locked ? '<meta name="robots" content="noindex"/>' : ""}${path === "/" ? `<script type="application/ld+json">${JSON.stringify(person).replace(/</g, "\\u003c")}</script>` : ""}</head>`);
  const policy = `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(html)}"/><meta name="referrer" content="strict-origin-when-cross-origin"/>`;
  html = html.replace(/<head>/, () => `<head><meta charset="utf-8"/>${policy}`);

  const target = join(build, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, html);
}

// Not a part of the app: it comes from the game's own folder, already finished.
open.push(["simulator/index.html", "/simulator/", "Simulator | doaor", "Raptor, a flight simulator in the browser: an F-22 over a chain of islands, alone or online."]);

const summary = open.map(([, path, title, description]) => `- [${path === "/" ? "Home" : title.split(" | ")[0]}](${SITE}${path}): ${description}`).join("\n");
await writeFile(join(build, "llms.txt"), `# doaor: ${PROFILE.name}\n\n> ${PROFILE.headline}. ${PROFILE.bio.join(" ")}\n\nThe text of every page in one file: ${SITE}/llms-full.txt\n\n## Pages\n\n${summary}\n\n## Elsewhere\n\n${PROFILE.contact.filter(([, , href]) => href).map(([label, value, href]) => `- [${label}](${href}): ${value}`).join("\n")}\n${Object.values(REPOS).map(({ title, url }) => `- [Source code: ${title}](${url})`).join("\n")}\n`);
await writeFile(join(build, "llms-full.txt"), `${full.join("\n\n---\n\n")}\n`);
await writeFile(join(build, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${open.map(([, path]) => `  <url><loc>${SITE}${path}</loc></url>`).join("\n")}\n</urlset>\n`);
console.log(`Wrote ${ROUTES.length} route pages, llms.txt, llms-full.txt and sitemap.xml.`);
process.exit(0);
