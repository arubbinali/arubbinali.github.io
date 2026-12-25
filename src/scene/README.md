# The living scene

The background of the main page: one continuous shot, driven by scroll, that goes
dust → black hole → galaxy, and all the way back again.

## The shot

There is one world and one camera. Everything happens around the origin, in units of the
black hole's radius (`r_s = 1`), so no form is ever swapped for another: the same grains get
rearranged. One unit of scroll (`p` in `timeline.js`) is one screen.

| `p` | Chapter | What happens |
| --- | --- | --- |
| 0 – 0.4 | Dust | White dust, spun into a thin vertical thread with ribbons like silk around it. It leaves room for the words. |
| 0.4 – 1.9 | | Gravity draws it tight and winds it up, the inside faster than the outside, into two arms and then into a disc. |
| 1.9 – 3.1 | Black hole | The camera swings low over the disc. The hole bends the light around itself. |
| 3.1 – 3.85 | | The camera backs away. Hole and disc close in, and the grains travel out along two spiral arms. At 3.85 (`SWAP`) the traced picture changes from the hole to the galaxy; both show only sky then. |
| 3.72 – 4.68 | | The flash. The light in the middle is so strong that the picture turns into its own negative, ink on paper, and the dark comes back from the middle. The words over it turn dark too (`data-tone`). |
| 3.85 – 5 | Galaxy | The grains settle into a galaxy. The named stars are the pages of this site. |

## The files

| File | What it does |
| --- | --- |
| `timeline.js` | The shot as numbers over scroll: camera, disc, colours, chapters. Start here to change the timing. |
| `stage.js` | The link to the page: scroll, pointer, pausing, which kind of scene to show, starting and stopping it. |
| `index.js` | The scene itself: builds everything, and draws one picture. |
| `particles.js` | Where each grain is at a given scroll position and time. |
| `hole.js`, `lens.js` | The traced black hole, and the same bending of light for the grains around it. |
| `galaxy.js`, `stars.js` | The galaxy, and the named stars with the lines between them. |
| `paper.js`, `post.js` | Where the picture is a negative, during the flash before the galaxy, and where it stays quiet behind the words. Glow and film curve. |
| `noise.js`, `random.js` | Textures drawn once at the start, and random numbers. |
| `quality.js` | How much the device can do. |
| `build.js` | Builds the shaders in the background, so the page stays free. |

The page's side of it is in `src/components`: `LivingScene`, `SceneGuide` (chapter marks and
small type, the scroll button), `StarMap` (names, cards and the directory) and `BreathingControl`. The pages
and projects come from `src/data/galaxy.mjs` and `src/data/works.mjs`.

## The particles

A grain's place is a function of its number, the time and the scroll position, never of the
picture before. That is why the scene plays backwards perfectly, and why no frame rate can
make it drift. Weight comes from giving each grain its own delay and from running the scroll
position through springs. Each one is drawn as a stroke from where it was a moment ago to
where it is now.

There are two compute programs, one for the dust and one from the disc on, and usually only
one of them runs. As a single program it took the graphics driver seconds to build.

The dust has three kinds of grains (`seatOf`): the fibres of the thread, the ribbons and the
loose powder. On fibres and ribbons a grain is drawn as a short stroke along its own fibre,
just long enough (`u.hair`) to meet the next one. That is why few grains look like silk too.

## The black hole

`hole.js` follows each pixel's light through `u″ = 3⁄2 r_s u² − u`, the path of light around
a black hole, and shades the gas wherever that path crosses the disc. So the disc's far side
shows above and below the shadow, the photon ring is there, and the side that moves toward
the camera is brighter (relativistic beaming and redshift).

## The galaxy

Seen from above it is one map, drawn at the start: light, dust and young stars. Each pixel
looks through it at a few heights, so the dust sinks into the disc. The finer clouds, the
threads of dust and the faint stars are worked out on the spot (`near` in `galaxy.js`), so
they stay sharp when the camera flies to a star.

The galaxy keeps turning. The named stars (`stars.js`) sit where they never drift behind the
buttons, however long somebody stays. `arrange` in `StarMap.jsx` gives every name a free place
next to its star, the most important ones first; one that has to change sides goes out and
comes back there. A name can be pressed just like its star.

## The words

`Stage.hush` knows where the words are and tells the scene. Behind them the light is a little
calmer.

## The picture

compute → traced picture (hole or galaxy) → grains, stars and lines on top, added up as light
→ glow → film curve, grain. Everything is grey; the one accent colour, the site's
teal, is only used for the star that is pointed at and its lines.

The hole is the most expensive part, so on most devices it is traced smaller than the rest
and enlarged with care: smoothed along its streaks, sharpened across them (the ground in
`index.js`). The galaxy gets a finer picture of its own.

## Quality

Nothing is guessed from the device's name. Before anyone sees the scene it is drawn a few
times and timed (`tryOut`), which picks one of nine rungs from 65,536 grains to 1,048,576.
After that `Pace` watches how evenly the pictures come and how long the graphics card works,
and moves up or down a rung. It aims at 60 pictures per second.

The dust has a ladder of its own (`DUST`). While there is nothing but dust, nothing is traced,
and all of that time goes into more grains and a picture as sharp as the screen. Where the
dust ends (`p` near 1) the extra grains have already faded out.

| Kind | Who gets it |
| --- | --- |
| `live` | Everybody else. WebGPU, or WebGL 2 where there is none. Phones have their own framing and fewer grains. |
| `still` | Whoever asked their device for less motion: one still per chapter, with soft fades. Also for devices that are far too slow. |
| `flat` | No graphics card at all: the picture `src/assets/scene-poster.webp`, and the pages as a list. |

The scene rests while the tab is hidden. Behind the terminal it moves on, dimmed. It outlives the main page by
two minutes, so whoever comes back finds it at once.

## Working on it

A running scene cannot take over new code, so after a change in this folder the page loads
again by itself. In development `window.doaorStage` is the stage: `doaorStage.scene.still({ p: 2.5 })`
draws one exact moment.
