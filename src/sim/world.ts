/**
 * The simulation: every unit and building on the map and the rules that run
 * them — movement, gathering, construction, training, population.
 * This module knows nothing about drawing; it runs in fixed ticks and can be
 * tested without a browser.
 */
import { buildingDef } from "../data/buildings";
import { godOfMythUnit, minorGod, minorGodChoices } from "../data/gods";
import type { ActionEntry } from "./replay";
import { godPower } from "../data/powers";
import { addEffect, neutralEffect, technology, technologiesFor, type TechEffect } from "../data/technologies";
import { allUnitDefs, CLASS_TRIANGLE, unitDef, type Attack, type UnitClass, type UnitDef } from "../data/units";
import { PathGrid, type PathPoint } from "../path/grid";
import { Building, checkPlacement, type PlacementResult } from "./buildings";
export { Building } from "./buildings";
import { Player, type Age, type Resources } from "./player";
import { heightAt, slopeAt, type Prop, type Terrain } from "./terrain";
import { Rng } from "./rng";

function heightAtSafe(terrain: Terrain, x: number, z: number): number {
  return heightAt(terrain, x, z);
}

export type UnitState = "idle" | "move" | "gather" | "build" | "attack";

/** How a unit reacts to enemies on its own. */
export type Stance = "aggressive" | "defensive" | "stand" | "noAttack";

/** The ages in order. */
export const AGES: readonly Age[] = ["archaic", "classical", "heroic", "mythic"];

/** Food and gold each age advance costs. */
export const AGE_COSTS: Record<Age, Partial<Resources>> = {
  archaic: {},
  classical: { food: 400 },
  heroic: { food: 600, gold: 400 },
  mythic: { food: 1000, gold: 800 },
};

/** Seconds an age advance takes at the Town Center. */
const AGE_TIMES: Record<Age, number> = { archaic: 0, classical: 40, heroic: 50, mythic: 60 };

/** A god-power visual event, drained by the renderer every frame. */
export interface PowerEvent {
  kind: string;
  x: number;
  z: number;
  radius: number;
  /** The player the event belongs to, for the age-up god choice. */
  player?: number;
}

/** One blow that landed, ready for the renderer: where it landed and on what. */
export interface HitEvent {
  x: number;
  z: number;
  /** Owner of the thing that was hit. */
  owner: number;
  /** Name of the thing that was hit, for the warning line. */
  name: string;
  /** True when the blow came from a ranged attack. */
  ranged: boolean;
  /** The unit that was hit, so the picture can flash it, or -1 for a building. */
  targetId: number;
  /** Where the blow came from, so a ranged shot can be drawn as a flying arrow. */
  fromX: number;
  fromZ: number;
  /** How hard the blow was, for the size of the spark. */
  damage: number;
}

/** How many hit events are kept; the game empties this list every frame. */
const MAX_HIT_EVENTS = 256;

/** How much a worker carries per trip. */
const CARRY_AMOUNT = 10;
/** Seconds a worker spends at the source per trip. */
const GATHER_TIME = 1.6;
/** How close a worker without a closer walkable spot may work a source from. */
const WORK_FROM_HERE = 6;
/** How much food a deer carries. */
const DEER_FOOD = 100;
/** Seconds a finished Wonder must stand for the Wonder victory. */
export const WONDER_SECONDS = 240;
/** Seconds before an exhausted fish school recovers. */
const FISH_RESPAWN_TICKS = 20 * 90;

export type GatherTarget =
  | { kind: "prop"; prop: Prop }
  | { kind: "building"; building: Building }
  | { kind: "animal"; unit: Unit };

export class Unit {
  /** Not readonly: the GOATUNHEIM cheat turns units into goats. */
  def: UnitDef;
  /** Not readonly: the SET ASCENDANT cheat changes ownership of animals. */
  owner: number;
  x: number;
  z: number;
  /** Direction the unit faces, in radians. */
  heading: number;
  hp: number;
  state: UnitState = "idle";
  path: PathPoint[] | null = null;
  pathIndex = 0;
  /** Distance walked since the last order, used to animate the legs. */
  animPhase = 0;
  /** The position the unit was at on the previous tick, for smooth drawing. */
  prevX: number;
  prevZ: number;
  /** False once the unit is removed from the world (killed or deleted). */
  alive = true;

  // Gather order details.
  gatherTarget: GatherTarget | null = null;
  gatherResource: keyof Resources = "food";
  carry = 0;
  /** "toSource" while walking to or working at the source, "toDrop" while returning. */
  gatherPhase: "toSource" | "toDrop" = "toSource";
  gatherProgress = 0;
  dropOff: Building | null = null;

  // Build order details.
  buildTarget: Building | null = null;

  // Combat details.
  stance: Stance = "aggressive";
  /** Where an attack-move is heading, so the walk resumes after every fight. */
  attackMoveTo: { x: number; z: number } | null = null;
  /** Seconds until a myth unit's special attack is ready again. */
  abilityCooldown = 0;
  /** Tick until which the unit cannot move or fight (petrified or stunned). */
  heldUntil = 0;
  /** True while the unit stands turned to stone, so the picture can grey it out. */
  petrified = false;
  attackTarget: Unit | Building | null = null;
  attackCooldown = 0;
  /** Re-path timer while chasing a target. */
  chaseCooldown = 0;

  /** Food left on an animal unit (deer). */
  foodAmount = 0;
  /** Flee cooldown for animals, so they do not re-path every tick. */
  fleeCooldown = 0;
  /** Seconds until an idle animal wanders again. */
  wanderCooldown = 0;
  /** Set while the Curse power has turned this unit into a goat. */
  tempDef: UnitDef | null = null;
  tempDefUntil = 0;
  /** A relic this hero carries. */
  hasRelic = false;
  /** Id of the building or transport ship this unit is garrisoned in, or null. Garrisoned units are not drawn or attacked. */
  garrisonedIn: number | null = null;
  /** Ids of units garrisoned inside this unit (transport ships only). */
  readonly garrisoned: number[] = [];

  /** Assigned by the world that spawns the unit, so ids are unique per world. */
  id = 0;

  constructor(defId: string, owner: number, x: number, z: number) {
    this.def = unitDef(defId);
    this.owner = owner;
    this.x = x;
    this.z = z;
    this.prevX = x;
    this.prevZ = z;
    this.heading = 0;
    this.hp = this.def.hitPoints;
    if (this.def.wild) this.foodAmount = DEER_FOOD;
  }

  get radius(): number {
    return this.def.radius;
  }

  get moving(): boolean {
    return this.path !== null && this.pathIndex < this.path.length;
  }
}

/** Offsets used to give every unit in a group its own place at the destination. */
function formationOffset(index: number): { dx: number; dz: number } {
  if (index === 0) return { dx: 0, dz: 0 };
  const ring = Math.ceil(index / 6);
  const slot = index - (ring - 1) * 6;
  const angle = (slot / Math.min(6, index)) * Math.PI * 2 + ring * 0.7;
  const distance = ring * 1.4;
  return { dx: Math.cos(angle) * distance, dz: Math.sin(angle) * distance };
}

export interface WorldOptions {
  separationPadding?: number;
  /** Settlement spots the map forces (for example King of the Hill's centre). */
  extraSettlements?: readonly { x: number; z: number }[];
  /** Overrides the automatic settlement count (Nomad wants more). */
  settlementCount?: number;
  /** How many players will start here, so there are enough settlement spots for all of them. */
  playerCount?: number;
}

/** A fixed spot on the map where a Town Center may be built. */
export interface Settlement {
  x: number;
  z: number;
  /** The owner whose Town Center holds this spot, or -1 when free. */
  usedBy: number;
}


/** Serializes a gather target into plain data for the action log. */
function recordTargetOf(world: World, target: GatherTarget): { kind: "prop"; index: number } | { kind: "building"; id: number } | { kind: "unit"; id: number } {
  if (target.kind === "prop") return { kind: "prop", index: world.props.indexOf(target.prop) };
  if (target.kind === "building") return { kind: "building", id: target.building.id };
  return { kind: "unit", id: target.unit.id };
}

export class World {
  readonly terrain: Terrain;
  readonly props: Prop[];
  readonly grid: PathGrid;
  readonly units: Unit[] = [];
  readonly buildings: Building[] = [];
  readonly players: Player[] = [];
  /** Fixed settlement spots; Town Centers can only be built on these. */
  readonly settlements: Settlement[] = [];
  /** Ticks since the last combat hit, for the battle music. */
  lastCombatTick = -1000;
  /** Total damage events, so the sound engine can play hit sounds. */
  damageEvents = 0;
  /** Blows that landed since the renderer last looked, for sparks and warnings. */
  readonly hitEvents: HitEvent[] = [];
  /** God-power visual events waiting for the renderer. */
  readonly powerEvents: PowerEvent[] = [];
  /** Tick until which Ceasefire holds. */
  ceasefireUntil = -1;
  /** Bronze armour: owner and tick until which it holds. */
  bronzeUntil = -1;
  bronzeOwner = -1;
  /** Rain: tick until which gathering is faster (owner: any). */
  rainUntil = -1;
  /** Eclipse: owner and tick until which their myth units are stronger and the sky is dark. */
  eclipseUntil = -1;
  eclipseOwner = -1;
  /** Favor trickle (Prosperity, Dwarven Mine): owner, rate per second, tick until which it holds. */
  favorUntil = -1;
  favorOwner = -1;
  favorRate = 0;
  /** Plague-of-serpents zones: damage over time. */
  readonly drainZones: { owner: number; x: number; z: number; radius: number; damage: number; until: number; nextHit: number }[] = [];
  private tickCount = 0;
  /** Per-world id counters: a replay rebuilds a fresh world, so ids must start at 1 again. */
  private nextUnitId = 1;
  private nextBuildingId = 1;
  /** When non-null, every order method appends a plain-data entry here (saved into the file, used for replays). */
  actionLog: ActionEntry[] | null = null;

  /** The current tick number. */
  get currentTick(): number {
    return this.tickCount;
  }
  private readonly separationPadding: number;

  // Reused every tick so no objects are created while the game runs.
  private readonly buckets = new Map<number, number[]>();
  /** Where each unit stood when the push-apart pass began, so a bad push is undone. */
  private pushX = new Float64Array(0);
  private pushZ = new Float64Array(0);

  constructor(terrain: Terrain, props: readonly Prop[], options: WorldOptions = {}) {
    this.terrain = terrain;
    this.props = [...props];
    this.grid = new PathGrid(terrain, this.props);
    this.separationPadding = options.separationPadding ?? 0.15;
    this.generateSettlements(options.extraSettlements ?? [], options.settlementCount, options.playerCount ?? 0);
  }

  /**
   * Places the fixed settlement spots across the landmasses (every island big
   * enough gets some), spread apart and clear of trees and rocks. More players
   * mean more spots; sea maps get spots on every island.
   */
  private generateSettlements(extra: readonly { x: number; z: number }[], countOverride?: number, playerCount = 0): void {
    const count = countOverride ?? 4 + playerCount * 2;
    // Never fewer spots than players: every player needs a town.
    const wanted = Math.max(count + extra.length, playerCount);
    const rng = new Rng(0x5e77);
    const components = this.grid.landComponents(30);
    if (components.length === 0) return;
    const totalSize = components.reduce((sum, c) => sum + c.size, 0) || 1;
    const maxRadius = this.terrain.cells * this.terrain.cellSize * 0.46;

    const clearOf = (x: number, z: number, others: readonly { x: number; z: number }[], spacing = 16, propClearance = 5): boolean => {
      if (this.grid.isBlockedWorld(x, z)) return false;
      if (heightAtSafe(this.terrain, x, z) < this.terrain.waterLevel + 1.0) return false;
      for (const prop of this.props) {
        if (prop.kind !== "fish" && Math.hypot(prop.x - x, prop.z - z) < propClearance) return false;
      }
      for (const spot of others) {
        if (Math.hypot(spot.x - x, spot.z - z) < spacing) return false;
      }
      return true;
    };

    // Forced spots first (King of the Hill's centre), snapped to walkable ground.
    for (const spot of extra) {
      const free = this.grid.nearestFree(spot.x, spot.z, 10);
      if (!free) continue;
      const centre = this.grid.cellCentre(free.cx, free.cz);
      if (clearOf(centre.x, centre.z, this.settlements)) this.settlements.push({ x: centre.x, z: centre.z, usedBy: -1 });
    }

    // Spread the rest over the components, weighted by their size. If the map is
    // cramped (small islands, dense forest), relax the spacing and the clearance
    // to trees so there are always enough spots for every player.
    const spread = (spacing: number, propClearance: number, attempts: number): void => {
      for (let i = 0; i < attempts && this.settlements.length < wanted; i++) {
        let pick = rng.range(0, totalSize);
        let chosen = components[0]!;
        for (const c of components) {
          pick -= c.size;
          if (pick <= 0) {
            chosen = c;
            break;
          }
        }
        const centreX = this.terrain.minX + (chosen.cx + 0.5) * this.terrain.cellSize;
        const centreZ = this.terrain.minZ + (chosen.cz + 0.5) * this.terrain.cellSize;
        const angle = rng.range(0, Math.PI * 2);
        const radius = rng.range(maxRadius * 0.2, maxRadius);
        const x = centreX + Math.cos(angle) * radius;
        const z = centreZ + Math.sin(angle) * radius;
        if (!clearOf(x, z, this.settlements, spacing, propClearance)) continue;
        this.settlements.push({ x, z, usedBy: -1 });
      }
    };
    spread(16, 5, 6000);
    // Still short (a cramped island or a very dense forest): relax the spacing,
    // but never below 8 so towns cannot overlap.
    for (const spacing of [12, 9]) {
      if (this.settlements.length >= wanted) break;
      spread(spacing, 5, 4000);
    }
    // Last resort: scan the grid so there is at least one spot per player.
    const minimum = Math.max(playerCount, 1);
    for (const spacing of [8, 6]) {
      if (this.settlements.length >= minimum) break;
      for (let cz = 0; cz < this.grid.rows && this.settlements.length < minimum; cz++) {
        for (let cx = 0; cx < this.grid.cols && this.settlements.length < minimum; cx++) {
          const centre = this.grid.cellCentre(cx, cz);
          if (!clearOf(centre.x, centre.z, this.settlements, spacing, 5)) continue;
          this.settlements.push({ x: centre.x, z: centre.z, usedBy: -1 });
        }
      }
    }
    this.placeGoldNearSettlements();
  }

  /**
   * Every town spot gets a gold mine within a short walk. The scattered mines
   * alone left some bases half a map from the nearest gold, and a town that
   * cannot mine cannot reach the Classical Age.
   */
  private placeGoldNearSettlements(): void {
    const rng = new Rng(0x901d);
    /** How close to a town a mine has to be for its workers to use it. */
    const walk = 26;
    for (const settlement of this.settlements) {
      const hasMine = this.props.some(
        (p) => p.kind === "gold" && Math.hypot(p.x - settlement.x, p.z - settlement.z) <= walk,
      );
      if (hasMine) continue;
      const spot = this.findGoldSpot(settlement.x, settlement.z, rng);
      if (!spot) continue;
      this.props.push(spot);
      this.grid.blockCircle(spot.x, spot.z, 2.2);
    }
  }

  /** A free, dry, gentle patch of ground for a gold mine, or null when the spot is too cramped. */
  private findGoldSpot(x: number, z: number, rng: Rng): Prop | null {
    const gold = this.props.filter((p) => p.kind === "gold");
    for (let attempt = 0; attempt < 400; attempt++) {
      const angle = rng.range(0, Math.PI * 2);
      const distance = rng.range(8, 20);
      const px = x + Math.cos(angle) * distance;
      const pz = z + Math.sin(angle) * distance;
      if (this.unsuitableForProp(px, pz)) continue;
      if (this.grid.isBlockedWorld(px, pz)) continue;
      if (this.props.some((p) => Math.hypot(p.x - px, p.z - pz) < 4)) continue;
      if (gold.some((p) => Math.hypot(p.x - px, p.z - pz) < 10)) continue;
      return { kind: "gold", x: px, z: pz, rotation: rng.range(0, Math.PI * 2), scale: 1.1, resource: "gold", amount: 500 };
    }
    return null;
  }

  /** True when the ground at this point is too low, too steep or too near the edge for an object. */
  private unsuitableForProp(x: number, z: number): boolean {
    if (heightAt(this.terrain, x, z) < this.terrain.waterLevel + 0.9) return true;
    if (slopeAt(this.terrain, x, z) > 1.4) return true;
    return x < this.terrain.minX + 3 || x > this.terrain.maxX - 3 || z < this.terrain.minZ + 3 || z > this.terrain.maxZ - 3;
  }

  /** The free settlement spots. */
  freeSettlements(): Settlement[] {
    return this.settlements.filter((s) => s.usedBy === -1);
  }

  /** Smallest landmass that can host a real town: a forest pocket cannot. */
  private minTownComponentSize(): number {
    const main = this.grid.mainLand;
    if (!main) return 0;
    const anchor = this.grid.cellCentre(main.cx, main.cz);
    return Math.max(120, this.grid.componentSizeAt(anchor.x, anchor.z) * 0.05);
  }

  /** True when a settlement spot sits on a landmass big enough to build and expand on. */
  isPlayableSpot(x: number, z: number): boolean {
    return this.grid.componentSizeAt(x, z) >= this.minTownComponentSize();
  }

  /** Free settlement spots a town can actually be played from, falling back to every free spot. */
  playableSettlements(): Settlement[] {
    const playable = this.freeSettlements().filter((s) => this.isPlayableSpot(s.x, s.z));
    return playable.length > 0 ? playable : this.freeSettlements();
  }

  /** Adds a player and returns it. */
  addPlayer(): Player {
    const player = new Player(this.players.length);
    this.players.push(player);
    return player;
  }

  player(id: number): Player {
    const player = this.players[id];
    if (!player) throw new Error(`There is no player ${id}.`);
    return player;
  }

  /** Creates a unit exactly at a position (used when loading a save). */
  spawnRaw(defId: string, owner: number, x: number, z: number): Unit {
    const unit = new Unit(defId, owner, x, z);
    unit.id = this.nextUnitId++;
    this.units.push(unit);
    return unit;
  }

  /** Raises the id counters above every id in use (after loading a save). */
  syncIdCounters(): void {
    for (const unit of this.units) if (unit.id >= this.nextUnitId) this.nextUnitId = unit.id + 1;
    for (const building of this.buildings) if (building.id >= this.nextBuildingId) this.nextBuildingId = building.id + 1;
  }

  /** Creates a unit at a position, snapped to walkable ground (or water, for ships) when needed. */
  spawn(defId: string, owner: number, x: number, z: number): Unit {
    let px = x;
    let pz = z;
    const def = unitDef(defId);
    if (def.role === "ship") {
      if (!this.grid.isSailableWorld(x, z)) {
        const free = this.grid.nearestSailable(x, z, 24);
        if (free) {
          const centre = this.grid.cellCentre(free.cx, free.cz);
          px = centre.x;
          pz = centre.z;
        }
      }
    } else if (this.grid.isBlockedWorld(x, z) || !this.hasRoomToRoam(x, z)) {
      // A free cell can still be a sealed pocket beside a grove or a cliff: a
      // worker placed there could never step out or gather anything. Put it on
      // the nearest ground it can actually walk from, its own town first.
      const spot = this.reachableSpawnPoint(owner, x, z);
      px = spot.x;
      pz = spot.z;
    }
    const unit = new Unit(defId, owner, px, pz);
    // Levy Training and the like: units the player trains arrive tougher.
    const health = this.technologyEffect(owner).unitHitPoints;
    if (health !== 1) unit.hp = Math.round(unit.hp * health);
    unit.id = this.nextUnitId++;
    this.units.push(unit);
    return unit;
  }

  /** Smaller walkable areas are sealed pockets: a unit placed there cannot move or work. */
  private static readonly POCKET_CELLS = 80;

  /** True when the ground at (x, z) is open enough for a unit to live and work on. */
  private hasRoomToRoam(x: number, z: number): boolean {
    return this.grid.componentSizeAt(x, z, World.POCKET_CELLS) >= World.POCKET_CELLS;
  }

  /** The ground a player's units must be able to reach: its town, else the main landmass. */
  private spawnAnchor(owner: number): { x: number; z: number } | null {
    const town = this.townCenterOf(owner);
    if (town) {
      // The town's own cell is inside its blocked footprint, so aim for the
      // open land it opens onto: the biggest walkable piece around it.
      const door = this.grid.componentTouchingRing(town.x, town.z, town.def.radius + 1);
      if (door) return this.grid.cellCentre(door.cx, door.cz);
    }
    const main = this.grid.mainLand;
    return main ? this.grid.cellCentre(main.cx, main.cz) : null;
  }

  /** The nearest walkable cell to (x, z) that is joined to the owner's town (or the main land). */
  private reachableSpawnPoint(owner: number, x: number, z: number): { x: number; z: number } {
    const anchor = this.spawnAnchor(owner);
    if (anchor) {
      const cell = this.grid.nearestConnected(x, z, anchor.x, anchor.z);
      if (cell) return this.grid.cellCentre(cell.cx, cell.cz);
    }
    const free = this.grid.nearestFree(x, z, 24);
    return free ? this.grid.cellCentre(free.cx, free.cz) : { x, z };
  }

  /** True when this unit may not enter the cell at (x, z): land, water or nothing (flying). */
  movementBlocked(unit: Unit, x: number, z: number): boolean {
    if (unit.def.flying) return false;
    if (unit.def.role === "ship") return !this.grid.isSailableWorld(x, z);
    return this.grid.isBlockedWorld(x, z);
  }

  /** A path for this unit towards a point: land A*, water A*, or a straight line for flying units. */
  findPathFor(unit: Unit, fromX: number, fromZ: number, toX: number, toZ: number): PathPoint[] | null {
    if (unit.def.flying) return [{ x: fromX, z: fromZ }, { x: toX, z: toZ }];
    if (unit.def.role === "ship") return this.grid.findPathWater(fromX, fromZ, toX, toZ);
    return this.grid.findPath(fromX, fromZ, toX, toZ);
  }

  /**
   * Orders units to walk to a point on the ground. Every unit gets its own
   * path, fanned out around the destination so the group does not stack up.
   */
  moveOrder(units: readonly Unit[], x: number, z: number): number {
    this.actionLog?.push({ tick: this.tickCount, op: "move", args: [units.map((u) => u.id), x, z] });
    let ordered = 0;
    let index = 0;
    for (const unit of units) {
      if (unit.hp <= 0 || !unit.alive || unit.garrisonedIn !== null) continue;
      const offset = formationOffset(index++);
      const targetX = x + offset.dx;
      const targetZ = z + offset.dz;
      // When the exact point is unreachable (across water), walk as close as possible.
      const path = this.findPathFor(unit, unit.x, unit.z, targetX, targetZ) ?? this.pathTowards(unit, targetX, targetZ);
      if (!path || path.length < 2) continue;
      unit.path = path;
      unit.pathIndex = 1;
      unit.state = "move";
      unit.gatherTarget = null;
      unit.buildTarget = null;
      ordered++;
    }
    return ordered;
  }

  /** Orders worker units to gather from a prop, building (farm) or animal. */
  gatherOrder(units: readonly Unit[], target: GatherTarget): number {
    this.actionLog?.push({ tick: this.tickCount, op: "gather", args: [units.map((u) => u.id), recordTargetOf(this, target)] });
    const resource = this.resourceOf(target);
    if (resource === null) return 0;
    let ordered = 0;
    for (const unit of units) {
      if (unit.hp <= 0 || !unit.alive || unit.def.role === "animal" || unit.garrisonedIn !== null) continue;
      // Only ships gather from the sea (fish); only land workers from land sources.
      if (target.kind === "prop" && target.prop.kind === "fish" && unit.def.role !== "ship") continue;
      if (target.kind === "prop" && target.prop.kind !== "fish" && unit.def.role === "ship") continue;
      const dropOff = this.findDropOff(
        unit.owner,
        resource,
        this.targetX(target),
        this.targetZ(target),
        target.kind === "building" ? target.building.id : null,
      );
      unit.gatherTarget = target;
      unit.gatherResource = resource;
      unit.gatherPhase = "toSource";
      unit.gatherProgress = 0;
      unit.carry = 0;
      unit.dropOff = dropOff;
      unit.state = "gather";
      unit.buildTarget = null;
      this.sendToGatherSource(unit);
      ordered++;
    }
    return ordered;
  }

  /** True when a worker can get near enough to work this source. */
  canGather(unit: Unit, target: GatherTarget): boolean {
    const tx = this.targetX(target);
    const tz = this.targetZ(target);
    if (Math.hypot(tx - unit.x, tz - unit.z) <= WORK_FROM_HERE) return true;
    return this.reachableSpotNear(unit, tx, tz) !== null;
  }

  /**
   * Sends each worker to the nearest reachable source of one resource
   * (trees, mines, bushes, animals or farms). Returns how many got an order.
   */
  gatherNearest(units: readonly Unit[], resource: keyof Resources): number {
    let ordered = 0;
    for (const unit of units) {
      if (!unit.alive || unit.hp <= 0 || unit.def.role !== "worker" || unit.garrisonedIn !== null) continue;
      const candidates: { target: GatherTarget; distance: number }[] = [];
      for (const prop of this.props) {
        if (prop.resource !== resource || prop.amount <= 0 || prop.kind === "fish") continue;
        candidates.push({ target: { kind: "prop", prop }, distance: Math.hypot(prop.x - unit.x, prop.z - unit.z) });
      }
      if (resource === "food") {
        for (const animal of this.units) {
          if (!animal.alive || !animal.def.wild || animal.foodAmount <= 0) continue;
          candidates.push({ target: { kind: "animal", unit: animal }, distance: Math.hypot(animal.x - unit.x, animal.z - unit.z) });
        }
        for (const building of this.buildings) {
          if (!building.alive || !building.complete || building.owner !== unit.owner || !building.def.id.endsWith("-farm")) continue;
          candidates.push({ target: { kind: "building", building }, distance: Math.hypot(building.x - unit.x, building.z - unit.z) });
        }
      }
      candidates.sort((a, b) => a.distance - b.distance);
      // Try the nearest sources in turn, with a cap so a worker in a sealed
      // pocket cannot scan every tree on the map.
      for (const candidate of candidates.slice(0, 16)) {
        if (!this.canGather(unit, candidate.target)) continue;
        ordered += this.gatherOrder([unit], candidate.target);
        break;
      }
    }
    return ordered;
  }

  /** Orders worker units to construct (or repair) a building. */
  buildOrder(units: readonly Unit[], building: Building): number {
    this.actionLog?.push({ tick: this.tickCount, op: "build", args: [units.map((u) => u.id), building.id] });
    if (!building.alive || building.complete) return 0;
    let ordered = 0;
    for (const unit of units) {
      if (unit.hp <= 0 || !unit.alive || unit.def.role === "animal" || unit.def.role === "ship" || unit.garrisonedIn !== null) continue;
      // A worker only builds for its own player: an enemy site must never
      // become a build target, however the order was reached.
      if (building.owner !== unit.owner) continue;
      unit.buildTarget = building;
      unit.gatherTarget = null;
      unit.state = "build";
      this.sendToBuilding(unit, building);
      ordered++;
    }
    return ordered;
  }

  /** How many units may be garrisoned in this container (building or transport ship). */
  garrisonCapacityOf(container: Unit | Building): number {
    if (container instanceof Unit) return container.def.transportCapacity ?? 0;
    return container.def.garrisonCapacity ?? 0;
  }

  /**
   * Garrisons land units inside a container that has room (Town Center, tower,
   * transport ship). Garrisoned units cannot be attacked or seen. Returns the
   * number of units that went inside.
   */
  garrisonOrder(units: readonly Unit[], container: Unit | Building): number {
    this.actionLog?.push({ tick: this.tickCount, op: "garrison", args: [units.map((u) => u.id), container instanceof Unit ? "unit" : "building", container.id] });
    if (!container.alive) return 0;
    const capacity = this.garrisonCapacityOf(container);
    if (capacity <= 0) return 0;
    let taken = 0;
    for (const unit of units) {
      if (!unit.alive || unit.hp <= 0 || unit.garrisonedIn !== null) continue;
      if (unit.def.role === "ship" || unit.def.role === "animal" || unit.def.flying) continue;
      if (container.garrisoned.length >= capacity) break;
      unit.garrisonedIn = container instanceof Unit ? -container.id : container.id; // negative marks a ship
      container.garrisoned.push(unit.id);
      unit.state = "idle";
      unit.path = null;
      unit.pathIndex = 0;
      unit.gatherTarget = null;
      unit.buildTarget = null;
      unit.attackTarget = null;
      taken++;
    }
    return taken;
  }

  /** The container a unit is garrisoned in (unit id negated for ships), or null. */
  containerOf(unit: Unit): Unit | Building | null {
    const id = unit.garrisonedIn;
    if (id === null) return null;
    if (id < 0) return this.units.find((u) => u.id === -id) ?? null;
    return this.buildings.find((b) => b.id === id) ?? null;
  }

  /**
   * Unloads every garrisoned unit from a container onto dry land near (x, z)
   * (or next to the container when no point is given). Returns the number unloaded.
   */
  unloadOrder(container: Unit | Building, x?: number, z?: number): number {
    this.actionLog?.push({ tick: this.tickCount, op: "unload", args: [container instanceof Unit ? "unit" : "building", container.id, x, z] });
    if (!container.alive) return 0;
    const cx = x ?? container.x;
    const cz = z ?? container.z;
    let count = 0;
    for (const id of [...container.garrisoned]) {
      const unit = this.units.find((u) => u.id === id);
      if (!unit || !unit.alive) {
        container.garrisoned.splice(container.garrisoned.indexOf(id), 1);
        continue;
      }
      const free = this.grid.nearestFree(cx + count * 1.2, cz, 12) ?? this.grid.nearestFree(container.x, container.z, 16);
      if (!free) break;
      const centre = this.grid.cellCentre(free.cx, free.cz);
      unit.x = centre.x;
      unit.z = centre.z;
      unit.prevX = centre.x;
      unit.prevZ = centre.z;
      unit.garrisonedIn = null;
      unit.state = "idle";
      container.garrisoned.splice(container.garrisoned.indexOf(id), 1);
      count++;
    }
    return count;
  }

  /** Deletes the player's own units and buildings (the Delete key). Returns how many were removed. */
  deleteOrder(targets: readonly (Unit | Building)[]): number {
    this.actionLog?.push({ tick: this.tickCount, op: "delete", args: [targets.map((t) => (t instanceof Unit ? { kind: "unit", id: t.id } : { kind: "building", id: t.id }))] });
    let removed = 0;
    for (const target of targets) {
      if (!target.alive) continue;
      if (target instanceof Unit) {
        // A garrisoned unit dies with its container; free it from any list first.
        target.alive = false;
        target.hp = 0;
        target.state = "idle";
        target.path = null;
        removed++;
      } else {
        target.alive = false;
        target.hp = 0;
        this.grid.unblockCircle(target.x, target.z, target.def.radius + 0.5);
        // Units garrisoned inside are lost with the building.
        for (const id of target.garrisoned) {
          const unit = this.units.find((u) => u.id === id);
          if (unit) {
            unit.alive = false;
            unit.hp = 0;
          }
        }
        target.garrisoned.length = 0;
        this.onBuildingLost(target);
        removed++;
      }
    }
    // Clean garrison references of removed units.
    for (const building of this.buildings) {
      for (let i = building.garrisoned.length - 1; i >= 0; i--) {
        const unit = this.units.find((u) => u.id === building.garrisoned[i]);
        if (!unit || !unit.alive) building.garrisoned.splice(i, 1);
      }
    }
    return removed;
  }

  /**
   * A building that falls gives its ground back. A settlement building also
   * frees its settlement spot, or the owner could never build a Town Center
   * there again — which left a player whose town was razed with no way to
   * rebuild one and a match that could not end.
   */
  private onBuildingLost(building: Building): void {
    building.alive = false;
    this.grid.unblockCircle(building.x, building.z, building.def.radius + 0.5);
    if (!building.def.roles.includes("settlement")) return;
    const spot = this.settlements.find(
      (s) => Math.hypot(s.x - building.x, s.z - building.z) < building.def.radius + 4,
    );
    if (spot) spot.usedBy = -1;
  }

  /** Checks and places a building; the caller has already charged the cost. */
  placeBuilding(defId: string, owner: number, x: number, z: number): Building {
    this.actionLog?.push({ tick: this.tickCount, op: "place", args: [defId, owner, x, z] });
    const building = new Building(defId, owner, x, z);
    building.id = this.nextBuildingId++;
    // Level the ground under the footprint (docks keep their shoreline), so a
    // building on a slope sits on a pad instead of floating on one side and
    // sinking into the hill on the other.
    if (!building.def.needsShore) this.flattenPad(building);
    this.buildings.push(building);
    // The building's footprint blocks walking.
    this.grid.blockCircle(x, z, building.def.radius * 0.85);
    // Claim the settlement spot.
    if (building.def.roles.includes("settlement")) {
      const spot = this.settlements.find((s) => Math.hypot(s.x - x, s.z - z) < building.def.radius + 4);
      if (spot) spot.usedBy = owner;
    }
    return building;
  }

  /**
   * Flattens the terrain under a building's footprint to the average height
   * around it, feathering out over a couple of units so the pad meets the
   * slope. Deterministic in the placement, so replays and saves agree.
   */
  private flattenPad(building: Building): void {
    const terrain = this.terrain;
    const radius = building.def.radius;
    // Average height over the footprint (centre plus a ring), sampled before
    // anything changes.
    let target = heightAt(terrain, building.x, building.z);
    let samples = 1;
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      target += heightAt(terrain, building.x + Math.cos(angle) * radius * 0.8, building.z + Math.sin(angle) * radius * 0.8);
      samples++;
    }
    target /= samples;
    const cell = terrain.cellSize;
    // The flat core extends a little past the footprint so the terrain cells
    // the building actually stands on (vertices up to a cell away) are level,
    // not just the ones under its centre.
    const flatRadius = radius + cell * 0.6;
    const outer = flatRadius + 2.2;
    const row = terrain.cells + 1;
    const ix0 = Math.max(0, Math.floor((building.x - outer - terrain.minX) / cell));
    const ix1 = Math.min(terrain.cells, Math.ceil((building.x + outer - terrain.minX) / cell));
    const iz0 = Math.max(0, Math.floor((building.z - outer - terrain.minZ) / cell));
    const iz1 = Math.min(terrain.cells, Math.ceil((building.z + outer - terrain.minZ) / cell));
    let changed = false;
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = terrain.minX + ix * cell;
        const wz = terrain.minZ + iz * cell;
        const distance = Math.hypot(wx - building.x, wz - building.z);
        if (distance >= outer) continue;
        const index = iz * row + ix;
        const current = terrain.heights[index]!;
        let next: number;
        if (distance <= flatRadius) {
          next = target;
        } else {
          const t = (distance - flatRadius) / (outer - flatRadius);
          const smooth = t * t * (3 - 2 * t);
          next = target + (current - target) * smooth;
        }
        if (next !== current) {
          terrain.heights[index] = next;
          changed = true;
        }
      }
    }
    if (!changed) return;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const h of terrain.heights) {
      if (h < min) min = h;
      if (h > max) max = h;
    }
    terrain.minHeight = min;
    terrain.maxHeight = max;
  }

  /**
   * Places a starting Town Center on connected open ground, preferring the
   * requested settlement spot. Settlements can sit in forest pockets, so the
   * spot is kept only when it reaches the main landmass; otherwise the nearest
   * open cell on the main land is used. Returns where it was placed.
   */
  settleTown(owner: number, defId: string, x: number, z: number): Building {
    const main = this.grid.mainLand;
    let px = x;
    let pz = z;
    if (main && !this.isPlayableSpot(x, z)) {
      const anchor = this.grid.cellCentre(main.cx, main.cz);
      const cell = this.grid.nearestConnected(x, z, anchor.x, anchor.z);
      if (cell) {
        const centre = this.grid.cellCentre(cell.cx, cell.cz);
        px = centre.x;
        pz = centre.z;
      }
    }
    const building = this.placeBuilding(defId, owner, px, pz);
    building.state = "complete";
    building.progress = 1;
    return building;
  }

  canPlace(defId: string, x: number, z: number): PlacementResult {
    const def = buildingDef(defId);
    const result = checkPlacement(this.terrain, this.grid, this.buildings, def, x, z);
    if (!result.ok) return result;
    // Town Centers (and other settlement buildings) may only be built on a free settlement spot.
    if (def.roles.includes("settlement")) {
      const free = this.settlements.find((s) => s.usedBy === -1 && Math.hypot(s.x - x, s.z - z) < def.radius + 4);
      if (!free) return { ok: false, reason: "Town Centers can only be built on a settlement spot" };
    }
    return result;
  }

  /** Queues a unit at a production building, if the player can afford it and has room. */
  train(building: Building, unitId: string): boolean {
    this.actionLog?.push({ tick: this.tickCount, op: "train", args: [building.id, unitId] });
    if (!building.complete || !building.def.trains?.includes(unitId)) return false;
    const player = this.player(building.owner);
    const def = unitDef(unitId);
    const cost = def.cost ?? { food: 50 };
    // Lightning mode: units cost 70% and train 40% faster.
    const scaledCost = player.lightning
      ? {
          food: cost.food !== undefined ? Math.ceil(cost.food * 0.7) : undefined,
          wood: cost.wood !== undefined ? Math.ceil(cost.wood * 0.7) : undefined,
          gold: cost.gold !== undefined ? Math.ceil(cost.gold * 0.7) : undefined,
          favor: cost.favor !== undefined ? Math.ceil(cost.favor * 0.7) : undefined,
        }
      : cost;
    if (def.minAge && AGES.indexOf(player.age) < AGES.indexOf(def.minAge)) return false;
    // A myth unit belongs to a minor god: without that god it cannot be trained.
    const mythGod = godOfMythUnit(unitId);
    if (mythGod && !player.minorGods.includes(mythGod.id)) return false;
    if (!player.canAfford(scaledCost)) return false;
    // Queued units have been paid for and will take population when they come
    // out, so they count against the cap here: otherwise a queue of villagers
    // walks the player past it.
    if (this.popUsed(building.owner) + this.queuedPop(building.owner) >= this.popCap(building.owner)) return false;
    player.spend(scaledCost);
    const baseTime = def.trainTime ?? 10;
    const quicker = this.technologyEffect(building.owner).trainSpeed;
    const time = player.instant ? 0.01 : player.lightning ? (baseTime * 0.6) / quicker : baseTime / quicker;
    building.trainQueue.push({ unitId, remaining: time, total: time });
    return true;
  }

  /**
   * Starts researching a technology at a building. Returns false when the
   * building is not finished, cannot offer that technology, the player is in
   * the wrong age, already has it, or cannot pay.
   */
  research(building: Building, techId: string): boolean {
    this.actionLog?.push({ tick: this.tickCount, op: "research", args: [building.id, techId] });
    if (!building.complete || !building.alive) return false;
    const tech = technologiesFor(building.def.id).find((t) => t.id === techId);
    if (!tech) return false;
    const player = this.player(building.owner);
    if (player.technologies.includes(techId)) return false;
    if (AGES.indexOf(player.age) < AGES.indexOf(tech.age)) return false;
    // The armory and economy lines run in order: no iron before bronze.
    if (tech.requires?.some((required) => !player.technologies.includes(required))) return false;
    if (building.researchQueue.some((item) => item.techId === techId)) return false;
    if (!player.canAfford(tech.cost)) return false;
    player.spend(tech.cost);
    const time = player.instant ? 0.01 : tech.time;
    building.researchQueue.push({ techId, remaining: time, total: time });
    return true;
  }

  /** True when the player already has that technology. */
  hasTechnology(owner: number, techId: string): boolean {
    return this.player(owner).technologies.includes(techId);
  }

  /** The combined effect of everything a player has researched. */
  technologyEffect(owner: number): Required<TechEffect> {
    const player = this.players[owner];
    // Units can be spawned for an owner that was never added (tests, scenarios,
    // neutral animals): no player means no technologies.
    if (!player) return neutralEffect();
    let total = neutralEffect();
    for (const id of player.technologies) total = addEffect(total, technology(id).effect);
    return total;
  }

  /** How fast this worker fills its load: technologies on top of the base rate. */
  private gatherRate(unit: Unit): number {
    const effect = this.technologyEffect(unit.owner);
    const byResource =
      unit.gatherResource === "food"
        ? effect.gatherFood
        : unit.gatherResource === "wood"
          ? effect.gatherWood
          : unit.gatherResource === "gold"
            ? effect.gatherGold
            : 1;
    return effect.gather * byResource;
  }

  /** How much a worker of this player carries per trip. */
  carryAmount(owner: number): number {
    return Math.round(CARRY_AMOUNT * this.technologyEffect(owner).carryCapacity);
  }

  /** Finishes research that has run its time and hands the player the effect. */
  private tickResearch(dt: number): void {
    for (const building of this.buildings) {
      if (!building.alive || building.researchQueue.length === 0) continue;
      if (this.tickCount < (building.silencedUntil ?? 0)) continue;
      const item = building.researchQueue[0]!;
      item.remaining -= dt;
      if (item.remaining > 0) continue;
      building.researchQueue.shift();
      const player = this.player(building.owner);
      if (player.technologies.includes(item.techId)) continue;
      player.technologies.push(item.techId);
      this.applyTechnology(building.owner, technology(item.techId).effect);
    }
  }

  /** Applies a technology to what already stands on the map. */
  private applyTechnology(owner: number, effect: TechEffect): void {
    // Stronger buildings: the owner's finished buildings grow with the tech.
    if (effect.buildingHitPoints !== undefined && effect.buildingHitPoints !== 1) {
      for (const building of this.buildings) {
        if (building.owner !== owner || !building.alive) continue;
        building.hp = Math.round(building.hp * effect.buildingHitPoints);
      }
    }
  }

  /**
   * Sends units to a spot with their weapons out: they walk there and fight
   * anything they meet on the way, instead of walking past it with an empty
   * stare. This is the order AoM players reach for constantly.
   */
  attackMoveOrder(units: readonly Unit[], x: number, z: number): number {
    this.actionLog?.push({ tick: this.tickCount, op: "attackMove", args: [units.map((u) => u.id), x, z] });
    const reachable = units.filter((u) => u.alive && u.hp > 0 && u.def.attack && u.garrisonedIn === null);
    if (reachable.length === 0) return 0;
    for (const unit of reachable) {
      unit.attackMoveTo = { x, z };
      unit.stance = unit.stance === "noAttack" ? "aggressive" : unit.stance;
    }
    this.moveOrder(reachable, x, z);
    return reachable.length;
  }

  /** Orders units to attack an enemy unit or building. */
  attackOrder(units: readonly Unit[], target: Unit | Building): number {
    this.actionLog?.push({ tick: this.tickCount, op: "attack", args: [units.map((u) => u.id), target instanceof Unit ? { kind: "unit", id: target.id } : { kind: "building", id: target.id }] });
    let ordered = 0;
    for (const unit of units) {
      if (!unit.alive || unit.hp <= 0 || !unit.def.attack || unit.garrisonedIn !== null) continue;
      // Melee land units cannot reach ships; only ranged attacks and ships hit them.
      if (target instanceof Unit && target.def.role === "ship" && unit.def.role !== "ship" && !unit.def.attack.ranged) continue;
      // Only ranged attacks hit flying units.
      if (target instanceof Unit && target.def.flying && !unit.def.attack.ranged) continue;
      unit.state = "attack";
      unit.attackTarget = target;
      unit.attackCooldown = 0;
      unit.chaseCooldown = 0;
      unit.gatherTarget = null;
      unit.buildTarget = null;
      ordered++;
    }
    return ordered;
  }

  /**
   * One strike of damage from an attacker to a target, with counters and armour.
   * Returns the damage dealt.
   */
  dealDamage(
    attack: Attack,
    attackerClass: UnitClass,
    attackerCounters: Partial<Record<string, number>> | undefined,
    target: Unit | Building,
    attackerOwner = -1,
    /** The unit or building that struck, so its victim can hit back and the picture can draw the shot. */
    attacker: Unit | Building | null = null,
  ): number {
    const targetClass: UnitClass = target instanceof Unit ? target.def.unitClass : "building";
    // A specialist counter replaces the base triangle bonus, so they do not stack.
    const counter = attackerCounters?.[targetClass] ?? CLASS_TRIANGLE[attackerClass]?.[targetClass] ?? 1;
    const triangle = 1;
    let armor = target instanceof Unit ? target.def.armor?.[attack.type] ?? 0 : target.def.armor?.[attack.type] ?? 0;
    // Bronze Armor and other technologies harden the owner's units.
    if (target instanceof Unit && target.owner >= 0) armor += this.technologyEffect(target.owner).unitArmor;
    // The Bronze power hardens the owner's units.
    if (target instanceof Unit && target.owner === this.bronzeOwner && this.tickCount < this.bronzeUntil) armor += 8;
    // Eclipse strengthens the eclipse owner's myth units (+50% damage).
    let damage = attack.damage * counter * triangle;
    if (attackerClass === "myth" && attackerOwner === this.eclipseOwner && this.tickCount < this.eclipseUntil) damage *= 1.5;
    // Bronze Weapons and the like make the owner's units hit harder.
    if (attackerOwner >= 0) damage *= this.technologyEffect(attackerOwner).unitAttack;
    damage = Math.max(1, Math.round(damage - armor));
    target.hp -= damage;
    this.lastCombatTick = this.tickCount;
    this.damageEvents++;
    // Record where the blow landed so the picture can show a spark, an arrow
    // flying in from the attacker, and a flash on the unit that was hit, and
    // so the owner can be warned even when the fight is off screen.
    this.hitEvents.push({
      x: target.x,
      z: target.z,
      owner: target.owner,
      name: target.def.name,
      ranged: attack.ranged === true,
      targetId: target instanceof Unit ? target.id : -1,
      fromX: attacker ? attacker.x : target.x,
      fromZ: attacker ? attacker.z : target.z,
      damage,
    });
    if (this.hitEvents.length > MAX_HIT_EVENTS) this.hitEvents.splice(0, this.hitEvents.length - MAX_HIT_EVENTS);
    // A unit that is struck turns on its attacker, even when the shot came from
    // outside its sight: standing still while being shot is what reads as a bug.
    if (target instanceof Unit && attacker && target.alive && target.hp > 0) this.retaliate(target, attacker);
    if (target.hp <= 0) {
      target.hp = 0;
      if (target instanceof Unit) {
        target.alive = false;
        target.state = "idle";
        target.path = null;
        // A corpse keeps neither a stun nor a stone skin.
        target.heldUntil = 0;
        target.petrified = false;
      } else {
        this.onBuildingLost(target);
      }
    }
    return damage;
  }

  /** True while a unit is petrified or stunned and cannot move or fight. */
  isHeld(unit: Unit): boolean {
    return this.tickCount < unit.heldUntil;
  }

  /**
   * The special attack of a myth unit, if it has one ready: a Minotaur gores and
   * throws the man back, a Cyclops hurls him across the field, a Medusa turns him
   * to stone. Returns how much extra damage it did (0 when nothing happened).
   */
  private useAbility(attacker: Unit, target: Unit | Building): number {
    const ability = attacker.def.ability;
    if (!ability || attacker.abilityCooldown > 0 || !(target instanceof Unit) || !target.alive) return 0;
    attacker.abilityCooldown = ability.cooldown;
    let extra = ability.damage ?? 0;
    if (ability.kind === "charge" || ability.kind === "throw") {
      // Hurled away from the attacker, as far as the ground allows.
      const distance = ability.distance ?? 3;
      const angle = Math.atan2(target.x - attacker.x, target.z - attacker.z);
      const toX = attacker.x + Math.sin(angle) * (distance + 1.5);
      const toZ = attacker.z + Math.cos(angle) * (distance + 1.5);
      if (!this.movementBlocked(target, toX, toZ)) {
        target.x = toX;
        target.z = toZ;
        target.prevX = toX;
        target.prevZ = toZ;
        target.path = null;
        target.pathIndex = 0;
      }
      // A hurled unit lands on its back: it takes a moment to get up.
      target.heldUntil = Math.max(target.heldUntil, this.tickCount + 20);
      this.powerEvents.push({ kind: ability.kind === "throw" ? "shockwave" : "charge", x: toX, z: toZ, radius: 2 });
    } else {
      // Petrify and stun hold the target where it stands.
      const hold = Math.round((ability.hold ?? 2) * 20);
      target.heldUntil = Math.max(target.heldUntil, this.tickCount + hold);
      target.path = null;
      target.pathIndex = 0;
      target.attackTarget = null;
      target.state = "idle";
      if (ability.kind === "petrify") target.petrified = true;
      this.powerEvents.push({ kind: ability.kind, x: target.x, z: target.z, radius: 2 });
    }
    return extra;
  }

  /** True when this unit's attack can ever reach that target (melee cannot hit ships or fliers). */
  canReach(unit: Unit, target: Unit | Building): boolean {
    if (!unit.def.attack) return false;
    if (!(target instanceof Unit)) return true;
    if (target.def.role === "ship" && unit.def.role !== "ship" && !unit.def.attack.ranged) return false;
    if (target.def.flying && !unit.def.attack.ranged) return false;
    return true;
  }

  /** Turns a struck unit on whoever hurt it, unless its stance forbids fighting back. */
  private retaliate(target: Unit, attacker: Unit | Building): void {
    if (target.stance === "noAttack" || !target.alive) return;
    if (target.attackTarget === attacker) return;
    if (attacker instanceof Unit && (!attacker.alive || attacker.def.wild)) return;
    if (!this.canReach(target, attacker)) return;
    // A worker already on a gather or build order keeps working; it does not
    // drop its job to charge a soldier across the map.
    if (target.state === "gather" || target.state === "build") return;
    target.attackTarget = attacker;
    target.state = "attack";
    target.chaseCooldown = 0;
  }

  /** The nearest living enemy of an owner within a radius, or null. */
  nearestEnemy(owner: number, x: number, z: number, radius: number, includeBuildings: false): Unit | null;
  nearestEnemy(owner: number, x: number, z: number, radius: number, includeBuildings: true): Unit | Building | null;
  nearestEnemy(owner: number, x: number, z: number, radius: number, includeBuildings: boolean): Unit | Building | null {
    let best: Unit | Building | null = null;
    let bestDistance = radius;
    for (const unit of this.units) {
      if (!unit.alive || unit.owner === owner || unit.def.wild || unit.garrisonedIn !== null) continue;
      const distance = Math.hypot(unit.x - x, unit.z - z) - unit.radius;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = unit;
      }
    }
    // Soldiers come first: a unit only falls back to tearing down buildings
    // when there is no enemy soldier, animal or ship left in sight.
    if (best === null && includeBuildings) {
      for (const building of this.buildings) {
        if (!building.alive || building.owner === owner) continue;
        const distance = Math.hypot(building.x - x, building.z - z) - building.def.radius;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = building;
        }
      }
    }
    return best;
  }

  /** Population used and cap for a player. */
  popUsed(owner: number): number {
    let count = 0;
    for (const unit of this.units) {
      if (unit.owner === owner && unit.alive && unit.def.role !== "animal") count++;
    }
    return count;
  }

  /** Population already promised to units waiting in this player's queues. */
  queuedPop(owner: number): number {
    let count = 0;
    for (const building of this.buildings) {
      if (building.owner === owner) count += building.trainQueue.length;
    }
    return count;
  }

  popCap(owner: number): number {
    let cap = 10;
    for (const building of this.buildings) {
      if (building.owner === owner && building.complete && building.def.popProvided) cap += building.def.popProvided;
    }
    return cap + this.technologyEffect(owner).popCap;
  }

  /** The nearest finished drop-off building of the player that accepts the resource. */
  findDropOff(
    owner: number,
    resource: keyof Resources,
    nearX: number,
    nearZ: number,
    excludeId: number | null = null,
  ): Building | null {
    let best: Building | null = null;
    let bestDistance = Infinity;
    for (const building of this.buildings) {
      if (building.owner !== owner || !building.complete) continue;
      if (building.id === excludeId) continue;
      if (!building.def.accepts?.includes(resource)) continue;
      const distance = Math.hypot(building.x - nearX, building.z - nearZ);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = building;
      }
    }
    return best;
  }

  /** The resource a gather target provides, or null. */
  resourceOf(target: GatherTarget): keyof Resources | null {
    if (target.kind === "prop") return target.prop.resource;
    if (target.kind === "building") return target.building.def.id.endsWith("farm") ? "food" : null;
    return "food"; // animals are hunted for food
  }

  /** World position of a gather target. */
  targetX(target: GatherTarget): number {
    return target.kind === "animal" ? target.unit.x : target.kind === "prop" ? target.prop.x : target.building.x;
  }

  targetZ(target: GatherTarget): number {
    return target.kind === "animal" ? target.unit.z : target.kind === "prop" ? target.prop.z : target.building.z;
  }

  /** Finds the prop under a world point, within its size. */
  propAt(x: number, z: number): Prop | null {
    let best: Prop | null = null;
    let bestDistance = Infinity;
    for (const prop of this.props) {
      if (prop.amount <= 0 && prop.resource !== null) continue;
      const reach = prop.kind === "gold" ? 1.6 : prop.kind === "berries" ? 1.1 : prop.kind === "rock" ? 1.2 : prop.kind === "fish" ? 2.0 : 0.9;
      const distance = Math.hypot(prop.x - x, prop.z - z);
      if (distance < reach && distance < bestDistance) {
        bestDistance = distance;
        best = prop;
      }
    }
    return best;
  }

  /** Finds a building under a world point. */
  buildingAt(x: number, z: number): Building | null {
    let best: Building | null = null;
    let bestDistance = Infinity;
    for (const building of this.buildings) {
      const distance = Math.hypot(building.x - x, building.z - z);
      if (distance < building.def.radius + 0.4 && distance < bestDistance) {
        bestDistance = distance;
        best = building;
      }
    }
    return best;
  }

  /** One fixed step of the rules. */
  tick(tickSeconds: number): void {
    this.tickCount++;
    for (const unit of this.units) {
      unit.prevX = unit.x;
      unit.prevZ = unit.z;
    }

    for (const unit of this.units) {
      if (!unit.alive || unit.hp <= 0 || unit.garrisonedIn !== null) continue;
      // Turned to stone or knocked senseless: the unit stands where it is.
      if (this.isHeld(unit)) {
        if (unit.petrified && this.tickCount >= unit.heldUntil) unit.petrified = false;
        unit.path = null;
        continue;
      }
      if (unit.petrified) unit.petrified = false;
      // A unit that has reached its work target works, even when a stray
      // waypoint keeps its path alive: neighbours nudging it must not freeze a
      // builder standing beside its site.
      if (unit.moving && !this.inWorkReach(unit)) this.stepUnit(unit, tickSeconds);
      else this.workUnit(unit, tickSeconds);
    }

    this.separate();
    this.tickCombat(tickSeconds);
    this.tickTowers(tickSeconds);
    this.tickTraining(tickSeconds);
    this.tickResearch(tickSeconds);
    this.tickAnimals(tickSeconds);
    this.tickFavor(tickSeconds);
    this.tickAgeAdvance(tickSeconds);
    this.tickTransforms();
    this.tickRelics();
    this.tickFish(tickSeconds);
    this.tickWonder(tickSeconds);
  }

  /** Fish schools that were drained recover after a while. */
  private readonly fishRespawn = new Map<Prop, number>();

  private tickFish(_dt: number): void {
    for (const prop of this.props) {
      if (prop.kind !== "fish") continue;
      if (prop.amount > 0) {
        this.fishRespawn.delete(prop);
        continue;
      }
      const ticks = (this.fishRespawn.get(prop) ?? 0) + 1;
      if (!this.redTide && ticks >= FISH_RESPAWN_TICKS) {
        prop.amount = 120;
        this.fishRespawn.delete(prop);
        this.propRespawned.push(prop);
      } else {
        this.fishRespawn.set(prop, ticks);
      }
    }
  }

  /** Props whose resources refilled, so the renderer can show them again. */
  readonly propRespawned: Prop[] = [];
  /** RED TIDE: the water is red and fish never come back. */
  redTide = false;

  /** Counts down a standing Wonder; at zero the owner wins a Wonder victory. */
  private tickWonder(dt: number): void {
    for (const building of this.buildings) {
      if (!building.alive || !building.def.wonder || building.wonderRemaining === null) continue;
      building.wonderRemaining -= dt;
      if (building.wonderRemaining <= 0) {
        building.wonderRemaining = 0;
        this.powerEvents.push({ kind: "wonder-done", x: building.x, z: building.z, radius: building.def.radius });
      }
    }
  }

  /** Temples and monuments generate favor over time for their owner; power trickles add to it. */
  private tickFavor(dt: number): void {
    for (const building of this.buildings) {
      if (!building.alive || !building.complete) continue;
      if (building.def.id.endsWith("-temple") || building.def.id.endsWith("-monument")) {
        this.player(building.owner).add("favor", 0.55 * dt * this.technologyEffect(building.owner).favor);
      }
    }
    // Prosperity / Dwarven Mine trickle.
    if (this.tickCount < this.favorUntil && this.favorOwner >= 0) {
      this.player(this.favorOwner).add("favor", this.favorRate * dt);
      this.player(this.favorOwner).add("gold", this.favorRate * 0.5 * dt);
    }
    // Plague of serpents zones bite every second.
    for (let i = this.drainZones.length - 1; i >= 0; i--) {
      const zone = this.drainZones[i]!;
      if (this.tickCount >= zone.until) {
        this.drainZones.splice(i, 1);
        continue;
      }
      if (this.tickCount >= zone.nextHit) {
        zone.nextHit = this.tickCount + 20;
        for (const unit of this.units) {
          if (!unit.alive || unit.owner === zone.owner) continue;
          if (Math.hypot(unit.x - zone.x, unit.z - zone.z) < zone.radius) {
            this.dealDamage({ damage: zone.damage, type: "pierce", range: 0, rate: 0 }, "myth", {}, unit);
          }
        }
      }
    }
  }

  /** Advances an age-up in progress; the god choice itself is made by the UI. */
  private tickAgeAdvance(dt: number): void {
    for (const player of this.players) {
      if (player.ageAdvanceRemaining <= 0 || !player.ageAdvanceTarget) continue;
      player.ageAdvanceRemaining -= dt;
      if (player.ageAdvanceRemaining <= 0) {
        player.ageAdvanceRemaining = 0;
        player.age = player.ageAdvanceTarget;
        player.ageAdvanceTarget = null;
        this.powerEvents.push({ kind: "age-up", x: 0, z: 0, radius: 0, player: player.id });
      }
    }
  }

  /** Restores units whose temporary transformation (Curse) has worn off. */
  private tickTransforms(): void {
    for (const unit of this.units) {
      if (unit.tempDef && this.tickCount >= unit.tempDefUntil) {
        unit.def = unit.tempDef;
        unit.tempDef = null;
      }
    }
  }

  /** Heroes pick up relics they walk over. */
  private tickRelics(): void {
    for (const unit of this.units) {
      if (!unit.alive || unit.def.role !== "hero" || unit.hasRelic) continue;
      for (const prop of this.props) {
        if (prop.kind !== "relic" || prop.amount <= 0) continue;
        if (Math.hypot(prop.x - unit.x, prop.z - unit.z) < 2.4) {
          prop.amount = 0;
          unit.hasRelic = true;
          unit.hp = Math.min(unit.def.hitPoints + 50, unit.hp + 50);
          this.grid.unblockCircle(prop.x, prop.z, 1.2);
          this.powerEvents.push({ kind: "relic", x: prop.x, z: prop.z, radius: 2 });
        }
      }
    }
  }

  /** Starts an age advance at the player's Town Center, if affordable. Returns false if refused. */
  startAgeAdvance(playerId: number): boolean {
    this.actionLog?.push({ tick: this.tickCount, op: "age", args: [playerId] });
    const player = this.player(playerId);
    if (player.ageAdvanceTarget) return false;
    const next = AGES[AGES.indexOf(player.age) + 1];
    if (!next) return false;
    const cost = AGE_COSTS[next] ?? {};
    if (!player.canAfford(cost)) return false;
    player.spend(cost);
    player.ageAdvanceTarget = next;
    player.ageAdvanceRemaining = player.instant ? 0.01 : AGE_TIMES[next] ?? 40;
    return true;
  }

  /** Applies a chosen minor god: unlocks its myth units and grants its god power. */
  chooseMinorGod(playerId: number, godId: string): void {
    this.actionLog?.push({ tick: this.tickCount, op: "god", args: [playerId, godId] });
    const player = this.player(playerId);
    const god = minorGod(godId);
    if (player.minorGods.includes(godId)) return;
    player.minorGods.push(godId);
    // Remember that this age's choice is settled, so the offer is not repeated.
    if (!player.godChoiceAges.includes(god.age)) player.godChoiceAges.push(god.age);
    if (!player.powers.includes(god.power)) player.powers.push(god.power);
  }

  /**
   * The oldest age this player reached but never picked a minor god for, if
   * any. Campaign missions that start in a later age (e.g. Mythic) queue the
   * earlier choices first, so the player still gets every age's god power
   * and myth units instead of only the final age's.
   */
  pendingGodChoiceAge(playerId: number): Age | null {
    const player = this.player(playerId);
    const reached = AGES.indexOf(player.age);
    for (let i = 1; i <= reached; i++) {
      const age = AGES[i]!;
      if (player.godChoiceAges.includes(age)) continue;
      if (minorGodChoices(player.majorGod, age, player.minorGods).length > 0) return age;
    }
    return null;
  }

  /** True when the player owes a minor-god choice for some age they have reached. */
  pendingGodChoice(playerId: number): boolean {
    return this.pendingGodChoiceAge(playerId) !== null;
  }

  /** Casts a god power. Returns false if the power is not available. */
  castPower(playerId: number, powerId: string, x = 0, z = 0, targetUnitId = -1): boolean {
    this.actionLog?.push({ tick: this.tickCount, op: "power", args: [playerId, powerId, x, z, targetUnitId] });
    const player = this.player(playerId);
    const power = godPower(powerId);
    if (!player.powers.includes(powerId) || player.usedPowers.includes(powerId)) return false;
    player.usedPowers.push(powerId);
    const dt = 1 / 20;
    void dt;

    switch (power.kind) {
      case "bolt": {
        const unit = this.units.find((u) => u.id === targetUnitId);
        if (unit) {
          this.dealDamage({ damage: power.amount ?? 250, type: "pierce", range: 0, rate: 0 }, "siege", {}, unit);
          this.powerEvents.push({ kind: "bolt", x: unit.x, z: unit.z, radius: 2 });
        }
        break;
      }
      case "storm": {
        const radius = power.radius ?? 7;
        for (const unit of this.units) {
          if (!unit.alive || unit.owner === playerId) continue;
          if (Math.hypot(unit.x - x, unit.z - z) < radius) {
            this.dealDamage({ damage: power.amount ?? 60, type: "pierce", range: 0, rate: 0 }, "siege", {}, unit);
          }
        }
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2;
          this.powerEvents.push({ kind: "bolt", x: x + Math.cos(angle) * radius * 0.6, z: z + Math.sin(angle) * radius * 0.6, radius: 1.5 });
        }
        break;
      }
      case "heal": {
        const radius = power.radius ?? 5;
        for (const unit of this.units) {
          if (!unit.alive || unit.owner !== playerId) continue;
          if (Math.hypot(unit.x - x, unit.z - z) < radius) {
            unit.hp = Math.min(unit.def.hitPoints, unit.hp + (power.amount ?? 100));
          }
        }
        this.powerEvents.push({ kind: "heal", x, z, radius });
        break;
      }
      case "ceasefire":
        this.ceasefireUntil = this.tickCount + (power.duration ?? 30) * 20;
        this.powerEvents.push({ kind: "ceasefire", x: 0, z: 0, radius: 0 });
        break;
      case "bronze":
        this.bronzeUntil = this.tickCount + (power.duration ?? 60) * 20;
        this.bronzeOwner = playerId;
        this.powerEvents.push({ kind: "bronze", x: 0, z: 0, radius: 0 });
        break;
      case "pestilence": {
        const radius = power.radius ?? 6;
        for (const building of this.buildings) {
          if (!building.alive || building.owner === playerId) continue;
          if (Math.hypot(building.x - x, building.z - z) < radius) {
            building.silencedUntil = this.tickCount + (power.duration ?? 30) * 20;
          }
        }
        this.powerEvents.push({ kind: "pestilence", x, z, radius });
        break;
      }
      case "curse": {
        const radius = power.radius ?? 6;
        const goat = unitDef("goat");
        for (const unit of this.units) {
          if (!unit.alive || unit.owner === playerId || unit.def.role === "animal") continue;
          if (Math.hypot(unit.x - x, unit.z - z) < radius && !unit.tempDef) {
            unit.tempDef = unit.def;
            unit.tempDefUntil = this.tickCount + (power.duration ?? 30) * 20;
            unit.def = goat;
            unit.attackTarget = null;
            unit.state = "idle";
          }
        }
        this.powerEvents.push({ kind: "curse", x, z, radius });
        break;
      }
      case "earthquake": {
        const radius = power.radius ?? 8;
        for (const building of this.buildings) {
          if (!building.alive || building.owner === playerId) continue;
          if (Math.hypot(building.x - x, building.z - z) < radius) {
            this.dealDamage({ damage: power.amount ?? 150, type: "crush", range: 0, rate: 0 }, "siege", { building: 1 }, building);
          }
        }
        for (const unit of this.units) {
          if (!unit.alive || unit.owner === playerId) continue;
          if (Math.hypot(unit.x - x, unit.z - z) < radius) {
            this.dealDamage({ damage: 40, type: "crush", range: 0, rate: 0 }, "siege", {}, unit);
          }
        }
        this.powerEvents.push({ kind: "earthquake", x, z, radius });
        break;
      }
      case "plenty":
        player.add("food", power.amount ?? 250);
        player.add("wood", power.amount ?? 250);
        player.add("gold", power.amount ?? 250);
        this.powerEvents.push({ kind: "plenty", x, z, radius: 4 });
        break;
      case "teleport": {
        const radius = power.radius ?? 6;
        for (const unit of this.units) {
          if (!unit.alive || unit.owner !== playerId) continue;
          if (Math.hypot(unit.x - x, unit.z - z) < radius) this.moveOrder([unit], x + (unit.x - x) * 3, z + (unit.z - z) * 3);
        }
        this.powerEvents.push({ kind: "teleport", x, z, radius });
        break;
      }
      case "summon": {
        // Spawn units at the target spot (on the nearest walkable/sailable ground).
        const count = power.amount ?? 1;
        const defId = power.unitId ?? "deer";
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          const sx = x + Math.cos(angle) * 2;
          const sz = z + Math.sin(angle) * 2;
          this.spawn(defId, playerId, sx, sz);
        }
        this.powerEvents.push({ kind: "summon", x, z, radius: power.radius ?? 3 });
        break;
      }
      case "reveal":
        player.explored = true;
        this.powerEvents.push({ kind: "reveal", x: 0, z: 0, radius: 0 });
        break;
      case "rain":
        this.rainUntil = this.tickCount + (power.duration ?? 40) * 20;
        this.powerEvents.push({ kind: "rain", x, z, radius: power.radius ?? 9 });
        break;
      case "eclipse":
        this.eclipseUntil = this.tickCount + (power.duration ?? 45) * 20;
        this.eclipseOwner = playerId;
        this.powerEvents.push({ kind: "eclipse", x: 0, z: 0, radius: 0 });
        break;
      case "favor":
        this.favorUntil = this.tickCount + (power.duration ?? 30) * 20;
        this.favorOwner = playerId;
        this.favorRate = power.amount ?? 2;
        this.powerEvents.push({ kind: "favor", x: 0, z: 0, radius: 0 });
        break;
      case "locust": {
        // Devour food sources (berry bushes, farms' growth, herd animals) in the area.
        const radius = power.radius ?? 8;
        const amount = power.amount ?? 200;
        for (const prop of this.props) {
          if (prop.resource !== "food") continue;
          if (Math.hypot(prop.x - x, prop.z - z) < radius) prop.amount = Math.max(0, prop.amount - amount);
        }
        for (const unit of this.units) {
          if (unit.alive && unit.def.role === "animal" && Math.hypot(unit.x - x, unit.z - z) < radius) {
            unit.foodAmount = Math.max(0, unit.foodAmount - amount);
          }
        }
        this.powerEvents.push({ kind: "locust", x, z, radius });
        break;
      }
      case "tornado": {
        // A moving funnel: damage in a wide area around the target.
        const radius = power.radius ?? 10;
        for (const unit of this.units) {
          if (!unit.alive || unit.owner === playerId) continue;
          if (Math.hypot(unit.x - x, unit.z - z) < radius) {
            this.dealDamage({ damage: power.amount ?? 100, type: "crush", range: 0, rate: 0 }, "siege", {}, unit);
          }
        }
        for (const building of this.buildings) {
          if (!building.alive || building.owner === playerId) continue;
          if (Math.hypot(building.x - x, building.z - z) < radius * 0.6) {
            this.dealDamage({ damage: (power.amount ?? 100) * 0.5, type: "crush", range: 0, rate: 0 }, "siege", { building: 1 }, building);
          }
        }
        this.powerEvents.push({ kind: "tornado", x, z, radius });
        break;
      }
      case "drain": {
        // Serpents: damage over time to enemies in the area.
        this.drainZones.push({
          owner: playerId,
          x,
          z,
          radius: power.radius ?? 7,
          damage: power.amount ?? 12,
          until: this.tickCount + (power.duration ?? 12) * 20,
          nextHit: 0,
        });
        this.powerEvents.push({ kind: "drain", x, z, radius: power.radius ?? 7 });
        break;
      }
      case "transform": {
        // Safe lookup: some transform powers (Citadel) name a building, not a unit.
        const replacement = power.unitId ? allUnitDefs().find((d) => d.id === power.unitId) ?? null : null;
        if (targetUnitId >= 0) {
          const unit = this.units.find((u) => u.id === targetUnitId);
          if (unit && replacement) {
            unit.def = replacement;
            unit.hp = Math.min(replacement.hitPoints, unit.hp + replacement.hitPoints * 0.5);
            this.powerEvents.push({ kind: "transform", x: unit.x, z: unit.z, radius: 2 });
          }
        } else if (power.id === "ragnarok") {
          // Every own worker becomes a hero.
          const hero = replacement ?? unitDef("berserk-hero");
          for (const unit of this.units) {
            if (!unit.alive || unit.owner !== playerId || unit.def.role !== "worker") continue;
            unit.def = hero;
            unit.hp = hero.hitPoints;
          }
          this.powerEvents.push({ kind: "transform", x, z, radius: 8 });
        } else {
          // Citadel: strengthen the owner's Town Center under the target.
          const tc = this.buildings.find(
            (b) => b.owner === playerId && b.def.roles.includes("settlement") && b.alive && Math.hypot(b.x - x, b.z - z) < 8,
          );
          if (tc) {
            tc.hp = tc.def.hitPoints * 2;
            tc.bonusAttack = { damage: 20, type: "pierce", range: 10, rate: 2 };
            this.powerEvents.push({ kind: "transform", x: tc.x, z: tc.z, radius: tc.def.radius });
          }
        }
        break;
      }
    }
    return true;
  }

  /** Combat for every unit: chase its target, strike when in range, or auto-acquire. */
  private tickCombat(dt: number): void {
    const ceasefire = this.tickCount < this.ceasefireUntil;
    for (const unit of this.units) {
      if (!unit.alive || unit.hp <= 0 || !unit.def.attack || unit.garrisonedIn !== null) continue;
      unit.attackCooldown -= dt;
      unit.abilityCooldown = Math.max(0, unit.abilityCooldown - dt);
      // A petrified or stunned unit cannot strike back.
      if (this.isHeld(unit)) continue;
      if (ceasefire) {
        unit.attackTarget = null;
        if (unit.state === "attack") unit.state = "idle";
        continue;
      }

      // Validate or acquire a target.
      let target = unit.attackTarget;
      if (target && (!target.alive || target.hp <= 0)) {
        target = null;
        unit.attackTarget = null;
      }
      // A target this unit can never reach (melee vs ship, anything melee vs flying) is dropped.
      if (target instanceof Unit) {
        if (target.def.role === "ship" && unit.def.role !== "ship" && !unit.def.attack.ranged) target = null;
        else if (target.def.flying && !unit.def.attack.ranged) target = null;
        if (target === null) unit.attackTarget = null;
      }
      if (!target && unit.stance !== "noAttack" && unit.state !== "gather" && unit.state !== "build") {
        // Aggressive soldiers look as far as they can see; the other stances
        // only hit what is already at the end of their weapon.
        const sight = unit.stance === "aggressive" ? unit.def.sight : unit.def.attack.range + 0.5;
        // Buildings count: an army standing in a razed enemy town must finish
        // it off instead of waiting to be clicked at every wall and house.
        const found = this.nearestEnemy(unit.owner, unit.x, unit.z, sight, true);
        if (found && this.canReach(unit, found)) {
          target = found;
          unit.attackTarget = found;
          unit.chaseCooldown = 0;
          if (unit.state !== "attack") unit.state = "attack";
        }
      }
      if (!target) {
        if (unit.state === "attack" && unit.stance !== "noAttack") {
          // Nothing left to fight: go back to standing still, or carry on to
          // where the attack-move was heading.
          unit.state = "idle";
        }
        if (unit.attackMoveTo) {
          const left = Math.hypot(unit.x - unit.attackMoveTo.x, unit.z - unit.attackMoveTo.z);
          if (left < 2.5) unit.attackMoveTo = null;
          else if (!unit.moving) this.moveOrder([unit], unit.attackMoveTo.x, unit.attackMoveTo.z);
        }
        continue;
      }

      const tx = target.x;
      const tz = target.z;
      const targetRadius = target instanceof Unit ? target.radius : target.def.radius;
      const distance = Math.hypot(tx - unit.x, tz - unit.z) - targetRadius;
      const range = unit.def.attack.range;
      // Standing ground: hit what is in reach, never walk after it.
      const holdPosition = unit.stance === "stand";

      if (distance > range && !holdPosition) {
        // Chase the target, re-pathing now and then.
        unit.chaseCooldown -= dt;
        if (!unit.moving || unit.chaseCooldown <= 0) {
          const path = this.pathTowards(unit, tx, tz);
          if (path && path.length >= 2) {
            unit.path = path;
            unit.pathIndex = 1;
            unit.state = "attack";
          }
          unit.chaseCooldown = 0.5;
        }
        continue;
      }
      if (distance > range) continue;

      // In range: face the target and strike when ready.
      unit.heading = Math.atan2(tx - unit.x, tz - unit.z);
      unit.path = null;
      unit.pathIndex = 0;
      if (unit.attackCooldown <= 0) {
        unit.attackCooldown = unit.def.attack.rate;
        // A monster's trick lands with the blow: the gore, the throw, the stone.
        let attack = unit.def.attack;
        const extra = this.useAbility(unit, target);
        if (extra > 0) attack = { ...attack, damage: attack.damage + extra };
        this.dealDamage(attack, unit.def.unitClass, unit.def.counters, target, unit.owner, unit);
        unit.animPhase += 0.5; // a strike swing
      }
    }
  }

  /** Towers and other armed buildings fire at enemies in range (ships yes, flying only when the shot is ranged). */
  private tickTowers(dt: number): void {
    for (const building of this.buildings) {
      const baseAttack = building.bonusAttack ?? building.def.attack;
      if (!building.alive || !building.complete || !baseAttack) continue;
      if (this.tickCount < (building.silencedUntil ?? 0)) continue;
      // Guard Tower and Ballista Tower make every tower of the owner shoot harder.
      const effect = this.technologyEffect(building.owner);
      const attack: Attack = {
        ...baseAttack,
        damage: Math.round(baseAttack.damage * effect.towerAttack),
        range: baseAttack.range + effect.towerRange,
      };
      building.attackCooldown = (building.attackCooldown ?? 0) - dt;
      if (building.attackCooldown > 0) continue;
      const enemy = this.nearestEnemy(building.owner, building.x, building.z, attack.range + 1, false);
      if (!enemy || !(enemy instanceof Unit)) continue;
      if (enemy.def.flying && attack.type !== "pierce") continue;
      building.attackCooldown = attack.rate;
      this.dealDamage(attack, "siege", { infantry: 1, archer: 1, cavalry: 1, worker: 1, hero: 0.7, ship: 1 }, enemy, building.owner, building);
    }
  }

  /** Moves one unit along its path for one tick. */
  private stepUnit(unit: Unit, dt: number): void {
    let remaining = unit.def.speed * this.technologyEffect(unit.owner).unitSpeed * dt;
    let repathed = false;
    while (remaining > 0 && unit.pathIndex < unit.path!.length) {
      const current = unit.path!;
      const target = current[unit.pathIndex]!;
      const dx = target.x - unit.x;
      const dz = target.z - unit.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.25) {
        unit.pathIndex++;
        continue;
      }
      const step = Math.min(remaining, distance);
      const nx = unit.x + (dx / distance) * step;
      const nz = unit.z + (dz / distance) * step;
      // Never step into water (or land, for a ship), a cliff or a blocked cell: slide along instead.
      if (this.movementBlocked(unit, nx, nz)) {
        const slideX = unit.x + (dz / distance) * step;
        const slideZ = unit.z - (dx / distance) * step;
        if (!this.movementBlocked(unit, slideX, slideZ)) {
          unit.x = slideX;
          unit.z = slideZ;
        } else {
          // Wedged into a corner (a prop's blocked circle can cover cell edges
          // while the centre stays "free"): creep forward, then sideways, as far
          // as the block allows, instead of skipping the waypoint and freezing.
          let crept = false;
          for (const fraction of [0.75, 0.5, 0.25, 0.1]) {
            const cx = unit.x + (dx / distance) * step * fraction;
            const cz = unit.z + (dz / distance) * step * fraction;
            if (!this.movementBlocked(unit, cx, cz)) {
              unit.x = cx;
              unit.z = cz;
              remaining -= step * fraction;
              crept = true;
              break;
            }
          }
          if (!crept) {
            for (const fraction of [0.75, 0.5, 0.25, 0.1]) {
              const sx = unit.x + (dz / distance) * step * fraction;
              const sz = unit.z - (dx / distance) * step * fraction;
              if (!this.movementBlocked(unit, sx, sz)) {
                unit.x = sx;
                unit.z = sz;
                remaining -= step * fraction;
                crept = true;
                break;
              }
            }
          }
          if (!crept) {
            // Fully stuck in a local pocket: step to any nearby free cell that
            // gets us closer to the final waypoint (the old code froze here).
            const end = current[current.length - 1]!;
            const here = this.grid.cellAt(unit.x, unit.z);
            let bestDistance = Math.hypot(end.x - unit.x, end.z - unit.z);
            let best: { x: number; z: number } | null = null;
            for (let ox = -2; ox <= 2; ox++) {
              for (let oz = -2; oz <= 2; oz++) {
                const cx = here.cx + ox;
                const cz = here.cz + oz;
                if (cx < 0 || cz < 0 || cx >= this.grid.cols || cz >= this.grid.rows) continue;
                const centre = this.grid.cellCentre(cx, cz);
                if (this.movementBlocked(unit, centre.x, centre.z)) continue;
                const d = Math.hypot(end.x - centre.x, end.z - centre.z);
                if (d < bestDistance - 0.01) {
                  bestDistance = d;
                  best = centre;
                }
              }
            }
            if (best) {
              unit.x = best.x;
              unit.z = best.z;
              unit.heading = Math.atan2(dx, dz);
              continue;
            }
            // Otherwise re-path from here towards the final waypoint.
            if (!repathed) {
              repathed = true;
              const alt = this.pathTowards(unit, end.x, end.z);
              if (alt && alt.length >= 2) {
                unit.path = alt;
                unit.pathIndex = 1;
                continue;
              }
            }
            unit.pathIndex++;
            continue;
          }
        }
      } else {
        unit.x = nx;
        unit.z = nz;
      }
      unit.heading = Math.atan2(dx, dz);
      unit.animPhase += step;
      remaining -= step;
    }
    if (unit.path && unit.pathIndex >= unit.path.length) {
      unit.path = null;
      unit.pathIndex = 0;
      if (unit.state === "move") unit.state = "idle";
    }
  }

  /**
   * True when a unit that still has waypoints has already arrived at its work:
   * a builder beside its site, or a loaded worker at its drop-off. Workers
   * pushed about in a crowd must not keep walking on the spot instead of
   * doing the job they are standing at.
   */
  private inWorkReach(unit: Unit): boolean {
    const site = unit.buildTarget;
    if (unit.state === "build" && site) {
      return Math.hypot(site.x - unit.x, site.z - unit.z) <= site.def.radius + 1.6;
    }
    const drop = unit.dropOff;
    if (unit.state === "gather" && unit.gatherPhase === "toDrop" && drop !== null && unit.carry > 0) {
      // The exact reach adds the stand-off of the nearest walkable cell; this
      // stays just inside it so a crowded depot still unloads.
      return Math.hypot(drop.x - unit.x, drop.z - unit.z) <= drop.def.radius + 3.7;
    }
    return false;
  }

  /** Runs the arrival logic for units that are not walking: gathering, building. */
  private workUnit(unit: Unit, dt: number): void {
    if (unit.state === "gather" && unit.gatherTarget) {
      const target = unit.gatherTarget;
      if (unit.gatherPhase === "toSource") {
        // Work at the source when close enough. The reach covers the stand-off
        // distance of the nearest walkable cell, so a worker always gets in range.
        const tx = this.targetX(target);
        const tz = this.targetZ(target);
        const distance = Math.hypot(tx - unit.x, tz - unit.z);
        const free =
          unit.def.role === "ship" || unit.def.flying
            ? this.grid.nearestSailable(tx, tz, 8)
            : this.grid.nearestFree(tx, tz, 8);
        const standOff = free ? Math.hypot(this.grid.cellCentre(free.cx, free.cz).x - tx, this.grid.cellCentre(free.cx, free.cz).z - tz) : 0;
        const baseReach = target.kind === "prop" ? (target.prop.kind === "fish" ? 2.4 : 1.8) : target.kind === "building" ? target.building.def.radius + 1.8 : 2.2;
        const reach = Math.max(baseReach, standOff + 0.9);
        if (distance > reach) {
          // A grove can seal every cell beside a source, so a worker mines a
          // walled-in deposit from the closest ground it can stand on.
          const spot = this.reachableSpotNear(unit, tx, tz);
          const closestGround = spot ? Math.hypot(spot.x - tx, spot.z - tz) : Number.POSITIVE_INFINITY;
          if (spot && closestGround < distance - 0.5) {
            // Still a better spot to walk to: go there rather than mining from afar.
            unit.path = spot.path;
            unit.pathIndex = 1;
            return;
          }
          // Nowhere closer to walk. Mine from here when this is the best ground
          // there is; when the source is sealed off entirely, go and find another.
          const workable = spot ? Math.max(WORK_FROM_HERE, closestGround + 0.9) : WORK_FROM_HERE;
          if (distance > workable) {
            const resource = unit.gatherResource;
            unit.state = "idle";
            unit.gatherTarget = null;
            this.gatherNearest([unit], resource);
            return;
          }
        }
        unit.gatherProgress += dt * (this.tickCount < this.rainUntil ? 1.8 : 1) * this.gatherRate(unit);
        if (unit.gatherProgress >= GATHER_TIME) {
          unit.gatherProgress = 0;
          const available = this.amountAt(target);
          if (available <= 0) {
            // Source is exhausted: look for the next one of the same kind, so a
            // worker does not stand idle beside a stump.
            const resource = unit.gatherResource;
            unit.state = "idle";
            unit.gatherTarget = null;
            this.gatherNearest([unit], resource);
            return;
          }
          unit.carry = Math.min(this.carryAmount(unit.owner), available);
          this.takeFrom(target, unit.carry);
          unit.gatherPhase = "toDrop";
          if (unit.dropOff) this.sendToDropOff(unit, unit.dropOff);
          else {
            // No drop-off: the worker keeps the load and stops.
            unit.state = "idle";
            unit.gatherTarget = null;
          }
        }
      } else {
        // Arrived at the drop-off: deposit the load. Ships stop at the nearest
        // sailable cell, so the reach includes that stand-off distance.
        const drop = unit.dropOff;
        if (!drop || unit.carry <= 0) {
          unit.gatherPhase = "toSource";
          this.sendToGatherSource(unit);
          return;
        }
        const distance = Math.hypot(drop.x - unit.x, drop.z - unit.z);
        const edge =
          unit.def.role === "ship"
            ? this.grid.nearestSailable(drop.x, drop.z, 10)
            : this.grid.nearestFree(drop.x, drop.z, 10);
        const standOff = edge ? Math.hypot(this.grid.cellCentre(edge.cx, edge.cz).x - drop.x, this.grid.cellCentre(edge.cx, edge.cz).z - drop.z) : 0;
        if (distance <= drop.def.radius + 2.2 + standOff + 0.6) {
          this.player(unit.owner).add(unit.gatherResource, unit.carry);
          unit.carry = 0;
          unit.gatherPhase = "toSource";
          this.sendToGatherSource(unit);
          return;
        }
        // Out of range: the way to the drop-off may have been lost (a nudge in
        // a grove can cut the path). Walk it again; when no way through exists,
        // unload here instead of holding the load forever while standing still.
        this.sendToDropOff(unit, drop);
        if (!unit.moving) {
          this.player(unit.owner).add(unit.gatherResource, unit.carry);
          unit.carry = 0;
          unit.gatherPhase = "toSource";
          this.sendToGatherSource(unit);
        }
      }
    } else if (unit.state === "build" && unit.buildTarget) {
      const building = unit.buildTarget;
      const distance = Math.hypot(building.x - unit.x, building.z - unit.z);
      if (building.complete || !building.alive || building.owner !== unit.owner) {
        unit.state = "idle";
        unit.buildTarget = null;
      } else if (distance <= building.def.radius + 1.6) {
        // Arrived: drop any leftover waypoints so the worker stays at the site.
        unit.path = null;
        unit.pathIndex = 0;
        const player = this.player(unit.owner);
        const rate = (player.instant ? 10 : 1) * (player.handicap || 1) * (player.lightning ? 1.6 : 1);
        building.progress = Math.min(1, building.progress + (rate * dt) / Math.max(1, building.def.buildTime));
        if (building.progress >= 1) {
          building.progress = 1;
          building.state = "complete";
          // A finished Wonder starts the victory countdown.
          if (building.def.wonder && building.wonderRemaining === null) {
            building.wonderRemaining = WONDER_SECONDS;
            this.powerEvents.push({ kind: "wonder", x: building.x, z: building.z, radius: building.def.radius });
          }
        }
      } else {
        // Stopped short of the site (the way was lost on the walk, or the worker
        // was dropped there): walk the rest again, and give up rather than
        // standing in build mode forever when no way through exists.
        this.sendToBuilding(unit, building);
        if (!unit.moving) {
          unit.state = "idle";
          unit.buildTarget = null;
        }
      }
    }
  }

  /** Advances production queues and spawns finished units at the rally point. */
  private tickTraining(dt: number): void {
    for (const building of this.buildings) {
      if (!building.complete || building.trainQueue.length === 0) continue;
      if (this.tickCount < (building.silencedUntil ?? 0)) continue;
      const item = building.trainQueue[0]!;
      item.remaining -= dt;
      if (item.remaining <= 0) {
        building.trainQueue.shift();
        const angle = (building.id * 1.7) % (Math.PI * 2);
        const sx = building.x + Math.cos(angle) * (building.def.radius + 0.8);
        const sz = building.z + Math.sin(angle) * (building.def.radius + 0.8);
        const unit = this.spawn(item.unitId, building.owner, sx, sz);
        if (building.rally) this.moveOrder([unit], building.rally.x, building.rally.z);
        // Auto-queue: re-train the same unit while affordable.
        if (building.autoQueue.has(item.unitId)) {
          // train() re-checks cost and population.
          this.train(building, item.unitId);
        }
      }
    }
  }

  /** Animals flee from nearby non-animal units, and graze and wander when left alone. */
  private tickAnimals(dt: number): void {
    for (const unit of this.units) {
      // Pets and other owned creatures stand their ground and take orders.
      if (!unit.alive || !unit.def.wild) continue;
      unit.fleeCooldown -= dt;
      unit.wanderCooldown -= dt;
      if (unit.moving) continue;

      if (unit.fleeCooldown <= 0) {
        let nearest: Unit | null = null;
        let nearestDistance = 7;
        for (const other of this.units) {
          if (other === unit || !other.alive || other.def.role === "animal") continue;
          const distance = Math.hypot(other.x - unit.x, other.z - unit.z);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = other;
          }
        }
        if (nearest) {
          const awayX = unit.x + (unit.x - nearest.x) * 3;
          const awayZ = unit.z + (unit.z - nearest.z) * 3;
          if (this.grid.findPath(unit.x, unit.z, awayX, awayZ)) {
            this.moveOrder([unit], awayX, awayZ);
            unit.fleeCooldown = 1.2;
            continue;
          }
        }
      }

      // A little grazing walk now and then, so deer look alive instead of frozen.
      if (unit.wanderCooldown > 0) continue;
      unit.wanderCooldown = 4 + animalNoise(unit.id, this.tickCount, 1) * 7;
      // Never wander off while a worker is gathering from this animal.
      const beingGathered = this.units.some((u) => u.gatherTarget?.kind === "animal" && u.gatherTarget.unit === unit);
      if (beingGathered) continue;
      const angle = animalNoise(unit.id, this.tickCount, 2) * Math.PI * 2;
      const distance = 1.5 + animalNoise(unit.id, this.tickCount, 3) * 2.5;
      const path = this.pathTowards(unit, unit.x + Math.cos(angle) * distance, unit.z + Math.sin(angle) * distance);
      if (path && path.length >= 2) {
        unit.path = path;
        unit.pathIndex = 1;
        unit.state = "move";
      }
    }
  }

  /**
   * A path towards a point for this unit. When the point itself is unreachable
   * (across water, in a sealed pocket), the unit walks as far along the
   * straight line as it can.
   */
  private pathTowards(unit: Unit, toX: number, toZ: number): PathPoint[] | null {
    const fromX = unit.x;
    const fromZ = unit.z;
    const direct = this.findPathFor(unit, fromX, fromZ, toX, toZ);
    if (direct && direct.length >= 2) return direct;
    let best: PathPoint[] | null = null;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const px = fromX + (toX - fromX) * t;
      const pz = fromZ + (toZ - fromZ) * t;
      const partial = this.findPathFor(unit, fromX, fromZ, px, pz);
      // A one-point path just means the sample is in the unit's own cell: keep
      // looking further. No path at all means the line is blocked: stop.
      if (!partial) break;
      if (partial.length >= 2) best = partial;
    }
    return best;
  }

  /**
   * A walkable point beside a source that a unit can actually reach, with the
   * path to it. A single A* at the closest cell can aim into a pocket sealed by
   * trees: the worker then stops a few paces off and stands there forever.
   * Points are scored by how far the unit must walk and how far they sit from
   * the source, and only the best few are path-tested.
   */
  private reachableSpotNear(unit: Unit, x: number, z: number): { x: number; z: number; path: PathPoint[] } | null {
    const candidates: { x: number; z: number; score: number }[] = [];
    for (let ring = 1; ring <= 4; ring++) {
      const radius = ring * 1.5;
      const samples = 8 + ring * 4;
      for (let i = 0; i < samples; i++) {
        const angle = (i / samples) * Math.PI * 2;
        const px = x + Math.cos(angle) * radius;
        const pz = z + Math.sin(angle) * radius;
        if (this.movementBlocked(unit, px, pz)) continue;
        const score = Math.hypot(px - unit.x, pz - unit.z) + Math.hypot(px - x, pz - z);
        candidates.push({ x: px, z: pz, score });
      }
    }
    candidates.sort((a, b) => a.score - b.score);
    for (const candidate of candidates.slice(0, 12)) {
      const path = this.findPathFor(unit, unit.x, unit.z, candidate.x, candidate.z);
      if (path && path.length >= 2) return { x: candidate.x, z: candidate.z, path };
    }
    return null;
  }

  private sendToGatherSource(unit: Unit): boolean {
    const target = unit.gatherTarget;
    if (!target) return false;
    const tx = this.targetX(target);
    const tz = this.targetZ(target);
    // Walk to a reachable spot beside the source; when the ground seals it off
    // completely, walk as close as the straight line allows.
    const spot = this.reachableSpotNear(unit, tx, tz);
    const path = spot ? spot.path : this.pathTowards(unit, tx, tz);
    if (!path || path.length < 2) return false;
    unit.path = path;
    unit.pathIndex = 1;
    return true;
  }

  private sendToDropOff(unit: Unit, drop: Building): void {
    const path = this.findPathFor(unit, unit.x, unit.z, drop.x + drop.def.radius * 0.5, drop.z + drop.def.radius * 0.5);
    if (path && path.length >= 2) {
      unit.path = path;
      unit.pathIndex = 1;
    }
  }

  /**
   * Sends a worker to a spot it can build from. The exact centre of a building
   * is inside its own blocked footprint, so when no way reaches it the nearest
   * reachable ring around the footprint is walked to instead.
   */
  private sendToBuilding(unit: Unit, building: Building): void {
    // Drop the old waypoints first: a worker ordered to build must never carry
    // on walking to wherever its last order sent it when the new way fails.
    unit.path = null;
    unit.pathIndex = 0;
    const direct = this.findPathFor(unit, unit.x, unit.z, building.x + building.def.radius * 0.6, building.z + building.def.radius * 0.6);
    if (direct && direct.length >= 2) {
      unit.path = direct;
      unit.pathIndex = 1;
      return;
    }
    // A footprint in forest or on a shore can wall off its centre: try the ring
    // of spots that are still within building reach, nearest to the worker first.
    const reach = building.def.radius + 1.0;
    const spots: { x: number; z: number; distance: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const x = building.x + Math.cos(angle) * reach;
      const z = building.z + Math.sin(angle) * reach;
      if (this.movementBlocked(unit, x, z)) continue;
      spots.push({ x, z, distance: Math.hypot(x - unit.x, z - unit.z) });
    }
    spots.sort((a, b) => a.distance - b.distance);
    for (const spot of spots.slice(0, 8)) {
      const path = this.findPathFor(unit, unit.x, unit.z, spot.x, spot.z);
      if (!path || path.length < 2) continue;
      unit.path = path;
      unit.pathIndex = 1;
      return;
    }
  }

  /** Remaining amount at a gather target (Infinity for farms). */
  private amountAt(target: GatherTarget): number {
    if (target.kind === "prop") return target.prop.amount;
    if (target.kind === "building") return Infinity; // farms never run out
    return target.unit.foodAmount;
  }

  /** Takes resources from a gather target; depletes props and unblocks their ground. */
  private takeFrom(target: GatherTarget, amount: number): void {
    if (target.kind === "prop") {
      target.prop.amount = Math.max(0, target.prop.amount - amount);
      if (target.prop.amount <= 0 && target.prop.resource !== null) {
        this.grid.unblockCircle(target.prop.x, target.prop.z, 1.6);
      }
    } else if (target.kind === "animal") {
      target.unit.foodAmount = Math.max(0, target.unit.foodAmount - amount);
      if (target.unit.foodAmount <= 0) {
        target.unit.hp = 0;
        target.unit.alive = false;
      }
    }
  }

  /** Pushes overlapping units apart, using a bucket grid so it stays fast with many units. */
  private separate(): void {
    const buckets = this.buckets;
    buckets.clear();
    const cell = 2.5;
    if (this.pushX.length < this.units.length) {
      this.pushX = new Float64Array(this.units.length);
      this.pushZ = new Float64Array(this.units.length);
    }
    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i]!;
      this.pushX[i] = unit.x;
      this.pushZ[i] = unit.z;
      if (!unit.alive || unit.garrisonedIn !== null) continue;
      const key = Math.floor(unit.x / cell) + Math.floor(unit.z / cell) * 4096;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = [];
        buckets.set(key, bucket);
      }
      bucket.push(i);
    }

    for (let i = 0; i < this.units.length; i++) {
      const a = this.units[i]!;
      if (!a.alive || a.garrisonedIn !== null) continue;
      const cx = Math.floor(a.x / cell);
      const cz = Math.floor(a.z / cell);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const bucket = buckets.get((cx + dx) + (cz + dz) * 4096);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            const b = this.units[j]!;
            if (!b.alive || b.garrisonedIn !== null) continue;
            const dxab = b.x - a.x;
            const dzab = b.z - a.z;
            const minDistance = a.radius + b.radius + this.separationPadding;
            const distanceSq = dxab * dxab + dzab * dzab;
            if (distanceSq >= minDistance * minDistance) continue;
            if (distanceSq < 1e-8) {
              // Exactly stacked: nudge them apart so they can separate next tick.
              const nudge = a.id % 2 === 0 ? 0.05 : -0.05;
              a.x -= nudge;
              b.x += nudge;
              continue;
            }
            const distance = Math.sqrt(distanceSq);
            const push = (minDistance - distance) / 2;
            const nx = dxab / distance;
            const nz = dzab / distance;
            // Only push into ground the unit can stand on: pushing into a wall
            // would just bounce it back every tick and jitter in place.
            if (!this.movementBlocked(a, a.x - nx * push, a.z - nz * push)) {
              a.x -= nx * push;
              a.z -= nz * push;
            }
            if (!this.movementBlocked(b, b.x + nx * push, b.z + nz * push)) {
              b.x += nx * push;
              b.z += nz * push;
            }
          }
        }
      }
    }

    // Units pushed apart must stay on ground they can actually be on.
    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i]!;
      if (!unit.alive) continue;
      if (!this.movementBlocked(unit, unit.x, unit.z)) continue;
      // Undo only the push: the spot the unit had walked to this tick is
      // walkable, and reverting to the start of the tick would throw the whole
      // step away, freezing the unit in place forever.
      if (!this.movementBlocked(unit, this.pushX[i]!, this.pushZ[i]!)) {
        unit.x = this.pushX[i]!;
        unit.z = this.pushZ[i]!;
        continue;
      }
      // First undo the push: the position before this tick was walkable.
      if (!this.movementBlocked(unit, unit.prevX, unit.prevZ)) {
        unit.x = unit.prevX;
        unit.z = unit.prevZ;
        continue;
      }
      // Even that was blocked (spawned inside an obstacle): snap to free ground,
      // but never onto the exact spot another unit already occupies, or a pile
      // of units would stack forever.
      const free =
        unit.def.role === "ship"
          ? this.grid.nearestSailable(unit.x, unit.z, 4)
          : this.grid.nearestFree(unit.x, unit.z, 3);
      if (!free) continue;
      const centre = this.grid.cellCentre(free.cx, free.cz);
      const taken = this.units.some(
        (other) => other !== unit && other.alive && Math.hypot(other.x - centre.x, other.z - centre.z) < 0.5,
      );
      if (taken) continue;
      unit.x = centre.x;
      unit.z = centre.z;
    }
  }

  /** Units of one owner within a rectangle, used by click and box selection. */
  unitsInBox(owner: number, minX: number, maxX: number, minZ: number, maxZ: number): Unit[] {
    const result: Unit[] = [];
    for (const unit of this.units) {
      if (unit.owner !== owner || !unit.alive) continue;
      if (unit.x >= minX && unit.x <= maxX && unit.z >= minZ && unit.z <= maxZ) result.push(unit);
    }
    return result;
  }

  /** Buildings of one owner within a rectangle. */
  buildingsInBox(owner: number, minX: number, maxX: number, minZ: number, maxZ: number): Building[] {
    const result: Building[] = [];
    for (const building of this.buildings) {
      if (building.owner !== owner) continue;
      if (building.x >= minX && building.x <= maxX && building.z >= minZ && building.z <= maxZ) result.push(building);
    }
    return result;
  }

  /** The player's Town Center (first settlement building), used by cheats. */
  townCenterOf(owner: number): Building | null {
    for (const building of this.buildings) {
      if (building.owner === owner && building.def.roles.includes("settlement")) return building;
    }
    return null;
  }
}



/**
 * Deterministic 0..1 value from a few integers, used for animal wandering.
 * Derived from the inputs alone, so a replay sees exactly the same behaviour.
 */
function animalNoise(id: number, tick: number, salt: number): number {
  let h = 2166136261;
  for (const value of [id, tick, salt]) {
    h ^= value;
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
