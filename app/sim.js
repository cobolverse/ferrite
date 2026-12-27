// The works: the ground, everything built on it, the belts and what is on them. Every tick the
// belts move things along, hand them to machines and take what machines make; ten times a
// second PLANT.cbl runs every machine. What things cost, make and take is in RECIPES.cbl's book.
import { makeGround, W, H, ROOM, random } from "./world.js";
import { ITEM, MACHINE, MACHINES, BETTER, DX, DZ, STUDIES } from "./rules.js";
import { NEEDS, copyField } from "./cpu.js";

export const TICK = 1 / 60, PLANT_EVERY = 6;
export const BELT_SPEED = 1.875, GAP = 0.25;
const SLOTS = 1500;

/** The book as the page reads it, from RECIPES's LINKAGE SECTION after it has run. */
export function readBook(L) {
  const recipes = [null];
  for (let i = 0; i < L.RECIPE_COUNT; i++) {
    const ins = [];
    for (const k of [1, 2, 3]) { const it = L[`RECIPE_IN_${k}`][i], n = L[`RECIPE_IN_${k}_COUNT`][i]; if (it > 0 && n > 0) ins.push({ item: it, count: n, slot: k }); }
    recipes.push({ id: i + 1, machine: L.RECIPE_MACHINE[i], seconds: L.RECIPE_SECONDS[i], out: L.RECIPE_OUT[i], outCount: L.RECIPE_OUT_COUNT[i], ins, study: L.RECIPE_STUDY[i] });
  }
  const studies = [null];
  for (let i = 0; i < L.STUDY_COUNT; i++) {
    const cost = [];
    for (const k of [1, 2, 3]) { const it = L[`STUDY_ITEM_${k}`][i], n = L[`STUDY_COST_${k}`][i]; if (it > 0 && n > 0) cost.push({ item: it, count: n }); }
    studies.push({ id: i + 1, after: L.STUDY_AFTER[i], cost, gives: [L.STUDY_GIVES_1[i], L.STUDY_GIVES_2[i]].filter((g) => g > 0), better: L.STUDY_BETTER[i], by: L.STUDY_BY[i] || 1, ...(STUDIES[i + 1] ?? { name: `Study ${i + 1}`, what: "" }) });
  }
  const prices = [null];
  for (let k = 1; k <= 12; k++) {
    const i = k - 1, cost = [];
    for (const j of [1, 2]) { const it = L[`PRICE_ITEM_${j}`][i], n = L[`PRICE_COST_${j}`][i]; if (it > 0 && n > 0) cost.push({ item: it, count: n }); }
    prices.push({ cost, power: L.PRICE_POWER[i], study: L.PRICE_STUDY[i] });
  }
  return { recipes, studies, prices, start: [...L.STARTING_STOCK] };
}

/** Open new works on new ground. `cobol` holds the compiled RECIPES and PLANT. */
export function newWorks({ seed = "ferrite" } = {}, cobol) {
  const ground = makeGround(seed);
  const s = {
    seed, ground, time: 0, ticks: 0, nextId: 1, over: null, done: new Set(), cobol,
    grid: new Int32Array(W * H), ents: new Map(), belts: [], machines: [], free: [], top: 0,
    trees: new Map(ground.trees.map((t) => [t.z * W + t.x, t])), lumps: ground.lumps,
    delivered: new Float64Array(16), recent: [], built: 0, events: [],
  };
  s.plant = cobol.PLANT.make();
  applyBook(s);
  for (let i = 0; i < 16; i++) s.plant.L.STOCK[i] = s.book.start[i] ?? 0;
  place(s, MACHINE.ROOM, ROOM.x, ROOM.z, 1, { free: true });
  return s;
}

/** Run RECIPES and hand its book to PLANT: when the works open, and when either is changed. */
export function applyBook(s) {
  const R = s.cobol.RECIPES.make();
  R.RUN();
  s.book = readBook(R.L);
  for (const k of NEEDS.RECIPES) copyField(R.L, s.plant.L, k);
  boosts(s);
}

/** Put PLANT's new version in place of the old, with every machine's state carried over. */
export function swapPlant(s, made) {
  const old = s.plant.L, next = made.make();
  for (const k of NEEDS.PLANT) copyField(old, next.L, k);
  s.plant = next;
  s.cobol = { ...s.cobol, PLANT: made };
  applyBook(s);
}

export const recipe = (s, id) => s.book.recipes[id] ?? null;
export const stockOf = (s, item) => s.plant.L.STOCK[item - 1] ?? 0;
export const priceOf = (s, kind) => s.book.prices[kind] ?? { cost: [], power: 0, study: 0 };
export const can = (s, cost) => cost.every((c) => stockOf(s, c.item) >= c.count);
function pay(s, cost, sign = -1) { for (const c of cost) s.plant.L.STOCK[c.item - 1] += sign * c.count; }

/** Whether a machine can be built yet. */
export function unlocked(s, kind) {
  if (kind === MACHINE.ROOM) return false;
  const p = priceOf(s, kind), givers = s.book.studies.filter((st) => st?.gives.includes(kind));
  if (p.study && !s.done.has(p.study)) return false;
  return !givers.length || givers.some((st) => s.done.has(st.id));
}
export const recipeOpen = (s, r) => !!r && (!r.study || s.done.has(r.study));
export const recipesFor = (s, kind) => s.book.recipes.filter((r) => r && r.machine === kind && recipeOpen(s, r));

export function studyState(s, id) {
  const st = s.book.studies[id];
  if (!st) return "none";
  if (s.done.has(id)) return "done";
  if (st.after && !s.done.has(st.after)) return "locked";
  return can(s, st.cost) ? "ready" : "open";
}
export function study(s, id) {
  if (studyState(s, id) !== "ready") return false;
  const st = s.book.studies[id];
  pay(s, st.cost);
  s.done.add(id);
  boosts(s);
  s.events.push({ what: "study", id });
  if (st.better === BETTER.BOOT) { s.over = { time: s.time, built: s.built }; s.events.push({ what: "boot" }); }
  return true;
}
function boosts(s) {
  const by = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 };
  for (const id of s.done) { const st = s.book.studies[id]; if (st && by[st.better] !== undefined) by[st.better] *= st.by; }
  const L = s.plant.L;
  L.BORE_SPEED = by[1]; L.KILN_SPEED = by[2]; L.LOOM_SPEED = by[3]; L.VANE_SPEED = by[5];
  s.beltSpeed = BELT_SPEED * by[4];
}

/* ---- the ground */
const inside = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
export const at = (s, x, z) => (inside(x, z) ? s.ents.get(s.grid[z * W + x]) ?? null : null);
export const oreAt = (s, x, z) => (inside(x, z) ? s.ground.ore[z * W + x] : 0);

/** What a bore placed here would stand on: the ore most of its tiles have, and how many. */
export function oreUnder(s, x, z, size = 2) {
  const count = {};
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const o = oreAt(s, x + i, z + j); if (o) count[o] = (count[o] ?? 0) + 1; }
  let best = 0, n = 0;
  for (const [o, c] of Object.entries(count)) if (c > n) { best = +o; n = c; }
  return { ore: best, share: n / (size * size) };
}

/** The tile a machine sends things to: the middle of the side it faces, one tile out. */
export function outTile(e) {
  const k = e.size, c = Math.floor(k / 2), d = e.dir;
  if (d === 0) return [e.x + k, e.z + c];
  if (d === 2) return [e.x - 1, e.z + (k - 1 - c)];
  if (d === 1) return [e.x + (k - 1 - c), e.z + k];
  return [e.x + c, e.z - 1];
}
/** The tile of the machine, inside it, next to its out tile. */
export function chuteTile(e) { const [x, z] = outTile(e); return [x - DX[e.dir], z - DZ[e.dir]]; }

export function canPlace(s, kind, x, z, dir) {
  const m = MACHINES[kind], k = m.size;
  if (!unlocked(s, kind) && kind !== MACHINE.ROOM) return { ok: false, why: "Not studied yet." };
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
    if (!inside(x + i, z + j)) return { ok: false, why: "Off the ground." };
    if (s.grid[(z + j) * W + x + i]) return { ok: false, why: "Something is in the way." };
  }
  if (kind === MACHINE.BORE && !oreUnder(s, x, z).ore) return { ok: false, why: "A bore has to stand on ore." };
  if (kind === MACHINE.READER && !touchesRoom(s, x, z)) return { ok: false, why: "A reader has to stand next to the Machine Room." };
  const cost = priceOf(s, kind).cost;
  if (!can(s, cost)) return { ok: false, why: `Not enough in the Machine Room.`, cost };
  return { ok: true, cost };
}
function touchesRoom(s, x, z) {
  for (let d = 0; d < 4; d++) { const e = at(s, x + DX[d], z + DZ[d]); if (e?.kind === MACHINE.ROOM) return true; }
  return false;
}

export function place(s, kind, x, z, dir = 0, { free = false, recipe: r = 0 } = {}) {
  if (!free) { const c = canPlace(s, kind, x, z, dir); if (!c.ok) return null; pay(s, c.cost); }
  const m = MACHINES[kind], k = m.size;
  const e = { id: s.nextId++, kind, x, z, dir: kind === MACHINE.ROOM ? 1 : dir, size: k, slot: -1, born: s.time };
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const t = (z + j) * W + x + i; s.grid[t] = e.id; s.trees.delete(t); }
  if (kind === MACHINE.BELT) { e.items = []; s.belts.push(e); }
  else if (kind === MACHINE.FORK) { e.hold = 0; e.from = -1; e.turn = 0; s.belts.push(e); }
  else if (kind === MACHINE.BRIDGE) { e.carry = [0, 0, 0, 0]; e.left = [0, 0, 0, 0]; s.belts.push(e); }
  else {
    e.slot = s.free.length ? s.free.pop() : s.top++;
    const L = s.plant.L, i = e.slot;
    L.M_KIND[i] = kind; L.M_RECIPE[i] = 0; L.M_PROGRESS[i] = 0; L.M_HELD_1[i] = L.M_HELD_2[i] = L.M_HELD_3[i] = 0; L.M_MADE[i] = 0; L.M_FUEL[i] = 0; L.M_WORKING[i] = 0; L.M_GROUND[i] = 1;
    if (kind === MACHINE.BORE) {
      const u = oreUnder(s, x, z);
      L.M_GROUND[i] = u.share;
      L.M_RECIPE[i] = s.book.recipes.find((q) => q && q.machine === MACHINE.BORE && q.out === u.ore)?.id ?? 0;
      e.ore = u.ore;
    }
    if (kind === MACHINE.DYNAMO) L.M_RECIPE[i] = s.book.recipes.find((q) => q && q.machine === MACHINE.DYNAMO)?.id ?? 0;
    if (r) setRecipe(s, e, r);
    s.machines.push(e);
    L.MACHINE_COUNT = Math.max(L.MACHINE_COUNT, s.top);
  }
  s.ents.set(e.id, e);
  if (!free) s.built++;
  s.version = (s.version ?? 0) + 1;
  shapeBelts(s);
  return e;
}

export function remove(s, x, z) {
  const e = at(s, x, z);
  if (!e || e.kind === MACHINE.ROOM) return false;
  for (let j = 0; j < e.size; j++) for (let i = 0; i < e.size; i++) s.grid[(e.z + j) * W + e.x + i] = 0;
  pay(s, priceOf(s, e.kind).cost, +1);
  const L = s.plant.L, give = (item, n) => { if (item > 0 && n > 0) L.STOCK[item - 1] += n; };
  if (e.items) for (const it of e.items) give(it.item, 1);
  if (e.hold) give(e.hold, 1);
  if (e.carry) for (const c of e.carry) give(c, 1);
  if (e.slot >= 0) {
    const i = e.slot, r = recipe(s, L.M_RECIPE[i]);
    salvage(s, e);
    if (r && L.M_PROGRESS[i] > 0) for (const q of r.ins) give(q.item, q.count);
    if (e.kind === MACHINE.READER) give(L.M_RECIPE[i], L.M_MADE[i]);
    else if (r) give(r.out, L.M_MADE[i]);
    L.M_KIND[i] = 0; L.M_RECIPE[i] = 0; L.M_MADE[i] = 0; L.M_PROGRESS[i] = 0;
    s.free.push(i);
    s.machines = s.machines.filter((m) => m !== e);
  } else s.belts = s.belts.filter((b) => b !== e);
  s.ents.delete(e.id);
  s.version = (s.version ?? 0) + 1;
  shapeBelts(s);
  return true;
}
/** What a machine holds for its recipe goes back to the Machine Room. */
function salvage(s, e) {
  const L = s.plant.L, i = e.slot, r = recipe(s, L.M_RECIPE[i]);
  if (r && e.kind !== MACHINE.READER) for (const q of r.ins) { L.STOCK[q.item - 1] += L[`M_HELD_${q.slot}`][i]; }
  L.M_HELD_1[i] = L.M_HELD_2[i] = L.M_HELD_3[i] = 0;
}
/** Set a kiln, loom or reader to a recipe (a reader's is the item it reads). */
export function setRecipe(s, e, r) {
  if (e.slot < 0) return;
  const L = s.plant.L, i = e.slot;
  if (L.M_RECIPE[i] === r) return;
  salvage(s, e);
  if (e.kind === MACHINE.READER) { if (L.M_RECIPE[i] > 0) L.STOCK[L.M_RECIPE[i] - 1] += L.M_MADE[i]; L.M_MADE[i] = 0; }
  else { const old = recipe(s, L.M_RECIPE[i]); if (old?.out) L.STOCK[old.out - 1] += L.M_MADE[i]; L.M_MADE[i] = 0; if (L.M_PROGRESS[i] > 0 && old) for (const q of old.ins) L.STOCK[q.item - 1] += q.count; }
  L.M_PROGRESS[i] = 0;
  L.M_RECIPE[i] = r;
}
/** Turn a belt or a machine to face another way. */
export function turn(s, e, dir) {
  if (!e || e.kind === MACHINE.ROOM || e.kind === MACHINE.BRIDGE || e.dir === dir) return false;
  e.dir = dir;
  s.version = (s.version ?? 0) + 1;
  shapeBelts(s);
  return true;
}
export const recipeOf = (s, e) => (e.slot >= 0 ? s.plant.L.M_RECIPE[e.slot] : 0);

/* ---- belts */
/** Whether the entity at a tile sends things into the tile (x, z) from the way `d`. */
function feedsInto(s, x, z, d) {
  const fx = x - DX[d], fz = z - DZ[d], e = at(s, fx, fz);
  if (!e) return false;
  if (e.kind === MACHINE.BELT) return e.dir === d;
  if (e.kind === MACHINE.FORK) return e.dir === d || (e.dir + 1) % 4 === d || (e.dir + 3) % 4 === d;
  if (e.kind === MACHINE.BRIDGE) return true;
  if (e.kind === MACHINE.ROOM || e.kind === MACHINE.VANE) return false;
  const [ox, oz] = outTile(e);
  return ox === x && oz === z && e.dir === d;
}
/** A belt with nothing coming in behind it but one coming in from a side is drawn, and runs, as a bend. */
export function shapeBelts(s) {
  for (const b of s.belts) {
    if (b.kind !== MACHINE.BELT) continue;
    const back = feedsInto(s, b.x, b.z, b.dir), left = feedsInto(s, b.x, b.z, (b.dir + 1) % 4), right = feedsInto(s, b.x, b.z, (b.dir + 3) % 4);
    b.bend = !back && left !== right ? (left ? 1 : -1) : 0;
  }
}

/** Hand an item to whatever is at (x, z), coming the way `d`. True if it took it. */
export function deliver(s, x, z, item, d) {
  const e = at(s, x, z);
  if (!e) return false;
  if (e.kind === MACHINE.BELT) {
    if (e.dir === (d + 2) % 4) return false;
    const side = e.dir !== d;
    if (side && !e.bend) {
      // Onto the side of a belt: if there is no gap, the belt behind gives way for a moment,
      // so that a full line can't keep a side waiting for ever.
      e.asks ??= [0, 0, 0, 0];
      const other = (d + 2) % 4;
      if (e.served === d && s.time - e.asks[other] < 0.25) { e.asks[d] = s.time; e.waiting = s.time; return false; }
      if (putOn(e, item, 0.5)) { e.waiting = 0; e.served = d; e.asks[d] = 0; return true; }
      e.waiting = s.time; e.asks[d] = s.time;
      return false;
    }
    if (!side && e.waiting && s.time - e.waiting < 0.1) return false;
    return putOn(e, item, 0);
  }
  if (e.kind === MACHINE.FORK) { if (e.hold) return false; e.hold = item; e.from = (d + 2) % 4; e.wait = 0.12; return true; }
  if (e.kind === MACHINE.BRIDGE) { if (e.carry[d]) return false; e.carry[d] = item; e.left[d] = 1; return true; }
  return accept(s, e, item);
}
function putOn(b, item, pos) {
  const it = b.items;
  for (const o of it) if (Math.abs(o.pos - pos) < GAP - 1e-6) return false;
  if (pos === 0 && it.length && it[0].pos < GAP) return false;
  let k = 0;
  while (k < it.length && it[k].pos < pos) k++;
  it.splice(k, 0, { item, pos });
  return true;
}
/** How many of an input a machine keeps by it. */
export const keeps = (count) => count * 2 + 2;
function accept(s, e, item) {
  const L = s.plant.L, i = e.slot;
  if (e.kind === MACHINE.ROOM) { L.STOCK[item - 1]++; s.delivered[item]++; s.recent.push([s.time, item]); return true; }
  if (i < 0) return false;
  if (e.kind === MACHINE.DYNAMO) { if (item !== ITEM.PEAT || L.M_HELD_1[i] >= 6) return false; L.M_HELD_1[i]++; return true; }
  if (e.kind !== MACHINE.KILN && e.kind !== MACHINE.LOOM) return false;
  let r = recipe(s, L.M_RECIPE[i]);
  if (!r && e.kind === MACHINE.KILN) {
    // A kiln with no recipe takes up the first one that the item it is given can go into.
    const fit = recipesFor(s, MACHINE.KILN).find((q) => q.ins.some((x) => x.item === item));
    if (!fit) return false;
    L.M_RECIPE[i] = fit.id; r = fit;
  }
  if (!r) return false;
  const q = r.ins.find((x) => x.item === item);
  if (!q) return false;
  const held = L[`M_HELD_${q.slot}`];
  if (held[i] >= keeps(q.count)) return false;
  held[i]++;
  return true;
}

/** What a machine makes, by its recipe. */
export function outputOf(s, e) {
  const L = s.plant.L, i = e.slot;
  if (e.kind === MACHINE.READER) return L.M_RECIPE[i];
  return recipe(s, L.M_RECIPE[i])?.out ?? 0;
}

function moveBelts(s, dt) {
  const v = s.beltSpeed * dt;
  for (const b of s.belts) {
    if (b.kind === MACHINE.FORK) { pushFork(s, b, dt); continue; }
    if (b.kind === MACHINE.BRIDGE) { pushBridge(s, b, v); continue; }
    const it = b.items;
    for (let k = it.length - 1; k >= 0; k--) {
      const o = it[k], limit = k === it.length - 1 ? 1 : it[k + 1].pos - GAP;
      o.pos = Math.min(limit, o.pos + v);
      if (o.pos < 0) o.pos = 0;
    }
    if (it.length && it[it.length - 1].pos >= 1) {
      const o = it[it.length - 1];
      if (deliver(s, b.x + DX[b.dir], b.z + DZ[b.dir], o.item, b.dir)) it.pop();
    }
  }
}
/** A bridge carries each thing across, the way it came, as fast as a belt would. */
function pushBridge(s, b, v) {
  for (let d = 0; d < 4; d++) {
    if (!b.carry[d]) continue;
    b.left[d] = Math.max(0, b.left[d] - v);
    if (b.left[d] <= 0 && deliver(s, b.x + DX[d], b.z + DZ[d], b.carry[d], d)) b.carry[d] = 0;
  }
}
function pushFork(s, f, dt) {
  if (!f.hold) return;
  f.wait -= dt;
  if (f.wait > 0) return;
  const ways = [f.dir, (f.dir + 3) % 4, (f.dir + 1) % 4];
  for (let k = 0; k < 3; k++) {
    const d = ways[(f.turn + k) % 3];
    if (d === f.from) continue;
    if (deliver(s, f.x + DX[d], f.z + DZ[d], f.hold, d)) { f.hold = 0; f.turn = (f.turn + k + 1) % 3; return; }
  }
}
function emptyMachines(s) {
  const L = s.plant.L;
  for (const e of s.machines) {
    const i = e.slot;
    if (L.M_MADE[i] <= 0 || e.kind === MACHINE.ROOM) continue;
    const item = outputOf(s, e);
    if (!item) continue;
    const [x, z] = outTile(e);
    if (deliver(s, x, z, item, e.dir)) L.M_MADE[i]--;
  }
}

export function wind(t) { return Math.max(0.35, Math.min(1.2, 0.78 + 0.22 * Math.sin(t / 23) + 0.12 * Math.sin(t / 7.3 + 1))); }

/** One tick: the belts, what machines hand on, and every sixth tick PLANT. */
export function tick(s, dt = TICK) {
  s.time += dt; s.ticks++;
  moveBelts(s, dt);
  emptyMachines(s);
  if (s.ticks % PLANT_EVERY === 0) {
    const L = s.plant.L;
    L.TICK_SECONDS = dt * PLANT_EVERY; L.WIND = wind(s.time); L.MACHINE_COUNT = s.top;
    s.plant.RUN();
  }
  while (s.recent.length && s.recent[0][0] < s.time - 60) s.recent.shift();
}
export function run(s, seconds) { const n = Math.round(seconds / TICK); for (let i = 0; i < n && !s.over; i++) tick(s); }

/** How much of each item came into the Machine Room in the last minute. */
export function perMinute(s) { const out = new Float64Array(16); for (const [, item] of s.recent) out[item]++; return out; }
export function power(s) { const L = s.plant.L; return { made: L.POWER_MADE, wanted: L.POWER_WANTED, share: L.POWER_SHARE }; }
