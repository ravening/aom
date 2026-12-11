/**
 * Cheat codes, as plain data. Each code is typed in capital letters in the chat
 * box. A code only works once the feature it needs exists; "since" names the
 * milestone that enabled it.
 */
export interface CheatDef {
  /** The code exactly as typed, in capital letters. */
  readonly code: string;
  readonly description: string;
  /** Milestone that enabled it: 3 = economy, 4 = military, 5 = gods, 12 = Atlanteans. */
  readonly since: number;
}

export const CHEAT_DEFS: readonly CheatDef[] = [
  { code: "JUNK FOOD NIGHT", description: "+1000 food", since: 3 },
  { code: "TROJAN HORSE FOR SALE", description: "+1000 wood", since: 3 },
  { code: "ATM OF EREBUS", description: "+1000 gold", since: 3 },
  { code: "MOUNT OLYMPUS", description: "+100 favor", since: 3 },
  { code: "LAY OF THE LAND", description: "Reveal the whole map", since: 3 },
  { code: "UNCERTAINTY AND DOUBT", description: "Hide the map again", since: 3 },
  { code: "L33T SUPA H4X0R", description: "Training, building and research become almost instant", since: 3 },
  { code: "LETS GO! NOW!", description: "Fast game speed", since: 3 },
  { code: "CONSIDER THE INTERNET", description: "Slow game speed", since: 3 },
  { code: "DIVINE INTERVENTION", description: "Restore all used god powers", since: 5 },
  { code: "PANDORAS BOX", description: "Get four random god powers", since: 5 },
  { code: "WRATH OF THE GODS", description: "Lightning Storm, Earthquake, Meteor and Tornado", since: 5 },
  { code: "GOATUNHEIM", description: "Every unit on the map becomes a goat", since: 3 },
  { code: "SET ASCENDANT", description: "Take control of every animal on the map", since: 3 },
  { code: "THRILL OF VICTORY", description: "Win instantly", since: 6 },
  { code: "CHANNEL SURFING", description: "Skip to the next campaign mission", since: 13 },
  { code: "BAWK BAWK BOOM", description: "Chicken Storm", since: 4 },
  { code: "I WANT TEH MONKEYS!!!1!", description: "100 monkeys at the Town Center", since: 4 },
  { code: "WUV WOO", description: "A flying purple hippo", since: 4 },
  { code: "TINES OF POWER", description: "A Forkboy", since: 4 },
  { code: "O CANADA", description: "A laser bear", since: 4 },
  { code: "ISIS HEAR MY PLEA", description: "The campaign heroes appear", since: 13 },
  { code: "ATLANTIS REBORN", description: "The second group of campaign heroes", since: 12 },
  { code: "RED TIDE", description: "The water turns red and the fish die", since: 8 },
  { code: "MR. MONDAY", description: "The computer opponent gets a big handicap boost", since: 6 },
  { code: "ENGINEERED GRAIN", description: "Herd animals fatten instantly", since: 3 },
  { code: "IN DARKEST NIGHT", description: "Cycle through four lighting settings", since: 3 },
  { code: "TITANOMACHY", description: "A Titan appears at the Town Center", since: 12 },
  { code: "TINFOIL HAT", description: "Ownership of all units is shuffled at random", since: 4 },
  { code: "RESET BUTTON", description: "Every building is packed up for rebuilding", since: 4 },
  { code: "BARKBARKBARKBARKBARK", description: "A dog appears at the Town Center", since: 4 },
  { code: "FEAR THE FORAGE", description: "Berry bushes come alive", since: 3 },
];

/**
 * Cheat lookup is forgiving about apostrophes and spacing: the canonical
 * AoM spelling is "PANDORA'S BOX" (with the apostrophe), and a player typing
 * it exactly as every guide lists it must not silently get an ordinary chat
 * message instead of the cheat.
 */
function normalizeCode(code: string): string {
  return code
    .replace(/[‘’'`]/g, "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, " ");
}

const BY_CODE = new Map(CHEAT_DEFS.map((def) => [normalizeCode(def.code), def]));

export function cheatDef(code: string): CheatDef | undefined {
  return BY_CODE.get(normalizeCode(code));
}
