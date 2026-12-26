# The films about the projects

Every picture of a film is calculated here, from photographs of the real program. Nothing is recorded from a screen, so nothing can stutter, and one drawing gives every size.

```powershell
node scripts/film/make.mjs mysql            # the whole film, into public/demos
node scripts/film/make.mjs mysql 1.5 7 12.3 # only the pictures at these seconds
```

| File | What it does |
| --- | --- |
| `make.mjs` | Opens Chrome, lets the page draw and writes the files. Their quality is set at the top. |
| `gl.js`, `draw.js` | The drawing tools: windows, letters, dust, shadows, the clouds of the site, and the lens that everything is seen through. |
| `pack.js` | The encoder, and the MP4 file around what it makes. |
| `mysql/film.js` | The film of the Query Visualizer: when things happen, where the camera is, what is said. |
| `mysql/cut/` | The pieces that it is put together from. |
| `mysql/record/` | Photographs the program again, if it has changed (`record.py` says how). |

**How a picture is made.** `picture(t)` draws the second `t` in linear light. It draws each picture many times, at slightly different moments while the shutter is open, and adds them up. That gives the soft movement of a real camera, and smooth edges. The last step adds the glow of bright things and turns light into colours.

**The film in the page.** `src/demos/films.js` lists the files, the picture before the start, and the parts that can be chosen below the film. The player (`src/demos/Film.jsx`) takes the sharpest file that the device plays without effort, and changes to the small one if the line is too slow. After a change in the timing, the parts have to be changed there too: they are `parts` in `film.js`.

**Colours in H.264.** The encoder of the graphics card leaves very small mistakes in the colour alone, and they add up to purple clouds where dust flies. `lean` in `make.mjs` moves the colours the other way by the same amount.
