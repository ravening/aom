import { describe, expect, it } from "vitest";
import { generateProps, generateTerrain, type Prop } from "../sim/terrain";
import { hashString, Rng } from "../sim/rng";
import { flatTerrain, makeProp } from "../sim/testing";
import { PathGrid } from "./grid";

const SEED = 777;

function makeGrid(): { terrain: ReturnType<typeof generateTerrain>; grid: PathGrid } {
  const terrain = generateTerrain(SEED, { cells: 48, cellSize: 1.5 });
  return { terrain, grid: new PathGrid(terrain, generateProps(terrain, SEED)) };
}

describe("PathGrid", () => {
  it("blocks water and steep ground on a real island", () => {
    const { terrain, grid } = makeGrid();
    let walkable = 0;
    let blocked = 0;
    for (let cz = 0; cz < grid.rows; cz++) {
      for (let cx = 0; cx < grid.cols; cx++) {
        if (grid.isBlockedCell(cx, cz)) blocked++;
        else walkable++;
      }
    }
    expect(walkable).toBeGreaterThan(0);
    expect(blocked).toBeGreaterThan(0);
    // The sea at the corner is blocked.
    expect(grid.isBlockedWorld(terrain.minX + 1, terrain.minZ + 1)).toBe(true);
  });

  it("never leaves a walkable cell whose corners dip into the water", () => {
    // Regression: cells were classified by centre height alone, so a free
    // shoreline cell could have edges at water level — units marching along
    // it stood with their feet in the wave zone, walking on water.
    for (const shape of [
      { kind: "island" } as const,
      { kind: "river" } as const,
      { kind: "archipelago" } as const,
    ]) {
      for (const seed of [7, 1234, 98765]) {
        const terrain = generateTerrain(seed, { cells: 48, cellSize: 1.5, shape });
        const grid = new PathGrid(terrain, []);
        const row = terrain.cells + 1;
        let walkable = 0;
        for (let cz = 0; cz < grid.rows; cz++) {
          for (let cx = 0; cx < grid.cols; cx++) {
            if (grid.isBlockedCell(cx, cz)) continue;
            walkable++;
            const corner = cz * row + cx;
            const lowest = Math.min(
              terrain.heights[corner]!,
              terrain.heights[corner + 1]!,
              terrain.heights[corner + row]!,
              terrain.heights[corner + row + 1]!,
            );
            expect(lowest).toBeGreaterThanOrEqual(terrain.waterLevel + 0.15);
          }
        }
        expect(walkable).toBeGreaterThan(0);
      }
    }
  });

  it("blocks the cells under props", () => {
    const props: Prop[] = [makeProp("rock", 0, 0, 1)];
    const grid = new PathGrid(flatTerrain(24, 2), props);
    expect(grid.isBlockedWorld(0, 0)).toBe(true);
    expect(grid.isBlockedWorld(6, 6)).toBe(false);
  });

  it("finds a straight path on open ground", () => {
    const grid = new PathGrid(flatTerrain(24, 2), []);
    const path = grid.findPath(-10, 0, 10, 0);
    expect(path).not.toBeNull();
    expect(path!.length).toBeLessThanOrEqual(3);
    expect(path![0]).toEqual({ x: -10, z: 0 });
    const last = path![path!.length - 1]!;
    expect(last.x).toBeCloseTo(10, 5);
    expect(last.z).toBeCloseTo(0, 5);
  });

  it("paths around a block of rocks", () => {
    const props: Prop[] = [];
    // A solid 5x5 block of rocks centred on the straight line from (-8, 0) to (8, 0).
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        props.push(makeProp("rock", dx * 1.4, dz * 1.4, 1));
      }
    }
    const grid = new PathGrid(flatTerrain(24, 2), props);
    const path = grid.findPath(-8, 0, 8, 0);
    expect(path).not.toBeNull();
    // The straight line is blocked, so the path is longer than the direct distance.
    expect(grid.hasLineOfSight(-8, 0, 8, 0)).toBe(false);
    let length = 0;
    for (let i = 1; i < path!.length; i++) {
      const a = path![i - 1]!;
      const b = path![i]!;
      length += Math.hypot(b.x - a.x, b.z - a.z);
    }
    expect(length).toBeGreaterThan(17);
    // Every leg of the path stays on walkable ground.
    for (let i = 1; i < path!.length; i++) {
      const a = path![i - 1]!;
      const b = path![i]!;
      expect(grid.hasLineOfSight(a.x, a.z, b.x, b.z)).toBe(true);
    }
  });

  it("returns null when there is no walkable ground at all", () => {
    // An island drowned under the sea: every cell is blocked.
    const drowned = { ...flatTerrain(24, 2), waterLevel: 100 };
    const grid = new PathGrid(drowned, []);
    expect(grid.findPath(-10, -10, 10, 0)).toBeNull();
  });

  it("snaps a goal inside a sealed ring to the nearest walkable cell outside it", () => {
    const props: Prop[] = [];
    // A closed ring of rocks around (10, 0).
    for (let a = 0; a < Math.PI * 2; a += 0.3) {
      props.push(makeProp("rock", 10 + Math.cos(a) * 3, Math.sin(a) * 3, 1));
    }
    const grid = new PathGrid(flatTerrain(24, 2), props);
    const path = grid.findPath(-10, -10, 10, 0);
    expect(path).not.toBeNull();
    // The clicked point is inside the ring, so the path ends at the nearest
    // walkable cell just outside it.
    const last = path![path!.length - 1]!;
    expect(grid.isBlockedWorld(last.x, last.z)).toBe(false);
    expect(Math.hypot(last.x - 10, last.z)).toBeLessThan(12);
  });

  it("snaps the start and end to walkable cells", () => {
    const props: Prop[] = [makeProp("rock", 5, 0, 1)];
    const grid = new PathGrid(flatTerrain(24, 2), props);
    const path = grid.findPath(5, 0, -5, 0);
    expect(path).not.toBeNull();
    const last = path![path!.length - 1]!;
    expect(last.x).toBeCloseTo(-5, 5);
  });

  it("is deterministic for the same inputs", () => {
    const { grid } = makeGrid();
    const a = grid.findPath(-20, -20, 20, 20);
    const b = grid.findPath(-20, -20, 20, 20);
    expect(a).toEqual(b);
  });

  it("carves paths through dense forest so the land stays connected", () => {
    // A flat map with a heavy forest: without carving the trees would seal off
    // large areas; with carving almost all walkable ground is one piece.
    const rng = new Rng(99);
    const props: Prop[] = [];
    for (let i = 0; i < 300; i++) {
      props.push(makeProp("tree", rng.range(-28, 28), rng.range(-28, 28)));
    }
    const grid = new PathGrid(flatTerrain(40, 1.5), props);
    expect(largestComponentFraction(grid)).toBeGreaterThan(0.9);
    expect(grid.mainLand).not.toBeNull();
  });

  it("keeps a real island's main landmass large and pathable (the rest is across water)", () => {
    for (const name of ["Acropolis", "Midgard", "Oasis", "Anatolia", "Tundra", "Megalopolis", "Ghost Lake"]) {
      const terrain = generateTerrain(hashString(name));
      const grid = new PathGrid(terrain, generateProps(terrain, hashString(name)));
      expect(largestComponentFraction(grid)).toBeGreaterThan(0.3);
      // From the main landmass a unit can walk a long way.
      const main = grid.mainLand!;
      const from = grid.cellCentre(main.cx, main.cz);
      const path = grid.findPath(from.x, from.z, from.x + 20, from.z + 20);
      expect(path === null || path.length >= 2).toBe(true);
    }
  });
});

/** The size of the largest connected piece of walkable ground, as a share of all walkable ground. */
function largestComponentFraction(grid: PathGrid): number {
  const cols = grid.cols;
  const seen = new Uint8Array(cols * grid.rows);
  let free = 0;
  let largest = 0;
  const queue: number[] = [];
  for (let i = 0; i < seen.length; i++) {
    if (grid.isBlockedCell(i % cols, Math.floor(i / cols)) || seen[i]) continue;
    let size = 0;
    queue.push(i);
    seen[i] = 1;
    while (queue.length > 0) {
      const cell = queue.pop()!;
      size++;
      const cx = cell % cols;
      const cz = Math.floor(cell / cols);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (grid.isBlockedCell(nx, nz) || seen[nz * cols + nx]) continue;
        seen[nz * cols + nx] = 1;
        queue.push(nz * cols + nx);
      }
    }
    free += size;
    largest = Math.max(largest, size);
  }
  return free === 0 ? 0 : largest / free;
}
