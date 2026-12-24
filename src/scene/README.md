# The living scene

The background of the main page: one continuous shot, driven by scroll, that goes
dust → eye → black hole → collapse → galaxy and back again.

## The shot

There is one world and one camera. Everything happens around the origin, in units of
the black hole's radius (`r_s = 1`), so forms never swap: they get rearranged.

| Chapter | What happens |
| --- | --- |
| Dust | White dust settles into a thin vertical line: a closed eye, seen on its side. |
| Eye | The camera rolls a quarter turn while the lids part. White floods out through the opening, so white dust becomes black ink. The iris stays a window onto the black world. |
| Black hole | The camera falls into the pupil. The iris fibres start to orbit; the inside runs faster than the outside, which winds them into the accretion disc. The pupil is now the shadow. The camera swings low over the disc. |
| Collapse | The disc spins up, lifts off its plane along a Rössler attractor, and falls to a point. |
| Galaxy | The point bursts and settles into a galaxy. The bright stars are the site's own pages and projects. |

## The particles

A particle's place is a function of its number, the time and the scroll position, never
of the frame before. That is why the scene plays backwards perfectly and why no frame
rate can make it drift. Weight comes from giving each particle its own delay and from
running the scroll position through springs.

- A worker prepares the targets once: eye drawing, attractor paths, galaxy, light-bending table.
- A compute pass places every particle and the start of its motion trail.
- Particles add up in a floating point buffer as *light* and *ink*; the final pass turns
  light into white on black, and ink into black on paper.

## The black hole

`hole.js` traces each pixel's light path by integrating `u'' = 3/2 r_s u² − u`, the
Schwarzschild photon orbit, and shades the gas wherever the path crosses the disc:
Doppler beaming, gravitational redshift, two images of the disc and the photon ring.
Particles near the hole go through the same bending, from a table in `lens.js`.

## Quality levels

| Level | Particles | Tracer | For |
| --- | --- | --- | --- |
| ultra | 1,048,576 | full resolution | desktop graphics cards |
| high | 524,288 | full resolution | good laptops |
| medium | 262,144 | 3/4 resolution | average laptops |
| low | 131,072 | 1/2 resolution | old laptops, WebGL 2 |
| phone | 98,304 | 1/2 resolution, portrait framing | touch screens |

`quality.js` picks a level from what the device reports, then watches the frame time and
trades resolution and particles for speed. With reduced motion the scene draws one still.
