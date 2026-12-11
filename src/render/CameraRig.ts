/**
 * The game camera: it looks at a point on the ground from a chosen angle and distance.
 *
 *   Move       Arrow keys, or pushing against the edge of the window with the pointer
 *   Rotate     Drag with the middle mouse button (or hold Alt and drag)
 *   Zoom       Mouse wheel
 *
 * Movement is eased so the view glides instead of jumping. No objects are created
 * while the camera moves.
 */
import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { heightAt, type Terrain } from "../sim/terrain";

export class CameraRig {
  readonly camera: PerspectiveCamera;

  private readonly terrain: Terrain;
  private readonly element: HTMLElement;

  // Where the player wants the camera to be.
  private goalX = 0;
  private goalZ = 0;
  private goalYaw = 0.6;
  private goalPitch = 0.86;
  private goalDistance = 62;

  // Where the camera is now, moving smoothly towards the goal.
  private x = 0;
  private z = 0;
  private yaw = 0.6;
  private pitch = 0.86;
  private distance = 62;
  private groundHeight = 2;

  private readonly keys = new Set<string>();
  private pointerInside = false;
  private pointerX = 0;
  private pointerY = 0;
  private dragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private zoomDelta = 0;

  /** When true the camera slowly circles on its own (used behind the title screen). */
  autoOrbit = true;

  /** The current distance from the camera to its ground target (for the minimap view rectangle). */
  get viewDistance(): number {
    return this.distance;
  }

  /** The ground point the camera looks at. */
  get targetPoint(): { x: number; z: number } {
    return { x: this.x, z: this.z };
  }

  /** The element the world is drawn into: pointer events on it are game input. */
  get canvasElement(): HTMLElement {
    return this.element;
  }

  private readonly target = new Vector3();
  private readonly position = new Vector3();

  constructor(camera: PerspectiveCamera, terrain: Terrain, element: HTMLElement) {
    this.camera = camera;
    this.terrain = terrain;
    this.element = element;
    this.groundHeight = heightAt(terrain, 0, 0);
    this.update(0);
  }

  /** Starts listening to the keyboard and mouse. */
  attach(): void {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("mouseout", this.onMouseOut);
    window.addEventListener("wheel", this.onWheel, { passive: false });
    this.element.addEventListener("contextmenu", this.onContextMenu);
  }

  /** Stops listening. */
  detach(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("mousedown", this.onMouseDown);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("mouseout", this.onMouseOut);
    window.removeEventListener("wheel", this.onWheel);
    this.element.removeEventListener("contextmenu", this.onContextMenu);
  }

  /** Moves the camera to look at a ground position. */
  focusOn(x: number, z: number): void {
    this.goalX = x;
    this.goalZ = z;
  }

  /** Aims the rig at a shot — distance and pitch (campaign cutscenes use this). */
  setShot(distance: number, pitch: number): void {
    this.goalDistance = MathUtils.clamp(distance, 16, 150);
    this.goalPitch = MathUtils.clamp(pitch, 0.36, 1.36);
  }

  /** Advances the camera by one frame. */
  update(deltaSeconds: number): void {
    const dt = Math.min(deltaSeconds, 0.1);

    if (this.autoOrbit) {
      this.goalYaw += dt * 0.07;
    } else {
      this.applyMovement(dt);
    }

    // Ease every value towards its goal. The further the frame rate, the smaller the step.
    const ease = 1 - Math.exp(-dt * 11);
    this.x = MathUtils.lerp(this.x, this.goalX, ease);
    this.z = MathUtils.lerp(this.z, this.goalZ, ease);
    // Ease the yaw the short way round, so spinning across the ±π seam does
    // not take the camera on a full extra turn.
    const yawDelta = ((this.goalYaw - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.yaw += yawDelta * ease;
    this.pitch = MathUtils.lerp(this.pitch, this.goalPitch, ease);
    this.distance = MathUtils.lerp(this.distance, this.goalDistance, ease);

    const ground = heightAt(this.terrain, this.x, this.z);
    this.groundHeight = MathUtils.lerp(this.groundHeight, Math.max(ground, this.terrain.waterLevel), ease);

    const horizontal = Math.cos(this.pitch) * this.distance;
    this.target.set(this.x, this.groundHeight + 1.2, this.z);
    this.position.set(
      this.x + Math.sin(this.yaw) * horizontal,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.z + Math.cos(this.yaw) * horizontal,
    );

    // Never let the camera sink into a hill.
    const groundBelow = heightAt(this.terrain, this.position.x, this.position.z);
    const lowest = Math.max(groundBelow, this.terrain.waterLevel) + 1.6;
    if (this.position.y < lowest) this.position.y = lowest;

    this.camera.position.copy(this.position);
    this.camera.lookAt(this.target);
  }

  private applyMovement(dt: number): void {
    let forward = 0;
    let sideways = 0;
    if (this.keys.has("ArrowUp")) forward += 1;
    if (this.keys.has("ArrowDown")) forward -= 1;
    if (this.keys.has("ArrowLeft")) sideways -= 1;
    if (this.keys.has("ArrowRight")) sideways += 1;

    // Pushing against the edge of the window also moves the camera.
    if (this.pointerInside && !this.dragging) {
      const edge = 8;
      if (this.pointerX < edge) sideways -= 1;
      else if (this.pointerX > window.innerWidth - edge) sideways += 1;
      if (this.pointerY < edge) forward += 1;
      else if (this.pointerY > window.innerHeight - edge) forward -= 1;
    }

    if (forward !== 0 || sideways !== 0) {
      // Speed grows with the zoomed-out distance, so far views still move quickly.
      const speed = this.distance * 1.25 * dt;
      const length = Math.hypot(forward, sideways) || 1;
      const f = forward / length;
      const s = sideways / length;
      // Forward is the direction from the camera towards the target, flattened on the ground.
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      this.goalX += (-sin * f + cos * s) * speed;
      this.goalZ += (-cos * f - sin * s) * speed;
      this.clampTarget();
    }

    if (this.zoomDelta !== 0) {
      // Wheel down (positive deltaY) zooms out, wheel up zooms in.
      this.goalDistance = MathUtils.clamp(this.goalDistance * Math.exp(this.zoomDelta * 0.0011), 16, 150);
      this.zoomDelta = 0;
    }
  }

  private clampTarget(): void {
    const limit = this.terrain.cells * this.terrain.cellSize * 0.62;
    this.goalX = MathUtils.clamp(this.goalX, -limit, limit);
    this.goalZ = MathUtils.clamp(this.goalZ, -limit, limit);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!event.key.startsWith("Arrow")) return;
    // Arrow keys aimed at a select or slider belong to that control, so the
    // player can still operate the settings menus with the keyboard.
    const target = event.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    this.keys.add(event.key);
    event.preventDefault();
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.dragging = false;
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    this.pointerInside = true;
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    if (this.dragging) {
      const dx = event.clientX - this.lastDragX;
      const dy = event.clientY - this.lastDragY;
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
      this.autoOrbit = false;
      this.goalYaw -= dx * 0.0065;
      this.goalPitch = MathUtils.clamp(this.goalPitch + dy * 0.005, 0.36, 1.36);
    }
  };

  private readonly onMouseDown = (event: MouseEvent): void => {
    const rotateButton = event.button === 1 || (event.button === 0 && event.altKey);
    if (!rotateButton) return;
    this.dragging = true;
    this.lastDragX = event.clientX;
    this.lastDragY = event.clientY;
    event.preventDefault();
  };

  private readonly onMouseUp = (event: MouseEvent): void => {
    if (event.button === 1 || event.button === 0) this.dragging = false;
  };

  private readonly onMouseOut = (event: MouseEvent): void => {
    // The pointer left the window (relatedTarget is null when it does).
    if (!event.relatedTarget) this.pointerInside = false;
  };

  private readonly onWheel = (event: WheelEvent): void => {
    // Wheel over a HUD panel scrolls that panel instead of zooming the camera.
    if (event.target !== this.element) return;
    this.zoomDelta += event.deltaY;
    this.autoOrbit = false;
    event.preventDefault();
  };

  private readonly onContextMenu = (event: Event): void => {
    event.preventDefault();
  };
}
