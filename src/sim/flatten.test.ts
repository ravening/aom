import { describe, expect, it } from "vitest";
import { heightAt } from "./terrain";
import { flatTerrain } from "./testing";
import { World } from "./world";

/** A sloped ramp island: height rises steadily with x. */
function slopedWorld(): World {
  const terrain = flatTerrain(40, 2);
  const row = terrain.cells + 1;
  for (let iz = 0; iz < row; iz++) {
    for (let ix = 0; ix < row; ix++) {
      terrain.heights[iz * row + ix] = ix * 0.25; // 0.25 per cell → noticeable slope
    }
  }
  terrain.minHeight = 0;
  terrain.maxHeight = terrain.cells * 0.25;
  return new World(terrain, []);
}

describe("building pads", () => {
  it("levels the ground under a building's footprint", () => {
    const world = slopedWorld();
    const before = heightAt(world.terrain, -4, 0) - heightAt(world.terrain, 4, 0);
    expect(Math.abs(before)).toBeGreaterThan(0.5); // the slope is real

    world.placeBuilding("greek-house", 0, 0, 0);

    // Inside the footprint (house radius 1.3) the ground is level...
    const points = [
      heightAt(world.terrain, -1, 0),
      heightAt(world.terrain, 1, 0),
      heightAt(world.terrain, 0, -1),
      heightAt(world.terrain, 0, 1),
      heightAt(world.terrain, 0, 0),
    ];
    expect(Math.max(...points) - Math.min(...points)).toBeLessThan(0.01);
    // ...and the feathered edge still rises toward the old slope beyond it.
    expect(heightAt(world.terrain, 4, 0)).toBeLessThan(heightAt(world.terrain, 8, 0));
  });

  it("keeps the terrain height bounds honest after flattening", () => {
    const world = slopedWorld();
    world.placeBuilding("greek-town-center", 0, -20, 0);
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const h of world.terrain.heights) {
      if (h < min) min = h;
      if (h > max) max = h;
    }
    expect(world.terrain.minHeight).toBeCloseTo(min);
    expect(world.terrain.maxHeight).toBeCloseTo(max);
  });
});
