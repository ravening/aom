/**
 * Building a match from a lobby setup, and saving/loading whole matches.
 * A match is fully described by its setup (map, size, mode, players) plus the
 * seed: the map regenerates from the seed and the changing state is saved on
 * top of it.
 */
import { mapDef, type GeneratedMap } from "../data/maps";
import { allBuildingDefs } from "../data/buildings";
import { culture } from "../data/cultures";
import { majorGod } from "../data/gods";
import { defaultSetup, type GameSetup } from "../data/setup";
import { generateProps, type Prop, type Terrain } from "../sim/terrain";
import { deserializeWorld, serializeWorld, type SaveData } from "../sim/save";
import type { ActionEntry } from "../sim/replay";
import { VictoryTracker, type VictorySaveState } from "../sim/victory";
import { World } from "../sim/world";
import { unitDef } from "../data/units";
import { Rng } from "../sim/rng";

export interface BuiltMatch {
  setup: GameSetup;
  seed: number;
  terrain: Terrain;
  props: Prop[];
  world: World;
  map: GeneratedMap;
  victory: VictoryTracker;
  /** Where each player's town started, for the camera and the AI. */
  startSpots: { x: number; z: number }[];
}

export interface MatchSave {
  id: string;
  name: string;
  date: string;
  match: MatchSaveData;
}

export interface MatchSaveData {
  version: 2;
  setup: GameSetup;
  seed: number;
  victory: VictorySaveState;
  world: SaveData;
  /** Every recorded order, for watching the match as a replay. */
  actions?: ActionEntry[];
}

const SAVES_KEY = "pantheon-clash.saves.v2";

/** Resources each mode starts with. */
const MODE_RESOURCES: Record<string, { food: number; wood: number; gold: number; favor: number }> = {
  supremacy: { food: 100, wood: 100, gold: 50, favor: 0 },
  deathmatch: { food: 1500, wood: 1500, gold: 1500, favor: 100 },
  lightning: { food: 250, wood: 250, gold: 150, favor: 10 },
  nomad: { food: 300, wood: 250, gold: 100, favor: 0 },
};

/** Builds the world for a setup: map, players, starting towns and units. */
export function buildMatch(setup: GameSetup): BuiltMatch {
  const seed = setup.seed !== 0 ? setup.seed : (Math.floor(Math.random() * 0x7fffffff) + 1);
  const map = mapDef(setup.mapId);
  const gen = map.generate(setup.size, setup.players.length, seed);
  const nomad = setup.mode === "nomad" || gen.nomad;
  const world = new World(gen.terrain, gen.props, {
    extraSettlements: gen.extraSettlements,
    settlementCount: nomad ? 8 + setup.players.length * 2 : undefined,
  });

  for (const ps of setup.players) {
    const player = world.addPlayer();
    player.culture = ps.culture;
    player.majorGod = ps.majorGod;
    player.name = ps.name;
    player.color = ps.color;
    player.team = ps.team;
    player.isComputer = ps.isComputer;
    player.handicap = ps.handicap;
    player.cheatsAllowed = setup.allowCheats;
    player.explored = setup.revealMap;
    const resources = MODE_RESOURCES[setup.mode] ?? MODE_RESOURCES.supremacy!;
    player.resources.food = resources.food;
    player.resources.wood = resources.wood;
    player.resources.gold = resources.gold;
    player.resources.favor = resources.favor;
    if (setup.mode === "deathmatch") player.age = "mythic";
    if (setup.mode === "lightning") player.lightning = true;
  }

  // Assign starting settlement spots: spread players around the map centre.
  const free = world.freeSettlements();
  const startSpots: { x: number; z: number }[] = [];
  const used = new Set<number>();
  for (const ps of setup.players) {
    // Pick the free spot closest to the point opposite the already-placed players.
    let bestIndex = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < free.length; i++) {
      if (used.has(i)) continue;
      const spot = free[i]!;
      let score = Math.hypot(spot.x, spot.z); // prefer away from centre first
      for (const placed of startSpots) score -= Math.hypot(spot.x - placed.x, spot.z - placed.z) * 0.5;
      // Alternate sides: player 0 near centre-ish, others far.
      if (ps.slot % 2 === 1) score = -score;
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    const spot = bestIndex >= 0 ? free[bestIndex]! : free[0]!;
    used.add(bestIndex >= 0 ? bestIndex : 0);
    startSpots.push({ x: spot.x, z: spot.z });
  }

  // Starting towns and units.
  const rng = new Rng(seed ^ 0xdee4);
  /** Spawns a land unit at (x, z), nudged to the nearest walkable cell when blocked by a prop. */
  const spawnOnLand = (defId: string, owner: number, x: number, z: number) => {
    if (world.grid.isBlockedWorld(x, z)) {
      const cell = world.grid.nearestFree(x, z, 40);
      if (cell) {
        x = world.grid.minX + (cell.cx + 0.5) * world.grid.cellSize;
        z = world.grid.minZ + (cell.cz + 0.5) * world.grid.cellSize;
      }
    }
    return world.spawn(defId, owner, x, z);
  };
  // Place every Town Center first: a later town's blocked footprint must not
  // land on top of an earlier player's starting units.
  setup.players.forEach((ps, i) => {
    if (nomad) return;
    const tc = world.placeBuilding(culture(ps.culture).townCenter, i, startSpots[i]!.x, startSpots[i]!.z);
    tc.state = "complete";
    tc.progress = 1;
  });
  setup.players.forEach((ps, i) => {
    const spot = startSpots[i]!;
    const cult = culture(ps.culture);
    for (const start of cult.startUnits) {
      for (let k = 0; k < start.count; k++) {
        const angle = rng.range(0, Math.PI * 2);
        const distance = 2.5 + k * 1.2;
        spawnOnLand(start.defId, i, spot.x + Math.cos(angle) * distance, spot.z + Math.sin(angle) * distance);
      }
    }
    // Nomad: extra workers so the town can be founded quickly.
    if (nomad) {
      for (let k = 0; k < 2; k++) {
        spawnOnLand(cult.workers[0]!, i, spot.x + 2 + k * 1.5, spot.z + 3);
      }
    }
    // Deathmatch: a ready army around the town, from this culture's military buildings.
    if (setup.mode === "deathmatch") {
      const militaryIds = allBuildingDefs()
        .filter((b) => b.id.startsWith(cult.prefix) && b.trains)
        .flatMap((b) => b.trains ?? [])
        .filter((id) => {
          try {
            const d = unitDef(id);
            return d.attack !== undefined && d.role !== "worker";
          } catch {
            return false;
          }
        });
      for (let k = 0; k < 8 && militaryIds.length > 0; k++) {
        const defId = militaryIds[k % militaryIds.length]!;
        spawnOnLand(defId, i, spot.x + Math.cos(k) * 5, spot.z + Math.sin(k) * 5);
      }
    }
    // Huntable animals near each town (neutral, owned by nobody's enemy list).
    for (let k = 0; k < 5; k++) {
      const angle = rng.range(0, Math.PI * 2);
      const distance = rng.range(8, 20);
      spawnOnLand("deer", world.players.length - 1, spot.x + Math.cos(angle) * distance, spot.z + Math.sin(angle) * distance);
    }
  });

  // Grant each player their major god's power.
  for (const player of world.players) {
    const god = majorGod(player.majorGod);
    if (!player.powers.includes(god.power)) player.powers.push(god.power);
  }

  const victory = new VictoryTracker(setup);
  world.actionLog = []; // record every order from the first tick, for replays
  return { setup, seed, terrain: gen.terrain, props: gen.props, world, map: gen, victory, startSpots };
}

/** Serializes a whole match (setup + seed + victory state + world) for saving. */
export function serializeMatch(match: BuiltMatch): MatchSaveData {
  return {
    version: 2,
    setup: match.setup,
    seed: match.seed,
    victory: match.victory.serialize(),
    world: serializeWorld(match.world, match.seed),
    actions: match.world.actionLog ?? undefined,
  };
}

/** Rebuilds a match from saved data. */
export function deserializeMatch(data: MatchSaveData): BuiltMatch {
  if (data.version !== 2) throw new Error("This save file is from another version of the game.");
  const map = mapDef(data.setup.mapId);
  const gen = map.generate(data.setup.size, data.setup.players.length, data.seed);
  const terrain = gen.terrain;
  const props = generateProps(terrain, data.seed, { fish: gen.fish, density: 1 });
  const world = deserializeWorld(terrain, props, data.world);
  // Keep recording (and keep the earlier history) so a re-save has the full log.
  world.actionLog = data.actions ? [...data.actions] : [];
  const victory = new VictoryTracker(data.setup);
  victory.restore(data.victory);
  const startSpots = data.setup.players.map((_, i) => {
    const tc = world.townCenterOf(i);
    return tc ? { x: tc.x, z: tc.z } : { x: world.settlements[i]?.x ?? 0, z: world.settlements[i]?.z ?? 0 };
  });
  return { setup: data.setup, seed: data.seed, terrain, props, world, map: gen, victory, startSpots };
}

// ---- Saved games in localStorage ----

export function listSaves(): MatchSave[] {
  try {
    const raw = localStorage.getItem(SAVES_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as MatchSave[];
  } catch {
    return [];
  }
}

export function saveGame(name: string, match: BuiltMatch): MatchSave {
  const saves = listSaves();
  const entry: MatchSave = {
    id: `save-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    name,
    date: new Date().toLocaleString(),
    match: serializeMatch(match),
  };
  saves.unshift(entry);
  while (saves.length > 20) saves.pop();
  localStorage.setItem(SAVES_KEY, JSON.stringify(saves));
  return entry;
}

export function loadGame(id: string): BuiltMatch {
  const found = listSaves().find((s) => s.id === id);
  if (!found) throw new Error("That saved game is gone.");
  return deserializeMatch(found.match);
}

export function deleteSave(id: string): void {
  const saves = listSaves().filter((s) => s.id !== id);
  localStorage.setItem(SAVES_KEY, JSON.stringify(saves));
}

/**
 * Rebuilds a saved match at its starting state together with its recorded
 * action log, so it can be watched again as a replay.
 */
export function replayMatch(save: MatchSave): { match: BuiltMatch; actions: ActionEntry[] } {
  const data = save.match;
  if (!data.actions || data.actions.length === 0) throw new Error("That save has no recorded actions to replay.");
  const match = buildMatch({ ...data.setup, seed: data.seed });
  return { match, actions: data.actions };
}

export { defaultSetup };
