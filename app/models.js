// Every shape in Ferrite, as faceted models: the machines, the belts, the things they carry, the
// Machine Room, and the pines and rocks of the basin. A part is a handful of points and a paint;
// the part is the smallest solid that holds them all (its convex hull), so every face is flat and
// points out. A shape is built standing on y = 0, its middle at x = z = 0, its front (the side a
// machine sends things out of, the way a belt runs) toward +z. On the stage it is turned about y.
//
// A paint is a number PAINT.cob understands:
//   1 enamel, in the machine's colour   2 dark steel          3 glass
//   4 a lamp in the machine's colour    5 bare steel          6 fire
//   7 red lamp                          8 cream enamel        9 rock, in its colour
//  10 belt, running along z            11 belt, bending left  12 belt, bending right
//  13 copper                           14 brick              15 bark
//  16 pine needles                     17 a panel of lamps   18 ferrite
//  19 a core plane                     20 green board        21 tape reel
//  22 crystal                          23 peat               24 concrete
//  25 belt, running along x

export const KIND = {
  BELT: 1, BELT_L: 2, BELT_R: 3, BORE: 4, DRILL: 5, KILN: 6, LOOM: 7, SHUTTLE: 8, VANE: 9, ROTOR: 10, DYNAMO: 11, FLYWHEEL: 12,
  READER: 13, REEL: 14, FORK: 15, BRIDGE: 16, ROOM: 17, PINE: 18, BIRCH: 19, ROCK: 20, LUMP: 21, CRYSTAL: 22, MOUND: 23,
  I_LUMP: 24, I_CRYSTAL: 25, I_BEAD: 26, I_SPOOL: 27, I_GLASS: 28, I_CORE: 29, I_VALVE: 30, I_GATE: 31, I_MODULE: 32,
};
/** The shape each item is carried as. */
export const ITEM_SHAPE = { 1: KIND.I_LUMP, 2: KIND.I_LUMP, 3: KIND.I_CRYSTAL, 4: KIND.I_LUMP, 5: KIND.I_BEAD, 6: KIND.I_SPOOL, 7: KIND.I_GLASS, 8: KIND.I_CORE, 9: KIND.I_VALVE, 10: KIND.I_GATE, 11: KIND.I_MODULE };
export const ITEM_KINDS = [KIND.I_LUMP, KIND.I_CRYSTAL, KIND.I_BEAD, KIND.I_SPOOL, KIND.I_GLASS, KIND.I_CORE, KIND.I_VALVE, KIND.I_GATE, KIND.I_MODULE];
/* ---- the convex hull of a few points: try every plane through three of them */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function hull(points) {
  const faces = new Map(), n = points.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let nv = cross(sub(points[j], points[i]), sub(points[k], points[i]));
    const len = Math.hypot(...nv);
    if (len < 1e-7) continue;
    nv = nv.map((v) => v / len);
    let d = dot(nv, points[i]), above = 0, below = 0;
    for (const p of points) { const s = dot(nv, p) - d; if (s > 1e-5) above++; else if (s < -1e-5) below++; }
    if (above && below) continue;
    if (above) { nv = nv.map((v) => -v); d = -d; }
    const key = [...nv, d].map((v) => Math.round(v * 1e4)).join();
    if (!faces.has(key)) faces.set(key, { nv, on: points.filter((p) => Math.abs(dot(nv, p) - d) <= 1e-5) });
  }
  const tris = [];
  for (const { nv, on } of faces.values()) {
    const ring = [...new Map(on.map((p) => [p.map((v) => v.toFixed(5)).join(), p])).values()];
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length, s[2] + p[2] / ring.length], [0, 0, 0]);
    const u = sub(ring[0], c), ul = Math.hypot(...u) || 1, uu = u.map((v) => v / ul), vv = cross(nv, uu);
    ring.sort((a, b) => Math.atan2(dot(sub(a, c), vv), dot(sub(a, c), uu)) - Math.atan2(dot(sub(b, c), vv), dot(sub(b, c), uu)));
    for (let t = 1; t + 1 < ring.length; t++) {
      const tri = [ring[0], ring[t], ring[t + 1]];
      if (dot(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])), nv) < 0) tri.reverse();
      tris.push(tri);
    }
  }
  return tris;
}

/* ---- ways to make points */
const box = (x, y, z, w, h, d) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [x + a * w / 2, y + b * h / 2, z + c * d / 2])));
/** A box with its edges cut off: a bevel of `b` on every edge. */
const bevel = (x, y, z, w, h, d, b) => [...box(x, y, z, w - 2 * b, h - 2 * b, d), ...box(x, y, z, w - 2 * b, h, d - 2 * b), ...box(x, y, z, w, h - 2 * b, d - 2 * b)];
/** A ring of `n` points round the z axis at depth z (or round x or y). */
const ring = (n, r, z, { axis = "z", turn = 0, x = 0, y = 0, rx = r } = {}) => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n) * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * r;
  return axis === "z" ? [x + u, y + v, z] : axis === "x" ? [z, y + v, x + u] : [x + u, z, y + v];
});
/** A flat ring of `n` points at height y round (cx, cz). */
const flat = (n, r, y, cx, cz) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; });
const tube = (n, r, z0, z1, o = {}) => [...ring(n, r, z0, o), ...ring(n, r, z1, o)];
const cone = (n, r, z0, z1, o = {}) => [...ring(n, r, z0, o), o.axis === "x" ? [z1, o.y ?? 0, o.x ?? 0] : o.axis === "y" ? [o.x ?? 0, z1, o.y ?? 0] : [o.x ?? 0, o.y ?? 0, z1]];
const mirror = (pts) => pts.map(([x, y, z]) => [-x, y, z]);
const at = (pts, dx, dy, dz) => pts.map(([x, y, z]) => [x + dx, y + dy, z + dz]);
const scale = (pts, s) => pts.map((p) => p.map((v, i) => v * (Array.isArray(s) ? s[i] : s)));
const spin = (pts, a, axis = "y") => pts.map(([x, y, z]) => {
  const c = Math.cos(a), s = Math.sin(a);
  return axis === "y" ? [x * c + z * s, y, z * c - x * s] : axis === "z" ? [x * c - y * s, x * s + y * c, z] : [x, y * c - z * s, y * s + z * c];
});
const part = (paint, pts, shade = 1) => ({ paint, pts, shade });
const pair = (paint, pts, shade) => [part(paint, pts, shade), part(paint, mirror(pts), shade)];
/** A loop of `n` blocks round the z axis: a ring that is not convex as a whole, so each block is its own part. */
const hoop = (n, r0, r1, z0, z1, paint, { every = 1, other = paint, gap = 0.04, turn = 0 } = {}) => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n + gap / 2) * Math.PI * 2, b = turn + ((i + 1) / n - gap / 2) * Math.PI * 2;
  const pts = [a, b].flatMap((t) => [r0, r1].flatMap((r) => [[Math.cos(t) * r, Math.sin(t) * r, z0], [Math.cos(t) * r, Math.sin(t) * r, z1]]));
  return part(i % every ? other : paint, pts);
});
/** An icosphere: a ball of flat faces, `level` times divided. Not a hull: its triangles are given straight. */
function ball(r, level) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (p) => { const l = Math.hypot(...p); return p.map((x) => x / l); };
  v = v.map(norm);
  for (let k = 0; k < level; k++) {
    const mid = new Map(), next = [];
    const m = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(key)) { v.push(norm(v[a].map((x, i) => (x + v[b][i]) / 2))); mid.set(key, v.length - 1); } return mid.get(key); };
    for (const [a, b, c] of f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = next;
  }
  return f.map((tri) => tri.map((i) => v[i].map((x) => x * r)));
}


/** A lump of rock: the hull of points on a ball, pushed in and out. */
function lump(seed, r = 1, n = 14) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return Array.from({ length: n }, () => {
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, k = Math.sqrt(1 - u * u), d = r * (0.65 + rnd() * 0.45);
    return [Math.cos(a) * k * d, u * d * 0.8, Math.sin(a) * k * d];
  });
}

/* ---- the shapes */
const prism = (n, r, y0, y1, { x = 0, z = 0, turn = Math.PI / n, r1 = r } = {}) => [...flat(n, r, y0, x, z).map((p) => p), ...flat(n, r1, y1, x, z)].map(([px, py, pz], i) => {
  const a = turn, cx = x, cz = z, dx = px - cx, dz = pz - cz;
  return [cx + dx * Math.cos(a) - dz * Math.sin(a), py, cz + dx * Math.sin(a) + dz * Math.cos(a)];
});
const slab = (x, y, z, w, h, d) => box(x, y + h / 2, z, w, h, d);
const bev = (x, y, z, w, h, d, b) => bevel(x, y + h / 2, z, w, h, d, b);
/** A wedge of a ring round (cx, cz) on the ground, from angle a0 to a1, r0 to r1 out, h high. */
const wedge = (cx, cz, a0, a1, r0, r1, y0, y1) => [a0, a1].flatMap((a) => [r0, r1].flatMap((r) => [y0, y1].map((y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r])));
/** A bend: a quarter ring round a front corner, in four wedges. */
const bend = (side, paint) => {
  const cx = side * 0.5, cz = 0.5, out = [];
  // From the side the belt comes in (angle toward -z) round to the front (toward -x side * ...).
  const a0 = -Math.PI / 2, a1 = side > 0 ? -Math.PI : 0;
  for (let k = 0; k < 4; k++) out.push(part(paint, wedge(cx, cz, a0 + (a1 - a0) * k / 4, a0 + (a1 - a0) * (k + 1) / 4, 0.08, 0.92, 0, 0.16)));
  return out;
};

const SHAPES = {
  [KIND.BELT]: [part(10, slab(0, 0, 0, 0.92, 0.16, 1.0))],
  [KIND.BELT_L]: bend(1, 11),
  [KIND.BELT_R]: bend(-1, 12),

  // Bore: a pad, a housing with its gear on top (the drill, which turns), a derrick, and a chute out the front.
  [KIND.BORE]: [
    part(24, bev(0, 0, 0, 1.92, 0.14, 1.92, 0.05)),
    part(1, bev(0, 0.14, -0.1, 1.25, 0.75, 1.25, 0.08)),
    part(2, [...flat(4, 0.62, 0.89, 0, -0.1).map(([x, y, z]) => [x * 0.9, y, z]), ...flat(4, 0.16, 2.35, 0, -0.1)]),
    part(4, slab(0, 2.33, -0.1, 0.22, 0.16, 0.22)),
    part(5, [[-0.28, 0.6, 0.5], [0.28, 0.6, 0.5], [-0.28, 0.42, 0.5], [0.28, 0.42, 0.5], [-0.32, 0.36, 0.98], [0.32, 0.36, 0.98], [-0.32, 0.2, 0.98], [0.32, 0.2, 0.98]]),
    part(2, slab(0.66, 0.14, 0.5, 0.18, 0.5, 0.3)),
    part(17, slab(0.665, 0.34, 0.35, 0.08, 0.22, 0.22)),
  ],
  [KIND.DRILL]: [
    part(5, prism(8, 0.42, 0, 0.12)),
    ...[0, 1, 2, 3].map((i) => part(2, spin(slab(0, 0.04, 0, 0.12, 0.12, 1.02), (i * Math.PI) / 4))),
    part(1, prism(6, 0.14, 0.1, 0.26)),
  ],
  // Kiln: a brick dome with its chimney behind and its mouth in front.
  [KIND.KILN]: [
    part(24, bev(0, 0, 0, 1.92, 0.14, 1.92, 0.05)),
    part(14, [...flat(8, 0.9, 0.14, 0, -0.05), ...flat(8, 0.82, 0.75, 0, -0.05), ...flat(8, 0.55, 1.2, 0, -0.05), ...flat(8, 0.22, 1.38, 0, -0.05)]),
    part(14, prism(6, 0.2, 0.9, 2.4, { z: -0.62, x: 0.35 })),
    part(2, prism(6, 0.24, 2.4, 2.52, { z: -0.62, x: 0.35 })),
    part(6, [[-0.32, 0.18, 0.82], [0.32, 0.18, 0.82], [-0.32, 0.18, 0.92], [0.32, 0.18, 0.92], [-0.26, 0.6, 0.78], [0.26, 0.6, 0.78], [0, 0.72, 0.74], [0, 0.72, 0.84]]),
    part(5, slab(0, 0.14, 0.92, 0.7, 0.08, 0.14)),
  ],
  // Loom: a frame, the plane it is weaving, rollers before and behind, a beam the shuttle runs on, and a cabinet.
  [KIND.LOOM]: [
    part(24, bev(0, 0, 0, 2.92, 0.14, 2.92, 0.06)),
    part(2, bev(0, 0.14, 0, 2.6, 0.22, 2.2, 0.05)),
    ...[-1.12, 1.12].map((x) => part(1, bev(x, 0.36, 0, 0.24, 1.3, 2.0, 0.04))),
    part(1, bev(0, 1.56, -0.45, 2.5, 0.2, 0.24, 0.04)),
    part(19, [[-0.95, 0.72, -0.8], [0.95, 0.72, -0.8], [-0.95, 0.7, -0.8], [0.95, 0.7, -0.8], [-0.95, 0.46, 0.75], [0.95, 0.46, 0.75], [-0.95, 0.44, 0.75], [0.95, 0.44, 0.75]]),
    part(5, spin(prism(6, 0.13, -1.0, 1.0, { turn: 0 }), Math.PI / 2, "z").map(([x, y, z]) => [x, y + 0.5, z + 0.95])),
    part(5, spin(prism(6, 0.13, -1.0, 1.0, { turn: 0 }), Math.PI / 2, "z").map(([x, y, z]) => [x, y + 0.82, z - 0.95])),
    part(8, bev(1.2, 0.14, 1.15, 0.5, 0.9, 0.5, 0.05)),
    part(17, slab(1.2, 0.55, 1.41, 0.36, 0.36, 0.04)),
    part(5, slab(0, 0.14, 1.42, 0.6, 0.1, 0.2)),
  ],
  [KIND.SHUTTLE]: [part(1, bev(0, 0, 0, 0.36, 0.22, 0.34, 0.05)), part(4, slab(0, 0.22, 0, 0.12, 0.06, 0.12))],
  // Windvane: a cream lattice mast, the nacelle on top; the rotor is its own actor and turns.
  [KIND.VANE]: [
    part(24, slab(0, 0, 0, 0.8, 0.1, 0.8)),
    part(8, [...flat(4, 0.4, 0.1, 0, 0).map(([x, y, z]) => [x, y, z]), ...flat(4, 0.09, 3.0, 0, 0)]),
    part(1, bev(0, 2.95, 0, 0.26, 0.24, 0.62, 0.05)),
  ],
  [KIND.ROTOR]: [
    part(5, prism(6, 0.1, -0.08, 0.12, { turn: 0 }).map(([x, y, z]) => [x, z, y])),
    ...[0, 1, 2].map((i) => part(8, spin([[-0.07, 0.08, 0], [0.07, 0.08, 0], [-0.07, 0.08, 0.04], [0.07, 0.08, 0.04], [-0.02, 1.25, 0.01], [0.04, 1.25, 0.01], [-0.02, 1.25, 0.02], [0.04, 1.25, 0.02]], (i * 2 * Math.PI) / 3, "z"))),
  ],
  // Dynamo: a boiler on its side, a firebox, a tall stack; the flywheel is its own actor.
  [KIND.DYNAMO]: [
    part(24, bev(0, 0, 0, 1.92, 0.14, 1.92, 0.05)),
    part(1, spin(prism(8, 0.45, -0.75, 0.55, { turn: Math.PI / 8 }), Math.PI / 2, "x").map(([x, y, z]) => [x - 0.15, y + 0.64, z])),
    part(2, bev(-0.15, 0.14, 0.62, 0.9, 0.6, 0.4, 0.05)),
    part(6, slab(-0.15, 0.24, 0.83, 0.42, 0.24, 0.02)),
    part(2, prism(6, 0.14, 1.0, 2.8, { x: -0.15, z: -0.5 })),
    part(5, prism(6, 0.18, 2.8, 2.9, { x: -0.15, z: -0.5 })),
    part(2, bev(0.72, 0.14, 0, 0.3, 0.8, 0.5, 0.05)),
  ],
  [KIND.FLYWHEEL]: [part(5, spin(prism(10, 0.55, -0.06, 0.06), Math.PI / 2, "z")), part(2, spin(prism(6, 0.16, -0.1, 0.1), Math.PI / 2, "z"))],
  // Reader: a cream cabinet with a tape window; its reel is its own actor.
  [KIND.READER]: [
    part(24, slab(0, 0, 0, 0.94, 0.1, 0.94)),
    part(8, bev(0, 0.1, -0.08, 0.8, 1.05, 0.66, 0.05)),
    part(2, slab(0, 0.55, 0.26, 0.6, 0.5, 0.04)),
    part(4, slab(0, 1.15, -0.08, 0.16, 0.08, 0.16)),
    part(5, slab(0, 0.1, 0.38, 0.5, 0.06, 0.22)),
  ],
  [KIND.REEL]: [part(21, spin(prism(10, 0.2, -0.03, 0.03), Math.PI / 2, "x")), part(5, spin(prism(6, 0.06, -0.05, 0.05), Math.PI / 2, "x"))],
  // Fork: a belt plate with a turret that points the way it will deal next.
  [KIND.FORK]: [
    part(10, slab(0, 0, 0, 0.92, 0.16, 0.92)),
    part(2, prism(8, 0.22, 0.16, 0.36)),
    part(4, [[-0.06, 0.37, -0.05], [0.06, 0.37, -0.05], [0, 0.37, 0.2], [-0.06, 0.4, -0.05], [0.06, 0.4, -0.05], [0, 0.4, 0.2]]),
  ],
  // Bridge: a belt under, along z, and a deck over it, along x, on two piers.
  [KIND.BRIDGE]: [
    part(10, slab(0, 0, 0, 0.92, 0.16, 1.0)),
    ...[-0.47, 0.47].map((x) => part(2, slab(x, 0, 0, 0.1, 0.62, 0.9))),
    part(25, slab(0, 0.52, 0, 1.0, 0.12, 0.92)),
  ],
  // The Machine Room: a plinth, a cream hall with a band in its colour, the windows, a roof, and the
  // tower of lamps where the mainframe will wake.
  [KIND.ROOM]: [
    part(24, bev(0, 0, 0, 6.95, 0.3, 6.95, 0.1)),
    part(8, bev(0, 0.3, 0, 6.1, 2.1, 6.1, 0.12)),
    part(1, bev(0, 1.85, 0, 6.22, 0.36, 6.22, 0.06)),
    ...[0, 1, 2, 3].map((i) => part(3, spin(slab(0, 0.75, 3.06, 4.6, 0.75, 0.05), (i * Math.PI) / 2))),
    ...[0, 1, 2, 3].map((i) => part(2, spin(slab(0, 0.3, 3.04, 1.0, 1.25, 0.1), (i * Math.PI) / 2))),
    part(2, [...flat(4, 4.5, 2.4, 0, 0).map(([x, y, z]) => [x, y, z]), ...flat(4, 2.6, 2.95, 0, 0)].map(([x, y, z]) => { const c = Math.SQRT1_2; return [x * c - z * c, y, x * c + z * c]; })),
    part(8, bev(0, 2.95, 0, 2.0, 1.5, 2.0, 0.06)),
    ...[0, 1, 2, 3].map((i) => part(17, spin(slab(0, 3.1, 1.02, 1.6, 1.15, 0.04), (i * Math.PI) / 2))),
    part(2, bev(0, 4.45, 0, 2.15, 0.16, 2.15, 0.04)),
    part(5, prism(6, 0.06, 4.6, 5.6)),
    part(7, prism(6, 0.12, 5.55, 5.72)),
    ...[[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]].map(([x, z]) => part(5, prism(8, 0.32, 2.4, 2.9, { x, z }))),
  ],

  // The basin.
  [KIND.PINE]: [
    part(15, prism(5, 0.09, 0, 0.7)),
    part(16, [...flat(6, 0.62, 0.45, 0, 0), [0, 1.7, 0]]),
    part(16, [...flat(6, 0.45, 1.15, 0, 0), [0, 2.45, 0]]),
  ],
  [KIND.BIRCH]: [part(8, prism(5, 0.07, 0, 1.3)), part(16, lump(91, 0.75, 11).map(([x, y, z]) => [x * 0.9, y * 1.1 + 1.75, z * 0.9]))],
  [KIND.ROCK]: [part(9, lump(777, 1, 10).map(([x, y, z]) => [x, Math.max(y, -0.15) + 0.35, z]))],
  [KIND.LUMP]: [part(9, lump(4242, 1, 9).map(([x, y, z]) => [x, Math.max(0, y + 0.25), z]))],
  [KIND.CRYSTAL]: [
    part(22, [...flat(6, 0.22, 0, 0, 0), ...flat(6, 0.2, 0.9, 0, 0), [0, 1.25, 0]]),
    part(22, spin([...flat(6, 0.14, 0, 0.32, 0.05), ...flat(6, 0.13, 0.55, 0.42, 0.05), [0.5, 0.75, 0.05]], 0.4, "z")),
  ],
  [KIND.MOUND]: [part(23, lump(555, 1, 9).map(([x, y, z]) => [x * 1.2, Math.max(0, y * 0.45 + 0.08), z * 1.2]))],

  // The things on the belts, about a third of a tile across.
  [KIND.I_LUMP]: [part(9, lump(31, 0.15, 8).map(([x, y, z]) => [x, y + 0.12, z]))],
  [KIND.I_CRYSTAL]: [part(22, [...flat(5, 0.07, 0, 0, 0), ...flat(5, 0.06, 0.22, 0, 0), [0, 0.3, 0]])],
  [KIND.I_BEAD]: [part(18, prism(6, 0.13, 0, 0.07))],
  [KIND.I_SPOOL]: [part(13, spin(prism(6, 0.11, -0.12, 0.12), Math.PI / 2, "z").map(([x, y, z]) => [x, y + 0.11, z]))],
  [KIND.I_GLASS]: [part(3, slab(0, 0, 0, 0.3, 0.05, 0.22))],
  [KIND.I_CORE]: [part(19, slab(0, 0, 0, 0.32, 0.05, 0.32))],
  [KIND.I_VALVE]: [part(3, prism(6, 0.08, 0, 0.28))],
  [KIND.I_GATE]: [part(20, slab(0, 0, 0, 0.34, 0.05, 0.26))],
  [KIND.I_MODULE]: [part(8, slab(0, 0, 0, 0.32, 0.22, 0.32)), part(17, slab(0, 0.06, 0.162, 0.24, 0.12, 0.01))],
};

/** Every shape's triangles: { kind: [[a, b, c, paint, shade]] }. */
export function shapes() {
  const out = {};
  for (const [kind, parts] of Object.entries(SHAPES)) out[kind] = parts.flatMap(({ paint, pts, shade }) => hull(pts).map((t) => [...t, paint, shade]));
  return out;
}

/** The shapes as the tables CRAFT.cob reads: CORNERS holds x, y, z and the paint of every corner,
 *  FACES each corner's normal and its shade, and RANGES each shape's first corner, how many, and how far it reaches. */
export const WIDE = 1024;
export function shapeTables() {
  const all = shapes(), kinds = Object.keys(all).map(Number).sort((a, b) => a - b);
  const total = kinds.reduce((n, k) => n + all[k].length * 3, 0), rows = Math.ceil(total / WIDE);
  const corners = new Float32Array(rows * WIDE * 4), faces = new Float32Array(rows * WIDE * 4);
  const most = Math.max(...kinds) + 1, ranges = new Float32Array(most * 4), info = {};
  let i = 0;
  for (const k of kinds) {
    const first = i;
    let r = 0;
    for (const [a, b, c, paint, shade] of all[k]) {
      const n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n) || 1;
      for (const p of [a, b, c]) {
        corners.set([p[0], p[1], p[2], paint], i * 4);
        faces.set([n[0] / l, n[1] / l, n[2] / l, shade], i * 4);
        r = Math.max(r, Math.hypot(...p));
        i++;
      }
    }
    ranges.set([first, i - first, r, 0], k * 4);
    info[k] = { first, count: i - first, radius: r };
  }
  return { corners, faces, ranges, rows, kinds: most, info, total };
}
export { quatY };
/** A turn of `a` about y, as a quaternion. */
function quatY(a) { return [0, Math.sin(a / 2), 0, Math.cos(a / 2)]; }
