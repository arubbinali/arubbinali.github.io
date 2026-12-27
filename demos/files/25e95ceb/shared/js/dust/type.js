// The type of all words of dust: Montserrat 600, the same file the pages use.
export const DUST_TYPE = "Montserrat Dust";
let ready = null;

// `fonts` are those of the page, or of the worker the letters are drawn in.
export function dustType(fonts = document.fonts) {
  if (ready) return ready;
  const face = new FontFace(DUST_TYPE, `url(${new URL("../../fonts/montserrat.ttf", import.meta.url)}) format("truetype")`, { weight: "400 700" });
  fonts.add(face);
  return (ready = face.load());
}
