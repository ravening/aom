/**
 * Replays: every order the players (and the AI) give is recorded in the
 * world's action log with the tick it happened on. A replay rebuilds the
 * match from its setup and seed, then applies the recorded actions at the
 * same ticks — because the simulation is deterministic, the match unfolds
 * exactly as it did.
 */
import { Building, Unit, World, type GatherTarget } from "./world";

/** A recorded target: props have no id, so they are recorded by index. */
export type RecordedTarget =
  | { kind: "prop"; index: number }
  | { kind: "building"; id: number }
  | { kind: "unit"; id: number };

/** One recorded order. Plain JSON, so it can live inside a save file. */
export interface ActionEntry {
  tick: number;
  op:
    | "move"
    | "gather"
    | "build"
    | "worship"
    | "garrison"
    | "unload"
    | "delete"
    | "place"
    | "train"
    | "research"
    | "attack"
    | "attackMove"
    | "trade"
    | "market"
    | "age"
    | "god"
    | "power"
    | "chat";
  args: unknown[];
}

/** Turns recorded data back into a live target. */
export function resolveTarget(world: World, recorded: RecordedTarget): GatherTarget | Unit | Building | null {
  if (recorded.kind === "unit") return world.units.find((u) => u.id === recorded.id) ?? null;
  if (recorded.kind === "building") return world.buildings.find((b) => b.id === recorded.id) ?? null;
  const prop = world.props[recorded.index];
  return prop ? { kind: "prop", prop } : null;
}

function unitsByIds(world: World, ids: number[]): Unit[] {
  const result: Unit[] = [];
  for (const id of ids) {
    const unit = world.units.find((u) => u.id === id && u.alive);
    if (unit) result.push(unit);
  }
  return result;
}

function containerByRecord(world: World, kind: string, id: number): Unit | Building | null {
  if (kind === "unit") return world.units.find((u) => u.id === id) ?? null;
  return world.buildings.find((b) => b.id === id) ?? null;
}

/**
 * Applies one recorded action to a world. Returns false if the action could
 * not be applied (its units are gone, say) — replays skip those.
 * Chat actions go to the optional chat handler (the Game re-applies cheats).
 */
export function applyAction(world: World, entry: ActionEntry, chat?: (text: string) => void): boolean {
  const a = entry.args;
  switch (entry.op) {
    case "move": {
      const units = unitsByIds(world, a[0] as number[]);
      if (units.length === 0) return false;
      world.moveOrder(units, a[1] as number, a[2] as number, a[3] as never);
      return true;
    }
    case "gather": {
      const units = unitsByIds(world, a[0] as number[]);
      const resolved = resolveTarget(world, a[1] as RecordedTarget);
      if (units.length === 0 || !resolved) return false;
      const target: GatherTarget =
        resolved instanceof Unit
          ? { kind: "animal", unit: resolved }
          : resolved instanceof Building
            ? { kind: "building", building: resolved }
            : resolved;
      world.gatherOrder(units, target);
      return true;
    }
    case "build": {
      const units = unitsByIds(world, a[0] as number[]);
      const building = world.buildings.find((b) => b.id === (a[1] as number));
      if (units.length === 0 || !building) return false;
      world.buildOrder(units, building);
      return true;
    }
    case "worship": {
      const units = unitsByIds(world, a[0] as number[]);
      const building = world.buildings.find((b) => b.id === (a[1] as number));
      if (units.length === 0 || !building) return false;
      world.worshipOrder(units, building);
      return true;
    }
    case "garrison": {
      const units = unitsByIds(world, a[0] as number[]);
      const container = containerByRecord(world, a[1] as string, a[2] as number);
      if (units.length === 0 || !container) return false;
      world.garrisonOrder(units, container);
      return true;
    }
    case "unload": {
      const container = containerByRecord(world, a[0] as string, a[1] as number);
      if (!container) return false;
      world.unloadOrder(container, a[2] as number | undefined, a[3] as number | undefined);
      return true;
    }
    case "delete": {
      const targets: (Unit | Building)[] = [];
      for (const t of a[0] as RecordedTarget[]) {
        const resolved = resolveTarget(world, t);
        if (resolved instanceof Unit || resolved instanceof Building) targets.push(resolved);
      }
      if (targets.length === 0) return false;
      world.deleteOrder(targets);
      return true;
    }
    case "place":
      world.placeBuilding(a[0] as string, a[1] as number, a[2] as number, a[3] as number);
      return true;
    case "train": {
      const building = world.buildings.find((b) => b.id === (a[0] as number));
      if (!building) return false;
      world.train(building, a[1] as string);
      return true;
    }
    case "research": {
      const building = world.buildings.find((b) => b.id === (a[0] as number));
      if (!building) return false;
      world.research(building, a[1] as string);
      return true;
    }
    case "attackMove": {
      const units = (a[0] as number[]).map((id) => world.units.find((u) => u.id === id)).filter((u) => u !== undefined);
      world.attackMoveOrder(units, a[1] as number, a[2] as number, a[3] as never);
      return true;
    }
    case "attack": {
      const units = unitsByIds(world, a[0] as number[]);
      const target = resolveTarget(world, a[1] as RecordedTarget);
      if (units.length === 0 || !(target instanceof Unit || target instanceof Building)) return false;
      world.attackOrder(units, target);
      return true;
    }
    case "trade": {
      const units = unitsByIds(world, a[0] as number[]);
      if (units.length === 0) return false;
      const destination = a[1] === null || a[1] === undefined ? undefined : world.buildings.find((b) => b.id === (a[1] as number));
      world.tradeOrder(units, destination);
      return true;
    }
    case "market": {
      const market = world.buildings.find((b) => b.id === (a[0] as number));
      if (!market) return false;
      world.exchangeAtMarket(market, a[1] as never, a[2] as never, a[3] as number);
      return true;
    }
    case "age":
      world.startAgeAdvance(a[0] as number);
      return true;
    case "god":
      world.chooseMinorGod(a[0] as number, a[1] as string);
      return true;
    case "power":
      world.castPower(a[0] as number, a[1] as string, a[2] as number, a[3] as number, a[4] as number);
      return true;
    case "chat":
      chat?.(a[0] as string);
      return true;
    default:
      return false;
  }
}

/** A compact fingerprint of the world, to prove a replay matches the original. */
export function fingerprint(world: World): string {
  const units = world.units
    .filter((u) => u.alive)
    .map((u) => [u.id, u.def.id, u.owner, Math.round(u.x * 100), Math.round(u.z * 100), Math.round(u.hp), u.state])
    .sort((a, b) => (a[0] as number) - (b[0] as number));
  const buildings = world.buildings
    .filter((b) => b.alive)
    .map((b) => [b.id, b.def.id, b.owner, Math.round(b.x * 100), Math.round(b.z * 100), Math.round(b.hp), b.state])
    .sort((a, b) => (a[0] as number) - (b[0] as number));
  const players = world.players.map((p) => [
    p.id,
    p.age,
    Math.round(p.resources.food),
    Math.round(p.resources.wood),
    Math.round(p.resources.gold),
    Math.round(p.resources.favor),
  ]);
  return JSON.stringify({ tick: world.currentTick, units, buildings, players });
}
