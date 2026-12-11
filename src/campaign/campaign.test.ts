/**
 * Campaign integrity: every mission's map, culture, god, hero and boss must
 * resolve to real definitions, and the campaign runner must unlock missions.
 */
import { describe, expect, it } from "vitest";
import { mapDef } from "../data/maps";
import { culture } from "../data/cultures";
import { majorGod, minorGodChoices } from "../data/gods";
import { unitDef } from "../data/units";
import { heightAt } from "../sim/terrain";
import { AGES } from "../sim/world";
import { Campaign, CAMPAIGN_DIFFICULTIES } from "./campaign";
import { CAMPAIGNS } from "./campaigns";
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
      for (const tier of m.waveTiers ?? []) {
        expect(tier.length).toBeGreaterThan(0);
        for (const defId of tier) {
          expect(() => unitDef(defId), `wave unit ${defId}`).not.toThrow();
        }
      }
      for (const line of m.outro ?? []) {
        expect(line.speaker.length).toBeGreaterThan(0);
        expect(line.text.length).toBeGreaterThan(0);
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

describe("campaign shelf", () => {
  it("holds every campaign at full length, with resolving data", () => {
    const counts = Object.fromEntries(CAMPAIGNS.map((c) => [c.id, c.missions.length]));
    expect(counts).toMatchObject({
      "claw-gate": 20,
      "fall-of-the-trident": 33,
      "golden-gift": 4,
      "new-atlantis": 12,
      "learn-to-play": 3,
      "tale-of-the-dragon": 9,
      "pillars-of-the-gods": 9,
      "heavenly-spear": 12,
      "obsidian-mirror": 12,
    });
    for (const camp of CAMPAIGNS) {
      const maxAct = Math.max(...camp.missions.map((m) => m.act));
      expect(camp.actNames.length, camp.id).toBeGreaterThanOrEqual(maxAct);
      for (const m of camp.missions) {
        expect(() => mapDef(m.mapId), `${camp.id}/${m.id} map`).not.toThrow();
        expect(majorGod(m.majorGod).culture, `${camp.id}/${m.id} god culture`).toBe(m.culture);
        const enemyGod = m.enemyGod;
        if (enemyGod) expect(() => majorGod(enemyGod), `${camp.id}/${m.id} enemy god`).not.toThrow();
        for (const hero of m.startHeroes ?? []) expect(() => unitDef(hero), `${m.id} hero ${hero}`).not.toThrow();
        for (const boss of m.enemyBosses ?? []) expect(() => unitDef(boss.defId), `${m.id} boss`).not.toThrow();
        for (const tier of m.waveTiers ?? []) for (const defId of tier) expect(() => unitDef(defId)).not.toThrow();
        expect(m.briefing.length, `${m.id} briefing`).toBeGreaterThan(0);
        expect(m.objectives.length, `${m.id} objectives`).toBeGreaterThan(0);
      }
    }
  });

  it("records per-difficulty completion when the final mission is won", () => {
    const c = new Campaign();
    c.prepareMission(19);
    c.beginMission({
      showLine: (_s, _t, onNext) => onNext(),
      hideDialogue: () => {},
      onMissionEnd: () => {},
      setObjectives: () => {},
    });
    c.onVictory(true);
    expect(c.completedDifficulties("claw-gate")).toContain("moderate");
    expect(c.completedDifficulties("fall-of-the-trident")).toEqual([]);
  });

  it("hero-only role-play missions start with a party and no economy", () => {
    const c = new Campaign();
    c.setActiveCampaign("fall-of-the-trident");
    const match = c.prepareMission(10); // Strangers
    const world = match.world;
    const mine = world.units.filter((u) => u.owner === 0 && u.alive);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((u) => u.def.role === "hero")).toBe(true);
    expect(world.buildings.some((b) => b.owner === 0 && b.alive)).toBe(false);
    const boss = world.units.find((u) => u.def.id === "gargarensis");
    expect(boss).toBeTruthy();
    boss!.alive = false;
    expect(c.tick(world)).toBe("won");
  });
});

describe("Campaign runner", () => {
  it("campaign difficulty sets the enemy AI level and speed", () => {
    const c = new Campaign();
    expect(c.campaignDifficulty).toBe("moderate");
    c.setDifficulty("titan");
    expect(c.campaignDifficulty).toBe("titan");
    const titan = c.prepareMission(0);
    const titanEnemy = titan.setup.players[1]!;
    expect(titanEnemy.difficulty).toBe("titan");
    expect(titanEnemy.handicap).toBe(CAMPAIGN_DIFFICULTIES.titan.handicap);
    expect(titanEnemy.handicap).toBeGreaterThan(1);

    c.setDifficulty("easy");
    const easy = c.prepareMission(0);
    const easyEnemy = easy.setup.players[1]!;
    expect(easyEnemy.difficulty).toBe("easy");
    expect(easyEnemy.handicap).toBeLessThan(1);
    // The player's own setup is untouched by the choice.
    expect(easy.setup.players[0]!.isComputer).toBe(false);
    expect(easy.setup.players[0]!.handicap).toBe(1);
  });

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
    // Cheats are always on, mid-campaign included.
    expect(match.setup.allowCheats).toBe(true);
    expect(match.world.player(0).cheatsAllowed).toBe(true);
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

  it("a Mythic-start mission queues Classical, Heroic, then Mythic god choices", () => {
    const c = new Campaign();
    const m = c.prepareMission(9); // e5 "Son of Osiris" starts in the Mythic Age
    const world = m.world;
    expect(world.player(0).age).toBe("mythic");
    expect(world.pendingGodChoiceAge(0)).toBe("classical");
    for (const age of ["classical", "heroic", "mythic"] as const) {
      expect(world.pendingGodChoiceAge(0)).toBe(age);
      const god = minorGodChoices(world.player(0).majorGod, age, world.player(0).minorGods)[0]!;
      world.chooseMinorGod(0, god.id);
    }
    expect(world.pendingGodChoiceAge(0)).toBeNull();
    // The major god's own power plus one from each queued minor god.
    expect(world.player(0).powers).toHaveLength(4);
  });

  it("survive missions send assault waves from the enemy town", () => {
    const c = new Campaign();
    const m = c.prepareMission(3); // g4: survive 300 s in waves
    const world = m.world;
    const enemiesBefore = world.units.filter((u) => u.owner === 1 && u.alive).length;
    // Run 19 seconds of campaign ticks: the first wave (at 18 s) must appear.
    for (let i = 0; i < 19 * 20; i++) expect(c.tick(world)).toBeNull();
    const berserkers = world.units.filter((u) => u.owner === 1 && u.def.id === "norse-berserk" && u.alive);
    expect(berserkers.length).toBeGreaterThan(0);
    expect(world.units.filter((u) => u.owner === 1 && u.alive).length).toBeGreaterThan(enemiesBefore);
    // The wave is ordered onto the player's Town Center, not standing idle.
    expect(berserkers.some((u) => u.state === "attack")).toBe(true);
  });

  it("ship bosses spawn in the water, not beached on land", () => {
    const c = new Campaign();
    const m = c.prepareMission(17); // a3 has a leviathan boss
    const leviathan = m.world.units.find((u) => u.def.id === "leviathan");
    expect(leviathan).toBeTruthy();
    expect(heightAt(m.world.terrain, leviathan!.x, leviathan!.z)).toBeLessThan(m.world.terrain.waterLevel);
  });

  it("plays the outro cutscene lines after a win, before the end card", () => {
    const c = new Campaign();
    const m = c.prepareMission(0);
    const events: string[] = [];
    let outroLines: readonly { speaker: string; text: string }[] = [];
    let finishOutro: (() => void) | null = null;
    c.beginMission({
      showLine: (_s, _t, onNext) => onNext(),
      hideDialogue: () => {},
      showCutsceneLines: (lines, onDone) => {
        outroLines = lines;
        finishOutro = onDone;
        events.push("cutscene");
      },
      onMissionEnd: (won, mission) => events.push(`end:${won}:${mission.id}`),
      setObjectives: () => {},
    });
    c.onVictory(true);
    expect(events).toEqual(["cutscene"]); // end card waits for the outro
    expect(outroLines).toEqual(MISSIONS[0]!.outro);
    finishOutro!();
    expect(events).toEqual(["cutscene", "end:true:g1"]);
    expect(m.world.player(0).culture).toBe("greek");
  });

  it("skipToNext unlocks the following mission", () => {
    const c = new Campaign();
    c.prepareMission(2);
    expect(c.skipToNext()).toBe(3);
    expect(c.progress).toBe(3);
  });
});
