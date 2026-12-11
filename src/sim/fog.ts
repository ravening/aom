/**
 * Fog of war for the human player: a per-cell explored/visible grid over the
 * terrain cells. Visible cells are stamped from the sight radii of the
 * viewer's living units and finished buildings every half second; explored
 * cells are remembered for the rest of the match. The renderer shades
 * unexplored ground darkest, explored-but-unseen ground mid-grey, and hides
 * enemy units/buildings that stand outside the visible area.
 */
import type { Terrain } from "./terrain";
import type { World } from "./world";

export class FogOfWar {
  readonly cols: number;
  readonly rows: number;
  private readonly cellSize: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly exploredGrid: Uint8Array;
  private readonly visibleGrid: Uint8Array;
  /** Bumped whenever the grids change, so renderers can skip redundant uploads. */
  version = 0;

  constructor(terrain: Terrain) {
    this.cols = terrain.cells;
    this.rows = terrain.cells;
    this.cellSize = terrain.cellSize;
    this.minX = terrain.minX;
    this.minZ = terrain.minZ;
    this.exploredGrid = new Uint8Array(this.cols * this.rows);
    this.visibleGrid = new Uint8Array(this.cols * this.rows);
  }

  /** Cell index at a cell coordinate, or -1 outside the map. */
  private index(cx: number, cz: number): number {
    if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) return -1;
    return cz * this.cols + cx;
  }

  cellAt(x: number, z: number): { cx: number; cz: number } {
    return {
      cx: Math.floor((x - this.minX) / this.cellSize),
      cz: Math.floor((z - this.minZ) / this.cellSize),
    };
  }

  isVisibleWorld(x: number, z: number): boolean {
    const { cx, cz } = this.cellAt(x, z);
    const i = this.index(cx, cz);
    return i >= 0 && this.visibleGrid[i] === 1;
  }

  isExploredWorld(x: number, z: number): boolean {
    const { cx, cz } = this.cellAt(x, z);
    const i = this.index(cx, cz);
    return i >= 0 && this.exploredGrid[i] === 1;
  }

  /** Fog state at a cell: 0 unexplored, 1 explored, 2 visible. */
  stateAt(cx: number, cz: number): number {
    const i = this.index(cx, cz);
    if (i < 0) return 0;
    if (this.visibleGrid[i] === 1) return 2;
    return this.exploredGrid[i] === 1 ? 1 : 0;
  }

  /** Indices of explored cells, for saving. */
  exploredIndices(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.exploredGrid.length; i++) if (this.exploredGrid[i] === 1) out.push(i);
    return out;
  }

  /** Restores explored cells from a save. */
  restoreExplored(indices: readonly number[]): void {
    for (const i of indices) {
      if (i >= 0 && i < this.exploredGrid.length) this.exploredGrid[i] = 1;
    }
    this.version++;
  }

  /** Marks every cell explored and visible (reveal-map cheats/settings). */
  revealAll(): void {
    this.exploredGrid.fill(1);
    this.visibleGrid.fill(1);
    this.version++;
  }

  private stamp(x: number, z: number, sight: number): void {
    const reach = Math.ceil(sight / this.cellSize);
    const centre = this.cellAt(x, z);
    for (let cz = centre.cz - reach; cz <= centre.cz + reach; cz++) {
      for (let cx = centre.cx - reach; cx <= centre.cx + reach; cx++) {
        const i = this.index(cx, cz);
        if (i < 0) continue;
        const wx = this.minX + (cx + 0.5) * this.cellSize;
        const wz = this.minZ + (cz + 0.5) * this.cellSize;
        if (Math.hypot(wx - x, wz - z) <= sight) {
          this.visibleGrid[i] = 1;
          this.exploredGrid[i] = 1;
        }
      }
    }
  }

  /** Recomputes the visible grid for one viewer from the live world. */
  recompute(world: World, viewer: number): void {
    const player = world.players[viewer];
    if (!player) return;
    if (player.explored) {
      this.revealAll();
      return;
    }
    this.visibleGrid.fill(0);
    for (const unit of world.units) {
      if (!unit.alive || unit.owner !== viewer || unit.garrisonedIn !== null) continue;
      this.stamp(unit.x, unit.z, Math.max(2, unit.def.sight));
    }
    for (const building of world.buildings) {
      if (!building.alive || !building.complete || building.owner !== viewer) continue;
      const sight = Math.max(building.def.attack?.range ?? 0, building.def.radius * 2.2, 6);
      this.stamp(building.x, building.z, sight);
    }
    this.version++;
  }
}
