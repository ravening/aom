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
    cost: { food: 50, gold: 30 }, trainTime: 14, trainsAt: "atlantean-barracks", minAge: "classical", model: "lancer",
  },
  {
    id: "atlantean-kataskopos", name: "Kataskopos", role: "soldier", unitClass: "cavalry",
    speed: 6.0, radius: 0.65, hitPoints: 140, sight: 9,
    attack: { damage: 10, type: "hack", range: 1.4, rate: 1.4 },
    armor: { hack: 1, pierce: 5, crush: 0 },
    counters: { archer: 2, worker: 1.5 },
    cost: { food: 60, gold: 40 }, trainTime: 17, trainsAt: "atlantean-stable", minAge: "classical", model: "scout",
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
];
