import { describe, expect, it } from "vitest";
import { ComputerPlayer } from "./ai";
import { generateProps, generateTerrain } from "../sim/terrain";
import { World } from "../sim/world";

const SEED = 777;

function makeMatch(): World {
  const terrain = generateTerrain(SEED, { cells: 64, cellSize: 1.5 });
  const props = generateProps(terrain, SEED);
  const world = new World(terrain, props);
  world.addPlayer();
  world.addPlayer();
  // Player town.
  const pTc = world.placeBuilding("greek-town-center", 0, -20, -20);
  pTc.state = "complete";
  // AI town on the other side.
  const aiTc = world.placeBuilding("greek-town-center", 1, 20, 20);
  aiTc.state = "complete";
  world.spawn("greek-villager", 1, 18, 16);
  world.spawn("greek-villager", 1, 22, 16);
  world.spawn("greek-villager", 1, 20, 14);
  return world;
}

function runWithAI(world: World, ai: ComputerPlayer, seconds: number): void {
  const ticks = Math.round(seconds * 20);
  for (let i = 0; i < ticks; i++) {
    world.tick(1 / 20);
    ai.tick(world, 1 / 20);
    ai.defend(world);
  }
}

describe("computer opponent", () => {
  it("gathers resources and grows its economy", () => {
    const world = makeMatch();
    const ai = new ComputerPlayer(1, "hard");
    runWithAI(world, ai, 90);
    const aiPlayer = world.player(1);
    // It grew: more buildings, more people, or a stockpile.
    const aiBuildings = world.buildings.filter((b) => b.owner === 1);
    const grew =
      aiBuildings.length > 1 || world.popUsed(1) > 3 || aiPlayer.resources.food + aiPlayer.resources.wood + aiPlayer.resources.gold > 0;
    expect(grew).toBe(true);
    // Workers are busy gathering, not idle.
    const idleWorkers = world.units.filter((u) => u.owner === 1 && u.def.role === "worker" && u.state === "idle");
    expect(idleWorkers.length).toBeLessThanOrEqual(1);
  });

  it("trains more villagers at its town center", () => {
    const world = makeMatch();
    world.player(1).resources.food = 1000;
    const ai = new ComputerPlayer(1, "hard");
    runWithAI(world, ai, 60);
    const villagers = world.units.filter((u) => u.owner === 1 && u.def.id === "greek-villager");
    expect(villagers.length).toBeGreaterThan(3);
  });

  it("attacks the player's town in waves", () => {
    const world = makeMatch();
    world.player(1).resources.food = 5000;
    world.player(1).resources.wood = 5000;
    world.player(1).resources.gold = 2000;
    const ai = new ComputerPlayer(1, "titan");
    // Give the AI an army directly to make the wave test fast.
    for (let i = 0; i < 8; i++) world.spawn("greek-hoplite", 1, 20 + i, 20);
    runWithAI(world, ai, 130);
    const attackers = world.units.filter((u) => u.owner === 1 && u.state === "attack");
    expect(attackers.length).toBeGreaterThan(0);
  });

  it("defends its town when the player attacks", () => {
    const world = makeMatch();
    for (let i = 0; i < 4; i++) world.spawn("greek-hoplite", 1, 22, 22);
    const invader = world.spawn("greek-hoplite", 0, 24, 24); // right next to the AI town
    const ai = new ComputerPlayer(1, "hard");
    runWithAI(world, ai, 5);
    const defenders = world.units.filter((u) => u.owner === 1 && u.state === "attack" && u.attackTarget === invader);
    expect(defenders.length).toBeGreaterThan(0);
  });

  it("titan difficulty gets bonus resources", () => {
    const world = makeMatch();
    const ai = new ComputerPlayer(1, "titan");
    runWithAI(world, ai, 30);
    // Titan trickle keeps the AI stocked even while it spends on villagers.
    const p = world.player(1);
    expect(p.resources.food + p.resources.wood + p.resources.gold).toBeGreaterThan(20);
  });
});
