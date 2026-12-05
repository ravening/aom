import { describe, expect, it } from "vitest";
import { fbm, remapClamped, ridgedNoise, valueNoise } from "./noise";
import { Rng, hashString } from "./rng";

describe("Rng", () => {
  it("gives the same sequence for the same seed", () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    for (let i = 0; i < 50; i++) expect(a.next()).toBe(b.next());
  });

  it("gives different sequences for different seeds", () => {
    const a = new Rng(1);
    const b = new Rng(2);
    let same = 0;
    for (let i = 0; i < 50; i++) if (a.next() === b.next()) same++;
    expect(same).toBe(0);
  });

  it("stays inside the requested range", () => {
    const rng = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rng.range(-3, 8);
      expect(value).toBeGreaterThanOrEqual(-3);
      expect(value).toBeLessThan(8);
      expect(rng.int(4)).toBeLessThan(4);
      expect(rng.int(4)).toBeGreaterThanOrEqual(0);
    }
  });

  it("spreads numbers evenly", () => {
    const rng = new Rng(99);
    let total = 0;
    const count = 20000;
    for (let i = 0; i < count; i++) total += rng.next();
    expect(total / count).toBeGreaterThan(0.45);
    expect(total / count).toBeLessThan(0.55);
  });

  it("turns text into a stable seed", () => {
    expect(hashString("Acropolis")).toBe(hashString("Acropolis"));
    expect(hashString("Acropolis")).not.toBe(hashString("Alfheim"));
  });
});

describe("noise", () => {
  it("stays between 0 and 1", () => {
    for (let i = 0; i < 2000; i++) {
      const x = (i * 0.731) % 40 - 20;
      const y = (i * 1.377) % 40 - 20;
      for (const value of [valueNoise(x, y, 5), fbm(x, y, 5), ridgedNoise(x, y, 5)]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
  });

  it("changes smoothly instead of jumping", () => {
    for (let i = 0; i < 500; i++) {
      const x = i * 0.37;
      const y = i * 0.91;
      const step = 0.01;
      expect(Math.abs(valueNoise(x, y, 3) - valueNoise(x + step, y, 3))).toBeLessThan(0.05);
      expect(Math.abs(fbm(x, y, 3) - fbm(x + step, y, 3))).toBeLessThan(0.05);
    }
  });

  it("depends on the seed", () => {
    let differences = 0;
    for (let i = 0; i < 100; i++) {
      if (Math.abs(valueNoise(i * 0.3, 1.7, 1) - valueNoise(i * 0.3, 1.7, 2)) > 0.01) differences++;
    }
    expect(differences).toBeGreaterThan(80);
  });

  it("remaps values and stops at the ends", () => {
    expect(remapClamped(0.5, 0, 1, 0, 10)).toBeCloseTo(5);
    expect(remapClamped(-1, 0, 1, 0, 10)).toBe(0);
    expect(remapClamped(2, 0, 1, 0, 10)).toBe(10);
  });
});
