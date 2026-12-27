// RECIPES and PLANT run on the CPU, as JavaScript that cobgl made from the COBOL. A half-typed
// loop may never end, and on the page that would freeze the works, so a new version is first run
// on a sample, with its loops counted, and only takes over if it comes back.
import { compile } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";

/** What the page reads and writes in each program's LINKAGE SECTION. */
export const NEEDS = {
  RECIPES: ["RECIPE_COUNT", "RECIPE_MACHINE", "RECIPE_SECONDS", "RECIPE_OUT", "RECIPE_OUT_COUNT", "RECIPE_IN_1", "RECIPE_IN_1_COUNT", "RECIPE_IN_2", "RECIPE_IN_2_COUNT",
    "RECIPE_IN_3", "RECIPE_IN_3_COUNT", "RECIPE_STUDY", "STUDY_COUNT", "STUDY_AFTER", "STUDY_ITEM_1", "STUDY_COST_1", "STUDY_ITEM_2", "STUDY_COST_2", "STUDY_ITEM_3",
    "STUDY_COST_3", "STUDY_GIVES_1", "STUDY_GIVES_2", "STUDY_BETTER", "STUDY_BY", "PRICE_ITEM_1", "PRICE_COST_1", "PRICE_ITEM_2", "PRICE_COST_2", "PRICE_POWER",
    "PRICE_STUDY", "STARTING_STOCK"],
  PLANT: ["TICK_SECONDS", "WIND", "MACHINE_COUNT", "M_KIND", "M_RECIPE", "M_PROGRESS", "M_HELD_1", "M_HELD_2", "M_HELD_3", "M_MADE", "M_GROUND", "M_FUEL",
    "M_WORKING", "STOCK", "MADE_SO_FAR", "BORE_SPEED", "KILN_SPEED", "LOOM_SPEED", "VANE_SPEED", "POWER_MADE", "POWER_WANTED", "POWER_SHARE"],
};
export const RULES = ["RECIPES", "PLANT"];
export const RULE_BOOKS = ["THINGS", "BOOK"];

/** Compile a rule program: its JavaScript, and a way to make a fresh copy with its own storage. */
export function compileRule(name, source, books) {
  const made = compile(source, { target: "js", file: name, books });
  const make = () => new Function(made.code)();
  const program = make();
  for (const n of NEEDS[name] ?? []) if (!(n in program.L)) throw new Error(`The works need ${n.replaceAll("_", "-")} in the LINKAGE SECTION of ${name}.`);
  return { name, make, dials: made.dials, code: made.code };
}

/** A sample: RECIPES writes its book, and PLANT runs a few machines from it. */
function trial(programs) {
  const R = programs.RECIPES?.make() , P = programs.PLANT?.make();
  if (R) R.RUN();
  if (P) {
    const L = P.L;
    if (R) for (const k of NEEDS.RECIPES) copyField(R.L, L, k);
    Object.assign(L, { TICK_SECONDS: 0.1, WIND: 1, MACHINE_COUNT: 5, BORE_SPEED: 1, KILN_SPEED: 1, LOOM_SPEED: 1, VANE_SPEED: 1 });
    [9, 2, 3, 4, 7].forEach((k, i) => { L.M_KIND[i] = k; L.M_RECIPE[i] = [0, 1, 5, 8, 5][i]; L.M_GROUND[i] = 1; L.M_HELD_1[i] = 8; L.M_HELD_2[i] = 8; });
    L.STOCK[4] = 10;
    for (let i = 0; i < 40; i++) P.RUN();
  }
}
export function copyField(from, to, k) {
  const a = from[k], b = to[k];
  if (a && typeof a === "object" && b && typeof b === "object") { b.fill(0); b.set(a.length > b.length ? a.subarray(0, b.length) : a); }
  else if (typeof a === "number" && k in to) to[k] = a;
}

/** Compile a rule program, and make sure it gets to its GOBACK: the trial runs a copy whose every
 *  loop counts its turns, and stops it after twenty million, as a loop that never ends would go. */
export function checkedRule(name, source, books, others = {}) {
  const made = compileRule(name, source, books);
  const counted = made.code.replace(/for \(;\s*;/g, "for (; $tick();").replace(/for \(; (?!\$tick)/g, "for (; $tick() && ").replace(/while \(/g, "while ($tick() && ");
  const never = `${name} never gets to its GOBACK.`;
  let turns = 0;
  const $tick = () => { if (++turns > 2e7) throw new Error(never); return true; };
  trial({ ...others, [name]: { make: () => new Function("$tick", counted)($tick) } });
  return made;
}
