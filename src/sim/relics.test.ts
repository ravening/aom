import { describe, expect, it } from "vitest";
import { makeProp } from "./testing";
import { flatTerrain } from "./testing";
import { World } from "./world";

function relicWorld(relicId: string): { world: World; hero: ReturnType<World["spawn"]>; relic: ReturnType<typeof makeProp> } {
  const relic = makeProp("relic", 3, 0, 1, relicId);
  const world = new World(flatTerrain(40, 1.5), [relic]);
  world.addPlayer();
  world.addPlayer();
  const hero = world.spawn("greek-jason", 0, 0, 0);
  hero.hp = 100;
  world.moveOrder([hero], 3, 0);
  for (let i = 0; i < 40; i++) world.tick(1 / 20);
  return { world, hero, relic };
}

describe("relic bonuses", () => {
  it("a hero picks up the Aegis Shield, heals, and shrugs off more damage", () => {
    const { world, hero, relic } = relicWorld("aegis-shield");
    expect(hero.hasRelic).toBe(true);
    expect(hero.relicId).toBe("aegis-shield");
    expect(relic.amount).toBe(0);
    expect(hero.hp).toBe(140);
    const before = hero.hp;
    world.dealDamage({ damage: 20, type: "hack", range: 0, rate: 0 }, "infantry", undefined, hero, 1);
    const withRelic = before - hero.hp;
    hero.relicId = null;
    hero.hp = before;
    world.dealDamage({ damage: 20, type: "hack", range: 0, rate: 0 }, "infantry", undefined, hero, 1);
    const withoutRelic = before - hero.hp;
    expect(withRelic).toBeLessThan(withoutRelic);
  });

  it("the Spear of Peleus makes its carrier strike harder", () => {
    const { world, hero } = relicWorld("spear-of-peleus");
    const target = world.spawn("greek-hoplite", 1, 10, 0);
    target.stance = "noAttack";
    target.hp = 5000;
    const blow = { damage: 20, type: "hack" as const, range: 1.4, rate: 1 };
    const withRelic = world.dealDamage(blow, "hero", undefined, target, 0, hero);
    hero.relicId = null;
    target.hp = 5000;
    const withoutRelic = world.dealDamage(blow, "hero", undefined, target, 0, hero);
    expect(withRelic).toBeGreaterThan(withoutRelic);
  });

  it("the Golden Fleece boosts the whole town's favour", () => {
    const { world } = relicWorld("golden-fleece");
    expect(world.ownerRelicMultipliers(0).favor).toBeCloseTo(1.3, 5);
    const temple = world.placeBuilding("greek-temple", 0, -6, 0);
    temple.state = "complete";
    temple.progress = 1;
    const villager = world.spawn("greek-villager", 0, -4, 0);
    world.player(0).resources.favor = 0;
    world.worshipOrder([villager], temple);
    for (let i = 0; i < 100; i++) world.tick(1 / 20);
    const withFleece = world.player(0).resources.favor;
    // One worshipper earns 0.3/s; over 5s with the Fleece that is about 1.95.
    expect(withFleece).toBeGreaterThan(1.5);
  });

  it("the Oracle Eye lets its carrier spot enemies beyond normal sight", () => {
    const { world, hero } = relicWorld("oracle-eye");
    const foe = world.spawn("greek-hoplite", 1, hero.x + 10.5, hero.z);
    foe.stance = "noAttack";
    world.tick(1 / 20);
    expect(hero.attackTarget).toBe(foe);
  });

  it("a fallen carrier drops the relic for the next hero", () => {
    const { world, hero, relic } = relicWorld("lion-pelt");
    const deathX = hero.x;
    const deathZ = hero.z;
    hero.hp = 5;
    world.dealDamage({ damage: 999, type: "hack", range: 0, rate: 0 }, "infantry", undefined, hero, 1);
    expect(hero.alive).toBe(false);
    expect(hero.relicId).toBeNull();
    expect(relic.amount).toBe(1);
    expect(relic.x).toBeCloseTo(deathX, 5);
    expect(relic.z).toBeCloseTo(deathZ, 5);
    expect(world.propRespawned).toContain(relic);
    const foe = world.spawn("greek-jason", 1, deathX + 1, deathZ);
    foe.hp = 100;
    for (let i = 0; i < 20; i++) world.tick(1 / 20);
    expect(foe.relicId).toBe("lion-pelt");
  });
});
