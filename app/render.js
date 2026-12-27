// From the works to what cob3d and the COBOL on the GPU read each frame. Nothing here draws: it
// fills tables. Every machine, belt, tree and thing on a belt goes into CAST, a run of rows for
// each shape; everything that is only light goes into the GLOW- tables; the ground goes into
// ORE-MAP and USE-MAP; the camera and the lights go to cob3d's SCENE, and the sun's own view,
// for the shadows, to SUN-VIEW.
import { KIND, ITEM_SHAPE, shapeTables } from "./models.js";
import { W, H, ROOM } from "./world.js";
import { MACHINE, MACHINES, ITEMS, DX, DZ } from "./rules.js";
import { outTile, recipe } from "./sim.js";

export const SHAPES = shapeTables();
export const ACTORS = 8192, GLOWS = 2048, ROW = 1024;
const YAW = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/** Quaternions: about y, about z, about x, and one after another (a then b). */
export const qY = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const qZ = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const qX = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
function qMul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}
function turn(q, [x, y, z]) {
  const [qx, qy, qz, qw] = q, cx = qy * z - qz * y + qw * x, cy = qz * x - qx * z + qw * y, cz = qx * y - qy * x + qw * z;
  return [x + 2 * (qy * cz - qz * cy), y + 2 * (qz * cx - qx * cz), z + 2 * (qx * cy - qy * cx)];
}

/* ---- the blocks of CAST: which shape each draw is, and how many it has room for */
const MACHINE_SHAPE = { [MACHINE.BORE]: KIND.BORE, [MACHINE.KILN]: KIND.KILN, [MACHINE.LOOM]: KIND.LOOM, [MACHINE.VANE]: KIND.VANE, [MACHINE.DYNAMO]: KIND.DYNAMO,
  [MACHINE.READER]: KIND.READER, [MACHINE.FORK]: KIND.FORK, [MACHINE.BRIDGE]: KIND.BRIDGE, [MACHINE.ROOM]: KIND.ROOM, [MACHINE.BELT]: KIND.BELT };
const BLOCK_LIST = [
  ["BELTS", KIND.BELT], ["BENDS LEFT", KIND.BELT_L], ["BENDS RIGHT", KIND.BELT_R], ["FORKS", KIND.FORK], ["BRIDGES", KIND.BRIDGE], ["THINGS", 0],
  ["BORES", KIND.BORE, true], ["DRILLS", KIND.DRILL], ["KILNS", KIND.KILN, true], ["LOOMS", KIND.LOOM, true], ["SHUTTLES", KIND.SHUTTLE], ["VANES", KIND.VANE, true],
  ["ROTORS", KIND.ROTOR, true], ["DYNAMOS", KIND.DYNAMO, true], ["FLYWHEELS", KIND.FLYWHEEL], ["READERS", KIND.READER, true], ["REELS", KIND.REEL], ["ROOM", KIND.ROOM, true],
  ["PINES", KIND.PINE, true], ["BIRCHES", KIND.BIRCH, true], ["ROCKS", KIND.ROCK, true], ["LUMPS", KIND.LUMP, true], ["CRYSTALS", KIND.CRYSTAL, true], ["MOUNDS", KIND.MOUND],
];
const ITEM_COUNT = Math.max(...Object.values(ITEM_SHAPE).map((k) => SHAPES.info[k].count));

/** The renderer: keeps what only the picture needs, and fills the tables. */
export function createRender() {
  const places = new Float32Array(ACTORS * 4), turns = new Float32Array(ACTORS * 4), paints = new Float32Array(ACTORS * 4), mores = new Float32Array(ACTORS * 4);
  const gPlaces = new Float32Array(GLOWS * 4), gWays = new Float32Array(GLOWS * 4), gInks = new Float32Array(GLOWS * 4), gKinds = new Float32Array(GLOWS * 4);
  const oreMap = new Float32Array(W * H * 4), sunView = new Float32Array(16), view = new Float32Array(16);
  let useMap = new Float32Array(W * H * 4), useFor = -1, oreFor = null, blocks = [], caps = {}, puffs = [], spin = new Map();
  const cam = { eye: [0, 30, 30], ahead: [0, -1, 0], side: [1, 0, 0], over: [0, 0, -1], spread: 1, aspect: 1 };

  /** Lay the blocks out in CAST, with room for at least `need` of each shape. */
  function layout(need = {}) {
    let first = 0;
    blocks = BLOCK_LIST.map(([name, kind, caster]) => {
      const want = need[kind] ?? 0, cap = Math.max(caps[kind] ?? 0, want > (caps[kind] ?? 0) ? Math.ceil((want * 1.4 + 4) / 8) * 8 : 0, kind === KIND.ROOM ? 1 : 8);
      caps[kind] = cap;
      const b = { name, kind, cap, first, count: kind ? SHAPES.info[kind].count : ITEM_COUNT, caster: !!caster };
      first += cap;
      return b;
    });
    if (first > ACTORS) {
      // Too many: the things on the belts give up their room first.
      const over = first - ACTORS, things = blocks.find((b) => b.kind === 0);
      things.cap = Math.max(8, things.cap - over);
      let f = 0;
      for (const b of blocks) { b.first = f; f += b.cap; }
      caps[0] = things.cap;
    }
    return blocks;
  }
  layout();

  /** Every table and value for one frame. Returns them, and whether the blocks had to grow. */
  function frame(v, engine, { dt = 1 / 60, aspect = 16 / 9 } = {}) {
    const s = v.state, clock = v.clock, L = s.plant.L;
    places.fill(0); turns.fill(0); paints.fill(0); mores.fill(0); gKinds.fill(0);
    const used = {}, need = {};
    const start = Object.fromEntries(blocks.map((b) => [b.kind, b]));
    const put = (kind, at, { q = [0, 0, 0, 1], size = 1, tint = [1, 1, 1], flash = 0, glow = 0, own = 0, age = clock, block = kind } = {}) => {
      need[block] = (need[block] ?? 0) + 1;
      const b = start[block];
      const n = used[block] ?? 0;
      if (!b || n >= b.cap) return;
      used[block] = n + 1;
      const i = (b.first + n) * 4;
      places[i] = at[0]; places[i + 1] = at[1]; places[i + 2] = at[2]; places[i + 3] = size;
      turns[i] = q[0]; turns[i + 1] = q[1]; turns[i + 2] = q[2]; turns[i + 3] = q[3];
      paints[i] = tint[0]; paints[i + 1] = tint[1]; paints[i + 2] = tint[2]; paints[i + 3] = flash;
      mores[i] = kind; mores[i + 1] = glow; mores[i + 2] = age; mores[i + 3] = own;
    };
    let g = 0;
    const glow = (kind, at, size, ink, power, { way = null, long = 0, life = 0, own = 0, flat = 0 } = {}) => {
      if (g >= GLOWS || power <= 0) return;
      const i = g * 4;
      gPlaces[i] = at[0]; gPlaces[i + 1] = at[1]; gPlaces[i + 2] = at[2]; gPlaces[i + 3] = size;
      if (way) { const l = Math.hypot(...way) || 1; gWays[i] = way[0] / l; gWays[i + 1] = way[1] / l; gWays[i + 2] = way[2] / l; gWays[i + 3] = long; }
      else { gWays[i] = 0; gWays[i + 1] = 0; gWays[i + 2] = 0; gWays[i + 3] = 0; }
      gInks[i] = ink[0]; gInks[i + 1] = ink[1]; gInks[i + 2] = ink[2]; gInks[i + 3] = power;
      gKinds[i] = kind; gKinds[i + 1] = life; gKinds[i + 2] = own; gKinds[i + 3] = flat;
      g++;
    };
    const sky = daylight(v.daytime ?? 0.35);

    /* ---- the ground */
    if (oreFor !== s.ground) {
      oreMap.fill(0);
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const o = s.ground.ore[z * W + x]; if (o) oreMap[(z * W + x) * 4 + o - 1] = 1; }
      oreFor = s.ground;
      engine.stage?.hold?.({ "ORE-MAP": oreMap });
    }
    if (useFor !== (s.version ?? 0) || v.reuse) {
      useMap = new Float32Array(W * H * 4);
      for (const e of s.ents.values()) for (let j = 0; j < e.size; j++) for (let i = 0; i < e.size; i++) {
        const t = ((e.z + j) * W + e.x + i) * 4;
        if (e.kind === MACHINE.BELT || e.kind === MACHINE.FORK || e.kind === MACHINE.BRIDGE) useMap[t + 1] = 1; else useMap[t] = 1;
      }
      for (const tr of s.trees.values()) useMap[(tr.z * W + tr.x) * 4] = Math.max(useMap[(tr.z * W + tr.x) * 4], 0.35);
      useFor = s.version ?? 0;
      engine.stage?.hold?.({ "USE-MAP": useMap });
    }
    const centre = (e) => [e.x + e.size / 2 - W / 2, 0, e.z + e.size / 2 - H / 2];

    /* ---- the basin */
    for (const t of s.trees.values()) put(t.kind ? KIND.BIRCH : KIND.PINE, [t.x - W / 2 + 0.5 + t.dx, 0, t.z - H / 2 + 0.5 + t.dz], { q: qY(t.turn), size: t.size, tint: t.kind ? [0.42, 0.5, 0.16] : [0.12, 0.24, 0.13], own: t.turn });
    for (const r of s.ground.rocks) put(KIND.ROCK, [r.x - W / 2 + 0.5 + r.dx, 0, r.z - H / 2 + 0.5 + r.dz], { q: qY(r.turn), size: r.size, tint: [0.42, 0.4, 0.37] });
    for (const l of s.lumps) {
      if (s.grid[l.z * W + l.x]) continue;
      const at = [l.x - W / 2 + 0.5 + l.dx, 0, l.z - H / 2 + 0.5 + l.dz], q = qMul(qY(l.turn), qX(l.tilt * 0.3));
      if (l.kind === 3) put(KIND.CRYSTAL, at, { q, size: l.size * 0.9, tint: [0.9, 0.9, 0.95] });
      else if (l.kind === 4) put(KIND.MOUND, at, { q, size: l.size * 1.3, tint: [0.2, 0.13, 0.08] });
      else put(KIND.LUMP, at, { q, size: l.size, tint: l.kind === 1 ? [0.2, 0.2, 0.22] : [0.16, 0.5, 0.34] });
    }

    /* ---- the works */
    const sel = v.selected ?? null, hover = v.hovered ?? null;
    for (const e of s.ents.values()) {
      const c = centre(e), q = qY(YAW[e.dir]), m = MACHINES[e.kind], i = e.slot;
      const working = i >= 0 ? L.M_WORKING[i] : 0, flash = e === sel ? 0.35 : e === hover ? 0.18 : 0;
      const state = spin.get(e.id) ?? { a: 0, run: 0 };
      state.run = lerp(state.run, working ? 1 : 0, Math.min(1, dt * 3));
      spin.set(e.id, state);
      if (e.kind === MACHINE.BELT) {
        const kind = e.bend === 1 ? KIND.BELT_L : e.bend === -1 ? KIND.BELT_R : KIND.BELT;
        put(kind, c, { q, flash, block: kind });
        for (const it of e.items) {
          const p = beltPoint(e.bend, it.pos);
          const w = turn(q, [p[0], 0, p[1]]);
          put(ITEM_SHAPE[it.item], [c[0] + w[0], 0.16, c[2] + w[2]], { q: qY(YAW[e.dir] + p[2]), tint: ITEMS[it.item].colour, own: it.item === 9 ? 1 : 0, block: 0 });
        }
        continue;
      }
      if (e.kind === MACHINE.FORK) {
        const q2 = qY(YAW[(e.dir + [0, 3, 1][e.turn]) % 4]);
        put(KIND.FORK, c, { q: q2, flash, tint: m.colour, glow: e.hold ? 1 : 0 });
        if (e.hold) put(ITEM_SHAPE[e.hold], [c[0], 0.17, c[2]], { q, tint: ITEMS[e.hold].colour, block: 0 });
        continue;
      }
      if (e.kind === MACHINE.BRIDGE) {
        put(KIND.BRIDGE, c, { flash });
        for (let d = 0; d < 4; d++) if (e.carry[d]) {
          const t = (1 - e.left[d]) - 0.5, over = d % 2 === 0;
          put(ITEM_SHAPE[e.carry[d]], [c[0] + DX[d] * t, over ? 0.64 : 0.16, c[2] + DZ[d] * t], { q: qY(YAW[d]), tint: ITEMS[e.carry[d]].colour, block: 0 });
        }
        continue;
      }
      const tint = m.colour, glowOn = working ? 1 : 0;
      state.a += dt * state.run * (e.kind === MACHINE.VANE ? 2.2 * (v.wind ?? 1) : 3);
      if (e.kind === MACHINE.ROOM) {
        const boot = s.over ? 2 + Math.sin(clock * 6) : 0;
        put(KIND.ROOM, c, { q: qY(0), tint: [0.16, 0.48, 0.48], flash: flash + (boot > 0 ? 0.25 : 0), glow: 0.5 + Math.min(1, (v.delivering ?? 0)) + boot, own: 0.37 });
        glow(10, [c[0], 0.05, c[2]], 7, [1, 0.8, 0.5], 0.05 + sky.night * 0.12, { flat: 1 });
        glow(11, [c[0], 5.65, c[2]], 0.5, [1, 0.2, 0.1], 0.6 + 0.6 * Math.max(0, Math.sin(clock * 3)));
        if (s.over) for (let k = 0; k < 3; k++) glow(3, [c[0], 0.2, c[2]], 6 + k * 5, [0.6, 0.9, 1], 0.6, { life: ((clock * 0.35 + k / 3) % 1), flat: 1 });
        continue;
      }
      put(MACHINE_SHAPE[e.kind], c, { q, tint, flash, glow: glowOn, own: (e.id * 0.137) % 1 });
      const at = (x, y, z) => { const w = turn(q, [x, y, z]); return [c[0] + w[0], y, c[2] + w[2]]; };
      if (e.kind === MACHINE.BORE) {
        put(KIND.DRILL, at(0, 0.89, -0.1), { q: qMul(q, qY(state.a * 2.5)), tint });
        if (working && Math.random() < dt * 3) puffs.push({ at: at((Math.random() - 0.5) * 1.4, 0.15, 0.95), v: [0, 0.25, 0], life: 0, long: 1.6, size: 0.5, ink: [0.55, 0.45, 0.35], power: 0.03 });
      } else if (e.kind === MACHINE.KILN) {
        const r = state.run;
        glow(10, at(0, 0.03, 1.3), 1.5, [1, 0.45, 0.15], 0.25 * r + 0.02, { flat: 1 });
        glow(5, at(0, 0.42, 0.92), 0.45, [1, 0.5, 0.2], 0.5 * r);
        if (working && Math.random() < dt * 2.5) puffs.push({ at: at(0.35, 2.55, -0.62), v: [0.15, 0.55, 0], life: 0, long: 3.2, size: 0.45, ink: [0.75, 0.72, 0.7], power: 0.07 });
      } else if (e.kind === MACHINE.LOOM) {
        put(KIND.SHUTTLE, at(Math.sin(state.a * 1.4) * 0.9, 1.76, -0.45), { q, tint, glow: glowOn });
      } else if (e.kind === MACHINE.VANE) {
        const wq = qY(v.windYaw ?? 0.6);
        put(KIND.ROTOR, [c[0] + Math.sin(v.windYaw ?? 0.6) * 0.36, 2.97, c[2] + Math.cos(v.windYaw ?? 0.6) * 0.36], { q: qMul(wq, qZ(state.a)), tint });
        // A vane turns with the wind whether or not anything uses its power.
        state.run = 1;
      } else if (e.kind === MACHINE.DYNAMO) {
        put(KIND.FLYWHEEL, at(0.98, 0.62, 0), { q: qMul(q, qX(state.a * 2)), tint });
        glow(10, at(-0.15, 0.03, 1.25), 1.1, [1, 0.45, 0.15], 0.18 * state.run, { flat: 1 });
        if (working && Math.random() < dt * 3) puffs.push({ at: at(-0.15, 2.95, -0.5), v: [0.1, 0.7, 0], life: 0, long: 3.5, size: 0.5, ink: [0.65, 0.62, 0.6], power: 0.06 });
      } else if (e.kind === MACHINE.READER) {
        put(KIND.REEL, at(-0.16, 0.72, 0.29), { q: qMul(q, qZ(state.a * 3)), tint });
        put(KIND.REEL, at(0.16, 0.72, 0.29), { q: qMul(q, qZ(state.a * 3 + 1)), tint });
        const item = L.M_RECIPE[i];
        if (item > 0) glow(11, at(0, 1.21, -0.08), 0.18, ITEMS[item].colour.map((x) => 0.4 + x * 0.6), 0.4 + sky.night * 0.6);
      }
      if (e === sel) glow(7, [c[0], 0.06, c[2]], e.size * 0.78 + 0.25, [0.55, 0.95, 1], 1.1, { life: clock * 0.3, flat: 1 });
      if (i >= 0 && v.share < 0.98 && e.kind !== MACHINE.VANE && e.kind !== MACHINE.READER && working) glow(11, at(0, m.size * 0.9 + 0.6, 0), 0.25, [1, 0.15, 0.08], 0.8 * (0.5 + 0.5 * Math.sin(clock * 6)));
    }
    if (sel && sel.slot >= 0 && sel.kind !== MACHINE.ROOM) {
      // Where the selected machine sends things.
      const [ox, oz] = outTile(sel), c2 = [ox - W / 2 + 0.5, 0.08, oz - H / 2 + 0.5];
      glow(8, [c2[0] - DX[sel.dir] * 0.25, 0.1, c2[2] - DZ[sel.dir] * 0.25], 0.18, [0.5, 1, 0.8], 1.2, { way: [DX[sel.dir], 0, DZ[sel.dir]], long: 0.45, own: 1, life: clock * 2 });
    }
    void recipe;
    /* ---- what you are about to build: a ghost */
    for (const gh of v.ghosts ?? []) {
      const k = gh.kind === MACHINE.BELT ? (gh.bend === 1 ? KIND.BELT_L : gh.bend === -1 ? KIND.BELT_R : KIND.BELT) : MACHINE_SHAPE[gh.kind];
      const size = MACHINES[gh.kind].size;
      put(k, [gh.x + size / 2 - W / 2, 0.02, gh.z + size / 2 - H / 2], { q: qY(YAW[gh.kind === MACHINE.BRIDGE ? 1 : gh.dir]), tint: MACHINES[gh.kind].colour, flash: gh.ok ? 0.9 : 1.6, glow: 0.5, block: k });
    }
    /* ---- steam and dust */
    puffs = puffs.filter((p) => (p.life += dt / p.long) < 1);
    if (puffs.length > 400) puffs.splice(0, puffs.length - 400);
    for (const p of puffs) { for (let k = 0; k < 3; k++) p.at[k] += p.v[k] * dt; glow(12, p.at, p.size * (0.6 + p.life * 1.6), p.ink, p.power * (1 - p.life) * (1 - sky.night * 0.5), { life: p.life }); }
    for (const f of v.flashes ?? []) glow(3, f.at, f.size, f.ink, f.power, { life: f.life, flat: 1 });

    /* ---- the sun and the sky */
    engine.setLights([
      { kind: "sun", at: sky.toward, tint: sky.sun, power: sky.sunPower },
      { kind: "sun", at: [-sky.toward[0], 0.6, -sky.toward[2]].map((x, k, a) => x / Math.hypot(...a)), tint: sky.fill, power: sky.fillPower },
    ]);
    /* ---- the camera, through cob3d's SCENE */
    const c = v.cam;
    engine.camera({ lookAt: c.target, distance: c.dist, yaw: c.yaw, pitch: c.pitch, fov: c.fov ?? 40, drift: 0, near: Math.max(0.3, c.dist * 0.02), far: 1200, now: true });
    const values = engine.values(clock + 0.0001);
    view.set(values.VIEW);
    const yr = c.yaw * Math.PI / 180, pr = c.pitch * Math.PI / 180, d = [Math.sin(yr) * Math.cos(pr), Math.sin(pr), Math.cos(yr) * Math.cos(pr)];
    cam.eye = [c.target[0] + d[0] * c.dist, c.target[1] + d[1] * c.dist, c.target[2] + d[2] * c.dist];
    const ah = [-d[0], -d[1], -d[2]], sl = Math.hypot(ah[2], ah[0]) || 1, side = [-ah[2] / sl, 0, ah[0] / sl];
    const over = [side[1] * ah[2] - side[2] * ah[1], side[2] * ah[0] - side[0] * ah[2], side[0] * ah[1] - side[1] * ah[0]];
    Object.assign(cam, { ahead: ah, side, over, spread: 2 * Math.tan((c.fov ?? 40) * Math.PI / 360), aspect });
    const sunAt = sunMatrix(c.target, sky.toward, c.dist * 0.95 + 10, aspect);
    const p = v.preview;
    const out = {
      ...values,
      "ACTOR-PLACES": places, "ACTOR-TURNS": turns, "ACTOR-PAINTS": paints, "ACTOR-MORES": mores,
      "GLOW-PLACES": gPlaces, "GLOW-WAYS": gWays, "GLOW-INKS": gInks, "GLOW-KINDS": gKinds,
      "SIDE-X": side[0], "SIDE-Y": side[1], "SIDE-Z": side[2], "OVER-X": over[0], "OVER-Y": over[1], "OVER-Z": over[2],
      "AHEAD-X": ah[0], "AHEAD-Y": ah[1], "AHEAD-Z": ah[2], "VIEW-SPREAD": cam.spread, "VIEW-ASPECT": aspect, "VIEW-ROLL": 0,
      "SKY-R": sky.sky[0], "SKY-G": sky.sky[1], "SKY-B": sky.sky[2], "GROUND-R": sky.ground[0], "GROUND-G": sky.ground[1], "GROUND-B": sky.ground[2],
      "RIM-R": sky.rim[0], "RIM-G": sky.rim[1], "RIM-B": sky.rim[2], "HAZE-R": sky.haze[0], "HAZE-G": sky.haze[1], "HAZE-B": sky.haze[2], NIGHT: sky.night,
      CLOCK: clock, "BELT-RUN": v.beltSpeed ?? 1.875,
      "SUN-VIEW": sunView, "SUN-AT-X": sunAt[0], "SUN-AT-Y": sunAt[1], "SUN-AT-Z": sunAt[2], "SUN-TOWARD-X": sky.toward[0], "SUN-TOWARD-Y": sky.toward[1], "SUN-TOWARD-Z": sky.toward[2],
      "SUN-SCALE": v.sunScale ?? 1.25, "SHADOWS-ON": v.shadows === false ? 0 : 1,
      "PREVIEW-X0": p ? p.x0 : 0, "PREVIEW-Z0": p ? p.z0 : 0, "PREVIEW-X1": p ? p.x1 : 0, "PREVIEW-Z1": p ? p.z1 : 0, "PREVIEW-OK": p ? (p.ok ? 1 : 0) : -1,
      "GRID-SHOW": v.grid ?? 0.25, "HOVER-X": v.tile ? v.tile[0] : -9, "HOVER-Z": v.tile ? v.tile[1] : -9,
      HURT: 0, FLASH: v.flash ?? 0, FADE: v.fade ?? 1,
    };
    // Did a block run out of room? Then lay them out again, and say so: the passes change.
    let grow = false;
    for (const b of blocks) if ((need[b.kind] ?? 0) > b.cap && b.cap < ACTORS) grow = true;
    if (grow) layout(need);
    return { values: out, grow };
  }

  /** The sun's view: an orthographic box round `centre`, `reach` wide, looking down the light. */
  function sunMatrix(centre, toward, reach, aspect) {
    const f = toward.map((x) => -x), up = Math.abs(f[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
    let r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
    const rl = Math.hypot(...r); r = r.map((x) => x / rl);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const eye = centre.map((x, k) => x + toward[k] * 60), hw = reach * Math.sqrt(aspect), hh = reach / Math.sqrt(aspect), n = 0, far = 124;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // View: rows r, u, -f; then the lens: x / hw, y / hh, z from n to far.
    const V = [r, u, f.map((x) => -x)], t = [-dot(r, eye), -dot(u, eye), dot(f, eye)];
    const sx = 1 / hw, sy = 1 / hh, sz = -2 / (far - n), tz = -(far + n) / (far - n);
    for (let col = 0; col < 3; col++) { sunView[col * 4] = V[0][col] * sx; sunView[col * 4 + 1] = V[1][col] * sy; sunView[col * 4 + 2] = V[2][col] * sz; sunView[col * 4 + 3] = 0; }
    sunView[12] = t[0] * sx; sunView[13] = t[1] * sy; sunView[14] = t[2] * sz + tz; sunView[15] = 1;
    return centre;
  }

  /** Where a point is on the screen, as fractions from the top left, or null if behind the eye. */
  function project(x, y, z) {
    const m = view;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw < 0.1) return null;
    return { x: (cx / cw) * 0.5 + 0.5, y: 0.5 - (cy / cw) * 0.5, depth: cw };
  }
  /** The point on the ground under a place on the screen (fractions from the top left). */
  function ground(fx, fy) {
    const mx = (fx - 0.5) * cam.spread * cam.aspect, my = (0.5 - fy) * cam.spread;
    const r = [0, 1, 2].map((k) => cam.ahead[k] + cam.side[k] * mx + cam.over[k] * my);
    if (r[1] >= -1e-4) return null;
    const t = -cam.eye[1] / r[1];
    return [cam.eye[0] + r[0] * t, cam.eye[2] + r[2] * t];
  }
  return { frame, project, ground, cam, layout: () => blocks, held: () => ({ "SHAPE-CORNERS": SHAPES.corners, "SHAPE-FACES": SHAPES.faces, "SHAPE-RANGES": SHAPES.ranges, "ORE-MAP": oreMap, "USE-MAP": useMap }) };
}

/** Where a thing is along a belt, in the belt's own frame (x left, z ahead), and how it is turned. */
export function beltPoint(bend, pos) {
  if (!bend) return [0, pos - 0.5, 0];
  const a = pos * Math.PI / 2, px = bend * 0.5, pz = 0.5;
  // Round the front corner on the side it came in from, from that side to the front.
  return bend > 0 ? [px - 0.5 * Math.sin(a), pz - 0.5 * Math.cos(a), a - Math.PI / 2] : [px + 0.5 * Math.sin(a), pz - 0.5 * Math.cos(a), Math.PI / 2 - a];
}

/** The light of the time of day: `t` from 0 (midnight) through 0.5 (noon) to 1. */
export function daylight(t) {
  const a = (t - 0.25) * Math.PI * 2, high = Math.sin(a), rise = Math.max(-1, Math.min(1, high));
  const dayness = clamp(high * 3 + 0.35, 0, 1), dusk = clamp(1 - Math.abs(high) * 4, 0, 1) * clamp(high * 4 + 1, 0, 1);
  // The sun swings from the east, high over the south, to the west; at night the moon stands in.
  const sunUp = Math.max(0.12, rise);
  const day = [Math.cos(a) * 0.75, sunUp, 0.55].map((x, k, v) => x / Math.hypot(...v));
  const moon = [-0.4, 0.75, 0.5].map((x, k, v) => x / Math.hypot(...v));
  const toward = mix3(moon, day, dayness).map((x, k, v) => x / Math.hypot(...v));
  const sun = mix3([0.55, 0.65, 1.0], mix3([1.0, 0.92, 0.8], [1.0, 0.55, 0.28], dusk), dayness);
  return {
    toward, sun, sunPower: lerp(0.45, 3.0, dayness) * (1 - dusk * 0.3), fill: mix3([0.25, 0.3, 0.5], [0.5, 0.6, 0.85], dayness), fillPower: lerp(0.1, 0.35, dayness),
    sky: mix3([0.04, 0.05, 0.1], mix3([0.22, 0.28, 0.42], [0.3, 0.24, 0.3], dusk), dayness), ground: mix3([0.02, 0.02, 0.03], [0.16, 0.13, 0.08], dayness),
    rim: mix3([0.1, 0.12, 0.25], mix3([0.3, 0.33, 0.4], [0.5, 0.3, 0.2], dusk), dayness), haze: mix3([0.04, 0.05, 0.09], mix3([0.44, 0.48, 0.55], [0.62, 0.42, 0.32], dusk), dayness),
    night: 1 - dayness, dusk,
  };
}
