/**
 * Atlantean building definitions. White marble with bronze and coral accents.
 */
import type { BuildingDef } from "./buildings";

export const ATLANTEAN_BUILDINGS: readonly BuildingDef[] = [
  {
    id: "atlantean-town-center", name: "Town Center", cost: { wood: 300, gold: 200 }, buildTime: 45, hitPoints: 4400, radius: 3.4,
    roles: ["dropOff", "production", "population", "settlement"], popProvided: 15,
    accepts: ["food", "wood", "gold"], trains: ["atlantean-citizen"], garrisonCapacity: 8,
    armor: { hack: 0, pierce: 0, crush: 14 }, model: "atlanteanTownCenter",
  },
  {
    id: "atlantean-house", name: "House", cost: { wood: 30 }, buildTime: 10, hitPoints: 300, radius: 1.3,
    roles: ["population"], popProvided: 10, armor: { hack: 0, pierce: 0, crush: 8 }, model: "atlanteanHouse",
  },
  {
    id: "atlantean-granary", name: "Granary", cost: { wood: 50 }, buildTime: 12, hitPoints: 550, radius: 1.5,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "atlanteanGranary",
  },
  {
    id: "atlantean-storehouse", name: "Storehouse", cost: { wood: 50 }, buildTime: 12, hitPoints: 650, radius: 1.5,
    roles: ["dropOff"], accepts: ["wood", "gold"], armor: { hack: 0, pierce: 0, crush: 8 }, model: "atlanteanStorehouse",
  },
  {
    id: "atlantean-farm", name: "Farm", cost: { wood: 60 }, buildTime: 10, hitPoints: 250, radius: 1.8,
    roles: ["dropOff"], accepts: ["food"], armor: { hack: 0, pierce: 0, crush: 10 }, model: "farm",
  },
  {
    id: "atlantean-market", name: "Market", cost: { wood: 160 }, buildTime: 18, hitPoints: 900, radius: 2.0,
    roles: ["dropOff", "technology"], accepts: ["food", "wood", "gold"], armor: { hack: 0, pierce: 0, crush: 10 }, model: "atlanteanMarket",
  },
  {
    id: "atlantean-barracks", name: "Barracks", cost: { wood: 110 }, buildTime: 16, hitPoints: 1300, radius: 2.0,
    roles: ["production", "military"], trains: ["atlantean-lancer", "fire-siphon"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "atlanteanBarracks",
  },
  {
    id: "atlantean-stable", name: "Stable", cost: { wood: 160 }, buildTime: 18, hitPoints: 1100, radius: 2.2,
    roles: ["production", "military"], trains: ["atlantean-kataskopos"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "atlanteanStable",
  },
  {
    id: "atlantean-siege-workshop", name: "Siege Workshop", cost: { wood: 220, gold: 60 }, buildTime: 22, hitPoints: 1500, radius: 2.2,
    roles: ["production", "military"], trains: ["atlantean-destroyer"],
    armor: { hack: 0, pierce: 0, crush: 11 }, model: "atlanteanSiegeWorkshop",
  },
  {
    id: "atlantean-temple", name: "Temple", cost: { wood: 160 }, buildTime: 18, hitPoints: 800, radius: 1.8,
    roles: ["military", "technology"], trains: ["atlantean-hero"],
    armor: { hack: 0, pierce: 0, crush: 8 }, model: "atlanteanTemple",
  },
  {
    id: "atlantean-mythic-building", name: "Mythic Foundry", cost: { wood: 260, gold: 130 }, buildTime: 26, hitPoints: 2400, radius: 2.4,
    roles: ["production", "military"], trains: ["promethean", "servant"],
    armor: { hack: 0, pierce: 0, crush: 12 }, model: "atlanteanMythic",
  },
  {
    id: "atlantean-titan-gate", name: "Titan Gate", cost: { wood: 400, gold: 400, favor: 50 }, buildTime: 40, hitPoints: 3000, radius: 3.0,
    roles: ["production", "military"], trains: ["titan"],
    armor: { hack: 0, pierce: 0, crush: 14 }, model: "atlanteanTitanGate",
  },
  {
    id: "atlantean-wall", name: "Wall", cost: { wood: 6 }, buildTime: 4, hitPoints: 450, radius: 0.7,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 16 }, model: "wall",
  },
  {
    id: "atlantean-gate", name: "Gate", cost: { wood: 16 }, buildTime: 6, hitPoints: 400, radius: 1.1,
    roles: ["military"], armor: { hack: 0, pierce: 0, crush: 16 }, gate: true, model: "gate",
  },
  {
    id: "atlantean-tower", name: "Tower", cost: { wood: 130 }, buildTime: 20, hitPoints: 1200, radius: 1.3,
    roles: ["military"], attack: { damage: 10, type: "pierce", range: 10, rate: 1.6 }, garrisonCapacity: 4,
    armor: { hack: 0, pierce: 0, crush: 13 }, model: "tower",
  },
  {
    id: "atlantean-dock", name: "Dock", cost: { wood: 150 }, buildTime: 20, hitPoints: 1500, radius: 2.2,
    roles: ["dropOff", "production", "military"], accepts: ["food", "gold"], needsShore: true,
    trains: ["atlantean-fishing-ship", "atlantean-transport", "atlantean-galley", "atlantean-fire-ship", "atlantean-siege-barge"],
    armor: { hack: 0, pierce: 0, crush: 10 }, model: "dock",
  },
  {
    id: "atlantean-wonder", name: "Wonder", cost: { wood: 1000, gold: 1000, favor: 100 }, buildTime: 200, hitPoints: 5600, radius: 4.4,
    roles: ["military"], wonder: true, armor: { hack: 0, pierce: 0, crush: 17 }, model: "wonder",
  },
];
