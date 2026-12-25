// The type of all words of dust: Montserrat 600, as everywhere on the site. It comes with the page
// itself (public/fonts, asked for in public/index.html), so that no heading has to wait for it.
export const DUST_TYPE = "Montserrat Dust";
let ready = null;

// `fonts` are those of the page, or of the worker the letters are drawn in.
export function dustType(fonts = document.fonts) {
  if (ready) return ready;
  const face = new FontFace(DUST_TYPE, `url(${process.env.PUBLIC_URL || ""}/fonts/montserrat-latin-600.woff2) format("woff2")`, { weight: "600" });
  fonts.add(face);
  // Without it, the page takes the one it has anyway.
  ready = face.load().catch((error) => { if (typeof document === "undefined") throw error; return fonts.load("600 40px Montserrat", "doaor"); });
  return ready;
}
