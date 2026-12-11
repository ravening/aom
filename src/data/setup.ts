/**
 * What a match is set up with: the lobby settings. Plain data, so the lobby UI,
 * the match builder and the save files all share one shape.
 */
import type { Difficulty } from "../ai/ai";

export type MapSize = "small" | "normal" | "large" | "giant";

export const MAP_SIZES: readonly MapSize[] = ["small", "normal", "large", "giant"];

/** Cells along each side of the map for each size (at 1.5 world units per cell). */
export const SIZE_CELLS: Record<MapSize, number> = {
  small: 90,
  normal: 120,
  large: 155,
  giant: 195,
};

export type GameMode = "supremacy" | "deathmatch" | "lightning" | "nomad" | "treaty" | "regicide";

export const GAME_MODES: readonly { id: GameMode; name: string; description: string }[] = [
  { id: "supremacy", name: "Supremacy", description: "Standard game: start in the Archaic Age and destroy the enemy." },
  { id: "deathmatch", name: "Deathmatch", description: "Start in the Mythic Age with a large army and plenty of resources." },
  { id: "lightning", name: "Lightning", description: "Training and building are faster and units cost less, for short matches." },
  { id: "nomad", name: "Nomad", description: "No Town Center at the start: find a settlement spot and build one." },
  { id: "treaty", name: "Treaty", description: "Five minutes of peace: no attacks while both towns grow." },
  { id: "regicide", name: "Regicide", description: "Protect your King: if he falls in battle, you lose the game." },
];

export type VictoryCondition = "conquest" | "wonder" | "settlement" | "timelimit" | "relic" | "suddenDeath" | "kingOfTheHill";

export const VICTORY_OPTIONS: readonly { id: VictoryCondition; name: string; description: string }[] = [
  { id: "conquest", name: "Conquest", description: "Destroy all enemy buildings and units." },
  { id: "wonder", name: "Wonder", description: "Build a Wonder and keep it standing until the countdown ends." },
  { id: "settlement", name: "Settlement", description: "Hold at least 60% of all settlement spots for 60 seconds." },
  { id: "timelimit", name: "Time limit", description: "When the time runs out, the player with the highest score wins." },
  { id: "relic", name: "Capture the Relic", description: "Carry the central relic to your Town Center and hold it there for 10 seconds." },
  { id: "suddenDeath", name: "Sudden Death", description: "Lose your Town Center and fail to rebuild within 2 minutes and you are out." },
  { id: "kingOfTheHill", name: "King of the Hill", description: "Hold a Town Center on the centre settlement for 60 seconds." },
];

export interface PlayerSetup {
  /** Slot 0 is the human player. */
  slot: number;
  name: string;
  culture: string;
  majorGod: string;
  /** Index into the player-colour table. */
  color: number;
  team: number;
  isComputer: boolean;
  difficulty: Difficulty;
  /** Handicap: multiplies this player's gathering and building speed (lobby setting). */
  handicap: number;
}

export interface GameSetup {
  mapId: string;
  size: MapSize;
  mode: GameMode;
  victories: VictoryCondition[];
  /** Minutes for the time-limit victory. */
  timeLimitMinutes: number;
  gameSpeed: number;
  allowCheats: boolean;
  revealMap: boolean;
  /** Locked alliances: team assignments stand for the whole match. */
  diplomacyLocked?: boolean;
  /** Fixed seed; a random one is chosen when zero. */
  seed: number;
  /** Campaign missions put their own objectives here; the score screen shows them first. */
  objectives?: string[];
  players: PlayerSetup[];
}

/** The default skirmish: Greeks vs the computer on Acropolis, normal size, supremacy. */
export function defaultSetup(): GameSetup {
  return {
    mapId: "acropolis",
    size: "normal",
    mode: "supremacy",
    victories: ["conquest"],
    timeLimitMinutes: 20,
    gameSpeed: 1,
    allowCheats: true,
    revealMap: false,
    seed: 0,
    players: [
      { slot: 0, name: "You", culture: "greek", majorGod: "zeus", color: 0, team: 0, isComputer: false, difficulty: "hard", handicap: 1 },
      { slot: 1, name: "Enemy", culture: "greek", majorGod: "zeus", color: 1, team: 1, isComputer: true, difficulty: "hard", handicap: 1 },
    ],
  };
}
