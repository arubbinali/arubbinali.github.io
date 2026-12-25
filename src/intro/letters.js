import { randomFrom } from "../dust/dust";

// The word as it stands on the main page: Montserrat 400, set wide. Of each letter there is its
// width and the lines around its ink, in thousandths of the size of the type, so the dust knows
// where to go before any font has arrived.
const LETTERS = {
  d: [678, "308,-5,284,-4,260,-1,237,4,215,10,194,19,174,29,155,41,137,55,121,70,106,86,92,104,80,123,70,144,61,166,55,188,50,212,47,237,46,263,47,289,50,314,55,338,61,361,70,382,80,403,92,422,106,440,121,456,137,471,155,484,174,496,194,507,215,515,237,522,260,526,284,529,308,530,331,529,352,527,373,522,393,516,413,509,431,499,449,488,466,475,481,461,495,445,507,427,508,426,508,742,579,742,579,0,511,0,511,104,508,99,496,81,482,65,467,51,450,38,433,27,414,17,394,9,374,3,353,-1,331,-4 313,58,335,59,356,62,376,67,395,74,414,84,431,95,446,107,460,122,473,138,484,156,493,175,500,195,505,217,508,239,509,263,508,287,505,310,500,331,493,352,484,371,473,388,460,404,446,419,431,431,414,442,395,451,376,458,356,464,335,467,313,468,292,467,271,464,251,458,232,451,214,442,197,431,181,419,167,404,155,388,144,371,134,352,127,331,122,310,119,287,118,263,119,239,122,217,127,195,134,175,144,156,155,138,167,122,181,107,197,95,214,84,232,74,251,67,271,62,292,59"],
  o: [627, "313,-5,288,-4,264,-1,241,4,218,11,197,19,176,30,157,42,139,55,122,71,107,87,93,105,81,125,70,145,62,167,55,190,50,213,47,238,46,263,47,289,50,313,55,337,62,360,70,381,81,402,94,421,107,439,122,455,139,470,157,484,176,496,197,506,218,515,241,522,264,526,288,529,313,530,339,529,363,526,386,522,409,515,431,506,451,496,471,484,489,470,505,455,520,439,534,421,546,402,557,381,566,360,572,337,577,313,580,289,581,263,580,238,577,213,572,190,566,167,557,145,546,125,534,105,521,87,505,71,489,55,471,42,451,30,430,19,409,11,386,4,363,-1,339,-4 313,58,336,59,357,62,377,67,396,74,414,84,431,95,447,107,461,122,473,138,484,156,493,175,500,195,505,217,508,239,509,263,508,287,505,310,500,331,493,352,484,371,473,388,461,404,447,419,431,431,414,442,396,451,377,458,357,464,336,467,314,468,292,467,271,464,251,458,232,451,214,442,197,431,181,419,167,404,155,388,144,371,134,352,127,331,122,310,119,287,118,263,119,239,122,217,127,195,134,175,144,156,155,138,167,122,181,107,197,95,214,84,232,74,251,67,271,62,292,59"],
  a: [590, "428,0,428,83,424,76,414,62,401,49,387,37,372,26,354,17,336,9,316,3,294,-1,271,-4,247,-5,224,-4,202,-2,182,2,162,8,144,14,128,23,113,32,100,43,88,55,78,68,70,83,63,98,59,114,56,130,55,148,56,164,58,179,62,194,67,209,74,222,83,235,94,247,107,258,121,268,138,277,154,283,171,288,191,292,211,295,234,297,258,297,425,297,425,329,424,348,422,365,418,381,413,396,406,409,397,421,387,432,376,442,363,450,348,456,333,462,315,465,296,467,276,468,251,467,226,464,202,459,179,451,157,442,137,432,118,420,101,406,69,459,86,472,104,484,123,494,144,503,165,511,194,520,223,526,252,529,283,530,308,529,331,527,353,523,374,517,393,510,410,502,426,491,441,479,454,466,465,451,475,434,482,416,488,396,493,374,495,351,496,326,496,0 425,158,425,244,260,244,240,244,221,242,203,239,188,236,175,231,164,225,155,217,146,208,138,198,133,187,128,176,126,163,125,150,126,136,129,122,134,110,141,98,150,87,160,78,173,70,187,63,202,58,219,54,238,52,258,51,277,52,296,54,314,58,331,63,347,70,362,79,375,88,388,100,399,112,409,126,418,141"],
  r: [401, "99,0,99,525,167,525,167,424,168,426,178,444,190,460,203,474,218,487,234,498,252,508,272,516,293,522,315,527,338,529,363,530,363,461,355,462,347,462,324,461,303,458,283,453,264,446,247,436,232,425,217,412,206,398,197,384,189,368,182,351,177,332,173,312,171,291,170,268,170,0"],
};
const APART = 252, PEN = 35.5, MIDDLE = 262, FOOT = -6, TOP = 743, ROW = 2, CELL = 12;
export const WORD = "doaor";
// How wide the word is, in sizes of the type.
export const WIDE = ([...WORD].reduce((sum, name) => sum + LETTERS[name][0], 0) + (WORD.length - 1) * APART) / 1000;

// A letter, ready to be strewn: its edges, and which stretches of each row are ink.
function open([, lines]) {
  const edges = [];
  for (const line of lines.split(" ")) {
    const at = line.split(",").map(Number), n = at.length;
    for (let i = 0; i < n; i += 2) { const x = at[i], y = at[i + 1], dx = at[(i + 2) % n] - x, dy = at[(i + 3) % n] - y; edges.push(x, y, dx, dy, 1 / (dx * dx + dy * dy)); }
  }
  const rows = [];
  let ink = 0;
  for (let y = FOOT + ROW / 2; y < TOP; y += ROW) {
    const cuts = [];
    for (let i = 0; i < edges.length; i += 5) if ((edges[i + 1] <= y) !== (edges[i + 1] + edges[i + 3] <= y)) cuts.push(edges[i] + ((y - edges[i + 1]) / edges[i + 3]) * edges[i + 2]);
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) { ink += cuts[i + 1] - cuts[i]; rows.push({ y, x: cuts[i], wide: cuts[i + 1] - cuts[i], upTo: ink }); }
  }
  return { edges: Float32Array.from(edges), rows, ink, cells: new Map() };
}
// The way from a place to an edge, squared, and across and up in `way`.
const way = [0, 0];
function reach(edges, e, x, y) {
  const ax = x - edges[e], ay = y - edges[e + 1], t = Math.max(0, Math.min(1, (ax * edges[e + 2] + ay * edges[e + 3]) * edges[e + 4]));
  way[0] = edges[e + 2] * t - ax; way[1] = edges[e + 3] * t - ay;
  return way[0] * way[0] + way[1] * way[1];
}
// The few edges that can be the nearest one from anywhere in the cell around this place.
function around({ edges, cells }, x, y) {
  const across = Math.floor(x / CELL), up = Math.floor(y / CELL), name = up * 100 + across;
  let list = cells.get(name);
  if (!list) {
    const far = [];
    for (let e = 0; e < edges.length; e += 5) far.push(Math.sqrt(reach(edges, e, (across + 0.5) * CELL, (up + 0.5) * CELL)));
    const limit = Math.min(...far) + CELL * 1.42;
    list = far.flatMap((one, i) => (one <= limit ? [i * 5] : []));
    cells.set(name, list);
  }
  return list;
}

// Grains all over the word, in no order. Across, it goes from -1 to 1. Its lines are round like a
// pipe: `face` is how far the surface leans, and to which side. `seat` is the place of a grain while
// the word is still a line: the letters lie one behind the other on it, without gaps. A few hang
// in the air instead.
export function strew(count, air = 0.09, seed = 11) {
  const random = randomFrom(seed), half = WIDE * 500, forms = {}, places = [];
  let ink = 0, x = -half;
  for (const name of WORD) { const form = (forms[name] ||= open(LETTERS[name])); ink += form.ink; places.push({ form, x, upTo: ink }); x += LETTERS[name][0] + APART; }
  const spot = new Float32Array(count * 2), face = new Float32Array(count * 2), luck = new Float32Array(count * 4), seat = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < 4; k += 1) luck[i * 4 + k] = random();
    if (random() < air) { spot[i * 2] = 9; continue; }
    const at = random() * ink;
    let n = 0;
    while (n < places.length - 1 && at >= places[n].upTo) n += 1;
    const { form, x: left, upTo } = places[n], { rows, edges } = form, want = random() * form.ink;
    let low = 0, high = rows.length - 1;
    while (low < high) { const middle = (low + high) >> 1; if (rows[middle].upTo < want) low = middle + 1; else high = middle; }
    const px = rows[low].x + random() * rows[low].wide, py = rows[low].y + (random() - 0.5) * ROW;
    let near = Infinity, nx = 0, ny = 0; // the way to the nearest edge
    const some = around(form, px, py);
    for (let k = 0; k < some.length; k += 1) { const far = reach(edges, some[k], px, py); if (far < near) { near = far; nx = way[0]; ny = way[1]; } }
    near = Math.sqrt(near);
    const lean = near > 1e-4 ? Math.max(0, 1 - near / PEN) / near : 0;
    spot[i * 2] = (left + px) / half; spot[i * 2 + 1] = (py - MIDDLE) / half;
    seat[i] = ((upTo - random() * form.ink) / ink) * 2 - 1;
    face[i * 2] = nx * lean; face[i * 2 + 1] = ny * lean;
  }
  return { spot: [2, spot], face: [2, face], luck: [4, luck], seat: [1, seat] };
}
