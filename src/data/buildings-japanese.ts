/**
 * Japanese building definitions.
 */
import type { BuildingDef } from "./buildings";

export const JAPANESE_BUILDINGS: readonly BuildingDef[] = [
  {
    id: "japanese-town-center", name: "Town Center", cost: { wood: 300, gold: 200 }, buildTime: 45, hitPoints: 4100, radius: 3.4,
    roles: ["dropOff", "production", "population", "settlement"], popProvided: 15,
    accepts: ["food", "wood", "gold"], trains: ["japanese-peasant"], garrisonCapacity: 8,
    armor: { hack: 0, pierce: 0, crush: 13 }, model: "japaneseTownCenter",
  },
  {
    id: "japanese-house", name: "House", cost: { wood: 25 }, buildTime: 10, hitPoints: 250, radius: 1.3,
    roles: ["population"], popProvided: 10, armor: { hack: 0, pierce: 0, crush: 8 }, model: "japaneseHouse",
  },
  {
    id: "japanese-granary", name: "Granary", cost: { wood: 50 }, buildTime: 12, hitPoints: 500, radius: 1.5,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "japaneseGranary",
  },
  {
    id: "japanese-storehouse", name: "Storehouse", cost: { wood: 50 }, buildTime: 12, hitPoints: 600, radius: 1.5,
    roles: ["dropOff"], accepts: ["wood", "gold"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "japaneseStorehouse",
  },
  {
    id: "japanese-farm", name: "Farm", cost: { wood: 60 }, buildTime: 10, hitPoints: 250, radius: 1.8,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 10 }, model: "japaneseFarm",
  },
  {
    id: "japanese-market", name: "Market", cost: { wood: 150 }, buildTime: 18, hitPoints: 800, radius: 2.0,
    roles: ["dropOff", "technology"], accepts: ["food", "wood", "gold"],
    armor: { hack: 0, pierce: 0, crush: 9 }, model: "japaneseMarket",
  },
  {
    id: "japanese-barracks", name: "Barracks", cost: { wood: 100 }, buildTime: 16, hitPoints: 1200, radius: 2.0,
    roles: ["production", "military"], trains: ["japanese-samurai", "japanese-yari", "japanese-archer"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "japaneseBarracks",
  },
  {
    id: "japanese-stable", name: "Stable", cost: { wood: 140 }, buildTime: 18, hitPoints: 1000, radius: 2.2,
    roles: ["production", "military"], trains: ["japanese-mounted-samurai", "japanese-horse-archer"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "japaneseStable",
  },
  {
    id: "japanese-siege-workshop", name: "Siege Workshop", cost: { wood: 200, gold: 60 }, buildTime: 22, hitPoints: 1400, radius: 2.2,
    roles: ["production", "military"], trains: ["japanese-trebuchet"],
    armor: { hack: 0, pierce: 0, crush: 11 }, model: "japaneseSiegeWorkshop",
  },
  {
    id: "japanese-temple", name: "Shinto Shrine", cost: { wood: 150 }, buildTime: 18, hitPoints: 800, radius: 1.8,
    roles: ["military", "technology"], trains: ["japanese-hero", "japanese-yasuko"],
    armor: { hack: 0, pierce: 0, crush: 8 }, model: "japaneseTemple",
  },
  {
    id: "japanese-mythic-building", name: "Kami Foundry", cost: { wood: 250, gold: 130 }, buildTime: 26, hitPoints: 2400, radius: 2.4,
    roles: ["production", "military"],
    trains: ["kitsune", "bushi", "kappa", "raijin", "tengu", "hanasaku", "yamata-orochi", "oni", "ryu"],
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "japaneseMythic",
  },
  {
    id: "japanese-wall", name: "Wall", cost: { wood: 5 }, buildTime: 4, hitPoints: 420, radius: 0.7,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 15 }, model: "japaneseWall",
  },
  {
    id: "japanese-gate", name: "Gate", cost: { wood: 15 }, buildTime: 6, hitPoints: 360, radius: 1.1,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 15 }, gate: true, model: "japaneseGate",
  },
  {
    id: "japanese-tower", name: "Tower", cost: { wood: 120 }, buildTime: 20, hitPoints: 1000, radius: 1.3,
    roles: ["military"], attack: { damage: 8, type: "pierce", range: 9, rate: 1.8 }, garrisonCapacity: 4,
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "japaneseTower",
  },
  {
    id: "japanese-dock", name: "Dock", cost: { wood: 150 }, buildTime: 20, hitPoints: 1400, radius: 2.2,
    roles: ["dropOff", "production", "military"], accepts: ["food", "gold"], needsShore: true,
    trains: ["japanese-fishing-ship", "japanese-transport", "japanese-arrow-ship", "japanese-fire-ship", "japanese-dragon-ship"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "japaneseDock",
  },
  {
    id: "japanese-wonder", name: "Wonder", cost: { wood: 1000, gold: 1000, favor: 100 }, buildTime: 190, hitPoints: 4700, radius: 4.3,
    roles: ["military"], wonder: true, armor: { hack: 0, pierce: 0, crush: 16 }, model: "japaneseWonder",
  },
];
