import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOC_GROUPS } from "../src/data/works.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = await readFile(resolve(root, "old", "Docs.html"), "utf8");

const decodeEntities = (value) => value
  .replace(/&#(\d+);/g, (_, number) => String.fromCodePoint(Number(number)))
  .replace(/&#x([0-9a-f]+);/gi, (_, number) => String.fromCodePoint(parseInt(number, 16)))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
const decodeText = (value) => decodeEntities(value.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""));

const snippets = [];
const pattern = /<pre[^>]*>\s*<code([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi;
let match;
while ((match = pattern.exec(source))) {
  // Preserve comparison operators such as <= instead of mistaking them for tags.
  const code = decodeEntities(match[2]).trim();
  if (!code) continue;
  const before = source.slice(0, match.index);
  const titleWindow = before.slice(Math.max(0, before.length - 2200));
  const titles = [...titleWindow.matchAll(/<(?:h2|h5)[^>]*(?:class=["'][^"']*(?:project-heading|code-snippet-title)[^"']*["'])?[^>]*>([\s\S]*?)<\/(?:h2|h5)>/gi)];
  const title = decodeText(titles.at(-1)?.[1] || `Code excerpt ${snippets.length + 1}`).replace(/\s+/g, " ").trim().replace(/^syles\.css$/, "styles.css");
  const ids = [...before.matchAll(/<div[^>]+id=["']([^"']+-docs)["']/gi)];
  const language = match[1].match(/language-([\w-]+)/i)?.[1] || "text";
  snippets.push({ id: `code-${snippets.length + 1}`, title, section: (ids.at(-1)?.[1] || "documentation").replace(/-/g, " "), language, code });
}

// The old page shows only the first lines of the school website. Here is all of it, from the site itself.
for (const snippet of snippets.filter((one) => one.section === "school docs")) snippet.code = (await readFile(resolve(root, "old", "for site", "move", snippet.title), "utf8")).replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trimEnd();

// The scripts of the Discord project lie in files of their own.
const scripts = resolve(root, "src", "works", "source", "dank-memer");
for (const title of ["dank_app.py", "dank_bot.py", "dashboard.html", "lottery_sim_webapp.py", "fight_sim_webapp.py"]) {
  const code = (await readFile(resolve(scripts, title), "utf8")).replace(/\r\n/g, "\n").trimEnd();
  snippets.push({ id: `code-${snippets.length + 1}`, title, section: "discord docs", language: title.endsWith(".py") ? "python" : "html", code });
}

const outputPath = resolve(root, "src", "generated", "worksData.js");
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `// Generated from old/Docs.html and src/works/source. Do not edit by hand.\n/* eslint-disable no-template-curly-in-string */\nexport const WORKS_CODE_SNIPPETS = ${JSON.stringify(snippets, null, 2)};\n`, "utf8");

// The apps of December 2026 run on this site just as they are, from public/demos. The docs show those
// very files, and fetch one when somebody opens it. Here is only what there is, and how long it is.
// They lie in a folder whose name changes with every version of them.
const [mark] = await readdir(resolve(root, "public", "demos", "files")), demos = resolve(root, "public", "demos", "files", mark), apps = {};
const text = async (path) => (await readFile(path, "utf8")).replace(/\r\n/g, "\n").trimEnd().split("\n").length;
for (const { app, title, note } of DOC_GROUPS.filter((group) => group.app)) {
  const files = async (folder, ends) => (await readdir(resolve(demos, app, folder), { recursive: true })).map((name) => name.replaceAll("\\", "/")).filter((name) => name.endsWith(ends)).sort();
  const python = (await files("python", ".py")).sort((a, b) => a.split("/").length - b.split("/").length);
  const page = [...(await files(".", ".js")), ...(await files(".", ".css"))].filter((name) => !name.startsWith("python/"));
  apps[app] = [
    ...await Promise.all(python.map(async (name) => ({ title: name, language: "python", lines: await text(resolve(demos, app, "python", name)), url: `/demos/files/${mark}/${app}/python/${name}` }))),
    ...await Promise.all(page.map(async (name) => ({ title: `ui/${name}`, language: name.endsWith(".css") ? "css" : "javascript", lines: await text(resolve(demos, app, name)), url: `/demos/files/${mark}/${app}/${name}` }))),
  ];
  const lines = apps[app].reduce((sum, file) => sum + file.lines, 0), right = `${apps[app].length} files · ${lines.toLocaleString("en")} source lines`;
  if (note !== right) throw new Error(`src/data/works.mjs says "${note}" about the docs of ${title}, but it should be "${right}".`);
}
await writeFile(resolve(root, "src", "generated", "appFiles.js"), `// Generated from public/demos. Do not edit by hand.\nexport const APP_FILES = ${JSON.stringify(apps, null, 2)};\n`, "utf8");
console.log(`Generated ${snippets.length} portfolio code snippets, and the list of ${Object.values(apps).flat().length} files of the apps.`);
