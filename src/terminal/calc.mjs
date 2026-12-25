// A small calculator: + - * / % ^ ( ), roots, logarithms and angles in radians. Nothing of what is
// typed is ever run as code.
const NAMES = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };
const WAYS = {
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp, min: Math.min, max: Math.max,
};
const SIGN = /\s*(?:(\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+)|([a-z]+\d*)|(\*\*|[-+*/%^(),×÷−]))/iy;

function read(text) {
  const signs = [];
  SIGN.lastIndex = 0;
  while (SIGN.lastIndex < text.trimEnd().length) {
    const from = SIGN.lastIndex, found = SIGN.exec(text);
    if (!found || found.index !== from) throw new Error(`cannot read "${text.slice(from).trim()}"`);
    if (found[1]) signs.push({ number: Number(found[1]) });
    else if (found[2]) signs.push({ name: found[2].toLowerCase() });
    else signs.push({ sign: { "×": "*", "÷": "/", "−": "-", "**": "^" }[found[3]] || found[3] });
  }
  return signs;
}

export function calc(text) {
  const signs = read(String(text));
  let at = 0;
  const is = (sign) => signs[at]?.sign === sign, take = (sign) => is(sign) && Boolean(at += 1);
  const need = (sign) => { if (!take(sign)) throw new Error(`"${sign}" is missing`); };
  const sum = () => { let value = product(); for (;;) { if (take("+")) value += product(); else if (take("-")) value -= product(); else return value; } };
  const product = () => {
    let value = turned();
    for (;;) {
      if (take("*")) value *= turned(); else if (take("/")) value /= turned(); else if (take("%")) value %= turned();
      else if (is("(") || signs[at]?.name) value *= power(); // 2(3 + 4), 2pi
      else return value;
    }
  };
  const turned = () => { if (take("-")) return -turned(); take("+"); return power(); };
  const power = () => { const value = one(); return take("^") ? value ** turned() : value; };
  const one = () => {
    const now = signs[at];
    if (!now) throw new Error("something is missing at the end");
    at += 1;
    if ("number" in now) return now.number;
    if (now.sign === "(") { const value = sum(); need(")"); return value; }
    if (now.name in NAMES) return NAMES[now.name];
    if (!(now.name in WAYS)) throw new Error(`cannot read "${now.name || now.sign}"`);
    need("(");
    const values = [sum()];
    while (take(",")) values.push(sum());
    need(")");
    return WAYS[now.name](...values);
  };
  const value = sum();
  if (at < signs.length) throw new Error(`cannot read "${signs[at].name || signs[at].sign || signs[at].number}" there`);
  if (Number.isNaN(value)) throw new Error("that has no result");
  return value;
}

export const shown = (value) => (Number.isFinite(value) ? String(Number(value.toPrecision(12))) : value > 0 ? "∞" : "-∞");

// Whether a line is a sum all by itself, like 12 * (3 + 4).
export function isSum(text) {
  if (!/^[\d.(\s−+-]/.test(text) && !/^[a-z]+\d*\s*\(/i.test(text)) return false;
  if (!/\d/.test(text) || !/[-+*/%^(×÷−]/.test(text.trim().slice(1))) return false;
  try { calc(text); return true; } catch { return false; }
}
