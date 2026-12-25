/* eslint-disable no-restricted-globals */
import { Press } from "./press";
import { DUST_TYPE, dustType } from "./type";

// Words of dust are drawn here, away from the page: while that is being built, or has something
// else to do, there are moments in which it cannot draw, and nobody should see them.
const press = new Press((...news) => self.postMessage(news));

// A heading is written with the font, so whatever is asked for waits until that is here. Some
// browsers have no fonts in a worker: then the page is told, and draws the words itself.
let waits = [];
self.onmessage = ({ data }) => { if (waits && (waits.length || data[0] === "word" || data[0] === "lay") && !(data[0] === "word" && !data[3].words)) waits.push(data); else press.take(data); };
const begin = () => {
  const pen = new OffscreenCanvas(1, 1).getContext("2d");
  pen.font = `600 100px "${DUST_TYPE}", monospace`;
  if (Math.abs(pen.measureText("Projects").width - 420) > 12) throw new Error("No fonts in here");
  const all = waits;
  waits = null;
  all.forEach((one) => press.take(one));
};
Promise.resolve().then(() => dustType(self.fonts)).then(begin).catch((error) => self.postMessage(["lost", 0, String(error?.message || error)]));
