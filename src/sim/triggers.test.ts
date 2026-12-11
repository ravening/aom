import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World } from "./world";
import type { TriggerDef } from "./triggers";

function flatWorld(): World {
  const world = new World(flatTerrain(40, 2), []);
  world.addPlayer();
  world.addPlayer();
  return world;
}

function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 20); i++) world.tick(1 / 20);
}

describe("scenario triggers", () => {
  it("fires a timer trigger once with its dialogue", () => {
    const world = flatWorld();
    world.triggers = [
      {
        id: "t1",
        once: true,
        condition: { type: "timer", afterSeconds: 2 },
        actions: [{ type: "dialogue", speaker: "Bromios", text: "Drums in the hills…" }],
      },
    ];
    run(world, 1.5);
    expect(world.triggerEvents).toEqual([]);
    run(world, 1);
    expect(world.triggerEvents).toEqual([{ kind: "dialogue", speaker: "Bromios", text: "Drums in the hills…" }]);
    world.triggerEvents.length = 0;
    run(world, 3);
    expect(world.triggerEvents).toEqual([]);
  });

  it("repeatable timers fire on every interval", () => {
    const world = flatWorld();
    world.triggers = [
      {
        id: "t2",
        once: false,
        condition: { type: "timer", afterSeconds: 1 },
        actions: [{ type: "chat", text: "tick" }],
      },
    ];
    run(world, 3.5);
    expect(world.triggerEvents.filter((e) => e.kind === "chat")).toHaveLength(3);
  });

  it("kill counters respect def filters", () => {
    const world = flatWorld();
    world.triggers = [
      {
        id: "t3",
        once: true,
        condition: { type: "unitKilled", count: 2, defId: "greek-hoplite" },
        actions: [{ type: "chat", text: "The raiders thin…" }],
      },
    ];
    const killOne = (x: number) => {
      const unit = world.spawn("greek-hoplite", 1, x, 0);
      world.dealDamage({ damage: 9999, type: "hack", range: 1, rate: 1 }, "infantry", {}, unit, 0, null);
    };
    killOne(0);
    run(world, 0.5);
    expect(world.triggerEvents).toEqual([]);
    killOne(3);
    run(world, 0.5);
    expect(world.triggerEvents).toEqual([{ kind: "chat", text: "The raiders thin…" }]);
  });

  it("spawn and resource actions apply immediately", () => {
    const world = flatWorld();
    world.triggers = [
      {
        id: "t4",
        once: true,
        condition: { type: "timer", afterSeconds: 1 },
        actions: [
          { type: "spawnUnit", defId: "greek-hoplite", owner: 1, x: 5, z: 5 },
          { type: "giveResources", owner: 0, food: 100 },
        ],
      },
    ];
    const foodBefore = world.player(0).resources.food;
    run(world, 1.5);
    expect(world.units.some((u) => u.def.id === "greek-hoplite" && u.owner === 1)).toBe(true);
    expect(world.player(0).resources.food).toBe(foodBefore + 100);
  });

  it("area entry and building-loss conditions fire their events", () => {
    const world = flatWorld();
    world.triggers = [
      {
        id: "t5",
        once: true,
        condition: { type: "unitEntersArea", x: 5, z: 5, radius: 4, owner: 1 },
        actions: [{ type: "chat", text: "They're inside the palisade!" }],
      },
      {
        id: "t6",
        once: true,
        condition: { type: "buildingDestroyed", owner: 1 },
        actions: [{ type: "winPlayer", owner: 0 }],
      },
    ];
    run(world, 0.3);
    expect(world.triggerEvents).toEqual([]);
    world.spawn("greek-hoplite", 1, 5, 5);
    run(world, 0.5);
    expect(world.triggerEvents).toContainEqual({ kind: "chat", text: "They're inside the palisade!" });

    const house = world.placeBuilding("greek-house", 1, -8, 0);
    house.state = "complete";
    world.dealDamage({ damage: 99999, type: "crush", range: 1, rate: 1 }, "siege", { building: 1 }, house, 0, null);
    run(world, 0.2);
    expect(world.triggerEvents).toContainEqual({ kind: "win", owner: 0 });
  });

  it("playerSwitch turns a detachment to the other side (betrayal)", () => {
    const world = flatWorld();
    const turncoat = world.spawn("norse-berserk", 0, -5, 0);
    const loyal = world.spawn("greek-hoplite", 0, -5, 3);
    world.triggers = [
      {
        id: "betray",
        once: true,
        condition: { type: "timer", afterSeconds: 1 },
        actions: [{ type: "playerSwitch", fromOwner: 0, toOwner: 1, defId: "norse-berserk" }],
      },
    ];
    run(world, 2);
    expect(turncoat.owner).toBe(1);
    expect(loyal.owner).toBe(0);
  });

  it("transformUnit reveals a unit in its true form", () => {
    const world = flatWorld();
    const skult = world.spawn("norse-hersir", 1, 3, 0);
    world.triggers = [
      {
        id: "reveal",
        once: true,
        condition: { type: "timer", afterSeconds: 1 },
        actions: [{ type: "transformUnit", fromDefId: "norse-hersir", toDefId: "stalker", owner: 1 }],
      },
    ];
    run(world, 2);
    expect(skult.def.id).toBe("stalker");
  });

  it("cameraTrack emits its authored points", () => {
    const world = flatWorld();
    world.triggers = [
      {
        id: "cam",
        once: true,
        condition: { type: "timer", afterSeconds: 1 },
        actions: [{ type: "cameraTrack", points: [{ x: 1, z: 2 }, { x: 3, z: 4 }] }],
      },
    ];
    run(world, 2);
    expect(world.triggerEvents).toContainEqual({ kind: "cameraTrack", points: [{ x: 1, z: 2 }, { x: 3, z: 4 }] });
  });

  it("trigger definitions round-trip through JSON (save format)", () => {
    const defs: TriggerDef[] = [
      {
        id: "x",
        once: true,
        condition: { type: "unitEntersArea", x: 1, z: 2, radius: 3, owner: 0 },
        actions: [{ type: "dialogue", speaker: "Kassandra", text: "There." }],
      },
    ];
    const parsed = JSON.parse(JSON.stringify(defs)) as TriggerDef[];
    expect(parsed).toEqual(defs);
  });
});
