import { describe, expect, it } from "vitest";
import { generateProps, generateTerrain, heightAt, isLand, type Prop, type Terrain } from "./terrain";
import { flatTerrain, makeProp } from "./testing";
import { World } from "./world";
import { allCultures } from "../data/cultures";

const SEED = 4242;

function makeWorld(): { terrain: Terrain; world: World } {
  const terrain = generateTerrain(SEED, { cells: 64, cellSize: 1.5 });
  const props = generateProps(terrain, SEED);
  return { terrain, world: new World(terrain, props) };
}

/** A flat world with no props, for controlled movement tests. */
function flatWorld(): World {
  return new World(flatTerrain(40, 2), []);
}

/** Runs the world until every unit is idle or the tick budget runs out. Returns the longest detour any unit made in z. */
function runUntilIdle(world: World, maxTicks = 4000): number {
  let maxAbsZ = 0;
  for (let i = 0; i < maxTicks; i++) {
    world.tick(1 / 20);
    for (const unit of world.units) maxAbsZ = Math.max(maxAbsZ, Math.abs(unit.z));
    if (world.units.every((unit) => !unit.moving)) return maxAbsZ;
  }
  return maxAbsZ;
}

describe("World movement", () => {
  it("moves a unit to its destination", () => {
    const world = flatWorld();
    const unit = world.spawn("greek-villager", 0, -10, 0);
    const ordered = world.moveOrder([unit], 10, 0);
    expect(ordered).toBe(1);
    runUntilIdle(world);
    expect(Math.hypot(unit.x - 10, unit.z - 0)).toBeLessThan(0.6);
    expect(unit.state).toBe("idle");
  });

  it("moves a group to a formation around the target", () => {
    const world = flatWorld();
    const units = [
      world.spawn("greek-villager", 0, -10, -3),
      world.spawn("greek-villager", 0, -10, 0),
      world.spawn("greek-villager", 0, -10, 3),
      world.spawn("greek-villager", 0, -12, 0),
      world.spawn("greek-kataskopos", 0, -14, 0),
    ];
    world.moveOrder(units, 10, 5);
    runUntilIdle(world);
    for (const unit of units) {
      expect(unit.state).toBe("idle");
      // Each unit ends up near the target, not stacked on it.
      expect(Math.hypot(unit.x - 10, unit.z - 5)).toBeLessThan(4);
    }
    // No two units end up on top of each other.
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        const a = units[i]!;
        const b = units[j]!;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.4);
      }
    }
  });

  it("keeps units on land and off cliffs on a real island", () => {
    const { terrain, world } = makeWorld();
    const unit = world.spawn("greek-kataskopos", 0, 0, 0);
    // Send it across the map to the far side.
    world.moveOrder([unit], -terrain.maxX * 0.4, -terrain.maxZ * 0.4);
    runUntilIdle(world, 8000);
    expect(isLand(terrain, unit.x, unit.z, 0.3)).toBe(true);
    expect(heightAt(terrain, unit.x, unit.z)).toBeGreaterThan(terrain.waterLevel + 0.3);
  });

  it("walks around obstacles instead of through them", () => {
    // A solid block of trees right on the straight line between start and target.
    const props: Prop[] = [];
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        props.push(makeProp("tree", dx * 1.1, dz * 1.1, 1));
      }
    }
    const world = new World(flatTerrain(40, 2), props);
    const unit = world.spawn("greek-villager", 0, -8, 0);
    world.moveOrder([unit], 8, 0);
    const maxAbsZ = runUntilIdle(world);
    expect(Math.hypot(unit.x - 8, unit.z)).toBeLessThan(1.2);
    // The straight way is blocked, so the unit detoured around the block.
    expect(world.grid.hasLineOfSight(-8, 0, 8, 0)).toBe(false);
    expect(maxAbsZ).toBeGreaterThan(2.5);
  });

  it("snaps a blocked spawn to walkable ground", () => {
    const { terrain, world } = makeWorld();
    const cornerX = terrain.minX + 1;
    const cornerZ = terrain.minZ + 1;
    expect(world.grid.isBlockedWorld(cornerX, cornerZ)).toBe(true);
    const unit = world.spawn("greek-villager", 0, cornerX, cornerZ);
    expect(world.grid.isBlockedWorld(unit.x, unit.z)).toBe(false);
  });

  it("does not order dead units", () => {
    const world = flatWorld();
    const unit = world.spawn("greek-villager", 0, -5, 0);
    unit.hp = 0;
    expect(world.moveOrder([unit], 5, 0)).toBe(0);
    expect(unit.moving).toBe(false);
  });

  it("selects units in a box by owner", () => {
    const world = flatWorld();
    const a = world.spawn("greek-villager", 0, 0, 0);
    world.spawn("greek-villager", 0, 5, 5);
    world.spawn("greek-villager", 1, 1, 1);
    const selected = world.unitsInBox(0, -2, 2, -2, 2);
    expect(selected).toEqual([a]);
  });
});

describe("World creatures: pets and wildlife", () => {
  it("a cheat pet stays where it is spawned instead of fleeing its owner", () => {
    const world = flatWorld();
    const villager = world.spawn("greek-villager", 0, 0, 0);
    const bear = world.spawn("laser-bear", 0, 4, 0);
    const spawnX = bear.x;
    const spawnZ = bear.z;
    for (let i = 0; i < 20 * 20; i++) world.tick(1 / 20);
    // It may be nudged by the crowd, but it must not run off across the map.
    expect(Math.hypot(bear.x - spawnX, bear.z - spawnZ)).toBeLessThan(4);
    expect(bear.def.name).toBe("Laser Bear");
    expect(villager.alive).toBe(true);
  });

  it("a pet takes orders like any other unit", () => {
    const world = flatWorld();
    const bear = world.spawn("laser-bear", 0, 0, 0);
    expect(world.moveOrder([bear], 12, 0)).toBe(1);
    for (let i = 0; i < 20 * 10; i++) world.tick(1 / 20);
    expect(Math.hypot(bear.x - 12, bear.z - 0)).toBeLessThan(1.5);
  });

  it("wildlife still flees and can be hunted, a pet cannot", () => {
    const world = flatWorld();
    const hunter = world.spawn("greek-villager", 0, 0, 0);
    const deer = world.spawn("deer", 1, 5, 0);
    const bear = world.spawn("laser-bear", 0, -6, 0);
    // The deer is food and runs from the villager; the bear is a unit, not a meal.
    expect(deer.foodAmount).toBeGreaterThan(0);
    expect(bear.foodAmount).toBe(0);
    expect(world.gatherNearest([hunter], "food")).toBe(1);
    expect(hunter.gatherTarget?.kind).toBe("animal");
    expect((hunter.gatherTarget as { unit: { id: number } }).unit.id).toBe(deer.id);
  });

  it("a pet fights the owner's enemies with its own attack", () => {
    const world = flatWorld();
    const bear = world.spawn("laser-bear", 0, 0, 0);
    const foe = world.spawn("greek-hoplite", 1, 8, 0);
    foe.hp = 5000; // outlast the test window
    for (let i = 0; i < 20 * 10; i++) world.tick(1 / 20);
    expect(foe.hp).toBeLessThan(5000);
    expect(bear.alive).toBe(true);
  });
});

describe("attack approach movement", () => {
  it("attackers reach and raze a town without teleporting or spinning", () => {
    const world = new World(flatTerrain(80, 1.5), []);
    world.addPlayer();
    world.addPlayer();
    const mine = world.placeBuilding("greek-town-center", 0, -35, 0);
    mine.state = "complete";
    mine.progress = 1;
    const theirs = world.placeBuilding("greek-town-center", 1, 35, 0);
    theirs.state = "complete";
    theirs.progress = 1;
    // A building cluster around the target town, like a real base: units must
    // pick their way in without snapping between cells or reversing course.
    for (const [x, z] of [[-27, -4], [-27, 4], [-42, -5], [-42, 5], [-35, -8], [-35, 8]] as const) {
      const b = world.placeBuilding("greek-house", 0, x, z);
      b.state = "complete";
      b.progress = 1;
    }
    const attackers = Array.from({ length: 8 }, (_, i) =>
      world.spawn(i % 2 === 0 ? "greek-hoplite" : "greek-toxotes", 1, 30 + (i % 3), -3 + i),
    );
    world.attackOrder(attackers, mine);
    let maxStep = 0;
    let flips = 0;
    for (let t = 0; t < 20 * 120; t++) {
      const before = attackers.map((u) => ({ x: u.x, z: u.z, heading: u.heading }));
      world.tick(1 / 20);
      attackers.forEach((u, i) => {
        if (!u.alive) return;
        const b = before[i]!;
        const step = Math.hypot(u.x - b.x, u.z - b.z);
        // One tick may never move a unit further than its stride allows
        // (plus a separation shove): a bigger jump is a teleport snap.
        maxStep = Math.max(maxStep, step - u.def.speed * (1 / 20) * 1.5);
        let dh = u.heading - b.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        if (Math.abs(dh) > Math.PI / 2) flips++;
      });
    }
    expect(maxStep).toBeLessThanOrEqual(0.15);
    expect(flips).toBeLessThan(attackers.length * 4);
    expect(mine.hp).toBeLessThan(mine.def.hitPoints);
  });
});

describe("a razed town can be rebuilt", () => {
  it("frees the settlement spot when a Town Center is destroyed", () => {
    const world = new World(flatTerrain(60, 2), []);
    world.addPlayer();
    world.addPlayer();
    // Exactly two settlement spots, so the counting below is unambiguous.
    world.settlements.length = 0;
    world.settlements.push({ x: -10, z: 0, usedBy: -1 }, { x: 10, z: 0, usedBy: -1 });
    const tc = world.placeBuilding("greek-town-center", 0, -10, 0);
    tc.state = "complete";
    expect(world.settlements.find((s) => Math.abs(s.x + 10) < 4)!.usedBy).toBe(0);
    expect(world.freeSettlements()).toHaveLength(1);
    // Raze it: the spot comes back, so a town can rise there again.
    tc.hp = 1;
    world.dealDamage({ damage: 99, type: "crush", range: 0, rate: 0 }, "siege", {}, tc);
    expect(tc.alive).toBe(false);
    expect(world.settlements.find((s) => Math.abs(s.x + 10) < 4)!.usedBy).toBe(-1);
    expect(world.freeSettlements()).toHaveLength(2);
    // And a new Town Center may actually be placed there.
    expect(world.canPlace("greek-town-center", -10, 0).ok).toBe(true);
    const rebuilt = world.placeBuilding("greek-town-center", 0, -10, 0);
    expect(rebuilt.owner).toBe(0);
    expect(world.freeSettlements()).toHaveLength(1);
  });

  it("offers the Town Center in every culture's build menu", () => {
    for (const cult of allCultures()) {
      expect(cult.buildMenu, cult.id).toContain(cult.townCenter);
    }
  });
});
