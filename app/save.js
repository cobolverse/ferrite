// The works, as text, and back: so that they are still there tomorrow. The ground comes back from
// its seed; what was built, what is on the belts and in every machine, and what the Machine Room
// holds are written out as they are.
import { newWorks, place, applyBook } from "./sim.js";
import { NEEDS } from "./cpu.js";

export const SAVE_KEY = "ferrite save";
const FLOOR = NEEDS.PLANT.filter((k) => k.startsWith("M_"));

export function freeze(s) {
  const L = s.plant.L;
  return JSON.stringify({
    v: 1, seed: s.seed, time: s.time, ticks: s.ticks, over: s.over, done: [...s.done], built: s.built, edits: s.edits ?? 0,
    trees: [...s.trees.keys()], stock: [...L.STOCK], made: [...L.MADE_SO_FAR], delivered: [...s.delivered],
    ents: [...s.ents.values()].filter((e) => e.kind !== 9).map((e) => ({
      kind: e.kind, x: e.x, z: e.z, dir: e.dir, items: e.items, hold: e.hold, from: e.from, turn: e.turn, carry: e.carry, left: e.left,
      m: e.slot >= 0 ? Object.fromEntries(FLOOR.map((k) => [k, L[k][e.slot]])) : null,
    })),
  });
}

export function thaw(text, cobol) {
  const d = JSON.parse(text);
  if (d.v !== 1) throw new Error("This save is from another version of the works.");
  const s = newWorks({ seed: d.seed }, cobol);
  const L = s.plant.L;
  s.done = new Set(d.done);
  applyBook(s);
  for (const e of d.ents) {
    const x = place(s, e.kind, e.x, e.z, e.dir, { free: true });
    if (!x) continue;
    if (e.items) x.items = e.items;
    if (e.hold !== undefined) Object.assign(x, { hold: e.hold, from: e.from, turn: e.turn });
    if (e.carry) Object.assign(x, { carry: e.carry, left: e.left });
    if (e.m && x.slot >= 0) for (const [k, v] of Object.entries(e.m)) L[k][x.slot] = v;
  }
  const keep = new Set(d.trees);
  for (const k of [...s.trees.keys()]) if (!keep.has(k)) s.trees.delete(k);
  L.STOCK.set(d.stock); L.MADE_SO_FAR.set(d.made); s.delivered.set(d.delivered);
  Object.assign(s, { time: d.time, ticks: d.ticks, over: d.over, built: d.built, edits: d.edits });
  s.version = (s.version ?? 0) + 1;
  return s;
}
