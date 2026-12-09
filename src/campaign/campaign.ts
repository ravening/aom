/**
 * The campaign runner: builds a mission's match, applies its script (heroes,
 * bosses, age), plays the briefing dialogue, watches the mission's end
 * conditions and unlocks the next mission. Progress persists in localStorage.
 */
import { mapDef } from "../data/maps";
import { defaultSetup, type GameSetup } from "../data/setup";
import { unitDef } from "../data/units";
import { buildMatch, type BuiltMatch } from "../core/match";
import { heightAt } from "../sim/terrain";
import type { Unit, World } from "../sim/world";
import { MISSIONS, type BriefingLine, type Mission } from "./missions";

const PROGRESS_KEY = "pantheon-clash.campaign";

export interface CampaignCallbacks {
  /** Shows one dialogue line; the player clicks Next. */
  showLine(speaker: string, text: string, onNext: () => void): void;
  /** Hides the dialogue box. */
  hideDialogue(): void;
  /**
   * Plays closing cutscene lines (auto-advancing, letterboxed) after a win,
   * then calls onDone. Optional: without it the mission-end card shows at once.
   */
  showCutsceneLines?(lines: readonly BriefingLine[], onDone: () => void): void;
  /** Mission ended: won or lost. */
  onMissionEnd(won: boolean, mission: Mission, hasNext: boolean): void;
  /** Updates the objectives panel. */
  setObjectives(lines: readonly string[]): void;
}

export class Campaign {
  private unlocked = 0;
  private current: Mission | null = null;
  private surviveRemaining = 0;
  private callbacks: CampaignCallbacks | null = null;
  /** Seconds since the mission started (survive waves key off this). */
  private missionSeconds = 0;
  private nextWaveAt = 18;
  private waveIndex = 0;
  private objectiveCountdown = 0;
  /** First enemy's start spot: survive waves march from here. */
  private enemySpot: { x: number; z: number } | null = null;

  constructor() {
    try {
      const saved = localStorage.getItem(PROGRESS_KEY);
      if (saved) {
        // Clamp both ways: a corrupt negative value used to lock even mission 1.
        const value = Math.floor(Number(JSON.parse(saved).unlocked) || 0);
        this.unlocked = Math.max(0, Math.min(MISSIONS.length - 1, value));
      }
    } catch {
      this.unlocked = 0;
    }
  }

  /** How many missions are unlocked (the first `unlocked + 1` are playable). */
  get progress(): number {
    return this.unlocked;
  }

  get currentMission(): Mission | null {
    return this.current;
  }

  get missions(): readonly Mission[] {
    return MISSIONS;
  }

  isUnlocked(index: number): boolean {
    return index <= this.unlocked;
  }

  /**
   * Builds the match for a mission and applies its script. The briefing is
   * played later with beginMission, once the world is on screen.
   */
  prepareMission(index: number): BuiltMatch {
    const mission = MISSIONS[index]!;
    this.current = mission;
    this.surviveRemaining = mission.surviveSeconds ?? 0;
    this.missionSeconds = 0;
    this.nextWaveAt = 18; // a little grace before the first assault wave
    this.waveIndex = 0;
    this.objectiveCountdown = 0;
    this.enemySpot = null;
    const setup: GameSetup = {
      ...defaultSetup(),
      mapId: mission.mapId,
      size: mission.size,
      seed: 1000 + index * 977, // fixed: each mission always plays the same
      allowCheats: false, // campaign: cheats off (CHANNEL SURFING still works)
      revealMap: mission.revealMap ?? false,
      objectives: [...mission.objectives],
      victories: mission.type === "wonder" ? ["wonder", "conquest"] : ["conquest"],
      players: [
        {
          slot: 0,
          name: "Althea's band",
          culture: mission.culture,
          majorGod: mission.majorGod,
          color: 0,
          team: 0,
          isComputer: false,
          difficulty: "hard",
          handicap: 1,
        },
      ],
    };
    // Enemy players.
    const enemyCount = mission.enemyCount ?? 1;
    for (let i = 0; i < enemyCount; i++) {
      setup.players.push({
        slot: i + 1,
        name: `Enemy ${i + 1}`,
        culture: mission.enemyCulture ?? (mission.culture === "greek" ? "norse" : "greek"),
        majorGod: "zeus",
        color: (i + 1) % 8,
        team: 1,
        isComputer: true,
        difficulty: mission.act >= 3 ? "hard" : mission.act === 2 ? "moderate" : "easy",
        handicap: 1,
      });
    }

    const match = buildMatch(setup);
    const world = match.world;

    // Mission script: starting age, heroes, bosses.
    if (mission.startAge) world.player(0).age = mission.startAge;
    this.enemySpot = match.startSpots[1] ?? null;
    if (mission.startHeroes) {
      const spot = match.startSpots[0]!;
      mission.startHeroes.forEach((defId, i) => {
        this.spawnSuited(world, defId, 0, spot.x + 3 + i * 1.6, spot.z + 3);
      });
    }
    if (mission.enemyBosses) {
      match.startSpots.slice(1).forEach((spot, i) => {
        const owner = i + 1;
        for (const boss of mission.enemyBosses!) {
          for (let k = 0; k < boss.count; k++) {
            const angle = (k / boss.count) * Math.PI * 2;
            this.spawnSuited(world, boss.defId, owner, spot.x + Math.cos(angle) * 6, spot.z + Math.sin(angle) * 6);
          }
        }
      });
    }
    return match;
  }

  /**
   * Spawns a scripted unit on ground it can actually stand/swim in, searching
   * outward from the requested spot. (A leviathan beached on a headland, or a
   * hero spawned in the sea, read as broken missions.)
   */
  private spawnSuited(world: World, defId: string, owner: number, x: number, z: number): Unit {
    const def = unitDef(defId);
    const terrain = world.terrain;
    const wantWater = def.role === "ship";
    const wantLand = !wantWater && def.flying !== true;
    const suitable = (cx: number, cz: number): boolean => {
      if (!wantWater && !wantLand) return true;
      const h = heightAt(terrain, cx, cz);
      return wantWater ? h < terrain.waterLevel - 0.8 : h > terrain.waterLevel + 0.4;
    };
    if (suitable(x, z)) return world.spawn(defId, owner, x, z);
    for (let radius = 2; radius <= 30; radius += 2) {
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const cx = x + Math.cos(angle) * radius;
        const cz = z + Math.sin(angle) * radius;
        if (suitable(cx, cz)) return world.spawn(defId, owner, cx, cz);
      }
    }
    return world.spawn(defId, owner, x, z);
  }

  /** Sends the next assault wave from the enemy town against the player's Town Center. */
  private spawnWave(world: World, mission: Mission): void {
    const tiers = mission.waveTiers;
    if (!tiers || tiers.length === 0 || !this.enemySpot) return;
    const tier = tiers[Math.min(this.waveIndex, tiers.length - 1)]!;
    const target = world.townCenterOf(0);
    if (!target) return;
    const units = tier.map((defId, i) => {
      const angle = (i / Math.max(1, tier.length)) * Math.PI * 2;
      return this.spawnSuited(world, defId, 1, this.enemySpot!.x + Math.cos(angle) * 4, this.enemySpot!.z + Math.sin(angle) * 4);
    });
    world.attackOrder(units, target);
  }

  /** Plays the mission's briefing dialogue through the callbacks. */
  beginMission(callbacks: CampaignCallbacks): void {
    this.callbacks = callbacks;
    const mission = this.current;
    if (!mission) return;
    callbacks.setObjectives(mission.objectives);
    let line = 0;
    const next = (): void => {
      if (line >= mission.briefing.length) {
        callbacks.hideDialogue();
        return;
      }
      const l = mission.briefing[line++]!;
      callbacks.showLine(l.speaker, l.text, next);
    };
    next();
  }

  /** Called every tick while a mission runs. Returns "won" | "lost" | null. */
  tick(world: World): "won" | "lost" | null {
    const mission = this.current;
    if (!mission) return null;

    // Escort: the hero must live.
    if (mission.type === "escort" && mission.escortUnit) {
      const hero = world.units.find((u) => u.owner === 0 && u.def.id === mission.escortUnit && u.alive);
      if (!hero) return "lost";
    }
    // Survive: the timer runs out = won (the Town Center must still stand).
    // Assault waves march from the enemy town on a timer — without them the
    // briefing promised a siege that never came and holding out was free.
    if (mission.type === "survive") {
      this.surviveRemaining -= 1 / 20; // TICK_RATE steps per second
      this.missionSeconds += 1 / 20;
      const tc = world.townCenterOf(0);
      if (!tc || !tc.alive) return "lost";
      if (this.surviveRemaining <= 0) return "won";
      if (mission.waveTiers && this.missionSeconds >= this.nextWaveAt) {
        this.spawnWave(world, mission);
        this.waveIndex++;
        this.nextWaveAt += mission.waveEverySeconds ?? 45;
      }
      // Keep the objectives panel honest with a live countdown (once a second).
      this.objectiveCountdown++;
      if (this.objectiveCountdown >= 20 && this.callbacks) {
        this.objectiveCountdown = 0;
        const seconds = Math.max(0, Math.ceil(this.surviveRemaining));
        const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
        this.callbacks.setObjectives([`Hold out for ${clock} more.`, "Keep the Town Center standing."]);
      }
    }
    // Conquest/wonder/escort also end through the victory tracker, which the
    // Game reports via onGameEnd; here we only handle mission-specific conditions.
    return null;
  }

  /** The match ended: a win means the mission is complete, a loss is a defeat. */
  onVictory(won: boolean): void {
    const mission = this.current;
    const callbacks = this.callbacks;
    if (!mission || !callbacks) return;
    if (!won) {
      callbacks.onMissionEnd(false, mission, false);
      this.current = null;
      this.callbacks = null;
      return;
    }
    const index = MISSIONS.indexOf(mission);
    const hasNext = index + 1 < MISSIONS.length;
    this.unlocked = Math.max(this.unlocked, Math.min(MISSIONS.length - 1, index + 1));
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ unlocked: this.unlocked }));
    } catch {
      // storage full or blocked: progress stays in memory
    }
    const finish = (): void => {
      // A CHANNEL SURFING skip during the outro has already moved the story
      // on; the stale outro must not pop the old mission's end card over it.
      if (this.current !== mission) return;
      callbacks.onMissionEnd(true, mission, hasNext);
      this.current = null;
      this.callbacks = null;
    };
    // The story gets its closing beat before the end card — unless the host
    // has no cutscene player, in which case the card comes straight up.
    if (mission.outro && mission.outro.length > 0 && callbacks.showCutsceneLines) {
      callbacks.showCutsceneLines(mission.outro, finish);
    } else {
      finish();
    }
  }

  /** Skips to the next mission (CHANNEL SURFING cheat). Returns the next index, or -1. */
  skipToNext(): number {
    if (!this.current) return -1;
    const index = MISSIONS.indexOf(this.current);
    const next = Math.min(MISSIONS.length - 1, index + 1);
    this.unlocked = Math.max(this.unlocked, next);
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ unlocked: this.unlocked }));
    } catch {
      // ignore
    }
    return next;
  }
}

/** The map a mission uses, for the briefing screen. */
export function missionMapName(mission: Mission): string {
  return mapDef(mission.mapId).name;
}
