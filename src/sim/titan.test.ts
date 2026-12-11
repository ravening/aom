import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World } from "./world";

function titanWorld(majorGod: string): { world: World; gate: ReturnType<World["placeBuilding"]> } {
  const world = new World(flatTerrain(60, 1.5), []);
  const player = world.addPlayer();
  player.culture = "atlantean";
  player.majorGod = majorGod;
  player.age = "mythic";
  player.resources.food = 5000;
  player.resources.gold = 5000;
  player.resources.favor = 500;
  const tc = world.placeBuilding("atlantean-town-center", 0, -15, 0);
  tc.state = "complete";
  tc.progress = 1;
  const gate = world.placeBuilding("atlantean-titan-gate", 0, 10, 0);
  gate.state = "complete";
  gate.progress = 1;
  return { world, gate };
}

function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 20); i++) world.tick(1 / 20);
}

describe("Titan Gate ritual", () => {
  it("charges instead of queueing, then the Titan walks out", () => {
    const { world, gate } = titanWorld("kronos");
    expect(world.beginTitanRitual(gate)).toBe(true);
    expect(gate.ritualCharging).toBe(true);
    expect(gate.trainQueue).toHaveLength(0);
    expect(gate.ritualTotal).toBe(120);
    expect(world.player(0).resources.food).toBe(4000);
    expect(world.player(0).resources.gold).toBe(4000);
    expect(world.player(0).resources.favor).toBe(400);
    // Not twice: the gate can only charge one Titan at a time, and no second payment is taken.
    expect(world.beginTitanRitual(gate)).toBe(false);
    expect(world.player(0).resources.food).toBe(4000);
    run(world, 30);
    expect(gate.ritualProgress).toBeCloseTo(0.25, 1);
    expect(world.units.some((u) => u.def.id === "titan")).toBe(false);
    run(world, 95);
    const titan = world.units.find((u) => u.def.id === "titan");
    expect(titan).toBeDefined();
    expect(gate.ritualCharging).toBe(false);
  });

  it("Oranos charges the gate faster", () => {
    const { world, gate } = titanWorld("oranos");
    expect(world.beginTitanRitual(gate)).toBe(true);
    expect(gate.ritualTotal).toBeCloseTo(75, 5);
  });

  it("Kronos may raise a Titan without Hekate", () => {
    const { world, gate } = titanWorld("kronos");
    expect(world.player(0).minorGods).not.toContain("hekate");
    expect(world.beginTitanRitual(gate)).toBe(true);
  });

  it("destroying the gate cancels the ritual", () => {
    const { world, gate } = titanWorld("gaia");
    expect(world.beginTitanRitual(gate)).toBe(true);
    gate.hp = 1;
    world.dealDamage({ damage: 999, type: "crush", range: 0, rate: 0 }, "siege", {}, gate);
    expect(gate.alive).toBe(false);
    expect(gate.ritualCharging).toBe(false);
    run(world, 3);
    expect(world.units.some((u) => u.def.id === "titan")).toBe(false);
  });
});
