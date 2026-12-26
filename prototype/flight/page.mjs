// The test page: the flight on the full screen, a few controls, and text over it to judge how well it
// can be read. In the address: ?t=20 (a moment, in seconds), &seed=1, &text=1, &panel=0, &pause=1,
// &sharp=1 (fixed sharpness), &brightness=1, &density=0, &speed=1
export const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Nebula flight (test)</title>
<link rel="icon" href="data:,"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap">
<style>
:root { --ink: #f4f5f8; --accent: #0fe; color-scheme: dark; }
* { box-sizing: border-box; }
html, body { background: #000; color: var(--ink); font-family: Montserrat, "Helvetica Neue", Arial, sans-serif; margin: 0; }
#sky { height: 100vh; inset: 0; position: fixed; width: 100vw; }
#say { bottom: 0; color: rgb(244 245 248 / .7); display: grid; font-size: .95rem; inset: 0; pointer-events: none; place-items: center; position: fixed; }
#panel { background: rgb(8 8 9 / .72); border: 1px solid rgb(244 245 248 / .14); border-radius: 18px; bottom: 18px; display: grid; font-size: .8rem; font-weight: 500; gap: 10px 22px; grid-template-columns: repeat(3, 172px); left: 18px; padding: 16px 20px; position: fixed; z-index: 3; -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
#panel[hidden] { display: none; }
#panel label { display: grid; gap: 7px; }
#panel label span { display: flex; justify-content: space-between; }
#panel output, #panel small { color: rgb(244 245 248 / .6); font-size: .76rem; font-variant-numeric: tabular-nums; font-weight: 500; }
#panel input { accent-color: var(--ink); height: 16px; margin: 0; width: 100%; }
#panel div { align-items: center; display: flex; flex-wrap: wrap; gap: 6px; grid-column: 1 / -1; }
#panel button { background: rgb(244 245 248 / .1); border: 0; border-radius: 99px; color: inherit; cursor: pointer; font: inherit; padding: 7px 13px; transition: background-color .2s; }
#panel button:hover { background: rgb(244 245 248 / .22); }
#panel button[aria-pressed="true"] { background: var(--ink); color: #0a0a0b; }
#panel :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
#text { font-size: 1rem; line-height: 1.7; margin: 0 auto; max-width: 1680px; min-height: 100vh; padding: 0 clamp(24px, 5.6vw, 96px) 120px; position: relative; z-index: 1; }
#text[hidden] { display: none; }
#text a { color: inherit; text-decoration: none; }
#text header { align-items: center; display: flex; font-size: .95rem; font-weight: 600; gap: 26px; height: 84px; }
#text header a:nth-child(2) { color: rgb(244 245 248 / .64); font-weight: 500; }
#text header i { flex: 1; }
.way { color: rgb(244 245 248 / .64); font-weight: 500; margin: 8vh 0 0; }
#text h1 { font-size: min(12vw, clamp(2.9rem, 7vw, 6.7rem)); font-weight: 700; letter-spacing: -.03em; line-height: 1.04; margin: .1em 0 .35em -.05em; }
.body { border-top: 1px solid rgb(244 245 248 / .18); display: grid; gap: clamp(40px, 6vw, 110px); grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); padding-top: 5vh; }
.line { font-size: clamp(1.25rem, 1.9vw, 1.75rem); font-weight: 600; letter-spacing: -.01em; line-height: 1.45; margin: 0 0 1.6em; }
.pill { background: var(--ink); border-radius: 99px; color: #0a0a0b !important; display: inline-block; font-size: .92rem; font-weight: 600; margin-right: 8px; padding: 9px 20px; }
.body h2 { font-size: 1.35rem; font-weight: 600; margin: 2.4em 0 .5em; }
.body p { color: rgb(244 245 248 / .82); max-width: 62ch; }
.links a { border-bottom: 1px solid rgb(244 245 248 / .18); display: flex; font-weight: 600; gap: 20px; padding: 17px 0; }
.links span { color: rgb(244 245 248 / .64); font-size: .92rem; font-weight: 500; }
@media (max-width: 760px) { #panel { grid-template-columns: 1fr; left: 10px; right: 10px; bottom: 10px; } .body { grid-template-columns: minmax(0, 1fr); } }
</style></head><body>
<canvas id="sky"></canvas><p id="say">Working out the dust</p>
<main id="text" hidden>
  <header><a href="#">Home</a><a href="#">Terminal</a><i></i><a href="#">Menu</a></header>
  <p class="way">doaor /</p><h1>About this space</h1>
  <div class="body"><section>
    <p class="line">I'm currently studying engineering and use this site for da'wah, showcasing some of my work, and sharing ideas actually worth reading.</p>
    <a class="pill" href="#">Explore my works</a><a class="pill" href="#">Certifications</a>
    <h2>Longer text, to test reading</h2>
    <p>This paragraph is only here for the test. It has the size and the grey of the body text on the site, so that it is easy to see whether words stay clear while a bright edge moves by behind them.</p>
    <p>Look at it while a mountain goes past on this side, and again in one of the open stretches. If you lose the line you are reading, the sky is too bright or too busy, and the brightness slider shows how much has to go.</p>
  </section><nav class="links"><a href="#">Discord<span>Join the community</span></a><a href="#">GitHub<span>arubbinali</span></a><a href="#">LinkedIn<span>arubbinali</span></a><a href="#">Projects<span>Things I have built</span></a><a href="#">Docs<span>How they work</span></a></nav></div>
</main>
<form id="panel" aria-label="Controls">
  <label><span>Speed<output id="speedOut"></output></span><input id="speed" type="range" min="0" max="4" step="0.05"></label>
  <label><span>Density<output id="densityOut"></output></span><input id="density" type="range" min="-1" max="1" step="0.1"></label>
  <label><span>Brightness<output id="brightnessOut"></output></span><input id="brightness" type="range" min="0.2" max="2" step="0.02"></label>
  <div><button type="button" id="pause" aria-pressed="false">Pause</button><button type="button" id="words" aria-pressed="false">Page text</button><button type="button" id="veil">To the next veil</button><small id="now"></small></div>
  <div><small>Jump to</small>${[0, 5, 10, 20, 40, 80, 120, 180, 300].map((t) => `<button type="button" data-t="${t}">${t} s</button>`).join("")}</div>
  <div><small>H hides this panel, space pauses, T is the text</small></div>
</form>
<script type="module">
import { World } from "/flight/world.js";
import { Graphics } from "/flight/graphics.js";
import { Flight, SPEED } from "/flight/flight.js";
const $ = (id) => document.getElementById(id), asked = new URLSearchParams(location.search), number = (k, usual) => (asked.has(k) ? Number(asked.get(k)) : usual);
const seed = number("seed", 1), flight = new Flight(new Graphics($("sky")), new World(seed), new World(seed + 1000));
window.flight = flight;
const state = { speed: number("speed", 1), brightness: number("brightness", 1), density: number("density", 0), paused: asked.get("pause") === "1", going: false, wanted: null };
const usual = flight.looks.exposure;
const say = (text) => { $("say").textContent = text; };
try { await flight.init(); } catch (error) { say(error.message); throw error; }
const size = () => { const r = Math.min(devicePixelRatio || 1, 3); flight.size(Math.round(innerWidth * r), Math.round(innerHeight * r), asked.has("sharp") ? number("sharp", 1) : undefined); };
size();

// Go to a moment: fade out, draw the first pictures there, fade in.
let black = 1, target = 1, loading = false;
const jump = (seconds) => { state.wanted = seconds * SPEED; target = 1; };
flight.black = 1; jump(number("t", 0));
const show = () => {
  $("speed").value = state.speed; $("brightness").value = state.brightness; $("density").value = state.density;
  $("speedOut").textContent = state.speed.toFixed(2) + " x"; $("brightnessOut").textContent = Math.round(state.brightness * 100) + " %"; $("densityOut").textContent = (state.density > 0 ? "+" : "") + state.density.toFixed(1);
  $("pause").setAttribute("aria-pressed", state.paused); $("pause").textContent = state.paused ? "Go on" : "Pause"; $("words").setAttribute("aria-pressed", !$("text").hidden);
};
$("speed").oninput = (e) => { state.speed = Number(e.target.value); show(); };
$("brightness").oninput = (e) => { state.brightness = Number(e.target.value); show(); };
$("density").oninput = (e) => { state.density = Number(e.target.value); show(); };
$("density").onchange = () => { state.wanted = flight.z; target = 1; };
$("pause").onclick = () => { state.paused = !state.paused; show(); };
$("words").onclick = () => { $("text").hidden = !$("text").hidden; show(); };
$("veil").onclick = () => { for (let i = Math.floor(flight.z / 7); ; i += 1) { const v = flight.world.veils(i)[0]; if (v && v.at[2] > flight.z + 1.6) { jump((v.at[2] - 1.3) / SPEED); return; } } };
document.querySelectorAll("[data-t]").forEach((b) => { b.onclick = () => jump(Number(b.dataset.t)); });
addEventListener("keydown", (e) => { if (e.target.matches("input") && e.key !== "h") return; if (e.key === "h") $("panel").hidden = !$("panel").hidden; else if (e.key === " ") { e.preventDefault(); $("pause").click(); } else if (e.key === "t") $("words").click(); });
$("text").hidden = asked.get("text") !== "1"; $("panel").hidden = asked.get("panel") === "0"; show();
let late; addEventListener("resize", () => { clearTimeout(late); late = setTimeout(() => { state.resize = true; state.wanted ??= flight.z; target = 1; }, 250); });

let last = performance.now(), told = 0; const took = [];
const frame = (now) => {
  requestAnimationFrame(frame);
  const gone = now - last, dt = Math.min(gone / 1000, 0.1); last = now; took.push(gone); if (took.length > 240) took.shift();
  black += Math.sign(target - black) * Math.min(Math.abs(target - black), dt / (target ? 0.4 : 1.1)); flight.black = black * black * (3 - 2 * black);
  flight.looks.exposure = usual * state.brightness;
  if (state.wanted !== null && black >= 1) { if (state.resize) { state.resize = false; size(); } flight.density(state.density); flight.start(state.wanted); state.wanted = null; loading = true; }
  if (loading) { flight.black = 1; if (flight.ready(8, 16) >= 1) { loading = false; target = 0; say(""); } flight.gl.flush(); return; }
  flight.speed = state.paused ? 0 : state.speed * SPEED;
  flight.tick(dt); flight.show();
  if (now - told > 400) { told = now; const s = [...took].sort((a, b) => a - b), t = flight.z / SPEED; $("now").textContent = Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0") + " into the flight, " + (1000 / s[s.length >> 1]).toFixed(0) + " frames a second"; }
};
requestAnimationFrame(frame);
</script></body></html>`;
