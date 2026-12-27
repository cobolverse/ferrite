// The COBOL, read from the repository as the page reads it over the network.
import { readFileSync } from "node:fs";
import { compileRule, RULE_BOOKS } from "../app/cpu.js";

export const root = new URL("..", import.meta.url).pathname;
export const read = (p) => readFileSync(root + p, "utf8");
export const ruleBooks = () => Object.fromEntries(RULE_BOOKS.map((n) => [n, read(`cobol/${n}.cpy`)]));
export const rules = () => ({ RECIPES: compileRule("RECIPES", read("cobol/RECIPES.cbl"), ruleBooks()), PLANT: compileRule("PLANT", read("cobol/PLANT.cbl"), ruleBooks()) });
