/**
 * The performance target from the plan: 300+ moving units with a god power
 * running together, and the simulation must stay far inside a 60 fps frame
 * (16.6 ms). This measures the rules only; rendering is checked in the browser.
 */
import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World } from "./world";

const TICK = 1 / 20;

describe("performance", () => {
  it("ticks 300 fighting units under a meteor storm well inside a 60 fps frame", () => {
    const terrain = flatTerrain(120, 2, 0);
    const world = new World(terrain, []);
    world.addPlayer();
    world.addPlayer();
    world.player(0).powers.push("meteor");

    // 300 military units, 150 per side, in two clashing blobs.
    const a: typeof world.units = [];
    const b: typeof world.units = [];
    for (let i = 0; i < 150; i++) {
      const angle = (i / 150) * Math.PI * 2;
      a.push(world.spawn("greek-hoplite", 0, Math.cos(angle) * 8, Math.sin(angle) * 8));
      b.push(world.spawn("greek-toxotes", 1, 30 + Math.cos(angle) * 8, Math.sin(angle) * 8));
    }
    expect(world.units.length).toBe(300);

    // Everyone is moving and fighting at once.
    world.moveOrder(a, 30, 0);
    world.moveOrder(b, 0, 0);
    world.castPower(0, "meteor", 15, 0); // 120 burning rocks over the melee

    // Warm up (pathfinding caches, flow fields), then measure.
    for (let i = 0; i < 20; i++) world.tick(TICK);
    const times: number[] = [];
    for (let i = 0; i < 240; i++) {
      const start = performance.now();
      world.tick(TICK);
      times.push(performance.now() - start);
    }
    const avg = times.reduce((s, t) => s + t, 0) / times.length;
    const worst = Math.max(...times);
    const p95 = times.sort((x, y) => x - y)[Math.floor(times.length * 0.95)]!;
    console.log(`perf: 300 units + meteor: avg ${avg.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms, worst ${worst.toFixed(3)} ms per tick`);

    // A 60 fps frame is 16.6 ms; the sim must average well under half of it.
    // (One isolated tick may spike under parallel test load — GC and CPU
    // contention, not simulation cost — so only the sustained rates are strict.)
    expect(avg).toBeLessThan(4);
    expect(p95).toBeLessThan(8);
    // A single tick can spike from GC or CPU contention under parallel test
    // load, so the worst case only guards against a pathological one.
    expect(worst).toBeLessThan(100);
  });

  it("pathfinding for a large group stays fast", () => {
    const terrain = flatTerrain(120, 2, 0);
    const world = new World(terrain, []);
    world.addPlayer();
    const units = [];
    for (let i = 0; i < 100; i++) {
      units.push(world.spawn("greek-villager", 0, -30 + (i % 10) * 2, -30 + Math.floor(i / 10) * 2));
    }
    const start = performance.now();
    world.moveOrder(units, 30, 30);
    const orderMs = performance.now() - start;
    for (let i = 0; i < 120; i++) world.tick(TICK);
    const tickStart = performance.now();
    for (let i = 0; i < 120; i++) world.tick(TICK);
    const tickMs = (performance.now() - tickStart) / 120;
    console.log(`perf: 100 moving villagers: order ${orderMs.toFixed(2)} ms, tick avg ${tickMs.toFixed(3)} ms`);
    expect(orderMs).toBeLessThan(250);
    expect(tickMs).toBeLessThan(4);
  });
});
