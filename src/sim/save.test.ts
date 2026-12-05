import { describe, expect, it } from "vitest";
import { generateProps, generateTerrain } from "./terrain";
import { deserializeWorld, serializeWorld } from "./save";
import { World } from "./world";

const SEED = 31337;

describe("save/load", () => {
  it("round-trips the whole simulation state", () => {
    const terrain = generateTerrain(SEED);
    const props = generateProps(terrain, SEED);
    const world = new World(terrain, props);
    world.addPlayer();
    world.addPlayer();
    const tc = world.placeBuilding("greek-town-center", 0, world.settlements[0]!.x, world.settlements[0]!.z);
    tc.state = "complete";
    const v = world.spawn("greek-villager", 0, 1, 1);
    world.spawn("greek-hoplite", 1, 30, 30); // far away, so it does not auto-attack the villager
    world.player(0).resources.wood = 321;
    world.player(0).minorGods.push("athena");
    world.player(0).powers.push("restoration");
    world.moveOrder([v], 10, 10);
    // A few ticks in, the villager is still walking; the save must keep it walking.
    for (let i = 0; i < 10; i++) world.tick(1 / 20);
    expect(v.state).toBe("move");
    const tree = world.props.find((p) => p.resource === "wood")!;
    tree.amount = 42;

    const data = serializeWorld(world, SEED);
    const json = JSON.parse(JSON.stringify(data)) as typeof data; // must survive JSON

    const restored = deserializeWorld(terrain, generateProps(terrain, SEED), json);
    expect(restored.players.length).toBe(2);
    expect(restored.player(0).resources.wood).toBe(321);
    expect(restored.player(0).minorGods).toEqual(["athena"]);
    expect(restored.units.length).toBe(world.units.length);
    expect(restored.buildings.length).toBe(1);
    expect(restored.buildings[0]!.def.id).toBe("greek-town-center");
    expect(restored.buildings[0]!.state).toBe("complete");
    expect(restored.props.find((p) => p.resource === "wood")!.amount).toBe(42);
    expect(restored.settlements[0]!.usedBy).toBe(0);
    const rv = restored.units.find((u) => u.def.id === "greek-villager")!;
    expect(rv.state).toBe("move");
    expect(rv.moving).toBe(true);
    expect(rv.x).toBeCloseTo(v.x, 3);
    // The restored world keeps simulating: both villagers reach the same spot.
    for (let i = 0; i < 200; i++) {
      world.tick(1 / 20);
      restored.tick(1 / 20);
    }
    expect(restored.units.length).toBe(world.units.length);
    expect(rv.x).toBeCloseTo(v.x, 3);
    expect(rv.state).toBe(v.state);
    // New spawns after a load get fresh ids that do not collide with restored ones.
    const late = restored.spawn("greek-villager", 0, 2, 2);
    expect(restored.units.filter((u) => u.id === late.id).length).toBe(1);
  });

  it("refuses saves from another version", () => {
    const terrain = generateTerrain(SEED);
    expect(() => deserializeWorld(terrain, [], { version: 99 } as never)).toThrow();
  });
});
