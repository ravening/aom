/**
 * Norse building definitions. Timber and thatch; cheap but weaker than stone.
 */
import type { BuildingDef } from "./buildings";

export const NORSE_BUILDINGS: readonly BuildingDef[] = [
  {
    id: "norse-town-center", name: "Town Center", cost: { wood: 300, gold: 200 }, buildTime: 45, hitPoints: 3600, radius: 3.4,
    roles: ["dropOff", "production", "population", "settlement"], popProvided: 15,
    accepts: ["food", "wood", "gold"], trains: ["norse-gatherer", "norse-dwarf", "norse-ox-cart"], garrisonCapacity: 8,
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "norseTownCenter",
  },
  {
    id: "norse-house", name: "House", cost: { wood: 20 }, buildTime: 8, hitPoints: 200, radius: 1.3,
    roles: ["population"], popProvided: 10, armor: { hack: 0, pierce: 0, crush: 6 }, model: "norseHouse",
  },
  {
    id: "norse-granary", name: "Granary", cost: { wood: 40 }, buildTime: 10, hitPoints: 400, radius: 1.5,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 6 }, model: "norseGranary",
  },
  {
    id: "norse-storehouse", name: "Storehouse", cost: { wood: 40 }, buildTime: 10, hitPoints: 450, radius: 1.5,
    roles: ["dropOff"], accepts: ["wood", "gold"], armor: { hack: 0, pierce: 0, crush: 6 }, model: "norseStorehouse",
  },
  {
    id: "norse-farm", name: "Farm", cost: { wood: 50 }, buildTime: 9, hitPoints: 200, radius: 1.8,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "norseFarm",
  },
  {
    id: "norse-market", name: "Market", cost: { wood: 130 }, buildTime: 16, hitPoints: 700, radius: 2.0,
    roles: ["dropOff", "technology"], accepts: ["food", "wood", "gold"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "norseMarket",
  },
  {
    id: "norse-barracks", name: "Barracks", cost: { wood: 80 }, buildTime: 14, hitPoints: 900, radius: 2.0,
    roles: ["production", "military"], trains: ["norse-berserk", "norse-throwing-axeman", "norse-huskarl"],
    armor: { hack: 0, pierce: 0, crush: 8 }, model: "norseBarracks",
  },
  {
    id: "norse-stable", name: "Stable", cost: { wood: 120 }, buildTime: 16, hitPoints: 800, radius: 2.2,
    roles: ["production", "military"], trains: ["norse-raiding-cavalry", "norse-jarl"],
    armor: { hack: 0, pierce: 0, crush: 8 }, model: "norseStable",
  },
  {
    id: "norse-siege-workshop", name: "Siege Workshop", cost: { wood: 180, gold: 40 }, buildTime: 20, hitPoints: 1100, radius: 2.2,
    roles: ["production", "military"], trains: ["norse-portable-ram", "norse-ballista"],
    armor: { hack: 0, pierce: 0, crush: 9 }, model: "norseSiegeWorkshop",
  },
  {
    id: "norse-temple", name: "Temple", cost: { wood: 120 }, buildTime: 16, hitPoints: 600, radius: 1.8,
    roles: ["military", "technology"], trains: ["norse-hersir", "norse-godi"],
    armor: { hack: 0, pierce: 0, crush: 7 }, model: "norseTemple",
  },
  {
    id: "norse-mythic-building", name: "Mythic Hall", cost: { wood: 220, gold: 100 }, buildTime: 24, hitPoints: 1800, radius: 2.4,
    roles: ["production", "military"],
    trains: ["valkyrie", "einheri", "troll", "frost-giant", "mountain-giant", "battle-boar", "fire-giant", "fenris-wolf", "nidhogg", "stalker", "gullinbursti"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "norseMythic",
  },
  {
    id: "norse-wall", name: "Wall", cost: { wood: 4 }, buildTime: 3, hitPoints: 300, radius: 0.7,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 12 }, model: "norseWall",
  },
  {
    id: "norse-gate", name: "Gate", cost: { wood: 14 }, buildTime: 5, hitPoints: 280, radius: 1.1,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 12 }, gate: true, model: "norseGate",
  },
  {
    id: "norse-tower", name: "Tower", cost: { wood: 100 }, buildTime: 18, hitPoints: 800, radius: 1.3,
    roles: ["military"], attack: { damage: 8, type: "pierce", range: 9, rate: 1.8 }, garrisonCapacity: 4,
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "norseTower",
  },
  {
    id: "norse-dock", name: "Dock", cost: { wood: 150 }, buildTime: 20, hitPoints: 1300, radius: 2.2,
    roles: ["dropOff", "production", "military"], accepts: ["food", "gold"], needsShore: true,
    trains: ["norse-fishing-ship", "norse-transport", "norse-longboat", "norse-dreki", "norse-dragon-ship", "kraken", "jormun-elver"],
    armor: { hack: 0, pierce: 0, crush: 9 }, model: "norseDock",
  },
  {
    id: "norse-wonder", name: "Wonder", cost: { wood: 1000, gold: 1000, favor: 100 }, buildTime: 180, hitPoints: 4600, radius: 4.2,
    roles: ["military"], wonder: true, armor: { hack: 0, pierce: 0, crush: 15 }, model: "norseWonder",
  },
  // The Hill Fort trains heroes behind a real fortress wall; the Longhouse
  // shelters more families than a plain house.
  {
    id: "norse-hill-fort", name: "Hill Fort", cost: { wood: 220, gold: 100 }, buildTime: 26, hitPoints: 2100, radius: 2.1,
    roles: ["production", "military"], trains: ["norse-hersir", "norse-godi"],
    attack: { damage: 12, type: "pierce", range: 10, rate: 1.9 }, garrisonCapacity: 5,
    armor: { hack: 0, pierce: 0, crush: 13 }, model: "norseHillFort",
  },
  {
    id: "norse-longhouse", name: "Longhouse", cost: { wood: 45 }, buildTime: 14, hitPoints: 350, radius: 1.6,
    roles: ["population", "dropOff"], popProvided: 15, accepts: ["food"],
    armor: { hack: 0, pierce: 0, crush: 8 }, model: "norseLonghouse",
  },
];
