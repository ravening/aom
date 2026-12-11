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
import { heightAt, type Prop, type PropKind } from "../sim/terrain";
import { Building, Unit, type World } from "../sim/world";
import type { Hud } from "../ui/hud";
import type { CameraRig } from "../render/CameraRig";
import type { HotkeyMap } from "./hotkeys";

/** What is under a screen point when the player clicks. */
export interface ClickHit {
  screenX: number;
  screenY: number;
  additive: boolean;
  /** Ctrl held: a right click on the ground becomes an attack-move order. */
  forceAttackMove?: boolean;
  /** The player's own unit under the point. */
  unit: Unit | null;
  /** Any other unit under the point (enemy or animal), for attack/gather orders. */
  otherUnit: Unit | null;
  building: Building | null;
  /** A tree, bush, mine or fish school under the point, by its drawn body. */
  prop: Prop | null;
  ground: { x: number; z: number } | null;
}

export interface InputHandlers {
  onLeftClick(hit: ClickHit): void;
  onBoxSelect(box: { minX: number; maxX: number; minZ: number; maxZ: number }, additive: boolean): void;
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
/** How tall each resource prop is drawn, in world units at scale 1. */
const PROP_HEIGHT: Record<PropKind, number> = {
  tree: 4.4,
  pine: 5.6,
  rock: 1.4,
  gold: 1.7,
  berries: 1.3,
  relic: 1.4,
  fish: 0.6,
};

export class Input {
  private readonly cameraRig: CameraRig;
  readonly world: World;
  private readonly hud: Hud;
  private readonly handlers: InputHandlers;
  private readonly hotkeys: HotkeyMap;

  private downX = 0;
  private downY = 0;
  private dragging = false;
  private lastClickTime = 0;
  private lastClickX = 0;
  private lastClickY = 0;

  // Scratch objects, reused so no objects are created per event.
  private readonly ray = new Ray();
  private readonly ndc = new Vector3();
  private readonly groundPoint = new Vector3();
  private readonly projected = new Vector3();
  private readonly projectedTop = new Vector3();

  /** False while watching a replay: orders are ignored, pause/score still work. */
  enabled = true;

  constructor(cameraRig: CameraRig, world: World, hud: Hud, handlers: InputHandlers, hotkeys: HotkeyMap) {
    this.cameraRig = cameraRig;
    this.world = world;
    this.hud = hud;
    this.handlers = handlers;
    this.hotkeys = hotkeys;

    window.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("dblclick", this.onDoubleClick);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("contextmenu", this.onContextMenu);
  }

  detach(): void {
    window.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("dblclick", this.onDoubleClick);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("contextmenu", this.onContextMenu);
  }

  /** True when the key event is aimed at a text field, select or slider. */
  static isFormTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    return (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    );
  }

  /**
   * Suppresses the browser menu over the HUD during play (right-clicking a
   * panel must not pop the menu up over the game). Form fields keep theirs.
   */
  private readonly onContextMenu = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.closest("input, textarea, select")) return;
    if (target.closest("#hud")) event.preventDefault();
  };

  /** Everything under a screen point: the player's unit, a building, and the ground. */
  hitAt(screenX: number, screenY: number, additive: boolean): ClickHit {
    const unit = this.unitAtScreen(screenX, screenY, 0);
    const other = this.anyUnitAtScreen(screenX, screenY);
    const ground = this.groundAtScreen(screenX, screenY);
    const building = ground ? this.world.buildingAt(ground.x, ground.z) : null;
    // A tree's body is picked in screen space: the ground point behind a tall
    // trunk sits well outside the tiny radius a prop is clicked by.
    const prop = this.propAtScreen(screenX, screenY) ?? (ground ? this.world.propAt(ground.x, ground.z) : null);
    return {
      screenX,
      screenY,
      additive,
      unit,
      otherUnit: other && other !== unit ? other : null,
      building,
      prop,
      ground,
    };
  }

  /**
   * The resource prop whose drawn body is under a screen point. Trees, mines and
   * bushes are picked by the shape drawn on screen (trunk and crown), not by the
   * ground point under the pointer, so hovering the leaves of a tall tree still
   * reads as that tree.
   */
  propAtScreen(screenX: number, screenY: number): Prop | null {
    const camera = this.cameraRig.camera;
    let best: Prop | null = null;
    let bestDistance = Infinity;
    for (const prop of this.world.props) {
      if (prop.resource === null || prop.amount <= 0) continue;
      const baseY = heightAt(this.world.terrain, prop.x, prop.z);
      this.projected.set(prop.x, baseY, prop.z).project(camera);
      if (this.projected.z > 1 || this.projected.z < -1) continue;
      const baseX = (this.projected.x * 0.5 + 0.5) * window.innerWidth;
      const basePx = (-this.projected.y * 0.5 + 0.5) * window.innerHeight;
      this.projectedTop.set(prop.x, baseY + PROP_HEIGHT[prop.kind] * prop.scale, prop.z).project(camera);
      if (this.projectedTop.z > 1 || this.projectedTop.z < -1) continue;
      const topX = (this.projectedTop.x * 0.5 + 0.5) * window.innerWidth;
      const topPx = (-this.projectedTop.y * 0.5 + 0.5) * window.innerHeight;
      // A generous band around the drawn body: half its on-screen height, and at
      // least a few pixels so a distant tree can still be clicked.
      const radius = Math.max(14, Math.abs(basePx - topPx) * 0.45);
      if (screenX < Math.min(baseX, topX) - radius || screenX > Math.max(baseX, topX) + radius) continue;
      if (screenY < Math.min(basePx, topPx) - radius || screenY > Math.max(basePx, topPx) + radius) continue;
      const distance = Math.hypot(screenX - (baseX + topX) / 2, screenY - (basePx + topPx) / 2);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = prop;
      }
    }
    return best;
  }

  /** The unit whose marker is closest to a screen point, or null. */
  unitAtScreen(screenX: number, screenY: number, owner: number): Unit | null {
    const camera = this.cameraRig.camera;
    let best: Unit | null = null;
    let bestDistance = PICK_RADIUS_PX;
    for (const unit of this.world.units) {
      if (unit.owner !== owner || !unit.alive) continue;
      // Project the unit's body (about one unit above the ground) to screen space.
      this.projected.set(unit.x, heightAt(this.world.terrain, unit.x, unit.z) + 1, unit.z).project(camera);
      const px = (this.projected.x * 0.5 + 0.5) * window.innerWidth;
      const py = (-this.projected.y * 0.5 + 0.5) * window.innerHeight;
      const distance = Math.hypot(px - screenX, py - screenY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = unit;
      }
    }
    return best;
  }

  /** The enemy or animal unit closest to a screen point (for attack/gather orders). */
  anyUnitAtScreen(screenX: number, screenY: number): Unit | null {
    const camera = this.cameraRig.camera;
    let best: Unit | null = null;
    let bestDistance = PICK_RADIUS_PX + 8;
    for (const unit of this.world.units) {
      if (!unit.alive) continue;
      this.projected.set(unit.x, heightAt(this.world.terrain, unit.x, unit.z) + 1, unit.z).project(camera);
      const px = (this.projected.x * 0.5 + 0.5) * window.innerWidth;
      const py = (-this.projected.y * 0.5 + 0.5) * window.innerHeight;
      const distance = Math.hypot(px - screenX, py - screenY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = unit;
      }
    }
    return best;
  }

  /** All of the owner's units whose markers are on the screen. */
  unitsOnScreen(owner: number): Unit[] {
    const camera = this.cameraRig.camera;
    const result: Unit[] = [];
    for (const unit of this.world.units) {
      if (unit.owner !== owner || !unit.alive) continue;
      this.projected.set(unit.x, heightAt(this.world.terrain, unit.x, unit.z) + 1, unit.z).project(camera);
      if (this.projected.x < -1 || this.projected.x > 1 || this.projected.y < -1 || this.projected.y > 1) continue;
      if (this.projected.z > 1) continue;
      result.push(unit);
    }
    return result;
  }

  /** The ground position under a screen point, found by ray-marching onto the terrain. */
  groundAtScreen(screenX: number, screenY: number): { x: number; z: number } | null {
    const camera = this.cameraRig.camera;
    this.ndc.set((screenX / window.innerWidth) * 2 - 1, -(screenY / window.innerHeight) * 2 + 1, 0.5);
    this.ndc.unproject(camera);
    this.ray.origin.copy(camera.position);
    this.ray.direction.copy(this.ndc).sub(camera.position).normalize();

    // March along the ray until the ground is reached, then refine on the height map.
    let t = 0;
    const step = 2;
    for (let i = 0; i < 400; i++) {
      t += step;
      this.groundPoint.copy(this.ray.origin).addScaledVector(this.ray.direction, t);
      const y = heightAt(this.world.terrain, this.groundPoint.x, this.groundPoint.z);
      if (this.groundPoint.y <= y) break;
    }
    // Refine with a few bisection steps between the last two samples.
    let lo = Math.max(0, t - step);
    let hi = t;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) / 2;
      this.groundPoint.copy(this.ray.origin).addScaledVector(this.ray.direction, mid);
      if (this.groundPoint.y > heightAt(this.world.terrain, this.groundPoint.x, this.groundPoint.z)) lo = mid;
      else hi = mid;
    }
    this.groundPoint.copy(this.ray.origin).addScaledVector(this.ray.direction, (lo + hi) / 2);
    return { x: this.groundPoint.x, z: this.groundPoint.z };
  }

  /** World-space corners of a screen-space box. */
  boxToWorld(x0: number, y0: number, x1: number, y1: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
    const points = [
      this.groundAtScreen(Math.min(x0, x1), Math.min(y0, y1)),
      this.groundAtScreen(Math.max(x0, x1), Math.max(y0, y1)),
      this.groundAtScreen(Math.min(x0, x1), Math.max(y0, y1)),
      this.groundAtScreen(Math.max(x0, x1), Math.min(y0, y1)),
    ];
    const xs = points.filter((p): p is { x: number; z: number } => p !== null).map((p) => p.x);
    const zs = points.filter((p): p is { x: number; z: number } => p !== null).map((p) => p.z);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  }

  /**
   * True when a pointer event landed on the 3D view. Clicks on HUD panels or
   * menus must never reach the game, or pressing a button would also order
   * units (and clear the selection the button was acting on).
   */
  private onGameSurface(event: MouseEvent): boolean {
    // Only the 3D view itself is the game's surface: HUD buttons, menus,
    // minimaps and dialogue boxes keep their clicks.
    return event.target === this.cameraRig.canvasElement;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled) return;
    if (this.hud.isChatOpen) return;
    if (!this.onGameSurface(event)) return;
    if (event.button === 0) {
      this.downX = event.clientX;
      this.downY = event.clientY;
      this.dragging = false;
    } else if (event.button === 2) {
      const hit = this.hitAt(event.clientX, event.clientY, event.shiftKey);
      hit.forceAttackMove = event.ctrlKey || event.metaKey;
      this.handlers.onRightClick(hit);
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.enabled) return;
    // Hover only means something over the 3D view; a drag that started there
    // keeps updating even when the pointer crosses a panel.
    if (this.onGameSurface(event)) this.handlers.onHover(event.clientX, event.clientY);
    if (this.hud.isChatOpen) return;
    if (this.downX === 0 && this.downY === 0) return;
    if (!this.dragging && Math.hypot(event.clientX - this.downX, event.clientY - this.downY) > DRAG_THRESHOLD_PX) {
      this.dragging = true;
    }
    if (this.dragging) {
      this.hud.showSelectBox(this.downX, this.downY, event.clientX, event.clientY);
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (!this.enabled) return;
    if (event.button !== 0) return;
    const wasDragging = this.dragging;
    const startX = this.downX;
    const startY = this.downY;
    this.downX = 0;
    this.downY = 0;
    this.dragging = false;
    this.hud.hideSelectBox();
    if (this.hud.isChatOpen) return;
    // A press that began on the 3D view still ends as a selection even if the
    // pointer finishes its drag over a panel.
    if (!wasDragging && !this.onGameSurface(event)) return;

    if (wasDragging) {
      this.handlers.onBoxSelect(this.boxToWorld(startX, startY, event.clientX, event.clientY), event.shiftKey);
      return;
    }

    const now = performance.now();
    const isDouble = now - this.lastClickTime < 350 && Math.hypot(event.clientX - this.lastClickX, event.clientY - this.lastClickY) < 8;
    this.lastClickTime = now;
    this.lastClickX = event.clientX;
    this.lastClickY = event.clientY;
    if (isDouble) return; // handled by dblclick

    this.handlers.onLeftClick(this.hitAt(event.clientX, event.clientY, event.shiftKey));
  };

  private readonly onDoubleClick = (event: MouseEvent): void => {
    if (!this.enabled) return;
    if (this.hud.isChatOpen) return;
    if (!this.onGameSurface(event)) return;
    this.handlers.onDoubleClick(this.hitAt(event.clientX, event.clientY, event.shiftKey));
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const hk = this.hotkeys;
    // While the chat box is open the only game key that matters is Escape,
    // which closes it (the chat input also handles Escape itself; this covers
    // the case where focus has moved to another control while chat is open,
    // which used to trap the keyboard with no way out).
    if (this.hud.isChatOpen) {
      if (hk.matches("pause", event)) {
        event.preventDefault();
        this.hud.closeChat();
      }
      return;
    }
    // Keys typed into a form control (save-name box, settings selects and
    // sliders, lobby/editor fields) belong to that control: letters must not
    // jump a focused <select> to another option or fire game hotkeys behind
    // an overlay. Escape still toggles the pause menu.
    if (Input.isFormTarget(event)) {
      if (hk.matches("pause", event)) this.handlers.onTogglePause();
      return;
    }
    // In a replay only pause and score stay live.
    if (!this.enabled && !hk.matches("pause", event) && !hk.matches("score", event)) return;

    if (hk.matches("chat", event)) {
      event.preventDefault();
      this.hud.openChat();
      return;
    }
    if (hk.matches("pause", event)) {
      this.handlers.onTogglePause();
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
