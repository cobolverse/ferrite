# Working on Ferrite

- The page is static: `index.html` imports `app/main.js`, which compiles `cobol/` with the vendored cob3d and cobgl.
- The works are plain JS state (`app/sim.js`); `app/save.js` freezes them to localStorage. Belts move at 60 ticks a
  second in JS; `PLANT.cbl` runs every sixth tick. Anything random goes through `world.js`'s seeded `random()`.
- `RECIPES.cbl` and `PLANT.cbl` run on the CPU through cobgl's js target; their tables arrive as typed arrays. The
  names the page reads are listed in `app/cpu.js` NEEDS.
- COBOL lines stay within column 72. Reserved words (UP, SPACE) break the build. OCCURS subscripts start at 1, so
  shape n's SHAPE-RANGE is n + 1.
- Before a PR: `npm test`, then `sh site/build.sh _site && node site/check.mjs _site`. CI also plays it on Direct3D 11.
- `tools/look.mjs` draws the works without a GPU (no shadows); use it to look before pushing.
- Engine changes belong in cobolverse/cob3d; re-vendor after they merge and update `vendor/cob3d/VERSION`.
