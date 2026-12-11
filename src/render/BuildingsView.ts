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
  /** When the building was razed (performance.now()/1000), or 0 while it stands. */
  diedAt: number;
}

export class BuildingsView {
  readonly root: Object3D = new Object3D();
  private readonly world: World;
  private readonly models: BuildingModels;
  private readonly bodyMeshes = new Map<string, InstancedMesh>();
  private readonly accentMeshes = new Map<string, InstancedMesh>();
  private readonly slots = new Map<number, BuildingSlot>();
  private readonly freeSlots = new Map<string, number[]>();
  /** Model heights by building def id, so bars float over each roof. */
  private readonly modelHeights = new Map<string, number>();
  private readonly selectedIds = new Set<number>();
  /** True while the ghost still shows its initial placeholder planes. */
  private ghostOwnsGeometry = true;
  private readonly ringMesh: InstancedMesh;
  private readonly barMesh: InstancedMesh;
  private readonly barBackMesh: InstancedMesh;
  private readonly ghost: Mesh;
  private readonly ghostAccent: Mesh;

  // Scratch objects reused every frame.
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly matrix = new Matrix4();
  private readonly colour = new Color();
  private readonly upAxis = new Vector3(0, 1, 0);

  constructor(scene: Scene, world: World) {
    this.world = world;
    this.root.name = "buildings";
    this.models = buildBuildingModels();

    const bodyMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 });
    const accentMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.05 });

    for (const def of allBuildingDefs()) {
      const model = this.models[def.model];
      if (!model) continue;
      model.body.computeBoundingBox();
      this.modelHeights.set(def.id, model.body.boundingBox!.max.y - model.body.boundingBox!.min.y);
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
    const ringGeometry = new RingGeometry(0.88, 1.08, 32);
    ringGeometry.rotateX(-Math.PI / 2);
    this.ringMesh = new InstancedMesh(
      ringGeometry,
      new MeshBasicMaterial({ color: new Color("#7dff6a"), transparent: true, opacity: 0.9, depthWrite: false }),
      32,
    );
    this.ringMesh.name = "building-selection-rings";
    this.ringMesh.count = 0;
    this.ringMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.ringMesh.frustumCulled = false;
    this.root.add(this.ringMesh);

    // Hit-point bars: a dark backing quad and a coloured front quad per building.
    const barGeometry = new PlaneGeometry(2.4, 0.28);
    this.barBackMesh = new InstancedMesh(
      barGeometry,
      new MeshBasicMaterial({ color: new Color("#20180f"), transparent: true, opacity: 0.75, depthWrite: false }),
      MAX_BUILDINGS_TOTAL,
    );
    this.barBackMesh.count = 0;
    this.barBackMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.barBackMesh.frustumCulled = false;
    this.barMesh = new InstancedMesh(
      barGeometry,
      new MeshBasicMaterial({ vertexColors: false, transparent: true, opacity: 0.95, depthWrite: false }),
      MAX_BUILDINGS_TOTAL,
    );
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
    this.ghost = new Mesh(new PlaneGeometry(1, 1), ghostMaterial);
    this.ghostAccent = new Mesh(new PlaneGeometry(1, 1), ghostMaterial.clone());
    this.ghost.visible = false;
    this.ghostAccent.visible = false;
    this.root.add(this.ghost);
    this.root.add(this.ghostAccent);

    scene.add(this.root);
  }

  /** Shows the placement ghost for a building model at a ground point. */
  showGhost(modelName: string, x: number, z: number, ok: boolean): void {
    const model = this.models[modelName];
    if (!model) return;
    // The ghost borrows the shared model geometry — disposing it here (as this
    // used to) frees the very buffers the instanced buildings are drawn from.
    // Only the initial placeholder planes are ours to dispose, once.
    if (this.ghostOwnsGeometry) {
      this.ghost.geometry.dispose();
      this.ghostAccent.geometry.dispose();
      this.ghostOwnsGeometry = false;
    }
    this.ghost.geometry = model.body;
    this.ghostAccent.geometry = model.accent;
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

  /** How long a razed building takes to collapse into its foundations. */
  private static readonly COLLAPSE_SECONDS = 0.9;

  /** Refreshes instance slots, matrices, hit-point bars and rings. Bars face the camera yaw. */
  update(cameraYaw: number): void {
    const terrain = this.world.terrain;
    const now = performance.now() / 1000;

    for (const building of this.world.buildings) {
      if (!this.slots.has(building.id)) {
        const free = this.freeSlots.get(building.def.id);
        const body = this.bodyMeshes.get(building.def.id);
        const accent = this.accentMeshes.get(building.def.id);
        if (!free || free.length === 0 || !body || !accent) continue;
        const index = free.pop()!;
        this.slots.set(building.id, { building, index, diedAt: building.alive ? 0 : now });
        body.count = Math.max(body.count, index + 1);
        accent.count = Math.max(accent.count, index + 1);
      }
    }

    let barIndex = 0;
    // The bar's local +X in world space for this yaw (see the fill offset below).
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);
    for (const [id, slot] of this.slots) {
      const { building, index } = slot;
      const y = heightAt(terrain, building.x, building.z);
      const rise = building.complete ? 1 : Math.max(0.18, building.progress);
      // A razed building collapses over a moment, then its slot is freed for a
      // future building instead of leaking (and vanishing buildings forever).
      let collapse = 1;
      if (!building.alive) {
        if (slot.diedAt === 0) slot.diedAt = now;
        const t = (now - slot.diedAt) / BuildingsView.COLLAPSE_SECONDS;
        if (t >= 1) {
          this.freeSlots.get(building.def.id)?.push(index);
          this.slots.delete(id);
          this.matrix.makeScale(0.001, 0.001, 0.001);
          this.bodyMeshes.get(building.def.id)?.setMatrixAt(index, this.matrix);
          this.accentMeshes.get(building.def.id)?.setMatrixAt(index, this.matrix);
          continue;
        }
        collapse = Math.max(0.001, 1 - t);
      }
      const fogScale =
        building.owner !== 0 && !this.world.fog.isVisibleWorld(building.x, building.z) ? 0.001 : 1;
      this.position.set(building.x, y - (building.alive ? 0 : (1 - collapse) * 0.4), building.z);
      this.rotation.identity();
      this.scale.set(collapse * fogScale, rise * collapse * fogScale, collapse * fogScale);
      // The building grows from the ground, so its base stays planted.
      this.matrix.compose(this.position, this.rotation, this.scale);
      this.bodyMeshes.get(building.def.id)!.setMatrixAt(index, this.matrix);
      this.accentMeshes.get(building.def.id)!.setMatrixAt(index, this.matrix);
      const color = PLAYER_COLORS[building.owner % PLAYER_COLORS.length]!;
      this.accentMeshes.get(building.def.id)!.setColorAt(index, color);

      // Hit-point bar above the building — only when damaged, under
      // construction, or selected, so healthy towns are not littered with
      // green slabs. The fill anchors along the camera-facing bar's own
      // left edge (its local +X), not along world X.
      const showBar =
        building.alive &&
        fogScale > 0.01 &&
        (building.hp < building.def.hitPoints || !building.complete || this.selectedIds.has(building.id));
      if (showBar && barIndex < MAX_BUILDINGS_TOTAL) {
        const modelHeight = this.modelHeights.get(building.def.id) ?? 4;
        const barY = y + modelHeight * rise + 0.9;
        const hpFraction = Math.max(0, building.hp / building.def.hitPoints);
        this.rotation.setFromAxisAngle(this.upAxis, cameraYaw);
        this.position.set(building.x, barY, building.z);
        this.scale.set(1, 1, 1);
        this.matrix.compose(this.position, this.rotation, this.scale);
        this.barBackMesh.setMatrixAt(barIndex, this.matrix);
        this.colour.setHSL(0.33 * hpFraction, 0.85, 0.5);
        this.scale.set(Math.max(0.02, hpFraction), 1, 1);
        const inset = 1.2 * (1 - hpFraction);
        this.position.set(building.x - rightX * inset, barY, building.z - rightZ * inset);
        this.matrix.compose(this.position, this.rotation, this.scale);
        this.barMesh.setMatrixAt(barIndex, this.matrix);
        this.barMesh.setColorAt(barIndex, this.colour);
        barIndex++;
      }
    }
    this.barBackMesh.count = barIndex;
    this.barMesh.count = barIndex;
    for (const mesh of this.bodyMeshes.values()) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of this.accentMeshes.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.barBackMesh.instanceMatrix.needsUpdate = true;
    this.barMesh.instanceMatrix.needsUpdate = true;
    if (this.barMesh.instanceColor) this.barMesh.instanceColor.needsUpdate = true;
    this.ringMesh.instanceMatrix.needsUpdate = true;
  }

  /** Draws one ring under each selected building. */
  setSelected(selected: readonly Building[]): void {
    this.selectedIds.clear();
    for (const building of selected) this.selectedIds.add(building.id);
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
    if (this.ghostOwnsGeometry) this.ghost.geometry.dispose(); // else a shared model, disposed below
    (this.ghost.material as MeshLambertMaterial).dispose();
    (this.ghostAccent.material as MeshLambertMaterial).dispose();
    for (const model of Object.values(this.models)) {
      model.body.dispose();
      model.accent.dispose();
    }
  }
}
