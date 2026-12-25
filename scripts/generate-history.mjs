// The history of this repository for /history: how many changes there were in each month, and those
// that say what they changed. Written again by every build.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), output = resolve(root, "src", "generated", "history.js");
let months = [], changes = [];
try {
  // In UTC, so that the same history reads the same wherever it is built.
  const lines = execFileSync("git", ["log", "--no-merges", "--date=format-local:%Y-%m-%dT%H:%M", "--pretty=format:%h%x09%ad%x09%s"], { cwd: root, encoding: "utf8", env: { ...process.env, TZ: "UTC" }, maxBuffer: 1 << 26 }).split(/\r?\n/).filter(Boolean).map((line) => line.split("\t"));
  const count = new Map();
  for (const [, date] of lines) count.set(date.slice(0, 7), (count.get(date.slice(0, 7)) || 0) + 1);
  // Months without any change count as well.
  const [first, last] = [lines.at(-1)[1], lines[0][1]].map((date) => date.slice(0, 7).split("-").map(Number));
  for (let [year, month] = first; year < last[0] || (year === last[0] && month <= last[1]); month === 12 ? (year += 1, month = 1) : month += 1) {
    const name = `${year}-${String(month).padStart(2, "0")}`;
    months.push([name, count.get(name) || 0]);
  }
  changes = lines.map(([hash, date, ...text]) => [hash, date, text.join(" ").trim()]).filter(([, , text]) => /[a-z]{3}/i.test(text));
} catch { months = []; changes = []; }

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `// Generated from the git history. Do not edit by hand.\nexport const MONTHS = ${JSON.stringify(months)};\nexport const CHANGES = [\n${changes.map((change) => `  ${JSON.stringify(change)},`).join("\n")}\n];\n`, "utf8");
console.log(`Generated ${changes.length} named changes in ${months.length} months.`);
