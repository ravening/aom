/**
 * Unit models, built in code from simple shapes and merged into two geometries
 * per unit: "body" (its own colours) and "accent" (white parts that take the
 * player's colour). Figures have separate heads, bodies, arms, legs and
 * weapons so each unit type can be told apart at the normal zoom level.
 */
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, IcosahedronGeometry, SphereGeometry } from "three";
import { ModelBuilder } from "./nature";

export interface UnitModel {
  readonly body: BufferGeometry;
  /** White-coloured parts (tunic, cloak, banner) that get the player colour. */
  readonly accent: BufferGeometry;
}

export type UnitModels = Record<string, UnitModel>;

const HELMET = new Color("#b8bcc4");
const SHIELD = new Color("#8c6a3a");

const SKIN = new Color("#d9a878");
const SKIN_DARK = new Color("#b9835a");
const HAIR = new Color("#4a3220");
const LEATHER = new Color("#7a5a36");
const WOOD_DARK = new Color("#5f4527");
const WHITE = new Color("#ffffff");

/** A villager: legs with feet, tunic, belt, arms with hands, head, hair and a tool, about 1.9 units tall. */
function buildVillager(): UnitModel {
  const body = new ModelBuilder(101);
  // Legs and bare feet.
  for (const side of [-1, 1]) {
    body.add(new CylinderGeometry(0.075, 0.1, 0.5, 7), SKIN, { x: side * 0.12, y: 0.3, jitter: 0.06 });
    body.add(new BoxGeometry(0.16, 0.09, 0.24), LEATHER, { x: side * 0.12, y: 0.06, z: 0.04, jitter: 0.05 });
  }
  // Torso and shoulders.
  body.add(new CylinderGeometry(0.17, 0.22, 0.46, 8), LEATHER, { y: 0.98, jitter: 0.08 });
  body.add(new SphereGeometry(0.2, 8, 6), LEATHER, { y: 1.16, sy: 0.55, jitter: 0.06 });
  // Arms: upper arm, forearm and hand.
  for (const side of [-1, 1]) {
    body.add(new CylinderGeometry(0.055, 0.065, 0.3, 6), SKIN, { x: side * 0.26, y: 1.08, rz: side * 0.28, jitter: 0.06 });
    body.add(new CylinderGeometry(0.045, 0.055, 0.28, 6), SKIN, { x: side * 0.32, y: 0.84, rz: side * 0.1, jitter: 0.06 });
    body.add(new SphereGeometry(0.06, 6, 5), SKIN_DARK, { x: side * 0.33, y: 0.72, jitter: 0.05 });
  }
  // Neck, head, hair and a short beard.
  body.add(new CylinderGeometry(0.07, 0.08, 0.12, 6), SKIN_DARK, { y: 1.3, jitter: 0.05 });
  body.add(new SphereGeometry(0.21, 12, 10), SKIN, { y: 1.47, jitter: 0.04 });
  body.add(new SphereGeometry(0.22, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), HAIR, { y: 1.51, jitter: 0.05 });
  body.add(new SphereGeometry(0.13, 8, 5, 0, Math.PI, Math.PI * 0.55, Math.PI * 0.35), HAIR, { y: 1.4, z: 0.14, rx: 0.2, jitter: 0.05 });
  // A farm tool resting on the shoulder: handle and iron head.
  body.add(new CylinderGeometry(0.022, 0.022, 0.9, 5), WOOD_DARK, { x: 0.3, y: 1.25, rz: 0.55, jitter: 0.05 });
  body.add(new BoxGeometry(0.16, 0.08, 0.05), HELMET, { x: 0.52, y: 1.6, rz: 0.55, jitter: 0.05 });

  const accent = new ModelBuilder(102);
  // The knee-length tunic takes the player's colour.
  accent.add(new CylinderGeometry(0.2, 0.27, 0.36, 9), WHITE, { y: 0.75, jitter: 0.03 });
  // A leather belt over it.
  accent.add(new CylinderGeometry(0.225, 0.235, 0.08, 9), LEATHER, { y: 0.92, jitter: 0.03 });
  // A small shoulder strap.
  accent.add(new BoxGeometry(0.36, 0.07, 0.09), WHITE, { y: 1.14, rz: 0.5, jitter: 0.03 });

  return { body: body.build(), accent: accent.build() };
}

/** A Kataskopos scout on a horse, about 2.6 units tall, with a spear. */
function buildScout(): UnitModel {
  const body = new ModelBuilder(103);
  const horseBrown = new Color("#8a6238");
  const horseDark = new Color("#6e4c2b");
  // Horse body, neck, head, legs and tail.
  body.add(new SphereGeometry(0.55, 10, 8), horseBrown, { y: 1.05, sx: 1.5, sy: 0.95, sz: 0.95, jitter: 0.06 });
  body.add(new CylinderGeometry(0.16, 0.24, 0.7, 7), horseBrown, { x: 0.62, y: 1.5, rz: -0.7, jitter: 0.06 });
  body.add(new BoxGeometry(0.55, 0.24, 0.22), horseBrown, { x: 0.92, y: 1.78, jitter: 0.06 });
  body.add(new SphereGeometry(0.13, 7, 6), horseDark, { x: 1.12, y: 1.82, jitter: 0.05 });
  const legY = 0.42;
  for (const [x, z] of [
    [0.45, 0.22],
    [0.45, -0.22],
    [-0.45, 0.22],
    [-0.45, -0.22],
  ] as const) {
    body.add(new CylinderGeometry(0.07, 0.08, 0.85, 6), horseDark, { x, y: legY, z, jitter: 0.06 });
  }
  body.add(new CylinderGeometry(0.05, 0.02, 0.5, 5), horseDark, { x: -0.82, y: 1.15, rz: 0.4, jitter: 0.08 });
  // Rider: legs, torso, arms, head, spear.
  body.add(new BoxGeometry(0.34, 0.2, 0.3), LEATHER, { y: 1.55, jitter: 0.05 });
  body.add(new CylinderGeometry(0.18, 0.22, 0.5, 8), SKIN_DARK, { y: 1.95, jitter: 0.06 });
  body.add(new CylinderGeometry(0.05, 0.06, 0.45, 6), SKIN, { x: 0.3, y: 2.0, rz: -0.5, jitter: 0.06 });
  body.add(new SphereGeometry(0.16, 9, 7), SKIN, { y: 2.32, jitter: 0.04 });
  body.add(new SphereGeometry(0.17, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), HAIR, { y: 2.36, jitter: 0.05 });
  body.add(new CylinderGeometry(0.02, 0.02, 1.6, 5), LEATHER, { x: 0.42, y: 1.9, rz: -0.35, jitter: 0.05 });
  body.add(new ConeGeometry(0.05, 0.18, 5), new Color("#c8ccd4"), { x: 0.68, y: 2.55, rz: -0.35 });

  const accent = new ModelBuilder(104);
  // Rider's cloak takes the player's colour.
  accent.add(new CylinderGeometry(0.24, 0.34, 0.55, 8), WHITE, { y: 1.85, jitter: 0.03 });
  // Horse's caparison stripe.
  accent.add(new BoxGeometry(0.9, 0.12, 0.06), WHITE, { x: 0.05, y: 1.15, z: 0.56, jitter: 0.03 });
  accent.add(new BoxGeometry(0.9, 0.12, 0.06), WHITE, { x: 0.05, y: 1.15, z: -0.56, jitter: 0.03 });

  return { body: body.build(), accent: accent.build() };
}

/** A deer: slim body, long neck, antlers and four legs. */
function buildDeer(): UnitModel {
  const body = new ModelBuilder(105);
  const coat = new Color("#9a6b42");
  const coatDark = new Color("#7d5433");
  body.add(new SphereGeometry(0.5, 9, 7), coat, { y: 0.95, sx: 1.6, sy: 0.85, sz: 0.8, jitter: 0.06 });
  body.add(new CylinderGeometry(0.1, 0.15, 0.6, 6), coat, { x: 0.62, y: 1.25, rz: -0.6, jitter: 0.06 });
  body.add(new BoxGeometry(0.42, 0.18, 0.16), coat, { x: 0.9, y: 1.5, jitter: 0.05 });
  body.add(new CylinderGeometry(0.03, 0.02, 0.35, 5), coatDark, { x: 0.82, y: 1.75, rz: -0.5 });
  body.add(new CylinderGeometry(0.03, 0.02, 0.35, 5), coatDark, { x: 1.0, y: 1.75, rz: 0.5 });
  for (const [x, z] of [
    [0.4, 0.18],
    [0.4, -0.18],
    [-0.42, 0.18],
    [-0.42, -0.18],
  ] as const) {
    body.add(new CylinderGeometry(0.05, 0.06, 0.9, 5), coatDark, { x, y: 0.45, z, jitter: 0.06 });
  }
  body.add(new CylinderGeometry(0.05, 0.02, 0.35, 5), coatDark, { x: -0.8, y: 1.0, rz: 0.4 });

  const accent = new ModelBuilder(106);
  accent.add(new BoxGeometry(0.3, 0.12, 0.05), WHITE, { x: 0.1, y: 1.05, z: 0.52 });
  return { body: body.build(), accent: accent.build() };
}

/** A goat: stocky body, horns, beard and short legs (the GOATUNHEIM goat). */
function buildGoat(): UnitModel {
  const body = new ModelBuilder(107);
  const coat = new Color("#d8d2c4");
  const coatDark = new Color("#b8b0a0");
  body.add(new SphereGeometry(0.42, 9, 7), coat, { y: 0.7, sx: 1.4, sy: 0.85, sz: 0.8, jitter: 0.06 });
  body.add(new CylinderGeometry(0.12, 0.16, 0.45, 6), coat, { x: 0.5, y: 0.95, rz: -0.7, jitter: 0.06 });
  body.add(new SphereGeometry(0.16, 8, 6), coat, { x: 0.72, y: 1.12, jitter: 0.05 });
  body.add(new CylinderGeometry(0.02, 0.015, 0.28, 5), coatDark, { x: 0.68, y: 1.32, rz: -0.6 });
  body.add(new CylinderGeometry(0.02, 0.015, 0.28, 5), coatDark, { x: 0.8, y: 1.32, rz: 0.6 });
  body.add(new SphereGeometry(0.05, 6, 5), coatDark, { x: 0.78, y: 1.0 });
  for (const [x, z] of [
    [0.3, 0.15],
    [0.3, -0.15],
    [-0.32, 0.15],
    [-0.32, -0.15],
  ] as const) {
    body.add(new CylinderGeometry(0.045, 0.05, 0.55, 5), coatDark, { x, y: 0.28, z, jitter: 0.06 });
  }

  const accent = new ModelBuilder(108);
  accent.add(new BoxGeometry(0.26, 0.1, 0.05), WHITE, { x: 0.05, y: 0.78, z: 0.44 });
  return { body: body.build(), accent: accent.build() };
}

/** Shared humanoid legs and head for the soldiers. */
function addHumanoid(builder: ModelBuilder, torso: Color, skin = SKIN): void {
  builder.add(new CylinderGeometry(0.09, 0.11, 0.55, 6), SKIN_DARK, { x: -0.13, y: 0.28, jitter: 0.06 });
  builder.add(new CylinderGeometry(0.09, 0.11, 0.55, 6), SKIN_DARK, { x: 0.13, y: 0.28, jitter: 0.06 });
  builder.add(new CylinderGeometry(0.2, 0.26, 0.62, 8), torso, { y: 0.86, jitter: 0.08 });
  builder.add(new SphereGeometry(0.19, 10, 8), skin, { y: 1.42, jitter: 0.04 });
  builder.add(new SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), HAIR, { y: 1.46, jitter: 0.05 });
}

/** A hoplite: bronze cuirass, helmet with crest, round shield and spear. */
function buildHoplite(): UnitModel {
  const body = new ModelBuilder(111);
  const bronze = new Color("#b0813c");
  addHumanoid(body, bronze);
  body.add(new SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 1.5, jitter: 0.04 });
  body.add(new CylinderGeometry(0.02, 0.02, 0.5, 5), new Color("#c94f4f"), { y: 1.85, jitter: 0.05 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.7, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3, jitter: 0.05 });
  body.add(new ConeGeometry(0.05, 0.2, 5), HELMET, { x: 0.55, y: 1.85, rz: -0.3 });
  // Round shield on the left arm.
  body.add(new CylinderGeometry(0.42, 0.42, 0.08, 12), SHIELD, { x: -0.42, y: 1.05, rz: Math.PI / 2, jitter: 0.05 });
  body.add(new SphereGeometry(0.09, 8, 6), HELMET, { x: -0.5, y: 1.05 });

  const accent = new ModelBuilder(112);
  accent.add(new CylinderGeometry(0.23, 0.29, 0.4, 8), WHITE, { y: 0.92, jitter: 0.03 });
  return { body: body.build(), accent: accent.build() };
}

/** A toxotes: light tunic, bow and a quiver of arrows. */
function buildToxotes(): UnitModel {
  const body = new ModelBuilder(113);
  const tunic = new Color("#7a8a5a");
  addHumanoid(body, tunic);
  // Bow: a curved arc approximated by two angled sticks.
  body.add(new CylinderGeometry(0.03, 0.03, 1.5, 5), WOOD_DARK, { x: 0.35, y: 1.1, rz: -0.35, jitter: 0.05 });
  body.add(new CylinderGeometry(0.02, 0.02, 1.4, 4), new Color("#d8d2c4"), { x: 0.44, y: 1.1, rz: -0.35 });
  body.add(new BoxGeometry(0.12, 0.4, 0.06), LEATHER, { x: -0.28, y: 1.15, rz: 0.2 });

  const accent = new ModelBuilder(114);
  accent.add(new CylinderGeometry(0.21, 0.27, 0.45, 8), WHITE, { y: 0.85, jitter: 0.03 });
  return { body: body.build(), accent: accent.build() };
}

/** A hippeus: cavalry on a horse with a lance. */
function buildHippeus(): UnitModel {
  const body = new ModelBuilder(115);
  const horseBrown = new Color("#6e4c2b");
  body.add(new SphereGeometry(0.55, 10, 8), horseBrown, { y: 1.05, sx: 1.5, sy: 0.95, sz: 0.95, jitter: 0.06 });
  body.add(new CylinderGeometry(0.16, 0.24, 0.7, 7), horseBrown, { x: 0.62, y: 1.5, rz: -0.7, jitter: 0.06 });
  body.add(new BoxGeometry(0.55, 0.24, 0.22), horseBrown, { x: 0.92, y: 1.78, jitter: 0.06 });
  for (const [x, z] of [
    [0.45, 0.22],
    [0.45, -0.22],
    [-0.45, 0.22],
    [-0.45, -0.22],
  ] as const) {
    body.add(new CylinderGeometry(0.07, 0.08, 0.85, 6), new Color("#54371e"), { x, y: 0.42, z, jitter: 0.06 });
  }
  // Rider with helmet and a couched lance.
  body.add(new CylinderGeometry(0.18, 0.22, 0.5, 8), new Color("#b0813c"), { y: 1.95, jitter: 0.06 });
  body.add(new SphereGeometry(0.16, 9, 7), SKIN, { y: 2.32, jitter: 0.04 });
  body.add(new SphereGeometry(0.18, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 2.36 });
  body.add(new CylinderGeometry(0.03, 0.03, 2.2, 5), LEATHER, { x: 0.5, y: 1.7, rz: -1.2, jitter: 0.05 });
  body.add(new ConeGeometry(0.05, 0.2, 5), HELMET, { x: 1.35, y: 2.05, rz: -1.2 });

  const accent = new ModelBuilder(116);
  accent.add(new CylinderGeometry(0.24, 0.34, 0.55, 8), WHITE, { y: 1.85, jitter: 0.03 });
  return { body: body.build(), accent: accent.build() };
}

/** Small cheat creatures: chicken, monkey, hippo, forkboy, bear, dog. */
function buildChicken(): UnitModel {
  const body = new ModelBuilder(117);
  const white = new Color("#f0ead8");
  body.add(new SphereGeometry(0.28, 8, 6), white, { y: 0.35, sx: 1.1, sy: 0.95, sz: 0.9, jitter: 0.08 });
  body.add(new SphereGeometry(0.14, 7, 5), white, { x: 0.25, y: 0.62, jitter: 0.06 });
  body.add(new ConeGeometry(0.05, 0.12, 5), new Color("#e07030"), { x: 0.38, y: 0.62 });
  body.add(new CylinderGeometry(0.015, 0.015, 0.18, 4), new Color("#e07030"), { x: 0.3, y: 0.28, z: 0.05 });
  body.add(new CylinderGeometry(0.015, 0.015, 0.18, 4), new Color("#e07030"), { x: 0.3, y: 0.28, z: -0.05 });
  const accent = new ModelBuilder(118);
  accent.add(new ConeGeometry(0.09, 0.16, 5), new Color("#c92f2f"), { x: 0.25, y: 0.78, jitter: 0.06 });
  return { body: body.build(), accent: accent.build() };
}

function buildMonkey(): UnitModel {
  const body = new ModelBuilder(119);
  const brown = new Color("#7a5230");
  body.add(new SphereGeometry(0.22, 8, 6), brown, { y: 0.45, jitter: 0.08 });
  body.add(new SphereGeometry(0.15, 7, 5), new Color("#d9b48a"), { y: 0.72, jitter: 0.06 });
  body.add(new SphereGeometry(0.06, 6, 5), brown, { x: -0.12, y: 0.78 });
  body.add(new SphereGeometry(0.06, 6, 5), brown, { x: 0.12, y: 0.78 });
  body.add(new CylinderGeometry(0.05, 0.03, 0.4, 5), brown, { x: -0.28, y: 0.45, rz: 0.5 });
  const accent = new ModelBuilder(120);
  accent.add(new SphereGeometry(0.1, 6, 5), WHITE, { y: 0.72, jitter: 0.05 });
  return { body: body.build(), accent: accent.build() };
}

function buildHippo(): UnitModel {
  const body = new ModelBuilder(121);
  const purple = new Color("#8a4fc9");
  body.add(new SphereGeometry(0.7, 10, 8), purple, { y: 1.2, sx: 1.3, sy: 0.9, sz: 1.1, jitter: 0.05 });
  body.add(new SphereGeometry(0.45, 9, 7), purple, { x: 0.75, y: 1.35, jitter: 0.05 });
  body.add(new SphereGeometry(0.06, 5, 4), new Color("#241a30"), { x: 1.05, y: 1.45 });
  body.add(new CylinderGeometry(0.12, 0.1, 0.4, 6), purple, { x: -0.35, y: 0.7 });
  body.add(new CylinderGeometry(0.12, 0.1, 0.4, 6), purple, { x: 0.35, y: 0.7 });
  // Little wings.
  body.add(new BoxGeometry(0.5, 0.05, 0.3), new Color("#e8e0f5"), { x: -0.2, y: 1.9, z: 0.4, rz: 0.3 });
  body.add(new BoxGeometry(0.5, 0.05, 0.3), new Color("#e8e0f5"), { x: -0.2, y: 1.9, z: -0.4, rz: -0.3 });
  const accent = new ModelBuilder(122);
  accent.add(new SphereGeometry(0.2, 7, 5), WHITE, { x: 0.95, y: 1.25 });
  return { body: body.build(), accent: accent.build() };
}

function buildForkboy(): UnitModel {
  const body = new ModelBuilder(123);
  addHumanoid(body, new Color("#4a6a8a"));
  // The fork.
  body.add(new CylinderGeometry(0.03, 0.03, 1.6, 5), new Color("#c8ccd4"), { x: 0.35, y: 1.2, rz: -0.2 });
  body.add(new BoxGeometry(0.06, 0.35, 0.03), new Color("#c8ccd4"), { x: 0.5, y: 1.95 });
  body.add(new CylinderGeometry(0.05, 0.05, 0.12, 6), new Color("#c8ccd4"), { x: 0.5, y: 1.85 });
  const accent = new ModelBuilder(124);
  accent.add(new CylinderGeometry(0.21, 0.27, 0.4, 8), WHITE, { y: 0.9, jitter: 0.03 });
  return { body: body.build(), accent: accent.build() };
}

function buildBear(): UnitModel {
  const body = new ModelBuilder(125);
  const fur = new Color("#5a4632");
  body.add(new SphereGeometry(0.55, 9, 7), fur, { y: 0.75, sx: 1.45, sy: 1.0, sz: 1.15, jitter: 0.07 });
  body.add(new SphereGeometry(0.3, 8, 6), fur, { x: 0.62, y: 1.15, jitter: 0.06 });
  body.add(new SphereGeometry(0.1, 6, 5), fur, { x: 0.5, y: 1.38 });
  body.add(new SphereGeometry(0.1, 6, 5), fur, { x: 0.72, y: 1.38 });
  body.add(new SphereGeometry(0.07, 5, 4), new Color("#241a12"), { x: 0.88, y: 1.15 });
  for (const [x, z] of [
    [0.35, 0.25],
    [0.35, -0.25],
    [-0.35, 0.25],
    [-0.35, -0.25],
  ] as const) {
    body.add(new CylinderGeometry(0.09, 0.1, 0.55, 6), fur, { x, y: 0.28, z });
  }
  const accent = new ModelBuilder(126);
  // The laser eyes.
  accent.add(new SphereGeometry(0.05, 6, 5), new Color("#ff2222"), { x: 0.85, y: 1.22, z: 0.08 });
  accent.add(new SphereGeometry(0.05, 6, 5), new Color("#ff2222"), { x: 0.85, y: 1.22, z: -0.08 });
  return { body: body.build(), accent: accent.build() };
}

function buildDog(): UnitModel {
  const body = new ModelBuilder(127);
  const fur = new Color("#a8825a");
  body.add(new SphereGeometry(0.3, 8, 6), fur, { y: 0.45, sx: 1.5, sy: 0.8, sz: 0.8, jitter: 0.08 });
  body.add(new SphereGeometry(0.18, 7, 5), fur, { x: 0.42, y: 0.65, jitter: 0.06 });
  body.add(new BoxGeometry(0.14, 0.12, 0.12), fur, { x: 0.58, y: 0.58 });
  for (const [x, z] of [
    [0.2, 0.14],
    [0.2, -0.14],
    [-0.22, 0.14],
    [-0.22, -0.14],
  ] as const) {
    body.add(new CylinderGeometry(0.04, 0.045, 0.35, 5), fur, { x, y: 0.18, z });
  }
  body.add(new CylinderGeometry(0.04, 0.02, 0.3, 5), fur, { x: -0.45, y: 0.55, rz: 0.6 });
  const accent = new ModelBuilder(128);
  accent.add(new BoxGeometry(0.34, 0.08, 0.06), WHITE, { y: 0.55, z: 0.3 });
  return { body: body.build(), accent: accent.build() };
}

/** A minotaur: hulking humanoid with horns and an axe. */
function buildMinotaur(): UnitModel {
  const body = new ModelBuilder(131);
  const hide = new Color("#6e4a3a");
  addHumanoid(body, hide);
  body.add(new CylinderGeometry(0.06, 0.03, 0.5, 5), new Color("#e8e0cc"), { x: -0.28, y: 1.62, rz: 0.7 });
  body.add(new CylinderGeometry(0.06, 0.03, 0.5, 5), new Color("#e8e0cc"), { x: 0.28, y: 1.62, rz: -0.7 });
  body.add(new CylinderGeometry(0.05, 0.05, 1.9, 6), LEATHER, { x: 0.42, y: 1.0, rz: -0.4 });
  body.add(new BoxGeometry(0.35, 0.5, 0.08), HELMET, { x: 0.62, y: 1.85, rz: -0.4 });
  const accent = new ModelBuilder(132);
  accent.add(new CylinderGeometry(0.26, 0.32, 0.5, 8), WHITE, { y: 0.9, jitter: 0.03 });
  return { body: body.build(), accent: accent.build() };
}

/** A centaur: horse body with a humanoid torso and a bow. */
function buildCentaur(): UnitModel {
  const body = new ModelBuilder(133);
  const horse = new Color("#7a5230");
  body.add(new SphereGeometry(0.55, 10, 8), horse, { y: 1.0, sx: 1.5, sy: 0.9, sz: 0.9, jitter: 0.06 });
  for (const [x, z] of [
    [0.45, 0.2],
    [0.45, -0.2],
    [-0.45, 0.2],
    [-0.45, -0.2],
  ] as const) {
    body.add(new CylinderGeometry(0.07, 0.08, 0.85, 6), new Color("#54371e"), { x, y: 0.42, z, jitter: 0.06 });
  }
  body.add(new CylinderGeometry(0.19, 0.24, 0.6, 8), new Color("#d9a878"), { y: 1.55, jitter: 0.06 });
  body.add(new SphereGeometry(0.18, 9, 7), new Color("#d9a878"), { y: 1.95, jitter: 0.05 });
  body.add(new SphereGeometry(0.19, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), HAIR, { y: 1.99 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.4, 5), WOOD_DARK, { x: 0.35, y: 1.5, rz: -0.35 });
  const accent = new ModelBuilder(134);
  accent.add(new CylinderGeometry(0.23, 0.28, 0.4, 8), WHITE, { y: 1.5, jitter: 0.03 });
  return { body: body.build(), accent: accent.build() };
}

/** A cyclops: one big eye, horns and a club. */
function buildCyclops(): UnitModel {
  const body = new ModelBuilder(135);
  const skin = new Color("#8a9a6a");
  addHumanoid(body, skin);
  // One big eye instead of a normal head.
  body.add(new SphereGeometry(0.3, 10, 8), skin, { y: 1.5, jitter: 0.04 });
  body.add(new SphereGeometry(0.11, 8, 6), new Color("#f0ead8"), { y: 1.52, z: 0.22 });
  body.add(new SphereGeometry(0.05, 6, 5), new Color("#241a12"), { y: 1.52, z: 0.32 });
  body.add(new CylinderGeometry(0.07, 0.03, 0.45, 5), new Color("#e8e0cc"), { x: -0.32, y: 1.78, rz: 0.8 });
  body.add(new CylinderGeometry(0.07, 0.03, 0.45, 5), new Color("#e8e0cc"), { x: 0.32, y: 1.78, rz: -0.8 });
  body.add(new CylinderGeometry(0.09, 0.14, 1.8, 7), WOOD_DARK, { x: 0.45, y: 1.0, rz: -0.5, jitter: 0.08 });
  const accent = new ModelBuilder(136);
  accent.add(new CylinderGeometry(0.27, 0.33, 0.5, 8), WHITE, { y: 0.9, jitter: 0.03 });
  return { body: body.build(), accent: accent.build() };
}

/** Jason, the hero: like a hoplite with a golden cape. */
function buildJason(): UnitModel {
  const body = new ModelBuilder(137);
  addHumanoid(body, new Color("#b0813c"));
  body.add(new SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 1.5, jitter: 0.04 });
  body.add(new CylinderGeometry(0.03, 0.03, 2.0, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  body.add(new ConeGeometry(0.05, 0.2, 5), HELMET, { x: 0.56, y: 2.05, rz: -0.3 });
  body.add(new CylinderGeometry(0.42, 0.42, 0.08, 12), SHIELD, { x: -0.42, y: 1.05, rz: Math.PI / 2, jitter: 0.05 });
  const accent = new ModelBuilder(138);
  // The golden cape takes the player's colour.
  accent.add(new BoxGeometry(0.55, 0.9, 0.06), WHITE, { y: 1.05, z: -0.26, rz: 0.12, jitter: 0.03 });
  accent.add(new CylinderGeometry(0.23, 0.29, 0.4, 8), WHITE, { y: 0.92, jitter: 0.02 });
  return { body: body.build(), accent: accent.build() };
}

/** Shared ship hull: a keel, a deck and a stern post. */
function addShipHull(body: ModelBuilder, wood: Color, dark: Color, sail: boolean, sailAccent: ModelBuilder | null): void {
  body.add(new BoxGeometry(0.9, 0.25, 3.4), dark, { y: 0.15, jitter: 0.06 });
  body.add(new BoxGeometry(0.75, 0.22, 3.0), wood, { y: 0.32, jitter: 0.06 });
  body.add(new BoxGeometry(0.5, 0.5, 0.5), dark, { x: 0, y: 0.5, z: -1.7 });
  body.add(new BoxGeometry(0.5, 0.45, 0.45), dark, { x: 0, y: 0.45, z: 1.7 });
  if (sail) {
    body.add(new CylinderGeometry(0.05, 0.05, 2.6, 6), dark, { y: 1.6 });
    if (sailAccent) sailAccent.add(new BoxGeometry(1.5, 1.3, 0.05), WHITE, { y: 1.7 });
  }
}

/** A small fishing ship with a cabin and a net. */
function buildFishingShip(): UnitModel {
  const body = new ModelBuilder(141);
  const wood = new Color("#8a6238");
  const dark = new Color("#5f4527");
  addShipHull(body, wood, dark, false, null);
  body.add(new BoxGeometry(0.6, 0.5, 0.7), wood, { y: 0.65, z: -0.3, jitter: 0.06 });
  body.add(new BoxGeometry(0.5, 0.35, 0.4), new Color("#c9b98a"), { x: 0.2, y: 0.6, z: 0.9, jitter: 0.08 });
  const accent = new ModelBuilder(142);
  accent.add(new BoxGeometry(0.5, 0.3, 0.04), WHITE, { y: 0.75, z: -0.66 });
  return { body: body.build(), accent: accent.build() };
}

/** A transport ship: a broad deck with a canopy for the cargo. */
function buildTransport(): UnitModel {
  const body = new ModelBuilder(143);
  const wood = new Color("#7a5a36");
  const dark = new Color("#54371e");
  addShipHull(body, wood, dark, false, null);
  body.add(new BoxGeometry(0.8, 0.3, 1.8), wood, { y: 0.5, jitter: 0.05 });
  body.add(new BoxGeometry(0.55, 0.5, 0.55), dark, { x: 0, y: 0.85, z: 0.2 });
  const accent = new ModelBuilder(144);
  accent.add(new BoxGeometry(0.6, 0.4, 0.05), WHITE, { y: 0.95, z: -0.6 });
  return { body: body.build(), accent: accent.build() };
}

/** A trireme: a sleek warship with a bronze ram and a sail. */
function buildTrireme(): UnitModel {
  const body = new ModelBuilder(145);
  const wood = new Color("#8a6238");
  const dark = new Color("#5f4527");
  addShipHull(body, wood, dark, true, null);
  body.add(new ConeGeometry(0.09, 0.7, 6), new Color("#b0813c"), { y: 0.35, z: 2.1, rx: Math.PI / 2 });
  // Oars.
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 4; i++) {
      body.add(new CylinderGeometry(0.025, 0.025, 1.1, 4), dark, { x: side * 0.8, y: 0.3, z: -1.0 + i * 0.65, rz: side * 1.35 });
    }
  }
  const accent = new ModelBuilder(146);
  accent.add(new BoxGeometry(1.3, 1.1, 0.05), WHITE, { y: 1.65 });
  return { body: body.build(), accent: accent.build() };
}

/** A pentekonter: a ramming ship with a reinforced bow. */
function buildPentekonter(): UnitModel {
  const body = new ModelBuilder(147);
  const wood = new Color("#6e4c2b");
  const dark = new Color("#4a3320");
  addShipHull(body, wood, dark, true, null);
  // A big bronze ram.
  body.add(new BoxGeometry(0.3, 0.3, 0.9), new Color("#b0813c"), { y: 0.2, z: 2.2 });
  body.add(new ConeGeometry(0.18, 0.5, 6), new Color("#b0813c"), { y: 0.2, z: 2.75, rx: Math.PI / 2 });
  const accent = new ModelBuilder(148);
  accent.add(new BoxGeometry(1.2, 1.0, 0.05), WHITE, { y: 1.6 });
  return { body: body.build(), accent: accent.build() };
}

/** A juggernaut: a huge siege ship with a ballista on deck. */
function buildJuggernaut(): UnitModel {
  const body = new ModelBuilder(149);
  const wood = new Color("#54371e");
  const dark = new Color("#3d2817");
  addShipHull(body, wood, dark, true, null);
  body.add(new BoxGeometry(1.0, 0.4, 1.4), wood, { y: 0.55, jitter: 0.05 });
  // Ballista: two arms and a bolt.
  body.add(new CylinderGeometry(0.06, 0.06, 1.2, 6), dark, { x: -0.35, y: 1.0, rz: 0.5 });
  body.add(new CylinderGeometry(0.06, 0.06, 1.2, 6), dark, { x: 0.35, y: 1.0, rz: -0.5 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.0, 5), new Color("#c8ccd4"), { y: 1.05, z: 0.4, rx: Math.PI / 2 - 0.2 });
  const accent = new ModelBuilder(150);
  accent.add(new BoxGeometry(1.4, 1.2, 0.05), WHITE, { y: 1.7 });
  return { body: body.build(), accent: accent.build() };
}

/** A raven: Odin's flying scout, built nose-first along +Z like the humanoids. */
function buildRaven(): UnitModel {
  const body = new ModelBuilder(153);
  const black = new Color("#23232e");
  const wing = new Color("#34343f");
  // Body along Z (head at +Z), broad wings along X, wedge tail at -Z.
  body.add(new SphereGeometry(0.3, 9, 7), black, { y: 0.55, sx: 0.85, sy: 0.75, sz: 1.6, jitter: 0.05 });
  body.add(new SphereGeometry(0.18, 8, 6), black, { y: 0.68, z: 0.42, jitter: 0.04 });
  body.add(new ConeGeometry(0.07, 0.3, 6), new Color("#8a8a7a"), { y: 0.66, z: 0.66, rx: Math.PI / 2 });
  body.add(new BoxGeometry(1.7, 0.05, 0.55), wing, { y: 0.66, x: -0.85, rz: 0.18 });
  body.add(new BoxGeometry(1.7, 0.05, 0.55), wing, { y: 0.66, x: 0.85, rz: -0.18 });
  body.add(new BoxGeometry(0.42, 0.04, 0.5), wing, { y: 0.52, z: -0.55, rx: 0.15 });
  const accent = new ModelBuilder(154);
  accent.add(new BoxGeometry(0.3, 0.06, 0.3), WHITE, { y: 0.72, z: 0.05 });
  return { body: body.build(), accent: accent.build() };
}

/** A pegasus: a white winged horse. */
function buildPegasus(): UnitModel {
  const body = new ModelBuilder(151);
  const white = new Color("#e8e4da");
  const wing = new Color("#f6f2e8");
  body.add(new SphereGeometry(0.55, 10, 8), white, { y: 1.35, sx: 1.5, sy: 0.9, sz: 0.9, jitter: 0.05 });
  body.add(new CylinderGeometry(0.16, 0.24, 0.7, 7), white, { x: 0.62, y: 1.8, rz: -0.7, jitter: 0.05 });
  body.add(new BoxGeometry(0.5, 0.24, 0.22), white, { x: 0.9, y: 2.05, jitter: 0.05 });
  body.add(new SphereGeometry(0.14, 7, 6), white, { x: 1.1, y: 2.1 });
  for (const [x, z] of [
    [0.45, 0.22],
    [0.45, -0.22],
    [-0.45, 0.22],
    [-0.45, -0.22],
  ] as const) {
    body.add(new CylinderGeometry(0.06, 0.07, 1.0, 6), white, { x, y: 0.5, z, jitter: 0.06 });
  }
  body.add(new CylinderGeometry(0.05, 0.02, 0.5, 5), white, { x: -0.8, y: 1.45, rz: 0.4 });
  // Wings.
  body.add(new BoxGeometry(1.3, 0.05, 0.7), wing, { x: -0.1, y: 1.9, z: 0.5, rz: 0.25, rx: -0.2 });
  body.add(new BoxGeometry(1.3, 0.05, 0.7), wing, { x: -0.1, y: 1.9, z: -0.5, rz: -0.25, rx: 0.2 });
  const accent = new ModelBuilder(152);
  accent.add(new BoxGeometry(0.9, 0.1, 0.05), WHITE, { x: 0.1, y: 1.42, z: 0.56 });
  return { body: body.build(), accent: accent.build() };
}


// ---- Shared helpers for the other cultures ----

function addHorseBody(body: ModelBuilder, coat: Color, dark: Color): void {
  body.add(new SphereGeometry(0.55, 10, 8), coat, { y: 1.05, sx: 1.5, sy: 0.95, sz: 0.95, jitter: 0.06 });
  body.add(new CylinderGeometry(0.16, 0.24, 0.7, 7), coat, { x: 0.62, y: 1.5, rz: -0.7, jitter: 0.06 });
  body.add(new BoxGeometry(0.55, 0.24, 0.22), coat, { x: 0.92, y: 1.78, jitter: 0.06 });
  for (const [x, z] of [[0.45, 0.22], [0.45, -0.22], [-0.45, 0.22], [-0.45, -0.22]] as const) {
    body.add(new CylinderGeometry(0.07, 0.08, 0.85, 6), dark, { x, y: 0.42, z, jitter: 0.06 });
  }
  body.add(new CylinderGeometry(0.05, 0.02, 0.5, 5), dark, { x: -0.82, y: 1.15, rz: 0.4, jitter: 0.08 });
}

function addRider(body: ModelBuilder, torso: Color, helmet = false): void {
  body.add(new BoxGeometry(0.34, 0.2, 0.3), LEATHER, { y: 1.55, jitter: 0.05 });
  body.add(new CylinderGeometry(0.18, 0.22, 0.5, 8), torso, { y: 1.95, jitter: 0.06 });
  body.add(new CylinderGeometry(0.05, 0.06, 0.45, 6), SKIN, { x: 0.3, y: 2.0, rz: -0.5, jitter: 0.06 });
  body.add(new SphereGeometry(0.16, 9, 7), SKIN, { y: 2.32, jitter: 0.04 });
  body.add(helmet
    ? new SphereGeometry(0.18, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.5)
    : new SphereGeometry(0.17, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), helmet ? HELMET : HAIR, { y: 2.36, jitter: 0.05 });
}

/** A humanoid with a culture tunic; the tunic is the accent (player colour). */
function humanoidWithTunic(seed: number, torso: Color, skin = SKIN): { body: ModelBuilder; accent: ModelBuilder } {
  const body = new ModelBuilder(seed);
  addHumanoid(body, torso, skin);
  const accent = new ModelBuilder(seed + 1);
  accent.add(new CylinderGeometry(0.22, 0.3, 0.5, 8), WHITE, { y: 0.78, jitter: 0.03 });
  return { body, accent };
}

// ---- Egyptians ----

function buildLaborer(): UnitModel {
  const { body, accent } = humanoidWithTunic(301, new Color("#c9b27e"));
  body.add(new CylinderGeometry(0.03, 0.03, 1.3, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildPharaoh(): UnitModel {
  const { body, accent } = humanoidWithTunic(303, new Color("#f2c233"));
  // The nemes headdress: gold and blue stripes.
  body.add(new SphereGeometry(0.23, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), new Color("#f2c233"), { y: 1.5 });
  body.add(new BoxGeometry(0.3, 0.35, 0.1), new Color("#3a5a8c"), { y: 1.42, z: -0.18 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.8, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  body.add(new ConeGeometry(0.05, 0.2, 5), HELMET, { x: 0.55, y: 1.95, rz: -0.3 });
  // Gold armlets.
  accent.add(new CylinderGeometry(0.09, 0.09, 0.08, 6), WHITE, { x: 0.32, y: 1.15, rz: -0.4 });
  return { body: body.build(), accent: accent.build() };
}

function buildPharaohAscended(): UnitModel {
  const m = buildPharaoh();
  return m; // same figure, brighter in play via the transform flash
}

function buildPriest(): UnitModel {
  const { body, accent } = humanoidWithTunic(305, new Color("#f6f1e3"));
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new Color("#f6f1e3"), { y: 1.5 });
  return { body: body.build(), accent: accent.build() };
}

function buildCaravan(): UnitModel {
  const body = new ModelBuilder(307);
  // A small covered cart on two wheels with a mule.
  body.add(new BoxGeometry(1.2, 0.7, 0.8), new Color("#8a6a3a"), { x: -0.3, y: 0.75, jitter: 0.06 });
  body.add(new CylinderGeometry(0.45, 0.45, 0.7, 8), new Color("#6b4f2a"), { x: -0.3, y: 1.25, jitter: 0.05 });
  for (const z of [-0.45, 0.45] as const) {
    body.add(new CylinderGeometry(0.32, 0.32, 0.1, 10), WOOD_DARK, { x: -0.3, y: 0.32, z, rx: Math.PI / 2 });
  }
  const mule = new Color("#7d6a52");
  body.add(new SphereGeometry(0.4, 9, 7), mule, { x: 0.85, y: 0.85, sx: 1.4, sy: 0.85, sz: 0.8 });
  body.add(new BoxGeometry(0.4, 0.2, 0.18), mule, { x: 1.35, y: 1.15 });
  body.add(new CylinderGeometry(0.05, 0.06, 0.7, 5), mule, { x: 0.6, y: 0.4 });
  body.add(new CylinderGeometry(0.05, 0.06, 0.7, 5), mule, { x: 1.1, y: 0.4 });
  const accent = new ModelBuilder(308);
  accent.add(new BoxGeometry(0.5, 0.3, 0.05), WHITE, { x: -0.3, y: 0.85, z: 0.41 });
  return { body: body.build(), accent: accent.build() };
}

function buildSpearman(): UnitModel {
  const { body, accent } = humanoidWithTunic(309, new Color("#b0813c"));
  body.add(new CylinderGeometry(0.025, 0.025, 2.0, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  body.add(new ConeGeometry(0.05, 0.22, 5), HELMET, { x: 0.56, y: 2.05, rz: -0.3 });
  body.add(new CylinderGeometry(0.4, 0.4, 0.08, 12), new Color("#c9973f"), { x: -0.42, y: 1.05, rz: Math.PI / 2 });
  return { body: body.build(), accent: accent.build() };
}

function buildAxeman(): UnitModel {
  const { body, accent } = humanoidWithTunic(311, new Color("#8c5a3a"));
  body.add(new CylinderGeometry(0.03, 0.03, 1.3, 5), LEATHER, { x: 0.38, y: 1.1, rz: -0.35 });
  body.add(new BoxGeometry(0.22, 0.3, 0.06), HELMET, { x: 0.55, y: 1.75, rz: -0.35 });
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 1.5 });
  return { body: body.build(), accent: accent.build() };
}

function buildMercenary(): UnitModel {
  const { body, accent } = humanoidWithTunic(313, new Color("#5a5f6a"));
  body.add(new CylinderGeometry(0.03, 0.03, 1.7, 5), LEATHER, { x: 0.36, y: 1.1, rz: -0.3 });
  body.add(new ConeGeometry(0.05, 0.2, 5), HELMET, { x: 0.56, y: 1.85, rz: -0.3 });
  body.add(new CylinderGeometry(0.42, 0.42, 0.08, 12), new Color("#8c6a3a"), { x: -0.42, y: 1.05, rz: Math.PI / 2 });
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 1.5 });
  return { body: body.build(), accent: accent.build() };
}

function buildSlinger(): UnitModel {
  const { body, accent } = humanoidWithTunic(315, new Color("#7a8a5a"));
  body.add(new CylinderGeometry(0.02, 0.02, 0.9, 4), new Color("#d8d2c4"), { x: 0.4, y: 1.1, rz: -0.5 });
  body.add(new SphereGeometry(0.08, 6, 5), new Color("#8e887a"), { x: 0.48, y: 1.0 });
  return { body: body.build(), accent: accent.build() };
}

function buildChariot(): UnitModel {
  const body = new ModelBuilder(317);
  const wood = new Color("#8a6a3a");
  body.add(new BoxGeometry(0.9, 0.25, 1.4), wood, { y: 0.55, jitter: 0.06 });
  for (const z of [-0.55, 0.55] as const) {
    body.add(new CylinderGeometry(0.4, 0.4, 0.08, 10), WOOD_DARK, { y: 0.4, z, rx: Math.PI / 2 });
  }
  body.add(new CylinderGeometry(0.04, 0.04, 1.6, 5), WOOD_DARK, { x: -0.9, y: 0.55, rz: Math.PI / 2 - 0.2 });
  addHorseBody(body, new Color("#8a6238"), new Color("#6e4c2b"));
  addRider(body, new Color("#b0813c"));
  // Bow.
  body.add(new CylinderGeometry(0.025, 0.025, 1.3, 5), WOOD_DARK, { x: 0.4, y: 2.0, rz: -0.35 });
  const accent = new ModelBuilder(318);
  accent.add(new BoxGeometry(0.5, 0.35, 0.05), WHITE, { x: 0, y: 0.75, z: 0.72 });
  return { body: body.build(), accent: accent.build() };
}

function buildCamel(): UnitModel {
  const body = new ModelBuilder(319);
  const coat = new Color("#c9a86a");
  const dark = new Color("#a8875a");
  body.add(new SphereGeometry(0.5, 10, 8), coat, { y: 1.15, sx: 1.7, sy: 0.95, sz: 0.8, jitter: 0.06 });
  body.add(new CylinderGeometry(0.14, 0.2, 0.8, 7), coat, { x: 0.85, y: 1.7, rz: -0.9 });
  body.add(new SphereGeometry(0.16, 7, 6), coat, { x: 1.1, y: 1.95 });
  body.add(new CylinderGeometry(0.35, 0.4, 0.35, 8), coat, { x: 0, y: 1.55, jitter: 0.05 }); // hump
  for (const [x, z] of [[0.5, 0.2], [0.5, -0.2], [-0.55, 0.2], [-0.55, -0.2]] as const) {
    body.add(new CylinderGeometry(0.06, 0.07, 1.0, 6), dark, { x, y: 0.5, z });
  }
  addRider(body, new Color("#7a5a36"));
  const accent = new ModelBuilder(320);
  accent.add(new BoxGeometry(0.6, 0.4, 0.06), WHITE, { x: 0.05, y: 1.35, z: 0.42 });
  return { body: body.build(), accent: accent.build() };
}

function buildElephant(): UnitModel {
  const body = new ModelBuilder(321);
  const grey = new Color("#8e8a80");
  const dark = new Color("#6f6a5f");
  body.add(new SphereGeometry(0.95, 10, 8), grey, { y: 1.3, sx: 1.5, sy: 1.05, sz: 1.25, jitter: 0.05 });
  body.add(new SphereGeometry(0.5, 9, 7), grey, { x: 1.25, y: 1.7 });
  body.add(new CylinderGeometry(0.16, 0.1, 1.1, 6), grey, { x: 1.55, y: 0.9, rz: 0.5 }); // trunk
  body.add(new CylinderGeometry(0.12, 0.06, 0.5, 5), new Color("#e8e0cc"), { x: 1.15, y: 2.05, rz: 0.6 });
  body.add(new CylinderGeometry(0.12, 0.06, 0.5, 5), new Color("#e8e0cc"), { x: 1.45, y: 2.05, rz: -0.6 });
  for (const [x, z] of [[0.7, 0.4], [0.7, -0.4], [-0.7, 0.4], [-0.7, -0.4]] as const) {
    body.add(new CylinderGeometry(0.14, 0.16, 1.3, 7), dark, { x, y: 0.65, z });
  }
  // Howdah.
  body.add(new BoxGeometry(0.9, 0.7, 0.9), new Color("#a8543a"), { y: 2.15, jitter: 0.05 });
  const accent = new ModelBuilder(322);
  accent.add(new BoxGeometry(0.7, 0.4, 0.05), WHITE, { y: 2.2, z: 0.46 });
  return { body: body.build(), accent: accent.build() };
}

function buildMercenaryCavalry(): UnitModel {
  const body = new ModelBuilder(323);
  addHorseBody(body, new Color("#5a4632"), new Color("#3d2f22"));
  addRider(body, new Color("#5a5f6a"), true);
  body.add(new CylinderGeometry(0.03, 0.03, 2.0, 5), LEATHER, { x: 0.45, y: 1.9, rz: -0.4 });
  const accent = new ModelBuilder(324);
  accent.add(new CylinderGeometry(0.24, 0.34, 0.55, 8), WHITE, { y: 1.85 });
  return { body: body.build(), accent: accent.build() };
}

function buildCatapult(): UnitModel {
  const body = new ModelBuilder(325);
  const wood = new Color("#8a6a3a");
  body.add(new BoxGeometry(1.2, 0.3, 1.6), wood, { y: 0.5, jitter: 0.06 });
  for (const [x, z] of [[-0.5, -0.6], [-0.5, 0.6], [0.5, -0.6], [0.5, 0.6]] as const) {
    body.add(new CylinderGeometry(0.35, 0.35, 0.1, 10), WOOD_DARK, { x, y: 0.3, z, rx: Math.PI / 2 });
  }
  body.add(new CylinderGeometry(0.06, 0.06, 1.8, 6), WOOD_DARK, { x: 0, y: 1.2, rz: -0.9 });
  body.add(new BoxGeometry(0.3, 0.25, 0.9), wood, { x: 0, y: 1.9, rz: -0.9 });
  const accent = new ModelBuilder(326);
  accent.add(new BoxGeometry(0.4, 0.3, 0.06), WHITE, { x: 0, y: 0.7, z: 0.81 });
  return { body: body.build(), accent: accent.build() };
}

function buildSiegeTower(): UnitModel {
  const body = new ModelBuilder(327);
  const wood = new Color("#8a6a3a");
  body.add(new BoxGeometry(1.3, 3.0, 1.3), wood, { y: 1.5, jitter: 0.05 });
  body.add(new BoxGeometry(1.5, 0.4, 1.5), WOOD_DARK, { y: 3.1 });
  body.add(new ConeGeometry(1.1, 0.8, 4), new Color("#c9973f"), { y: 3.9, ry: Math.PI / 4, smooth: false });
  body.add(new CylinderGeometry(0.3, 0.4, 0.9, 6), wood, { y: 0.4, z: 0.85 }); // ram
  for (const z of [-0.5, 0.5] as const) {
    body.add(new CylinderGeometry(0.4, 0.4, 0.1, 10), WOOD_DARK, { x: -0.66, y: 0.4, z, rx: Math.PI / 2 });
    body.add(new CylinderGeometry(0.4, 0.4, 0.1, 10), WOOD_DARK, { x: 0.66, y: 0.4, z, rx: Math.PI / 2 });
  }
  const accent = new ModelBuilder(328);
  accent.add(new BoxGeometry(0.5, 0.35, 0.06), WHITE, { y: 2.2, z: 0.66 });
  return { body: body.build(), accent: accent.build() };
}

function buildSphinx(): UnitModel {
  const body = new ModelBuilder(329);
  const sand = new Color("#d8bd85");
  const dark = new Color("#b89a62");
  // Lion body.
  body.add(new SphereGeometry(0.75, 10, 8), sand, { y: 1.0, sx: 1.6, sy: 0.95, sz: 1.0, jitter: 0.05 });
  for (const [x, z] of [[0.55, 0.3], [0.55, -0.3], [-0.6, 0.3], [-0.6, -0.3]] as const) {
    body.add(new CylinderGeometry(0.11, 0.13, 1.0, 6), dark, { x, y: 0.5, z });
  }
  // Human head.
  body.add(new CylinderGeometry(0.2, 0.26, 0.5, 8), sand, { x: 1.05, y: 1.7, jitter: 0.05 });
  body.add(new SphereGeometry(0.22, 9, 7), new Color("#d9a878"), { x: 1.1, y: 2.15 });
  body.add(new SphereGeometry(0.23, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), new Color("#3a5a8c"), { x: 1.1, y: 2.2 });
  // Wings.
  body.add(new BoxGeometry(1.0, 0.06, 0.8), new Color("#e8d9a8"), { x: -0.2, y: 1.8, z: 0.7, rz: 0.3, rx: -0.15 });
  body.add(new BoxGeometry(1.0, 0.06, 0.8), new Color("#e8d9a8"), { x: -0.2, y: 1.8, z: -0.7, rz: -0.3, rx: 0.15 });
  const accent = new ModelBuilder(330);
  accent.add(new BoxGeometry(0.5, 0.3, 0.06), WHITE, { x: 0.6, y: 1.1, z: 0.55 });
  return { body: body.build(), accent: accent.build() };
}

function buildWadjet(): UnitModel {
  const body = new ModelBuilder(331);
  const green = new Color("#3f8c4a");
  body.add(new CylinderGeometry(0.12, 0.3, 2.2, 6), green, { y: 1.1, rz: 0.25, jitter: 0.06 }); // serpent body
  body.add(new SphereGeometry(0.22, 8, 6), green, { x: 0.5, y: 2.2, jitter: 0.05 }); // cobra head
  body.add(new SphereGeometry(0.26, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.4), new Color("#f2c233"), { x: 0.5, y: 2.35 }); // crown
  const accent = new ModelBuilder(332);
  accent.add(new SphereGeometry(0.08, 6, 5), new Color("#ffe98a"), { x: 0.55, y: 2.25 });
  return { body: body.build(), accent: accent.build() };
}

function buildAnubite(): UnitModel {
  const { body, accent } = humanoidWithTunic(333, new Color("#3a3f4a"));
  // Jackal head.
  body.add(new BoxGeometry(0.3, 0.35, 0.4), new Color("#2a2d35"), { y: 1.5 });
  body.add(new ConeGeometry(0.07, 0.3, 5), new Color("#2a2d35"), { x: -0.1, y: 1.8, rz: 0.2 });
  body.add(new ConeGeometry(0.07, 0.3, 5), new Color("#2a2d35"), { x: 0.1, y: 1.8, rz: -0.2 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.7, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildCrocodile(): UnitModel {
  const body = new ModelBuilder(335);
  const green = new Color("#4a7a3a");
  const dark = new Color("#35592b");
  body.add(new SphereGeometry(0.6, 10, 8), green, { y: 0.8, sx: 2.0, sy: 0.85, sz: 0.8, jitter: 0.05 });
  body.add(new BoxGeometry(1.4, 0.35, 0.5), dark, { x: 1.3, y: 0.85 }); // snout
  body.add(new BoxGeometry(0.3, 0.12, 0.55), dark, { x: 1.9, y: 1.02 });
  body.add(new ConeGeometry(0.5, 0.4, 4), dark, { x: -1.2, y: 1.0, rz: Math.PI / 2, smooth: false }); // tail spike
  for (const [x, z] of [[0.6, 0.35], [0.6, -0.35], [-0.6, 0.35], [-0.6, -0.35]] as const) {
    body.add(new CylinderGeometry(0.09, 0.1, 0.6, 6), dark, { x, y: 0.3, z });
  }
  const accent = new ModelBuilder(336);
  accent.add(new BoxGeometry(0.5, 0.25, 0.06), WHITE, { x: 0, y: 0.95, z: 0.42 });
  return { body: body.build(), accent: accent.build() };
}

function buildScarab(): UnitModel {
  const body = new ModelBuilder(337);
  const shell = new Color("#2a4a6a");
  body.add(new SphereGeometry(0.55, 10, 8), shell, { y: 0.7, sx: 1.3, sy: 0.9, sz: 1.1, jitter: 0.05 });
  body.add(new SphereGeometry(0.25, 8, 6), new Color("#1d3350"), { x: 0.55, y: 0.95 });
  for (const [x, z] of [[0.3, 0.4], [0.3, -0.4], [-0.35, 0.4], [-0.35, -0.4]] as const) {
    body.add(new CylinderGeometry(0.06, 0.07, 0.5, 5), new Color("#1d3350"), { x, y: 0.28, z, rz: x > 0 ? -0.4 : 0.4 });
  }
  // Horn.
  body.add(new CylinderGeometry(0.04, 0.02, 0.5, 5), new Color("#c9973f"), { x: 0.75, y: 1.2, rz: -0.7 });
  const accent = new ModelBuilder(338);
  accent.add(new SphereGeometry(0.12, 6, 5), new Color("#f2c233"), { x: 0.1, y: 1.0 });
  return { body: body.build(), accent: accent.build() };
}

function buildScorpionMan(): UnitModel {
  const body = new ModelBuilder(339);
  const dark = new Color("#4a3b2a");
  addHumanoid(body, dark);
  // Scorpion tail over the shoulder.
  body.add(new CylinderGeometry(0.07, 0.09, 0.8, 6), dark, { x: -0.3, y: 1.9, rz: 0.9 });
  body.add(new CylinderGeometry(0.06, 0.08, 0.7, 6), dark, { x: -0.75, y: 2.3, rz: 1.2 });
  body.add(new ConeGeometry(0.12, 0.3, 6), new Color("#c94f4f"), { x: -1.05, y: 2.6, rz: 1.6 });
  // Claws.
  body.add(new SphereGeometry(0.14, 7, 6), dark, { x: -0.5, y: 1.0 });
  body.add(new SphereGeometry(0.14, 7, 6), dark, { x: 0.5, y: 1.0 });
  const accent = new ModelBuilder(340);
  accent.add(new CylinderGeometry(0.24, 0.3, 0.5, 8), WHITE, { y: 0.85 });
  return { body: body.build(), accent: accent.build() };
}

function buildMummy(): UnitModel {
  const { body, accent } = humanoidWithTunic(341, new Color("#d8d2c4"));
  // Wrap bands.
  body.add(new BoxGeometry(0.42, 0.1, 0.42), new Color("#b8b0a0"), { y: 0.7 });
  body.add(new BoxGeometry(0.4, 0.1, 0.4), new Color("#b8b0a0"), { y: 1.05 });
  body.add(new SphereGeometry(0.2, 9, 7), new Color("#d8d2c4"), { y: 1.42 });
  body.add(new BoxGeometry(0.24, 0.06, 0.24), new Color("#3a5a8c"), { y: 1.45 }); // eyes
  return { body: body.build(), accent: accent.build() };
}

function buildAvenger(): UnitModel {
  const { body, accent } = humanoidWithTunic(343, new Color("#8c2f2f"));
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 1.5 });
  // Wings.
  body.add(new BoxGeometry(1.1, 0.06, 0.7), new Color("#e8e0cc"), { x: -0.1, y: 1.7, z: 0.55, rz: 0.35, rx: -0.2 });
  body.add(new BoxGeometry(1.1, 0.06, 0.7), new Color("#e8e0cc"), { x: -0.1, y: 1.7, z: -0.55, rz: -0.35, rx: 0.2 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.9, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildPhoenix(): UnitModel {
  const body = new ModelBuilder(345);
  const red = new Color("#c94f2f");
  const gold = new Color("#f2c233");
  body.add(new SphereGeometry(0.45, 9, 7), red, { y: 1.6, sx: 1.1, sy: 1.2, sz: 0.9, jitter: 0.06 });
  body.add(new SphereGeometry(0.25, 8, 6), gold, { x: 0.45, y: 2.3 });
  body.add(new ConeGeometry(0.08, 0.25, 5), gold, { x: 0.68, y: 2.3 });
  // Tail flames.
  body.add(new ConeGeometry(0.12, 0.9, 5), new Color("#e07030"), { x: -0.5, y: 1.5, rz: 1.2 });
  body.add(new ConeGeometry(0.1, 0.7, 5), gold, { x: -0.55, y: 1.4, rz: 1.4 });
  // Wings.
  body.add(new BoxGeometry(1.4, 0.05, 0.8), red, { x: -0.2, y: 2.0, z: 0.6, rz: 0.25, rx: -0.2 });
  body.add(new BoxGeometry(1.4, 0.05, 0.8), red, { x: -0.2, y: 2.0, z: -0.6, rz: -0.25, rx: 0.2 });
  const accent = new ModelBuilder(346);
  accent.add(new SphereGeometry(0.1, 6, 5), new Color("#fff6c9"), { x: 0.5, y: 2.35 });
  return { body: body.build(), accent: accent.build() };
}

function buildLeviathan(): UnitModel {
  const body = new ModelBuilder(347);
  const teal = new Color("#2f6f6a");
  const dark = new Color("#1d4a46");
  // Serpent body segments on the water.
  body.add(new SphereGeometry(0.8, 10, 8), teal, { y: 0.3, sx: 2.4, sy: 0.6, sz: 1.0, jitter: 0.05 });
  body.add(new SphereGeometry(0.6, 9, 7), teal, { x: -1.8, y: 0.25, sx: 2.0, sy: 0.5, sz: 0.9 });
  body.add(new SphereGeometry(0.45, 8, 6), teal, { x: -3.0, y: 0.3, sx: 1.8, sy: 0.45, sz: 0.8 });
  body.add(new SphereGeometry(0.5, 9, 7), teal, { x: 1.6, y: 1.3 }); // head
  body.add(new ConeGeometry(0.2, 0.5, 5), dark, { x: 2.0, y: 1.5, rx: -0.4 });
  const accent = new ModelBuilder(348);
  accent.add(new SphereGeometry(0.1, 6, 5), new Color("#ff5a3c"), { x: 1.75, y: 1.45 });
  accent.add(new SphereGeometry(0.1, 6, 5), new Color("#ff5a3c"), { x: 1.75, y: 1.45, z: 0.2 });
  return { body: body.build(), accent: accent.build() };
}

function buildWarTurtle(): UnitModel {
  const body = new ModelBuilder(349);
  const shell = new Color("#4a6a4a");
  const dark = new Color("#33503a");
  body.add(new SphereGeometry(0.9, 10, 8), shell, { y: 0.5, sx: 1.4, sy: 0.55, sz: 1.2, jitter: 0.04 });
  body.add(new SphereGeometry(0.3, 8, 6), dark, { x: 1.2, y: 0.5 });
  // Cannons.
  body.add(new CylinderGeometry(0.09, 0.12, 0.9, 6), new Color("#3a3f4a"), { x: 0.4, y: 0.95, z: 0.5, rx: -0.5 });
  body.add(new CylinderGeometry(0.09, 0.12, 0.9, 6), new Color("#3a3f4a"), { x: 0.4, y: 0.95, z: -0.5, rx: -0.5 });
  for (const [x, z] of [[0.8, 0.5], [0.8, -0.5], [-0.8, 0.5], [-0.8, -0.5]] as const) {
    body.add(new CylinderGeometry(0.12, 0.14, 0.5, 6), dark, { x, y: 0.25, z });
  }
  const accent = new ModelBuilder(350);
  accent.add(new BoxGeometry(0.5, 0.3, 0.06), WHITE, { x: -0.3, y: 0.75, z: 0.75 });
  return { body: body.build(), accent: accent.build() };
}

function buildSentinel(): UnitModel {
  const body = new ModelBuilder(351);
  const stone = new Color("#9a958a");
  const dark = new Color("#7d786d");
  body.add(new BoxGeometry(1.4, 2.6, 1.0), stone, { y: 1.3, jitter: 0.05 });
  body.add(new SphereGeometry(0.4, 9, 7), stone, { y: 3.0 });
  body.add(new SphereGeometry(0.42, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), dark, { y: 3.1 });
  body.add(new BoxGeometry(0.5, 1.8, 0.4), stone, { x: -0.9, y: 1.6, rz: 0.2 });
  body.add(new BoxGeometry(0.5, 1.8, 0.4), stone, { x: 0.9, y: 1.6, rz: -0.2 });
  body.add(new CylinderGeometry(0.1, 0.12, 2.2, 6), dark, { x: 1.1, y: 1.6, rz: -0.5 }); // spear
  const accent = new ModelBuilder(352);
  accent.add(new BoxGeometry(0.5, 0.4, 0.06), WHITE, { y: 2.2, z: 0.51 });
  return { body: body.build(), accent: accent.build() };
}

function buildHippocampus(): UnitModel {
  const body = new ModelBuilder(353);
  const teal = new Color("#3f8c8a");
  addShipHull(body, teal, new Color("#2a5f5e"), false, null);
  // Horse head at the prow.
  body.add(new CylinderGeometry(0.14, 0.2, 0.7, 7), teal, { x: 0, y: 1.1, z: 1.8, rz: -0.6 });
  body.add(new BoxGeometry(0.4, 0.2, 0.2), teal, { x: 0, y: 1.45, z: 2.1 });
  body.add(new CylinderGeometry(0.04, 0.02, 0.3, 5), teal, { x: -0.12, y: 1.7, z: 2.0, rz: 0.5 });
  body.add(new CylinderGeometry(0.04, 0.02, 0.3, 5), teal, { x: 0.12, y: 1.7, z: 2.0, rz: -0.5 });
  const accent = new ModelBuilder(354);
  accent.add(new BoxGeometry(0.5, 0.3, 0.05), WHITE, { y: 0.8, z: 0.45 });
  return { body: body.build(), accent: accent.build() };
}

// ---- Norse ----

function buildGatherer(): UnitModel {
  const { body, accent } = humanoidWithTunic(361, new Color("#6e4c2b"));
  body.add(new CylinderGeometry(0.03, 0.03, 1.2, 5), LEATHER, { x: 0.35, y: 1.05, rz: -0.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildDwarf(): UnitModel {
  const body = new ModelBuilder(363);
  const beard = new Color("#c9973f");
  addHumanoid(body, new Color("#7a5a36"), new Color("#b9835a"));
  body.add(new SphereGeometry(0.22, 9, 6, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), beard, { y: 1.35 }); // beard
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new Color("#8c8f98"), { y: 1.52 }); // hood
  body.add(new CylinderGeometry(0.04, 0.04, 1.1, 5), new Color("#c8ccd4"), { x: 0.35, y: 0.9, rz: -0.4 }); // pick
  const accent = new ModelBuilder(364);
  accent.add(new CylinderGeometry(0.24, 0.3, 0.45, 8), WHITE, { y: 0.8 });
  return { body: body.build(), accent: accent.build() };
}

function buildOxCart(): UnitModel {
  const body = new ModelBuilder(365);
  body.add(new BoxGeometry(1.4, 0.6, 0.9), new Color("#6e4c2b"), { x: -0.2, y: 0.7, jitter: 0.06 });
  body.add(new BoxGeometry(1.3, 0.35, 0.8), new Color("#a8814a"), { x: -0.2, y: 1.15, jitter: 0.05 });
  for (const z of [-0.5, 0.5] as const) {
    body.add(new CylinderGeometry(0.38, 0.38, 0.1, 10), WOOD_DARK, { x: -0.2, y: 0.38, z, rx: Math.PI / 2 });
  }
  const ox = new Color("#8a6a4a");
  body.add(new SphereGeometry(0.45, 9, 7), ox, { x: 1.0, y: 0.95, sx: 1.5, sy: 0.9, sz: 0.85 });
  body.add(new SphereGeometry(0.25, 7, 6), ox, { x: 1.65, y: 1.25 });
  body.add(new CylinderGeometry(0.05, 0.02, 0.3, 5), new Color("#e8e0cc"), { x: 1.55, y: 1.5, rz: 0.6 });
  body.add(new CylinderGeometry(0.05, 0.02, 0.3, 5), new Color("#e8e0cc"), { x: 1.75, y: 1.5, rz: -0.6 });
  for (const x of [0.8, 1.2]) {
    body.add(new CylinderGeometry(0.06, 0.07, 0.8, 5), ox, { x, y: 0.4 });
  }
  const accent = new ModelBuilder(366);
  accent.add(new BoxGeometry(0.5, 0.3, 0.05), WHITE, { x: -0.2, y: 0.85, z: 0.46 });
  return { body: body.build(), accent: accent.build() };
}

function buildBerserk(): UnitModel {
  const { body, accent } = humanoidWithTunic(367, new Color("#7a3b2e"));
  // Fur cape and horned helmet.
  body.add(new SphereGeometry(0.21, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new Color("#a8814a"), { y: 1.5 });
  body.add(new CylinderGeometry(0.05, 0.02, 0.35, 5), new Color("#e8e0cc"), { x: -0.25, y: 1.75, rz: 0.5 });
  body.add(new CylinderGeometry(0.05, 0.02, 0.35, 5), new Color("#e8e0cc"), { x: 0.25, y: 1.75, rz: -0.5 });
  body.add(new CylinderGeometry(0.035, 0.035, 1.6, 5), LEATHER, { x: 0.4, y: 1.05, rz: -0.4 });
  body.add(new BoxGeometry(0.3, 0.35, 0.08), HELMET, { x: 0.6, y: 1.8, rz: -0.4 }); // axe head
  return { body: body.build(), accent: accent.build() };
}

function buildThrowingAxeman(): UnitModel {
  const { body, accent } = humanoidWithTunic(369, new Color("#5a6a4a"));
  body.add(new CylinderGeometry(0.03, 0.03, 0.9, 5), LEATHER, { x: 0.4, y: 1.1, rz: -0.5 });
  body.add(new BoxGeometry(0.18, 0.25, 0.06), HELMET, { x: 0.5, y: 1.5, rz: -0.5 });
  return { body: body.build(), accent: accent.build() };
}

function buildRaidingCavalry(): UnitModel {
  const body = new ModelBuilder(371);
  addHorseBody(body, new Color("#6e4c2b"), new Color("#54371e"));
  addRider(body, new Color("#7a3b2e"));
  body.add(new CylinderGeometry(0.03, 0.03, 1.8, 5), LEATHER, { x: 0.45, y: 1.9, rz: -0.4 });
  const accent = new ModelBuilder(372);
  accent.add(new CylinderGeometry(0.24, 0.34, 0.55, 8), WHITE, { y: 1.85 });
  return { body: body.build(), accent: accent.build() };
}

function buildJarl(): UnitModel {
  const body = new ModelBuilder(373);
  addHorseBody(body, new Color("#54371e"), new Color("#3d2817"));
  addRider(body, new Color("#8c8f98"), true);
  body.add(new CylinderGeometry(0.04, 0.04, 2.4, 5), LEATHER, { x: 0.5, y: 1.7, rz: -1.2 });
  body.add(new ConeGeometry(0.06, 0.22, 5), HELMET, { x: 1.45, y: 2.1, rz: -1.2 });
  const accent = new ModelBuilder(374);
  accent.add(new CylinderGeometry(0.26, 0.36, 0.6, 8), WHITE, { y: 1.85 });
  return { body: body.build(), accent: accent.build() };
}

function buildHersir(): UnitModel {
  const { body, accent } = humanoidWithTunic(375, new Color("#8c8f98"));
  body.add(new SphereGeometry(0.21, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 1.5 });
  body.add(new CylinderGeometry(0.05, 0.02, 0.4, 5), new Color("#e8e0cc"), { x: -0.25, y: 1.8, rz: 0.5 });
  body.add(new CylinderGeometry(0.05, 0.02, 0.4, 5), new Color("#e8e0cc"), { x: 0.25, y: 1.8, rz: -0.5 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.8, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  body.add(new CylinderGeometry(0.4, 0.4, 0.08, 12), new Color("#6e4c2b"), { x: -0.42, y: 1.05, rz: Math.PI / 2 });
  return { body: body.build(), accent: accent.build() };
}

function buildGodi(): UnitModel {
  const { body, accent } = humanoidWithTunic(377, new Color("#4a5a7a"));
  body.add(new CylinderGeometry(0.03, 0.03, 1.5, 5), WOOD_DARK, { x: 0.35, y: 1.2, rz: -0.35 });
  body.add(new CylinderGeometry(0.02, 0.02, 1.4, 4), new Color("#d8d2c4"), { x: 0.44, y: 1.2, rz: -0.35 });
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new Color("#7a5a36"), { y: 1.5 });
  return { body: body.build(), accent: accent.build() };
}

function buildPortableRam(): UnitModel {
  const body = new ModelBuilder(379);
  const wood = new Color("#6e4c2b");
  body.add(new CylinderGeometry(0.4, 0.4, 2.6, 8), wood, { y: 0.9, rz: Math.PI / 2 - 0.15, jitter: 0.05 });
  body.add(new ConeGeometry(0.42, 0.7, 8), new Color("#8c8f98"), { x: 1.6, y: 0.9, rz: Math.PI / 2, jitter: 0.05 });
  body.add(new BoxGeometry(1.0, 0.8, 0.9), wood, { y: 0.4, jitter: 0.06 }); // frame
  const accent = new ModelBuilder(380);
  accent.add(new BoxGeometry(0.4, 0.3, 0.06), WHITE, { y: 0.75, z: 0.46 });
  return { body: body.build(), accent: accent.build() };
}

function buildBallista(): UnitModel {
  const body = new ModelBuilder(381);
  const wood = new Color("#6e4c2b");
  body.add(new BoxGeometry(1.0, 0.25, 1.2), wood, { y: 0.5, jitter: 0.06 });
  for (const [x, z] of [[-0.4, -0.45], [-0.4, 0.45], [0.4, -0.45], [0.4, 0.45]] as const) {
    body.add(new CylinderGeometry(0.3, 0.3, 0.08, 10), WOOD_DARK, { x, y: 0.3, z, rx: Math.PI / 2 });
  }
  body.add(new CylinderGeometry(0.06, 0.06, 1.6, 6), WOOD_DARK, { x: -0.4, y: 1.0, rz: 0.5 });
  body.add(new CylinderGeometry(0.06, 0.06, 1.6, 6), WOOD_DARK, { x: 0.4, y: 1.0, rz: -0.5 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.2, 5), new Color("#c8ccd4"), { y: 1.05, z: 0.5, rx: Math.PI / 2 - 0.2 });
  const accent = new ModelBuilder(382);
  accent.add(new BoxGeometry(0.4, 0.3, 0.06), WHITE, { y: 0.7, z: 0.61 });
  return { body: body.build(), accent: accent.build() };
}

function buildValkyrie(): UnitModel {
  const { body, accent } = humanoidWithTunic(383, new Color("#c8ccd4"));
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 1.5 });
  body.add(new BoxGeometry(1.2, 0.05, 0.7), new Color("#e8e4da"), { x: -0.1, y: 1.75, z: 0.55, rz: 0.3, rx: -0.2 });
  body.add(new BoxGeometry(1.2, 0.05, 0.7), new Color("#e8e4da"), { x: -0.1, y: 1.75, z: -0.55, rz: -0.3, rx: 0.2 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.9, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildEinheri(): UnitModel {
  const { body, accent } = humanoidWithTunic(385, new Color("#5a5f6a"));
  body.add(new SphereGeometry(0.21, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), HELMET, { y: 1.5 });
  body.add(new CylinderGeometry(0.02, 0.02, 0.5, 5), new Color("#c94f4f"), { y: 1.85 });
  body.add(new CylinderGeometry(0.03, 0.03, 1.8, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  body.add(new CylinderGeometry(0.42, 0.42, 0.08, 12), new Color("#6e4c2b"), { x: -0.42, y: 1.05, rz: Math.PI / 2 });
  return { body: body.build(), accent: accent.build() };
}

function buildTroll(): UnitModel {
  const body = new ModelBuilder(387);
  const skin = new Color("#7a8a6a");
  addHumanoid(body, skin);
  body.add(new SphereGeometry(0.26, 9, 7), skin, { y: 1.5, jitter: 0.04 }); // big head
  body.add(new BoxGeometry(0.5, 0.2, 0.3), new Color("#5a6a4a"), { y: 1.75 }); // brow
  body.add(new CylinderGeometry(0.08, 0.12, 1.8, 7), new Color("#6b4a2f"), { x: 0.45, y: 1.0, rz: -0.5, jitter: 0.08 }); // club
  const accent = new ModelBuilder(388);
  accent.add(new CylinderGeometry(0.28, 0.34, 0.5, 8), WHITE, { y: 0.9 });
  return { body: body.build(), accent: accent.build() };
}

function buildGiant(base: number, skin: Color, seed: number): UnitModel {
  const body = new ModelBuilder(seed);
  addHumanoid(body, skin);
  body.add(new SphereGeometry(0.28, 9, 7), skin, { y: 1.52, jitter: 0.04 });
  body.add(new CylinderGeometry(0.1, 0.14, 2.0, 7), new Color("#6b4a2f"), { x: 0.5, y: 1.1, rz: -0.5, jitter: 0.08 });
  if (base === 1) {
    // Frost giant: ice crystals on the shoulders.
    body.add(new ConeGeometry(0.12, 0.4, 5), new Color("#bfe0f0"), { x: -0.35, y: 1.8, rz: 0.4, smooth: false });
    body.add(new ConeGeometry(0.12, 0.4, 5), new Color("#bfe0f0"), { x: 0.35, y: 1.8, rz: -0.4, smooth: false });
  } else if (base === 2) {
    // Mountain giant: rock chunks.
    body.add(new DodecahedronGeometry(0.2, 0), new Color("#8e887a"), { x: -0.35, y: 1.8, smooth: false });
    body.add(new DodecahedronGeometry(0.2, 0), new Color("#8e887a"), { x: 0.35, y: 1.8, smooth: false });
  } else {
    // Fire giant: flames.
    body.add(new ConeGeometry(0.15, 0.5, 5), new Color("#e07030"), { y: 1.9, smooth: false });
    body.add(new ConeGeometry(0.1, 0.35, 5), new Color("#f2c233"), { x: 0.3, y: 1.8, rz: -0.5, smooth: false });
  }
  const accent = new ModelBuilder(seed + 1);
  accent.add(new CylinderGeometry(0.28, 0.36, 0.55, 8), WHITE, { y: 0.9 });
  return { body: body.build(), accent: accent.build() };
}

function buildBattleBoar(): UnitModel {
  const body = new ModelBuilder(391);
  const fur = new Color("#5a3b2a");
  body.add(new SphereGeometry(0.55, 9, 7), fur, { y: 0.8, sx: 1.5, sy: 0.95, sz: 1.0, jitter: 0.06 });
  body.add(new BoxGeometry(0.5, 0.4, 0.4), fur, { x: 0.75, y: 0.95 });
  body.add(new ConeGeometry(0.08, 0.3, 5), new Color("#e8e0cc"), { x: 0.95, y: 0.9, rz: -0.5 });
  for (const [x, z] of [[0.35, 0.25], [0.35, -0.25], [-0.4, 0.25], [-0.4, -0.25]] as const) {
    body.add(new CylinderGeometry(0.07, 0.08, 0.6, 6), fur, { x, y: 0.3, z });
  }
  body.add(new CylinderGeometry(0.04, 0.02, 0.4, 5), fur, { x: -0.75, y: 0.9, rz: 0.5 });
  const accent = new ModelBuilder(392);
  accent.add(new BoxGeometry(0.4, 0.2, 0.06), WHITE, { x: 0, y: 0.9, z: 0.52 });
  return { body: body.build(), accent: accent.build() };
}

function buildFenrisWolf(): UnitModel {
  const body = new ModelBuilder(393);
  const fur = new Color("#3d4450");
  body.add(new SphereGeometry(0.45, 9, 7), fur, { y: 0.75, sx: 1.6, sy: 0.9, sz: 0.85, jitter: 0.06 });
  body.add(new SphereGeometry(0.25, 8, 6), fur, { x: 0.65, y: 1.05 });
  body.add(new BoxGeometry(0.28, 0.16, 0.16), fur, { x: 0.85, y: 0.95 });
  body.add(new ConeGeometry(0.06, 0.2, 4), fur, { x: -0.12, y: 1.2, rz: 0.3 });
  body.add(new ConeGeometry(0.06, 0.2, 4), fur, { x: 0.12, y: 1.2, rz: -0.3 });
  for (const [x, z] of [[0.3, 0.2], [0.3, -0.2], [-0.35, 0.2], [-0.35, -0.2]] as const) {
    body.add(new CylinderGeometry(0.06, 0.07, 0.55, 5), fur, { x, y: 0.28, z });
  }
  body.add(new CylinderGeometry(0.05, 0.02, 0.45, 5), fur, { x: -0.65, y: 0.85, rz: 0.5 });
  const accent = new ModelBuilder(394);
  accent.add(new SphereGeometry(0.06, 5, 4), new Color("#ff2222"), { x: 0.8, y: 1.1 });
  return { body: body.build(), accent: accent.build() };
}

function buildNidhogg(): UnitModel {
  const body = new ModelBuilder(395);
  const dark = new Color("#2f3a2a");
  const green = new Color("#4a6a3a");
  // Long dragon body.
  body.add(new SphereGeometry(0.6, 10, 8), dark, { y: 1.6, sx: 2.6, sy: 0.9, sz: 0.9, jitter: 0.05 });
  body.add(new SphereGeometry(0.4, 8, 6), green, { x: -1.6, y: 1.5 });
  body.add(new SphereGeometry(0.35, 8, 6), dark, { x: 1.9, y: 2.0 }); // head
  body.add(new ConeGeometry(0.12, 0.4, 5), green, { x: 2.2, y: 2.1, rx: -0.3 });
  body.add(new ConeGeometry(0.1, 0.3, 5), green, { x: -0.2, y: 2.2, rz: 0.4, smooth: false }); // horns
  body.add(new ConeGeometry(0.1, 0.3, 5), green, { x: 0.2, y: 2.2, rz: -0.4, smooth: false });
  // Wings.
  body.add(new BoxGeometry(1.8, 0.06, 1.0), new Color("#3d5233"), { x: -0.3, y: 2.2, z: 0.9, rz: 0.2, rx: -0.15 });
  body.add(new BoxGeometry(1.8, 0.06, 1.0), new Color("#3d5233"), { x: -0.3, y: 2.2, z: -0.9, rz: -0.2, rx: 0.15 });
  const accent = new ModelBuilder(396);
  accent.add(new SphereGeometry(0.09, 6, 5), new Color("#ff5a3c"), { x: 2.05, y: 2.05 });
  return { body: body.build(), accent: accent.build() };
}

function buildKraken(): UnitModel {
  const body = new ModelBuilder(397);
  const purple = new Color("#5a3a6a");
  const dark = new Color("#3d2647");
  body.add(new SphereGeometry(0.9, 10, 8), purple, { y: 0.4, sx: 1.6, sy: 0.7, sz: 1.4, jitter: 0.05 });
  body.add(new SphereGeometry(0.5, 9, 7), purple, { x: 1.4, y: 1.2 });
  // Tentacles.
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    body.add(new CylinderGeometry(0.09, 0.05, 1.8, 5), dark, {
      x: Math.cos(angle) * 1.2, y: 0.3, z: Math.sin(angle) * 1.2, rz: Math.cos(angle) * 1.2, rx: -Math.sin(angle) * 1.2,
    });
  }
  const accent = new ModelBuilder(398);
  accent.add(new SphereGeometry(0.12, 6, 5), new Color("#ffe98a"), { x: 1.55, y: 1.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildJormunElver(): UnitModel {
  const body = new ModelBuilder(399);
  const teal = new Color("#3f8c8a");
  addShipHull(body, teal, new Color("#2a5f5e"), true, null);
  body.add(new SphereGeometry(0.35, 8, 6), teal, { y: 1.1, z: 1.9 }); // figurehead head
  body.add(new CylinderGeometry(0.05, 0.02, 0.4, 5), teal, { x: -0.15, y: 1.45, z: 1.9, rz: 0.5 });
  body.add(new CylinderGeometry(0.05, 0.02, 0.4, 5), teal, { x: 0.15, y: 1.45, z: 1.9, rz: -0.5 });
  const accent = new ModelBuilder(400);
  accent.add(new BoxGeometry(1.2, 1.0, 0.05), WHITE, { y: 1.65 });
  return { body: body.build(), accent: accent.build() };
}

function buildLivingTree(): UnitModel {
  const body = new ModelBuilder(401);
  const trunk = new Color("#5f4527");
  body.add(new CylinderGeometry(0.3, 0.45, 2.2, 7), trunk, { y: 1.1, jitter: 0.1 });
  // Walking roots.
  for (const [x, z] of [[-0.3, 0.15], [0.3, 0.15], [0, -0.3]] as const) {
    body.add(new CylinderGeometry(0.09, 0.12, 1.0, 5), trunk, { x, y: 0.4, z, rz: x * 1.5 });
  }
  const leaf = new Color("#3f7d33");
  body.add(new IcosahedronGeometry(1.0, 1), leaf, { y: 2.9, jitter: 0.22, smooth: false });
  body.add(new IcosahedronGeometry(0.7, 1), new Color("#4d8c3a"), { x: 0.6, y: 2.4, z: 0.3, jitter: 0.22, smooth: false });
  const accent = new ModelBuilder(402);
  accent.add(new BoxGeometry(0.3, 0.2, 0.05), WHITE, { y: 1.6, z: 0.4 });
  return { body: body.build(), accent: accent.build() };
}

// ---- Atlanteans ----

function buildCitizen(): UnitModel {
  const { body, accent } = humanoidWithTunic(411, new Color("#b0763a"));
  body.add(new CylinderGeometry(0.03, 0.03, 1.3, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildLancer(): UnitModel {
  const { body, accent } = humanoidWithTunic(413, new Color("#c8ccd4"));
  body.add(new SphereGeometry(0.21, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new Color("#b0763a"), { y: 1.5 });
  body.add(new CylinderGeometry(0.025, 0.025, 2.2, 5), LEATHER, { x: 0.35, y: 1.1, rz: -0.3 });
  body.add(new ConeGeometry(0.05, 0.24, 5), new Color("#b0763a"), { x: 0.57, y: 2.15, rz: -0.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildDestroyer(): UnitModel {
  const body = new ModelBuilder(415);
  const armour = new Color("#8c8f98");
  addHumanoid(body, armour);
  body.add(new SphereGeometry(0.24, 9, 7), armour, { y: 1.52 });
  // Energy cannon on the arm.
  body.add(new CylinderGeometry(0.14, 0.18, 1.0, 8), new Color("#3a3f4a"), { x: 0.45, y: 1.1, rz: -0.4 });
  body.add(new SphereGeometry(0.1, 7, 6), new Color("#7db4e8"), { x: 0.85, y: 1.3 });
  const accent = new ModelBuilder(416);
  accent.add(new CylinderGeometry(0.24, 0.3, 0.5, 8), WHITE, { y: 0.9 });
  accent.add(new SphereGeometry(0.07, 6, 5), new Color("#b0763a"), { x: 0.85, y: 1.3 });
  return { body: body.build(), accent: accent.build() };
}

function buildPromethean(): UnitModel {
  const body = new ModelBuilder(417);
  const skin = new Color("#c98a5a");
  addHumanoid(body, new Color("#a8543a"), skin);
  body.add(new SphereGeometry(0.26, 9, 7), skin, { y: 1.52 });
  // Fire on the shoulders.
  body.add(new ConeGeometry(0.14, 0.45, 5), new Color("#e07030"), { x: -0.35, y: 1.85, smooth: false });
  body.add(new ConeGeometry(0.14, 0.45, 5), new Color("#f2c233"), { x: 0.35, y: 1.85, rz: -0.3, smooth: false });
  body.add(new CylinderGeometry(0.09, 0.13, 1.9, 7), new Color("#6b4a2f"), { x: 0.48, y: 1.0, rz: -0.5, jitter: 0.08 });
  const accent = new ModelBuilder(418);
  accent.add(new CylinderGeometry(0.27, 0.33, 0.5, 8), WHITE, { y: 0.9 });
  return { body: body.build(), accent: accent.build() };
}

function buildFireSiphon(): UnitModel {
  const body = new ModelBuilder(419);
  const bronze = new Color("#b0763a");
  addHumanoid(body, bronze);
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new Color("#e8c05a"), { y: 1.5 });
  body.add(new CylinderGeometry(0.1, 0.14, 0.9, 7), new Color("#3a3f4a"), { x: 0.4, y: 1.0, rz: -0.4 });
  const accent = new ModelBuilder(420);
  accent.add(new CylinderGeometry(0.22, 0.28, 0.45, 8), WHITE, { y: 0.85 });
  accent.add(new SphereGeometry(0.07, 6, 5), new Color("#ff5a3c"), { x: 0.72, y: 1.1 });
  return { body: body.build(), accent: accent.build() };
}

function buildServant(): UnitModel {
  const { body, accent } = humanoidWithTunic(421, new Color("#9a8ac9"));
  body.add(new SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new Color("#e8e4da"), { y: 1.5 });
  return { body: body.build(), accent: accent.build() };
}

function buildTitan(): UnitModel {
  const body = new ModelBuilder(423);
  const stone = new Color("#b8b2a4");
  const dark = new Color("#8e887a");
  // A huge humanoid, ~6 units tall (the model is scaled by radius in play, this is the base shape).
  body.add(new CylinderGeometry(0.5, 0.65, 2.2, 8), dark, { x: -0.35, y: 1.1, jitter: 0.06 });
  body.add(new CylinderGeometry(0.5, 0.65, 2.2, 8), dark, { x: 0.35, y: 1.1, jitter: 0.06 });
  body.add(new CylinderGeometry(0.9, 1.1, 2.4, 9), stone, { y: 3.4, jitter: 0.05 });
  body.add(new CylinderGeometry(0.22, 0.26, 2.2, 7), stone, { x: -1.25, y: 3.6, rz: 0.15, jitter: 0.06 });
  body.add(new CylinderGeometry(0.22, 0.26, 2.2, 7), stone, { x: 1.25, y: 3.6, rz: -0.15, jitter: 0.06 });
  body.add(new SphereGeometry(0.55, 10, 8), stone, { y: 5.2, jitter: 0.04 });
  body.add(new SphereGeometry(0.57, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), dark, { y: 5.3 });
  body.add(new CylinderGeometry(0.16, 0.2, 3.0, 7), new Color("#6b4a2f"), { x: 1.6, y: 3.4, rz: -0.4, jitter: 0.08 }); // club
  const accent = new ModelBuilder(424);
  accent.add(new CylinderGeometry(0.5, 0.6, 0.5, 8), WHITE, { y: 3.9 });
  accent.add(new BoxGeometry(0.8, 0.5, 0.08), WHITE, { y: 5.6, z: 0.5 });
  return { body: body.build(), accent: accent.build() };
}

/** Builds every unit model once. The result is the same on every call. */
export function buildUnitModels(): UnitModels {
  return {
    villager: buildVillager(),
    scout: buildScout(),
    deer: buildDeer(),
    goat: buildGoat(),
    hoplite: buildHoplite(),
    toxotes: buildToxotes(),
    hippeus: buildHippeus(),
    chicken: buildChicken(),
    monkey: buildMonkey(),
    hippo: buildHippo(),
    forkboy: buildForkboy(),
    bear: buildBear(),
    dog: buildDog(),
    minotaur: buildMinotaur(),
    centaur: buildCentaur(),
    cyclops: buildCyclops(),
    jason: buildJason(),
    fishingShip: buildFishingShip(),
    transport: buildTransport(),
    trireme: buildTrireme(),
    pentekonter: buildPentekonter(),
    juggernaut: buildJuggernaut(),
    pegasus: buildPegasus(),
    raven: buildRaven(),
    // Egyptians.
    laborer: buildLaborer(),
    pharaoh: buildPharaoh(),
    pharaohAscended: buildPharaohAscended(),
    priest: buildPriest(),
    caravan: buildCaravan(),
    spearman: buildSpearman(),
    axeman: buildAxeman(),
    mercenary: buildMercenary(),
    slinger: buildSlinger(),
    chariot: buildChariot(),
    camel: buildCamel(),
    elephant: buildElephant(),
    mercenaryCavalry: buildMercenaryCavalry(),
    catapult: buildCatapult(),
    siegeTower: buildSiegeTower(),
    sphinx: buildSphinx(),
    wadjet: buildWadjet(),
    anubite: buildAnubite(),
    crocodile: buildCrocodile(),
    scarab: buildScarab(),
    scorpionMan: buildScorpionMan(),
    mummy: buildMummy(),
    avenger: buildAvenger(),
    phoenix: buildPhoenix(),
    leviathan: buildLeviathan(),
    warTurtle: buildWarTurtle(),
    sentinel: buildSentinel(),
    hippocampus: buildHippocampus(),
    // Norse.
    gatherer: buildGatherer(),
    dwarf: buildDwarf(),
    oxCart: buildOxCart(),
    berserk: buildBerserk(),
    throwingAxeman: buildThrowingAxeman(),
    raidingCavalry: buildRaidingCavalry(),
    jarl: buildJarl(),
    hersir: buildHersir(),
    godi: buildGodi(),
    portableRam: buildPortableRam(),
    ballista: buildBallista(),
    valkyrie: buildValkyrie(),
    einheri: buildEinheri(),
    troll: buildTroll(),
    frostGiant: buildGiant(1, new Color("#9ab8c9"), 389),
    mountainGiant: buildGiant(2, new Color("#8e887a"), 390),
    battleBoar: buildBattleBoar(),
    fireGiant: buildGiant(3, new Color("#c96a3a"), 391),
    fenrisWolf: buildFenrisWolf(),
    nidhogg: buildNidhogg(),
    kraken: buildKraken(),
    jormunElver: buildJormunElver(),
    livingTree: buildLivingTree(),
    // Atlanteans.
    citizen: buildCitizen(),
    lancer: buildLancer(),
    destroyer: buildDestroyer(),
    promethean: buildPromethean(),
    fireSiphon: buildFireSiphon(),
    servant: buildServant(),
    titan: buildTitan(),
  };
}
