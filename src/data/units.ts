/**
 * Unit definitions as plain data, so adding a unit never changes game code.
 * Greeks plus the cheat-code creatures; other cultures join with their milestone.
 */

export type UnitRole = "worker" | "scout" | "soldier" | "hero" | "ship" | "myth" | "animal";

export type UnitClass = "worker" | "infantry" | "archer" | "cavalry" | "siege" | "hero" | "myth" | "ship" | "building" | "animal" | "scout";

export type DamageType = "hack" | "pierce" | "crush";

export interface Attack {
  readonly damage: number;
  readonly type: DamageType;
  /** World units; melee attacks use a short range. */
  readonly range: number;
  /** Seconds between strikes. */
  readonly rate: number;
  /** True for arrows and bolts: ranged units can hit ships and flying units from land. */
  readonly ranged?: boolean;
}

export interface Armor {
  readonly hack: number;
  readonly pierce: number;
  readonly crush: number;
}

/**
 * The trick a myth unit pulls instead of a plain blow. Myth units are what makes
 * a fight in Age of Mythology different from a fight between soldiers, and a
 * monster that only hits harder is just a bigger soldier.
 */
export interface SpecialAbility {
  readonly kind: "charge" | "throw" | "petrify" | "stun";
  /** Seconds between uses. */
  readonly cooldown: number;
  /** Extra damage the trick adds to the blow. */
  readonly damage?: number;
  /** How far the target is hurled, in world units. */
  readonly distance?: number;
  /** Seconds the target is held still by a petrify or a stun. */
  readonly hold?: number;
}

export interface UnitDef {
  /** Data id, for example "greek-villager". */
  readonly id: string;
  readonly name: string;
  readonly role: UnitRole;
  readonly unitClass: UnitClass;
  /** World units travelled per second. */
  readonly speed: number;
  /** Collision radius in world units. */
  readonly radius: number;
  readonly hitPoints: number;
  /** How far the unit can see, in world units. */
  readonly sight: number;
  readonly attack?: Attack;
  readonly armor?: Armor;
  /** Damage multipliers against other unit classes (the counter system). */
  readonly counters?: Partial<Record<UnitClass | string, number>>;
  readonly cost?: { food?: number; wood?: number; gold?: number; favor?: number };
  /** Seconds to train at its building. */
  readonly trainTime?: number;
  /** The building that trains this unit. */
  readonly trainsAt?: string;
  /** The earliest age in which this unit can be trained. */
  readonly minAge?: "archaic" | "classical" | "heroic" | "mythic";
  /** Flying units ignore terrain and water and can only be attacked by ranged units. */
  readonly flying?: boolean;
  /**
   * Wild animals roam the map: they flee from soldiers, wander while grazing and
   * can be hunted for food. The creatures the cheat codes hand out are not wild:
   * they stay where they are put, take orders and fight like any other unit.
   */
  readonly wild?: boolean;
  /** Transport ships carry this many land units. */
  readonly transportCapacity?: number;
  /** The special attack a myth unit uses when its cooldown allows. */
  readonly ability?: SpecialAbility;
  /** The model built for this unit in render/models/units.ts. */
  readonly model: string;
}

/** The base triangle: archers beat infantry, cavalry beat archers, infantry beat cavalry. */
export const CLASS_TRIANGLE: Partial<Record<UnitClass, Partial<Record<UnitClass, number>>>> = {
  archer: { infantry: 2, worker: 1.5 },
  cavalry: { archer: 2, worker: 1.5 },
  infantry: { cavalry: 2, worker: 1.5 },
  siege: { building: 4, ship: 1.5 },
  hero: { myth: 2 },
  myth: { infantry: 2, archer: 2, cavalry: 2, worker: 2, ship: 1.5 },
  ship: { ship: 1.2 },
};

import { EGYPTIAN_UNITS } from "./units-egyptian";
import { NORSE_UNITS } from "./units-norse";
import { ATLANTEAN_UNITS } from "./units-atlantean";
import { CHINESE_UNITS } from "./units-chinese";
import { JAPANESE_UNITS } from "./units-japanese";
import { AZTEC_UNITS } from "./units-aztec";

const RAW_UNIT_DEFS: readonly UnitDef[] = [
  {
    id: "greek-villager",
    name: "Villager",
    role: "worker",
    unitClass: "worker",
    speed: 4.4,
    radius: 0.55,
    hitPoints: 45,
    sight: 6,
    attack: { damage: 3, type: "hack", range: 1.2, rate: 1.2 },
    armor: { hack: 0, pierce: 0, crush: 0 },
    cost: { food: 50 },
    trainTime: 12,
    trainsAt: "greek-town-center",
    model: "villager",
  },
  {
    id: "greek-kataskopos",
    name: "Kataskopos",
    role: "scout",
    unitClass: "cavalry",
    speed: 6.2,
    radius: 0.7,
    hitPoints: 120,
    sight: 9,
    attack: { damage: 8, type: "hack", range: 1.4, rate: 1.4 },
    armor: { hack: 0, pierce: 5, crush: 0 },
    model: "scout",
  },
  {
    id: "greek-hoplite",
    name: "Hoplite",
    role: "soldier",
    unitClass: "infantry",
    speed: 3.6,
    radius: 0.55,
    hitPoints: 95,
    sight: 5,
    attack: { damage: 12, type: "hack", range: 1.3, rate: 1.8 },
    armor: { hack: 2, pierce: 6, crush: 2 },
    counters: { cavalry: 2, worker: 1.5 },
    cost: { food: 40, gold: 20 },
    trainTime: 14,
    trainsAt: "greek-barracks",
    model: "hoplite",
  },
  {
    id: "greek-toxotes",
    name: "Toxotes",
    role: "soldier",
    unitClass: "archer",
    speed: 4.0,
    radius: 0.5,
    hitPoints: 45,
    sight: 8,
    attack: { damage: 7, type: "pierce", range: 7.5, rate: 2.0, ranged: true },
    armor: { hack: 0, pierce: 0, crush: 0 },
    counters: { infantry: 2, worker: 1.5 },
    cost: { food: 30, wood: 20 },
    trainTime: 12,
    trainsAt: "greek-barracks",
    model: "toxotes",
  },
  {
    id: "greek-hippeus",
    name: "Hippeus",
    role: "soldier",
    unitClass: "cavalry",
    speed: 5.8,
    radius: 0.65,
    hitPoints: 130,
    sight: 6,
    attack: { damage: 14, type: "hack", range: 1.4, rate: 1.6 },
    armor: { hack: 2, pierce: 5, crush: 2 },
    counters: { archer: 2, worker: 1.5 },
    cost: { food: 60, gold: 40 },
    trainTime: 18,
    trainsAt: "greek-barracks",
    model: "hippeus",
  },

  // Hades' fallen soldiers return as Shades; Poseidon's towns raise Militia
  // when buildings fall. Neither is trained: both are raised by events.
  {
    id: "shade",
    name: "Shade",
    role: "myth",
    unitClass: "myth",
    speed: 4.2,
    radius: 0.5,
    hitPoints: 45,
    sight: 9,
    attack: { damage: 8, type: "pierce", range: 1.3, rate: 1.6 },
    armor: { hack: 0, pierce: 2, crush: 0 },
    counters: { infantry: 1.5, worker: 1.5 },
    model: "sentinel",
  },
  {
    id: "greek-militia",
    name: "Militia",
    role: "soldier",
    unitClass: "infantry",
    speed: 3.6,
    radius: 0.5,
    hitPoints: 55,
    sight: 6,
    attack: { damage: 6, type: "hack", range: 1.2, rate: 1.3 },
    armor: { hack: 0, pierce: 1, crush: 0 },
    counters: { infantry: 1.25 },
    model: "villager",
  },

  // Greek myth units (milestone 5). Heroes beat myth units, myth units beat soldiers.
  {
    id: "minotaur",
    name: "Minotaur",
    role: "myth",
    unitClass: "myth",
    speed: 4.2,
    radius: 0.8,
    hitPoints: 480,
    sight: 7,
    attack: { damage: 24, type: "hack", range: 1.5, rate: 2.0 },
    armor: { hack: 4, pierce: 8, crush: 4 },
    cost: { food: 160, gold: 60 },
    trainTime: 30,
    trainsAt: "greek-mythic-building",
    minAge: "classical",
    model: "minotaur",
  },
  {
    id: "centaur",
    name: "Centaur",
    role: "myth",
    unitClass: "myth",
    speed: 5.4,
    radius: 0.65,
    hitPoints: 240,
    sight: 9,
    attack: { damage: 12, type: "pierce", range: 6.5, rate: 1.8 },
    armor: { hack: 2, pierce: 4, crush: 2 },
    cost: { food: 120, gold: 40 },
    trainTime: 24,
    trainsAt: "greek-mythic-building",
    minAge: "classical",
    model: "centaur",
  },
  {
    id: "cyclops",
    name: "Cyclops",
    role: "myth",
    unitClass: "myth",
    speed: 3.4,
    radius: 1.0,
    hitPoints: 500,
    sight: 6,
    attack: { damage: 30, type: "crush", range: 1.6, rate: 2.4 },
    armor: { hack: 5, pierce: 10, crush: 5 },
    counters: { infantry: 1.5, archer: 1.5, cavalry: 1.5, worker: 2 },
    cost: { food: 150, gold: 80 },
    trainTime: 32,
    trainsAt: "greek-mythic-building",
    minAge: "classical",
    model: "cyclops",
  },
  {
    id: "greek-jason",
    name: "Jason",
    role: "hero",
    unitClass: "hero",
    speed: 4.4,
    radius: 0.6,
    hitPoints: 400,
    sight: 8,
    attack: { damage: 22, type: "hack", range: 1.4, rate: 1.4 },
    armor: { hack: 6, pierce: 10, crush: 4 },
    counters: { myth: 2, worker: 1.5 },
    cost: { food: 200, gold: 100 },
    trainTime: 30,
    trainsAt: "greek-town-center",
    minAge: "classical",
    model: "jason",
  },
  // More Greek myth units (the gods' mythUnits) and named heroes.
  {
    id: "manticore", name: "Manticore", role: "myth", unitClass: "myth",
    speed: 5.2, radius: 0.8, hitPoints: 320, sight: 8,
    attack: { damage: 18, type: "pierce", range: 7, rate: 1.6, ranged: true },
    armor: { hack: 3, pierce: 7, crush: 3 }, flying: true,
    cost: { food: 140, gold: 90, favor: 12 }, trainTime: 28, trainsAt: "greek-mythic-building", minAge: "heroic", model: "phoenix",
  },
  {
    id: "hydra", name: "Hydra", role: "myth", unitClass: "myth",
    speed: 3.8, radius: 0.9, hitPoints: 480, sight: 7,
    attack: { damage: 20, type: "hack", range: 1.6, rate: 1.8 },
    armor: { hack: 4, pierce: 8, crush: 4 },
    cost: { food: 200, gold: 120, favor: 16 }, trainTime: 36, trainsAt: "greek-mythic-building", minAge: "heroic", model: "crocodile",
  },
  {
    id: "nemean-lion", name: "Nemean Lion", role: "myth", unitClass: "myth",
    speed: 5.0, radius: 0.8, hitPoints: 380, sight: 7,
    attack: { damage: 22, type: "hack", range: 1.6, rate: 1.7 },
    armor: { hack: 5, pierce: 9, crush: 5 },
    cost: { food: 160, gold: 100, favor: 14 }, trainTime: 30, trainsAt: "greek-mythic-building", minAge: "heroic", model: "battleBoar",
  },
  {
    id: "medusa", name: "Medusa", role: "myth", unitClass: "myth",
    speed: 4.0, radius: 0.6, hitPoints: 260, sight: 8,
    attack: { damage: 14, type: "pierce", range: 6, rate: 1.8, ranged: true },
    armor: { hack: 2, pierce: 6, crush: 2 },
    cost: { food: 150, gold: 100, favor: 14 }, trainTime: 28, trainsAt: "greek-mythic-building", minAge: "mythic", model: "anubite",
  },
  {
    id: "carcinos", name: "Carcinos", role: "ship", unitClass: "myth",
    speed: 3.2, radius: 1.0, hitPoints: 420, sight: 8,
    attack: { damage: 24, type: "crush", range: 2.0, rate: 2.0 },
    armor: { hack: 5, pierce: 10, crush: 7 },
    counters: { ship: 2 },
    cost: { food: 180, gold: 140, favor: 16 }, trainTime: 38, trainsAt: "greek-dock", minAge: "mythic", model: "warTurtle",
  },
  {
    id: "colossus", name: "Colossus", role: "myth", unitClass: "myth",
    speed: 2.8, radius: 1.2, hitPoints: 800, sight: 7,
    attack: { damage: 40, type: "crush", range: 2.0, rate: 2.4 },
    armor: { hack: 7, pierce: 13, crush: 9 },
    counters: { building: 3 },
    cost: { food: 300, gold: 250, favor: 25 }, trainTime: 50, trainsAt: "greek-mythic-building", minAge: "mythic", model: "sentinel",
  },
  {
    id: "chimera", name: "Chimera", role: "myth", unitClass: "myth",
    speed: 5.4, radius: 0.8, hitPoints: 360, sight: 8,
    attack: { damage: 20, type: "hack", range: 1.6, rate: 1.5 },
    armor: { hack: 4, pierce: 8, crush: 4 }, flying: true,
    cost: { food: 170, gold: 110, favor: 15 }, trainTime: 32, trainsAt: "greek-mythic-building", minAge: "mythic", model: "avenger",
  },
  // Named Greek heroes (one per age per major god; trained at the Town Center in later ages).
  {
    id: "greek-ajax", name: "Ajax", role: "hero", unitClass: "hero",
    speed: 4.2, radius: 0.6, hitPoints: 420, sight: 8,
    attack: { damage: 24, type: "hack", range: 1.4, rate: 1.4 },
    armor: { hack: 7, pierce: 11, crush: 5 }, counters: { myth: 2, worker: 1.5 },
    cost: { food: 220, gold: 120 }, trainTime: 32, trainsAt: "greek-town-center", minAge: "classical", model: "jason",
  },
  {
    id: "greek-achilles", name: "Achilles", role: "hero", unitClass: "hero",
    speed: 4.6, radius: 0.6, hitPoints: 480, sight: 8,
    attack: { damage: 28, type: "hack", range: 1.4, rate: 1.2 },
    armor: { hack: 8, pierce: 12, crush: 5 }, counters: { myth: 2, worker: 1.5 },
    cost: { food: 260, gold: 140 }, trainTime: 36, trainsAt: "greek-town-center", minAge: "heroic", model: "hersir",
  },
  {
    id: "greek-chiron", name: "Chiron", role: "hero", unitClass: "hero",
    speed: 5.4, radius: 0.65, hitPoints: 380, sight: 10,
    attack: { damage: 16, type: "pierce", range: 7, rate: 1.3, ranged: true },
    armor: { hack: 3, pierce: 7, crush: 2 }, counters: { myth: 2, worker: 1.5 },
    cost: { food: 220, gold: 120 }, trainTime: 34, trainsAt: "greek-town-center", minAge: "heroic", model: "godi",
  },
  {
    id: "greek-perseus", name: "Perseus", role: "hero", unitClass: "hero",
    speed: 4.4, radius: 0.6, hitPoints: 440, sight: 9,
    attack: { damage: 26, type: "hack", range: 1.4, rate: 1.3 },
    armor: { hack: 7, pierce: 11, crush: 4 }, counters: { myth: 2.5, worker: 1.5 },
    cost: { food: 280, gold: 160 }, trainTime: 40, trainsAt: "greek-town-center", minAge: "mythic", model: "jason",
  },
  {
    id: "greek-odysseus", name: "Odysseus", role: "hero", unitClass: "hero",
    speed: 4.4, radius: 0.6, hitPoints: 400, sight: 9,
    attack: { damage: 22, type: "hack", range: 1.4, rate: 1.4 },
    armor: { hack: 6, pierce: 10, crush: 4 }, counters: { myth: 2, worker: 1.5 },
    cost: { food: 240, gold: 130 }, trainTime: 34, trainsAt: "greek-town-center", minAge: "heroic", model: "jason",
  },
  {
    id: "greek-heracles", name: "Heracles", role: "hero", unitClass: "hero",
    speed: 4.2, radius: 0.65, hitPoints: 520, sight: 7,
    attack: { damage: 30, type: "crush", range: 1.6, rate: 1.5 },
    armor: { hack: 8, pierce: 11, crush: 6 }, counters: { myth: 2, worker: 1.5 },
    cost: { food: 300, gold: 150 }, trainTime: 40, trainsAt: "greek-town-center", minAge: "classical", model: "hersir",
  },
  // Fall of the Trident cast: Arkantos and those who stood against him.
  {
    id: "greek-arkantos", name: "Arkantos", role: "hero", unitClass: "hero",
    speed: 4.5, radius: 0.65, hitPoints: 560, sight: 9,
    attack: { damage: 30, type: "hack", range: 1.5, rate: 1.3 },
    armor: { hack: 8, pierce: 12, crush: 6 }, counters: { myth: 2.5, worker: 1.5, building: 1.5 },
    cost: { food: 300, gold: 150 }, trainTime: 40, trainsAt: "greek-town-center", minAge: "classical", model: "jason",
  },
  {
    id: "kamos", name: "Kamos", role: "myth", unitClass: "myth",
    speed: 4.3, radius: 0.85, hitPoints: 950, sight: 8,
    attack: { damage: 42, type: "hack", range: 1.7, rate: 1.8 },
    armor: { hack: 7, pierce: 10, crush: 6 }, counters: { infantry: 2, building: 2, hero: 1.5 },
    model: "minotaur", ability: { kind: "charge", cooldown: 6, damage: 25, distance: 3 },
  },
  {
    id: "gargarensis", name: "Gargarensis", role: "myth", unitClass: "myth",
    speed: 3.9, radius: 1.0, hitPoints: 1350, sight: 9,
    attack: { damage: 48, type: "crush", range: 2.0, rate: 2.0 },
    armor: { hack: 9, pierce: 12, crush: 8 }, counters: { infantry: 2, building: 2.5, hero: 1.5 },
    model: "cyclops", ability: { kind: "throw", cooldown: 7, damage: 35, distance: 4 },
  },
  // Greek navy (milestone 8): fishing, transport, and the three warship roles.
  {
    id: "greek-fishing-ship",
    name: "Fishing Ship",
    role: "ship",
    unitClass: "ship",
    speed: 4.6,
    radius: 0.7,
    hitPoints: 90,
    sight: 7,
    cost: { wood: 50 },
    trainTime: 12,
    trainsAt: "greek-dock",
    model: "fishingShip",
  },
  {
    id: "greek-transport",
    name: "Transport Ship",
    role: "ship",
    unitClass: "ship",
    speed: 4.2,
    radius: 0.8,
    hitPoints: 150,
    sight: 7,
    transportCapacity: 6,
    cost: { wood: 75 },
    trainTime: 16,
    trainsAt: "greek-dock",
    model: "transport",
  },
  {
    id: "greek-trireme",
    name: "Trireme",
    role: "ship",
    unitClass: "ship",
    speed: 4.4,
    radius: 0.75,
    hitPoints: 200,
    sight: 9,
    attack: { damage: 9, type: "pierce", range: 8, rate: 1.8, ranged: true },
    armor: { hack: 0, pierce: 2, crush: 4 },
    counters: { ship: 1.5 },
    cost: { wood: 90, gold: 40 },
    trainTime: 20,
    trainsAt: "greek-dock",
    minAge: "classical",
    model: "trireme",
  },
  {
    id: "greek-pentekonter",
    name: "Pentekonter",
    role: "ship",
    unitClass: "ship",
    speed: 5.0,
    radius: 0.75,
    hitPoints: 260,
    sight: 8,
    attack: { damage: 16, type: "hack", range: 1.6, rate: 1.6 },
    armor: { hack: 2, pierce: 4, crush: 6 },
    counters: { ship: 2 },
    cost: { wood: 110, gold: 50 },
    trainTime: 24,
    trainsAt: "greek-dock",
    minAge: "classical",
    model: "pentekonter",
  },
  {
    id: "greek-juggernaut",
    name: "Juggernaut",
    role: "ship",
    unitClass: "ship",
    speed: 3.6,
    radius: 0.95,
    hitPoints: 380,
    sight: 8,
    attack: { damage: 30, type: "crush", range: 7, rate: 2.6, ranged: true },
    armor: { hack: 3, pierce: 6, crush: 8 },
    counters: { building: 4, ship: 1.5 },
    cost: { wood: 200, gold: 120 },
    trainTime: 36,
    trainsAt: "greek-dock",
    minAge: "heroic",
    model: "juggernaut",
  },
  // Pegasus: a flying scout (milestone 8 navy/flying support).
  {
    id: "greek-pegasus",
    name: "Pegasus",
    role: "scout",
    unitClass: "myth",
    speed: 7.0,
    radius: 0.7,
    hitPoints: 160,
    sight: 12,
    attack: { damage: 10, type: "hack", range: 1.4, rate: 1.4 },
    armor: { hack: 0, pierce: 4, crush: 2 },
    flying: true,
    cost: { food: 80, gold: 60 },
    trainTime: 20,
    trainsAt: "greek-mythic-building",
    minAge: "classical",
    model: "pegasus",
  },
  // Cheat-code creatures (milestone 4 and later).
  {
    id: "chicken",
    name: "Chicken",
    role: "animal",
    unitClass: "animal",
    speed: 3.0,
    radius: 0.35,
    hitPoints: 10,
    sight: 3,
    attack: { damage: 5, type: "hack", range: 1.0, rate: 1.0 },
    model: "chicken",
  },
  {
    id: "monkey",
    name: "Monkey",
    role: "animal",
    unitClass: "animal",
    speed: 5.0,
    radius: 0.35,
    hitPoints: 15,
    sight: 5,
    attack: { damage: 2, type: "hack", range: 1.0, rate: 1.0 },
    model: "monkey",
  },
  {
    id: "hippo",
    name: "Flying Purple Hippo",
    role: "animal",
    unitClass: "animal",
    speed: 7.0,
    radius: 1.0,
    hitPoints: 200,
    sight: 10,
    attack: { damage: 20, type: "crush", range: 1.6, rate: 1.2 },
    model: "hippo",
  },
  {
    id: "forkboy",
    name: "Forkboy",
    role: "hero",
    unitClass: "hero",
    speed: 4.0,
    radius: 0.55,
    hitPoints: 300,
    sight: 7,
    attack: { damage: 30, type: "pierce", range: 1.4, rate: 1.0 },
    model: "forkboy",
  },
  {
    id: "laser-bear",
    name: "Laser Bear",
    role: "animal",
    unitClass: "animal",
    speed: 5.0,
    radius: 0.8,
    hitPoints: 250,
    sight: 8,
    attack: { damage: 25, type: "pierce", range: 12, rate: 1.5, ranged: true },
    model: "bear",
  },
  {
    id: "dog",
    name: "Dog",
    role: "animal",
    unitClass: "animal",
    speed: 6.0,
    radius: 0.4,
    hitPoints: 30,
    sight: 6,
    attack: { damage: 4, type: "hack", range: 1.1, rate: 1.0 },
    model: "dog",
  },
  {
    id: "deer",
    name: "Deer",
    role: "animal",
    unitClass: "animal",
    speed: 4.0,
    radius: 0.5,
    hitPoints: 40,
    sight: 8,
    wild: true,
    model: "deer",
  },
  {
    id: "goat",
    name: "Goat",
    role: "animal",
    unitClass: "animal",
    speed: 3.6,
    radius: 0.45,
    hitPoints: 25,
    sight: 4,
    wild: true,
    model: "goat",
  },
  // Later-age Greek additions: Dionysus's satyrs, Artemis's birds, Hera's
  // Erinys, and the Retold-era Prodromos, Peltast and Gastraphet lines.
  {
    id: "king", name: "King", role: "hero", unitClass: "hero",
    speed: 4.0, radius: 0.7, hitPoints: 900, sight: 9,
    attack: { damage: 35, type: "hack", range: 1.6, rate: 1.5 },
    armor: { hack: 8, pierce: 12, crush: 6 }, counters: { myth: 1.5, building: 1.5 },
    model: "hersir",
  },
  {
    id: "satyr",
    name: "Satyr",
    role: "myth",
    unitClass: "myth",
    speed: 4.6,
    radius: 0.6,
    hitPoints: 230,
    sight: 8,
    attack: { damage: 11, type: "pierce", range: 7, rate: 1.6, ranged: true },
    armor: { hack: 1, pierce: 4, crush: 1 },
    counters: { myth: 1.5, archer: 1.5 },
    cost: { food: 140, gold: 70, favor: 10 },
    trainTime: 28,
    trainsAt: "greek-temple",
    minAge: "heroic",
    model: "centaur",
    ability: { kind: "stun", cooldown: 9, damage: 10, hold: 2 },
  },
  {
    id: "stymphalian-bird",
    name: "Stymphalian Bird",
    role: "myth",
    unitClass: "myth",
    speed: 5.6,
    radius: 0.65,
    hitPoints: 260,
    sight: 10,
    attack: { damage: 12, type: "pierce", range: 7, rate: 1.7, ranged: true },
    armor: { hack: 0, pierce: 3, crush: 0 },
    counters: { archer: 2, infantry: 1.5 },
    flying: true,
    cost: { food: 150, gold: 90, favor: 12 },
    trainTime: 30,
    trainsAt: "greek-temple",
    minAge: "heroic",
    model: "phoenix",
    ability: { kind: "stun", cooldown: 10, damage: 12, hold: 2 },
  },
  {
    id: "erinys",
    name: "Erinys",
    role: "myth",
    unitClass: "myth",
    speed: 5.2,
    radius: 0.6,
    hitPoints: 300,
    sight: 9,
    attack: { damage: 14, type: "pierce", range: 6, rate: 1.5, ranged: true },
    armor: { hack: 2, pierce: 5, crush: 2 },
    counters: { myth: 1.5, hero: 1.5 },
    flying: true,
    cost: { food: 170, gold: 100, favor: 14 },
    trainTime: 34,
    trainsAt: "greek-temple",
    minAge: "mythic",
    model: "avenger",
    ability: { kind: "petrify", cooldown: 12, damage: 10, hold: 3 },
  },
  {
    id: "greek-prodromos",
    name: "Prodromos",
    role: "soldier",
    unitClass: "cavalry",
    speed: 5.6,
    radius: 0.75,
    hitPoints: 150,
    sight: 7,
    attack: { damage: 13, type: "hack", range: 1.5, rate: 1.6 },
    armor: { hack: 3, pierce: 5, crush: 1 },
    counters: { archer: 2.5, cavalry: 1.2 },
    cost: { food: 110, gold: 60 },
    trainTime: 18,
    trainsAt: "greek-barracks",
    minAge: "classical",
    model: "hippeus",
  },
  {
    id: "greek-peltast",
    name: "Peltast",
    role: "soldier",
    unitClass: "infantry",
    speed: 4.3,
    radius: 0.55,
    hitPoints: 120,
    sight: 6,
    attack: { damage: 12, type: "pierce", range: 1.4, rate: 1.7 },
    armor: { hack: 1, pierce: 6, crush: 0 },
    counters: { archer: 2.5, infantry: 1.3 },
    cost: { food: 50, gold: 35 },
    trainTime: 14,
    trainsAt: "greek-barracks",
    minAge: "classical",
    model: "hoplite",
  },
  {
    id: "greek-gastraphet",
    name: "Gastraphet",
    role: "soldier",
    unitClass: "archer",
    speed: 3.8,
    radius: 0.55,
    hitPoints: 70,
    sight: 9,
    attack: { damage: 16, type: "crush", range: 11, rate: 2.4, ranged: true },
    armor: { hack: 0, pierce: 0, crush: 0 },
    counters: { building: 2, ship: 1.5 },
    cost: { wood: 90, gold: 50 },
    trainTime: 24,
    trainsAt: "greek-barracks",
    minAge: "heroic",
    model: "toxotes",
  },
  {
    id: "greek-fire-ship",
    name: "Fire Ship",
    role: "ship",
    unitClass: "ship",
    speed: 4.2,
    radius: 0.8,
    hitPoints: 180,
    sight: 8,
    attack: { damage: 18, type: "pierce", range: 6, rate: 2.0, ranged: true },
    armor: { hack: 2, pierce: 5, crush: 2 },
    counters: { ship: 2, building: 1.5 },
    cost: { wood: 170, gold: 80 },
    trainTime: 26,
    trainsAt: "greek-dock",
    minAge: "classical",
    model: "juggernaut",
  },
  {
    id: "trojan-horse",
    name: "Trojan Horse",
    role: "soldier",
    unitClass: "siege",
    speed: 2.6,
    radius: 1.6,
    hitPoints: 900,
    sight: 6,
    armor: { hack: 4, pierce: 5, crush: 6 },
    transportCapacity: 12,
    model: "elephant",
  },
  ...EGYPTIAN_UNITS,
  ...NORSE_UNITS,
  ...ATLANTEAN_UNITS,
  ...CHINESE_UNITS,
  ...JAPANESE_UNITS,
  ...AZTEC_UNITS,
];

/**
 * The special attack of each monster, kept in one table so the unit definitions
 * above stay a plain list of numbers and the tricks can be read together.
 *
 * AoM's myth units are not soldiers with more hit points: a Minotaur gores, a
 * Cyclops throws a man across the field, a Medusa turns him to stone. That is the
 * difference this table buys.
 */
const ABILITIES: Record<string, SpecialAbility> = {
  // Greek
  minotaur: { kind: "charge", cooldown: 8, damage: 16, distance: 3 },
  cyclops: { kind: "throw", cooldown: 11, damage: 22, distance: 5.5 },
  medusa: { kind: "petrify", cooldown: 13, damage: 12, hold: 5 },
  "nemean-lion": { kind: "charge", cooldown: 7, damage: 12, distance: 2.5 },
  manticore: { kind: "stun", cooldown: 9, damage: 12, hold: 2.5 },
  colossus: { kind: "throw", cooldown: 14, damage: 28, distance: 4.5 },
  chimera: { kind: "charge", cooldown: 10, damage: 18, distance: 3 },
  // Egyptian
  sphinx: { kind: "charge", cooldown: 9, damage: 14, distance: 3 },
  wadjet: { kind: "stun", cooldown: 8, damage: 8, hold: 2 },
  anubite: { kind: "charge", cooldown: 7, damage: 12, distance: 3.5 },
  scarab: { kind: "charge", cooldown: 10, damage: 10, distance: 4 },
  "scorpion-man": { kind: "petrify", cooldown: 12, damage: 10, hold: 4 },
  mummy: { kind: "petrify", cooldown: 14, damage: 14, hold: 6 },
  avenger: { kind: "charge", cooldown: 9, damage: 18, distance: 3 },
  // Norse
  troll: { kind: "throw", cooldown: 10, damage: 16, distance: 4.5 },
  "frost-giant": { kind: "throw", cooldown: 12, damage: 20, distance: 5 },
  "mountain-giant": { kind: "throw", cooldown: 12, damage: 20, distance: 5 },
  "fire-giant": { kind: "charge", cooldown: 11, damage: 22, distance: 3 },
  "battle-boar": { kind: "charge", cooldown: 6, damage: 10, distance: 2.5 },
  "fenris-wolf": { kind: "charge", cooldown: 7, damage: 14, distance: 3.5 },
  nidhogg: { kind: "throw", cooldown: 12, damage: 26, distance: 5 },
  kraken: { kind: "throw", cooldown: 12, damage: 20, distance: 5 },
  "jormun-elver": { kind: "petrify", cooldown: 13, damage: 14, hold: 4 },
  // Atlantean
  promethean: { kind: "charge", cooldown: 8, damage: 14, distance: 3 },
  destroyer: { kind: "charge", cooldown: 9, damage: 18, distance: 3.5 },
  titan: { kind: "throw", cooldown: 15, damage: 40, distance: 6 },
};

/** The unit list with the monster abilities folded in. */
const UNIT_DEFS: readonly UnitDef[] = RAW_UNIT_DEFS.map((def) => {
  const ability = ABILITIES[def.id];
  return ability ? { ...def, ability } : def;
});

const BY_ID = new Map(UNIT_DEFS.map((def) => [def.id, def]));

/** Looks up a unit definition by id. */
export function unitDef(id: string): UnitDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`There is no unit definition "${id}".`);
  return def;
}

export function allUnitDefs(): readonly UnitDef[] {
  return UNIT_DEFS;
}
