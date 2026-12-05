/**
 * The computer opponent. It runs the same rules as a human player: gathers,
 * builds, trains, advances ages, picks gods, uses god powers, and attacks in
 * growing waves. It thinks once per second and acts through the same World
 * methods a player uses. Pure simulation, no rendering; tested without a browser.
 */
import { culture } from "../data/cultures";
import { buildingDef } from "../data/buildings";
import { minorGodChoices } from "../data/gods";
import { godPower } from "../data/powers";
import { unitDef } from "../data/units";
import { AGE_COSTS, AGES, type GatherTarget, type Unit, type World } from "../sim/world";
import type { Player, Resources } from "../sim/player";

export type Difficulty = "easy" | "moderate" | "hard" | "titan";

/** Resource and build bonuses per difficulty. */
const DIFFICULTY_SETTINGS: Record<Difficulty, { resourceBonus: number; attackInterval: number; waveSize: number }> = {
  easy: { resourceBonus: 0.6, attackInterval: 150, waveSize: 2 },
  moderate: { resourceBonus: 0.85, attackInterval: 110, waveSize: 4 },
  hard: { resourceBonus: 1.0, attackInterval: 80, waveSize: 6 },
  titan: { resourceBonus: 1.5, attackInterval: 60, waveSize: 9 },
};

export class ComputerPlayer {
  readonly playerId: number;
  readonly difficulty: Difficulty;
  private thinkCooldown = 0;
  private attackTimer = 60;
  private wave = 0;
  private readonly built = new Set<string>();
  private powerCooldown = 20;

  constructor(playerId: number, difficulty: Difficulty = "hard") {
    this.playerId = playerId;
    this.difficulty = difficulty;
  }

  /** Called once per simulation tick; thinks about once per second. */
  tick(world: World, tickSeconds: number): void {
    this.thinkCooldown -= tickSeconds;
    this.attackTimer -= tickSeconds;
    this.powerCooldown -= tickSeconds;
    if (this.thinkCooldown > 0) return;
    this.thinkCooldown = 1;
    this.think(world);
    if (this.powerCooldown <= 0) {
      this.powerCooldown = 25;
      this.useGodPower(world);
    }
    if (this.attackTimer <= 0) {
      this.attackTimer = DIFFICULTY_SETTINGS[this.difficulty].attackInterval;
      this.attackWave(world);
    }
  }

  private think(world: World): void {
    const player = world.player(this.playerId);
    const settings = DIFFICULTY_SETTINGS[this.difficulty];
    const cult = culture(player.culture);

    // Titan difficulty gets a resource trickle.
    if (settings.resourceBonus > 1) {
      player.add("food", 0.8 * settings.resourceBonus);
      player.add("wood", 0.8 * settings.resourceBonus);
      player.add("gold", 0.4 * settings.resourceBonus);
    }

    const workers = world.units.filter((u) => u.owner === this.playerId && u.alive && u.def.role === "worker");
    const army = world.units.filter(
      (u) => u.owner === this.playerId && u.alive && u.def.attack && u.def.role !== "worker" && u.def.role !== "animal" && u.def.role !== "ship",
    );

    // Idle workers gather from the nearest resource.
    for (const worker of workers) {
      if (worker.state === "idle" || worker.state === "move") {
        const resource = this.nearestResource(world, worker);
        if (resource) world.gatherOrder([worker], resource);
      }
    }

    // Keep the population growing.
    const tc = world.townCenterOf(this.playerId);
    if (tc && world.popUsed(this.playerId) < world.popCap(this.playerId) - 2) {
      world.train(tc, cult.workers[0]!);
    }

    // Build what the culture's menu lists, in order, when affordable.
    for (const defId of cult.buildMenu) {
      if (this.built.has(defId)) continue;
      if (this.countBuildings(world, defId) > 0) {
        this.built.add(defId);
        continue;
      }
      // Skip expensive military buildings in the archaic age.
      const def = worldBuildCost(defId);
      if (player.age === "archaic" && (def.gold ?? 0) > 0 && !defId.includes("house") && !defId.includes("granary") && !defId.includes("storehouse") && !defId.includes("farm")) continue;
      if (this.build(world, player, defId, workers)) this.built.add(defId);
    }

    // Train soldiers from any finished military production building.
    for (const building of world.buildings) {
      if (building.owner !== this.playerId || !building.complete || !building.def.trains) continue;
      if (!building.def.roles.includes("military") || building.def.id.includes("wall") || building.def.id.includes("tower")) continue;
      const military = building.def.trains.filter((id) => {
        try {
          return unitRoleOf(id) !== "worker";
        } catch {
          return false;
        }
      });
      if (military.length === 0) continue;
      const want = army.length < 3 + this.wave ? military[0]! : military[Math.min(1, military.length - 1)]!;
      if (world.popUsed(this.playerId) < world.popCap(this.playerId)) world.train(building, want);
    }

    // Advance age when rich enough.
    if (player.age !== "mythic" && !player.ageAdvanceTarget) {
      const next = AGES[AGES.indexOf(player.age) + 1];
      if (next) {
        const cost = AGE_COSTS[next] ?? {};
        const foodNeed = (cost.food ?? 0) * 1.2;
        const goldNeed = (cost.gold ?? 0) * 1.2;
        if (player.resources.food > foodNeed && player.resources.gold > goldNeed && army.length >= 2) {
          if (world.startAgeAdvance(this.playerId)) {
            // The AI picks the first offered minor god immediately.
            const god = this.firstMinorGod(world, player);
            if (god) world.chooseMinorGod(this.playerId, god);
          }
        }
      }
    }
  }

  /** Uses a god power sensibly: Bolt on the strongest enemy, a heal when hurt, resources when poor. */
  private useGodPower(world: World): void {
    const player = world.player(this.playerId);
    const available = player.powers.filter((p) => !player.usedPowers.includes(p));
    if (available.length === 0) return;
    const enemies = world.units.filter((u) => u.alive && u.owner !== this.playerId && u.def.role !== "animal" && u.def.attack);
    const ownArmy = world.units.filter((u) => u.alive && u.owner === this.playerId && u.def.attack && u.def.role !== "worker");
    // Bolt the strongest enemy near our army.
    if (available.includes("bolt") && enemies.length > 0) {
      const target = enemies.reduce((a, b) => (a.def.hitPoints > b.def.hitPoints ? a : b));
      world.castPower(this.playerId, "bolt", target.x, target.z, target.id);
      return;
    }
    if (available.includes("restoration") && ownArmy.some((u) => u.hp < u.def.hitPoints * 0.5)) {
      const hurt = ownArmy.find((u) => u.hp < u.def.hitPoints * 0.5)!;
      world.castPower(this.playerId, "restoration", hurt.x, hurt.z);
      return;
    }
    if (available.includes("plenty") && player.resources.food < 200) {
      world.castPower(this.playerId, "plenty");
      return;
    }
    if (available.includes("lightning-storm") && enemies.length >= 3) {
      const tc = world.townCenterOf(0);
      if (tc) world.castPower(this.playerId, "lightning-storm", tc.x, tc.z);
      return;
    }
    // Otherwise fire the first available area power at the player's town.
    const area = available.find((p) => {
      try {
        const def = powerTarget(p);
        return def === "ground";
      } catch {
        return false;
      }
    });
    if (area) {
      const tc = world.townCenterOf(0);
      if (tc) world.castPower(this.playerId, area, tc.x, tc.z);
    }
  }

  /** Sends the army at the human player's Town Center, in growing waves. */
  private attackWave(world: World): void {
    this.wave++;
    const settings = DIFFICULTY_SETTINGS[this.difficulty];
    const army = world.units.filter(
      (u) => u.owner === this.playerId && u.alive && u.def.attack && u.def.role !== "worker" && u.def.role !== "animal" && u.def.role !== "ship",
    );
    const count = Math.min(army.length, settings.waveSize + this.wave);
    const attackers = army.slice(0, count);
    if (attackers.length === 0) return;

    const target = world.townCenterOf(0);
    if (target) {
      world.attackOrder(attackers, target);
      return;
    }
    // No Town Center left: hunt the player's units.
    const prey = world.units.find((u) => u.owner === 0 && u.alive && u.def.role !== "animal");
    if (prey) world.attackOrder(attackers, prey);
  }

  /** Defends the AI's town when the player comes close. */
  defend(world: World): void {
    const tc = world.townCenterOf(this.playerId);
    if (!tc) return;
    const invader = world.units.find(
      (u) => u.owner === 0 && u.alive && u.def.attack && Math.hypot(u.x - tc.x, u.z - tc.z) < 20,
    );
    if (!invader) return;
    const army = world.units.filter(
      (u) => u.owner === this.playerId && u.alive && u.def.attack && u.def.role !== "worker" && u.def.role !== "animal" && u.def.role !== "ship",
    );
    if (army.length > 0) world.attackOrder(army, invader);
  }

  private countBuildings(world: World, defId: string): number {
    return world.buildings.filter((b) => b.owner === this.playerId && b.def.id === defId && b.alive).length;
  }

  /** Places a building near the AI's town and orders workers to construct it. */
  private build(world: World, player: Player, defId: string, workers: readonly Unit[]): boolean {
    const tc = world.townCenterOf(this.playerId);
    if (!tc || workers.length === 0) return false;
    const cost = worldBuildCost(defId);
    if (!player.canAfford(cost)) return false;
    // Find a free spot near the town.
    for (let radius = 6; radius < 26; radius += 2) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 6) {
        const x = tc.x + Math.cos(angle) * radius;
        const z = tc.z + Math.sin(angle) * radius;
        if (!world.canPlace(defId, x, z).ok) continue;
        player.spend(cost);
        const building = world.placeBuilding(defId, this.playerId, x, z);
        world.buildOrder([...workers].slice(0, 2), building);
        return true;
      }
    }
    return false;
  }

  private nearestResource(world: World, worker: Unit): GatherTarget | null {
    let best: GatherTarget | null = null;
    let bestDistance = Infinity;
    // Prefer food early, then wood.
    const wantFood = world.player(this.playerId).resources.food < 150;
    for (const prop of world.props) {
      if (!prop.resource || prop.amount <= 0 || prop.kind === "fish") continue;
      if (wantFood && prop.resource !== "food") continue;
      if (!wantFood && prop.resource === "gold") continue;
      const distance = Math.hypot(prop.x - worker.x, prop.z - worker.z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { kind: "prop", prop };
      }
    }
    if (best) return best;
    // Fall back to any resource.
    for (const prop of world.props) {
      if (!prop.resource || prop.amount <= 0 || prop.kind === "fish") continue;
      const distance = Math.hypot(prop.x - worker.x, prop.z - worker.z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { kind: "prop", prop };
      }
    }
    return best;
  }

  private firstMinorGod(_world: World, player: Player): string | null {
    const choices = minorGodChoices(player.majorGod, player.age, player.minorGods);
    return choices[0]?.id ?? null;
  }
}

/** Building costs the AI builds with (from the data file, looked up lazily). */
function worldBuildCost(defId: string): Partial<Resources> {
  try {
    return buildingCostOf(defId);
  } catch {
    return {};
  }
}

function buildingCostOf(defId: string): Partial<Resources> {
  return buildingDef(defId).cost;
}

function unitRoleOf(id: string): string {
  return unitDef(id).role;
}

function powerTarget(id: string): string {
  return godPower(id).target;
}
