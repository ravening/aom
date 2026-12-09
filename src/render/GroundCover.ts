/**
 * Small decorative plants scattered over the grass: tufts of grass blades and
 * a few flowers. Purely visual - they never block movement or take part in the
 * simulation. One instanced mesh per kind keeps the drawing calls down.
 */
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { heightAt, slopeAt, type Terrain } from "../sim/terrain";
import { Rng } from "../sim/rng";

const UP = new Vector3(0, 1, 0);

/** Paints every corner of a geometry with one colour. */
function paint(geometry: BufferGeometry, colour: Color): BufferGeometry {
  const count = geometry.getAttribute("position").count;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    data[i * 3] = colour.r;
    data[i * 3 + 1] = colour.g;
    data[i * 3 + 2] = colour.b;
  }
  geometry.setAttribute("color", new Float32BufferAttribute(data, 3));
  return geometry;
}

/**
 * A tuft of grass: a few short, broad blades leaning apart, coloured close to
 * the ground's own grass. (Tall thin dark cones read as black spikes.)
 */
function buildGrassTuft(): BufferGeometry | null {
  const rng = new Rng(0x6a55);
  const colours = ["#6d9a45", "#7fab52", "#8cb45e", "#5f8a3e"].map((hex) => new Color(hex));
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const height = rng.range(0.2, 0.4);
    const blade = new ConeGeometry(0.08, height, 4, 1, true);
    const angle = (i / 5) * Math.PI * 2 + rng.range(-0.3, 0.3);
    blade.rotateZ(rng.range(0.15, 0.4));
    blade.rotateY(angle);
    blade.translate(Math.cos(angle) * 0.1, height * 0.42, Math.sin(angle) * 0.1);
    parts.push(paint(blade, colours[i % colours.length]!));
  }
  return mergeGeometries(parts, false);
}

/** A flower: a thin stem with a small round head. */
function buildFlower(head: Color): BufferGeometry | null {
  const stem = new CylinderGeometry(0.012, 0.018, 0.3, 4);
  stem.translate(0, 0.15, 0);
  paint(stem, new Color("#4d7a2e"));

  const petals = new SphereGeometry(0.075, 6, 4);
  petals.scale(1, 0.45, 1);
  petals.translate(0, 0.32, 0);
  paint(petals, head);

  return mergeGeometries([stem, petals], false);
}

export class GroundCover {
  readonly root = new Object3D();
  private readonly meshes: InstancedMesh[] = [];
  private readonly materials: MeshStandardMaterial[] = [];

  constructor(terrain: Terrain, seed: number) {
    this.root.name = "ground-cover";
    const rng = new Rng(seed ^ 0x2f81);
    const area = (terrain.cells * terrain.cells) / 10000;
    const position = new Vector3();
    const scale = new Vector3();
    const rotation = new Quaternion();
    const matrix = new Matrix4();

    const grassMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    this.materials.push(grassMaterial);
    const grassGeometry = buildGrassTuft();
    if (grassGeometry) {
      const count = Math.round(1700 * area);
      const grass = new InstancedMesh(grassGeometry, grassMaterial, count);
      grass.name = "grass-tufts";
      grass.receiveShadow = true;
      let placed = 0;
      for (let attempt = 0; attempt < count * 6 && placed < count; attempt++) {
        const x = rng.range(terrain.minX, terrain.maxX);
        const z = rng.range(terrain.minZ, terrain.maxZ);
        const y = heightAt(terrain, x, z);
        if (y < terrain.waterLevel + 0.45) continue;
        if (slopeAt(terrain, x, z) > 1.1) continue;
        position.set(x, y - 0.03, z);
        rotation.setFromAxisAngle(UP, rng.range(0, Math.PI * 2));
        scale.setScalar(rng.range(0.6, 1.15));
        matrix.compose(position, rotation, scale);
        grass.setMatrixAt(placed++, matrix);
      }
      grass.count = placed;
      grass.instanceMatrix.needsUpdate = true;
      grass.computeBoundingSphere();
      this.meshes.push(grass);
      this.root.add(grass);
    }

    const flowerHeads = [new Color("#e8d24a"), new Color("#f2f0e6"), new Color("#c58ad8"), new Color("#e88a5a")];
    const flowerMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
    this.materials.push(flowerMaterial);
    flowerHeads.forEach((head, index) => {
      const geometry = buildFlower(head);
      if (!geometry) return;
      const count = Math.round(140 * area);
      const flowers = new InstancedMesh(geometry, flowerMaterial, count);
      flowers.name = `flowers-${index}`;
      let placed = 0;
      for (let attempt = 0; attempt < count * 8 && placed < count; attempt++) {
        const x = rng.range(terrain.minX, terrain.maxX);
        const z = rng.range(terrain.minZ, terrain.maxZ);
        const y = heightAt(terrain, x, z);
        if (y < terrain.waterLevel + 0.6) continue;
        if (slopeAt(terrain, x, z) > 0.9) continue;
        position.set(x, y - 0.02, z);
        rotation.setFromAxisAngle(UP, rng.range(0, Math.PI * 2));
        scale.setScalar(rng.range(0.8, 1.4));
        matrix.compose(position, rotation, scale);
        flowers.setMatrixAt(placed++, matrix);
      }
      flowers.count = placed;
      flowers.instanceMatrix.needsUpdate = true;
      flowers.computeBoundingSphere();
      this.meshes.push(flowers);
      this.root.add(flowers);
    });
  }

  /** Ground cover is the first thing dropped at lower detail levels. */
  setEnabled(enabled: boolean): void {
    this.root.visible = enabled;
  }

  addTo(scene: Scene): void {
    scene.add(this.root);
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}
