/**
 * One player's state: resources, age, flags from cheats.
 */
export interface Resources {
  food: number;
  wood: number;
  gold: number;
  favor: number;
}

export type Age = "archaic" | "classical" | "heroic" | "mythic";

export class Player {
  readonly id: number;
  readonly resources: Resources = { food: 100, wood: 100, gold: 50, favor: 0 };
  age: Age = "archaic";
  /** The culture this player plays (greek, egyptian, norse, atlantean). */
  culture = "greek";
  /** The chosen major god. */
  majorGod = "zeus";
  /** Display name and colour index (into the player-colour table). */
  name = "Player";
  color = 0;
  team = 0;
  isComputer = false;
  /** Minor gods chosen at each age advance, in order. */
  readonly minorGods: string[] = [];
  /** The ages this player has already picked a minor god for, so the choice is asked once. */
  readonly godChoiceAges: Age[] = [];
  /** Technologies this player has researched. */
  readonly technologies: string[] = [];
  /** God power ids this player has available (one per age, each usable once). */
  readonly powers: string[] = [];
  /** God power ids already used. */
  readonly usedPowers: string[] = [];
  /** Age advance in progress at the Town Center: seconds left. */
  ageAdvanceRemaining = 0;
  ageAdvanceTarget: Age | null = null;
  /** LAY OF THE LAND: the whole map is explored for this player. */
  explored = false;
  /** L33T SUPA H4X0R: building, training and research are almost instant. */
  instant = false;
  /** MR. MONDAY: a handicap boost for a computer player (milestone 6). */
  handicap = 1;
  /** Cheat codes are always on — in every mode, including the campaign. */
  cheatsAllowed = true;
  /** Lightning mode: training and building are faster and units cost less. */
  lightning = false;

  constructor(id: number) {
    this.id = id;
    // Every player starts on their own team unless the match assigns allies.
    this.team = id;
  }

  add(resource: keyof Resources, amount: number): void {
    this.resources[resource] = Math.max(0, this.resources[resource] + amount);
  }

  canAfford(cost: Partial<Resources>): boolean {
    return (
      (cost.food === undefined || this.resources.food >= cost.food) &&
      (cost.wood === undefined || this.resources.wood >= cost.wood) &&
      (cost.gold === undefined || this.resources.gold >= cost.gold) &&
      (cost.favor === undefined || this.resources.favor >= cost.favor)
    );
  }

  spend(cost: Partial<Resources>): void {
    if (cost.food !== undefined) this.resources.food -= cost.food;
    if (cost.wood !== undefined) this.resources.wood -= cost.wood;
    if (cost.gold !== undefined) this.resources.gold -= cost.gold;
    if (cost.favor !== undefined) this.resources.favor -= cost.favor;
  }
}
