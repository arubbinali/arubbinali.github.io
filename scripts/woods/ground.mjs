// The shape of the land for the mist: how high the ground is, and the floor of the valley, as slopes seen from
// the eye. node scripts/woods/ground.mjs, writes src/scene/woods/ground.js
import { writeFileSync } from "node:fs";
import { LAYERS, VIEWS, floor_, ground } from "./land.js";
const W = 96, H = 64, NEAR = 60, FAR = 7600, SIDE = 0.46, out = Buffer.alloc(W * H * 2), code = (y, d) => Math.round(Math.min(1, Math.max(0, (y / d + 0.45) / 0.9)) * 255);
for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) { const d = NEAR * (FAR / NEAR) ** (j / (H - 1)), x = (i / (W - 1) * 2 - 1) * SIDE * d; out[(j * W + i) * 2] = code(ground(x, d), d); out[(j * W + i) * 2 + 1] = code(floor_(d), d); }
writeFileSync("src/scene/woods/ground.js", `// Made by scripts/woods/ground.mjs.\nexport const land = { wide: ${W}, high: ${H}, near: ${NEAR}, far: ${FAR}, side: ${SIDE} };\nexport const VIEWS = ${JSON.stringify(VIEWS)};\nexport const RANGES = ${JSON.stringify(LAYERS.map(({ from, to }) => [from, to]))};\nexport const heights = "${out.toString("base64")}";\n`);
