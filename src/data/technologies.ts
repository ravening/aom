/**
 * Technologies as plain data: what a building offers, what it costs, what it
 * needs first, and what it changes for the player who researches it.
 *
 * A technology is bought once per player and lasts the whole match. Every effect
 * in here is read by the simulation, so nothing is decoration. Rows are keyed by
 * the kind of building rather than by a building id, so one row serves all four
 * cultures and their different building lists.
 */
import type { Age, Resources } from "../sim/player";

/** The kinds of building a technology can be researched at, whatever the culture. */
export type BuildingKind =
  | "town-center"
  | "storehouse"
  | "granary"
  | "lumber-camp"
  | "mining-camp"
  | "market"
  | "barracks"
  | "stable"
  | "siege-workshop"
  | "mythic-building"
  | "temple"
  | "tower";

/**
 * Building ids are "<culture>-<kind>" — greek-temple, norse-tower — so one
 * technology row serves every culture without being written out four times.
 */
export function buildingKind(buildingId: string): string {
  const dash = buildingId.indexOf("-");
  return dash < 0 ? buildingId : buildingId.slice(dash + 1);
}

export interface TechEffect {
  /** Multiplier on the damage every unit of the owner deals. */
  readonly unitAttack?: number;
  /** Flat armour added to every damage type on the owner's units. */
  readonly unitArmor?: number;
  /** Multiplier on the hit points of units the owner trains from now on. */
  readonly unitHitPoints?: number;
  /** Multiplier on the walking speed of the owner's units. */
  readonly unitSpeed?: number;
  /** Multiplier on everything the owner's workers gather. */
  readonly gather?: number;
  /** Multipliers on one resource each, on top of `gather`. */
  readonly gatherFood?: number;
  readonly gatherWood?: number;
  readonly gatherGold?: number;
  /** Multiplier on what a worker carries per trip. */
  readonly carryCapacity?: number;
  /** Multiplier on how fast the owner's buildings train units. */
  readonly trainSpeed?: number;
  /** Multiplier on how much favor the owner's town earns. */
  readonly favor?: number;
  /** Multiplier on the damage of the owner's towers. */
  readonly towerAttack?: number;
  /** Flat extra range on the owner's towers. */
  readonly towerRange?: number;
  /** Extra population the owner's town supports. */
  readonly popCap?: number;
  /** Multiplier on the hit points of the owner's buildings, present and future. */
  readonly buildingHitPoints?: number;
}

export interface Technology {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** The kinds of building that offer it. */
  readonly at: readonly BuildingKind[];
  /** The earliest age it can be bought in. */
  readonly age: Age;
  /** Technologies that must be researched before this one is offered. */
  readonly requires?: readonly string[];
  readonly cost: Partial<Resources>;
  /** Seconds on the research bar. */
  readonly time: number;
  readonly effect: TechEffect;
}

/** Every technology in the game. */
export const TECHNOLOGIES: readonly Technology[] = [
  // ---- Economy: food ----
  {
    id: "hunting-dogs",
    name: "Hunting Dogs",
    description: "Dogs run with your hunters: 15% more food from every source.",
    at: ["storehouse", "granary"],
    age: "archaic",
    cost: { food: 80 },
    time: 20,
    effect: { gatherFood: 1.15 },
  },
  {
    id: "plow",
    name: "Plow",
    description: "Fields are turned faster: another 15% food.",
    at: ["storehouse", "granary"],
    age: "classical",
    requires: ["hunting-dogs"],
    cost: { wood: 150 },
    time: 25,
    effect: { gatherFood: 1.15 },
  },
  {
    id: "irrigation",
    name: "Irrigation",
    description: "Water is carried to the fields: another 15% food.",
    at: ["storehouse", "granary"],
    age: "heroic",
    requires: ["plow"],
    cost: { wood: 250, gold: 100 },
    time: 30,
    effect: { gatherFood: 1.15 },
  },
  // ---- Economy: wood and gold ----
  {
    id: "hand-axe",
    name: "Hand Axe",
    description: "A better axe: 15% more wood.",
    at: ["storehouse", "lumber-camp"],
    age: "classical",
    cost: { food: 100, wood: 50 },
    time: 25,
    effect: { gatherWood: 1.15 },
  },
  {
    id: "bow-saw",
    name: "Bow Saw",
    description: "A saw instead of an axe: another 15% wood.",
    at: ["storehouse", "lumber-camp"],
    age: "heroic",
    requires: ["hand-axe"],
    cost: { food: 150, wood: 150 },
    time: 30,
    effect: { gatherWood: 1.15 },
  },
  {
    id: "pickaxe",
    name: "Pickaxe",
    description: "Iron picks bite the rock: 15% more gold.",
    at: ["storehouse", "mining-camp"],
    age: "classical",
    cost: { food: 100, wood: 50 },
    time: 25,
    effect: { gatherGold: 1.15 },
  },
  {
    id: "shaft-mining",
    name: "Shaft Mining",
    description: "Deeper shafts, richer seams: another 15% gold.",
    at: ["storehouse", "mining-camp"],
    age: "heroic",
    requires: ["pickaxe"],
    cost: { food: 150, wood: 150 },
    time: 30,
    effect: { gatherGold: 1.15 },
  },
  {
    id: "wheelbarrow",
    name: "Wheelbarrow",
    description: "A cart instead of a basket: workers carry half again as much.",
    at: ["storehouse", "granary", "market"],
    age: "classical",
    cost: { wood: 120 },
    time: 22,
    effect: { carryCapacity: 1.5 },
  },
  // ---- Armory: the weapon and armour lines ----
  {
    id: "copper-weapons",
    name: "Copper Weapons",
    description: "Softer than bronze but sharper than wood: +10% damage for every unit.",
    at: ["barracks", "mythic-building"],
    age: "classical",
    cost: { food: 120, gold: 60 },
    time: 25,
    effect: { unitAttack: 1.1 },
  },
  {
    id: "bronze-weapons",
    name: "Bronze Weapons",
    description: "Another 15% damage on top of copper.",
    at: ["barracks", "mythic-building"],
    age: "heroic",
    requires: ["copper-weapons"],
    cost: { food: 200, gold: 120 },
    time: 30,
    effect: { unitAttack: 1.15 },
  },
  {
    id: "iron-weapons",
    name: "Iron Weapons",
    description: "The last of the weapon line: another 20% damage.",
    at: ["barracks", "mythic-building"],
    age: "mythic",
    requires: ["bronze-weapons"],
    cost: { food: 300, gold: 250 },
    time: 40,
    effect: { unitAttack: 1.2 },
  },
  {
    id: "copper-armor",
    name: "Copper Armor",
    description: "Plates over the tunic: every unit shrugs off 1 more damage.",
    at: ["barracks", "mythic-building"],
    age: "classical",
    cost: { food: 120, gold: 60 },
    time: 25,
    effect: { unitArmor: 1 },
  },
  {
    id: "bronze-armor",
    name: "Bronze Armor",
    description: "Another 2 damage off every blow that lands on your units.",
    at: ["barracks", "mythic-building"],
    age: "heroic",
    requires: ["copper-armor"],
    cost: { food: 200, gold: 120 },
    time: 30,
    effect: { unitArmor: 2 },
  },
  {
    id: "iron-armor",
    name: "Iron Armor",
    description: "The last of the armour line: 3 more damage absorbed.",
    at: ["barracks", "mythic-building"],
    age: "mythic",
    requires: ["bronze-armor"],
    cost: { food: 300, gold: 250 },
    time: 40,
    effect: { unitArmor: 3 },
  },
  {
    id: "levy-training",
    name: "Levy Training",
    description: "New soldiers arrive with 20% more hit points.",
    at: ["barracks"],
    age: "heroic",
    cost: { food: 250, gold: 150 },
    time: 35,
    effect: { unitHitPoints: 1.2 },
  },
  {
    id: "conscription",
    name: "Conscription",
    description: "Every building you own trains 20% faster.",
    at: ["barracks", "stable", "siege-workshop"],
    age: "classical",
    cost: { food: 150 },
    time: 25,
    effect: { trainSpeed: 1.2 },
  },
  // ---- Cavalry: speed ----
  {
    id: "horse-breeding",
    name: "Horse Breeding",
    description: "Better mounts: every unit moves 10% faster.",
    at: ["stable", "barracks"],
    age: "classical",
    cost: { food: 150, gold: 80 },
    time: 25,
    effect: { unitSpeed: 1.1 },
  },
  // ---- Tower line ----
  {
    id: "guard-tower",
    name: "Guard Tower",
    description: "All your towers shoot 40% harder and see 2 units further.",
    at: ["tower"],
    age: "classical",
    cost: { wood: 150, gold: 100 },
    time: 25,
    effect: { towerAttack: 1.4, towerRange: 2 },
  },
  {
    id: "ballista-tower",
    name: "Ballista Tower",
    description: "All your towers shoot a heavy bolt: twice the damage and 3 units more range.",
    at: ["tower"],
    age: "heroic",
    requires: ["guard-tower"],
    cost: { wood: 250, gold: 200 },
    time: 35,
    effect: { towerAttack: 2, towerRange: 3 },
  },
  // ---- Town center ----
  {
    id: "town-watch",
    name: "Town Watch",
    description: "Wider sight for your soldiers and towers, so an attack is seen coming.",
    at: ["town-center"],
    age: "archaic",
    cost: { food: 100 },
    time: 20,
    effect: { towerRange: 2 },
  },
  {
    id: "fortified-town-center",
    name: "Fortified Town Center",
    description: "Your buildings are built stronger: 25% more hit points, present and future.",
    at: ["town-center"],
    age: "classical",
    cost: { wood: 200, gold: 100 },
    time: 30,
    effect: { buildingHitPoints: 1.25 },
  },
  {
    id: "masonry",
    name: "Masonry",
    description: "Dressed stone: another 25% hit points on every building.",
    at: ["town-center"],
    age: "heroic",
    requires: ["fortified-town-center"],
    cost: { wood: 350, gold: 150 },
    time: 40,
    effect: { buildingHitPoints: 1.25 },
  },
  {
    id: "town-lore",
    name: "Town Lore",
    description: "Crowded towns hold more: +10 population without a house.",
    at: ["town-center"],
    age: "heroic",
    cost: { food: 300, wood: 200 },
    time: 35,
    effect: { popCap: 10 },
  },
  // ---- Temple ----
  {
    id: "channeling",
    name: "Channeling",
    description: "Prayer carries further: 40% more favor from your temples.",
    at: ["temple"],
    age: "classical",
    cost: { food: 120, gold: 80 },
    time: 25,
    effect: { favor: 1.4 },
  },
  {
    id: "divine-rites",
    name: "Divine Rites",
    description: "Another 40% favor, and the gods are quicker to listen.",
    at: ["temple"],
    age: "heroic",
    requires: ["channeling"],
    cost: { food: 200, gold: 150 },
    time: 32,
    effect: { favor: 1.4 },
  },
  // ---- Market ----
  {
    id: "trade-lore",
    name: "Trade Lore",
    description: "Sharper bargaining: everything your workers gather goes 10% further.",
    at: ["market"],
    age: "classical",
    cost: { wood: 150, gold: 100 },
    time: 28,
    effect: { gather: 1.1, carryCapacity: 1.2 },
  },
];

const BY_ID = new Map(TECHNOLOGIES.map((tech) => [tech.id, tech]));

export function technology(id: string): Technology {
  const tech = BY_ID.get(id);
  if (!tech) throw new Error(`There is no technology "${id}".`);
  return tech;
}

/** What a building of this id can offer, in the order it is listed. */
export function technologiesFor(buildingId: string): readonly Technology[] {
  const kind = buildingKind(buildingId);
  return TECHNOLOGIES.filter((tech) => tech.at.includes(kind as BuildingKind));
}

/** The neutral effect: nothing changed. */
export function neutralEffect(): Required<TechEffect> {
  return {
    unitAttack: 1,
    unitArmor: 0,
    unitHitPoints: 1,
    unitSpeed: 1,
    gather: 1,
    gatherFood: 1,
    gatherWood: 1,
    gatherGold: 1,
    carryCapacity: 1,
    trainSpeed: 1,
    favor: 1,
    towerAttack: 1,
    towerRange: 0,
    popCap: 0,
    buildingHitPoints: 1,
  };
}

/** Applies one technology's effect on top of what a player already has. */
export function addEffect(total: Required<TechEffect>, effect: TechEffect): Required<TechEffect> {
  return {
    unitAttack: total.unitAttack * (effect.unitAttack ?? 1),
    unitArmor: total.unitArmor + (effect.unitArmor ?? 0),
    unitHitPoints: total.unitHitPoints * (effect.unitHitPoints ?? 1),
    unitSpeed: total.unitSpeed * (effect.unitSpeed ?? 1),
    gather: total.gather * (effect.gather ?? 1),
    gatherFood: total.gatherFood * (effect.gatherFood ?? 1),
    gatherWood: total.gatherWood * (effect.gatherWood ?? 1),
    gatherGold: total.gatherGold * (effect.gatherGold ?? 1),
    carryCapacity: total.carryCapacity * (effect.carryCapacity ?? 1),
    trainSpeed: total.trainSpeed * (effect.trainSpeed ?? 1),
    favor: total.favor * (effect.favor ?? 1),
    towerAttack: total.towerAttack * (effect.towerAttack ?? 1),
    towerRange: total.towerRange + (effect.towerRange ?? 0),
    popCap: total.popCap + (effect.popCap ?? 0),
    buildingHitPoints: total.buildingHitPoints * (effect.buildingHitPoints ?? 1),
  };
}
