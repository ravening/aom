/**
 * The campaign runner: builds a mission's match, applies its script (heroes,
 * bosses, age), plays the briefing dialogue, watches the mission's end
 * conditions and unlocks the next mission. Progress persists in localStorage.
 */
import { mapDef } from "../data/maps";
import { defaultSetup, type GameSetup } from "../data/setup";
import { buildMatch, type BuiltMatch } from "../core/match";
import type { World } from "../sim/world";
import { MISSIONS, type Mission } from "./missions";

const PROGRESS_KEY = "pantheon-clash.campaign";

export interface CampaignCallbacks {
  /** Shows one dialogue line; the player clicks Next. */
  showLine(speaker: string, text: string, onNext: () => void): void;
  /** Hides the dialogue box. */
  hideDialogue(): void;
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

  constructor() {
    try {
      const saved = localStorage.getItem(PROGRESS_KEY);
      if (saved) this.unlocked = Math.min(MISSIONS.length, Number(JSON.parse(saved).unlocked) || 0);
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
    if (mission.startHeroes) {
      const spot = match.startSpots[0]!;
      mission.startHeroes.forEach((defId, i) => {
        world.spawn(defId, 0, spot.x + 3 + i * 1.6, spot.z + 3);
      });
    }
    if (mission.enemyBosses) {
      match.startSpots.slice(1).forEach((spot, i) => {
        const owner = i + 1;
        for (const boss of mission.enemyBosses!) {
          for (let k = 0; k < boss.count; k++) {
            const angle = (k / boss.count) * Math.PI * 2;
            world.spawn(boss.defId, owner, spot.x + Math.cos(angle) * 6, spot.z + Math.sin(angle) * 6);
          }
        }
      });
    }
    return match;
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
    if (mission.type === "survive") {
      this.surviveRemaining -= 1 / 20; // TICK_RATE steps per second
      const tc = world.townCenterOf(0);
      if (!tc || !tc.alive) return "lost";
      if (this.surviveRemaining <= 0) return "won";
    }
    // Conquest/wonder/escort also end through the victory tracker, which the
    // Game reports via onGameEnd; here we only handle mission-specific conditions.
    return null;
  }

  /** The match ended: a win means the mission is complete, a loss is a defeat. */
  onVictory(won: boolean): void {
    const mission = this.current;
    if (!mission || !this.callbacks) return;
    if (won) {
      const index = MISSIONS.indexOf(mission);
      this.unlocked = Math.max(this.unlocked, Math.min(MISSIONS.length - 1, index + 1));
      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({ unlocked: this.unlocked }));
      } catch {
        // storage full or blocked: progress stays in memory
      }
      this.callbacks.onMissionEnd(true, mission, index + 1 < MISSIONS.length);
    } else {
      this.callbacks.onMissionEnd(false, mission, false);
    }
    this.current = null;
    this.callbacks = null;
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
