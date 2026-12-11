/**
 * Saving and loading: the whole simulation state as plain JSON.
 * The map itself is regenerated from its seed, so only the changing state
 * (units, buildings, resources, prop amounts) needs to be stored.
 * Pure data — testable without a browser.
 */
import { buildingDef } from "../data/buildings";
import { minorGod } from "../data/gods";
import { unitDef } from "../data/units";
import { Unit, World, type GatherTarget } from "./world";
import type { TriggerDef } from "./triggers";
import type { Terrain, Prop } from "./terrain";

export interface SaveData {
  version: 1;
  seed: number;
  tick: number;
  players: {
    resources: { food: number; wood: number; gold: number; favor: number };
    age: string;
    culture: string;
    majorGod: string;
    name: string;
    color: number;
    team: number;
    isComputer: boolean;
    minorGods: string[];
    godChoiceAges: string[];
    technologies: string[];
    powers: string[];
    usedPowers: string[];
    explored: boolean;
    instant: boolean;
    handicap: number;
    cheatsAllowed: boolean;
    lightning: boolean;
  }[];
  units: {
    id: number;
    def: string;
    owner: number;
    x: number;
    z: number;
    hp: number;
    heading: number;
    state: string;
    stance: string;
    alive: boolean;
    foodAmount: number;
    hasRelic: boolean;
    relicId: string | null;
    relicPropIndex: number | null;
    path: { x: number; z: number }[] | null;
    pathIndex: number;
    carry: number;
    gatherResource: string;
    gatherPhase: string;
    gatherTarget: { kind: string; unitId?: number; buildingId?: number; propIndex?: number } | null;
    buildTargetId: number | null;
    attackTargetId: number | null;
    attackTargetIsBuilding: boolean;
    dropOffId: number | null;
    garrisonedIn: number | null;
    tradeFromId: number | null;
    tradeToId: number | null;
    tradePhase: string;
    tradeTimer: number;
    formation: string | null;
    formationSlot: { x: number; z: number } | null;
    tempDef: string | null;
    tempDefUntil: number;
  }[];
  buildings: {
    id: number;
    def: string;
    owner: number;
    x: number;
    z: number;
    hp: number;
    state: string;
    progress: number;
    alive: boolean;
    queue: { unitId: string; remaining: number; total?: number }[];
    rally: { x: number; z: number } | null;
    autoQueue: string[];
    garrisoned: number[];
    wonderRemaining: number | null;
    ritualCharging?: boolean;
    ritualRemaining?: number;
    ritualTotal?: number;
  }[];
  /** Remaining amounts of props that can run out, by index into the props array. */
  propAmounts: [number, number][];
  /** Scenario triggers and which of them already fired (absent in older saves). */
  triggers?: { defs: TriggerDef[]; fired: string[] };
  /** Live market rates (absent in older saves). */
  marketRates?: { food: number; wood: number; gold: number };
  diplomacyLocked?: boolean;
  /** Explored fog-of-war cells for player 0 (absent in older saves). */
  fogExplored?: number[];
  /** Relic shrines: [prop index, x, z, relic id] (absent in older saves). */
  relicProps?: [number, number, number, string | null][];
  settlements: { x: number; z: number; usedBy: number }[];
}

/** Serializes the world to plain JSON-safe data. */
export function serializeWorld(world: World, seed: number): SaveData {
  return {
    version: 1,
    seed,
    tick: world.currentTick,
    players: world.players.map((p) => ({
      resources: { ...p.resources },
      age: p.age,
      culture: p.culture,
      majorGod: p.majorGod,
      name: p.name,
      color: p.color,
      team: p.team,
      isComputer: p.isComputer,
      minorGods: [...p.minorGods],
      godChoiceAges: [...p.godChoiceAges],
      technologies: [...p.technologies],
      powers: [...p.powers],
      usedPowers: [...p.usedPowers],
      explored: p.explored,
      instant: p.instant,
      handicap: p.handicap,
      cheatsAllowed: p.cheatsAllowed,
      lightning: p.lightning,
    })),
    units: world.units.map((u) => ({
      id: u.id,
      def: u.def.id,
      owner: u.owner,
      x: u.x,
      z: u.z,
      hp: u.hp,
      heading: u.heading,
      state: u.state,
      stance: u.stance,
      alive: u.alive,
      foodAmount: u.foodAmount,
      hasRelic: u.hasRelic,
      relicId: u.relicId,
      relicPropIndex: u.relicProp ? world.props.indexOf(u.relicProp) : null,
      path: u.path ? u.path.map((p) => ({ x: p.x, z: p.z })) : null,
      pathIndex: u.pathIndex,
      carry: u.carry,
      gatherResource: u.gatherResource,
      gatherPhase: u.gatherPhase,
      gatherTarget: serializeGatherTarget(world, u.gatherTarget),
      buildTargetId: u.buildTarget ? u.buildTarget.id : null,
      attackTargetId: u.attackTarget ? u.attackTarget.id : null,
      attackTargetIsBuilding: u.attackTarget ? !(u.attackTarget instanceof Unit) : false,
      dropOffId: u.dropOff ? u.dropOff.id : null,
      garrisonedIn: u.garrisonedIn,
      tradeFromId: u.tradeFrom ? u.tradeFrom.id : null,
      tradeToId: u.tradeTo ? u.tradeTo.id : null,
      tradePhase: u.tradePhase,
      tradeTimer: u.tradeTimer,
      formation: u.formation,
      formationSlot: u.formationSlot ? { ...u.formationSlot } : null,
      tempDef: u.tempDef ? u.tempDef.id : null,
      tempDefUntil: u.tempDefUntil,
    })),
    buildings: world.buildings.map((b) => ({
      id: b.id,
      def: b.def.id,
      owner: b.owner,
      x: b.x,
      z: b.z,
      hp: b.hp,
      state: b.state,
      progress: b.progress,
      alive: b.alive,
      queue: b.trainQueue.map((q) => ({ ...q })),
      rally: b.rally ? { ...b.rally } : null,
      autoQueue: [...b.autoQueue],
      garrisoned: [...b.garrisoned],
      wonderRemaining: b.wonderRemaining,
      ritualCharging: b.ritualCharging,
      ritualRemaining: b.ritualRemaining,
      ritualTotal: b.ritualTotal,
    })),
    propAmounts: world.props.map((prop, i) => [i, prop.amount] as [number, number]),
    settlements: world.settlements.map((s) => ({ x: s.x, z: s.z, usedBy: s.usedBy })),
    triggers: world.triggers.length > 0 ? world.serializeTriggers() : undefined,
    marketRates: { ...world.marketRates },
    diplomacyLocked: world.diplomacyLocked,
    fogExplored: world.fog.exploredIndices(),
    relicProps: world.props.flatMap((prop, i) =>
      prop.kind === "relic" ? [[i, prop.x, prop.z, prop.relicId ?? null] as [number, number, number, string | null]] : [],
    ),
  };
}

/** Rebuilds a world from saved data and the map seed. */
export function deserializeWorld(terrain: Terrain, props: Prop[], data: SaveData): World {
  if (data.version !== 1) throw new Error("This save file is from another version of the game.");
  // A dropped relic may have moved since the map was generated: restore it.
  for (const [index, x, z, relicId] of data.relicProps ?? []) {
    let prop = props[index];
    if (!prop) {
      // A Capture-the-Relic prize created for this match was not in the generated props.
      prop = { kind: "relic", x, z, rotation: 0, scale: 1, resource: null, amount: 1, relicId: relicId ?? undefined };
      props.splice(index, 0, prop);
    }
    if (!prop) continue;
    (prop as { x: number }).x = x;
    (prop as { z: number }).z = z;
    if (relicId) prop.relicId = relicId;
  }
  const world = new World(terrain, props);
  for (const saved of data.players) {
    const player = world.addPlayer();
    player.resources.food = saved.resources.food;
    player.resources.wood = saved.resources.wood;
    player.resources.gold = saved.resources.gold;
    player.resources.favor = saved.resources.favor;
    player.age = saved.age as typeof player.age;
    player.culture = saved.culture;
    player.majorGod = saved.majorGod;
    player.name = saved.name;
    player.color = saved.color;
    player.team = saved.team;
    player.isComputer = saved.isComputer;
    player.minorGods.push(...saved.minorGods);
    // A save made before god choices were tracked has none; fall back to the
    // gods themselves so an old game does not ask for the same age twice.
    const ages = saved.godChoiceAges ?? saved.minorGods.map((id) => minorGod(id).age);
    player.godChoiceAges.push(...(ages as typeof player.godChoiceAges));
    player.technologies.push(...(saved.technologies ?? []));
    player.powers.push(...saved.powers);
    player.usedPowers.push(...saved.usedPowers);
    player.explored = saved.explored;
    player.instant = saved.instant;
    player.handicap = saved.handicap;
    player.cheatsAllowed = true; // always on, even when an older save stored false
    player.lightning = saved.lightning;
  }
  for (const [index, amount] of data.propAmounts) {
    const prop = world.props[index];
    if (prop) prop.amount = amount;
  }
  // The saved settlement spots replace the freshly generated ones.
  world.settlements.length = 0;
  for (const s of data.settlements) {
    world.settlements.push({ x: s.x, z: s.z, usedBy: s.usedBy });
  }
  // Re-block the ground of buildings that existed (placeBuilding does this; use it without cost).
  for (const b of data.buildings) {
    const building = world.placeBuilding(b.def, b.owner, b.x, b.z);
    building.id = b.id;
    building.hp = b.hp;
    building.state = b.state as typeof building.state;
    building.progress = b.progress;
    building.alive = b.alive;
    for (const q of b.queue) building.trainQueue.push({ unitId: q.unitId, remaining: q.remaining, total: q.total ?? q.remaining });
    building.rally = b.rally ? { ...b.rally } : null;
    for (const a of b.autoQueue) building.autoQueue.add(a);
    building.garrisoned.push(...b.garrisoned);
    building.wonderRemaining = b.wonderRemaining;
    building.ritualCharging = b.ritualCharging ?? false;
    building.ritualRemaining = b.ritualRemaining ?? 0;
    building.ritualTotal = b.ritualTotal ?? 0;
    if (!b.alive) world.grid.unblockCircle(b.x, b.z, buildingDef(b.def).radius + 0.5);
  }
  for (const u of data.units) {
    const unit = world.spawnRaw(u.def, u.owner, u.x, u.z);
    unit.id = u.id;
    unit.hp = u.hp;
    unit.heading = u.heading;
    unit.state = u.state as typeof unit.state;
    unit.stance = u.stance as typeof unit.stance;
    unit.alive = u.alive;
    unit.foodAmount = u.foodAmount;
    unit.hasRelic = u.hasRelic;
    unit.relicId = u.relicId ?? (u.hasRelic ? "aegis-shield" : null);
    unit.path = u.path ? u.path.map((p) => ({ x: p.x, z: p.z })) : null;
    unit.pathIndex = u.pathIndex;
    unit.carry = u.carry;
    unit.gatherResource = u.gatherResource as typeof unit.gatherResource;
    unit.gatherPhase = u.gatherPhase as typeof unit.gatherPhase;
    unit.garrisonedIn = u.garrisonedIn;
    unit.tradePhase = (u.tradePhase as typeof unit.tradePhase) ?? "toDestination";
    unit.tradeTimer = u.tradeTimer ?? 0;
    unit.formation = (u.formation as typeof unit.formation) ?? null;
    unit.formationSlot = u.formationSlot ? { ...u.formationSlot } : null;
    unit.tempDef = u.tempDef ? unitDef(u.tempDef) : null;
    unit.tempDefUntil = u.tempDefUntil;
    if (!u.alive) unit.hp = 0;
  }
  // Second pass: restore references that point at other entities.
  for (const u of data.units) {
    const unit = world.units.find((x) => x.id === u.id);
    if (!unit) continue;
    if (u.gatherTarget) {
      if (u.gatherTarget.kind === "prop" && u.gatherTarget.propIndex !== undefined) {
        const prop = world.props[u.gatherTarget.propIndex];
        if (prop) unit.gatherTarget = { kind: "prop", prop };
      } else if (u.gatherTarget.kind === "animal" && u.gatherTarget.unitId !== undefined) {
        const target = world.units.find((x) => x.id === u.gatherTarget!.unitId);
        if (target) unit.gatherTarget = { kind: "animal", unit: target };
      } else if (u.gatherTarget.kind === "building" && u.gatherTarget.buildingId !== undefined) {
        const target = world.buildings.find((b) => b.id === u.gatherTarget!.buildingId);
        if (target) unit.gatherTarget = { kind: "building", building: target };
      }
    }
    if (u.buildTargetId !== null) {
      const target = world.buildings.find((b) => b.id === u.buildTargetId);
      if (target) unit.buildTarget = target;
    }
    if (u.attackTargetId !== null) {
      const target = u.attackTargetIsBuilding
        ? world.buildings.find((b) => b.id === u.attackTargetId)
        : world.units.find((x) => x.id === u.attackTargetId);
      if (target) unit.attackTarget = target;
    }
    if (u.dropOffId !== null) {
      const drop = world.buildings.find((b) => b.id === u.dropOffId);
      if (drop) unit.dropOff = drop;
    }
    if (unit.hasRelic) {
      const byIndex = u.relicPropIndex !== null && u.relicPropIndex !== undefined ? world.props[u.relicPropIndex] : undefined;
      unit.relicProp = byIndex ?? world.props.find((p) => p.kind === "relic" && p.amount <= 0) ?? null;
    }
    if (u.tradeFromId !== null && u.tradeFromId !== undefined) {
      const from = world.buildings.find((b) => b.id === u.tradeFromId);
      if (from) unit.tradeFrom = from;
    }
    if (u.tradeToId !== null && u.tradeToId !== undefined) {
      const to = world.buildings.find((b) => b.id === u.tradeToId);
      if (to) unit.tradeTo = to;
    }
  }
  if (data.triggers) world.restoreTriggers(data.triggers);
  if (data.marketRates) {
    world.marketRates = {
      food: Number.isFinite(data.marketRates.food) ? data.marketRates.food : world.marketRates.food,
      wood: Number.isFinite(data.marketRates.wood) ? data.marketRates.wood : world.marketRates.wood,
      gold: Number.isFinite(data.marketRates.gold) ? data.marketRates.gold : world.marketRates.gold,
    };
  }
  world.diplomacyLocked = data.diplomacyLocked ?? false;
  if (data.fogExplored) world.fog.restoreExplored(data.fogExplored);
  world.syncIdCounters();
  return world;
}

/** Serializes a gather target as ids, so it can be restored after every entity exists. */
function serializeGatherTarget(
  world: World,
  target: GatherTarget | null,
): { kind: string; unitId?: number; buildingId?: number; propIndex?: number } | null {
  if (!target) return null;
  if (target.kind === "prop") {
    const propIndex = world.props.indexOf(target.prop);
    return propIndex >= 0 ? { kind: "prop", propIndex } : null;
  }
  if (target.kind === "animal") return { kind: "animal", unitId: target.unit.id };
  return { kind: "building", buildingId: target.building.id };
}
