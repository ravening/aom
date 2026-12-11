/**
 * Egyptian building definitions. Sandstone and gold look; monuments give favor.
 */
import type { BuildingDef } from "./buildings";

export const EGYPTIAN_BUILDINGS: readonly BuildingDef[] = [
  {
    id: "egyptian-town-center", name: "Town Center", cost: { wood: 300, gold: 200 }, buildTime: 45, hitPoints: 4200, radius: 3.4,
    roles: ["dropOff", "production", "population", "settlement"], popProvided: 15,
    accepts: ["food", "wood", "gold"], trains: ["egyptian-laborer", "egyptian-pharaoh"], garrisonCapacity: 8,
    armor: { hack: 0, pierce: 0, crush: 14 }, model: "egyptianTownCenter",
  },
  {
    id: "egyptian-house", name: "House", cost: { wood: 25 }, buildTime: 10, hitPoints: 250, radius: 1.3,
    roles: ["population"], popProvided: 10, armor: { hack: 0, pierce: 0, crush: 8 }, model: "egyptianHouse",
  },
  {
    id: "egyptian-granary", name: "Granary", cost: { wood: 50 }, buildTime: 12, hitPoints: 500, radius: 1.5,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "egyptianGranary",
  },
  {
    id: "egyptian-storehouse", name: "Storehouse", cost: { wood: 50 }, buildTime: 12, hitPoints: 600, radius: 1.5,
    roles: ["dropOff"], accepts: ["wood", "gold"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "egyptianStorehouse",
  },
  {
    id: "egyptian-lumber-camp", name: "Lumber Camp", cost: {}, buildTime: 14, hitPoints: 350, radius: 1.4,
    roles: ["dropOff"], accepts: ["wood"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "egyptianLumberCamp",
  },
  {
    id: "egyptian-mining-camp", name: "Mining Camp", cost: {}, buildTime: 16, hitPoints: 400, radius: 1.5,
    roles: ["dropOff"], accepts: ["gold"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "egyptianMiningCamp",
  },
  {
    id: "egyptian-farm", name: "Farm", cost: { wood: 60 }, buildTime: 10, hitPoints: 250, radius: 1.8,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 10 }, model: "egyptianFarm",
  },
  {
    id: "egyptian-market", name: "Market", cost: { wood: 150 }, buildTime: 18, hitPoints: 800, radius: 2.0,
    roles: ["dropOff", "production", "technology"], accepts: ["food", "wood", "gold"],
    trains: ["egyptian-caravan"], armor: { hack: 0, pierce: 0, crush: 9 }, model: "egyptianMarket",
  },
  {
    id: "egyptian-barracks", name: "Barracks", cost: { wood: 100 }, buildTime: 16, hitPoints: 1200, radius: 2.0,
    roles: ["production", "military"],
    trains: ["egyptian-spearman", "egyptian-axeman", "egyptian-slinger", "egyptian-mercenary", "egyptian-medjay"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "egyptianBarracks",
  },
  {
    id: "egyptian-stable", name: "Stable", cost: { wood: 150 }, buildTime: 18, hitPoints: 1000, radius: 2.2,
    roles: ["production", "military"],
    trains: ["egyptian-chariot", "egyptian-camel", "egyptian-elephant", "egyptian-mercenary-cavalry"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "egyptianStable",
  },
  {
    id: "egyptian-siege-workshop", name: "Siege Workshop", cost: { wood: 200, gold: 50 }, buildTime: 22, hitPoints: 1400, radius: 2.2,
    roles: ["production", "military"], trains: ["egyptian-catapult", "egyptian-siege-tower"],
    armor: { hack: 0, pierce: 0, crush: 11 }, model: "egyptianSiegeWorkshop",
  },
  {
    id: "egyptian-temple", name: "Temple", cost: { wood: 150 }, buildTime: 18, hitPoints: 700, radius: 1.8,
    roles: ["military", "technology"], trains: ["egyptian-priest"],
    armor: { hack: 0, pierce: 0, crush: 8 }, model: "egyptianTemple",
  },
  {
    id: "egyptian-monument", name: "Monument", cost: { wood: 100, gold: 50 }, buildTime: 20, hitPoints: 900, radius: 1.8,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 9 }, model: "egyptianMonument",
  },
  {
    id: "egyptian-mythic-building", name: "Mythic Sanctum", cost: { wood: 250, gold: 120 }, buildTime: 26, hitPoints: 2200, radius: 2.4,
    roles: ["production", "military"],
    trains: ["sphinx", "wadjet", "anubite", "petsuchos", "scarab", "scorpion-man", "mummy", "avenger", "phoenix", "roc"],
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "egyptianMythic",
  },
  {
    id: "egyptian-wall", name: "Wall", cost: { wood: 5 }, buildTime: 4, hitPoints: 400, radius: 0.7,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 15 }, model: "egyptianWall",
  },
  {
    id: "egyptian-gate", name: "Gate", cost: { wood: 15 }, buildTime: 6, hitPoints: 350, radius: 1.1,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 15 }, gate: true, model: "egyptianGate",
  },
  {
    id: "egyptian-tower", name: "Tower", cost: { wood: 120 }, buildTime: 20, hitPoints: 1100, radius: 1.3,
    roles: ["military"], attack: { damage: 9, type: "pierce", range: 10, rate: 1.7 }, garrisonCapacity: 4,
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "egyptianTower",
  },
  {
    id: "egyptian-dock", name: "Dock", cost: { wood: 150 }, buildTime: 20, hitPoints: 1400, radius: 2.2,
    roles: ["dropOff", "production", "military"], accepts: ["food", "gold"], needsShore: true,
    trains: ["egyptian-fishing-ship", "egyptian-transport", "egyptian-kebenit", "egyptian-ramming-galley", "egyptian-war-barge", "egyptian-fire-ship", "leviathan", "war-turtle"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "egyptianDock",
  },
  {
    id: "egyptian-wonder", name: "Wonder", cost: { wood: 1000, gold: 1000, favor: 100 }, buildTime: 180, hitPoints: 5200, radius: 4.2,
    roles: ["military"], wonder: true, armor: { hack: 0, pierce: 0, crush: 16 }, model: "egyptianWonder",
  },
  // The Migdol fortress-tower and the Armory forge: Egypt's distinct military buildings.
  {
    id: "egyptian-migdol", name: "Migdol", cost: { wood: 220, gold: 120 }, buildTime: 26, hitPoints: 2200, radius: 2.0,
    roles: ["production", "military"], trains: ["egyptian-mercenary"],
    attack: { damage: 14, type: "pierce", range: 11, rate: 1.9 }, garrisonCapacity: 6,
    armor: { hack: 0, pierce: 0, crush: 14 }, model: "egyptianMigdol",
  },
  {
    id: "egyptian-armory", name: "Armory", cost: { wood: 150, gold: 80 }, buildTime: 18, hitPoints: 900, radius: 1.9,
    roles: ["military", "technology"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "egyptianArmory",
  },
];
