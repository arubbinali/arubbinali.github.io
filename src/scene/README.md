# The living scene

The background of the main page: one continuous shot, driven by scroll, that goes from dust
through a spiral and a flash to the directory, and all the way back again.

## The shot

There is one world and one camera, and the same grains all the way: the line of dust is what
winds up into the spiral. One unit of scroll (`p` in `timeline.js`) is about one screen.

| `p` | What happens |
| --- | --- |
| 0 – 0.3 | Home. White dust, spun into a thin vertical thread with ribbons like silk around it. It leaves room for the words. |
| 0.3 – 1.3 | Gravity winds the line up, the inside faster than the outside, into a spiral. At first the camera leans, from about 1 on it looks at the spiral straight on: it is round, and its turns get closer by the same share each until the two arms meet in the middle (`coil`). It gets slower and slower and never closes into a disc (`wound`). |
| 1.3 – 2.3 | The flash. A nebula flares up behind the spiral, its bright rims first, until everything is white, and the picture turns into its own negative, ink on paper. The dust is gone behind it (`CLEAR`). Then the dark comes back from the middle, first between the clouds. The words over it change along (`data-tone`), each when the light behind it does. |
| 2.4 | The directory: only the nebula is left behind the list of pages. |

The page always opens on the dust, also after a reload and on the way back from another page.

## The files

| File | What it does |
| --- | --- |
| `timeline.js` | The shot as numbers over scroll: camera, winding, flash, chapters. Start here to change the timing. |
| `stage.js` | The link to the page: scroll, pointer, pausing, which kind of scene to show, starting and stopping it. |
| `index.js` | The scene itself: builds everything, and draws one picture. |
| `particles.js` | Where each grain is at a given scroll position and time. |
| `paper.js`, `post.js` | Where the picture is a negative during the flash, and where it stays quiet behind the words. Glow and film curve. |
| `nebula.js` | How the nebula moves, and where the stars are: for the scene and for all other pages. |
| `cosmos.js` | The nebula in the scene, and in the flash. |
| `noise.js`, `random.js` | Textures drawn once at the start, and random numbers. |
| `quality.js` | How much the device can do. |
| `build.js` | Builds the shaders in the background, so the page stays free. |

The page's side of it is in `src/components`: `LivingScene`, `SceneGuide` (chapter marks, the scroll
button, the way to the directory) and `Directory` (the list, the path and the tree). What the
directory lists comes from `src/data/places.mjs`, which reads the same lists as the pages themselves:
a new project, certificate or game is in it by itself.

The other pages do not run any of this, only the same nebula (`src/components/SiteSky.jsx`).

## Light and dark

`src/theme/ink.js` draws the change for the whole site: drops of ink that fall on the page and
soak through it, in one canvas on top that turns around the colours below it. The page changes
its own colours when everything is covered, all at once, so that nothing can be seen of it.
The scene does the same in `turnTo`. On the main page light mode has colours of its own; every
other page is its own negative (`theme.css`), and pictures get theirs back with `as-taken`.

## The particles

A grain's place is a function of its number, the time and the scroll position, never of the
picture before. That is why the scene plays backwards perfectly, and why no frame rate can
make it drift. Weight comes from giving each grain its own delay and from running the scroll
position through springs. Each one is drawn as a stroke from where it was a moment ago to
where it is now.

The dust has three kinds of grains (`seatOf`): the fibres of the thread, the ribbons and the
loose powder. On fibres and ribbons a grain is drawn as a short stroke along its own fibre,
just long enough (`u.hair`) to meet the next one. That is why few grains look like silk too.

Each ribbon has 64 strands, and each strand up to four threads that come apart and run together
again. At home a stroke is not drawn as a line but as a row of fine points, a little beside each
other, most of them faint and a few bright (`u.points`, in the last shader of `particles.js`). So
one grain stands for five or six points, and even the lowest rung shows fine dust. What has come
off the threads is scattered the same way. While the dust is wound up, the points close into lines.

## The words

`Stage.tint` knows where the words are and tells the scene. Behind them the light is a little
calmer.

## The picture

compute → grains, nebula and stars, added up as light → glow → film curve, grain. Everything is grey;
the one accent colour, the site's teal, belongs to the page and what is pointed at on it.

## Quality

Nothing is guessed from the device's name. Before anyone sees the scene it is drawn a few
times and timed, which picks one of ten rungs (`RUNGS`) from 65,536 grains to 1,048,576. After
that the pace is watched, and it moves up or down a rung. When something else on the computer was
in the way, it is back within seconds: each rung remembers for itself how often it was too much.
The picture always has as many points as the screen: what is given up first is grains, and only
the weakest devices get fewer points.

| Kind | Who gets it |
| --- | --- |
| `live` | Everybody else. WebGPU, or WebGL 2 where there is none. Phones have their own framing and fewer grains. |
| `still` | Whoever asked their device for less motion: one still per chapter, with soft fades. Also for devices that are far too slow. |
| `flat` | No graphics card at all: the picture `src/assets/scene-poster.webp`, and the directory as a page. |

The scene rests while the tab is hidden. Behind the terminal it moves on, dimmed. It outlives
the main page by two minutes, so whoever comes back finds it at once.

## Working on it

A running scene cannot take over new code, so after a change in this folder the page loads
again by itself. In development `window.doaorStage` is the stage: `doaorStage.scene.still({ p: 0.8 })`
draws one exact moment.

## The nebula

Dust in space, lit by stars hidden in it. That takes a graphics card seconds to work out, so it is
done beforehand: `node scripts/sky/make.mjs` draws it in 3D (`form.mjs` says what it looks like) and
puts it into `src/assets/sky`, cut into three layers with the distance of every point in them.

With that it moves like something that is really there. Whoever looks at it drifts slowly past
(`wander`), and what is near goes by faster than what is far away. The dust itself billows a little,
and its light comes and goes. None of it repeats, and every visit begins differently. The stars are
points of their own, behind all of it, and some of them twinkle. The scene draws this in
`cosmos.js`, all other pages in a worker (`src/components/sky.worker.js`), so scrolling never waits
for it. With reduced motion, and until it runs, there is a still of the same picture.

## Words of dust

All headings, the intro and the word doaor are dust, drawn by `src/dust`: `grains.js` says where the
grains lie, `flock.js` how they move, `press.js` draws them in `letters.worker.js`, and `heading.js`
ties them to a heading. The intro (`src/components/intro.jsx`) plays once per tab on whichever page
somebody comes to, and its dust becomes the heading of that page.

The password for the locked pages is changed with `npm run password -- "a new one"`.
