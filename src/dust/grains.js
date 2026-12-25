import { randomFrom } from "./dust";
import { WIDE, paintDoaor } from "./doaor";
import { DUST_TYPE } from "./type";

// Where the grains of letters lie. The style is that of the word at the top of the terminal
// (src/terminal/DustWord.jsx), for any heading and at any size. The page only measures its words,
// that is quick; the grains are strewn where they are drawn (press.js), mostly in a worker.

// How far apart they are. There it is a hundredth of the size of the type. Larger letters get a few
// more grains and small ones finer grains, or they could not be read.
const apart = (size) => 1.04 * (size / 104) ** (size > 104 ? 0.75 : 0.52);
export const scaleOf = (size) => Math.min(2.2, Math.max(0.42, size / 104));

const paper = () => (typeof OffscreenCanvas === "undefined" ? document.createElement("canvas") : new OffscreenCanvas(1, 1));
let sheet = null;
// One grain in every small square of a grid, anywhere inside it, as long as there is letter at that
// spot. So it is dust and still has the edges of the letters. Four numbers for each: across, down,
// how large it is and how bright. `paint` paints the letters, the redder the brighter.
function strew(paint, wide, high, size) {
  const pitch = apart(size), scale = Math.min(4, Math.max(1.5, 310 / size)), random = randomFrom(Math.round(wide * 31 + size)), loosely = scaleOf(size), all = [];
  sheet ||= paper();
  const pen = sheet.getContext("2d", { willReadFrequently: true }), across = sheet.width = Math.ceil(wide * scale), down = sheet.height = Math.ceil(high * scale);
  pen.scale(scale, scale);
  paint(pen);
  const { data } = pen.getImageData(0, 0, across, down);
  for (let v = 0; v * pitch < high; v += 1) for (let u = 0; u * pitch < wide; u += 1) {
    const x = (u + random()) * pitch, y = (v + random()) * pitch, at = (Math.min(down - 1, Math.floor(y * scale)) * across + Math.min(across - 1, Math.floor(x * scale))) * 4;
    if (data[at + 3] < 128) continue;
    // Some never quite settle.
    const loose = random() < 0.035, turn = random() * Math.PI * 2, off = loose ? (2 + random() * 7) * loosely : 0;
    all.push(x + Math.cos(turn) * off, y + Math.sin(turn) * off, pitch * (loose ? 0.36 : 0.42 + random() * 0.3), (loose ? 0.45 : 0.5 + random() * 0.5) * (data[at] / 255));
  }
  sheet.width = sheet.height = 1;
  return Float32Array.from(all);
}
const move = (spots, x, y) => { for (let i = 0; i < spots.length; i += 4) { spots[i] += x; spots[i + 1] += y; } return spots; };

// The word doaor by itself, at some size: its upper left corner is that of the d. It is painted from
// its outlines, for its font may not be there yet.
const HIGH = 0.76; // from the top of the d to the line
export const doaorOf = (size, left = 0, top = 0) => ({ size, left, top, width: size * WIDE, height: size * HIGH, words: null });
const doaorIn = (size) => {
  const edge = size * 0.12;
  return move(strew((pen) => { pen.fillStyle = "#f00"; paintDoaor(pen, edge, edge + size * HIGH, size); }, size * WIDE + 2 * edge, size * HIGH + 2 * edge, size), -edge, -edge);
};

// The words of a heading, and where each stands in it, whatever moves the heading at the moment. A
// word that does not fit on one line goes letter by letter.
function wordsIn(node) {
  const box = node.getBoundingClientRect(), scale = box.width / node.offsetWidth || 1, words = [], range = document.createRange(), texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const add = (text, from, to) => {
    range.setStart(text, from); range.setEnd(text, to);
    const rects = range.getClientRects();
    if (rects.length > 1 && to - from > 1) { for (let i = from; i < to; i += 1) add(text, i, i + 1); return; }
    if (rects.length) words.push({ word: text.data.slice(from, to), x: (rects[0].left - box.left) / scale, y: (rects[0].top - box.top) / scale, w: rects[0].width / scale, h: rects[0].height / scale, of: text.parentElement });
  };
  while (texts.nextNode()) for (const { 0: word, index } of texts.currentNode.data.matchAll(/\S+/g)) add(texts.currentNode, index, index + word.length);
  return words;
}

const brightness = (colour) => { const [r = 0, g = 0, b = 0, a = 1] = colour.match(/[\d.]+/g)?.map(Number) || []; return ((r * 0.3 + g * 0.59 + b * 0.11) / 255) * a; };

// What stands where in a heading, from its upper left corner, and the room its letters take. `dim`
// is how bright a word is, against the heading as a whole.
export function measure(node) {
  const style = window.getComputedStyle(node), size = parseFloat(style.fontSize), full = brightness(style.color) || 1;
  if (!size) return null;
  // Nothing of doaor is measured but its box: the middle of the line is .3585 above the letters' foot.
  if (node.textContent.trim() === "doaor") return doaorOf(size, (node.clientWidth - size * WIDE) / 2, node.clientHeight / 2 + size * (0.3585 - HIGH));
  const words = wordsIn(node);
  if (!words.length) return null;
  const left = Math.min(...words.map((one) => one.x)), top = Math.min(...words.map((one) => one.y)), width = Math.max(...words.map((one) => one.x + one.w)) - left, height = Math.max(...words.map((one) => one.y + one.h)) - top;
  return { size, left, top, width, height, words: words.map(({ word, x, y, of }) => [word, x - left, y - top, of === node ? 1 : Math.min(1, brightness(window.getComputedStyle(of).color) / full)]) };
}

// And the grains of it.
export function strewn({ size, left, top, width, height, words }) {
  if (!words) return move(doaorIn(size), left, top);
  return move(strew((pen) => {
    pen.font = `600 ${size}px "${DUST_TYPE}", Montserrat, "Segoe UI", sans-serif`;
    const foot = pen.measureText("x").fontBoundingBoxAscent ?? size * 0.968;
    for (const [word, x, y, dim] of words) {
      pen.fillStyle = `rgb(${Math.round(dim * 255)} 0 0)`;
      pen.fillText(word, x, y + foot);
    }
  }, width, height, size), left, top);
}
