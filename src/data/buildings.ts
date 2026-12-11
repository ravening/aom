/**
 * Building definitions as plain data. Only the buildings of the early Greek
 * economy are here; military and culture buildings arrive with their milestones.
 */

export interface ResourceAmount {
  food?: number;
  wood?: number;
  gold?: number;
  favor?: number;
}

export type BuildingRole = "dropOff" | "production" | "population" | "settlement" | "military" | "technology";

export interface BuildingAttack {
  readonly damage: number;
  /** Towers shoot pierce arrows. */
  readonly type: "pierce" | "hack" | "crush";
  readonly range: number;
  /** Seconds between shots. */
  readonly rate: number;
}

export interface BuildingDef {
  readonly id: string;
  readonly name: string;
  readonly cost: ResourceAmount;
  /** Seconds for one worker to finish it. */
  readonly buildTime: number;
  readonly hitPoints: number;
  /** Footprint radius in world units. */
  readonly radius: number;
  readonly roles: readonly BuildingRole[];
  /** Population cap this building provides once finished. */
  readonly popProvided?: number;
  /** Which resources this building accepts as a drop-off site. */
  readonly accepts?: readonly (keyof ResourceAmount)[];
  /** Unit ids this building can train, in order. */
  readonly trains?: readonly string[];
  /** Ranged attack, for towers. */
  readonly attack?: BuildingAttack;
  /** Armour: buildings have high crush armour, so siege is needed to raze them fast. */
  readonly armor?: { hack: number; pierce: number; crush: number };
  /** Units can be garrisoned inside (Town Centers, towers, transports). */
  readonly garrisonCapacity?: number;
  /** Must straddle the shoreline: part of the footprint in water, part on land (docks). */
  readonly needsShore?: boolean;
  /** A gate: passage through it is open to its owner (and allies), barred to enemies. */
  readonly gate?: boolean;
  /** The Wonder: when finished, the victory countdown starts. */
  readonly wonder?: boolean;
  /** The model built for this building in render/models/buildings.ts. */
  readonly model: string;
}

import { EGYPTIAN_BUILDINGS } from "./buildings-egyptian";
import { NORSE_BUILDINGS } from "./buildings-norse";
import { ATLANTEAN_BUILDINGS } from "./buildings-atlantean";
import { CHINESE_BUILDINGS } from "./buildings-chinese";
import { JAPANESE_BUILDINGS } from "./buildings-japanese";
import { AZTEC_BUILDINGS } from "./buildings-aztec";

const BUILDING_DEFS: readonly BuildingDef[] = [
  {
    id: "greek-town-center",
    name: "Town Center",
    // A starting Town Center is placed directly and never charged for; this
    // price is what a player pays to rebuild one on a free settlement spot.
    cost: { wood: 350, gold: 250 },
    buildTime: 45,
    hitPoints: 4000,
    radius: 3.4,
    roles: ["dropOff", "production", "population", "settlement"],
    popProvided: 15,
    accepts: ["food", "wood", "gold"],
    trains: ["greek-villager"],
    garrisonCapacity: 8,
    armor: { hack: 0, pierce: 0, crush: 14 },
    model: "townCenter",
  },
  {
    id: "greek-house",
    name: "House",
    cost: { wood: 25 },
    buildTime: 10,
    hitPoints: 250,
    radius: 1.3,
    roles: ["population"],
    popProvided: 10,
    armor: { hack: 0, pierce: 0, crush: 8 },
    model: "house",
  },
  {
    id: "greek-granary",
    name: "Granary",
    cost: { wood: 50 },
    buildTime: 12,
    hitPoints: 500,
    radius: 1.5,
    roles: ["dropOff"],
    accepts: ["food"],
    armor: { hack: 0, pierce: 0, crush: 8 },
    model: "granary",
  },
  {
    id: "greek-storehouse",
    name: "Storehouse",
    cost: { wood: 50 },
    buildTime: 12,
    hitPoints: 600,
    radius: 1.5,
    roles: ["dropOff"],
    accepts: ["wood", "gold"],
    armor: { hack: 0, pierce: 0, crush: 8 },
    model: "storehouse",
  },
  {
    id: "greek-farm",
    name: "Farm",
    cost: { wood: 60 },
    buildTime: 10,
    hitPoints: 250,
    radius: 1.8,
    roles: ["dropOff"],
    accepts: ["food"],
    armor: { hack: 0, pierce: 0, crush: 10 },
    model: "farm",
  },
  {
    id: "greek-market",
    name: "Market",
    cost: { wood: 150 },
    buildTime: 18,
    hitPoints: 800,
    radius: 2.0,
    roles: ["dropOff", "technology"],
    accepts: ["food", "wood", "gold"],
    armor: { hack: 0, pierce: 0, crush: 9 },
    model: "greekMarket",
  },
  {
    id: "greek-barracks",
    name: "Barracks",
    cost: { wood: 100 },
    buildTime: 16,
    hitPoints: 1200,
    radius: 2.0,
    roles: ["production", "military"],
    trains: ["greek-hoplite", "greek-toxotes", "greek-hippeus", "greek-prodromos", "greek-peltast", "greek-gastraphet"],
    armor: { hack: 0, pierce: 0, crush: 10 },
    model: "barracks",
  },
  {
    id: "greek-wall",
    name: "Wall",
    cost: { wood: 5 },
    buildTime: 4,
    hitPoints: 400,
    radius: 0.7,
    roles: ["military"],
    armor: { hack: 0, pierce: 0, crush: 15 },
    model: "wall",
  },
  {
    id: "greek-gate",
    name: "Gate",
    cost: { wood: 15 },
    buildTime: 6,
    hitPoints: 350,
    radius: 1.1,
    roles: ["military"],
    armor: { hack: 0, pierce: 0, crush: 15 },
    gate: true,
    model: "gate",
  },
  {
    id: "greek-temple",
    name: "Temple",
    cost: { wood: 100 },
    buildTime: 16,
    hitPoints: 600,
    radius: 1.7,
    roles: ["military", "production", "technology"],
    // Myth units come from the temple. Each one needs the minor god that owns
    // it, so the list fills in as the ages are chosen.
    trains: [
      "minotaur",
      "centaur",
      "cyclops",
      "manticore",
      "hydra",
      "nemean-lion",
      "medusa",
      "colossus",
      "chimera",
      "satyr",
      "stymphalian-bird",
      "erinys",
    ],
    armor: { hack: 0, pierce: 0, crush: 8 },
    model: "temple",
  },
  {
    id: "greek-mythic-building",
    name: "Fortress",
    cost: { wood: 200, gold: 100 },
    buildTime: 24,
    hitPoints: 2000,
    radius: 2.2,
    roles: ["production", "military", "technology"],
    // The fortress trains the Greek heroes, and researches the armory line.
    trains: ["greek-jason", "greek-ajax", "greek-achilles", "greek-chiron", "greek-perseus", "greek-odysseus", "greek-heracles"],
    armor: { hack: 0, pierce: 0, crush: 12 },
    model: "fortress",
  },
  {
    id: "greek-tower",
    name: "Tower",
    cost: { wood: 120 },
    buildTime: 20,
    hitPoints: 1000,
    radius: 1.3,
    roles: ["military"],
    attack: { damage: 8, type: "pierce", range: 9, rate: 1.8 },
    garrisonCapacity: 4,
    armor: { hack: 0, pierce: 0, crush: 12 },
    model: "tower",
  },
  {
    id: "greek-dock",
    name: "Dock",
    cost: { wood: 150 },
    buildTime: 20,
    hitPoints: 1400,
    radius: 2.2,
    roles: ["dropOff", "production", "military"],
    accepts: ["food", "gold"],
    trains: ["greek-fishing-ship", "greek-transport", "greek-trireme", "greek-pentekonter", "greek-juggernaut", "greek-fire-ship"],
    needsShore: true,
    armor: { hack: 0, pierce: 0, crush: 10 },
    model: "dock",
  },
  {
    id: "greek-wonder",
    name: "Wonder",
    cost: { wood: 1000, gold: 1000, favor: 100 },
    buildTime: 180,
    hitPoints: 5000,
    radius: 4.2,
    roles: ["military"],
    wonder: true,
    armor: { hack: 0, pierce: 0, crush: 16 },
    model: "wonder",
  },
  ...EGYPTIAN_BUILDINGS,
  ...NORSE_BUILDINGS,
  ...ATLANTEAN_BUILDINGS,
  ...CHINESE_BUILDINGS,
  ...JAPANESE_BUILDINGS,
  ...AZTEC_BUILDINGS,
];

const BY_ID = new Map(BUILDING_DEFS.map((def) => [def.id, def]));

export function buildingDef(id: string): BuildingDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`There is no building definition "${id}".`);
  return def;
}

export function allBuildingDefs(): readonly BuildingDef[] {
  return BUILDING_DEFS;
}
