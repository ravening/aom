/**
 * Fall of the Trident — the Arkantos arc, recreated as data on the campaign
 * machinery: a prologue plus 32 scenarios across Greece, Egypt, the North and
 * Atlantis. Scenario beats and objectives follow the original structure;
 * every line of dialogue here is original writing for this game.
 */
import type { Mission } from "./missions";
import type { TriggerDef } from "../sim/triggers";

const rep = (id: string, n: number): string[] => Array.from({ length: n }, () => id);

const ROSTERS = {
  greek: { infantry: "greek-hoplite", archer: "greek-toxotes", cavalry: "greek-hippeus" },
  egyptian: { infantry: "egyptian-spearman", archer: "egyptian-slinger", cavalry: "egyptian-chariot" },
  norse: { infantry: "norse-berserk", archer: "norse-throwing-axeman", cavalry: "norse-raiding-cavalry" },
  atlantean: { infantry: "atlantean-lancer", archer: "atlantean-kataskopos", cavalry: "atlantean-kataskopos" },
} as const;

function waves(culture: keyof typeof ROSTERS, boss?: string): (readonly string[])[] {
  const r = ROSTERS[culture];
  const tiers: string[][] = [
    [...rep(r.infantry, 4)],
    [...rep(r.infantry, 4), ...rep(r.archer, 3)],
    [...rep(r.infantry, 5), ...rep(r.archer, 3), ...rep(r.cavalry, 2)],
    [...rep(r.infantry, 6), ...rep(r.archer, 4), ...rep(r.cavalry, 2)],
  ];
  if (boss) tiers[3]!.push(boss);
  return tiers;
}

function timedDialogue(id: string, afterSeconds: number, speaker: string, text: string, food = 0): readonly TriggerDef[] {
  return [
    {
      id,
      once: true,
      condition: { type: "timer", afterSeconds },
      actions: [
        { type: "dialogue", speaker, text },
        ...(food > 0 ? [{ type: "giveResources" as const, owner: 0, food }] : []),
      ],
    },
  ];
}

const AR = "Arkantos";
const AJ = "Ajax";
const OD = "Odysseus";
const CH = "Chiron";
const AM = "Amanra";
const SE = "Setna";
const RG = "Reginleif";
const BK = "Brokk";
const EI = "Eitri";

export const FALL_OF_THE_TRIDENT: readonly Mission[] = [
  // ---- Prologue and Act I: Greece ----
  {
    id: "fot-p", act: 1, title: "Troubled Sleep", culture: "greek", majorGod: "poseidon", mapId: "mediterranean", size: "small",
    type: "survive", surviveSeconds: 120, waveEverySeconds: 40, waveTiers: waves("greek"),
    briefing: [
      { speaker: AR, text: "Atlantis dreams of bronze children marching out of the fog. I wake with salt in my mouth and my sword in my hand." },
      { speaker: "Poseidon", text: "Sleep is a harbour, Admiral. Wake, and guard the shore." },
    ],
    outro: [
      { speaker: AR, text: "Pirates again, and better paid than pirates usually are. Someone is buying trouble for us." },
    ],
    objectives: ["Defend the port for two minutes.", "Keep the Town Center standing."],
    startHeroes: ["greek-arkantos"],
    companion: "Arkantos, admiral of Atlantis, has served Poseidon for twenty years. The dreams began the night the statue wept black water.",
  },
  {
    id: "fot-01", act: 1, title: "Omens", culture: "greek", majorGod: "poseidon", mapId: "acropolis", size: "small",
    type: "survive", surviveSeconds: 300, waveEverySeconds: 45, waveTiers: waves("greek", "kamos"),
    briefing: [
      { speaker: AR, text: "Black sails off the point — Kamos and his cutthroats. Hold the town until their captain shows his face." },
      { speaker: OD, text: "Pirates who hire a minotaur for a captain are not after cargo, Arkantos. They are after you." },
    ],
    outro: [
      { speaker: AR, text: "Kamos slipped his leash again. But pirates do not sail without paymasters. We follow him to his." },
    ],
    objectives: ["Survive the pirate raids for five minutes.", "Keep the Town Center standing."],
    startHeroes: ["greek-arkantos", "greek-odysseus"],
    placements: [
      { kind: "building", defId: "greek-tower", owner: 0, dx: 7, dz: -7 },
      { kind: "building", defId: "greek-tower", owner: 0, dx: 7, dz: 7 },
    ],
    enemyBosses: [{ defId: "kamos", count: 1 }],
    companion: "Kamos the minotaur leads the Black Sail pirates. His employers pay in gold and in something older.",
  },
  {
    id: "fot-02", act: 1, title: "Consequences", culture: "greek", majorGod: "poseidon", mapId: "mediterranean", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AR, text: "Kamos fled by sea with charts worth more than his cargo. We run him down across the strait." },
      { speaker: OD, text: "Sink his escort, take his island town, and ask the survivors who hired him." },
    ],
    outro: [
      { speaker: AR, text: "The paymaster's coin bears a Trojan stamp. Troy it is — Agamemnon will want to hear this himself." },
    ],
    objectives: ["Pursue Kamos by sea.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "greek-odysseus"],
    enemyBosses: [{ defId: "kamos", count: 1 }],
  },
  {
    id: "fot-03", act: 1, title: "Scratching the Surface", culture: "greek", majorGod: "zeus", mapId: "anatolia", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: "Agamemnon", text: "Arkantos! Troy's outriders have been testing my lines all week. Thin them out, and the war is half-won." },
      { speaker: AJ, text: "Outriders, Arkantos? With this shield I will thin the whole plain." },
    ],
    outro: [
      { speaker: AR, text: "Agamemnon's scouts found something else: a cult digging where no cult should dig. After Troy, then." },
    ],
    objectives: ["Clear Troy's outskirts with Agamemnon's allies.", "Destroy the enemy position."],
    startHeroes: ["greek-arkantos", "greek-ajax", "greek-odysseus"],
  },
  {
    id: "fot-04", act: 1, title: "A Fine Plan", culture: "greek", majorGod: "zeus", mapId: "anatolia", size: "normal",
    type: "survive", surviveSeconds: 240, waveEverySeconds: 50, waveTiers: waves("greek"),
    briefing: [
      { speaker: OD, text: "Ten years of siege, Arkantos, and I have a plan that fits in one wooden horse. Give me four quiet minutes to build it." },
      { speaker: AJ, text: "Quiet? With you talking? Build towers while he boasts, men." },
    ],
    outro: [
      { speaker: AR, text: "The horse stands taller than the gate. Odysseus grins like a man who has already won." },
    ],
    objectives: ["Hold the camp while the Horse is prepared.", "Survive four minutes of Trojan sorties."],
    startHeroes: ["greek-arkantos", "greek-odysseus", "greek-ajax"],
    triggers: timedDialogue("fot04-horse", 90, OD, "The Horse is framed, Arkantos. Timber, rope, and a belly full of very patient Greeks."),
  },
  {
    id: "fot-05", act: 1, title: "Just Enough Rope", culture: "greek", majorGod: "zeus", mapId: "megalopolis", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: OD, text: "Rope enough to haul it, pitch enough to look like a gift. Troy will drag our Horse through their own gates tonight." },
      { speaker: AR, text: "Then we hold the plain until the gates open. No heroics, Odysseus. Just rope." },
    ],
    outro: [
      { speaker: AR, text: "It worked. By dawn the great gates stood open — and Troy, after ten years, was ours." },
    ],
    objectives: ["Load your soldiers into the Trojan Horse (right-click it to garrison).", "Bring the Horse to Troy and destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "greek-odysseus"],
    startUnits: [{ defId: "trojan-horse", count: 1 }],
    triggers: timedDialogue("fot05-gates", 120, OD, "They are hauling it in. Arkantos — when the sun dies, so does Troy."),
  },
  {
    id: "fot-06", act: 1, title: "I Hope This Works", culture: "greek", majorGod: "zeus", mapId: "megalopolis", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AJ, text: "The Horse rides into Troy with our best men in its belly, and here I am outside the walls. I hope this works." },
      { speaker: AR, text: "It will, Ajax. We are the distraction. Make Troy look at us." },
    ],
    outro: [
      { speaker: AR, text: "Troy fell before midnight. But victory tastes of ash — the cult's diggers were seen fleeing east, toward Ioklos." },
    ],
    objectives: ["Sack Troy while the Horse party works inside.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "greek-ajax", "greek-odysseus"],
  },
  {
    id: "fot-07", act: 1, title: "More Bandits", culture: "greek", majorGod: "hades", mapId: "anatolia", size: "small",
    type: "escort", escortUnit: "greek-arkantos",
    briefing: [
      { speaker: AR, text: "Bandits have closed the road to Ioklos and taken the port toll. I walk the road; you keep me walking." },
      { speaker: AJ, text: "Bandits, brigands, and one minotaur — the countryside is full of your old friends, Arkantos." },
    ],
    outro: [
      { speaker: AR, text: "The road is open. But Ioklos does not answer its beacon. Something is wrong at the port." },
    ],
    objectives: ["Escort Arkantos along the road.", "Keep Arkantos alive.", "Destroy the bandit camp."],
    startHeroes: ["greek-arkantos", "greek-ajax"],
    enemyCulture: "norse",
  },
  {
    id: "fot-08", act: 1, title: "Bad News", culture: "greek", majorGod: "poseidon", mapId: "mediterranean", size: "normal",
    type: "escort", escortUnit: "greek-arkantos",
    briefing: [
      { speaker: AR, text: "Ioklos burns. The cult raided the port for ships and slaves — and left a centaur's tracks among the ashes." },
      { speaker: AJ, text: "Chiron? Captured centaurs fetch a king's ransom. We follow the tracks, Arkantos." },
    ],
    outro: [
      { speaker: AR, text: "The tracks lead inland, to a camp of digging slaves. Chiron is among them — I would know his step anywhere." },
    ],
    objectives: ["Reach the raided port and follow the trail.", "Keep Arkantos alive.", "Destroy the raiders."],
    startHeroes: ["greek-arkantos", "greek-ajax"],
  },
  {
    id: "fot-09", act: 1, title: "Revelation", culture: "greek", majorGod: "hades", mapId: "anatolia", size: "normal",
    type: "escort", escortUnit: "greek-chiron",
    briefing: [
      { speaker: CH, text: "They dig by night for a gate into the Underworld, Arkantos — for a cyclops warlord named Gargarensis. Free me, and I will show you the door they opened." },
      { speaker: AR, text: "Then we free the old teacher first. Ajax, take the far side of the camp." },
    ],
    outro: [
      { speaker: CH, text: "They have opened the way down. What they drag up from below, no army of the surface can face alone." },
    ],
    objectives: ["Free Chiron from the prison camp.", "Keep Chiron alive.", "Destroy the cult camp."],
    startHeroes: ["greek-chiron", "greek-arkantos", "greek-ajax"],
    enemyBosses: [{ defId: "cyclops", count: 1 }],
  },
  {
    id: "fot-10", act: 1, title: "Strangers", culture: "greek", majorGod: "hades", mapId: "ghost-lake", size: "normal",
    type: "roleplay", heroOnly: true, objectiveUnit: "gargarensis", revealMap: true,
    briefing: [
      { speaker: CH, text: "Below the earth the dead lend their strength to those who still fight. Destroy their battering ram, and Gargarensis breaks with it." },
      { speaker: AR, text: "We came down strangers and go up debtors. To the temples of the gods — all of us, together." },
    ],
    outro: [
      { speaker: AR, text: "Zeus himself turned his face to us in the dark. Whatever waits above, we do not climb alone." },
    ],
    objectives: ["Fight through the Underworld as a hero party.", "Destroy Gargarensis."],
    startHeroes: ["greek-arkantos", "greek-ajax", "greek-chiron", "greek-odysseus"],
    placements: [
      { kind: "prop", defId: "rock", owner: 1, dx: -8, dz: -6 },
      { kind: "prop", defId: "rock", owner: 1, dx: 8, dz: -4 },
      { kind: "prop", defId: "pine", owner: 1, dx: -10, dz: 5 },
      { kind: "prop", defId: "pine", owner: 1, dx: 10, dz: 6 },
      { kind: "prop", defId: "relic", owner: 1, dx: 0, dz: -10 },
    ],
    enemyBosses: [{ defId: "gargarensis", count: 1 }, { defId: "cyclops", count: 2 }],
    triggers: timedDialogue("fot10-zeus", 60, "Zeus", "Rise, Arkantos. The dead remember kindness, and so do I.", 200),
    companion: "The Underworld sends its shades to fight beside the living. Gargarensis dug his gate for a master sewn from older darkness.",
  },
  // ---- Act II: Egypt ----
  {
    id: "fot-11", act: 2, title: "The Lost Relic", culture: "egyptian", majorGod: "isis", mapId: "river-nile", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AM, text: "Arkantos, you wash up in my river carrying trouble. Kemsyt's bandits raid my villages — help me hold them off." },
      { speaker: AR, text: "Set's pawns and a stolen piece of Osiris. Queen, we have business with the same enemy." },
    ],
    outro: [
      { speaker: AM, text: "The first piece of the god rests in my temple. Three more lie scattered — and Kemsyt's jackals hold at least one." },
    ],
    objectives: ["Aid Queen Amanra against Kemsyt's bandits.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "egyptian-amanra"],
    enemyBosses: [{ defId: "kemsyt", count: 1 }],
    enemyCulture: "egyptian",
    enemyGod: "set",
  },
  {
    id: "fot-12", act: 2, title: "Light Sleeper", culture: "egyptian", majorGod: "isis", mapId: "river-nile", size: "normal",
    type: "escort", escortUnit: "greek-chiron",
    briefing: [
      { speaker: CH, text: "A piece of Osiris sleeps in the Tamarisk Tree's roots, guarded by things that were men once. I will wake it gently." },
      { speaker: AM, text: "Then walk with the centaur, Arkantos. Even trees here take sides." },
    ],
    outro: [
      { speaker: CH, text: "The tree gives up its guest. Two pieces found — and Kemsyt keeps the third close, with Kamos at his shoulder." },
    ],
    objectives: ["Escort Chiron to the Tamarisk Tree.", "Keep Chiron alive.", "Destroy the guardians."],
    startHeroes: ["greek-chiron", "egyptian-amanra", "greek-arkantos"],
    enemyCulture: "egyptian",
  },
  {
    id: "fot-13", act: 2, title: "Tug of War", culture: "egyptian", majorGod: "ra", mapId: "savannah", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AR, text: "Kamos holds the next piece of Osiris, and Kemsyt holds Kamos's leash. We cut both in one pass." },
      { speaker: AJ, text: "A minotaur, a jackal-man, and one spear. Point me at the minotaur, Arkantos." },
    ],
    outro: [
      { speaker: AR, text: "Kamos died on my spear with the piece in his claw. Osiris stirs — I felt it in the ground." },
    ],
    objectives: ["Recover the piece from Kamos.", "Destroy Kemsyt's force."],
    startHeroes: ["greek-arkantos", "greek-ajax", "egyptian-amanra"],
    enemyBosses: [{ defId: "kamos", count: 1 }, { defId: "kemsyt", count: 1 }],
    enemyCulture: "egyptian",
  },
  {
    id: "fot-14", act: 2, title: "Isis, Hear My Plea", culture: "egyptian", majorGod: "isis", mapId: "oasis", size: "normal",
    type: "wonder", startAge: "heroic",
    briefing: [
      { speaker: AM, text: "The pieces are whole. Raise the shrine and plead with Isis while Gargarensis's army marches to stop us." },
      { speaker: "Isis", text: "Build, children of the Nile. I will carry my husband's heart across the dark." },
    ],
    outro: [
      { speaker: AM, text: "Osiris rises. Gargarensis fled north with his tail between his legs — Set's patron is no god at all by morning." },
    ],
    objectives: ["Raise the Wonder-shrine for Osiris.", "Keep it standing while the rite completes."],
    startHeroes: ["egyptian-amanra", "greek-arkantos", "egyptian-setna"],
    enemyBosses: [{ defId: "gargarensis", count: 1 }],
    enemyCulture: "egyptian",
    enemyGod: "set",
  },
  {
    id: "fot-15", act: 2, title: "Let's Go", culture: "egyptian", majorGod: "ra", mapId: "marsh", size: "normal",
    type: "escort", escortUnit: "greek-odysseus",
    briefing: [
      { speaker: OD, text: "Circe's island, Arkantos. My crew grunts in the sty while she feasts. Free them, and the old fox sails home in your debt." },
      { speaker: AR, text: "Pigs today, sailors tomorrow. Keep Odysseus breathing and this stays a rescue, not a wake." },
    ],
    outro: [
      { speaker: OD, text: "Men again, every one. My thanks travels faster than my ships, Arkantos." },
    ],
    objectives: ["Free Odysseus's crew from Circe's island.", "Keep Odysseus alive.", "Destroy the island's guardians."],
    startHeroes: ["greek-odysseus", "greek-arkantos", "egyptian-amanra"],
    enemyBosses: [{ defId: "goat", count: 6 }],
    enemyCulture: "egyptian",
  },
  {
    id: "fot-16", act: 2, title: "Good Advice", culture: "egyptian", majorGod: "isis", mapId: "megalopolis", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: SE, text: "Two roads north, Admiral: the red road of Hades through the necropolis, or Zeus's blue road through the hills. Choose — the enemy has chosen for both." },
      { speaker: AR, text: "Take the road the gods point to, and be ready for the one Set dug." },
    ],
    outro: [
      { speaker: AR, text: "Roads taken, debts paid. Kemsyt waits in his stronghold with the last of Set's patience." },
    ],
    objectives: ["Force the northern road.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "egyptian-amanra", "egyptian-setna"],
    enemyCulture: "egyptian",
    enemyGod: "set",
  },
  {
    id: "fot-17", act: 2, title: "The Jackal's Stronghold", culture: "egyptian", majorGod: "set", mapId: "savannah", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AM, text: "Kemsyt's stronghold guards the desert road north. Storm it, and Egypt breathes again." },
      { speaker: AR, text: "The jackal-man dies in his own den today. Amanra, your river — after you." },
    ],
    outro: [
      { speaker: AM, text: "The stronghold is rubble and the desert road is open. North, then — to cold shores and warmer enemies." },
    ],
    objectives: ["Storm Kemsyt's stronghold.", "Destroy the enemy Town Center."],
    startHeroes: ["egyptian-amanra", "greek-arkantos", "egyptian-setna"],
    enemyBosses: [{ defId: "kemsyt", count: 1 }],
    enemyCulture: "egyptian",
    enemyGod: "set",
  },
  // ---- Act III: The North ----
  {
    id: "fot-18", act: 3, title: "A Long Way From Home", culture: "egyptian", majorGod: "isis", mapId: "mediterranean", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AR, text: "We sail north behind Gargarensis's wake. The sea turns cold, and so does the welcome." },
      { speaker: RG, text: "Cold shores, Admiral. I am Reginleif, of the valkyries. This road is mine — walk it with me." },
    ],
    outro: [
      { speaker: RG, text: "The shipwreck spared the right people. The dwarven forge is inland — and it is besieged nightly." },
    ],
    objectives: ["Sail north and make landfall.", "Destroy the coastal enemy."],
    startHeroes: ["greek-arkantos", "norse-reginleif"],
    enemyCulture: "norse",
  },
  {
    id: "fot-19", act: 3, title: "Watch That First Step", culture: "norse", majorGod: "thor", mapId: "vinlandsaga", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: BK, text: "Mind the shore! Ice, giants, and worse — my brother Eitri and I keep the forge road, when giants let us." },
      { speaker: EI, text: "Brokk counts the giants. I count the exits. Both of us would like help with the arithmetic." },
    ],
    outro: [
      { speaker: BK, text: "The shore is ours. Now the forge — and Thor's gate beyond it, if the tales are true." },
    ],
    objectives: ["Land and drive the giants from the shore.", "Destroy the enemy Town Center."],
    startHeroes: ["norse-brokk", "norse-eitri", "greek-arkantos", "norse-reginleif"],
    enemyCulture: "norse",
  },
  {
    id: "fot-20", act: 3, title: "Where They Belong", culture: "norse", majorGod: "thor", mapId: "tundra", size: "normal",
    type: "survive", surviveSeconds: 300, waveEverySeconds: 50, waveTiers: waves("norse"),
    briefing: [
      { speaker: RG, text: "The band reunites at the forge road, Arkantos. Giants patrol it nightly. March, and let no one be left behind." },
      { speaker: AR, text: "We have crossed an underworld together. A frozen road holds no fear for us." },
    ],
    outro: [
      { speaker: BK, text: "The forge fires burn again! Now — giants at the gates, every night, until we finish what's owed." },
    ],
    objectives: ["Reach the dwarven forge.", "Hold out against the giants for five minutes."],
    startHeroes: ["greek-arkantos", "norse-reginleif", "norse-brokk", "norse-eitri", "greek-chiron"],
    enemyCulture: "norse",
  },
  {
    id: "fot-21", act: 3, title: "Old Friends", culture: "norse", majorGod: "thor", mapId: "tundra", size: "normal",
    type: "survive", surviveSeconds: 360, waveEverySeconds: 50, waveTiers: waves("norse", "frost-giant"),
    briefing: [
      { speaker: EI, text: "Defend the forge, friends! Gargarensis dug his gate with dwarf-laid stone. We collect the debt tonight." },
      { speaker: BK, text: "Giants, Arkantos. Bring your spear and your manners — you'll need the spear." },
    ],
    outro: [
      { speaker: BK, text: "The forge stands! And now we can talk about gates, hammers, and who owes whom a favour." },
    ],
    objectives: ["Defend Brokk and Eitri's forge for six minutes.", "Keep the Town Center standing."],
    startHeroes: ["norse-brokk", "norse-eitri", "greek-arkantos", "norse-reginleif"],
    enemyCulture: "norse",
  },
  {
    id: "fot-22", act: 3, title: "North", culture: "norse", majorGod: "odin", mapId: "alfheim", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: "Skult", text: "Raise Folstag's banner, and every clan in the north kneels to help you seal the gate. Trust me — I am full of trust." },
      { speaker: RG, text: "That one's smile sticks to my teeth, Arkantos. Something about this banner is wrong." },
    ],
    outro: [
      { speaker: RG, text: "The clans turned hostile the moment that banner rose. Skult — whoever he truly is — has made enemies of friends." },
    ],
    objectives: ["Raise the banner path through the clans.", "Fight through and destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "norse-reginleif"],
    enemyCulture: "norse",
    enemyGod: "loki",
    triggers: [
      ...timedDialogue("fot22-betrayal", 75, RG, "The clans are turning on us — every banner but ours! Skult has betrayed us all."),
      {
        id: "fot22-betrayal-switch",
        once: true,
        condition: { type: "timer", afterSeconds: 75 },
        actions: [{ type: "playerSwitch", fromOwner: 0, toOwner: 1, defId: "norse-berserk" }],
      },
    ],
  },
  {
    id: "fot-23", act: 3, title: "The Dwarven Forge", culture: "norse", majorGod: "thor", mapId: "tundra", size: "normal",
    type: "survive", surviveSeconds: 360, waveEverySeconds: 50, waveTiers: waves("norse", "mountain-giant"),
    briefing: [
      { speaker: EI, text: "We rebuild Thor's hammer under siege, Arkantos. Six minutes of hammer-song — do not let the giants join the chorus." },
      { speaker: BK, text: "Walls, towers, and your biggest spear. Spend them all." },
    ],
    outro: [
      { speaker: BK, text: "Mjölnir rings true again! With Thor's hammer, the Hades Gate can be sealed for good." },
    ],
    objectives: ["Defend the forge while the hammer is rebuilt.", "Survive six minutes."],
    startHeroes: ["norse-brokk", "norse-eitri", "greek-arkantos", "norse-reginleif"],
    enemyCulture: "norse",
    enemyGod: "odin",
  },
  {
    id: "fot-24", act: 3, title: "Not From Around Here", culture: "norse", majorGod: "odin", mapId: "midgard", size: "normal",
    type: "escort", escortUnit: "norse-reginleif",
    briefing: [
      { speaker: RG, text: "I know the gate's hollow, Arkantos. Walk with me and keep me breathing — the giants know that road too." },
      { speaker: AR, text: "Reginleif leads, we follow. Chiron, watch our backs." },
    ],
    outro: [
      { speaker: RG, text: "There — the Hades Gate yawns in the rock. All this way, to slam it in something's face." },
    ],
    objectives: ["Escort Reginleif to the Hades Gate.", "Keep Reginleif alive.", "Destroy the gate's defenders."],
    startHeroes: ["norse-reginleif", "greek-arkantos", "greek-chiron"],
    enemyCulture: "norse",
  },
  {
    id: "fot-25", act: 3, title: "Welcoming Committee", culture: "norse", majorGod: "odin", mapId: "midgard", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: AR, text: "Fire giants guard the gate and a ram the size of a hall. Break the ram, and the gate starves." },
      { speaker: CH, text: "I have buried too many students, Arkantos. This time, I intend to be buried well." },
    ],
    outro: [
      { speaker: CH, text: "The ram is splinters. But the gate drinks deeper than any army — it will take a god's own seal to close it." },
    ],
    objectives: ["Assault the Hades Gate.", "Destroy the Giant Gate Ram and its defenders."],
    startHeroes: ["greek-arkantos", "norse-reginleif", "greek-chiron"],
    enemyBosses: [{ defId: "folstag", count: 1 }, { defId: "fire-giant", count: 2 }],
    enemyCulture: "norse",
    enemyGod: "loki",
  },
  {
    id: "fot-26", act: 3, title: "Union", culture: "norse", majorGod: "odin", mapId: "alfheim", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: RG, text: "The clans fought each other because Skult lied. Now speak truly, Arkantos, and unite them under Odin." },
      { speaker: AR, text: "One north, one gate, one hammer. Let every clan hear it from me." },
    ],
    outro: [
      { speaker: RG, text: "The clans ride together at last. Skult's trick is undone — whoever he serves, he serves alone now." },
    ],
    objectives: ["Unite the Norse clans.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "norse-reginleif", "norse-brokk", "norse-eitri"],
    enemyCulture: "norse",
  },
  {
    id: "fot-27", act: 3, title: "The Well of Urd", culture: "norse", majorGod: "thor", mapId: "midgard", size: "normal",
    type: "survive", surviveSeconds: 300, waveEverySeconds: 50, waveTiers: waves("norse", "fire-giant"),
    briefing: [
      { speaker: EI, text: "The hammer rests in the Well of Urd to finish its tempering. Guard the dwarves, Arkantos — five minutes." },
      { speaker: BK, text: "Fire giants for the finale. Thor always did love a crowd." },
    ],
    outro: [
      { speaker: BK, text: "It is done. Mjölnir, whole and humming. Now we go and slam the lid on Gargarensis." },
    ],
    objectives: ["Hold the Well while the hammer completes.", "Survive five minutes."],
    startHeroes: ["greek-arkantos", "norse-reginleif", "norse-brokk", "norse-eitri"],
    enemyCulture: "norse",
    enemyGod: "loki",
  },
  {
    id: "fot-28", act: 3, title: "Beneath the Surface", culture: "norse", majorGod: "odin", mapId: "midgard", size: "normal",
    type: "escort", escortUnit: "greek-chiron",
    briefing: [
      { speaker: CH, text: "The gate must be sealed from below, Arkantos. I go down willing — an old centaur makes a fine lock." },
      { speaker: AR, text: "No. Chiron — we are not trading teachers for doors. We find another way, together." },
    ],
    outro: [
      { speaker: AR, text: "The surface remembers Chiron's stand. Gargarensis is captured — but the silence after feels like a held breath." },
    ],
    objectives: ["Seal the gate with Chiron's party.", "Keep Chiron alive.", "Capture Gargarensis's force."],
    startHeroes: ["greek-chiron", "greek-arkantos", "norse-reginleif"],
    enemyBosses: [{ defId: "gargarensis", count: 1 }],
    enemyCulture: "norse",
    enemyGod: "loki",
  },
  {
    id: "fot-29", act: 3, title: "Unlikely Heroes", culture: "norse", majorGod: "thor", mapId: "midgard", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: RG, text: "Gargarensis in chains, and the clans at our backs. Finish the war on the surface, Arkantos." },
      { speaker: AR, text: "He dug under three lands to reach my home. He will answer on this one." },
    ],
    outro: [
      { speaker: AR, text: "Gargarensis is taken. But the gods go quiet when a war ends too neatly. Something else is awake." },
    ],
    objectives: ["Capture Gargarensis on the surface.", "Destroy his remaining force."],
    startHeroes: ["greek-arkantos", "norse-reginleif", "greek-ajax"],
    enemyBosses: [{ defId: "gargarensis", count: 1 }],
    enemyCulture: "norse",
  },
  {
    id: "fot-30", act: 3, title: "All Is Not Lost", culture: "norse", majorGod: "odin", mapId: "vinlandsaga", size: "normal",
    type: "conquest",
    briefing: [
      { speaker: RG, text: "That head on the block was Kemsyt's, Arkantos. Gargarensis lives — and he sails for Atlantis with our fleet's shadow behind him." },
      { speaker: AR, text: "Then we sail home too. Whatever he digs for beneath his temple, we bury him in it." },
    ],
    outro: [
      { speaker: AR, text: "Home waters. But the statue on the point is looking at me, and the sea is looking at the statue." },
    ],
    objectives: ["Sail home and stop Gargarensis's landing.", "Destroy the enemy Town Center."],
    startHeroes: ["greek-arkantos", "norse-reginleif", "norse-brokk"],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  // ---- Act IV: Atlantis ----
  {
    id: "fot-31", act: 4, title: "Welcome Back", culture: "atlantean", majorGod: "gaia", mapId: "archipelago", size: "normal",
    type: "survive", surviveSeconds: 360, waveEverySeconds: 55, waveTiers: waves("atlantean", "colossus"),
    briefing: [
      { speaker: AR, text: "Gargarensis calls a living Poseidon from the deep to open his last gate beneath the temple. Hold the city while he rages." },
      { speaker: RG, text: "A walking statue, Arkantos? The north owes you strange debts. We stay." },
    ],
    outro: [
      { speaker: AR, text: "The statue walks itself apart. One battle remains — his, mine, and the sea's." },
    ],
    objectives: ["Defend Atlantis from the living statue's assault.", "Survive six minutes."],
    startHeroes: ["greek-arkantos", "norse-reginleif"],
    enemyBosses: [{ defId: "colossus", count: 1 }, { defId: "gargarensis", count: 1 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
  },
  {
    id: "fot-32", act: 4, title: "A Place in My Dreams", culture: "atlantean", majorGod: "oranos", mapId: "elysium", size: "normal",
    type: "wonder", startAge: "mythic", revealMap: true,
    briefing: [
      { speaker: AR, text: "Zeus lends me his lightning, and the sea lends me its memory. Gargarensis dies beneath his own god — or Atlantis does." },
      { speaker: "Athena", text: "Rise, Arkantos. What the sea takes, wisdom remembers kindly." },
    ],
    outro: [
      { speaker: "Athena", text: "The statue fell, and its trident found the warlord instead. Sleep now, Admiral. You have earned a place among the stars." },
      { speaker: AR, text: "Atlantis sinks — and I rise with her. So this is where the dreams were leading all along." },
    ],
    objectives: ["Raise a Wonder and end Gargarensis beneath the fallen statue.", "Keep the Wonder standing."],
    startHeroes: ["greek-arkantos", "norse-reginleif", "greek-ajax"],
    enemyBosses: [{ defId: "gargarensis", count: 1 }, { defId: "colossus", count: 1 }],
    enemyCulture: "atlantean",
    enemyGod: "kronos",
    companion: "Arkantos fell with Atlantis and rose among the gods — the only mortal Poseidon ever raised, and the only god Athena ever chose.",
  },
];
