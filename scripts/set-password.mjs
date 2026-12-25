// npm run password -- "a new one": the password of the locked pages. Only its seal is written down,
// in src/locks/key.mjs. The word itself is not kept anywhere, so remember it.
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { keyOf, sha256 } from "../src/locks/key.mjs";

const word = (process.argv[2] || process.env.DOAOR_PASSWORD || "").trim();
if (!word) { console.error('Usage: npm run password -- "a new one"'); process.exit(1); }
const file = new URL("../src/locks/key.mjs", import.meta.url), salt = randomBytes(12).toString("hex");
const source = await readFile(file, "utf8");
const next = source.replace(/export const SALT = "[^"]*";/, `export const SALT = "${salt}";`).replace(/export const SEAL = "[^"]*";/, `export const SEAL = "${sha256(keyOf(word, salt))}";`);
if (next === source) throw new Error("src/locks/key.mjs has changed shape.");
await writeFile(file, next);
console.log("The locked pages have a new password.");
