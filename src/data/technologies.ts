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
import { MINOR_GODS } from "./gods";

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
  | "tower"
  | "dock"
  | "armory"
  | "palace";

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
  // ---- Per-class lines (multipliers unless noted) ----
  readonly infantryAttack?: number;
  readonly archerAttack?: number;
  readonly cavalryAttack?: number;
  readonly heroAttack?: number;
  readonly mythAttack?: number;
  readonly siegeAttack?: number;
  readonly shipAttack?: number;
  /** Flat armour added for one class of the owner's units. */
  readonly infantryArmor?: number;
  readonly archerArmor?: number;
  readonly cavalryArmor?: number;
  readonly heroArmor?: number;
  readonly mythArmor?: number;
  readonly siegeArmor?: number;
  readonly shipArmor?: number;
  readonly infantryHitPoints?: number;
  readonly archerHitPoints?: number;
  readonly cavalryHitPoints?: number;
  readonly heroHitPoints?: number;
  readonly mythHitPoints?: number;
  readonly siegeHitPoints?: number;
  readonly shipHitPoints?: number;
  readonly infantrySpeed?: number;
  readonly cavalrySpeed?: number;
  readonly heroSpeed?: number;
  readonly mythSpeed?: number;
  readonly shipSpeed?: number;
  /** Multiplier on the cost of units this owner trains. */
  readonly unitCost?: number;
  /** Extra sight range for the owner's units. */
  readonly sightBonus?: number;
  /** Myth units mend this many hit points per second. */
  readonly mythRegenPerSecond?: number;
  /** Multiplier on caravan trade-route income. */
  readonly caravanIncome?: number;
  /** Multiplier on damage this owner's units deal to buildings. */
  readonly versusBuilding?: number;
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
  /** Only players of this culture can research it. */
  readonly culture?: string;
  /** Only worshippers of this minor god can research it. */
  readonly minorGod?: string;
}

/** The hand-written core lines every culture shares. */
const BASE_TECHNOLOGIES: readonly Technology[] = [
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
    at: ["barracks", "mythic-building", "armory"],
    age: "classical",
    cost: { food: 120, gold: 60 },
    time: 25,
    effect: { unitAttack: 1.1 },
  },
  {
    id: "bronze-weapons",
    name: "Bronze Weapons",
    description: "Another 15% damage on top of copper.",
    at: ["barracks", "mythic-building", "armory"],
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
    at: ["barracks", "mythic-building", "armory"],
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
    at: ["barracks", "mythic-building", "armory"],
    age: "classical",
    cost: { food: 120, gold: 60 },
    time: 25,
    effect: { unitArmor: 1 },
  },
  {
    id: "bronze-armor",
    name: "Bronze Armor",
    description: "Another 2 damage off every blow that lands on your units.",
    at: ["barracks", "mythic-building", "armory"],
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
    at: ["barracks", "mythic-building", "armory"],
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
    effect: { towerRange: 2, sightBonus: 1 },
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
    at: ["temple", "palace"],
    age: "classical",
    cost: { food: 120, gold: 80 },
    time: 25,
    effect: { favor: 1.4 },
  },
  {
    id: "divine-rites",
    name: "Divine Rites",
    description: "Another 40% favor, and the gods are quicker to listen.",
    at: ["temple", "palace"],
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
    effect: { gather: 1.1, carryCapacity: 1.2, caravanIncome: 1.25 },
  },
];

// ---- Extensions to the core lines (mythic tiers and second steps) ----
const EXTRA_TECHNOLOGIES: readonly Technology[] = [
  {
    id: "crop-rotation",
    name: "Crop Rotation",
    description: "Fields rest in turn and yield another 15% food.",
    at: ["storehouse", "granary"],
    age: "mythic",
    requires: ["irrigation"],
    cost: { wood: 300, gold: 150 },
    time: 35,
    effect: { gatherFood: 1.15 },
  },
  {
    id: "steam-saw",
    name: "Steam Saw",
    description: "A steam-driven sawmill: another 15% wood.",
    at: ["storehouse", "lumber-camp"],
    age: "mythic",
    requires: ["bow-saw"],
    cost: { food: 200, wood: 250 },
    time: 35,
    effect: { gatherWood: 1.15 },
  },
  {
    id: "deep-shafts",
    name: "Deep Shafts",
    description: "Proper shafts and pumps: another 15% gold.",
    at: ["storehouse", "mining-camp"],
    age: "mythic",
    requires: ["shaft-mining"],
    cost: { food: 200, wood: 250 },
    time: 35,
    effect: { gatherGold: 1.15 },
  },
  {
    id: "handcart",
    name: "Handcart",
    description: "Workers haul 30% more per trip.",
    at: ["storehouse", "granary", "market"],
    age: "heroic",
    requires: ["wheelbarrow"],
    cost: { wood: 200 },
    time: 28,
    effect: { carryCapacity: 1.3 },
  },
  {
    id: "ox-cart-trains",
    name: "Ox-Cart Trains",
    description: "Whole trains of carts: another 20% carrying capacity.",
    at: ["storehouse", "granary", "market"],
    age: "mythic",
    requires: ["handcart"],
    cost: { wood: 350, gold: 100 },
    time: 35,
    effect: { carryCapacity: 1.2 },
  },
  {
    id: "divine-mandate",
    name: "Divine Mandate",
    description: "The priests proclaim your cause holy: another 40% favor.",
    at: ["temple", "palace"],
    age: "mythic",
    requires: ["divine-rites"],
    cost: { food: 300, gold: 250, favor: 20 },
    time: 40,
    effect: { favor: 1.4 },
  },
  {
    id: "guild-charters",
    name: "Guild Charters",
    description: "Chartered guilds escort merchants: caravan income up 25%, gathering up 10%.",
    at: ["market"],
    age: "heroic",
    requires: ["trade-lore"],
    cost: { wood: 250, gold: 200 },
    time: 35,
    effect: { caravanIncome: 1.25, gather: 1.1 },
  },
  {
    id: "caravan-logistics",
    name: "Caravan Logistics",
    description: "Depots, relays and armed escorts: caravan income up another 30%.",
    at: ["market"],
    age: "mythic",
    requires: ["guild-charters"],
    cost: { wood: 350, gold: 300 },
    time: 40,
    effect: { caravanIncome: 1.3 },
  },
  {
    id: "town-patrol",
    name: "Town Patrol",
    description: "Scouts range beyond the walls: +2 sight and 5% faster units.",
    at: ["town-center"],
    age: "classical",
    requires: ["town-watch"],
    cost: { food: 150 },
    time: 25,
    effect: { sightBonus: 2, unitSpeed: 1.05 },
  },
  {
    id: "citadel-orders",
    name: "Citadel Orders",
    description: "A standing garrison: +10 population and 20% stronger buildings.",
    at: ["town-center"],
    age: "mythic",
    requires: ["masonry"],
    cost: { wood: 400, gold: 300 },
    time: 45,
    effect: { popCap: 10, buildingHitPoints: 1.2 },
  },
  {
    id: "drill-grounds",
    name: "Drill Grounds",
    description: "Square drill makes every crew quicker: 15% faster training.",
    at: ["barracks", "stable", "siege-workshop"],
    age: "heroic",
    requires: ["conscription"],
    cost: { food: 250, gold: 100 },
    time: 35,
    effect: { trainSpeed: 1.15 },
  },
  {
    id: "war-academy",
    name: "War Academy",
    description: "Veteran instructors: another 15% training speed.",
    at: ["barracks", "stable", "siege-workshop"],
    age: "mythic",
    requires: ["drill-grounds"],
    cost: { food: 400, gold: 250 },
    time: 45,
    effect: { trainSpeed: 1.15 },
  },
];

// ---- Per-class lines: weapons, armour, vitality and speed for each arm ----
const CLASS_TECH_LINES = [
  { key: "infantry", label: "Infantry", at: ["barracks"], speed: true },
  { key: "archer", label: "Archers", at: ["barracks", "stable"], speed: false },
  { key: "cavalry", label: "Cavalry", at: ["stable", "barracks"], speed: true },
  { key: "hero", label: "Heroes", at: ["temple"], speed: true },
  { key: "myth", label: "Myth Units", at: ["mythic-building", "temple"], speed: true },
  { key: "siege", label: "Siege Engines", at: ["siege-workshop", "barracks"], speed: false },
  { key: "ship", label: "Warships", at: ["dock"], speed: true },
] as const;

const MATERIAL_TIERS = [
  { material: "Copper", idPart: "copper", age: "classical" as Age, attack: 1.1, armor: 1, hp: 1.15, speed: 1.08, food: 110, gold: 60, time: 25 },
  { material: "Bronze", idPart: "bronze", age: "heroic" as Age, attack: 1.15, armor: 2, hp: 1.2, speed: 1.08, food: 190, gold: 120, time: 32 },
  { material: "Iron", idPart: "iron", age: "mythic" as Age, attack: 1.2, armor: 3, hp: 1.25, speed: 1.1, food: 300, gold: 240, time: 42 },
];

const GENERATED_TECHNOLOGIES: Technology[] = [];
for (const line of CLASS_TECH_LINES) {
  MATERIAL_TIERS.forEach((tier, index) => {
    const previous = index > 0 ? `${line.key}-${MATERIAL_TIERS[index - 1]!.idPart}-weapons` : undefined;
    GENERATED_TECHNOLOGIES.push({
      id: `${line.key}-${tier.idPart}-weapons`,
      name: `${tier.material} ${line.label} Weapons`,
      description: `${line.label} deal ${Math.round((tier.attack - 1) * 100)}% more damage.`,
      at: line.at as readonly BuildingKind[],
      age: tier.age,
      requires: previous ? [previous] : undefined,
      cost: { food: tier.food, gold: tier.gold },
      time: tier.time,
      effect: { [`${line.key}Attack`]: tier.attack } as TechEffect,
    });
    const previousArmor = index > 0 ? `${line.key}-${MATERIAL_TIERS[index - 1]!.idPart}-armor` : undefined;
    GENERATED_TECHNOLOGIES.push({
      id: `${line.key}-${tier.idPart}-armor`,
      name: `${tier.material} ${line.label} Armour`,
      description: `${line.label} shrug off ${tier.armor} more damage from every blow.`,
      at: line.at as readonly BuildingKind[],
      age: tier.age,
      requires: previousArmor ? [previousArmor] : undefined,
      cost: { food: tier.food, gold: tier.gold },
      time: tier.time,
      effect: { [`${line.key}Armor`]: tier.armor } as TechEffect,
    });
  });
  // Vitality: two steps of hit points for freshly trained units of this class.
  GENERATED_TECHNOLOGIES.push({
    id: `${line.key}-hardening`,
    name: `Hardened ${line.label}`,
    description: `New ${line.label.toLowerCase()} arrive with 15% more hit points.`,
    at: line.at as readonly BuildingKind[],
    age: "heroic",
    requires: [`${line.key}-copper-weapons`],
    cost: { food: 220, gold: 140 },
    time: 35,
    effect: { [`${line.key}HitPoints`]: 1.15 } as TechEffect,
  });
  GENERATED_TECHNOLOGIES.push({
    id: `${line.key}-veterancy`,
    name: `${line.label} Veterancy`,
    description: `Seasoned ${line.label.toLowerCase()} arrive with another 20% hit points.`,
    at: line.at as readonly BuildingKind[],
    age: "mythic",
    requires: [`${line.key}-hardening`],
    cost: { food: 350, gold: 250 },
    time: 45,
    effect: { [`${line.key}HitPoints`]: 1.2 } as TechEffect,
  });
  if (line.speed) {
    GENERATED_TECHNOLOGIES.push({
      id: `${line.key}-swiftness`,
      name: `${line.label} Swiftness`,
      description: `${line.label} move 8% faster.`,
      at: line.at as readonly BuildingKind[],
      age: "classical",
      requires: [`${line.key}-copper-weapons`],
      cost: { food: 150, gold: 80 },
      time: 28,
      effect: { [`${line.key}Speed`]: 1.08 } as TechEffect,
    });
    GENERATED_TECHNOLOGIES.push({
      id: `${line.key}-forced-march`,
      name: `${line.label} Forced March`,
      description: `${line.label} move another 8% faster.`,
      at: line.at as readonly BuildingKind[],
      age: "heroic",
      requires: [`${line.key}-swiftness`],
      cost: { food: 250, gold: 150 },
      time: 35,
      effect: { [`${line.key}Speed`]: 1.08 } as TechEffect,
    });
  }
}

// Siege and naval specialists that live off tearing buildings down.
GENERATED_TECHNOLOGIES.push(
  {
    id: "siege-breakers",
    name: "Siege Breakers",
    description: "Siege engines hit buildings 20% harder.",
    at: ["siege-workshop"],
    age: "heroic",
    requires: ["siege-bronze-weapons"],
    cost: { wood: 250, gold: 200 },
    time: 38,
    effect: { versusBuilding: 1.2 },
  },
  {
    id: "siege-masters",
    name: "Siege Masters",
    description: "Master engineers: siege damage to buildings up another 20%.",
    at: ["siege-workshop"],
    age: "mythic",
    requires: ["siege-breakers"],
    cost: { wood: 400, gold: 300 },
    time: 45,
    effect: { versusBuilding: 1.2 },
  },
  {
    id: "fire-ship-tactics",
    name: "Fire Ship Tactics",
    description: "Warships burn coastal buildings 25% faster.",
    at: ["dock"],
    age: "heroic",
    requires: ["ship-bronze-weapons"],
    cost: { wood: 250, gold: 200 },
    time: 38,
    effect: { versusBuilding: 1.25 },
  },
  {
    id: "wall-breaker-drill",
    name: "Wall-Breaker Drill",
    description: "Infantry trained to pull walls down: 25% more damage to buildings.",
    at: ["barracks"],
    age: "heroic",
    requires: ["infantry-bronze-weapons"],
    cost: { food: 220, gold: 150 },
    time: 35,
    effect: { versusBuilding: 1.25 },
  },
  {
    id: "mythic-regeneration",
    name: "Mythic Regeneration",
    description: "Your myth units mend 0.5 hit points a second.",
    at: ["mythic-building"],
    age: "heroic",
    requires: ["myth-copper-weapons"],
    cost: { favor: 40, gold: 150 },
    time: 35,
    effect: { mythRegenPerSecond: 0.5 },
  },
  {
    id: "undying-might",
    name: "Undying Might",
    description: "Your myth units mend another 1 hit point a second.",
    at: ["mythic-building"],
    age: "mythic",
    requires: ["mythic-regeneration"],
    cost: { favor: 70, gold: 250 },
    time: 45,
    effect: { mythRegenPerSecond: 1 },
  },
  {
    id: "discounted-tributes",
    name: "Discounted Tributes",
    description: "Generous offerings sweeten every bargain: units cost 10% less.",
    at: ["market", "temple"],
    age: "mythic",
    cost: { food: 300, gold: 300, favor: 30 },
    time: 40,
    effect: { unitCost: 0.9 },
  },
);

// ---- Minor-god technologies: two blessings for every god in the pantheon ----
const GOD_TECH_CYCLES: readonly { first: TechEffect; second: TechEffect; firstText: string; secondText: string }[] = [
  { first: { mythAttack: 1.15 }, second: { mythAttack: 1.15, mythArmor: 1 }, firstText: "your myth units strike 15% harder", secondText: "another 15% myth damage and thicker hides" },
  { first: { favor: 1.2 }, second: { favor: 1.2, sightBonus: 1 }, firstText: "your town gains 20% more favor", secondText: "another 20% favor and sharper eyes" },
  { first: { mythArmor: 1, mythHitPoints: 1.1 }, second: { mythArmor: 2, mythHitPoints: 1.1 }, firstText: "your myth units gain armour and hit points", secondText: "another 2 armour and 10% hit points for myth units" },
  { first: { gather: 1.12 }, second: { gather: 1.12, carryCapacity: 1.15 }, firstText: "your workers gather 12% more", secondText: "another 12% gathering and bigger loads" },
  { first: { heroAttack: 1.15 }, second: { heroAttack: 1.15, heroArmor: 2 }, firstText: "your heroes strike 15% harder", secondText: "another 15% hero damage and 2 hero armour" },
  { first: { trainSpeed: 1.12 }, second: { trainSpeed: 1.12, unitCost: 0.95 }, firstText: "your town trains 12% faster", secondText: "another 12% training speed and 5% cheaper units" },
];
const GOD_TECH_AGES: Age[] = ["archaic", "classical", "heroic", "mythic"];
MINOR_GODS.forEach((god, index) => {
  const cycle = GOD_TECH_CYCLES[index % GOD_TECH_CYCLES.length]!;
  const ageIndex = GOD_TECH_AGES.indexOf(god.age);
  const firstId = `${god.id}-rites`;
  GENERATED_TECHNOLOGIES.push({
    id: firstId,
    name: `Rites of ${god.name}`,
    description: `${god.name} smiles on your faithful: ${cycle.firstText}.`,
    at: ["temple", "mythic-building"],
    age: god.age,
    cost: { food: 120 + ageIndex * 60, favor: 15 + ageIndex * 10 },
    time: 30 + ageIndex * 5,
    effect: cycle.first,
    culture: god.culture,
    minorGod: god.id,
  });
  GENERATED_TECHNOLOGIES.push({
    id: `${god.id}-wrath`,
    name: `${god.name}'s Wrath`,
    description: `Deeper mysteries of ${god.name}: ${cycle.secondText}.`,
    at: ["temple", "mythic-building"],
    age: GOD_TECH_AGES[Math.min(3, ageIndex + 1)]!,
    requires: [firstId],
    cost: { gold: 150 + ageIndex * 70, favor: 25 + ageIndex * 15 },
    time: 38 + ageIndex * 5,
    effect: cycle.second,
    culture: god.culture,
    minorGod: god.id,
  });
});

/** Every technology in the game (core lines, extensions, class lines, god blessings). */
export const TECHNOLOGIES: readonly Technology[] = [...BASE_TECHNOLOGIES, ...EXTRA_TECHNOLOGIES, ...GENERATED_TECHNOLOGIES];

const BY_ID = new Map(TECHNOLOGIES.map((tech) => [tech.id, tech]));

export function technology(id: string): Technology {
  const tech = BY_ID.get(id);
  if (!tech) throw new Error(`There is no technology "${id}".`);
  return tech;
}

/** What a building of this id can offer, in the order it is listed. */
export function technologiesFor(buildingId: string): readonly Technology[] {
  const kind = buildingKind(buildingId);
  const dash = buildingId.indexOf("-");
  const ownerCulture = dash < 0 ? "" : buildingId.slice(0, dash);
  return TECHNOLOGIES.filter(
    (tech) => tech.at.includes(kind as BuildingKind) && (tech.culture === undefined || tech.culture === ownerCulture),
  );
}

const MULTIPLIER_KEYS = [
  "unitAttack",
  "unitHitPoints",
  "unitSpeed",
  "gather",
  "gatherFood",
  "gatherWood",
  "gatherGold",
  "carryCapacity",
  "trainSpeed",
  "favor",
  "towerAttack",
  "buildingHitPoints",
  "infantryAttack",
  "archerAttack",
  "cavalryAttack",
  "heroAttack",
  "mythAttack",
  "siegeAttack",
  "shipAttack",
  "infantryHitPoints",
  "archerHitPoints",
  "cavalryHitPoints",
  "heroHitPoints",
  "mythHitPoints",
  "siegeHitPoints",
  "shipHitPoints",
  "infantrySpeed",
  "cavalrySpeed",
  "heroSpeed",
  "mythSpeed",
  "shipSpeed",
  "unitCost",
  "caravanIncome",
  "versusBuilding",
] as const satisfies readonly (keyof TechEffect)[];

const ADDITIVE_KEYS = [
  "unitArmor",
  "towerRange",
  "popCap",
  "infantryArmor",
  "archerArmor",
  "cavalryArmor",
  "heroArmor",
  "mythArmor",
  "siegeArmor",
  "shipArmor",
  "sightBonus",
  "mythRegenPerSecond",
] as const satisfies readonly (keyof TechEffect)[];

/** The neutral effect: nothing changed. */
export function neutralEffect(): Required<TechEffect> {
  const neutral: Record<string, number> = {};
  for (const key of MULTIPLIER_KEYS) neutral[key] = 1;
  for (const key of ADDITIVE_KEYS) neutral[key] = 0;
  return neutral as Required<TechEffect>;
}

/** Applies one technology's effect on top of what a player already has. */
export function addEffect(total: Required<TechEffect>, effect: TechEffect): Required<TechEffect> {
  const result: Record<string, number> = { ...(total as Record<string, number>) };
  for (const key of MULTIPLIER_KEYS) result[key] = (result[key] ?? 1) * (effect[key] ?? 1);
  for (const key of ADDITIVE_KEYS) result[key] = (result[key] ?? 0) + (effect[key] ?? 0);
  return result as Required<TechEffect>;
}
