/**
 * Draws every unit: one instanced mesh per unit model and layer, so hundreds of
 * units take only a few drawing calls. Also draws the selection rings under
 * selected units and the fading rings that mark move orders on the ground.
 *
 * Unit positions are read from the simulation and smoothed between ticks with
 * the clock's alpha, so movement looks continuous at any frame rate. No objects
 * are created per frame.
 */
import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  RingGeometry,
  Scene,
  Vector3,
} from "three";
import { heightAt } from "../sim/terrain";
import { Unit, type World } from "../sim/world";
import { buildUnitModels, type UnitModels } from "./models/units";

/** Colours for the players. Owner 0 is the human player. */
export const PLAYER_COLORS: readonly Color[] = [
  new Color("#3f6fe0"),
  new Color("#c93b3b"),
  new Color("#3fa04a"),
  new Color("#c9a13b"),
  new Color("#8a4fc9"),
  new Color("#c96a2b"),
  new Color("#3bb5b0"),
  new Color("#c95f9b"),
];

const MAX_UNITS_PER_MODEL = 600;
/** Radius of the selection ring relative to the unit. */
const RING_SCALE = 1.6;
/** Initial number of selection rings; grows on demand in setSelected. */
const INITIAL_RING_CAPACITY = 64;

interface UnitSlot {
  unit: Unit;
  index: number;
  /** The model the slot was assigned for (a goat-ified unit changes model). */
  model: string;
}

interface Marker {
  mesh: Mesh;
  born: number;
}

const MARKER_LIFE_SECONDS = 0.9;

export class UnitsView {
  readonly root: Object3D = new Object3D();
  private readonly world: World;
  private readonly models: UnitModels;
  private readonly bodyMeshes = new Map<string, InstancedMesh>();
  private readonly accentMeshes = new Map<string, InstancedMesh>();
  private readonly slots = new Map<number, UnitSlot>();
  private readonly freeSlots = new Map<string, number[]>();
  private readonly bodyMaterial: MeshStandardMaterial;
  private readonly accentMaterial: MeshStandardMaterial;
  private ringMesh: InstancedMesh;
  private ringCapacity = INITIAL_RING_CAPACITY;
  private selectedUnits: readonly Unit[] = [];
  private readonly markerPool: Mesh[] = [];
  private readonly markers: Marker[] = [];

  // Scratch objects reused every frame.
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly matrix = new Matrix4();
  private readonly tiltMatrix = new Matrix4();
  private readonly up = new Vector3(0, 1, 0);

  constructor(scene: Scene, world: World) {
    this.world = world;
    this.root.name = "units";
    this.models = buildUnitModels();

    this.bodyMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 });
    this.accentMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
    const bodyMaterial = this.bodyMaterial;
    const accentMaterial = this.accentMaterial;

    for (const [modelName, model] of Object.entries(this.models)) {
      const body = new InstancedMesh(model.body, bodyMaterial, MAX_UNITS_PER_MODEL);
      body.name = `unit-${modelName}-body`;
      body.castShadow = true;
      body.receiveShadow = true;
      body.instanceMatrix.setUsage(DynamicDrawUsage);
      body.count = 0;
      body.frustumCulled = false;
      const accent = new InstancedMesh(model.accent, accentMaterial, MAX_UNITS_PER_MODEL);
      accent.name = `unit-${modelName}-accent`;
      accent.castShadow = true;
      accent.instanceMatrix.setUsage(DynamicDrawUsage);
      accent.count = 0;
      accent.frustumCulled = false;
      this.bodyMeshes.set(modelName, body);
      this.accentMeshes.set(modelName, accent);
      this.freeSlots.set(modelName, Array.from({ length: MAX_UNITS_PER_MODEL }, (_, i) => MAX_UNITS_PER_MODEL - 1 - i));
      this.root.add(body);
      this.root.add(accent);
    }

    // Selection rings: one flat ring per selected unit.
    this.ringMesh = this.buildRingMesh(INITIAL_RING_CAPACITY);

    // Move-order markers: a pool of flat rings that grow and fade.
    const markerGeometry = new RingGeometry(0.7, 1, 24);
    markerGeometry.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const mesh = new Mesh(
        markerGeometry,
        new MeshBasicMaterial({ color: new Color("#ffe9a8"), transparent: true, opacity: 0, depthWrite: false }),
      );
      mesh.visible = false;
      mesh.name = `move-marker-${i}`;
      this.markerPool.push(mesh);
      this.root.add(mesh);
    }

    scene.add(this.root);
  }

  /** Adds a fading ring at a ground point, marking a move order. */
  addMarker(x: number, z: number, timeSeconds: number, color = "#ffe9a8"): void {
    let mesh = this.markerPool.find((m) => !m.visible);
    if (!mesh) mesh = this.markerPool[0]!;
    mesh.position.set(x, heightAt(this.world.terrain, x, z) + 0.12, z);
    mesh.visible = true;
    const material = mesh.material as MeshBasicMaterial;
    material.color.set(color);
    material.opacity = 0.95;
    mesh.scale.setScalar(0.6);
    this.markers.push({ mesh, born: timeSeconds });
  }

  /** A quick red flash where a hit landed. */
  addHitFlash(x: number, z: number, timeSeconds: number): void {
    this.addMarker(x, z, timeSeconds, "#ff5a3c");
  }

  private buildRingMesh(capacity: number): InstancedMesh {
    const ringGeometry = new RingGeometry(0.85, 1.05, 28);
    ringGeometry.rotateX(-Math.PI / 2);
    const mesh = new InstancedMesh(
      ringGeometry,
      new MeshBasicMaterial({ color: new Color("#7dff6a"), transparent: true, opacity: 0.9, depthWrite: false }),
      capacity,
    );
    mesh.name = "selection-rings";
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Grows the selection ring mesh when more units are selected than it can hold. */
  private ensureRingCapacity(needed: number): void {
    if (needed <= this.ringCapacity) return;
    const capacity = Math.max(needed, this.ringCapacity * 2);
    this.root.remove(this.ringMesh);
    this.ringMesh.dispose();
    this.ringMesh.geometry.dispose();
    (this.ringMesh.material as MeshBasicMaterial).dispose();
    this.ringMesh = this.buildRingMesh(capacity);
    this.ringCapacity = capacity;
  }

  /** Draws rings under the selected units and refreshes every unit's matrix. */
  update(alpha: number, timeSeconds: number): void {
    const terrain = this.world.terrain;

    // Return the slots of dead units so new units can reuse them.
    for (const [id, slot] of this.slots) {
      if (slot.unit.alive && slot.unit.hp > 0) continue;
      this.freeSlots.get(slot.model)?.push(slot.index);
      this.slots.delete(id);
      const body = this.bodyMeshes.get(slot.model);
      const accent = this.accentMeshes.get(slot.model);
      if (body && accent) {
        this.matrix.makeScale(0.001, 0.001, 0.001);
        body.setMatrixAt(slot.index, this.matrix);
        accent.setMatrixAt(slot.index, this.matrix);
      }
    }

    // Assign instance slots to new units; re-slot a unit whose model changed (goat cheat).
    for (const unit of this.world.units) {
      if (!unit.alive || unit.hp <= 0) continue;
      const slot = this.slots.get(unit.id);
      if (slot && slot.model !== unit.def.model) {
        this.freeSlots.get(slot.model)?.push(slot.index);
        this.slots.delete(unit.id);
      }
      if (!this.slots.has(unit.id)) {
        const free = this.freeSlots.get(unit.def.model);
        const body = this.bodyMeshes.get(unit.def.model);
        const accent = this.accentMeshes.get(unit.def.model);
        if (!free || free.length === 0 || !body || !accent) continue;
        const index = free.pop()!;
        this.slots.set(unit.id, { unit, index, model: unit.def.model });
        body.count = Math.max(body.count, index + 1);
        accent.count = Math.max(accent.count, index + 1);
      }
    }
    for (const { unit, index } of this.slots.values()) {
      const x = unit.prevX + (unit.x - unit.prevX) * alpha;
      const z = unit.prevZ + (unit.z - unit.prevZ) * alpha;
      const moving = unit.moving;
      const bob = moving ? Math.abs(Math.sin(unit.animPhase * 2.2)) * 0.09 : 0;
      const sway = moving ? Math.sin(unit.animPhase * 2.2) * 0.06 : 0;
      // Ships and flying units ride on/above the water, not the sea floor.
      const isShip = unit.def.role === "ship";
      const isFlying = unit.def.flying === true;
      const groundY = isShip
        ? terrain.waterLevel + 0.05 + bob * 0.5
        : isFlying
          ? Math.max(heightAt(terrain, x, z), terrain.waterLevel) + 2.2 + bob
          : heightAt(terrain, x, z) + bob;
      this.position.set(x, groundY, z);
      this.rotation.setFromAxisAngle(this.up, unit.heading + Math.PI);
      // A walking unit rocks slightly side to side; dead or garrisoned units sink to nothing.
      const tilt = moving ? sway : 0;
      const aliveScale = unit.alive && unit.hp > 0 && unit.garrisonedIn === null ? 1 : 0.001;
      this.matrix.compose(this.position, this.rotation, this.scale.set(aliveScale, aliveScale, aliveScale));
      this.matrix.multiply(this.tiltMatrix.makeRotationX(tilt));
      const body = this.bodyMeshes.get(unit.def.model)!;
      const accent = this.accentMeshes.get(unit.def.model)!;
      body.setMatrixAt(index, this.matrix);
      accent.setMatrixAt(index, this.matrix);
      const color = PLAYER_COLORS[unit.owner % PLAYER_COLORS.length]!;
      accent.setColorAt(index, color);
    }
    for (const mesh of this.bodyMeshes.values()) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of this.accentMeshes.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // Selection rings follow the interpolated positions of the selected units.
    const ringCount = Math.min(this.selectedUnits.length, this.ringCapacity);
    this.ringMesh.count = ringCount;
    let ringIndex = 0;
    for (const unit of this.selectedUnits) {
      if (ringIndex >= ringCount) break;
      if (!unit.alive || unit.hp <= 0) continue;
      const rx = unit.prevX + (unit.x - unit.prevX) * alpha;
      const rz = unit.prevZ + (unit.z - unit.prevZ) * alpha;
      const radius = unit.radius * RING_SCALE;
      this.position.set(rx, heightAt(terrain, rx, rz) + 0.1, rz);
      this.rotation.identity();
      this.scale.setScalar(radius);
      this.matrix.compose(this.position, this.rotation, this.scale);
      this.ringMesh.setMatrixAt(ringIndex, this.matrix);
      ringIndex++;
    }
    this.ringMesh.instanceMatrix.needsUpdate = true;

    // Move markers grow and fade out.
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const marker = this.markers[i]!;
      const age = timeSeconds - marker.born;
      if (age >= MARKER_LIFE_SECONDS) {
        marker.mesh.visible = false;
        this.markers.splice(i, 1);
        continue;
      }
      const t = age / MARKER_LIFE_SECONDS;
      marker.mesh.scale.setScalar(0.6 + t * 2.2);
      (marker.mesh.material as MeshBasicMaterial).opacity = 0.95 * (1 - t);
    }
  }

  /** Remembers the selected units; update() draws one ring under each of them. */
  setSelected(selected: readonly Unit[]): void {
    this.selectedUnits = selected;
    this.ensureRingCapacity(selected.length);
  }

  dispose(): void {
    for (const mesh of this.bodyMeshes.values()) mesh.dispose();
    for (const mesh of this.accentMeshes.values()) mesh.dispose();
    this.bodyMaterial.dispose();
    this.accentMaterial.dispose();
    this.ringMesh.dispose();
    this.ringMesh.geometry.dispose();
    (this.ringMesh.material as MeshBasicMaterial).dispose();
    for (const mesh of this.markerPool) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    for (const model of Object.values(this.models)) {
      model.body.dispose();
      model.accent.dispose();
    }
  }
}
