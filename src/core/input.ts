/**
 * Mouse and keyboard input for playing the game:
 *
 *   Left click            Select a unit or building (or place a building in build mode)
 *   Left drag             Box-select many units and buildings
 *   Shift + click / drag  Add to the current selection
 *   Double-click          Select every unit of the same type on screen
 *   Right click           Context command: gather, build, move (or cancel build mode)
 *   Enter                 Open the chat box, Enter again sends, Escape closes
 *   Escape                Also cancels build placement
 *
 * Picking is done by projecting unit positions to the screen rather than
 * ray-casting the instanced meshes, which is exact and cheap.
 */
import { Ray, Vector3 } from "three";
import { heightAt } from "../sim/terrain";
import { Building, Unit, type World } from "../sim/world";
import type { Hud } from "../ui/hud";
import type { CameraRig } from "../render/CameraRig";
import type { HotkeyMap } from "./hotkeys";

/** What is under a screen point when the player clicks. */
export interface ClickHit {
  screenX: number;
  screenY: number;
  additive: boolean;
  /** The player's own unit under the point. */
  unit: Unit | null;
  /** Any other unit under the point (enemy or animal), for attack/gather orders. */
  otherUnit: Unit | null;
  building: Building | null;
  ground: { x: number; z: number } | null;
}

export interface BoxPick {
  units: Unit[];
  buildings: Building[];
}

export interface InputHandlers {
  onLeftClick(hit: ClickHit): void;
  onBoxSelect(picked: BoxPick, additive: boolean): void;
  onRightClick(hit: ClickHit): void;
  onDoubleClick(hit: ClickHit): void;
  /** The pointer moved; used to move the building-placement ghost. */
  onHover(screenX: number, screenY: number): void;
  /** Escape was pressed. */
  onCancel(): void;
  /** The player sent a chat message (cheat codes included). */
  onChatSubmit(text: string): void;
  // Hotkey actions (milestone 7).
  onGroupAssign(digit: number): void;
  onGroupRecall(digit: number): void;
  onIdleWorker(): void;
  onIdleSoldier(): void;
  onDelete(): void;
  onToggleScore(): void;
  onTogglePause(): void;
}

/** Pixels around a unit's centre that still count as clicking the unit. */
const PICK_RADIUS_PX = 26;
/** Pixels the pointer must move before a press becomes a drag box. */
const DRAG_THRESHOLD_PX = 6;

/** An active left-button gesture on the game canvas. Null when idle. */
interface Gesture {
  pointerId: number;
  x: number;
  y: number;
  dragging: boolean;
}

export class Input {
  private readonly cameraRig: CameraRig;
  private readonly canvas: HTMLCanvasElement;
  readonly world: World;
  private readonly hud: Hud;
  private readonly handlers: InputHandlers;
  private readonly hotkeys: HotkeyMap;

  private gesture: Gesture | null = null;

  // Scratch objects, reused so no objects are created per event.
  private readonly ray = new Ray();
  private readonly ndc = new Vector3();
  private readonly groundPoint = new Vector3();
  private readonly projected = new Vector3();

  /** False while watching a replay: orders are ignored, pause/score still work. */
  enabled = true;

  constructor(canvas: HTMLCanvasElement, cameraRig: CameraRig, world: World, hud: Hud, handlers: InputHandlers, hotkeys: HotkeyMap) {
    this.canvas = canvas;
    this.cameraRig = cameraRig;
    this.world = world;
    this.hud = hud;
    this.handlers = handlers;
    this.hotkeys = hotkeys;

    // Pointer gestures live on the canvas only: clicks on the HUD never
    // become world commands. Keyboard stays on window for global hotkeys.
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerCancel);
    canvas.addEventListener("lostpointercapture", this.onLostCapture);
    canvas.addEventListener("dblclick", this.onDoubleClick);
    canvas.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("blur", this.onWindowBlur);
  }

  detach(): void {
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("lostpointercapture", this.onLostCapture);
    this.canvas.removeEventListener("dblclick", this.onDoubleClick);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("blur", this.onWindowBlur);
  }

  /** Pointer event coordinates in CSS pixels relative to the canvas. */
  private toCanvas(event: PointerEvent | MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  /** Everything under a screen point: the player's unit, a building, and the ground. */
  hitAt(screenX: number, screenY: number, additive: boolean): ClickHit {
    const unit = this.unitAtScreen(screenX, screenY, 0);
    const other = this.anyUnitAtScreen(screenX, screenY);
    const ground = this.groundAtScreen(screenX, screenY);
    const building = ground ? this.world.buildingAt(ground.x, ground.z) : null;
    return {
      screenX,
      screenY,
      additive,
      unit,
      otherUnit: other && other !== unit ? other : null,
      building,
      ground,
    };
  }

  /** Projects a world position to canvas-relative CSS pixels; false when behind the camera. */
  private projectToScreen(wx: number, wy: number, wz: number): { px: number; py: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    this.projected.set(wx, wy, wz).project(this.cameraRig.camera);
    if (this.projected.z > 1) return null; // behind the camera / invalid clip depth
    return {
      px: (this.projected.x * 0.5 + 0.5) * rect.width,
      py: (-this.projected.y * 0.5 + 0.5) * rect.height,
    };
  }

  /** The unit whose marker is closest to a screen point, or null. */
  unitAtScreen(screenX: number, screenY: number, owner: number): Unit | null {
    let best: Unit | null = null;
    let bestDistance = PICK_RADIUS_PX;
    for (const unit of this.world.units) {
      if (unit.owner !== owner || !unit.alive) continue;
      // Project the unit's body (about one unit above the ground) to screen space.
      const p = this.projectToScreen(unit.x, heightAt(this.world.terrain, unit.x, unit.z) + 1, unit.z);
      if (!p) continue;
      const distance = Math.hypot(p.px - screenX, p.py - screenY);
      if (distance < bestDistance || (distance === bestDistance && best !== null && unit.id < best.id)) {
        bestDistance = distance;
        best = unit;
      }
    }
    return best;
  }

  /** The enemy or animal unit closest to a screen point (for attack/gather orders). */
  anyUnitAtScreen(screenX: number, screenY: number): Unit | null {
    let best: Unit | null = null;
    let bestDistance = PICK_RADIUS_PX + 8;
    for (const unit of this.world.units) {
      // Valid context targets only: enemies and huntable animals, never the player's own units.
      if (!unit.alive || (unit.owner === 0 && unit.def.role !== "animal")) continue;
      const p = this.projectToScreen(unit.x, heightAt(this.world.terrain, unit.x, unit.z) + 1, unit.z);
      if (!p) continue;
      const distance = Math.hypot(p.px - screenX, p.py - screenY);
      if (distance < bestDistance || (distance === bestDistance && best !== null && unit.id < best.id)) {
        bestDistance = distance;
        best = unit;
      }
    }
    return best;
  }

  /** All of the owner's units whose markers are on the screen. */
  unitsOnScreen(owner: number): Unit[] {
    const result: Unit[] = [];
    for (const unit of this.world.units) {
      if (unit.owner !== owner || !unit.alive) continue;
      const p = this.projectToScreen(unit.x, heightAt(this.world.terrain, unit.x, unit.z) + 1, unit.z);
      if (!p) continue;
      const rect = this.canvas.getBoundingClientRect();
      if (p.px < 0 || p.px > rect.width || p.py < 0 || p.py > rect.height) continue;
      result.push(unit);
    }
    return result;
  }

  /**
   * The ground position under a canvas point, found by ray-marching onto the
   * terrain. Returns null when the ray never crosses the playable terrain
   * (sky, off-map, or a grazing miss) — callers must not issue commands then.
   */
  groundAtScreen(screenX: number, screenY: number): { x: number; z: number } | null {
    const camera = this.cameraRig.camera;
    const terrain = this.world.terrain;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndc.set((screenX / rect.width) * 2 - 1, -(screenY / rect.height) * 2 + 1, 0.5);
    this.ndc.unproject(camera);
    this.ray.origin.copy(camera.position);
    this.ray.direction.copy(this.ndc).sub(camera.position).normalize();
    if (this.ray.direction.y >= 0) return null; // pointing at the sky

    // March along the ray, staying inside the playable bounds, until the ray
    // crosses below the terrain surface.
    const step = 2;
    let prevT = 0;
    let t = 0;
    let crossed = false;
    for (let i = 0; i < 400; i++) {
      prevT = t;
      t += step;
      this.groundPoint.copy(this.ray.origin).addScaledVector(this.ray.direction, t);
      if (
        this.groundPoint.x < terrain.minX || this.groundPoint.x > terrain.maxX ||
        this.groundPoint.z < terrain.minZ || this.groundPoint.z > terrain.maxZ
      ) return null; // left the map without hitting ground
      if (this.groundPoint.y <= heightAt(terrain, this.groundPoint.x, this.groundPoint.z)) {
        crossed = true;
        break;
      }
    }
    if (!crossed) return null;
    // Refine with bisection between the last above-ground sample and the crossing.
    let lo = prevT;
    let hi = t;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      this.groundPoint.copy(this.ray.origin).addScaledVector(this.ray.direction, mid);
      if (this.groundPoint.y > heightAt(terrain, this.groundPoint.x, this.groundPoint.z)) lo = mid;
      else hi = mid;
    }
    this.groundPoint.copy(this.ray.origin).addScaledVector(this.ray.direction, (lo + hi) / 2);
    return { x: this.groundPoint.x, z: this.groundPoint.z };
  }

  /** Picks the player's units and buildings inside a canvas-space drag rectangle. */
  pickScreenBox(x0: number, y0: number, x1: number, y1: number): BoxPick {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const units: Unit[] = [];
    const buildings: Building[] = [];
    for (const unit of this.world.units) {
      if (unit.owner !== 0 || !unit.alive || unit.garrisonedIn !== null) continue;
      const p = this.projectToScreen(unit.x, heightAt(this.world.terrain, unit.x, unit.z) + 1, unit.z);
      if (!p) continue;
      if (p.px >= minX && p.px <= maxX && p.py >= minY && p.py <= maxY) units.push(unit);
    }
    for (const building of this.world.buildings) {
      if (building.owner !== 0 || !building.alive) continue;
      const p = this.projectToScreen(building.x, heightAt(this.world.terrain, building.x, building.z) + 2, building.z);
      if (!p) continue;
      if (p.px >= minX && p.px <= maxX && p.py >= minY && p.py <= maxY) buildings.push(building);
    }
    return { units, buildings };
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled) return;
    if (this.hud.isChatOpen) return;
    const { x, y } = this.toCanvas(event);
    if (event.button === 0) {
      // Accept the gesture and capture the pointer so a drag can finish off-canvas.
      this.gesture = { pointerId: event.pointerId, x, y, dragging: false };
      this.canvas.setPointerCapture(event.pointerId);
    } else if (event.button === 2) {
      this.handlers.onRightClick(this.hitAt(x, y, event.shiftKey));
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.enabled) return;
    const { x, y } = this.toCanvas(event);
    this.handlers.onHover(x, y);
    if (this.hud.isChatOpen) return;
    const gesture = this.gesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (!gesture.dragging && Math.hypot(x - gesture.x, y - gesture.y) > DRAG_THRESHOLD_PX) {
      gesture.dragging = true;
    }
    if (gesture.dragging) {
      this.hud.showSelectBox(gesture.x, gesture.y, x, y);
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (!this.enabled) return;
    if (this.hud.isChatOpen) return;
    if (event.button !== 0) return;
    const gesture = this.gesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    this.gesture = null;
    this.hud.hideSelectBox();
    const { x, y } = this.toCanvas(event);

    if (gesture.dragging) {
      this.handlers.onBoxSelect(this.pickScreenBox(gesture.x, gesture.y, x, y), event.shiftKey);
      return;
    }
    // A click released over HUD chrome (pointer captured) is not a world command.
    if (document.elementFromPoint(event.clientX, event.clientY) !== this.canvas) return;

    this.handlers.onLeftClick(this.hitAt(x, y, event.shiftKey));
  };

  private readonly onPointerCancel = (): void => {
    this.gesture = null;
    this.hud.hideSelectBox();
  };

  private readonly onLostCapture = (): void => {
    this.gesture = null;
    this.hud.hideSelectBox();
  };

  private readonly onWindowBlur = (): void => {
    this.gesture = null;
    this.hud.hideSelectBox();
  };

  private readonly onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  private readonly onDoubleClick = (event: MouseEvent): void => {
    if (!this.enabled) return;
    if (this.hud.isChatOpen) return;
    const { x, y } = this.toCanvas(event);
    this.handlers.onDoubleClick(this.hitAt(x, y, event.shiftKey));
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.hud.isChatOpen) return; // the chat input handles its own keys
    // Never steal keys from editable UI (chat box, lobby fields, editor).
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
    if (event.repeat) return; // one-shot commands ignore held keys
    const hk = this.hotkeys;
    // In a replay only pause and score stay live.
    if (!this.enabled && !hk.matches("pause", event) && !hk.matches("score", event)) return;

    if (hk.matches("chat", event) && !this.hud.isChatOpen) {
      event.preventDefault();
      this.hud.openChat();
      return;
    }
    if (hk.matches("pause", event)) {
      if (this.hud.isChatOpen) this.hud.closeChat();
      else this.handlers.onTogglePause();
      return;
    }
    if (hk.matches("score", event)) {
      event.preventDefault();
      this.handlers.onToggleScore();
      return;
    }
    if (hk.matches("delete", event)) {
      this.handlers.onDelete();
      return;
    }
    if (hk.matches("idleWorker", event)) {
      this.handlers.onIdleWorker();
      return;
    }
    if (hk.matches("idleSoldier", event)) {
      this.handlers.onIdleSoldier();
      return;
    }
    if (hk.matches("groupAssign", event)) {
      const digit = hk.groupDigit(event);
      if (digit !== null) {
        event.preventDefault();
        this.handlers.onGroupAssign(digit);
      }
      return;
    }
    if (hk.matches("groupRecall", event)) {
      const digit = hk.groupDigit(event);
      if (digit !== null) {
        event.preventDefault();
        this.handlers.onGroupRecall(digit);
      }
      return;
    }
    if (event.key === "Escape") this.handlers.onCancel();
  };
}
