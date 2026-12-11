/**
 * Atlantean unit definitions (the fourth culture from the expansion),
 * appended to the shared unit table.
 */
import type { UnitDef } from "./units";

export const ATLANTEAN_UNITS: readonly UnitDef[] = [
  // Economy: the Atlantean worker is the Murmillo-like "Oracle"-style worker here called "Citizen".
  {
    id: "atlantean-citizen", name: "Citizen", role: "worker", unitClass: "worker",
    speed: 4.4, radius: 0.55, hitPoints: 50, sight: 6,
    attack: { damage: 4, type: "hack", range: 1.2, rate: 1.2 },
    armor: { hack: 0, pierce: 0, crush: 0 },
    cost: { food: 50 }, trainTime: 12, trainsAt: "atlantean-town-center", model: "citizen",
  },
  // Infantry
  {
    id: "atlantean-lancer", name: "Lancer", role: "soldier", unitClass: "infantry",
    speed: 4.0, radius: 0.55, hitPoints: 110, sight: 5,
    attack: { damage: 14, type: "pierce", range: 1.5, rate: 1.7 },
    armor: { hack: 2, pierce: 6, crush: 1 },
    counters: { cavalry: 2, worker: 1.5 },
    cost: { food: 50, gold: 30 }, trainTime: 14, trainsAt: "atlantean-barracks", model: "lancer",
  },
  {
    id: "atlantean-kataskopos", name: "Kataskopos", role: "soldier", unitClass: "cavalry",
    speed: 6.0, radius: 0.65, hitPoints: 140, sight: 9,
    attack: { damage: 10, type: "hack", range: 1.4, rate: 1.4 },
    armor: { hack: 1, pierce: 5, crush: 0 },
    counters: { archer: 2, worker: 1.5 },
    cost: { food: 60, gold: 40 }, trainTime: 17, trainsAt: "atlantean-stable", model: "scout",
  },
  {
    id: "atlantean-destroyer", name: "Destroyer", role: "soldier", unitClass: "siege",
    speed: 3.4, radius: 0.9, hitPoints: 300, sight: 8,
    attack: { damage: 30, type: "crush", range: 6, rate: 2.4, ranged: true },
    armor: { hack: 4, pierce: 8, crush: 6 },
    counters: { infantry: 2, archer: 2, worker: 2, building: 2 },
    cost: { food: 150, gold: 120 }, trainTime: 30, trainsAt: "atlantean-siege-workshop", minAge: "heroic", model: "destroyer",
  },
  // Heroes
  {
    id: "atlantean-hero", name: "Atlantean Hero", role: "hero", unitClass: "hero",
    speed: 4.4, radius: 0.6, hitPoints: 300, sight: 8,
    attack: { damage: 20, type: "hack", range: 1.4, rate: 1.4 },
    armor: { hack: 5, pierce: 9, crush: 3 },
    counters: { myth: 2, worker: 1.5 },
    cost: { food: 120, gold: 80, favor: 10 }, trainTime: 24, trainsAt: "atlantean-temple", minAge: "classical", model: "hersir",
  },
  // The New Atlantis cast: Kastor, son of Arkantos.
  {
    id: "atlantean-kastor", name: "Kastor", role: "hero", unitClass: "hero",
    speed: 4.5, radius: 0.6, hitPoints: 500, sight: 9,
    attack: { damage: 27, type: "hack", range: 1.4, rate: 1.3 },
    armor: { hack: 7, pierce: 11, crush: 5 }, counters: { myth: 2.5, worker: 1.5 },
    cost: { food: 240, gold: 120, favor: 10 }, trainTime: 32, trainsAt: "atlantean-temple", minAge: "heroic", model: "hersir",
  },
  // Myth units: the Titans and Atlantean beasts
  {
    id: "promethean", name: "Promethean", role: "myth", unitClass: "myth",
    speed: 4.2, radius: 0.9, hitPoints: 420, sight: 7,
    attack: { damage: 24, type: "crush", range: 1.7, rate: 2.0 },
    armor: { hack: 5, pierce: 9, crush: 5 },
    cost: { food: 170, gold: 110, favor: 14 }, trainTime: 32, trainsAt: "atlantean-mythic-building", minAge: "classical", model: "promethean",
  },
  {
    id: "fire-siphon", name: "Fire Siphon", role: "soldier", unitClass: "siege",
    speed: 4.4, radius: 0.6, hitPoints: 120, sight: 10,
    attack: { damage: 12, type: "pierce", range: 8, rate: 0.8, ranged: true },
    armor: { hack: 0, pierce: 3, crush: 0 },
    counters: { building: 3, ship: 2 },
    cost: { wood: 80, gold: 60 }, trainTime: 16, trainsAt: "atlantean-barracks", minAge: "classical", model: "fireSiphon",
  },
  {
    id: "servant", name: "Servant", role: "myth", unitClass: "myth",
    speed: 4.0, radius: 0.6, hitPoints: 200, sight: 6,
    attack: { damage: 12, type: "hack", range: 1.4, rate: 1.6 },
    armor: { hack: 2, pierce: 5, crush: 2 },
    cost: { food: 90, gold: 50, favor: 6 }, trainTime: 20, trainsAt: "atlantean-mythic-building", minAge: "classical", model: "servant",
  },
  // Leto's brutes and the beasts of the later-age gods.
  {
    id: "automaton", name: "Automaton", role: "myth", unitClass: "myth",
    speed: 4.0, radius: 0.7, hitPoints: 280, sight: 6,
    attack: { damage: 16, type: "crush", range: 1.5, rate: 1.8 },
    armor: { hack: 6, pierce: 8, crush: 6 },
    counters: { building: 2, infantry: 1.5 },
    cost: { food: 120, gold: 90, favor: 10 }, trainTime: 26, trainsAt: "atlantean-mythic-building", minAge: "classical", model: "promethean",
  },
  {
    id: "argus", name: "Argus", role: "myth", unitClass: "myth",
    speed: 4.6, radius: 0.7, hitPoints: 220, sight: 11,
    attack: { damage: 11, type: "hack", range: 8, rate: 1.6, ranged: true },
    armor: { hack: 2, pierce: 5, crush: 2 },
    counters: { archer: 2, infantry: 1.5 },
    cost: { food: 130, gold: 70, favor: 12 }, trainTime: 28, trainsAt: "atlantean-mythic-building", minAge: "classical", model: "wadjet",
  },
  {
    id: "lampedes", name: "Lampedes", role: "myth", unitClass: "myth",
    speed: 4.8, radius: 0.6, hitPoints: 190, sight: 9,
    attack: { damage: 12, type: "pierce", range: 9, rate: 1.8, ranged: true },
    armor: { hack: 2, pierce: 4, crush: 1 },
    counters: { archer: 2, myth: 1.5 },
    cost: { food: 110, gold: 80, favor: 12 }, trainTime: 26, trainsAt: "atlantean-mythic-building", minAge: "classical", model: "valkyrie",
  },
  {
    id: "behemoth", name: "Behemoth", role: "myth", unitClass: "myth",
    speed: 3.2, radius: 1.1, hitPoints: 520, sight: 7,
    attack: { damage: 34, type: "crush", range: 2.0, rate: 2.2 },
    armor: { hack: 6, pierce: 10, crush: 8 },
    counters: { building: 4, infantry: 1.5 },
    cost: { food: 200, gold: 140, favor: 18 }, trainTime: 36, trainsAt: "atlantean-mythic-building", minAge: "heroic", model: "elephant",
  },
  {
    id: "spider", name: "Spider", role: "myth", unitClass: "myth",
    speed: 5.2, radius: 0.45, hitPoints: 70, sight: 7,
    attack: { damage: 9, type: "pierce", range: 1.2, rate: 1.1 },
    armor: { hack: 0, pierce: 1, crush: 0 },
    counters: { infantry: 1.5, worker: 1.5 },
    cost: { food: 60, gold: 30, favor: 5 }, trainTime: 14, trainsAt: "atlantean-mythic-building", minAge: "classical", model: "scarab",
  },
  {
    id: "carnivora", name: "Carnivora", role: "myth", unitClass: "myth",
    speed: 2.8, radius: 0.8, hitPoints: 340, sight: 7,
    attack: { damage: 20, type: "hack", range: 1.8, rate: 1.9 },
    armor: { hack: 3, pierce: 4, crush: 3 },
    counters: { infantry: 2, cavalry: 1.5 },
    cost: { food: 150, gold: 60, favor: 14 }, trainTime: 28, trainsAt: "atlantean-mythic-building", minAge: "classical", model: "livingTree",
  },
  {
    id: "dryad", name: "Dryad", role: "myth", unitClass: "myth",
    speed: 4.6, radius: 0.55, hitPoints: 170, sight: 9,
    attack: { damage: 10, type: "pierce", range: 8, rate: 1.7, ranged: true },
    armor: { hack: 1, pierce: 4, crush: 1 },
    counters: { archer: 2, myth: 1.5 },
    cost: { food: 100, gold: 70, favor: 10 }, trainTime: 24, trainsAt: "atlantean-mythic-building", minAge: "heroic", model: "valkyrie",
  },
  {
    id: "hesperides-tree", name: "Hesperides Tree", role: "myth", unitClass: "myth",
    speed: 1.2, radius: 1.0, hitPoints: 450, sight: 8,
    attack: { damage: 8, type: "crush", range: 1.8, rate: 2.2 },
    armor: { hack: 4, pierce: 6, crush: 6 },
    model: "livingTree",
  },
  {
    id: "titan", name: "Titan", role: "myth", unitClass: "myth",
    speed: 2.6, radius: 1.6, hitPoints: 1600, sight: 8,
    attack: { damage: 60, type: "crush", range: 2.4, rate: 2.6 },
    armor: { hack: 8, pierce: 14, crush: 10 },
    counters: { building: 6, infantry: 2, archer: 2, cavalry: 2, worker: 3 },
    cost: { food: 1000, gold: 1000, favor: 100 }, trainTime: 120, trainsAt: "atlantean-titan-gate", minAge: "mythic", model: "titan",
  },
  // Ships
  {
    id: "atlantean-fishing-ship", name: "Fishing Ship", role: "ship", unitClass: "ship",
    speed: 4.6, radius: 0.7, hitPoints: 90, sight: 7,
    cost: { wood: 50 }, trainTime: 12, trainsAt: "atlantean-dock", model: "fishingShip",
  },
  {
    id: "atlantean-transport", name: "Transport Ship", role: "ship", unitClass: "ship",
    speed: 4.2, radius: 0.8, hitPoints: 150, sight: 7, transportCapacity: 6,
    cost: { wood: 75 }, trainTime: 16, trainsAt: "atlantean-dock", model: "transport",
  },
  {
    id: "atlantean-galley", name: "Galley", role: "ship", unitClass: "ship",
    speed: 4.4, radius: 0.75, hitPoints: 200, sight: 9,
    attack: { damage: 9, type: "pierce", range: 8, rate: 1.8, ranged: true },
    armor: { hack: 0, pierce: 2, crush: 4 },
    counters: { ship: 1.5 },
    cost: { wood: 90, gold: 40 }, trainTime: 20, trainsAt: "atlantean-dock", minAge: "classical", model: "trireme",
  },
  {
    id: "atlantean-fire-ship", name: "Fire Ship", role: "ship", unitClass: "ship",
    speed: 5.0, radius: 0.8, hitPoints: 240, sight: 8,
    attack: { damage: 20, type: "crush", range: 2.0, rate: 1.6 },
    armor: { hack: 2, pierce: 4, crush: 6 },
    counters: { ship: 2 },
    cost: { wood: 110, gold: 50 }, trainTime: 24, trainsAt: "atlantean-dock", minAge: "classical", model: "pentekonter",
  },
  {
    id: "atlantean-siege-barge", name: "Siege Barge", role: "ship", unitClass: "ship",
    speed: 3.6, radius: 0.95, hitPoints: 380, sight: 8,
    attack: { damage: 30, type: "crush", range: 7, rate: 2.6, ranged: true },
    armor: { hack: 3, pierce: 6, crush: 8 },
    counters: { building: 4, ship: 1.5 },
    cost: { wood: 200, gold: 120 }, trainTime: 36, trainsAt: "atlantean-dock", minAge: "heroic", model: "juggernaut",
  },
  // The Oracle's scouting earns favour; Murmillo and Soldier are the
  // Citizen's trained-up fighting forms in the Classical and Heroic ages.
  {
    id: "atlantean-oracle", name: "Oracle", role: "scout", unitClass: "scout",
    speed: 5.0, radius: 0.55, hitPoints: 120, sight: 13,
    attack: { damage: 6, type: "hack", range: 1.2, rate: 1.5 },
    armor: { hack: 0, pierce: 2, crush: 0 },
    cost: { food: 60, favor: 5 }, trainTime: 18, trainsAt: "atlantean-town-center", minAge: "classical", model: "scout",
  },
  {
    id: "atlantean-murmillo", name: "Murmillo", role: "soldier", unitClass: "infantry",
    speed: 4.1, radius: 0.55, hitPoints: 160, sight: 5,
    attack: { damage: 16, type: "hack", range: 1.4, rate: 1.7 },
    armor: { hack: 5, pierce: 3, crush: 1 },
    counters: { infantry: 1.5, cavalry: 1.2 },
    cost: { food: 60, gold: 40 }, trainTime: 15, trainsAt: "atlantean-barracks", minAge: "classical", model: "lancer",
  },
  {
    id: "atlantean-soldier", name: "Soldier", role: "soldier", unitClass: "infantry",
    speed: 4.2, radius: 0.55, hitPoints: 230, sight: 5,
    attack: { damage: 20, type: "pierce", range: 1.5, rate: 1.8 },
    armor: { hack: 6, pierce: 4, crush: 1 },
    counters: { infantry: 1.5, cavalry: 1.5 },
    cost: { food: 80, gold: 60 }, trainTime: 20, trainsAt: "atlantean-barracks", minAge: "heroic", model: "lancer",
  },
];
