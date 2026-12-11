/**
 * Buildings: placement rules and the building entity itself.
 * Pure simulation, no rendering.
 */
import { buildingDef, type BuildingDef, type ResourceAmount } from "../data/buildings";
import type { Attack } from "../data/units";
import { heightAt, slopeAt, type Terrain } from "./terrain";
import type { PathGrid } from "../path/grid";

export type BuildingState = "constructing" | "complete";

/** A technology being researched at a building. */
export interface ResearchQueueItem {
  techId: string;
  /** Seconds left until it is finished. */
  remaining: number;
  /** Seconds it takes in total, so the UI can show the progress. */
  total: number;
}

export interface TrainQueueItem {
  unitId: string;
  /** Seconds left until the unit appears. */
  remaining: number;
  /** Seconds the unit takes in total, so the UI can show the progress. */
  total: number;
}

export class Building {
  readonly def: BuildingDef;
  readonly owner: number;
  readonly x: number;
  readonly z: number;
  hp: number;
  state: BuildingState = "constructing";
  /** 0 to 1 while constructing. */
  progress = 0;
  /** False once the building is destroyed. */
  alive = true;
  /** Cooldown for the building's own ranged attack (towers). */
  attackCooldown = 0;
  /** Tick until which Pestilence silences this building. */
  silencedUntil = -1;
  readonly trainQueue: TrainQueueItem[] = [];
  /** The technology on the research bar, if any. */
  readonly researchQueue: ResearchQueueItem[] = [];
  /** Where trained units walk to after they appear. */
  rally: { x: number; z: number } | null = null;
  /** Unit ids that re-train automatically when the queue empties. */
  readonly autoQueue = new Set<string>();
  /** Units currently garrisoned inside (their ids). */
  readonly garrisoned: number[] = [];
  /** Seconds left on the Wonder victory countdown, or null when not running. */
  wonderRemaining: number | null = null;
  /** Titan Gate ritual: while charging, a Titan is rising through the gate. */
  ritualCharging = false;
  ritualRemaining = 0;
  ritualTotal = 0;
  /** Set by the Citadel god power: this building gains a ranged attack. */
  bonusAttack: Attack | null = null;

  /** Assigned by the world that places the building, so ids are unique per world. */
  id = 0;

  constructor(defId: string, owner: number, x: number, z: number) {
    this.def = buildingDef(defId);
    this.owner = owner;
    this.x = x;
    this.z = z;
    this.hp = this.def.hitPoints;
  }

  get complete(): boolean {
    return this.state === "complete";
  }

  /** 0 to 1 while the Titan Gate ritual charges. */
  get ritualProgress(): number {
    if (!this.ritualCharging || this.ritualTotal <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - this.ritualRemaining / this.ritualTotal));
  }

  get cost(): ResourceAmount {
    return this.def.cost;
  }
}

/** Samples around a circle to test a building footprint. */
const FOOTPRINT_SAMPLES = 12;

export interface PlacementResult {
  ok: boolean;
  reason: string;
}

/**
 * Checks whether a building of this size may be placed with its centre at (x, z):
 * on dry, gentle, unobstructed ground, not overlapping another building or a prop.
 */
export function checkPlacement(
  terrain: Terrain,
  grid: PathGrid,
  buildings: readonly Building[],
  def: BuildingDef,
  x: number,
  z: number,
): PlacementResult {
  if (x < terrain.minX + def.radius || x > terrain.maxX - def.radius || z < terrain.minZ + def.radius || z > terrain.maxZ - def.radius) {
    return { ok: false, reason: "Too close to the edge of the map" };
  }
  const points: Array<[number, number]> = [[x, z]];
  for (let i = 0; i < FOOTPRINT_SAMPLES; i++) {
    const angle = (i / FOOTPRINT_SAMPLES) * Math.PI * 2;
    points.push([x + Math.cos(angle) * def.radius, z + Math.sin(angle) * def.radius]);
  }
  let inWater = 0;
  let onLand = 0;
  for (const [px, pz] of points) {
    const h = heightAt(terrain, px, pz);
    if (h < terrain.waterLevel + 0.5) {
      inWater++;
      if (!def.needsShore) return { ok: false, reason: "Too close to the water" };
      continue;
    }
    onLand++;
    if (slopeAt(terrain, px, pz) > 1.8) return { ok: false, reason: "Too steep" };
    if (grid.isBlockedWorld(px, pz)) return { ok: false, reason: "Blocked by trees or rocks" };
  }
  // A dock must straddle the shore: some of its footprint in the water, some on land.
  if (def.needsShore && (inWater === 0 || onLand === 0)) {
    return { ok: false, reason: "Docks must be built on the shoreline" };
  }
  for (const building of buildings) {
    if (building.def === def && building.x === x && building.z === z) continue;
    const distance = Math.hypot(building.x - x, building.z - z);
    if (distance < building.def.radius + def.radius) return { ok: false, reason: "Too close to another building" };
  }
  return { ok: true, reason: "" };
}
