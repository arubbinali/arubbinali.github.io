// The nebula behind everything: a mountain range of dust, lit by a star just outside the picture.
//
// It was drawn once, in space (scripts/sky), and is kept in three layers, one behind the other: how
// much light comes from each, how much can be seen through it, and how far away its parts are.
// The camera wanders slowly in front of it and never takes the same way twice. What is near moves
// more than what is far, the stars hardly at all, and the clouds themselves billow a little.
//
// The main page (index.js) and all others (components/sky.worker.js) share this. Lengths are in
// heights of the picture, times in seconds. At second 0 all is just as it was drawn, so that it can
// take over from a still.
export const NEAR = 2.1; // from the camera to the middle of it: the front moves half as much again
export const DIM = 0.38; // how bright the brightest cloud is on the screen, 1 being white
const TURN = Math.PI * 2;

// What a screen shows: the middle, and half the width and height. On a narrow one the peaks on the
// right stay in the picture. `wide` is the width of the picture.
export function windowOn(wide, aspect) {
  const fits = Math.min(1, aspect / wide), high = Math.min(1, wide / aspect), half = 0.5 / 1.12;
  return { middle: [(0.5 + 0.208 * (1 - fits)) * wide, 0.5], half: [half * fits * wide, half * high] };
}

// Where the camera is: across, up, and closer.
const REACH = [0.042, 0.02, 0.022];
const ways = REACH.map(() => [[71, 1], [43, 0.5], [29, 0.25]].map(([seconds, share]) => [(Math.random() < 0.5 ? -1 : 1) * TURN / (seconds * (0.85 + Math.random() * 0.3)), share / 1.4]));
export function wander(time) {
  const begun = 1 - Math.exp(-time / 5);
  return ways.map((way, i) => REACH[i] * begun * way.reduce((sum, [speed, share]) => sum + Math.sin(speed * time) * share, 0));
}

// The billows are waves that push to the side: [across, up, how far, how fast, from where].
export const BILLOWS = [[1.3, 42, 41], [0.9, 36, 33], [0.62, 28, 27], [0.43, 20, 22], [0.3, 13, 17], [0.21, 8, 13]].map(([length, reach, seconds], i) => {
  const angle = i * 2.39996 + 0.7, k = TURN / length;
  return [Math.cos(angle) * k, Math.sin(angle) * k, reach / 1e4, ((i % 2 ? -1 : 1) * TURN) / seconds, i * 1.7];
});
// And the light on them comes and goes: [across, up, how much, how fast].
export const SHINE = [[2.1, 1.3, 0.09, 0.21], [-1.2, 3.4, 0.07, -0.29]];

// The stars: many faint ones and a few bright ones. [across, up, how bright, how near] for each.
export function starsOf(wide, many) {
  let seed = 20261226;
  const chance = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const bell = () => Math.sqrt(-2 * Math.log(1 - chance())) * Math.cos(TURN * chance());
  const crowds = Array.from({ length: 7 }, () => [chance() * wide, 0.45 + chance() * 0.55, 0.05 + chance() * 0.12]), all = new Float32Array(many * 4);
  for (let i = 0; i < many; i += 1) {
    const crowd = chance() < 0.3 ? crowds[Math.floor(chance() * crowds.length)] : null;
    all[i * 4] = crowd ? crowd[0] + bell() * crowd[2] : (chance() * 1.1 - 0.05) * wide;
    all[i * 4 + 1] = crowd ? crowd[1] + bell() * crowd[2] : chance() * 1.1 - 0.05;
    all[i * 4 + 2] = 0.115 * (0.0016 + 0.9984 * chance()) ** -0.36;
    all[i * 4 + 3] = 0.12 + 0.24 * chance();
  }
  return all;
}
export const STARS = (wide) => Math.round(1500 * wide);

const n = (x) => x.toFixed(6);
// The same for the graphics card. `place` says which part of layer i can be seen at p, as a place
// in the picture. The depth is asked for where it leads to, so it is looked up three times.
export const PLACES = `uniform sampler2D deep; uniform vec3 eye; uniform vec2 middle; uniform float time, wide;
vec2 billow(vec2 p, float i) {
  vec2 sum = vec2(0.); float a;
  ${BILLOWS.map(([x, y, reach, speed, from]) => { const k = Math.hypot(x, y); return `a = dot(p, vec2(${n(x)}, ${n(y)})) + ${n(from)} + i * 2.1; sum += vec2(${n((-y / k) * reach)}, ${n((x / k) * reach)}) * (cos(a + time * ${n(speed)}) - cos(a));`; }).join("\n  ")}
  return sum;
}
vec2 place(vec2 p, int i) {
  vec2 q = p;
  for (int n = 0; n < 3; n++) {
    float k = ${n(NEAR)} / (${n(NEAR)} + 1. - 2. * textureLod(deep, vec2(q.x / wide, 1. - q.y), 0.)[i]);
    q = p - (eye.xy + (p - middle) * eye.z) * k - billow(q, float(i));
  }
  return vec2(q.x / wide, 1. - q.y);
}
float shine(vec2 p, float i) {
  float sum = 1., a;
  ${SHINE.map(([x, y, much, speed]) => `a = dot(p, vec2(${n(x)}, ${n(y)})) + i * 2.; sum += ${n(much)} * (sin(a + time * ${n(speed)}) - sin(a));`).join("\n  ")}
  return sum;
}`;
