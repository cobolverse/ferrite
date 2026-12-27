// A new piece of ground: a basin of dry grass with ore in it, the Machine Room in the middle, and
// stands of pine where there is no ore. Everything comes from one seed, so the same seed is the
// same ground.
import { ITEM } from "./rules.js";

export const W = 96, H = 96;
export const ROOM = { x: W / 2 - 4, z: H / 2 - 4, size: 7 };

/** A small seeded generator (mulberry32). */
export function random(seed, at = null) {
  let s = at !== null ? at >>> 0 : typeof seed === "number" ? seed >>> 0 : [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.range = (a, b) => a + next() * (b - a);
  next.state = () => s;
  return next;
}

/** Smooth value noise on the plane, from a seed. */
export function noise2(seed) {
  const hash = (x, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const at = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, z) => at(x, z) * 0.6 + at(x * 2.1 + 9, z * 2.1 + 3) * 0.3 + at(x * 4.3 + 1, z * 4.3 + 7) * 0.1;
}

const tileSeed = (seed) => [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);

/** The ground: ore by tile (0 for none, else the ore's item), the trees and the rocks. */
export function makeGround(seed) {
  const rng = random(`ground ${seed}`), n = noise2(tileSeed(seed) & 0xffff);
  const ore = new Uint8Array(W * H);
  const cx = W / 2, cz = H / 2;
  const free = (x, z) => x >= 2 && z >= 2 && x < W - 2 && z < H - 2 && Math.max(Math.abs(x + 0.5 - cx), Math.abs(z + 0.5 - cz)) > 7;
  const patch = (kind, near, far, size, angle = rng() * Math.PI * 2) => {
    const d = rng.range(near, far), px = cx + Math.cos(angle) * d, pz = cz + Math.sin(angle) * d;
    const r = size, k = rng() * 100;
    for (let z = Math.floor(pz - r * 1.5); z <= pz + r * 1.5; z++) for (let x = Math.floor(px - r * 1.5); x <= px + r * 1.5; x++) {
      if (!free(x, z) || ore[z * W + x]) continue;
      const e = Math.hypot((x + 0.5 - px) * 0.9, z + 0.5 - pz) / r, wob = n(x * 0.22 + k, z * 0.22 - k);
      if (e < 0.6 + wob * 0.7) ore[z * W + x] = kind;
    }
    return angle;
  };
  // Close in: magnetite and malachite, a short belt from the room, on different sides.
  const a0 = patch(ITEM.MAGNETITE, 10, 13, 4.2);
  const a1 = patch(ITEM.MALACHITE, 10, 13, 4.0, a0 + Math.PI * (0.55 + rng() * 0.4));
  patch(ITEM.PEAT, 16, 21, 3.6, a0 + Math.PI * (1.25 + rng() * 0.3));
  patch(ITEM.QUARTZ, 17, 22, 3.8, a1 + Math.PI * (0.6 + rng() * 0.3));
  // Further out, bigger.
  for (const kind of [ITEM.MAGNETITE, ITEM.MALACHITE, ITEM.MAGNETITE, ITEM.MALACHITE, ITEM.QUARTZ, ITEM.QUARTZ, ITEM.PEAT]) patch(kind, 26, 42, rng.range(4.5, 6.5));

  // Pines where the noise says forest, off the ore and away from the room; rocks here and there.
  const trees = [], rocks = [], f = noise2((tileSeed(seed) >>> 7) & 0xffff);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (ore[z * W + x] || Math.max(Math.abs(x + 0.5 - cx), Math.abs(z + 0.5 - cz)) < 9) continue;
    const wood = f(x * 0.09, z * 0.09);
    if (wood > 0.56 && rng() < (wood - 0.5) * 2.2) trees.push({ x, z, dx: rng.range(-0.25, 0.25), dz: rng.range(-0.25, 0.25), size: rng.range(0.75, 1.25), turn: rng() * 6.283, kind: rng() < 0.18 ? 1 : 0 });
    else if (rng() < 0.006) rocks.push({ x, z, dx: rng.range(-0.3, 0.3), dz: rng.range(-0.3, 0.3), size: rng.range(0.3, 0.7), turn: rng() * 6.283 });
  }
  // Lumps of each ore on its deposit, about one tile in two.
  const lumps = [];
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (ore[z * W + x] && rng() < 0.55) lumps.push({ x, z, kind: ore[z * W + x], dx: rng.range(-0.3, 0.3), dz: rng.range(-0.3, 0.3), size: rng.range(0.22, 0.42), turn: rng() * 6.283, tilt: rng() * 0.6 });
  return { seed, ore, trees, rocks, lumps };
}

/** A tile's middle, in the world: the map is centred on the origin, a unit to a tile. */
export const worldX = (x) => x - W / 2 + 0.5, worldZ = (z) => z - H / 2 + 0.5;
export const tileOf = (wx, wz) => [Math.floor(wx + W / 2), Math.floor(wz + H / 2)];
