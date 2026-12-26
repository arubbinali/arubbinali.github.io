// Mathematics as it is written by hand. It comes from Python as lists: text, ["frac", top, bottom],
// ["root", what], ["cbrt", what], ["sup", what].
import { h, svg } from "../shared/js/dom.js";

const KINDS = new Set(["frac", "root", "cbrt", "sup"]);
const special = (parts) => Array.isArray(parts) && KINDS.has(parts[0]) && Array.isArray(parts[1]);
const sign = () => svg("svg", { viewBox: "0 0 10 24", preserveAspectRatio: "none", fill: "none", stroke: "currentColor", "stroke-width": "1.3", "stroke-linejoin": "round", "aria-hidden": "true" }, svg("path", { d: "M.6 14.500 2.800 13 5.600 22.500 9.800.65H10", "vector-effect": "non-scaling-stroke" }));

function draw(parts) {
  if (typeof parts === "string") return parts;
  if (!special(parts)) return parts.map(draw);
  const [kind, a, b] = parts;
  if (kind === "frac") return h("span.frac", null, h("span", null, draw(a)), h("span", null, draw(b)));
  if (kind === "sup") return h("sup", null, draw(a));
  return h("span.root", null, kind === "cbrt" && h("small", null, "3"), sign(), h("span", null, draw(a)));
}
// The same as one line of text, to be read aloud and to be copied.
export function plain(parts) {
  if (typeof parts === "string") return parts;
  if (!special(parts)) return parts.map(plain).join("");
  const [kind, a, b] = parts, inner = (one) => { const text = plain(one); return /^[\w.]+$/.test(text) ? text : `(${text})`; };
  if (kind === "frac") return `${inner(a)}/${inner(b)}`;
  if (kind === "sup") return `^${inner(a)}`;
  return `${kind === "root" ? "√" : "∛"}${inner(a)}`;
}
export function math(parts, tag = "span.math", props) {
  return h(tag, { ...props, "aria-label": plain(parts), role: "math" }, h("span", { "aria-hidden": "true" }, draw(parts)));
}
// A number from calculate.show.
export function number({ text, power, fraction, exact }, { short } = {}) {
  return h("span.math", null, exact === false && !short ? "≈ " : "", text, power != null && [" × 10", h("sup", null, String(power).replace("-", "−"))], !short && fraction && !exact && h("span.calc-exact", null, "exactly ", draw([fraction[0], ["frac", [fraction[1]], [fraction[2]]]])));
}
const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export const raised = (n) => String(n).replace(/\d/g, (d) => RAISED[d]);
// The same as it can be typed in again.
export const written = ({ text, power }) => (power == null ? text : power > 0 ? `${text} × 10${raised(power)}` : `${text} × 10^(−${-power})`);
export const fractionOf = ({ fraction }) => draw([fraction[0], ["frac", [fraction[1]], [fraction[2]]]]);
export const typed = ({ text, power, exact }) => `${exact === false ? "≈ " : ""}${text}${power != null ? ` × 10^${power}` : ""}`;
