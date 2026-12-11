import { describe, expect, it } from "vitest";
import { flatTerrain } from "../sim/testing";
import { World } from "../sim/world";
import { LockstepSession, networkPair } from "./lockstep";
import { fingerprint, type ActionEntry } from "../sim/replay";

function peerWorld(): { world: World; unitId: number } {
  const world = new World(flatTerrain(40, 1.5), []);
  world.addPlayer();
  world.addPlayer();
  const unit = world.spawn("greek-hoplite", 0, -10, 0);
  world.spawn("greek-hoplite", 1, 10, 0);
  return { world, unitId: unit.id };
}

function moveEntry(unitId: number, x: number, z: number): ActionEntry {
  return { tick: 0, op: "move", args: [[unitId], x, z] };
}

describe("lockstep sessions", () => {
  it("two peers stay in sync issuing orders through the session", () => {
    const a = peerWorld();
    const b = peerWorld();
    const [transportA, transportB] = networkPair();
    const sessionA = new LockstepSession(a.world, transportA, { playerId: 0, expectedPeers: [1] });
    const sessionB = new LockstepSession(b.world, transportB, { playerId: 1, expectedPeers: [0] });

    let submitted = false;
    for (let i = 0; i < 20 * 12; i++) {
      if (!submitted && a.world.currentTick >= 5) {
        sessionA.submit(moveEntry(a.unitId, 5, 0));
        sessionB.submit(moveEntry(b.unitId, 5, 0));
        submitted = true;
      }
      const steppedA = sessionA.step(1 / 20);
      const steppedB = sessionB.step(1 / 20);
      expect(steppedA).toBe(steppedB);
    }
    expect(a.world.currentTick).toBeGreaterThan(100);
    expect(fingerprint(a.world)).toBe(fingerprint(b.world));
    expect(sessionA.desynced).toBe(false);
    expect(sessionB.desynced).toBe(false);
  });

  it("refuses to step a tick whose bundle has not arrived", () => {
    const a = peerWorld();
    const b = peerWorld();
    const [transportA, transportB] = networkPair();
    const sessionA = new LockstepSession(a.world, transportA, { playerId: 0, expectedPeers: [1] });
    // Silence returns to A before B exists: no handshake can complete.
    transportA.onMessage = null;
    const sessionB = new LockstepSession(b.world, transportB, { playerId: 1, expectedPeers: [0] });
    expect(sessionA.step(1 / 20)).toBe(false);
    expect(sessionB.step(1 / 20)).toBe(false);
    expect(a.world.currentTick).toBe(0);
  });

  it("flags a desync when fingerprints diverge", () => {
    const a = peerWorld();
    const b = peerWorld();
    const [transportA, transportB] = networkPair();
    let desyncedAt = -1;
    const sessionA = new LockstepSession(a.world, transportA, {
      playerId: 0,
      expectedPeers: [1],
      onDesync: (tick) => {
        desyncedAt = tick;
      },
    });
    const sessionB = new LockstepSession(b.world, transportB, { playerId: 1, expectedPeers: [0] });
    // Tamper with one peer after a checksum boundary.
    for (let i = 0; i < 20 * 21; i++) {
      sessionA.step(1 / 20);
      sessionB.step(1 / 20);
    }
    b.world.spawn("greek-hoplite", 1, 0, 5);
    for (let i = 0; i < 20 * 10 && desyncedAt < 0; i++) {
      sessionA.step(1 / 20);
      sessionB.step(1 / 20);
    }
    expect(desyncedAt).toBeGreaterThan(0);
  });
});
