/**
 * The game loop and the player's orders: selection, building placement,
 * gather/build/move commands, cheat codes, and the HUD panels.
 * The rules run in fixed steps; the picture is drawn once per animation frame.
 */
import { Vector3 } from "three";
import { cheatDef } from "../data/cheats";
import { buildingDef, type BuildingDef } from "../data/buildings";
import { culture } from "../data/cultures";
import { godOfMythUnit, minorGod, minorGodChoices } from "../data/gods";
import { allPowers, godPower } from "../data/powers";
import { unitDef } from "../data/units";
import { objectiveLines, remainingEnemies, scoreOf, VictoryTracker } from "../sim/victory";
import { technologiesFor, technology } from "../data/technologies";
import { relicDef } from "../data/relics";
import { MARKET_RESOURCES, MARKET_TRADE_AMOUNT } from "../data/trade";
import type { GameSetup } from "../data/setup";
import type { EffectsView } from "../render/EffectsView";
import { ComputerPlayer } from "../ai/ai";
import type { AudioEngine } from "../audio/AudioEngine";
import { FixedStepClock, FrameStats } from "./time";
import type { ClickHit, InputHandlers } from "./input";
import { HotkeyMap } from "./hotkeys";
import type { BuiltMatch } from "./match";
import type { CommandButton, Hud } from "../ui/hud";
import { cursorCss } from "../ui/cursors";
import type { Minimap } from "../ui/minimap";
import type { WorldView } from "../render/WorldView";
import type { UnitsView } from "../render/UnitsView";
import type { BuildingsView } from "../render/BuildingsView";
import { AGES, AGE_COSTS, Building, Unit, World, type FormationKind, type Stance } from "../sim/world";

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
  /** Cinematic camera track playing out (trigger-authored paths). */
  private cameraTrack: { x: number; z: number }[] = [];
  private cameraTrackIndex = 0;
  private cameraTrackTimer = 0;
  private speedMultiplier = 1;
  private lightingMode = 0;
  private battleMode = false;
  /** Seconds before another "under attack" warning is allowed. */
  private nextUnderAttackAlert = 0;
  /** The god power waiting for a target click, or null. */
  powerTargeting: string | null = null;
  /** How many god-power slots the top bar has: major god + three minor gods. */
  static readonly POWER_SLOTS = 4;
  /** Pandora's Box picker state: open, the powers on offer, the swap pick. */
  private pandoraOpen = false;
  private pandoraRoll: string[] = [];
  private pandoraSwapFor: string | null = null;
  private pausedBeforePandora = false;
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
  /** True in a campaign mission (CHANNEL SURFING skips to the next mission). */
  campaignMode = false;
  /** Called when the match ends; return true to suppress the built-in end screen. */
  onGameEnd: ((won: boolean, message: string) => boolean) | null = null;
  /** Extra per-tick hooks (the campaign runner uses this). */
  readonly tickHooks: (() => void)[] = [];
  /** Hooks that run before each rules step (replays apply recorded actions here). */
  readonly preTickHooks: (() => void)[] = [];
  /** Scenario-trigger dialogue, wired by main to the campaign dialogue box. */
  onTriggerDialogue: ((speaker: string, text: string) => void) | null = null;
  /** Scenario-trigger objective updates, wired by main to the objectives panel. */
  onTriggerObjective: ((text: string) => void) | null = null;
  /** True while watching a replay: input handlers are disabled. */
  replayMode = false;

  private running = false;
  /** Building count last lifted into the terrain mesh (see frame()). */
  private knownBuildingCount = -1;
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
    // A short how-to for the opening minutes (the log starts clean each match,
    // so restarting a game does not stack another copy of the hints).
    this.hud.clearChat();
    this.hud.addChatMessage("Select a villager and build a Barracks to train soldiers.", "system");
    this.hud.addChatMessage("Select units, then right-click an enemy to attack it.", "system");
    // The major god's power is ready from the first tick: show its button.
    this.renderPowerBar();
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
      // Re-render after the cast so a spent power greys out at once (the
      // render above only cleared the targeting highlight).
      this.renderPowerBar();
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
    const units = this.selectedUnits().filter((u) => u.alive && !u.def.wild && u.garrisonedIn === null);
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

    // A half-built building of ours under the cursor: workers finish it. This
    // comes before garrisoning, because a Town Center can hold troops *and*
    // needs building, and a right click on a fresh foundation must build it.
    const foundation =
      hit.building && hit.building.owner === 0 && !hit.building.complete
        ? hit.building
        : hit.ground
          ? this.sim.buildingAt(hit.ground.x, hit.ground.z)
          : null;
    const ownFoundation = foundation && foundation.owner === 0 && foundation.alive && !foundation.complete ? foundation : null;
    if (ownFoundation && units.some((u) => u.def.role === "worker")) {
      if (this.sim.buildOrder(units, ownFoundation) > 0) {
        this.unitsView.addMarker(ownFoundation.x, ownFoundation.z, this.timeSeconds);
        this.audio.playAck("move");
        return;
      }
    }

    // Right-clicking our own Temple sends villagers to worship there: Greek
    // favour is earned by prayer, not by an idle temple trickle.
    const temple =
      hit.building && hit.building.owner === 0 && hit.building.complete && hit.building.def.id.endsWith("-temple")
        ? hit.building
        : null;
    if (temple && (this.sim.player(0).culture === "greek" || this.sim.player(0).culture === "chinese" || this.sim.player(0).culture === "japanese") && units.some((u) => u.def.role === "worker")) {
      if (this.sim.worshipOrder(units, temple) > 0) {
        this.unitsView.addMarker(temple.x, temple.z, this.timeSeconds);
        this.audio.playAck("move");
        this.refreshSelection();
        return;
      }
    }

    // Right-clicking a friendly Market sends caravans onto a trade route to it.
    const marketTarget =
      hit.building && hit.building.complete && this.sim.isMarket(hit.building) && hit.building.owner === 0
        ? hit.building
        : null;
    const caravans = units.filter((u) => this.sim.isCaravan(u));
    if (marketTarget && caravans.length > 0) {
      if (this.sim.tradeOrder(caravans, marketTarget) > 0) {
        this.unitsView.addMarker(marketTarget.x, marketTarget.z, this.timeSeconds);
        this.audio.playAck("move");
        this.refreshSelection();
        return;
      }
    }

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
      hit.otherUnit && hit.otherUnit.alive && hit.otherUnit.def.wild && hit.otherUnit.garrisonedIn === null
        ? hit.otherUnit
        : hit.ground
          ? this.sim.units.find(
              (u) => u.alive && u.def.wild && Math.hypot(u.x - hit.ground!.x, u.z - hit.ground!.z) < 3,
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
    // A group holding one formation keeps its shape on the march.
    const commonFormation =
      units.length > 0 && units.every((u) => u.formation === units[0]!.formation)
        ? (units[0]!.formation ?? undefined)
        : undefined;
    // Ctrl + right click sends them there with their weapons out: they fight
    // whatever they meet on the way and then carry on to the spot.
    if (hit.forceAttackMove && units.some((u) => u.def.attack)) {
      if (this.sim.attackMoveOrder(units, x, z, commonFormation) > 0) {
        this.unitsView.addMarker(x, z, this.timeSeconds, "#ff9a5c");
        this.hud.addChatMessage("Attack-move: they will fight anything they meet on the way.", "system");
        this.audio.playAck("move");
        return;
      }
    }
    // Otherwise: walk or sail there.
    if (this.sim.moveOrder(units, x, z, commonFormation) > 0) {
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

  /**
   * The cursor that tells the player what a click would do at this point: a
   * sword over anything that can be attacked, a hammer over a site to carry on
   * building, a pick over a resource, the plain arrow over empty ground.
   */
  private cursorFor(screenX: number, screenY: number): string {
    if (!this.inputRef) return "default";
    const hit = this.inputRef.hitAt(screenX, screenY, false);
    const units = this.selectedUnits().filter((u) => u.alive);
    const workers = units.filter((u) => u.def.role === "worker");
    const gatherers = units.filter((u) => u.def.role === "worker" || u.def.role === "ship");
    const fighters = units.filter((u) => u.def.attack);
    // Anything hostile that can actually be hit: a sword, or a crossed sword
    // when nothing selected can reach it.
    const attackable = (reachable: boolean): string =>
      fighters.length > 0 && reachable ? cursorCss("attack") : fighters.length > 0 ? cursorCss("forbidden") : "default";
    // A tree, bush, mine or fish school: workers and fishing ships can work it.
    if (hit.prop) {
      const canWork = hit.prop.kind === "fish" ? gatherers.length > 0 : workers.length > 0;
      return canWork ? "grab" : "default";
    }
    if (hit.unit && hit.unit.owner === 0) return "pointer";
    if (hit.building && hit.building.owner === 0) {
      if (hit.building.complete && hit.building.def.id.endsWith("-farm") && workers.length > 0) return "grab";
      if (!hit.building.complete && workers.length > 0) return cursorCss("build");
      return units.length > 0 ? "pointer" : "default";
    }
    if (hit.otherUnit) {
      if (hit.otherUnit.def.wild) return workers.length > 0 ? "grab" : fighters.length > 0 ? cursorCss("attack") : "default";
      // A ship or a flier cannot be reached by a melee unit: show it.
      const reachable = fighters.some((u) => this.sim.canReach(u, hit.otherUnit!));
      return attackable(reachable);
    }
    if (hit.building) return attackable(true);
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
    // Cheat codes are always enabled — in skirmish and mid-campaign alike.
    this.sim.player(0).cheatsAllowed = true;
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
    const cost = this.sim.buildingCostFor(def.id, 0);
    if (!player.canAfford(cost)) {
      this.hud.addChatMessage(`Not enough resources for a ${def.name}.`, "system");
      this.audio.playAck("error");
      return;
    }
    player.spend(cost);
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
      case "DIVINE INTERVENTION": {
        const player = this.sim.player(0);
        const restored = player.powers.filter((id) => player.usedPowers.includes(id));
        player.usedPowers.length = 0;
        this.powerTargeting = null;
        this.renderPowerBar();
        this.hud.addChatMessage(
          restored.length > 0
            ? `The gods relent: ${restored.map((id) => godPower(id).name).join(", ")} ${restored.length === 1 ? "is" : "are"} ready again.`
            : "All your god powers are already ready.",
          "system",
        );
        break;
      }
      case "PANDORAS BOX":
        // Four random powers (any god, any age) to equip into the four
        // god-power slots — chosen by the player in the picker.
        this.openPandoraBox();
        break;
      case "WRATH OF THE GODS": {
        const names: string[] = [];
        for (const id of ["lightning-storm", "earthquake", "meteor", "tornado"]) {
          this.grantPowerReady(id);
          names.push(godPower(id).name);
        }
        this.renderPowerBar();
        this.hud.addChatMessage(`The wrath of the gods: ${names.join(", ")} are ready.`, "system");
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
          if (unit.alive && unit.def.wild) unit.foodAmount = 200;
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

  /** Spawns cheat-code units on the open ground around the player's Town Center. */
  private spawnAtTownCenter(defId: string, owner: number, count: number): void {
    const tc = this.sim.townCenterOf(0);
    if (!tc) return;
    // Clear of the building itself, so a pet never appears half inside a pillar.
    const ring = tc.def.radius + 1.8;
    for (let i = 0; i < count; i++) {
      const base = (i / count) * Math.PI * 2;
      let spot = { x: tc.x + Math.cos(base) * ring, z: tc.z + Math.sin(base) * ring };
      // Walk around the town until a spot is on open ground; the spawner snaps
      // the rest, but a free spot here keeps the pet where the player looks.
      for (let step = 0; step < 12; step++) {
        const angle = base + (step / 12) * Math.PI * 2;
        const x = tc.x + Math.cos(angle) * ring;
        const z = tc.z + Math.sin(angle) * ring;
        if (this.sim.grid.isBlockedWorld(x, z)) continue;
        spot = { x, z };
        break;
      }
      this.sim.spawn(defId, owner, spot.x, spot.z);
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
      if (s.relicId) {
        const relic = relicDef(s.relicId);
        if (relic) lines.push(`Relic: ${relic.name} — ${relic.description}`);
      }
      // A monster's trick is worth knowing about before the fight, not after.
      if (s.def.ability) {
        const ready = s.abilityCooldown <= 0 ? "ready" : `${Math.ceil(s.abilityCooldown)}s`;
        lines.push(`${abilityName(s.def.ability)} (${ready})`);
      }
      if (s.petrified) lines.push("Turned to stone");
      else if (this.sim.isHeld(s)) lines.push("Stunned");
      lines.push(s.state === "gather" ? `Gathering ${s.gatherResource} (${s.carry} carried)` : s.state === "build" ? "Building" : s.state);
      return lines;
    }
    const lines = [s.def.name, `${Math.ceil(s.hp)}/${s.def.hitPoints} hp`, s.complete ? "Ready" : `Under construction: ${Math.round(s.progress * 100)}%`];
    if (s.ritualCharging) {
      lines.push(`Titan ritual: ${Math.round(s.ritualProgress * 100)}% — ${Math.ceil(s.ritualRemaining)}s left`);
    }
    return lines;
  }

  /**
   * Follows the selected unit while it works: hit points and its current job
   * change without the player touching the selection, and a frozen panel reads
   * as a unit that is doing nothing.
   */
  private refreshSelectionText(): void {
    // A selected unit that died must leave the selection, or the panel keeps
    // showing a corpse and its orders go nowhere.
    if (this.selection.some((s) => !s.alive)) {
      const keep = this.selection.filter((s) => s.alive);
      this.selection.length = 0;
      this.selection.push(...keep);
      this.refreshSelection();
      return;
    }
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
    const workers = units.filter((u) => u.def.role === "worker" && !this.sim.isCaravan(u) && u.alive);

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
        const discounted = this.sim.buildingCostFor(item.defId, 0);
        const cost = formatCost(discounted);
        buttons.push({
          id: item.defId,
          label: item.label,
          sub: cost,
          enabled: player.canAfford(discounted),
          onClick: () => this.startPlacement(item.defId),
        });
      }
    }
    // Caravans earn their keep shuttling between markets.
    const caravans = units.filter((u) => this.sim.isCaravan(u));
    if (caravans.length > 0 && buildings.length === 0) {
      const markets = this.sim.buildings.filter(
        (b) => b.alive && b.complete && this.sim.isMarket(b) && this.sim.alliedOwners(0, b.owner),
      ).length;
      buttons.push({
        id: "trade-route",
        label: "Trade route",
        sub: markets >= 2 ? "between markets" : "needs 2 markets",
        enabled: markets >= 2,
        onClick: () => {
          if (this.sim.tradeOrder(caravans) > 0) {
            this.audio.playAck("move");
            this.hud.addChatMessage("Caravan on its route: gold for every completed trip.", "system");
          } else {
            this.audio.playAck("error");
          }
          this.refreshSelection();
        },
      });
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
    // Formation buttons for a proper group: hold a shape while moving and fighting.
    if (military.length >= 2 && buildings.length === 0) {
      const centroid = {
        x: military.reduce((sum, u) => sum + u.x, 0) / military.length,
        z: military.reduce((sum, u) => sum + u.z, 0) / military.length,
      };
      const formationButtons: { id: FormationKind | "none"; label: string; sub: string }[] = [
        { id: "box", label: "Box", sub: "formation" },
        { id: "line", label: "Line", sub: "formation" },
        { id: "wedge", label: "Wedge", sub: "formation" },
        { id: "turtle", label: "Turtle", sub: "shielded" },
        { id: "none", label: "No formation", sub: "loose" },
      ];
      for (const formation of formationButtons) {
        const active = formation.id === "none" ? !military.some((u) => u.formation) : military.some((u) => u.formation === formation.id);
        buttons.push({
          id: `formation-${formation.id}`,
          label: active ? `${formation.label} ✓` : formation.label,
          sub: formation.sub,
          enabled: true,
          onClick: () => {
            if (formation.id === "none") this.sim.moveOrder(military, centroid.x, centroid.z);
            else this.sim.moveOrder(military, centroid.x, centroid.z, formation.id);
            this.audio.playAck("select");
            this.refreshSelection();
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
      // A half-built site offers nothing: its buttons are for what it can do
      // once the workers have finished.
      if (!building.complete) continue;
      if (building.def.trains && building.def.trains.length > 0) {
        const queued = building.trainQueue.reduce<Record<string, number>>((counts, item) => {
          counts[item.unitId] = (counts[item.unitId] ?? 0) + 1;
          return counts;
        }, {});
        for (const unitId of building.def.trains) {
          const def = unitDef(unitId);
          const cost = def.cost ?? { food: 50 };
          const ageLocked = def.minAge !== undefined && AGES.indexOf(player.age) < AGES.indexOf(def.minAge);
          // A myth unit belongs to a minor god; it is listed, but locked, until
          // that god has been chosen.
          const god = unitId === "titan" ? null : godOfMythUnit(unitId);
          const godLocked = god !== null && !player.minorGods.includes(god.id);
          const ritualCharging = unitId === "titan" && building.ritualCharging;
          // Queued units already have population promised to them, so the room
          // left for another one has to leave those out.
          const roomForAnother = this.sim.popUsed(0) + this.sim.queuedPop(0) < this.sim.popCap(0);
          const missing = missingResources(player.resources, cost);
          // Greyed buttons say what is missing instead of just going dark,
          // which is what made "train another one" look broken.
          const sub = ritualCharging
            ? `Ritual: ${Math.ceil(building.ritualRemaining)}s`
            : ageLocked
            ? `Needs the ${def.minAge} age`
            : godLocked
              ? `Needs ${god!.name}`
              : !roomForAnother
                ? "No population left — build a house"
                : missing !== ""
                  ? `Need ${missing}`
                  : formatCost(cost);
          const count = queued[unitId] ?? 0;
          buttons.push({
            id: `train-${unitId}`,
            label: ritualCharging ? `Titan ritual ${Math.round(building.ritualProgress * 100)}%` : count > 0 ? `${def.name} ×${count}` : def.name,
            sub,
            enabled: !ritualCharging && !ageLocked && !godLocked && roomForAnother && missing === "",
            onClick: (shift) => {
              // Shift-click queues five, the way the original game does.
              const wanted = shift ? 5 : 1;
              let trained = 0;
              for (let i = 0; i < wanted; i++) {
                if (!this.sim.train(building, unitId)) break;
                trained++;
              }
              if (trained > 0) {
                this.audio.playAck("select");
                if (unitId === "titan") this.hud.addChatMessage("The Titan Gate begins to charge. A Titan will walk out when it is full.", "system");
                else if (trained > 1) this.hud.addChatMessage(`Queued ${trained} × ${def.name}.`, "system");
              } else if (ageLocked) {
                this.hud.addChatMessage(`A ${def.name} needs the ${def.minAge} age.`, "system");
                this.audio.playAck("error");
              } else if (godLocked) {
                this.hud.addChatMessage(`A ${def.name} comes with ${god!.name}: choose them when you advance an age.`, "system");
                this.audio.playAck("error");
              } else if (!roomForAnother) {
                this.hud.addChatMessage("There is no population left. Build a house.", "system");
                this.audio.playAck("error");
              } else if (missing !== "") {
                this.hud.addChatMessage(`A ${def.name} still needs ${missing}.`, "system");
                this.audio.playAck("error");
              } else {
                this.audio.playAck("error");
              }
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
      }
      // Technologies this building can research: the tower upgrades, the
      // barracks armour and weapon lines, the storehouse gathering line.
      for (const tech of technologiesFor(building.def.id)) {
        const known = this.sim.hasTechnology(0, tech.id);
        const researching = building.researchQueue.some((item) => item.techId === tech.id);
        const ageLocked = AGES.indexOf(player.age) < AGES.indexOf(tech.age);
        const godLockedTech = tech.minorGod !== undefined && !player.minorGods.includes(tech.minorGod);
        const cultureLocked = tech.culture !== undefined && player.culture !== tech.culture;
        // The armory and economy lines run in order, so a button whose turn has
        // not come says which technology it is waiting for.
        const missingFirst = (tech.requires ?? []).find((id) => !this.sim.hasTechnology(0, id));
        const missing = missingResources(player.resources, tech.cost);
        const sub = known
          ? "Researched"
          : researching
            ? "Researching…"
            : ageLocked
              ? `Needs the ${tech.age} age`
              : cultureLocked
                ? `${tech.culture} only`
                : godLockedTech
                  ? `Needs ${minorGod(tech.minorGod!).name}`
                  : missingFirst !== undefined
                ? `Needs ${technology(missingFirst).name}`
                : missing !== ""
                  ? `Need ${missing}`
                  : formatCost(tech.cost);
        buttons.push({
          id: `tech-${tech.id}`,
          label: tech.name,
          sub,
          enabled: !known && !researching && !ageLocked && !godLockedTech && !cultureLocked && missingFirst === undefined && missing === "",
          onClick: () => {
            if (this.sim.research(building, tech.id)) {
              this.audio.playAck("select");
              this.hud.addChatMessage(`Researching ${tech.name}. ${tech.description}`, "system");
            } else {
              this.audio.playAck("error");
            }
            this.refreshSelection();
          },
        });
      }
      // Market exchange: sell a resource for gold, buy one back, or swap two.
      if (this.sim.isMarket(building)) {
        for (const from of MARKET_RESOURCES) {
          for (const to of MARKET_RESOURCES) {
            if (from === to) continue;
            const quote = this.sim.marketQuote(from, to, MARKET_TRADE_AMOUNT);
            const affordable = quote !== null && player.resources[from] >= quote.cost;
            const action = to === "gold" ? "Sell" : from === "gold" ? "Buy" : "Trade";
            const sub = !quote
              ? "No trade"
              : !affordable
                ? `Need ${quote.cost} ${from}`
                : to === "gold"
                  ? `+${quote.received} gold`
                  : from === "gold"
                    ? `-${quote.cost} gold`
                    : `+${quote.received} ${to}`;
            buttons.push({
              id: `market-${from}-${to}`,
              label: `${action} ${MARKET_TRADE_AMOUNT} ${from}`,
              sub,
              enabled: affordable,
              onClick: (shift) => {
                const wanted = shift ? 5 : 1;
                let traded = 0;
                let received = 0;
                for (let i = 0; i < wanted; i++) {
                  const got = this.sim.exchangeAtMarket(building, from, to, MARKET_TRADE_AMOUNT);
                  if (got <= 0) break;
                  traded++;
                  received += got;
                }
                if (traded > 0) {
                  this.audio.playAck("select");
                  this.hud.addChatMessage(`${action === "Sell" ? "Sold" : action === "Buy" ? "Bought" : "Traded"}: −${traded * MARKET_TRADE_AMOUNT} ${from}, +${received} ${to}.`, "system");
                } else {
                  this.audio.playAck("error");
                }
                this.refreshSelection();
              },
            });
          }
        }
      }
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
    const queued = this.selectedBuildings().reduce(
      (total, building) => total + building.trainQueue.length + building.researchQueue.length,
      0,
    );
    const gods = player.minorGods.length;
    return `${Math.floor(resources.food)}|${Math.floor(resources.wood)}|${Math.floor(resources.gold)}|${Math.floor(resources.favor)}|${this.sim.popUsed(0)}|${this.sim.popCap(0)}|${player.age}|${queued}|${player.technologies.length}|${gods}`;
  }

  /** Last queue line written, so the HUD only changes when the countdown does. */
  private lastQueueInfo = "";

  /** Shows the selected building's production queue and its live progress. */
  private updateQueueInfo(): void {
    const ritual = this.selectedBuildings().find((b) => b.ritualCharging);
    if (ritual) {
      const seconds = Math.ceil(ritual.ritualRemaining);
      const key = `ritual:${seconds}`;
      if (key !== this.lastQueueInfo) {
        this.lastQueueInfo = key;
        this.hud.setQueueInfo(`Titan ritual charging: ${seconds}s`, ritual.ritualProgress);
      }
      return;
    }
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

  /**
   * Opens the minor-god choice for the player's new age. The world waits while
   * the cards are up, so an age is never reached without its god power — the
   * choice used to be skippable and the new age then stayed unusable.
   */
  private openGodChoice(): void {
    if (this.godChoiceOpen) return;
    const player = this.sim.player(0);
    // Offer the oldest unchosen age first (a mission starting in the Mythic
    // age queues Classical, then Heroic, then Mythic — see the sim).
    const age = this.sim.pendingGodChoiceAge(0) ?? player.age;
    const choices = minorGodChoices(player.majorGod, age, player.minorGods);
    if (choices.length === 0) return;
    this.godChoiceOpen = true;
    this.pausedBeforeGodChoice = this.paused;
    this.paused = true;
    this.hud.showGodChoice(
      `The ${age} age — choose a minor god`,
      choices.map((god) => ({ id: god.id, name: god.name, description: god.description, power: godPower(god.power).name })),
      (godId) => {
        this.godChoiceOpen = false;
        this.paused = this.pausedBeforeGodChoice;
        this.sim.chooseMinorGod(0, godId);
        const god = minorGod(godId);
        this.hud.addChatMessage(
          `You chose ${god.name}. ${godPower(god.power).name} is ready — click it in the top bar, then click the world.`,
          "system",
        );
        this.renderPowerBar();
        this.refreshSelection();
        this.audio.playPower("age-up");
      },
    );
  }

  /** True while the minor-god cards are up. */
  private godChoiceOpen = false;
  private pausedBeforeGodChoice = false;

  /** Rebuilds the god-power buttons in the top bar (first four powers fill the slots). */
  private renderPowerBar(): void {
    const player = this.sim.player(0);
    this.hud.renderPowerBar(
      player.powers.slice(0, Game.POWER_SLOTS).map((id) => ({
        id,
        name: godPower(id).name,
        available: !player.usedPowers.includes(id),
        targeting: this.powerTargeting === id,
        instant: godPower(id).target === "none",
      })),
      (powerId) => {
        // While Pandora's Box is choosing a swap, a slot click replaces it.
        if (this.pandoraOpen && this.pandoraSwapFor) {
          this.swapPandoraSlot(powerId);
          return;
        }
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

  /** Grants a power ready to cast, evicting the last slot when the four are full. */
  private grantPowerReady(powerId: string): void {
    const player = this.sim.player(0);
    const usedAt = player.usedPowers.indexOf(powerId);
    if (usedAt >= 0) player.usedPowers.splice(usedAt, 1);
    if (player.powers.includes(powerId)) return;
    if (player.powers.length < Game.POWER_SLOTS) {
      player.powers.push(powerId);
      return;
    }
    const evicted = player.powers[Game.POWER_SLOTS - 1]!;
    player.powers[Game.POWER_SLOTS - 1] = powerId;
    const evictedUsedAt = player.usedPowers.indexOf(evicted);
    if (evictedUsedAt >= 0) player.usedPowers.splice(evictedUsedAt, 1);
  }

  /**
   * Opens Pandora's Box: four random distinct powers (any god, any age) to
   * equip into the empty god-power slots — or swap into a full bar. In a
   * replay there is no one to choose, so the grants land directly instead.
   */
  private openPandoraBox(): void {
    if (this.replayMode) {
      const granted = this.rollPandoraPowers();
      for (const id of granted) this.grantPowerReady(id);
      this.renderPowerBar();
      this.hud.addChatMessage(`Pandora's box vents its gifts: ${granted.map((id) => godPower(id).name).join(", ")}.`, "system");
      return;
    }
    if (this.pandoraOpen) return;
    this.pandoraRoll = this.rollPandoraPowers();
    if (this.pandoraRoll.length === 0) {
      this.hud.addChatMessage("Pandora's box is empty: you already hold every power.", "system");
      return;
    }
    this.pandoraOpen = true;
    this.pandoraSwapFor = null;
    this.pausedBeforePandora = this.paused;
    this.paused = true;
    this.renderPandoraBox();
  }

  /** Four distinct random powers the player does not currently hold. */
  private rollPandoraPowers(): string[] {
    const held = new Set(this.sim.player(0).powers);
    const pool = allPowers().map((p) => p.id).filter((id) => !held.has(id));
    const roll: string[] = [];
    while (roll.length < 4 && pool.length > 0) {
      roll.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]!);
    }
    return roll;
  }

  private renderPandoraBox(): void {
    const player = this.sim.player(0);
    const freeSlots = Math.max(0, Game.POWER_SLOTS - player.powers.length);
    const hint = this.pandoraSwapFor
      ? `Click a power in the top bar to replace it with ${godPower(this.pandoraSwapFor).name}.`
      : freeSlots > 0
        ? `${freeSlots} of your 4 god-power slots are free — click a power to equip it.`
        : "Your 4 slots are full — click a power, then click a slotted power to swap it out.";
    this.hud.showPandoraBox(
      this.pandoraRoll.map((id) => ({
        id,
        name: godPower(id).name,
        description: godPower(id).description,
        targeting: godPower(id).target !== "none",
      })),
      hint,
      (powerId) => this.pickPandoraPower(powerId),
      () => this.closePandoraBox(),
    );
  }

  private pickPandoraPower(powerId: string): void {
    const player = this.sim.player(0);
    if (player.powers.length < Game.POWER_SLOTS) {
      player.powers.push(powerId);
      this.pandoraRoll = this.pandoraRoll.filter((id) => id !== powerId);
      this.renderPowerBar();
      this.audio.playPower("age-up");
      if (this.pandoraRoll.length === 0) this.closePandoraBox();
      else this.renderPandoraBox();
      return;
    }
    // No free slot: this power waits while the player picks a slot to swap.
    this.pandoraSwapFor = powerId;
    this.renderPandoraBox();
  }

  /** Replaces the slotted power with the one chosen from Pandora's Box. */
  private swapPandoraSlot(powerId: string): void {
    const incoming = this.pandoraSwapFor;
    if (!incoming) return;
    const player = this.sim.player(0);
    const slot = player.powers.indexOf(powerId);
    if (slot < 0 || slot >= Game.POWER_SLOTS) return;
    const evicted = player.powers[slot]!;
    player.powers[slot] = incoming;
    for (const id of [evicted, incoming]) {
      const usedAt = player.usedPowers.indexOf(id);
      if (usedAt >= 0) player.usedPowers.splice(usedAt, 1);
    }
    this.pandoraRoll = this.pandoraRoll.filter((id) => id !== incoming);
    this.pandoraRoll.push(evicted);
    this.pandoraSwapFor = null;
    this.audio.playPower("age-up");
    this.renderPowerBar();
    this.renderPandoraBox();
  }

  private closePandoraBox(): void {
    if (!this.pandoraOpen) return;
    this.pandoraOpen = false;
    this.pandoraSwapFor = null;
    this.pandoraRoll = [];
    this.hud.hidePandoraBox();
    this.paused = this.pausedBeforePandora;
    this.renderPowerBar();
  }

  /** Victory events from the tracker become the end screen. */
  private checkVictory(): void {
    if (this.gameEnded || this.victory.finished) return;
    const events = this.victory.tick(this.sim, this.clock.tickSeconds);
    for (const event of events) {
      if (event.type === "wonder-started") {
        this.hud.addChatMessage(event.message, "system");
      } else if (event.type === "enemy-defeated") {
        this.hud.addChatMessage(event.message, "system");
        this.audio.playPower("age-up");
      } else if (event.type === "win") {
        const humanWon = event.player === 0;
        this.endGame(humanWon, event.message);
      }
    }
  }

  /** True while the player still holds a Town Center. */
  private heldTownCenter = true;

  /**
   * A razed town is a turning point, not a defeat: the player can rebuild on a
   * free settlement spot. Saying so is the difference between a setback and a
   * game that looks broken because nothing happens.
   */
  private checkTownCenter(): void {
    const has = this.sim.buildings.some((b) => b.owner === 0 && b.alive && b.def.roles.includes("settlement"));
    if (has) {
      this.heldTownCenter = true;
      return;
    }
    if (!this.heldTownCenter) return;
    this.heldTownCenter = false;
    const free = this.sim.freeSettlements().length;
    this.hud.addChatMessage(
      free > 0
        ? `Your Town Center has fallen. You are not out of the game: rebuild one on a free settlement spot (${free} left).`
        : "Your Town Center has fallen and every settlement is taken. Raze an enemy Town Center and build on its spot.",
      "system",
    );
    this.hud.pulseUnderAttack();
    this.audio.playPower("curse");
  }

  private endGame(win: boolean, message: string): void {
    this.gameEnded = true;
    // Any overlay left open would stack with the end screen and eat its
    // clicks: the god-choice card used to block the campaign's "Next
    // mission" button, and a pause menu opened at the wrong moment is
    // drawn under the end card with its buttons unreachable.
    this.godChoiceOpen = false;
    this.closePandoraBox();
    this.paused = false;
    this.hud.hideGodChoice();
    this.hud.hidePause();
    this.hud.hideScore();
    this.hud.hideHelp();
    this.hud.hideHotkeys();
    this.hud.hideSaveLoad();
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
    if (this.gameEnded) return;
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
    // The live line comes last: it is the one the player is looking for when
    // the map looks empty but the match has not ended.
    const objectives = [...objectiveLines(this.setup)];
    const live = remainingEnemies(this.sim);
    if (live !== "") objectives.push(live);
    const free = this.sim.freeSettlements().length;
    const mine = this.sim.settlements.filter((spot) => spot.usedBy === 0).length;
    objectives.push(
      `Settlements: you hold ${mine} of ${this.sim.settlements.length}; ${free} free to build a Town Center on.`,
    );
    this.hud.showScore(rows, objectives);
    this.audio.playClick();
  }

  /** Esc: pause menu (input.ts decides when to call this). */
  togglePause(): void {
    // Pandora's Box is modal: Escape closes it instead of opening pause.
    if (this.pandoraOpen) {
      this.closePandoraBox();
      return;
    }
    if (this.hud.isPauseOpen) {
      this.paused = false;
      this.hud.hidePause();
      return;
    }
    // No pause menu over the end screen; "Keep watching" clears gameEnded.
    if (this.gameEnded) return;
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

    // Placing a building flattens its pad in the simulation; lift the change
    // into the visible ground mesh once, on the frame it happens.
    if (this.sim.buildings.length !== this.knownBuildingCount) {
      this.knownBuildingCount = this.sim.buildings.length;
      this.view.terrainMesh.refreshHeights(this.sim.terrain);
    }

    // Cinematic camera tracks visit each authored point in turn.
    if (this.cameraTrack.length > 1) {
      this.cameraTrackTimer += deltaSeconds;
      if (this.cameraTrackTimer > 2.5) {
        this.cameraTrackTimer = 0;
        this.cameraTrackIndex = (this.cameraTrackIndex + 1) % this.cameraTrack.length;
        const point = this.cameraTrack[this.cameraTrackIndex]!;
        this.view.cameraRig.focusOn(point.x, point.z);
      }
    }
    // 2. The picture.
    this.view.update(deltaSeconds, this.timeSeconds);
    this.unitsView.setCameraOrientation(this.view.cameraRig.camera.quaternion);
    this.view.terrainMesh.setFog(this.sim.fog);
    this.unitsView.update(this.clock.alpha, this.timeSeconds);
    this.buildingsView.update(this.cameraYaw());
    this.effectsView.update(this.timeSeconds);
    // God-power events become light and sound.
    for (const event of this.sim.powerEvents.splice(0)) {
      if (event.kind === "age-up") {
        // The light show is everyone's; the god choice is the human's alone.
        this.effectsView.spawn(event, this.timeSeconds);
        this.audio.playPower(event.kind);
        if (event.player === 0) this.openGodChoice();
      } else {
        this.effectsView.spawn(event, this.timeSeconds);
        this.audio.playPower(event.kind);
      }
    }
    // Scenario-trigger events become dialogue, objectives, camera moves
    // and endings.
    for (const event of this.sim.triggerEvents.splice(0)) {
      switch (event.kind) {
        case "dialogue":
          this.onTriggerDialogue?.(event.speaker, event.text);
          break;
        case "chat":
          this.hud.addChatMessage(event.text, "system");
          break;
        case "setObjective":
          this.onTriggerObjective?.(event.text);
          break;
        case "moveCamera":
          this.view.cameraRig.focusOn(event.x, event.z);
          break;
        case "cameraTrack":
          this.cameraTrack = [...event.points];
          this.cameraTrackIndex = 0;
          this.cameraTrackTimer = 0;
          if (this.cameraTrack[0]) this.view.cameraRig.focusOn(this.cameraTrack[0].x, this.cameraTrack[0].z);
          break;
        case "win":
          this.endGame(event.owner === 0, event.owner === 0 ? "The scenario is won." : "The scenario is lost.");
          break;
        case "lose":
          this.endGame(event.owner !== 0, event.owner === 0 ? "The scenario is lost." : "The scenario is won.");
          break;
      }
    }
    // An age whose god was never chosen is offered again, so the new age is
    // never left with no power and no myth units.
    if (!this.paused && !this.godChoiceOpen && this.sim.pendingGodChoice(0)) this.openGodChoice();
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
        this.unitsView.addHit(hit, this.timeSeconds);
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
    this.checkTownCenter();
    for (const hook of this.tickHooks) hook();
    // Hide props whose resources ran out (chopped trees, mined-out mines, caught fish).
    for (const prop of this.sim.props) {
      if ((prop.resource !== null || prop.kind === "relic") && prop.amount <= 0 && !hiddenProps.has(prop)) {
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

/** The name of a monster's special attack, for the selection panel. */
function abilityName(ability: { kind: string; hold?: number; distance?: number }): string {
  switch (ability.kind) {
    case "charge":
      return `Gore: charges and knocks the target back ${ability.distance ?? 0} units`;
    case "throw":
      return `Throw: hurls the target ${ability.distance ?? 0} units away`;
    case "petrify":
      return `Petrify: turns the target to stone for ${ability.hold ?? 0}s`;
    case "stun":
      return `Stun: holds the target for ${ability.hold ?? 0}s`;
    default:
      return ability.kind;
  }
}

/** What a player is short of for a cost, as "30 food + 10 gold", or "". */
function missingResources(have: { food: number; wood: number; gold: number; favor: number }, cost: { food?: number; wood?: number; gold?: number; favor?: number }): string {
  const parts: string[] = [];
  for (const key of ["food", "wood", "gold", "favor"] as const) {
    const needed = (cost[key] ?? 0) - have[key];
    if (needed > 0.5) parts.push(`${Math.ceil(needed)} ${key}`);
  }
  return parts.join(" + ");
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
