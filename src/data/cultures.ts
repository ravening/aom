/**
 * The playable cultures, as plain data. Every culture-specific id is prefixed
 * ("greek-", "egyptian-", ...), so the rules code stays culture-neutral and a new
 * culture is added by filling in its data files and its entry here.
 */

export type CultureId = "greek" | "egyptian" | "norse" | "atlantean" | "chinese" | "japanese" | "aztec";

export interface Culture {
  readonly id: CultureId;
  readonly name: string;
  readonly description: string;
  /** Prefix of this culture's unit and building ids. */
  readonly prefix: string;
  /** Worker unit ids (the first is the main worker). */
  readonly workers: readonly string[];
  /** The scout the player starts with (cannot be trained). */
  readonly scout: string;
  /** The Town Center building id (the settlement building). */
  readonly townCenter: string;
  /** Buildings workers can build, in menu order. */
  readonly buildMenu: readonly string[];
  /** How this culture gains favor. */
  readonly favorSource: "temple" | "monuments" | "battle";
  /** Major gods this culture can choose, in order. */
  readonly majorGods: readonly string[];
  /** Starting units besides the Town Center (nomad mode adds no Town Center). */
  readonly startUnits: readonly { defId: string; count: number }[];
  /** Terrain theme used when a map does not fix one. */
  readonly terrainTheme: "greek" | "egyptian" | "norse" | "atlantean" | "chinese" | "japanese" | "aztec";
}

export const CULTURES: readonly Culture[] = [
  {
    id: "greek",
    name: "Greeks",
    description: "Fewer, stronger soldiers; villagers pray at the Temple for favor.",
    prefix: "greek-",
    workers: ["greek-villager"],
    scout: "greek-kataskopos",
    townCenter: "greek-town-center",
    buildMenu: [
      "greek-town-center",
      "greek-house",
      "greek-granary",
      "greek-storehouse",
      "greek-farm",
      "greek-market",
      "greek-barracks",
      "greek-wall",
      "greek-gate",
      "greek-tower",
      "greek-temple",
      "greek-mythic-building",
      "greek-dock",
      "greek-wonder",
    ],
    favorSource: "temple",
    majorGods: ["zeus", "hades", "poseidon"],
    startUnits: [{ defId: "greek-villager", count: 4 }, { defId: "greek-kataskopos", count: 1 }],
    terrainTheme: "greek",
  },
  {
    id: "egyptian",
    name: "Egyptians",
    description: "Cheap, specialised soldiers that train fast; monuments generate favor; a Pharaoh and Priests heal.",
    prefix: "egyptian-",
    workers: ["egyptian-laborer"],
    scout: "egyptian-pharaoh",
    townCenter: "egyptian-town-center",
    buildMenu: [
      "egyptian-town-center",
      "egyptian-house",
      "egyptian-granary",
      "egyptian-storehouse",
      "egyptian-lumber-camp",
      "egyptian-mining-camp",
      "egyptian-farm",
      "egyptian-market",
      "egyptian-barracks",
      "egyptian-stable",
      "egyptian-siege-workshop",
      "egyptian-temple",
      "egyptian-monument",
      "egyptian-mythic-building",
      "egyptian-wall",
      "egyptian-gate",
      "egyptian-tower",
      "egyptian-dock",
      "egyptian-migdol",
      "egyptian-armory",
      "egyptian-wonder",
    ],
    favorSource: "monuments",
    majorGods: ["ra", "isis", "set"],
    startUnits: [{ defId: "egyptian-laborer", count: 3 }, { defId: "egyptian-pharaoh", count: 1 }, { defId: "egyptian-priest", count: 1 }],
    terrainTheme: "egyptian",
  },
  {
    id: "norse",
    name: "Norse",
    description: "Aggressive infantry that also builds; favor comes from battle; Ox Carts move your drop-off.",
    prefix: "norse-",
    workers: ["norse-gatherer"],
    scout: "norse-berserk",
    townCenter: "norse-town-center",
    buildMenu: [
      "norse-town-center",
      "norse-house",
      "norse-granary",
      "norse-storehouse",
      "norse-farm",
      "norse-market",
      "norse-barracks",
      "norse-stable",
      "norse-siege-workshop",
      "norse-temple",
      "norse-mythic-building",
      "norse-wall",
      "norse-gate",
      "norse-tower",
      "norse-dock",
      "norse-hill-fort",
      "norse-longhouse",
      "norse-wonder",
    ],
    favorSource: "battle",
    majorGods: ["thor", "odin", "loki"],
    startUnits: [{ defId: "norse-gatherer", count: 3 }, { defId: "norse-berserk", count: 1 }, { defId: "norse-ox-cart", count: 1 }],
    terrainTheme: "norse",
  },
  {
    id: "atlantean",
    name: "Atlanteans",
    description: "The fourth culture: marble and bronze, with the Titan Gate that raises Titans.",
    prefix: "atlantean-",
    workers: ["atlantean-citizen"],
    scout: "atlantean-kataskopos",
    townCenter: "atlantean-town-center",
    buildMenu: [
      "atlantean-town-center",
      "atlantean-house",
      "atlantean-granary",
      "atlantean-storehouse",
      "atlantean-farm",
      "atlantean-market",
      "atlantean-barracks",
      "atlantean-stable",
      "atlantean-siege-workshop",
      "atlantean-temple",
      "atlantean-mythic-building",
      "atlantean-titan-gate",
      "atlantean-wall",
      "atlantean-gate",
      "atlantean-tower",
      "atlantean-dock",
      "atlantean-manor",
      "atlantean-palace",
      "atlantean-wonder",
    ],
    favorSource: "temple",
    majorGods: ["kronos", "gaia", "oranos"],
    startUnits: [{ defId: "atlantean-citizen", count: 4 }, { defId: "atlantean-kataskopos", count: 1 }],
    terrainTheme: "atlantean",
  },
  {
    id: "chinese",
    name: "Chinese",
    description: "The fifth pantheon: peasants pray at Ancestor Shrines for favour; repeating crossbows, halberdiers and dragon-myth units.",
    prefix: "chinese-",
    workers: ["chinese-peasant"],
    scout: "chinese-scout",
    townCenter: "chinese-town-center",
    buildMenu: [
      "chinese-town-center",
      "chinese-house",
      "chinese-granary",
      "chinese-storehouse",
      "chinese-farm",
      "chinese-market",
      "chinese-barracks",
      "chinese-stable",
      "chinese-siege-workshop",
      "chinese-temple",
      "chinese-mythic-building",
      "chinese-wall",
      "chinese-gate",
      "chinese-tower",
      "chinese-dock",
      "chinese-wonder",
    ],
    favorSource: "temple",
    majorGods: ["zhulong", "shennong", "sun-wukong"],
    startUnits: [{ defId: "chinese-peasant", count: 4 }, { defId: "chinese-scout", count: 1 }],
    terrainTheme: "chinese",
  },
  {
    id: "japanese",
    name: "Japanese",
    description: "Shrines catch favour from prayer; samurai, yumi archers and kami myth units under Amaterasu's sun.",
    prefix: "japanese-",
    workers: ["japanese-peasant"],
    scout: "japanese-scout",
    townCenter: "japanese-town-center",
    buildMenu: [
      "japanese-town-center",
      "japanese-house",
      "japanese-granary",
      "japanese-storehouse",
      "japanese-farm",
      "japanese-market",
      "japanese-barracks",
      "japanese-stable",
      "japanese-siege-workshop",
      "japanese-temple",
      "japanese-mythic-building",
      "japanese-wall",
      "japanese-gate",
      "japanese-tower",
      "japanese-dock",
      "japanese-wonder",
    ],
    favorSource: "temple",
    majorGods: ["amaterasu", "tsukuyomi", "susanoo"],
    startUnits: [{ defId: "japanese-peasant", count: 4 }, { defId: "japanese-scout", count: 1 }],
    terrainTheme: "japanese",
  },
  {
    id: "aztec",
    name: "Aztec",
    description: "Favour earned in battle; jaguar and eagle warriors, obsidian blades and the gods of Mictlan.",
    prefix: "aztec-",
    workers: ["aztec-worker"],
    scout: "aztec-scout",
    townCenter: "aztec-town-center",
    buildMenu: [
      "aztec-town-center",
      "aztec-house",
      "aztec-granary",
      "aztec-storehouse",
      "aztec-farm",
      "aztec-market",
      "aztec-barracks",
      "aztec-stable",
      "aztec-siege-workshop",
      "aztec-temple",
      "aztec-mythic-building",
      "aztec-wall",
      "aztec-gate",
      "aztec-tower",
      "aztec-dock",
      "aztec-wonder",
    ],
    favorSource: "battle",
    majorGods: ["quetzalcoatl", "huitzilopochtli", "tlaloc"],
    startUnits: [{ defId: "aztec-worker", count: 4 }, { defId: "aztec-scout", count: 1 }],
    terrainTheme: "aztec",
  },
];

const BY_ID = new Map(CULTURES.map((c) => [c.id, c]));

export function culture(id: string): Culture {
  const found = BY_ID.get(id as CultureId);
  if (!found) throw new Error(`There is no culture "${id}".`);
  return found;
}

export function allCultures(): readonly Culture[] {
  return CULTURES;
}
