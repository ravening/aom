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

  it("Greek favour comes from worship, not from an idle temple", () => {
    const world = flatWorld();
    const temple = world.placeBuilding("greek-temple", 0, 5, 5);
    temple.state = "complete";
    const player = world.player(0);
    const before = player.resources.favor;
    run(world, 10);
    expect(player.resources.favor).toBe(before);

    const worshippers = [world.spawn("greek-villager", 0, 8, 5), world.spawn("greek-villager", 0, 2, 5)];
    expect(world.worshipOrder(worshippers, temple)).toBe(2);
    run(world, 10);
    expect(player.resources.favor).toBeGreaterThan(before + 4);
  });

  it("each culture earns favour its own way", () => {
    // Egyptian: monuments generate, temples do not.
    const egypt = flatWorld();
    egypt.player(0).culture = "egyptian";
    const temple = egypt.placeBuilding("egyptian-temple", 0, 5, 5);
    temple.state = "complete";
    const egyBefore = egypt.player(0).resources.favor;
    run(egypt, 6);
    expect(egypt.player(0).resources.favor).toBe(egyBefore);
    const monument = egypt.placeBuilding("egyptian-monument", 0, 9, 5);
    monument.state = "complete";
    run(egypt, 10);
    expect(egypt.player(0).resources.favor).toBeGreaterThan(egyBefore + 4);

    // Norse: no trickle at all when idle.
    const norse = flatWorld();
    norse.player(0).culture = "norse";
    const norseTemple = norse.placeBuilding("norse-temple", 0, 5, 5);
    norseTemple.state = "complete";
    const norseBefore = norse.player(0).resources.favor;
    run(norse, 10);
    expect(norse.player(0).resources.favor).toBe(norseBefore);

    // Atlantean: a slow trickle, faster with a Town Center.
    const atlantean = flatWorld();
    atlantean.player(0).culture = "atlantean";
    const atlBefore = atlantean.player(0).resources.favor;
    run(atlantean, 10);
    expect(atlantean.player(0).resources.favor).toBeGreaterThan(atlBefore + 2);
  });

  it("Norse favour is earned in combat, and Zeus' worship is faster", () => {
    const norse = flatWorld();
    norse.player(0).culture = "norse";
    const attacker = norse.spawn("norse-berserk", 0, 0, 0);
    const victim = norse.spawn("greek-hoplite", 1, 1, 0);
    const before = norse.player(0).resources.favor;
    norse.dealDamage({ damage: 100, type: "hack", range: 1.4, rate: 1.5 }, "infantry", {}, victim, 0, attacker);
    expect(norse.player(0).resources.favor).toBeGreaterThan(before + 2);

    const zeusWorld = flatWorld();
    zeusWorld.player(0).majorGod = "zeus";
    const zeusTemple = zeusWorld.placeBuilding("greek-temple", 0, 5, 5);
    zeusTemple.state = "complete";
    zeusWorld.worshipOrder([zeusWorld.spawn("greek-villager", 0, 8, 5)], zeusTemple);
    run(zeusWorld, 10);
    const zeusGain = zeusWorld.player(0).resources.favor;

    const hadesWorld = flatWorld();
    hadesWorld.player(0).majorGod = "hades";
    const hadesTemple = hadesWorld.placeBuilding("greek-temple", 0, 5, 5);
    hadesTemple.state = "complete";
    hadesWorld.worshipOrder([hadesWorld.spawn("greek-villager", 0, 8, 5)], hadesTemple);
    run(hadesWorld, 10);
    const hadesGain = hadesWorld.player(0).resources.favor;
    expect(zeusGain).toBeGreaterThan(hadesGain * 1.15);
  });

  it("major-god discounts apply to building costs", () => {
    const world = flatWorld();
    world.player(0).majorGod = "set";
    world.player(0).culture = "egyptian";
    const barracks = world.buildingCostFor("egyptian-barracks", 0);
    expect(barracks.wood).toBeLessThan(150);
    world.player(0).majorGod = "oranos";
    const house = world.buildingCostFor("greek-house", 0);
    expect(house.wood).toBeLessThan(25);
  });

  it("Hades' fallen soldiers return as Shades", () => {
    const world = flatWorld();
    world.player(0).majorGod = "hades";
    let shadeFound = false;
    for (let i = 0; i < 40 && !shadeFound; i++) {
      const soldier = world.spawn("greek-hoplite", 0, i, 0);
      world.dealDamage({ damage: 9999, type: "hack", range: 1, rate: 1 }, "infantry", {}, soldier, 1, null);
      shadeFound = world.units.some((u) => u.def.id === "shade" && u.alive);
    }
    expect(shadeFound).toBe(true);
  });

  it("Isis' monuments ward enemy god powers cast near them", () => {
    const world = flatWorld();
    const isis = world.player(1);
    isis.culture = "egyptian";
    isis.majorGod = "isis";
    const monument = world.placeBuilding("egyptian-monument", 1, 10, 0);
    monument.state = "complete";
    world.player(0).powers.push("bolt");
    const victim = world.spawn("greek-hoplite", 1, 10, 0);
    expect(world.castPower(0, "bolt", 10, 0, victim.id)).toBe(false);
    expect(world.player(0).usedPowers).not.toContain("bolt");
    const farVictim = world.spawn("greek-hoplite", 1, -15, 0);
    expect(world.castPower(0, "bolt", -15, 0, farVictim.id)).toBe(true);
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
