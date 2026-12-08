/**
 * The game loop and the player's orders: selection, building placement,
 * gather/build/move commands, cheat codes, and the HUD panels.
 * The rules run in fixed steps; the picture is drawn once per animation frame.
 */
import { Vector3 } from "three";
import { cheatDef } from "../data/cheats";
import { buildingDef, type BuildingDef } from "../data/buildings";
import { culture } from "../data/cultures";
import { minorGodChoices } from "../data/gods";
import { godPower } from "../data/powers";
import { unitDef } from "../data/units";
import { objectiveLines, scoreOf, VictoryTracker } from "../sim/victory";
import type { GameSetup } from "../data/setup";
import type { EffectsView } from "../render/EffectsView";
import { ComputerPlayer } from "../ai/ai";
import type { AudioEngine } from "../audio/AudioEngine";
import { FixedStepClock, FrameStats } from "./time";
import type { ClickHit, InputHandlers } from "./input";
import { HotkeyMap } from "./hotkeys";
import type { BuiltMatch } from "./match";
import type { CommandButton, Hud } from "../ui/hud";
import type { Minimap } from "../ui/minimap";
import type { WorldView } from "../render/WorldView";
import type { UnitsView } from "../render/UnitsView";
import type { BuildingsView } from "../render/BuildingsView";
import { AGES, AGE_COSTS, Building, Unit, World, type Stance } from "../sim/world";

/** How often the frame-rate display is updated, in seconds. */
const FRAME_RATE_REFRESH_SECONDS = 0.5;
/** The build this session implements (cheat codes from later milestones are refused). */
const CURRENT_MILESTONE = 13;

/** The four unit stances, shown as command-panel buttons for military units. */
const STANCES: readonly { id: Stance; label: string }[] = [
  { id: "aggressive", label: "Attack" },
  { id: "defensive", label: "Defend" },
  { id: "stand", label: "Stand" },
  { id: "noAttack", label: "Hold" },
];

type Selectable = Unit | Building;

export class Game implements InputHandlers {
  private readonly view: WorldView;
  private readonly sim: World;
  private readonly unitsView: UnitsView;
  private readonly buildingsView: BuildingsView;
  private readonly effectsView: EffectsView;
  private readonly hud: Hud;
  private readonly audio: AudioEngine;
  private readonly clock = new FixedStepClock();
  private readonly frameStats = new FrameStats();

  private readonly selection: Selectable[] = [];
  /** The building being placed, while in build mode. */
  private placement: BuildingDef | null = null;
  private speedMultiplier = 1;
  private lightingMode = 0;
  private battleMode = false;
  /** Seconds before another "under attack" warning is allowed. */
  private nextUnderAttackAlert = 0;
  /** The god power waiting for a target click, or null. */
  powerTargeting: string | null = null;
  /** The computer opponents, one per computer player. */
  private ais: ComputerPlayer[] = [];
  private gameEnded = false;
  /** True while the pause menu is open: the rules stop, the picture keeps going. */
  paused = false;
  /** Control groups 1-9. */
  private readonly groups = new Map<number, Selectable[]>();
  /** Which idle unit the H / . keys cycle through. */
  private idleWorkerIndex = 0;
  private idleSoldierIndex = 0;

  readonly setup: GameSetup;
  readonly victory: VictoryTracker;
  readonly hotkeys: HotkeyMap;
  private minimap: Minimap | null = null;
  /** Set by main.ts so the game can rebuild the match when loading a save or quitting. */
  onLoadMatchId: ((id: string) => void) | null = null;
  onQuitToTitle: (() => void) | null = null;
  /** The live match, for saving. Set by main.ts. */
  match: BuiltMatch | null = null;
  /** CHANNEL SURFING cheat: skip to the next campaign mission. */
  onChannelSurfing: (() => void) | null = null;
  /** True in a campaign mission: the CHANNEL SURFING cheat works even with cheats off. */
  campaignMode = false;
  /** Called when the match ends; return true to suppress the built-in end screen. */
  onGameEnd: ((won: boolean, message: string) => boolean) | null = null;
  /** Extra per-tick hooks (the campaign runner uses this). */
  readonly tickHooks: (() => void)[] = [];
  /** Hooks that run before each rules step (replays apply recorded actions here). */
  readonly preTickHooks: (() => void)[] = [];
  /** True while watching a replay: input handlers are disabled. */
  replayMode = false;

  private running = false;
  private frameHandle = 0;
  private lastFrameTime = 0;
  private timeSeconds = 0;
  private sinceFrameRateRefresh = 0;

  constructor(
    view: WorldView,
    sim: World,
    unitsView: UnitsView,
    buildingsView: BuildingsView,
    effectsView: EffectsView,
    hud: Hud,
    audio: AudioEngine,
    setup: GameSetup,
    victory: VictoryTracker,
    hotkeys: HotkeyMap,
  ) {
    this.view = view;
    this.sim = sim;
    this.unitsView = unitsView;
    this.buildingsView = buildingsView;
    this.effectsView = effectsView;
    this.hud = hud;
    this.audio = audio;
    this.setup = setup;
    this.victory = victory;
    this.hotkeys = hotkeys;
    this.speedMultiplier = setup.gameSpeed;
  }

  /** Attaches the minimap (once the HUD canvas exists). */
  setMinimap(minimap: Minimap): void {
    this.minimap = minimap;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameTime = performance.now();
    this.frameHandle = requestAnimationFrame(this.frame);
    // A short how-to for the opening minutes.
    this.hud.addChatMessage("Select a villager and build a Barracks to train soldiers.", "system");
    this.hud.addChatMessage("Select units, then right-click an enemy to attack it.", "system");
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frameHandle);
  }

  get world(): World {
    return this.sim;
  }

  /** Attaches the computer opponents for this match. */
  setAI(ais: ComputerPlayer[]): void {
    this.ais = ais;
  }

  /** The build menu for the human player's culture. */
  private buildMenu(): readonly { defId: string; label: string }[] {
    const cult = culture(this.sim.player(0).culture);
    return cult.buildMenu.map((id) => ({ defId: id, label: buildingDef(id).name }));
  }

  get selected(): readonly Selectable[] {
    return this.selection;
  }

  get placing(): BuildingDef | null {
    return this.placement;
  }

  private selectedUnits(): Unit[] {
    return this.selection.filter((s): s is Unit => s instanceof Unit);
  }

  private selectedBuildings(): Building[] {
    return this.selection.filter((s): s is Building => s instanceof Building);
  }

  // ---- Input handlers -------------------------------------------------

  onLeftClick(hit: ClickHit): void {
    if (this.powerTargeting) {
      const powerId = this.powerTargeting;
      const power = godPower(powerId);
      this.powerTargeting = null;
      this.renderPowerBar();
      const targetUnit = hit.otherUnit ?? (power.target === "unit" ? hit.unit : null);
      const gx = hit.ground?.x ?? targetUnit?.x ?? 0;
      const gz = hit.ground?.z ?? targetUnit?.z ?? 0;
      if (this.sim.castPower(0, powerId, gx, gz, targetUnit?.id ?? -1)) {
        this.audio.playAck("select");
      } else {
        this.hud.addChatMessage(`${power.name} is not available.`, "system");
        this.audio.playAck("error");
      }
      return;
    }
    if (this.placement) {
      this.tryPlace(hit.ground);
      return;
    }
    let picked: Selectable[] = [];
    if (hit.unit && hit.unit.owner === 0) picked = [hit.unit];
    else if (hit.building && hit.building.owner === 0) picked = [hit.building];
    if (!hit.additive) this.selection.length = 0;
    for (const p of picked) if (!this.selection.includes(p)) this.selection.push(p);
    this.refreshSelection();
    if (this.selection.length > 0) this.audio.playAck("select");
  }

  onBoxSelect(box: { minX: number; maxX: number; minZ: number; maxZ: number }, additive: boolean): void {
    if (!additive) this.selection.length = 0;
    for (const u of this.sim.unitsInBox(0, box.minX, box.maxX, box.minZ, box.maxZ)) this.selection.push(u);
    for (const b of this.sim.buildingsInBox(0, box.minX, box.maxX, box.minZ, box.maxZ)) this.selection.push(b);
    this.refreshSelection();
    if (this.selection.length > 0) this.audio.playAck("select");
  }

  onDoubleClick(hit: ClickHit): void {
    if (!hit.unit) return;
    // Select every unit of the same type on screen (double-click a unit).
    const camera = this.view.cameraRig.camera;
    const scratch = new Vector3();
    const sameType = this.sim.units.filter((u) => {
      if (u.owner !== 0 || !u.alive || u.def.id !== hit.unit!.def.id) return false;
      scratch.set(u.x, 0, u.z).project(camera);
      return scratch.x >= -1 && scratch.x <= 1 && scratch.y >= -1 && scratch.y <= 1 && scratch.z <= 1;
    });
    if (!hit.additive) this.selection.length = 0;
    for (const u of sameType) if (!this.selection.includes(u)) this.selection.push(u);
    this.refreshSelection();
    if (this.selection.length > 0) this.audio.playAck("select");
  }

  onRightClick(hit: ClickHit): void {
    if (this.placement) {
      this.cancelPlacement();
      return;
    }
    const units = this.selectedUnits().filter((u) => u.alive && u.def.role !== "animal" && u.garrisonedIn === null);
    const buildings = this.selectedBuildings().filter((b) => b.alive);

    // Rally point: a production building selected and a right-click on the ground.
    if (units.length === 0 && buildings.length > 0 && hit.ground) {
      const producers = buildings.filter((b) => b.def.trains && b.complete);
      if (producers.length > 0) {
        for (const b of producers) b.rally = { x: hit.ground.x, z: hit.ground.z };
        this.unitsView.addMarker(hit.ground.x, hit.ground.z, this.timeSeconds);
        this.audio.playAck("move");
        this.hud.addChatMessage("Rally point set.", "system");
        return;
      }
    }
    if (units.length === 0) return;

    // Garrison into the player's own building or transport ship under the cursor.
    const container = hit.building && hit.building.owner === 0 && hit.building.def.garrisonCapacity !== undefined
      ? hit.building
      : hit.otherUnit && hit.otherUnit.owner === 0 && hit.otherUnit.def.transportCapacity
        ? hit.otherUnit
        : null;
    if (container) {
      const landUnits = units.filter((u) => u.def.role !== "ship");
      if (landUnits.length > 0 && this.sim.garrisonOrder(landUnits, container) > 0) {
        this.audio.playAck("move");
        this.refreshSelection();
        return;
      }
    }
    // Unload transport ships onto dry land under the cursor.
    if (hit.ground && units.some((u) => u.def.transportCapacity)) {
      const transports = units.filter((u) => u.def.transportCapacity && u.garrisoned.length > 0);
      let unloaded = 0;
      for (const t of transports) unloaded += this.sim.unloadOrder(t, hit.ground.x, hit.ground.z);
      if (unloaded > 0) {
        this.unitsView.addMarker(hit.ground.x, hit.ground.z, this.timeSeconds);
        this.audio.playAck("move");
        this.refreshSelection();
        return;
      }
    }

    // Gathering comes before attacking: a right-click on a deer with villagers
    // selected is a hunt, not an order to club it to death.
    const gatherers = units.filter((u) => u.def.role === "worker" || u.def.role === "ship");
    // A tree, bush, mine or fish school under the cursor (picked by its drawn body).
    const prop = hit.prop;
    if (prop && prop.resource && prop.amount > 0 && gatherers.length > 0) {
      if (this.sim.gatherOrder(gatherers, { kind: "prop", prop }) > 0) {
        this.unitsView.addMarker(prop.x, prop.z, this.timeSeconds);
        this.audio.playAck("move");
        return;
      }
    }
    // Hunt an animal under the cursor, whether the pointer is on its feet or its body.
    const animal =
      hit.otherUnit && hit.otherUnit.alive && hit.otherUnit.def.role === "animal" && hit.otherUnit.garrisonedIn === null
        ? hit.otherUnit
        : hit.ground
          ? this.sim.units.find(
              (u) => u.alive && u.def.role === "animal" && Math.hypot(u.x - hit.ground!.x, u.z - hit.ground!.z) < 3,
            ) ?? null
          : null;
    const hunters = units.filter((u) => u.def.role === "worker");
    if (animal && hunters.length > 0) {
      if (this.sim.gatherOrder(hunters, { kind: "animal", unit: animal }) > 0) {
        this.unitsView.addMarker(animal.x, animal.z, this.timeSeconds);
        this.audio.playAck("move");
        return;
      }
    }
    // A finished farm under the cursor: endless food, worked in place.
    if (
      hit.building &&
      hit.building.owner === 0 &&
      hit.building.complete &&
      hit.building.def.id.endsWith("-farm") &&
      hunters.length > 0
    ) {
      if (this.sim.gatherOrder(hunters, { kind: "building", building: hit.building }) > 0) {
        this.unitsView.addMarker(hit.building.x, hit.building.z, this.timeSeconds);
        this.audio.playAck("move");
        return;
      }
    }

    // Attack an enemy unit under the cursor.
    if (hit.otherUnit && hit.otherUnit.owner !== 0 && hit.otherUnit.garrisonedIn === null && units.some((u) => u.def.attack)) {
      if (this.sim.attackOrder(units, hit.otherUnit) > 0) {
        this.unitsView.addMarker(hit.otherUnit.x, hit.otherUnit.z, this.timeSeconds, "#ff5a3c");
        this.audio.playAck("move");
        return;
      }
    }
    // Attack an enemy building under the cursor.
    if (hit.building && hit.building.owner !== 0 && units.some((u) => u.def.attack)) {
      if (this.sim.attackOrder(units, hit.building) > 0) {
        this.audio.playAck("move");
        return;
      }
    }
    if (!hit.ground) return;
    const { x, z } = hit.ground;

    // Continue constructing a building under the cursor.
    const building = this.sim.buildingAt(x, z);
    if (building && building.owner === 0 && !building.complete && units.some((u) => u.def.role === "worker")) {
      this.sim.buildOrder(units, building);
      this.audio.playAck("move");
      return;
    }
    // Otherwise: walk or sail there.
    if (this.sim.moveOrder(units, x, z) > 0) {
      this.unitsView.addMarker(x, z, this.timeSeconds);
      this.audio.playAck("move");
    }
  }

  onHover(screenX: number, screenY: number): void {
    const canvas = this.view.cameraRig.canvasElement;
    if (this.placement) {
      canvas.style.cursor = "crosshair";
      if (!this.inputRef) return;
      const ground = this.inputRef.groundAtScreen(screenX, screenY);
      if (!ground) return;
      const check = this.sim.canPlace(this.placement.id, ground.x, ground.z);
      this.buildingsView.showGhost(this.placement.model, ground.x, ground.z, check.ok);
      return;
    }
    canvas.style.cursor = this.cursorFor(screenX, screenY);
  }

  /** The cursor that tells the player what a click would do at this point. */
  private cursorFor(screenX: number, screenY: number): string {
    if (!this.inputRef) return "default";
    const hit = this.inputRef.hitAt(screenX, screenY, false);
    const units = this.selectedUnits().filter((u) => u.alive);
    const workers = units.filter((u) => u.def.role === "worker");
    const gatherers = units.filter((u) => u.def.role === "worker" || u.def.role === "ship");
    const fighters = units.filter((u) => u.def.attack);
    // A tree, bush, mine or fish school: workers and fishing ships can work it.
    if (hit.prop) {
      const canWork = hit.prop.kind === "fish" ? gatherers.length > 0 : workers.length > 0;
      return canWork ? "grab" : "default";
    }
    if (hit.unit && hit.unit.owner === 0) return "pointer";
    if (hit.building && hit.building.owner === 0) {
      if (hit.building.complete && hit.building.def.id.endsWith("-farm") && workers.length > 0) return "grab";
      return workers.length > 0 ? "pointer" : "default";
    }
    if (hit.otherUnit) {
      if (hit.otherUnit.def.role === "animal") return workers.length > 0 ? "grab" : fighters.length > 0 ? "crosshair" : "default";
      return fighters.length > 0 ? "crosshair" : "default";
    }
    if (hit.building) return fighters.length > 0 ? "crosshair" : "default";
    if (hit.ground && units.length > 0) return "move";
    return "default";
  }

  /**
   * Warns that the player's own unit or building is taking blows: a red pulse
   * and a chat line. Rate-limited so a long fight does not flood the log.
   */
  private warnUnderAttack(name: string): void {
    if (this.timeSeconds < this.nextUnderAttackAlert) return;
    this.nextUnderAttackAlert = this.timeSeconds + 5;
    this.hud.addChatMessage(`Your ${name} is under attack!`, "system");
    this.hud.pulseUnderAttack();
  }

  onCancel(): void {
    if (this.placement) this.cancelPlacement();
    if (this.powerTargeting) {
      this.powerTargeting = null;
      this.renderPowerBar();
    }
  }

  // ---- InputHandlers hotkey methods ----

  onGroupAssign(digit: number): void {
    this.assignGroup(digit);
  }

  onGroupRecall(digit: number): void {
    this.recallGroup(digit);
  }

  onIdleWorker(): void {
    this.nextIdleWorker();
  }

  onIdleSoldier(): void {
    this.nextIdleSoldier();
  }

  onDelete(): void {
    this.deleteSelection();
  }

  onToggleScore(): void {
    if (!this.hud.isPauseOpen) this.toggleScore();
  }

  onTogglePause(): void {
    // Escape first cancels a pending placement or power target, then opens the pause menu.
    if (this.placement) {
      this.cancelPlacement();
      return;
    }
    if (this.powerTargeting) {
      this.powerTargeting = null;
      this.renderPowerBar();
      return;
    }
    if (this.hud.isScoreOpen) {
      this.hud.hideScore();
      return;
    }
    if (this.hud.isHelpOpen) {
      this.hud.hideHelp();
      return;
    }
    if (this.hud.isHotkeysOpen) {
      this.hud.hideHotkeys();
      return;
    }
    if (this.hud.isSaveLoadOpen) {
      this.hud.hideSaveLoad();
      return;
    }
    this.togglePause();
  }

  /** Wired from main.ts so hover can use the input's picking. */
  inputRef: {
    groundAtScreen: (x: number, y: number) => { x: number; z: number } | null;
    hitAt: (x: number, y: number, additive: boolean) => ClickHit;
  } | null = null;

  onChatSubmit(text: string): void {
    this.hud.addChatMessage(`You: ${text}`, "player");
    this.audio.playAck("chat");
    this.sim.actionLog?.push({ tick: this.sim.currentTick, op: "chat", args: [text] });
    const def = cheatDef(text);
    if (!def) return; // an ordinary chat message
    const campaignOnly = this.campaignMode && def.code === "CHANNEL SURFING";
    if (!this.sim.player(0).cheatsAllowed && !campaignOnly) {
      this.hud.addChatMessage("Cheat codes are off for this game. Turn them on in the pause menu.", "system");
      return;
    }
    if (def.since > CURRENT_MILESTONE) {
      this.hud.addChatMessage(`"${def.code}" is not part of this build yet.`, "system");
      return;
    }
    this.applyCheat(def.code);
  }

  // ---- Building placement -------------------------------------------------

  /** Enters build mode for a building (from a command-panel button). */
  startPlacement(defId: string): void {
    this.placement = buildingDef(defId);
    this.hud.addChatMessage(`Placing ${this.placement.name}: left click on the ground to build, right click to cancel.`, "system");
    this.audio.playClick();
  }

  private cancelPlacement(): void {
    this.placement = null;
    this.buildingsView.hideGhost();
    this.audio.playClick();
  }

  private tryPlace(ground: { x: number; z: number } | null): void {
    if (!this.placement || !ground) return;
    const def = this.placement;
    const check = this.sim.canPlace(def.id, ground.x, ground.z);
    if (!check.ok) {
      // Show the refused spot in red and say why, so the click is never silent.
      this.buildingsView.showGhost(def.model, ground.x, ground.z, false);
      this.hud.addChatMessage(`Cannot build ${def.name} here: ${check.reason.toLowerCase()}.`, "system");
      this.audio.playAck("error");
      return;
    }
    const player = this.sim.player(0);
    if (!player.canAfford(def.cost)) {
      this.hud.addChatMessage(`Not enough resources for a ${def.name}.`, "system");
      this.audio.playAck("error");
      return;
    }
    player.spend(def.cost);
    const building = this.sim.placeBuilding(def.id, 0, ground.x, ground.z);
    const workers = this.selectedUnits().filter((u) => u.def.role === "worker" && u.alive);
    if (workers.length > 0) this.sim.buildOrder(workers, building);
    // Say it when no worker can get there, instead of leaving them standing.
    const reachable = workers.some(
      (u) => u.path !== null || Math.hypot(building.x - u.x, building.z - u.z) <= def.radius + 1.6,
    );
    if (workers.length > 0 && !reachable) {
      this.hud.addChatMessage(`No way to reach the ${def.name.toLowerCase()}: your workers cannot walk there.`, "system");
    }
    this.audio.playAck("move");
    this.cancelPlacement();
    this.refreshSelection();
  }

  // ---- Cheats -------------------------------------------------

  private applyCheat(code: string): void {
    const player = this.sim.player(0);
    switch (code) {
      case "JUNK FOOD NIGHT":
        player.add("food", 1000);
        break;
      case "TROJAN HORSE FOR SALE":
        player.add("wood", 1000);
        break;
      case "ATM OF EREBUS":
        player.add("gold", 1000);
        break;
      case "MOUNT OLYMPUS":
        player.add("favor", 100);
        break;
      case "LAY OF THE LAND":
        player.explored = true;
        break;
      case "UNCERTAINTY AND DOUBT":
        player.explored = false;
        break;
      case "L33T SUPA H4X0R":
        player.instant = !player.instant;
        break;
      case "LETS GO! NOW!":
        this.speedMultiplier = 2;
        break;
      case "CONSIDER THE INTERNET":
        this.speedMultiplier = 0.5;
        break;
      case "GOATUNHEIM": {
        const goat = unitDef("goat");
        for (const unit of this.sim.units) {
          if (!unit.alive || unit.def.id === "goat") continue;
          unit.def = goat;
          unit.hp = Math.min(unit.hp, goat.hitPoints);
          unit.state = "idle";
          unit.path = null;
          unit.gatherTarget = null;
          unit.buildTarget = null;
        }
        break;
      }
      case "SET ASCENDANT":
        for (const unit of this.sim.units) if (unit.def.role === "animal") unit.owner = 0;
        break;
      case "IN DARKEST NIGHT":
        this.lightingMode = (this.lightingMode + 1) % 4;
        this.view.setLightingMode(this.lightingMode);
        break;
      case "BAWK BAWK BOOM":
        this.spawnAtTownCenter("chicken", 1, 12);
        break;
      case "I WANT TEH MONKEYS!!!1!":
        this.spawnAtTownCenter("monkey", 0, 100);
        break;
      case "WUV WOO":
        this.spawnAtTownCenter("hippo", 0, 1);
        break;
      case "TINES OF POWER":
        this.spawnAtTownCenter("forkboy", 0, 1);
        break;
      case "O CANADA":
        this.spawnAtTownCenter("laser-bear", 0, 1);
        break;
      case "BARKBARKBARKBARKBARK":
        this.spawnAtTownCenter("dog", 0, 1);
        break;
      case "TINFOIL HAT": {
        const owners = this.sim.players.map((p) => p.id);
        for (const unit of this.sim.units) {
          if (!unit.alive) continue;
          unit.owner = owners[Math.floor(Math.random() * owners.length)]!;
        }
        break;
      }
      case "DIVINE INTERVENTION":
        this.sim.player(0).usedPowers.length = 0;
        this.renderPowerBar();
        break;
      case "PANDORAS BOX": {
        const player = this.sim.player(0);
        const pool = ["bolt", "lightning-storm", "restoration", "ceasefire", "earthquake", "plenty", "curse", "bronze"];
        for (let i = 0; i < 4; i++) {
          const id = pool[Math.floor(Math.random() * pool.length)]!;
          if (!player.powers.includes(id)) player.powers.push(id);
        }
        this.renderPowerBar();
        break;
      }
      case "WRATH OF THE GODS": {
        const player = this.sim.player(0);
        for (const id of ["lightning-storm", "earthquake", "meteor", "tornado"]) {
          if (!player.powers.includes(id)) player.powers.push(id);
        }
        this.renderPowerBar();
        break;
      }
      case "THRILL OF VICTORY":
        this.endGame(true, "You cheated your way to victory.");
        break;
      case "MR. MONDAY":
        this.sim.player(1).handicap = 2;
        this.hud.addChatMessage("The computer opponent gets a big handicap boost.", "system");
        break;
      case "RESET BUTTON":
        for (const building of this.sim.buildings) {
          if (!building.alive) continue;
          building.alive = false;
          this.sim.grid.unblockCircle(building.x, building.z, building.def.radius + 0.5);
        }
        break;
      case "RED TIDE":
        this.sim.redTide = true;
        this.view.water.setTint(0xc23a2e);
        for (const prop of this.sim.props) {
          if (prop.kind === "fish") prop.amount = 0;
        }
        break;
      case "ENGINEERED GRAIN":
        for (const unit of this.sim.units) {
          if (unit.alive && unit.def.role === "animal") unit.foodAmount = 200;
        }
        break;
      case "FEAR THE FORAGE": {
        // Berry bushes come alive and attack.
        const enemy = this.sim.players[this.sim.players.length - 1]!;
        for (const prop of this.sim.props) {
          if (prop.kind !== "berries" || prop.amount <= 0) continue;
          prop.amount = 0;
          this.sim.spawn("monkey", enemy.id, prop.x, prop.z);
        }
        break;
      }
      case "TITANOMACHY":
        this.spawnAtTownCenter("titan", 0, 1);
        break;
      case "ISIS HEAR MY PLEA":
        // Our campaign heroes appear at the Town Center.
        for (const hero of ["greek-jason", "greek-ajax", "greek-achilles", "greek-odysseus"]) {
          this.spawnAtTownCenter(hero, 0, 1);
        }
        break;
      case "ATLANTIS REBORN":
        for (const hero of ["atlantean-hero", "promethean"]) {
          this.spawnAtTownCenter(hero, 0, 1);
        }
        break;
      case "CHANNEL SURFING":
        this.hud.addChatMessage("Channel surfing: the next campaign mission would start here.", "system");
        this.onChannelSurfing?.();
        break;
      default:
        break;
    }
    this.hud.addChatMessage(`${code}: ${cheatDef(code)?.description ?? "done"}`, "system");
  }

  /** Spawns cheat-code units around the player's Town Center. */
  private spawnAtTownCenter(defId: string, owner: number, count: number): void {
    const tc = this.sim.townCenterOf(0);
    if (!tc) return;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      this.sim.spawn(defId, owner, tc.x + Math.cos(angle) * 4, tc.z + Math.sin(angle) * 4);
    }
  }

  // ---- Selection and panels -------------------------------------------------

  private refreshSelection(): void {
    const units = this.selectedUnits();
    const buildings = this.selectedBuildings();
    this.unitsView.setSelected(units);
    this.buildingsView.setSelected(buildings);

    if (this.selection.length === 0) {
      this.hud.setSelectionPanel(null);
      this.hud.renderCommandPanel([]);
      this.hud.setQueueInfo(null);
      this.lastSelectionKey = "";
      return;
    }
    const lines = this.selectionLines(units, buildings);
    this.lastSelectionKey = lines ? lines.join("\n") : "";
    this.hud.setSelectionPanel(lines);
    this.renderCommandButtons();
  }

  /**
   * The panel text for what is selected. One unit shows its hit points and what
   * it is doing right now, so it has to be rebuilt while the unit works.
   */
  private selectionLines(units: Unit[], buildings: Building[]): string[] | null {
    if (this.selection.length === 0) return null;
    if (this.selection.length > 1) {
      return [`${this.selection.length} selected`, `${units.length} units, ${buildings.length} buildings`];
    }
    const s = this.selection[0]!;
    if (s instanceof Unit) {
      const lines = [s.def.name, `${Math.ceil(s.hp)}/${s.def.hitPoints} hp`];
      if (s.def.attack) {
        const a = s.def.attack;
        lines.push(`Attack ${a.damage} ${a.type}, range ${a.range}`);
      }
      if (s.def.armor) lines.push(`Armour ${s.def.armor.hack}/${s.def.armor.pierce}/${s.def.armor.crush}`);
      lines.push(s.state === "gather" ? `Gathering ${s.gatherResource} (${s.carry} carried)` : s.state === "build" ? "Building" : s.state);
      return lines;
    }
    return [s.def.name, `${Math.ceil(s.hp)}/${s.def.hitPoints} hp`, s.complete ? "Ready" : `Under construction: ${Math.round(s.progress * 100)}%`];
  }

  /**
   * Follows the selected unit while it works: hit points and its current job
   * change without the player touching the selection, and a frozen panel reads
   * as a unit that is doing nothing.
   */
  private refreshSelectionText(): void {
    const lines = this.selectionLines(this.selectedUnits(), this.selectedBuildings());
    const key = lines ? lines.join("\n") : "";
    if (key === this.lastSelectionKey) return;
    this.lastSelectionKey = key;
    this.hud.setSelectionPanel(lines);
  }

  private renderCommandButtons(): void {
    const buttons: CommandButton[] = [];
    const units = this.selectedUnits();
    const buildings = this.selectedBuildings();
    const player = this.sim.player(0);
    const workers = units.filter((u) => u.def.role === "worker" && u.alive);

    if (workers.length > 0) {
      // Quick gather: send the workers to the nearest source of each resource.
      for (const [resource, label] of [
        ["food", "Gather food"],
        ["wood", "Gather wood"],
        ["gold", "Gather gold"],
      ] as const) {
        buttons.push({
          id: `gather-${resource}`,
          label,
          sub: "nearest",
          enabled: true,
          onClick: () => {
            const count = this.sim.gatherNearest(workers, resource);
            if (count > 0) {
              this.hud.addChatMessage(`${count} worker${count === 1 ? "" : "s"} sent to gather ${resource}.`, "system");
              this.audio.playAck("move");
            } else {
              this.hud.addChatMessage(`No reachable ${resource} source nearby.`, "system");
              this.audio.playAck("error");
            }
          },
        });
      }
    }
    // The build menu belongs to a band of workers on its own; with a building
    // selected too, its train buttons matter more than a wall of houses.
    if (workers.length > 0 && buildings.length === 0) {
      for (const item of this.buildMenu()) {
        const def = buildingDef(item.defId);
        const cost = formatCost(def.cost);
        buttons.push({
          id: item.defId,
          label: item.label,
          sub: cost,
          enabled: player.canAfford(def.cost),
          onClick: () => this.startPlacement(item.defId),
        });
      }
    }
    // Stance buttons for military units.
    const military = units.filter((u) => u.def.attack && u.alive);
    if (military.length > 0 && buildings.length === 0) {
      for (const stance of STANCES) {
        buttons.push({
          id: `stance-${stance.id}`,
          label: stance.label,
          sub: "stance",
          enabled: true,
          onClick: () => {
            for (const u of military) u.stance = stance.id;
            this.audio.playAck("select");
          },
        });
      }
    }
    // Age advance button on the Town Center.
    const tc = buildings.find((b) => b.def.roles.includes("settlement"));
    if (tc) {
      const nextAge = AGES[AGES.indexOf(player.age) + 1];
      if (nextAge) {
        const cost = AGE_COSTS[nextAge] ?? {};
        const costText = formatCost(cost);
        buttons.push({
          id: "advance-age",
          label: `To ${nextAge}`,
          sub: player.ageAdvanceTarget ? `${Math.ceil(player.ageAdvanceRemaining)}s` : costText,
          enabled: !player.ageAdvanceTarget && player.canAfford(cost),
          onClick: () => {
            if (this.sim.startAgeAdvance(0)) this.audio.playAck("select");
            else this.audio.playAck("error");
          },
        });
      }
    }
    for (const building of buildings) {
      if (!building.complete || !building.def.trains) continue;
      for (const unitId of building.def.trains) {
        const def = unitDef(unitId);
        const ageLocked = def.minAge !== undefined && AGES.indexOf(player.age) < AGES.indexOf(def.minAge);
        buttons.push({
          id: `train-${unitId}`,
          label: unitDefName(unitId),
          sub: ageLocked ? `Needs the ${def.minAge} age` : formatCost(def.cost ?? { food: 50 }),
          enabled: !ageLocked && this.sim.popUsed(0) < this.sim.popCap(0) && player.canAfford(def.cost ?? { food: 50 }),
          onClick: () => {
            if (ageLocked) {
              this.hud.addChatMessage(`A ${def.name} needs the ${def.minAge} age.`, "system");
              this.audio.playAck("error");
              return;
            }
            if (this.sim.train(building, unitId)) this.audio.playAck("select");
            else this.audio.playAck("error");
            this.refreshSelection();
          },
        });
      }
      // Auto-queue toggle for this building.
      const anyAuto = building.def.trains.some((u) => building.autoQueue.has(u));
      buttons.push({
        id: "auto-queue",
        label: anyAuto ? "Auto-queue: on" : "Auto-queue",
        sub: "repeat",
        enabled: true,
        onClick: () => {
          for (const unitId of building.def.trains ?? []) {
            if (anyAuto) building.autoQueue.delete(unitId);
            else building.autoQueue.add(unitId);
          }
          this.audio.playAck("select");
          this.refreshSelection();
        },
      });
      // Unload button for containers holding units.
      if (building.garrisoned.length > 0) {
        buttons.push({
          id: "unload",
          label: `Unload (${building.garrisoned.length})`,
          sub: "garrison",
          enabled: true,
          onClick: () => {
            this.sim.unloadOrder(building);
            this.audio.playAck("move");
            this.refreshSelection();
          },
        });
      }
    }
    // Transport ships: unload button when carrying units.
    for (const unit of units) {
      if (unit.def.transportCapacity && unit.garrisoned.length > 0) {
        buttons.push({
          id: "unload-ship",
          label: `Unload (${unit.garrisoned.length})`,
          sub: "right-click land",
          enabled: true,
          onClick: () => {
            this.sim.unloadOrder(unit);
            this.audio.playAck("move");
            this.refreshSelection();
          },
        });
      }
    }
    this.lastCommandKey = this.commandKey();
    this.hud.renderCommandPanel(buttons);

    this.updateQueueInfo();
  }

  /** What the command panel's enabled states were drawn for, so they follow the player. */
  private lastCommandKey = "";

  /** The selection panel text last drawn, so it is only rewritten when it changes. */
  private lastSelectionKey = "";

  /**
   * Lights up (and dims again) the build and train buttons as the player's
   * resources and population change, instead of freezing them at the moment
   * the unit was selected: a Temple that was unaffordable when the villager was
   * picked becomes clickable once the wood arrives.
   */
  private refreshCommandAffordability(): void {
    if (this.selection.length === 0) return;
    if (this.commandKey() === this.lastCommandKey) return;
    this.renderCommandButtons();
  }

  /** Everything besides the selection that the command buttons' prices depend on. */
  private commandKey(): string {
    const player = this.sim.player(0);
    const resources = player.resources;
    return `${Math.floor(resources.food)}|${Math.floor(resources.wood)}|${Math.floor(resources.gold)}|${Math.floor(resources.favor)}|${this.sim.popUsed(0)}|${this.sim.popCap(0)}|${player.age}`;
  }

  /** Last queue line written, so the HUD only changes when the countdown does. */
  private lastQueueInfo = "";

  /** Shows the selected building's production queue and its live progress. */
  private updateQueueInfo(): void {
    const training = this.selectedBuildings().find((b) => b.def.trains && b.trainQueue.length > 0);
    if (!training) {
      if (this.lastQueueInfo !== "") {
        this.lastQueueInfo = "";
        this.hud.setQueueInfo(null);
      }
      return;
    }
    const item = training.trainQueue[0]!;
    const seconds = Math.ceil(item.remaining);
    const key = `${item.unitId}:${seconds}:${training.trainQueue.length}`;
    if (key === this.lastQueueInfo) return;
    this.lastQueueInfo = key;
    const progress = item.total > 0 ? 1 - item.remaining / item.total : 1;
    this.hud.setQueueInfo(`Training ${unitDefName(item.unitId)}: ${seconds}s (${training.trainQueue.length} in queue)`, progress);
  }

  /** Opens the minor-god choice for the player's new age. */
  private openGodChoice(): void {
    const player = this.sim.player(0);
    const choices = minorGodChoices(player.majorGod, player.age, player.minorGods);
    if (choices.length === 0) return;
    this.hud.showGodChoice(
      `The ${player.age} age — choose a minor god`,
      choices.map((god) => ({ id: god.id, name: god.name, description: god.description, power: godPower(god.power).name })),
      (godId) => {
        this.sim.chooseMinorGod(0, godId);
        this.hud.addChatMessage(`You chose ${godId[0]!.toUpperCase() + godId.slice(1)}. Their power is ready.`, "system");
        this.renderPowerBar();
        this.audio.playPower("age-up");
      },
    );
  }

  /** Rebuilds the god-power buttons in the top bar. */
  private renderPowerBar(): void {
    const player = this.sim.player(0);
    this.hud.renderPowerBar(
      player.powers.map((id) => ({
        id,
        name: godPower(id).name,
        available: !player.usedPowers.includes(id),
        targeting: this.powerTargeting === id,
      })),
      (powerId) => {
        const power = godPower(powerId);
        if (power.target === "none") {
          this.sim.castPower(0, powerId);
          this.renderPowerBar();
        } else {
          this.powerTargeting = this.powerTargeting === powerId ? null : powerId;
          this.renderPowerBar();
          this.hud.addChatMessage(`${power.name}: click a target. Escape cancels.`, "system");
        }
        this.audio.playClick();
      },
    );
  }

  /** Victory events from the tracker become the end screen. */
  private checkVictory(): void {
    if (this.gameEnded || this.victory.finished) return;
    const events = this.victory.tick(this.sim, this.clock.tickSeconds);
    for (const event of events) {
      if (event.type === "wonder-started") {
        this.hud.addChatMessage(event.message, "system");
      } else if (event.type === "win") {
        const humanWon = event.player === 0;
        this.endGame(humanWon, event.message);
      }
    }
  }

  private endGame(win: boolean, message: string): void {
    this.gameEnded = true;
    if (this.onGameEnd?.(win, message)) return; // a campaign mission handles its own end screen
    this.hud.showEnd(win, message, () => {
      this.hud.hideEnd();
      this.gameEnded = false; // keep watching the map
    });
    this.audio.playPower(win ? "age-up" : "curse");
  }

  /** Ends the match right now (campaign survive/escort endings call this). */
  endMatch(win: boolean, message: string): void {
    this.endGame(win, message);
  }

  // ---- Player actions from the keyboard (input.ts calls these) ----

  /** Ctrl+1-9: store the current selection in a control group. */
  assignGroup(digit: number): void {
    if (this.selection.length === 0) return;
    this.groups.set(digit, [...this.selection]);
    this.hud.addChatMessage(`Control group ${digit} set (${this.selection.length} selected).`, "system");
    this.audio.playAck("select");
  }

  /** 1-9: select the control group. */
  recallGroup(digit: number): void {
    const group = this.groups.get(digit);
    if (!group || group.length === 0) return;
    this.selection.length = 0;
    for (const item of group) {
      if (item.alive && (item instanceof Unit ? item.garrisonedIn === null : true)) this.selection.push(item);
    }
    this.refreshSelection();
    if (this.selection.length > 0) {
      this.audio.playAck("select");
      const first = this.selection[0];
      if (first) this.view.cameraRig.focusOn(first.x, first.z);
    }
  }

  /** H: select the next idle worker and focus the camera on it. */
  nextIdleWorker(): void {
    const idle = this.sim.units.filter((u) => u.owner === 0 && u.alive && u.def.role === "worker" && u.state === "idle");
    if (idle.length === 0) return;
    this.idleWorkerIndex = (this.idleWorkerIndex + 1) % idle.length;
    const unit = idle[this.idleWorkerIndex]!;
    this.selection.length = 0;
    this.selection.push(unit);
    this.refreshSelection();
    this.view.cameraRig.focusOn(unit.x, unit.z);
    this.audio.playAck("select");
  }

  /** .: select the next idle soldier. */
  nextIdleSoldier(): void {
    const idle = this.sim.units.filter(
      (u) => u.owner === 0 && u.alive && u.def.attack && u.def.role !== "worker" && u.def.role !== "animal" && u.state === "idle",
    );
    if (idle.length === 0) return;
    this.idleSoldierIndex = (this.idleSoldierIndex + 1) % idle.length;
    const unit = idle[this.idleSoldierIndex]!;
    this.selection.length = 0;
    this.selection.push(unit);
    this.refreshSelection();
    this.view.cameraRig.focusOn(unit.x, unit.z);
    this.audio.playAck("select");
  }

  /** Delete: remove the player's own selected units and buildings. */
  deleteSelection(): void {
    const own = this.selection.filter((s) => s.owner === 0);
    if (own.length === 0) return;
    const removed = this.sim.deleteOrder(own);
    if (removed > 0) {
      this.selection.length = 0;
      this.refreshSelection();
      this.audio.playAck("error");
      this.hud.addChatMessage(`Deleted ${removed} of your own.`, "system");
    }
  }

  /** Tab: the score and objectives screen. */
  toggleScore(): void {
    if (this.hud.isScoreOpen) {
      this.hud.hideScore();
      return;
    }
    const rows: (string | number)[][] = [];
    for (const player of this.sim.players) {
      const units = this.sim.units.filter((u) => u.owner === player.id && u.alive && u.def.role !== "animal").length;
      const buildings = this.sim.buildings.filter((b) => b.owner === player.id && b.alive).length;
      rows.push([
        player.name,
        player.age,
        Math.floor(player.resources.food),
        Math.floor(player.resources.wood),
        Math.floor(player.resources.gold),
        Math.floor(player.resources.favor),
        units,
        buildings,
        Math.round(scoreOf(this.sim, player.id)),
      ]);
    }
    this.hud.showScore(rows, objectiveLines(this.setup));
    this.audio.playClick();
  }

  /** Esc: pause menu (input.ts decides when to call this). */
  togglePause(): void {
    if (this.hud.isPauseOpen) {
      this.paused = false;
      this.hud.hidePause();
      return;
    }
    if (this.hud.isScoreOpen || this.hud.isHelpOpen || this.hud.isHotkeysOpen || this.hud.isSaveLoadOpen) return;
    this.paused = true;
    const player = this.sim.player(0);
    this.hud.showPause(player.cheatsAllowed, this.view.currentQuality);
  }

  /** Re-opens the pause menu overlay, e.g. after a sub-screen opened from it is closed. */
  showPauseMenu(): void {
    this.paused = true;
    const player = this.sim.player(0);
    this.hud.showPause(player.cheatsAllowed, this.view.currentQuality);
  }

  // ---- The loop -------------------------------------------------

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.frameHandle = requestAnimationFrame(this.frame);

    const deltaSeconds = Math.min((now - this.lastFrameTime) / 1000, 0.25);
    this.lastFrameTime = now;
    this.frameStats.record(deltaSeconds * 1000);
    this.timeSeconds += deltaSeconds;

    // 1. The rules: a fixed number of steps for the time that has passed (none while paused).
    if (!this.paused) {
      const ticks = this.clock.advance(deltaSeconds * this.speedMultiplier);
      for (let i = 0; i < ticks; i++) this.tick();
      this.updateQueueInfo();
    }

    // 2. The picture.
    this.view.update(deltaSeconds, this.timeSeconds);
    this.unitsView.update(this.clock.alpha, this.timeSeconds);
    this.buildingsView.update(this.cameraYaw());
    this.effectsView.update(this.timeSeconds);
    // God-power events become light and sound.
    for (const event of this.sim.powerEvents.splice(0)) {
      if (event.kind === "age-up") this.openGodChoice();
      else {
        this.effectsView.spawn(event, this.timeSeconds);
        this.audio.playPower(event.kind);
      }
    }
    this.unitsView.setSelected(this.selectedUnits());
    this.buildingsView.setSelected(this.selectedBuildings());
    this.view.render();

    // 2b. Battle music while fighting, hit sounds, sparks and warnings on strikes.
    const inBattle = this.sim.currentTick - this.sim.lastCombatTick < 20 * 6;
    if (inBattle !== this.battleMode) {
      this.battleMode = inBattle;
      this.audio.startMusic(inBattle ? "battle" : "calm");
    }
    const hits = this.sim.hitEvents.splice(0);
    if (hits.length > 0) {
      this.audio.playHit();
      for (const hit of hits) {
        this.unitsView.addHitSpark(hit.x, hit.z, this.timeSeconds, hit.ranged);
        if (hit.owner === 0) this.warnUnderAttack(hit.name);
      }
    }

    // 3. HUD: frame rate, the top bar and the minimap.
    this.sinceFrameRateRefresh += deltaSeconds;
    if (this.sinceFrameRateRefresh >= FRAME_RATE_REFRESH_SECONDS) {
      this.sinceFrameRateRefresh = 0;
      this.hud.setFrameRate(this.frameStats.fps(), this.frameStats.worstFrameMs());
      const player = this.sim.player(0);
      this.hud.setTopBar({
        food: player.resources.food,
        wood: player.resources.wood,
        gold: player.resources.gold,
        favor: player.resources.favor,
        pop: this.sim.popUsed(0),
        popCap: this.sim.popCap(0),
        age: player.age,
      });
      this.refreshCommandAffordability();
      this.refreshSelectionText();
      this.minimap?.draw(this.timeSeconds, this.view.cameraRig, player.explored);
    }
  };

  private readonly cameraForward = new Vector3();

  private cameraYaw(): number {
    const camera = this.view.cameraRig.camera;
    camera.getWorldDirection(this.cameraForward);
    return Math.atan2(this.cameraForward.x, this.cameraForward.z);
  }

  /** One step of the game rules. */
  private tick(): void {
    for (const hook of this.preTickHooks) hook();
    this.sim.tick(this.clock.tickSeconds);
    for (const ai of this.ais) {
      ai.tick(this.sim, this.clock.tickSeconds);
      ai.defend(this.sim);
    }
    this.checkVictory();
    for (const hook of this.tickHooks) hook();
    // Hide props whose resources ran out (chopped trees, mined-out mines, caught fish).
    for (const prop of this.sim.props) {
      if (prop.resource !== null && prop.amount <= 0 && !hiddenProps.has(prop)) {
        hiddenProps.add(prop);
        this.view.props.setPropHidden(prop);
      }
    }
    // Fish schools that recovered become visible again.
    for (const prop of this.sim.propRespawned.splice(0)) {
      hiddenProps.delete(prop);
      this.view.props.setPropVisible(prop);
    }
  }
}

/** Props already hidden this session. */
const hiddenProps = new WeakSet<object>();

function unitDefName(id: string): string {
  return unitDef(id).name;
}

/** "40 food + 20 wood" style cost text for command buttons. */
function formatCost(cost: { food?: number; wood?: number; gold?: number; favor?: number }): string {
  const parts: string[] = [];
  if (cost.food) parts.push(`${cost.food} food`);
  if (cost.wood) parts.push(`${cost.wood} wood`);
  if (cost.gold) parts.push(`${cost.gold} gold`);
  if (cost.favor) parts.push(`${cost.favor} favor`);
  return parts.join(" + ");
}
