import { describe, expect, it } from "vitest";
import { generateProps, generateTerrain, type Prop, type Terrain } from "./terrain";
import { flatTerrain } from "./testing";
import { World } from "./world";

const SEED = 4242;

function makeWorld(): { terrain: Terrain; world: World } {
  const terrain = generateTerrain(SEED, { cells: 64, cellSize: 1.5 });
  const props = generateProps(terrain, SEED);
  const world = new World(terrain, props);
  world.addPlayer();
  return { terrain, world };
}

function flatWorldWithProps(props: Prop[]): World {
  const world = new World(flatTerrain(40, 2), props);
  world.addPlayer();
  return world;
}

/** Runs the world for the given number of seconds. */
function run(world: World, seconds: number): void {
  const ticks = Math.round(seconds * 20);
  for (let i = 0; i < ticks; i++) world.tick(1 / 20);
}

describe("economy: gathering", () => {
  it("a villager gathers wood from a tree and delivers it to a storehouse", () => {
    const tree: Prop = { kind: "tree", x: 6, z: 0, rotation: 0, scale: 1, resource: "wood", amount: 200 };
    const world = flatWorldWithProps([tree]);
    const storehouse = world.placeBuilding("greek-storehouse", 0, 0, 6);
    storehouse.state = "complete";
    const villager = world.spawn("greek-villager", 0, 0, 0);

    const player = world.player(0);
    const woodBefore = player.resources.wood;
    const ordered = world.gatherOrder([villager], { kind: "prop", prop: tree });
    expect(ordered).toBe(1);
    run(world, 30);

    expect(player.resources.wood).toBeGreaterThan(woodBefore);
    expect(tree.amount).toBeLessThan(200);
  });

  it("gathering depletes a tree and frees its ground", () => {
    const tree: Prop = { kind: "tree", x: 6, z: 0, rotation: 0, scale: 1, resource: "wood", amount: 20 };
    const world = flatWorldWithProps([tree]);
    const storehouse = world.placeBuilding("greek-storehouse", 0, 0, 6);
    storehouse.state = "complete";
    world.spawn("greek-villager", 0, 0, 0);
    const villager = world.units[0]!;
    world.gatherOrder([villager], { kind: "prop", prop: tree });
    run(world, 60);
    expect(tree.amount).toBe(0);
    expect(world.grid.isBlockedWorld(6, 0)).toBe(false);
  });

  it("food gathers from berry bushes into a granary", () => {
    const berries: Prop = { kind: "berries", x: 5, z: 5, rotation: 0, scale: 1, resource: "food", amount: 100 };
    const world = flatWorldWithProps([berries]);
    const granary = world.placeBuilding("greek-granary", 0, 0, 0);
    granary.state = "complete";
    const villager = world.spawn("greek-villager", 0, 0, 0);
    world.gatherOrder([villager], { kind: "prop", prop: berries });
    run(world, 30);
    expect(world.player(0).resources.food).toBeGreaterThan(100);
  });

  it("farms are an endless food source", () => {
    const world = flatWorldWithProps([]);
    const farm = world.placeBuilding("greek-farm", 0, 4, 0);
    farm.state = "complete";
    const granary = world.placeBuilding("greek-granary", 0, 0, 4);
    granary.state = "complete";
    const villager = world.spawn("greek-villager", 0, 0, 0);
    world.gatherOrder([villager], { kind: "building", building: farm });
    run(world, 40);
    expect(world.player(0).resources.food).toBeGreaterThan(100);
    // The farm is not depleted.
    expect(farm.state).toBe("complete");
  });
});

describe("economy: buildings and construction", () => {
  it("placement is refused on water, on props and on other buildings", () => {
    const tree: Prop = { kind: "tree", x: 5, z: 5, rotation: 0, scale: 1, resource: "wood", amount: 200 };
    const world = flatWorldWithProps([tree]);
    expect(world.canPlace("greek-house", 5, 5).ok).toBe(false); // on the tree
    expect(world.canPlace("greek-house", 20, 20).ok).toBe(true);
    world.placeBuilding("greek-house", 0, 20, 20);
    expect(world.canPlace("greek-house", 20.5, 20.5).ok).toBe(false); // overlapping
  });

  it("workers construct a building and it becomes complete", () => {
    const world = flatWorldWithProps([]);
    const player = world.player(0);
    player.resources.wood = 500;
    expect(player.canAfford({ wood: 25 })).toBe(true);
    player.spend({ wood: 25 });
    const house = world.placeBuilding("greek-house", 0, 6, 0);
    expect(house.state).toBe("constructing");
    const villager = world.spawn("greek-villager", 0, 0, 0);
    world.buildOrder([villager], house);
    run(world, 30);
    expect(house.state).toBe("complete");
    expect(house.progress).toBe(1);
  });

  it("a build order drops the walk the worker was already on", () => {
    // A river splits the flat island in two: the site is on the far bank.
    const terrain = flatTerrain(40, 2);
    const row = terrain.cells + 1;
    for (let cz = 0; cz < row; cz++) terrain.heights[cz * row + 20] = -5;
    const world = new World(terrain, []);
    world.addPlayer();
    const villager = world.spawn("greek-villager", 0, -10, 0);
    // The worker is already walking somewhere far away when the order arrives.
    world.moveOrder([villager], -30, -30);
    expect(villager.path).not.toBeNull();
    const house = world.placeBuilding("greek-house", 0, 10, 0);
    expect(world.buildOrder([villager], house)).toBe(1);
    // The old waypoints are gone: the worker must not march to (-30, -30) instead.
    expect(villager.path).toBeNull();
    run(world, 20);
    expect(Math.hypot(villager.x + 10, villager.z)).toBeLessThan(0.6);
    expect(villager.state).toBe("idle");
    expect(villager.buildTarget).toBeNull();
    expect(house.progress).toBe(0);
  });

  it("a worker that loses its way walks to the site again", () => {
    const world = flatWorldWithProps([]);
    const villager = world.spawn("greek-villager", 0, -12, 0);
    const house = world.placeBuilding("greek-house", 0, 6, 0);
    world.buildOrder([villager], house);
    run(world, 0.2);
    // The way is cut mid-walk (a felled tree, a closed pass): the rest of the
    // walk has to be found again instead of the worker standing in build mode.
    villager.path = null;
    villager.pathIndex = 0;
    run(world, 30);
    expect(villager.state).toBe("idle");
    expect(house.state).toBe("complete");
  });

  it("a worker is never ordered to build another player's building", () => {
    const world = flatWorldWithProps([]);
    const villager = world.spawn("greek-villager", 0, 0, 0);
    const enemyHouse = world.placeBuilding("greek-house", 1, 6, 0);
    expect(world.buildOrder([villager], enemyHouse)).toBe(0);
    expect(villager.buildTarget).toBeNull();
    expect(villager.state).not.toBe("build");
    run(world, 10);
    expect(enemyHouse.progress).toBe(0);
  });

  it("population cap grows with finished houses", () => {
    const world = flatWorldWithProps([]);
    expect(world.popCap(0)).toBe(10);
    const house = world.placeBuilding("greek-house", 0, 6, 0);
    expect(world.popCap(0)).toBe(10); // not finished yet
    house.state = "complete";
    expect(world.popCap(0)).toBe(20);
    const tc = world.placeBuilding("greek-town-center", 0, 0, 8);
    tc.state = "complete";
    expect(world.popCap(0)).toBe(35);
  });
});

describe("economy: training", () => {
  it("a town center trains a villager who appears at the rally point", () => {
    const world = flatWorldWithProps([]);
    const player = world.player(0);
    player.resources.food = 500;
    const tc = world.placeBuilding("greek-town-center", 0, 0, 0);
    tc.state = "complete";
    tc.rally = { x: 10, z: 10 };
    expect(world.train(tc, "greek-villager")).toBe(true);
    expect(tc.trainQueue.length).toBe(1);
    expect(player.resources.food).toBe(450);
    const before = world.units.length;
    run(world, 20);
    expect(world.units.length).toBe(before + 1);
    const villager = world.units[world.units.length - 1]!;
    expect(villager.def.id).toBe("greek-villager");
    run(world, 10);
    expect(Math.hypot(villager.x - 10, villager.z - 10)).toBeLessThan(2);
  });

  it("the same unit can be queued over and over while it can be paid for", () => {
    const world = flatWorldWithProps([]);
    const player = world.player(0);
    player.resources.food = 1000;
    player.resources.gold = 1000;
    const barracks = world.placeBuilding("greek-barracks", 0, 0, 0);
    barracks.state = "complete";
    // Five of one type in a row, which is what shift-click asks for.
    for (let i = 0; i < 5; i++) expect(world.train(barracks, "greek-hoplite")).toBe(true);
    expect(barracks.trainQueue).toHaveLength(5);
    // The queue really does put five soldiers on the field.
    const before = world.units.filter((u) => u.owner === 0).length;
    run(world, 120);
    expect(world.units.filter((u) => u.owner === 0).length).toBe(before + 5);
  });

  it("training is refused without food or population room", () => {
    const world = flatWorldWithProps([]);
    const player = world.player(0);
    player.resources.food = 0;
    const tc = world.placeBuilding("greek-town-center", 0, 0, 0);
    tc.state = "complete";
    expect(world.train(tc, "greek-villager")).toBe(false);
    player.resources.food = 1000;
    // Fill the population cap (10 base + 15 from the Town Center).
    for (let i = 0; i < 25; i++) world.spawn("greek-villager", 0, i % 5, 20 + Math.floor(i / 5));
    expect(world.popUsed(0)).toBe(25);
    expect(world.popCap(0)).toBe(25);
    expect(world.train(tc, "greek-villager")).toBe(false);
  });

  it("auto-queue keeps training while affordable", () => {
    const world = flatWorldWithProps([]);
    const player = world.player(0);
    player.resources.food = 1000;
    const tc = world.placeBuilding("greek-town-center", 0, 0, 0);
    tc.state = "complete";
    tc.autoQueue.add("greek-villager");
    world.train(tc, "greek-villager");
    run(world, 60);
    expect(world.units.filter((u) => u.def.id === "greek-villager").length).toBeGreaterThan(2);
  });
});

describe("animals", () => {
  it("deer flee from approaching units and can be hunted for food", () => {
    const world = flatWorldWithProps([]);
    const granary = world.placeBuilding("greek-granary", 0, 0, 8);
    granary.state = "complete";
    const deer = world.spawn("deer", 1, 10, 0);
    const villager = world.spawn("greek-villager", 0, 0, 0);
    world.gatherOrder([villager], { kind: "animal", unit: deer });
    run(world, 120);
    expect(world.player(0).resources.food).toBeGreaterThan(100);
    expect(deer.foodAmount).toBeLessThan(100); // hunted
  });
});

describe("world queries", () => {
  it("finds props and buildings under a point", () => {
    const tree: Prop = { kind: "tree", x: 5, z: 5, rotation: 0, scale: 1, resource: "wood", amount: 200 };
    const world = flatWorldWithProps([tree]);
    expect(world.propAt(5.2, 5.1)?.kind).toBe("tree");
    expect(world.propAt(20, 20)).toBeNull();
    const house = world.placeBuilding("greek-house", 0, 10, 10);
    expect(world.buildingAt(10.3, 10.2)).toBe(house);
    expect(world.townCenterOf(0)).toBeNull();
    const tc = world.placeBuilding("greek-town-center", 0, 0, 0);
    expect(world.townCenterOf(0)).toBe(tc);
  });

  it("keeps working on a real island", () => {
    const { world } = makeWorld();
    const tc = world.placeBuilding("greek-town-center", 0, 0, 0);
    tc.state = "complete";
    const villager = world.spawn("greek-villager", 0, 2, 2);
    // Gather from the nearest tree.
    let tree: Prop | null = null;
    let best = Infinity;
    for (const prop of world.props) {
      if (prop.kind !== "tree" || prop.amount <= 0) continue;
      const distance = Math.hypot(prop.x - villager.x, prop.z - villager.z);
      if (distance < best) {
        best = distance;
        tree = prop;
      }
    }
    expect(tree).not.toBeNull();
    world.gatherOrder([villager], { kind: "prop", prop: tree! });
    run(world, 90);
    expect(world.player(0).resources.wood).toBeGreaterThan(100);
  });
});
