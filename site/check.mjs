// node site/check.mjs _site
// Plays the built site in Chrome, on its software GPU (SwiftShader) unless ANGLE says otherwise,
// at a desktop size and a phone's. Fails on any script error, any failed request or any failed
// step: the works behind the title are drawn; a shift begins; a bore, a kiln and a belt are built
// by the pointer's own path and beads reach the Machine Room; a machine is chosen; the studies;
// the foreman builds for ten minutes; a GPU program is edited wrong and then right; RECIPES is
// edited and the price of a belt follows it; the works at night; the foreman plays on to IPL;
// and the phone's panels. SHOTS=dir keeps screenshots; EXECUTABLE=path runs another Chrome;
// MUST_BE=text fails unless the renderer's name has it.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, extname, normalize } from "node:path";

const require = createRequire(import.meta.url), dir = process.argv[2] || "_site", SHOTS = process.env.SHOTS || "shots";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".cob": "text/plain", ".cbl": "text/plain", ".cpy": "text/plain", ".woff2": "font/woff2", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png" };
const { chromium } = require("playwright-core");
await mkdir(SHOTS, { recursive: true });
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.endsWith("/")) path += "index.html";
  let body;
  try { body = await readFile(join(dir, normalize(path))); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }).end(body);
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const angle = process.env.ANGLE || "swiftshader", slow = angle !== "swiftshader";
const launch = process.env.EXECUTABLE ? { executablePath: process.env.EXECUTABLE } : { channel: process.env.CHANNEL || "chrome" };
const browser = await chromium.launch({ ...launch, args: ["--use-gl=angle", `--use-angle=${angle}`, "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
let failed = 0;

async function show(page, name) {
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  if (process.env.LOG_SHOTS) { const jpeg = await page.screenshot({ type: "jpeg", quality: 55 }); console.log(`::group::${name}.jpg`); console.log(`SHOT ${name} ${jpeg.toString("base64")}`); console.log("::endgroup::"); }
}
/** How bright the picture is: the mean of every pixel, 0 to 1, read in the same task as a frame. */
const brightness = (page) => page.evaluate(() => { const px = window.ferrite.snapshot(); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / (px.length / 4) / 3; });
const wait = (page, f, arg, timeout = slow ? 400_000 : 60_000) => page.waitForFunction(f, arg, { timeout });
const lit = async (page, what, least = 0.02) => { const b = await brightness(page); console.log(`  ${what}: brightness ${b.toFixed(3)}`); if (!(b > least)) { console.log(`  what the stage holds: ${JSON.stringify(await page.evaluate(() => window.ferrite.stats()))}`); throw new Error(`${what} is black (${b})`); } };
const settle = (page, ms) => page.waitForTimeout(slow ? ms * 4 : ms);

async function visit(name, options, steps) {
  const page = await browser.newPage(options), problems = [];
  page.setDefaultTimeout(slow ? 240_000 : 30_000);
  page.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("requestfailed", (r) => problems.push(`request failed: ${r.url()}`));
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  page.on("console", (m) => { if (m.type() === "error" && m.location()?.url) problems.push(`  at ${m.location().url}`); });
  try {
    await page.goto(url + (options.path ?? ""));
    await wait(page, () => window.ferrite?.ready, null, 300_000);
    const renderer = await page.evaluate(() => { const gl = window.ferrite.stage?.gl, x = gl?.getExtension("WEBGL_debug_renderer_info"); return gl ? (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "no WebGL 2"; });
    console.log(`${name}: ${renderer}`);
    if (process.env.MUST_BE && !new RegExp(process.env.MUST_BE, "i").test(renderer)) throw new Error(`Chrome did not draw with ${process.env.MUST_BE}`);
    const sorry = await page.evaluate(() => (document.getElementById("sorry").hidden ? "" : document.getElementById("sorry").textContent));
    if (sorry) throw new Error(`the page says: ${sorry}`);
    await steps(page);
  } catch (e) { problems.push(`failed: ${e.message.split("\n")[0]}`); await show(page, `${name}-failed`).catch(() => {}); }
  if (problems.length) { failed++; console.log(`not ok ${name}`); for (const p of problems) console.log(`  ${p}`); }
  else console.log(`ok ${name}`);
  await page.close();
}

/** A bore on magnetite, a kiln under its chute, and a belt from the kiln to the Machine Room. */
const firstCell = (page) => page.evaluate(() => {
  const F = window.ferrite, s = F.state, { oreUnder, outTile } = F.sim;
  let bore = null;
  for (let r = 6; r < 40 && !bore; r++) for (let z = 48 - r; z <= 48 + r && !bore; z++) for (let x = 48 - r; x <= 48 + r && !bore; x++) {
    const u = oreUnder(s, x, z);
    if (u.ore !== 1 || u.share < 0.75) continue;
    F.ui.dir = 1;
    const b = F.build(2, [x, z]);
    if (!b) continue;
    const [ox, oz] = outTile(b), k = F.build(3, [ox, oz]);
    if (!k) { F.build("remove", [x, z]); continue; }
    bore = b;
    const room = [...s.ents.values()].find((e) => e.kind === 9), [kx, kz] = outTile(k), tx = room.x + 3, tz = room.z + 3;
    F.build(1, [kx, kz], [tx, kz]);
    F.build(1, [tx, kz], [tx, tz]);
    F.look(bore.x - 48, bore.z - 48 + 4, 26);
  }
  return bore ? { x: bore.x, z: bore.z, belts: s.belts.length } : null;
});

await visit("desktop", { viewport: { width: 1280, height: 720 }, path: `?quality=${process.env.QUALITY || "0.75"}&seed=check` }, async (page) => {
  await settle(page, 2500);
  await lit(page, "the works behind the title");
  await show(page, "title");
  await page.click("#begin", { force: true });
  await wait(page, () => window.ferrite.mode === "play");
  await settle(page, 2000);
  await lit(page, "the basin");
  await show(page, "basin");
  const cell = await firstCell(page);
  console.log(`  the first cell: ${JSON.stringify(cell)}`);
  if (!cell || cell.belts < 4) throw new Error("the first cell could not be built");
  await page.evaluate(() => window.ferrite.run(45));
  const beads = await page.evaluate(() => window.ferrite.state.delivered[5]);
  console.log(`  beads into the Machine Room in 45 s: ${beads}`);
  if (!(beads > 5)) throw new Error("no beads came in");
  await settle(page, 2000);
  await lit(page, "the first cell");
  await show(page, "first-cell");
  // Choose the kiln.
  await page.evaluate(() => { const F = window.ferrite, k = F.state.machines.find((m) => m.kind === 3); F.pick([k.x, k.z]); });
  await wait(page, () => !document.getElementById("side").hidden);
  console.log(`  the kiln says: ${await page.textContent("#side-status")}`);
  await page.keyboard.press("t");
  await wait(page, () => document.querySelectorAll(".study").length === 12);
  await show(page, "studies");
  await page.click("#modal .close", { force: true });
  // The foreman, for ten minutes.
  const later = await page.evaluate(() => { const F = window.ferrite; F.run(600, { withForeman: true }); return { machines: F.state.machines.length, belts: F.state.belts.length, studied: [...F.state.done] }; });
  console.log(`  ten minutes on: ${JSON.stringify(later)}`);
  if (later.machines < 30 || later.studied.length < 2) throw new Error("the works did not grow");
  await page.evaluate(() => window.ferrite.look(0, 6, 44));
  await settle(page, 2500);
  await lit(page, "the works at ten minutes");
  await show(page, "works");
  // A GPU program, edited wrong, then right.
  await page.click('#menus [data-open="code"]', { force: true });
  await page.click('#tabs button[data-name="PAINT"]', { force: true });
  await wait(page, () => document.querySelector("#src textarea").value.includes("PROGRAM-ID. PAINT"));
  const paint = await page.inputValue("#src textarea");
  await page.fill("#src textarea", paint.replace("01 EXPOSURE ", "01 EXPOSURE-X "));
  await wait(page, () => document.getElementById("said").classList.contains("bad"));
  console.log(`  a mistake in PAINT: ${await page.textContent("#said")}`);
  await page.fill("#src textarea", paint.replace(/(01 EXPOSURE +COMP-1 VALUE )[\d.]+\./, "$11.3."));
  await wait(page, () => /Compiled/.test(document.getElementById("said").textContent));
  await settle(page, 1500);
  await lit(page, "the works after PAINT changed");
  await show(page, "paint-changed");
  // RECIPES: belts at twice the price.
  await page.click('#tabs button[data-name="RECIPES"]', { force: true });
  await wait(page, () => document.querySelector("#src textarea").value.includes("PROGRAM-ID. RECIPES"));
  const recipes = await page.inputValue("#src textarea");
  await page.fill("#src textarea", recipes.replace(/(01 PRICES +COMP-1 VALUE )1\./, "$12."));
  await wait(page, () => /Compiled/.test(document.getElementById("said").textContent));
  const belt = await page.evaluate(() => window.ferrite.state.book.prices[1].cost[0]?.count);
  console.log(`  a belt, with PRICES at 2: ${belt} beads`);
  if (belt !== 2) throw new Error("RECIPES's PRICES made no difference");
  await page.fill("#src textarea", recipes);
  await wait(page, () => /original/.test(document.getElementById("said").textContent));
  await page.click("#code-close", { force: true });
  // Night.
  await page.evaluate(() => { const F = window.ferrite; F.state.time = 420 * Math.ceil(F.state.time / 420) + 340; });
  await settle(page, 2000);
  await lit(page, "the works at night", 0.008);
  await show(page, "night");
  // On to IPL.
  const over = await page.evaluate(() => window.ferrite.run(2400, { withForeman: true }));
  console.log(`  IPL: ${JSON.stringify(over)}`);
  if (!over) throw new Error("the foreman did not boot the mainframe");
  await wait(page, () => !document.getElementById("end").hidden);
  await settle(page, 1500);
  await show(page, "ipl");
});

await visit("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, path: "?quality=0.5&seed=phone" }, async (page) => {
  await settle(page, 2000);
  await lit(page, "the title on a phone");
  await show(page, "phone-title");
  await page.tap("#begin", { force: true });
  await wait(page, () => window.ferrite.mode === "play");
  await settle(page, 1500);
  if (!(await page.isVisible("#build"))) throw new Error("the build bar does not show");
  await firstCell(page);
  await page.evaluate(() => window.ferrite.run(30));
  await page.evaluate(() => { const F = window.ferrite, k = F.state.machines.find((m) => m.kind === 3); F.pick([k.x, k.z]); });
  await settle(page, 1500);
  if (!(await page.isVisible("#side-body"))) throw new Error("the machine's panel does not show");
  await lit(page, "the works on a phone");
  await show(page, "phone-works");
});

await browser.close(); server.close();
process.exit(failed ? 1 : 0);
