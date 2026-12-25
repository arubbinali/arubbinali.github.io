// Reads a line the way a shell does: words, "words in quotes", one && another, one ; another,
// and one | another.
export function pieces(line) {
  const found = [{ text: "", by: "" }];
  let quote = "";
  for (let i = 0; i < line.length; i += 1) {
    const sign = line[i], now = found[found.length - 1];
    if (quote) { if (sign === quote) quote = ""; now.text += sign; continue; }
    if (sign === '"' || (sign === "'" && !/\w/.test(line[i - 1] || ""))) { quote = sign; now.text += sign; continue; }
    if (line.startsWith("&&", i)) { found.push({ text: "", by: "&&" }); i += 1; } else if (sign === "|" || sign === ";") found.push({ text: "", by: sign }); else now.text += sign;
  }
  return found;
}

// Each command of a line with what its output goes through.
export function steps(line) {
  const all = [];
  for (const { text, by } of pieces(line)) {
    if (by === "|" && all.length) all[all.length - 1].through.push(text.trim());
    else if (text.trim()) all.push({ text: text.trim(), by, through: [] });
  }
  return all;
}

export const words = (text) => [...String(text).matchAll(/"([^"]*)"?|'([^']*)'(?!\w)|(\S+)/g)].map(([, double, single, bare]) => double ?? single ?? bare);
