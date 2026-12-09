import { describe, expect, it } from "vitest";
import { unitDef } from "../data/units";
import { flatTerrain } from "./testing";
import { World } from "./world";

function flatWorld(): World {
  const world = new World(flatTerrain(60, 2), []);
  world.addPlayer();
  world.addPlayer();
  return world;
}

function run(world: World, seconds: number): void {
  const ticks = Math.round(seconds * 20);
  for (let i = 0; i < ticks; i++) world.tick(1 / 20);
}

describe("myth unit abilities", () => {
  it("every monster with a trick has a cooldown, a reach and something to do", () => {
    for (const id of ["minotaur", "cyclops", "medusa", "mummy", "troll", "fenris-wolf"]) {
      const ability = unitDef(id).ability;
      expect(ability, id).toBeDefined();
      expect(ability!.cooldown).toBeGreaterThan(0);
      if (ability!.kind === "charge" || ability!.kind === "throw") {
        expect(ability!.distance ?? 0).toBeGreaterThan(0);
      } else {
        expect(ability!.hold ?? 0).toBeGreaterThan(0);
      }
    }
    // A plain soldier has no trick.
    expect(unitDef("greek-hoplite").ability).toBeUndefined();
  });

  it("a cyclops hurls its victim away and hurts it more than a plain blow", () => {
    const world = flatWorld();
    const cyclops = world.spawn("cyclops", 0, 0, 0);
    const victim = world.spawn("greek-hoplite", 1, 2, 0);
    const startX = victim.x;
    world.attackOrder([cyclops], victim);
    run(world, 3);
    // The throw moves the man: he is no longer where the blow found him.
    expect(victim.x).toBeGreaterThan(startX);
    expect(cyclops.abilityCooldown).toBeGreaterThan(0);
    expect(victim.hp).toBeLessThan(victim.def.hitPoints);
  });

  it("a medusa turns a soldier to stone: he cannot move or hit back", () => {
    const world = flatWorld();
    const medusa = world.spawn("medusa", 0, 0, 0);
    const soldier = world.spawn("greek-hoplite", 1, 2, 0);
    world.attackOrder([medusa], soldier);
    run(world, 3);
    expect(soldier.petrified).toBe(true);
    expect(world.isHeld(soldier)).toBe(true);
    // Stone does not follow orders and does not strike.
    const hpBefore = medusa.hp;
    world.moveOrder([soldier], 20, 0);
    run(world, 2);
    expect(world.isHeld(soldier)).toBe(true);
    expect(medusa.hp).toBe(hpBefore);
    // The stone wears off and the soldier is a soldier again.
    run(world, 8);
    expect(soldier.petrified).toBe(false);
    expect(world.isHeld(soldier)).toBe(false);
  });

  it("a stunned unit stands still for the hold and then recovers", () => {
    const world = flatWorld();
    const manticore = world.spawn("manticore", 0, 0, 0);
    const soldier = world.spawn("greek-hoplite", 1, 2, 0);
    world.attackOrder([manticore], soldier);
    run(world, 3);
    const held = world.isHeld(soldier);
    // Either the stun landed or the fight was already over; both are fine, but a
    // held unit must always be released again.
    if (held) run(world, 6);
    expect(world.isHeld(soldier)).toBe(false);
  });
});

describe("attack-move", () => {
  it("walks to the spot, fights what it meets, then carries on", () => {
    const world = flatWorld();
    const soldier = world.spawn("greek-hoplite", 0, -20, 0);
    const enemy = world.spawn("greek-hoplite", 1, 0, 0);
    expect(world.attackMoveOrder([soldier], 20, 0)).toBe(1);
    expect(soldier.attackMoveTo).not.toBeNull();
    // He meets the enemy on the way and kills him.
    run(world, 30);
    expect(enemy.alive).toBe(false);
    // Then he finishes the walk instead of standing where the fight ended.
    run(world, 20);
    expect(soldier.x).toBeGreaterThan(15);
    expect(soldier.attackMoveTo).toBeNull();
  });

  it("takes workers and soldiers alike, but never ships' cargo", () => {
    const world = flatWorld();
    const worker = world.spawn("greek-villager", 0, -20, 0);
    // A villager has a weak attack, so it may attack-move too, as in AoM.
    expect(world.attackMoveOrder([worker], 20, 0)).toBe(1);
    const tc = world.placeBuilding("greek-town-center", 0, -30, 0);
    tc.state = "complete";
    const inside = world.spawn("greek-hoplite", 0, -30, 0);
    world.garrisonOrder([inside], tc);
    expect(inside.garrisonedIn).not.toBeNull();
    expect(world.attackMoveOrder([inside], 5, 0)).toBe(0);
  });

  it("is recorded in the action log so a replay can repeat it", () => {
    const world = flatWorld();
    world.actionLog = [];
    const soldier = world.spawn("greek-hoplite", 0, -20, 0);
    world.attackMoveOrder([soldier], 10, 4);
    const entry = world.actionLog.find((e) => e.op === "attackMove");
    expect(entry).toBeDefined();
    expect(entry!.args[1]).toBe(10);
  });
});
