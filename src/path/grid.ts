/**
 * The walkability grid and A* pathfinding over it.
 *
 * The grid has the same resolution as the terrain height map. A cell is blocked
 * when it is water, too steep, or covered by a natural object (trees, rocks,
 * mines and bushes all block movement). The simulation only ever moves units on
 * walkable cells, so units never walk into the sea or through a forest.
 *
 * This module has no rendering code, so it can be tested without a browser.
 */
import { heightAt, slopeAt, type Prop, type Terrain } from "../sim/terrain";

export interface PathPoint {
  x: number;
  z: number;
}

/** An additional per-player cell test (for example, an enemy gate footprint). */
export type CellBlockedPredicate = (cx: number, cz: number) => boolean;

/** How much water depth a unit may wade through. */
const WADE_CLEARANCE = 0.45;
/**
 * A cell's lowest corner must clear this much water. Units walk cell to
 * cell past the corners, so a centre-only check let feet dip to the water
 * surface on sloping shores. 0.15 keeps feet at or above the wave zone
 * without sealing off every narrow shoreline path (and the towns and
 * resources that depend on them) the way a full 0.45 corner rule did.
 */
const CORNER_CLEARANCE = 0.15;
/** Steepest slope a unit may walk on: steep hills yes, sheer cliffs no. */
const MAX_SLOPE = 2.5;
/** Extra room around a prop that counts as blocked, so diagonal gaps between cells cannot be slipped through. */
const PROP_PADDING = 0.35;

/** Collision radius of each prop kind, before its scale. */
const PROP_RADIUS: Record<Prop["kind"], number> = {
  tree: 0.55,
  pine: 0.5,
  rock: 0.95,
  gold: 1.35,
  berries: 0.85,
  relic: 0.7,
  fish: 0.7,
};

/** Cell states: free, blocked by water, blocked by steep ground, or blocked by a natural object. */
const FREE = 0;
const WATER_BLOCKED = 1;
const SLOPE_BLOCKED = 2;
const PROP_BLOCKED = 3;
const BUILDING_BLOCKED = 4;

/** A free component must hold at least this share of all free cells before corridors are carved to the rest. */
const CONNECTED_SHARE = 0.8;
/** Free pockets smaller than this many cells are left sealed (they are nooks, not lost land). */
const MIN_POCKET_CELLS = 15;

export class PathGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly minX: number;
  readonly minZ: number;
  private readonly blocked: Uint8Array;
  /** Sailability: a cell is sailable when it is open water deep enough for a hull. */
  private readonly sailable: Uint8Array;
  /** A walkable cell on the largest connected piece of land, for placing the starting town. */
  mainLand: { cx: number; cz: number } | null = null;

  constructor(terrain: Terrain, props: readonly Prop[]) {
    this.cols = terrain.cells;
    this.rows = terrain.cells;
    this.cellSize = terrain.cellSize;
    this.minX = terrain.minX;
    this.minZ = terrain.minZ;
    this.blocked = new Uint8Array(this.cols * this.rows);
    this.sailable = new Uint8Array(this.cols * this.rows);

    const vertexRow = terrain.cells + 1;
    for (let cz = 0; cz < this.rows; cz++) {
      for (let cx = 0; cx < this.cols; cx++) {
        const x = this.minX + (cx + 0.5) * this.cellSize;
        const z = this.minZ + (cz + 0.5) * this.cellSize;
        // Classify by centre AND lowest corner: a unit may stand anywhere
        // in the cell, and along a sloping shore the edge facing the water
        // dips well below the centre height. Centre-only checks left
        // "walkable" shoreline cells whose edges sat in the wave zone, so
        // marching units visibly waded with feet at the water surface.
        // Bilinear ground inside a cell never drops below its lowest corner.
        const corner = cz * vertexRow + cx;
        const lowest = Math.min(
          terrain.heights[corner]!,
          terrain.heights[corner + 1]!,
          terrain.heights[corner + vertexRow]!,
          terrain.heights[corner + vertexRow + 1]!,
        );
        if (heightAt(terrain, x, z) < terrain.waterLevel + WADE_CLEARANCE || lowest < terrain.waterLevel + CORNER_CLEARANCE)
          this.blocked[cz * this.cols + cx] = WATER_BLOCKED;
        else if (slopeAt(terrain, x, z) > MAX_SLOPE) this.blocked[cz * this.cols + cx] = SLOPE_BLOCKED;
        // Ships sail on water at least ~0.7 deep, away from the very edge of the map.
        if (heightAt(terrain, x, z) < terrain.waterLevel - 0.7 && cx > 1 && cz > 1 && cx < this.cols - 2 && cz < this.rows - 2) {
          this.sailable[cz * this.cols + cx] = 1;
        }
      }
    }

    // Natural objects block the cells they stand on and the neighbouring cells they
    // lean over, so no thin diagonal gap between two trees can be slipped through.
    for (const prop of props) {
      const radius = PROP_RADIUS[prop.kind] * prop.scale + PROP_PADDING + this.cellSize * 0.25;
      const reach = Math.ceil(radius / this.cellSize);
      const ccx = Math.floor((prop.x - this.minX) / this.cellSize);
      const ccz = Math.floor((prop.z - this.minZ) / this.cellSize);
      for (let dz = -reach; dz <= reach; dz++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const cx = ccx + dx;
          const cz = ccz + dz;
          if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) continue;
          const index = cz * this.cols + cx;
          if (this.blocked[index] !== FREE) continue;
          const x = this.minX + (cx + 0.5) * this.cellSize;
          const z = this.minZ + (cz + 0.5) * this.cellSize;
          const distance = Math.hypot(x - prop.x, z - prop.z);
          if (distance < radius) this.blocked[index] = PROP_BLOCKED;
        }
      }
    }

    this.carveCorridors();
  }

  /**
   * Labels every free cell with the id of the component it can be walked to,
   * recording each component's size. Returns how many free cells there are.
   * Uses canStep, so a component is exactly what a unit can walk: two cells
   * that only touch at a corner between two blocked cells are not joined.
   */
  private labelComponents(component: Int32Array, sizes: number[]): number {
    const total = this.cols * this.rows;
    const queue: number[] = [];
    component.fill(-1);
    sizes.length = 0;
    let freeCells = 0;
    for (let i = 0; i < total; i++) {
      if (this.blocked[i] !== FREE || component[i] !== -1) continue;
      const id = sizes.length;
      let size = 0;
      queue.length = 0;
      queue.push(i);
      component[i] = id;
      while (queue.length > 0) {
        const cell = queue.pop()!;
        size++;
        const cx = cell % this.cols;
        const cz = Math.floor(cell / this.cols);
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dz === 0) continue;
            if (!this.canStep(cx, cz, dx, dz)) continue;
            const n = (cz + dz) * this.cols + cx + dx;
            if (component[n] !== -1) continue;
            component[n] = id;
            queue.push(n);
          }
        }
      }
      sizes.push(size);
      freeCells += size;
    }
    return freeCells;
  }

  /** The id of the biggest component, or -1 when nothing is walkable. */
  private largestComponent(sizes: readonly number[]): number {
    let largest = 0;
    for (let i = 1; i < sizes.length; i++) if (sizes[i]! > sizes[largest]!) largest = i;
    return sizes.length === 0 ? -1 : largest;
  }

  /**
   * Dense forest can seal off parts of the island. Where that happens, a narrow
   * path is cleared through the trees (never through water or cliffs) so every
   * sizeable piece of land stays reachable on foot. Connectivity is measured
   * with the same step rule as the pathfinder, so a corridor only counts once a
   * unit can really walk it, and carving stops as soon as the open land is one
   * walkable piece.
   */
  private carveCorridors(): void {
    const total = this.cols * this.rows;
    const component = new Int32Array(total);
    const sizes: number[] = [];
    const queue: number[] = [];

    for (;;) {
      const freeCells = this.labelComponents(component, sizes);
      const largest = this.largestComponent(sizes);
      if (largest === -1 || sizes[largest]! >= CONNECTED_SHARE * freeCells) {
        this.rememberMainLand(component, largest);
        return;
      }

      // Breadth-first search from the largest component through tree-blocked cells
      // only, until it reaches a free cell of another sizeable component.
      const distance = new Int32Array(total).fill(-1);
      const parent = new Int32Array(total).fill(-1);
      queue.length = 0;
      for (let i = 0; i < total; i++) {
        if (this.blocked[i] === FREE && component[i] === largest) {
          distance[i] = 0;
          queue.push(i);
        }
      }
      let target = -1;
      let head = 0;
      while (head < queue.length && target === -1) {
        const cell = queue[head++]!;
        const cx = cell % this.cols;
        const cz = Math.floor(cell / this.cols);
        for (let dz = -1; dz <= 1 && target === -1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dz === 0) continue;
            const nx = cx + dx;
            const nz = cz + dz;
            if (nx < 0 || nz < 0 || nx >= this.cols || nz >= this.rows) continue;
            const n = nz * this.cols + nx;
            if (distance[n] !== -1) continue;
            if (this.blocked[n] === FREE) {
              if (this.canStep(cx, cz, dx, dz) && component[n] !== largest && sizes[component[n]!]! >= MIN_POCKET_CELLS) {
                target = n;
                parent[n] = cell;
                break;
              }
              continue;
            }
            // Only trees give way: the sea and the cliffs stay where they are.
            if (this.blocked[n] !== PROP_BLOCKED) continue;
            distance[n] = distance[cell]! + 1;
            parent[n] = cell;
            queue.push(n);
          }
        }
      }
      if (target === -1) {
        // Nothing more can be connected (the rest is across water or cliffs).
        this.rememberMainLand(component, largest);
        return;
      }
      // Clear the corridor: walk back from the target to the largest component,
      // unblocking every tree-blocked cell on the way.
      let cell: number = parent[target]!;
      while (cell !== -1 && distance[cell]! > 0) {
        if (this.blocked[cell] === PROP_BLOCKED) this.blocked[cell] = FREE;
        cell = parent[cell]!;
      }
    }
  }

  /** Remembers one free cell of the biggest walkable piece, for placing towns. */
  private rememberMainLand(component: Int32Array, largest: number): void {
    if (largest < 0) {
      this.mainLand = null;
      return;
    }
    const total = this.cols * this.rows;
    for (let i = 0; i < total; i++) {
      if (this.blocked[i] === FREE && component[i] === largest) {
        this.mainLand = { cx: i % this.cols, cz: Math.floor(i / this.cols) };
        return;
      }
    }
  }

  private cellIndex(cx: number, cz: number): number {
    return cz * this.cols + cx;
  }

  cellAt(x: number, z: number): { cx: number; cz: number } {
    return {
      cx: Math.floor((x - this.minX) / this.cellSize),
      cz: Math.floor((z - this.minZ) / this.cellSize),
    };
  }

  isBlockedCell(cx: number, cz: number, extraBlocked?: CellBlockedPredicate): boolean {
    if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) return true;
    return this.blocked[this.cellIndex(cx, cz)] !== FREE || (extraBlocked?.(cx, cz) ?? false);
  }

  /** True when a unit may stand at this world position. */
  isBlockedWorld(x: number, z: number, extraBlocked?: CellBlockedPredicate): boolean {
    const { cx, cz } = this.cellAt(x, z);
    return this.isBlockedCell(cx, cz, extraBlocked);
  }

  /** True when this world position is in a water-blocked cell (sea or shore). */
  isWaterBlockedWorld(x: number, z: number): boolean {
    const { cx, cz } = this.cellAt(x, z);
    if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) return true;
    return this.blocked[this.cellIndex(cx, cz)] === WATER_BLOCKED;
  }

  /** True when a ship may sail at this world position. */
  isSailableWorld(x: number, z: number): boolean {
    const { cx, cz } = this.cellAt(x, z);
    if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) return false;
    return this.sailable[cz * this.cols + cx] === 1;
  }

  /** The nearest sailable cell to a world position, or null. */
  nearestSailable(x: number, z: number, maxRadius = 10): { cx: number; cz: number } | null {
    const { cx, cz } = this.cellAt(x, z);
    if (this.isSailableWorld(x, z)) return { cx, cz };
    for (let ring = 1; ring <= maxRadius; ring++) {
      for (let dz = -ring; dz <= ring; dz++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= this.cols || nz >= this.rows) continue;
          if (this.sailable[nz * this.cols + nx] === 1) return { cx: nx, cz: nz };
        }
      }
    }
    return null;
  }

  /**
   * A* over the water for ships. Same algorithm as findPath, but on sailable
   * cells, and smoothing must stay on water.
   */
  findPathWater(fromX: number, fromZ: number, toX: number, toZ: number): PathPoint[] | null {
    const start = this.nearestSailable(fromX, fromZ);
    const goal = this.nearestSailable(toX, toZ);
    if (!start || !goal) return null;

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total).fill(Number.POSITIVE_INFINITY);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const heap = new BinaryHeap();

    const startIndex = this.cellIndex(start.cx, start.cz);
    const goalIndex = this.cellIndex(goal.cx, goal.cz);
    gScore[startIndex] = 0;
    heap.push(startIndex, 0);

    const SQRT2 = Math.SQRT2;
    let found = false;
    while (heap.size > 0) {
      const current = heap.pop()!;
      if (closed[current]) continue;
      closed[current] = 1;
      if (current === goalIndex) {
        found = true;
        break;
      }
      const cx = current % this.cols;
      const cz = Math.floor(current / this.cols);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= this.cols || nz >= this.rows) continue;
          const index = nz * this.cols + nx;
          if (this.sailable[index] !== 1) continue;
          if (dx !== 0 && dz !== 0 && (this.sailable[cz * this.cols + cx + dx] !== 1 || this.sailable[nz * this.cols + cx] !== 1)) {
            continue;
          }
          if (closed[index]) continue;
          const cost = dx !== 0 && dz !== 0 ? SQRT2 : 1;
          const tentative = gScore[current]! + cost;
          if (tentative < gScore[index]!) {
            gScore[index] = tentative;
            cameFrom[index] = current;
            const hx = Math.abs(nx - goal.cx);
            const hz = Math.abs(nz - goal.cz);
            const heuristic = Math.max(hx, hz) + (SQRT2 - 1) * Math.min(hx, hz);
            heap.push(index, tentative + heuristic);
          }
        }
      }
    }
    if (!found) return null;

    const cells: number[] = [];
    let current = goalIndex;
    while (current !== -1) {
      cells.push(current);
      current = cameFrom[current]!;
    }
    cells.reverse();
    const points: PathPoint[] = cells.map((index) => {
      const cx = index % this.cols;
      const cz = Math.floor(index / this.cols);
      return this.cellCentre(cx, cz);
    });
    points[0] = { x: fromX, z: fromZ };
    if (this.isSailableWorld(toX, toZ)) points[points.length - 1] = { x: toX, z: toZ };
    return smoothWaterPath(this, points);
  }

  /** True when a straight line between two points stays on sailable water. */
  hasWaterLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
    const distance = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(distance / (this.cellSize * 0.4)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (!this.isSailableWorld(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  /**
   * Whether a unit may step from one cell to a neighbour: the target must be
   * walkable, and a diagonal step may not squeeze between two blocked cells.
   * Pathfinding and land connectivity both use this, so they agree.
   */
  private canStep(cx: number, cz: number, dx: number, dz: number, extraBlocked?: CellBlockedPredicate): boolean {
    const nx = cx + dx;
    const nz = cz + dz;
    if (nx < 0 || nz < 0 || nx >= this.cols || nz >= this.rows) return false;
    if (this.isBlockedCell(nx, nz, extraBlocked)) return false;
    if (dx !== 0 && dz !== 0 && (this.isBlockedCell(cx, nz, extraBlocked) || this.isBlockedCell(nx, cz, extraBlocked))) {
      return false;
    }
    return true;
  }

  /**
   * Size of the walkable component containing a world position (0 when blocked),
   * counted up to `limit` cells: callers that only need to know whether the
   * ground is a sealed pocket can pass a small limit and stop early.
   */
  componentSizeAt(x: number, z: number, limit = Number.POSITIVE_INFINITY): number {
    const start = this.nearestFree(x, z, 2);
    if (!start) return 0;
    const total = this.cols * this.rows;
    const seen = new Uint8Array(total);
    const queue: number[] = [this.cellIndex(start.cx, start.cz)];
    seen[queue[0]!] = 1;
    let size = 0;
    while (queue.length > 0 && size < limit) {
      const cell = queue.pop()!;
      size++;
      const cx = cell % this.cols;
      const cz = Math.floor(cell / this.cols);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          if (!this.canStep(cx, cz, dx, dz)) continue;
          const index = (cz + dz) * this.cols + cx + dx;
          if (seen[index]) continue;
          seen[index] = 1;
          queue.push(index);
        }
      }
    }
    return size;
  }

  /**
   * A cell of the biggest walkable piece that touches the ring at `radius`
   * around (x, z), on the nearest side. This is the ground a building of that
   * footprint opens onto: only cells beside the ring count, so an island across
   * the water is never mistaken for the building's own doorstep.
   */
  componentTouchingRing(x: number, z: number, radius: number): { cx: number; cz: number } | null {
    const total = this.cols * this.rows;
    const component = new Int32Array(total);
    const sizes: number[] = [];
    this.labelComponents(component, sizes);
    const centre = this.cellAt(x, z);
    const reach = Math.ceil((radius + this.cellSize) / this.cellSize);
    const tolerance = this.cellSize * 0.8;
    const nearest = new Map<number, { cx: number; cz: number; distance: number }>();
    let bestId = -1;
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const cx = centre.cx + dx;
        const cz = centre.cz + dz;
        if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) continue;
        const id = component[this.cellIndex(cx, cz)]!;
        if (id < 0) continue;
        const point = this.cellCentre(cx, cz);
        const distance = Math.hypot(point.x - x, point.z - z);
        if (Math.abs(distance - radius) > tolerance) continue;
        if (bestId < 0 || sizes[id]! > sizes[bestId]!) bestId = id;
        const seen = nearest.get(id);
        if (!seen || distance < seen.distance) nearest.set(id, { cx, cz, distance });
      }
    }
    const best = bestId < 0 ? null : nearest.get(bestId);
    return best ? { cx: best.cx, cz: best.cz } : null;
  }

  /** True when an unbroken walkable path joins two world positions. */
  areConnected(ax: number, az: number, bx: number, bz: number): boolean {
    const from = this.nearestFree(ax, az, 8);
    const to = this.nearestFree(bx, bz, 8);
    if (!from || !to) return false;
    const goal = this.cellIndex(to.cx, to.cz);
    const start = this.cellIndex(from.cx, from.cz);
    if (start === goal) return true;
    const total = this.cols * this.rows;
    const seen = new Uint8Array(total);
    const queue: number[] = [start];
    seen[start] = 1;
    while (queue.length > 0) {
      const cell = queue.pop()!;
      const cx = cell % this.cols;
      const cz = Math.floor(cell / this.cols);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          if (!this.canStep(cx, cz, dx, dz)) continue;
          const n = (cz + dz) * this.cols + cx + dx;
          if (seen[n]) continue;
          if (n === goal) return true;
          seen[n] = 1;
          queue.push(n);
        }
      }
    }
    return false;
  }

  /** Every cell index reachable on foot from a world position (one BFS). */
  reachableCells(x: number, z: number): Set<number> {
    const reached = new Set<number>();
    const start = this.nearestFree(x, z, 8);
    if (!start) return reached;
    const queue: number[] = [this.cellIndex(start.cx, start.cz)];
    reached.add(queue[0]!);
    while (queue.length > 0) {
      const cell = queue.pop()!;
      const cx = cell % this.cols;
      const cz = Math.floor(cell / this.cols);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          if (!this.canStep(cx, cz, dx, dz)) continue;
          const n = (cz + dz) * this.cols + cx + dx;
          if (reached.has(n)) continue;
          reached.add(n);
          queue.push(n);
        }
      }
    }
    return reached;
  }

  /**
   * The walkable cell nearest to (x, z) that is connected to (anchorX, anchorZ),
   * or null when the anchor is blocked. Used to keep starting towns on the main
   * landmass when a settlement spot sits in a forest pocket.
   */
  nearestConnected(x: number, z: number, anchorX: number, anchorZ: number): { cx: number; cz: number } | null {
    const anchor = this.nearestFree(anchorX, anchorZ);
    if (!anchor) return null;
    const total = this.cols * this.rows;
    const seen = new Uint8Array(total);
    const queue: number[] = [this.cellIndex(anchor.cx, anchor.cz)];
    seen[queue[0]!] = 1;
    while (queue.length > 0) {
      const cell = queue.pop()!;
      const cx = cell % this.cols;
      const cz = Math.floor(cell / this.cols);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          if (!this.canStep(cx, cz, dx, dz)) continue;
          const index = (cz + dz) * this.cols + cx + dx;
          if (seen[index]) continue;
          seen[index] = 1;
          queue.push(index);
        }
      }
    }
    const from = this.cellAt(x, z);
    let best: { cx: number; cz: number } | null = null;
    let bestDistance = Infinity;
    for (let index = 0; index < total; index++) {
      if (!seen[index]) continue;
      const cx = index % this.cols;
      const cz = Math.floor(index / this.cols);
      const distance = Math.hypot(cx - from.cx, cz - from.cz);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { cx, cz };
      }
    }
    return best;
  }

  /** The connected pieces of walkable land, each with a cell inside it and its size. */
  landComponents(minSize = 12): { cx: number; cz: number; size: number }[] {
    const total = this.cols * this.rows;
    const component = new Int32Array(total);
    const sizes: number[] = [];
    this.labelComponents(component, sizes);
    const firstCell: number[] = [];
    for (let i = 0; i < total; i++) {
      const id = component[i]!;
      if (id >= 0 && firstCell[id] === undefined) firstCell[id] = i;
    }
    const result: { cx: number; cz: number; size: number }[] = [];
    for (let id = 0; id < sizes.length; id++) {
      if (sizes[id]! < minSize) continue;
      const cell = firstCell[id]!;
      result.push({ cx: cell % this.cols, cz: Math.floor(cell / this.cols), size: sizes[id]! });
    }
    return result;
  }

  /**
   * Finds the nearest walkable cell to a world position, searching outwards.
   * Returns null when nothing walkable is within a few cells.
   */
  nearestFree(x: number, z: number, maxRadius = 8, extraBlocked?: CellBlockedPredicate): { cx: number; cz: number } | null {
    const { cx, cz } = this.cellAt(x, z);
    if (!this.isBlockedCell(cx, cz, extraBlocked)) return { cx, cz };
    for (let ring = 1; ring <= maxRadius; ring++) {
      for (let dz = -ring; dz <= ring; dz++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (!this.isBlockedCell(nx, nz, extraBlocked)) return { cx: nx, cz: nz };
        }
      }
    }
    return null;
  }

  /** Clears prop- or building-blocked cells in a circle (a chopped tree, a razed building). */
  unblockCircle(x: number, z: number, radius: number): void {
    const reach = Math.ceil(radius / this.cellSize);
    const ccx = Math.floor((x - this.minX) / this.cellSize);
    const ccz = Math.floor((z - this.minZ) / this.cellSize);
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const cx = ccx + dx;
        const cz = ccz + dz;
        if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) continue;
        const px = this.minX + (cx + 0.5) * this.cellSize;
        const pz = this.minZ + (cz + 0.5) * this.cellSize;
        if (Math.hypot(px - x, pz - z) < radius) {
          const index = cz * this.cols + cx;
          if (this.blocked[index] === PROP_BLOCKED || this.blocked[index] === BUILDING_BLOCKED) {
            this.blocked[index] = FREE;
          }
        }
      }
    }
  }

  /** Blocks the cells under a building's footprint, so units walk around it. */
  blockCircle(x: number, z: number, radius: number): void {
    const reach = Math.ceil(radius / this.cellSize);
    const ccx = Math.floor((x - this.minX) / this.cellSize);
    const ccz = Math.floor((z - this.minZ) / this.cellSize);
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const cx = ccx + dx;
        const cz = ccz + dz;
        if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) continue;
        const px = this.minX + (cx + 0.5) * this.cellSize;
        const pz = this.minZ + (cz + 0.5) * this.cellSize;
        if (Math.hypot(px - x, pz - z) < radius) {
          const index = cz * this.cols + cx;
          if (this.blocked[index] === FREE) this.blocked[index] = BUILDING_BLOCKED;
        }
      }
    }
  }

  /** World position of the centre of a cell. */
  cellCentre(cx: number, cz: number): PathPoint {
    return {
      x: this.minX + (cx + 0.5) * this.cellSize,
      z: this.minZ + (cz + 0.5) * this.cellSize,
    };
  }

  /**
   * A* from one world position to another. Returns the waypoints in world
   * coordinates (start and target included), already smoothed with
   * line-of-sight, or null when no path exists.
   */
  findPath(fromX: number, fromZ: number, toX: number, toZ: number, extraBlocked?: CellBlockedPredicate): PathPoint[] | null {
    const start = this.nearestFree(fromX, fromZ, 8, extraBlocked);
    const goal = this.nearestFree(toX, toZ, 8, extraBlocked);
    if (!start || !goal) return null;

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total).fill(Number.POSITIVE_INFINITY);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const heap = new BinaryHeap();

    const startIndex = this.cellIndex(start.cx, start.cz);
    const goalIndex = this.cellIndex(goal.cx, goal.cz);
    gScore[startIndex] = 0;
    heap.push(startIndex, 0);

    const SQRT2 = Math.SQRT2;
    let found = false;
    while (heap.size > 0) {
      const current = heap.pop()!;
      if (closed[current]) continue;
      closed[current] = 1;
      if (current === goalIndex) {
        found = true;
        break;
      }
      const cx = current % this.cols;
      const cz = Math.floor(current / this.cols);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          if (!this.canStep(cx, cz, dx, dz, extraBlocked)) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          const index = this.cellIndex(nx, nz);
          if (closed[index]) continue;
          const cost = dx !== 0 && dz !== 0 ? SQRT2 : 1;
          const tentative = gScore[current]! + cost;
          if (tentative < gScore[index]!) {
            gScore[index] = tentative;
            cameFrom[index] = current;
            const hx = Math.abs(nx - goal.cx);
            const hz = Math.abs(nz - goal.cz);
            const heuristic = Math.max(hx, hz) + (SQRT2 - 1) * Math.min(hx, hz);
            heap.push(index, tentative + heuristic);
          }
        }
      }
    }

    if (!found) return null;

    // Walk the chain back, then reverse it.
    const cells: number[] = [];
    let current = goalIndex;
    while (current !== -1) {
      cells.push(current);
      current = cameFrom[current]!;
    }
    cells.reverse();

    const points: PathPoint[] = cells.map((index) => {
      const cx = index % this.cols;
      const cz = Math.floor(index / this.cols);
      return this.cellCentre(cx, cz);
    });
    points[0] = { x: fromX, z: fromZ };
    // End at the exact clicked point only when it is walkable; otherwise the
    // snapped cell centre is the last waypoint and the unit stops just outside.
    if (!this.isBlockedWorld(toX, toZ, extraBlocked)) {
      points[points.length - 1] = { x: toX, z: toZ };
    }

    return smoothPath(this, points, extraBlocked);
  }

  /**
   * True when a straight line between two points stays on walkable cells.
   * Samples along the line, so it is safe after smoothing.
   */
  hasLineOfSight(ax: number, az: number, bx: number, bz: number, extraBlocked?: CellBlockedPredicate): boolean {
    const distance = Math.hypot(bx - ax, bz - az);
    // Sample densely enough that a straight shortcut cannot clip the corner
    // of a blocked (e.g. water) cell between two samples.
    const steps = Math.max(1, Math.ceil(distance / (this.cellSize * 0.22)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (this.isBlockedWorld(ax + (bx - ax) * t, az + (bz - az) * t, extraBlocked)) return false;
    }
    return true;
  }
}

/** Removes waypoints that can be skipped by a straight sailable line. */
function smoothWaterPath(grid: PathGrid, points: PathPoint[]): PathPoint[] {
  if (points.length <= 2) return points;
  const result: PathPoint[] = [points[0]!];
  let anchor = 0;
  let i = 2;
  while (i < points.length) {
    const a = points[anchor]!;
    const b = points[i]!;
    if (grid.hasWaterLineOfSight(a.x, a.z, b.x, b.z)) {
      i++;
    } else {
      const previous = points[i - 1]!;
      result.push(previous);
      anchor = i - 1;
      i++;
    }
  }
  result.push(points[points.length - 1]!);
  return result;
}

/** Removes waypoints that can be skipped by a straight walkable line. */
function smoothPath(grid: PathGrid, points: PathPoint[], extraBlocked?: CellBlockedPredicate): PathPoint[] {
  if (points.length <= 2) return points;
  const result: PathPoint[] = [points[0]!];
  let anchor = 0;
  let i = 2;
  while (i < points.length) {
    const a = points[anchor]!;
    const b = points[i]!;
    if (grid.hasLineOfSight(a.x, a.z, b.x, b.z, extraBlocked)) {
      i++;
    } else {
      const previous = points[i - 1]!;
      result.push(previous);
      anchor = i - 1;
      i++;
    }
  }
  result.push(points[points.length - 1]!);
  return result;
}

/** A small binary heap of cell indices ordered by priority. */
class BinaryHeap {
  private readonly keys: number[] = [];
  private readonly values: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, value: number): void {
    this.keys.push(key);
    this.values.push(value);
    let i = this.keys.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.values[parent]! <= this.values[i]!) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number | undefined {
    if (this.keys.length === 0) return undefined;
    const top = this.keys[0]!;
    const lastKey = this.keys.pop()!;
    const lastValue = this.values.pop()!;
    if (this.keys.length > 0) {
      this.keys[0] = lastKey;
      this.values[0] = lastValue;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < this.values.length && this.values[left]! < this.values[smallest]!) smallest = left;
        if (right < this.values.length && this.values[right]! < this.values[smallest]!) smallest = right;
        if (smallest === i) break;
        this.swap(i, smallest);
        i = smallest;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    const key = this.keys[a]!;
    this.keys[a] = this.keys[b]!;
    this.keys[b] = key;
    const value = this.values[a]!;
    this.values[a] = this.values[b]!;
    this.values[b] = value;
  }
}
