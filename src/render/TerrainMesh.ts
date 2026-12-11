/**
 * The ground: a grid mesh shaped by the terrain height map, coloured by height and
 * steepness (sand, grass, rock, snow) with a fine detail texture over the top.
 */
import {
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  PlaneGeometry,
  RepeatWrapping,
  Texture,
} from "three";
import { smoothBetween, tileableValueNoise, valueNoise } from "../sim/noise";
import { Rng } from "../sim/rng";
import type { FogOfWar } from "../sim/fog";
import { terrainIndex, type Terrain } from "../sim/terrain";

export class TerrainMesh {
  readonly mesh: Mesh;
  /** Terrain + fog-of-war overlay, added to the scene as one root. */
  readonly root = new Group();
  private readonly material: MeshStandardMaterial;
  private readonly geometry: PlaneGeometry;
  private readonly fogGeometry: PlaneGeometry;
  private readonly fogMaterial: MeshBasicMaterial;
  private readonly fogColors: Float32BufferAttribute;
  private fogVersion = -1;
  private readonly textures: Texture[] = [];

  constructor(terrain: Terrain, seed: number) {
    const width = terrain.cells * terrain.cellSize;
    this.geometry = new PlaneGeometry(width, width, terrain.cells, terrain.cells);
    this.geometry.rotateX(-Math.PI / 2);

    const positions = this.geometry.getAttribute("position");
    const row = terrain.cells + 1;
    for (let iz = 0; iz < row; iz++) {
      for (let ix = 0; ix < row; ix++) {
        const index = terrainIndex(terrain, ix, iz);
        positions.setY(index, terrain.heights[index]!);
      }
    }
    this.geometry.computeVertexNormals();
    (positions as Float32BufferAttribute).setUsage(DynamicDrawUsage);
    this.paint(terrain, seed);

    const detail = createGroundDetailTexture(seed);
    const repeats = width / 3.5;
    detail.wrapS = detail.wrapT = RepeatWrapping;
    detail.repeat.set(repeats, repeats);
    detail.anisotropy = 8;
    this.textures.push(detail);

    this.material = new MeshStandardMaterial({
      vertexColors: true,
      map: detail,
      bumpMap: detail,
      bumpScale: 0.35,
      roughness: 0.95,
      metalness: 0,
    });

    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.receiveShadow = true;
    this.mesh.name = "terrain";

    // Fog-of-war overlay: the same drape, raised a hand's breadth, with
    // per-vertex alpha (unexplored darkest, explored mid, visible clear).
    this.fogGeometry = new PlaneGeometry(width, width, terrain.cells, terrain.cells);
    this.fogGeometry.rotateX(-Math.PI / 2);
    const fogPositions = this.fogGeometry.getAttribute("position");
    for (let i = 0; i < fogPositions.count; i++) {
      fogPositions.setY(i, Math.max(terrain.heights[i]!, terrain.waterLevel + 0.05) + 0.15);
    }
    (fogPositions as Float32BufferAttribute).setUsage(DynamicDrawUsage);
    const fogColourData = new Float32Array(fogPositions.count * 4);
    for (let i = 0; i < fogPositions.count; i++) fogColourData[i * 4 + 3] = 0.8;
    this.fogColors = new Float32BufferAttribute(fogColourData, 4);
    (this.fogColors as Float32BufferAttribute).setUsage(DynamicDrawUsage);
    this.fogGeometry.setAttribute("color", this.fogColors);
    this.fogMaterial = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    const fogMesh = new Mesh(this.fogGeometry, this.fogMaterial);
    fogMesh.name = "fog-of-war";
    fogMesh.renderOrder = 2;
    this.root.add(this.mesh, fogMesh);
  }

  /** Applies the current fog grid to the overlay (skipped when unchanged). */
  setFog(fog: FogOfWar): void {
    if (fog.version === this.fogVersion) return;
    this.fogVersion = fog.version;
    const row = fog.cols + 1;
    const data = this.fogColors.array as Float32Array;
    for (let i = 0; i < this.fogColors.count; i++) {
      const ix = Math.min(i % row, fog.cols - 1);
      const iz = Math.min(Math.floor(i / row), fog.rows - 1);
      const state = fog.stateAt(ix, iz);
      data[i * 4] = 0;
      data[i * 4 + 1] = 0;
      data[i * 4 + 2] = 0;
      data[i * 4 + 3] = state === 2 ? 0 : state === 1 ? 0.42 : 0.8;
    }
    this.fogColors.needsUpdate = true;
  }

  /** Gives each corner its ground colour, in the map's theme. */
  private paint(terrain: Terrain, seed: number): void {
    const positions = this.geometry.getAttribute("position");
    const count = positions.count;
    const colours = new Float32Array(count * 3);

    const t = groundTheme(terrain.theme);
    const seaBed = new Color(t.seaBed);
    const sand = new Color(t.sand);
    const grassLight = new Color(t.grassLight);
    const grassDark = new Color(t.grassDark);
    const dryGrass = new Color(t.dryGrass);
    const rock = new Color(t.rock);
    const rockDark = new Color(t.rockDark);
    const snow = new Color(t.snow);
    const snowiness = (aboveWater: number, rockiness: number): number =>
      smoothBetween(t.snowLine[0], t.snowLine[1], aboveWater) * (1 - rockiness * 0.6);
    const colour = new Color();
    const blend = new Color();
    const rng = new Rng(seed ^ 0x51ed);

    const row = terrain.cells + 1;
    for (let index = 0; index < count; index++) {
      const x = positions.getX(index);
      const z = positions.getZ(index);
      const height = positions.getY(index);
      const aboveWater = height - terrain.waterLevel;

      // Steepness and curvature of this corner from its neighbours.
      const ix = index % row;
      const iz = Math.floor(index / row);
      let steepest = 0;
      let rise = 0;
      let samples = 0;
      for (const [dx, dz] of NEIGHBOURS) {
        const nx = ix + dx;
        const nz = iz + dz;
        if (nx < 0 || nz < 0 || nx >= row || nz >= row) continue;
        const neighbour = terrain.heights[nz * row + nx]!;
        const difference = Math.abs(neighbour - height);
        if (difference > steepest) steepest = difference;
        rise += neighbour - height;
        samples++;
      }
      // Concave ground (valleys, gullies) sits in its own soft shadow.
      const hollow = samples > 0 ? Math.max(0, rise / samples) : 0;
      const ao = 1 - smoothBetween(0.15, 1.1, hollow) * 0.45;

      // Grass with lighter, darker and dry patches.
      const patches = valueNoise(x * 0.045, z * 0.045, seed + 5);
      const fine = valueNoise(x * 0.35, z * 0.35, seed + 9);
      colour.copy(grassLight).lerp(grassDark, 1 - patches);
      const dryness = smoothBetween(0.62, 0.78, valueNoise(x * 0.03 + 40, z * 0.03, seed + 13));
      colour.lerp(dryGrass, dryness * 0.7);
      colour.multiplyScalar(0.92 + fine * 0.16);

      // Rock on steep slopes.
      const rockiness = smoothBetween(1.25, 2.2, steepest);
      blend.copy(rock).lerp(rockDark, fine);
      colour.lerp(blend, rockiness);

      // Snow on the high ground where it is not a cliff face (the line depends on the theme).
      colour.lerp(snow, snowiness(aboveWater, rockiness));

      // Sand near and under the water, darker sea bed further down.
      const sandiness = 1 - smoothBetween(0.35, 1.1, aboveWater);
      blend.copy(sand).multiplyScalar(0.94 + fine * 0.12);
      colour.lerp(blend, sandiness);
      if (aboveWater < 0) {
        const depth = smoothBetween(0, 2.4, -aboveWater);
        colour.lerp(seaBed, depth * 0.85);
      }

      const grain = (1 + (rng.next() - 0.5) * 0.05) * ao;
      colours[index * 3] = colour.r * grain;
      colours[index * 3 + 1] = colour.g * grain;
      colours[index * 3 + 2] = colour.b * grain;
    }
    this.geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  }

  /**
   * Re-reads the height map after the simulation flattened it under a new
   * building, so the visible ground matches the ground units walk on.
   */
  refreshHeights(terrain: Terrain): void {
    const positions = this.geometry.getAttribute("position");
    const fogPositions = this.fogGeometry.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
      positions.setY(i, terrain.heights[i]!);
      fogPositions.setY(i, Math.max(terrain.heights[i]!, terrain.waterLevel + 0.05) + 0.15);
    }
    positions.needsUpdate = true;
    fogPositions.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.fogGeometry.dispose();
    this.fogMaterial.dispose();
    for (const texture of this.textures) texture.dispose();
  }
}

/** Ground colours per map theme: greek grass, egyptian sand, norse snow, atlantean marble, elysium gold. */
export interface GroundPalette {
  readonly seaBed: string;
  readonly sand: string;
  readonly grassLight: string;
  readonly grassDark: string;
  readonly dryGrass: string;
  readonly rock: string;
  readonly rockDark: string;
  readonly snow: string;
  readonly snowLine: [number, number];
}

const GROUND_THEMES: Record<string, GroundPalette> = {
  greek: { seaBed: "#9c9466", sand: "#e0cb93", grassLight: "#7fae45", grassDark: "#3f7a30", dryGrass: "#a8a854", rock: "#8e887a", rockDark: "#6f6a5f", snow: "#eef1f3", snowLine: [8.3, 9.6] },
  egyptian: { seaBed: "#a89a6a", sand: "#e8d9a8", grassLight: "#a8a854", grassDark: "#7d8a3f", dryGrass: "#c9b96a", rock: "#9a8a6a", rockDark: "#7d6f52", snow: "#f6f1e3", snowLine: [30, 31] },
  norse: { seaBed: "#7d8a96", sand: "#c9c2ae", grassLight: "#6a8a5a", grassDark: "#46604a", dryGrass: "#8a9070", rock: "#8e8a82", rockDark: "#6f6b63", snow: "#eef1f3", snowLine: [3.2, 4.6] },
  atlantean: { seaBed: "#9a8a7a", sand: "#e8e0cc", grassLight: "#8ab06a", grassDark: "#5f8a4a", dryGrass: "#b8b06a", rock: "#a8a294", rockDark: "#8a8274", snow: "#f6f2e8", snowLine: [30, 31] },
  elysium: { seaBed: "#b8a86a", sand: "#f2e2a8", grassLight: "#c9c25a", grassDark: "#9a9440", dryGrass: "#e0cf7a", rock: "#b0a488", rockDark: "#948a72", snow: "#fff6d8", snowLine: [30, 31] },
  chinese: { seaBed: "#8a9466", sand: "#e0d29a", grassLight: "#86b04e", grassDark: "#4a7a34", dryGrass: "#b8ac62", rock: "#8e887a", rockDark: "#6f6a5f", snow: "#eef1f3", snowLine: [8.3, 9.6] },
  japanese: { seaBed: "#7d8a7a", sand: "#ddd2b2", grassLight: "#7cab5e", grassDark: "#42683e", dryGrass: "#a8a86e", rock: "#8e8a82", rockDark: "#6f6b63", snow: "#eef1f3", snowLine: [4.5, 6.2] },
  aztec: { seaBed: "#8a8a62", sand: "#ddc99a", grassLight: "#84a84c", grassDark: "#4c7038", dryGrass: "#b5a664", rock: "#8a7a64", rockDark: "#6b5d47", snow: "#f6f1e3", snowLine: [30, 31] },
};

/** The ground colours of a theme, falling back to Greek. */
export function groundTheme(theme: string): GroundPalette {
  return GROUND_THEMES[theme] ?? GROUND_THEMES.greek!;
}

const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** A small grey texture of speckles and soft blotches that gives the ground a fine grain. It tiles without seams. */
function createGroundDetailTexture(seed: number): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("A 2D canvas could not be created for the ground texture.");
  const image = context.createImageData(size, size);
  const data = image.data;
  const rng = new Rng(seed ^ 0x7f4a);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const blotches = tileableValueNoise(x / size, y / size, 8, seed + 101);
      const grain = tileableValueNoise(x / size, y / size, 64, seed + 103);
      const speck = rng.next() < 0.01 ? 0.78 : 1;
      // Values stay near white so the texture only softens the ground colours underneath.
      const value = Math.round(255 * (0.9 + blotches * 0.08 + grain * 0.03) * speck);
      const index = (y * size + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  return texture;
}
