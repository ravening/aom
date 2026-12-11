import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World, type Unit } from "./world";

function flatWorld(): World {
  const world = new World(flatTerrain(40, 1.5), []);
  world.addPlayer();
  world.addPlayer();
  return world;
}

function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 20); i++) world.tick(1 / 20);
}

function runUntilIdle(world: World, units: readonly Unit[], maxSeconds = 15): void {
  const ticks = Math.round(maxSeconds * 20);
  for (let i = 0; i < ticks; i++) {
    world.tick(1 / 20);
    if (units.every((u) => !u.moving)) return;
  }
}

describe("formations", () => {
  it("assigns box slots with melee in front and archers behind", () => {
    const world = flatWorld();
    const melee = world.spawn("greek-hoplite", 0, -10, 0);
    const archer = world.spawn("greek-toxotes", 0, -10, 3);
    const slots = world.formationSlotsFor([archer, melee], 10, 0, "box");
    const meleeSlot = slots.get(melee)!;
    const archerSlot = slots.get(archer)!;
    // Marching east (+x): the melee slot sits ahead of the archer slot.
    expect(meleeSlot.x).toBeGreaterThan(archerSlot.x);
  });

  it("moves a group into its wedge slots and holds them", () => {
    const world = flatWorld();
    const units = [
      world.spawn("greek-hoplite", 0, -10, -3),
      world.spawn("greek-hoplite", 0, -10, 0),
      world.spawn("greek-hippeus", 0, -10, 3),
      world.spawn("greek-toxotes", 0, -12, 0),
    ];
    expect(world.moveOrder(units, 8, 0, "wedge")).toBe(4);
    runUntilIdle(world, units);
    for (const unit of units) {
      expect(unit.formation).toBe("wedge");
      expect(unit.formationSlot).not.toBeNull();
      expect(Math.hypot(unit.x - unit.formationSlot!.x, unit.z - unit.formationSlot!.z)).toBeLessThan(1.2);
    }
    // The cavalry/heavy front is east of the archer at the back.
    const archer = units[3]!;
    expect(units.slice(0, 3).some((u) => u.x > archer.x + 1)).toBe(true);
    // No two soldiers share a slot.
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        expect(Math.hypot(units[i]!.x - units[j]!.x, units[i]!.z - units[j]!.z)).toBeGreaterThan(0.8);
      }
    }
  });

  it("does not chase a far stray out of formation", () => {
    const world = flatWorld();
    const units = [
      world.spawn("greek-hoplite", 0, -2, -2),
      world.spawn("greek-hoplite", 0, -2, 2),
      world.spawn("greek-hoplite", 0, -4, 0),
    ];
    world.moveOrder(units, 0, 0, "box");
    runUntilIdle(world, units, 6);
    const slots = units.map((u) => ({ ...u.formationSlot! }));
    const stray = world.spawn("greek-villager", 1, 7, 0);
    stray.stance = "noAttack";
    // The stray is inside sight (6) of the front rank but well beyond the
    // step-out distance: the formation should stand its ground.
    run(world, 3);
    for (let i = 0; i < units.length; i++) {
      expect(Math.hypot(units[i]!.x - slots[i]!.x, units[i]!.z - slots[i]!.z)).toBeLessThan(1.6);
    }
    expect(stray.hp).toBe(stray.def.hitPoints);
  });

  it("turtle formation shrugs off ranged fire", () => {
    const world = flatWorld();
    const target = world.spawn("greek-hoplite", 0, 0, 0);
    const loose = world.spawn("greek-hoplite", 0, 6, 0);
    target.formation = "turtle";
    const arrow = { damage: 20, type: "pierce" as const, range: 8, rate: 1, ranged: true };
    const before = target.hp;
    world.dealDamage(arrow, "archer", undefined, target, 1);
    const turtleDamage = before - target.hp;
    target.formation = null;
    target.hp = before;
    world.dealDamage(arrow, "archer", undefined, target, 1);
    const looseDamage = before - target.hp;
    expect(turtleDamage).toBeLessThan(looseDamage);
    expect(loose.hp).toBe(loose.def.hitPoints);
  });

  it("a plain move order dissolves the formation", () => {
    const world = flatWorld();
    const unit = world.spawn("greek-hoplite", 0, -6, 0);
    world.moveOrder([unit], 0, 0, "line");
    expect(unit.formation).toBe("line");
    world.moveOrder([unit], 6, 0);
    expect(unit.formation).toBeNull();
    expect(unit.formationSlot).toBeNull();
  });
});
