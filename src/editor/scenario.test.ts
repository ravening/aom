/**
 * Scenario editor data: a scenario becomes a playable match with all its
 * placements applied (units spawned, buildings complete, props added).
 */
import { describe, expect, it } from "vitest";
import { buildScenarioMatch, defaultScenario, scenarioToSetup, type Scenario } from "./scenario";

describe("scenarios", () => {
  it("a default scenario builds a normal two-player match", () => {
    const match = buildScenarioMatch(defaultScenario());
    expect(match.setup.players).toHaveLength(2);
    expect(match.world.player(0).isComputer).toBe(false);
    expect(match.world.player(1).isComputer).toBe(true);
    expect(match.world.townCenterOf(0)).toBeTruthy();
    expect(match.world.townCenterOf(1)).toBeTruthy();
  });

  it("placements are applied when the scenario is played", () => {
    // Find a spot where a tower may stand (the map is random-seeded).
    const sc0 = { ...defaultScenario(), seed: 42 };
    const probe = buildScenarioMatch(sc0);
    let spot = { x: 0, z: 0 };
    outer: for (let x = -60; x <= 60; x += 4) {
      for (let z = -60; z <= 60; z += 4) {
        if (probe.world.canPlace("greek-tower", x, z).ok) {
          spot = { x, z };
          break outer;
        }
      }
    }
    const sc: Scenario = {
      ...sc0,
      name: "Boss fight",
      placements: [
        { kind: "unit", defId: "colossus", owner: 1, x: 20, z: 20 },
        { kind: "unit", defId: "greek-hoplite", owner: 0, x: -20, z: -20 },
        { kind: "building", defId: "greek-tower", owner: 0, x: spot.x, z: spot.z },
        { kind: "prop", defId: "gold", owner: -1, x: 5, z: 5 },
        { kind: "prop", defId: "relic", owner: -1, x: -5, z: 8 },
      ],
    };
    const match = buildScenarioMatch(sc);
    const world = match.world;
    expect(world.units.some((u) => u.def.id === "colossus" && u.owner === 1)).toBe(true);
    expect(world.units.some((u) => u.def.id === "greek-hoplite" && u.owner === 0)).toBe(true);
    const tower = world.buildings.find((b) => b.def.id === "greek-tower");
    expect(tower?.state).toBe("complete");
    expect(world.props.some((p) => p.kind === "gold" && p.resource === "gold" && p.amount > 0)).toBe(true);
    expect(world.props.some((p) => p.kind === "relic")).toBe(true);
  });

  it("the setup conversion keeps map, mode, victories and players", () => {
    const sc = defaultScenario();
    sc.mapId = "vinlandsaga";
    sc.mode = "deathmatch";
    sc.victories = ["wonder", "conquest"];
    sc.allowCheats = false;
    const setup = scenarioToSetup(sc);
    expect(setup.mapId).toBe("vinlandsaga");
    expect(setup.mode).toBe("deathmatch");
    expect(setup.victories).toEqual(["wonder", "conquest"]);
    expect(setup.allowCheats).toBe(false);
    expect(setup.players[1]!.culture).toBe(sc.players[1]!.culture);
    // A deathmatch scenario starts in the Mythic Age via the mode.
    const match = buildScenarioMatch(sc);
    expect(match.world.player(0).age).toBe("mythic");
  });

  it("JSON round-trips a scenario", () => {
    const sc = defaultScenario();
    sc.placements.push({ kind: "unit", defId: "nidhogg", owner: 1, x: 0, z: 0 });
    const revived = JSON.parse(JSON.stringify(sc)) as Scenario;
    expect(revived.placements).toHaveLength(1);
    expect(buildScenarioMatch(revived).world.units.some((u) => u.def.id === "nidhogg")).toBe(true);
  });
});
