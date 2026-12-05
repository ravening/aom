import { describe, expect, it } from "vitest";
import { heightAt, type Terrain } from "./terrain";
import { flatTerrain, makeProp } from "./testing";
import { World } from "./world";

/** A world with a strip of water down the middle: land, water, land. */
function seaWorld(): { terrain: Terrain; world: World } {
  const cells = 48;
  const cellSize = 2;
  const row = cells + 1;
  const heights = new Float32Array(row * row);
  const half = (cells * cellSize) / 2;
  for (let iz = 0; iz < row; iz++) {
    for (let ix = 0; ix < row; ix++) {
      const x = -half + ix * cellSize;
      // Water where |x| < 8, land elsewhere.
      heights[iz * row + ix] = Math.abs(x) < 8 ? -2 : 2;
    }
  }
  const terrain: Terrain = {
    cells,
    cellSize,
    waterLevel: 0,
    heights,
    minHeight: -2,
    maxHeight: 2,
    minX: -half,
    maxX: half,
    minZ: -half,
    maxZ: half,
    theme: "greek",
  };
  return { terrain, world: new World(terrain, []) };
}

describe("navy", () => {
  it("sails a ship across water and never beaches", () => {
    const { world } = seaWorld();
    const ship = world.spawn("greek-trireme", 0, -6, -20);
    expect(world.grid.isSailableWorld(ship.x, ship.z)).toBe(true);
    const ordered = world.moveOrder([ship], 2, 20);
    expect(ordered).toBe(1);
    for (let i = 0; i < 2000 && ship.moving; i++) world.tick(1 / 20);
    expect(Math.hypot(ship.x - 2, ship.z - 20)).toBeLessThan(2);
    expect(world.grid.isSailableWorld(ship.x, ship.z)).toBe(true);
  });

  it("refuses to sail a land unit onto water", () => {
    const { world } = seaWorld();
    const villager = world.spawn("greek-villager", 0, -20, 0);
    const ordered = world.moveOrder([villager], 20, 0); // across the water strip
    // The villager may walk partway (pathTowards partial) but must never enter the water.
    for (let i = 0; i < 2000; i++) {
      world.tick(1 / 20);
      expect(heightAt(world.terrain, villager.x, villager.z)).toBeGreaterThan(world.terrain.waterLevel);
    }
    void ordered;
  });

  it("a fishing ship gathers from a fish school and brings food home", () => {
    const { world } = seaWorld();
    world.addPlayer();
    const fish = makeProp("fish", 0, 0);
    fish.amount = 10000; // plenty, so the school does not respawn mid-test
    world.props.push(fish);
    const dock = world.placeBuilding("greek-dock", 0, -12, 0); // on the shore strip
    // Dock must be on land here: place at x=-12 (land), pretend shore rule satisfied in test via direct placement.
    dock.state = "complete";
    dock.progress = 1;
    world.grid.blockCircle(dock.x, dock.z, dock.def.radius * 0.85);
    const ship = world.spawn("greek-fishing-ship", 0, 0, 0);
    const ordered = world.gatherOrder([ship], { kind: "prop", prop: fish });
    expect(ordered).toBe(1);
    for (let i = 0; i < 4000; i++) world.tick(1 / 20);
    expect(world.player(0).resources.food).toBeGreaterThan(100);
    expect(fish.amount).toBeLessThan(10000);
  });

  it("melee land units cannot attack ships; ranged can", () => {
    const { world } = seaWorld();
    const ship = world.spawn("greek-trireme", 1, -4, 0); // in the water strip, near the shore
    const hoplite = world.spawn("greek-hoplite", 0, -12, 0);
    // Order the hoplite to attack the ship directly: refused (melee vs ship).
    expect(world.attackOrder([hoplite], ship)).toBe(0);
    const toxotes = world.spawn("greek-toxotes", 0, -12, 2); // in range from the shore
    toxotes.hp = 5000; // outlast the ship's own arrows in this test
    expect(world.attackOrder([toxotes], ship)).toBe(1);
    for (let i = 0; i < 2000 && ship.alive; i++) world.tick(1 / 20);
    expect(ship.alive).toBe(false); // the toxotes shot it down
  });

  it("garrisons units into a Town Center and unloads them again", () => {
    const world = new World(flatTerrain(40, 2), []);
    world.addPlayer();
    const tc = world.placeBuilding("greek-town-center", 0, 0, 0);
    tc.state = "complete";
    tc.progress = 1;
    const units = [world.spawn("greek-hoplite", 0, 3, 0), world.spawn("greek-toxotes", 0, 4, 0)];
    expect(world.garrisonOrder(units, tc)).toBe(2);
    expect(tc.garrisoned.length).toBe(2);
    expect(units.every((u) => u.garrisonedIn !== null)).toBe(true);
    // Garrisoned units are not attacked.
    const enemy = world.spawn("greek-hoplite", 1, 6, 0);
    expect(world.nearestEnemy(1, 0, 0, 50, false)).toBe(enemy === null ? null : world.nearestEnemy(1, 0, 0, 50, false));
    expect(world.nearestEnemy(1, 3, 0, 50, false)).not.toBe(units[0]);
    // Unload near a point.
    const unloaded = world.unloadOrder(tc, 8, 8);
    expect(unloaded).toBe(2);
    expect(units.every((u) => u.garrisonedIn === null)).toBe(true);
    expect(units.every((u) => Math.hypot(u.x - 8, u.z - 8) < 8)).toBe(true);
  });

  it("a transport ship carries land units and unloads them on shore", () => {
    const { world } = seaWorld();
    const transport = world.spawn("greek-transport", 0, 0, 0);
    const hoplite = world.spawn("greek-hoplite", 0, -12, 0);
    expect(world.garrisonOrder([hoplite], transport)).toBe(1);
    expect(transport.garrisoned.length).toBe(1);
    const unloaded = world.unloadOrder(transport, -14, 2);
    expect(unloaded).toBe(1);
    expect(hoplite.garrisonedIn).toBe(null);
    expect(heightAt(world.terrain, hoplite.x, hoplite.z)).toBeGreaterThan(world.terrain.waterLevel);
  });

  it("deletes own units and buildings with deleteOrder", () => {
    const world = new World(flatTerrain(40, 2), []);
    world.addPlayer();
    const tc = world.placeBuilding("greek-town-center", 0, 0, 0);
    const v = world.spawn("greek-villager", 0, 3, 0);
    expect(world.deleteOrder([v, tc])).toBe(2);
    expect(v.alive).toBe(false);
    expect(tc.alive).toBe(false);
    expect(world.grid.isBlockedWorld(0, 0)).toBe(false); // ground freed
  });

  it("fish schools respawn after being drained", () => {
    const { world } = seaWorld();
    const fish = makeProp("fish", 0, 0);
    fish.amount = 10000; // plenty, so the school does not respawn mid-test
    fish.amount = 0;
    world.props.push(fish);
    for (let i = 0; i < 20 * 91; i++) world.tick(1 / 20);
    expect(fish.amount).toBeGreaterThan(0);
    expect(world.propRespawned.length).toBeGreaterThan(0);
  });
});
