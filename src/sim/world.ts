/**
 * The simulation: every unit and building on the map and the rules that run
 * them — movement, gathering, construction, training, population.
 * This module knows nothing about drawing; it runs in fixed ticks and can be
 * tested without a browser.
 */
import { buildingDef } from "../data/buildings";
import { godOfMythUnit, majorGodBonus, minorGod, minorGodChoices, type MajorGodBonus } from "../data/gods";
import type { ActionEntry } from "./replay";
import { godPower } from "../data/powers";
import { addEffect, neutralEffect, technology, technologiesFor, type TechEffect } from "../data/technologies";
import { allUnitDefs, CLASS_TRIANGLE, unitDef, type Attack, type UnitClass, type UnitDef } from "../data/units";
import { PathGrid, type CellBlockedPredicate, type PathPoint } from "../path/grid";
import { FogOfWar } from "./fog";
import { relicDef, relicDefAt, type RelicEffect } from "../data/relics";
import {
  INITIAL_MARKET_RATES,
  MARKET_MAX_RATE,
  MARKET_MIN_RATE,
  MARKET_RATE_STEP,
  TRADE_STOP_SECONDS,
  caravanIncome,
  type MarketRates,
  type MarketResource,
} from "../data/trade";
import { Building, checkPlacement, type PlacementResult } from "./buildings";
export { Building } from "./buildings";
import { Player, type Age, type Resources } from "./player";
import type { TriggerDef, TriggerEvent } from "./triggers";
import { heightAt, slopeAt, type Prop, type Terrain } from "./terrain";
import { Rng } from "./rng";

function heightAtSafe(terrain: Terrain, x: number, z: number): number {
  return heightAt(terrain, x, z);
}

export type UnitState = "idle" | "move" | "gather" | "build" | "attack" | "worship" | "trade";

/** How a unit reacts to enemies on its own. */
export type Stance = "aggressive" | "defensive" | "stand" | "noAttack";

/** Battlefield formations a group can hold while it moves and fights. */
export type FormationKind = "box" | "line" | "wedge" | "turtle";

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

  // Worship order details (Greek villagers praying at a Temple for favour).
  worshipTarget: Building | null = null;

  // Caravan trade-route details: shuttle between two markets for gold.
  tradeFrom: Building | null = null;
  tradeTo: Building | null = null;
  tradePhase: "toDestination" | "atDestination" | "toOrigin" | "atOrigin" = "toDestination";
  tradeTimer = 0;

  // Combat details.
  stance: Stance = "aggressive";
  /** Where an attack-move is heading, so the walk resumes after every fight. */
  attackMoveTo: { x: number; z: number } | null = null;
  /** The formation this unit is holding, and the slot it belongs to. */
  formation: FormationKind | null = null;
  formationSlot: { x: number; z: number } | null = null;
  /** True when the current fight target was picked up while in formation. */
  heldByFormation = false;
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
  /** Which relic the hero carries, and the shrine prop it came from. */
  relicId: string | null = null;
  relicProp: Prop | null = null;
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

/** Local formation offsets: `right` across the front, `forward` towards the enemy. */
function formationLocalOffsets(count: number, kind: FormationKind): { right: number; forward: number }[] {
  const spacing = kind === "turtle" ? 1.15 : 1.55;
  const offsets: { right: number; forward: number }[] = [];
  if (kind === "line") {
    for (let i = 0; i < count; i++) offsets.push({ right: (i - (count - 1) / 2) * spacing, forward: 0 });
    return offsets;
  }
  if (kind === "wedge") {
    let placed = 0;
    for (let row = 0; placed < count; row++) {
      const inRow = Math.min(row + 1, count - placed);
      for (let j = 0; j < inRow; j++) {
        offsets.push({ right: (j - (inRow - 1) / 2) * spacing, forward: -row * spacing * 0.9 });
        placed++;
      }
    }
    return offsets;
  }
  const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.ceil(count / cols);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    offsets.push({
      right: (col - (cols - 1) / 2) * spacing,
      forward: ((rows - 1) / 2 - row) * spacing,
    });
  }
  return offsets;
}

/** Front-to-back order in a formation: melee first, ranged behind, the rest last. */
function formationPriority(unit: Unit): number {
  if (unit.def.attack?.ranged) return 1;
  if (unit.def.role === "soldier" || unit.def.role === "hero" || unit.def.role === "myth" || unit.def.role === "scout") return 0;
  if (unit.def.role === "worker") return 2;
  return 3;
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
  /** Fog of war for the human viewer (player 0), recomputed twice a second. */
  readonly fog: FogOfWar;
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
  /** Scenario triggers (campaign/editor): evaluated every tick, see triggers.ts. */
  triggers: TriggerDef[] = [];
  /** Live market rates (gold per unit of resource); trades push them around. */
  marketRates: MarketRates = { ...INITIAL_MARKET_RATES };
  /** Locked diplomacy: team assignments can no longer change mid-match. */
  diplomacyLocked = false;
  /** Events fired by triggers for the game/UI layer to consume each frame. */
  readonly triggerEvents: TriggerEvent[] = [];
  private firedTriggers = new Set<string>();

  /** Scenario triggers plus fired ids, for save files. */
  serializeTriggers(): { defs: TriggerDef[]; fired: string[] } {
    return { defs: this.triggers, fired: [...this.firedTriggers] };
  }

  restoreTriggers(data: { defs: TriggerDef[]; fired: string[] }): void {
    this.triggers = data.defs ?? [];
    this.firedTriggers = new Set(data.fired ?? []);
  }
  private readonly triggerKills = new Map<string, number>();
  /** Every gate ever placed, so per-tick gate checks stay cheap. */
  private readonly gates: Building[] = [];
  /** Per-tick cache of town-wide relic multipliers, by owner. */
  private relicCacheTick = -1;
  private relicCache = new Map<number, { favor: number; gather: number; trainSpeed: number }>();
  private readonly triggerLosses = new Map<number, number>();
  private readonly triggerAreaInside = new Map<string, Set<number>>();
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
    this.fog = new FogOfWar(terrain);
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
    // Small-island maps (Archipelago/Islands at small size) may have no
    // landmass of 30+ cells at all; widen the net before giving up, so
    // every player still gets a real town spot instead of the map centre.
    let components = this.grid.landComponents(30);
    if (components.length === 0) components = this.grid.landComponents(8);
    if (components.length === 0) components = this.grid.landComponents(1);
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
    // Last resort: greedy farthest-point sampling over free cells, so the
    // fill spots spread across the whole map instead of clustering in the
    // first-scanned corner. Runs until the wanted count (at least one spot
    // per player), relaxing the spacing floor if the map is truly cramped.
    for (const spacing of [10, 8, 6]) {
      if (this.settlements.length >= wanted) break;
      const candidates: { x: number; z: number }[] = [];
      for (let cz = 0; cz < this.grid.rows; cz += 2) {
        for (let cx = 0; cx < this.grid.cols; cx += 2) {
          if (this.grid.isBlockedCell(cx, cz)) continue;
          const centre = this.grid.cellCentre(cx, cz);
          if (heightAtSafe(this.terrain, centre.x, centre.z) < this.terrain.waterLevel + 1.0) continue;
          if (this.settlements.some((s) => Math.hypot(s.x - centre.x, s.z - centre.z) < spacing)) continue;
          candidates.push(centre);
        }
      }
      while (this.settlements.length < wanted && candidates.length > 0) {
        let bestIndex = -1;
        let bestScore = -Infinity;
        for (let i = 0; i < candidates.length; i++) {
          const c = candidates[i]!;
          let minDistance = Infinity;
          for (const s of this.settlements) minDistance = Math.min(minDistance, Math.hypot(s.x - c.x, s.z - c.z));
          const score = this.settlements.length === 0 ? Math.hypot(c.x, c.z) : minDistance;
          if (score > bestScore) {
            bestScore = score;
            bestIndex = i;
          }
        }
        if (bestIndex < 0) break;
        const [chosen] = candidates.splice(bestIndex, 1);
        this.settlements.push({ x: chosen!.x, z: chosen!.z, usedBy: -1 });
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
    // Never hand start-spot assignment fewer spots than players: a short
    // list collapses everyone onto the same corner (or the centre fallback).
    return playable.length >= Math.max(1, this.players.length) ? playable : this.freeSettlements();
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
    const health = this.technologyEffect(owner).unitHitPoints * this.classHitPointsFor(owner, def.unitClass);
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

  /**
   * Puts a newly created unit onto the walkable piece its owner's town opens
   * onto, when it landed somewhere else. A shoreline cell that passes the
   * "room to roam" check can still be a separate island: a starting worker
   * there could never reach its own town. Ships and fliers are exempt.
   */
  ensureOnTownComponent(unit: Unit): void {
    if (unit.def.role === "ship" || unit.def.flying) return;
    const anchor = this.spawnAnchor(unit.owner);
    if (!anchor) return;
    if (this.grid.areConnected(unit.x, unit.z, anchor.x, anchor.z)) return;
    const spot = this.reachableSpawnPoint(unit.owner, unit.x, unit.z);
    unit.x = spot.x;
    unit.z = spot.z;
    unit.prevX = spot.x;
    unit.prevZ = spot.z;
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

  /** True when the two owners are the same player or share a team. */
  alliedOwners(a: number, b: number): boolean {
    if (a === b) return true;
    if (a < 0 || b < 0) return false;
    const pa = this.players[a];
    const pb = this.players[b];
    return !!pa && !!pb && pa.team === pb.team;
  }

  /** True when the two owners are at war (different teams, or one is neutral). */
  isEnemy(a: number, b: number): boolean {
    if (a === b) return false;
    if (a < 0 || b < 0) return true;
    const pa = this.players[a];
    const pb = this.players[b];
    if (!pa || !pb) return true;
    return pa.team !== pb.team;
  }

  /** Changes a player's team unless diplomacy is locked for this match. */
  setPlayerTeam(playerId: number, team: number): boolean {
    if (this.diplomacyLocked) return false;
    const player = this.players[playerId];
    if (!player) return false;
    player.team = team;
    return true;
  }

  /** True when a completed enemy gate bars this owner from the cell. */
  gateBlocksCellFor(owner: number, cx: number, cz: number): boolean {
    if (owner < 0) return false;
    const centre = this.grid.cellCentre(cx, cz);
    for (const building of this.gates) {
      if (!building.alive || !building.complete) continue;
      if (this.alliedOwners(owner, building.owner)) continue;
      if (Math.hypot(building.x - centre.x, building.z - centre.z) <= building.def.radius + this.grid.cellSize * 0.35) return true;
    }
    return false;
  }

  /** True when a completed enemy gate bars this owner from the world point. */
  gateBlocksWorldFor(owner: number, x: number, z: number): boolean {
    if (owner < 0) return false;
    for (const building of this.gates) {
      if (!building.alive || !building.complete) continue;
      if (this.alliedOwners(owner, building.owner)) continue;
      if (Math.hypot(building.x - x, building.z - z) <= building.def.radius + 0.25) return true;
    }
    return false;
  }

  /** The per-player cell predicate used by land pathfinding (enemy gates only). */
  private gatePredicateFor(owner: number): CellBlockedPredicate | undefined {
    if (owner < 0) return undefined;
    // Snapshot the barred gates once per search: testing every building for
    // every cell would slow A* to a crawl in a big town.
    const gates = this.gates.filter(
      (b) => b.alive && b.complete && !this.alliedOwners(owner, b.owner),
    );
    if (gates.length === 0) return undefined;
    const reach = this.grid.cellSize * 0.35;
    return (cx, cz) => {
      const centre = this.grid.cellCentre(cx, cz);
      for (const gate of gates) {
        if (Math.hypot(gate.x - centre.x, gate.z - centre.z) <= gate.def.radius + reach) return true;
      }
      return false;
    };
  }

  /** The enemy gate standing between a unit and its target, if any. */
  private blockingGate(unit: Unit, target: Unit | Building): Building | null {
    if (unit.def.flying || unit.def.role === "ship") return null;
    if (!(target instanceof Unit) && target.def.gate) return null;
    const tx = target.x;
    const tz = target.z;
    const dx = tx - unit.x;
    const dz = tz - unit.z;
    const lengthSq = dx * dx + dz * dz;
    if (lengthSq <= 0.0001) return null;
    let best: Building | null = null;
    let bestT = Infinity;
    for (const building of this.gates) {
      if (!building.alive || !building.complete) continue;
      if (this.alliedOwners(unit.owner, building.owner)) continue;
      const t = ((building.x - unit.x) * dx + (building.z - unit.z) * dz) / lengthSq;
      if (t <= 0 || t >= 1) continue;
      const px = unit.x + dx * t;
      const pz = unit.z + dz * t;
      const distance = Math.hypot(building.x - px, building.z - pz);
      if (distance <= building.def.radius + 0.9 && t < bestT) {
        best = building;
        bestT = t;
      }
    }
    return best;
  }

  /** True when this unit may not enter the cell at (x, z): land, water or nothing (flying). */
  movementBlocked(unit: Unit, x: number, z: number): boolean {
    if (unit.def.flying) return false;
    if (unit.def.role === "ship") return !this.grid.isSailableWorld(x, z);
    if (this.gateBlocksWorldFor(unit.owner, x, z)) return true;
    return this.grid.isBlockedWorld(x, z);
  }

  /** A path for this unit towards a point: land A*, water A*, or a straight line for flying units. */
  findPathFor(unit: Unit, fromX: number, fromZ: number, toX: number, toZ: number): PathPoint[] | null {
    if (unit.def.flying) return [{ x: fromX, z: fromZ }, { x: toX, z: toZ }];
    if (unit.def.role === "ship") return this.grid.findPathWater(fromX, fromZ, toX, toZ);
    return this.grid.findPath(fromX, fromZ, toX, toZ, this.gatePredicateFor(unit.owner));
  }

  /**
   * Orders units to walk to a point on the ground. Every unit gets its own
   * path, fanned out around the destination so the group does not stack up.
   */
  /** Clears a unit's formation (any non-formation order supersedes it). */
  clearFormation(unit: Unit): void {
    unit.formation = null;
    unit.formationSlot = null;
    unit.heldByFormation = false;
  }

  /**
   * The destination slot of every unit in a formation centred on (x, z),
   * oriented from the group's centroid towards that centre. Melee units take
   * the front slots, ranged units the back ones.
   */
  formationSlotsFor(units: readonly Unit[], x: number, z: number, kind: FormationKind): Map<Unit, { x: number; z: number }> {
    const eligible = units.filter((u) => u.alive && u.hp > 0 && u.garrisonedIn === null);
    const slots = new Map<Unit, { x: number; z: number }>();
    if (eligible.length === 0) return slots;
    const cx = eligible.reduce((sum, u) => sum + u.x, 0) / eligible.length;
    const cz = eligible.reduce((sum, u) => sum + u.z, 0) / eligible.length;
    const dx = x - cx;
    const dz = z - cz;
    const heading = Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz) : (eligible[0]!.heading ?? 0);
    const forwardX = Math.sin(heading);
    const forwardZ = Math.cos(heading);
    const rightX = forwardZ;
    const rightZ = -forwardX;
    const ordered = [...eligible].sort((a, b) => formationPriority(a) - formationPriority(b) || a.id - b.id);
    const offsets = formationLocalOffsets(ordered.length, kind);
    ordered.forEach((unit, i) => {
      const local = offsets[i]!;
      slots.set(unit, {
        x: x + rightX * local.right + forwardX * local.forward,
        z: z + rightZ * local.right + forwardZ * local.forward,
      });
    });
    return slots;
  }

  /** Sends one unit to a point without touching its formation or trade state. */
  private sendToPoint(unit: Unit, x: number, z: number): boolean {
    const path = this.findPathFor(unit, unit.x, unit.z, x, z) ?? this.pathTowards(unit, x, z);
    if (!path || path.length < 2) return false;
    unit.path = path;
    unit.pathIndex = 1;
    unit.state = "move";
    unit.gatherTarget = null;
    unit.buildTarget = null;
    unit.worshipTarget = null;
    return true;
  }

  /**
   * Orders units to walk to a point on the ground. Every unit gets its own
   * path, fanned out around the destination so the group does not stack up.
   * With a formation, each unit walks to its formation slot instead and
   * holds that shape while fighting (see tickCombat).
   */
  moveOrder(units: readonly Unit[], x: number, z: number, formation?: FormationKind): number {
    this.actionLog?.push({
      tick: this.tickCount,
      op: "move",
      args: formation ? [units.map((u) => u.id), x, z, formation] : [units.map((u) => u.id), x, z],
    });
    const slots = formation ? this.formationSlotsFor(units, x, z, formation) : null;
    let ordered = 0;
    let index = 0;
    for (const unit of units) {
      if (unit.hp <= 0 || !unit.alive || unit.garrisonedIn !== null) continue;
      const slot = slots?.get(unit) ?? null;
      const offset = slot ? null : formationOffset(index++);
      const targetX = slot ? slot.x : x + offset!.dx;
      const targetZ = slot ? slot.z : z + offset!.dz;
      // When the exact point is unreachable (across water), walk as close as possible.
      const path = this.findPathFor(unit, unit.x, unit.z, targetX, targetZ) ?? this.pathTowards(unit, targetX, targetZ);
      if (!path || path.length < 2) continue;
      unit.path = path;
      unit.pathIndex = 1;
      unit.state = "move";
      unit.gatherTarget = null;
      unit.buildTarget = null;
      unit.worshipTarget = null;
      this.clearTradeOrder(unit);
      if (slot && formation) {
        unit.formation = formation;
        unit.formationSlot = { x: targetX, z: targetZ };
        unit.heldByFormation = false;
      } else {
        this.clearFormation(unit);
      }
      ordered++;
    }
    return ordered;
  }

  /** Orders workers to worship at a Temple (Greek favour comes from prayer). */
  worshipOrder(units: readonly Unit[], building: Building): number {
    this.actionLog?.push({ tick: this.tickCount, op: "worship", args: [units.map((u) => u.id), building.id] });
    let ordered = 0;
    for (const unit of units) {
      if (!unit.alive || unit.hp <= 0 || unit.def.role !== "worker" || unit.garrisonedIn !== null) continue;
      if (unit.owner !== building.owner || !building.alive || !building.complete) continue;
      if (this.isCaravan(unit)) continue;
      unit.state = "worship";
      unit.worshipTarget = building;
      unit.gatherTarget = null;
      unit.buildTarget = null;
      unit.attackTarget = null;
      unit.attackMoveTo = null;
      this.clearTradeOrder(unit);
      this.clearFormation(unit);
      this.sendToBuilding(unit, building);
      ordered++;
    }
    return ordered;
  }

  /** True when this building is a market where resources can be exchanged. */
  isMarket(building: Building): boolean {
    return building.def.id.endsWith("-market");
  }

  /** True when this unit earns gold by shuttling between markets. */
  isCaravan(unit: Unit): boolean {
    return unit.def.id.endsWith("-caravan");
  }

  /** Clears a unit's trade route (any new order supersedes it). */
  clearTradeOrder(unit: Unit): void {
    unit.tradeFrom = null;
    unit.tradeTo = null;
    unit.tradePhase = "toDestination";
    unit.tradeTimer = 0;
  }

  /** Finished markets this owner (or an ally) can trade through, nearest first. */
  private marketsFor(unit: Unit, excludeId = -1): Building[] {
    return this.buildings
      .filter(
        (b) =>
          b.alive &&
          b.complete &&
          b.id !== excludeId &&
          this.isMarket(b) &&
          this.alliedOwners(unit.owner, b.owner),
      )
      .sort((a, b) => Math.hypot(a.x - unit.x, a.z - unit.z) - Math.hypot(b.x - unit.x, b.z - unit.z));
  }

  /** Gold a completed trip between these markets pays this caravan's owner. */
  tradeIncomeBetween(from: Building, to: Building): number {
    const distance = Math.hypot(from.x - to.x, from.z - to.z);
    return caravanIncome(distance);
  }

  /** Starts one caravan on a route between two markets. Returns false if no route exists. */
  private startTradeRoute(unit: Unit, origin: Building, destination: Building): boolean {
    if (origin === destination || !origin.alive || !destination.alive || !origin.complete || !destination.complete) return false;
    if (!this.isMarket(origin) || !this.isMarket(destination)) return false;
    unit.tradeFrom = origin;
    unit.tradeTo = destination;
    unit.tradePhase = "toDestination";
    unit.tradeTimer = 0;
    unit.state = "trade";
    unit.gatherTarget = null;
    unit.buildTarget = null;
    unit.worshipTarget = null;
    unit.attackTarget = null;
    unit.attackMoveTo = null;
    this.clearFormation(unit);
    this.sendToBuilding(unit, destination);
    return true;
  }

  /**
   * Orders caravans onto trade routes. Each caravan picks its nearest own
   * market as the origin; the destination is the given allied market, or the
   * farthest allied market from that origin (longer routes pay more gold).
   */
  tradeOrder(units: readonly Unit[], destination?: Building): number {
    this.actionLog?.push({
      tick: this.tickCount,
      op: "trade",
      args: [units.map((u) => u.id), destination ? destination.id : null],
    });
    let ordered = 0;
    for (const unit of units) {
      if (!unit.alive || unit.hp <= 0 || !this.isCaravan(unit) || unit.garrisonedIn !== null) continue;
      const origins = this.marketsFor(unit).filter((b) => b.owner === unit.owner);
      if (origins.length === 0) continue;
      const origin = origins[0]!;
      let dest: Building | null = null;
      if (destination && destination.alive && destination.complete && destination.id !== origin.id && this.alliedOwners(unit.owner, destination.owner)) {
        dest = destination;
      } else {
        const candidates = this.marketsFor(unit, origin.id);
        let bestDistance = -1;
        for (const market of candidates) {
          const distance = Math.hypot(market.x - origin.x, market.z - origin.z);
          if (distance > bestDistance) {
            bestDistance = distance;
            dest = market;
          }
        }
      }
      if (!dest) continue;
      if (this.startTradeRoute(unit, origin, dest)) ordered++;
    }
    return ordered;
  }

  /** A just-trained caravan with a route available starts earning at once. */
  private autoStartTrade(unit: Unit, from: Building): void {
    if (!this.isCaravan(unit) || !this.isMarket(from)) return;
    const candidates = this.marketsFor(unit, from.id);
    let dest: Building | null = null;
    let bestDistance = -1;
    for (const market of candidates) {
      const distance = Math.hypot(market.x - from.x, market.z - from.z);
      if (distance > bestDistance) {
        bestDistance = distance;
        dest = market;
      }
    }
    if (dest) this.startTradeRoute(unit, from, dest);
  }

  /** What an exchange at the current rates would pay/cost, or null if invalid. */
  marketQuote(from: MarketResource, to: MarketResource, amount: number): { cost: number; received: number } | null {
    if (from === to || amount <= 0 || !Number.isFinite(amount)) return null;
    if (to === "gold") {
      const received = Math.floor(amount * this.marketRates[from]);
      return received > 0 ? { cost: amount, received } : null;
    }
    if (from === "gold") {
      const cost = Math.ceil(amount / this.marketRates[to]);
      return { cost, received: amount };
    }
    const gold = amount * this.marketRates[from];
    const received = Math.floor(gold / this.marketRates[to]);
    return received > 0 ? { cost: amount, received } : null;
  }

  /**
   * Exchanges resources at a completed market the player owns. Selling or
   * buying pushes that resource's rate down/up, so the market remembers.
   * Returns the amount received, or 0 when the trade cannot be made.
   */
  exchangeAtMarket(market: Building, from: MarketResource, to: MarketResource, amount: number): number {
    this.actionLog?.push({ tick: this.tickCount, op: "market", args: [market.id, from, to, amount] });
    if (!market.alive || !market.complete || !this.isMarket(market)) return 0;
    const player = this.players[market.owner];
    if (!player) return 0;
    const quote = this.marketQuote(from, to, amount);
    if (!quote || player.resources[from] < quote.cost) return 0;
    player.spend({ [from]: quote.cost } as Partial<Resources>);
    player.add(to, quote.received);
    const step = MARKET_RATE_STEP * Math.max(0.1, amount / 100);
    const moveRate = (resource: MarketResource, delta: number): void => {
      if (resource === "gold") return;
      this.marketRates[resource] = Math.max(MARKET_MIN_RATE, Math.min(MARKET_MAX_RATE, this.marketRates[resource] + delta));
    };
    // The resource given up gluts the market; the one bought grows scarce.
    if (from !== "gold") moveRate(from, -step);
    if (to !== "gold") moveRate(to, step);
    return quote.received;
  }

  /** One tick of a caravan's route: travel, load, return, unload for gold. */
  private tickTrade(unit: Unit, dt: number): void {
    const origin = unit.tradeFrom;
    const destination = unit.tradeTo;
    if (!origin || !destination || !origin.alive || !destination.alive || !origin.complete || !destination.complete) {
      this.clearTradeOrder(unit);
      unit.state = "idle";
      unit.path = null;
      return;
    }
    if (unit.tradePhase === "atDestination" || unit.tradePhase === "atOrigin") {
      unit.tradeTimer -= dt;
      if (unit.tradeTimer > 0) return;
      unit.path = null;
      if (unit.tradePhase === "atDestination") {
        unit.tradePhase = "toOrigin";
        this.sendToBuilding(unit, origin);
      } else {
        unit.tradePhase = "toDestination";
        this.sendToBuilding(unit, destination);
      }
      return;
    }
    const target = unit.tradePhase === "toDestination" ? destination : origin;
    const distance = Math.hypot(target.x - unit.x, target.z - unit.z);
    if (distance <= target.def.radius + 2.6) {
      unit.path = null;
      unit.pathIndex = 0;
      unit.tradeTimer = TRADE_STOP_SECONDS;
      if (unit.tradePhase === "toDestination") {
        unit.tradePhase = "atDestination";
      } else {
        unit.tradePhase = "atOrigin";
        let income = this.tradeIncomeBetween(origin, destination);
        if (income > 0 && unit.owner >= 0) {
          income = Math.round(income * this.technologyEffect(unit.owner).caravanIncome);
          const toll = destination.owner !== unit.owner ? Math.floor(income * 0.25) : 0;
          this.player(unit.owner).add("gold", income - toll);
          if (toll > 0 && destination.owner >= 0) this.player(destination.owner).add("gold", toll);
          this.powerEvents.push({ kind: "trade", x: origin.x, z: origin.z, radius: origin.def.radius });
        }
      }
      return;
    }
    // Still travelling (or the way was lost): walk to the market again, and
    // give up the route rather than stand forever when no way through exists.
    this.sendToBuilding(unit, target);
    if (!unit.moving) {
      this.clearTradeOrder(unit);
      unit.state = "idle";
    }
  }

  /** Orders worker units to gather from a prop, building (farm) or animal. */
  gatherOrder(units: readonly Unit[], target: GatherTarget): number {
    this.actionLog?.push({ tick: this.tickCount, op: "gather", args: [units.map((u) => u.id), recordTargetOf(this, target)] });
    const resource = this.resourceOf(target);
    if (resource === null) return 0;
    let ordered = 0;
    for (const unit of units) {
      if (unit.hp <= 0 || !unit.alive || unit.def.role === "animal" || unit.garrisonedIn !== null) continue;
      if (this.isCaravan(unit)) continue;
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
      this.clearTradeOrder(unit);
      this.clearFormation(unit);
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
      if (this.isCaravan(unit)) continue;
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
      if (this.isCaravan(unit)) continue;
      // A worker only builds for its own player: an enemy site must never
      // become a build target, however the order was reached.
      if (building.owner !== unit.owner) continue;
      unit.buildTarget = building;
      unit.gatherTarget = null;
      unit.state = "build";
      this.clearTradeOrder(unit);
      this.clearFormation(unit);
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
      this.clearTradeOrder(unit);
      this.clearFormation(unit);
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
  /** Gifts that arrive when a god's favoured building first stands. */
  private onBuildingCompleted(building: Building): void {
    if (building.owner < 0) return;
    const god = this.majorGodOf(building.owner);
    const countComplete = (suffix: string): number =>
      this.buildings.filter((b) => b.alive && b.complete && b.owner === building.owner && b.def.id.endsWith(suffix)).length;
    // Poseidon: the first Dock comes with a free Hippocampus.
    if (god === "poseidon" && building.def.id.endsWith("-dock") && countComplete("-dock") === 1) {
      this.spawn("hippocampus", building.owner, building.x + building.def.radius + 3, building.z);
    }
    // Odin: the first Temple brings his two Ravens.
    if (god === "odin" && building.def.id.endsWith("-temple") && countComplete("-temple") === 1) {
      for (let i = 0; i < 2; i++) {
        this.spawn("raven", building.owner, building.x + (i === 0 ? -3 : 3), building.z - 3);
      }
    }
  }

  private onBuildingLost(building: Building): void {
    building.alive = false;
    building.ritualCharging = false;
    building.ritualRemaining = 0;
    building.ritualTotal = 0;
    this.triggerLosses.set(building.owner, (this.triggerLosses.get(building.owner) ?? 0) + 1);
    this.triggerLosses.set(-1, (this.triggerLosses.get(-1) ?? 0) + 1);
    this.grid.unblockCircle(building.x, building.z, building.def.radius + 0.5);
    // Poseidon: militia rise from his fallen buildings.
    if (building.owner >= 0 && this.majorGodOf(building.owner) === "poseidon") {
      for (let i = 0; i < 2; i++) {
        this.spawn("greek-militia", building.owner, building.x + (i === 0 ? -2 : 2), building.z + 2);
      }
    }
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
    if (building.def.gate) this.gates.push(building);
    // The building's footprint blocks walking. Gates are the exception: their
    // cells stay globally free and the per-player gate predicate above bars
    // enemies only, so the owner can walk through the opening.
    if (!building.def.gate) this.grid.blockCircle(x, z, building.def.radius * 0.85);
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
    // Only override the requested spot when a town genuinely cannot stand
    // there (blocked ground, or a sandbar too small to build on). Snapping
    // every non-mainland spot to the main landmass collapsed sea-map starts
    // onto the same shore, however far apart the assignment chose them.
    const blocked = this.grid.isBlockedWorld(x, z);
    const tooSmall = !blocked && this.grid.componentSizeAt(x, z, 25) < 25;
    if (main && (blocked || tooSmall)) {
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
    let scaledCost = player.lightning
      ? {
          food: cost.food !== undefined ? Math.ceil(cost.food * 0.7) : undefined,
          wood: cost.wood !== undefined ? Math.ceil(cost.wood * 0.7) : undefined,
          gold: cost.gold !== undefined ? Math.ceil(cost.gold * 0.7) : undefined,
          favor: cost.favor !== undefined ? Math.ceil(cost.favor * 0.7) : undefined,
        }
      : cost;
    // Loki's heroes train cheaper.
    if (def.role === "hero") {
      const heroMultiplier = majorGodBonus(player.majorGod).heroCostMultiplier ?? 1;
      if (heroMultiplier !== 1) scaledCost = this.scaledCostFor(scaledCost, heroMultiplier);
    }
    // Discounted Tributes and god blessings make every unit cheaper to raise.
    const unitCostMultiplier = this.technologyEffect(building.owner).unitCost;
    if (unitCostMultiplier !== 1) scaledCost = this.scaledCostFor(scaledCost, unitCostMultiplier);
    if (def.minAge && AGES.indexOf(player.age) < AGES.indexOf(def.minAge)) return false;
    // A myth unit belongs to a minor god: without that god it cannot be trained.
    // The Titan is the exception: every Atlantean major god may raise one.
    const mythGod = unitId === "titan" ? null : godOfMythUnit(unitId);
    if (mythGod && !player.minorGods.includes(mythGod.id)) return false;
    // One Titan ritual at a time per gate.
    if (unitId === "titan" && building.ritualCharging) return false;
    if (!player.canAfford(scaledCost)) return false;
    // Queued units have been paid for and will take population when they come
    // out, so they count against the cap here: otherwise a queue of villagers
    // walks the player past it.
    if (this.popUsed(building.owner) + this.queuedPop(building.owner) >= this.popCap(building.owner)) return false;
    player.spend(scaledCost);
    const baseTime = def.trainTime ?? 10;
    const quicker = this.technologyEffect(building.owner).trainSpeed * this.ownerRelicMultipliers(building.owner).trainSpeed;
    let time = player.instant ? 0.01 : player.lightning ? (baseTime * 0.6) / quicker : baseTime / quicker;
    // The Titan Gate does not queue a Titan like a barracks queues a soldier:
    // the gate itself charges, and the Titan walks out when it is full.
    if (unitId === "titan" && building.def.id.endsWith("-titan-gate")) {
      if (player.majorGod === "oranos" && !player.instant) time /= 1.6;
      building.ritualCharging = true;
      building.ritualRemaining = time;
      building.ritualTotal = time;
      this.powerEvents.push({ kind: "titan-ritual", x: building.x, z: building.z, radius: building.def.radius });
      return true;
    }
    building.trainQueue.push({ unitId, remaining: time, total: time });
    return true;
  }

  /** Begins the Titan Gate ritual: the gate charges, then the Titan emerges. */
  beginTitanRitual(building: Building): boolean {
    if (!building.def.id.endsWith("-titan-gate")) return false;
    return this.train(building, "titan");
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
    // Culture and minor-god blessings belong to their own pantheon path.
    if (tech.culture && player.culture !== tech.culture) return false;
    if (tech.minorGod && !player.minorGods.includes(tech.minorGod)) return false;
    // The armory and economy lines run in order: no iron before bronze.
    if (tech.requires?.some((required) => !player.technologies.includes(required))) return false;
    if (building.researchQueue.some((item) => item.techId === techId)) return false;
    // Isis' technologies cost less.
    const cost = this.scaledCostFor(tech.cost, majorGodBonus(player.majorGod).technologyCostMultiplier ?? 1);
    if (!player.canAfford(cost)) return false;
    player.spend(cost);
    const time = player.instant ? 0.01 : tech.time;
    building.researchQueue.push({ techId, remaining: time, total: time });
    return true;
  }

  /** True when the player already has that technology. */
  hasTechnology(owner: number, techId: string): boolean {
    return this.player(owner).technologies.includes(techId);
  }

  /**
   * What a building costs this owner after major-god discounts (Oranos
   * builds cheaper; Set's military buildings cheaper still). Single source
   * for the panel, the AI and placement checks alike.
   */
  buildingCostFor(defId: string, owner: number): Partial<Resources> {
    const def = buildingDef(defId);
    const scale = (value: number | undefined, multiplier: number): number | undefined =>
      value === undefined ? undefined : Math.ceil(value * multiplier);
    let multiplier = 1;
    if (owner >= 0) {
      const bonus = this.majorBonusOf(owner);
      multiplier *= bonus.buildingCostMultiplier ?? 1;
      if (def.roles.includes("military")) multiplier *= bonus.militaryBuildingCostMultiplier ?? 1;
    }
    return {
      food: scale(def.cost.food, multiplier),
      wood: scale(def.cost.wood, multiplier),
      gold: scale(def.cost.gold, multiplier),
      favor: scale(def.cost.favor, multiplier),
    };
  }

  /** Scales a cost dict by a multiplier, rounding each resource up. */
  private scaledCostFor(cost: Partial<Resources>, multiplier: number): Partial<Resources> {
    const scale = (value: number | undefined): number | undefined =>
      value === undefined ? undefined : Math.ceil(value * multiplier);
    return { food: scale(cost.food), wood: scale(cost.wood), gold: scale(cost.gold), favor: scale(cost.favor) };
  }

  /** Major-god bonuses for an owner, or none when that player does not exist. */
  private majorBonusOf(owner: number): MajorGodBonus {
    const player = this.players[owner];
    return player ? majorGodBonus(player.majorGod) : {};
  }

  /** The major god id of an owner, or undefined when there is no such player. */
  private majorGodOf(owner: number): string | undefined {
    return this.players[owner]?.majorGod;
  }

  /** The combined effect of everything a player has researched (cached per owner). */
  private techEffectCache = new Map<number, { key: string; effect: Required<TechEffect> }>();

  technologyEffect(owner: number): Required<TechEffect> {
    const player = this.players[owner];
    // Units can be spawned for an owner that was never added (tests, scenarios,
    // neutral animals): no player means no technologies.
    if (!player) return neutralEffect();
    // Technologies only ever accumulate, so length + last id is a sound cache
    // key — and this runs per unit per tick in stepUnit/combat, so caching it
    // is the difference between O(techs) per call and O(1).
    const key = `${player.technologies.length}|${player.technologies[player.technologies.length - 1] ?? ""}`;
    const cached = this.techEffectCache.get(owner);
    if (cached && cached.key === key) return cached.effect;
    let total = neutralEffect();
    for (const id of player.technologies) total = addEffect(total, technology(id).effect);
    this.techEffectCache.set(owner, { key, effect: total });
    return total;
  }

  /** Per-class technology multipliers/bonuses for one owner. */
  private classAttackFor(owner: number, unitClass: UnitClass): number {
    if (owner < 0) return 1;
    const e = this.technologyEffect(owner);
    switch (unitClass) {
      case "infantry": return e.infantryAttack;
      case "archer": return e.archerAttack;
      case "cavalry": return e.cavalryAttack;
      case "hero": return e.heroAttack;
      case "myth": return e.mythAttack;
      case "siege": return e.siegeAttack;
      case "ship": return e.shipAttack;
      default: return 1;
    }
  }

  private classArmorFor(owner: number, unitClass: UnitClass): number {
    if (owner < 0) return 0;
    const e = this.technologyEffect(owner);
    switch (unitClass) {
      case "infantry": return e.infantryArmor;
      case "archer": return e.archerArmor;
      case "cavalry": return e.cavalryArmor;
      case "hero": return e.heroArmor;
      case "myth": return e.mythArmor;
      case "siege": return e.siegeArmor;
      case "ship": return e.shipArmor;
      default: return 0;
    }
  }

  private classHitPointsFor(owner: number, unitClass: UnitClass): number {
    if (owner < 0) return 1;
    const e = this.technologyEffect(owner);
    switch (unitClass) {
      case "infantry": return e.infantryHitPoints;
      case "archer": return e.archerHitPoints;
      case "cavalry": return e.cavalryHitPoints;
      case "hero": return e.heroHitPoints;
      case "myth": return e.mythHitPoints;
      case "siege": return e.siegeHitPoints;
      case "ship": return e.shipHitPoints;
      default: return 1;
    }
  }

  private classSpeedFor(owner: number, unitClass: UnitClass): number {
    if (owner < 0) return 1;
    const e = this.technologyEffect(owner);
    switch (unitClass) {
      case "infantry": return e.infantrySpeed;
      case "cavalry": return e.cavalrySpeed;
      case "hero": return e.heroSpeed;
      case "myth": return e.mythSpeed;
      case "ship": return e.shipSpeed;
      default: return 1;
    }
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
    let rate = effect.gather * byResource * (unit.owner >= 0 ? this.ownerRelicMultipliers(unit.owner).gather : 1);
    // Ra's farmers till faster; Odin's hunters bring back more meat.
    if (unit.owner >= 0 && unit.gatherResource === "food") {
      const bonus = this.majorBonusOf(unit.owner);
      const target = unit.gatherTarget;
      if (target?.kind === "building" && target.building.def.id.endsWith("-farm")) {
        rate *= bonus.farmGatherMultiplier ?? 1;
      } else if (target?.kind === "animal" && target.unit.def.wild) {
        rate *= bonus.huntGatherMultiplier ?? 1;
      }
    }
    return rate;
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
  attackMoveOrder(units: readonly Unit[], x: number, z: number, formation?: FormationKind): number {
    this.actionLog?.push({
      tick: this.tickCount,
      op: "attackMove",
      args: formation ? [units.map((u) => u.id), x, z, formation] : [units.map((u) => u.id), x, z],
    });
    const reachable = units.filter((u) => u.alive && u.hp > 0 && u.def.attack && u.garrisonedIn === null);
    if (reachable.length === 0) return 0;
    for (const unit of reachable) {
      unit.attackMoveTo = { x, z };
      unit.stance = unit.stance === "noAttack" ? "aggressive" : unit.stance;
    }
    this.moveOrder(reachable, x, z, formation);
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
      this.clearTradeOrder(unit);
      this.clearFormation(unit);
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
    if (target instanceof Unit && target.owner >= 0) {
      armor += this.technologyEffect(target.owner).unitArmor + this.classArmorFor(target.owner, targetClass);
    }
    // The Bronze power hardens the owner's units.
    if (target instanceof Unit && target.owner === this.bronzeOwner && this.tickCount < this.bronzeUntil) armor += 8;
    // A carried relic hardens its carrier.
    if (target instanceof Unit) armor += this.relicEffectOf(target)?.armorBonus ?? 0;
    // Eclipse strengthens the eclipse owner's myth units (+50% damage).
    let damage = attack.damage * counter * triangle;
    if (attackerClass === "myth" && attackerOwner === this.eclipseOwner && this.tickCount < this.eclipseUntil) damage *= 1.5;
    // Bronze Weapons and the like make the owner's units hit harder.
    if (attackerOwner >= 0) {
      const tech = this.technologyEffect(attackerOwner);
      damage *= tech.unitAttack * this.classAttackFor(attackerOwner, attackerClass);
      if (target instanceof Building) damage *= tech.versusBuilding;
    }
    // A turtle formation turns its shields to ranged fire (but moves slower).
    if (target instanceof Unit && target.formation === "turtle" && attack.ranged) damage *= 0.65;
    // The attacker's carried relic lends its edge (and bites myth units deeper).
    if (attacker instanceof Unit) {
      const relic = this.relicEffectOf(attacker);
      if (relic) {
        damage *= relic.attackMultiplier ?? 1;
        if (targetClass === "myth") damage *= relic.mythAttackMultiplier ?? 1;
      }
    }
    // Major-god bonuses: Zeus infantry wrecks buildings, Hades' myth units
    // are tougher, Kronos' buildings shrug off blows.
    if (attackerOwner >= 0 && attackerClass === "infantry" && targetClass === "building") {
      damage *= this.majorBonusOf(attackerOwner).infantryVsBuildingsMultiplier ?? 1;
    }
    if (target instanceof Unit && target.owner >= 0) {
      const targetBonus = this.majorBonusOf(target.owner);
      if (target.def.unitClass === "myth") damage *= targetBonus.mythDamageTakenMultiplier ?? 1;
      if (targetClass === "building") damage *= targetBonus.buildingDamageTakenMultiplier ?? 1;
    }
    if (target instanceof Building) {
      damage *= this.majorBonusOf(target.owner).buildingDamageTakenMultiplier ?? 1;
    }
    damage = Math.max(1, Math.round(damage - armor));
    target.hp -= damage;
    // Norse favour is earned by fighting: dealing and taking damage alike.
    if (attackerOwner >= 0 && (this.players[attackerOwner]?.culture === "norse" || this.players[attackerOwner]?.culture === "aztec")) {
      this.addFavor(attackerOwner, damage * 0.03);
    }
    if (target instanceof Unit && target.owner >= 0 && (this.players[target.owner]?.culture === "norse" || this.players[target.owner]?.culture === "aztec")) {
      this.addFavor(target.owner, damage * 0.015);
    }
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
        this.dropRelic(target);
        target.alive = false;
        target.state = "idle";
        target.path = null;
        // A corpse keeps neither a stun nor a stone skin.
        target.heldUntil = 0;
        target.petrified = false;
        this.triggerKills.set(target.def.id, (this.triggerKills.get(target.def.id) ?? 0) + 1);
        this.triggerKills.set(`owner:${target.owner}`, (this.triggerKills.get(`owner:${target.owner}`) ?? 0) + 1);
        this.triggerKills.set("any", (this.triggerKills.get("any") ?? 0) + 1);
        // Hades: his fallen soldiers may return as Shades. Deterministic
        // pseudo-roll (tick + id) so replays stay in lockstep.
        if (target.owner >= 0) {
          const shadeChance = this.majorBonusOf(target.owner).shadesOnDeathChance ?? 0;
          const isSoldier = target.def.unitClass === "infantry" || target.def.unitClass === "archer" || target.def.unitClass === "cavalry";
          if (shadeChance > 0 && isSoldier && ((this.tickCount * 31 + target.id * 17) % 100) / 100 < shadeChance) {
            this.spawn("shade", target.owner, target.x, target.z);
          }
        }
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
    if (!this.isEnemy(target.owner, attacker.owner)) return;
    if (!this.canReach(target, attacker)) return;
    // A worker already on a gather or build order keeps working; it does not
    // drop its job to charge a soldier across the map.
    if (target.state === "gather" || target.state === "build") return;
    target.attackTarget = attacker;
    target.state = "attack";
    target.chaseCooldown = 0;
    target.heldByFormation = target.formation !== null;
  }

  /** The nearest living enemy of an owner within a radius, or null. */
  nearestEnemy(owner: number, x: number, z: number, radius: number, includeBuildings: false): Unit | null;
  nearestEnemy(owner: number, x: number, z: number, radius: number, includeBuildings: true): Unit | Building | null;
  nearestEnemy(owner: number, x: number, z: number, radius: number, includeBuildings: boolean): Unit | Building | null {
    let best: Unit | Building | null = null;
    let bestDistance = radius;
    for (const unit of this.units) {
      if (!unit.alive || !this.isEnemy(owner, unit.owner) || unit.def.wild || unit.garrisonedIn !== null) continue;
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
        if (!building.alive || !this.isEnemy(owner, building.owner)) continue;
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
      if (building.owner === owner) count += building.trainQueue.length + (building.ritualCharging ? 1 : 0);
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
      // A caravan whose market fell stops at once, wherever it is on the road.
      if (unit.state === "trade") {
        const from = unit.tradeFrom;
        const to = unit.tradeTo;
        if (!from?.alive || !to?.alive || !from.complete || !to.complete) {
          this.clearTradeOrder(unit);
          unit.state = "idle";
          unit.path = null;
          unit.pathIndex = 0;
          continue;
        }
      }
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
    this.tickTitanRituals(tickSeconds);
    this.tickResearch(tickSeconds);
    this.tickAnimals(tickSeconds);
    this.tickFavor(tickSeconds);
    this.tickRegen(tickSeconds);
    this.tickTriggers();
    this.tickAgeAdvance(tickSeconds);
    this.tickTransforms();
    this.tickRelics();
    this.tickFish(tickSeconds);
    this.tickWonder(tickSeconds);
    if (this.tickCount % 10 === 0) this.fog.recompute(this, 0);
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

  /** Evaluates scenario triggers and fires the ones whose condition is met. */
  private tickTriggers(): void {
    if (this.triggers.length === 0) return;
    for (const trigger of this.triggers) {
      if (trigger.once && this.firedTriggers.has(trigger.id)) continue;
      if (!this.triggerConditionMet(trigger)) continue;
      if (trigger.once) this.firedTriggers.add(trigger.id);
      for (const action of trigger.actions) this.fireTriggerAction(action);
    }
  }

  private triggerConditionMet(trigger: TriggerDef): boolean {
    const c = trigger.condition;
    switch (c.type) {
      case "timer": {
        const at = Math.max(1, Math.round(c.afterSeconds * 20));
        return trigger.once ? this.tickCount >= at : this.tickCount > 0 && this.tickCount % at === 0;
      }
      case "unitKilled": {
        const key = c.defId ?? (c.owner !== undefined ? `owner:${c.owner}` : "any");
        return (this.triggerKills.get(key) ?? 0) >= (c.count ?? 1);
      }
      case "buildingDestroyed": {
        const key = c.owner ?? -1;
        return (this.triggerLosses.get(key) ?? 0) >= (c.count ?? 1);
      }
      case "unitEntersArea": {
        if (this.tickCount % 5 !== 0) return false;
        let inside = this.triggerAreaInside.get(trigger.id);
        if (!inside) {
          inside = new Set();
          this.triggerAreaInside.set(trigger.id, inside);
        }
        let entered = false;
        for (const unit of this.units) {
          if (!unit.alive) continue;
          if (c.owner !== undefined && unit.owner !== c.owner) continue;
          if (c.defId !== undefined && unit.def.id !== c.defId) continue;
          if (Math.hypot(unit.x - c.x, unit.z - c.z) <= c.radius) {
            if (!inside.has(unit.id)) entered = true;
            inside.add(unit.id);
          }
        }
        return entered;
      }
    }
  }

  private fireTriggerAction(action: TriggerDef["actions"][number]): void {
    switch (action.type) {
      case "dialogue":
        this.triggerEvents.push({ kind: "dialogue", speaker: action.speaker, text: action.text });
        break;
      case "chat":
        this.triggerEvents.push({ kind: "chat", text: action.text });
        break;
      case "setObjective":
        this.triggerEvents.push({ kind: "setObjective", text: action.text });
        break;
      case "moveCamera":
        this.triggerEvents.push({ kind: "moveCamera", x: action.x, z: action.z });
        break;
      case "cameraTrack":
        this.triggerEvents.push({ kind: "cameraTrack", points: action.points });
        break;
      case "playerSwitch": {
        for (const unit of this.units) {
          if (!unit.alive || unit.owner !== action.fromOwner) continue;
          if (action.defId && unit.def.id !== action.defId) continue;
          unit.owner = action.toOwner;
          unit.attackTarget = null;
          unit.path = null;
          unit.pathIndex = 0;
          unit.state = "idle";
          this.clearFormation(unit);
        }
        break;
      }
      case "transformUnit": {
        const replacement = unitDef(action.toDefId);
        for (const unit of this.units) {
          if (!unit.alive || unit.def.id !== action.fromDefId) continue;
          if (action.owner !== undefined && unit.owner !== action.owner) continue;
          unit.def = replacement;
          unit.tempDef = null;
          unit.hp = Math.min(replacement.hitPoints, unit.hp + replacement.hitPoints * 0.5);
        }
        break;
      }
      case "winPlayer":
        this.triggerEvents.push({ kind: "win", owner: action.owner });
        break;
      case "losePlayer":
        this.triggerEvents.push({ kind: "lose", owner: action.owner });
        break;
      case "spawnUnit":
        this.spawn(action.defId, action.owner, action.x, action.z);
        break;
      case "giveResources": {
        const player = this.players[action.owner];
        if (!player) break;
        if (action.food) player.add("food", action.food);
        if (action.wood) player.add("wood", action.wood);
        if (action.gold) player.add("gold", action.gold);
        if (action.favor) player.add("favor", action.favor);
        break;
      }
    }
  }

  /** Adds favour with the owner's technology and major-god multipliers applied. */
  private addFavor(owner: number, amount: number): void {
    if (amount <= 0 || owner < 0) return;
    const player = this.players[owner];
    if (!player) return;
    const mult =
      this.technologyEffect(owner).favor * (majorGodBonus(player.majorGod).favorMultiplier ?? 1) * this.ownerRelicMultipliers(owner).favor;
    player.add("favor", amount * mult);
  }

  /** True when an empowering hero (Pharaoh, or a Ra priest) stands by this building. */
  private isEmpowered(building: Building): boolean {
    const owner = this.player(building.owner);
    const priestsEmpower = majorGodBonus(owner.majorGod).priestEmpowers === true;
    for (const unit of this.units) {
      if (!unit.alive || unit.owner !== building.owner) continue;
      const empowers =
        unit.def.id === "egyptian-pharaoh" || (priestsEmpower && unit.def.id === "egyptian-priest");
      if (empowers && Math.hypot(unit.x - building.x, unit.z - building.z) <= 7) return true;
    }
    return false;
  }

  /** Greek villagers worshipping at one of their own temples (per second of favour). */
  private worshipRate(player: Player): number {
    let rate = 0;
    for (const unit of this.units) {
      if (!unit.alive || unit.owner !== player.id || unit.def.role !== "worker") continue;
      if (unit.state !== "worship" && unit.state !== "idle") continue;
      for (const building of this.buildings) {
        if (
          building.alive &&
          building.complete &&
          building.owner === player.id &&
          building.def.id.endsWith("-temple") &&
          Math.hypot(unit.x - building.x, unit.z - building.z) <= building.def.radius + 3
        ) {
          rate += 0.3;
          break;
        }
      }
    }
    return rate;
  }

  /** Per-player timers for the trickling major-god gifts (Loki, Set, Kronos). */
  private godTrickleAt = new Map<number, number>();
  private kronosGifted = new Set<number>();

  /** Loki's free myth units, Set's animals, Kronos's Titan — on their own clocks. */
  private tickGodTrickles(): void {
    for (const player of this.players) {
      const god = player.majorGod;
      if (god !== "loki" && god !== "set" && god !== "kronos") continue;
      if (god === "kronos") {
        if (this.kronosGifted.has(player.id) || this.tickCount < 18000) continue;
        const tc = this.townCenterOf(player.id);
        if (!tc) continue;
        this.kronosGifted.add(player.id);
        this.spawn("titan", player.id, tc.x + tc.def.radius + 3, tc.z + 3);
        continue;
      }
      const interval = god === "loki" ? 1800 : 1200;
      const due = this.godTrickleAt.get(player.id) ?? this.tickCount + interval;
      if (this.tickCount < due) {
        if (!this.godTrickleAt.has(player.id)) this.godTrickleAt.set(player.id, due);
        continue;
      }
      this.godTrickleAt.set(player.id, this.tickCount + interval);
      if (god === "loki") {
        const pool = player.minorGods.flatMap((id) => minorGod(id).mythUnits);
        const tc = this.townCenterOf(player.id);
        if (pool.length === 0 || !tc) continue;
        const defId = pool[(this.tickCount + player.id * 7) % pool.length]!;
        this.spawn(defId, player.id, tc.x + tc.def.radius + 3, tc.z);
      } else {
        // Set: the Pharaoh gathers wild animals to his side.
        const pharaoh = this.units.find((u) => u.alive && u.owner === player.id && u.def.id === "egyptian-pharaoh");
        if (!pharaoh) continue;
        const ownedAnimals = this.units.filter((u) => u.alive && u.owner === player.id && u.def.role === "animal").length;
        if (ownedAnimals >= 6) continue;
        this.spawn("deer", player.id, pharaoh.x + 3, pharaoh.z + 2);
      }
    }
  }

  /**
   * Favour follows the original's per-culture sources: Greek villagers
   * worship at Temples, Egyptian Monuments generate (Pharaoh empowerment
   * doubles), Norse earn favour in combat (see dealDamage), Atlanteans
   * trickle. Power trickles add on top.
   */
  private tickFavor(dt: number): void {
    for (const player of this.players) {
      let rate = 0;
      if (player.culture === "greek" || player.culture === "chinese" || player.culture === "japanese") {
        rate = this.worshipRate(player);
      } else if (player.culture === "egyptian") {
        for (const building of this.buildings) {
          if (!building.alive || !building.complete || building.owner !== player.id) continue;
          if (building.def.id.endsWith("-monument")) {
            rate += 0.6 * (this.isEmpowered(building) ? 2 : 1);
          }
        }
      } else if (player.culture === "atlantean") {
        const towns = this.buildings.filter(
          (b) => b.alive && b.complete && b.owner === player.id && b.def.roles.includes("settlement"),
        ).length;
        // Oracles earn favour by scouting the world for their gods.
        const oracles = this.units.filter((u) => u.alive && u.owner === player.id && u.def.id === "atlantean-oracle").length;
        rate = 0.3 + 0.15 * towns + 0.08 * oracles;
      }
      // Norse favour is earned in combat (dealDamage), not over time.
      if (rate > 0) this.addFavor(player.id, rate * dt);
    }
    this.tickGodTrickles();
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

  /** Odin's soldiers and Gaia's myth units slowly mend in the field. */
  private tickRegen(dt: number): void {
    const bonusByOwner = new Map<number, MajorGodBonus>();
    for (const unit of this.units) {
      if (!unit.alive || unit.owner < 0 || unit.hp <= 0) continue;
      const bonus: MajorGodBonus = bonusByOwner.get(unit.owner) ?? this.majorBonusOf(unit.owner);
      bonusByOwner.set(unit.owner, bonus);
      let rate = 0;
      if (unit.def.unitClass === "myth") rate = bonus.mythRegenPerSecond ?? 0;
      else if (unit.def.unitClass === "infantry" || unit.def.unitClass === "archer" || unit.def.unitClass === "cavalry")
        rate = bonus.soldierRegenPerSecond ?? 0;
      rate += this.relicEffectOf(unit)?.regenerationPerSecond ?? 0;
      if (unit.def.unitClass === "myth") rate += this.technologyEffect(unit.owner).mythRegenPerSecond;
      if (rate > 0 && unit.hp < unit.def.hitPoints) {
        unit.hp = Math.min(unit.def.hitPoints, unit.hp + rate * dt);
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

  /** The effect of the relic this unit carries, or null. */
  relicEffectOf(unit: Unit): RelicEffect | null {
    if (!unit.relicId) return null;
    return relicDef(unit.relicId)?.effect ?? null;
  }

  /** Town-wide relic multipliers for an owner (cached per tick). */
  ownerRelicMultipliers(owner: number): { favor: number; gather: number; trainSpeed: number } {
    if (this.relicCacheTick !== this.tickCount) {
      this.relicCacheTick = this.tickCount;
      this.relicCache.clear();
    }
    let cached = this.relicCache.get(owner);
    if (cached) return cached;
    cached = { favor: 1, gather: 1, trainSpeed: 1 };
    if (owner >= 0) {
      for (const unit of this.units) {
        if (!unit.alive || unit.owner !== owner || !unit.relicId) continue;
        const effect = relicDef(unit.relicId)?.effect;
        if (!effect) continue;
        cached.favor *= effect.favorMultiplier ?? 1;
        cached.gather *= effect.gatherMultiplier ?? 1;
        cached.trainSpeed *= effect.trainSpeedMultiplier ?? 1;
      }
    }
    this.relicCache.set(owner, cached);
    return cached;
  }

  /** Heroes pick up relics they walk over; the relic's blessing starts at once. */
  private tickRelics(): void {
    let relicIndex = 0;
    for (const prop of this.props) {
      // Give every relic shrine a stable identity, even in hand-made scenarios.
      if (prop.kind === "relic") {
        if (!prop.relicId || !relicDef(prop.relicId)) prop.relicId = relicDefAt(relicIndex).id;
        relicIndex++;
      }
    }
    for (const unit of this.units) {
      if (!unit.alive || unit.def.role !== "hero" || unit.hasRelic) continue;
      for (const prop of this.props) {
        if (prop.kind !== "relic" || prop.amount <= 0) continue;
        if (Math.hypot(prop.x - unit.x, prop.z - unit.z) < 2.4) {
          const def = relicDef(prop.relicId ?? "") ?? relicDefAt(0);
          prop.amount = 0;
          unit.hasRelic = true;
          unit.relicId = def.id;
          unit.relicProp = prop;
          const heal = def.effect.healOnPickup ?? 30;
          unit.hp = Math.min(unit.def.hitPoints, unit.hp + heal);
          this.grid.unblockCircle(prop.x, prop.z, 1.2);
          this.powerEvents.push({ kind: "relic", x: prop.x, z: prop.z, radius: 2 });
          break;
        }
      }
    }
  }

  /** A fallen carrier drops their relic where they fell, for the next hero. */
  private dropRelic(unit: Unit): void {
    if (!unit.relicId) return;
    const prop = unit.relicProp;
    unit.relicId = null;
    unit.relicProp = null;
    unit.hasRelic = false;
    if (!prop) return;
    (prop as { x: number }).x = unit.x;
    (prop as { z: number }).z = unit.z;
    prop.amount = 1;
    if (!this.props.includes(prop)) this.props.push(prop);
    this.grid.blockCircle(unit.x, unit.z, 1.2);
    this.propRespawned.push(prop);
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
    // Isis: her monuments ward the ground around them against enemy powers.
    if (power.target !== "none") {
      for (const building of this.buildings) {
        if (
          building.alive &&
          building.complete &&
          building.owner !== playerId &&
          building.def.id.endsWith("-monument") &&
          this.majorGodOf(building.owner) === "isis" &&
          Math.hypot(building.x - x, building.z - z) <= 7
        ) {
          return false;
        }
      }
    }
    player.usedPowers.push(powerId);
    const dt = 1 / 20;
    void dt;

    switch (power.kind) {
      case "bolt": {
        // Aim assist: a ground click beside an enemy still strikes it, so a
        // near-miss click does not waste the god's only lightning.
        let unit = this.units.find((u) => u.id === targetUnitId);
        if (!unit) {
          let best = 5;
          for (const candidate of this.units) {
            if (!candidate.alive || candidate.owner === playerId || candidate.def.role === "animal") continue;
            const d = Math.hypot(candidate.x - x, candidate.z - z);
            if (d < best) {
              best = d;
              unit = candidate;
            }
          }
        }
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
      case "valor": {
        // Own soldiers in the area rise as heroes for a while (temporary
        // def swap, restored by tickTransforms like the Curse).
        const heroByCulture: Record<string, string> = {
          greek: "greek-ajax",
          egyptian: "egyptian-priest",
          norse: "norse-hersir",
          atlantean: "atlantean-hero",
        };
        const hero = allUnitDefs().find((d) => d.id === heroByCulture[player.culture]) ?? null;
        if (hero) {
          const radius = power.radius ?? 7;
          for (const unit of this.units) {
            if (!unit.alive || unit.owner !== playerId || unit.def.role !== "soldier") continue;
            if (Math.hypot(unit.x - x, unit.z - z) > radius) continue;
            if (unit.tempDef) continue; // already transformed (Curse): leave it be
            unit.tempDef = unit.def;
            unit.def = hero;
            unit.tempDefUntil = this.tickCount + (power.amount ?? 60) * 20;
            unit.hp = Math.min(hero.hitPoints, unit.hp + hero.hitPoints * 0.5);
          }
        }
        this.powerEvents.push({ kind: "transform", x, z, radius: power.radius ?? 7 });
        break;
      }
      case "traitor": {
        const unit = this.units.find((u) => u.id === targetUnitId);
        if (unit && unit.alive && unit.owner !== playerId) {
          unit.owner = playerId;
          unit.attackTarget = null;
          unit.state = "idle";
          unit.path = null;
          unit.pathIndex = 0;
          this.powerEvents.push({ kind: "transform", x: unit.x, z: unit.z, radius: 2 });
        }
        break;
      }
      case "chaos": {
        const radius = power.radius ?? 7;
        for (const unit of this.units) {
          if (!unit.alive || unit.owner === playerId || unit.owner < 0) continue;
          if (Math.hypot(unit.x - x, unit.z - z) > radius) continue;
          unit.owner = -1;
          unit.attackTarget = null;
          unit.state = "idle";
          unit.path = null;
          unit.pathIndex = 0;
        }
        this.powerEvents.push({ kind: "chaos", x, z, radius });
        break;
      }
      case "implode": {
        // A vacuum that crushes everything near its centre, own units too —
        // cast it on the enemy, not on your own army.
        const radius = power.radius ?? 9;
        const amount = power.amount ?? 350;
        for (const unit of [...this.units]) {
          if (!unit.alive) continue;
          const d = Math.hypot(unit.x - x, unit.z - z);
          if (d > radius) continue;
          const damage = Math.round(amount * (1 - (d / radius) * 0.55));
          this.dealDamage({ damage, type: "crush", range: 0, rate: 0 }, "siege", {}, unit, playerId, null);
        }
        for (const building of [...this.buildings]) {
          if (!building.alive) continue;
          const d = Math.hypot(building.x - x, building.z - z);
          if (d > radius) continue;
          const damage = Math.round(amount * 0.7 * (1 - (d / radius) * 0.55));
          this.dealDamage({ damage, type: "crush", range: 0, rate: 0 }, "siege", { building: 1 }, building, playerId, null);
        }
        this.powerEvents.push({ kind: "implode", x, z, radius });
        break;
      }
      case "tartarian": {
        const pool = player.minorGods.flatMap((id) => minorGod(id).mythUnits);
        const fallback = ["promethean", "automaton", "argus", "lampedes", "behemoth", "servant"];
        const choices = pool.length > 0 ? pool : fallback;
        const count = power.amount ?? 4;
        for (let i = 0; i < count; i++) {
          const defId = choices[(this.tickCount + i * 3) % choices.length]!;
          const angle = (i / Math.max(1, count)) * Math.PI * 2;
          this.spawn(defId, playerId, x + Math.cos(angle) * 3, z + Math.sin(angle) * 3);
        }
        this.powerEvents.push({ kind: "tartarian", x, z, radius: power.radius ?? 6 });
        break;
      }
      case "hesperides": {
        this.spawn("hesperides-tree", playerId, x, z);
        this.spawn("dryad", playerId, x + 3, z + 1);
        this.spawn("dryad", playerId, x - 3, z + 1);
        this.powerEvents.push({ kind: "summon", x, z, radius: power.radius ?? 6 });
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
        const sight =
          (unit.stance === "aggressive" ? unit.def.sight : unit.def.attack.range + 0.5) +
          (this.relicEffectOf(unit)?.sightBonus ?? 0) +
          (unit.owner >= 0 ? this.technologyEffect(unit.owner).sightBonus : 0);
        // Buildings count: an army standing in a razed enemy town must finish
        // it off instead of waiting to be clicked at every wall and house.
        const found = this.nearestEnemy(unit.owner, unit.x, unit.z, sight, true);
        if (found && this.canReach(unit, found)) {
          target = found;
          unit.attackTarget = found;
          unit.chaseCooldown = 0;
          unit.heldByFormation = unit.formation !== null;
          if (unit.state !== "attack") unit.state = "attack";
        }
      }
      if (!target) {
        unit.heldByFormation = false;
        if (unit.state === "attack" && unit.stance !== "noAttack") {
          // Nothing left to fight: go back to standing still, or carry on to
          // where the attack-move was heading.
          unit.state = "idle";
        }
        // A formation unit walks back to its slot after a fight, so the
        // shape reforms instead of leaving stragglers where they fell.
        let formationHandled = false;
        if (unit.formation && unit.formationSlot && !unit.moving) {
          formationHandled = true;
          const slotDistance = Math.hypot(unit.formationSlot.x - unit.x, unit.formationSlot.z - unit.z);
          if (slotDistance > 1.5) this.sendToPoint(unit, unit.formationSlot.x, unit.formationSlot.z);
          else unit.attackMoveTo = null;
        }
        if (!formationHandled && unit.attackMoveTo) {
          const left = Math.hypot(unit.x - unit.attackMoveTo.x, unit.z - unit.attackMoveTo.z);
          if (left < 2.5) unit.attackMoveTo = null;
          else if (!unit.moving) this.moveOrder([unit], unit.attackMoveTo.x, unit.attackMoveTo.z);
        }
        continue;
      }

      // A melee unit cannot strike through a barred gate: it turns on the
      // gate itself, which is how armies open a walled town in the original.
      if (!unit.def.attack.ranged && (((target instanceof Unit) && target.def.role !== "ship") || !(target instanceof Unit))) {
        const blocker = this.blockingGate(unit, target);
        if (blocker) {
          target = blocker;
          unit.attackTarget = blocker;
        }
      }

      const tx = target.x;
      const tz = target.z;
      const targetRadius = target instanceof Unit ? target.radius : target.def.radius;
      const distance = Math.hypot(tx - unit.x, tz - unit.z) - targetRadius;
      // Hades' archers loose from further out.
      const archerBonus =
        unit.def.unitClass === "archer" && unit.owner >= 0
          ? (this.majorBonusOf(unit.owner).archerRangeBonus ?? 0)
          : 0;
      const range = unit.def.attack.range + archerBonus;
      // Standing ground: hit what is in reach, never walk after it.
      const holdPosition = unit.stance === "stand";

      // A formation holds its shape: it only steps out of slot for a target
      // that has already come near, never to chase a stray across the field.
      if (unit.formation && unit.heldByFormation && distance > range + 3) {
        if (unit.formationSlot && !unit.moving) {
          const slotDistance = Math.hypot(unit.formationSlot.x - unit.x, unit.formationSlot.z - unit.z);
          if (slotDistance > 1.5) this.sendToPoint(unit, unit.formationSlot.x, unit.formationSlot.z);
        }
        continue;
      }

      if (distance > range && !holdPosition) {
        // Chase the target, re-pathing only when the way there has actually
        // changed. The aim point is the near edge of the target (its stand-off
        // ring), not its centre: pathing into a building's footprint funnels
        // every attacker onto one snapped cell and replaces the path every
        // half-second, which reads as shoving and spinning at the gates.
        const centreDistance = Math.hypot(tx - unit.x, tz - unit.z);
        const standOff = targetRadius + 0.9;
        const aimX = centreDistance > standOff ? tx + ((unit.x - tx) / centreDistance) * standOff : tx;
        const aimZ = centreDistance > standOff ? tz + ((unit.z - tz) / centreDistance) * standOff : tz;
        unit.chaseCooldown -= dt;
        const pathEnd = unit.path && unit.path.length > 0 ? unit.path[unit.path.length - 1]! : null;
        const aimMoved =
          !pathEnd || Math.hypot(pathEnd.x - aimX, pathEnd.z - aimZ) > 6;
        if (!unit.moving || (unit.chaseCooldown <= 0 && aimMoved)) {
          const path = this.pathTowards(unit, aimX, aimZ);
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
      }
    }
  }

  /** Towers and other armed buildings fire at enemies in range (ships yes, flying only when the shot is ranged). */
  private tickTowers(dt: number): void {
    if (this.tickCount < this.ceasefireUntil) return;
    for (const building of this.buildings) {
      const baseAttack = building.bonusAttack ?? building.def.attack;
      if (!building.alive || !building.complete || !baseAttack) continue;
      if (this.tickCount < (building.silencedUntil ?? 0)) continue;
      // Guard Tower and Ballista Tower make every tower of the owner shoot harder.
      const effect = this.technologyEffect(building.owner);
      const attack: Attack = {
        ...baseAttack,
        damage: Math.round(baseAttack.damage * effect.towerAttack),
        // Hades' towers reach further.
        range:
          baseAttack.range +
          effect.towerRange +
          (building.owner >= 0 ? (majorGodBonus(this.player(building.owner).majorGod).towerRangeBonus ?? 0) : 0),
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
    // Zeus' infantry marches faster than other gods' foot soldiers.
    const infantryBonus =
      unit.def.unitClass === "infantry" && unit.owner >= 0
        ? (this.majorBonusOf(unit.owner).infantrySpeedMultiplier ?? 1)
        : 1;
    let remaining =
      unit.def.speed *
      this.technologyEffect(unit.owner).unitSpeed *
      infantryBonus *
      (unit.formation === "turtle" ? 0.8 : 1) *
      (this.relicEffectOf(unit)?.speedMultiplier ?? 1) *
      this.classSpeedFor(unit.owner, unit.def.unitClass) *
      dt;
    let repathed = false;
    // Bounded: a normal tick crosses only a few waypoints, and the bound also
    // stops a wedged unit creeping in 10% steps for the whole tick budget.
    for (let guard = 0; remaining > 0 && unit.path && unit.pathIndex < unit.path.length && guard < 64; guard++) {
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
      // A floating-point sliver of movement left is not a stuck unit: stop
      // here instead of treating a zero-length move as blocked and burning
      // the rest of the path.
      if (step < 1e-9) break;
      const startX = unit.x;
      const startZ = unit.z;
      const tryMove = (mx: number, mz: number): number => {
        if (this.movementBlocked(unit, mx, mz)) return 0;
        unit.x = mx;
        unit.z = mz;
        return Math.hypot(mx - startX, mz - startZ);
      };
      // Never step into water (or land, for a ship), a cliff or a blocked cell:
      // slide along instead. The midpoint is checked for water only, so a step
      // cannot hop over the corner of a shore cell between two free cells
      // (feet in the waves), without wedging units on every tree corner.
      const nx = unit.x + (dx / distance) * step;
      const nz = unit.z + (dz / distance) * step;
      const midX = (unit.x + nx) / 2;
      const midZ = (unit.z + nz) / 2;
      let moved = 0;
      if (
        !this.movementBlocked(unit, nx, nz) &&
        (unit.def.role === "ship" || unit.def.flying || !this.grid.isWaterBlockedWorld(midX, midZ))
      ) {
        moved = tryMove(nx, nz);
      }
      if (!moved) {
        // Slide sideways — either side, not just the right-hand one: a wall
        // corner that blocks the right slide used to leave the unit wedged.
        const px = dz / distance;
        const pz = -dx / distance;
        moved =
          tryMove(unit.x + px * step, unit.z + pz * step) ||
          tryMove(unit.x - px * step, unit.z - pz * step);
        if (!moved) {
          // Creep forward or sideways as far as the block allows, in shrinking
          // fractions, rather than skipping the waypoint and freezing.
          for (const fraction of [0.75, 0.5, 0.25, 0.1]) {
            moved =
              tryMove(unit.x + (dx / distance) * step * fraction, unit.z + (dz / distance) * step * fraction) ||
              tryMove(unit.x + px * step * fraction, unit.z + pz * step * fraction) ||
              tryMove(unit.x - px * step * fraction, unit.z - pz * step * fraction);
            if (moved) break;
          }
        }
      }
      if (!moved) {
        // Fully stuck this tick: re-path once from here, else skip the
        // waypoint. Never teleport to a nearby cell centre — a multi-unit
        // jump in one tick reads as a dashing, spinning unit.
        const end = current[current.length - 1]!;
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
      // Face where the body actually went (slides and creeps included), not
      // where the waypoint lies: facing the waypoint while sliding sideways
      // is the crab-walk that makes a marching column look broken.
      const mdx = unit.x - startX;
      const mdz = unit.z - startZ;
      if (Math.hypot(mdx, mdz) > 0.0001) unit.heading = Math.atan2(mdx, mdz);
      remaining -= moved;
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
    if (unit.state === "worship" && unit.worshipTarget) {
      return Math.hypot(unit.worshipTarget.x - unit.x, unit.worshipTarget.z - unit.z) <= unit.worshipTarget.def.radius + 3;
    }
    if (unit.state === "trade") {
      const target =
        unit.tradePhase === "toDestination" || unit.tradePhase === "atDestination" ? unit.tradeTo : unit.tradeFrom;
      if (target) return Math.hypot(target.x - unit.x, target.z - unit.z) <= target.def.radius + 2.6;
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
    if (unit.state === "trade") {
      this.tickTrade(unit, dt);
      return;
    }
    if (unit.state === "worship") {
      const temple = unit.worshipTarget;
      if (!temple || !temple.alive || !temple.complete) {
        unit.state = "idle";
        unit.worshipTarget = null;
        return;
      }
      const distance = Math.hypot(temple.x - unit.x, temple.z - unit.z);
      if (distance > temple.def.radius + 3 && !unit.moving) {
        this.sendToBuilding(unit, temple);
        if (!unit.moving) {
          unit.state = "idle";
          unit.worshipTarget = null;
        }
      }
      return; // praying: favour is counted in tickFavor
    }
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
        // Loki builds faster; Oranos' Titan Gate charges faster still.
        const godRate =
          player.majorGod === "loki" ? 1.15 : player.majorGod === "oranos" && building.def.id.endsWith("-titan-gate") ? 1.6 : 1;
        const rate = (player.instant ? 10 : 1) * (player.handicap || 1) * (player.lightning ? 1.6 : 1) * godRate;
        building.progress = Math.min(1, building.progress + (rate * dt) / Math.max(1, building.def.buildTime));
        if (building.progress >= 1) {
          building.progress = 1;
          building.state = "complete";
          this.onBuildingCompleted(building);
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
        else this.autoStartTrade(unit, building);
        // Auto-queue: re-train the same unit while affordable.
        if (building.autoQueue.has(item.unitId)) {
          // train() re-checks cost and population.
          this.train(building, item.unitId);
        }
      }
    }
  }

  /** Advances Titan Gate rituals; a finished charge lets the Titan walk out. */
  private tickTitanRituals(dt: number): void {
    for (const building of this.buildings) {
      if (!building.alive || !building.complete || !building.ritualCharging) continue;
      if (this.tickCount < (building.silencedUntil ?? 0)) continue;
      building.ritualRemaining -= dt;
      if (building.ritualRemaining > 0) continue;
      building.ritualCharging = false;
      building.ritualRemaining = 0;
      building.ritualTotal = 0;
      const unit = this.spawn("titan", building.owner, building.x, building.z + building.def.radius + 3);
      if (building.rally) this.moveOrder([unit], building.rally.x, building.rally.z);
      this.powerEvents.push({ kind: "titan", x: building.x, z: building.z, radius: building.def.radius });
      if (building.autoQueue.has("titan")) this.train(building, "titan");
    }
  }

  /** Animals flee from nearby non-animal units, and graze and wander when left alone. */
  private tickAnimals(dt: number): void {
    for (const unit of this.units) {
      // Herdables fatten on pasture near their owner's Town Center.
      if (unit.alive && unit.owner >= 0 && unit.def.role === "animal") {
        const tc = this.townCenterOf(unit.owner);
        if (tc && Math.hypot(unit.x - tc.x, unit.z - tc.z) <= 12) {
          unit.foodAmount = Math.min(DEER_FOOD, unit.foodAmount + 2 * dt);
        }
      }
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
          : this.grid.nearestFree(unit.x, unit.z, 3, this.gatePredicateFor(unit.owner));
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
