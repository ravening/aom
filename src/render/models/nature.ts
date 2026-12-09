/**
 * Models of natural objects (trees, rocks, gold mines, berry bushes), built in code
 * from simple shapes and merged into a few geometries with vertex colours.
 * Each finished model has a single colour attribute, so a whole forest draws with
 * very few drawing calls.
 */
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  OctahedronGeometry,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Rng } from "../../sim/rng";

export interface PartPlacement {
  x?: number;
  y?: number;
  z?: number;
  /** Scale per axis. */
  sx?: number;
  sy?: number;
  sz?: number;
  /** Rotation in radians around the x, y and z axes, applied in that order. */
  rx?: number;
  ry?: number;
  rz?: number;
}

export interface PartOptions extends PartPlacement {
  /** Brightness variation from one corner to another, 0 is uniform. */
  jitter?: number;
  /** True for rounded parts (trunks, fruit), false for a faceted look (leaves, rocks). */
  smooth?: boolean;
}

/** Collects shapes, colours them and merges them into one geometry. */
export class ModelBuilder {
  private readonly parts: BufferGeometry[] = [];
  private readonly rng: Rng;

  constructor(seed: number) {
    this.rng = new Rng(seed);
  }

  add(geometry: BufferGeometry, colour: Color, options: PartOptions = {}): this {
    const sx = options.sx ?? 1;
    const sy = options.sy ?? 1;
    const sz = options.sz ?? 1;
    if (sx !== 1 || sy !== 1 || sz !== 1) geometry.scale(sx, sy, sz);
    if (options.rx) geometry.rotateX(options.rx);
    if (options.ry) geometry.rotateY(options.ry);
    if (options.rz) geometry.rotateZ(options.rz);
    geometry.translate(options.x ?? 0, options.y ?? 0, options.z ?? 0);

    const smooth = options.smooth ?? true;
    // Every part is stored with its own corners, so parts never share shading.
    // Rounded parts keep the smooth normals of their shape; faceted parts get flat faces.
    if (smooth) geometry.computeVertexNormals();
    // Some shapes already store every corner separately (they are not indexed).
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!smooth) flat.computeVertexNormals();
    if (flat !== geometry) geometry.dispose();

    const count = flat.getAttribute("position").count;
    const colours = new Float32Array(count * 3);
    const jitter = options.jitter ?? 0;
    for (let i = 0; i < count; i++) {
      const factor = 1 + (this.rng.next() - 0.5) * jitter;
      colours[i * 3] = colour.r * factor;
      colours[i * 3 + 1] = colour.g * factor;
      colours[i * 3 + 2] = colour.b * factor;
    }
    flat.setAttribute("color", new Float32BufferAttribute(colours, 3));
    this.parts.push(flat);
    return this;
  }

  /** Merges the added shapes into one geometry. */
  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    if (!merged) throw new Error("The model parts could not be merged.");
    merged.computeBoundingSphere();
    return merged;
  }
}

export interface NatureModels {
  readonly tree: BufferGeometry;
  readonly pine: BufferGeometry;
  readonly rock: BufferGeometry;
  /** The stone part of a gold mine. */
  readonly goldRock: BufferGeometry;
  /** The gold nuggets of a gold mine, drawn with a shiny material. */
  readonly goldNuggets: BufferGeometry;
  /** The leaves of a berry bush. */
  readonly bush: BufferGeometry;
  /** The red berries, drawn with a slightly shiny material. */
  readonly berries: BufferGeometry;
  /** A relic: a glowing golden pillar on a stone base. */
  readonly relic: BufferGeometry;
  /** A school of fish just under the water surface. */
  readonly fish: BufferGeometry;
}

/** Builds every natural object model once. The result is the same on every call. */
export function buildNatureModels(): NatureModels {
  const trunkBrown = new Color("#6b4a2f");
  const barkLight = new Color("#86653f");

  // Broadleaf tree: a trunk with two branches and a crown of leafy clumps.
  // The crown sits high and a little tighter than before, so soldiers under
  // the canopy stay visible instead of marching inside a green blob.
  const tree = new ModelBuilder(11);
  tree.add(new CylinderGeometry(0.2, 0.38, 2.9, 8), trunkBrown, { y: 1.45, jitter: 0.12 });
  tree.add(new CylinderGeometry(0.09, 0.15, 1.2, 6), barkLight, {
    x: 0.45,
    y: 3.0,
    rz: -0.6,
    jitter: 0.1,
  });
  tree.add(new CylinderGeometry(0.09, 0.15, 1.2, 6), barkLight, {
    x: -0.4,
    y: 3.05,
    rz: 0.7,
    jitter: 0.1,
  });
  const leafColours = ["#4f8a35", "#5f9c3c", "#437a2f", "#6aa544", "#558f38"].map((hex) => new Color(hex));
  const clumps: Array<[number, number, number, number]> = [
    [0, 4.25, 0, 1.35],
    [0.85, 3.85, 0.18, 1.0],
    [-0.8, 3.95, -0.13, 1.05],
    [0.13, 3.85, 0.85, 0.95],
    [-0.18, 3.8, -0.85, 0.9],
    [0.3, 5.1, -0.22, 0.92],
    [-0.44, 4.9, 0.4, 0.83],
  ];
  clumps.forEach(([x, y, z, radius], index) => {
    // Detail 0 (20 faces): faceted clumps read the same at game distance and
    // a forest costs a quarter of the triangles of the subdivided version.
    tree.add(new IcosahedronGeometry(radius, 0), leafColours[index % leafColours.length]!, {
      x,
      y,
      z,
      ry: index * 0.9,
      jitter: 0.22,
      smooth: false,
    });
  });

  // Pine tree: a tall bare trunk with three layers of needles held high.
  const pine = new ModelBuilder(23);
  const needleDark = new Color("#2f5d34");
  const needleLight = new Color("#3d7140");
  pine.add(new CylinderGeometry(0.14, 0.3, 3.1, 7), trunkBrown, { y: 1.55, jitter: 0.1 });
  pine.add(new ConeGeometry(1.35, 2.0, 9), needleDark, { y: 3.3, jitter: 0.18, smooth: false });
  pine.add(new ConeGeometry(1.05, 1.8, 9), needleLight, { y: 4.5, ry: 0.35, jitter: 0.18, smooth: false });
  pine.add(new ConeGeometry(0.72, 1.6, 9), needleDark, { y: 5.7, ry: 0.7, jitter: 0.18, smooth: false });

  // Rock: a cluster of weathered stones of different sizes.
  const stone = new Color("#8c877c");
  const stoneDark = new Color("#726d63");
  const stoneLight = new Color("#a39d90");
  const rock = new ModelBuilder(37);
  rock.add(new DodecahedronGeometry(0.95, 0), stone, { y: 0.42, sx: 1.35, sy: 0.75, sz: 1.05, ry: 0.3, jitter: 0.14, smooth: false });
  rock.add(new DodecahedronGeometry(0.55, 0), stoneDark, {
    x: 0.85,
    y: 0.25,
    z: 0.35,
    ry: 0.8,
    sx: 1.1,
    sy: 0.7,
    jitter: 0.14,
    smooth: false,
  });
  rock.add(new DodecahedronGeometry(0.34, 0), stoneLight, {
    x: -0.75,
    y: 0.16,
    z: 0.55,
    ry: 1.9,
    sx: 1.2,
    sy: 0.6,
    jitter: 0.16,
    smooth: false,
  });
  rock.add(new DodecahedronGeometry(0.22, 0), stone, { x: -0.15, y: 1.0, z: -0.35, ry: 2.6, jitter: 0.16, smooth: false });

  // Gold mine: a flat-topped boulder with gold nuggets showing in its top and sides.
  const goldRock = new ModelBuilder(41);
  goldRock.add(new DodecahedronGeometry(1.25, 0), stoneDark, {
    y: 0.5,
    sx: 1.25,
    sy: 0.72,
    jitter: 0.14,
    smooth: false,
  });
  goldRock.add(new DodecahedronGeometry(0.7, 0), stone, { x: -0.95, y: 0.28, z: 0.5, sy: 0.6, jitter: 0.14, smooth: false });
  const nuggets = new ModelBuilder(43);
  const gold = new Color("#f2c233");
  const nuggetSpots: Array<[number, number, number]> = [
    [0.15, 1.2, 0.1],
    [-0.45, 1.12, 0.45],
    [0.6, 1.05, -0.4],
    [0.95, 0.75, 0.55],
    [-1.05, 0.7, -0.45],
    [-0.1, 0.95, -0.95],
    [0.2, 0.6, 1.1],
    [-0.7, 0.55, 1.0],
  ];
  for (const [x, y, z] of nuggetSpots) {
    nuggets.add(new OctahedronGeometry(0.27, 0), gold, {
      x,
      y,
      z,
      sx: 1.3,
      sy: 0.8,
      ry: x * 2 + z,
      jitter: 0.15,
      smooth: false,
    });
  }

  // Berry bush: leafy dome with red berries.
  const bush = new ModelBuilder(59);
  const bushGreen = new Color("#3f7d33");
  bush.add(new IcosahedronGeometry(0.85, 0), bushGreen, { y: 0.6, sx: 1.25, sy: 0.85, jitter: 0.24, smooth: false });
  bush.add(new IcosahedronGeometry(0.55, 0), new Color("#4d8c3a"), { x: 0.7, y: 0.5, z: 0.3, jitter: 0.24, smooth: false });
  bush.add(new IcosahedronGeometry(0.5, 0), bushGreen, { x: -0.6, y: 0.5, z: -0.4, jitter: 0.24, smooth: false });
  const berries = new ModelBuilder(61);
  const berryRed = new Color("#c0283a");
  const berryRng = new Rng(67);
  for (let i = 0; i < 16; i++) {
    const angle = berryRng.range(0, Math.PI * 2);
    const distance = berryRng.range(0.55, 0.95);
    berries.add(new SphereGeometry(0.1, 6, 5), berryRed, {
      x: Math.cos(angle) * distance,
      y: berryRng.range(0.35, 1.1),
      z: Math.sin(angle) * distance * 0.9,
      jitter: 0.2,
    });
  }

  // Relic: stone base, golden column and a glowing orb.
  const relic = new ModelBuilder(71);
  relic.add(new CylinderGeometry(0.55, 0.7, 0.3, 8), new Color("#8c877c"), { y: 0.15, jitter: 0.08, smooth: false });
  relic.add(new CylinderGeometry(0.18, 0.24, 1.5, 6), new Color("#f2c233"), { y: 1.05, jitter: 0.06 });
  relic.add(new OctahedronGeometry(0.32, 0), new Color("#ffe98a"), { y: 2.0, jitter: 0.1, smooth: false });

  // A school of fish: several small silver-blue fish in a loose group, just under the surface.
  const fish = new ModelBuilder(73);
  const fishBody = new Color("#7fa8c9");
  const fishFin = new Color("#5d84a8");
  const fishRng = new Rng(79);
  for (let i = 0; i < 7; i++) {
    const fx = (fishRng.next() - 0.5) * 2.2;
    const fz = (fishRng.next() - 0.5) * 1.4;
    const fy = 0.15 + fishRng.next() * 0.2;
    fish.add(new SphereGeometry(0.16, 7, 5), fishBody, { x: fx, y: fy, z: fz, sx: 1.8, sy: 0.8, sz: 0.6, ry: fishRng.range(0, Math.PI * 2), jitter: 0.12 });
    fish.add(new ConeGeometry(0.09, 0.18, 5), fishFin, { x: fx - 0.28, y: fy, z: fz, rz: Math.PI / 2, jitter: 0.15, smooth: false });
  }

  return {
    tree: tree.build(),
    pine: pine.build(),
    rock: rock.build(),
    goldRock: goldRock.build(),
    goldNuggets: nuggets.build(),
    bush: bush.build(),
    berries: berries.build(),
    relic: relic.build(),
    fish: fish.build(),
  };
}
