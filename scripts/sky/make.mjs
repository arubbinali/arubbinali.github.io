// Draws the nebula behind the site and puts its pictures into src/assets/sky: node scripts/sky/make.mjs
// It takes about a minute on a laptop with a good graphics card. It needs Chrome and Puppeteer
// (npm i --no-save puppeteer), and Python with numpy, opencv-python and pillow.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";
import { STARS, starsOf } from "../../src/scene/nebula.js";
import * as form from "./form.mjs";

const here = dirname(fileURLToPath(import.meta.url)), room = mkdtempSync(join(tmpdir(), "nebula-"));
const [width, height] = [3072, 1920], CUTS = [0.95, 0.18, -0.2, -0.95], STEPS = 460; // cut into three layers, from the front to the back
const browser = await puppeteer.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"], protocolTimeout: 600000 });
try {
  const page = await browser.newPage();
  await page.evaluate(readFileSync(join(here, "draw.js"), "utf8"));
  await page.evaluate(async (what) => { window.draw = await window.makeNebula(what); }, { ...form, ...form.options });
  for (let i = 0; i < 3; i += 1) {
    // In pieces, because so many numbers are too much for one answer.
    const parts = await page.evaluate(async (ask) => {
      const bytes = new Uint8Array((await window.draw(ask)).buffer), out = [], text = (piece) => { let s = ""; for (let k = 0; k < piece.length; k += 32768) s += String.fromCharCode.apply(null, piece.subarray(k, k + 32768)); return btoa(s); };
      for (let at = 0; at < bytes.length; at += 3 << 20) out.push(text(bytes.subarray(at, at + (3 << 20))));
      return out;
    }, { width, height, slab: [CUTS[i], CUTS[i + 1]], samples: 2, count: Math.round(STEPS * Math.max(0.35, (CUTS[i] - CUTS[i + 1]) / 1.9)) });
    writeFileSync(join(room, `layer-${i}.f32`), Buffer.concat(parts.map((part) => Buffer.from(part, "base64"))));
    console.log(`Layer ${i + 1} of 3 is drawn.`);
  }
  const stars = Object.entries({ wide: width / height, tall: 1240 / height }).map(([name, wide]) => [name, [...starsOf(wide, STARS(wide))].map((x) => Number(x.toFixed(5)))]);
  writeFileSync(join(room, "stars.json"), JSON.stringify(Object.fromEntries(stars)));
  execFileSync("python", [join(here, "pack.py"), join(room, "layer"), join(room, "stars.json"), resolve(here, "../../src/assets/sky")], { stdio: "inherit" });
  console.log("The pictures are in src/assets/sky.");
} finally { await browser.close(); rmSync(room, { recursive: true, force: true }); }
