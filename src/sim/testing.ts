/**
 * Helpers for tests: a perfectly flat island with no water, so movement and
 * pathfinding tests can be written against known ground.
 */
import { type Prop, type PropKind, type Terrain } from "./terrain";

/** A flat square island at height 2 with the sea far below, plus its props-free grid. */
export function flatTerrain(cells = 40, cellSize = 2, waterLevel = 0): Terrain {
  const row = cells + 1;
  const heights = new Float32Array(row * row).fill(2);
  const half = (cells * cellSize) / 2;
  return {
    cells,
    cellSize,
    waterLevel,
    heights,
    minHeight: 2,
    maxHeight: 2,
    minX: -half,
    maxX: half,
    minZ: -half,
    maxZ: half,
    theme: "greek",
  };
}

/** A prop for tests, with the default resource amount of its kind. */
export function makeProp(kind: PropKind, x: number, z: number, scale = 1, relicId?: string): Prop {
  const amounts: Record<PropKind, { resource: "food" | "wood" | "gold" | null; amount: number }> = {
    tree: { resource: "wood", amount: 200 },
    pine: { resource: "wood", amount: 200 },
    rock: { resource: null, amount: 0 },
    gold: { resource: "gold", amount: 500 },
    berries: { resource: "food", amount: 150 },
    relic: { resource: null, amount: 1 },
    fish: { resource: "food", amount: 120 },
  };
  const base = amounts[kind];
  return { kind, x, z, rotation: 0, scale, resource: base.resource, amount: base.amount, relicId };
}
