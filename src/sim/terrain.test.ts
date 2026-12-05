import { describe, expect, it } from "vitest";
import {
  forestMask,
  generateProps,
  generateTerrain,
  heightAt,
  isLand,
  slopeAt,
  terrainIndex,
  type Terrain,
} from "./terrain";

const SEED = 2024;

function makeTerrain(): Terrain {
  return generateTerrain(SEED);
}

describe("generateTerrain", () => {
  it("creates the requested number of heights", () => {
    const terrain = generateTerrain(SEED, { cells: 40 });
    expect(terrain.heights.length).toBe(41 * 41);
    expect(terrain.maxX - terrain.minX).toBeCloseTo(40 * terrain.cellSize);
  });

  it("gives the same island for the same seed and a different one for another seed", () => {
    const a = generateTerrain(SEED);
    const b = generateTerrain(SEED);
    const c = generateTerrain(SEED + 1);
    expect(Array.from(a.heights)).toEqual(Array.from(b.heights));
    let differing = 0;
    for (let i = 0; i < a.heights.length; i++) {
      if (Math.abs(a.heights[i]! - c.heights[i]!) > 0.01) differing++;
    }
    expect(differing).toBeGreaterThan(a.heights.length * 0.5);
  });

  it("is land in the middle and sea around the edge", () => {
    const terrain = makeTerrain();
    expect(heightAt(terrain, 0, 0)).toBeGreaterThan(terrain.waterLevel + 1);
    const corners = [
      [terrain.minX, terrain.minZ],
      [terrain.maxX, terrain.minZ],
      [terrain.minX, terrain.maxZ],
      [terrain.maxX, terrain.maxZ],
    ];
    for (const [x, z] of corners) {
      expect(heightAt(terrain, x!, z!)).toBeLessThan(terrain.waterLevel - 1);
    }
    for (let i = 0; i <= 100; i++) {
      const t = i / 100;
      expect(heightAt(terrain, terrain.minX, terrain.minZ + t * (terrain.maxZ - terrain.minZ))).toBeLessThan(
        terrain.waterLevel,
      );
      expect(heightAt(terrain, terrain.maxX, terrain.minZ + t * (terrain.maxZ - terrain.minZ))).toBeLessThan(
        terrain.waterLevel,
      );
    }
  });

  it("has beaches, hills and no impossible heights", () => {
    const terrain = makeTerrain();
    let land = 0;
    let beach = 0;
    let hills = 0;
    let cliffs = 0;
    for (let i = 0; i < terrain.heights.length; i++) {
      const h = terrain.heights[i]!;
      expect(Number.isFinite(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(terrain.minHeight);
      if (h > terrain.waterLevel) land++;
      if (h > terrain.waterLevel && h < terrain.waterLevel + 1) beach++;
      if (h > terrain.waterLevel + 4) hills++;
    }
    for (let iz = 1; iz < terrain.cells; iz++) {
      for (let ix = 1; ix < terrain.cells; ix++) {
        const i = terrainIndex(terrain, ix, iz);
        const right = terrainIndex(terrain, ix + 1, iz);
        const down = terrainIndex(terrain, ix, iz + 1);
        if (
          Math.abs(terrain.heights[i]! - terrain.heights[right]!) > 2.2 ||
          Math.abs(terrain.heights[i]! - terrain.heights[down]!) > 2.2
        ) {
          cliffs++;
        }
      }
    }
    const total = terrain.heights.length;
    expect(land / total).toBeGreaterThan(0.3);
    expect(land / total).toBeLessThan(0.8);
    expect(beach / land).toBeGreaterThan(0.05);
    expect(hills / land).toBeGreaterThan(0.02);
    expect(cliffs).toBeGreaterThan(0);
  });

  it("gives the grid height at grid points", () => {
    const terrain = makeTerrain();
    for (const [ix, iz] of [
      [0, 0],
      [10, 40],
      [96, 96],
      [33, 77],
    ]) {
      const x = terrain.minX + ix! * terrain.cellSize;
      const z = terrain.minZ + iz! * terrain.cellSize;
      expect(heightAt(terrain, x, z)).toBeCloseTo(terrain.heights[terrainIndex(terrain, ix!, iz!)]!, 5);
    }
  });

  it("reports steep ground as steep and flat ground as flat", () => {
    const terrain = makeTerrain();
    const waterSlope = slopeAt(terrain, terrain.minX + 1, terrain.minZ + 1);
    expect(waterSlope).toBeLessThan(0.5);
    let steepest = 0;
    let steepestAt: [number, number] = [0, 0];
    for (let iz = 2; iz < terrain.cells - 1; iz += 2) {
      for (let ix = 2; ix < terrain.cells - 1; ix += 2) {
        const x = terrain.minX + ix * terrain.cellSize;
        const z = terrain.minZ + iz * terrain.cellSize;
        const slope = slopeAt(terrain, x, z);
        if (slope > steepest) {
          steepest = slope;
          steepestAt = [x, z];
        }
      }
    }
    expect(steepest).toBeGreaterThan(2);
    expect(isLand(terrain, steepestAt[0]!, steepestAt[1]!)).toBe(true);
  });
});

describe("generateProps", () => {
  it("is the same for the same seed", () => {
    const terrain = makeTerrain();
    expect(generateProps(terrain, SEED)).toEqual(generateProps(terrain, SEED));
  });

  it("places a useful number of objects, all on dry and walkable ground", () => {
    const terrain = makeTerrain();
    const props = generateProps(terrain, SEED);
    expect(props.length).toBeGreaterThan(300);
    expect(props.length).toBeLessThan(terrain.cells * terrain.cells * 0.2 + 1);
    for (const prop of props) {
      expect(isLand(terrain, prop.x, prop.z, 0.7)).toBe(true);
      expect(slopeAt(terrain, prop.x, prop.z)).toBeLessThanOrEqual(1.5);
    }
  });

  it("uses at most one object per terrain cell", () => {
    const terrain = makeTerrain();
    const props = generateProps(terrain, SEED);
    const seen = new Set<number>();
    for (const prop of props) {
      const gx = Math.round((prop.x - terrain.minX) / terrain.cellSize);
      const gz = Math.round((prop.z - terrain.minZ) / terrain.cellSize);
      const key = gz * (terrain.cells + 1) + gx;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it("includes every kind of object, with forests holding most of the trees", () => {
    const terrain = makeTerrain();
    const props = generateProps(terrain, SEED);
    const kinds = new Map<string, { total: number; inForest: number }>();
    for (const prop of props) {
      const entry = kinds.get(prop.kind) ?? { total: 0, inForest: 0 };
      entry.total++;
      if (forestMask(prop.x, prop.z, SEED) > 0.5) entry.inForest++;
      kinds.set(prop.kind, entry);
    }
    for (const kind of ["tree", "pine", "rock", "gold", "berries"] as const) {
      expect(kinds.get(kind)?.total ?? 0).toBeGreaterThan(0);
    }
    const trees = kinds.get("tree")!.total + kinds.get("pine")!.total;
    const treesInForest = kinds.get("tree")!.inForest + kinds.get("pine")!.inForest;
    expect(treesInForest / trees).toBeGreaterThan(0.7);
    expect(trees / props.length).toBeGreaterThan(0.6);
  });

  it("changes with the seed", () => {
    const terrain = makeTerrain();
    const a = generateProps(terrain, SEED);
    const b = generateProps(terrain, SEED + 5);
    expect(a).not.toEqual(b);
  });
});
