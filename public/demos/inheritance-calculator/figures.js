// Fractions as they are written by hand: a small number over a small number.
import { h } from "../shared/js/dom.js";
export const fraction = ([over, under], props) => (under === 1 ? h("span.fraction", props, String(over)) : h("span.fraction", { ...props, "data-real": "" }, `${over}/${under}`));

// An amount while it is typed: only figures and one point, with a comma after every three.
export function tidy(text) {
  const [whole, ...rest] = text.replace(/[^\d.]/g, "").split(".");
  const front = whole.replace(/^0+(?=\d)/, "").slice(0, 15).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rest.length ? `${front || "0"}.${rest.join("").slice(0, 2)}` : front;
}
export function amountField(input, changed) {
  input.addEventListener("input", () => {
    // The caret stays behind the same figure as before.
    const right = input.value.slice(input.selectionStart).replace(/[^\d.]/g, "").length, next = tidy(input.value);
    if (next !== input.value) {
      input.value = next;
      let at = next.length, seen = 0;
      while (at > 0 && seen < right) { at -= 1; if (/[\d.]/.test(next[at])) seen += 1; }
      input.setSelectionRange(at, at);
    }
    changed(next);
  });
}
