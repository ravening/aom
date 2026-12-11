/**
 * One-off visual effects for god powers and other events: lightning bolts,
 * expanding shockwave rings and rising glows. Everything comes from small
 * pools, so a big battle with several powers never creates objects per frame.
 */
import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  RingGeometry,
  Scene,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { heightAt, type Terrain } from "../sim/terrain";
import type { PowerEvent } from "../sim/world";

interface Effect {
  kind: string;
  x: number;
  z: number;
  radius: number;
  born: number;
  life: number;
  bolt: Mesh | null;
  ring: Mesh | null;
}

const BOLT_LIFE = 0.35;
const RING_LIFE = 1.2;
/** Segments in one lightning bolt. */
const BOLT_SEGMENTS = 6;
const UP = new Vector3(0, 1, 0);

const RING_COLORS: Record<string, string> = {
  heal: "#7dff9a",
  earthquake: "#c98a4a",
  pestilence: "#9ac96a",
  curse: "#c98ae8",
  plenty: "#ffe98a",
  relic: "#ffe98a",
  teleport: "#8ad8ff",
  "age-up": "#ffd87a",
  // Myth unit special attacks.
  charge: "#ffd2a0",
  throw: "#ffb070",
  petrify: "#b9c2cc",
  stun: "#e0c6ff",
  storm: "#fff6c9",
  wonder: "#ffe98a",
  "wonder-done": "#fff6c9",
  implode: "#b98aff",
  chaos: "#ff9a5a",
  tartarian: "#ff6a6a",
  transform: "#ffe9a8",
  summon: "#a8ffb0",
  trade: "#ffe98a",
  "titan-ritual": "#ff9a5a",
  titan: "#ffb060",
};

export class EffectsView {
  readonly root: Object3D = new Object3D();
  private readonly terrain: Terrain;
  private readonly effects: Effect[] = [];
  private readonly boltPool: Mesh[] = [];
  private readonly ringPool: Mesh[] = [];

  constructor(scene: Scene, terrain: Terrain) {
    this.terrain = terrain;
    this.root.name = "effects";

    // Lightning bolts: one mesh each, its geometry rebuilt as a jagged
    // multi-segment bolt (with a side branch) when it strikes.
    for (let i = 0; i < 26; i++) {
      const mesh = new Mesh(
        new CylinderGeometry(0.09, 0.16, 1, 5),
        new MeshBasicMaterial({ color: new Color("#fff6c9"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }),
      );
      mesh.visible = false;
      this.boltPool.push(mesh);
      this.root.add(mesh);
    }
    // Shockwave rings.
    const ringGeometry = new RingGeometry(0.8, 1, 36);
    ringGeometry.rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) {
      const mesh = new Mesh(
        ringGeometry,
        new MeshBasicMaterial({ color: new Color("#ffffff"), transparent: true, opacity: 0, side: 2, depthWrite: false }),
      );
      mesh.visible = false;
      this.ringPool.push(mesh);
      this.root.add(mesh);
    }
    scene.add(this.root);
  }

  /** Spawns the visual for a power event. */
  spawn(event: PowerEvent, timeSeconds: number): void {
    const boltKinds = new Set(["bolt", "storm"]);
    const ringKind = event.kind;
    const life = boltKinds.has(event.kind) ? BOLT_LIFE : RING_LIFE;
    let bolt: Mesh | null = null;
    let ring: Mesh | null = null;
    if (boltKinds.has(event.kind)) {
      bolt = this.boltPool.find((m) => !m.visible) ?? null;
      if (bolt) {
        bolt.visible = true;
        const material = bolt.material as MeshBasicMaterial;
        material.opacity = 1;
        material.color.set(event.kind === "storm" ? "#eaf2ff" : "#fff6c9");
        const y = heightAt(this.terrain, event.x, event.z);
        bolt.geometry.dispose();
        bolt.geometry = this.buildBoltGeometry();
        bolt.position.set(event.x, y, event.z);
        bolt.rotation.set(0, 0, 0);
        bolt.scale.set(1, 1, 1);
      }
    }
    if (event.radius > 0 || !boltKinds.has(event.kind)) {
      ring = this.ringPool.find((m) => !m.visible) ?? null;
      if (ring) {
        ring.visible = true;
        const material = ring.material as MeshBasicMaterial;
        material.color.set(RING_COLORS[ringKind] ?? "#ffffff");
        material.opacity = 0.9;
        ring.position.set(event.x, heightAt(this.terrain, event.x, event.z) + 0.15, event.z);
        ring.scale.setScalar(Math.max(0.5, event.radius * 0.4));
      }
    }
    this.effects.push({ kind: event.kind, x: event.x, z: event.z, radius: event.radius, born: timeSeconds, life, bolt, ring });
  }

  /**
   * Builds a jagged bolt in local space: from high above the strike point down
   * to it, kinked sideways as it falls, with one shorter fork part-way down.
   * Regenerated per strike (god powers are rare events, not per-frame work).
   */
  private buildBoltGeometry() {
    const from = new Vector3((Math.random() - 0.5) * 3, 17, (Math.random() - 0.5) * 3);
    const to = new Vector3(0, 0.3, 0);
    const points: Vector3[] = [];
    for (let i = 0; i <= BOLT_SEGMENTS; i++) {
      const t = i / BOLT_SEGMENTS;
      const point = from.clone().lerp(to, t);
      if (i > 0 && i < BOLT_SEGMENTS) {
        const kink = Math.sin(t * Math.PI) * 1.25;
        point.x += (Math.random() - 0.5) * kink;
        point.z += (Math.random() - 0.5) * kink;
      }
      points.push(point);
    }
    const parts: CylinderGeometry[] = [];
    const direction = new Vector3();
    const midpoint = new Vector3();
    const quaternion = new Quaternion();
    const addSegment = (a: Vector3, b: Vector3, thickness: number) => {
      direction.subVectors(b, a);
      const length = direction.length();
      if (length === 0) return;
      midpoint.addVectors(a, b).multiplyScalar(0.5);
      quaternion.setFromUnitVectors(UP, direction.normalize());
      const segment = new CylinderGeometry(0.045 * thickness, 0.11 * thickness, 1, 5, 1, true);
      segment.scale(1, length, 1);
      segment.applyQuaternion(quaternion);
      segment.translate(midpoint.x, midpoint.y, midpoint.z);
      parts.push(segment);
    };
    for (let i = 0; i < points.length - 1; i++) {
      addSegment(points[i]!, points[i + 1]!, 1.35 - i * 0.12);
    }
    // One fork branching off the middle of the bolt.
    const forkStart = points[3]!;
    const forkMid = forkStart.clone().add(new Vector3((Math.random() - 0.5) * 3.4, -2.2, (Math.random() - 0.5) * 3.4));
    const forkEnd = forkMid.clone().add(new Vector3((Math.random() - 0.5) * 2.4, -2.4, (Math.random() - 0.5) * 2.4));
    addSegment(forkStart, forkMid, 0.55);
    addSegment(forkMid, forkEnd, 0.4);
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    return merged ?? new CylinderGeometry(0.09, 0.16, 1, 5);
  }

  /** Advances all active effects; they grow and fade out. */
  update(timeSeconds: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const effect = this.effects[i]!;
      const age = timeSeconds - effect.born;
      if (age >= effect.life) {
        if (effect.bolt) effect.bolt.visible = false;
        if (effect.ring) effect.ring.visible = false;
        this.effects.splice(i, 1);
        continue;
      }
      const t = age / effect.life;
      if (effect.bolt) (effect.bolt.material as MeshBasicMaterial).opacity = 1 - t;
      if (effect.ring) {
        (effect.ring.material as MeshBasicMaterial).opacity = 0.9 * (1 - t);
        // Grows from a third of its true radius out to exactly that radius.
        effect.ring.scale.setScalar(Math.max(0.5, effect.radius * (0.35 + t * 0.65)));
      }
    }
  }

  dispose(): void {
    for (const mesh of this.boltPool) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    for (const mesh of this.ringPool) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
  }
}
