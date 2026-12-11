import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World } from "./world";

describe("fog of war", () => {
  it("stamps visible cells around friendly units and remembers explored ones", () => {
    const world = new World(flatTerrain(40, 1.5), []);
    world.addPlayer();
    world.addPlayer();
    const scout = world.spawn("greek-kataskopos", 0, 0, 0);
    world.fog.recompute(world, 0);
    expect(world.fog.isVisibleWorld(0, 0)).toBe(true);
    expect(world.fog.isExploredWorld(0, 0)).toBe(true);
    // Far corner is unexplored.
    expect(world.fog.stateAt(39, 39)).toBe(0);
    // Move away and recompute: the old spot stays explored but not visible.
    scout.x = 20;
    scout.z = 20;
    world.fog.recompute(world, 0);
    expect(world.fog.isVisibleWorld(20, 20)).toBe(true);
    expect(world.fog.isExploredWorld(0, 0)).toBe(true);
    expect(world.fog.isVisibleWorld(0, 0)).toBe(false);
  });

  it("reveal-all marks the whole map visible", () => {
    const world = new World(flatTerrain(20, 1.5), []);
    world.addPlayer();
    world.fog.revealAll();
    expect(world.fog.isVisibleWorld(-14, -14)).toBe(true);
    expect(world.fog.stateAt(0, 0)).toBe(2);
  });

  it("enemy units do not stamp fog for the viewer", () => {
    const world = new World(flatTerrain(40, 1.5), []);
    world.addPlayer();
    world.addPlayer();
    world.spawn("greek-hoplite", 1, 15, 15);
    world.fog.recompute(world, 0);
    expect(world.fog.isVisibleWorld(15, 15)).toBe(false);
  });
});
