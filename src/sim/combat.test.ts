import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World } from "./world";

function flatWorld(): World {
  const world = new World(flatTerrain(40, 2), []);
  world.addPlayer();
  world.addPlayer();
  return world;
}

function run(world: World, seconds: number): void {
  const ticks = Math.round(seconds * 20);
  for (let i = 0; i < ticks; i++) world.tick(1 / 20);
}

describe("combat", () => {
  it("an attack order makes a hoplite kill an enemy villager", () => {
    const world = flatWorld();
    const hoplite = world.spawn("greek-hoplite", 0, -3, 0);
    const enemy = world.spawn("greek-villager", 1, 3, 0);
    expect(world.attackOrder([hoplite], enemy)).toBe(1);
    run(world, 30);
    expect(enemy.alive).toBe(false);
    expect(hoplite.alive).toBe(true);
  });

  it("counters matter: a hoplite beats cavalry faster than an archer does", () => {
    function fight(attackerId: string): number {
      const world = flatWorld();
      const attacker = world.spawn(attackerId, 0, -2, 0);
      const enemy = world.spawn("greek-hippeus", 1, 2, 0);
      world.attackOrder([attacker], enemy);
      run(world, 60);
      return enemy.hp;
    }
    // Hoplite has a x2 counter vs cavalry; toxotes has none vs cavalry.
    expect(fight("greek-hoplite")).toBeLessThan(fight("greek-toxotes"));
  });

  it("armour reduces damage but never below 1", () => {
    const world = flatWorld();
    const attacker = world.spawn("greek-toxotes", 0, 0, 0);
    const target = world.spawn("greek-hoplite", 1, 2, 0);
    const before = target.hp;
    const damage = world.dealDamage(attacker.def.attack!, "archer", attacker.def.counters, target);
    // 7 pierce * 2 (archer vs infantry) - 6 pierce armour = 8
    expect(damage).toBe(8);
    expect(target.hp).toBe(before - 8);
    // Buildings have little pierce armour, so arrows hurt them; crush armour is high.
    const wall = world.placeBuilding("greek-wall", 1, 10, 10);
    const d2 = world.dealDamage(attacker.def.attack!, "archer", {}, wall);
    expect(d2).toBe(7); // 7 pierce - 0 pierce armour
    // A crush attack against high crush armour still deals 1.
    const d3 = world.dealDamage({ damage: 3, type: "crush", range: 1, rate: 1 }, "siege", {}, wall);
    expect(d3).toBe(1);
  });

  it("records where each blow lands, on units and buildings alike", () => {
    const world = flatWorld();
    const attacker = world.spawn("greek-toxotes", 0, 0, 0);
    const target = world.spawn("greek-hoplite", 1, 2, 0);
    const before = world.hitEvents.length;
    world.dealDamage(attacker.def.attack!, "archer", attacker.def.counters, target);
    expect(world.hitEvents.length).toBe(before + 1);
    const hit = world.hitEvents.at(-1)!;
    expect(hit.owner).toBe(1);
    expect(hit.name).toBe("Hoplite");
    expect(hit.ranged).toBe(true);
    expect(hit.x).toBeCloseTo(target.x);
    expect(hit.z).toBeCloseTo(target.z);
    // A building is recorded too, so a town under siege is never silent.
    const wall = world.placeBuilding("greek-wall", 1, 10, 10);
    world.dealDamage(attacker.def.attack!, "archer", {}, wall);
    const wallHit = world.hitEvents.at(-1)!;
    expect(wallHit.owner).toBe(1);
    expect(wallHit.name).toBe("Wall");
    expect(wallHit.x).toBeCloseTo(wall.x);
  });

  it("an aggressive unit auto-attacks an enemy that walks into its sight", () => {
    const world = flatWorld();
    const hoplite = world.spawn("greek-hoplite", 0, 0, 0);
    const enemy = world.spawn("greek-villager", 1, 4, 0);
    run(world, 20);
    expect(enemy.alive).toBe(false);
    expect(hoplite.attackTarget).toBeNull(); // target died
  });

  it("a stand-ground unit does not chase but still fights in range", () => {
    const world = flatWorld();
    const hoplite = world.spawn("greek-hoplite", 0, 0, 0);
    hoplite.stance = "stand";
    const enemy = world.spawn("greek-villager", 1, 30, 0);
    run(world, 10);
    expect(enemy.alive).toBe(true); // out of range, not chased
    expect(hoplite.x).toBeCloseTo(0, 1);
    // Now walk the enemy into range.
    world.moveOrder([enemy], 2, 0);
    run(world, 30);
    expect(enemy.alive).toBe(false);
  });

  it("an army standing in an enemy town tears its buildings down without an order", () => {
    const world = flatWorld();
    const enemyTc = world.placeBuilding("greek-town-center", 1, 8, 0);
    enemyTc.state = "complete";
    const soldiers = [0, 1, 2].map((i) => world.spawn("greek-hoplite", 0, 3 + i, 1));
    run(world, 25);
    expect(enemyTc.hp).toBeLessThan(enemyTc.def.hitPoints);
    // And once the first building falls, they carry on with whatever is next.
    expect(soldiers.every((u) => u.attackTarget !== null || !u.alive)).toBe(true);
  });

  it("a unit shot from outside its sight turns on the attacker", () => {
    const world = flatWorld();
    const guard = world.spawn("greek-hoplite", 0, 0, 0);
    const archer = world.spawn("greek-toxotes", 1, guard.def.sight + 4, 0);
    // Nothing in sight yet, so the guard is idle.
    run(world, 2);
    expect(guard.state).toBe("idle");
    // One arrow lands from beyond its sight: it must not just stand there.
    world.dealDamage(archer.def.attack!, "archer", archer.def.counters, guard, 1, archer);
    run(world, 1);
    expect(guard.state).toBe("attack");
    expect(guard.attackTarget).toBe(archer);
    run(world, 20);
    expect(archer.hp).toBeLessThan(archer.def.hitPoints);
  });

  it("a hit is recorded with the attacker's position and the victim's id", () => {
    const world = flatWorld();
    const archer = world.spawn("greek-toxotes", 0, 0, 0);
    const target = world.spawn("greek-hoplite", 1, 6, 0);
    world.dealDamage(archer.def.attack!, "archer", archer.def.counters, target, 0, archer);
    const hit = world.hitEvents.at(-1)!;
    // The picture draws the arrow from here to there, so both ends are needed.
    expect(hit.targetId).toBe(target.id);
    expect(hit.fromX).toBeCloseTo(archer.x);
    expect(hit.damage).toBeGreaterThan(0);
  });

  it("a no-attack unit never fights on its own", () => {
    const world = flatWorld();
    const villager = world.spawn("greek-villager", 0, 0, 0);
    villager.stance = "noAttack";
    const enemy = world.spawn("greek-villager", 1, 1.5, 0);
    enemy.stance = "noAttack"; // neither side attacks
    run(world, 10);
    expect(enemy.alive).toBe(true);
    expect(villager.hp).toBe(villager.def.hitPoints);
    expect(villager.attackTarget).toBeNull();
  });

  it("a tower shoots enemies that come into range", () => {
    const world = flatWorld();
    const tower = world.placeBuilding("greek-tower", 0, 0, 0);
    tower.state = "complete";
    const enemy = world.spawn("greek-villager", 1, 6, 0);
    run(world, 30);
    expect(enemy.alive).toBe(false);
  });

  it("buildings can be razed and their ground is freed", () => {
    const world = flatWorld();
    const house = world.placeBuilding("greek-house", 1, 5, 0);
    house.state = "complete";
    expect(world.grid.isBlockedWorld(5, 0)).toBe(true);
    const hoplite = world.spawn("greek-hoplite", 0, 0, 0);
    // Siege would be better; a hoplite still chips it down (crush armour only helps vs crush).
    world.attackOrder([hoplite], house);
    run(world, 120);
    expect(house.alive).toBe(false);
    expect(world.grid.isBlockedWorld(5, 0)).toBe(false);
  });

  it("units stop attacking dead targets and go idle", () => {
    const world = flatWorld();
    const a = world.spawn("greek-hoplite", 0, 0, 0);
    const b = world.spawn("greek-hoplite", 0, 3, 0);
    const enemy = world.spawn("greek-villager", 1, 1.5, 0);
    world.attackOrder([a, b], enemy);
    run(world, 30);
    expect(enemy.alive).toBe(false);
    expect(a.state).toBe("idle");
    expect(b.state).toBe("idle");
  });
});
