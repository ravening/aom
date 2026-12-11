/**
 * The Golden Gift, The New Atlantis and Learn to Play — three smaller
 * campaigns on the same machinery. Beats follow the originals' structure;
 * all dialogue is original.
 */
import type { Mission } from "./missions";

const rep = (id: string, n: number): string[] => Array.from({ length: n }, () => id);
const BK = "Brokk";
const EI = "Eitri";
const KA = "Kastor";

export const GOLDEN_GIFT: readonly Mission[] = [
  {
    id: "gg-1", act: 1, title: "Brokk's Journey", culture: "norse", majorGod: "thor", mapId: "tundra", size: "normal",
    type: "wonder", startAge: "heroic",
    briefing: [
      { speaker: BK, text: "Freyr wants a golden boar that runs without touching the ground. Eitri will build his — I will build mine better, and first." },
      { speaker: EI, text: "Raise your Wonder-boar and keep it standing, brother. Loser buys the mead, and the tavern." },
    ],
    outro: [
      { speaker: BK, text: "Mine runs! It runs, it shines, it — Eitri, stop laughing and look at it run." },
    ],
    objectives: ["Build a Wonder: the mechanical boar.", "Keep it standing until the countdown ends."],
    startHeroes: ["norse-brokk"],
    companion: "Brokk and Eitri, the dwarven smiths, once wagered their heads on who could forge finer treasures for the gods.",
  },
  {
    id: "gg-2", act: 1, title: "Eitri's Journey", culture: "norse", majorGod: "odin", mapId: "midgard", size: "normal",
    type: "escort", escortUnit: "norse-eitri",
    briefing: [
      { speaker: EI, text: "Brokk's boar runs. Mine will fly, leap, and outshine his — but first I must carry the spring-heart across the clans' road." },
      { speaker: BK, text: "Walk with my brother, heroes. If his boar flies, I want witnesses anyway." },
    ],
    outro: [
      { speaker: EI, text: "The spring-heart is seated. Watch the sky, brother. Watch it well." },
    ],
    objectives: ["Escort Eitri and the spring-heart home.", "Keep Eitri alive.", "Destroy the enemy Town Center."],
    startHeroes: ["norse-eitri", "norse-brokk"],
    enemyCulture: "norse",
  },
  {
    id: "gg-3", act: 1, title: "Fight at the Forge", culture: "norse", majorGod: "thor", mapId: "tundra", size: "normal",
    type: "survive", surviveSeconds: 360, waveEverySeconds: 50,
    waveTiers: [
      [...rep("norse-berserk", 4)],
      [...rep("norse-berserk", 5), ...rep("norse-throwing-axeman", 3)],
      [...rep("norse-berserk", 5), ...rep("norse-throwing-axeman", 3), "frost-giant"],
      [...rep("norse-berserk", 6), ...rep("norse-throwing-axeman", 4), ...rep("frost-giant", 2)],
    ],
    briefing: [
      { speaker: BK, text: "Loki's creatures smell the prize and come for the forge. Hold my brother's anvil for six minutes!" },
      { speaker: EI, text: "Giants, Brother. You do know how to invite a crowd." },
    ],
    outro: [
      { speaker: EI, text: "The forge stands, the boars are finished, and Loki — for once — is quiet. Suspiciously quiet." },
    ],
    objectives: ["Defend the forge for six minutes.", "Keep the Town Center standing."],
    startHeroes: ["norse-brokk", "norse-eitri"],
    enemyCulture: "norse",
    enemyGod: "loki",
  },
  {
    id: "gg-4", act: 1, title: "Loki's Temples", culture: "norse", majorGod: "odin", mapId: "alfheim", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: "Loki", text: "Two boars, two smiths, and one trickster loose in the temples. Come and fetch your prize, if you can find it." },
      { speaker: BK, text: "Temples, trickery, and my brother's flying boar. End this, heroes — carefully." },
    ],
    outro: [
      { speaker: EI, text: "Freyr's gift is won, Loki is mocked, and Brokk owes me a round. A perfect contest." },
    ],
    objectives: ["Storm Loki's temples and seize the prize.", "Destroy the enemy Town Center."],
    startHeroes: ["norse-brokk", "norse-eitri"],
    enemyBosses: [{ defId: "folstag", count: 1 }],
    enemyCulture: "norse",
    enemyGod: "loki",
  },
];

export const NEW_ATLANTIS: readonly Mission[] = [
  {
    id: "na-1", act: 1, title: "A Lost People", culture: "atlantean", majorGod: "gaia", mapId: "archipelago", size: "normal",
    type: "survive", surviveSeconds: 300, waveEverySeconds: 50,
    waveTiers: [
      [...rep("atlantean-lancer", 4)],
      [...rep("atlantean-lancer", 5), ...rep("atlantean-kataskopos", 3)],
      [...rep("atlantean-lancer", 6), ...rep("promethean", 2)],
      [...rep("atlantean-lancer", 7), ...rep("promethean", 3), "behemoth"],
    ],
    briefing: [
      { speaker: KA, text: "My father's city sleeps under the waves, and my people camp on a cold island with soldiers for neighbours. Hold the camp, Atlanteans." },
      { speaker: "Theris", text: "Kastor, the scouts report Titans walking the far shore. We hold, or we are a story told by gulls." },
    ],
    outro: [
      { speaker: KA, text: "We hold. A stranger washed ashore fears no storm — and asks to see our temple. I do not like strangers who fear nothing." },
    ],
    objectives: ["Defend the Atlantean colony for five minutes.", "Keep the Town Center standing."],
    startHeroes: ["atlantean-kastor"],
    companion: "Kastor, son of Arkantos, leads Atlantis's survivors into a exile none of them chose.",
  },
  {
    id: "na-2", act: 1, title: "A Strange Visitor", culture: "atlantean", majorGod: "gaia", mapId: "islands", size: "normal",
    type: "escort", escortUnit: "atlantean-kastor",
    briefing: [
      { speaker: KA, text: "The stranger knows my father's name and my city's drowned streets. He offers a Titan Gate. I offer him an escort — and my spear, if needed." },
      { speaker: "Theris", text: "Walk him to the temple, Kastor. Keep your hand near your sword." },
    ],
    outro: [
      { speaker: KA, text: "He speaks of a Titan's gift. My father's warning rings in my ears: gifts from strangers are debts." },
    ],
    objectives: ["Escort Kastor and the stranger to the temple.", "Keep Kastor alive.", "Destroy the enemy Town Center."],
    startHeroes: ["atlantean-kastor"],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "na-3", act: 1, title: "The Lost City", culture: "atlantean", majorGod: "oranos", mapId: "mediterranean", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: KA, text: "Sikyos. A city that claims Atlantis for its own, with temples built on stolen charts. We take it back for my people." },
      { speaker: "Theris", text: "They fly a titan's banner now, Kastor. So be it — we fly my father's." },
    ],
    outro: [
      { speaker: KA, text: "The city yields. But the titan banners in its harbour were sewn by hands that knew my father's fleet." },
    ],
    objectives: ["Reclaim Sikyos for the Atlanteans.", "Destroy the enemy Town Center."],
    startHeroes: ["atlantean-kastor"],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "na-4", act: 1, title: "Betrayal at Sikyos", culture: "atlantean", majorGod: "kronos", mapId: "megalopolis", size: "normal",
    type: "roleplay", heroOnly: true, objectiveUnit: "gargarensis", revealMap: true,
    briefing: [
      { speaker: KA, text: "The stranger's true face — the warlord who killed my father's peace. He wears my city's stolen banner. End him in the streets." },
      { speaker: "Gargarensis", text: "Little Kastor. Your father built me a door; I merely walked through it. Come and shut it, if you can." },
    ],
    outro: [
      { speaker: KA, text: "He falls — and smiles falling. 'The gates are already open,' he says. Father help us all." },
    ],
    objectives: ["Fight through Sikyos with Kastor's party.", "Destroy Gargarensis."],
    startHeroes: ["atlantean-kastor", "greek-arkantos"],
    enemyBosses: [{ defId: "gargarensis", count: 1 }, { defId: "kemsyt", count: 1 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "na-5", act: 2, title: "Cerberus", culture: "atlantean", majorGod: "gaia", mapId: "ghost-lake", size: "normal",
    type: "roleplay", heroOnly: true, objectiveUnit: "fenris-wolf", revealMap: true,
    briefing: [
      { speaker: KA, text: "Cerberus guards the road below, three heads and no mercy. My father's road ends here — I walk it for him." },
      { speaker: "Theris", text: "Then walk it armed. The hound smells failure from a mile off." },
    ],
    outro: [
      { speaker: KA, text: "Cerberus sleeps. The road below is open — and something enormous is looking up it." },
    ],
    objectives: ["Face Cerberus with Kastor's party.", "Destroy the three-headed hound."],
    startHeroes: ["atlantean-kastor", "atlantean-hero", "greek-arkantos"],
    enemyBosses: [{ defId: "fenris-wolf", count: 1 }, { defId: "troll", count: 1 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "na-6", act: 2, title: "The Edge of the World", culture: "atlantean", majorGod: "oranos", mapId: "vinlandsaga", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: KA, text: "The Titans walk at the world's edge, and my people walk with swords drawn toward them. We sail to see the truth with our own eyes." },
      { speaker: "Theris", text: "Bring back the truth, Kastor. Even if the truth has teeth." },
    ],
    outro: [
      { speaker: KA, text: "Titans. Real ones, marching. Father, what were you warning me about in every dream?" },
    ],
    objectives: ["Sail to the edge of the world.", "Destroy the enemy Town Center."],
    startHeroes: ["atlantean-kastor"],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "na-7", act: 2, title: "The Call of Kronos", culture: "atlantean", majorGod: "kronos", mapId: "elysium", size: "large",
    type: "wonder", startAge: "mythic",
    briefing: [
      { speaker: "Kronos", text: "Raise the gate-stone, little admiral's son. My children walk when cities burn bright enough." },
      { speaker: KA, text: "We raise a Titan of our own — not to serve him. To face him." },
    ],
    outro: [
      { speaker: KA, text: "Our Titan stands. Kronos's voice thins like smoke over water. The war of Titans begins at dawn." },
    ],
    objectives: ["Raise a Wonder and a Titan Gate.", "Keep the Wonder standing."],
    startHeroes: ["atlantean-kastor"],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "na-8", act: 2, title: "Rampage", culture: "atlantean", majorGod: "gaia", mapId: "elysium", size: "large",
    type: "survive", surviveSeconds: 420, waveEverySeconds: 55,
    waveTiers: [
      [...rep("atlantean-lancer", 5), "promethean"],
      [...rep("atlantean-lancer", 6), ...rep("promethean", 2), "titan"],
      [...rep("atlantean-lancer", 7), ...rep("promethean", 3), ...rep("titan", 2)],
      [...rep("atlantean-lancer", 8), ...rep("promethean", 3), ...rep("titan", 2), "behemoth"],
    ],
    briefing: [
      { speaker: KA, text: "The Titans rampage through our valleys. Every wave you break buys another village its dawn." },
      { speaker: "Theris", text: "Hold the high ground, Kastor. Gaia herself holds her breath." },
    ],
    outro: [
      { speaker: KA, text: "The valleys quiet. But a traitor's hand raised those Titans — and hands can be found." },
    ],
    objectives: ["Survive the Titans' rampage for seven minutes.", "Keep the Town Center standing."],
    startHeroes: ["atlantean-kastor"],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "na-9", act: 3, title: "Atlantis Betrayed", culture: "atlantean", majorGod: "oranos", mapId: "archipelago", size: "normal",
    type: "roleplay", heroOnly: true, objectiveUnit: "kemsyt", revealMap: true,
    briefing: [
      { speaker: KA, text: "Kemsyt again — Set's jackal, wearing Gargarensis's chain. My father's old enemy serves the Titans now. Cut the chain." },
      { speaker: "Theris", text: "End him, Kastor, and the betrayal ends with him." },
    ],
    outro: [
      { speaker: KA, text: "Kemsyt falls. What remains is one war, one city, and one father watching from the stars." },
    ],
    objectives: ["Fight through the betrayed city.", "Destroy Kemsyt."],
    startHeroes: ["atlantean-kastor", "greek-arkantos", "atlantean-hero"],
    enemyBosses: [{ defId: "kemsyt", count: 1 }, { defId: "gargarensis", count: 1 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "na-10", act: 3, title: "The War Begins", culture: "atlantean", majorGod: "kronos", mapId: "megalopolis", size: "large",
    type: "conquest", startAge: "heroic",
    briefing: [
      { speaker: KA, text: "Atlantis rises — every exile, every sail, every citizen with a bronze blade. The war for our home begins today." },
      { speaker: "Theris", text: "For Atlantis, Kastor. For your father." },
    ],
    outro: [
      { speaker: KA, text: "The first city is ours. The Titans gather for the last war of the age." },
    ],
    objectives: ["Lead the Atlanteans into war.", "Destroy the enemy Town Center."],
    startHeroes: ["atlantean-kastor"],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "na-11", act: 3, title: "The Titans Awaken", culture: "atlantean", majorGod: "gaia", mapId: "the-unknown", size: "giant",
    type: "conquest", startAge: "mythic",
    briefing: [
      { speaker: "Gaia", text: "My children wake, Kastor. Turn their wrath toward the chains, not the valleys." },
      { speaker: KA, text: "Then we wake ours too. Titan for Titan — let the old world watch." },
    ],
    outro: [
      { speaker: KA, text: "Titan for Titan, the sky held. One last gate remains — and one last warlord behind it." },
    ],
    objectives: ["Raise a Titan through the Titan Gate.", "Destroy the enemy before theirs finishes."],
    startHeroes: ["atlantean-kastor"],
    enemyBosses: [{ defId: "titan", count: 1 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
    revealMap: true,
  },
  {
    id: "na-12", act: 3, title: "War of the Titans", culture: "atlantean", majorGod: "oranos", mapId: "elysium", size: "giant",
    type: "conquest", startAge: "mythic", revealMap: true,
    briefing: [
      { speaker: KA, text: "Father, watch. Your son gives Atlantis back its sky. Titans take the field — and this time, the field is ours." },
      { speaker: "Athena", text: "Rise, Kastor. What your father began in dreams, you finish in daylight." },
    ],
    outro: [
      { speaker: KA, text: "The Titans kneel, the gates close, and Atlantis breathes. Father — we kept your city. We kept it all." },
    ],
    objectives: ["Win the War of the Titans.", "Destroy every enemy."],
    startHeroes: ["atlantean-kastor", "greek-arkantos"],
    enemyBosses: [{ defId: "titan", count: 1 }, { defId: "gargarensis", count: 1 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
    companion: "Kastor finished what Arkantos began: a free Atlantis, standing under its own sky.",
  },
];

export const LEARN_TO_PLAY: readonly Mission[] = [
  {
    id: "ltp-1", act: 1, title: "First Harvest", culture: "greek", majorGod: "zeus", mapId: "acropolis", size: "small",
    type: "survive", surviveSeconds: 120,
    briefing: [
      { speaker: "Narrator", text: "Every legend begins with hungry people. Send villagers to berries, trees and gold — food first, so no one starves." },
      { speaker: "Narrator", text: "Watch the numbers at the top. When a worker returns laden, your stores grow. That is the whole secret of cities." },
    ],
    outro: [
      { speaker: "Narrator", text: "Full bellies, full carts. Next: soldiers, because the world rarely applauds a harvest." },
    ],
    objectives: ["Gather food, wood and gold with your villagers.", "Survive two minutes while you learn."],
    triggers: [
      {
        id: "ltp1-tip",
        once: true,
        condition: { type: "timer", afterSeconds: 30 },
        actions: [{ type: "dialogue", speaker: "Narrator", text: "Right-click a tree, bush or gold mine with villagers selected. They gather, carry, and return on their own." }],
      },
    ],
  },
  {
    id: "ltp-2", act: 1, title: "First Soldiers", culture: "greek", majorGod: "zeus", mapId: "acropolis", size: "small",
    type: "conquest",
    briefing: [
      { speaker: "Narrator", text: "Build a Barracks with your workers, then train Hoplites. Infantry beat cavalry, cavalry beat archers, archers beat infantry." },
      { speaker: "Narrator", text: "Right-click the enemy town — or select soldiers and press them into battle — to end the lesson." },
    ],
    outro: [
      { speaker: "Narrator", text: "An army, a town, and a lesson learned. One mystery remains: whose voice answers prayers?" },
    ],
    objectives: ["Build a Barracks and train soldiers.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-jason"],
    triggers: [
      {
        id: "ltp2-tip",
        once: true,
        condition: { type: "timer", afterSeconds: 45 },
        actions: [{ type: "dialogue", speaker: "Narrator", text: "Houses hold more people. If training greys out, build another house beside your Town Center." }],
      },
    ],
  },
  {
    id: "ltp-3", act: 1, title: "Gifts of the Gods", culture: "greek", majorGod: "zeus", mapId: "anatolia", size: "small",
    type: "conquest", startAge: "classical",
    briefing: [
      { speaker: "Narrator", text: "Advance through your Town Center and choose a minor god. Each grants a god power and myth units — Zeus's Bolt ends arguments from the sky." },
      { speaker: "Narrator", text: "Villagers praying at a Temple earn Zeus favour fastest. Then spend the gift when the enemy gathers." },
    ],
    outro: [
      { speaker: "Narrator", text: "Economy, army, gods — the three threads of every victory. The legends are yours to write now." },
    ],
    objectives: ["Choose a minor god and use a god power.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-jason"],
    enemyCulture: "norse",
  },
];
