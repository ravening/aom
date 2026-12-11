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
import { technologiesFor } from "../data/technologies";
import type { Building } from "../sim/buildings";
import type { Player, Resources } from "../sim/player";

export type Difficulty = "easy" | "moderate" | "hard" | "titan";

/** Resource and build bonuses per difficulty. */
const DIFFICULTY_SETTINGS: Record<Difficulty, { resourceBonus: number; attackInterval: number; waveSize: number }> = {
  easy: { resourceBonus: 0.6, attackInterval: 150, waveSize: 2 },
  moderate: { resourceBonus: 0.85, attackInterval: 110, waveSize: 4 },
  hard: { resourceBonus: 1.0, attackInterval: 80, waveSize: 6 },
  titan: { resourceBonus: 1.5, attackInterval: 60, waveSize: 9 },
};

/** Villagers the computer keeps working; the rest of its population goes to the army. */
const MAX_WORKERS = 14;

/** Soldiers the computer needs before it spends an offensive god power. */
const MIN_ARMY_FOR_POWER = 3;

/** How close a Bolt target has to stand to one of our soldiers to be worth it. */
const BOLT_RANGE = 20;

/** Powers that break buildings rather than troops, so they aim at the enemy town. */
const BUILDING_POWERS = new Set(["earthquake", "locust", "pestilence"]);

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

    // A new age owes the computer a god: pick one as soon as it arrives, so its
    // god power and myth units are in play like the human's. (If several ages
    // are owed at once — a mission starting in a late age — settle them all.)
    for (let owed = 0; owed < 3 && world.pendingGodChoice(this.playerId); owed++) {
      const god = this.firstMinorGod(world, player);
      if (!god) break;
      world.chooseMinorGod(this.playerId, god);
    }

    // Titan difficulty gets a resource trickle.
    if (settings.resourceBonus > 1) {
      player.add("food", 0.8 * settings.resourceBonus);
      player.add("wood", 0.8 * settings.resourceBonus);
      player.add("gold", 0.4 * settings.resourceBonus);
    }

    const workers = world.units.filter((u) => u.owner === this.playerId && u.alive && u.def.role === "worker" && !world.isCaravan(u));
    const army = this.armyOf(world);

    // Greek computer players pray: while favour runs low, a couple of spare
    // villagers worship at the Temple instead of gathering.
    if ((player.culture === "greek" || player.culture === "chinese" || player.culture === "japanese") && player.resources.favor < 60) {
      const temple = world.buildings.find(
        (b) => b.alive && b.complete && b.owner === this.playerId && b.def.id.endsWith("-temple"),
      );
      if (temple) {
        const worshipping = workers.filter((w) => w.state === "worship").length;
        const spare = workers.filter((w) => w.state === "gather");
        if (worshipping < 2 && spare.length > 6) {
          world.worshipOrder(spare.slice(0, 2 - worshipping), temple);
        }
      }
    }

    // Idle workers gather from the nearest resource.
    for (const worker of workers) {
      if (worker.state === "idle" || worker.state === "move") {
        const resource = this.nearestResource(world, worker, workers);
        if (resource) world.gatherOrder([worker], resource);
      }
    }

    // Keep the population growing, but stop at a working crew: villagers past
    // the crew fill the population cap and leave no room for soldiers.
    const tc = world.townCenterOf(this.playerId);
    // Count villagers already in the Town Center queue too: they are not
    // alive yet, and ignoring them let the crew overshoot its cap by the
    // whole queue length.
    const queuedWorkers = tc ? tc.trainQueue.filter((q) => q.unitId === cult.workers[0]).length : 0;
    if (tc && workers.length + queuedWorkers < MAX_WORKERS && world.popUsed(this.playerId) < world.popCap(this.playerId) - 2) {
      world.train(tc, cult.workers[0]!);
    }

    // Build what the culture's menu lists, in order, when affordable. One site
    // at a time: the same two workers cannot raise everything at once, and
    // re-tasking them every second left whole buildings standing at 0%.
    const siteOpen = world.buildings.some(
      (b) => b.owner === this.playerId && b.alive && !b.complete && !this.siteStalled(world, b),
    );
    if (!siteOpen) {
      for (const defId of cult.buildMenu) {
        if (this.built.has(defId)) continue;
        if (this.countBuildings(world, defId) > 0) {
          this.built.add(defId);
          continue;
        }
        // Skip expensive military buildings in the archaic age.
        const def = worldBuildCost(defId);
        // Non-Egyptian markets only exchange resources; the AI saves its wood for the army.
        if (defId.includes("market") && player.culture !== "egyptian") continue;
        if (player.age === "archaic" && (def.gold ?? 0) > 0 && !defId.includes("house") && !defId.includes("granary") && !defId.includes("storehouse") && !defId.includes("farm")) continue;
        if (this.build(world, player, defId, workers)) {
          this.built.add(defId);
          break; // one site at a time: the crew finishes it before the next goes up
        }
      }
    }

    // Egyptian trade: a second market makes a route worth walking, and a
    // caravan or two keep gold flowing between them.
    if (player.culture === "egyptian" && player.age !== "archaic") {
      const markets = world.buildings.filter(
        (b) => b.owner === this.playerId && b.alive && b.def.id === "egyptian-market",
      );
      const anySite = world.buildings.some((b) => b.owner === this.playerId && b.alive && !b.complete);
      if (markets.length === 1 && markets[0]!.complete && !anySite) {
        this.build(world, player, "egyptian-market", workers);
      }
      const readyMarkets = markets.filter((b) => b.complete);
      if (readyMarkets.length >= 2) {
        const caravans = world.units.filter((u) => u.owner === this.playerId && u.alive && world.isCaravan(u));
        const queued = readyMarkets.reduce(
          (total, b) => total + b.trainQueue.filter((q) => q.unitId === "egyptian-caravan").length,
          0,
        );
        if (caravans.length + queued < 2 && world.popUsed(this.playerId) < world.popCap(this.playerId)) {
          world.train(readyMarkets[0]!, "egyptian-caravan");
        }
        for (const caravan of caravans) {
          if (caravan.state === "idle") world.tradeOrder([caravan]);
        }
      }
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

    // Research whatever its buildings offer and it can afford, cheapest first:
    // an army that never researches falls behind one that does.
    if (player.resources.food > 150 || player.resources.wood > 150) {
      const options = world.buildings
        .filter((b) => b.owner === this.playerId && b.complete && b.alive && b.researchQueue.length === 0)
        .flatMap((building) => technologiesFor(building.def.id).map((tech) => ({ building, tech })))
        .filter(({ tech }) => !world.hasTechnology(this.playerId, tech.id))
        .filter(({ tech }) => AGES.indexOf(player.age) >= AGES.indexOf(tech.age))
        .filter(({ tech }) => tech.culture === undefined || tech.culture === player.culture)
        .filter(({ tech }) => tech.minorGod === undefined || player.minorGods.includes(tech.minorGod))
        .filter(({ tech }) => (tech.requires ?? []).every((id) => world.hasTechnology(this.playerId, id)))
        .filter(({ tech }) => player.canAfford(tech.cost))
        .sort((a, b) => (a.tech.cost.food ?? 0) + (a.tech.cost.wood ?? 0) + (a.tech.cost.gold ?? 0) - ((b.tech.cost.food ?? 0) + (b.tech.cost.wood ?? 0) + (b.tech.cost.gold ?? 0)));
      // One at a time, and only when the army is already being paid for.
      if (options.length > 0) world.research(options[0]!.building, options[0]!.tech.id);
    }

    // Advance age when rich enough.
    if (player.age !== "mythic" && !player.ageAdvanceTarget) {
      const next = AGES[AGES.indexOf(player.age) + 1];
      if (next) {
        const cost = AGE_COSTS[next] ?? {};
        const foodNeed = (cost.food ?? 0) * 1.2;
        const goldNeed = (cost.gold ?? 0) * 1.2;
        if (player.resources.food > foodNeed && player.resources.gold > goldNeed && army.length >= 2) {
          world.startAgeAdvance(this.playerId);
        }
      }
    }
  }

  /**
   * Uses a god power sensibly: Bolt on a soldier fighting our army, a heal when
   * hurt, resources when poor.
   *
   * Every offensive power waits until this player fields a real army and only
   * ever aims at enemy soldiers. A strike from the sky twenty seconds into the
   * match, on a lone scout or on the Town Center of a player who has three
   * villagers, is not a fight anybody can answer: it reads as a bug, and it made
   * the start of every match look like the base was under attack by nothing.
   */
  private useGodPower(world: World): void {
    const player = world.player(this.playerId);
    const available = player.powers.filter((p) => !player.usedPowers.includes(p));
    if (available.length === 0) return;
    const ownArmy = this.armyOf(world);
    const enemyArmy = this.enemyArmy(world);
    const ready = ownArmy.length >= MIN_ARMY_FOR_POWER && enemyArmy.length > 0;
    // Bolt the strongest soldier standing near our army.
    if (available.includes("bolt") && ready) {
      const near = enemyArmy.filter((enemy) => ownArmy.some((own) => Math.hypot(own.x - enemy.x, own.z - enemy.z) <= BOLT_RANGE));
      if (near.length > 0) {
        const target = near.reduce((a, b) => (a.def.hitPoints > b.def.hitPoints ? a : b));
        world.castPower(this.playerId, "bolt", target.x, target.z, target.id);
        return;
      }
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
    const centre = this.centreOf(enemyArmy);
    if (available.includes("lightning-storm") && enemyArmy.length >= 3 && centre) {
      world.castPower(this.playerId, "lightning-storm", centre.x, centre.z);
      return;
    }
    // Otherwise fire the first available area power at the enemy army, or at the
    // enemy town for the powers that break buildings.
    const area = available.find((p) => {
      try {
        const def = powerTarget(p);
        return def === "ground";
      } catch {
        return false;
      }
    });
    if (area && ready && centre) {
      const town = BUILDING_POWERS.has(godPower(area).kind) ? this.enemyTown(world) : null;
      const aim = town ?? centre;
      world.castPower(this.playerId, area, aim.x, aim.z);
    }
  }

  /** Enemy soldiers: the only target worth an offensive god power. */
  private enemyArmy(world: World): Unit[] {
    return world.units.filter(
      (u) =>
        u.alive &&
        u.owner !== this.playerId &&
        u.def.attack !== undefined &&
        (u.def.role === "soldier" || u.def.role === "myth" || u.def.role === "hero"),
    );
  }

  /** The middle of a group of units, or null when there are none. */
  private centreOf(units: Unit[]): { x: number; z: number } | null {
    if (units.length === 0) return null;
    let x = 0;
    let z = 0;
    for (const unit of units) {
      x += unit.x;
      z += unit.z;
    }
    return { x: x / units.length, z: z / units.length };
  }

  /** An enemy settlement, for the powers that break buildings instead of troops. */
  private enemyTown(world: World): Building | null {
    return world.buildings.find((b) => b.alive && b.owner !== this.playerId && b.def.roles.includes("settlement")) ?? null;
  }

  /** Sends the army at the human player's Town Center, in growing waves. */
  private attackWave(world: World): void {
    const settings = DIFFICULTY_SETTINGS[this.difficulty];
    const army = this.armyOf(world);
    // Never send a lone unit: one soldier, or worse the starting scout, poking
    // a Town Center is not a wave. The wave waits at the town gates for a force.
    if (army.length < Math.min(3, settings.waveSize)) return;
    this.wave++;
    const count = Math.min(army.length, settings.waveSize + this.wave);
    const attackers = army.slice(0, count);

    const target = world.townCenterOf(0);
    if (target) {
      world.attackOrder(attackers, target);
      return;
    }
    // No Town Center left: hunt the player's units.
    const prey = world.units.find((u) => u.owner === 0 && u.alive && u.def.role !== "animal");
    if (prey) world.attackOrder(attackers, prey);
  }

  /** When each unfinished site last moved forward, so a dead site is noticed. */
  private readonly siteSeen = new Map<number, { progress: number; tick: number }>();

  /**
   * True when an unfinished site has stopped making progress: its builders were
   * dragged away, or nobody can reach it. Such a site must not hold up the whole
   * town, so the AI builds elsewhere and leaves it standing unfinished.
   */
  private siteStalled(world: World, site: Building): boolean {
    const seen = this.siteSeen.get(site.id);
    if (!seen || seen.progress !== site.progress) {
      this.siteSeen.set(site.id, { progress: site.progress, tick: world.currentTick });
      return false;
    }
    return world.currentTick - seen.tick > 20 * 20;
  }

  /** The field army: soldiers, heroes and myth units, but no workers, scouts or ships. */
  private armyOf(world: World): Unit[] {
    return world.units.filter(
      (u) =>
        u.owner === this.playerId &&
        u.alive &&
        u.def.attack !== undefined &&
        u.def.role !== "worker" &&
        u.def.role !== "animal" &&
        u.def.role !== "ship" &&
        u.def.role !== "scout",
    );
  }

  /** Defends the AI's town when the player comes close. */
  defend(world: World): void {
    const tc = world.townCenterOf(this.playerId);
    if (!tc) return;
    const invader = world.units.find(
      (u) => u.owner === 0 && u.alive && u.def.attack && Math.hypot(u.x - tc.x, u.z - tc.z) < 20,
    );
    if (!invader) return;
    const army = this.armyOf(world);
    if (army.length > 0) world.attackOrder(army, invader);
  }

  private countBuildings(world: World, defId: string): number {
    return world.buildings.filter((b) => b.owner === this.playerId && b.def.id === defId && b.alive).length;
  }

  /** Places a building near the AI's town and orders workers to construct it. */
  private build(world: World, player: Player, defId: string, workers: readonly Unit[]): boolean {
    const tc = world.townCenterOf(this.playerId);
    if (!tc || workers.length === 0) return false;
    const cost = world.buildingCostFor(defId, this.playerId);
    if (!player.canAfford(cost)) return false;
    // Find a free spot near the town that the workers can also walk to: a site
    // across a river is a building that never rises.
    for (let radius = 6; radius < 26; radius += 2) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 6) {
        const x = tc.x + Math.cos(angle) * radius;
        const z = tc.z + Math.sin(angle) * radius;
        if (!world.canPlace(defId, x, z).ok) continue;
        if (!workers.some((worker) => world.grid.findPath(worker.x, worker.z, x, z))) continue;
        player.spend(cost);
        const building = world.placeBuilding(defId, this.playerId, x, z);
        world.buildOrder([...workers].slice(0, 2), building);
        return true;
      }
    }
    return false;
  }

  private nearestResource(world: World, worker: Unit, workers: readonly Unit[]): GatherTarget | null {
    const player = world.player(this.playerId);
    const nearestReachable = (keep: (resource: string) => boolean): GatherTarget | null => {
      // Nearest first, then walk outwards until one can actually be worked: a
      // forest across a bay must not keep a worker standing on the shore.
      const candidates = world.props
        .filter((p) => p.resource !== null && p.amount > 0 && p.kind !== "fish" && keep(p.resource))
        .map((prop) => ({ prop, distance: Math.hypot(prop.x - worker.x, prop.z - worker.z) }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 12);
      for (const { prop } of candidates) {
        const target: GatherTarget = { kind: "prop", prop };
        if (world.canGather(worker, target)) return target;
      }
      return null;
    };
    // Gold pays for soldiers and ages, so a share of the crew works it from the
    // start: waiting for the trees to run out left the AI with no army at all.
    const goldWorkers = workers.filter((u) => u.alive && u.gatherResource === "gold").length;
    const wantGold = player.resources.gold < 300 && goldWorkers < Math.max(2, Math.floor(workers.length / 4));
    if (wantGold) {
      const gold = nearestReachable((resource) => resource === "gold");
      if (gold) return gold;
    }
    // Then the resource the crew is shortest of, so wood and food both keep coming.
    const shares = { food: 0.4, wood: 0.35, gold: 0.25 } as const;
    let wanted: keyof typeof shares = "food";
    let worst = Number.NEGATIVE_INFINITY;
    for (const resource of ["food", "wood", "gold"] as const) {
      const on = workers.filter((u) => u.alive && u.gatherResource === resource).length;
      const deficit = shares[resource] * workers.length - on;
      if (deficit > worst) {
        worst = deficit;
        wanted = resource;
      }
    }
    return (
      nearestReachable((resource) => resource === wanted) ??
      nearestReachable((resource) => resource !== "gold") ??
      nearestReachable(() => true)
    );
  }

  private firstMinorGod(world: World, player: Player): string | null {
    const age = world.pendingGodChoiceAge(this.playerId) ?? player.age;
    const choices = minorGodChoices(player.majorGod, age, player.minorGods);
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
