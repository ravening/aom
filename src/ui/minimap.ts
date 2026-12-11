/**
 * The minimap in the bottom-left corner: a 2D canvas showing the terrain
 * (land, water, forests), resource props, every player's units and buildings
 * in their colour, and the camera's view rectangle. Clicking or dragging on
 * it moves the camera. Unexplored ground is dark unless the map is revealed.
 */
import { heightAt, type Prop } from "../sim/terrain";
import type { World } from "../sim/world";
import type { CameraRig } from "../render/CameraRig";
import { PLAYER_COLORS } from "../render/UnitsView";

export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly world: World;
  private terrainImage: ImageData | null = null;
  private terrainSeed = -1;
  private lastDraw = 0;
  /** Called when the player clicks or drags on the minimap, with world coordinates. */
  onJump: ((x: number, z: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.canvas = canvas;
    this.world = world;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("A 2D canvas could not be created for the minimap.");
    this.context = context;

    let down = false;
    const toWorld = (event: PointerEvent): { x: number; z: number } => {
      const rect = canvas.getBoundingClientRect();
      const fx = (event.clientX - rect.left) / rect.width;
      const fz = (event.clientY - rect.top) / rect.height;
      const terrain = this.world.terrain;
      return { x: terrain.minX + fx * (terrain.maxX - terrain.minX), z: terrain.minZ + fz * (terrain.maxZ - terrain.minZ) };
    };
    canvas.addEventListener("pointerdown", (event) => {
      down = true;
      // Capture failure (no active pointer for this id) must not eat the jump.
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        /* camera jump below still applies */
      }
      const p = toWorld(event);
      this.onJump?.(p.x, p.z);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!down) return;
      const p = toWorld(event);
      this.onJump?.(p.x, p.z);
    });
    canvas.addEventListener("pointerup", () => {
      down = false;
    });
  }

  /** Rebuilds the static terrain picture when the map changes. Call once after the world exists. */
  bakeTerrain(): void {
    const terrain = this.world.terrain;
    const size = this.canvas.width;
    const image = this.context.createImageData(size, size);
    const data = image.data;
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const x = terrain.minX + (px / size) * (terrain.maxX - terrain.minX);
        const z = terrain.minZ + (py / size) * (terrain.maxZ - terrain.minZ);
        const h = heightAt(terrain, x, z);
        let r: number;
        let g: number;
        let b: number;
        if (h < terrain.waterLevel) {
          const depth = Math.min(1, (terrain.waterLevel - h) / 2.5);
          r = 46 + depth * 20;
          g = 96 + depth * 40;
          b = 150 + depth * 60;
        } else if (h < terrain.waterLevel + 0.9) {
          r = 214; g = 196; b = 138;
        } else {
          // Grass to rock by height, like the 3D ground.
          const t = Math.min(1, (h - terrain.waterLevel) / 7);
          r = 96 + t * 60;
          g = 140 - t * 40;
          b = 60 - t * 10;
        }
        const index = (py * size + px) * 4;
        data[index] = r;
        data[index + 1] = g;
        data[index + 2] = b;
        data[index + 3] = 255;
      }
    }
    this.terrainImage = image;
    this.terrainSeed = terrain.cells;
  }

  /** Redraws. Called a few times per second, not every frame. */
  draw(timeSeconds: number, cameraRig: CameraRig, explored: boolean): void {
    if (timeSeconds - this.lastDraw < 0.12) return;
    this.lastDraw = timeSeconds;
    const terrain = this.world.terrain;
    const size = this.canvas.width;
    const ctx = this.context;
    if (this.terrainImage && this.terrainSeed === terrain.cells) {
      ctx.putImageData(this.terrainImage, 0, 0);
    } else {
      this.bakeTerrain();
      if (this.terrainImage) ctx.putImageData(this.terrainImage, 0, 0);
    }
    if (!explored) {
      // Fog of war shading, sampled in blocks (the draw already throttles).
      const fog = this.world.fog;
      const blocks = 40;
      const blockPx = size / blocks;
      const step = Math.max(1, Math.floor(fog.cols / blocks));
      for (let bz = 0; bz < blocks; bz++) {
        for (let bx = 0; bx < blocks; bx++) {
          const state = fog.stateAt(Math.min(fog.cols - 1, bx * step), Math.min(fog.rows - 1, bz * step));
          if (state === 2) continue;
          ctx.fillStyle = state === 1 ? "rgba(0,0,0,0.42)" : "rgba(0,0,0,0.78)";
          ctx.fillRect(bx * blockPx, bz * blockPx, blockPx + 1, blockPx + 1);
        }
      }
    }

    const toPx = (x: number, z: number): [number, number] => [
      ((x - terrain.minX) / (terrain.maxX - terrain.minX)) * size,
      ((z - terrain.minZ) / (terrain.maxZ - terrain.minZ)) * size,
    ];

    // Settlement spots (only where explored).
    ctx.fillStyle = "#e8d9a0";
    for (const spot of this.world.settlements) {
      if (!explored && !this.world.fog.isExploredWorld(spot.x, spot.z)) continue;
      const [px, py] = toPx(spot.x, spot.z);
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }
    // Resource props (only where explored; brighter where currently visible).
    for (const prop of this.world.props as readonly Prop[]) {
      if (!prop.resource || prop.amount <= 0) continue;
      if (!explored && !this.world.fog.isExploredWorld(prop.x, prop.z)) continue;
      const [px, py] = toPx(prop.x, prop.z);
      ctx.fillStyle = prop.resource === "wood" ? "#3f7a30" : prop.resource === "gold" ? "#e0b35a" : "#c0506a";
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
    // Buildings (enemies only where currently visible).
    for (const building of this.world.buildings) {
      if (!building.alive) continue;
      if (!explored && building.owner !== 0 && !this.world.fog.isVisibleWorld(building.x, building.z)) continue;
      const [px, py] = toPx(building.x, building.z);
      const color = PLAYER_COLORS[building.owner % PLAYER_COLORS.length]!;
      ctx.fillStyle = `#${color.getHexString()}`;
      const r = Math.max(2, (building.def.radius / (terrain.maxX - terrain.minX)) * size * 2);
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
    // Units (enemies only where currently visible).
    for (const unit of this.world.units) {
      if (!unit.alive || unit.garrisonedIn !== null) continue;
      if (!explored && unit.owner !== 0 && !this.world.fog.isVisibleWorld(unit.x, unit.z)) continue;
      const [px, py] = toPx(unit.x, unit.z);
      const color = PLAYER_COLORS[unit.owner % PLAYER_COLORS.length]!;
      ctx.fillStyle = `#${color.getHexString()}`;
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
    // Camera view rectangle.
    const target = cameraRig.targetPoint;
    const [cx, cz] = toPx(target.x, target.z);
    const view = (cameraRig.viewDistance * 1.4 / (terrain.maxX - terrain.minX)) * size;
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - view / 2, cz - view / 2, view, view);
  }
}
