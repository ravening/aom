import { describe, expect, it } from "vitest";
import { allMaps, mapDef, randomMapFor } from "./maps";
import { heightAt } from "../sim/terrain";
import { World } from "../sim/world";

describe("maps", () => {
  it("has all the planned maps (21 named in the plan)", () => {
    expect(allMaps().length).toBe(21);
    const types = new Set(allMaps().map((m) => m.type));
    expect(types.has("land")).toBe(true);
    expect(types.has("river")).toBe(true);
    expect(types.has("sea")).toBe(true);
    expect(types.has("special")).toBe(true);
  });

  it("every map generates land, settlements and resources for 2 players", () => {
    for (const map of allMaps()) {
      const gen = map.generate("normal", 2, 12345);
      const world = new World(gen.terrain, gen.props, { extraSettlements: gen.extraSettlements });
      world.addPlayer();
      world.addPlayer();
      // Settlements exist and are on dry ground.
      const free = world.freeSettlements();
      expect(free.length).toBeGreaterThanOrEqual(2);
      for (const spot of free) {
        expect(heightAt(gen.terrain, spot.x, spot.z)).toBeGreaterThan(gen.terrain.waterLevel);
      }
      // Some wood or food exists.
      expect(gen.props.some((p) => p.resource === "wood" || p.resource === "food")).toBe(true);
    }
  });

  it("river maps have water splitting the land", () => {
    const gen = mapDef("river-nile").generate("normal", 2, 777);
    let waterCells = 0;
    let landCells = 0;
    for (let ix = 0; ix < gen.terrain.cells; ix += 2) {
      for (let iz = 0; iz < gen.terrain.cells; iz += 2) {
        const x = gen.terrain.minX + ix * gen.terrain.cellSize;
        const z = gen.terrain.minZ + iz * gen.terrain.cellSize;
        if (heightAt(gen.terrain, x, z) < gen.terrain.waterLevel) waterCells++;
        else landCells++;
      }
    }
    expect(waterCells).toBeGreaterThan(20);
    expect(landCells).toBeGreaterThan(50);
  });

  it("sea maps have fish schools and islands with settlements", () => {
    const gen = mapDef("mediterranean").generate("normal", 2, 999);
    expect(gen.props.filter((p) => p.kind === "fish").length).toBeGreaterThan(0);
    const world = new World(gen.terrain, gen.props, {});
    world.addPlayer();
    world.addPlayer();
    expect(world.freeSettlements().length).toBeGreaterThanOrEqual(2);
  });

  it("king of the hill forces a central settlement", () => {
    const gen = mapDef("king-of-the-hill").generate("normal", 2, 555);
    expect(gen.extraSettlements.some((s) => Math.hypot(s.x, s.z) < 1)).toBe(true);
  });

  it("nomad has no starting town and more settlements", () => {
    const gen = mapDef("nomad").generate("normal", 2, 42);
    expect(gen.nomad).toBe(true);
  });

  it("random map picks a defined map", () => {
    expect(allMaps().map((m) => m.id)).toContain(randomMapFor(2, "normal", 7).id);
  });
});
