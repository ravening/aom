import { describe, expect, it } from "vitest";
import { minorGodChoices } from "../data/gods";
import { flatTerrain, makeProp } from "./testing";
import { World } from "./world";

function flatWorld(): World {
  const world = new World(flatTerrain(40, 2), []);
  world.addPlayer();
  world.addPlayer();
  return world;
}

function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 20); i++) world.tick(1 / 20);
}

describe("ages and gods", () => {
  it("advances through the ages, costing resources, and offers two minor gods each time", () => {
    const world = flatWorld();
    const player = world.player(0);
    player.resources.food = 5000;
    player.resources.gold = 5000;

    expect(player.age).toBe("archaic");
    expect(world.startAgeAdvance(0)).toBe(true);
    expect(player.resources.food).toBe(4600); // classical costs 400 food
    run(world, 45);
    expect(player.age).toBe("classical");

    // Zeus offers Athena and Hermes in the classical age.
    const choices = minorGodChoices(player.majorGod, player.age, player.minorGods);
    expect(choices.map((g) => g.id).sort()).toEqual(["athena", "hermes"]);
    world.chooseMinorGod(0, "athena");
    expect(player.minorGods).toEqual(["athena"]);
    expect(player.powers).toEqual(["restoration"]);

    // Soldiers need the classical age, which we just reached.
    const barracks = world.placeBuilding("greek-barracks", 0, 6, 6);
    barracks.state = "complete";
    expect(world.train(barracks, "greek-hoplite")).toBe(true);
  });

  it("refuses an age advance without resources", () => {
    const world = flatWorld();
    world.player(0).resources.food = 10;
    expect(world.startAgeAdvance(0)).toBe(false);
  });

  it("temples generate favor over time", () => {
    const world = flatWorld();
    const temple = world.placeBuilding("greek-temple", 0, 5, 5);
    temple.state = "complete";
    const before = world.player(0).resources.favor;
    run(world, 10);
    expect(world.player(0).resources.favor).toBeGreaterThan(before + 4);
  });
});

describe("god powers", () => {
  it("Bolt destroys a target unit and can only be used once", () => {
    const world = flatWorld();
    const player = world.player(0);
    player.powers.push("bolt");
    const enemy = world.spawn("greek-hippeus", 1, 5, 5);
    expect(world.castPower(0, "bolt", 5, 5, enemy.id)).toBe(true);
    expect(enemy.alive).toBe(false);
    expect(world.castPower(0, "bolt", 0, 0, -1)).toBe(false); // used up
  });

  it("Lightning Storm damages every enemy in the area", () => {
    const world = flatWorld();
    world.player(0).powers.push("lightning-storm");
    const a = world.spawn("greek-hoplite", 1, 3, 0);
    const b = world.spawn("greek-hoplite", 1, -3, 0);
    const far = world.spawn("greek-hoplite", 1, 30, 30);
    world.castPower(0, "lightning-storm", 0, 0);
    expect(a.hp).toBeLessThan(a.def.hitPoints);
    expect(b.hp).toBeLessThan(b.def.hitPoints);
    expect(far.hp).toBe(far.def.hitPoints);
  });

  it("Restoration heals own units in an area", () => {
    const world = flatWorld();
    world.player(0).powers.push("restoration");
    const unit = world.spawn("greek-hoplite", 0, 2, 0);
    unit.hp = 10;
    world.castPower(0, "restoration", 0, 0);
    expect(unit.hp).toBe(unit.def.hitPoints); // healed to full (capped)
  });

  it("Ceasefire stops all fighting for its duration", () => {
    const world = flatWorld();
    world.player(0).powers.push("ceasefire");
    const a = world.spawn("greek-hoplite", 0, 0, 0);
    const b = world.spawn("greek-hoplite", 1, 2, 0);
    world.attackOrder([a], b);
    run(world, 1);
    const hpBefore = b.hp;
    world.castPower(0, "ceasefire", 0, 0);
    run(world, 5);
    expect(b.hp).toBe(hpBefore); // no damage during ceasefire
    expect(a.state).not.toBe("attack");
  });

  it("Curse turns enemies into goats temporarily", () => {
    const world = flatWorld();
    world.player(0).powers.push("curse");
    const enemy = world.spawn("greek-hoplite", 1, 2, 0);
    world.castPower(0, "curse", 0, 0);
    expect(enemy.def.id).toBe("goat");
    run(world, 35);
    expect(enemy.def.id).toBe("greek-hoplite"); // restored
  });

  it("Pestilence silences enemy buildings so their queue stops", () => {
    const world = flatWorld();
    world.player(0).powers.push("pestilence");
    const enemyTc = world.placeBuilding("greek-town-center", 1, 4, 0);
    enemyTc.state = "complete";
    world.player(1).resources.food = 500;
    expect(world.train(enemyTc, "greek-villager")).toBe(true);
    world.castPower(0, "pestilence", 4, 0);
    run(world, 5);
    // The queue was silenced the whole time, so almost no progress was made.
    expect(enemyTc.trainQueue[0]!.remaining).toBeGreaterThan(11.5);
  });

  it("Plenty grants resources", () => {
    const world = flatWorld();
    world.player(0).powers.push("plenty");
    world.castPower(0, "plenty");
    expect(world.player(0).resources.food).toBe(350);
    expect(world.player(0).resources.gold).toBe(300);
  });

  it("Earthquake damages enemy buildings", () => {
    const world = flatWorld();
    world.player(0).powers.push("earthquake");
    const house = world.placeBuilding("greek-house", 1, 3, 0);
    house.state = "complete";
    world.castPower(0, "earthquake", 0, 0);
    expect(house.hp).toBeLessThan(house.def.hitPoints);
  });
});

describe("relics", () => {
  it("a hero picks up a relic by walking over it", () => {
    const relic = makeProp("relic", 3, 0);
    const world = new World(flatTerrain(40, 2), [relic]);
    world.addPlayer();
    const hero = world.spawn("greek-jason", 0, 0, 0);
    world.moveOrder([hero], 3, 0);
    run(world, 10);
    expect(hero.hasRelic).toBe(true);
    expect(relic.amount).toBe(0);
  });
});
