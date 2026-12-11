import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World } from "./world";

function gateWorld(): { world: World; gate: ReturnType<World["placeBuilding"]> } {
  const world = new World(flatTerrain(40, 1.5), []);
  const owner = world.addPlayer();
  const enemy = world.addPlayer();
  owner.team = 0;
  enemy.team = 1;
  const gate = world.placeBuilding("greek-gate", 0, -0.75, -0.75);
  gate.state = "complete";
  gate.progress = 1;
  return { world, gate };
}

function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 20); i++) world.tick(1 / 20);
}

function pathCrosses(path: { x: number; z: number }[], x: number, z: number, radius: number): boolean {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSq));
    if (Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) <= radius) return true;
  }
  return false;
}

describe("gates", () => {
  it("lets its owner path through the opening but routes enemies around", () => {
    const { world, gate } = gateWorld();
    const friendly = world.spawn("greek-hoplite", 0, -6, -0.75);
    const hostile = world.spawn("greek-hoplite", 1, -6, -0.75);

    const friendlyPath = world.findPathFor(friendly, friendly.x, friendly.z, 6, -0.75);
    const hostilePath = world.findPathFor(hostile, hostile.x, hostile.z, 6, -0.75);

    expect(friendlyPath).not.toBeNull();
    expect(hostilePath).not.toBeNull();
    expect(pathCrosses(friendlyPath!, gate.x, gate.z, 0.6)).toBe(true);
    expect(pathCrosses(hostilePath!, gate.x, gate.z, gate.def.radius + 0.5)).toBe(false);
    expect(world.movementBlocked(hostile, gate.x, gate.z)).toBe(true);
    expect(world.movementBlocked(friendly, gate.x, gate.z)).toBe(false);
  });

  it("turns a melee attacker onto the gate barring its target", () => {
    const { world, gate } = gateWorld();
    gate.hp = 100;
    const attacker = world.spawn("greek-hoplite", 1, -4, -0.75);
    const target = world.spawn("greek-villager", 0, 4, -0.75);
    target.stance = "noAttack";

    world.attackOrder([attacker], target);
    run(world, 4);

    expect(attacker.attackTarget).toBe(gate);
    expect(gate.hp).toBeLessThan(100);
  });

  it("opens once the gate is destroyed", () => {
    const { world, gate } = gateWorld();
    gate.hp = 1;
    world.dealDamage({ damage: 99, type: "crush", range: 0, rate: 0 }, "siege", {}, gate);
    const hostile = world.spawn("greek-hoplite", 1, -6, -0.75);
    const path = world.findPathFor(hostile, hostile.x, hostile.z, 6, -0.75);

    expect(gate.alive).toBe(false);
    expect(path).not.toBeNull();
    expect(pathCrosses(path!, gate.x, gate.z, 0.6)).toBe(true);
  });
});
