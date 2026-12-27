// node tools/look.mjs out.png [minutes] [seed] [width]
// Draws one frame of the works with no GPU at all: the same COBOL, compiled to JavaScript, run
// for every corner and every pixel, a triangle at a time with a depth buffer. The foreman builds
// for `minutes` first. There are no shadows here, and the film (glow and ACES) is done in
// JavaScript, not by FINISH. It is slow, and it is how this repository looks at a picture where
// there is no browser. CAM=yaw,pitch,dist,x,z moves the camera; TIME=seconds sets the hour.
import { writeFileSync, readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { compile } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { createCore, PROGRAMS as ENGINE, BOOKS as ENGINE_BOOKS } from "../vendor/cob3d/src/cob3d.js";
import { PROGRAMS, QUIET, BOOKS, passes } from "../app/programs.js";
import { createRender, SHAPES } from "../app/render.js";
import { newWorks, run, power, wind } from "../app/sim.js";
import { createForeman } from "../app/autopilot.js";
import { rules } from "../test/sources.mjs";

const root = new URL("..", import.meta.url).pathname, read = (p) => readFileSync(root + p, "utf8");
const [out = "look.png", M = "8", seed = "look", WIDE = "320"] = process.argv.slice(2);
const minutes = +M, width = +WIDE, height = Math.round(width * 9 / 16);
const fileOf = (n) => `cobol/${n}.${PROGRAMS.find((p) => p.name === n)?.cpu ? "cbl" : "cob"}`;
const own = Object.fromEntries([...PROGRAMS.map((p) => p.name), ...QUIET].map((n) => [n, read(fileOf(n))]));
const books = { ...Object.fromEntries(ENGINE_BOOKS.map((n) => [n, read(`vendor/cob3d/cobol/${n}.cpy`)])), ...Object.fromEntries(BOOKS.map((n) => [n, read(`cobol/${n}.cpy`)])) };
const sources = { programs: Object.fromEntries(ENGINE.map((n) => [n, read(`vendor/cob3d/cobol/${n}.cob`)])), books };
const core = createCore(sources, { ground: false, sky: false, aspect: () => width / height });

const state = newWorks({ seed }, rules()), foreman = createForeman(state);
for (let t = 0; t < minutes * 120 && !state.over; t++) { foreman.act(); run(state, 0.5); }
let cam = { target: [0, 0, 4], yaw: 28, pitch: 46, dist: 42, fov: 40 };
if (process.env.CAM) { const [yaw, pitch, dist, x, z] = process.env.CAM.split(",").map(Number); cam = { target: [x || 0, 0, z || 0], yaw, pitch, dist, fov: 40 }; }
const R = createRender();
const view = { state, clock: 12, daytime: +(process.env.HOUR ?? 0.42), cam, fade: 1, ghosts: [], grid: 0.12, wind: wind(state.time), share: power(state).share, beltSpeed: state.beltSpeed, shadows: false };
let { values } = R.frame(view, core, { aspect: width / height });
({ values } = R.frame(view, core, { aspect: width / height }));
values = { ...values, ...R.held(), "SCREEN-W": width, "SCREEN-H": height };

const under = (s) => s.replace(/-/g, "_");
function cpu(source, bk, file) {
  const made = compile(source, { target: "js", books: bk, file }), { L, RUN } = new Function(made.code)();
  const tables = new Map(made.linkage.filter((r) => r.fields.some((f) => f.dims?.length)).map((r) => [r.name, r.fields]));
  const put = (vals) => {
    for (const [name, v] of Object.entries(vals)) {
      if (tables.has(name)) {
        const fields = tables.get(name), k = fields.length;
        fields.forEach((f, j) => { const key = under(f.name), n = L[key].length, a = new Float64Array(n); for (let i = 0; i < n && i * k + j < v.length; i++) a[i] = v[i * k + j]; L[key] = a; });
      } else if (under(name) in L) L[under(name)] = v;
    }
  };
  return { L, RUN, put, made };
}

const color = new Float32Array(width * height * 3), depth = new Float32Array(width * height).fill(Infinity);
const t0 = Date.now();
for (const pass of passes(own, R.layout(), SHAPES, { post: false, shadows: false })) {
  if ((process.env.SKIP ?? "").split(",").includes(pass.name)) continue;
  if (process.env.ONLY && !process.env.ONLY.split(",").includes(pass.name)) continue;
  const bk = { ...books, ...pass.books }, pixel = cpu(pass.pixel, bk, pass.file);
  pixel.put({ ...values, ...pass.values });
  if (!pass.vertex) {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      pixel.L.PIXEL_X = x + 0.5; pixel.L.PIXEL_Y = y + 0.5; pixel.RUN();
      const o = (y * width + x) * 3; color[o] = pixel.L.OUT_R; color[o + 1] = pixel.L.OUT_G; color[o + 2] = pixel.L.OUT_B;
    }
    continue;
  }
  const vertex = cpu(pass.vertex, bk, pass.vertexFile);
  vertex.put({ ...values, ...pass.values });
  const outs = vertex.made.linkage.filter((r) => r.name !== "VERTEX" && r.name !== "PLACE" && r.fields.every((f) => !f.dims?.length) && pixel.made.linkage.some((p) => p.name === r.name)).flatMap((r) => r.fields.map((f) => under(f.name)));
  const clip = ["CLIP_X", "CLIP_Y", "CLIP_Z", "CLIP_W"];
  for (let inst = 0; inst < (pass.instances ?? 1); inst++) {
    vertex.L.INSTANCE_NO = inst;
    const corner = (k) => { vertex.L.VERTEX_NO = k; vertex.RUN(); return { c: clip.map((n) => vertex.L[n]), v: outs.map((n) => vertex.L[n]) }; };
    // Skip an instance whose first corner folds away.
    const first = corner(0);
    if (first.c[0] === 2 && first.c[1] === 2 && first.c[3] === 1) continue;
    for (let t = 0; t < pass.count; t += 3) {
      let poly = nearClip([t ? corner(t) : first, corner(t + 1), corner(t + 2)]);
      if (poly.length < 3) continue;
      const scr = poly.map((p) => ({ x: (p.c[0] / p.c[3] * 0.5 + 0.5) * width, y: (p.c[1] / p.c[3] * 0.5 + 0.5) * height, z: p.c[2] / p.c[3], iw: 1 / p.c[3], v: p.v }));
      for (let k = 1; k + 1 < scr.length; k++) raster(scr[0], scr[k], scr[k + 1], pass, pixel, outs);
    }
  }
}
function raster(a, b, c, pass, pixel, outs) {
  const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
  if (area === 0 || (pass.cull === "back" && area < 0)) return;
  const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))), x1 = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
  const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))), y1 = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const wa = ((b.x - px) * (c.y - py) - (c.x - px) * (b.y - py)) / area, wb = ((c.x - px) * (a.y - py) - (a.x - px) * (c.y - py)) / area, wc = 1 - wa - wb;
    if (wa < 0 || wb < 0 || wc < 0) continue;
    const z = wa * a.z + wb * b.z + wc * c.z, i = y * width + x;
    if (pass.depth && z > depth[i]) continue;
    const iw = wa * a.iw + wb * b.iw + wc * c.iw;
    outs.forEach((k, j) => { pixel.L[k] = (wa * a.v[j] * a.iw + wb * b.v[j] * b.iw + wc * c.v[j] * c.iw) / iw; });
    pixel.L.PIXEL_X = px; pixel.L.PIXEL_Y = py; pixel.RUN();
    if (pass.depth === true) depth[i] = z;
    if (pass.blend === "add") { color[i * 3] += pixel.L.OUT_R; color[i * 3 + 1] += pixel.L.OUT_G; color[i * 3 + 2] += pixel.L.OUT_B; }
    else { color[i * 3] = pixel.L.OUT_R; color[i * 3 + 1] = pixel.L.OUT_G; color[i * 3 + 2] = pixel.L.OUT_B; }
  }
}
function nearClip(poly) {
  const d = (p) => p.c[2] + p.c[3], o = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = d(a), db = d(b);
    if (da >= 0) o.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db), mix = (p, q) => p.map((v, k) => v + (q[k] - v) * t); o.push({ c: mix(a.c, b.c), v: mix(a.v, b.v) }); }
  }
  return o;
}
// The film: a glow of what is brighter than white, then ACES and gamma.
const bright = new Float32Array(color.length);
for (let i = 0; i < color.length; i++) bright[i] = Math.max(0, color[i] - 1.1);
const blur = (src, r) => { const tmp = new Float32Array(src.length), dst = new Float32Array(src.length); const w = []; for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * (r / 2) ** 2))); const ws = w.reduce((a, b) => a + b);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let ch = 0; ch < 3; ch++) { let s = 0; for (let k = -r; k <= r; k++) { const xx = Math.min(width - 1, Math.max(0, x + k)); s += src[(y * width + xx) * 3 + ch] * w[k + r]; } tmp[(y * width + x) * 3 + ch] = s / ws; }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let ch = 0; ch < 3; ch++) { let s = 0; for (let k = -r; k <= r; k++) { const yy = Math.min(height - 1, Math.max(0, y + k)); s += tmp[(yy * width + x) * 3 + ch] * w[k + r]; } dst[(y * width + x) * 3 + ch] = s / ws; }
  return dst; };
const g1 = blur(bright, Math.round(width / 80)), g2 = blur(bright, Math.round(width / 25));
const aces = (x) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))) ** 0.4545;
const png = Buffer.alloc((width * 3 + 1) * height);
for (let y = 0; y < height; y++) {
  png[y * (width * 3 + 1)] = 0;
  for (let x = 0; x < width; x++) for (let ch = 0; ch < 3; ch++) {
    const i = ((height - 1 - y) * width + x) * 3 + ch, v = color[i] + g1[i] * 0.42 + g2[i] * 0.32;
    png[y * (width * 3 + 1) + 1 + x * 3 + ch] = Math.round(aces(Math.max(0, v)) * 255);
  }
}
if (process.env.MEAN) { let t = 0; for (let y = 0; y < height; y++) for (let k = 1; k <= width * 3; k++) t += png[y * (width * 3 + 1) + k]; console.log(`mean brightness ${(t / (width * height * 3 * 255)).toFixed(4)}`); }
const crc = (buf) => { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(png)), chunk("IEND", Buffer.alloc(0))]));
console.log(`${out}: ${width}x${height} ${minutes} min in ${Date.now() - t0} ms`);
