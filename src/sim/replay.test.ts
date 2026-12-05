/**
 * Replay determinism: run a scripted match while recording every order, then
 * rebuild the world from scratch and apply the recorded actions at the same
 * ticks. The two runs must produce the identical fingerprint.
 */
import { describe, expect, it } from "vitest";
import { flatTerrain, makeProp } from "./testing";
import { World } from "./world";
import { applyAction, fingerprint, type ActionEntry } from "./replay";
import { buildMatch, serializeMatch } from "../core/match";
import { defaultSetup } from "../data/setup";

const TICK = 1 / 20;

function makeWorld(): World {
  const terrain = flatTerrain(80, 2, 0);
  const props = [
    makeProp("tree", -20, -10),
    makeProp("tree", -18, -12),
    makeProp("gold", 25, -20),
    makeProp("berries", 10, 15),
    makeProp("tree", -22, -8),
  ];
  const world = new World(terrain, props);
  world.addPlayer();
  world.addPlayer();
  world.player(0).powers.push("bolt", "restoration");
  world.player(1).powers.push("bolt");
  return world;
}

/** The starting armies: identical in the live and the replay world (like buildMatch does from the seed). */
function seedUnits(world: World) {
  return {
    vills: [0, 1, 2].map((i) => world.spawn("greek-villager", 0, -5 + i * 2, 5)),
    villsE: [0, 1].map((i) => world.spawn("greek-villager", 1, 25 + i * 2, -5)),
    hoplites: [0, 1, 2, 3].map((i) => world.spawn("greek-hoplite", 0, -5 + i * 1.5, 8)),
    toxotes: [0, 1].map((i) => world.spawn("greek-toxotes", 1, 25 + i * 1.5, -8)),
    deer: world.spawn("deer", 1, 0, 20),
  };
}

/** A scripted 30-second match: economy, building, training, combat, powers, age. */
function playMatch(world: World, u: ReturnType<typeof seedUnits>, record: boolean): ActionEntry[] {
  if (record) world.actionLog = [];
  const log = world.actionLog ?? null;
  const { vills, villsE, hoplites, toxotes, deer } = u;

  const script: { at: number; run: () => void }[] = [
    { at: 0, run: () => world.gatherOrder(vills, { kind: "prop", prop: world.props[0]! }) },
    { at: 5, run: () => world.gatherOrder([vills[1]!], { kind: "prop", prop: world.props[2]! }) },
    { at: 10, run: () => world.moveOrder([vills[2]!], 15, 15) },
    { at: 20, run: () => world.gatherOrder([vills[0]!], { kind: "animal", unit: deer }) },
    { at: 30, run: () => void world.placeBuilding("greek-house", 0, -8, 10) },
    { at: 40, run: () => void world.placeBuilding("greek-barracks", 0, -2, 12) },
    { at: 60, run: () => {
      const rax = world.buildings.find((b) => b.def.id === "greek-barracks" && b.owner === 0);
      if (rax) world.train(rax, "greek-hoplite");
    } },
    { at: 80, run: () => world.buildOrder([vills[0]!], world.buildings.find((b) => b.def.id === "greek-house")!) },
    { at: 100, run: () => world.moveOrder(hoplites, 20, -10) },
    { at: 120, run: () => world.attackOrder(hoplites, toxotes[0]!) },
    { at: 140, run: () => world.castPower(0, "bolt", toxotes[0]!.x, toxotes[0]!.z, toxotes[0]!.id) },
    { at: 160, run: () => world.castPower(0, "restoration", 0, 8) },
    { at: 180, run: () => world.attackOrder([...hoplites, ...[vills[2]!]], villsE[0]!) },
    { at: 200, run: () => world.startAgeAdvance(0) },
    { at: 260, run: () => world.chooseMinorGod(0, "athena") },
    { at: 300, run: () => world.garrisonOrder(hoplites.slice(0, 2), world.buildings.find((b) => b.def.id === "greek-barracks")!) },
    { at: 340, run: () => world.unloadOrder(world.buildings.find((b) => b.def.id === "greek-barracks")!, -2, 14) },
    { at: 380, run: () => world.deleteOrder([villsE[1]!]) },
    { at: 400, run: () => world.moveOrder([vills[1]!], -25, 0) },
    { at: 450, run: () => world.castPower(1, "bolt", hoplites[0]!.x, hoplites[0]!.z, hoplites[0]!.id) },
  ];

  for (let t = 0; t < 600; t++) {
    for (const step of script) if (step.at === t) step.run();
    world.tick(TICK);
  }
  return log ? [...log] : [];
}

describe("replays", () => {
  it("replaying the recorded actions reproduces the match exactly", () => {
    const live = makeWorld();
    const actions = playMatch(live, seedUnits(live), true);
    expect(actions.length).toBeGreaterThan(10);
    const livePrint = fingerprint(live);

    // The actions must survive JSON (they are stored inside save files).
    const revived = JSON.parse(JSON.stringify(actions)) as ActionEntry[];

    const replay = makeWorld();
    seedUnits(replay);
    for (let t = 0; t < 600; t++) {
      for (const entry of revived) if (entry.tick === t) applyAction(replay, entry);
      replay.tick(TICK);
    }
    expect(fingerprint(replay)).toBe(livePrint);
  });

  it("a serialized match carries its action log", () => {
    const match = buildMatch(defaultSetup());
    const data = serializeMatch(match);
    expect(Array.isArray(data.actions)).toBe(true);
    expect(data.actions).toHaveLength(0); // no orders yet
    match.world.moveOrder(match.world.units.filter((u) => u.owner === 0), 5, 5);
    const data2 = serializeMatch(match);
    expect(data2.actions).toHaveLength(1);
    expect(data2.actions![0]!.op).toBe("move");
  });
});
