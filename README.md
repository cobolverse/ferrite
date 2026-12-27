# Ferrite

A factory-building game where the works, the recipes and every pixel are COBOL, built on
[cob3d](https://github.com/cobolverse/cob3d). Out in a quiet basin, you bore ore out of the ground, fire it in kilns,
belt it home to the Machine Room, weave it into core memory on looms, and boot the first mainframe.

**Play it: [cobolverse.github.io/ferrite](https://cobolverse.github.io/ferrite/)**

![The works at fourteen minutes: bores and kilns round the Machine Room, belts, looms and windvanes](docs/card.jpg)

## The game

Four ores lie in the basin: black **magnetite**, green **malachite**, clear **quartz** and brown **peat**. A **bore**
stands on ore and drops it out of its chute. Put a **kiln** under the chute and it fires what falls in: magnetite into
ferrite beads, malachite into wire, quartz into glass. Lay **belts** from the kilns to the **Machine Room**, which takes
in everything and is the store you build and study from.

**Studies** cost what the Machine Room holds and open up more. Weaving gives you **looms** and **readers**: a reader by
the Machine Room's wall reads one thing back out onto a belt, and a loom weaves what its belts bring into core planes,
valves, gate boards and frame modules. Every machine but a belt wants power: the Machine Room makes some,
**windvanes** make more as the wind rises and falls, and a **dynamo** burns peat. **Forks** deal a belt three ways and
**bridges** let belts cross. The last study, **IPL**, boots the mainframe and ends the shift.

| Machine | Size | What it does |
| --- | --- | --- |
| Bore | 2×2 | Stands on ore and brings it up, faster on richer ground |
| Kiln | 2×2 | Fires one ore into beads, wire or glass |
| Loom | 3×3 | Weaves up to three things into one, by the recipe you set |
| Reader | 1×1 | By the Machine Room: reads one kind of thing out onto a belt |
| Windvane | 1×1 | Power from the wind |
| Dynamo | 2×2 | Burns peat for a lot of power, only as hard as the works need |
| Fork, Bridge | 1×1 | Split a belt three ways; cross one belt over another |

There are no arms between belts and machines: a belt pointing into a machine feeds it, and a machine sends what it
makes out of the side it faces. A foreman can build for you (Options), and builds the works behind the title.

![Close by the Machine Room: looms fed by readers, a bore dropping ore into its kiln](docs/works.jpg)

Controls: number keys choose what to build, drag to lay belt, R turns it, X takes things up, right click cancels or
takes up. Drag the ground to look round, right-drag to turn the view, wheel or pinch to zoom, WASD and Q/E from the
keyboard. T opens the studies, C the COBOL, Space pauses and F runs faster. On a phone, tap the build bar and the
ground.

## Everything is COBOL

The programs in `cobol/` are compiled by [cobgl](https://github.com/cobolverse/cobgl) when the page loads. The COBOL
button opens each one: edit a line or drag a dial and the works, or the next frame, run your version.

| Program | What it does |
| --- | --- |
| `RECIPES.cbl` | The book of the works: every recipe, every study and what it opens, every machine's price and power, the first morning's stock |
| `PLANT.cbl` | Ten times a second: adds up the power, and runs every bore, kiln, loom, reader and dynamo |
| `PAINT.cob` | Paints every machine, belt, tree and thing on a belt by what it is made of, lit by the sun, under its shadow |
| `LAND.cob` | The basin: dry grass, the ore in the ground, the dark under what you build, the building grid |
| `CRAFT.cob` | Places every machine, belt, tree and item, one instanced draw per shape, for the camera and for the sun |
| `DEPTH.cob` | The sun's view of the works, for shadows |
| `DUSK.cob`, `FIELD.cob` | The sky, and the ground under it |
| `GLOWS.cob`, `FLARE.cob` | Lamps, kiln mouths, steam, the ring round what you have chosen |
| `BRIGHT.cob`, `BLUR.cob`, `FINISH.cob` | Bloom and the film |

The belts themselves, building, the foreman and the screens are JavaScript in `app/`. RECIPES and PLANT are also run
by GnuCOBOL in the tests, and have to come out the same as the browser's.

![The works at dusk, the kilns lit](docs/dusk.jpg)

## Run it

It is a static page with no build step:

```sh
python3 -m http.server   # then open http://localhost:8000/
```

`?seed=` picks the ground, `?quality=0.5` draws at half size, `?shadows=off` turns the sun's shadows off, `?play`
starts a shift straight away.

## Checks

```sh
npm test                                              # programs compile to GLSL and GnuCOBOL agree, the foreman plays to IPL
sh site/build.sh _site && node site/check.mjs _site   # plays the site in Chrome, at a desktop size and a phone's
node tools/look.mjs out.png 14 seed 960               # draws the works after 14 minutes without a GPU
```

`npm test` uses `glslangValidator` and `cobc` when they are installed. `site/check.mjs` needs `playwright-core` and a
Chrome. CI runs it on Linux with SwiftShader and on Windows with ANGLE's Direct3D 11 backend (WARP).

`vendor/cob3d` is cob3d at the commit named in `vendor/cob3d/VERSION`; engine changes go to cob3d first.

## Credits

Code under the MIT license. Fonts: Unbounded, IBM Plex Sans Condensed and IBM Plex Mono, under the SIL Open Font
License (in `app/fonts/`). Every sound is made by Web Audio as it plays; there are no recordings.
