// A foreman who plays the works by themselves: the tests use them to show that a shift can be
// played from the first bore to IPL, and the title screen lets them run the works behind it.
// They build in cells: a bore that drops ore straight into a kiln, and a belt from the kiln to the
// Machine Room; a loom by the Machine Room fed by readers; windvanes when the power runs short.
import { W, H, ROOM } from "./world.js";
import { ITEM, MACHINE, DX, DZ } from "./rules.js";
import { at, oreAt, oreUnder, outTile, canPlace, place, remove, setRecipe, study, studyState, stockOf, priceOf, can, power, recipesFor, unlocked } from "./sim.js";

const PLAN = [
  ["cell", ITEM.MAGNETITE, 2], ["cell", ITEM.MALACHITE, 2], ["cell", ITEM.MAGNETITE, 3], ["cell", ITEM.MALACHITE, 3],
  ["study", 1], ["cell", ITEM.MAGNETITE, 5], ["loom", ITEM.CORE, 1], ["cell", ITEM.MAGNETITE, 6], ["cell", ITEM.MALACHITE, 4],
  ["study", 2], ["cell", ITEM.QUARTZ, 2], ["loom", ITEM.VALVE, 1], ["study", 3], ["dynamo", 0, 1],
  ["cell", ITEM.MAGNETITE, 8], ["loom", ITEM.CORE, 2], ["cell", ITEM.MALACHITE, 6], ["cell", ITEM.MAGNETITE, 10], ["study", 6], ["loom", ITEM.GATE, 1], ["cell", ITEM.QUARTZ, 3],
  ["study", 8], ["loom", ITEM.MODULE, 1], ["study", 5], ["study", 7], ["dynamo", 0, 2], ["cell", ITEM.MAGNETITE, 12], ["loom", ITEM.CORE, 3], ["loom", ITEM.VALVE, 2], ["cell", ITEM.QUARTZ, 5],
  ["cell", ITEM.MAGNETITE, 14], ["cell", ITEM.MALACHITE, 8], ["study", 9], ["loom", ITEM.GATE, 2], ["study", 11], ["study", 10], ["study", 12],
];

const KILN_FOR = { [ITEM.MAGNETITE]: ITEM.BEAD, [ITEM.MALACHITE]: ITEM.WIRE, [ITEM.QUARTZ]: ITEM.GLASS };
const inside = (x, z) => x >= 0 && z >= 0 && x < W && z < H;

export function createForeman(s, { log = () => {} } = {}) {
  const why = {}, lastMore = {}, skipped = new Set(), cells = { [ITEM.MAGNETITE]: 0, [ITEM.MALACHITE]: 0, [ITEM.QUARTZ]: 0 }, looms = {};
  let dynamos = 0, step = 0;

  /* ---- what is where */
  // Tiles a new belt must not cross: where something already sends things, and each machine's out tile.
  function hot() {
    const out = new Uint8Array(W * H);
    for (const b of s.belts) {
      if (b.kind === MACHINE.BELT) { const x = b.x + DX[b.dir], z = b.z + DZ[b.dir]; if (inside(x, z)) out[z * W + x] = 1; }
      else for (const d of [b.dir, (b.dir + 1) % 4, (b.dir + 3) % 4]) { const x = b.x + DX[d], z = b.z + DZ[d]; if (inside(x, z)) out[z * W + x] = 1; }
    }
    for (const m of s.machines) if (m.kind !== MACHINE.ROOM && m.kind !== MACHINE.VANE) { const [x, z] = outTile(m); if (inside(x, z)) out[z * W + x] = 1; }
    return out;
  }
  const reserved = new Uint8Array(W * H);
  const freeTile = (x, z, h) => inside(x, z) && !s.grid[z * W + x] && !h[z * W + x] && !reserved[z * W + x];
  // Belts that end in the Machine Room, each with the belt that takes its line in: a new line may
  // run into the side of one, while that line still has room.
  function roomBound() {
    const out = new Map(), memo = new Map();
    const rootOf = (b, seen = new Set()) => {
      if (memo.has(b.id)) return memo.get(b.id);
      if (seen.has(b.id)) return 0;
      seen.add(b.id);
      const n = at(s, b.x + DX[b.dir], b.z + DZ[b.dir]);
      let r = 0;
      if (n?.kind === MACHINE.ROOM) r = b.id;
      else if (n?.kind === MACHINE.BELT && n.dir !== (b.dir + 2) % 4) r = rootOf(n, seen);
      else if (n?.kind === MACHINE.BRIDGE) { const m = at(s, n.x + DX[b.dir], n.z + DZ[b.dir]); r = m?.kind === MACHINE.ROOM ? b.id : m?.kind === MACHINE.BELT && m.dir !== (b.dir + 2) % 4 ? rootOf(m, seen) : 0; }
      memo.set(b.id, r);
      return r;
    };
    for (const b of s.belts) if (b.kind === MACHINE.BELT) { const r = rootOf(b); if (r && (load.get(r) ?? 0) < 30) out.set(b.id, r); }
    return out;
  }
  const load = new Map();
  /** The line that the last belt laid runs into. */
  function rootAfter(placed) {
    const last = placed.at(-1);
    if (!last) return 0;
    const rb = new Map(), seen = new Set();
    let b = last;
    for (let k = 0; k < 400 && b; k++) {
      if (seen.has(b.id)) return 0;
      seen.add(b.id);
      let n = at(s, b.x + DX[b.dir], b.z + DZ[b.dir]);
      if (n?.kind === MACHINE.BRIDGE) n = at(s, n.x + DX[b.dir], n.z + DZ[b.dir]);
      if (n?.kind === MACHINE.ROOM) return b.id;
      if (n?.kind !== MACHINE.BELT) return 0;
      b = n;
    }
    void rb;
    return 0;
  }
  const count = (placed) => { const r = rootAfter(placed); if (r) load.set(r, (load.get(r) ?? 0) + 1); };

  /** The cheapest way for a belt from (x, z) to something that takes it: `into(x, z, d)` says
   *  whether a belt on (x, z) pointing `d` would be taken by what it points at. */
  function route(x0, z0, into, h, { avoidOre = true, most = 60, ringCost = 30 } = {}) {
    if (!inside(x0, z0) || s.grid[z0 * W + x0]) return null;
    const cost = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), over = new Int32Array(W * H).fill(-1);
    cost[z0 * W + x0] = 0;
    const step = (nx, nz) => {
      const ring = Math.max(ROOM.x - 1 - nx, nx - ROOM.x - ROOM.size, ROOM.z - 1 - nz, nz - ROOM.z - ROOM.size);
      return 1 + (avoidOre && oreAt(s, nx, nz) ? 3 : 0) + (ring <= 0 ? ringCost : ring === 1 ? ringCost / 8 : 0);
    };
    const heap = [[0, x0, z0]];
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    while (heap.length) {
      const [c, x, z] = pop();
      if (c > cost[z * W + x] || c > most) continue;
      for (let d = 0; d < 4; d++) if (into(x + DX[d], z + DZ[d], d)) {
        const path = [];
        for (let t = z * W + x; t >= 0; t = from[t]) { path.unshift([t % W, Math.floor(t / W)]); if (over[t] >= 0) path.unshift([over[t] % W, Math.floor(over[t] / W), "bridge"]); }
        return { path, last: d };
      }
      for (let d = 0; d < 4; d++) {
        let nx = x + DX[d], nz = z + DZ[d], via = -1, extra = 0;
        if (!freeTile(nx, nz, h)) {
          // Over a belt that runs straight across our way: a bridge there, and on.
          if (!crossable(nx, nz, d)) continue;
          via = nz * W + nx; nx += DX[d]; nz += DZ[d]; extra = 3;
          if (!freeTile(nx, nz, h)) continue;
        }
        const nc = c + step(nx, nz) + extra, t = nz * W + nx;
        if (nc < cost[t]) { cost[t] = nc; from[t] = z * W + x; over[t] = via; push([nc, nx, nz]); }
      }
    }
    return null;
  }
  function crossable(x, z, d) {
    const e = at(s, x, z);
    if (!e) return false;
    if (e.kind === MACHINE.BRIDGE) return true;
    if (e.kind !== MACHINE.BELT || e.dir % 2 === d % 2 || e.bend) return false;
    // Only a belt fed from behind, and from nowhere else.
    for (const side of [(e.dir + 1) % 4, (e.dir + 3) % 4]) { const f = at(s, x - DX[side], z - DZ[side]); if (f && feeds(f, x, z, side)) return false; }
    return true;
  }
  const feeds = (f, x, z, d) => f.kind === MACHINE.BRIDGE || (f.kind === MACHINE.BELT && f.dir === d) || (f.kind === MACHINE.FORK) || (f.slot >= 0 && f.kind !== MACHINE.VANE && f.kind !== MACHINE.ROOM && outTile(f)[0] === x && outTile(f)[1] === z);
  function lay(r) {
    const placed = [];
    const steps = r.path.filter((p) => !p[2]);
    for (let i = 0; i < r.path.length; i++) {
      const [x, z, how] = r.path[i];
      if (how === "bridge") {
        const e = at(s, x, z);
        if (e?.kind === MACHINE.BRIDGE) continue;
        remove(s, x, z);
        const b = place(s, MACHINE.BRIDGE, x, z, 0);
        if (!b) { for (const p of placed) remove(s, p.x, p.z); return null; }
        continue;
      }
      const k = steps.findIndex((p) => p[0] === x && p[1] === z), next = steps[k + 1];
      const d = next ? dirTo([x, z], next) : r.last;
      const b = place(s, MACHINE.BELT, x, z, d);
      if (!b) { for (const p of placed) remove(s, p.x, p.z); return null; }
      placed.push(b);
    }
    return placed;
  }
  const dirTo = ([ax, az], [bx, bz]) => (bx > ax ? 0 : bz > az ? 1 : bx < ax ? 2 : 3);
  const bridgeCost = () => priceOf(s, MACHINE.BRIDGE).cost;
  const beltCost = (n) => [{ item: ITEM.BEAD, count: n * (priceOf(s, MACHINE.BELT).cost[0]?.count ?? 1) + 12 }, { item: ITEM.WIRE, count: 8 }];
  const toRoom = ({ merge = true, direct = true } = {}) => { const rb = roomBound(); return (x, z, d) => { const e = at(s, x, z); return !!e && ((direct && e.kind === MACHINE.ROOM) || (merge && rb.has(e.id) && e.dir !== (d + 2) % 4 && !reserved[(z - DZ[d]) * W + x - DX[d]])); }; };
  /** Home to the Machine Room: into the side of a belt already going there if that is not much
   *  further, so that the room's sides are kept for readers. */
  function homeRoute(x, z, h, most = 140) {
    const a = route(x, z, toRoom({ merge: false }), h, { most }), b = route(x, z, toRoom({ direct: false }), h, { most });
    if (b && (!a || b.path.length <= a.path.length + 14)) return b;
    return a;
  }
  const afford = (...costs) => {
    const need = {};
    for (const c of costs.flat()) need[c.item] = (need[c.item] ?? 0) + c.count;
    return Object.entries(need).every(([i, n]) => stockOf(s, +i) >= n);
  };
  const undo = (list) => { for (const e of list.reverse()) if (e) remove(s, e.x, e.z); };

  /* ---- a bore that drops ore into a kiln (or a dynamo), and a belt from the kiln to the room */
  function cell(ore, into = MACHINE.KILN) {
    const h = hot(), spots = [], cx = ROOM.x + ROOM.size / 2, cz = ROOM.z + ROOM.size / 2;
    for (let z = 0; z < H - 1; z++) for (let x = 0; x < W - 1; x++) {
      const u = oreUnder(s, x, z);
      if (u.ore !== ore || u.share < 0.75) continue;
      if (s.grid[z * W + x] || s.grid[z * W + x + 1] || s.grid[(z + 1) * W + x] || s.grid[(z + 1) * W + x + 1]) continue;
      spots.push({ x, z, u, d: Math.hypot(x + 1 - cx, z + 1 - cz) });
    }
    spots.sort((a, b) => a.d - b.d);
    const want = into === MACHINE.KILN ? [priceOf(s, MACHINE.BORE).cost, priceOf(s, MACHINE.KILN).cost, beltCost(8)] : [priceOf(s, MACHINE.BORE).cost, priceOf(s, into).cost];
    if (!afford(...want)) return "wait";
    for (const sp of spots.slice(0, 40)) for (const dir of [0, 1, 2, 3]) {
      const bore = { x: sp.x, z: sp.z, size: 2, dir }, [ox, oz] = outTile(bore);
      // The kiln sits where the bore's chute drops, its out tile pointing on the same way.
      for (const shift of [0, -1]) {
        const kx = dir % 2 === 0 ? (dir === 0 ? ox : ox - 1) : ox + shift, kz = dir % 2 === 1 ? (dir === 1 ? oz : oz - 1) : oz + shift;
        if (!fits(kx, kz, 2, h)) continue;
        const kiln = { x: kx, z: kz, size: 2, dir };
        if (kx <= ox && ox < kx + 2 && kz <= oz && oz < kz + 2) {
          if (into !== MACHINE.KILN) {
            const b = place(s, MACHINE.BORE, sp.x, sp.z, dir); if (!b) continue;
            const k = place(s, into, kx, kz, dir); if (!k) { undo([b]); continue; }
            return "done";
          }
          const [kox, koz] = outTile(kiln);
          if (!freeTile(kox, koz, h) && !toRoom()(kox, koz, dir)) continue;
          const b = place(s, MACHINE.BORE, sp.x, sp.z, dir);
          if (!b) continue;
          const k = place(s, MACHINE.KILN, kx, kz, dir);
          if (!k) { undo([b]); continue; }
          const r = toRoom()(kox, koz, dir) ? { path: [], last: dir } : homeRoute(kox, koz, hot());
          if (!r) { undo([k, b]); continue; }
          if (!afford(beltCost(r.path.length))) { undo([k, b]); return "wait"; }
          const belts = lay(r);
          if (!belts) { undo([k, b]); continue; }
          count(belts.length ? belts : [k]);
          return "done";
        }
      }
    }
    return "stuck";
  }
  function fits(x, z, k, h) {
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) if (!freeTile(x + i, z + j, h)) return false;
    return true;
  }

  /* ---- the Machine Room's four spines: a belt from four tiles out into the middle of each side.
   *  Every line home runs into one. On either side of a spine is a bay: a loom, and the readers
   *  along the room's side that drop straight into it. Each loom sends what it weaves into the spine. */
  const o = ROOM.size, mid = Math.floor(o / 2), SPINES = [], BAYS = [];
  for (const [side, dx, dz] of [[3, 0, -1], [1, 0, 1], [2, -1, 0], [0, 1, 0]]) {
    const tiles = [1, 2, 3, 4].map((k) => side === 3 ? [ROOM.x + mid, ROOM.z - k] : side === 1 ? [ROOM.x + mid, ROOM.z + o - 1 + k] : side === 2 ? [ROOM.x - k, ROOM.z + mid] : [ROOM.x + o - 1 + k, ROOM.z + mid]);
    SPINES.push({ dir: (side + 2) % 4, tiles });
    void dx; void dz;
    for (const k of [0, 1]) {
      const a = k * (mid + 1), reads = [0, 1, 2].map((i) => side === 3 ? [ROOM.x + a + i, ROOM.z - 1] : side === 1 ? [ROOM.x + a + i, ROOM.z + o] : side === 2 ? [ROOM.x - 1, ROOM.z + a + i] : [ROOM.x + o, ROOM.z + a + i]);
      const loomAt = side === 3 ? [ROOM.x + a, ROOM.z - 4] : side === 1 ? [ROOM.x + a, ROOM.z + o + 1] : side === 2 ? [ROOM.x - 4, ROOM.z + a] : [ROOM.x + o + 1, ROOM.z + a];
      const turn = side === 3 || side === 1 ? (k ? 2 : 0) : (k ? 3 : 1);
      BAYS.push({ side, readDir: side, loomDir: turn, readers: reads, loom: loomAt, spine: SPINES.length - 1 });
    }
  }
  for (const sp of SPINES) for (const [x, z] of sp.tiles) reserved[z * W + x] = 1;
  for (const b of BAYS) { for (const [x, z] of b.readers) reserved[z * W + x] = 1; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) reserved[(b.loom[1] + j) * W + b.loom[0] + i] = 1; }
  function spine(sp) {
    if (sp.laid) return true;
    for (const [x, z] of sp.tiles) { const e = at(s, x, z); if (e?.kind === MACHINE.BELT) continue; if (e || !place(s, MACHINE.BELT, x, z, sp.dir)) return false; }
    sp.laid = true;
    return true;
  }
  function loom(item) {
    const r = recipesFor(s, MACHINE.LOOM).find((q) => q.out === item);
    if (!r) return "wait";
    const need = [priceOf(s, MACHINE.LOOM).cost, ...r.ins.map(() => priceOf(s, MACHINE.READER).cost), beltCost(4)];
    if (!afford(...need)) return "wait";
    for (const bay of BAYS) {
      if (bay.used) continue;
      const empty = (x, z) => inside(x, z) && !s.grid[z * W + x];
      let ok = bay.readers.every(([x, z]) => empty(x, z));
      for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < 3; i++) if (!empty(bay.loom[0] + i, bay.loom[1] + j)) ok = false;
      if (!ok || !spine(SPINES[bay.spine])) { bay.used = true; continue; }
      const L = place(s, MACHINE.LOOM, bay.loom[0], bay.loom[1], bay.loomDir);
      if (!L) continue;
      setRecipe(s, L, r.id);
      const made = [L], spots = r.ins.length === 2 ? [bay.readers[0], bay.readers[2]] : r.ins.length === 1 ? [bay.readers[1]] : bay.readers;
      r.ins.forEach((q, i) => { const e = place(s, MACHINE.READER, spots[i][0], spots[i][1], bay.readDir); if (e) { setRecipe(s, e, q.item); made.push(e); } });
      if (made.length === r.ins.length + 1) { bay.used = true; return "done"; }
      why.loom = (why.loom ?? 0) + 1;
      undo(made);
    }
    return "stuck";
  }
  function vane() {
    if (!unlocked(s, MACHINE.VANE) || !can(s, priceOf(s, MACHINE.VANE).cost)) return false;
    const h = hot(), cx = ROOM.x + ROOM.size / 2, cz = ROOM.z + ROOM.size / 2;
    for (let r = 13; r < 44; r++) for (let a = 0; a < 96; a++) {
      const x = Math.round(cx + Math.cos(a / 96 * 6.283 + r) * r), z = Math.round(cz + Math.sin(a / 96 * 6.283 + r) * r);
      if (!freeTile(x, z, h) || oreAt(s, x, z)) continue;
      // Nothing round it, so it never blocks a route.
      let lonely = true;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!inside(x + i, z + j) || s.grid[(z + j) * W + x + i] || h[(z + j) * W + x + i]) lonely = false;
      if (!lonely || (x + z) % 2 || x % 3 === 0) continue;
      if (place(s, MACHINE.VANE, x, z, 0)) return true;
    }
    return false;
  }

  /** One look at the works, and one thing done. Returns what was done, or null. */
  function act() {
    step++;
    if (step % 240 === 0) skipped.clear();
    for (const sp of SPINES) if (!sp.laid && afford(beltCost(4))) spine(sp);
    const p = power(s);
    if (p.wanted > 0 && p.share < 0.97 && vane()) return "vane";
    // What the readers have run short of: another cell for it.
    for (const [ore, item] of [[ITEM.MAGNETITE, ITEM.BEAD], [ITEM.MALACHITE, ITEM.WIRE], [ITEM.QUARTZ, ITEM.GLASS]]) {
      const read = s.machines.some((m) => m.kind === MACHINE.READER && s.plant.L.M_RECIPE[m.slot] === item);
      if (!read || stockOf(s, item) > 90 || skipped.has(`more ${ore}`) || s.time - (lastMore[ore] ?? -99) < 40 || cells[ore] >= 16) continue;
      lastMore[ore] = s.time;
      const r = cell(ore);
      if (r === "done") { cells[ore]++; log(`more ${ore}`); return `more ${ore}`; }
      if (r === "stuck") skipped.add(`more ${ore}`);
    }
    for (const [what, a, n] of PLAN) {
      const key = `${what} ${a} ${n}`;
      if (skipped.has(key)) continue;
      if (what === "study") { const st = studyState(s, a); if (st === "done") continue; if (st === "ready") { study(s, a); log(`study ${a}`); return key; } return null; }
      if (what === "cell") { if (cells[a] >= n) continue; const r = cell(a); if (r === "done") { cells[a]++; log(key); return key; } if (r === "stuck") { skipped.add(key); log(`skip ${key}`); continue; } return null; }
      if (what === "loom") { if ((looms[a] ?? 0) >= n) continue; const r = loom(a); if (r === "done") { looms[a] = (looms[a] ?? 0) + 1; log(key); return key; } if (r === "stuck") { skipped.add(key); log(`skip ${key}`); continue; } return null; }
      if (what === "dynamo") { if (dynamos >= n) continue; if (!unlocked(s, MACHINE.DYNAMO)) return null; const r = cell(ITEM.PEAT, MACHINE.DYNAMO); if (r === "done") { dynamos++; log(key); return key; } if (r === "stuck") { skipped.add(key); continue; } return null; }
    }
    return null;
  }
  return { act, why, get skipped() { return [...skipped]; }, get cells() { return cells; }, get looms() { return looms; } };
}
export { KILN_FOR };
