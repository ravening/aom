/**
 * Draws every building: one instanced mesh per building model and layer, so all
 * buildings take a handful of drawing calls. Buildings under construction rise
 * out of the ground as they are built; a hit-point bar floats above each one.
 * Also draws selection rings and the see-through ghost used while placing a
 * new building.
 */
import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  Vector3,
} from "three";
import { allBuildingDefs } from "../data/buildings";
import { Building, type World } from "../sim/world";
import { heightAt } from "../sim/terrain";
import { buildBuildingModels, type BuildingModels } from "./models/buildings";
import { PLAYER_COLORS } from "./UnitsView";

const MAX_BUILDINGS_PER_MODEL = 200;
const MAX_BUILDINGS_TOTAL = 800;

interface BuildingSlot {
  building: Building;
  index: number;
}

export class BuildingsView {
  readonly root: Object3D = new Object3D();
  private readonly world: World;
  private readonly models: BuildingModels;
  private readonly bodyMeshes = new Map<string, InstancedMesh>();
  private readonly accentMeshes = new Map<string, InstancedMesh>();
  private readonly slots = new Map<number, BuildingSlot>();
  private readonly freeSlots = new Map<string, number[]>();
  private readonly bodyMaterial: MeshStandardMaterial;
  private readonly accentMaterial: MeshStandardMaterial;
  private readonly ringMaterial: MeshBasicMaterial;
  private readonly barMaterial: MeshBasicMaterial;
  private readonly barBackMaterial: MeshBasicMaterial;
  private readonly ringGeometry: RingGeometry;
  private readonly barGeometry: PlaneGeometry;
  private readonly ghostPlaceholderGeometry: PlaneGeometry;
  private readonly ghostAccentPlaceholderGeometry: PlaneGeometry;
  private readonly ringMesh: InstancedMesh;
  private readonly barMesh: InstancedMesh;
  private readonly barBackMesh: InstancedMesh;
  private readonly ghost: Mesh;
  private readonly ghostAccent: Mesh;
  private ghostModel: string | null = null;
  /** Per-building signature of transform-relevant state, to skip static matrix uploads. */
  private readonly buildingSigs = new Map<number, number>();
  private buildingsDirty = true;

  // Scratch objects reused every frame.
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly matrix = new Matrix4();
  private readonly barOffsetMatrix = new Matrix4();
  private readonly colour = new Color();
  private readonly upAxis = new Vector3(0, 1, 0);

  constructor(scene: Scene, world: World) {
    this.world = world;
    this.root.name = "buildings";
    this.models = buildBuildingModels();

    this.bodyMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 });
    this.accentMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.05 });
    const bodyMaterial = this.bodyMaterial;
    const accentMaterial = this.accentMaterial;

    for (const def of allBuildingDefs()) {
      const model = this.models[def.model];
      if (!model) continue;
      const body = new InstancedMesh(model.body, bodyMaterial, MAX_BUILDINGS_PER_MODEL);
      body.name = `building-${def.id}-body`;
      body.castShadow = true;
      body.receiveShadow = true;
      body.instanceMatrix.setUsage(DynamicDrawUsage);
      body.count = 0;
      body.frustumCulled = false;
      const accent = new InstancedMesh(model.accent, accentMaterial, MAX_BUILDINGS_PER_MODEL);
      accent.name = `building-${def.id}-accent`;
      accent.castShadow = true;
      accent.instanceMatrix.setUsage(DynamicDrawUsage);
      accent.count = 0;
      accent.frustumCulled = false;
      this.bodyMeshes.set(def.id, body);
      this.accentMeshes.set(def.id, accent);
      this.freeSlots.set(
        def.id,
        Array.from({ length: MAX_BUILDINGS_PER_MODEL }, (_, i) => MAX_BUILDINGS_PER_MODEL - 1 - i),
      );
      this.root.add(body);
      this.root.add(accent);
    }

    // Selection rings under selected buildings.
    this.ringGeometry = new RingGeometry(0.88, 1.08, 32);
    this.ringGeometry.rotateX(-Math.PI / 2);
    this.ringMaterial = new MeshBasicMaterial({ color: new Color("#7dff6a"), transparent: true, opacity: 0.9, depthWrite: false });
    this.ringMesh = new InstancedMesh(this.ringGeometry, this.ringMaterial, 32);
    this.ringMesh.name = "building-selection-rings";
    this.ringMesh.count = 0;
    this.ringMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.ringMesh.frustumCulled = false;
    this.root.add(this.ringMesh);

    // Hit-point bars: a dark backing quad and a coloured front quad per building.
    this.barGeometry = new PlaneGeometry(2.4, 0.28);
    this.barBackMaterial = new MeshBasicMaterial({ color: new Color("#20180f"), transparent: true, opacity: 0.75, depthWrite: false });
    this.barMaterial = new MeshBasicMaterial({ vertexColors: false, transparent: true, opacity: 0.95, depthWrite: false });
    this.barBackMesh = new InstancedMesh(this.barGeometry, this.barBackMaterial, MAX_BUILDINGS_TOTAL);
    this.barBackMesh.count = 0;
    this.barBackMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.barBackMesh.frustumCulled = false;
    this.barMesh = new InstancedMesh(this.barGeometry, this.barMaterial, MAX_BUILDINGS_TOTAL);
    this.barMesh.count = 0;
    this.barMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.barMesh.frustumCulled = false;
    this.root.add(this.barBackMesh);
    this.root.add(this.barMesh);

    // The placement ghost: a see-through copy of the model being placed.
    const ghostMaterial = new MeshLambertMaterial({
      color: new Color("#7dff6a"),
      transparent: true,
      opacity: 0.45,
      vertexColors: true,
      depthWrite: false,
    });
    this.ghostPlaceholderGeometry = new PlaneGeometry(1, 1);
    this.ghost = new Mesh(this.ghostPlaceholderGeometry, ghostMaterial);
    this.ghostAccentPlaceholderGeometry = new PlaneGeometry(1, 1);
    this.ghostAccent = new Mesh(this.ghostAccentPlaceholderGeometry, ghostMaterial.clone());
    this.ghost.visible = false;
    this.ghostAccent.visible = false;
    this.root.add(this.ghost);
    this.root.add(this.ghostAccent);

    scene.add(this.root);
  }

  /** Shows the placement ghost for a building model at a ground point. */
  showGhost(modelName: string, x: number, z: number, ok: boolean): void {
    const model = this.models[modelName];
    if (!model) {
      this.hideGhost();
      return;
    }
    // The ghost borrows the model's geometry; only our own placeholder is disposed.
    if (modelName !== this.ghostModel) {
      if (this.ghostModel === null) {
        this.ghostPlaceholderGeometry.dispose();
        this.ghostAccentPlaceholderGeometry.dispose();
      }
      this.ghost.geometry = model.body;
      this.ghostAccent.geometry = model.accent;
      this.ghostModel = modelName;
    }
    (this.ghost.material as MeshLambertMaterial).color.set(ok ? "#7dff6a" : "#ff5a4a");
    (this.ghostAccent.material as MeshLambertMaterial).color.set(ok ? "#7dff6a" : "#ff5a4a");
    const y = heightAt(this.world.terrain, x, z);
    this.ghost.position.set(x, y + 0.05, z);
    this.ghostAccent.position.copy(this.ghost.position);
    this.ghost.visible = true;
    this.ghostAccent.visible = true;
  }

  hideGhost(): void {
    this.ghost.visible = false;
    this.ghostAccent.visible = false;
  }

  /** Refreshes instance slots, matrices, hit-point bars and rings. Bars face the camera yaw. */
  update(cameraYaw: number): void {
    const terrain = this.world.terrain;

    // Return the slots of razed buildings so new ones can reuse them.
    for (const [id, slot] of this.slots) {
      if (slot.building.alive) continue;
      this.freeSlots.get(slot.building.def.id)?.push(slot.index);
      this.slots.delete(id);
      this.buildingSigs.delete(id);
      const body = this.bodyMeshes.get(slot.building.def.id);
      const accent = this.accentMeshes.get(slot.building.def.id);
      if (body && accent) {
        this.matrix.makeScale(0.001, 0.001, 0.001);
        body.setMatrixAt(slot.index, this.matrix);
        accent.setMatrixAt(slot.index, this.matrix);
      }
      this.buildingsDirty = true;
    }

    for (const building of this.world.buildings) {
      if (!building.alive) continue;
      if (!this.slots.has(building.id)) {
        const free = this.freeSlots.get(building.def.id);
        const body = this.bodyMeshes.get(building.def.id);
        const accent = this.accentMeshes.get(building.def.id);
        if (!free || free.length === 0 || !body || !accent) {
          if (free && free.length === 0) console.warn(`BuildingsView: more than ${MAX_BUILDINGS_PER_MODEL} live ${building.def.id} buildings`);
          continue;
        }
        const index = free.pop()!;
        this.slots.set(building.id, { building, index });
        body.count = Math.max(body.count, index + 1);
        accent.count = Math.max(accent.count, index + 1);
        this.buildingsDirty = true;
      }
    }

    let barIndex = 0;
    for (const { building, index } of this.slots.values()) {
      const y = heightAt(terrain, building.x, building.z);
      const rise = building.complete ? 1 : Math.max(0.18, building.progress);
      // Cheap signature of everything that affects the building's instance matrix.
      const sig = (building.alive ? 1 : 0) + (building.complete ? 2 : 0) + building.owner * 4 + Math.round(building.progress * 1000) * 8;
      if (sig !== this.buildingSigs.get(building.id)) {
        this.buildingSigs.set(building.id, sig);
        this.buildingsDirty = true;
        const aliveScale = building.alive ? 1 : 0.001; // razed buildings sink away
        this.position.set(building.x, y, building.z);
        this.rotation.identity();
        this.scale.set(aliveScale, rise * aliveScale, aliveScale);
        // The building grows from the ground, so its base stays planted.
        this.matrix.compose(this.position, this.rotation, this.scale);
        this.bodyMeshes.get(building.def.id)!.setMatrixAt(index, this.matrix);
        this.accentMeshes.get(building.def.id)!.setMatrixAt(index, this.matrix);
        const color = PLAYER_COLORS[building.owner % PLAYER_COLORS.length]!;
        this.accentMeshes.get(building.def.id)!.setColorAt(index, color);
      }

      // Hit-point bar above the building, facing the camera.
      if (building.alive && barIndex < MAX_BUILDINGS_TOTAL) {
        const barY = y + 4.6 * rise + 1.2;
        const hpFraction = Math.min(1, Math.max(0, building.hp / building.def.hitPoints));
        this.rotation.setFromAxisAngle(this.upAxis, cameraYaw);
        this.position.set(building.x, barY, building.z);
        this.scale.set(1, 1, 1);
        this.matrix.compose(this.position, this.rotation, this.scale);
        this.barBackMesh.setMatrixAt(barIndex, this.matrix);
        this.colour.setHSL(0.33 * hpFraction, 0.85, 0.5);
        // Shrink the front quad to the health fraction, anchored at the left edge:
        // M = T(center) * R(yaw) * T(localOffset) * S(hp), so the left edge stays
        // put no matter how the camera yaw rotates the bar.
        const barWidth = Math.max(0.02, hpFraction);
        this.matrix.compose(this.position, this.rotation, this.scale.set(1, 1, 1));
        this.matrix.multiply(this.barOffsetMatrix.makeTranslation(-1.2 * (1 - hpFraction), 0, 0));
        this.matrix.multiply(this.barOffsetMatrix.makeScale(barWidth, 1, 1));
        this.barMesh.setMatrixAt(barIndex, this.matrix);
        this.barMesh.setColorAt(barIndex, this.colour);
        barIndex++;
      }
    }
    this.barBackMesh.count = barIndex;
    this.barMesh.count = barIndex;
    // Stationary buildings do not re-upload their matrices every frame.
    if (this.buildingsDirty) {
      this.buildingsDirty = false;
      for (const mesh of this.bodyMeshes.values()) mesh.instanceMatrix.needsUpdate = true;
      for (const mesh of this.accentMeshes.values()) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    this.barBackMesh.instanceMatrix.needsUpdate = true;
    this.barMesh.instanceMatrix.needsUpdate = true;
    if (this.barMesh.instanceColor) this.barMesh.instanceColor.needsUpdate = true;
    this.ringMesh.instanceMatrix.needsUpdate = true;
  }

  /** Draws one ring under each selected building. */
  setSelected(selected: readonly Building[]): void {
    const count = Math.min(selected.length, 32);
    this.ringMesh.count = count;
    const terrain = this.world.terrain;
    let i = 0;
    for (const building of selected) {
      if (i >= count) break;
      this.position.set(building.x, heightAt(terrain, building.x, building.z) + 0.1, building.z);
      this.rotation.identity();
      this.scale.setScalar(building.def.radius * 1.25);
      this.matrix.compose(this.position, this.rotation, this.scale);
      this.ringMesh.setMatrixAt(i, this.matrix);
      i++;
    }
    this.ringMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of this.bodyMeshes.values()) mesh.dispose();
    for (const mesh of this.accentMeshes.values()) mesh.dispose();
    this.ringMesh.dispose();
    this.barMesh.dispose();
    this.barBackMesh.dispose();
    this.bodyMaterial.dispose();
    this.accentMaterial.dispose();
    this.ringMaterial.dispose();
    this.barMaterial.dispose();
    this.barBackMaterial.dispose();
    this.ringGeometry.dispose();
    this.barGeometry.dispose(); // shared by barMesh and barBackMesh: dispose once
    // The ghost may still reference our placeholder or a borrowed model geometry.
    if (this.ghostModel === null) {
      this.ghostPlaceholderGeometry.dispose();
      this.ghostAccentPlaceholderGeometry.dispose();
    }
    (this.ghost.material as MeshLambertMaterial).dispose();
    (this.ghostAccent.material as MeshLambertMaterial).dispose();
    for (const model of Object.values(this.models)) {
      model.body.dispose();
      model.accent.dispose();
    }
    this.root.removeFromParent();
  }
}
