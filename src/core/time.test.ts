import { describe, expect, it } from "vitest";
import { FixedStepClock, FrameStats, TICK_RATE } from "./time";

describe("FixedStepClock", () => {
  it("runs 20 ticks per second", () => {
    expect(TICK_RATE).toBe(20);
    const clock = new FixedStepClock();
    let ticks = 0;
    for (let i = 0; i < 60; i++) ticks += clock.advance(1 / 60);
    expect(ticks).toBe(20);
  });

  it("carries leftover time over to the next frame", () => {
    const clock = new FixedStepClock();
    expect(clock.advance(0.03)).toBe(0);
    expect(clock.alpha).toBeGreaterThan(0.5);
    expect(clock.advance(0.03)).toBe(1);
    expect(clock.alpha).toBeGreaterThan(0.19);
    expect(clock.alpha).toBeLessThan(0.21);
  });

  it("does not run a huge number of ticks after a long pause", () => {
    const clock = new FixedStepClock();
    expect(clock.advance(30)).toBe(6);
    expect(clock.alpha).toBeLessThan(0.001);
    expect(clock.advance(0.049)).toBe(0);
    expect(clock.alpha).toBeCloseTo(0.98, 2);
  });

  it("ignores zero and invalid time steps", () => {
    const clock = new FixedStepClock();
    expect(clock.advance(0)).toBe(0);
    expect(clock.advance(-1)).toBe(0);
    expect(clock.advance(Number.NaN)).toBe(0);
    expect(clock.alpha).toBe(0);
  });

  it("keeps time exactly over many small steps", () => {
    // 20000 frames at 144 frames per second is 138.9 seconds, which is 2777 ticks at 20 per second.
    const clock = new FixedStepClock();
    let ticks = 0;
    for (let i = 0; i < 20000; i++) ticks += clock.advance(1 / 144);
    expect(ticks).toBe(2777);
  });
});

describe("FrameStats", () => {
  it("reports the frame rate from the recorded frames", () => {
    const stats = new FrameStats();
    expect(stats.fps()).toBe(0);
    for (let i = 0; i < 60; i++) stats.record(16.5);
    expect(stats.fps()).toBeCloseTo(60.6, 0);
    expect(stats.worstFrameMs()).toBeCloseTo(16.5);
  });

  it("forgets frames older than its sample window", () => {
    const stats = new FrameStats(10);
    for (let i = 0; i < 10; i++) stats.record(50);
    for (let i = 0; i < 10; i++) stats.record(10);
    expect(stats.fps()).toBeCloseTo(100);
    expect(stats.worstFrameMs()).toBeCloseTo(10);
  });
});
