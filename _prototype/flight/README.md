# The nebula flight

A test, for this computer only: drifting through a nebula instead of looking at a picture of one.
Nothing of it is in the site yet.

```
node _prototype/flight/serve.mjs
```

Then open http://localhost:3100. The page itself is not a file, it only exists inside the little
server. And the folder begins with an underscore: GitHub leaves out everything that does when it
publishes the site. So no visitor can get here.

## The page

| Control | What it does |
| --- | --- |
| Speed, brightness | Change at once. |
| Density | More or less dust. The world is worked out anew when you let go. |
| To the next veil | Goes to just before the next cloud that we fly through. |
| Jump to | A moment of the flight. The same moment always looks the same. |
| Page text (T) | Puts a page of the site over it, to judge how well it can be read. |

H hides the panel, space pauses. All of it also works in the address, for example
`?t=40&text=1&panel=0&pause=1`. `&seed=5` is another nebula, `&sharp=1` turns the automatic
sharpness off.

## How it works

The dust is a real volume, not a set of pictures: a place in space goes in, how dense the dust is
there comes out. Everything is made on the visitor's own device. Nothing has to be downloaded, and
it never ends or repeats.

1. **The world** (`world.js`): where the way goes, where the banks of dust are left and right of it,
   where the stars are that light them, and where a veil hangs across the way. From one number, the
   seed.
2. **The dust** (`dust.js`): the shape of the banks and how much starlight gets to each place, worked
   out in slices some way ahead of us. Coarse far away, fine close by.
3. **The light** (`light.js`): rays through the dust. Bright thin edges towards a star, glowing gas
   behind them, dark bodies, shadows. The finest folds and fibres are added here. Only every second
   point of a picture gets a ray, like the black fields of a chessboard. The others follow from their
   neighbours, and nobody can tell.
4. **The flight** (`flight.js`): draws whole pictures for places a little ahead of us, a small tile
   at a time, and develops each one when it is finished, as photos of real nebulae are.
5. **To the screen** (`show.js`): every point of a picture knows how far away it is. So in each frame
   the last and the next picture are moved to where we really are, near things more than far ones,
   and fade into each other. Stars and the veil right in front of us are drawn live.

`graphics.js` is the thin layer over WebGL 2, `serve.mjs` and `page.mjs` are the test page.

## Why like this

Two ways were tried against each other. Clouds drawn beforehand, cut into 32 slices, cost almost
nothing, but turned blurry and fell apart into slices as soon as one came close. A volume worked out
live looked right from everywhere, but one picture took about 200 ms, far too long for every frame.

This is the mix: the look of the live volume, for close to the price of the slices.

## Staying smooth

The flight measures how long its own work takes, and how much time there is from one frame to the
next. New pictures only get what is left of that, spread evenly by how long each tile will take, and
a tile that takes too long is drawn in two halves. If the time is not enough, the pictures get a
little softer, but no frame comes late.

Other programs may need the graphics chip too. When frames come late because of that, the flight does
less for a while.

Measured on a laptop with Intel Arc graphics (Core Ultra 5 125H) at 120 frames a second, so there are
8.3 ms for each frame. The last column is how much of its time the graphics chip was busy.

| Screen | To the screen | New pictures | Frames on time | Longest gap | Sharpness | Busy |
| --- | --- | --- | --- | --- | --- | --- |
| 1280 × 720 | 1.9 ms | 1.5 ms | 960 of 960 | 8.8 ms | 1.08 | 41 % |
| 1440 × 900 | 2.3 ms | 2.2 ms | 960 of 960 | 8.7 ms | 1.03 to 1.08 | 54 % |
| 1920 × 1080 | 2.5 ms | 2.2 ms | 960 of 960 | 9.4 ms | 0.99 to 1.08 | 56 % |
| 2880 × 1800 | 3.8 ms | 1.9 ms | 960 of 960 | 8.8 ms | 0.73 to 0.92 | 68 % |

Sharpness 1 means one point of a picture for each point of the screen. The first view is there after
about three seconds, and after five or six the very first time, when the browser still has to build the
programs.

## Changing the look

`LOOKS` in `flight.js` has all of it. The ones that matter most:

| Name | What it does |
| --- | --- |
| `calm`, `eye` | How bright a picture is on the whole, and how much the camera evens that out. |
| `rim`, `skin` | How bright and how thin the lit edges are. |
| `dark` | How much light there is in the shadows. |
| `veils` | How dense the veils are. How often they come is in `world.js`. |
| `more`, `alike` | How strongly a picture gets developed. Too much of it looks like carved stone. |

`SPEED` is how fast we fly. `LOAD` and `BUSY` are how much of the graphics chip's time the new
pictures and everything together may take. Lower them for a cooler laptop and softer pictures.
