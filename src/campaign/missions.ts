/**
 * The campaign: an original story in four acts, one per culture, told by a
 * small band of heroes — Althea, Bromios and Kassandra — who travel between
 * the Greek islands, Egypt, the Norse north and finally Atlantis.
 * Each mission is plain data: map, culture, briefing dialogue, objectives and
 * its end condition.
 */
import type { MapSize } from "../data/setup";
import type { Age } from "../sim/player";

export type MissionType = "conquest" | "escort" | "wonder" | "survive";

export interface BriefingLine {
  readonly speaker: string;
  readonly text: string;
}

export interface Mission {
  readonly id: string;
  readonly act: number;
  readonly title: string;
  readonly culture: string;
  readonly majorGod: string;
  readonly mapId: string;
  readonly size: MapSize;
  readonly type: MissionType;
  readonly briefing: readonly BriefingLine[];
  readonly objectives: readonly string[];
  /** Escort: this hero unit must survive the mission. */
  readonly escortUnit?: string;
  /** Survive: seconds the town must hold out against waves. */
  readonly surviveSeconds?: number;
  /** Boss enemies spawned at the mission's enemy town. */
  readonly enemyBosses?: readonly { defId: string; count: number }[];
  /** Extra heroes the player starts with (our campaign heroes). */
  readonly startHeroes?: readonly string[];
  readonly startAge?: Age;
  readonly enemyCulture?: string;
  readonly enemyCount?: number;
  readonly revealMap?: boolean;
}

const AL = "Althea";
const BR = "Bromios";
const KA = "Kassandra";

export const MISSIONS: readonly Mission[] = [
  // ---- Act I: Greece ----
  {
    id: "g1", act: 1, title: "First Steps", culture: "greek", majorGod: "zeus", mapId: "acropolis", size: "small",
    type: "conquest",
    briefing: [
      { speaker: AL, text: "The old fishing village is under attack by raiders from the north. We take the field, friends." },
      { speaker: KA, text: "I have mapped the island. Their town is in the east — destroy it and the raids stop." },
    ],
    objectives: ["Build a Barracks and train soldiers.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-jason"],
  },
  {
    id: "g2", act: 1, title: "The Wolf's Tooth", culture: "greek", majorGod: "hades", mapId: "anatolia", size: "small",
    type: "conquest",
    briefing: [
      { speaker: BR, text: "These hills hide a cult that worships a great wolf. Hades himself watches over us tonight." },
      { speaker: AL, text: "Their shamans raise the dead. Strike before their shades grow." },
    ],
    objectives: ["Advance to the Classical Age and choose a minor god.", "Raze every enemy building."],
    startHeroes: ["greek-ajax"],
  },
  {
    id: "g3", act: 1, title: "Tides of War", culture: "greek", majorGod: "poseidon", mapId: "mediterranean", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: KA, text: "The enemy holds the far island. We need ships — build a Dock on the shore." },
      { speaker: AL, text: "Poseidon grants us the sea. Ram their galleys with our own." },
    ],
    objectives: ["Build a Dock and train warships.", "Sink the enemy fleet and destroy their Town Center."],
    startHeroes: ["greek-jason"],
  },
  {
    id: "g4", act: 1, title: "The Siege of Ephyra", culture: "greek", majorGod: "zeus", mapId: "megalopolis", size: "normal",
    type: "survive", surviveSeconds: 300,
    briefing: [
      { speaker: BR, text: "Ephyra's walls will not hold. We must stand here until the evacuation ships arrive — five minutes." },
      { speaker: AL, text: "Build towers, train hoplites, and do not let them through the gate." },
    ],
    objectives: ["Survive the assault for 5 minutes.", "Keep the Town Center standing."],
    startHeroes: ["greek-ajax", "greek-heracles"],
    enemyBosses: [{ defId: "cyclops", count: 2 }],
  },
  {
    id: "g5", act: 1, title: "The Titan's Shadow", culture: "greek", majorGod: "hades", mapId: "king-of-the-hill", size: "normal",
    type: "escort", escortUnit: "greek-achilles",
    briefing: [
      { speaker: KA, text: "A Titan-scion guards the central hill. Achilles must take it — and must live to do it." },
      { speaker: "Achilles", text: "Then watch me, friends. I do not fall twice." },
    ],
    objectives: ["Claim the central settlement with a Town Center.", "Keep Achilles alive.", "Destroy the enemy."],
    startHeroes: ["greek-achilles", "greek-chiron"],
    enemyBosses: [{ defId: "colossus", count: 1 }],
  },
  // ---- Act II: Egypt ----
  {
    id: "e1", act: 2, title: "Sands of the Nile", culture: "egyptian", majorGod: "ra", mapId: "river-nile", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AL, text: "Across the river lie the temples of a rival nome. Ra's sun blesses our labor." },
      { speaker: KA, text: "The river has shallows — cross where the water is pale." },
    ],
    objectives: ["Gather gold and advance to the Classical Age.", "Destroy the enemy Town Center."],
    startHeroes: ["egyptian-pharaoh"],
    enemyCulture: "egyptian",
  },
  {
    id: "e2", act: 2, title: "Monuments of the Dead", culture: "egyptian", majorGod: "isis", mapId: "oasis", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: BR, text: "Isis whispers that monuments ward off the enemy's powers. Build them in order." },
      { speaker: AL, text: "The desert is kind to those who bring water. Farms first, army second." },
    ],
    objectives: ["Build a Monument and a Temple.", "Raze the enemy."],
    startHeroes: ["egyptian-pharaoh"],
    enemyCulture: "egyptian",
  },
  {
    id: "e3", act: 2, title: "The Sphinx's Riddle", culture: "egyptian", majorGod: "set", mapId: "savannah", size: "normal",
    type: "escort", escortUnit: "egyptian-pharaoh",
    briefing: [
      { speaker: KA, text: "A sphinx blocks the pass to the enemy citadel. The Pharaoh must reach the far side alive." },
      { speaker: "Set", text: "My desert is mine to shape. Go." },
    ],
    objectives: ["Escort the Pharaoh to the enemy town and destroy it.", "Keep the Pharaoh alive."],
    startHeroes: ["egyptian-pharaoh", "egyptian-priest"],
    enemyBosses: [{ defId: "sphinx", count: 2 }],
    enemyCulture: "egyptian",
  },
  {
    id: "e4", act: 2, title: "Plague on the Delta", culture: "egyptian", majorGod: "ra", mapId: "marsh", size: "normal",
    type: "survive", surviveSeconds: 360,
    briefing: [
      { speaker: AL, text: "A plague of serpents crawls from the marsh. Hold the granary for six minutes." },
      { speaker: BR, text: "Pestilence will slow their buildings. Use every god power you have." },
    ],
    objectives: ["Survive for 6 minutes.", "Keep the Town Center standing."],
    startHeroes: ["egyptian-pharaoh"],
    enemyBosses: [{ defId: "petsuchos", count: 2 }, { defId: "scorpion-man", count: 1 }],
    enemyCulture: "egyptian",
  },
  {
    id: "e5", act: 2, title: "Son of Osiris", culture: "egyptian", majorGod: "isis", mapId: "megalopolis", size: "large",
    type: "wonder",
    briefing: [
      { speaker: "Isis", text: "Build a Wonder, child of the Nile, and keep it standing. Osiris himself will judge you." },
      { speaker: AL, text: "A Wonder needs a thousand wood and a hundred favor. Begin now." },
    ],
    objectives: ["Build a Wonder.", "Keep it standing until the countdown ends."],
    startHeroes: ["egyptian-pharaoh", "egyptian-priest"],
    startAge: "mythic",
    enemyCulture: "greek",
    enemyCount: 2,
  },
  // ---- Act III: The Norse North ----
  {
    id: "n1", act: 3, title: "Longships at Dawn", culture: "norse", majorGod: "odin", mapId: "vinlandsaga", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: BR, text: "The fjords belong to the sea-wolves. Odin's ravens have marked their hall." },
      { speaker: KA, text: "Fight at sea, friends. Their longships are swift but our arrows reach further." },
    ],
    objectives: ["Build a Dock and train Longboats.", "Destroy the enemy Town Center."],
    startHeroes: ["norse-hersir"],
    enemyCulture: "norse",
  },
  {
    id: "n2", act: 3, title: "The Frozen Road", culture: "norse", majorGod: "thor", mapId: "tundra", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AL, text: "Thor's hammer cracks the ice. The dwarves have dug a mine into the glacier — use its gold." },
      { speaker: BR, text: "Berserkers build as well as fight. Let them raise our walls." },
    ],
    objectives: ["Train Dwarves and mine gold.", "Raze the enemy."],
    startHeroes: ["norse-hersir", "norse-godi"],
    enemyCulture: "norse",
  },
  {
    id: "n3", act: 3, title: "Escort Through the Pines", culture: "norse", majorGod: "loki", mapId: "alfheim", size: "normal",
    type: "escort", escortUnit: "norse-hersir",
    briefing: [
      { speaker: "Loki", text: "The trickster's gift: a Hersir must cross the pine belt to light the signal fire." },
      { speaker: KA, text: "Ambushers wait in the trees. Keep the Hersir alive." },
    ],
    objectives: ["Escort the Hersir to the enemy town.", "Keep the Hersir alive.", "Destroy the enemy."],
    startHeroes: ["norse-hersir"],
    enemyBosses: [{ defId: "frost-giant", count: 2 }],
    enemyCulture: "norse",
  },
  {
    id: "n4", act: 3, title: "Ragnarok's Eve", culture: "norse", majorGod: "odin", mapId: "midgard", size: "large",
    type: "survive", surviveSeconds: 420,
    briefing: [
      { speaker: AL, text: "The sky is burning. Giants march on our hall — hold for seven minutes until the world-tree shields us." },
      { speaker: BR, text: "Ragnarok turns workers into heroes. When the horn sounds, every one of us fights." },
    ],
    objectives: ["Survive for 7 minutes.", "Keep the Town Center standing."],
    startHeroes: ["norse-hersir", "norse-godi"],
    enemyBosses: [{ defId: "fire-giant", count: 2 }, { defId: "mountain-giant", count: 1 }, { defId: "fenris-wolf", count: 4 }],
    enemyCulture: "norse",
  },
  {
    id: "n5", act: 3, title: "The Dragon Nidhogg", culture: "norse", majorGod: "thor", mapId: "sea-of-worms", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: KA, text: "A dragon circles the islets. Lure it into range of our towers, then end it." },
      { speaker: AL, text: "Bring the dragon ship. Thor's wrath rides with us." },
    ],
    objectives: ["Train a Dragon Ship or many arrow ships.", "Destroy the enemy, dragon included."],
    startHeroes: ["norse-hersir"],
    enemyBosses: [{ defId: "nidhogg", count: 1 }],
    enemyCulture: "norse",
  },
  // ---- Act IV: Atlantis ----
  {
    id: "a1", act: 4, title: "The Sunken Gate", culture: "atlantean", majorGod: "kronos", mapId: "archipelago", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AL, text: "Atlantis rises from the sea tonight. Kronos, first of the Titans, walks with us." },
      { speaker: BR, text: "Their citizens fight with fire and bronze. Build and strike fast." },
    ],
    objectives: ["Build a Barracks and train Lancers.", "Destroy the enemy Town Center."],
    startHeroes: ["atlantean-hero"],
    enemyCulture: "atlantean",
  },
  {
    id: "a2", act: 4, title: "The Titan Gate", culture: "atlantean", majorGod: "oranos", mapId: "elysium", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: KA, text: "They are raising a Titan from the Titan Gate. We must stop it — or wield one ourselves." },
      { speaker: AL, text: "Build our own Titan Gate in the Mythic Age if the battle drags on." },
    ],
    objectives: ["Advance to the Mythic Age.", "Destroy the enemy before their Titan finishes."],
    startHeroes: ["atlantean-hero"],
    enemyBosses: [{ defId: "titan", count: 1 }],
    enemyCulture: "atlantean",
  },
  {
    id: "a3", act: 4, title: "Echoes of the Deep", culture: "atlantean", majorGod: "gaia", mapId: "islands", size: "normal",
    type: "escort", escortUnit: "atlantean-hero",
    briefing: [
      { speaker: "Gaia", text: "The earth remembers. Escort the hero across the strait; the sea will rise against you." },
      { speaker: BR, text: "Leviathans guard the channel. Keep the hero alive." },
    ],
    objectives: ["Escort the hero to the far island.", "Keep the hero alive.", "Destroy the enemy."],
    startHeroes: ["atlantean-hero"],
    enemyBosses: [{ defId: "leviathan", count: 1 }],
    enemyCulture: "atlantean",
  },
  {
    id: "a4", act: 4, title: "Skyfire", culture: "atlantean", majorGod: "kronos", mapId: "ghost-lake", size: "large",
    type: "survive", surviveSeconds: 420,
    briefing: [
      { speaker: AL, text: "Their siege line is at the lake. Hold for seven minutes while the evacuation finishes." },
      { speaker: KA, text: "Use Shockwave and Meteor well. The sky is our ally tonight." },
    ],
    objectives: ["Survive for 7 minutes.", "Keep the Town Center standing."],
    startHeroes: ["atlantean-hero"],
    enemyBosses: [{ defId: "atlantean-destroyer", count: 3 }, { defId: "promethean", count: 2 }],
    enemyCulture: "atlantean",
  },
  {
    id: "a5", act: 4, title: "Pantheon Clash", culture: "atlantean", majorGod: "oranos", mapId: "the-unknown", size: "giant",
    type: "wonder",
    briefing: [
      { speaker: "Oranos", text: "The last bastion of the old world. Raise a Wonder and let the Titans see what we are." },
      { speaker: AL, text: "Everything we have learned, friends — Greece, Egypt, the North, Atlantis. Now. Win." },
      { speaker: BR, text: "For the pantheon!" },
      { speaker: KA, text: "For everyone who ever looked up at the sky and wondered." },
    ],
    objectives: ["Build a Wonder.", "Keep it standing until the countdown ends.", "Destroy every enemy."],
    startHeroes: ["atlantean-hero", "greek-achilles", "egyptian-pharaoh", "norse-hersir"],
    startAge: "mythic",
    enemyCulture: "atlantean",
    enemyCount: 2,
    revealMap: true,
  },
];

export function missionById(id: string): Mission {
  const found = MISSIONS.find((m) => m.id === id);
  if (!found) throw new Error(`There is no mission "${id}".`);
  return found;
}

export const ACT_NAMES = ["Act I: Greece", "Act II: Egypt", "Act III: The Norse North", "Act IV: Atlantis"];
