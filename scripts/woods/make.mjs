// Draws the woods into <out>: node scripts/woods/make.mjs <twigs.png> <out> [view] [layers] [passes] [size]
import { createReadStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import http from "node:http";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const here = dirname(fileURLToPath(import.meta.url)), [, , twigs, out, view = "wide", which = "0,1,2,3,4,5", passes = "64", size = "1"] = process.argv;
mkdirSync(out, { recursive: true });
const server = http.createServer((ask, reply) => {
  if (ask.method === "PUT") { const parts = []; ask.on("data", (part) => parts.push(part)); ask.on("end", () => { writeFileSync(join(out, ask.url.slice(1)), Buffer.concat(parts)); reply.end(); }); return; }
  const file = ask.url === "/twigs.png" ? twigs : join(here, ask.url);
  if (ask.url === "/") { reply.writeHead(200, { "content-type": "text/html" }).end("<!doctype html>"); return; }
  if (!existsSync(file)) { reply.writeHead(404).end(); return; }
  reply.writeHead(200, { "content-type": extname(file) === ".js" ? "text/javascript" : "image/png" }); createReadStream(file).pipe(reply);
}).listen(0);
const browser = await puppeteer.launch({ channel: "chrome", args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--disable-gpu-watchdog"], protocolTimeout: 900000 });
try {
  const page = await browser.newPage(); page.on("pageerror", (e) => console.log(e.message)); const said = new Set(); page.on("console", (m) => { const text = m.text().replace(/0x\w+/g, "").slice(0, 300); if (!said.has(text) && !text.includes("404")) { said.add(text); console.log(text); } });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.evaluate(async () => { window.woods = await (await import("/draw.js")).begin("/twigs.png"); console.log(window.woods.card); });
  for (const number of which.split(",").map(Number)) console.log(number, await page.evaluate(async (view, number, passes, size) => {
    const { data, ...rest } = await window.woods.draw(view, number, passes, size);
    await fetch(`/${view}-${number}.f32`, { method: "PUT", body: data.buffer });
    return JSON.stringify(rest);
  }, view, number, Number(passes), Number(size)));
} finally { await browser.close(); server.close(); }
