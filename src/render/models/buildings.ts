/**
 * Building models, built in code from simple shapes and merged into two
 * geometries per building: "body" (its own colours) and "accent" (white parts
 * that take the player's colour, like banners). Greek style: white stone with
 * blue trim, timber roofs, small props around the door.
 */
import { BoxGeometry, Color, ConeGeometry, CylinderGeometry } from "three";
import { ModelBuilder } from "./nature";
import type { UnitModel } from "./units";

export type BuildingModels = Record<string, UnitModel>;

export interface Palette {
  readonly stone: Color;
  readonly stoneDark: Color;
  readonly trim: Color;
  readonly wood: Color;
  readonly woodDark: Color;
  readonly roof: Color;
  readonly gold: Color;
}

/** White stone with blue trim (Greek), sandstone with gold (Egyptian), timber (Norse), marble with bronze (Atlantean). */
export const PALETTES: { greek: Palette; egyptian: Palette; norse: Palette; atlantean: Palette; chinese: Palette; japanese: Palette; aztec: Palette } = {
  greek: {
    stone: new Color("#e8e0cc"), stoneDark: new Color("#cfc4a8"), trim: new Color("#3a5a8c"),
    wood: new Color("#7a5a36"), woodDark: new Color("#5f4527"), roof: new Color("#a8543a"), gold: new Color("#e0b35a"),
  },
  egyptian: {
    stone: new Color("#e3cf9e"), stoneDark: new Color("#c9b27e"), trim: new Color("#c9973f"),
    wood: new Color("#8a6a3a"), woodDark: new Color("#6b4f2a"), roof: new Color("#c9973f"), gold: new Color("#f2c233"),
  },
  norse: {
    stone: new Color("#9a8a72"), stoneDark: new Color("#7d6f5c"), trim: new Color("#7a3b2e"),
    wood: new Color("#6e4c2b"), woodDark: new Color("#54371e"), roof: new Color("#a8814a"), gold: new Color("#d8b25a"),
  },
  atlantean: {
    stone: new Color("#f2ede2"), stoneDark: new Color("#d8cfbc"), trim: new Color("#b0763a"),
    wood: new Color("#8a6a3a"), woodDark: new Color("#6b4f2a"), roof: new Color("#b0763a"), gold: new Color("#e8c05a"),
  },
  chinese: {
    stone: new Color("#d9cfbc"), stoneDark: new Color("#b3a284"), trim: new Color("#b03a2e"),
    wood: new Color("#7a4a2a"), woodDark: new Color("#5f3a22"), roof: new Color("#2e6b6b"), gold: new Color("#e8c05a"),
  },
  japanese: {
    stone: new Color("#e9e4d8"), stoneDark: new Color("#c4bda9"), trim: new Color("#2e4a8c"),
    wood: new Color("#6b4a2f"), woodDark: new Color("#4f3620"), roof: new Color("#3a4a6b"), gold: new Color("#e8c05a"),
  },
  aztec: {
    stone: new Color("#8a7a5f"), stoneDark: new Color("#6b5d47"), trim: new Color("#2e7a4a"),
    wood: new Color("#5f4a2a"), woodDark: new Color("#45351e"), roof: new Color("#7a2e22"), gold: new Color("#e8b64a"),
  },
};

const LEATHER = new Color("#7a5a36");
const WHITE = new Color("#ffffff");
const CROP = new Color("#7fae45");

function buildHouse(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(201);
  body.add(new BoxGeometry(1.9, 1.3, 1.7), P.stone, { y: 0.65, jitter: 0.05 });
  body.add(new ConeGeometry(1.55, 1.0, 4), P.roof, { y: 1.8, ry: Math.PI / 4, jitter: 0.06, smooth: false });
  body.add(new BoxGeometry(0.42, 0.8, 0.08), P.woodDark, { x: 0, y: 0.4, z: 0.86 });
  body.add(new BoxGeometry(0.5, 0.12, 0.16), P.stoneDark, { y: 0.06, z: 0.9, smooth: false });
  body.add(new BoxGeometry(0.4, 0.4, 0.06), P.trim, { x: -0.6, y: 0.9, z: 0.86 });
  body.add(new BoxGeometry(0.4, 0.4, 0.06), P.trim, { x: 0.6, y: 0.9, z: 0.86 });
  body.add(new BoxGeometry(0.46, 0.06, 0.07), P.wood, { x: -0.6, y: 1.13, z: 0.87 });
  body.add(new BoxGeometry(0.46, 0.06, 0.07), P.wood, { x: 0.6, y: 1.13, z: 0.87 });
  // Porch posts with a small awning over the door.
  body.add(new CylinderGeometry(0.06, 0.07, 0.85, 6), P.wood, { x: -0.42, y: 0.42, z: 1.05 });
  body.add(new CylinderGeometry(0.06, 0.07, 0.85, 6), P.wood, { x: 0.42, y: 0.42, z: 1.05 });
  body.add(new BoxGeometry(1.15, 0.1, 0.55), P.roof, { y: 0.92, z: 1.02, rx: -0.18, smooth: false });
  // Chimney, barrel and crate.
  body.add(new BoxGeometry(0.26, 0.75, 0.26), P.stoneDark, { x: 0.58, y: 2.0, z: -0.38, smooth: false });
  body.add(new CylinderGeometry(0.16, 0.18, 0.36, 8), P.wood, { x: -1.16, y: 0.18, z: 0.55 });
  body.add(new BoxGeometry(0.3, 0.3, 0.3), P.woodDark, { x: 1.18, y: 0.15, z: -0.5, ry: 0.3, smooth: false });

  const accent = new ModelBuilder(202);
  // Banner pole and cloth take the player's colour.
  accent.add(new CylinderGeometry(0.03, 0.03, 1.6, 5), P.wood, { x: -0.8, y: 1.6, z: -0.6 });
  accent.add(new BoxGeometry(0.5, 0.34, 0.04), WHITE, { x: -0.55, y: 2.1, z: -0.6 });

  return { body: body.build(), accent: accent.build() };
}

function buildGranary(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(203);
  body.add(new CylinderGeometry(1.25, 1.4, 0.5, 10), P.stoneDark, { y: 0.25, jitter: 0.05 });
  body.add(new CylinderGeometry(1.15, 1.15, 1.2, 10), P.stone, { y: 1.1, jitter: 0.05 });
  body.add(new ConeGeometry(1.35, 0.9, 10), P.roof, { y: 2.15, jitter: 0.06, smooth: false });
  body.add(new CylinderGeometry(0.28, 0.32, 0.5, 8), new Color("#b98d5a"), { x: 0.9, y: 0.25, z: 0.5 });
  body.add(new CylinderGeometry(0.24, 0.28, 0.45, 8), new Color("#a67c4e"), { x: -0.9, y: 0.22, z: -0.4 });
  body.add(new BoxGeometry(0.4, 0.7, 0.08), P.woodDark, { y: 0.35, z: 1.16 });

  const accent = new ModelBuilder(204);
  accent.add(new BoxGeometry(0.7, 0.4, 0.05), WHITE, { y: 1.45, z: 1.17 });

  return { body: body.build(), accent: accent.build() };
}

function buildStorehouse(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(205);
  body.add(new BoxGeometry(2.2, 1.4, 1.8), P.stone, { y: 0.7, jitter: 0.05 });
  body.add(new ConeGeometry(1.8, 0.9, 4), P.roof, { y: 1.85, ry: Math.PI / 4, sx: 1.25, sz: 1.05, jitter: 0.06, smooth: false });
  body.add(new BoxGeometry(0.5, 0.9, 0.08), P.woodDark, { y: 0.45, z: 0.91 });
  body.add(new BoxGeometry(0.5, 0.5, 0.4), P.wood, { x: 1.3, y: 0.25, z: 0.7, ry: 0.3 });
  body.add(new BoxGeometry(0.45, 0.45, 0.35), P.woodDark, { x: -1.25, y: 0.22, z: -0.6, ry: -0.2 });

  const accent = new ModelBuilder(206);
  accent.add(new BoxGeometry(0.55, 0.36, 0.05), WHITE, { x: -0.9, y: 1.0, z: 0.91 });

  return { body: body.build(), accent: accent.build() };
}

function buildFarm(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(207);
  // Low stone border and rows of crops.
  body.add(new BoxGeometry(3.0, 0.35, 0.25), P.stoneDark, { y: 0.18, z: 1.35, jitter: 0.05 });
  body.add(new BoxGeometry(3.0, 0.35, 0.25), P.stoneDark, { y: 0.18, z: -1.35, jitter: 0.05 });
  body.add(new BoxGeometry(0.25, 0.35, 3.0), P.stoneDark, { x: 1.5, y: 0.18, jitter: 0.05 });
  body.add(new BoxGeometry(0.25, 0.35, 3.0), P.stoneDark, { x: -1.5, y: 0.18, jitter: 0.05 });
  for (let row = 0; row < 4; row++) {
    const z = -0.95 + row * 0.65;
    body.add(new BoxGeometry(2.6, 0.5, 0.3), CROP, { y: 0.25, z, jitter: 0.18, smooth: false });
  }

  const accent = new ModelBuilder(208);
  // A small scarecrow cloth takes the player's colour.
  accent.add(new BoxGeometry(0.4, 0.4, 0.05), WHITE, { x: 1.2, y: 0.9, z: -1.1 });
  accent.add(new CylinderGeometry(0.03, 0.03, 0.9, 5), P.woodDark, { x: 1.2, y: 0.45, z: -1.1 });

  return { body: body.build(), accent: accent.build() };
}

function buildTownCenter(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(209);
  // Stepped platform.
  body.add(new BoxGeometry(7.2, 0.22, 7.2), P.stoneDark, { y: 0.11, jitter: 0.04, smooth: false });
  body.add(new BoxGeometry(6.7, 0.22, 6.7), P.stoneDark, { y: 0.32, jitter: 0.04, smooth: false });
  body.add(new BoxGeometry(6.2, 0.3, 6.2), P.stone, { y: 0.57, jitter: 0.04, smooth: false });
  // Two rows of columns with capitals.
  for (const z of [-2.3, 2.3]) {
    for (const x of [-2.3, 0, 2.3]) {
      body.add(new CylinderGeometry(0.26, 0.32, 2.5, 10), P.stone, { x, y: 1.98, z, jitter: 0.04 });
      body.add(new BoxGeometry(0.66, 0.14, 0.66), P.stone, { x, y: 3.28, z, jitter: 0.04, smooth: false });
      body.add(new BoxGeometry(0.6, 0.1, 0.6), P.stoneDark, { x, y: 0.79, z, jitter: 0.04, smooth: false });
    }
  }
  // Inner wall of the sanctuary and its doorway.
  body.add(new BoxGeometry(3.0, 2.1, 3.0), P.stone, { y: 1.85, jitter: 0.05 });
  body.add(new BoxGeometry(0.95, 1.5, 0.18), P.woodDark, { y: 1.32, z: 1.56, jitter: 0.05 });
  body.add(new BoxGeometry(1.25, 0.16, 0.28), P.gold, { y: 2.1, z: 1.58, jitter: 0.04, smooth: false });
  // Architrave and frieze.
  body.add(new BoxGeometry(6.0, 0.42, 5.6), P.stone, { y: 3.56, jitter: 0.04, smooth: false });
  body.add(new BoxGeometry(5.7, 0.18, 5.3), P.gold, { y: 3.85, jitter: 0.04, smooth: false });
  // Gabled roof: two slopes and a ridge beam.
  body.add(new BoxGeometry(4.05, 0.16, 5.4), P.roof, { x: -1.55, y: 4.65, rz: 0.42, jitter: 0.05, smooth: false });
  body.add(new BoxGeometry(4.05, 0.16, 5.4), P.roof, { x: 1.55, y: 4.65, rz: -0.42, jitter: 0.05, smooth: false });
  body.add(new CylinderGeometry(0.12, 0.12, 5.5, 6), P.woodDark, { y: 5.45, rx: Math.PI / 2, jitter: 0.04 });
  // Pediments front and back: triangular gable walls under the roof.
  for (const z of [2.7, -2.7]) {
    body.add(new CylinderGeometry(2.9, 2.9, 0.16, 3), P.stone, { y: 4.39, z, rx: Math.PI / 2, rz: Math.PI, sz: 0.31, jitter: 0.04, smooth: false });
  }
  // Braziers flanking the entrance steps.
  for (const side of [-1, 1]) {
    body.add(new CylinderGeometry(0.16, 0.26, 0.8, 7), P.stoneDark, { x: side * 2.9, y: 0.9, z: 3.0, jitter: 0.04 });
    body.add(new CylinderGeometry(0.42, 0.2, 0.3, 8), P.gold, { x: side * 2.9, y: 1.4, z: 3.0, jitter: 0.03 });
    body.add(new ConeGeometry(0.24, 0.5, 6), new Color("#ff9b3d"), { x: side * 2.9, y: 1.75, z: 3.0, jitter: 0.1 });
  }

  const accent = new ModelBuilder(210);
  // Great banner takes the player's colour.
  accent.add(new CylinderGeometry(0.05, 0.05, 4.2, 6), P.wood, { x: 3.4, y: 2.4, z: 3.0 });
  accent.add(new BoxGeometry(1.7, 1.05, 0.06), WHITE, { x: 4.25, y: 3.9, z: 3.0 });
  accent.add(new BoxGeometry(1.7, 0.22, 0.07), WHITE, { x: 4.25, y: 3.25, z: 3.0 });
  // A second pennant on the roof ridge.
  accent.add(new BoxGeometry(0.06, 0.9, 0.06), P.wood, { y: 6.1, jitter: 0.02 });
  accent.add(new BoxGeometry(0.7, 0.5, 0.05), WHITE, { x: 0.36, y: 6.25 });

  return { body: body.build(), accent: accent.build() };
}

function buildBarracks(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(211);
  body.add(new BoxGeometry(3.4, 1.6, 2.2), P.stone, { y: 0.8, jitter: 0.05 });
  body.add(new ConeGeometry(2.7, 1.1, 4), P.roof, { y: 2.15, ry: Math.PI / 4, sx: 1.3, sz: 0.9, jitter: 0.06, smooth: false });
  body.add(new BoxGeometry(0.6, 1.1, 0.12), P.woodDark, { y: 0.55, z: 1.11 });
  // Weapon racks outside.
  body.add(new BoxGeometry(0.9, 0.08, 0.3), P.wood, { x: -2.3, y: 1.0, z: 0.5 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.1, 5), LEATHER, { x: -2.5, y: 1.45, z: 0.5, rz: 0.2 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.1, 5), LEATHER, { x: -2.1, y: 1.45, z: 0.5, rz: -0.2 });

  const accent = new ModelBuilder(212);
  accent.add(new BoxGeometry(0.9, 0.5, 0.06), WHITE, { y: 1.35, z: 1.12 });
  return { body: body.build(), accent: accent.build() };
}

function buildWall(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(213);
  body.add(new BoxGeometry(2.4, 1.5, 0.5), P.stone, { y: 0.75, jitter: 0.06 });
  body.add(new BoxGeometry(2.5, 0.25, 0.6), P.stoneDark, { y: 1.6, jitter: 0.05 });
  body.add(new BoxGeometry(0.3, 0.4, 0.55), P.stoneDark, { x: -0.8, y: 1.75, jitter: 0.06 });
  body.add(new BoxGeometry(0.3, 0.4, 0.55), P.stoneDark, { x: 0.8, y: 1.75, jitter: 0.06 });

  const accent = new ModelBuilder(214);
  accent.add(new BoxGeometry(0.7, 0.35, 0.06), WHITE, { y: 0.95, z: 0.28 });
  return { body: body.build(), accent: accent.build() };
}

/** A gate: twin pillars, a lintel and half-open doors between wall segments. */
function buildGate(P: Palette = PALETTES.greek): UnitModel {
  const body = new ModelBuilder(217);
  body.add(new BoxGeometry(0.55, 2.2, 0.6), P.stone, { x: -1.0, y: 1.1, jitter: 0.05 });
  body.add(new BoxGeometry(0.55, 2.2, 0.6), P.stone, { x: 1.0, y: 1.1, jitter: 0.05 });
  body.add(new BoxGeometry(2.9, 0.55, 0.7), P.stoneDark, { y: 2.35, jitter: 0.05 });
  body.add(new BoxGeometry(0.35, 0.4, 0.65), P.stoneDark, { x: -1.0, y: 2.8, jitter: 0.05 });
  body.add(new BoxGeometry(0.35, 0.4, 0.65), P.stoneDark, { x: 1.0, y: 2.8, jitter: 0.05 });
  // Half-open timber doors.
  body.add(new BoxGeometry(0.85, 1.7, 0.1), P.woodDark, { x: -0.62, y: 0.85, z: 0.1, ry: 0.5 });
  body.add(new BoxGeometry(0.85, 1.7, 0.1), P.woodDark, { x: 0.62, y: 0.85, z: 0.1, ry: -0.5 });
  const accent = new ModelBuilder(218);
  accent.add(new BoxGeometry(0.7, 0.3, 0.06), WHITE, { y: 1.65, z: 0.38 });
  return { body: body.build(), accent: accent.build() };
}

function buildTower(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(215);
  body.add(new CylinderGeometry(1.1, 1.3, 4.4, 8), P.stone, { y: 2.2, jitter: 0.04 });
  body.add(new CylinderGeometry(1.45, 1.45, 0.5, 8), P.stoneDark, { y: 4.65, jitter: 0.04 });
  body.add(new ConeGeometry(1.6, 0.9, 8), P.roof, { y: 5.35, jitter: 0.06, smooth: false });
  body.add(new BoxGeometry(0.5, 0.9, 0.1), P.woodDark, { y: 0.45, z: 1.05 });
  // Crenellations.
  for (let i = -1; i <= 1; i++) {
    body.add(new BoxGeometry(0.3, 0.35, 0.3), P.stone, { x: i * 0.7, y: 5.05, z: 0.9 });
  }

  const accent = new ModelBuilder(216);
  accent.add(new BoxGeometry(0.8, 0.45, 0.06), WHITE, { y: 3.6, z: 1.32 });
  return { body: body.build(), accent: accent.build() };
}

function buildTemple(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(217);
  body.add(new BoxGeometry(3.0, 0.5, 3.0), P.stoneDark, { y: 0.25, jitter: 0.04 });
  body.add(new BoxGeometry(2.4, 0.3, 2.4), P.stone, { y: 0.65, jitter: 0.04 });
  for (const [x, z] of [
    [-0.9, -0.9],
    [0.9, -0.9],
    [-0.9, 0.9],
    [0.9, 0.9],
  ] as const) {
    body.add(new CylinderGeometry(0.18, 0.22, 1.8, 8), P.stone, { x, y: 1.7, z, jitter: 0.04 });
  }
  body.add(new BoxGeometry(2.6, 0.3, 2.6), P.stone, { y: 2.75, jitter: 0.04 });
  body.add(new ConeGeometry(2.1, 1.0, 4), P.roof, { y: 3.3, ry: Math.PI / 4, jitter: 0.05, smooth: false });

  const accent = new ModelBuilder(218);
  accent.add(new BoxGeometry(0.8, 0.5, 0.06), WHITE, { y: 2.2, z: 1.21 });
  return { body: body.build(), accent: accent.build() };
}

function buildFortress(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(219);
  body.add(new BoxGeometry(4.0, 2.6, 3.2), P.stoneDark, { y: 1.3, jitter: 0.04 });
  body.add(new BoxGeometry(4.3, 0.4, 3.5), P.stone, { y: 2.8, jitter: 0.04 });
  body.add(new BoxGeometry(1.0, 1.4, 0.14), P.woodDark, { y: 0.7, z: 1.62 });
  for (const x of [-1.4, 1.4] as const) {
    body.add(new CylinderGeometry(0.4, 0.5, 3.4, 8), P.stone, { x, y: 1.7, jitter: 0.05 });
    body.add(new ConeGeometry(0.55, 0.5, 8), P.roof, { x, y: 3.65, jitter: 0.06, smooth: false });
  }
  body.add(new ConeGeometry(3.0, 1.2, 4), P.roof, { y: 3.4, ry: Math.PI / 4, sx: 1.1, sz: 0.8, jitter: 0.05, smooth: false });

  const accent = new ModelBuilder(220);
  accent.add(new BoxGeometry(1.2, 0.6, 0.06), WHITE, { y: 2.1, z: 1.63 });
  return { body: body.build(), accent: accent.build() };
}

function buildDock(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(221);
  // Wooden platform on piles, straddling the shore, with a small crane.
  body.add(new BoxGeometry(4.4, 0.35, 3.6), P.wood, { y: 0.35, jitter: 0.05 });
  body.add(new BoxGeometry(4.4, 0.18, 0.3), P.woodDark, { y: 0.5, z: 1.8, jitter: 0.05 });
  for (const [x, z] of [
    [-1.9, -1.5],
    [1.9, -1.5],
    [-1.9, 1.5],
    [1.9, 1.5],
  ] as const) {
    body.add(new CylinderGeometry(0.12, 0.14, 1.2, 6), P.woodDark, { x, y: -0.25, z, jitter: 0.08 });
  }
  body.add(new BoxGeometry(0.9, 0.7, 0.9), P.wood, { x: -1.2, y: 0.85, z: -0.8, jitter: 0.06 });
  body.add(new CylinderGeometry(0.05, 0.05, 2.2, 5), P.woodDark, { x: 1.4, y: 1.4, rz: 0.5 });
  body.add(new BoxGeometry(1.1, 0.08, 0.08), P.woodDark, { x: 2.0, y: 2.3, rz: 0.5 });
  // Mooring posts and a coiled rope.
  body.add(new CylinderGeometry(0.09, 0.11, 0.7, 6), P.woodDark, { x: 1.8, y: 0.8, z: 1.2 });
  body.add(new CylinderGeometry(0.14, 0.14, 0.1, 8), new Color("#c9b98a"), { x: -1.6, y: 0.58, z: 1.0, rx: Math.PI / 2 });

  const accent = new ModelBuilder(222);
  // Crane sail and a banner take the player's colour.
  accent.add(new BoxGeometry(0.9, 0.7, 0.04), WHITE, { x: 2.0, y: 1.9, rz: 0.5 });
  accent.add(new BoxGeometry(0.6, 0.4, 0.05), WHITE, { x: -1.2, y: 1.35, z: -0.35 });
  return { body: body.build(), accent: accent.build() };
}

function buildWonder(P: Palette = PALETTES.greek): UnitModel {

  const body = new ModelBuilder(223);
  // A huge stepped pyramid with a gilded top, built to impress.
  body.add(new BoxGeometry(8.0, 1.2, 8.0), P.stoneDark, { y: 0.6, jitter: 0.03 });
  body.add(new BoxGeometry(6.6, 1.2, 6.6), P.stone, { y: 1.8, jitter: 0.03 });
  body.add(new BoxGeometry(5.2, 1.2, 5.2), P.stoneDark, { y: 3.0, jitter: 0.03 });
  body.add(new BoxGeometry(3.8, 1.2, 3.8), P.stone, { y: 4.2, jitter: 0.03 });
  body.add(new ConeGeometry(2.9, 2.2, 4), P.gold, { y: 6.3, ry: Math.PI / 4, jitter: 0.04, smooth: false });
  for (const [x, z] of [
    [-3.2, -3.2],
    [3.2, -3.2],
    [-3.2, 3.2],
    [3.2, 3.2],
  ] as const) {
    body.add(new CylinderGeometry(0.22, 0.28, 2.0, 8), P.stone, { x, y: 1.0, z, jitter: 0.05 });
  }

  const accent = new ModelBuilder(224);
  // Four tall banners take the player's colour.
  for (const [x, z] of [
    [-2.6, 2.9],
    [2.6, 2.9],
    [-2.6, -2.9],
    [2.6, -2.9],
  ] as const) {
    accent.add(new CylinderGeometry(0.04, 0.04, 3.0, 5), P.woodDark, { x, y: 2.4, z });
    accent.add(new BoxGeometry(0.8, 0.55, 0.05), WHITE, { x: x + 0.42, y: 3.4, z });
  }
  return { body: body.build(), accent: accent.build() };
}

/** Builds every building model once. The result is the same on every call. */
export function buildBuildingModels(): BuildingModels {
  const e = PALETTES.egyptian;
  const n = PALETTES.norse;
  const a = PALETTES.atlantean;
  const c = PALETTES.chinese;
  const j = PALETTES.japanese;
  const z = PALETTES.aztec;
  return {
    house: buildHouse(),
    granary: buildGranary(),
    storehouse: buildStorehouse(),
    farm: buildFarm(),
    townCenter: buildTownCenter(),
    barracks: buildBarracks(),
    wall: buildWall(),
    gate: buildGate(),
    tower: buildTower(),
    temple: buildTemple(),
    fortress: buildFortress(),
    dock: buildDock(),
    wonder: buildWonder(),
    // Egyptian: sandstone and gold.
    egyptianTownCenter: buildTownCenter(e),
    egyptianHouse: buildHouse(e),
    egyptianGranary: buildGranary(e),
    egyptianStorehouse: buildStorehouse(e),
    egyptianLumberCamp: buildStorehouse(e),
    egyptianMiningCamp: buildGranary(e),
    egyptianMarket: buildFortress(e),
    greekMarket: buildFortress(),
    norseMarket: buildFortress(n),
    atlanteanMarket: buildFortress(a),
    egyptianBarracks: buildBarracks(e),
    egyptianStable: buildBarracks(e),
    egyptianSiegeWorkshop: buildFortress(e),
    egyptianTemple: buildTemple(e),
    egyptianMonument: buildTower(e),
    egyptianMythic: buildFortress(e),
    egyptianFarm: buildFarm(e),
    egyptianWall: buildWall(e),
    egyptianGate: buildGate(e),
    egyptianTower: buildTower(e),
    egyptianDock: buildDock(e),
    egyptianWonder: buildWonder(e),
    egyptianMigdol: buildFortress(e),
    egyptianArmory: buildBarracks(e),
    // Norse: timber and thatch.
    norseTownCenter: buildTownCenter(n),
    norseHouse: buildHouse(n),
    norseGranary: buildGranary(n),
    norseStorehouse: buildStorehouse(n),
    norseBarracks: buildBarracks(n),
    norseStable: buildBarracks(n),
    norseSiegeWorkshop: buildFortress(n),
    norseTemple: buildTemple(n),
    norseMythic: buildFortress(n),
    norseFarm: buildFarm(n),
    norseWall: buildWall(n),
    norseGate: buildGate(n),
    norseTower: buildTower(n),
    norseDock: buildDock(n),
    norseWonder: buildWonder(n),
    norseHillFort: buildFortress(n),
    norseLonghouse: buildHouse(n),
    // Atlantean: white marble and bronze.
    atlanteanTownCenter: buildTownCenter(a),
    atlanteanHouse: buildHouse(a),
    atlanteanGranary: buildGranary(a),
    atlanteanStorehouse: buildStorehouse(a),
    atlanteanBarracks: buildBarracks(a),
    atlanteanStable: buildBarracks(a),
    atlanteanSiegeWorkshop: buildFortress(a),
    atlanteanTemple: buildTemple(a),
    atlanteanMythic: buildFortress(a),
    atlanteanTitanGate: buildWonder(a),
    atlanteanFarm: buildFarm(a),
    atlanteanWall: buildWall(a),
    atlanteanGate: buildGate(a),
    atlanteanTower: buildTower(a),
    atlanteanDock: buildDock(a),
    atlanteanWonder: buildWonder(a),
    atlanteanManor: buildHouse(a),
    atlanteanPalace: buildFortress(a),
    // Chinese: vermilion, gold and glazed teal tile.
    chineseTownCenter: buildTownCenter(c),
    chineseHouse: buildHouse(c),
    chineseGranary: buildGranary(c),
    chineseStorehouse: buildStorehouse(c),
    chineseFarm: buildFarm(c),
    chineseMarket: buildFortress(c),
    chineseBarracks: buildBarracks(c),
    chineseStable: buildBarracks(c),
    chineseSiegeWorkshop: buildFortress(c),
    chineseTemple: buildTemple(c),
    chineseMythic: buildFortress(c),
    chineseWall: buildWall(c),
    chineseGate: buildGate(c),
    chineseTower: buildTower(c),
    chineseDock: buildDock(c),
    chineseWonder: buildWonder(c),
    // Japanese: indigo tile and vermilion shrine trim.
    japaneseTownCenter: buildTownCenter(j),
    japaneseHouse: buildHouse(j),
    japaneseGranary: buildGranary(j),
    japaneseStorehouse: buildStorehouse(j),
    japaneseFarm: buildFarm(j),
    japaneseMarket: buildFortress(j),
    japaneseBarracks: buildBarracks(j),
    japaneseStable: buildBarracks(j),
    japaneseSiegeWorkshop: buildFortress(j),
    japaneseTemple: buildTemple(j),
    japaneseMythic: buildFortress(j),
    japaneseWall: buildWall(j),
    japaneseGate: buildGate(j),
    japaneseTower: buildTower(j),
    japaneseDock: buildDock(j),
    japaneseWonder: buildWonder(j),
    // Aztec: obsidian stone, jade trim and red roofs.
    aztecTownCenter: buildTownCenter(z),
    aztecHouse: buildHouse(z),
    aztecGranary: buildGranary(z),
    aztecStorehouse: buildStorehouse(z),
    aztecFarm: buildFarm(z),
    aztecMarket: buildFortress(z),
    aztecBarracks: buildBarracks(z),
    aztecStable: buildBarracks(z),
    aztecSiegeWorkshop: buildFortress(z),
    aztecTemple: buildTemple(z),
    aztecMythic: buildFortress(z),
    aztecWall: buildWall(z),
    aztecGate: buildGate(z),
    aztecTower: buildTower(z),
    aztecDock: buildDock(z),
    aztecWonder: buildWonder(z),
  };
}
