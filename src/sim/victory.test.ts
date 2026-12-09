import { describe, expect, it } from "vitest";
import { defaultSetup, type GameSetup } from "../data/setup";
import { flatTerrain } from "./testing";
import { World } from "./world";
import { scoreOf, VictoryTracker } from "./victory";

function worldWithTwoPlayers(): World {
  const world = new World(flatTerrain(40, 2), []);
  world.addPlayer();
  world.addPlayer();
  return world;
}

function setupWith(victories: GameSetup["victories"]): GameSetup {
  return { ...defaultSetup(), victories };
}

describe("victory conditions", () => {
  it("conquest: the human wins when the enemy has no buildings", () => {
    const world = worldWithTwoPlayers();
    const tracker = new VictoryTracker(setupWith(["conquest"]));
    world.placeBuilding("greek-town-center", 0, -10, 0).state = "complete";
    const enemyTc = world.placeBuilding("greek-town-center", 1, 10, 0);
    enemyTc.state = "complete";
    expect(tracker.tick(world, 1 / 20)).toEqual([]);
    enemyTc.alive = false;
    const events = tracker.tick(world, 1 / 20);
    expect(events.some((e) => e.type === "win" && e.player === 0)).toBe(true);
  });

  it("conquest: each beaten enemy is announced, and the last one ends the match", () => {
    const world = new World(flatTerrain(40, 2), []);
    for (let i = 0; i < 3; i++) world.addPlayer();
    const tracker = new VictoryTracker(setupWith(["conquest"]));
    world.placeBuilding("greek-town-center", 0, -10, 0).state = "complete";
    const second = world.placeBuilding("greek-town-center", 2, 0, 12);
    second.state = "complete";
    const first = world.placeBuilding("greek-town-center", 1, 10, 0);
    first.state = "complete";
    // Kill the second enemy first: the match goes on, and it says so.
    first.alive = false;
    for (const unit of world.units) if (unit.owner === 1) unit.alive = false;
    const events = tracker.tick(world, 1 / 20);
    expect(events.some((e) => e.type === "enemy-defeated" && e.player === 1)).toBe(true);
    expect(events.some((e) => e.type === "win")).toBe(false);
    // The second one falls and the match is won.
    second.alive = false;
    const later = tracker.tick(world, 1 / 20);
    expect(later.some((e) => e.type === "win" && e.player === 0)).toBe(true);
  });

  it("conquest: a razed town is not the end while the player can rebuild", () => {
    const world = worldWithTwoPlayers();
    const tracker = new VictoryTracker(setupWith(["conquest"]));
    const mine = world.placeBuilding("greek-town-center", 0, -10, 0);
    mine.state = "complete";
    world.placeBuilding("greek-town-center", 1, 10, 0).state = "complete";
    // The Town Center falls, but there are still villagers: the game goes on,
    // because a Town Center can be rebuilt on a free settlement spot.
    mine.alive = false;
    world.spawn("greek-villager", 0, -12, 0);
    expect(tracker.tick(world, 1 / 20)).toEqual([]);
    expect(tracker.finished).toBe(false);
  });

  it("conquest: the human loses when their own buildings are gone", () => {
    const world = worldWithTwoPlayers();
    const tracker = new VictoryTracker(setupWith(["conquest"]));
    const mine = world.placeBuilding("greek-town-center", 0, -10, 0);
    mine.state = "complete";
    world.placeBuilding("greek-town-center", 1, 10, 0).state = "complete";
    mine.alive = false;
    const events = tracker.tick(world, 1 / 20);
    expect(events.some((e) => e.type === "win" && e.player === 1)).toBe(true);
  });

  it("wonder: building a Wonder starts the countdown and finishing it wins", () => {
    const world = worldWithTwoPlayers();
    const tracker = new VictoryTracker(setupWith(["wonder"]));
    world.placeBuilding("greek-town-center", 1, 10, 0).state = "complete";
    const wonder = world.placeBuilding("greek-wonder", 0, -10, 0);
    wonder.state = "complete";
    wonder.progress = 1;
    wonder.wonderRemaining = 2; // pretend the countdown started
    expect(tracker.tick(world, 1 / 20).some((e) => e.type === "wonder-started")).toBe(true);
    // The world counts the countdown down; at zero the owner wins.
    wonder.wonderRemaining = 0.02;
    world.tick(1 / 20);
    expect(wonder.wonderRemaining).toBe(0);
    const events = tracker.tick(world, 1 / 20);
    expect(events.some((e) => e.type === "win" && e.player === 0)).toBe(true);
  });

  it("settlement: holding 60% of the spots for 60 seconds wins", () => {
    const world = worldWithTwoPlayers();
    const tracker = new VictoryTracker(setupWith(["settlement"]));
    world.placeBuilding("greek-town-center", 1, 10, 0).state = "complete";
    // Claim most settlements for player 0.
    for (const spot of world.settlements) spot.usedBy = 0;
    world.settlements[world.settlements.length - 1]!.usedBy = 1;
    const events = [];
    for (let i = 0; i < 20 * 30; i++) events.push(...tracker.tick(world, 1 / 20));
    expect(events.some((e) => e.type === "win")).toBe(false); // 30s: not yet
    for (let i = 0; i < 20 * 31; i++) events.push(...tracker.tick(world, 1 / 20));
    expect(events.some((e) => e.type === "win" && e.player === 0)).toBe(true);
  });

  it("time limit: highest score wins when the clock runs out", () => {
    const world = worldWithTwoPlayers();
    const setup = setupWith(["timelimit"]);
    setup.timeLimitMinutes = 0.01; // 0.6 seconds
    const tracker = new VictoryTracker(setup);
    world.placeBuilding("greek-town-center", 0, -10, 0).state = "complete";
    world.player(0).resources.gold = 500;
    world.placeBuilding("greek-town-center", 1, 10, 0).state = "complete";
    for (let i = 0; i < 20 && !tracker.finished; i++) tracker.tick(world, 1 / 20);
    expect(tracker.finished).toBe(true);
  });

  it("score counts resources, units and buildings", () => {
    const world = worldWithTwoPlayers();
    world.player(0).resources.gold = 100;
    world.spawn("greek-hoplite", 0, 0, 0);
    world.placeBuilding("greek-house", 0, 5, 5).state = "complete";
    const score = scoreOf(world, 0);
    expect(score).toBeGreaterThan(100);
  });
});
