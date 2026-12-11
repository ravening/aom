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

// ---- Tale of the Dragon (the Chinese campaign) ----
const SW = "Shen Wei";

export const TALE_OF_THE_DRAGON: readonly Mission[] = [
  {
    id: "td-1", act: 1, title: "Dragon's Wake", culture: "chinese", majorGod: "shennong", mapId: "anatolia", size: "small",
    type: "survive", surviveSeconds: 240, waveEverySeconds: 50,
    waveTiers: [
      [...rep("chinese-dao-infantry", 4)],
      [...rep("chinese-dao-infantry", 4), ...rep("chinese-chu-ko-nu", 3)],
      [...rep("chinese-dao-infantry", 5), ...rep("chinese-chu-ko-nu", 3), "pixiu"],
      [...rep("chinese-dao-infantry", 6), ...rep("chinese-fire-lancer", 2), "pixiu"],
    ],
    briefing: [
      { speaker: SW, text: "The river stank of sulfur this morning, and the village bells rang themselves. Rebels with demon banners test our walls." },
      { speaker: "Shennong", text: "Hold the granaries, General. A hungry army is a loyal one — feed the people first, fight second." },
    ],
    outro: [
      { speaker: SW, text: "The rebels break. But their banner bears a dragon that drinks the sun — that is no rebel's mark." },
    ],
    objectives: ["Defend the villages for four minutes.", "Keep the Town Center standing."],
    startHeroes: ["chinese-shenwei"],
    companion: "General Shen Wei serves the Emperor of China. The dragon Zhulong's awakening stirs every river and restless dead in the land.",
  },
  {
    id: "td-2", act: 1, title: "The Fallen Village", culture: "chinese", majorGod: "zhulong", mapId: "river-nile", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: SW, text: "A village on the river bends has fallen to the hopping dead. Jiangshi walk its streets at dusk. End them." },
      { speaker: "Zhulong", text: "The dead walk because the dragon stirs them, General. March, and still the river." },
    ],
    outro: [
      { speaker: SW, text: "The village breathes again. The jiangshi answer to a voice out of Kunlun — we march there next." },
    ],
    objectives: ["Free the fallen village.", "Destroy the enemy Town Center."],
    startHeroes: ["chinese-shenwei", "chinese-hero"],
    enemyBosses: [{ defId: "jiangshi", count: 2 }],
  },
  {
    id: "td-3", act: 1, title: "River of Spirits", culture: "chinese", majorGod: "shennong", mapId: "marsh", size: "normal",
    type: "escort", escortUnit: "chinese-shenwei",
    briefing: [
      { speaker: SW, text: "The spirit river floods its banks, and every drowned ghost walks. Escort me to the shrine bridge, and keep my blade arm free." },
      { speaker: "Mei Lin", text: "I chart the floods, General. You chart a course through the ghosts." },
    ],
    outro: [
      { speaker: SW, text: "The bridge holds. The spirits bow as we pass — they remember who keeps faith with the dead." },
    ],
    objectives: ["Escort Shen Wei to the shrine bridge.", "Keep Shen Wei alive.", "Destroy the enemy Town Center."],
    startHeroes: ["chinese-shenwei", "chinese-hero"],
    enemyBosses: [{ defId: "jiangshi", count: 2 }],
  },
  {
    id: "td-4", act: 2, title: "Demons at the Gate", culture: "chinese", majorGod: "sun-wukong", mapId: "ghost-lake", size: "normal",
    type: "survive", surviveSeconds: 300, waveEverySeconds: 50,
    waveTiers: [
      [...rep("chinese-dao-infantry", 5)],
      [...rep("chinese-dao-infantry", 5), ...rep("chinese-halberdier", 3)],
      [...rep("chinese-dao-infantry", 6), ...rep("chinese-chu-ko-nu", 4), "jiangshi"],
      [...rep("chinese-dao-infantry", 6), ...rep("chinese-fire-lancer", 2), ...rep("jiangshi", 2)],
    ],
    briefing: [
      { speaker: SW, text: "Demons crowd the Kunlun gate like flies on honey. Hold it five minutes while the wardens seal the inner door." },
      { speaker: "Sun Wukong", text: "Ha! A gate, a demon, and a general. My favourite kind of afternoon. Hold it, Shen Wei!" },
    ],
    outro: [
      { speaker: SW, text: "The gate holds — barely. Beyond it, the trials begin, and grander beasts than jiangshi guard the road." },
    ],
    objectives: ["Hold the Kunlun gate for five minutes.", "Keep the Town Center standing."],
    startHeroes: ["chinese-shenwei"],
    enemyBosses: [{ defId: "pixiu", count: 1 }],
  },
  {
    id: "td-5", act: 2, title: "The Kunlun Trials", culture: "chinese", majorGod: "zhulong", mapId: "elysium", size: "normal",
    type: "roleplay", heroOnly: true, objectiveUnit: "zuolong", revealMap: true,
    briefing: [
      { speaker: SW, text: "Zuolong, the ancestor dragon, waits at the summit. No army climbs Kunlun — only champions. We climb." },
      { speaker: "Zuolong", text: "Little general, you reek of mortal sweat and borrowed courage. Earn the summit or feed the clouds." },
    ],
    outro: [
      { speaker: SW, text: "The dragon kneels and calls me brother. Zhulong's own kin contests his waking — the empire may yet be saved." },
    ],
    objectives: ["Face the trial champions with a hero party.", "Defeat Zuolong."],
    startHeroes: ["chinese-shenwei", "chinese-hero", "chinese-hero"],
    enemyBosses: [{ defId: "zuolong", count: 1 }, { defId: "fenghuang", count: 1 }],
    companion: "At Kunlun's summit the ancestor dragon Zuolong judges who may speak for Heaven. Shen Wei passed the trial by refusing to kneel.",
  },
  {
    id: "td-6", act: 2, title: "Army of Jade", culture: "chinese", majorGod: "sun-wukong", mapId: "megalopolis", size: "normal",
    type: "conquest", startAge: "heroic",
    briefing: [
      { speaker: SW, text: "The Emperor's jade army — terracotta soldiers who wake when drums beat — marches under rebel banners. Break the drummers first." },
      { speaker: "Mei Lin", text: "Their drums carry three valleys, General. Our crossbows carry further. Almost." },
    ],
    outro: [
      { speaker: SW, text: "The jade army sleeps in its pits again. Westward now — the fleet must sail before the dragon wakes the sea." },
    ],
    objectives: ["Break the jade army.", "Destroy the enemy Town Center."],
    startHeroes: ["chinese-shenwei", "chinese-hero"],
    enemyCulture: "egyptian",
    enemyGod: "set",
  },
  {
    id: "td-7", act: 3, title: "The Sunken Fleet", culture: "chinese", majorGod: "zhulong", mapId: "mediterranean", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: SW, text: "Zhulong's servants sank the imperial fleet to starve the coast. Build dragon ships. Burn theirs. Raise the blockade." },
      { speaker: "Mei Lin", text: "Fire ships, General — the river remembers who taught it to burn." },
    ],
    outro: [
      { speaker: SW, text: "The blockade breaks. But the sea itself rises behind their wreckage — Zhulong wakes in earnest now." },
    ],
    objectives: ["Raise a fleet and break the blockade.", "Destroy the enemy Town Center."],
    startHeroes: ["chinese-shenwei"],
    enemyCulture: "chinese",
    enemyGod: "zhulong",
  },
  {
    id: "td-8", act: 3, title: "Wrath of Zhulong", culture: "chinese", majorGod: "sun-wukong", mapId: "the-unknown", size: "large",
    type: "survive", surviveSeconds: 420, waveEverySeconds: 55,
    waveTiers: [
      [...rep("chinese-dao-infantry", 6), ...rep("chinese-chu-ko-nu", 4)],
      [...rep("chinese-dao-infantry", 6), ...rep("chinese-fire-lancer", 2), "fenghuang"],
      [...rep("chinese-halberdier", 6), ...rep("chinese-chu-ko-nu", 4), ...rep("fenghuang", 2)],
      [...rep("chinese-dao-infantry", 7), ...rep("chinese-war-chariot", 2), ...rep("fenghuang", 2), "zuolong"],
    ],
    briefing: [
      { speaker: SW, text: "Zhulong himself marches on the capital valley. Hold seven minutes while the wardens finish the sealing rite." },
      { speaker: "Sun Wukong", text: "Seven minutes against a dragon god! Ha — I did that before breakfast, once. Hold it, Shen Wei!" },
    ],
    outro: [
      { speaker: SW, text: "The rite completes as his shadow breaks over the ridge. One dawn remains to end him." },
    ],
    objectives: ["Survive Zhulong's assault for seven minutes.", "Keep the Town Center standing."],
    startHeroes: ["chinese-shenwei", "chinese-hero"],
    enemyCulture: "chinese",
    enemyGod: "zhulong",
  },
  {
    id: "td-9", act: 3, title: "The Dragon's Rest", culture: "chinese", majorGod: "zhulong", mapId: "elysium", size: "giant",
    type: "conquest", startAge: "mythic", revealMap: true,
    briefing: [
      { speaker: SW, text: "At the world's edge Zhulong coils around the sun. We do not kill a god today, friends. We remind him why he sleeps." },
      { speaker: "Zuolong", text: "Go, little general. Speak for Heaven, and strike true." },
    ],
    outro: [
      { speaker: SW, text: "The dragon sleeps, and the rivers run clear. China wakes to a quiet morning — and so do I." },
    ],
    objectives: ["End Zhulong's waking at the world's edge.", "Destroy every enemy."],
    startHeroes: ["chinese-shenwei", "chinese-hero"],
    enemyBosses: [{ defId: "zuolong", count: 1 }, { defId: "kua-fu", count: 1 }],
    enemyCulture: "chinese",
    enemyGod: "zhulong",
    companion: "Zhulong, the torch dragon, holds up the sky with his breath. Shen Wei's victory let the dragon rest — and the empire breathe.",
  },
];

// ---- Pillars of the Gods: hold the pillars between the worlds ----
export const PILLARS_OF_THE_GODS: readonly Mission[] = [
  {
    id: "pg-1", act: 1, title: "The First Pillar", culture: "greek", majorGod: "zeus", mapId: "acropolis", size: "normal",
    type: "survive", surviveSeconds: 300, waveEverySeconds: 50,
    waveTiers: [
      [...rep("greek-hoplite", 4)],
      [...rep("greek-hoplite", 4), ...rep("greek-toxotes", 3)],
      [...rep("greek-hoplite", 5), ...rep("greek-hippeus", 2), "cyclops"],
    ],
    briefing: [
      { speaker: "Athena", text: "The first pillar stands on this hill, and the things below it have started to knock. Hold it, little champions." },
      { speaker: "Arkantos", text: "Five minutes, friends. Whatever knocks, knock back." },
    ],
    outro: [
      { speaker: "Athena", text: "The pillar sings. Nine more stand between the worlds — north, south, and the dragon's shore." },
    ],
    objectives: ["Hold the first pillar for five minutes.", "Keep the Town Center standing."],
    startHeroes: ["greek-arkantos"],
  },
  {
    id: "pg-2", act: 1, title: "Pine and Stone", culture: "norse", majorGod: "odin", mapId: "alfheim", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: "Reginleif", text: "The second pillar roots in pine country, and giants test its stones. Drive them off, northerners." },
      { speaker: "Brokk", text: "Pillars, giants, and Thor's temper. A fine holiday." },
    ],
    outro: [
      { speaker: "Reginleif", text: "The pillar holds. The knocking moves — south, now, where the river bends." },
    ],
    objectives: ["Clear the giants from the second pillar.", "Destroy the enemy Town Center."],
    startHeroes: ["norse-reginleif", "norse-brokk"],
    enemyCulture: "norse",
    enemyGod: "loki",
  },
  {
    id: "pg-3", act: 1, title: "The River Pillar", culture: "egyptian", majorGod: "isis", mapId: "river-nile", size: "normal",
    type: "escort", escortUnit: "egyptian-amanra",
    briefing: [
      { speaker: "Amanra", text: "The third pillar kneels in the river's bend, and the dead of the necropolis rise against it. Guard me while I wake its wards." },
      { speaker: "Setna", text: "Queens, pillars, and rising dead. Egypt keeps its appointments." },
    ],
    outro: [
      { speaker: "Amanra", text: "The wards wake golden. The knocking fades — for now. West, next, where the sky burns." },
    ],
    objectives: ["Escort Amanra to the river pillar.", "Keep Amanra alive.", "Destroy the enemy Town Center."],
    startHeroes: ["egyptian-amanra", "egyptian-setna"],
    enemyCulture: "egyptian",
    enemyGod: "set",
  },
  {
    id: "pg-4", act: 2, title: "Skyfire Pillar", culture: "atlantean", majorGod: "oranos", mapId: "ghost-lake", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: "Kastor", text: "The fourth pillar smoulders over the lake, and Titan-born things nest in its cracks. Clear them." },
      { speaker: "Theris", text: "Atlanteans hold the sky, Kastor. Let the cracks learn it." },
    ],
    outro: [
      { speaker: "Kastor", text: "The cracks seal with bronze and prayer. East — the dragon's shore keeps the next one." },
    ],
    objectives: ["Clear the skyfire pillar.", "Destroy the enemy Town Center."],
    startHeroes: ["atlantean-kastor"],
    enemyBosses: [{ defId: "promethean", count: 2 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "pg-5", act: 2, title: "The Dragon's Pillar", culture: "chinese", majorGod: "shennong", mapId: "anatolia", size: "normal",
    type: "survive", surviveSeconds: 360, waveEverySeconds: 50,
    waveTiers: [
      [...rep("chinese-dao-infantry", 5)],
      [...rep("chinese-dao-infantry", 5), ...rep("chinese-chu-ko-nu", 3), "jiangshi"],
      [...rep("chinese-halberdier", 5), ...rep("chinese-fire-lancer", 2), ...rep("jiangshi", 2)],
    ],
    briefing: [
      { speaker: "Shen Wei", text: "The fifth pillar stands in dragon country, and the hopping dead beat against it like rain. Hold six minutes." },
      { speaker: "Mei Lin", text: "Six minutes, General. The pillar drums faster — it knows you." },
    ],
    outro: [
      { speaker: "Shen Wei", text: "The pillar stands, and the dead file home. Whatever knocks below now knocks on nine doors at once." },
    ],
    objectives: ["Hold the dragon's pillar for six minutes.", "Keep the Town Center standing."],
    startHeroes: ["chinese-shenwei"],
    enemyCulture: "chinese",
    enemyGod: "zhulong",
  },
  {
    id: "pg-6", act: 2, title: "Pillars at War", culture: "greek", majorGod: "hades", mapId: "megalopolis", size: "large",
    type: "conquest",
    briefing: [
      { speaker: "Arkantos", text: "The sixth pillar's guardians have turned on each other — every pantheon's champion at one throat. End it before the pillar cracks." },
      { speaker: "Athena", text: "Champions fight; pillars fall. Be the last one standing, Admiral." },
    ],
    outro: [
      { speaker: "Arkantos", text: "The champions bow. Something below the pillars has learned our names — all of them." },
    ],
    objectives: ["Unite the pillar guardians.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "greek-ajax"],
    enemyCulture: "norse",
    enemyGod: "loki",
    enemyCount: 2,
  },
  {
    id: "pg-7", act: 3, title: "The Knocking's Answer", culture: "norse", majorGod: "thor", mapId: "tundra", size: "normal",
    type: "survive", surviveSeconds: 360, waveEverySeconds: 50,
    waveTiers: [
      [...rep("norse-berserk", 5), ...rep("fenris-wolf", 2)],
      [...rep("norse-berserk", 5), ...rep("norse-throwing-axeman", 3), "frost-giant"],
      [...rep("norse-berserk", 6), ...rep("fenris-wolf", 4), ...rep("fire-giant", 2)],
    ],
    briefing: [
      { speaker: "Brokk", text: "Something answered the knocking with hammer-blows of its own. Hold the seventh pillar, heroes — Thor watches." },
      { speaker: "Eitri", text: "Giants, Brother. Every pillar, every time, giants." },
    ],
    outro: [
      { speaker: "Brokk", text: "The seventh stands. Two more pillars, and the thing below learns what knocking costs." },
    ],
    objectives: ["Hold the seventh pillar for six minutes.", "Keep the Town Center standing."],
    startHeroes: ["norse-brokk", "norse-eitri", "norse-reginleif"],
    enemyCulture: "norse",
    enemyGod: "loki",
  },
  {
    id: "pg-8", act: 3, title: "The Eighth Seal", culture: "egyptian", majorGod: "ra", mapId: "savannah", size: "normal",
    type: "wonder", startAge: "heroic",
    briefing: [
      { speaker: "Amanra", text: "The eighth seal needs a shrine of wonders raised in its shadow. Build, and hold it while the seal writes itself." },
      { speaker: "Setna", text: "Queens and wonders. Egypt provides both, Admiral." },
    ],
    outro: [
      { speaker: "Amanra", text: "The seal sings. One pillar left — and whatever knocks below has stopped knocking, and started pushing." },
    ],
    objectives: ["Raise a Wonder at the eighth seal.", "Keep it standing."],
    startHeroes: ["egyptian-amanra", "egyptian-setna"],
    enemyCulture: "egyptian",
    enemyGod: "set",
  },
  {
    id: "pg-9", act: 3, title: "The Last Dawn", culture: "atlantean", majorGod: "gaia", mapId: "elysium", size: "giant",
    type: "conquest", startAge: "mythic", revealMap: true,
    briefing: [
      { speaker: "Kastor", text: "The ninth pillar. Every god we have offended, every titan we have woken, and old Kronos's own hand — all at once. Hold the dawn, all of you." },
      { speaker: "Athena", text: "Then let the dawn be held by every pantheon at once, little champions. All of you. Together." },
    ],
    outro: [
      { speaker: "Kastor", text: "The knocking stops. The pillars stand, and for the first time in an age, the sky is only sky." },
    ],
    objectives: ["Hold the last pillar at dawn.", "Destroy every enemy."],
    startHeroes: ["atlantean-kastor", "greek-arkantos", "chinese-shenwei"],
    enemyBosses: [{ defId: "titan", count: 1 }, { defId: "gargarensis", count: 1 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
    companion: "Nine pillars, nine pantheons' champions, one dawn. The Pillars of the Gods stand because everyone held them together.",
  },
];

// ---- Heavenly Spear: Yasuko's tale ----
const YS = "Yasuko";

export const HEAVENLY_SPEAR: readonly Mission[] = [
  {
    id: "hs-1", act: 1, title: "The Spear's Flight", culture: "japanese", majorGod: "amaterasu", mapId: "anatolia", size: "small",
    type: "survive", surviveSeconds: 240, waveEverySeconds: 50,
    waveTiers: [
      [...rep("japanese-samurai", 4)],
      [...rep("japanese-samurai", 4), ...rep("japanese-archer", 3)],
      [...rep("japanese-samurai", 5), ...rep("japanese-yari", 3), "kappa"],
      [...rep("japanese-samurai", 5), ...rep("japanese-archer", 4), "kappa"],
    ],
    briefing: [
      { speaker: YS, text: "Strange sails on our horizon, and kami-cursed banners among them. Hold the village shrine, and I will learn whose spear this is." },
      { speaker: "Amaterasu", text: "Hold, little spear-bearer. The sun watches those who shelter others." },
    ],
    outro: [
      { speaker: YS, text: "The village stands. The invaders carried a storm-shape banner — and something in the storm carried them." },
    ],
    objectives: ["Defend the village shrine for four minutes.", "Keep the Town Center standing."],
    startHeroes: ["japanese-yasuko"],
    enemyCulture: "greek",
    enemyGod: "poseidon",
    companion: "Yasuko, shrine maiden and spear-bearer, defends the home islands against sea invaders and the storms they ride in with.",
  },
  {
    id: "hs-2", act: 1, title: "Shrines of the Valley", culture: "japanese", majorGod: "tsukuyomi", mapId: "ghost-lake", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: YS, text: "The invaders burn the valley shrines to cut our favour off at the root. Retake them, shrine by shrine." },
      { speaker: "Tsukuyomi", text: "By moonlight, Yasuko. Their fires gutter in my light." },
    ],
    outro: [
      { speaker: YS, text: "The shrines smoke and stand. The invaders retreat to their ships — and the kami begin to argue about why they came." },
    ],
    objectives: ["Retake the valley shrines.", "Destroy the enemy Town Center."],
    startHeroes: ["japanese-yasuko", "japanese-hero"],
    enemyCulture: "greek",
    enemyGod: "poseidon",
  },
  {
    id: "hs-3", act: 1, title: "Storm Riders", culture: "japanese", majorGod: "susanoo", mapId: "mediterranean", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: YS, text: "Their storm-riders seized the harbour islands. We take them back by sea — dragon ships west, fire ships east." },
      { speaker: "Susanoo", text: "Ha! Sail into my storm, little spear. I will blow them home." },
    ],
    outro: [
      { speaker: YS, text: "The harbour flies our banner again. But the storm itself shields their flagship — Susanoo laughs like thunder." },
    ],
    objectives: ["Retake the harbour islands.", "Destroy the enemy Town Center."],
    startHeroes: ["japanese-yasuko"],
    enemyCulture: "greek",
    enemyGod: "poseidon",
  },
  {
    id: "hs-4", act: 1, title: "The Kami's Quarrel", culture: "japanese", majorGod: "amaterasu", mapId: "megalopolis", size: "normal",
    type: "escort", escortUnit: "japanese-yasuko",
    briefing: [
      { speaker: YS, text: "The kami quarrel among themselves and their myths rampage through our fields. Walk with me, and keep the shrine-fire lit." },
      { speaker: "Amaterasu", text: "My children tantrum like thunder, Yasuko. Be my still point." },
    ],
    outro: [
      { speaker: YS, text: "The kami settle — mostly. Raijin sulks, Fujin sulks louder, and the invaders smile in the smoke." },
    ],
    objectives: ["Escort Yasuko through the quarrelling kami.", "Keep Yasuko alive.", "Destroy the enemy Town Center."],
    startHeroes: ["japanese-yasuko", "japanese-hero"],
    enemyBosses: [{ defId: "raijin", count: 1 }, { defId: "tengu", count: 2 }],
    enemyCulture: "japanese",
    enemyGod: "susanoo",
  },
  {
    id: "hs-5", act: 2, title: "Eight Heads Rising", culture: "japanese", majorGod: "susanoo", mapId: "river-nile", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: YS, text: "Yamata no Orochi rises from the river bend, eight heads and no patience. Cut the heads, free the shrine." },
      { speaker: "Susanoo", text: "Eight heads! Now that is a proper morning. Cut deep, spear-bearer." },
    ],
    outro: [
      { speaker: YS, text: "The serpent falls — mostly. Its heads whisper that the storm sends more. Oracles next, then." },
    ],
    objectives: ["Face Yamata no Orochi at the river bend.", "Destroy the enemy Town Center."],
    startHeroes: ["japanese-yasuko", "japanese-hero"],
    enemyBosses: [{ defId: "yamata-orochi", count: 1 }],
    enemyCulture: "japanese",
    enemyGod: "susanoo",
  },
  {
    id: "hs-6", act: 2, title: "The Oracle's Price", culture: "japanese", majorGod: "tsukuyomi", mapId: "oasis", size: "normal",
    type: "survive", surviveSeconds: 300, waveEverySeconds: 50,
    waveTiers: [
      [...rep("japanese-yari", 4)],
      [...rep("japanese-yari", 4), ...rep("japanese-archer", 3)],
      [...rep("japanese-samurai", 5), ...rep("japanese-archer", 3), "oni"],
      [...rep("japanese-samurai", 6), ...rep("japanese-yari", 3), ...rep("oni", 2)],
    ],
    briefing: [
      { speaker: YS, text: "The oracle will name the storm's master — for a price. Hold her shrine five minutes while she speaks in riddles and fire." },
      { speaker: "Oracle", text: "The spear flies where the storm aims... the storm aims at the sky itself. Hold, child." },
    ],
    outro: [
      { speaker: YS, text: "'The storm aims at the sky.' Then we end this where storms are born. To the sacred island." },
    ],
    objectives: ["Hold the oracle's shrine for five minutes.", "Keep the Town Center standing."],
    startHeroes: ["japanese-yasuko"],
    enemyCulture: "japanese",
    enemyGod: "tsukuyomi",
  },
  {
    id: "hs-7", act: 2, title: "Island of Storms", culture: "japanese", majorGod: "susanoo", mapId: "archipelago", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: YS, text: "The sacred island churns with storm kami. Land, climb, and dare the thunder to aim better." },
      { speaker: "Susanoo", text: "Dare, dare! My island, my storm, my little spear. Come and be baptised." },
    ],
    outro: [
      { speaker: YS, text: "The storm kneels — Susanoo himself laughs and calls me sister. Then he points north, where the sky gathers." },
    ],
    objectives: ["Take the storm island.", "Destroy the enemy Town Center."],
    startHeroes: ["japanese-yasuko", "japanese-hero"],
    enemyBosses: [{ defId: "raijin", count: 2 }, { defId: "tengu", count: 2 }],
    enemyCulture: "japanese",
    enemyGod: "susanoo",
  },
  {
    id: "hs-8", act: 2, title: "The Heavenly Spear", culture: "japanese", majorGod: "amaterasu", mapId: "elysium", size: "normal",
    type: "roleplay", heroOnly: true, objectiveUnit: "ryu", revealMap: true,
    briefing: [
      { speaker: YS, text: "The storm's heart beats in Ryujin, the dragon king. No army climbs the sky-islands. Champions only." },
      { speaker: "Ryujin", text: "You reek of Amaterasu's favour, spear-child. Come and mill my thunder for me, or be milled." },
    ],
    outro: [
      { speaker: YS, text: "Ryujin bows — and names the storm's true master. It was never the sea. It was the sky itself." },
    ],
    objectives: ["Face the dragon king with a hero party.", "Defeat Ryujin."],
    startHeroes: ["japanese-yasuko", "japanese-hero", "japanese-hero"],
    enemyBosses: [{ defId: "ryu", count: 1 }, { defId: "oni", count: 2 }],
    enemyCulture: "japanese",
    enemyGod: "susanoo",
    companion: "Ryujin, dragon king of the sea, shepherds every storm. Yasuko's trial on the sky-islands turned a storm-god's enemy into an ally.",
  },
  {
    id: "hs-9", act: 3, title: "War in the Heavens", culture: "japanese", majorGod: "susanoo", mapId: "the-unknown", size: "large",
    type: "conquest", startAge: "heroic",
    briefing: [
      { speaker: YS, text: "The sky itself declares war — storm kami and invader fleets together. Hold the landfall, and then throw them back into the clouds." },
      { speaker: "Susanoo", text: "War in my heavens? I am the heavens' worst weather, maiden. Watch me work." },
    ],
    outro: [
      { speaker: YS, text: "The sky clears. Beneath it, the invaders build their last bridge of ships — and something ancient builds with them." },
    ],
    objectives: ["Throw the heaven-war back off the islands.", "Destroy the enemy Town Center."],
    startHeroes: ["japanese-yasuko", "japanese-hero"],
    enemyBosses: [{ defId: "tengu", count: 2 }, { defId: "oni", count: 1 }],
    enemyCulture: "japanese",
    enemyGod: "susanoo",
  },
  {
    id: "hs-10", act: 3, title: "The Bridge of Ships", culture: "japanese", majorGod: "tsukuyomi", mapId: "mediterranean", size: "large",
    type: "conquest",
    briefing: [
      { speaker: YS, text: "A bridge of hulls stretches to the horizon where the invader host marches. Burn the bridge. Every plank. Every banner." },
      { speaker: "Mei Lin", text: "Fire ships ride the tide, Yasuko. Even Ryujin holds his breath for this." },
    ],
    outro: [
      { speaker: YS, text: "The bridge burns beautifully. What crawls from the wreckage, though — that was never mortal." },
    ],
    objectives: ["Burn the bridge of ships.", "Destroy the enemy Town Center."],
    startHeroes: ["japanese-yasuko"],
    enemyCulture: "greek",
    enemyGod: "poseidon",
  },
  {
    id: "hs-11", act: 3, title: "The Storm's Master", culture: "japanese", majorGod: "amaterasu", mapId: "vinlandsaga", size: "large",
    type: "survive", surviveSeconds: 420, waveEverySeconds: 55,
    waveTiers: [
      [...rep("japanese-samurai", 6), ...rep("japanese-archer", 4)],
      [...rep("japanese-yari", 6), ...rep("japanese-mounted-samurai", 2), "tengu"],
      [...rep("japanese-samurai", 7), ...rep("japanese-horse-archer", 2), ...rep("tengu", 2), "raijin"],
      [...rep("japanese-samurai", 8), ...rep("japanese-yari", 4), ...rep("tengu", 2), ...rep("oni", 2)],
    ],
    briefing: [
      { speaker: YS, text: "The storm's master rises behind their lines — a kami of the deep storm, older than anger. Hold the shore shrine until the dawn rite completes." },
      { speaker: "Amaterasu", text: "Hold, Yasuko. I will carry the sun up through their storm myself." },
    ],
    outro: [
      { speaker: YS, text: "Dawn breaks on a silent sea. One spear-throw remains — and the whole sky waits to see it." },
    ],
    objectives: ["Hold the shore shrine for seven minutes.", "Keep the Town Center standing."],
    startHeroes: ["japanese-yasuko", "japanese-hero"],
    enemyBosses: [{ defId: "yamata-orochi", count: 1 }],
    enemyCulture: "japanese",
    enemyGod: "susanoo",
  },
  {
    id: "hs-12", act: 3, title: "Heavenly Dawn", culture: "japanese", majorGod: "amaterasu", mapId: "elysium", size: "giant",
    type: "conquest", startAge: "mythic", revealMap: true,
    briefing: [
      { speaker: YS, text: "The spear flies where the storm aims — and today, little storm, I aim back. For every shrine, every village, every dawn." },
      { speaker: "Amaterasu", text: "Rise, Yasuko. I have hidden from storms before. Not from this one. Not from you." },
    ],
    outro: [
      { speaker: YS, text: "The storm breaks like a wave on rocks. The islands wake to quiet water and birdsong. Heavenly dawn, indeed." },
    ],
    objectives: ["End the storm's master at the world's edge.", "Destroy every enemy."],
    startHeroes: ["japanese-yasuko", "japanese-hero"],
    enemyBosses: [{ defId: "ryu", count: 1 }, { defId: "yamata-orochi", count: 1 }],
    enemyCulture: "japanese",
    enemyGod: "amaterasu",
    companion: "Yasuko threw the Heavenly Spear once — and the storm that had terrorised the home islands never gathered again.",
  },
];

// ---- Obsidian Mirror: Itzli's tale ----
const IT = "Itzli";

export const OBSIDIAN_MIRROR: readonly Mission[] = [
  {
    id: "om-1", act: 1, title: "The Mirror's Edge", culture: "aztec", majorGod: "quetzalcoatl", mapId: "ghost-lake", size: "small",
    type: "survive", surviveSeconds: 240, waveEverySeconds: 50,
    waveTiers: [
      [...rep("aztec-spearman", 4)],
      [...rep("aztec-spearman", 4), ...rep("aztec-archer", 3)],
      [...rep("aztec-jaguar-warrior", 3), ...rep("aztec-archer", 3), "cipactli"],
      [...rep("aztec-jaguar-warrior", 4), ...rep("aztec-slinger", 3), "cipactli"],
    ],
    briefing: [
      { speaker: IT, text: "Strange sails ride our eastern lakes, and stranger metal glints on their prows. Hold the chinampa villages, warriors." },
      { speaker: "Quetzalcoatl", text: "Hold them kindly, Itzli. Wind remembers those who shelter the humble." },
    ],
    outro: [
      { speaker: IT, text: "The villages stand. The strangers plant a banner of an obsidian mirror — our mirror, stolen and blackened." },
    ],
    objectives: ["Defend the chinampa villages for four minutes.", "Keep the Town Center standing."],
    startHeroes: ["aztec-itzli"],
    enemyCulture: "greek",
    enemyGod: "zeus",
    companion: "Itzli, obsidian-knife warrior of the lake cities, leads the defence when strangers with steel arrive in great canoes.",
  },
  {
    id: "om-2", act: 1, title: "Steel from the East", culture: "aztec", majorGod: "huitzilopochtli", mapId: "savannah", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: IT, text: "Their steel cuts our blades like reeds. Learn its reach, warriors — strike the joints, take their landing." },
      { speaker: "Huitzilopochtli", text: "Steel breaks, little knife. The sun outlasts every sword. Strike!" },
    ],
    outro: [
      { speaker: IT, text: "Their landing is ours, and their steel with it. But behind them sails a fleet that darkens the dawn." },
    ],
    objectives: ["Break the steel landing.", "Destroy the enemy Town Center."],
    startHeroes: ["aztec-itzli", "aztec-hero"],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "om-3", act: 1, title: "The Stolen Mirror", culture: "aztec", majorGod: "tlaloc", mapId: "river-nile", size: "normal",
    type: "escort", escortUnit: "aztec-itzli",
    briefing: [
      { speaker: IT, text: "Our mirror — Tezcatlipoca's own obsidian — sits in their camp altar. Walk it home with me, and keep me breathing." },
      { speaker: "Tezcatlipoca", text: "Smoke answers smoke, little knife. Bring my mirror home through their fire." },
    ],
    outro: [
      { speaker: IT, text: "The mirror is home, and it shows me a god coming over the water. We will need every warrior in the valley." },
    ],
    objectives: ["Recover the stolen obsidian mirror.", "Keep Itzli alive.", "Destroy the enemy Town Center."],
    startHeroes: ["aztec-itzli"],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "om-4", act: 1, title: "Skulls on the Shore", culture: "aztec", majorGod: "huitzilopochtli", mapId: "marsh", size: "normal",
    type: "survive", surviveSeconds: 300, waveEverySeconds: 50,
    waveTiers: [
      [...rep("aztec-spearman", 5)],
      [...rep("aztec-spearman", 5), ...rep("aztec-slinger", 3)],
      [...rep("aztec-eagle-warrior", 3), ...rep("aztec-archer", 3), "moon-warrior"],
      [...rep("aztec-jaguar-warrior", 4), ...rep("aztec-slinger", 3), ...rep("moon-warrior", 2)],
    ],
    briefing: [
      { speaker: IT, text: "They rack our captured skulls like trophies on the shore. Hold the shore five minutes while our own dead are carried home." },
      { speaker: "Mictlantecuhtli", text: "Every skull is a citizen of my city, knife-maid. See them home." },
    ],
    outro: [
      { speaker: IT, text: "The dead come home. And from Mictlan's gate, something with obsidian teeth walks to meet the strangers." },
    ],
    objectives: ["Hold the shore for five minutes.", "Keep the Town Center standing."],
    startHeroes: ["aztec-itzli", "aztec-hero"],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "om-5", act: 2, title: "War of the Skulls", culture: "aztec", majorGod: "tlaloc", mapId: "anatolia", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: IT, text: "Their captain raises a mirror-black banner over the valley towns. Break his host, take his banner, and show the valley whose mirror it is." },
      { speaker: "Tlaloc", text: "Break them kindly, Itzli. Rain remembers every field you save." },
    ],
    outro: [
      { speaker: IT, text: "His banner falls in our lake. Behind his lines, though, the strangers dig for the obsidian heart of the world." },
    ],
    objectives: ["Break the strangers' valley host.", "Destroy the enemy Town Center."],
    startHeroes: ["aztec-itzli", "aztec-hero"],
    enemyBosses: [{ defId: "nahual", count: 1 }],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "om-6", act: 2, title: "The Obsidian Heart", culture: "aztec", majorGod: "quetzalcoatl", mapId: "megalopolis", size: "normal",
    type: "escort", escortUnit: "aztec-itzli",
    briefing: [
      { speaker: IT, text: "They dig for the obsidian heart beneath the old temple. Walk with me into their camp and end the digging — with my heartbeat still in my chest." },
      { speaker: "Quetzalcoatl", text: "The heart beats under stone, Itzli. Walk softly, strike kindly, live loudly." },
    ],
    outro: [
      { speaker: IT, text: "The digging ends. The heart beats on. And Tezcatlipoca's smoking mirror shows me the fleet that follows." },
    ],
    objectives: ["Escort Itzli into the dig camp.", "Keep Itzli alive.", "Destroy the enemy Town Center."],
    startHeroes: ["aztec-itzli"],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "om-7", act: 2, title: "Mirror of Smoke", culture: "aztec", majorGod: "huitzilopochtli", mapId: "the-unknown", size: "normal",
    type: "survive", surviveSeconds: 360, waveEverySeconds: 55,
    waveTiers: [
      [...rep("aztec-spearman", 5), ...rep("aztec-archer", 3)],
      [...rep("aztec-jaguar-warrior", 4), ...rep("aztec-slinger", 3)],
      [...rep("aztec-eagle-warrior", 4), ...rep("aztec-archer", 4), "xolotl"],
      [...rep("aztec-jaguar-warrior", 5), ...rep("aztec-slinger", 3), ...rep("xolotl", 2)],
    ],
    briefing: [
      { speaker: IT, text: "Hold the mirror temple six minutes while the priests wake Tezcatlipoca's smoke. Whatever comes through it — friend or god — we hold." },
      { speaker: "Tezcatlipoca", text: "Smoke and mirrors, little knife. Hold the temple and watch what walks out." },
    ],
    outro: [
      { speaker: IT, text: "The smoke holds its shape — a warrior of mists who bows to the temple and names the strangers' master." },
    ],
    objectives: ["Hold the mirror temple for six minutes.", "Keep the Town Center standing."],
    startHeroes: ["aztec-itzli", "aztec-hero"],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "om-8", act: 2, title: "The Smoking Mirror", culture: "aztec", majorGod: "quetzalcoatl", mapId: "ghost-lake", size: "normal",
    type: "roleplay", heroOnly: true, objectiveUnit: "nahual", revealMap: true,
    briefing: [
      { speaker: IT, text: "The strangers' master wears a jaguar skin and walks as a nahual of smoke. No army follows me into the mirror's dark. Champions only." },
      { speaker: "Nahual Lord", text: "Little knife. I have worn a hundred skins to reach your lake. Wear this one home, if you can take it." },
    ],
    outro: [
      { speaker: IT, text: "His skin hangs on our temple wall, and his smoke turns homeward. The strangers sail masterless — for now." },
    ],
    objectives: ["Face the nahual lord with a hero party.", "Destroy the nahual."],
    startHeroes: ["aztec-itzli", "aztec-hero", "aztec-hero"],
    enemyBosses: [{ defId: "nahual", count: 1 }, { defId: "tzitzimitl", count: 1 }],
    enemyCulture: "aztec",
    enemyGod: "huitzilopochtli",
    companion: "The nahual lord came through Tezcatlipoca's smoking mirror wearing jaguar skin. Itzli met him champion-to-champion and sent the smoke home.",
  },
  {
    id: "om-9", act: 3, title: "Cities of the Lake", culture: "aztec", majorGod: "tlaloc", mapId: "mediterranean", size: "large",
    type: "conquest",
    briefing: [
      { speaker: IT, text: "The lake cities rise together — canoes, causeways, and every warrior who ever carried a macuahuitl. Take back the lake." },
      { speaker: "Tlaloc", text: "Rise, lake cities. Rain feeds the chinampas; courage feeds the rest." },
    ],
    outro: [
      { speaker: IT, text: "The lake is ours from shore to shore. The strangers dig in to their last hill — and dig something else out with them." },
    ],
    objectives: ["Unite the lake cities.", "Destroy the enemy Town Center."],
    startHeroes: ["aztec-itzli"],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "om-10", act: 3, title: "The Last Hill", culture: "aztec", majorGod: "huitzilopochtli", mapId: "megalopolis", size: "large",
    type: "conquest", startAge: "heroic",
    briefing: [
      { speaker: IT, text: "Their last hill bristles with steel and crossbows. Jagged obsidian against their walls — take it before their fleet returns." },
      { speaker: "Huitzilopochtli", text: "Take it before dawn, little knife. The sun is impatient today." },
    ],
    outro: [
      { speaker: IT, text: "The hill falls. What they dug out of it walks free now — Coatlicue's own children, angry at being dug up." },
    ],
    objectives: ["Take the strangers' last hill.", "Destroy the enemy Town Center."],
    startHeroes: ["aztec-itzli", "aztec-hero"],
    enemyCulture: "greek",
    enemyGod: "zeus",
  },
  {
    id: "om-11", act: 3, title: "Children of Coatlicue", culture: "aztec", majorGod: "tlaloc", mapId: "savannah", size: "large",
    type: "survive", surviveSeconds: 420, waveEverySeconds: 55,
    waveTiers: [
      [...rep("aztec-jaguar-warrior", 5)],
      [...rep("aztec-eagle-warrior", 4), ...rep("aztec-slinger", 3), "cipactli"],
      [...rep("aztec-jaguar-warrior", 6), ...rep("aztec-archer", 4), ...rep("cipactli", 2)],
      [...rep("aztec-eagle-warrior", 5), ...rep("aztec-slinger", 3), ...rep("coatlicue", 1), "cipactli"],
    ],
    briefing: [
      { speaker: IT, text: "Coatlicue's children wake angry beneath the hill. Hold the temple seven minutes while the priests sing them back to stone." },
      { speaker: "Coatlicue", text: "My children dream of eating worlds, Itzli. Sing them home, and hold the door kindly." },
    ],
    outro: [
      { speaker: IT, text: "They settle back into stone-dreams. The fleet returns at dawn — and the lake cities return with it." },
    ],
    objectives: ["Hold the temple for seven minutes.", "Keep the Town Center standing."],
    startHeroes: ["aztec-itzli", "aztec-hero"],
    enemyCulture: "aztec",
    enemyGod: "huitzilopochtli",
  },
  {
    id: "om-12", act: 3, title: "Dawn over the Lake", culture: "aztec", majorGod: "quetzalcoatl", mapId: "elysium", size: "giant",
    type: "conquest", startAge: "mythic", revealMap: true,
    briefing: [
      { speaker: IT, text: "The last fleet comes over the water at dawn, and the lake cities stand shoulder to shoulder. For the chinampas, for the temples, for the mirror — hold the dawn." },
      { speaker: "Quetzalcoatl", text: "The wind carries you, Itzli. Let it carry you home victorious." },
    ],
    outro: [
      { speaker: IT, text: "The fleet breaks on the causeways. The mirror hangs in its temple, smoking softly, and the lake wakes to an ordinary, glorious morning." },
    ],
    objectives: ["Hold the lake at dawn.", "Destroy every enemy."],
    startHeroes: ["aztec-itzli", "aztec-hero"],
    enemyBosses: [{ defId: "coatlicue", count: 1 }, { defId: "xiuhcoatl", count: 1 }],
    enemyCulture: "greek",
    enemyGod: "zeus",
    companion: "Itzli held the lake cities together when steel strangers came over the water. The obsidian mirror hangs in its temple still, smoking softly.",
  },
];
