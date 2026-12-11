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
import { campaignById, CAMPAIGNS, type CampaignDef } from "./campaigns";
import type { BriefingLine, Mission } from "./missions";
import type { TriggerDef } from "../sim/triggers";
import type { Difficulty } from "../ai/ai";

const PROGRESS_KEY = "pantheon-clash.campaign";
const CAMPAIGNS_KEY = "pantheon-clash.campaigns.v1";
const COMPLETIONS_KEY = "pantheon-clash.campaign-completions.v1";
const DIFFICULTY_KEY = "pantheon-clash.campaign-difficulty";

/** Campaign difficulty, chosen on the campaign screen (persisted). */
export type CampaignDifficulty = "easy" | "moderate" | "hard" | "titan" | "ludicrous";

export interface CampaignDifficultyInfo {
  readonly label: string;
  readonly description: string;
  /** Enemy AI level for every mission at this difficulty. */
  readonly enemyDifficulty: Difficulty;
  /** Enemy gather/build/train speed multiplier (the sim's handicap). */
  readonly handicap: number;
}

export const CAMPAIGN_DIFFICULTIES: Record<CampaignDifficulty, CampaignDifficultyInfo> = {
  easy: {
    label: "Easy",
    description: "A gentler enemy: slower to gather, build and train.",
    enemyDifficulty: "easy",
    handicap: 0.75,
  },
  moderate: {
    label: "Moderate",
    description: "The campaign as written: a fair fight on even terms.",
    enemyDifficulty: "moderate",
    handicap: 1,
  },
  hard: {
    label: "Hard",
    description: "A seasoned enemy commander, gathering and training 25% faster.",
    enemyDifficulty: "hard",
    handicap: 1.25,
  },
  titan: {
    label: "Titan",
    description: "For heroes already told this legend once: a ruthless enemy, 60% faster.",
    enemyDifficulty: "titan",
    handicap: 1.6,
  },
  ludicrous: {
    label: "Ludicrous",
    description: "Beyond Titan: a relentless enemy at 220% speed and fewer starting stores for you.",
    enemyDifficulty: "titan",
    handicap: 2.2,
  },
};

function isCampaignDifficulty(value: string | null): value is CampaignDifficulty {
  return value === "easy" || value === "moderate" || value === "hard" || value === "titan" || value === "ludicrous";
}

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
  private unlockedByCampaign = new Map<string, number>();
  /** Highest unlocked mission index reached per difficulty, per campaign. */
  private completions = new Map<string, Partial<Record<CampaignDifficulty, number>>>();
  private activeCampaignId = "claw-gate";
  private difficulty: CampaignDifficulty = "moderate";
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
        const claw = campaignById("claw-gate");
        this.unlockedByCampaign.set("claw-gate", Math.max(0, Math.min(claw.missions.length - 1, value)));
      }
    } catch {
      // storage blocked: every campaign starts at its first mission
    }
    try {
      const raw = localStorage.getItem(CAMPAIGNS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        for (const def of CAMPAIGNS) {
          const value = Math.floor(Number(parsed[def.id]) || 0);
          const clamped = Math.max(0, Math.min(def.missions.length - 1, value));
          // The per-campaign shelf wins over the legacy key when it has more.
          this.unlockedByCampaign.set(def.id, Math.max(clamped, this.unlockedByCampaign.get(def.id) ?? 0));
        }
      }
    } catch {
      // storage blocked: defaults stand
    }
    try {
      const rawCompletions = localStorage.getItem(COMPLETIONS_KEY);
      if (rawCompletions) {
        const parsed = JSON.parse(rawCompletions) as Record<string, Partial<Record<CampaignDifficulty, unknown>>>;
        for (const def of CAMPAIGNS) {
          const entry = parsed[def.id];
          if (!entry) continue;
          const record: Partial<Record<CampaignDifficulty, number>> = {};
          for (const difficulty of ["easy", "moderate", "hard", "titan", "ludicrous"] as const) {
            const value = Math.floor(Number(entry[difficulty]) || 0);
            if (value > 0) record[difficulty] = Math.min(def.missions.length - 1, value);
          }
          if (Object.keys(record).length > 0) this.completions.set(def.id, record);
        }
      }
    } catch {
      // storage blocked: no completion records
    }
    try {
      const savedDifficulty = localStorage.getItem(DIFFICULTY_KEY);
      if (isCampaignDifficulty(savedDifficulty)) this.difficulty = savedDifficulty;
    } catch {
      // storage blocked: moderate stays
    }
  }

  /** Persists every campaign's progress (and the legacy Claw Gate key). */
  private persistProgress(): void {
    try {
      const record: Record<string, number> = {};
      for (const def of CAMPAIGNS) record[def.id] = this.unlockedByCampaign.get(def.id) ?? 0;
      localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(record));
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ unlocked: record["claw-gate"] ?? 0 }));
      const completionRecord: Record<string, Partial<Record<CampaignDifficulty, number>>> = {};
      for (const [id, entry] of this.completions) completionRecord[id] = entry;
      localStorage.setItem(COMPLETIONS_KEY, JSON.stringify(completionRecord));
    } catch {
      // storage full or blocked: progress stays in memory
    }
  }

  /** The campaign currently on the shelf. */
  get activeCampaign(): CampaignDef {
    return campaignById(this.activeCampaignId);
  }

  get activeCampaignIdValue(): string {
    return this.activeCampaignId;
  }

  /** Switches the active campaign (from the campaign select screen). */
  setActiveCampaign(id: string): void {
    this.activeCampaignId = campaignById(id).id;
    this.current = null;
    this.callbacks = null;
  }

  /** Unlocked index for one campaign. */
  unlockedFor(id: string): number {
    return this.unlockedByCampaign.get(campaignById(id).id) ?? 0;
  }

  /** Records progress reached under the current difficulty (for completion badges). */
  private recordDifficultyProgress(unlockedIndex: number): void {
    const record = this.completions.get(this.activeCampaignId) ?? {};
    record[this.difficulty] = Math.max(record[this.difficulty] ?? 0, unlockedIndex);
    this.completions.set(this.activeCampaignId, record);
  }

  /** Difficulties on which this campaign has been played to its final mission. */
  completedDifficulties(id: string): CampaignDifficulty[] {
    const def = campaignById(id);
    const record = this.completions.get(def.id) ?? {};
    return (Object.entries(record) as [CampaignDifficulty, number][])
      .filter(([, highest]) => highest >= def.missions.length - 1)
      .map(([difficulty]) => difficulty);
  }

  /** The difficulty chosen on the campaign screen. */
  get campaignDifficulty(): CampaignDifficulty {
    return this.difficulty;
  }

  /** Changes the campaign difficulty for the next mission (persisted). */
  setDifficulty(difficulty: CampaignDifficulty): void {
    this.difficulty = difficulty;
    try {
      localStorage.setItem(DIFFICULTY_KEY, difficulty);
    } catch {
      // storage full or blocked: the choice stays in memory
    }
  }

  /** How many missions are unlocked in the active campaign. */
  get progress(): number {
    return this.unlockedFor(this.activeCampaignId);
  }

  get currentMission(): Mission | null {
    return this.current;
  }

  get missions(): readonly Mission[] {
    return this.activeCampaign.missions;
  }

  isUnlocked(index: number): boolean {
    return index <= this.progress;
  }

  /**
   * Builds the match for a mission and applies its script. The briefing is
   * played later with beginMission, once the world is on screen.
   */
  prepareMission(index: number): BuiltMatch {
    const mission = this.missions[index]!;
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
      seed: 1000 + index * 977 + CAMPAIGNS.findIndex((c) => c.id === this.activeCampaignId) * 10007, // fixed per mission
      allowCheats: true, // campaign: cheats always on, mid-mission included
      revealMap: mission.revealMap ?? false,
      objectives: [...mission.objectives],
      victories:
        mission.type === "roleplay" ? [] : mission.type === "wonder" ? ["wonder", "conquest"] : ["conquest"],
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
    // Enemy players: AI level and speed come from the campaign difficulty
    // chosen on the campaign screen.
    const difficultyInfo = CAMPAIGN_DIFFICULTIES[this.difficulty];
    const enemyCount = mission.enemyCount ?? 1;
    for (let i = 0; i < enemyCount; i++) {
      setup.players.push({
        slot: i + 1,
        name: `Enemy ${i + 1}`,
        culture: mission.enemyCulture ?? (mission.culture === "greek" ? "norse" : "greek"),
        majorGod: mission.enemyGod ?? "zeus",
        color: (i + 1) % 8,
        team: 1,
        isComputer: true,
        difficulty: difficultyInfo.enemyDifficulty,
        handicap: difficultyInfo.handicap,
      });
    }

    const match = buildMatch(setup);
    const world = match.world;
    if (mission.triggers && mission.triggers.length > 0) {
      world.triggers = JSON.parse(JSON.stringify(mission.triggers)) as TriggerDef[];
    }

    // Mission script: starting age, granted resources, heroes, bosses.
    if (mission.startAge) world.player(0).age = mission.startAge;
    // Per-difficulty starting stores: kinder stockpiles on Easy, leaner on Titan+.
    const startScale: Record<CampaignDifficulty, number> = {
      easy: 1.5,
      moderate: 1,
      hard: 0.85,
      titan: 0.7,
      ludicrous: 0.55,
    };
    const scale = startScale[this.difficulty];
    if (scale !== 1) {
      const player = world.player(0);
      player.resources.food = Math.round(player.resources.food * scale);
      player.resources.wood = Math.round(player.resources.wood * scale);
      player.resources.gold = Math.round(player.resources.gold * scale);
    }
    if (mission.startResources) {
      const player = world.player(0);
      if (mission.startResources.food) player.add("food", mission.startResources.food);
      if (mission.startResources.wood) player.add("wood", mission.startResources.wood);
      if (mission.startResources.gold) player.add("gold", mission.startResources.gold);
      if (mission.startResources.favor) player.add("favor", mission.startResources.favor);
    }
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
    if (mission.startUnits) {
      for (const entry of mission.startUnits) {
        const owner = entry.owner ?? 0;
        const spot = match.startSpots[owner] ?? match.startSpots[0]!;
        for (let k = 0; k < entry.count; k++) {
          this.spawnSuited(world, entry.defId, owner, spot.x + 2 + k * 2, spot.z + 2 + k);
        }
      }
    }
    if (mission.placements) {
      const propDefaults: Record<string, { resource: "food" | "wood" | "gold" | null; amount: number }> = {
        tree: { resource: "wood", amount: 200 },
        pine: { resource: "wood", amount: 200 },
        rock: { resource: null, amount: 0 },
        gold: { resource: "gold", amount: 500 },
        berries: { resource: "food", amount: 150 },
        relic: { resource: null, amount: 1 },
        fish: { resource: "food", amount: 120 },
      };
      for (const placement of mission.placements) {
        const spot = match.startSpots[placement.owner] ?? match.startSpots[0]!;
        const x = spot.x + placement.dx;
        const z = spot.z + placement.dz;
        if (placement.kind === "building") {
          const building = world.placeBuilding(placement.defId, placement.owner, x, z);
          building.state = "complete";
          building.progress = 1;
        } else {
          const defaults = propDefaults[placement.defId] ?? { resource: null, amount: 0 };
          world.props.push({
            kind: placement.defId as never,
            x,
            z,
            rotation: 0,
            scale: 1,
            resource: defaults.resource,
            amount: defaults.amount,
          });
          world.grid.blockCircle(x, z, 1.6);
        }
      }
    }
    if (mission.heroOnly) {
      // Role-playing sections: the party walks alone, no town economy behind it.
      for (const unit of world.units) {
        if (unit.owner === 0 && unit.def.role !== "hero") unit.alive = false;
      }
      for (const building of world.buildings) {
        if (building.owner === 0) building.alive = false;
      }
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
    if ((mission.type === "escort" || mission.type === "roleplay") && mission.escortUnit) {
      const hero = world.units.find((u) => u.owner === 0 && u.def.id === mission.escortUnit && u.alive);
      if (!hero) return "lost";
    }
    // Role-playing sections end when their objective is destroyed (a named
    // boss by default, otherwise the whole enemy party) — no economy, no timer.
    if (mission.type === "roleplay") {
      const objectiveAlive = mission.objectiveUnit
        ? world.units.some((u) => u.alive && u.owner !== 0 && u.def.id === mission.objectiveUnit && u.garrisonedIn === null)
        : world.units.some(
            (u) => u.alive && u.owner !== 0 && u.garrisonedIn === null && u.def.role !== "animal",
          );
      if (!objectiveAlive) return "won";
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
    const list = this.missions;
    const index = list.indexOf(mission);
    const hasNext = index + 1 < list.length;
    const nextUnlocked = Math.max(this.progress, Math.min(list.length - 1, index + 1));
    this.unlockedByCampaign.set(this.activeCampaignId, nextUnlocked);
    this.recordDifficultyProgress(nextUnlocked);
    this.persistProgress();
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
    const list = this.missions;
    const index = list.indexOf(this.current);
    const next = Math.min(list.length - 1, index + 1);
    this.unlockedByCampaign.set(this.activeCampaignId, Math.max(this.progress, next));
    this.recordDifficultyProgress(Math.max(this.progress, next));
    this.persistProgress();
    return next;
  }
}

/** The map a mission uses, for the briefing screen. */
export function missionMapName(mission: Mission): string {
  return mapDef(mission.mapId).name;
}
