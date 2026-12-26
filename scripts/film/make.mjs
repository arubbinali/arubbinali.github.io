// Draws the films about the projects.
//   node scripts/film/make.mjs mysql               the whole film, into public/demos (about ten minutes)
//   node scripts/film/make.mjs mysql 1.5 7 12.3    only the pictures at these seconds, into a folder that it names
// It needs a good graphics card, Chrome and Puppeteer (npm i --no-save puppeteer).
import http from "node:http";
import { createReadStream, existsSync, mkdtempSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

// One drawing, three files. AV1 in 1440p is for whoever can play it without effort, H.264 in 1080p for everyone else, and the small one for slow lines (src/demos/films.js).
// calm and dust: how much a picture may lose while nothing much happens, and while dust is everywhere. The film says which it is.
// lean: the H.264 encoder leaves small mistakes in the colour alone, always to the same side. So the colours lean the other way, and end up neutral.
const FILES = [
  { end: "-1440.mp4", wide: 2560, codec: "av01.0.13M.10", bits: 10, calm: 100, dust: 194, lean: [0, 0] },
  { end: ".mp4", wide: 1920, codec: "avc1.64002a", bits: 8, calm: 25, dust: 40, lean: [-2, -2] },
  { end: "-720.mp4", wide: 1280, codec: "avc1.640020", bits: 8, calm: 29, dust: 42, lean: [-2, -2] },
];

const here = dirname(fileURLToPath(import.meta.url)), repo = resolve(here, "../.."), [, , name, ...times] = process.argv;
if (!name || !existsSync(join(here, name, "film.js"))) { console.error("Which film? For example: node scripts/film/make.mjs mysql"); process.exit(1); }
const room = times.length ? mkdtempSync(join(tmpdir(), `film-${name}-`)) : join(repo, "public/demos");
const page = `<!doctype html><title>${name}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700&display=block"><style>body{background:#000;margin:0}canvas{display:block;width:100vw}</style><canvas></canvas><script type="module" src="/scripts/film/${name}/film.js"></script>`;
const kinds = { ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".avif": "image/avif" };

const server = http.createServer((ask, answer) => {
  const path = decodeURIComponent(new URL(ask.url, "http://film").pathname);
  if (ask.method === "POST") { // what the page has made
    const parts = []; ask.on("data", (part) => parts.push(part)); ask.on("end", () => { writeFileSync(join(room, path.replace(/[^\w.-]/g, "")), Buffer.concat(parts)); answer.end(); }); return;
  }
  if (path === "/") { answer.setHeader("content-type", "text/html"); answer.end(page); return; }
  const file = resolve(repo, `.${path}`);
  if (!file.startsWith(repo + sep) || !existsSync(file) || statSync(file).isDirectory()) { answer.statusCode = 404; answer.end(); return; }
  answer.setHeader("content-type", kinds[extname(file)] || "application/octet-stream"); createReadStream(file).pipe(answer);
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const browser = await puppeteer.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"], defaultViewport: { width: 1280, height: 720 } });
try {
  const tab = await browser.newPage(); let failed = null;
  tab.on("pageerror", (error) => { failed = error; }); tab.on("console", (message) => { if (message.type() === "log") console.log(message.text()); });
  await tab.goto(`http://127.0.0.1:${server.address().port}/`); await tab.waitForFunction("window.film", { timeout: 120000 }).catch((error) => { throw failed || error; });
  if (times.length) {
    for (const time of times) await tab.evaluate(async (t) => { const { picture, canvas } = window.film; picture(Number(t)); await fetch(`/${t}.png`, { method: "POST", body: await new Promise((done) => canvas.toBlob(done)) }); }, time);
  } else {
    // The page works on its own and is only asked now and then, because one long question would be cut off after a few minutes.
    await tab.evaluate((name, files) => { import("/scripts/film/pack.js").then(({ shoot }) => shoot(window.film, name, files)).then(() => { window.said = "done"; }, (error) => { window.said = String(error.stack || error); }); }, name, FILES);
    let said = null; while (!said) { await new Promise((later) => setTimeout(later, 1500)); said = await tab.evaluate(() => window.said); }
    if (said !== "done") throw new Error(said);
  }
  console.log(`In ${room}`);
} finally { await browser.close(); server.close(); }
