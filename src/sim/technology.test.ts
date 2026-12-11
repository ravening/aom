import { describe, expect, it } from "vitest";
import { TECHNOLOGIES, technologiesFor, technology } from "../data/technologies";
import { MINOR_GODS, minorGod } from "../data/gods";
import { flatTerrain } from "./testing";
import { World } from "./world";

function worldWithTown(): World {
  const world = new World(flatTerrain(40, 2), []);
  world.addPlayer();
  world.addPlayer();
  const tc = world.placeBuilding("greek-town-center", 0, -10, 0);
  tc.state = "complete";
  const enemyTc = world.placeBuilding("greek-town-center", 1, 10, 0);
  enemyTc.state = "complete";
  const player = world.player(0);
  player.resources.food = 5000;
  player.resources.wood = 5000;
  player.resources.gold = 5000;
  return world;
}

function run(world: World, seconds: number): void {
  const ticks = Math.round(seconds * 20);
  for (let i = 0; i < ticks; i++) world.tick(1 / 20);
}

describe("technologies", () => {
  it("a tower offers the tower line and not the barracks line", () => {
    expect(technologiesFor("greek-tower").map((t) => t.id)).toContain("guard-tower");
    expect(technologiesFor("greek-tower").map((t) => t.id)).not.toContain("bronze-weapons");
    // The same rows serve every culture, whatever its building ids are.
    expect(technologiesFor("norse-tower").map((t) => t.id)).toContain("guard-tower");
    expect(technologiesFor("egyptian-barracks").map((t) => t.id)).toContain("bronze-armor");
  });

  it("refuses research in the wrong age, then takes the cost and finishes", () => {
    const world = worldWithTown();
    const tower = world.placeBuilding("greek-tower", 0, -4, 4);
    tower.state = "complete";
    const player = world.player(0);
    // Guard Tower needs the classical age.
    expect(world.research(tower, "guard-tower")).toBe(false);
    player.age = "classical";
    const food = player.resources.wood;
    expect(world.research(tower, "guard-tower")).toBe(true);
    expect(player.resources.wood).toBe(food - 150);
    expect(tower.researchQueue).toHaveLength(1);
    run(world, technology("guard-tower").time + 1);
    expect(player.technologies).toContain("guard-tower");
    expect(tower.researchQueue).toHaveLength(0);
    // Its damage and reach are now stronger, and it cannot be bought twice.
    const effect = world.technologyEffect(0);
    expect(effect.towerAttack).toBeGreaterThan(1);
    expect(effect.towerRange).toBeGreaterThan(0);
    expect(world.research(tower, "guard-tower")).toBe(false);
  });

  it("a researched weapon technology makes the owner's units hit harder", () => {
    function damageWith(techs: string[]): number {
      const world = worldWithTown();
      world.player(0).technologies.push(...techs);
      const attacker = world.spawn("greek-hoplite", 0, -3, 0);
      const target = world.spawn("greek-hoplite", 1, -1, 0);
      return world.dealDamage(attacker.def.attack!, "infantry", attacker.def.counters, target, 0, attacker);
    }
    expect(damageWith(["bronze-weapons"])).toBeGreaterThan(damageWith([]));
    // Armour works the other way round: the same blow lands for less.
    function takenWith(techs: string[]): number {
      const world = worldWithTown();
      world.player(1).technologies.push(...techs);
      const attacker = world.spawn("greek-hoplite", 0, -3, 0);
      const target = world.spawn("greek-hoplite", 1, -1, 0);
      return world.dealDamage(attacker.def.attack!, "infantry", attacker.def.counters, target, 0, attacker);
    }
    expect(takenWith(["bronze-armor"])).toBeLessThan(takenWith([]));
  });

  it("trained units benefit from a hit point technology", () => {
    const world = worldWithTown();
    world.player(0).technologies.push("levy-training");
    const unit = world.spawn("greek-hoplite", 0, -6, -6);
    expect(unit.hp).toBeGreaterThan(unit.def.hitPoints);
  });
});

describe("technology breadth", () => {
  it("reaches Age of Mythology scale with unique ids and sound prerequisites", () => {
    expect(TECHNOLOGIES.length).toBeGreaterThanOrEqual(180);
    const ids = new Set(TECHNOLOGIES.map((t) => t.id));
    expect(ids.size).toBe(TECHNOLOGIES.length);
    for (const tech of TECHNOLOGIES) {
      for (const required of tech.requires ?? []) expect(ids.has(required), `${tech.id} requires ${required}`).toBe(true);
    }
  });

  it("every minor god has two gated technologies in their own culture", () => {
    for (const god of MINOR_GODS) {
      const techs = TECHNOLOGIES.filter((t) => t.minorGod === god.id);
      expect(techs.map((t) => t.id).sort(), god.id).toEqual([`${god.id}-rites`, `${god.id}-wrath`].sort());
      expect(techs.every((t) => t.culture === god.culture), god.id).toBe(true);
    }
    // A Greek temple lists Greek god blessings, not the Norse ones.
    const greekTemple = technologiesFor("greek-temple").map((t) => t.id);
    expect(greekTemple).toContain("athena-rites");
    expect(greekTemple).not.toContain("freyja-rites");
  });

  it("minor-god technologies refuse research until the god is chosen", () => {
    const world = worldWithTown();
    const player = world.player(0);
    player.age = "classical";
    const temple = world.placeBuilding("greek-temple", 0, -4, -4);
    temple.state = "complete";
    player.resources.favor = 200;
    expect(world.research(temple, "athena-rites")).toBe(false);
    world.chooseMinorGod(0, "athena");
    expect(world.research(temple, "athena-rites")).toBe(true);
  });

  it("class lines apply to their own arm only", () => {
    const world = worldWithTown();
    world.player(0).technologies.push("infantry-copper-weapons", "archer-copper-armor");
    const effect = world.technologyEffect(0);
    expect(effect.infantryAttack).toBeCloseTo(1.1);
    expect(effect.archerAttack).toBe(1);
    expect(effect.archerArmor).toBe(1);
    expect(effect.infantryArmor).toBe(0);
    // A hardened infantry spawn arrives tougher; an archer does not.
    world.player(0).technologies.push("infantry-hardening");
    const hoplite = world.spawn("greek-hoplite", 0, -6, -6);
    expect(hoplite.hp).toBeGreaterThan(hoplite.def.hitPoints);
    const archer = world.spawn("greek-toxotes", 0, -6, -3);
    expect(archer.hp).toBe(archer.def.hitPoints);
  });

  it("the dock offers the warship lines", () => {
    const dockTechs = technologiesFor("greek-dock").map((t) => t.id);
    expect(dockTechs).toContain("ship-copper-weapons");
    expect(dockTechs).toContain("fire-ship-tactics");
  });
});

describe("temples and myth units", () => {
  it("the temple trains myth units, but only the ones whose god was chosen", () => {
    const world = worldWithTown();
    const player = world.player(0);
    player.age = "classical";
    const temple = world.placeBuilding("greek-temple", 0, -4, -4);
    temple.state = "complete";
    // Athena brings the Minotaur, Hermes the Centaur. Neither is available yet.
    expect(world.train(temple, "minotaur")).toBe(false);
    expect(world.train(temple, "centaur")).toBe(false);
    world.chooseMinorGod(0, "athena");
    expect(world.train(temple, "minotaur")).toBe(true);
    expect(world.train(temple, "centaur")).toBe(false);
    expect(player.godChoiceAges).toContain(minorGod("athena").age);
  });

  it("a new age asks for its god once, and not again afterwards", () => {
    const world = worldWithTown();
    const player = world.player(0);
    // No minor god is chosen in the archaic age, so nothing is asked.
    expect(world.pendingGodChoice(0)).toBe(false);
    player.age = "classical";
    expect(world.pendingGodChoice(0)).toBe(true);
    world.chooseMinorGod(0, "athena");
    expect(world.pendingGodChoice(0)).toBe(false);
    // Moving on to the heroic age asks again, for the heroic gods.
    player.age = "heroic";
    expect(world.pendingGodChoice(0)).toBe(true);
  });
});
