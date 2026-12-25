// Whether a word is the password. The password itself is nowhere in this repository, only what
// becomes of it after many rounds of SHA-256, and those cannot be run backwards.
//
// It is a curtain and not a safe. This site is plain files that anyone can download, and so is its
// source: whoever knows how can read a locked page without the password. Nothing that has to stay
// secret belongs on here.
//
// npm run password -- "a new one"   changes it (scripts/set-password.mjs writes the two lines below).
export const SALT = "7e1e61cd5002b0b1221e58fe";
export const SEAL = "d38b56378bb2a99b6e0115f124a35fef96700da1400a797a3a1c157645c7c9f9";

const ROUNDS = 3000;
const K = [], H = [];
for (let n = 2; K.length < 64; n += 1) {
  if (Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, i) => i + 2).some((d) => n % d === 0)) continue;
  if (H.length < 8) H.push((Math.sqrt(n) % 1) * 2 ** 32 | 0);
  K.push((Math.cbrt(n) % 1) * 2 ** 32 | 0);
}

// The browser has this built in, but only on https and only for later. This one works everywhere.
export function sha256(text) {
  const bytes = new TextEncoder().encode(text), size = ((bytes.length + 8) >> 6) + 1, words = new Int32Array(size * 16);
  bytes.forEach((byte, i) => { words[i >> 2] |= byte << (24 - (i % 4) * 8); });
  words[bytes.length >> 2] |= 0x80 << (24 - (bytes.length % 4) * 8);
  words[size * 16 - 1] = bytes.length * 8;
  const hash = Int32Array.from(H), w = new Int32Array(64), turn = (x, n) => (x >>> n) | (x << (32 - n));
  for (let block = 0; block < words.length; block += 16) {
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      if (i < 16) w[i] = words[block + i];
      else w[i] = w[i - 16] + (turn(w[i - 15], 7) ^ turn(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (turn(w[i - 2], 17) ^ turn(w[i - 2], 19) ^ (w[i - 2] >>> 10));
      const one = (h + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const two = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + one) | 0; d = c; c = b; b = a; a = (one + two) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => { hash[i] += value; });
  }
  return [...hash].map((value) => (value >>> 0).toString(16).padStart(8, "0")).join("");
}

// The key a word turns into. This is what a visit keeps, never the word.
export function keyOf(word, salt = SALT) {
  let key = `${salt}${String(word).trim()}`;
  for (let i = 0; i < ROUNDS; i += 1) key = sha256(key + salt);
  return key;
}
export const fits = (key) => typeof key === "string" && Boolean(SEAL) && sha256(key) === SEAL;
