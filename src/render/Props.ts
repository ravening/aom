/**
 * All natural objects on the map, drawn with one instanced mesh per model and material.
 * A thousand trees therefore take a handful of drawing calls.
 */
import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { buildNatureModels, type NatureModels } from "./models/nature";
import { heightAt, type Prop, type PropKind, type Terrain } from "../sim/terrain";

/** Which models and materials make up each kind of object. */
interface Layer {
  geometry: keyof NatureModels;
  material: keyof typeof MATERIALS;
  /** How far the object sinks into the ground, so it looks rooted rather than placed. */
  sink: number;
  /** Whether each object gets a slightly different tint. */
  tinted: boolean;
}

const LAYERS: Record<PropKind, Layer[]> = {
  tree: [{ geometry: "tree", material: "matte", sink: 0.12, tinted: true }],
  pine: [{ geometry: "pine", material: "matte", sink: 0.12, tinted: true }],
  rock: [{ geometry: "rock", material: "matte", sink: 0.2, tinted: true }],
  gold: [
    { geometry: "goldRock", material: "matte", sink: 0.22, tinted: true },
    { geometry: "goldNuggets", material: "gold", sink: 0.22, tinted: false },
  ],
  berries: [
    { geometry: "bush", material: "matte", sink: 0.1, tinted: true },
    { geometry: "berries", material: "berry", sink: 0.1, tinted: false },
  ],
  relic: [{ geometry: "relic", material: "gold", sink: 0.1, tinted: false }],
  fish: [{ geometry: "fish", material: "matte", sink: -0.1, tinted: true }],
};

const MATERIALS = {
  matte: new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
  gold: new MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85 }),
  berry: new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }),
} as const;

const UP = new Vector3(0, 1, 0);
const LEAF_TINTS = [new Color("#ffffff"), new Color("#e9f5d6"), new Color("#d8ecc0"), new Color("#f3f0d2")];

export class Props {
  readonly root: Object3D = new Object3D();
  private readonly meshes: InstancedMesh[] = [];
  private readonly models: NatureModels;
  private readonly terrainRef: Terrain;
  /** Where each prop's instances live, so a chopped tree can be hidden. */
  private readonly slots = new Map<Prop, { mesh: InstancedMesh; index: number }[]>();

  constructor(terrain: Terrain, props: readonly Prop[]) {
    this.models = buildNatureModels();
    this.terrainRef = terrain;
    this.root.name = "props";

    const position = new Vector3();
    const scale = new Vector3();
    const rotation = new Quaternion();
    const matrix = new Matrix4();

    const kinds = Object.keys(LAYERS) as PropKind[];
    for (const kind of kinds) {
      const ofKind = props.filter((prop) => prop.kind === kind);
      if (ofKind.length === 0) continue;

      for (const layer of LAYERS[kind]) {
        const mesh = new InstancedMesh(
          this.models[layer.geometry],
          MATERIALS[layer.material],
          ofKind.length,
        );
        mesh.name = `${kind}-${layer.geometry}`;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);

        for (let i = 0; i < ofKind.length; i++) {
          const prop = ofKind[i]!;
          position.set(prop.x, heightAt(terrain, prop.x, prop.z) - layer.sink, prop.z);
          rotation.setFromAxisAngle(UP, prop.rotation);
          scale.setScalar(prop.scale);
          matrix.compose(position, rotation, scale);
          mesh.setMatrixAt(i, matrix);
          if (layer.tinted) mesh.setColorAt(i, LEAF_TINTS[(i * 7 + kind.length) % LEAF_TINTS.length]!);
          const list = this.slots.get(prop) ?? [];
          list.push({ mesh, index: i });
          this.slots.set(prop, list);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
        this.meshes.push(mesh);
        this.root.add(mesh);
      }
    }
  }

  /** Hides a prop (a chopped tree or mined-out mine shrinks away). */
  setPropHidden(prop: Prop): void {
    this.setPropScale(prop, 0.001);
  }

  /** Shows a prop again (a fish school that recovered). */
  setPropVisible(prop: Prop): void {
    this.setPropScale(prop, prop.scale);
  }

  private setPropScale(prop: Prop, scale: number): void {
    const list = this.slots.get(prop);
    if (!list) return;
    const position = new Vector3();
    const rotation = new Quaternion();
    const s = new Vector3();
    const matrix = new Matrix4();
    for (const { mesh, index } of list) {
      const layer = LAYERS[prop.kind].find((l) => this.models[l.geometry] === mesh.geometry);
      position.set(prop.x, heightAt(this.terrainRef, prop.x, prop.z) - (layer?.sink ?? 0), prop.z);
      rotation.setFromAxisAngle(UP, prop.rotation);
      s.setScalar(scale);
      matrix.compose(position, rotation, s);
      mesh.setMatrixAt(index, matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  addTo(scene: Scene): void {
    scene.add(this.root);
  }

  /** The number of drawing calls the props need. */
  drawCallCount(): number {
    return this.meshes.length;
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose();
    for (const model of Object.values(this.models)) model.dispose();
  }
}
