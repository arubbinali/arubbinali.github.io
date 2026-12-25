// How the clouds move: slowly, like smoke in a still room, and never the same way twice. The main
// page (index.js) and all others (components/sky.worker.js) share this.
//
// The picture of the sky is carried along by currents that change all the time. Carried on for
// ever it would be torn to threads, so there are three of it, each a third of a life apart: one
// comes up while another one fades, and at its brightest it is just as it was painted. Their
// weights always add up to the same, so nothing pulses. All in heights of the picture and seconds.
export const LIFE = 36, STEPS = 6, EVEN = 1.22; // three on top of each other are paler than one: EVEN makes up for it
const LENGTHS = [1.5, 1.12, 0.84, 0.63, 0.49, 0.37, 0.28, 0.21], SPEEDS = [7, 7, 6.2, 5.6, 4.8, 3.7, 2.7, 1.8];
export const RISE = [0.0024, 0.002];

// Each current is a wave: where it goes, how fast it pushes, how it changes and where it begins.
export const WAVES = LENGTHS.map((length, i) => {
  const turn = i * 2.39996 + 0.7, k = (Math.PI * 2) / length;
  return [Math.cos(turn) * k, Math.sin(turn) * k, SPEEDS[i] / 1000, (i % 2 ? -1 : 1) * (0.016 + i * 0.0035), i * 1.7];
});

const begun = Math.random() * 1e4, chance = (n) => { const x = Math.sin(n * 127.1 + begun) * 43758.5453; return x - Math.floor(x) - 0.5; };

// The three of them at some time: where each is cut from the picture, how much there is of it, and
// how long it has been carried. The very first one is the picture as it is, so that it can take over.
export function smokeAt(time) {
  return [0, 1, 2].map((k) => {
    const at = time / LIFE + 0.5 + k / 3, n = Math.floor(at), phase = at - n, first = k === 0 && n === 0;
    return [first ? 0 : chance(n * 3 + k) * 0.2, first ? 0 : chance(n * 3 + k + 0.5) * 0.14, Math.sin(Math.PI * phase) ** 2 / 1.5, (phase - 0.5) * LIFE];
  });
}

const n = (x) => x.toFixed(6);
export const CURRENTS = `vec2 currents(vec2 p, float t) {
  return vec2(${n(RISE[0])}, ${n(RISE[1])})${WAVES.map(([x, y, speed, change, from]) => { const k = Math.hypot(x, y); return ` + vec2(${n((-y / k) * speed)}, ${n((x / k) * speed)}) * cos(dot(p, vec2(${n(x)}, ${n(y)})) + t * ${n(change)} + ${n(from)})`; }).join("")};
}
vec2 carried(vec2 p, float age, float t) { for (int i = 0; i < ${STEPS}; i++) p -= currents(p, t) * age / ${STEPS}.; return p; }`;
