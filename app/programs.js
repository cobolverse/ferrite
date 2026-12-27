// The COBOL that is Ferrite, in the order of its tabs, and the passes that draw a frame.
// `cpu` programs run on the CPU and keep the rules; the rest run on the graphics card. cob3d's
// own SCENE (the camera and the lights) and its LIGHTING (which PAINT and LAND COPY) are in
// vendor/cob3d.
import { shapesBook, card } from "./books.js";

export const PROGRAMS = [
  { name: "RECIPES", cpu: true, what: "The book of the works: what every machine makes and from what, how long it takes, what every study costs, and what every machine costs to build. Change it and the works follow." },
  { name: "PLANT", cpu: true, what: "Ten times a second: the power, and every bore, kiln, loom, reader and dynamo getting on with its work." },
  { name: "PAINT", what: "Paints every machine, belt, tree and thing on a belt, by what it is made of, lit by the sun and held back where shadows fall." },
  { name: "LAND", what: "The basin: dry grass, the ore in the ground, the dark under what you build, and the grid you build on." },
  { name: "FLARE", what: "Everything that is only light: lamps, sparks, steam, the ring round what you have chosen." },
  { name: "FINISH", what: "The film: glow, the roll-off of bright light, the lens, the grain." },
];
// The other programs on the GPU. They are COBOL too, in cobol/, but have no tab.
export const QUIET = ["CRAFT", "DEPTH", "FIELD", "DUSK", "GLOWS", "BRIGHT", "BLUR"];
export const BOOKS = ["CAST", "AIR", "LOOK", "HANDED", "SPARKLE", "NOISE", "NOISEWS", "SUNLIGHT", "SHADOW", "SHADOWWS", "SUNPIC", "TILES"];
export const SUN_SCALE = 1.25;

const fromBook = (picture) => card([
  "* FROM: written by the page for each run, the picture it reads.",
  `01 ${picture}.`, "   05 FROM-ROW OCCURS 4096 TIMES.", "      10 FROM-DOT OCCURS 4096 TIMES.",
  "         15 FROM-R           COMP-1.", "         15 FROM-G           COMP-1.", "         15 FROM-B           COMP-1.",
]);
const wayBook = (picture, x, y) => fromBook(picture).replace("* FROM:", "* WAY:") + card([`78 WAY-X                    VALUE ${x}.`, `78 WAY-Y                    VALUE ${y}.`]);

/** Every pass, in order, from the programs' sources and the renderer's blocks: the shadows, the
 *  sky, the ground, every block of actors, the light, then the film. */
export function passes(from, blocks, shapes, { post = true, shadows = true } = {}) {
  const to = post ? "PLATE" : "SCREEN", SHAPE = shapesBook(shapes.rows, shapes.kinds), books = { SHAPES: SHAPE };
  const list = [];
  if (shadows) for (const b of blocks) if (b.caster) list.push({ name: `SUN ${b.name}`, vertex: from.CRAFT, vertexFile: "CRAFT", pixel: from.DEPTH, file: "DEPTH", books, to: "SUN", scale: SUN_SCALE, depth: true, cull: "none",
    count: b.count, instances: b.cap, values: { "FIRST-ACTOR": b.first, "SHAPE-NO": b.kind, "FOR-SUN": 1 } });
  list.push({ name: "DUSK", pixel: from.DUSK, file: "DUSK", to });
  list.push({ name: "LAND", vertex: from.FIELD, vertexFile: "FIELD", pixel: from.LAND, file: "LAND", to, count: 6, depth: true, cull: "none", values: { REACH: 420 } });
  for (const b of blocks) list.push({ name: b.name, vertex: from.CRAFT, vertexFile: "CRAFT", pixel: from.PAINT, file: "PAINT", books, to, depth: true, cull: "back",
    count: b.count, instances: b.cap, values: { "FIRST-ACTOR": b.first, "SHAPE-NO": b.kind, "FOR-SUN": 0 } });
  list.push({ name: "GLOWS", vertex: from.GLOWS, vertexFile: "GLOWS", pixel: from.FLARE, file: "FLARE", to, count: 6, instances: 2048, blend: "add", depth: "test" });
  if (!post) return list;
  list.push(
    { name: "BRIGHT", pixel: from.BRIGHT, file: "BRIGHT", to: "GLOW-A", scale: 0.25, books: { FROM: fromBook("PLATE"), SHRINK: card(["78 KEEP-ALL                 VALUE 0."]) } },
    { name: "ACROSS", pixel: from.BLUR, file: "BLUR", to: "GLOW-B", scale: 0.25, books: { WAY: wayBook("GLOW-A", 1, 0) } },
    { name: "DOWN", pixel: from.BLUR, file: "BLUR", to: "GLOW-C", scale: 0.25, books: { WAY: wayBook("GLOW-B", 0, 1) } },
    { name: "SHRINK", pixel: from.BRIGHT, file: "BRIGHT", to: "GLOW-D", scale: 0.0625, books: { FROM: fromBook("GLOW-C"), SHRINK: card(["78 KEEP-ALL                 VALUE 1."]) } },
    { name: "WIDE ACROSS", pixel: from.BLUR, file: "BLUR", to: "GLOW-E", scale: 0.0625, books: { WAY: wayBook("GLOW-D", 1, 0) } },
    { name: "WIDE DOWN", pixel: from.BLUR, file: "BLUR", to: "GLOW-F", scale: 0.0625, books: { WAY: wayBook("GLOW-E", 0, 1) } },
    { name: "FINISH", pixel: from.FINISH, file: "FINISH" },
  );
  return list;
}
