// Every program compiles: the rules to JavaScript, the pictures to GLSL, in every pass the page
// draws. If Khronos's glslangValidator is installed it has to agree that the GLSL is good, and if
// GnuCOBOL is, the rules have to compile there too, and RECIPES's book and a minute of PLANT run
// by GnuCOBOL have to come out the same as the ones the browser runs. Lines stay inside column 72.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compile } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { FULL_SCREEN } from "../vendor/cob3d/vendor/cobgl/src/library.js";
import { PROGRAMS, QUIET, BOOKS, passes } from "../app/programs.js";
import { NEEDS, copyField } from "../app/cpu.js";
import { createRender, SHAPES } from "../app/render.js";
import { BOOKS as ENGINE_BOOKS } from "../vendor/cob3d/src/cob3d.js";
import { read, root, rules } from "./sources.mjs";

const has = (tool, arg) => { try { execFileSync(tool, [arg], { stdio: "ignore" }); return true; } catch { return false; } };
const fileOf = (name) => `cobol/${name}.${PROGRAMS.find((p) => p.name === name)?.cpu ? "cbl" : "cob"}`;
const own = Object.fromEntries([...PROGRAMS.map((p) => p.name), ...QUIET].map((n) => [n, read(fileOf(n))]));
const ownBooks = Object.fromEntries([...BOOKS, "THINGS", "BOOK"].map((n) => [n, read(`cobol/${n}.cpy`)]));
const engineBooks = Object.fromEntries(ENGINE_BOOKS.map((n) => [n, read(`vendor/cob3d/cobol/${n}.cpy`)]));
const books = { ...engineBooks, ...ownBooks };
const cobc = has("cobc", "--version");

test("every line of our COBOL is inside column 72", () => {
  for (const [name, source] of Object.entries({ ...own, ...ownBooks })) {
    source.split("\n").forEach((l, i) => assert.ok(l.length <= 72, `${name} line ${i + 1} is ${l.length} columns wide`));
  }
});

test("the rules compile to JavaScript", () => {
  const r = rules();
  assert.ok(r.RECIPES.code.length > 100 && r.PLANT.code.length > 100);
  assert.deepEqual(r.PLANT.dials.map((d) => d.name), ["OVERTIME", "OUTPUT-ROOM", "READ-SECONDS", "FREE-POWER", "KEEP-BACK"]);
});

test("every pass compiles to GLSL, and glslangValidator agrees", () => {
  const validator = has("glslangValidator", "--version"), dir = mkdtempSync(join(tmpdir(), "glsl-"));
  const seen = new Set();
  for (const shadows of [true, false]) for (const pass of passes(own, createRender().layout(), SHAPES, { shadows })) {
    const opts = { books: { ...books, ...pass.books }, memory: true, dials: true };
    const vertex = compile(pass.vertex ?? FULL_SCREEN, { ...opts, file: pass.vertexFile ?? "FULL" });
    const pixel = compile(pass.pixel, { ...opts, file: pass.file, from: vertex });
    for (const [made, ext] of [[vertex, "vert"], [pixel, "frag"]]) {
      if (seen.has(made.code)) continue;
      seen.add(made.code);
      const file = join(dir, `${pass.name.replace(/\W/g, "_")}.${ext}`);
      writeFileSync(file, made.code);
      if (validator) {
        try { execFileSync("glslangValidator", [file], { stdio: "pipe" }); }
        catch (e) { assert.fail(`${pass.name} ${ext}: ${e.stdout}`); }
      }
    }
  }
  console.log(`${seen.size} shaders${validator ? ", all validated by glslangValidator" : " (glslangValidator is not installed)"}`);
});

test("the rules compile in GnuCOBOL", { skip: !cobc }, () => {
  for (const { name } of PROGRAMS.filter((p) => p.cpu)) execFileSync("cobc", ["-fsyntax-only", "-I", join(root, "cobol"), join(root, fileOf(name))], { stdio: "pipe" });
});

// A sample floor: the Machine Room, a bore, a kiln, a loom and a reader, fed by hand each tick as
// belts would feed them, and emptied every third tick.
const FLOOR = [[9, 0], [2, 1], [3, 5], [4, 8], [7, 5], [5, 0]];
const TICKS = 400;
const drive = (plant) => `       IDENTIFICATION DIVISION.
       PROGRAM-ID. AGREE.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 T                        PIC S9(5) COMP-5.
       01 I                        PIC S9(5) COMP-5.
       01 N                        PIC -(8)9.
${plant.slice(plant.indexOf("       COPY BOOK."), plant.indexOf("       PROCEDURE DIVISION")).trimEnd()}
       PROCEDURE DIVISION.
           CALL "RECIPES" USING BOOK
           PERFORM VARYING I FROM 1 BY 1 UNTIL I > RECIPE-COUNT
               DISPLAY "R " RECIPE-MACHINE(I) " " RECIPE-OUT(I) " "
                   RECIPE-OUT-COUNT(I) " " RECIPE-IN-1(I) " "
                   RECIPE-IN-1-COUNT(I) " " RECIPE-IN-2(I) " "
                   RECIPE-IN-2-COUNT(I) " " RECIPE-STUDY(I)
           END-PERFORM
           PERFORM VARYING I FROM 1 BY 1 UNTIL I > STUDY-COUNT
               DISPLAY "S " STUDY-AFTER(I) " " STUDY-COST-1(I) " "
                   STUDY-COST-2(I) " " STUDY-COST-3(I) " "
                   STUDY-GIVES-1(I) " " STUDY-BETTER(I)
           END-PERFORM
           MOVE 0.1 TO TICK-SECONDS
           MOVE 0.8 TO WIND
           MOVE ${FLOOR.length} TO MACHINE-COUNT
           MOVE 1 TO BORE-SPEED KILN-SPEED LOOM-SPEED VANE-SPEED
${FLOOR.map(([k, r], i) => `           MOVE ${k} TO M-KIND(${i + 1})\n           MOVE ${r} TO M-RECIPE(${i + 1})\n           MOVE 1 TO M-GROUND(${i + 1})`).join("\n")}
           MOVE 100 TO STOCK(5)
           PERFORM VARYING T FROM 1 BY 1 UNTIL T > ${TICKS}
               IF M-HELD-1(3) < 4
                   ADD 1 TO M-HELD-1(3)
               END-IF
               IF M-HELD-1(4) < 14
                   ADD 2 TO M-HELD-1(4)
               END-IF
               IF M-HELD-2(4) < 8
                   ADD 1 TO M-HELD-2(4)
               END-IF
               CALL "PLANT" USING BOOK FLOOR STORE BETTER GRID
               IF FUNCTION MOD(T, 3) = 0
                   PERFORM VARYING I FROM 1 BY 1 UNTIL I > 5
                       MOVE 0 TO M-MADE(I)
                   END-PERFORM
               END-IF
           END-PERFORM
           PERFORM VARYING I FROM 1 BY 1 UNTIL I > 16
               MOVE MADE-SO-FAR(I) TO N
               DISPLAY "M " N
           END-PERFORM
           COMPUTE N ROUNDED = POWER-MADE * 100
           DISPLAY "P " N
           COMPUTE N ROUNDED = POWER-WANTED * 100
           DISPLAY "P " N
           STOP RUN.
`;
function inJs() {
  const r = rules(), R = r.RECIPES.make(), P = r.PLANT.make(), out = [];
  R.RUN();
  const B = R.L, L = P.L;
  for (const k of NEEDS.RECIPES) copyField(B, L, k);
  for (let i = 0; i < B.RECIPE_COUNT; i++) out.push(["R", B.RECIPE_MACHINE[i], B.RECIPE_OUT[i], B.RECIPE_OUT_COUNT[i], B.RECIPE_IN_1[i], B.RECIPE_IN_1_COUNT[i], B.RECIPE_IN_2[i], B.RECIPE_IN_2_COUNT[i], B.RECIPE_STUDY[i]].join(" "));
  for (let i = 0; i < B.STUDY_COUNT; i++) out.push(["S", B.STUDY_AFTER[i], B.STUDY_COST_1[i], B.STUDY_COST_2[i], B.STUDY_COST_3[i], B.STUDY_GIVES_1[i], B.STUDY_BETTER[i]].join(" "));
  Object.assign(L, { TICK_SECONDS: 0.1, WIND: 0.8, MACHINE_COUNT: FLOOR.length, BORE_SPEED: 1, KILN_SPEED: 1, LOOM_SPEED: 1, VANE_SPEED: 1 });
  FLOOR.forEach(([k, rr], i) => { L.M_KIND[i] = k; L.M_RECIPE[i] = rr; L.M_GROUND[i] = 1; });
  L.STOCK[4] = 100;
  for (let t = 1; t <= TICKS; t++) {
    if (L.M_HELD_1[2] < 4) L.M_HELD_1[2]++;
    if (L.M_HELD_1[3] < 14) L.M_HELD_1[3] += 2;
    if (L.M_HELD_2[3] < 8) L.M_HELD_2[3]++;
    P.RUN();
    if (t % 3 === 0) for (let i = 0; i < 5; i++) L.M_MADE[i] = 0;
  }
  for (let i = 0; i < 16; i++) out.push(`M ${L.MADE_SO_FAR[i]}`);
  out.push(`P ${Math.round(L.POWER_MADE * 100)}`, `P ${Math.round(L.POWER_WANTED * 100)}`);
  return out;
}
const tidy = (line) => line.trim().split(/\s+/).map((w) => (/^[+-]?\d+$/.test(w) ? String(+w) : w)).join(" ");

test("GnuCOBOL runs RECIPES and PLANT to the same book and the same minute", { skip: !cobc }, () => {
  const dir = mkdtempSync(join(tmpdir(), "agree-")), main = join(dir, "AGREE.cbl"), exe = join(dir, "agree");
  writeFileSync(main, drive(own.PLANT));
  execFileSync("cobc", ["-x", "-I", join(root, "cobol"), "-o", exe, main, join(root, "cobol/RECIPES.cbl"), join(root, "cobol/PLANT.cbl")], { stdio: "pipe" });
  const got = execFileSync(exe, { encoding: "utf8" }).trim().split("\n").map(tidy), want = inJs().map(tidy);
  assert.deepEqual(got, want);
  const made = want.filter((l) => l.startsWith("M ")).map((l) => +l.slice(2));
  assert.ok(made[4] > 10 && made[7] > 2, `beads ${made[4]}, core planes ${made[7]}`);
});
