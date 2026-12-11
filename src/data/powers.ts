/**
 * God powers as plain data. Each power is used once per game; some target a
 * unit, some a spot on the ground, some apply everywhere. The kinds are
 * implemented in World.castPower; the visuals in EffectsView.
 */
export type PowerTarget = "unit" | "ground" | "none";

export type PowerKind =
  | "bolt" // one huge lightning strike on a unit
  | "storm" // many strikes or burning rocks over an area
  | "heal" // heal own units in an area
  | "ceasefire" // nobody fights for a while
  | "bronze" // own units take less damage for a while
  | "pestilence" // enemy buildings in an area cannot train or attack
  | "curse" // enemy units in an area turn into goats for a while
  | "earthquake" // buildings and units in an area are shaken apart
  | "plenty" // a burst of resources
  | "teleport" // own units in an area walk to the target spot
  | "summon" // spawn a unit at the target spot
  | "reveal" // reveal the map (or an area) for this player
  | "rain" // a rain cloud: faster gathering for a while
  | "eclipse" // the sky darkens; own myth units grow stronger
  | "locust" // a swarm drains food sources in the area
  | "tornado" // a spinning funnel that moves and tears things apart
  | "transform" // the target unit is transformed into a stronger one
  | "favor" // favor trickles in for a while
  | "drain" // damage over time in an area (plague of serpents)
  | "implode" // a vacuum that crushes everything near its centre
  | "valor" // own soldiers in an area rise as heroes for a while
  | "traitor" // steal control of the target enemy unit
  | "chaos" // enemy units in an area turn neutral and lash out wildly
  | "tartarian" // a gate from Tartarus vomits myth units at the target
  | "hesperides"; // a golden tree that births Dryads

export interface GodPower {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly target: PowerTarget;
  readonly kind: PowerKind;
  /** Damage, healing or radius, depending on kind. */
  readonly amount?: number;
  readonly radius?: number;
  /** Seconds a lasting effect holds. */
  readonly duration?: number;
  /** The unit id for "summon", or the replacement id for "transform". */
  readonly unitId?: string;
}

export const GOD_POWERS: readonly GodPower[] = [
  // ---- Greek major powers ----
  { id: "bolt", name: "Bolt", description: "A lightning strike from the sky onto the target unit.", target: "unit", kind: "bolt", amount: 250 },
  { id: "sentinel", name: "Sentinel", description: "A stone guardian rises at the target spot.", target: "ground", kind: "summon", unitId: "sentinel-statue" },
  { id: "lure", name: "Lure", description: "Lures a sea creature to the target water.", target: "ground", kind: "summon", unitId: "hippocampus" },
  // ---- Greek minor powers ----
  { id: "restoration", name: "Restoration", description: "Heals an area of your units.", target: "ground", kind: "heal", amount: 100, radius: 5 },
  { id: "ceasefire", name: "Ceasefire", description: "No fighting for 30 seconds.", target: "none", kind: "ceasefire", duration: 30 },
  { id: "pestilence", name: "Pestilence", description: "Enemy buildings in the area cannot train or attack for 30 seconds.", target: "ground", kind: "pestilence", radius: 6, duration: 30 },
  { id: "underworld-passage", name: "Underworld Passage", description: "Your units in the area walk to the target spot through the underworld.", target: "ground", kind: "teleport", radius: 6 },
  { id: "bronze", name: "Bronze", description: "Your troops take less damage for 60 seconds.", target: "none", kind: "bronze", duration: 60 },
  { id: "curse", name: "Curse", description: "Enemy units in the area turn into goats for 30 seconds.", target: "ground", kind: "curse", radius: 6, duration: 30 },
  { id: "lightning-storm", name: "Lightning Storm", description: "Many lightning strikes spread across the target area.", target: "ground", kind: "storm", amount: 60, radius: 7 },
  { id: "plenty", name: "Plenty", description: "A vault pours out food, wood and gold.", target: "none", kind: "plenty", amount: 250 },
  { id: "earthquake", name: "Earthquake", description: "The ground cracks; buildings and units in the area are damaged.", target: "ground", kind: "earthquake", amount: 150, radius: 8 },
  // ---- Egyptian major powers ----
  { id: "rain", name: "Rain", description: "A rain cloud over the land: berry bushes and farms grow faster for a while.", target: "ground", kind: "rain", radius: 9, duration: 40 },
  { id: "prosperity", name: "Prosperity", description: "Favor and resources flow in for a while.", target: "none", kind: "favor", amount: 2, duration: 30 },
  { id: "vision", name: "Vision", description: "Reveals the whole map.", target: "none", kind: "reveal" },
  // ---- Egyptian minor powers ----
  { id: "eclipse", name: "Eclipse", description: "The sky darkens over the map; your myth units grow stronger.", target: "none", kind: "eclipse", duration: 45 },
  { id: "shifting-sands", name: "Shifting Sands", description: "Teleports your units in the area to the target spot.", target: "ground", kind: "teleport", radius: 6 },
  { id: "plague-of-serpents", name: "Plague of Serpents", description: "Serpents rise from the ground and bite enemies in the area for a while.", target: "ground", kind: "drain", amount: 12, radius: 7, duration: 12 },
  { id: "locust-swarm", name: "Locust Swarm", description: "A swarm of locusts devours food sources in the target area.", target: "ground", kind: "locust", radius: 8, amount: 200 },
  { id: "citadel", name: "Citadel", description: "Strengthens your Town Center: it gains attack and more hit points.", target: "ground", kind: "transform", unitId: "citadel-tc" },
  { id: "ancestors", name: "Ancestors", description: "Raises mummies from the ground at the target spot.", target: "ground", kind: "summon", unitId: "mummy", amount: 4 },
  { id: "son-of-osiris", name: "Son of Osiris", description: "The Pharaoh is wrapped in light and becomes far stronger.", target: "unit", kind: "transform", unitId: "pharaoh-ascended" },
  { id: "tornado", name: "Tornado", description: "A spinning funnel tears through the target area.", target: "ground", kind: "tornado", amount: 100, radius: 10 },
  { id: "meteor", name: "Meteor", description: "A shower of burning rocks falls on the target area.", target: "ground", kind: "storm", amount: 120, radius: 9 },
  // ---- Norse major powers ----
  { id: "dwarven-mine", name: "Dwarven Mine", description: "Gold trickles in for a while.", target: "none", kind: "favor", amount: 1.5, duration: 40, radius: 0 },
  { id: "great-hunt", name: "Great Hunt", description: "A burst of food from the hunt.", target: "none", kind: "plenty", amount: 400 },
  { id: "spy", name: "Spy", description: "Reveals the map and calls a free myth unit to your Town Center.", target: "none", kind: "reveal" },
  // ---- Norse minor powers ----
  { id: "forest-fire", name: "Forest Fire", description: "Trees in the target area catch fire and spread.", target: "ground", kind: "locust", radius: 8, amount: 120 },
  { id: "undermine", name: "Undermine", description: "The ground under enemy walls and towers collapses.", target: "ground", kind: "earthquake", amount: 300, radius: 6 },
  { id: "healing-spring", name: "Healing Spring", description: "A spring heals your units in the area over time.", target: "ground", kind: "heal", amount: 200, radius: 6 },
  { id: "frost", name: "Frost", description: "A wave of cold freezes enemy units in the area.", target: "ground", kind: "curse", radius: 7, duration: 12 },
  { id: "walking-woods", name: "Walking Woods", description: "Trees pull up their roots and walk with you.", target: "ground", kind: "summon", unitId: "living-tree", amount: 3 },
  { id: "flaming-weapons", name: "Flaming Weapons", description: "Your units' weapons catch fire: more damage for a while.", target: "none", kind: "bronze", duration: 45 },
  { id: "ragnarok", name: "Ragnarok", description: "Your workers are surrounded by light and turn into heroes.", target: "none", kind: "transform", unitId: "berserk-hero" },
  { id: "nidhogg", name: "Nidhogg", description: "A dragon flies in from the edge of the map and attacks.", target: "ground", kind: "summon", unitId: "nidhogg" },
  { id: "fimbulwinter", name: "Fimbulwinter", description: "The sky darkens, snow falls and wolves appear at the enemy town.", target: "ground", kind: "summon", unitId: "fenris-wolf", amount: 5 },
  // ---- Atlantean major powers ----
  { id: "shockwave", name: "Shockwave", description: "A blast of force radiates from the target, hurling units and damaging buildings.", target: "ground", kind: "tornado", amount: 140, radius: 9 },
  { id: "vortex", name: "Vortex", description: "A swirling vortex whisks your units in the area to the target spot.", target: "ground", kind: "teleport", radius: 7 },
  { id: "deconstruct", name: "Deconstruct", description: "Buildings in the target area are torn apart.", target: "ground", kind: "earthquake", amount: 400, radius: 7 },
  // ---- Atlantean powers that were missing (Titans roster, 48 total) ----
  { id: "gaia-forest", name: "Gaia Forest", description: "A forest springs up at the target spot; its trees walk and fight for you.", target: "ground", kind: "summon", unitId: "living-tree", amount: 3 },
  { id: "spider-lair", name: "Spider Lair", description: "Spider eggs hatch at the target spot into a brood of hunters.", target: "ground", kind: "summon", unitId: "spider", amount: 4 },
  { id: "valor", name: "Valor", description: "Your soldiers in the area rise as heroes for a while.", target: "ground", kind: "valor", amount: 60, radius: 7 },
  { id: "carnivora", name: "Carnivora", description: "Giant man-eating plants erupt and devour enemies near the target.", target: "ground", kind: "summon", unitId: "carnivora", amount: 2 },
  { id: "traitor", name: "Traitor", description: "Steal control of the target enemy unit, permanently.", target: "unit", kind: "traitor" },
  { id: "chaos", name: "Chaos", description: "Enemy units in the area turn wild and attack anything near them.", target: "ground", kind: "chaos", radius: 7 },
  { id: "hesperides", name: "Hesperides", description: "A golden tree rises and Dryads spring from it to defend the spot.", target: "ground", kind: "hesperides", radius: 6 },
  { id: "implode", name: "Implode", description: "A huge vacuum crushes the target area, hardest at its centre.", target: "ground", kind: "implode", amount: 350, radius: 9 },
  { id: "tartarian-gate", name: "Tartarian Gate", description: "A gate from Tartarus vomits myth units onto the battlefield.", target: "ground", kind: "tartarian", amount: 4, radius: 6 },
];

const BY_ID = new Map(GOD_POWERS.map((power) => [power.id, power]));

export function godPower(id: string): GodPower {
  const power = BY_ID.get(id);
  if (!power) throw new Error(`There is no god power "${id}".`);
  return power;
}

export function allPowers(): readonly GodPower[] {
  return GOD_POWERS;
}
