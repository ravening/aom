/**
 * Terrain generation: a height map of an island with hills, cliffs and beaches,
 * plus the natural objects placed on it (trees, rocks, gold mines, berry bushes).
 * This module has no rendering code, so it can be tested without a browser.
 */
import { fbm, remapClamped, ridgedNoise } from "./noise";
import { Rng } from "./rng";
import { relicDefAt } from "../data/relics";

export interface TerrainOptions {
  /** Number of cells along each side. */
  cells?: number;
  /** Width of one cell in world units. */
  cellSize?: number;
  /** Height of the sea surface. */
  waterLevel?: number;
  /** The overall shape of the land. Defaults to a single island. */
  shape?: MapShape;
  /** Ground colour theme: greek grass, egyptian sand, norse snow, atlantean marble. */
  theme?: string;
}

/** The big shapes a map generator can ask for. */
export type MapShape =
  | { kind: "island"; irregularity?: number }
  | { kind: "continent" }
  | { kind: "river"; meander?: number; width?: number; shallows?: number }
  | { kind: "lakes"; count?: number }
  | { kind: "archipelago"; blobs?: number; spread?: number }
  | { kind: "islands"; blobs?: number }
  | { kind: "plateau" };

export interface Terrain {
  readonly cells: number;
  readonly cellSize: number;
  readonly waterLevel: number;
  /** (cells + 1) x (cells + 1) heights, row by row: index = iz * (cells + 1) + ix. */
  readonly heights: Float32Array;
  /** Lowest and highest ground height. Mutable: flattening a building pad can move them. */
  minHeight: number;
  maxHeight: number;
  /** World-space bounds: x and z run from min to max. */
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Ground colour theme. */
  readonly theme: string;
}

export type PropKind = "tree" | "pine" | "rock" | "gold" | "berries" | "relic" | "fish";

export interface Prop {
  readonly kind: PropKind;
  readonly x: number;
  readonly z: number;
  /** Rotation around the vertical axis, in radians. */
  readonly rotation: number;
  /** Size multiplier, 1 is normal size. */
  readonly scale: number;
  /** What gathering from this object yields, and how much is left. Rocks have none. */
  readonly resource: "food" | "wood" | "gold" | null;
  amount: number;
  /** For relic props: which relic this shrine holds. Mutable: a dropped relic moves. */
  relicId?: string;
}

/** How much of its resource each prop kind starts with. */
const PROP_AMOUNT: Record<PropKind, { resource: "food" | "wood" | "gold" | null; amount: number }> = {
  tree: { resource: "wood", amount: 200 },
  pine: { resource: "wood", amount: 200 },
  rock: { resource: null, amount: 0 },
  gold: { resource: "gold", amount: 500 },
  berries: { resource: "food", amount: 150 },
  relic: { resource: null, amount: 1 },
  fish: { resource: "food", amount: 120 },
};

/** The sea floor sits well below the surface, so shores have a visible slope. */
export const SEA_FLOOR = -3.2;
export const BEACH_TOP = 1.1;
export const HILL_HEIGHT = 6.4;

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Index into the height array for a grid position. */
export function terrainIndex(terrain: Terrain, ix: number, iz: number): number {
  return iz * (terrain.cells + 1) + ix;
}

/** Ground height at a world position (smooth between grid points). Outside the map it is the sea floor. */
export function heightAt(terrain: Terrain, x: number, z: number): number {
  const cells = terrain.cells;
  const gx = (x - terrain.minX) / terrain.cellSize;
  const gz = (z - terrain.minZ) / terrain.cellSize;
  if (gx < 0 || gz < 0 || gx > cells || gz > cells) {
    return SEA_FLOOR;
  }
  const x0 = Math.min(cells - 1, Math.floor(gx));
  const z0 = Math.min(cells - 1, Math.floor(gz));
  const fx = gx - x0;
  const fz = gz - z0;
  const row = cells + 1;
  const i = z0 * row + x0;
  const h = terrain.heights;
  const top = h[i]! + (h[i + 1]! - h[i]!) * fx;
  const bottom = h[i + row]! + (h[i + row + 1]! - h[i + row]!) * fx;
  return top + (bottom - top) * fz;
}

/**
 * Steepness at a world position: the largest height difference between neighbouring grid points,
 * in height units per cell. Below about 1.2 is walkable; above about 2.2 looks like a cliff.
 */
export function slopeAt(terrain: Terrain, x: number, z: number): number {
  const gx = Math.round((x - terrain.minX) / terrain.cellSize);
  const gz = Math.round((z - terrain.minZ) / terrain.cellSize);
  const cells = terrain.cells;
  if (gx < 1 || gz < 1 || gx > cells - 1 || gz > cells - 1) {
    return 0;
  }
  const row = cells + 1;
  const i = gz * row + gx;
  const centre = terrain.heights[i]!;
  let steepest = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const difference = Math.abs(terrain.heights[i + dz * row + dx]! - centre);
      if (difference > steepest) steepest = difference;
    }
  }
  return steepest;
}

/** True when the ground at this position is above the water with some room to spare. */
export function isLand(terrain: Terrain, x: number, z: number, clearance = 0.35): boolean {
  return heightAt(terrain, x, z) > terrain.waterLevel + clearance;
}

/**
 * How much land is at a normalized position (u, v) for a map shape: 1 is solid
 * land, 0 is open sea, between is the shore.
 */
function landMask(shape: MapShape, u: number, v: number, seed: number, half: number): number {
  switch (shape.kind) {
    case "island": {
      void half;
      const nx = Math.abs(u - 0.5) * 2;
      const nz = Math.abs(v - 0.5) * 2;
      const square = Math.max(nx, nz);
      const round = Math.sqrt(nx * nx + nz * nz) / Math.SQRT2;
      let distance = square * 0.55 + round * 0.45;
      distance += (fbm(u * 3.2, v * 3.2, seed + 11, 3) - 0.5) * 0.36 * (shape.irregularity ?? 1);
      return 1 - smoothstep(0.6, 0.9, distance);
    }
    case "continent": {
      const nx = Math.abs(u - 0.5) * 2;
      const nz = Math.abs(v - 0.5) * 2;
      const distance = Math.max(nx, nz) + (fbm(u * 4, v * 4, seed + 11, 3) - 0.5) * 0.22;
      return 1 - smoothstep(0.86, 1.02, distance);
    }
    case "river": {
      // A continent with a river carved through it; landMask stays continental here.
      const nx = Math.abs(u - 0.5) * 2;
      const nz = Math.abs(v - 0.5) * 2;
      const distance = Math.max(nx, nz) + (fbm(u * 4, v * 4, seed + 11, 3) - 0.5) * 0.22;
      return 1 - smoothstep(0.88, 1.04, distance);
    }
    case "lakes": {
      const nx = Math.abs(u - 0.5) * 2;
      const nz = Math.abs(v - 0.5) * 2;
      const distance = Math.max(nx, nz) + (fbm(u * 4, v * 4, seed + 11, 3) - 0.5) * 0.22;
      return 1 - smoothstep(0.88, 1.04, distance);
    }
    case "plateau": {
      const nx = Math.abs(u - 0.5) * 2;
      const nz = Math.abs(v - 0.5) * 2;
      const distance = Math.max(nx, nz) + (fbm(u * 4, v * 4, seed + 11, 3) - 0.5) * 0.22;
      return 1 - smoothstep(0.88, 1.04, distance);
    }
    case "archipelago":
    case "islands": {
      // A chain of blobs: each adds a local hill of land.
      const blobs = shape.blobs ?? (shape.kind === "archipelago" ? 7 : 16);
      const spread = (shape as { spread?: number }).spread ?? 0.34;
      let land = 0;
      const rng = new Rng(seed + 991);
      for (let b = 0; b < blobs; b++) {
        const bx = 0.5 + (rng.next() - 0.5) * 2 * spread;
        const bz = 0.5 + (rng.next() - 0.5) * 2 * spread;
        const radius = (shape.kind === "archipelago" ? 0.16 : 0.09) * (0.7 + rng.next() * 0.6);
        const d = Math.hypot(u - bx, v - bz) / radius;
        const falloff = fbm(u * 3 + b * 13.7, v * 3 + b * 7.3, seed + 31 + b, 2);
        land = Math.max(land, 1 - smoothstep(0.55 + falloff * 0.3, 1.0, d));
      }
      // The outer sea.
      const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
      return land * (1 - smoothstep(0.92, 1.05, edge));
    }
  }
}

/** The river's centre line at normalized x (as a world z), meandering across the map. */
export function riverLineZ(shape: Extract<MapShape, { kind: "river" }>, u: number, seed: number, half: number): number {
  const meander = shape.meander ?? 0.1;
  const zNorm = 0.5
    + Math.sin(u * Math.PI * 2.2 + seed * 0.01) * meander
    + Math.sin(u * Math.PI * 5.1 + seed * 0.031 + 2) * meander * 0.4;
  return zNorm * half * 2 - half;
}

/** Distance from a normalized point to the meandering river line (in world units). */
function riverDistance(shape: Extract<MapShape, { kind: "river" }>, u: number, v: number, seed: number, half: number): number {
  return Math.abs(v * half * 2 - half - riverLineZ(shape, u, seed, half));
}

/** Builds the height map for a seed and a map shape. */
export function generateTerrain(seed: number, options: TerrainOptions = {}): Terrain {
  const cells = options.cells ?? 96;
  const cellSize = options.cellSize ?? 1.5;
  const waterLevel = options.waterLevel ?? 0;
  const shape = options.shape ?? { kind: "island" };
  const theme = options.theme ?? "greek";
  const row = cells + 1;
  const heights = new Float32Array(row * row);
  const half = (cells * cellSize) / 2;

  // Lake and river carving need seeded spots; pick them once.
  const carveSpots: { x: number; z: number; r: number }[] = [];
  if (shape.kind === "lakes") {
    const rng = new Rng(seed ^ 0x1a4e);
    const count = shape.count ?? 3;
    for (let i = 0; i < count; i++) {
      carveSpots.push({
        x: (rng.next() - 0.5) * half * 1.1,
        z: (rng.next() - 0.5) * half * 1.1,
        r: half * (0.08 + rng.next() * 0.1),
      });
    }
  }
  const shallows: { x: number; r: number }[] = [];
  if (shape.kind === "river") {
    const rng = new Rng(seed ^ 0x719e);
    const count = shape.shallows ?? 2;
    for (let i = 0; i < count; i++) {
      shallows.push({ x: (rng.next() - 0.5) * half * 1.6, r: cellSize * 2.2 });
    }
  }

  for (let iz = 0; iz < row; iz++) {
    const v = iz / cells;
    for (let ix = 0; ix < row; ix++) {
      const u = ix / cells;
      const x = -half + u * half * 2;
      const z = -half + v * half * 2;

      // 1 on land, 0 at sea, with a smooth shore between.
      const land = landMask(shape, u, v, seed, half);

      // Gentle rolling ground.
      const rolling = (fbm(u * 6, v * 6, seed + 23, 4) - 0.5) * 1.6;
      let height = SEA_FLOOR + land * (BEACH_TOP - SEA_FLOOR) + rolling * land;

      // Hills only in some parts of the land. Broad crests and soft shoulders:
      // the ground has to stay walkable, or the land breaks into pockets that a
      // worker cannot leave and an army cannot cross.
      const hillRegion = smoothstep(0.54, 0.72, fbm(u * 2.4, v * 2.4, seed + 37, 2));
      if (hillRegion > 0) {
        const ridge = ridgedNoise(u * 3.4, v * 3.4, seed + 53, 3);
        const plateau = smoothstep(0.4, 0.66, ridge);
        height += plateau * HILL_HEIGHT * hillRegion * land;
      }

      // Shape-specific carving: rivers, lakes and the central plateau.
      if (shape.kind === "river") {
        const width = shape.width ?? half * 0.16;
        const d = riverDistance(shape, u, v, seed, half);
        if (d < width && land > 0.05) {
          const depth = 1.4 * (1 - d / width);
          height = Math.min(height, waterLevel - 0.5 - depth);
        }
        // Shallow crossings: wadeable ground in the middle of the river.
        const zRiver = riverLineZ(shape, u, seed, half);
        for (const s of shallows) {
          if (Math.hypot(x - s.x, z - zRiver) < s.r) height = Math.max(height, waterLevel + 0.55);
        }
      } else if (shape.kind === "lakes") {
        for (const lake of carveSpots) {
          const d = Math.hypot(x - lake.x, z - lake.z);
          if (d < lake.r && land > 0.05) {
            height = Math.min(height, waterLevel - 0.6 - (1 - d / lake.r) * 1.6);
          }
        }
      } else if (shape.kind === "plateau") {
        // A broad flat hill in the centre, for King of the Hill.
        const d = Math.hypot(x, z);
        const r = half * 0.16;
        if (d < r && land > 0.3) {
          height = Math.max(height, BEACH_TOP + 4.2 + (1 - d / r) * 0.8);
        }
      }

      heights[iz * row + ix] = height;
    }
  }

  let minHeight = Number.POSITIVE_INFINITY;
  let maxHeight = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i]!;
    if (h < minHeight) minHeight = h;
    if (h > maxHeight) maxHeight = h;
  }

  return {
    cells,
    cellSize,
    waterLevel,
    heights,
    minHeight,
    maxHeight,
    minX: -half,
    maxX: half,
    minZ: -half,
    maxZ: half,
    theme,
  };
}

export interface PropOptions {
  /** Rough number of placement attempts. More attempts give denser forests. */
  attempts?: number;
  /** Largest share of the island covered by objects. */
  maxCoverage?: number;
  /** How many schools of fish to place on the water (for sea maps). */
  fish?: number;
  /** How much wood-bearing forest and how many mines to aim for; 0 to 1 scales the density. */
  density?: number;
}

/** Returns 0 to 1: how suitable the ground is for a forest at this position. */
export function forestMask(x: number, z: number, seed: number): number {
  const n = fbm(x * 0.028, z * 0.028, seed + 71, 3);
  return remapClamped(n, 0.47, 0.62, 0, 1);
}

/**
 * Places natural objects on the terrain. At most one object per terrain cell,
 * and always on dry, not too steep ground.
 */
export function generateProps(terrain: Terrain, seed: number, options: PropOptions = {}): Prop[] {
  const attempts = options.attempts ?? 9000;
  const maxCoverage = options.maxCoverage ?? 0.2;
  const density = options.density ?? 1;
  const rng = new Rng(seed ^ 0x9e3779b9);
  const row = terrain.cells + 1;
  const occupied = new Uint8Array(row * row);
  // The gold and fish passes after this loop add their objects on top, so their
  // share comes out of the budget first: the coverage cap counts every object.
  const goldTarget = Math.max(6, Math.round((terrain.cells / 6) * density));
  const fishTarget = options.fish ?? 0;
  const maxProps = Math.floor(terrain.cells * terrain.cells * maxCoverage * density);
  const scattered = Math.max(0, maxProps - goldTarget - fishTarget);
  const props: Prop[] = [];
  let relicsPlaced = 0;

  for (let attempt = 0; attempt < attempts && props.length < scattered; attempt++) {
    const x = rng.range(terrain.minX, terrain.maxX);
    const z = rng.range(terrain.minZ, terrain.maxZ);
    const height = heightAt(terrain, x, z);
    if (height < terrain.waterLevel + 0.75) continue;
    const slope = slopeAt(terrain, x, z);
    if (slope > 1.5) continue;

    const gx = Math.round((x - terrain.minX) / terrain.cellSize);
    const gz = Math.round((z - terrain.minZ) / terrain.cellSize);
    const cell = gz * row + gx;
    if (occupied[cell]) continue;

    const forest = forestMask(x, z, seed);
    const roll = rng.next();

    let kind: PropKind | null = null;
    let scale = 1;
    if (forest > 0.15 && roll < forest * 0.92) {
      // Pines prefer the hills, broadleaf trees the low ground.
      const pineChance = remapClamped(height, 2.5, 7, 0.15, 0.85);
      kind = rng.next() < pineChance ? "pine" : "tree";
      scale = rng.range(0.8, 1.25);
    } else if (roll < 0.012 + forest * 0.25) {
      kind = "berries";
      scale = rng.range(0.85, 1.1);
    } else if (roll < 0.03 + forest * 0.3 && height > 3) {
      kind = "gold";
      scale = rng.range(0.9, 1.2);
    } else if (roll < 0.075 + forest * 0.3) {
      kind = "rock";
      scale = rng.range(0.5, 1.3);
    }
    if (kind === null) continue;

    // A few relics are scattered on the island, away from the centre.
    let relicId: string | undefined;
    if (relicsPlaced < 3 && Math.hypot(x, z) > 25 && rng.next() < 0.004) {
      kind = "relic";
      scale = 1;
      relicId = relicDefAt(relicsPlaced).id;
      relicsPlaced++;
    }

    occupied[cell] = 1;
    const base = PROP_AMOUNT[kind];
    props.push({ kind, x, z, rotation: rng.range(0, Math.PI * 2), scale, resource: base.resource, amount: base.amount, relicId });
  }

  // Gold mines get their own pass: the mixed roll above almost always picks a
  // tree in a forest, which left only a handful of mines for a whole map. Gold
  // is a core resource, so every map gets a spread-out supply.
  let goldCount = props.filter((p) => p.kind === "gold").length;
  const goldSpots = props.filter((p) => p.kind === "gold");
  for (let attempt = 0; attempt < goldTarget * 500 && goldCount < goldTarget; attempt++) {
    const x = rng.range(terrain.minX, terrain.maxX);
    const z = rng.range(terrain.minZ, terrain.maxZ);
    const height = heightAt(terrain, x, z);
    // Any dry, gentle ground will do: mines used to sit only on high ground, so
    // they clustered on the hills and a worker could not always get beside one.
    if (height < terrain.waterLevel + 1.2) continue;
    if (slopeAt(terrain, x, z) > 1.2) continue;
    const gx = Math.round((x - terrain.minX) / terrain.cellSize);
    const gz = Math.round((z - terrain.minZ) / terrain.cellSize);
    const cell = gz * row + gx;
    if (occupied[cell]) continue;
    if (goldSpots.some((p) => Math.hypot(p.x - x, p.z - z) < 12)) continue;
    occupied[cell] = 1;
    const base = PROP_AMOUNT.gold;
    const prop: Prop = { kind: "gold", x, z, rotation: rng.range(0, Math.PI * 2), scale: rng.range(0.9, 1.25), resource: base.resource, amount: base.amount };
    props.push(prop);
    goldSpots.push(prop);
    goldCount++;
  }

  // Schools of fish on open water, for the fishing ships.
  const fishCount = fishTarget;
  for (let i = 0; i < fishCount; i++) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const x = rng.range(terrain.minX, terrain.maxX);
      const z = rng.range(terrain.minZ, terrain.maxZ);
      const height = heightAt(terrain, x, z);
      if (height > terrain.waterLevel - 0.4) continue; // must be real water
      if (Math.hypot(x, z) < 12) continue; // not right at the centre
      let near = false;
      for (const prop of props) {
        if (prop.kind === "fish" && Math.hypot(prop.x - x, prop.z - z) < 6) {
          near = true;
          break;
        }
      }
      if (near) continue;
      const base = PROP_AMOUNT.fish;
      props.push({ kind: "fish", x, z, rotation: rng.range(0, Math.PI * 2), scale: rng.range(0.9, 1.3), resource: base.resource, amount: base.amount });
      break;
    }
  }

  return props;
}
