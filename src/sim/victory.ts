/**
 * Victory conditions and the score screen's numbers. Pure simulation logic:
 * the tracker is stepped once per tick with the world and reports events.
 */
import type { GameSetup, VictoryCondition } from "../data/setup";
import type { World } from "./world";

export interface VictoryEvent {
  type: "win" | "wonder-started" | "wonder-done" | "enemy-defeated";
  /** The winning player id for "win", the beaten player's id for "enemy-defeated". */
  player?: number;
  message: string;
}

export interface VictorySaveState {
  timeRemaining: number;
  settlementHold: [number, number][];
}

/** Seconds a player must hold the settlement share for the Settlement victory. */
const SETTLEMENT_HOLD_SECONDS = 60;
/** Share of all settlement spots needed for the Settlement victory. */
const SETTLEMENT_SHARE = 0.6;

export class VictoryTracker {
  private readonly setup: GameSetup;
  private timeRemaining: number;
  /** Seconds each player has currently held the required settlement share. */
  private readonly settlementHold = new Map<number, number>();
  /** Wonder buildings whose countdown announcement already went out. */
  private readonly wonderAnnounced = new Set<number>();
  /** Enemy players already reported as beaten. */
  private readonly defeated = new Set<number>();
  private done = false;

  constructor(setup: GameSetup) {
    this.setup = setup;
    this.timeRemaining = setup.timeLimitMinutes * 60;
  }

  get timeLeft(): number {
    return this.timeRemaining;
  }

  get finished(): boolean {
    return this.done;
  }

  serialize(): VictorySaveState {
    return {
      timeRemaining: this.timeRemaining,
      settlementHold: [...this.settlementHold.entries()],
    };
  }

  restore(state: VictorySaveState): void {
    this.timeRemaining = state.timeRemaining;
    this.settlementHold.clear();
    for (const [player, seconds] of state.settlementHold) this.settlementHold.set(player, seconds);
  }

  /** Steps the conditions. Returns events (a win at most once). */
  tick(world: World, dt: number): VictoryEvent[] {
    if (this.done) return [];
    const events: VictoryEvent[] = [];
    const conditions = this.setup.victories;

    if (conditions.includes("conquest")) {
      const enemies = world.players.filter((p) => p.id !== 0);
      const buildingsLeft = (id: number): number => world.buildings.filter((b) => b.owner === id && b.alive).length;
      const unitsLeft = (id: number): number =>
        world.units.filter((u) => u.owner === id && u.alive && u.def.role !== "animal").length;
      // Each beaten enemy is called out as it falls, so a match with three
      // opponents never looks stuck after the one in front of you is razed.
      for (const enemy of enemies) {
        if (buildingsLeft(enemy.id) > 0 || unitsLeft(enemy.id) > 0) continue;
        if (this.defeated.has(enemy.id)) continue;
        this.defeated.add(enemy.id);
        events.push({ type: "enemy-defeated", player: enemy.id, message: `${enemy.name} has been defeated.` });
      }
      // Conquest: the human wins when no enemy has a building left. An enemy
      // wins when the human has nothing standing but animals.
      const humanOut = buildingsLeft(0) === 0 && unitsLeft(0) === 0;
      const allEnemiesOut = enemies.every((p) => buildingsLeft(p.id) === 0);
      if (enemies.length > 0 && allEnemiesOut) {
        events.push({ type: "win", player: 0, message: "Every enemy has been destroyed. Conquest!" });
      } else if (humanOut && enemies.some((p) => buildingsLeft(p.id) > 0)) {
        events.push({ type: "win", player: enemies.find((p) => buildingsLeft(p.id) > 0)!.id, message: "Your last building has fallen." });
      }
    }

    if (conditions.includes("wonder")) {
      for (const building of world.buildings) {
        if (!building.def.wonder || !building.alive) continue;
        if (building.complete && building.wonderRemaining !== null && building.wonderRemaining > 0 && !this.wonderAnnounced.has(building.id)) {
          this.wonderAnnounced.add(building.id);
          events.push({ type: "wonder-started", player: building.owner, message: `${world.player(building.owner).name}'s Wonder is standing. ${Math.ceil(building.wonderRemaining)} seconds to go.` });
        }
        if (building.wonderRemaining === 0) {
          events.push({ type: "win", player: building.owner, message: `${world.player(building.owner).name} kept the Wonder standing. Wonder victory!` });
        }
      }
    }

    if (conditions.includes("settlement")) {
      const total = world.settlements.length;
      if (total > 0) {
        for (const player of world.players) {
          const held = world.settlements.filter((s) => s.usedBy === player.id).length;
          if (held / total >= SETTLEMENT_SHARE) {
            const held2 = (this.settlementHold.get(player.id) ?? 0) + dt;
            this.settlementHold.set(player.id, held2);
            if (held2 >= SETTLEMENT_HOLD_SECONDS) {
              events.push({ type: "win", player: player.id, message: `${player.name} held ${Math.round(SETTLEMENT_SHARE * 100)}% of the settlements. Settlement victory!` });
            }
          } else {
            this.settlementHold.set(player.id, 0);
          }
        }
      }
    }

    if (conditions.includes("timelimit")) {
      this.timeRemaining -= dt;
      if (this.timeRemaining <= 0) {
        let best = world.players[0]!;
        let bestScore = -1;
        for (const player of world.players) {
          const score = scoreOf(world, player.id);
          if (score > bestScore) {
            bestScore = score;
            best = player;
          }
        }
        events.push({ type: "win", player: best.id, message: `Time is up. ${best.name} has the highest score (${Math.round(bestScore)}).` });
      }
    }

    for (const event of events) {
      if (event.type === "win") this.done = true;
    }
    return events;
  }
}

/**
 * One live line about how the conquest is going: how many enemy buildings and
 * soldiers still stand. Without it a match where the last enemy house is out of
 * sight looks like the game refuses to end.
 */
export function remainingEnemies(world: World): string {
  const parts: string[] = [];
  for (const player of world.players) {
    if (player.id === 0) continue;
    const buildings = world.buildings.filter((b) => b.owner === player.id && b.alive).length;
    const units = world.units.filter((u) => u.owner === player.id && u.alive && u.def.role !== "animal").length;
    if (buildings === 0 && units === 0) parts.push(`${player.name}: defeated`);
    else parts.push(`${player.name}: ${buildings} building${buildings === 1 ? "" : "s"}, ${units} unit${units === 1 ? "" : "s"}`);
  }
  return parts.length === 0 ? "" : `Enemies left — ${parts.join("; ")}.`;
}

/** The score used by the time-limit victory and the score screen. */
export function scoreOf(world: World, playerId: number): number {
  const player = world.player(playerId);
  let score = player.resources.food + player.resources.wood + player.resources.gold + player.resources.favor * 2;
  for (const unit of world.units) {
    if (unit.owner !== playerId || !unit.alive) continue;
    const cost = unit.def.cost ?? {};
    score += (cost.food ?? 0) + (cost.wood ?? 0) + (cost.gold ?? 0) + (cost.favor ?? 0) * 2;
    if (unit.def.role === "hero") score += 100;
    if (unit.def.role === "myth") score += 50;
  }
  for (const building of world.buildings) {
    if (building.owner !== playerId || !building.alive) continue;
    const cost = building.def.cost;
    score += (cost.food ?? 0) + (cost.wood ?? 0) + (cost.gold ?? 0) + (cost.favor ?? 0) * 2;
    if (building.def.wonder) score += 2000;
  }
  return score;
}

/** Short objective lines for the objectives panel. */
export function objectiveLines(setup: GameSetup): string[] {
  const lines: string[] = [];
  if (setup.objectives) lines.push(...setup.objectives);
  const names: Record<VictoryCondition, string> = {
    conquest: "Conquest: destroy every enemy building.",
    wonder: "Wonder: build a Wonder and keep it standing for the countdown.",
    settlement: "Settlement: hold 60% of all settlement spots for 60 seconds.",
    timelimit: `Time limit: highest score when the clock runs out (${setup.timeLimitMinutes} min).`,
  };
  for (const v of setup.victories) lines.push(names[v]);
  if (setup.mode === "nomad") lines.push("Nomad: you start without a Town Center. Claim a settlement spot and build one.");
  if (setup.mode === "deathmatch") lines.push("Deathmatch: you start in the Mythic Age with a great army.");
  if (setup.mode === "lightning") lines.push("Lightning: everything trains and builds faster and costs less.");
  return lines;
}
