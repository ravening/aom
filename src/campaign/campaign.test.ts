/**
 * Campaign integrity: every mission's map, culture, god, hero and boss must
 * resolve to real definitions, and the campaign runner must unlock missions.
 */
import { describe, expect, it } from "vitest";
import { mapDef } from "../data/maps";
import { culture } from "../data/cultures";
import { majorGod, minorGodChoices } from "../data/gods";
import { unitDef } from "../data/units";
import { AGES } from "../sim/world";
import { Campaign } from "./campaign";
import { MISSIONS } from "./missions";

describe("campaign missions", () => {
  it("has 20 missions across 4 acts", () => {
    expect(MISSIONS).toHaveLength(20);
    for (let act = 1; act <= 4; act++) {
      expect(MISSIONS.filter((m) => m.act === act).length).toBe(5);
    }
  });

  it("every mission's data resolves", () => {
    for (const m of MISSIONS) {
      expect(() => mapDef(m.mapId), `map ${m.mapId}`).not.toThrow();
      expect(() => culture(m.culture), `culture ${m.culture}`).not.toThrow();
      expect(() => majorGod(m.majorGod), `god ${m.majorGod}`).not.toThrow();
      // The major god must belong to the mission's culture.
      expect(majorGod(m.majorGod).culture).toBe(m.culture);
      for (const hero of m.startHeroes ?? []) {
        expect(() => unitDef(hero), `hero ${hero}`).not.toThrow();
      }
      const escort = m.escortUnit;
      if (escort) expect(() => unitDef(escort), `escort ${escort}`).not.toThrow();
      for (const boss of m.enemyBosses ?? []) {
        expect(() => unitDef(boss.defId), `boss ${boss.defId}`).not.toThrow();
        expect(boss.count).toBeGreaterThan(0);
      }
      if (m.startAge) expect(AGES).toContain(m.startAge);
      const enemyCulture = m.enemyCulture;
      if (enemyCulture) expect(() => culture(enemyCulture), `enemy ${enemyCulture}`).not.toThrow();
      expect(m.briefing.length).toBeGreaterThan(0);
      expect(m.objectives.length).toBeGreaterThan(0);
      // Every culture's major god has minor god choices for each age advance.
      expect(minorGodChoices(m.majorGod, "classical", []).length).toBeGreaterThan(0);
    }
  });

  it("heroes belong to a playable culture (the finale gathers all four)", () => {
    for (const m of MISSIONS) {
      for (const hero of m.startHeroes ?? []) {
        const known = ["greek-", "egyptian-", "norse-", "atlantean-"].some((p) => hero.startsWith(p));
        expect(known, `${hero} should start with a culture prefix`).toBe(true);
      }
    }
  });
});

describe("Campaign runner", () => {
  it("starts locked except the first mission and unlocks on victory", () => {
    const c = new Campaign();
    expect(c.progress).toBe(0);
    expect(c.isUnlocked(0)).toBe(true);
    expect(c.isUnlocked(1)).toBe(false);

    const events: string[] = [];
    const match = c.prepareMission(0);
    c.beginMission({
      showLine: (_s, _t, onNext) => {
        events.push("line");
        onNext();
      },
      hideDialogue: () => events.push("hidden"),
      onMissionEnd: (won, mission, hasNext) => events.push(`end:${won}:${mission.id}:${hasNext}`),
      setObjectives: () => {},
    });
    expect(events.filter((e) => e === "line")).toHaveLength(MISSIONS[0]!.briefing.length);
    expect(events).toContain("hidden");
    // The human is player 0 with the mission's culture and god; enemies are computers.
    expect(match.world.player(0).culture).toBe(MISSIONS[0]!.culture);
    expect(match.world.player(0).isComputer).toBe(false);
    expect(match.world.player(1).isComputer).toBe(true);
    expect(match.setup.objectives).toEqual([...MISSIONS[0]!.objectives]);
    // Heroes were spawned for player 0.
    const heroes = match.world.units.filter((u) => u.owner === 0 && (MISSIONS[0]!.startHeroes ?? []).includes(u.def.id));
    expect(heroes.length).toBe((MISSIONS[0]!.startHeroes ?? []).length);

    c.onVictory(true);
    expect(events.at(-1)).toBe(`end:true:${MISSIONS[0]!.id}:true`);
    expect(c.progress).toBe(1);
    expect(c.isUnlocked(1)).toBe(true);
  });

  it("reports a lost escort mission when the hero dies", () => {
    const c = new Campaign();
    const m = c.prepareMission(4); // g5: escort of greek-achilles
    const achilles = m.world.units.find((u) => u.owner === 0 && u.def.id === "greek-achilles");
    expect(achilles).toBeTruthy();
    achilles!.alive = false;
    expect(c.tick(m.world)).toBe("lost");
  });

  it("survive missions count down and end when the Town Center falls", () => {
    const c = new Campaign();
    const m = c.prepareMission(3); // g4: survive 300 s
    expect(c.tick(m.world)).toBeNull();
    const tc = m.world.townCenterOf(0);
    expect(tc).toBeTruthy();
    tc!.alive = false;
    expect(c.tick(m.world)).toBe("lost");
  });

  it("skipToNext unlocks the following mission", () => {
    const c = new Campaign();
    c.prepareMission(2);
    expect(c.skipToNext()).toBe(3);
    expect(c.progress).toBe(3);
  });
});
