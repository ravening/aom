/**
 * Aztec building definitions.
 */
import type { BuildingDef } from "./buildings";

export const AZTEC_BUILDINGS: readonly BuildingDef[] = [
  {
    id: "aztec-town-center", name: "Town Center", cost: { wood: 300, gold: 200 }, buildTime: 45, hitPoints: 4100, radius: 3.4,
    roles: ["dropOff", "production", "population", "settlement"], popProvided: 15,
    accepts: ["food", "wood", "gold"], trains: ["aztec-worker"], garrisonCapacity: 8,
    armor: { hack: 0, pierce: 0, crush: 13 }, model: "aztecTownCenter",
  },
  {
    id: "aztec-house", name: "House", cost: { wood: 25 }, buildTime: 10, hitPoints: 250, radius: 1.3,
    roles: ["population"], popProvided: 10, armor: { hack: 0, pierce: 0, crush: 8 }, model: "aztecHouse",
  },
  {
    id: "aztec-granary", name: "Granary", cost: { wood: 50 }, buildTime: 12, hitPoints: 500, radius: 1.5,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "aztecGranary",
  },
  {
    id: "aztec-storehouse", name: "Storehouse", cost: { wood: 50 }, buildTime: 12, hitPoints: 600, radius: 1.5,
    roles: ["dropOff"], accepts: ["wood", "gold"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "aztecStorehouse",
  },
  {
    id: "aztec-farm", name: "Farm", cost: { wood: 60 }, buildTime: 10, hitPoints: 250, radius: 1.8,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 10 }, model: "aztecFarm",
  },
  {
    id: "aztec-market", name: "Market", cost: { wood: 150 }, buildTime: 18, hitPoints: 800, radius: 2.0,
    roles: ["dropOff", "technology"], accepts: ["food", "wood", "gold"],
    armor: { hack: 0, pierce: 0, crush: 9 }, model: "aztecMarket",
  },
  {
    id: "aztec-barracks", name: "Barracks", cost: { wood: 100 }, buildTime: 16, hitPoints: 1200, radius: 2.0,
    roles: ["production", "military"], trains: ["aztec-spearman", "aztec-archer", "aztec-slinger"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "aztecBarracks",
  },
  {
    id: "aztec-stable", name: "Stable", cost: { wood: 140 }, buildTime: 18, hitPoints: 1000, radius: 2.2,
    roles: ["production", "military"], trains: ["aztec-jaguar-warrior", "aztec-eagle-warrior"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "aztecStable",
  },
  {
    id: "aztec-siege-workshop", name: "Siege Workshop", cost: { wood: 200, gold: 60 }, buildTime: 22, hitPoints: 1400, radius: 2.2,
    roles: ["production", "military"], trains: ["aztec-catapult"],
    armor: { hack: 0, pierce: 0, crush: 11 }, model: "aztecSiegeWorkshop",
  },
  {
    id: "aztec-temple", name: "Sacrificial Temple", cost: { wood: 150 }, buildTime: 18, hitPoints: 800, radius: 1.8,
    roles: ["military", "technology"], trains: ["aztec-hero", "aztec-itzli"],
    armor: { hack: 0, pierce: 0, crush: 8 }, model: "aztecTemple",
  },
  {
    id: "aztec-mythic-building", name: "Obsidian Foundry", cost: { wood: 250, gold: 130 }, buildTime: 26, hitPoints: 2400, radius: 2.4,
    roles: ["production", "military"],
    trains: ["cipactli", "moon-warrior", "ahuitzotl", "nahual", "xolotl", "tzitzimitl", "mictlan-warrior", "xiuhcoatl", "coatlicue"],
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "aztecMythic",
  },
  {
    id: "aztec-wall", name: "Wall", cost: { wood: 5 }, buildTime: 4, hitPoints: 420, radius: 0.7,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 15 }, model: "aztecWall",
  },
  {
    id: "aztec-gate", name: "Gate", cost: { wood: 15 }, buildTime: 6, hitPoints: 360, radius: 1.1,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 15 }, gate: true, model: "aztecGate",
  },
  {
    id: "aztec-tower", name: "Tower", cost: { wood: 120 }, buildTime: 20, hitPoints: 1000, radius: 1.3,
    roles: ["military"], attack: { damage: 8, type: "pierce", range: 9, rate: 1.8 }, garrisonCapacity: 4,
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "aztecTower",
  },
  {
    id: "aztec-dock", name: "Dock", cost: { wood: 150 }, buildTime: 20, hitPoints: 1400, radius: 2.2,
    roles: ["dropOff", "production", "military"], accepts: ["food", "gold"], needsShore: true,
    trains: ["aztec-fishing-ship", "aztec-transport", "aztec-arrow-ship", "aztec-fire-ship", "aztec-siege-barge"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "aztecDock",
  },
  {
    id: "aztec-wonder", name: "Wonder", cost: { wood: 1000, gold: 1000, favor: 100 }, buildTime: 190, hitPoints: 4700, radius: 4.3,
    roles: ["military"], wonder: true, armor: { hack: 0, pierce: 0, crush: 16 }, model: "aztecWonder",
  },
];
