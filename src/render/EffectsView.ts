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
  RingGeometry,
  Scene,
} from "three";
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

const RING_COLORS: Record<string, string> = {
  heal: "#7dff9a",
  earthquake: "#c98a4a",
  pestilence: "#9ac96a",
  curse: "#c98ae8",
  plenty: "#ffe98a",
  relic: "#ffe98a",
  teleport: "#8ad8ff",
  "age-up": "#ffd87a",
  storm: "#fff6c9",
  wonder: "#ffe98a",
  "wonder-done": "#fff6c9",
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

    // Lightning bolts: a jagged stack of glowing segments.
    const boltGeometry = new CylinderGeometry(0.09, 0.16, 1, 5);
    for (let i = 0; i < 24; i++) {
      const mesh = new Mesh(
        boltGeometry,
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
        const y = heightAt(this.terrain, event.x, event.z);
        // A bolt from the sky: tall, slightly tilted.
        bolt.position.set(event.x, y + 14, event.z);
        bolt.scale.set(1, 28, 1);
        bolt.rotation.z = 0.08;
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
        effect.ring.scale.setScalar(Math.max(0.5, effect.radius * (0.4 + t * 1.6)));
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
