import { describe, expect, it } from "vitest";
import { ComputerPlayer } from "./ai";
import { buildMatch } from "../core/match";
import { defaultSetup } from "../data/setup";
import type { World } from "../sim/world";

const SEED = 777;

/**
 * A real generated match, so the town sits in a clearing with reachable
 * resources. A hand-placed Town Center can land inside a sealed forest pocket,
 * where no worker can gather anything.
 */
function makeMatch(): World {
  const setup = defaultSetup();
  setup.mapId = "acropolis";
  setup.seed = SEED;
  setup.players = setup.players.slice(0, 2);
  return buildMatch(setup).world;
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

  it("researches its technologies instead of leaving them on the shelf", () => {
    const world = makeMatch();
    const ai = new ComputerPlayer(1, "hard");
    // Money is never the problem in this check; the point is that it spends some
    // of it on research and not only on soldiers.
    world.player(1).resources.food = 4000;
    world.player(1).resources.wood = 4000;
    world.player(1).resources.gold = 4000;
    runWithAI(world, ai, 120);
    expect(world.player(1).technologies.length).toBeGreaterThan(0);
  });

  it("trains more villagers at its town center", () => {
    const world = makeMatch();
    world.player(1).resources.food = 1000;
    const ai = new ComputerPlayer(1, "hard");
    runWithAI(world, ai, 60);
    const villagers = world.units.filter((u) => u.owner === 1 && u.def.id === "greek-villager");
    expect(villagers.length).toBeGreaterThan(3);
  });

  it("fields soldiers instead of only villagers", () => {
    const world = makeMatch();
    const ai = new ComputerPlayer(1, "hard");
    runWithAI(world, ai, 240);
    const soldiers = world.units.filter(
      (u) => u.owner === 1 && u.alive && u.def.attack && u.def.role !== "worker" && u.def.role !== "scout" && u.def.role !== "animal",
    );
    const villagers = world.units.filter((u) => u.owner === 1 && u.alive && u.def.role === "worker");
    // Gold is worked from the start, so there is money for soldiers.
    expect(villagers.some((u) => u.gatherResource === "gold")).toBe(true);
    expect(soldiers.length).toBeGreaterThanOrEqual(3);
    // The crew stays a crew: the rest of the population goes into the army.
    expect(villagers.length).toBeLessThanOrEqual(14);
  });

  it("keeps its starting scout out of the attack waves", () => {
    const world = makeMatch();
    // No workers: the AI cannot train or build, so all it owns is its scout.
    for (const unit of world.units.filter((u) => u.owner === 1 && u.def.role === "worker")) unit.alive = false;
    const ai = new ComputerPlayer(1, "hard");
    const tc = world.townCenterOf(0)!;
    runWithAI(world, ai, 150);
    const scout = world.units.find((u) => u.owner === 1 && u.def.role === "scout");
    // The lone scout stays home instead of walking across the map to poke a
    // Town Center nobody can see.
    expect(scout?.state).toBe("idle");
    expect(scout?.attackTarget ?? null).toBeNull();
    expect(tc.hp).toBe(tc.def.hitPoints);
  });

  it("keeps offensive god powers off the player's first units", () => {
    const world = makeMatch();
    const ai = new ComputerPlayer(1, "hard");
    // The player never acts: all it owns is a scout and its first villagers.
    const playerUnits = world.units.filter((u) => u.owner === 0 && u.alive);
    const scout = playerUnits.find((u) => u.def.role === "scout")!;
    // A god power on a lone scout twenty seconds in is not a fight the player can
    // answer, and it is what made every match open with "your unit is under attack".
    // So the scout must be untouched through the opening minute (when an
    // opening power would land). The AI army marching across the map and
    // fighting at the player's base late in the window is ordinary warfare.
    let firstHitSecond = -1;
    for (let sec = 0; sec < 180; sec++) {
      for (let i = 0; i < 20; i++) {
        world.tick(1 / 20);
        ai.tick(world, 1 / 20);
        ai.defend(world);
      }
      if (firstHitSecond < 0 && scout.hp < scout.def.hitPoints) firstHitSecond = sec;
    }
    expect(firstHitSecond === -1 || firstHitSecond >= 60).toBe(true);
    const offensive = ["bolt", "lightning-storm", "earthquake", "pestilence", "locust-swarm", "curse", "plague-of-serpents"];
    expect(world.player(1).usedPowers.filter((power) => offensive.includes(power))).toEqual([]);
  });

  it("bolts an enemy soldier standing next to its army", () => {
    const world = makeMatch();
    world.player(1).powers.push("bolt");
    const tc = world.townCenterOf(1)!;
    for (let i = 0; i < 4; i++) world.spawn("greek-hoplite", 1, tc.x + i - 2, tc.z + tc.def.radius + 2);
    // Standing right by the army (inside Bolt range) and tough enough that
    // the sword-fight is still going when the AI's first power check comes
    // around at 20 s — the bolt is what the test is watching for, so the
    // target is given absurd hit points and we assert on the power itself.
    const target = world.spawn("greek-hoplite", 0, tc.x + tc.def.radius + 6, tc.z + tc.def.radius + 2);
    target.hp = 100000;
    const ai = new ComputerPlayer(1, "hard");
    runWithAI(world, ai, 60);
    expect(world.player(1).usedPowers).toContain("bolt");
    expect(target.hp).toBeLessThan(100000);
  });

  it("attacks the player's town in waves", () => {
    const world = makeMatch();
    world.player(1).resources.food = 5000;
    world.player(1).resources.wood = 5000;
    world.player(1).resources.gold = 2000;
    const ai = new ComputerPlayer(1, "titan");
    // Give the AI an army directly to make the wave test fast.
    const tc = world.townCenterOf(1)!;
    for (let i = 0; i < 8; i++) world.spawn("greek-hoplite", 1, tc.x + i - 4, tc.z + tc.def.radius + 2);
    runWithAI(world, ai, 130);
    const attackers = world.units.filter((u) => u.owner === 1 && u.state === "attack");
    expect(attackers.length).toBeGreaterThan(0);
  });

  it("defends its town when the player attacks", () => {
    const world = makeMatch();
    const tc = world.townCenterOf(1)!;
    for (let i = 0; i < 4; i++) world.spawn("greek-hoplite", 1, tc.x + 2, tc.z + 2 + i);
    // Right next to the AI town.
    const invader = world.spawn("greek-hoplite", 0, tc.x + tc.def.radius + 2, tc.z + tc.def.radius + 2);
    const ai = new ComputerPlayer(1, "hard");
    runWithAI(world, ai, 5);
    // The town turned on the invader: hit it, or killed it outright.
    expect(!invader.alive || invader.hp < invader.def.hitPoints).toBe(true);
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
