// Takes the window out of dank_app.py, and the dashboard beside it, for the project page: the same
// two pages as in the app, with public/demos/dank/pretend.js in place of the bot. Run it again
// after one of the two has changed: node scripts/make-dank-demo.mjs
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), from = resolve(root, "src/works/source/dank-memer"), to = resolve(root, "public/demos/dank");
const swap = (text, pairs) => pairs.reduce((all, [old, now]) => { if (!all.includes(old)) throw new Error(`Not there any more: ${old.slice(0, 70)}`); return all.replace(old, () => now); }, text);
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,100..900;1,100..900&display=swap">'; // as on the site itself
const HEAD = `<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex">\n${FONT}`;

const app = /\nHTML = r"""\n([\s\S]*?)"""/.exec((await readFile(resolve(from, "dank_app.py"), "utf8")).replace(/\r\n/g, "\n"))[1];
await writeFile(resolve(to, "index.html"), swap(app, [
  ['<meta charset="utf-8">', `<meta charset="utf-8">\n<title>Dank Memer Dashboard</title>\n${HEAD}\n<script src="pretend.js"></script>`],
  // The hidden terminal should take no room from the dashboard, nor its button lie over the terminal.
  ["</style>", "  body:not(.mode-terminal) #term-wrap { position: fixed; inset: 0; }\n  body.mode-terminal #btn-to-terminal { display: none; }\n</style>"],
  ['<script>document.body.classList.add("mode-terminal");</script>', ""], // the app begins in the terminal, this one on the dashboard
  ['src="DASH_URL_PLACEHOLDER"', 'src="dashboard.html" title="Dashboard"'],
  ['href="DASH_URL_PLACEHOLDER" target="_blank">DASH_URL_PLACEHOLDER', 'href="dashboard.html" target="_blank">http://127.0.0.1:8765'],
]));

const board = (await readFile(resolve(from, "dashboard.html"), "utf8")).replace(/\r\n/g, "\n");
await writeFile(resolve(to, "dashboard.html"), swap(board, [
  [/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">[\s\S]*?rel="stylesheet">/.exec(board)[0], `<meta name="robots" content="noindex">\n${FONT}\n<script>if (parent === window) location.replace("./"); // it needs the window around it</script>`],
  ['const res = await fetch("/stats");\n    render(await res.json());', "render(parent.pretend.stats());"],
]));
console.log("Wrote the window and its dashboard.");
