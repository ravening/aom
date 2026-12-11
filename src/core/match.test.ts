import { describe, expect, it } from "vitest";
import { buildMatch } from "./match";
import { allMaps } from "../data/maps";
import { defaultSetup, type GameSetup } from "../data/setup";

function twoPlayer(mapId: string, seed: number, size: GameSetup["size"] = "normal"): GameSetup {
  return { ...defaultSetup(), mapId, size, seed };
}

function townDistance(match: ReturnType<typeof buildMatch>, a: number, b: number): number {
  // Nomad maps start without a Town Center: measure the start spots instead.
  const pa = match.world.townCenterOf(a) ?? match.startSpots[a]!;
  const pb = match.world.townCenterOf(b) ?? match.startSpots[b]!;
  const width = match.terrain.maxX - match.terrain.minX;
  return Math.hypot(pa.x - pb.x, pa.z - pb.z) / width;
}

describe("cheat codes", () => {
  it("are always enabled, even when a setup remembered them off", () => {
    const setup = twoPlayer("acropolis", 7);
    setup.allowCheats = false;
    const match = buildMatch(setup);
    expect(match.world.player(0).cheatsAllowed).toBe(true);
    expect(match.world.player(1).cheatsAllowed).toBe(true);
  });
});

describe("regicide mode", () => {
  it("spawns a king for every player", () => {
    const setup = twoPlayer("acropolis", 7);
    setup.mode = "regicide";
    const match = buildMatch(setup);
    for (const id of [0, 1]) {
      const king = match.world.units.find((u) => u.owner === id && u.def.id === "king");
      expect(king, `player ${id} king`).toBeTruthy();
    }
  });
});

describe("starting town placement", () => {
  it("puts two-player towns at opposite ends on Acropolis", () => {
    for (const seed of [7, 42, 1234, 2024]) {
      const match = buildMatch(twoPlayer("acropolis", seed));
      expect(townDistance(match, 0, 1), `acropolis seed ${seed}`).toBeGreaterThanOrEqual(0.45);
    }
  });

  it("spreads towns on every map at normal size", () => {
    for (const map of allMaps()) {
      const match = buildMatch(twoPlayer(map.id, 7));
      expect(townDistance(match, 0, 1), `${map.id} seed 7`).toBeGreaterThanOrEqual(0.35);
    }
  });

  it(" spreads four players around the map", () => {
    const setup = twoPlayer("acropolis", 7);
    while (setup.players.length < 4) {
      const slot = setup.players.length;
      setup.players.push({
        ...setup.players[slot % 2]!,
        slot,
        name: `Player ${slot + 1}`,
        color: slot,
        team: slot + 1,
        isComputer: slot > 0,
      });
    }
    const match = buildMatch(setup);
    let minRatio = Infinity;
    for (let a = 0; a < 4; a++) {
      for (let b = a + 1; b < 4; b++) minRatio = Math.min(minRatio, townDistance(match, a, b));
    }
    expect(minRatio).toBeGreaterThanOrEqual(0.3);
  });
});
