// Where something is on the screen once it has come to rest, even while it is still on its way.
import { placeOf } from "../shared/js/dust/heading.js";

export function boxOf(node) {
  const [left, top] = placeOf(node), { offsetWidth: width, offsetHeight: height } = node;
  return { left, top, width, height };
}
