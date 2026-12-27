// The page: it loads the COBOL, puts it on cob3d's stage, runs the works, and keeps the panels up
// to date. The rules are in RECIPES and PLANT, the pictures in the GPU programs, and the belts in
// sim.js; this file moves the camera, takes what you build and shows you how it is going.
import { createEngine, loadSources } from "../vendor/cob3d/src/cob3d.js";
import { compile, withDial, CobolError } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { editor, esc } from "./editor.js";
import { shapesBook } from "./books.js";
import { PROGRAMS, QUIET, BOOKS, passes } from "./programs.js";
import { checkedRule, RULE_BOOKS } from "./cpu.js";
import { createRender, SHAPES } from "./render.js";
import { createPace } from "./pace.js";
import { ITEM, MACHINE, ITEMS, MACHINES, BUILDABLE, DX, DZ } from "./rules.js";
import { W, H, ROOM, tileOf } from "./world.js";
import {
  newWorks, applyBook, swapPlant, tick, TICK, stockOf, priceOf, can, unlocked, recipesFor, recipe, studyState, study, at, oreAt, canPlace, place, remove, turn,
  setRecipe, recipeOf, outTile, oreUnder, wind, perMinute, power,
} from "./sim.js";
import { createForeman } from "./autopilot.js";
import { freeze, thaw, SAVE_KEY } from "./save.js";
import { startSound, setSound, soundOn, sfx, startMusic, setMusic, hum } from "./sound.js";

const $ = (s) => document.querySelector(s);
// A checkout on Windows can turn line ends into CR LF; a textarea only keeps LF, so keep LF throughout.
const text = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return (await r.text()).replace(/\r\n/g, "\n"); };
const loading = (what) => { $("#loading-what").textContent = what; };
function sorry(message) { $("#sorry").textContent = message; $("#sorry").hidden = false; }
const params = new URLSearchParams(location.search);
const fmt = (n) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString("en-US") : (Math.round(n * 10) / 10).toString());
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
function toast(message, kind = "") { const d = document.createElement("div"); d.textContent = message; if (kind) d.className = kind; $("#toast").append(d); setTimeout(() => d.remove(), 4600); while ($("#toast").children.length > 4) $("#toast").firstChild.remove(); }
const SHORT = { 5: "bead", 6: "wire", 7: "glass", 8: "plane", 9: "valve", 10: "board", 11: "module" };
const itemName = (i, n = 1) => (n === 1 ? ITEMS[i]?.name.toLowerCase() : ITEMS[i]?.plural) ?? "?";
const chip = (i, n, have = null) => `<span class="chip${have !== null && have < n ? " short" : ""}"><i style="background:${ITEMS[i].ui}"></i>${n} ${esc(itemName(i, n))}</span>`;
const costText = (cost, s = null) => cost.map((c) => chip(c.item, c.count, s ? stockOf(s, c.item) : null)).join(" ");

/* ---- the COBOL */
const fileOf = (name) => `cobol/${name}.${PROGRAMS.find((p) => p.name === name)?.cpu ? "cbl" : "cob"}`;
const names = [...PROGRAMS.map((p) => p.name), ...QUIET];
const original = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await text(fileOf(n))])));
const ownBooks = Object.fromEntries(await Promise.all(BOOKS.map(async (n) => [n, await text(`cobol/${n}.cpy`)])));
const ruleBooks = Object.fromEntries(await Promise.all(RULE_BOOKS.map(async (n) => [n, await text(`cobol/${n}.cpy`)])));
const engineSources = await loadSources(new URL("../vendor/cob3d/cobol/", import.meta.url));
const sources = { ...original }, running = { ...original };
const cobol = {};
loading("Compiling RECIPES and PLANT for the CPU");
cobol.RECIPES = checkedRule("RECIPES", original.RECIPES, ruleBooks);
cobol.PLANT = checkedRule("PLANT", original.PLANT, ruleBooks, cobol);

/* ---- cob3d, on the canvas */
let quality = params.get("quality") ?? localStorage.getItem("ferrite quality") ?? "auto";
let shadows = (params.get("shadows") ?? localStorage.getItem("ferrite shadows") ?? "on") !== "off";
let engine = null, stage = null;
const render = createRender();
const pixelRatio = () => Math.min(globalThis.devicePixelRatio ?? 1, quality === "1" ? 2 : 1.5);
const drawPasses = (from) => passes(from, render.layout(), SHAPES, { shadows });
try {
  engine = await createEngine($("#screen"), { sources: { programs: engineSources.programs, books: { ...engineSources.books, ...ownBooks } }, ground: false, sky: false, direct: false, pixelRatio: pixelRatio() });
  stage = engine.stage;
  stage.hold(render.held());
  const gl = stage.gl, x = gl.getExtension("WEBGL_debug_renderer_info");
  $("#gpu-name").textContent = `Drawn with ${x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}.`;
} catch (e) {
  sorry(e.message.includes("WebGL") ? "This browser has no WebGL 2, so the COBOL has no graphics card to run on. You can still read and edit the COBOL." : e.message);
}
function redraw() {
  if (!stage) return true;
  const { ok, error } = stage.edit(drawPasses(running));
  if (!ok) sorry(`${error.file || error.name} line ${error.line}: ${error.message}`);
  return ok;
}
if (stage) {
  loading("Compiling the COBOL for your graphics card");
  await new Promise((r) => setTimeout(r, 30));
  redraw();
}

/* ---- the works */
let state = null, demo = null, demoForeman = null, mode = "title", edits = 0, speed = 1, paused = false, foreman = null, acc = 0, saidOver = false;
const ui = {
  tool: 0, dir: 0, hover: null, tile: null, selected: null, drag: null, flashes: [], last: {},
  cam: { target: [0, 0, 0], yaw: 25, pitch: 52, dist: 46, fov: 40 }, want: null,
};
ui.want = { ...ui.cam, target: [...ui.cam.target] };
const cur = () => (mode === "title" ? demo : state);
function newDemo() {
  demo = newWorks({ seed: `demo ${Math.floor(Math.random() * 1e6)}` }, { ...cobol });
  demoForeman = createForeman(demo);
  // Let the foreman get a few cells going before anyone looks.
  for (let k = 0; k < 900 && !demo.over; k++) { demoForeman.act(); for (let i = 0; i < 30; i++) tick(demo); }
}
newDemo();

/* ---- the title */
const randomSeed = () => `${["Basin", "Bog", "Ridge", "Copper", "Quarry", "Fen", "Shale"][Math.floor(Math.random() * 7)]} ${Math.floor(Math.random() * 900 + 100)}`;
$("#seed").value = params.get("seed") ?? randomSeed();
const saved = localStorage.getItem(SAVE_KEY);
if (saved) { try { const d = JSON.parse(saved); $("#continue").hidden = false; $("#continue-when").textContent = clock(d.time); } catch { /* an old save */ } }
$("#begin").onclick = () => { startSound(); begin(newWorks({ seed: $("#seed").value.trim() || randomSeed() }, { ...cobol })); };
$("#reseed").onclick = () => { $("#seed").value = randomSeed(); sfx("click"); };
$("#continue").onclick = () => { startSound(); try { begin(thaw(localStorage.getItem(SAVE_KEY), { ...cobol })); } catch (e) { toast(e.message, "bad"); } };
$("#end-new").onclick = () => { $("#end").hidden = true; toTitle(); };
$("#end-on").onclick = () => { $("#end").hidden = true; paused = false; ui.after = true; };

function begin(s) {
  state = s;
  applyRules(state);
  mode = "play"; saidOver = !!s.over; ui.after = !!s.over; paused = false; speed = 1; acc = 0; foreman = null;
  ui.selected = null; ui.tool = 0; ui.drag = null;
  ui.want = { target: [0, 0, 6], yaw: 20, pitch: 55, dist: 34, fov: 40 };
  $("#app").classList.remove("title-on");
  $("#title").hidden = true;
  buildBar(); side(); hud(); guide(); speedButtons();
  startMusic();
  sfx("open");
  save();
}
function toTitle() {
  save();
  mode = "title"; state = null; foreman = null;
  $("#app").classList.add("title-on");
  $("#title").hidden = false;
  const d = localStorage.getItem(SAVE_KEY);
  $("#continue").hidden = !d;
  if (d) try { $("#continue-when").textContent = clock(JSON.parse(d).time); } catch { /* */ }
  closeModal();
}
function save() { if (state && !state.over) try { localStorage.setItem(SAVE_KEY, freeze(state)); } catch { /* full, or private */ } }
setInterval(() => { if (mode === "play") save(); }, 20000);
addEventListener("visibilitychange", () => { if (document.hidden) save(); });
addEventListener("pagehide", save);

/* ---- the camera and the pointer */
const canvas = $("#screen");
const keys = new Set();
const fraction = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
function tileUnder(e) {
  const g = render.ground(...fraction(e));
  if (!g) return null;
  const [x, z] = tileOf(g[0], g[1]);
  return x >= 0 && z >= 0 && x < W && z < H ? [x, z] : null;
}
const pointers = new Map();
let gesture = null;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  startSound();
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (mode !== "play") return;
  if (pointers.size === 2) { ui.drag = null; gesture = { kind: "pinch", ...pinch() }; return; }
  const t = tileUnder(e);
  ui.tile = t;
  if (e.button === 1 || e.button === 2) { gesture = { kind: "turn", x: e.clientX, y: e.clientY, moved: 0, button: e.button, tile: t }; return; }
  if (ui.tool && t) { gesture = { kind: "build" }; startBuild(t); return; }
  gesture = { kind: "pan", x: e.clientX, y: e.clientY, moved: 0, tile: t, ground: render.ground(...fraction(e)) };
});
canvas.addEventListener("pointermove", (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const t = tileUnder(e);
  ui.tile = t;
  tip(e, t);
  if (!gesture) return;
  if (gesture.kind === "pinch" && pointers.size === 2) {
    const now = pinch();
    ui.want.dist = clampDist(ui.want.dist * gesture.span / Math.max(20, now.span));
    ui.want.yaw += (now.angle - gesture.angle) * 180 / Math.PI;
    Object.assign(gesture, now);
  } else if (gesture.kind === "turn") {
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    gesture.moved += Math.abs(dx) + Math.abs(dy); gesture.x = e.clientX; gesture.y = e.clientY;
    ui.want.yaw -= dx * 0.3; ui.want.pitch = Math.max(28, Math.min(84, ui.want.pitch + dy * 0.25));
  } else if (gesture.kind === "pan") {
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    gesture.moved += Math.abs(dx) + Math.abs(dy); gesture.x = e.clientX; gesture.y = e.clientY;
    const per = (ui.cam.dist * render.cam.spread) / canvas.clientHeight, a = ui.want.yaw * Math.PI / 180;
    // Screen right is the camera's side; screen up is away from the eye, along the ground.
    ui.want.target[0] -= (Math.cos(a) * dx - Math.sin(a) * dy * 1.3) * per;
    ui.want.target[2] -= (-Math.sin(a) * dx - Math.cos(a) * dy * 1.3) * per;
    clampTarget();
  } else if (gesture.kind === "build" && ui.drag && t) moveBuild(t);
});
const up = (e) => {
  pointers.delete(e.pointerId);
  if (!gesture) return;
  const g = gesture;
  if (g.kind === "build") endBuild();
  else if (g.kind === "pan" && g.moved < 6 && mode === "play") pick(g.tile);
  else if (g.kind === "turn" && g.moved < 6 && mode === "play") { if (ui.tool) { ui.tool = 0; buildBar(); } else if (g.tile) takeAway(g.tile); }
  gesture = pointers.size ? gesture : null;
  if (g.kind === "pinch" && pointers.size < 2) gesture = null;
};
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", (e) => { pointers.delete(e.pointerId); ui.drag = null; gesture = null; });
canvas.addEventListener("pointerleave", () => { $("#tip").hidden = true; if (!gesture) ui.tile = null; });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); ui.want.dist = clampDist(ui.want.dist * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
function pinch() { const [a, b] = [...pointers.values()]; return { span: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }; }
const clampDist = (d) => Math.max(10, Math.min(120, d));
function clampTarget() { for (const k of [0, 2]) ui.want.target[k] = Math.max(-W / 2, Math.min(W / 2, ui.want.target[k])); }

/* ---- building */
const sizeOf = (kind) => MACHINES[kind].size;
const cornerFor = (kind, [tx, tz]) => { const k = sizeOf(kind), o = Math.floor((k - 1) / 2); return [tx - o, tz - o]; };
function facing(kind, x, z) {
  // A reader by the Machine Room faces away from it.
  if (kind === MACHINE.READER) for (let d = 0; d < 4; d++) if (at(state, x - DX[d], z - DZ[d])?.kind === MACHINE.ROOM) return d;
  return ui.dir;
}
/** The belts a drag from `a` to `b` would lay: along the longer way first, then round the corner. */
function beltLine(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  if (!dx && !dz) return [{ x: a[0], z: a[1], dir: ui.dir, bend: 0, role: "one" }];
  const wide = Math.abs(dx) >= Math.abs(dz);
  const first = wide ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3);
  const second = wide ? (dz > 0 ? 1 : dz < 0 ? 3 : first) : (dx > 0 ? 0 : dx < 0 ? 2 : first);
  const n1 = wide ? Math.abs(dx) : Math.abs(dz), n2 = wide ? Math.abs(dz) : Math.abs(dx), out = [];
  let x = a[0], z = a[1];
  for (let i = 0; i < n1; i++) { out.push({ x, z, dir: first, bend: 0 }); x += DX[first]; z += DZ[first]; }
  for (let i = 0; i < n2; i++) { out.push({ x, z, dir: second, bend: i === 0 ? bendFor(first, second) : 0 }); x += DX[second]; z += DZ[second]; }
  out.push({ x, z, dir: n2 ? second : first, bend: 0 });
  out.forEach((t, i) => { t.role = i === 0 ? "start" : i === out.length - 1 ? "end" : "mid"; });
  return out;
}
const bendFor = (from, to) => (from === (to + 1) % 4 ? 1 : from === (to + 3) % 4 ? -1 : 0);
/** What a belt laid on (x, z) facing `dir` would do there: lay one, cross another with a bridge,
 *  turn one, or leave it. A drag that ends on a belt joins it from the side. */
function beltAt(x, z, dir, role = "one") {
  const e = at(state, x, z);
  if (!e) { const c = canPlace(state, MACHINE.BELT, x, z, dir); return { act: "lay", ok: c.ok, why: c.why }; }
  if (e.kind !== MACHINE.BELT || role === "end" || e.dir === dir) return { act: "none", ok: true };
  if (role === "mid" && e.dir % 2 !== dir % 2) { const c = can(state, priceOf(state, MACHINE.BRIDGE).cost); return { act: "cross", ok: c, why: c ? "" : "Not enough for a bridge." }; }
  return { act: "turn", ok: true };
}
function startBuild(t) {
  if (ui.tool === "remove") { ui.drag = { from: t, to: t }; return; }
  if (ui.tool === MACHINE.BELT) { ui.drag = { from: t, to: t }; return; }
  ui.drag = { from: t, to: t, one: true };
}
function moveBuild(t) { if (ui.drag) ui.drag.to = t; }
function endBuild() {
  const d = ui.drag;
  ui.drag = null;
  if (!d || !state) return;
  if (ui.tool === "remove") {
    const [x0, x1] = [Math.min(d.from[0], d.to[0]), Math.max(d.from[0], d.to[0])], [z0, z1] = [Math.min(d.from[1], d.to[1]), Math.max(d.from[1], d.to[1])];
    let n = 0;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (remove(state, x, z)) n++;
    if (n) { sfx("remove"); if (ui.selected && !state.ents.has(ui.selected.id)) ui.selected = null; side(); hud(); }
    return;
  }
  if (ui.tool === MACHINE.BELT) {
    const line = beltLine(d.from, d.to);
    let laid = 0, short = "";
    line.forEach((b) => {
      const what = beltAt(b.x, b.z, b.dir, b.role);
      if (what.act === "lay") { if (place(state, MACHINE.BELT, b.x, b.z, b.dir)) laid++; else short ||= what.why; }
      else if (what.act === "cross") { if (can(state, priceOf(state, MACHINE.BRIDGE).cost)) { remove(state, b.x, b.z); if (place(state, MACHINE.BRIDGE, b.x, b.z, 1)) laid++; } else short ||= what.why; }
      else if (what.act === "turn") { if (turn(state, at(state, b.x, b.z), b.dir)) laid++; }
    });
    if (laid) sfx("belt"); else if (short) { sfx("no"); toast(short, "bad"); }
    hud();
    return;
  }
  const kind = ui.tool, [x, z] = cornerFor(kind, d.to), dir = facing(kind, x, z);
  if (kind === MACHINE.BRIDGE && at(state, d.to[0], d.to[1])?.kind === MACHINE.BELT) {
    if (!can(state, priceOf(state, MACHINE.BRIDGE).cost)) { sfx("no"); toast("Not enough in the Machine Room for a bridge.", "bad"); return; }
    remove(state, d.to[0], d.to[1]);
  }
  const c = canPlace(state, kind, x, z, dir);
  if (!c.ok) { sfx("no"); toast(c.why, "bad"); return; }
  const e = place(state, kind, x, z, dir, { recipe: ui.last[kind] ?? 0 });
  if (!e) return;
  sfx("place");
  flash(e);
  if (kind === MACHINE.LOOM || kind === MACHINE.READER || (kind === MACHINE.KILN && ui.last[kind])) { ui.selected = e; side(); }
  hud(); guide();
}
function takeAway([x, z]) {
  const e = at(state, x, z);
  if (!e || e.kind === MACHINE.ROOM) return;
  remove(state, x, z);
  if (ui.selected === e) ui.selected = null;
  sfx("remove"); side(); hud();
}
function pick(t) {
  const e = t ? at(state, t[0], t[1]) : null;
  ui.selected = e && e !== ui.selected ? e : null;
  if (e) sfx("click");
  side();
}
function flash(e) {
  const c = [e.x + e.size / 2 - W / 2, 0.1, e.z + e.size / 2 - H / 2];
  ui.flashes.push({ at: c, size: e.size * 0.9 + 0.5, ink: [0.6, 1, 0.8], power: 1, life: 0 });
}
/** What you are about to build, for the renderer: ghosts and the patch of ground. */
function ghosts() {
  if (mode !== "play" || !ui.tool || !ui.tile) return { list: [], preview: null };
  if (ui.tool === "remove") {
    const d = ui.drag ?? { from: ui.tile, to: ui.tile };
    return { list: [], preview: { x0: Math.min(d.from[0], d.to[0]), z0: Math.min(d.from[1], d.to[1]), x1: Math.max(d.from[0], d.to[0]) + 1, z1: Math.max(d.from[1], d.to[1]) + 1, ok: false } };
  }
  if (ui.tool === MACHINE.BELT) {
    const line = ui.drag ? beltLine(ui.drag.from, ui.drag.to) : [{ x: ui.tile[0], z: ui.tile[1], dir: ui.dir, bend: 0, role: "one" }];
    const list = [];
    for (const b of line) {
      const w = beltAt(b.x, b.z, b.dir, b.role);
      if (w.act !== "none") list.push({ kind: w.act === "cross" ? MACHINE.BRIDGE : MACHINE.BELT, x: b.x, z: b.z, dir: b.dir, bend: b.bend, ok: w.ok });
    }
    return { list, preview: null };
  }
  const kind = ui.tool, [x, z] = cornerFor(kind, ui.tile), dir = facing(kind, x, z);
  const onBelt = kind === MACHINE.BRIDGE && at(state, ui.tile[0], ui.tile[1])?.kind === MACHINE.BELT;
  const c = onBelt ? { ok: can(state, priceOf(state, kind).cost) } : canPlace(state, kind, x, z, dir);
  return { list: [{ kind, x, z, dir, bend: 0, ok: c.ok }], preview: { x0: x, z0: z, x1: x + sizeOf(kind), z1: z + sizeOf(kind), ok: c.ok } };
}
function choose(tool) {
  if (mode !== "play") return;
  if (tool && tool !== "remove" && !unlocked(state, tool)) { sfx("no"); toast(`${MACHINES[tool].name}: ${lockedWhy(tool)}`, "bad"); return; }
  ui.tool = ui.tool === tool ? 0 : tool;
  ui.drag = null;
  sfx("click");
  buildBar();
}
const lockedName = (kind) => (state.book.studies.find((x) => x?.gives.includes(kind)) ?? state.book.studies[priceOf(state, kind).study])?.name ?? "later";
function lockedWhy(kind) {
  const st = state.book.studies.find((x) => x?.gives.includes(kind)) ?? state.book.studies[priceOf(state, kind).study];
  return st ? `study ${st.name} first.` : "not yet.";
}

/* ---- the panels */
function buildBar() {
  if (!state) return;
  const tools = [...BUILDABLE, "remove"];
  $("#build").replaceChildren(...tools.map((k) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.tool = k;
    if (k === "remove") { b.innerHTML = `<kbd>X</kbd><span class="icon i-remove"></span><b>Take up</b><small>gives back its cost</small>`; b.className = "remove"; }
    else {
      const m = MACHINES[k], p = priceOf(state, k), open = unlocked(state, k);
      b.innerHTML = `<kbd>${m.hot}</kbd><span class="icon i-${m.key}"></span><b>${esc(m.name)}</b><small>${open ? p.cost.map((c) => `${c.count} ${SHORT[c.item] ?? esc(itemName(c.item, c.count))}`).join(" · ") : "🔒 " + esc(lockedName(k))}</small>`;
      b.classList.toggle("locked", !open);
      b.classList.toggle("short", open && !can(state, p.cost));
      b.title = m.what;
    }
    b.setAttribute("aria-pressed", ui.tool === k || String(ui.tool) === String(k));
    b.onclick = () => choose(k === "remove" ? "remove" : +k);
    return b;
  }));
  $("#tool-hint").textContent = ui.tool === MACHINE.BELT ? "Drag to lay belt · it runs the way you drag · cross a belt to bridge it" :
    ui.tool === "remove" ? "Click or drag over what to take up" : ui.tool ? `R turns it (facing ${["east", "south", "west", "north"][ui.dir]}) · right click to stop building` : "Drag to look round · right drag to turn · wheel to zoom · click a machine";
}
function hud() {
  const s = state;
  if (!s) return;
  if (ui.studied !== s.done.size) { ui.studied = s.done.size; buildBar(); }
  const per = perMinute(s);
  const show = [ITEM.BEAD, ITEM.WIRE, ITEM.GLASS, ITEM.CORE, ITEM.VALVE, ITEM.GATE, ITEM.MODULE, ITEM.MAGNETITE, ITEM.MALACHITE, ITEM.QUARTZ, ITEM.PEAT];
  $("#stock").innerHTML = show.filter((i) => i <= ITEM.WIRE || stockOf(s, i) > 0 || per[i] > 0 || s.delivered[i] > 0).map((i) =>
    `<div class="item" title="${esc(ITEMS[i].name)}: ${esc(ITEMS[i].what)}"><i style="background:${ITEMS[i].ui}"></i><b>${fmt(stockOf(s, i))}</b><span>${esc(ITEMS[i].plural)}</span><em>${per[i] ? `+${per[i]}/min` : ""}</em></div>`).join("");
  const p = power(s), short = p.wanted > 0 && p.share < 0.995;
  $("#power b").textContent = `${fmt(p.made)} / ${fmt(p.wanted)}`;
  $("#power").classList.toggle("short", short);
  $("#power .meter div").style.width = `${Math.min(100, p.wanted ? (p.made / p.wanted) * 100 : 100)}%`;
  $("#power i").textContent = short ? `machines at ${Math.round(p.share * 100)}%` : "enough";
  $("#shift b").textContent = clock(s.time);
  const next = nextStudy(s);
  $("#study-name").textContent = next ? next.name : s.over ? "The mainframe is up" : "All done";
  $("#study-bar").style.width = `${next ? Math.round(readiness(s, next) * 100) : 100}%`;
  $("#study-button").classList.toggle("ready", !!next && studyState(s, next.id) === "ready");
  for (const b of $("#build").children) {
    const k = +b.dataset.tool;
    if (k) b.classList.toggle("short", unlocked(s, k) && !can(s, priceOf(s, k).cost));
  }
}
const readiness = (s, st) => (st.cost.length ? st.cost.reduce((a, c) => a + Math.min(1, stockOf(s, c.item) / c.count), 0) / st.cost.length : 1);
function nextStudy(s) {
  if (s.over) return null;
  const open = s.book.studies.filter((st) => st && ["ready", "open"].includes(studyState(s, st.id)));
  if (!open.length) return null;
  return open.sort((a, b) => (studyState(s, b.id) === "ready") - (studyState(s, a.id) === "ready") || readiness(s, b) - readiness(s, a))[0];
}

/** The machine you have chosen: what it is doing, and what you can set it to. */
function side() {
  const s = state, e = ui.selected && s?.ents.has(ui.selected.id) ? ui.selected : null;
  ui.selected = e;
  $("#app").classList.toggle("picked", !!e);
  if (!e) { $("#side").hidden = true; return; }
  $("#side").hidden = false;
  const m = MACHINES[e.kind], L = s.plant.L, i = e.slot;
  let body = `<header><span class="icon i-${m.key}"></span><h2>${esc(m.name)}</h2><button class="close" data-o="close" aria-label="Close">×</button></header><p class="sub">${esc(m.what)}</p>`;
  if (e.kind === MACHINE.ROOM) {
    body += `<div class="status" id="side-status"></div><h3>What came in, all shift</h3><div class="chips">${[5, 6, 7, 8, 9, 10, 11, 1, 2, 3, 4].filter((k) => s.delivered[k]).map((k) => chip(k, s.delivered[k])).join(" ") || "<span class=sub>Nothing yet. Belt something into it.</span>"}</div>`;
  } else if (e.kind === MACHINE.BELT || e.kind === MACHINE.FORK || e.kind === MACHINE.BRIDGE) {
    body += `<div class="status" id="side-status"></div>`;
  } else {
    body += `<div class="status" id="side-status"></div><div class="progress"><div id="side-progress"></div></div>`;
    const choices = e.kind === MACHINE.READER ? [ITEM.BEAD, ITEM.WIRE, ITEM.GLASS, ITEM.CORE, ITEM.VALVE, ITEM.GATE, ITEM.MAGNETITE, ITEM.MALACHITE, ITEM.QUARTZ, ITEM.PEAT].map((k) => ({ id: k, label: chip(k, 1).replace(/>1 /, ">") }))
      : e.kind === MACHINE.KILN || e.kind === MACHINE.LOOM ? recipesFor(s, e.kind).map((r) => ({ id: r.id, label: `${r.ins.map((q) => `${q.count} ${esc(itemName(q.item, q.count))}`).join(" + ")} → <b>${r.outCount} ${esc(itemName(r.out, r.outCount))}</b> <small>${fmt(r.seconds)} s</small>` })) : [];
    if (choices.length) {
      const now = recipeOf(s, e);
      body += `<h3>${e.kind === MACHINE.READER ? "Read out" : "Recipe"}</h3><div class="recipes">${e.kind === MACHINE.KILN ? `<button data-recipe="0" aria-pressed="${now === 0}">Whatever it is given first</button>` : ""}${choices.map((c) => `<button data-recipe="${c.id}" aria-pressed="${now === c.id}">${c.label}</button>`).join("")}</div>`;
      if (e.kind === MACHINE.LOOM) body += `<p class="sub">Point belts into any side of the loom. It takes only what its recipe needs.</p>`;
      if (e.kind === MACHINE.READER) body += `<p class="sub">It leaves the last ${keepBack()} in the Machine Room, for building.</p>`;
    }
  }
  if (e.kind !== MACHINE.ROOM) body += `<div class="acts">${e.kind !== MACHINE.BRIDGE && e.kind !== MACHINE.VANE ? `<button data-o="turn">Turn <kbd>R</kbd></button>` : ""}<button data-o="remove" class="danger">Take up <kbd>X</kbd></button></div>`;
  $("#side-body").innerHTML = body;
  live();
}
$("#side-body").addEventListener("click", (ev) => {
  const t = ev.target.closest("button");
  if (!t || !state || !ui.selected) return;
  const e = ui.selected;
  if (t.dataset.recipe !== undefined) { setRecipe(state, e, +t.dataset.recipe); ui.last[e.kind] = +t.dataset.recipe; sfx("pick"); side(); }
  if (t.dataset.o === "close") { ui.selected = null; side(); }
  if (t.dataset.o === "turn") { turn(state, e, (e.dir + 1) % 4); sfx("click"); }
  if (t.dataset.o === "remove") takeAway([e.x, e.z]);
});
const dialOf = (name, dial, fallback) => cobol[name]?.dials?.find((d) => d.name === dial)?.value ?? fallback;
const keepBack = () => dialOf("PLANT", "KEEP-BACK", 60);
/** The words for what a machine is doing now. */
function doing(s, e) {
  const L = s.plant.L, i = e.slot, p = power(s);
  if (e.kind === MACHINE.ROOM) { const n = s.recent.filter((r) => r[0] > s.time - 60).length; return { text: `${n} things came in in the last minute. It runs the works on ${fmt(p.made)} power of its own and the vanes'.`, good: n > 0 }; }
  if (e.kind === MACHINE.BELT) return { text: `${e.items.length} on it, going ${["east", "south", "west", "north"][e.dir]}${e.bend ? ", round the bend" : ""}.`, good: true };
  if (e.kind === MACHINE.FORK) return { text: e.hold ? `Holding ${itemName(e.hold)}, for the next belt with room.` : "Waiting for something to deal out.", good: !!e.hold };
  if (e.kind === MACHINE.BRIDGE) { const n = e.carry.filter(Boolean).length; return { text: n ? `Carrying ${n} across.` : "Nothing crossing.", good: n > 0 }; }
  const working = L.M_WORKING[i], slow = p.share < 0.995 ? ` Slowed to ${Math.round(p.share * 100)}%: the works want more power.` : "";
  if (e.kind === MACHINE.VANE) { const w = wind(s.time); return { text: `Making ${fmt(-priceOf(s, MACHINE.VANE).power * w * L.VANE_SPEED)} power in a ${w > 0.95 ? "strong" : w > 0.6 ? "fair" : "light"} wind.`, good: true }; }
  if (e.kind === MACHINE.DYNAMO) return working ? { text: `Burning peat for ${fmt(-priceOf(s, MACHINE.DYNAMO).power)} power, as hard as the works need. ${L.M_HELD_1[i]} peat waiting.`, good: true } : { text: L.M_HELD_1[i] ? "Idle: the works have power enough." : "Out of peat. Belt peat into it.", good: false };
  if (e.kind === MACHINE.BORE) {
    if (L.M_MADE[i] >= dialOf("PLANT", "OUTPUT-ROOM", 6)) return { text: `Full: nothing takes the ${itemName(e.ore)} from its chute. Put a kiln or a belt where the arrow points.`, good: false };
    return { text: `Bringing up ${itemName(e.ore)} from ${Math.round(L.M_GROUND[i] * 100)}% ore ground.${slow}`, good: !!working };
  }
  if (e.kind === MACHINE.READER) {
    const item = L.M_RECIPE[i];
    if (!item) return { text: "Choose what to read out of the Machine Room.", good: false };
    if (stockOf(s, item) <= keepBack()) return { text: `Waiting: the Machine Room has ${fmt(stockOf(s, item))} ${itemName(item, 2)}, and keeps the last ${keepBack()}.`, good: false };
    if (L.M_MADE[i] >= 2) return { text: `The belt ahead is full of ${itemName(item, 2)}.`, good: true };
    return { text: `Reading ${itemName(item, 2)} onto the belt.`, good: true };
  }
  const r = recipe(s, L.M_RECIPE[i]);
  if (!r) return { text: e.kind === MACHINE.KILN ? "Cold. It takes up a recipe from the first ore it is given." : "Choose a recipe.", good: false };
  if (L.M_MADE[i] >= dialOf("PLANT", "OUTPUT-ROOM", 6)) return { text: `Full of ${itemName(r.out, 2)}. Point its mouth (the arrow) at a belt to the Machine Room.`, good: false };
  if (working) return { text: `Making ${itemName(r.out, 2)}.${slow}`, good: true };
  const want = r.ins.filter((q) => L[`M_HELD_${q.slot}`][i] < q.count).map((q) => `${q.count - L[`M_HELD_${q.slot}`][i]} ${itemName(q.item, q.count - L[`M_HELD_${q.slot}`][i])}`);
  return { text: want.length ? `Waiting for ${want.join(" and ")}.` : "Starting.", good: false };
}
function live() {
  const e = ui.selected, s = state;
  if (!e || !s || $("#side").hidden) return;
  const d = doing(s, e), el = $("#side-status");
  if (el) { el.textContent = d.text; el.className = `status ${d.good ? "good" : "wait"}`; }
  const bar = $("#side-progress");
  if (bar && e.slot >= 0) bar.style.width = `${Math.round(Math.min(1, s.plant.L.M_PROGRESS[e.slot]) * 100)}%`;
}

/** The first steps, ticked off as you take them. */
const STEPS = [
  { text: "Put a <b>bore</b> <kbd>2</kbd> on the black magnetite.", done: (s) => s.machines.some((m) => m.kind === MACHINE.BORE && m.ore === ITEM.MAGNETITE) },
  { text: "Put a <b>kiln</b> <kbd>3</kbd> where the bore's arrow points, so the ore drops in.", done: (s) => s.machines.some((m) => m.kind === MACHINE.KILN && s.machines.some((b) => b.kind === MACHINE.BORE && at(s, ...outTile(b)) === m)) },
  { text: "Drag <b>belt</b> <kbd>1</kbd> from the kiln's mouth into the Machine Room.", done: (s) => s.delivered[ITEM.BEAD] > 0 },
  { text: "Do it again on green malachite, for <b>wire</b>.", done: (s) => s.delivered[ITEM.WIRE] > 0 },
  { text: "Study <b>Weaving</b> <kbd>T</kbd>.", done: (s) => s.done.has(1) },
  { text: "Put <b>readers</b> <kbd>7</kbd> by the Machine Room for beads and wire, and belt them into a <b>loom</b> <kbd>4</kbd> weaving core planes. Belt the planes home.", done: (s) => s.delivered[ITEM.CORE] > 0 },
  { text: "Keep studying, and build up. <b>IPL</b> boots the mainframe and ends the shift.", done: (s) => !!s.over },
];
function guide() {
  if (!state) return;
  const n = STEPS.findIndex((st) => !st.done(state));
  const g = $("#guide");
  if (n < 0 || ui.guideOff) { g.hidden = true; return; }
  g.hidden = false;
  const html = `<button class="close" data-o="guide-off" aria-label="Hide">×</button><b>Shift notes</b><ol>${STEPS.map((st, i) => `<li class="${i < n ? "done" : i === n ? "now" : ""}">${st.text}</li>`).slice(Math.max(0, n - 1), n + 2).join("")}</ol>`;
  if (g.dataset.n !== String(n)) { g.innerHTML = html; g.dataset.n = n; if (n > 0) sfx("step"); }
}
$("#guide").addEventListener("click", (e) => { if (e.target.closest("[data-o=guide-off]")) { ui.guideOff = true; guide(); } });

/* ---- sheets */
function openModal(html, kind = "") { $("#modal-body").innerHTML = html; $("#modal .sheet").className = `sheet ${kind}`; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", (e) => { if (e.target === $("#modal") || e.target.closest(".close")) closeModal(); });
function openStudies() {
  const s = state;
  if (!s) return;
  const cards = s.book.studies.filter(Boolean).map((st) => {
    const now = studyState(s, st.id), after = st.after ? s.book.studies[st.after] : null;
    return `<div class="study ${now}${st.id === 12 ? " final" : ""}"><b>${esc(st.name)}</b><p>${esc(st.what)}</p><div class="chips">${costText(st.cost, now === "done" ? null : s)}</div>${
      now === "done" ? `<em>Studied</em>` : now === "locked" ? `<em>After ${esc(after?.name ?? "?")}</em>` : `<button data-study="${st.id}" ${now === "ready" ? "" : "disabled"}>Study</button>`}</div>`;
  }).join("");
  openModal(`<h2>Studies</h2><p class="sub">Each study takes what it costs out of the Machine Room. The last one boots the mainframe.</p><div class="studies">${cards}</div>`, "wide");
}
$("#modal-body").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.study) {
    const id = +b.dataset.study;
    if (study(state, id)) { const st = state.book.studies[id]; sfx("study"); toast(`Studied ${st.name}: ${st.what}`, "good"); buildBar(); hud(); guide(); if (!state.over) openStudies(); else closeModal(); }
  }
  const o = b.dataset.o;
  if (o === "title") toTitle();
  if (o === "sound") { setSound(!soundOn()); b.setAttribute("aria-pressed", soundOn()); }
  if (o === "shadows") { shadows = !shadows; localStorage.setItem("ferrite shadows", shadows ? "on" : "off"); redraw(); b.setAttribute("aria-pressed", shadows); }
  if (o === "foreman") { setForeman(!foreman); b.setAttribute("aria-pressed", !!foreman); }
  if (b.dataset.quality) { quality = b.dataset.quality; localStorage.setItem("ferrite quality", quality); for (const x of b.parentElement.children) x.setAttribute("aria-pressed", x === b); }
  if (o === "help") openHelp();
});
function openOptions() {
  openModal(`<h2>Options</h2>
    <div class="opts">
      <label>Sound <button data-o="sound" aria-pressed="${soundOn()}">On</button></label>
      <label>Music <input data-o="music" type="range" min="0" max="1" step="0.05" value="0.4"></label>
      <label>Shadows <button data-o="shadows" aria-pressed="${shadows}">On</button></label>
      <label>Picture <span class="seg">${["auto", "1", "0.75", "0.5"].map((q) => `<button data-quality="${q}" aria-pressed="${quality === q}">${q === "auto" ? "Auto" : `${q * 100}%`}</button>`).join("")}</span></label>
      <label>Foreman <button data-o="foreman" aria-pressed="${!!foreman}">Lets the foreman build</button></label>
    </div>
    <p class="sub">The foreman builds bores, kilns, belts and looms for you where there is room, and studies what comes next. Turn them off to build it yourself.</p>
    <div class="row"><button data-o="help">How it works</button><button data-o="title">Back to the title</button></div>`);
  $("#modal-body input[data-o=music]").oninput = (e) => { startSound(); setMusic(+e.target.value); };
}
function setForeman(on) {
  foreman = on && state ? createForeman(state, { log: (m) => console.debug(`foreman: ${m}`) }) : null;
  toast(on ? "The foreman is building." : "The foreman has stopped.");
}
function openHelp() {
  openModal(`<h2>How the works work</h2>
  <div class="help">
    <div><h3>The chain</h3><p><b>Bores</b> stand on ore and drop it out of their chute. Put a <b>kiln</b> under the chute and it fires the ore: magnetite into ferrite beads, malachite into wire, quartz into glass. Belt what a kiln makes into the <b>Machine Room</b>.</p>
    <p>Everything in the Machine Room is yours to build with and to study with. <b>Readers</b> by its walls read things back out onto belts, for <b>looms</b> to weave into core planes, valves, gate boards and frame modules.</p></div>
    <div><h3>Belts</h3><p>A belt pointing into a machine feeds it; a machine sends what it makes out of the side it faces (the arrow when you choose it). Belts can join from the side. Drag across a belt to bridge over it. A <b>fork</b> deals three ways.</p>
    <h3>Power</h3><p>Every machine but a belt wants power. The Machine Room makes some, <b>windvanes</b> make more as the wind blows, and a <b>dynamo</b> burns peat. Short of power, everything slows.</p></div>
    <div><h3>Keys</h3><p><kbd>1</kbd>–<kbd>9</kbd> build · <kbd>R</kbd> turn · <kbd>X</kbd> take up · <kbd>T</kbd> studies · <kbd>C</kbd> the COBOL · <kbd>Space</kbd> pause · <kbd>F</kbd> faster · <kbd>WASD</kbd> look round · <kbd>Q</kbd> <kbd>E</kbd> turn the view · <kbd>Esc</kbd> stop.</p>
    <h3>The COBOL</h3><p>RECIPES is the book of the works and PLANT runs every machine ten times a second. Change a number and the works follow at once. The rest is how it is drawn, on your graphics card.</p></div>
  </div>`, "wide");
}

/* ---- the end */
function endScreen() {
  const o = state.over;
  $("#end-text").textContent = `The mainframe booted at ${clock(o.time)} into the shift, on ${o.built} things you built${edits ? ` and ${edits} change${edits > 1 ? "s" : ""} to the COBOL` : ""}. Its first job is already running.`;
  $("#end").hidden = false;
  localStorage.removeItem(SAVE_KEY);
  sfx("boot");
}

/* ---- keys */
addEventListener("keydown", (e) => {
  if (e.target.closest?.("textarea, input, select")) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === "escape") {
    if (!$("#modal").hidden) closeModal(); else if (!$("#code").hidden) $("#code").hidden = true; else if (ui.tool) { ui.tool = 0; buildBar(); } else if (ui.selected) { ui.selected = null; side(); }
    e.preventDefault(); return;
  }
  if (mode !== "play") return;
  if (!$("#modal").hidden) return;
  keys.add(k);
  const hot = BUILDABLE.find((b) => MACHINES[b].hot === k);
  if (hot) choose(hot);
  else if (k === "x") choose("remove");
  else if (k === "r") {
    if (ui.tool) { ui.dir = (ui.dir + (e.shiftKey ? 3 : 1)) % 4; buildBar(); sfx("click"); }
    else if (ui.selected) { turn(state, ui.selected, (ui.selected.dir + 1) % 4); sfx("click"); }
  } else if (k === "t") openStudies();
  else if (k === "c") openCode();
  else if (k === " ") { setPaused(!paused); e.preventDefault(); }
  else if (k === "f") setSpeed(speed >= 4 ? 1 : speed * 2);
  else if (k === "delete" || k === "backspace") { if (ui.selected) takeAway([ui.selected.x, ui.selected.z]); }
  else if (k === "h" || k === "?") openHelp();
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());
function setPaused(p) { paused = p; speedButtons(); sfx("click"); }
function setSpeed(n) { speed = n; paused = false; speedButtons(); sfx("click"); }
function speedButtons() { for (const b of $("#speed").children) b.setAttribute("aria-pressed", b.dataset.speed === "0" ? paused : !paused && +b.dataset.speed === speed); }
$("#speed").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.speed === "0") setPaused(!paused); else setSpeed(+b.dataset.speed); };
$("#study-button").onclick = openStudies;
$("#menus").onclick = (e) => { const b = e.target.closest("[data-open]"); if (!b) return; startSound(); ({ studies: openStudies, code: openCode, help: openHelp, options: openOptions })[b.dataset.open]?.(); };

/** What the pointer is over, in a few words. */
function tip(e, t) {
  const el = $("#tip");
  if (!t || mode !== "play" || gesture) { el.hidden = true; return; }
  const m = at(state, t[0], t[1]), ore = oreAt(state, t[0], t[1]);
  let words = "";
  if (m) words = `${MACHINES[m.kind].name}${m.slot >= 0 ? ` · ${doing(state, m).text}` : ""}`;
  else if (ore) words = `${ITEMS[ore].name} in the ground`;
  else if (state.trees.has(t[1] * W + t[0])) words = "Trees: building here clears them";
  if (ui.tool && ui.tool !== "remove") {
    const kind = ui.tool, [x, z] = kind === MACHINE.BELT ? t : cornerFor(kind, t), c = kind === MACHINE.BELT ? beltAt(x, z, ui.dir) : canPlace(state, kind, x, z, facing(kind, x, z));
    if (!c.ok && c.why && !(kind === MACHINE.BRIDGE && m?.kind === MACHINE.BELT)) words = c.why;
    if (kind === MACHINE.BORE && c.ok) { const u = oreUnder(state, x, z); words = `${ITEMS[u.ore].name}, ${Math.round(u.share * 100)}% of the ground`; }
  }
  el.hidden = !words;
  el.textContent = words;
  el.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
}

/* ---- the frame */
const pace = createPace();
// With no graphics card the works still run and the panels still work; the picture is worked out and dropped.
const NO_ENGINE = { stage: null, setLights() {}, camera() {}, values: () => ({ VIEW: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }) };
let before = performance.now(), time = 0, fade = 0, took = 16, failing = "", panelAt = 0, windYaw = 0.6;
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.max(0, (now - before) / 1000), dt = Math.min(0.1, real);
  took = now - before; before = now;
  try { step(dt, real); failing = ""; }
  catch (e) { if (failing !== e.message) { failing = e.message; console.error(e); toast(e.message, "bad"); } }
}
/** Twelve of one day's sixteen hours are light: the shift runs from first light. */
function daytime(t) {
  const u = (t / 420 + 0.04) % 1;
  return u < 0.75 ? 0.22 + (u / 0.75) * 0.56 : (0.78 + ((u - 0.75) / 0.25) * 0.44) % 1;
}
function step(dt, real = dt) {
  time += dt;
  fade = Math.min(1, fade + Math.min(real, 0.5) * 1.6);
  const s = cur();
  // The works.
  if (mode === "title") {
    acc += dt;
    while (acc >= TICK) { acc -= TICK; tick(s); if (s.ticks % 30 === 0) demoForeman.act(); }
    if (s.over) newDemo();
    ui.want.yaw += dt * 4; ui.want.target = [0, 0, 2]; ui.want.pitch = 40; ui.want.dist = 52;
  } else if (!paused && (!s.over || ui.after)) {
    acc += dt * speed;
    let n = 0;
    while (acc >= TICK && n < 40) { acc -= TICK; tick(s); n++; if (foreman && s.ticks % 30 === 0) foreman.act(); }
    if (n >= 40) acc = 0;
    for (const ev of s.events.splice(0)) if (ev.what === "study" && foreman) toast(`The foreman studied ${s.book.studies[ev.id].name}.`);
  } else s.events.length = 0;
  if (mode === "play" && s.over && !saidOver) { saidOver = true; endScreen(); }
  // The view: keys pan and turn, and the camera eases toward where it wants to be.
  if (mode === "play") {
    const a = ui.want.yaw * Math.PI / 180, v = ui.want.dist * 0.9 * dt;
    let fx = 0, fz = 0;
    if (keys.has("w") || keys.has("arrowup")) fz -= 1; if (keys.has("s") || keys.has("arrowdown")) fz += 1;
    if (keys.has("a") || keys.has("arrowleft")) fx -= 1; if (keys.has("d") || keys.has("arrowright")) fx += 1;
    ui.want.target[0] += (Math.cos(a) * fx + Math.sin(a) * fz) * v;
    ui.want.target[2] += (-Math.sin(a) * fx + Math.cos(a) * fz) * v;
    if (keys.has("q")) ui.want.yaw += 70 * dt; if (keys.has("e")) ui.want.yaw -= 70 * dt;
    clampTarget();
  }
  const k = 1 - Math.exp(-Math.min(real, 0.5) * 8), c = ui.cam, w = ui.want;
  c.yaw += (w.yaw - c.yaw) * k; c.pitch += (w.pitch - c.pitch) * k; c.dist += (w.dist - c.dist) * k;
  for (let i = 0; i < 3; i++) c.target[i] += (w.target[i] - c.target[i]) * k;
  windYaw += (Math.sin(s.time / 40) * 0.6 + 0.6 - windYaw) * dt * 0.3;
  ui.flashes = ui.flashes.filter((f) => (f.life += dt * 1.5) < 1);
  for (const f of ui.flashes) f.power = 1 - f.life;
  const g = ghosts();
  const p = power(s);
  if (stage) stage.scale = (quality === "auto" ? pace(took, true) : +quality) * (+params.get("scale") || 1);
  const { values, grow } = render.frame({
    state: s, clock: time, daytime: params.has("noon") ? 0.5 : daytime(s.time), cam: c, fade,
    selected: mode === "play" ? ui.selected : null, hovered: mode === "play" && ui.tile ? at(s, ui.tile[0], ui.tile[1]) : null,
    ghosts: g.list, preview: g.preview, tile: mode === "play" && ui.tool ? ui.tile : null, grid: mode === "play" && ui.tool ? 0.5 : mode === "play" ? 0.12 : 0,
    wind: wind(s.time), windYaw, share: p.share, beltSpeed: s.beltSpeed, shadows, flashes: ui.flashes,
    delivering: s.recent.length ? Math.max(0, 1 - (s.time - s.recent.at(-1)[0]) * 3) : 0,
  }, engine ?? NO_ENGINE, { dt, aspect: canvas.clientWidth / Math.max(1, canvas.clientHeight) });
  if (stage) {
    if (grow) redraw();
    stage.frame(values);
  }
  hum(mode === "play" && !paused ? Math.min(1, s.machines.filter((m) => m.slot >= 0 && s.plant.L.M_WORKING[m.slot]).length / 30) : 0);
  if (mode === "play" && time - panelAt > 0.25) { panelAt = time; hud(); live(); guide(); }
}

/* ---- the COBOL panel */
let open = "RECIPES", dialsOf = "", dialsNow = [];
const say = (message, bad = false) => { $("#said").textContent = message; $("#said").className = bad ? "bad" : ""; };
const page = editor($("#src"), { label: "COBOL source", onChange: changed });
const allBooks = () => ({ ...engineSources.books, ...ownBooks, SHAPES: shapesBook(SHAPES.rows, SHAPES.kinds) });
/** Put new rules in place, in the works you play and the works behind the title. */
function applyRules(s) {
  if (!s) return;
  if (s.cobol.PLANT !== cobol.PLANT) swapPlant(s, cobol.PLANT);
  s.cobol = { ...s.cobol, RECIPES: cobol.RECIPES };
  applyBook(s);
}
function run(name, source) {
  try {
    const p = PROGRAMS.find((x) => x.name === name);
    if (p?.cpu) {
      const made = checkedRule(name, source, ruleBooks, cobol);
      cobol[name] = made;
      for (const s of [state, demo]) applyRules(s);
      if (state) { buildBar(); side(); }
    } else if (stage) {
      const { ok, error } = stage.edit(drawPasses({ ...running, [name]: source }));
      if (!ok) return error;
    } else compile(source, { books: allBooks(), memory: true });
  } catch (e) {
    return { message: e.message, line: e instanceof CobolError ? e.line : 0, file: e.file };
  }
  if (running[name] !== source && source !== original[name]) { edits++; if (state) state.edits = (state.edits ?? 0) + 1; }
  running[name] = source;
  return null;
}
function changed(source) {
  const name = open;
  sources[name] = source;
  const t0 = performance.now(), wrong = run(name, source);
  mine();
  if (wrong) {
    page.mark(wrong.file === name || wrong.file === fileOf(name).slice(6) || !wrong.file ? wrong.line : 0);
    say(`${wrong.line ? `Line ${wrong.line}: ` : ""}${wrong.message} The last version that worked is still running.`, true);
    sfx("no");
  } else {
    page.mark(0);
    const p = PROGRAMS.find((x) => x.name === name);
    say(source === original[name] ? "This is the original." : `Compiled in ${Math.max(1, Math.round(performance.now() - t0))} ms. ${p.cpu ? "The works run on it now." : "Running."}`);
    sfx("click");
    drawDials();
  }
}
function mine() { for (const btn of $("#tabs").children) btn.classList.toggle("mine", sources[btn.dataset.name] !== original[btn.dataset.name]); $("#revert").disabled = sources[open] === original[open]; }
function drawDials() {
  let dials = [];
  const p = PROGRAMS.find((x) => x.name === open);
  try { dials = compile(running[open], p.cpu ? { target: "js", books: ruleBooks } : { books: allBooks(), memory: true, dials: true }).dials.filter((d) => d.min !== null && d.max !== null); } catch { dials = []; }
  const shape = open + dials.map((d) => [d.name, d.min, d.max]).join();
  if (shape !== dialsOf) {
    dialsOf = shape;
    $("#dials").replaceChildren(...dials.map((d) => {
      const label = document.createElement("label"), out = document.createElement("output"), slider = document.createElement("input");
      slider.type = "range"; slider.min = d.min; slider.max = d.max; slider.step = d.type === "int" ? 1 : (d.max - d.min) / 400; slider.dataset.name = d.name;
      slider.addEventListener("input", () => {
        const now = dialsNow.find((x) => x.name === d.name);
        if (!now || page.waiting) return;
        page.set(withDial(running[open], now, +slider.value), { keep: true });
        changed(page.text);
      });
      label.append(d.name, out, slider);
      return label;
    }));
  }
  dialsNow = dials;
  for (const d of dials) {
    const slider = $(`#dials input[data-name="${CSS.escape(d.name)}"]`);
    if (document.activeElement !== slider) slider.value = d.value;
    slider.previousElementSibling.textContent = d.type === "int" ? d.value : (+d.value).toFixed(2).replace(/\.?0+$/, "");
  }
}
function show(name) {
  page.flush();
  open = name;
  for (const btn of $("#tabs").children) btn.setAttribute("aria-selected", btn.dataset.name === name);
  $("#code-what").textContent = PROGRAMS.find((x) => x.name === name).what;
  page.set(sources[name]);
  mine();
  if (sources[name] !== running[name]) changed(sources[name]);
  else { say(`${sources[name].trimEnd().split("\n").length} lines of COBOL. Change any of them.`); drawDials(); }
  const atLine = sources[name].split("\n").findIndex((l) => /Change these while it plays/.test(l));
  if (atLine > 0) page.show(atLine + 6);
}
$("#tabs").replaceChildren(...PROGRAMS.map(({ name, cpu: onCpu }) => {
  const btn = document.createElement("button");
  btn.type = "button"; btn.role = "tab"; btn.dataset.name = name; btn.textContent = name;
  if (!onCpu) { btn.classList.add("gpu"); btn.title = "Runs on your graphics card"; } else btn.title = "Runs on the CPU: the rules";
  btn.onclick = () => show(name);
  return btn;
}));
$("#revert").onclick = () => { page.set(original[open], { keep: true }); changed(original[open]); };
function openCode() { $("#code").hidden = !$("#code").hidden; if (!$("#code").hidden) show(open); }
$("#code-close").onclick = () => { $("#code").hidden = true; };
$("#title-code").onclick = () => { startSound(); openCode(); };
canvas.addEventListener("webglcontextlost", () => sorry("The graphics card gave up. Reload the page to go on: the works are saved."));

/* ---- go */
show("RECIPES");
$("#code").hidden = true;
$("#loading").classList.add("gone");
setTimeout(() => { $("#loading").hidden = true; }, 600);
requestAnimationFrame(frame);
if (params.has("play")) begin(newWorks({ seed: params.get("seed") ?? "ferrite" }, { ...cobol }));

// For site/check.mjs: what is on the page, and ways to move the works on without waiting.
window.ferrite = {
  ready: true, stage, engine, render, ui, begin, show, openStudies, openCode, choose, side, pick,
  newWorks: (seed = "check") => newWorks({ seed }, { ...cobol }),
  get state() { return state; }, get mode() { return mode; }, get page() { return page; }, get foreman() { return foreman; }, get cobol() { return cobol; },
  /** Build as the pointer would: a machine at a tile, or a belt from one tile to another. */
  build(kind, from, to = from) { const keep = ui.tool; ui.tool = kind; startBuild(from); moveBuild(to); endBuild(); ui.tool = keep; return at(state, ...to); },
  study: (id) => { const ok = study(state, id); buildBar(); hud(); return ok; },
  /** Run the works on for `seconds`, with the foreman building if `foreman` is set. */
  run(seconds, { withForeman = false } = {}) {
    if (withForeman && !foreman) setForeman(true);
    const n = Math.round(seconds / TICK);
    for (let i = 0; i < n && !state.over; i++) { tick(state); if (foreman && state.ticks % 30 === 0) foreman.act(); }
    step(0); hud(); side(); guide();
    return state.over;
  },
  stockOf: (item) => stockOf(state, item),
  sim: { oreUnder, outTile, at },
  look(x, z, dist = 30) { ui.want.target = [x, 0, z]; ui.want.dist = dist; Object.assign(ui.cam, { ...ui.want, target: [...ui.want.target] }); step(0); },
  /** The picture as it is now, as bytes, read in the same task as a frame drawn for it. */
  snapshot() { step(0); return stage.read(); },
  /** What the checks print when a picture comes out black. */
  stats() {
    step(0);
    const stats = (name) => { try { const px = stage.read(name); let lo = Infinity, hi = -Infinity, sum = 0, bright = 0; for (let i = 0; i < px.length; i += 4) { const v = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += v; lo = Math.min(lo, v); hi = Math.max(hi, v); if (v > 0.1) bright++; } return { mean: +(sum / (px.length / 4)).toFixed(4), lo: +lo.toFixed(3), hi: +hi.toFixed(3), lit: +(bright / (px.length / 4)).toFixed(4) }; } catch (e) { return e.message; } };
    return { fade, failing, direct: stage.direct, size: stage.size, scale: stage.scale, cam: ui.cam, SUN: stats("SUN"), PLATE: stats("PLATE"), "GLOW-A": stats("GLOW-A"), SCREEN: stats("SCREEN") };
  },
};
