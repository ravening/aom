import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World } from "./world";
import { defaultScenario, buildScenarioMatch, scenarioToSetup } from "../editor/scenario";

describe("diplomacy", () => {
  it("players start on separate teams and allies are not targeted", () => {
    const world = new World(flatTerrain(40, 1.5), []);
    const a = world.addPlayer();
    const b = world.addPlayer();
    const c = world.addPlayer();
    expect(world.alliedOwners(a.id, b.id)).toBe(false);
    expect(world.setPlayerTeam(b.id, a.team)).toBe(true);
    expect(world.alliedOwners(a.id, b.id)).toBe(true);

    const ally = world.spawn("greek-hoplite", b.id, 3, 0);
    const foe = world.spawn("greek-hoplite", c.id, 6, 0);
    expect(world.nearestEnemy(a.id, 0, 0, 12, false)).toBe(foe);
    expect(world.isEnemy(a.id, ally.owner)).toBe(false);
    expect(world.isEnemy(a.id, foe.owner)).toBe(true);
  });

  it("locked diplomacy refuses team changes", () => {
    const world = new World(flatTerrain(40, 1.5), []);
    world.addPlayer();
    world.addPlayer();
    world.diplomacyLocked = true;
    expect(world.setPlayerTeam(1, 0)).toBe(false);
    expect(world.player(1).team).toBe(1);
  });

  it("a locked scenario carries its lock into the match", () => {
    const scenario = defaultScenario();
    scenario.lockDiplomacy = true;
    scenario.seed = 42;
    expect(scenarioToSetup(scenario).diplomacyLocked).toBe(true);
    const match = buildScenarioMatch(scenario);
    expect(match.world.diplomacyLocked).toBe(true);
    expect(match.world.setPlayerTeam(1, 0)).toBe(false);
  });
});
