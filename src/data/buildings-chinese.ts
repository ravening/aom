/**
 * Chinese building definitions. Vermilion pillars and glazed teal tile;
 * Ancestor Shrines (Temples) are where peasants pray for favour.
 */
import type { BuildingDef } from "./buildings";

export const CHINESE_BUILDINGS: readonly BuildingDef[] = [
  {
    id: "chinese-town-center", name: "Town Center", cost: { wood: 300, gold: 200 }, buildTime: 45, hitPoints: 4100, radius: 3.4,
    roles: ["dropOff", "production", "population", "settlement"], popProvided: 15,
    accepts: ["food", "wood", "gold"], trains: ["chinese-peasant"], garrisonCapacity: 8,
    armor: { hack: 0, pierce: 0, crush: 13 }, model: "chineseTownCenter",
  },
  {
    id: "chinese-house", name: "House", cost: { wood: 25 }, buildTime: 10, hitPoints: 250, radius: 1.3,
    roles: ["population"], popProvided: 10, armor: { hack: 0, pierce: 0, crush: 8 }, model: "chineseHouse",
  },
  {
    id: "chinese-granary", name: "Granary", cost: { wood: 50 }, buildTime: 12, hitPoints: 500, radius: 1.5,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "chineseGranary",
  },
  {
    id: "chinese-storehouse", name: "Storehouse", cost: { wood: 50 }, buildTime: 12, hitPoints: 600, radius: 1.5,
    roles: ["dropOff"], accepts: ["wood", "gold"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "chineseStorehouse",
  },
  {
    id: "chinese-farm", name: "Farm", cost: { wood: 60 }, buildTime: 10, hitPoints: 250, radius: 1.8,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 10 }, model: "chineseFarm",
  },
  {
    id: "chinese-market", name: "Market", cost: { wood: 150 }, buildTime: 18, hitPoints: 800, radius: 2.0,
    roles: ["dropOff", "technology"], accepts: ["food", "wood", "gold"],
    armor: { hack: 0, pierce: 0, crush: 9 }, model: "chineseMarket",
  },
  {
    id: "chinese-barracks", name: "Barracks", cost: { wood: 100 }, buildTime: 16, hitPoints: 1200, radius: 2.0,
    roles: ["production", "military"], trains: ["chinese-dao-infantry", "chinese-halberdier", "chinese-chu-ko-nu"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "chineseBarracks",
  },
  {
    id: "chinese-stable", name: "Stable", cost: { wood: 140 }, buildTime: 18, hitPoints: 1000, radius: 2.2,
    roles: ["production", "military"], trains: ["chinese-fire-lancer", "chinese-war-chariot"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "chineseStable",
  },
  {
    id: "chinese-siege-workshop", name: "Siege Workshop", cost: { wood: 200, gold: 60 }, buildTime: 22, hitPoints: 1400, radius: 2.2,
    roles: ["production", "military"], trains: ["chinese-catapult"],
    armor: { hack: 0, pierce: 0, crush: 11 }, model: "chineseSiegeWorkshop",
  },
  {
    id: "chinese-temple", name: "Ancestor Shrine", cost: { wood: 150 }, buildTime: 18, hitPoints: 800, radius: 1.8,
    roles: ["military", "technology"], trains: ["chinese-hero", "chinese-shenwei"],
    armor: { hack: 0, pierce: 0, crush: 8 }, model: "chineseTemple",
  },
  {
    id: "chinese-mythic-building", name: "Terracotta Foundry", cost: { wood: 250, gold: 130 }, buildTime: 26, hitPoints: 2400, radius: 2.4,
    roles: ["production", "military"],
    trains: ["pixiu", "jiangshi", "qilin", "yazi", "xiaotian-hound", "leizhenzi", "fenghuang", "zuolong", "kua-fu"],
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "chineseMythic",
  },
  {
    id: "chinese-wall", name: "Wall", cost: { wood: 5 }, buildTime: 4, hitPoints: 420, radius: 0.7,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 15 }, model: "chineseWall",
  },
  {
    id: "chinese-gate", name: "Gate", cost: { wood: 15 }, buildTime: 6, hitPoints: 360, radius: 1.1,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 15 }, gate: true, model: "chineseGate",
  },
  {
    id: "chinese-tower", name: "Tower", cost: { wood: 120 }, buildTime: 20, hitPoints: 1000, radius: 1.3,
    roles: ["military"], attack: { damage: 8, type: "pierce", range: 9, rate: 1.8 }, garrisonCapacity: 4,
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "chineseTower",
  },
  {
    id: "chinese-dock", name: "Dock", cost: { wood: 150 }, buildTime: 20, hitPoints: 1400, radius: 2.2,
    roles: ["dropOff", "production", "military"], accepts: ["food", "gold"], needsShore: true,
    trains: ["chinese-fishing-ship", "chinese-transport", "chinese-arrow-ship", "chinese-fire-ship", "chinese-dragon-ship"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "chineseDock",
  },
  {
    id: "chinese-wonder", name: "Wonder", cost: { wood: 1000, gold: 1000, favor: 100 }, buildTime: 190, hitPoints: 4700, radius: 4.3,
    roles: ["military"], wonder: true, armor: { hack: 0, pierce: 0, crush: 16 }, model: "chineseWonder",
  },
];
