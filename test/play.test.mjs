// Whole shifts, with no browser: the foreman plays the works with the real COBOL, from the first
// bore to IPL. They have to get there on any ground in under forty minutes of the works' time; a
// save has to load back to the same works; the same ground is the same shift; and a cell built by
// hand, the way the page builds it, has to bring beads home.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorks, tick, run, place, outTile, oreUnder, stockOf, study, studyState, priceOf, at } from "../app/sim.js";
import { createForeman } from "../app/autopilot.js";
import { freeze, thaw } from "../app/save.js";
import { MACHINE, ITEM } from "../app/rules.js";
import { compileRule } from "../app/cpu.js";
import { read, rules, ruleBooks } from "./sources.mjs";

function shift(seed, minutes = 40) {
  const s = newWorks({ seed }, rules()), f = createForeman(s);
  for (let t = 0; t < minutes * 60 * 2 && !s.over; t++) { f.act(); run(s, 0.5); }
  return s;
}

test("the foreman boots the mainframe on any ground", () => {
  for (const seed of ["test", "alpha", "bog 812", "quarry 4"]) {
    const s = shift(seed);
    assert.ok(s.over, `on ${seed} the works did not boot in forty minutes (studied ${[...s.done]})`);
    assert.ok(s.done.has(12) && s.done.size >= 10, `${seed}: ${s.done.size} studies`);
    assert.ok(s.delivered[ITEM.MODULE] >= 20, `${seed}: ${s.delivered[ITEM.MODULE]} frame modules`);
    console.log(`${seed}: IPL at ${(s.over.time / 60).toFixed(1)} min, ${s.machines.length} machines, ${s.belts.length} belts`);
  }
});

test("the same ground is the same shift", () => {
  const a = shift("same", 6), b = shift("same", 6);
  assert.equal(freeze(a), freeze(b));
});

test("a saved shift loads back to the same works", () => {
  const s = newWorks({ seed: "save" }, rules()), f = createForeman(s);
  for (let t = 0; t < 8 * 60 * 2; t++) { f.act(); run(s, 0.5); }
  const text = freeze(s), back = thaw(text, rules());
  assert.equal(freeze(back), text);
  run(s, 60); run(back, 60);
  assert.equal(freeze(back), freeze(s));
});

test("a cell built by hand brings beads home", () => {
  const s = newWorks({ seed: "hand" }, rules());
  let bore = null;
  for (let r = 6; r < 40 && !bore; r++) for (let z = 48 - r; z <= 48 + r && !bore; z++) for (let x = 48 - r; x <= 48 + r && !bore; x++) {
    if (oreUnder(s, x, z).ore === ITEM.MAGNETITE && oreUnder(s, x, z).share > 0.75) bore = place(s, MACHINE.BORE, x, z, 1);
  }
  assert.ok(bore, "no magnetite to bore");
  const kiln = place(s, MACHINE.KILN, ...outTile(bore), 1);
  assert.ok(kiln, "the kiln would not go under the chute");
  // A belt from the kiln's mouth to the Machine Room: down, then across.
  let [x, z] = outTile(kiln);
  const room = [...s.ents.values()].find((e) => e.kind === MACHINE.ROOM), tx = room.x + 3;
  while (!at(s, x, z) || at(s, x, z).kind !== MACHINE.ROOM) {
    const dir = x < tx ? 0 : x > tx ? 2 : z < room.z ? 1 : 3;
    assert.ok(place(s, MACHINE.BELT, x, z, dir), `no belt at ${x},${z}`);
    x += [1, 0, -1, 0][dir]; z += [0, 1, 0, -1][dir];
  }
  const before = stockOf(s, ITEM.BEAD);
  run(s, 60);
  assert.ok(s.delivered[ITEM.BEAD] >= 25, `${s.delivered[ITEM.BEAD]} beads in a minute`);
  assert.equal(stockOf(s, ITEM.BEAD), before + s.delivered[ITEM.BEAD]);
});

test("RECIPES is the book: change it and the works follow", () => {
  const r = rules(), s = newWorks({ seed: "book" }, r);
  assert.equal(priceOf(s, MACHINE.BELT).cost[0].count, 1);
  const dearer = compileRule("RECIPES", read("cobol/RECIPES.cbl").replace(/(01 PRICES +COMP-1 VALUE )1\./, "$12."), ruleBooks());
  const t = newWorks({ seed: "book" }, { ...r, RECIPES: dearer });
  assert.equal(priceOf(t, MACHINE.BELT).cost[0].count, 2);
  // Weaving can't be studied on the first morning, and can once the Machine Room has enough.
  assert.equal(studyState(s, 1), "open");
  s.plant.L.STOCK[ITEM.BEAD - 1] = 200; s.plant.L.STOCK[ITEM.WIRE - 1] = 200;
  assert.ok(study(s, 1));
  assert.equal(studyState(s, 1), "done");
  for (let i = 0; i < 60; i++) tick(s);
});
