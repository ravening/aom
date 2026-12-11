/**
 * Scenarios made in the editor: a map, players, victory conditions and any
 * number of placed units, buildings and props. Plain data, saved to
 * localStorage, and turned into a playable match with buildScenarioMatch.
 */
import { allBuildingDefs, buildingDef } from "../data/buildings";
import { culture } from "../data/cultures";
import { majorGodChoices } from "../data/gods";
import { allMaps, mapDef } from "../data/maps";
import { defaultSetup, MAP_SIZES, GAME_MODES, VICTORY_OPTIONS, type GameMode, type GameSetup, type MapSize, type VictoryCondition } from "../data/setup";
import { unitDef, allUnitDefs } from "../data/units";
import { relicDefAt } from "../data/relics";
import { buildMatch, type BuiltMatch } from "../core/match";
import type { Difficulty } from "../ai/ai";
import type { Prop, PropKind } from "../sim/terrain";
import type { TriggerDef } from "../sim/triggers";

export interface Placement {
  kind: "unit" | "building" | "prop";
  /** Unit or building def id, or a prop kind. */
  defId: string;
  owner: number;
  x: number;
  z: number;
}

export interface ScenarioPlayer {
  culture: string;
  majorGod: string;
  color: number;
  team: number;
  isComputer: boolean;
  difficulty: Difficulty;
}

export interface Scenario {
  version: 1;
  name: string;
  mapId: string;
  size: MapSize;
  /** Fixed seed; zero means random when played. */
  seed: number;
  mode: GameMode;
  victories: VictoryCondition[];
  timeLimitMinutes: number;
  allowCheats: boolean;
  revealMap: boolean;
  /** Locked alliances stand for the whole scenario. */
  lockDiplomacy?: boolean;
  players: ScenarioPlayer[];
  placements: Placement[];
  /** Scripted triggers evaluated by the simulation; absent in older scenarios. */
  triggers?: TriggerDef[];
}

const SCENARIOS_KEY = "pantheon-clash.scenarios";

export function defaultScenario(): Scenario {
  return {
    version: 1,
    name: "My scenario",
    mapId: "acropolis",
    size: "normal",
    seed: 0,
    mode: "supremacy",
    victories: ["conquest"],
    timeLimitMinutes: 20,
    allowCheats: true,
    revealMap: false,
    players: [
      { culture: "greek", majorGod: "zeus", color: 0, team: 0, isComputer: false, difficulty: "hard" },
      { culture: "egyptian", majorGod: "ra", color: 1, team: 1, isComputer: true, difficulty: "moderate" },
    ],
    placements: [],
  };
}

/** The scenario as a lobby-style setup (before any placements). */
export function scenarioToSetup(sc: Scenario): GameSetup {
  const base = defaultSetup();
  return {
    ...base,
    mapId: sc.mapId,
    size: sc.size,
    mode: sc.mode,
    victories: [...sc.victories],
    timeLimitMinutes: sc.timeLimitMinutes,
    allowCheats: sc.allowCheats,
    revealMap: sc.revealMap,
    diplomacyLocked: sc.lockDiplomacy ?? false,
    seed: sc.seed,
    objectives: undefined,
    players: sc.players.map((p, i) => ({
      slot: i,
      name: i === 0 ? "You" : `Player ${i + 1}`,
      culture: p.culture,
      majorGod: p.majorGod,
      color: p.color,
      team: p.team,
      isComputer: p.isComputer,
      difficulty: p.difficulty,
      handicap: 1,
    })),
  };
}

const PROP_DEFAULTS: Record<PropKind, { resource: "food" | "wood" | "gold" | null; amount: number }> = {
  tree: { resource: "wood", amount: 200 },
  pine: { resource: "wood", amount: 200 },
  rock: { resource: null, amount: 0 },
  gold: { resource: "gold", amount: 500 },
  berries: { resource: "food", amount: 150 },
  relic: { resource: null, amount: 1 },
  fish: { resource: "food", amount: 120 },
};

/** Builds a playable match from a scenario: standard start plus the placements. */
export function buildScenarioMatch(sc: Scenario): BuiltMatch {
  const match = buildMatch(scenarioToSetup(sc));
  const world = match.world;
  let placedRelics = 0;
  for (const p of sc.placements) {
    if (p.kind === "unit") {
      world.spawn(p.defId, p.owner, p.x, p.z);
    } else if (p.kind === "building") {
      const check = world.canPlace(p.defId, p.x, p.z);
      if (check.ok) {
        const b = world.placeBuilding(p.defId, p.owner, p.x, p.z);
        b.state = "complete";
        b.progress = 1;
      }
    } else {
      const defaults = PROP_DEFAULTS[p.defId as PropKind];
      const prop: Prop = {
        kind: p.defId as PropKind,
        x: p.x,
        z: p.z,
        rotation: (p.x * 13 + p.z * 7) % Math.PI,
        scale: 1,
        resource: defaults.resource,
        amount: defaults.amount,
        relicId: p.defId === "relic" ? relicDefAt(placedRelics++).id : undefined,
      };
      world.props.push(prop);
    }
  }
  if (sc.triggers && sc.triggers.length > 0) {
    world.triggers = JSON.parse(JSON.stringify(sc.triggers)) as TriggerDef[];
  }
  return match;
}

// ---- Saved scenarios ----

export function listScenarios(): { id: string; name: string; date: string; scenario: Scenario }[] {
  try {
    const raw = localStorage.getItem(SCENARIOS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as { id: string; name: string; date: string; scenario: Scenario }[];
  } catch {
    return [];
  }
}

export function saveScenario(name: string, scenario: Scenario): void {
  const all = listScenarios().filter((s) => s.name !== name);
  all.unshift({ id: `scenario-${Date.now()}`, name, date: new Date().toLocaleString(), scenario });
  while (all.length > 20) all.pop();
  localStorage.setItem(SCENARIOS_KEY, JSON.stringify(all));
}

export function deleteScenario(id: string): void {
  localStorage.setItem(SCENARIOS_KEY, JSON.stringify(listScenarios().filter((s) => s.id !== id)));
}

// ---- Editor helpers (palettes) ----

/** Unit defs placeable for a player of this culture. */
export function placeableUnits(cultureId: string): readonly (ReturnType<typeof unitDef>)[] {
  const prefix = culture(cultureId).prefix;
  return allUnitDefs().filter((d) => d.id.startsWith(prefix));
}

/** Building defs placeable for a player of this culture. */
export function placeableBuildings(cultureId: string) {
  const prefix = culture(cultureId).prefix;
  return allBuildingDefs().filter((b) => b.id.startsWith(prefix));
}

export const PROP_KINDS: readonly PropKind[] = ["tree", "pine", "rock", "gold", "berries", "relic", "fish"];

export { allMaps, mapDef, majorGodChoices, MAP_SIZES, GAME_MODES, VICTORY_OPTIONS, buildingDef };
