/**
 * Gods as plain data: the three Greek major gods and the nine minor gods of
 * the original game's Greek pantheon, with the age they are chosen at, the
 * major gods that offer them, their myth units and their god power.
 */
import type { Age } from "../sim/player";

export interface MinorGod {
  readonly id: string;
  readonly name: string;
  /** The culture this god belongs to. */
  readonly culture: string;
  /** The age in which this god is chosen. */
  readonly age: Age;
  /** Major gods that offer this minor god. */
  readonly offeredTo: readonly string[];
  /** Myth units this god unlocks. */
  readonly mythUnits: readonly string[];
  /** The god power this god grants. */
  readonly power: string;
  /** One-line description for the choice screen. */
  readonly description: string;
}

export interface MajorGod {
  readonly id: string;
  readonly name: string;
  readonly culture: string;
  readonly description: string;
  /** The major god's own god power. */
  readonly power: string;
}

export const MAJOR_GODS: readonly MajorGod[] = [
  { id: "zeus", name: "Zeus", culture: "greek", power: "bolt", description: "Faster favor, infantry hit buildings harder, faster Hoplites." },
  { id: "hades", name: "Hades", culture: "greek", power: "sentinel", description: "Fallen soldiers may return as Shades; tougher myth units, longer range for archers and towers." },
  { id: "poseidon", name: "Poseidon", culture: "greek", power: "lure", description: "Free Hippocampus with the first Dock; Militia appear when his buildings fall." },
  { id: "ra", name: "Ra", culture: "egyptian", power: "rain", description: "Priests can boost buildings like the Pharaoh; farming bonus." },
  { id: "isis", name: "Isis", culture: "egyptian", power: "prosperity", description: "Monuments block enemy god powers nearby; cheaper technologies; Town Centers hold more population." },
  { id: "set", name: "Set", culture: "egyptian", power: "vision", description: "Pharaoh can summon Animals of Set; cheaper military buildings; faster early soldiers." },
  { id: "thor", name: "Thor", culture: "norse", power: "dwarven-mine", description: "Starts with Dwarves; Dwarven Armory upgrades in every age." },
  { id: "odin", name: "Odin", culture: "norse", power: "great-hunt", description: "Two Ravens scout after the first Temple; soldiers slowly heal; better hunting." },
  { id: "loki", name: "Loki", culture: "norse", power: "spy", description: "Receives free myth units over time; cheaper Ox Carts; faster building." },
  { id: "kronos", name: "Kronos", culture: "atlantean", power: "shockwave", description: "Free Titans over time; stronger defensive buildings." },
  { id: "gaia", name: "Gaia", culture: "atlantean", power: "vortex", description: "Myth units regenerate; forests grow back faster." },
  { id: "oranos", name: "Oranos", culture: "atlantean", power: "deconstruct", description: "Buildings cost less; Titan gate charges faster." },
];

export const MINOR_GODS: readonly MinorGod[] = [
  { id: "athena", name: "Athena", culture: "greek", age: "classical", offeredTo: ["zeus", "hades"], mythUnits: ["minotaur"], power: "restoration", description: "Infantry. Power: Restoration — heals an area." },
  { id: "hermes", name: "Hermes", culture: "greek", age: "classical", offeredTo: ["zeus", "poseidon"], mythUnits: ["centaur"], power: "ceasefire", description: "Cavalry. Power: Ceasefire — no fighting for 30 seconds." },
  { id: "ares", name: "Ares", culture: "greek", age: "classical", offeredTo: ["hades", "poseidon"], mythUnits: ["cyclops"], power: "pestilence", description: "Foot soldiers. Power: Pestilence — enemy buildings train slower and cannot attack." },
  { id: "apollo", name: "Apollo", culture: "greek", age: "heroic", offeredTo: ["zeus", "hades"], mythUnits: ["manticore"], power: "underworld-passage", description: "Archers, vision. Power: Underworld Passage — two linked portals." },
  { id: "dionysus", name: "Dionysus", culture: "greek", age: "heroic", offeredTo: ["zeus", "poseidon"], mythUnits: ["hydra"], power: "bronze", description: "Health, cavalry. Power: Bronze — troops take less damage." },
  { id: "aphrodite", name: "Aphrodite", culture: "greek", age: "heroic", offeredTo: ["hades", "poseidon"], mythUnits: ["nemean-lion"], power: "curse", description: "Villagers. Power: Curse — enemy units turn into pigs." },
  { id: "hera", name: "Hera", culture: "greek", age: "mythic", offeredTo: ["zeus"], mythUnits: ["medusa", "carcinos"], power: "lightning-storm", description: "Myth units. Power: Lightning Storm — many lightning strikes over an area." },
  { id: "hephaestus", name: "Hephaestus", culture: "greek", age: "mythic", offeredTo: ["zeus", "hades", "poseidon"], mythUnits: ["colossus"], power: "plenty", description: "Armory, unique units. Power: Plenty — a vault that produces resources." },
  { id: "artemis", name: "Artemis", culture: "greek", age: "mythic", offeredTo: ["hades", "poseidon"], mythUnits: ["chimera"], power: "earthquake", description: "Archers, heroes. Power: Earthquake — the ground cracks and buildings crumble." },
  // ---- Egyptian minor gods ----
  { id: "bast", name: "Bast", culture: "egyptian", age: "classical", offeredTo: ["ra", "isis"], mythUnits: ["sphinx"], power: "eclipse", description: "Laborers. Power: Eclipse — darkness that strengthens myth units." },
  { id: "ptah", name: "Ptah", culture: "egyptian", age: "classical", offeredTo: ["ra", "set"], mythUnits: ["wadjet"], power: "shifting-sands", description: "Technologies. Power: Shifting Sands — teleports own units." },
  { id: "anubis", name: "Anubis", culture: "egyptian", age: "classical", offeredTo: ["isis", "set"], mythUnits: ["anubite"], power: "plague-of-serpents", description: "Monuments. Power: Plague of Serpents — serpents bite enemies over time." },
  { id: "sobek", name: "Sobek", culture: "egyptian", age: "heroic", offeredTo: ["ra", "isis"], mythUnits: ["petsuchos"], power: "locust-swarm", description: "Buildings. Power: Locust Swarm — devours food sources." },
  { id: "sekhmet", name: "Sekhmet", culture: "egyptian", age: "heroic", offeredTo: ["ra", "set"], mythUnits: ["scarab"], power: "citadel", description: "Ranged and siege. Power: Citadel — strengthens the Town Center." },
  { id: "nephthys", name: "Nephthys", culture: "egyptian", age: "heroic", offeredTo: ["isis", "set"], mythUnits: ["scorpion-man"], power: "ancestors", description: "Pharaoh, Priests. Power: Ancestors — raises mummies." },
  { id: "osiris", name: "Osiris", culture: "egyptian", age: "mythic", offeredTo: ["ra", "isis"], mythUnits: ["mummy"], power: "son-of-osiris", description: "Pharaohs. Power: Son of Osiris — transforms the Pharaoh." },
  { id: "horus", name: "Horus", culture: "egyptian", age: "mythic", offeredTo: ["ra", "set"], mythUnits: ["avenger"], power: "tornado", description: "Infantry. Power: Tornado — a spinning funnel of destruction." },
  { id: "thoth", name: "Thoth", culture: "egyptian", age: "mythic", offeredTo: ["isis", "set"], mythUnits: ["phoenix"], power: "meteor", description: "War elephants. Power: Meteor — burning rocks from the sky." },
  // ---- Norse minor gods ----
  { id: "freyja", name: "Freyja", culture: "norse", age: "classical", offeredTo: ["thor", "odin"], mythUnits: ["valkyrie"], power: "forest-fire", description: "Cavalry, heroes. Power: Forest Fire — trees burn and spread." },
  { id: "heimdall", name: "Heimdall", culture: "norse", age: "classical", offeredTo: ["odin", "loki"], mythUnits: ["einheri"], power: "undermine", description: "Buildings. Power: Undermine — collapses enemy walls and towers." },
  { id: "forseti", name: "Forseti", culture: "norse", age: "classical", offeredTo: ["thor", "loki"], mythUnits: ["troll"], power: "healing-spring", description: "Infantry. Power: Healing Spring — heals over time." },
  { id: "skadi", name: "Skadi", culture: "norse", age: "heroic", offeredTo: ["thor", "odin"], mythUnits: ["frost-giant"], power: "frost", description: "Economy. Power: Frost — freezes enemy units." },
  { id: "njord", name: "Njord", culture: "norse", age: "heroic", offeredTo: ["odin", "loki"], mythUnits: ["mountain-giant"], power: "walking-woods", description: "Cavalry. Power: Walking Woods — trees come alive." },
  { id: "bragi", name: "Bragi", culture: "norse", age: "heroic", offeredTo: ["thor", "loki"], mythUnits: ["battle-boar"], power: "flaming-weapons", description: "Myth units, favor. Power: Flaming Weapons — more damage." },
  { id: "baldr", name: "Baldr", culture: "norse", age: "mythic", offeredTo: ["thor", "odin"], mythUnits: ["fire-giant"], power: "ragnarok", description: "Siege. Power: Ragnarok — workers become heroes." },
  { id: "hel", name: "Hel", culture: "norse", age: "mythic", offeredTo: ["loki"], mythUnits: ["frost-giant", "mountain-giant", "fire-giant"], power: "nidhogg", description: "Myth units. Power: Nidhogg — summons a dragon." },
  { id: "tyr", name: "Tyr", culture: "norse", age: "mythic", offeredTo: ["thor", "odin", "loki"], mythUnits: ["fenris-wolf"], power: "fimbulwinter", description: "Infantry. Power: Fimbulwinter — wolves attack enemy towns." },
  // ---- Atlantean minor gods ----
  { id: "leto", name: "Leto", culture: "atlantean", age: "classical", offeredTo: ["kronos", "gaia"], mythUnits: ["servant"], power: "vortex", description: "Workers. Power: Vortex — whisks units away." },
  { id: "atlas", name: "Atlas", culture: "atlantean", age: "classical", offeredTo: ["kronos", "oranos"], mythUnits: ["promethean"], power: "shockwave", description: "Military. Power: Shockwave — a blast of force." },
  { id: "hyperion", name: "Hyperion", culture: "atlantean", age: "classical", offeredTo: ["gaia", "oranos"], mythUnits: ["fire-siphon"], power: "meteor", description: "Siege ships. Power: Meteor." },
  { id: "prometheus", name: "Prometheus", culture: "atlantean", age: "heroic", offeredTo: ["kronos", "gaia"], mythUnits: ["promethean"], power: "flaming-weapons", description: "Fire. Power: Flaming Weapons." },
  { id: "rhea", name: "Rhea", culture: "atlantean", age: "heroic", offeredTo: ["kronos", "oranos"], mythUnits: ["servant"], power: "healing-spring", description: "Life. Power: Healing Spring." },
  { id: "theia", name: "Theia", culture: "atlantean", age: "heroic", offeredTo: ["gaia", "oranos"], mythUnits: ["fire-siphon"], power: "lightning-storm", description: "Sky. Power: Lightning Storm." },
  { id: "oceanus", name: "Oceanus", culture: "atlantean", age: "mythic", offeredTo: ["kronos", "gaia"], mythUnits: ["servant"], power: "locust-swarm", description: "Sea. Power: Locust Swarm." },
  { id: "helios", name: "Helios", culture: "atlantean", age: "mythic", offeredTo: ["kronos", "oranos"], mythUnits: ["promethean"], power: "eclipse", description: "Sun. Power: Eclipse." },
  { id: "aergia", name: "Aergia", culture: "atlantean", age: "mythic", offeredTo: ["gaia", "oranos"], mythUnits: ["titan"], power: "deconstruct", description: "Destruction. Power: Deconstruct — tears buildings apart." },
];

/** The minor god that brings a myth unit, or null for an ordinary unit. */
export function godOfMythUnit(unitId: string): MinorGod | null {
  return MINOR_GODS.find((god) => god.mythUnits.includes(unitId)) ?? null;
}

/** The two minor gods offered to a player advancing to an age, given the major god and earlier choices. */
export function minorGodChoices(majorGodId: string, age: Age, alreadyChosen: readonly string[]): readonly MinorGod[] {
  return MINOR_GODS.filter(
    (god) => god.age === age && god.offeredTo.includes(majorGodId) && !alreadyChosen.includes(god.id),
  );
}

/** The major gods a culture offers at game start. */
export function majorGodChoices(cultureId: string): readonly MajorGod[] {
  return MAJOR_GODS.filter((god) => god.culture === cultureId);
}

const BY_ID = new Map(MINOR_GODS.map((god) => [god.id, god]));

export function minorGod(id: string): MinorGod {
  const god = BY_ID.get(id);
  if (!god) throw new Error(`There is no minor god "${id}".`);
  return god;
}

export function majorGod(id: string): MajorGod {
  const god = MAJOR_GODS.find((g) => g.id === id);
  if (!god) throw new Error(`There is no major god "${id}".`);
  return god;
}
