// What the page needs to know about the things in the works that the COBOL doesn't say: their
// names, their colours, their size on the ground, and the words for each study. The numbers are
// THINGS.cpy's, and what each thing costs, makes and takes is RECIPES.cbl's.

export const ITEM = { MAGNETITE: 1, MALACHITE: 2, QUARTZ: 3, PEAT: 4, BEAD: 5, WIRE: 6, GLASS: 7, CORE: 8, VALVE: 9, GATE: 10, MODULE: 11 };
export const MACHINE = { BELT: 1, BORE: 2, KILN: 3, LOOM: 4, VANE: 5, DYNAMO: 6, READER: 7, FORK: 8, ROOM: 9, BRIDGE: 10 };
export const BETTER = { NOTHING: 0, BORES: 1, KILNS: 2, LOOMS: 3, BELTS: 4, VANES: 5, BOOT: 9 };

export const ITEMS = {
  1: { name: "Magnetite", plural: "magnetite", colour: [0.16, 0.16, 0.18], ui: "#3d3f46", ore: true, what: "A black ore that pulls at a compass. Fired, it is ferrite." },
  2: { name: "Malachite", plural: "malachite", colour: [0.12, 0.55, 0.36], ui: "#2f9d6a", ore: true, what: "A green ore with copper in it." },
  3: { name: "Quartz", plural: "quartz", colour: [0.86, 0.88, 0.92], ui: "#d9dde6", ore: true, what: "Clear crystal. Two of it melt into one glass." },
  4: { name: "Peat", plural: "peat", colour: [0.24, 0.15, 0.09], ui: "#6b4a2e", ore: true, what: "Bog, cut and dried. A dynamo burns it." },
  5: { name: "Ferrite bead", plural: "ferrite beads", colour: [0.1, 0.1, 0.12], ui: "#24252b", what: "A ring of fired magnetite, a millimetre across. Each one holds a bit." },
  6: { name: "Wire", plural: "wire", colour: [0.85, 0.45, 0.22], ui: "#d97a3d", what: "Copper wire, drawn from malachite." },
  7: { name: "Glass", plural: "glass", colour: [0.62, 0.86, 0.9], ui: "#8fd3df", what: "Fired from quartz." },
  8: { name: "Core plane", plural: "core planes", colour: [0.9, 0.62, 0.3], ui: "#e59b4c", what: "Beads threaded on a grid of wires: a plane of memory." },
  9: { name: "Valve", plural: "valves", colour: [1.0, 0.5, 0.2], ui: "#ff8a3d", what: "A glass bottle with a glowing filament, which switches." },
  10: { name: "Gate board", plural: "gate boards", colour: [0.2, 0.42, 0.3], ui: "#3f8a5f", what: "Valves that decide, and a plane that remembers." },
  11: { name: "Frame module", plural: "frame modules", colour: [0.85, 0.82, 0.72], ui: "#efe6cc", what: "A drawer of the mainframe." },
};
export const ORES = [1, 2, 3, 4];

// size: tiles across; every machine is square. facing: whether it turns and has an output side.
export const MACHINES = {
  1: { key: "belt", name: "Belt", size: 1, hot: "1", what: "Carries things the way it points. Point one into a machine to feed it.", colour: [0.2, 0.2, 0.22] },
  2: { key: "bore", name: "Bore", size: 2, hot: "2", what: "Stands on ore and brings it up. Sends it out of its chute.", colour: [0.13, 0.43, 0.44] },
  3: { key: "kiln", name: "Kiln", size: 2, hot: "3", what: "Fires ore: magnetite into beads, malachite into wire, quartz into glass.", colour: [0.62, 0.27, 0.16] },
  4: { key: "loom", name: "Loom", size: 3, hot: "4", what: "Weaves up to three things into one, by the pattern you set it.", colour: [0.86, 0.66, 0.24] },
  5: { key: "vane", name: "Windvane", size: 1, hot: "5", what: "Makes power from the wind, as the wind blows.", colour: [0.85, 0.82, 0.72] },
  6: { key: "dynamo", name: "Dynamo", size: 2, hot: "6", what: "Burns peat for a lot of power, but only as hard as the works need.", colour: [0.42, 0.12, 0.12] },
  7: { key: "reader", name: "Reader", size: 1, hot: "7", what: "Next to the Machine Room: reads one kind of thing out of it onto a belt.", colour: [0.22, 0.3, 0.52] },
  8: { key: "fork", name: "Fork", size: 1, hot: "8", what: "Deals what comes in to the belts ahead, left and right, in turn.", colour: [0.86, 0.66, 0.24] },
  10: { key: "bridge", name: "Bridge", size: 1, hot: "9", what: "Lets two belts cross: one goes over, one under, each the way it came.", colour: [0.35, 0.36, 0.4] },
  9: { key: "room", name: "Machine Room", size: 7, what: "Takes in everything a belt brings it: the store for building and for studies.", colour: [0.85, 0.82, 0.72] },
};
export const BUILDABLE = [1, 10, 2, 3, 4, 5, 6, 7, 8];

export const STUDIES = {
  1: { name: "Weaving", what: "The loom, and the reader that feeds it out of the Machine Room. Looms weave core planes." },
  2: { name: "Glassware", what: "Kilns fire quartz into glass, and looms make valves." },
  3: { name: "Steam", what: "The dynamo, which burns peat for power." },
  4: { name: "Forks", what: "A belt that deals what it carries three ways." },
  5: { name: "Quick belts", what: "Every belt runs faster." },
  6: { name: "Gates", what: "Looms make gate boards." },
  7: { name: "Hot kilns", what: "Every kiln fires faster." },
  8: { name: "Frames", what: "Looms make frame modules, the drawers of the mainframe." },
  9: { name: "Deep bores", what: "Every bore brings up more." },
  10: { name: "Tight weave", what: "Every loom weaves faster." },
  11: { name: "Wide vanes", what: "Every windvane makes more power." },
  12: { name: "IPL", what: "Initial Program Load: the mainframe boots. The end of the shift." },
};

/** The four ways: 0 east (+x), 1 south (+z), 2 west (-x), 3 north (-z). */
export const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
export const DIR_NAME = ["east", "south", "west", "north"];
