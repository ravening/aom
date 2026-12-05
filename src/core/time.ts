/**
 * Time keeping for the game. The rules of the game run in fixed steps (ticks),
 * while the picture is drawn once per animation frame. Keeping them apart makes
 * the game behave the same on fast and slow computers.
 */

/** The number of rule steps per second. */
export const TICK_RATE = 20;

export class FixedStepClock {
  readonly tickRate: number;
  readonly tickSeconds: number;
  private accumulator = 0;

  constructor(tickRate = TICK_RATE) {
    this.tickRate = tickRate;
    this.tickSeconds = 1 / tickRate;
  }

  /**
   * Feeds elapsed seconds into the clock and returns how many ticks should run now.
   * After a long pause (a hidden browser tab, for example) the catch-up is limited
   * so the game does not freeze while it tries to catch up.
   */
  advance(deltaSeconds: number, maxTicks = 6): number {
    if (!(deltaSeconds > 0)) return 0;
    this.accumulator += Math.min(deltaSeconds, maxTicks * this.tickSeconds);
    const ticks = Math.floor(this.accumulator / this.tickSeconds);
    this.accumulator -= ticks * this.tickSeconds;
    return ticks;
  }

  /** How far the clock is towards the next tick, from 0 to 1. Used for smooth movement. */
  get alpha(): number {
    return this.accumulator / this.tickSeconds;
  }
}

/**
 * Running frame-time statistics, kept without creating objects each frame.
 */
export class FrameStats {
  private readonly samples: Float32Array;
  private index = 0;
  private count = 0;

  constructor(sampleCount = 120) {
    this.samples = new Float32Array(sampleCount);
  }

  /** Records one frame's duration in milliseconds. */
  record(frameMs: number): void {
    this.samples[this.index] = frameMs;
    this.index = (this.index + 1) % this.samples.length;
    if (this.count < this.samples.length) this.count++;
  }

  /** Average frames per second over the recorded frames. */
  fps(): number {
    if (this.count === 0) return 0;
    let total = 0;
    for (let i = 0; i < this.count; i++) total += this.samples[i]!;
    const average = total / this.count;
    return average > 0 ? 1000 / average : 0;
  }

  /** The slowest recorded frame, in milliseconds. */
  worstFrameMs(): number {
    let worst = 0;
    for (let i = 0; i < this.count; i++) {
      const value = this.samples[i]!;
      if (value > worst) worst = value;
    }
    return worst;
  }
}
