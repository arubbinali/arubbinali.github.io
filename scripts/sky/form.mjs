// What there is to be seen: a mountain range of dust, with pillars that point at the star above it.
// Lengths are in half pictures: y goes from -1 at the foot to 1 at the top, z from behind to the front.
// Where the stars are that light it, and how bright they are.
export const stars = [[0.78, 1.02, -0.2, 1], [-0.82, -0.5, -0.12, 0.13], [-0.9, 1.3, -0.7, 0.1]];
// How much dust there is at some place: above 0 there is some.
export const shape = `
float form(vec3 p) {
  vec3 w = vec3(fbm(p * .8 + 3.1, 4, .5, 1u), fbm(p * .8 + 17.7, 4, .5, 2u), fbm(p * .8 + 41.3, 4, .5, 3u));
  vec3 q = p + w * .42;
  // The ridge: higher at the back, so that one range stands behind the other.
  float ridge = -.42 - q.z * .34 + fbm(vec3(q.x * 1.05, q.z * 1.3, 4.), 4, .5, 7u) * 1.1 + .75 * smoothstep(.8, 2., abs(q.x + .35)) * smoothstep(.5, -.4, q.z);
  vec3 away = q - stars[0].xyz; float r = length(away); vec3 d = away / r;
  float pillars = 0.;
  for (uint i = 0u; i < 2u; i++) { float f = 4.2 + 3.6 * float(i), near = worley(vec3(d.xz * f, i) + 3.7, 0., 14u + i), high = rnd(ivec3(floor(vec3(d.xz * f, 0.))), 90u).x; pillars += exp(-near * near * 14.) * (.5 - .2 * float(i)) * (.4 + .6 * high); }
  float mass = (ridge - q.y + pillars) * 1.35;
  mass = min(mass, .7) + (texture(noise, q * .42 + .11).g - .5) * 1.25 + (texture(noise, q * .95 + .53).g - .5) * .5 + fbm(q * 1.6 + 60., 5, .55, 31u) * .9 - .2;
  // A hollow in it, where another star was born.
  vec3 cave = q - stars[1].xyz; mass = min(mass, (length(cave * vec3(1., 1.15, .8)) - .26 * (1. + fbm(normalize(cave) * 2.6, 4, .5, 41u) * 1.6)) * 2.4 + (texture(noise, q * 1.4).g - .5) * .6);
  mass -= smoothstep(.72, 1., abs(p.z)) * 2.;
  return clamp(mass, -1., 1.);
}`;
// And the thin gas that glows between it.
export const extra = `vec3 soft = p + (texture(noise, p * .8 + .3).rgb - .5) * .16; vec4 g1 = drawn(soft * .62 + .4, w, .05), g2 = drawn(soft * 1.7 + .1, w, .06);
    float gas = .03 * (.03 + 3.4 * pow(g1.r, 4.) + 1.3 * pow(g2.a, 2.) * g1.r + .8 * pow(g2.b, 3.) * g1.r) * smoothstep(1., .5, abs(p.z)) * (.12 + .88 * exp(-dot(p.xy - stars[0].xy, p.xy - stars[0].xy) * .55));`;
export const options = { haze: 0.34 };
