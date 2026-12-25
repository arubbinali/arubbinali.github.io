/* eslint-disable no-restricted-globals */
import { play } from "./play";

// The word is drawn here, away from the page: while that is being built there are moments in which
// it cannot draw, and nobody should see them.
let one = null;
self.onmessage = ({ data: [what, ...values] }) => {
  try {
    if (what === "play") one = play(...values, (news) => self.postMessage(news));
    else one?.[what](...values);
  } catch { self.postMessage("lost"); }
};
