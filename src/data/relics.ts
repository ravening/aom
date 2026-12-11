/**
 * Relics: treasures a hero can carry for a battlefield blessing. Each relic
 * grants one clear mechanical effect — some to the carrier alone, some to
 * their whole town while the relic is carried. When the carrier falls, the
 * relic drops where they fell and another hero (even an enemy's) may take it.
 */

export interface RelicEffect {
  /** Multiplier on the carrier's damage. */
  readonly attackMultiplier?: number;
  /** Extra flat armour on every damage type for the carrier. */
  readonly armorBonus?: number;
  /** Multiplier on the carrier's walking speed. */
  readonly speedMultiplier?: number;
  /** Bonus sight range for the carrier. */
  readonly sightBonus?: number;
  /** Hit points restored the moment the relic is picked up. */
  readonly healOnPickup?: number;
  /** Hit points regenerated per second by the carrier. */
  readonly regenerationPerSecond?: number;
  /** Multiplier on the owner's damage against myth units (carrier). */
  readonly mythAttackMultiplier?: number;
  /** Multiplier on all favor the owner's town gains while carried. */
  readonly favorMultiplier?: number;
  /** Multiplier on all gathering while carried. */
  readonly gatherMultiplier?: number;
  /** Multiplier on training speed while carried. */
  readonly trainSpeedMultiplier?: number;
}

export interface RelicDef {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly effect: RelicEffect;
}

export const RELICS: readonly RelicDef[] = [
  { id: "aegis-shield", name: "Aegis Shield", description: "The carrier shrugs off 3 more damage from every blow.", effect: { armorBonus: 3, healOnPickup: 40 } },
  { id: "winged-sandals", name: "Winged Sandals", description: "The carrier moves 15% faster and sees 1 unit further.", effect: { speedMultiplier: 1.15, sightBonus: 1, healOnPickup: 20 } },
  { id: "spear-of-peleus", name: "Spear of Peleus", description: "The carrier strikes 20% harder.", effect: { attackMultiplier: 1.2, healOnPickup: 30 } },
  { id: "golden-fleece", name: "Golden Fleece", description: "Your town gains 30% more favor while this relic is carried.", effect: { favorMultiplier: 1.3, healOnPickup: 20 } },
  { id: "cornucopia", name: "Cornucopia", description: "Your workers gather 20% more while this relic is carried.", effect: { gatherMultiplier: 1.2, healOnPickup: 20 } },
  { id: "lion-pelt", name: "Lion Pelt", description: "A great healing on pickup, and the carrier mends 0.8 hp a second.", effect: { healOnPickup: 90, regenerationPerSecond: 0.8 } },
  { id: "oracle-eye", name: "Oracle Eye", description: "The carrier sees 3 units further in every direction.", effect: { sightBonus: 3, healOnPickup: 20 } },
  { id: "war-horn", name: "War Horn", description: "The carrier hits 12% harder and moves 10% faster.", effect: { attackMultiplier: 1.12, speedMultiplier: 1.1, healOnPickup: 30 } },
  { id: "stone-heart", name: "Stone Heart", description: "The carrier takes 2 less damage and mends 0.5 hp a second.", effect: { armorBonus: 2, regenerationPerSecond: 0.5, healOnPickup: 30 } },
  { id: "herald-trumpet", name: "Herald Trumpet", description: "Your town trains 15% faster while this relic is carried.", effect: { trainSpeedMultiplier: 1.15, healOnPickup: 20 } },
  { id: "titan-blood", name: "Titan Blood", description: "The carrier tears into myth units for 35% more damage.", effect: { mythAttackMultiplier: 1.35, healOnPickup: 40 } },
  { id: "moon-brooch", name: "Moon Brooch", description: "The carrier is hardier (+2 armour) and sees 2 units further.", effect: { armorBonus: 2, sightBonus: 2, healOnPickup: 30 } },
];

const BY_ID = new Map(RELICS.map((relic) => [relic.id, relic]));

export function relicDef(id: string): RelicDef | null {
  return BY_ID.get(id) ?? null;
}

/** The relic carried by a prop at a given index among relic props (fallback identity). */
export function relicDefAt(index: number): RelicDef {
  const safe = ((index % RELICS.length) + RELICS.length) % RELICS.length;
  return RELICS[safe]!;
}
