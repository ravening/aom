/**
 * The campaign: an original story in four acts, one per culture, told by a
 * small band of heroes — Althea, Bromios and Kassandra — who travel between
 * the Greek islands, Egypt, the Norse north and finally Atlantis.
 * Each mission is plain data: map, culture, briefing dialogue, objectives and
 * its end condition.
 */
import type { MapSize } from "../data/setup";
import type { Age } from "../sim/player";
import type { TriggerDef } from "../sim/triggers";

export type MissionType = "conquest" | "escort" | "wonder" | "survive" | "roleplay";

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
  /** Closing cutscene lines played after a win, before the mission-end card. */
  readonly outro?: readonly BriefingLine[];
  readonly objectives: readonly string[];
  /** Survive missions: seconds between assault waves from the enemy town. */
  readonly waveEverySeconds?: number;
  /** Survive missions: escalating wave compositions (def ids), last one repeats. */
  readonly waveTiers?: readonly (readonly string[])[];
  /** Escort: this hero unit must survive the mission. */
  readonly escortUnit?: string;
  /** Survive: seconds the town must hold out against waves. */
  readonly surviveSeconds?: number;
  /** Boss enemies spawned at the mission's enemy town. */
  readonly enemyBosses?: readonly { defId: string; count: number }[];
  /** Extra heroes the player starts with (our campaign heroes). */
  readonly startHeroes?: readonly string[];
  /** Extra scripted units at the owner's start spot (e.g. the Trojan Horse). */
  readonly startUnits?: readonly { defId: string; count: number; owner?: number }[];
  /** Hand-placed buildings/props near an owner's start spot (dx east, dz south). */
  readonly placements?: readonly { kind: "building" | "prop"; defId: string; owner: number; dx: number; dz: number }[];
  readonly startAge?: Age;
  /** Mid-mission scripted beats, evaluated by the trigger engine. */
  readonly triggers?: readonly TriggerDef[];
  readonly enemyCulture?: string;
  readonly enemyCount?: number;
  readonly revealMap?: boolean;
  /** Hero-only/role-playing section: no economy, only the named party. */
  readonly heroOnly?: boolean;
  /** Role-playing objective: win when every unit of this def is gone. */
  readonly objectiveUnit?: string;
  /** Enemy major god (defaults to Zeus). */
  readonly enemyGod?: string;
  /** Compendium lore shown on the mission card. */
  readonly companion?: string;
  /** Resources granted to the player at mission start. */
  readonly startResources?: { readonly food?: number; readonly wood?: number; readonly gold?: number; readonly favor?: number };
}

const AL = "Althea";
const BR = "Bromios";
const KA = "Kassandra";

/** ["greek-hoplite", "greek-hoplite", ...] — keeps wave rosters compact. */
const rep = (id: string, n: number): string[] => Array.from({ length: n }, () => id);

export const MISSIONS: readonly Mission[] = [
  // ---- Act I: Greece ----
  {
    id: "g1", act: 1, title: "First Steps", culture: "greek", majorGod: "zeus", mapId: "acropolis", size: "small",
    type: "conquest",
    briefing: [
      { speaker: AL, text: "The old fishing village is under attack by raiders from the north. We take the field, friends." },
      { speaker: KA, text: "I have mapped the island. Their town is in the east — destroy it and the raids stop." },
    ],
    outro: [
      { speaker: AL, text: "The raiders are broken. But burning our fields was only the first move of something bigger." },
      { speaker: KA, text: "Their banners bore a gate with a claw through it. That sigil is older than Greece." },
    ],
    objectives: ["Build a Barracks and train soldiers.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-jason"],
    triggers: [
      {
        id: "g1-raid-warning",
        once: true,
        condition: { type: "timer", afterSeconds: 40 },
        actions: [
          { type: "dialogue", speaker: "Bromios", text: "More raiders crest the ridge — to arms, and keep Jason standing!" },
          { type: "giveResources", owner: 0, food: 100 },
        ],
      },
    ],
  },
  {
    id: "g2", act: 1, title: "The Wolf's Tooth", culture: "greek", majorGod: "hades", mapId: "anatolia", size: "small",
    type: "conquest",
    briefing: [
      { speaker: BR, text: "These hills hide a cult that worships a great wolf. Hades himself watches over us tonight." },
      { speaker: AL, text: "Their shamans raise the dead. Strike before their shades grow." },
    ],
    outro: [
      { speaker: BR, text: "The cult scattered — but their dead warned us. Something under Kronos's mountain is waking." },
      { speaker: AL, text: "Then we sail east and follow the claw. The sea is ours now, friends." },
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
    outro: [
      { speaker: KA, text: "Their fleet is wreckage. And look — the tide carried their charts to us. A sunken gate, past Egypt." },
      { speaker: AL, text: "Egypt it is. Ra's sun will light the way." },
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
    outro: [
      { speaker: BR, text: "The ships came at dawn — every soul on the beach is saved. Ephyra held because you held." },
      { speaker: AL, text: "Rest while you can. The Senator's scouts begged word from the central hill..." },
    ],
    objectives: ["Survive the assault for 5 minutes.", "Keep the Town Center standing."],
    startHeroes: ["greek-ajax", "greek-heracles"],
    enemyBosses: [{ defId: "cyclops", count: 2 }],
    waveEverySeconds: 45,
    waveTiers: [
      [...rep("norse-berserk", 4)],
      [...rep("norse-berserk", 4), ...rep("norse-throwing-axeman", 3)],
      [...rep("norse-berserk", 5), ...rep("norse-throwing-axeman", 3), ...rep("norse-raiding-cavalry", 2)],
      [...rep("norse-berserk", 5), ...rep("norse-throwing-axeman", 4), "cyclops"],
      [...rep("norse-berserk", 6), ...rep("norse-throwing-axeman", 4), ...rep("cyclops", 2)],
    ],
  },
  {
    id: "g5", act: 1, title: "The Titan's Shadow", culture: "greek", majorGod: "hades", mapId: "king-of-the-hill", size: "normal",
    type: "escort", escortUnit: "greek-achilles",
    briefing: [
      { speaker: KA, text: "A Titan-scion guards the central hill. Achilles must take it — and must live to do it." },
      { speaker: "Achilles", text: "Then watch me, friends. I do not fall twice." },
    ],
    outro: [
      { speaker: "Achilles", text: "The hill is ours. But my dreams are full of stone giants marching out of the sea." },
      { speaker: KA, text: "Then we follow the claw south — to Egypt, and whatever sleeps beneath the Nile." },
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
    outro: [
      { speaker: AL, text: "The rival nome yields. In their temple we found a drowned gate carved in a single stone." },
      { speaker: KA, text: "It points downriver — toward a marsh the priests will not name." },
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
    outro: [
      { speaker: BR, text: "Monuments raised, dead quieted. Isis smiles on this band, I swear it." },
      { speaker: AL, text: "Quiet, yes. But the river-hunger grows. The marsh is calling." },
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
    outro: [
      { speaker: "Set", text: "The pass is open, little Pharaoh. What waits below my desert is older than my grudges." },
      { speaker: AL, text: "He lets us pass? Gods help us — the Delta is next." },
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
    outro: [
      { speaker: AL, text: "Serpents turned back, granary standing. The priests say the marsh breathed... and held its breath." },
      { speaker: KA, text: "One gate-stone remains. It lies west — where the greeks built their wonder-ground." },
    ],
    objectives: ["Survive for 6 minutes.", "Keep the Town Center standing."],
    startHeroes: ["egyptian-pharaoh"],
    enemyBosses: [{ defId: "petsuchos", count: 2 }, { defId: "scorpion-man", count: 1 }],
    waveEverySeconds: 50,
    waveTiers: [
      [...rep("egyptian-spearman", 4)],
      [...rep("egyptian-spearman", 4), ...rep("egyptian-slinger", 3)],
      [...rep("egyptian-spearman", 5), ...rep("egyptian-slinger", 3), "petsuchos"],
      [...rep("egyptian-spearman", 5), ...rep("egyptian-slinger", 4), "scorpion-man"],
      [...rep("egyptian-spearman", 6), ...rep("egyptian-slinger", 4), ...rep("petsuchos", 2), "scorpion-man"],
    ],
    enemyCulture: "egyptian",
  },
  {
    id: "e5", act: 2, title: "Son of Osiris", culture: "egyptian", majorGod: "isis", mapId: "megalopolis", size: "large",
    type: "wonder",
    briefing: [
      { speaker: "Isis", text: "Build a Wonder, child of the Nile, and keep it standing. Osiris himself will judge you." },
      { speaker: AL, text: "A Wonder needs a thousand wood and a hundred favor. Begin now." },
    ],
    outro: [
      { speaker: "Isis", text: "Your Wonder stands beneath my judgment, and finds favor. Osiris witnesses the band's oath." },
      { speaker: AL, text: "Then north, friends. If a gate sleeps anywhere, it sleeps under northern ice." },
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
    outro: [
      { speaker: BR, text: "Longships burning, hall in our hands. Odin provides — loud, as ever." },
      { speaker: KA, text: "The frozen road leads inland. The dwarves' gold will pay for our war." },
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
    outro: [
      { speaker: AL, text: "The glacier mine is ours, and dwarves march beside us now." },
      { speaker: BR, text: "Let giants come. Thor's road is open, and I aim to walk it swinging." },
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
    outro: [
      { speaker: "Loki", text: "The signal fire burns! My gift, prettily wrapped. Do try not to die before the fun starts." },
      { speaker: KA, text: "Ragnarok's eve is nearly upon him. The hall must hold — all of it." },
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
    outro: [
      { speaker: AL, text: "The world-tree shielded us. Seven minutes that felt like ages — and we are still here." },
      { speaker: BR, text: "Still here, still swinging. Now bring me that dragon." },
    ],
    objectives: ["Survive for 7 minutes.", "Keep the Town Center standing."],
    startHeroes: ["norse-hersir", "norse-godi"],
    enemyBosses: [{ defId: "fire-giant", count: 2 }, { defId: "mountain-giant", count: 1 }, { defId: "fenris-wolf", count: 4 }],
    waveEverySeconds: 55,
    waveTiers: [
      [...rep("norse-berserk", 4), ...rep("fenris-wolf", 2)],
      [...rep("norse-berserk", 5), ...rep("norse-throwing-axeman", 3), "mountain-giant"],
      [...rep("norse-berserk", 5), ...rep("fenris-wolf", 3), "fire-giant"],
      [...rep("norse-berserk", 6), ...rep("norse-throwing-axeman", 4), ...rep("fenris-wolf", 4), ...rep("fire-giant", 2), "mountain-giant"],
    ],
    enemyCulture: "norse",
  },
  {
    id: "n5", act: 3, title: "The Dragon Nidhogg", culture: "norse", majorGod: "thor", mapId: "sea-of-worms", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: KA, text: "A dragon circles the islets. Lure it into range of our towers, then end it." },
      { speaker: AL, text: "Bring the dragon ship. Thor's wrath rides with us." },
    ],
    outro: [
      { speaker: KA, text: "Nidhogg falls! And from its hoard — a map-star chart to a drowned city west of the world." },
      { speaker: AL, text: "Atlantis. The claw, the gate, the Titan. Everything converges there." },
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
    outro: [
      { speaker: BR, text: "Citizens with bronze blades — tough as the sea itself. Their gate-wardens ring a drowned gate." },
      { speaker: AL, text: "Kronos walks this place. We take the gate apart before he finishes waking." },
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
    outro: [
      { speaker: KA, text: "Their Titan is stone again. But it rose once — it can rise commanded, or not at all." },
      { speaker: AL, text: "Then we raise our own. Gaia's earth, witness us." },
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
    outro: [
      { speaker: "Gaia", text: "The strait is crossed and the deep withdraws. I remember every drowned road, child." },
      { speaker: BR, text: "One lake. One siege line. Whatever they've got, it comes at us there — hold the shore." },
    ],
    objectives: ["Build a Dock and a Transport ship, and load the hero aboard.", "Escort the hero to the far island.", "Keep the hero alive.", "Destroy the enemy."],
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
    outro: [
      { speaker: AL, text: "The lake is ours, skyfire spent. Tomorrow we end this — all four lands, one band." },
      { speaker: KA, text: "The Wonder ground awaits. Raise it, and the Titans themselves must look up." },
    ],
    objectives: ["Survive for 7 minutes.", "Keep the Town Center standing."],
    startHeroes: ["atlantean-hero"],
    enemyBosses: [{ defId: "atlantean-destroyer", count: 3 }, { defId: "promethean", count: 2 }],
    waveEverySeconds: 55,
    waveTiers: [
      [...rep("atlantean-lancer", 4)],
      [...rep("atlantean-lancer", 6), "promethean"],
      [...rep("atlantean-lancer", 6), ...rep("atlantean-destroyer", 2), "promethean"],
      [...rep("atlantean-lancer", 8), ...rep("atlantean-destroyer", 3), ...rep("promethean", 2)],
    ],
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
    outro: [
      { speaker: "Oranos", text: "The old world kneels to no Titan. Your Wonder stands, little band of oath-breakers." },
      { speaker: AL, text: "Greece taught us the sea. Egypt, the sun. The North, defiance." },
      { speaker: BR, text: "And Atlantis taught us the sky. Pantheon — clashed, and won." },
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
