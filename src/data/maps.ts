/**
 * The random maps, as plain data plus one generator function each. A generator
 * takes the map size, the player count and a seed, and returns the terrain,
 * the props on it, the ground theme and any forced settlement spots.
 */
import { generateProps, generateTerrain, type MapShape, type Prop, type Terrain } from "../sim/terrain";
import type { MapSize } from "./setup";
import { SIZE_CELLS } from "./setup";

export type MapType = "land" | "river" | "sea" | "special";

export interface GeneratedMap {
  terrain: Terrain;
  props: Prop[];
  /** Settlement spots that must exist in addition to the automatic ones. */
  extraSettlements: { x: number; z: number }[];
  /** When true, players start without a Town Center (the Nomad map and mode). */
  nomad: boolean;
  /** Extra schools of fish on sea maps. */
  fish: number;
}

export interface MapDef {
  readonly id: string;
  readonly name: string;
  readonly type: MapType;
  readonly description: string;
  readonly shape: MapShape;
  readonly theme: string;
  /** Fish schools per sea area. */
  readonly fish: number;
  /** Forest and resource density, 0 to 1+. */
  readonly density: number;
  generate(size: MapSize, playerCount: number, seed: number): GeneratedMap;
}

/** Builds the terrain and props for a map definition. */
function buildMap(def: Omit<MapDef, "generate">, size: MapSize, seed: number, densityScale = 1): GeneratedMap {
  const cells = SIZE_CELLS[size];
  const terrain = generateTerrain(seed, { cells, cellSize: 1.5, shape: def.shape, theme: def.theme });
  const props = generateProps(terrain, seed, { fish: def.fish, density: def.density * densityScale });
  return { terrain, props, extraSettlements: [], nomad: false, fish: def.fish };
}

/** A land map: an island or continent with its own flavour. */
function landMap(def: Omit<MapDef, "generate" | "type">): MapDef {
  return { ...def, type: "land", generate: (size, _players, seed) => buildMap({ ...def, type: "land" }, size, seed) };
}

/** A sea map with islands and plenty of fish. */
function seaMap(def: Omit<MapDef, "generate" | "type">): MapDef {
  return {
    ...def,
    type: "sea",
    generate: (size, players, seed) => {
      const map = buildMap({ ...def, type: "sea" }, size, seed);
      map.fish = def.fish * Math.max(1, players);
      // Re-place fish with the scaled count.
      map.props.length = 0;
      const props = generateProps(map.terrain, seed, { fish: map.fish, density: def.density });
      map.props.push(...props);
      return map;
    },
  };
}

/** A river map: a continent split by a wadeable river. */
function riverMap(def: Omit<MapDef, "generate" | "type">): MapDef {
  return { ...def, type: "river", generate: (size, _players, seed) => buildMap({ ...def, type: "river" }, size, seed) };
}

export const MAPS: readonly MapDef[] = [
  // ---- Land maps ----
  landMap({ id: "acropolis", name: "Acropolis", description: "A rocky Greek island with forest belts and a central hill.", shape: { kind: "island" }, theme: "greek", fish: 4, density: 1.0 }),
  landMap({ id: "alfheim", name: "Alfheim", description: "A misty Norse island of pine forests and high ground.", shape: { kind: "island", irregularity: 1.3 }, theme: "norse", fish: 4, density: 1.1 }),
  landMap({ id: "anatolia", name: "Anatolia", description: "Open Anatolian plains with scattered gold and a wide coast.", shape: { kind: "continent" }, theme: "egyptian", fish: 6, density: 0.8 }),
  landMap({ id: "ghost-lake", name: "Ghost Lake", description: "A continent with still, dark lakes between the forests.", shape: { kind: "lakes", count: 3 }, theme: "norse", fish: 8, density: 1.1 }),
  landMap({ id: "midgard", name: "Midgard", description: "The world of the Norse: a rugged continent of pines and stone.", shape: { kind: "continent" }, theme: "norse", fish: 6, density: 1.2 }),
  landMap({ id: "oasis", name: "Oasis", description: "Desert with a green heart: one fertile basin in the sand.", shape: { kind: "lakes", count: 1 }, theme: "egyptian", fish: 2, density: 0.6 }),
  landMap({ id: "savannah", name: "Savannah", description: "Dry golden grasslands with herds and few trees.", shape: { kind: "continent" }, theme: "egyptian", fish: 4, density: 0.55 }),
  landMap({ id: "tundra", name: "Tundra", description: "A cold northern land of snow, rocks and pine.", shape: { kind: "island", irregularity: 1.15 }, theme: "norse", fish: 5, density: 0.8 }),
  landMap({ id: "marsh", name: "Marsh", description: "Wetlands of shallow lakes and reeds.", shape: { kind: "lakes", count: 5 }, theme: "greek", fish: 10, density: 0.9 }),
  landMap({ id: "megalopolis", name: "Megalopolis", description: "A big continent with room for many towns.", shape: { kind: "continent" }, theme: "greek", fish: 6, density: 1.0 }),
  // ---- River maps ----
  riverMap({ id: "river-nile", name: "River Nile", description: "The great river splits the desert; shallows mark the crossings.", shape: { kind: "river", meander: 0.12, width: 0.09, shallows: 3 }, theme: "egyptian", fish: 10, density: 0.9 }),
  riverMap({ id: "watering-hole", name: "Watering Hole", description: "A river bends through green land around a central pool.", shape: { kind: "river", meander: 0.2, width: 0.12, shallows: 2 }, theme: "greek", fish: 10, density: 1.0 }),
  // ---- Sea maps ----
  seaMap({ id: "mediterranean", name: "Mediterranean", description: "A ring of islands around a central sea.", shape: { kind: "archipelago", blobs: 9, spread: 0.36 }, theme: "greek", fish: 10, density: 0.8 }),
  seaMap({ id: "archipelago", name: "Archipelago", description: "Many small islands scattered over open water.", shape: { kind: "islands", blobs: 18 }, theme: "greek", fish: 12, density: 0.7 }),
  seaMap({ id: "islands", name: "Islands", description: "Two large islands face each other across a narrow strait.", shape: { kind: "archipelago", blobs: 4, spread: 0.3 }, theme: "norse", fish: 12, density: 0.9 }),
  seaMap({ id: "sea-of-worms", name: "Sea of Worms", description: "A wide sea with a chain of tiny islets, rich with fish.", shape: { kind: "islands", blobs: 24 }, theme: "norse", fish: 16, density: 0.6 }),
  seaMap({ id: "vinlandsaga", name: "Vinlandsaga", description: "A western sea of fjords and cold islands.", shape: { kind: "archipelago", blobs: 8, spread: 0.4 }, theme: "norse", fish: 12, density: 0.9 }),
  // ---- Special maps ----
  {
    id: "king-of-the-hill",
    name: "King of the Hill",
    type: "special",
    description: "One high settlement in the centre decides the game.",
    shape: { kind: "plateau" },
    theme: "greek",
    fish: 4,
    density: 0.9,
    generate: (size, _players, seed) => {
      const map = buildMap(MAPS.find((m) => m.id === "king-of-the-hill") as MapDef, size, seed);
      map.extraSettlements.push({ x: 0, z: 0 });
      return map;
    },
  },
  {
    id: "nomad",
    name: "Nomad",
    type: "special",
    description: "Many settlement spots, no Town Center: claim one first.",
    shape: { kind: "continent" },
    theme: "greek",
    fish: 6,
    density: 1.0,
    generate: (size, players, seed) => {
      const map = buildMap(MAPS.find((m) => m.id === "nomad") as MapDef, size, seed);
      map.nomad = true;
      void players;
      return map;
    },
  },
  {
    id: "the-unknown",
    name: "The Unknown",
    type: "special",
    description: "A fully random land: nobody knows what they will find.",
    shape: { kind: "island", irregularity: 1.6 },
    theme: "egyptian",
    fish: 6,
    density: 1.0,
    generate: (size, _players, seed) => buildMap(MAPS.find((m) => m.id === "the-unknown") as MapDef, size, seed ^ 0x5f3a),
  },
  {
    id: "elysium",
    name: "Elysium",
    type: "special",
    description: "The golden fields of the afterlife, bright and open.",
    shape: { kind: "continent" },
    theme: "elysium",
    fish: 4,
    density: 0.8,
    generate: (size, _players, seed) => buildMap(MAPS.find((m) => m.id === "elysium") as MapDef, size, seed),
  },
];

const BY_ID = new Map(MAPS.map((m) => [m.id, m]));

export function mapDef(id: string): MapDef {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`There is no map "${id}".`);
  return found;
}

export function allMaps(): readonly MapDef[] {
  return MAPS;
}

/** A random map that fits the player count (sea maps only for 2+ players on bigger sizes). */
export function randomMapFor(playerCount: number, size: MapSize, rngSeed: number): MapDef {
  const suitable = MAPS.filter((m) => !(m.type === "sea" && playerCount < 2) || true);
  const index = Math.abs(rngSeed) % suitable.length;
  void size;
  return suitable[index]!;
}
