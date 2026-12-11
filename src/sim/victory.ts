/**
 * Victory conditions and the score screen's numbers. Pure simulation logic:
 * the tracker is stepped once per tick with the world and reports events.
 */
import type { GameSetup, VictoryCondition } from "../data/setup";
import type { Prop } from "./terrain";
import type { Settlement, World } from "./world";

export interface VictoryEvent {
  type: "win" | "wonder-started" | "wonder-done" | "enemy-defeated";
  /** The winning player id for "win", the beaten player's id for "enemy-defeated". */
  player?: number;
  message: string;
}

export interface VictorySaveState {
  timeRemaining: number;
  settlementHold: [number, number][];
  suddenTimers?: [number, number][];
  suddenSeen?: number[];
  captureHold?: [number, number][];
  hillHold?: [number, number][];
  kingSeen?: number[];
  kingDefeated?: number[];
}

/** Seconds a player must hold the settlement share for the Settlement victory. */
const SETTLEMENT_HOLD_SECONDS = 60;
/** Share of all settlement spots needed for the Settlement victory. */
const SETTLEMENT_SHARE = 0.6;
/** Seconds without a Town Center before Sudden Death removes a player. */
export const SUDDEN_DEATH_SECONDS = 120;
/** Seconds the captured relic must be held at a Town Center. */
export const CAPTURE_RELIC_SECONDS = 10;
/** Seconds the centre settlement must be held for King of the Hill. */
export const KING_OF_THE_HILL_SECONDS = 60;

export class VictoryTracker {
  private readonly setup: GameSetup;
  private timeRemaining: number;
  /** Seconds each player has currently held the required settlement share. */
  private readonly settlementHold = new Map<number, number>();
  /** Wonder buildings whose countdown announcement already went out. */
  private readonly wonderAnnounced = new Set<number>();
  /** Enemy players already reported as beaten. */
  private readonly defeated = new Set<number>();
  /** Sudden Death: seconds each player has spent without a Town Center. */
  private readonly suddenTimers = new Map<number, number>();
  private readonly suddenSeen = new Set<number>();
  private readonly suddenDefeated = new Set<number>();
  /** Capture the Relic: the designated shrine and each player's hold time. */
  private captureProp: Prop | null = null;
  private capturePropFound = false;
  private readonly captureHold = new Map<number, number>();
  /** King of the Hill: the centre settlement and its hold times. */
  private hillSpot: Settlement | null = null;
  private readonly hillHold = new Map<number, number>();
  /** Regicide: kings seen alive, and players whose king has fallen. */
  private readonly kingSeen = new Set<number>();
  private readonly kingDefeated = new Set<number>();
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
      suddenTimers: [...this.suddenTimers.entries()],
      suddenSeen: [...this.suddenSeen],
      captureHold: [...this.captureHold.entries()],
      hillHold: [...this.hillHold.entries()],
      kingSeen: [...this.kingSeen],
      kingDefeated: [...this.kingDefeated],
    };
  }

  restore(state: VictorySaveState): void {
    this.timeRemaining = state.timeRemaining;
    this.settlementHold.clear();
    for (const [player, seconds] of state.settlementHold) this.settlementHold.set(player, seconds);
    this.suddenTimers.clear();
    for (const [player, seconds] of state.suddenTimers ?? []) this.suddenTimers.set(player, seconds);
    this.suddenSeen.clear();
    for (const player of state.suddenSeen ?? []) this.suddenSeen.add(player);
    this.captureHold.clear();
    for (const [player, seconds] of state.captureHold ?? []) this.captureHold.set(player, seconds);
    this.hillHold.clear();
    for (const [player, seconds] of state.hillHold ?? []) this.hillHold.set(player, seconds);
    this.kingSeen.clear();
    for (const player of state.kingSeen ?? []) this.kingSeen.add(player);
    this.kingDefeated.clear();
    for (const player of state.kingDefeated ?? []) this.kingDefeated.add(player);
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

    if (conditions.includes("relic")) {
      if (!this.capturePropFound) {
        this.capturePropFound = true;
        const centreX = (world.terrain.minX + world.terrain.maxX) / 2;
        const centreZ = (world.terrain.minZ + world.terrain.maxZ) / 2;
        let bestDistance = Infinity;
        for (const prop of world.props) {
          if (prop.kind !== "relic") continue;
          const distance = Math.hypot(prop.x - centreX, prop.z - centreZ);
          if (distance < bestDistance) {
            bestDistance = distance;
            this.captureProp = prop;
          }
        }
      }
      let holdingPlayer = -1;
      if (this.captureProp) {
        const carrier = world.units.find(
          (u) => u.alive && u.hasRelic && u.owner >= 0 && (u.relicProp === this.captureProp || u.relicProp === null),
        );
        if (carrier) {
          let bestTc: (typeof world.buildings)[number] | null = null;
          let bestDistance = Infinity;
          for (const building of world.buildings) {
            if (!building.alive || !building.complete || building.owner !== carrier.owner) continue;
            if (!building.def.roles.includes("settlement")) continue;
            const distance = Math.hypot(building.x - carrier.x, building.z - carrier.z);
            if (distance < bestDistance) {
              bestDistance = distance;
              bestTc = building;
            }
          }
          if (bestTc && bestDistance <= bestTc.def.radius + 3) {
            holdingPlayer = carrier.owner;
            const held = (this.captureHold.get(carrier.owner) ?? 0) + dt;
            this.captureHold.set(carrier.owner, held);
            if (held >= CAPTURE_RELIC_SECONDS) {
              events.push({
                type: "win",
                player: carrier.owner,
                message: `${world.player(carrier.owner).name} captured the Relic and held it at their Town Center. Capture the Relic!`,
              });
            }
          }
        }
      }
      for (const player of world.players) {
        if (player.id !== holdingPlayer) this.captureHold.set(player.id, 0);
      }
    }

    if (conditions.includes("suddenDeath")) {
      for (const player of world.players) {
        const hasTownCenter = world.buildings.some(
          (b) => b.alive && b.owner === player.id && b.def.roles.includes("settlement"),
        );
        if (hasTownCenter) {
          this.suddenSeen.add(player.id);
          this.suddenTimers.set(player.id, 0);
          continue;
        }
        if (!this.suddenSeen.has(player.id) || this.suddenDefeated.has(player.id)) continue;
        const timer = (this.suddenTimers.get(player.id) ?? 0) + dt;
        this.suddenTimers.set(player.id, timer);
        if (timer >= SUDDEN_DEATH_SECONDS) {
          this.suddenDefeated.add(player.id);
          events.push({
            type: "enemy-defeated",
            player: player.id,
            message: `${player.name} lost their Town Center and could not rebuild it in time. Sudden Death!`,
          });
        }
      }
      const others = world.players.filter((p) => p.id !== 0);
      if (this.suddenDefeated.has(0)) {
        const survivor = others.find((p) => !this.suddenDefeated.has(p.id));
        if (survivor) {
          events.push({ type: "win", player: survivor.id, message: "Your Town Center fell and was not rebuilt in time. Sudden Death!" });
        }
      } else if (others.length > 0 && others.every((p) => this.suddenDefeated.has(p.id))) {
        events.push({ type: "win", player: 0, message: "Every enemy lost their Town Center. Sudden Death!" });
      }
    }

    if (conditions.includes("kingOfTheHill")) {
      if (!this.hillSpot && world.settlements.length > 0) {
        const centreX = (world.terrain.minX + world.terrain.maxX) / 2;
        const centreZ = (world.terrain.minZ + world.terrain.maxZ) / 2;
        let bestDistance = Infinity;
        for (const spot of world.settlements) {
          const distance = Math.hypot(spot.x - centreX, spot.z - centreZ);
          if (distance < bestDistance) {
            bestDistance = distance;
            this.hillSpot = spot;
          }
        }
      }
      let holdingPlayer = -1;
      if (this.hillSpot && this.hillSpot.usedBy >= 0) {
        holdingPlayer = this.hillSpot.usedBy;
        const held = (this.hillHold.get(holdingPlayer) ?? 0) + dt;
        this.hillHold.set(holdingPlayer, held);
        if (held >= KING_OF_THE_HILL_SECONDS) {
          events.push({
            type: "win",
            player: holdingPlayer,
            message: `${world.player(holdingPlayer).name} held the centre settlement. King of the Hill!`,
          });
        }
      }
      for (const player of world.players) {
        if (player.id !== holdingPlayer) this.hillHold.set(player.id, 0);
      }
    }

    if (this.setup.mode === "regicide") {
      for (const player of world.players) {
        const king = world.units.find((u) => u.owner === player.id && u.def.id === "king" && u.alive);
        if (king) {
          this.kingSeen.add(player.id);
          continue;
        }
        if (!this.kingSeen.has(player.id) || this.kingDefeated.has(player.id)) continue;
        this.kingDefeated.add(player.id);
        events.push({
          type: "enemy-defeated",
          player: player.id,
          message: `${player.name}'s King has fallen. Regicide!`,
        });
      }
      const others = world.players.filter((p) => p.id !== 0);
      if (this.kingDefeated.has(0)) {
        const survivor = others.find((p) => !this.kingDefeated.has(p.id));
        if (survivor) {
          events.push({ type: "win", player: survivor.id, message: "Your King has fallen. Regicide!" });
        }
      } else if (others.length > 0 && others.every((p) => this.kingDefeated.has(p.id))) {
        events.push({ type: "win", player: 0, message: "Every enemy King has fallen. Regicide!" });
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
    relic: "Capture the Relic: carry the central relic to your Town Center and hold it there for 10 seconds.",
    suddenDeath: "Sudden Death: if your Town Center falls, rebuild within 2 minutes or you are out.",
    kingOfTheHill: "King of the Hill: hold a Town Center on the centre settlement for 60 seconds.",
  };
  for (const v of setup.victories) lines.push(names[v]);
  if (setup.mode === "nomad") lines.push("Nomad: you start without a Town Center. Claim a settlement spot and build one.");
  if (setup.mode === "deathmatch") lines.push("Deathmatch: you start in the Mythic Age with a great army.");
  if (setup.mode === "lightning") lines.push("Lightning: everything trains and builds faster and costs less.");
  if (setup.mode === "treaty") lines.push("Treaty: no attacks for the first five minutes.");
  if (setup.mode === "regicide") lines.push("Regicide: protect your King — if he falls, you lose.");
  return lines;
}
