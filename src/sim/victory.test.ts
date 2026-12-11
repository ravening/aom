import { describe, expect, it } from "vitest";
import { defaultSetup, type GameSetup } from "../data/setup";
import { flatTerrain, makeProp } from "./testing";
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

  it("capture the relic: holding the prize at your Town Center wins", () => {
    const relic = makeProp("relic", 0, 0, 1, "aegis-shield");
    const world = new World(flatTerrain(40, 2), [relic]);
    world.addPlayer();
    world.addPlayer();
    world.placeBuilding("greek-town-center", 0, -10, 0).state = "complete";
    world.placeBuilding("greek-town-center", 1, 10, 0).state = "complete";
    const tracker = new VictoryTracker(setupWith(["relic"]));
    const hero = world.spawn("greek-jason", 0, 4, 0);
    hero.x = 0;
    hero.z = 0;
    world.grid.unblockCircle(0, 0, 2);
    world.tick(1 / 20);
    expect(hero.hasRelic).toBe(true);
    const tc = world.townCenterOf(0)!;
    hero.x = tc.x;
    hero.z = tc.z;
    const events = [];
    for (let i = 0; i < 20 * 9; i++) events.push(...tracker.tick(world, 1 / 20));
    expect(events.some((e) => e.type === "win")).toBe(false);
    for (let i = 0; i < 20 * 2 && !tracker.finished; i++) events.push(...tracker.tick(world, 1 / 20));
    expect(events.some((e) => e.type === "win" && e.player === 0)).toBe(true);
  });

  it("sudden death: losing your Town Center starts a 2-minute countdown", () => {
    const world = worldWithTwoPlayers();
    const tracker = new VictoryTracker(setupWith(["suddenDeath"]));
    world.placeBuilding("greek-town-center", 0, -10, 0).state = "complete";
    const enemyTc = world.placeBuilding("greek-town-center", 1, 10, 0);
    enemyTc.state = "complete";
    tracker.tick(world, 1 / 20);
    enemyTc.alive = false;
    const events = [];
    for (let i = 0; i < 20 * 119; i++) events.push(...tracker.tick(world, 1 / 20));
    expect(events.some((e) => e.type === "win")).toBe(false);
    for (let i = 0; i < 20 * 2 && !tracker.finished; i++) events.push(...tracker.tick(world, 1 / 20));
    expect(events.some((e) => e.type === "enemy-defeated" && e.player === 1)).toBe(true);
    expect(events.some((e) => e.type === "win" && e.player === 0)).toBe(true);
  });

  it("sudden death: rebuilding the Town Center in time saves you", () => {
    const world = worldWithTwoPlayers();
    const tracker = new VictoryTracker(setupWith(["suddenDeath"]));
    const mine = world.placeBuilding("greek-town-center", 0, -10, 0);
    mine.state = "complete";
    tracker.tick(world, 1 / 20);
    mine.alive = false;
    for (let i = 0; i < 20 * 60; i++) tracker.tick(world, 1 / 20);
    world.placeBuilding("greek-town-center", 0, -10, 0).state = "complete";
    for (let i = 0; i < 20 * 70; i++) tracker.tick(world, 1 / 20);
    expect(tracker.finished).toBe(false);
  });

  it("king of the hill: holding the centre settlement wins", () => {
    const world = worldWithTwoPlayers();
    const tracker = new VictoryTracker(setupWith(["kingOfTheHill"]));
    let centre = world.settlements[0]!;
    for (const spot of world.settlements) {
      if (Math.hypot(spot.x, spot.z) < Math.hypot(centre.x, centre.z)) centre = spot;
    }
    centre.usedBy = 0;
    const events = [];
    for (let i = 0; i < 20 * 59; i++) events.push(...tracker.tick(world, 1 / 20));
    expect(events.some((e) => e.type === "win")).toBe(false);
    for (let i = 0; i < 20 * 2 && !tracker.finished; i++) events.push(...tracker.tick(world, 1 / 20));
    expect(events.some((e) => e.type === "win" && e.player === 0)).toBe(true);
  });

  it("treaty ceasefire silences towers", () => {
    const world = worldWithTwoPlayers();
    const tower = world.placeBuilding("greek-tower", 0, 0, 0);
    tower.state = "complete";
    const enemy = world.spawn("greek-hoplite", 1, 6, 0);
    enemy.stance = "noAttack";
    world.ceasefireUntil = world.currentTick + 200;
    for (let i = 0; i < 40; i++) world.tick(1 / 20);
    expect(enemy.hp).toBe(enemy.def.hitPoints);
  });

  it("regicide: when a king falls, its owner is out", () => {
    const world = worldWithTwoPlayers();
    const setup = setupWith([]);
    setup.mode = "regicide";
    const tracker = new VictoryTracker(setup);
    world.spawn("king", 0, -5, 0);
    const enemyKing = world.spawn("king", 1, 5, 0);
    expect(tracker.tick(world, 1 / 20)).toEqual([]);
    enemyKing.alive = false;
    const events = tracker.tick(world, 1 / 20);
    expect(events.some((e) => e.type === "enemy-defeated" && e.player === 1)).toBe(true);
    expect(events.some((e) => e.type === "win" && e.player === 0)).toBe(true);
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
