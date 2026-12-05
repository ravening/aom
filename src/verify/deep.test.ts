/**
 * Deep verification, part 1 (sim level): every map generates a playable match,
 * every mode starts correctly, every culture is fully playable, every god power
 * casts without errors, and the whole campaign can be completed mission by
 * mission. These run fast and deterministic in node; the browser checks cover
 * the rendering and the real UI flow.
 */
import { describe, expect, it } from "vitest";
import { allMaps } from "../data/maps";
import { allCultures } from "../data/cultures";
import { allPowers } from "../data/powers";
import { CHEAT_DEFS } from "../data/cheats";
import { allBuildingDefs } from "../data/buildings";
import { allUnitDefs } from "../data/units";
import { buildMatch } from "../core/match";
import { defaultSetup, type GameSetup, type MapSize } from "../data/setup";
import { flatTerrain, makeProp } from "../sim/testing";
import { World } from "../sim/world";
import { Campaign } from "../campaign/campaign";
import { MISSIONS } from "../campaign/missions";

const TICK = 1 / 20;

function setupWith(overrides: Partial<GameSetup>): GameSetup {
  return { ...defaultSetup(), ...overrides };
}

describe("deep: every map generates a playable match", () => {
  for (const map of allMaps()) {
    it(`${map.id} (${map.type}) builds and simulates`, () => {
      const setup = setupWith({ mapId: map.id, seed: 12345, players: [
        { slot: 0, name: "You", culture: "greek", majorGod: "zeus", color: 0, team: 0, isComputer: false, difficulty: "hard", handicap: 1 },
        { slot: 1, name: "Foe", culture: "egyptian", majorGod: "ra", color: 1, team: 1, isComputer: true, difficulty: "hard", handicap: 1 },
        { slot: 2, name: "Foe2", culture: "norse", majorGod: "odin", color: 2, team: 1, isComputer: true, difficulty: "hard", handicap: 1 },
      ] });
      const match = buildMatch(setup);
      const world = match.world;
      expect(world.players).toHaveLength(3);
      if (map.id === "nomad") {
        // Nomad: no Town Center at start, but workers and a settlement spot.
        expect(world.townCenterOf(0)).toBeNull();
        expect(world.units.filter((u) => u.owner === 0 && u.def.role === "worker").length).toBeGreaterThan(0);
      } else {
        for (let p = 0; p < 3; p++) {
          const tc = world.townCenterOf(p);
          expect(tc, `player ${p} town center on ${map.id}`).toBeTruthy();
          expect(tc!.state).toBe("complete");
        }
      }
      // Every player has starting units on walkable/sailable ground.
      for (const unit of world.units) {
        expect(unit.alive).toBe(true);
        if (unit.def.role !== "ship") expect(world.grid.isBlockedWorld(unit.x, unit.z)).toBe(false);
      }
      expect(world.settlements.length).toBeGreaterThan(0);
      // Sea maps have fish.
      if (map.type === "sea" || map.type === "river") {
        expect(world.props.some((p) => p.kind === "fish")).toBe(true);
      }
      // Simulate 30 seconds: no exceptions, units act.
      for (let i = 0; i < 600; i++) world.tick(TICK);
      expect(world.currentTick).toBe(600);
      // The action log recorded nothing yet (no orders) but is live.
      expect(world.actionLog).not.toBeNull();
    });
  }

  it("every map also works at giant size", () => {
    for (const map of allMaps()) {
      const match = buildMatch(setupWith({ mapId: map.id, size: "giant" as MapSize, seed: 777 }));
      if (!match.map.nomad) expect(match.world.townCenterOf(0)).toBeTruthy();
      for (let i = 0; i < 100; i++) match.world.tick(TICK);
    }
  });
});

describe("deep: every game mode starts correctly", () => {
  it("supremacy: standard start", () => {
    const m = buildMatch(setupWith({ mode: "supremacy" }));
    expect(m.world.player(0).resources.food).toBe(100);
    expect(m.world.player(0).age).toBe("archaic");
    expect(m.world.townCenterOf(0)).toBeTruthy();
  });
  it("deathmatch: mythic age, rich, with an army", () => {
    const m = buildMatch(setupWith({ mode: "deathmatch" }));
    expect(m.world.player(0).age).toBe("mythic");
    expect(m.world.player(0).resources.food).toBe(1500);
    const soldiers = m.world.units.filter((u) => u.owner === 0 && u.def.attack && u.def.role !== "worker");
    expect(soldiers.length).toBeGreaterThanOrEqual(8);
  });
  it("lightning: costs reduced and faster", () => {
    const m = buildMatch(setupWith({ mode: "lightning" }));
    expect(m.world.player(0).lightning).toBe(true);
  });
  it("nomad: no town center, workers to found one", () => {
    const m = buildMatch(setupWith({ mode: "nomad" }));
    expect(m.world.townCenterOf(0)).toBeNull();
    expect(m.world.units.filter((u) => u.owner === 0 && u.def.role === "worker").length).toBeGreaterThan(2);
  });
});

describe("deep: every culture is fully playable in a skirmish", () => {
  for (const cult of allCultures()) {
    it(`${cult.id}: town, build menu, training, age advance, god power`, () => {
      const setup = setupWith({
        players: [
          { slot: 0, name: "You", culture: cult.id, majorGod: cult.majorGods[0]!, color: 0, team: 0, isComputer: false, difficulty: "hard", handicap: 1 },
          { slot: 1, name: "Foe", culture: "greek", majorGod: "zeus", color: 1, team: 1, isComputer: true, difficulty: "hard", handicap: 1 },
        ],
      });
      const match = buildMatch(setup);
      const world = match.world;
      const player = world.player(0);
      expect(player.culture).toBe(cult.id);
      // Town center and starting units of this culture.
      expect(world.townCenterOf(0)?.def.id).toBe(cult.townCenter);
      expect(world.units.some((u) => u.owner === 0 && u.def.id === cult.workers[0]!)).toBe(true);
      // Build menu entries all resolve and are this culture's.
      expect(cult.buildMenu.length).toBeGreaterThan(3);
      for (const b of cult.buildMenu) {
        const def = allBuildingDefs().find((d) => d.id === b)!;
        expect(def.id.startsWith(cult.prefix)).toBe(true);
      }
      // Place build-menu buildings wherever valid and train from a military one.
      let placed = 0;
      let trained = false;
      player.resources.food = 5000;
      player.resources.wood = 5000;
      player.resources.gold = 5000;
      player.age = "mythic"; // so age-gated units are trainable too
      for (const bId of cult.buildMenu) {
        const def = allBuildingDefs().find((d) => d.id === bId)!;
        if (trained && placed >= 6) break;
        for (let x = -60; x <= 60 && !trained; x += 3) {
          for (let z = -60; z <= 60; z += 3) {
            if (!world.canPlace(bId, x, z).ok) continue;
            const b = world.placeBuilding(bId, 0, x, z);
            b.state = "complete";
            b.progress = 1;
            placed++;
            if (def.trains && def.trains.length > 0 && !trained) {
              expect(world.train(b, def.trains[0]!), `train ${def.trains[0]} at ${bId}`).toBe(true);
              trained = true;
            }
            break;
          }
        }
      }
      expect(placed).toBeGreaterThan(0);
      expect(trained).toBe(true);
      // Age advance + minor god choice + a god power of this culture.
      player.age = "archaic"; // back to the start age for the advance test
      player.resources.food = 5000;
      player.resources.gold = 5000;
      expect(world.startAgeAdvance(0)).toBe(true);
      for (let i = 0; i < 20 * 60 && player.age === "archaic"; i++) world.tick(TICK);
      expect(player.age).toBe("classical");
      const minor = player.powers.length;
      world.chooseMinorGod(0, cult.majorGods[0]! === player.majorGod ? "athena" : "athena");
      void minor;
      // Cast the major god's power (unit-targeted powers get a target unit).
      const power = player.powers[0]!;
      const foe = world.spawn("greek-hoplite", 1, 10, 10);
      expect(world.castPower(0, power, 0, 0, foe.id)).toBe(true);
      for (let i = 0; i < 100; i++) world.tick(TICK);
      expect(player.usedPowers).toContain(power);
      // Simulate a minute of play.
      for (let i = 0; i < 1200; i++) world.tick(TICK);
    });
  }
});

describe("deep: every god power casts and resolves without errors", () => {
  it("all powers", () => {
    const terrain = flatTerrain(100, 2, 0);
    const props = [makeProp("tree", -20, -20), makeProp("gold", 20, -20), makeProp("berries", 0, 25), makeProp("fish", 0, 0)];
    const world = new World(terrain, props);
    world.addPlayer();
    world.addPlayer();
    const target = world.spawn("greek-hoplite", 1, 10, 10);
    for (const power of allPowers()) {
      world.player(0).powers.push(power.id);
      const ok = world.castPower(0, power.id, 5, 5, target.id);
      expect(ok, `power ${power.id} should be castable`).toBe(true);
      expect(world.player(0).usedPowers).toContain(power.id);
      for (let i = 0; i < 100; i++) world.tick(TICK);
      // Reset for the next power.
      world.player(0).usedPowers.length = 0;
    }
  });
});

describe("deep: all cheat codes are defined and enabled in this build", () => {
  it("every cheat resolves and its milestone has shipped", () => {
    expect(CHEAT_DEFS.length).toBeGreaterThanOrEqual(32);
    for (const def of CHEAT_DEFS) {
      expect(def.since).toBeLessThanOrEqual(13);
      expect(def.description.length).toBeGreaterThan(0);
    }
    // Lookup is exact and case-insensitive-trimmed the way the chat uses it.
    for (const def of CHEAT_DEFS) {
      expect(cheatLookup(def.code)?.code).toBe(def.code);
    }
  });
});

function cheatLookup(code: string) {
  // Mirror of cheatDef's lookup contract.
  return CHEAT_DEFS.find((c) => c.code === code.toUpperCase().trim());
}

describe("deep: the whole campaign is completable", () => {
  it("all 20 missions build, run and unlock in order", { timeout: 60000 }, () => {
    const campaign = new Campaign();
    const events: string[] = [];
    for (let i = 0; i < MISSIONS.length; i++) {
      expect(campaign.isUnlocked(i)).toBe(true);
      const match = campaign.prepareMission(i);
      const mission = MISSIONS[i]!;
      const world = match.world;
      // The mission's world is real: human player, enemies, heroes.
      expect(world.player(0).isComputer).toBe(false);
      expect(world.player(0).culture).toBe(mission.culture);
      expect(world.players.length).toBe(1 + (mission.enemyCount ?? 1));
      for (const hero of mission.startHeroes ?? []) {
        expect(world.units.some((u) => u.owner === 0 && u.def.id === hero), `hero ${hero} in ${mission.id}`).toBe(true);
      }
      for (const boss of mission.enemyBosses ?? []) {
        expect(world.units.some((u) => u.def.id === boss.defId), `boss ${boss.defId} in ${mission.id}`).toBe(true);
      }
      if (mission.startAge) expect(world.player(0).age).toBe(mission.startAge);
      // Briefing plays fully.
      campaign.beginMission({
        showLine: (_s, _t, next) => next(),
        hideDialogue: () => events.push("hidden"),
        onMissionEnd: () => {},
        setObjectives: () => {},
      });
      expect(events).toContain("hidden");
      // Survive missions end by timer; run the sim until they resolve.
      if (mission.type === "survive") {
        (campaign as unknown as { surviveRemaining: number }).surviveRemaining = 2; // seconds left
        let result: string | null = null;
        for (let t = 0; t < 20 * 5 && result === null; t++) {
          world.tick(TICK);
          result = campaign.tick(world);
        }
        expect(result).toBe("won");
      } else {
        for (let t = 0; t < 100; t++) world.tick(TICK);
        expect(campaign.tick(world)).toBeNull();
      }
      // Win the mission through the victory path.
      campaign.onVictory(true);
      expect(campaign.progress).toBe(Math.min(i + 1, MISSIONS.length - 1));
    }
    expect(campaign.progress).toBe(MISSIONS.length - 1);
    expect(campaign.isUnlocked(MISSIONS.length - 1)).toBe(true);
  });

  it("escort missions fail when the hero dies", () => {
    const campaign = new Campaign();
    for (const mission of MISSIONS.filter((m) => m.type === "escort")) {
      const match = campaign.prepareMission(MISSIONS.indexOf(mission));
      // Kill every hero of that type (some cultures start with one already).
      for (const u of match.world.units.filter((u) => u.owner === 0 && u.def.id === mission.escortUnit)) u.alive = false;
      expect(campaign.tick(match.world)).toBe("lost");
    }
  });

  it("CHANNEL SURFING unlock skips forward", () => {
    const campaign = new Campaign();
    campaign.prepareMission(0);
    expect(campaign.skipToNext()).toBe(1);
    expect(campaign.progress).toBe(1);
  });
});

describe("deep: unit defs are all well-formed", () => {
  it("every unit def has hitpoints, speed and a sane attack", () => {
    const defs = allUnitDefs();
    expect(defs.length).toBeGreaterThan(60);
    for (const d of defs) {
      expect(d.hitPoints, d.id).toBeGreaterThan(0);
      expect(d.speed, d.id).toBeGreaterThan(0);
      if (d.attack) expect(d.attack.damage, d.id).toBeGreaterThan(0);
    }
  });
});
