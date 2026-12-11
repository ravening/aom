/**
 * Draws every unit: one instanced mesh per unit model and layer, so hundreds of
 * units take only a few drawing calls. Also draws the selection rings under
 * selected units and the fading rings that mark move orders on the ground.
 *
 * Unit positions are read from the simulation and smoothed between ticks with
 * the clock's alpha, so movement looks continuous at any frame rate. No objects
 * are created per frame.
 *
 * A fight is made readable the way the original game does it: the attacker
 * winds up and leans into the blow, a bright arc sweeps where the blade passes,
 * arrows fly the gap between ranged units and their target, the unit that is hit
 * flashes, a health bar appears over anything damaged, and the dead fall over
 * instead of vanishing.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { heightAt } from "../sim/terrain";
import { Unit, type HitEvent, type World } from "../sim/world";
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
  /** When the unit died, or 0 while it lives. The body falls over after this. */
  diedAt: number;
  /** Walk-cycle strength, smoothed 0..1 so a unit eases into and out of a stride. */
  gait: number;
  /** Stride phase in radians, advanced by how far the drawn unit actually travelled. */
  phase: number;
  /** Last drawn position and smoothed speed, so the gait follows real motion
   *  (path steps, separation shoves, slides) instead of the order state. */
  lastX: number;
  lastZ: number;
  speedSm: number;
  /** Rendered heading, turned smoothly instead of snapping at tick rate. */
  headingSm: number;
}

interface Marker {
  mesh: Mesh;
  born: number;
  /** How long the ring lives, and how far it grows (unused by the swing arcs). */
  life?: number;
  grow?: number;
  /** Yaw the effect was aimed with, for the swing arcs. */
  angle?: number;
}

interface Spark {
  mesh: Mesh;
  born: number;
  baseY: number;
}

/** An arrow or bolt in flight between an attacker and its target. */
interface Shot {
  mesh: Mesh;
  born: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toZ: number;
  /** The unit being shot at, followed while it moves. */
  target: Unit | null;
  life: number;
}

const MARKER_LIFE_SECONDS = 0.9;
/** Seconds of wind-up before a blow lands: the lean back and the step in. */
const WINDUP_SECONDS = 0.32;
/** Seconds of follow-through after it lands. */
const FOLLOW_SECONDS = 0.22;
/** How long a hit spark lives, rising and shrinking. */
const SPARK_LIFE_SECONDS = 0.34;
/** How long the swing arc of a melee blow stays on screen. */
const SWING_LIFE_SECONDS = 0.22;
/** How long a killed unit takes to fall over and disappear. */
const DEATH_SECONDS = 1.5;
/** Seconds a unit stays red after a blow lands. */
const FLASH_SECONDS = 0.3;
/** Seconds a health bar stays up over a unit that was hit. */
const HEALTH_BAR_SECONDS = 5;
/** Seconds an arrow spends crossing the distance to its target. */
const SHOT_SECONDS = 0.26;
/**
 * Where the hips sit, as a share of a model's height from its feet. Everything
 * below this line is a leg and swings when the unit walks; everything above it
 * is body and stays put.
 */
const HIP_HEIGHT = 0.42;
/**
 * How far a foot swings forward from under the hip, as a share of the leg
 * below it. A stride that scales with the leg keeps a giant's step long and a
 * man's short without a table of numbers per unit.
 */
const STRIDE = 0.55;
/** Lowest and highest walking cadence, in radians per world unit travelled. */
const MIN_CADENCE = 1.2;
const MAX_CADENCE = 7;

/**
 * Models built nose-first along +X (horses, deer, elephants, ...) instead of
 * facing +Z like the humanoids and ships. Their geometry is turned -90 degrees
 * at load so every model faces +Z — the direction the walk shader swings legs
 * along and the direction of travel — instead of horses walking sideways.
 */
const FORWARD_X_MODELS = new Set([
  "scout", "deer", "goat", "hippeus", "chicken", "hippo", "bear", "dog", "centaur",
  "pegasus", "caravan", "chariot", "camel", "elephant", "mercenaryCavalry", "sphinx",
  "wadjet", "crocodile", "scarab", "leviathan", "warTurtle", "oxCart", "raidingCavalry",
  "jarl", "portableRam", "battleBoar", "fenrisWolf", "nidhogg", "kraken", "phoenix",
]);

/**
 * Four-legged models whose legs step in diagonal pairs (a trot) rather than
 * the left-right alternation of a biped. The phase is baked from the model's
 * original coordinates: front/back is the x sign, left/right the z sign.
 */
const TROT_MODELS = new Set([
  "scout", "deer", "goat", "hippeus", "bear", "dog", "centaur", "pegasus", "camel",
  "elephant", "mercenaryCavalry", "sphinx", "crocodile", "scarab", "chariot",
  "raidingCavalry", "jarl", "battleBoar", "fenrisWolf",
]);

/**
 * How strongly a model's legs swing. Wheeled vehicles and siege engines have
 * no legs to swing — their merged wheels would just slide back and forth —
 * statues and serpents barely stride at all.
 */
/** Models that topple sideways when they die instead of falling flat. */
const TOPPLE_SIDEWAYS = new Set([
  ...TROT_MODELS,
  "caravan", "oxCart", "portableRam", "warTurtle", "kraken", "nidhogg", "leviathan",
]);

const GAIT_SCALE: Record<string, number> = {
  caravan: 0,
  oxCart: 0,
  catapult: 0,
  siegeTower: 0,
  ballista: 0,
  portableRam: 0,
  leviathan: 0,
  chariot: 0.35,
  warTurtle: 0.4,
  sentinel: 0.15,
  wadjet: 0.15,
};

/**
 * A blow lands as a bright, warm flash rather than a red one: red is a player
 * colour here, and a red flash made a hit look like a change of allegiance.
 * Values above 1 brighten the unit instead of recolouring it.
 */
const NO_TINT = new Color("#ffffff");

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
  /** Radians of stride per world unit travelled, measured per model. */
  private readonly cadences = new Map<string, number>();
  /** Total model height per model, so health bars float just over the head. */
  private readonly modelHeights = new Map<string, number>();
  private ringMesh: InstancedMesh;
  private ringCapacity = INITIAL_RING_CAPACITY;
  private selectedUnits: readonly Unit[] = [];
  private readonly markerPool: Mesh[] = [];
  private readonly markers: Marker[] = [];
  private readonly sparkPool: Mesh[] = [];
  private readonly sparks: Spark[] = [];
  private readonly swingPool: Mesh[] = [];
  private readonly swings: Marker[] = [];
  private readonly shotPool: Mesh[] = [];
  private readonly shots: Shot[] = [];
  /** When each unit was last hit, for the red flash and the health bar. */
  private readonly lastHitAt = new Map<number, number>();
  /** Seconds since the previous update(), for speed-aware gait and turning. */
  private lastUpdateTime = 0;
  private frameDt = 0;
  /** Instanced health bars: a dark backing and a coloured fill. */
  private healthBack: InstancedMesh;
  private healthFill: InstancedMesh;
  private healthCapacity = 128;

  // Scratch objects reused every frame.
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly matrix = new Matrix4();
  private readonly extra = new Matrix4();
  private readonly up = new Vector3(0, 1, 0);
  private readonly barColor = new Color();
  private readonly tintColor = new Color();

  constructor(scene: Scene, world: World) {
    this.world = world;
    this.root.name = "units";
    this.models = buildUnitModels();

    this.bodyMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 });
    this.accentMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
    const bodyMaterial = this.bodyMaterial;
    const accentMaterial = this.accentMaterial;

    // The walk cycle lives in the vertex shader, so the materials must know about
    // it before the first frame and every model must carry the leg attributes.
    this.addGaitToMaterial(bodyMaterial);
    this.addGaitToMaterial(accentMaterial);

    for (const [modelName, model] of Object.entries(this.models)) {
      const hips = this.hipLine(model.body);
      this.modelHeights.set(modelName, hips.height);
      this.bakeGait(model.body, hips.hipY, hips.legLength, TROT_MODELS.has(modelName), GAIT_SCALE[modelName] ?? 1);
      this.bakeGait(model.accent, hips.hipY, hips.legLength, TROT_MODELS.has(modelName), GAIT_SCALE[modelName] ?? 1);
      if (FORWARD_X_MODELS.has(modelName)) {
        // Gait phases above used the model's original axes; turning the
        // geometry now keeps each vertex's phase while making +X the new +Z.
        model.body.rotateY(-Math.PI / 2);
        model.accent.rotateY(-Math.PI / 2);
      }
      // Cadence follows the stride: a full cycle covers four foot-reaches of
      // ground, so a tall unit steps slowly and a small one quickly.
      const reach = hips.legLength * STRIDE;
      const raw = (Math.PI * 2) / (4 * reach);
      const cadence = Math.min(MAX_CADENCE, Math.max(MIN_CADENCE, raw));
      this.cadences.set(modelName, cadence);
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

    // Move-order and hit markers: a pool of flat rings that grow and fade. The
    // ring is thin and additive so it reads as a flash of light on the ground
    // rather than a brown stain over the grass.
    const markerGeometry = new RingGeometry(0.87, 1, 26);
    markerGeometry.rotateX(-Math.PI / 2);
    for (let i = 0; i < 32; i++) {
      const mesh = new Mesh(
        markerGeometry,
        new MeshBasicMaterial({
          color: new Color("#ffe9a8"),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
      );
      mesh.visible = false;
      mesh.name = `move-marker-${i}`;
      this.markerPool.push(mesh);
      this.root.add(mesh);
    }

    // Hit sparks: a bright flash that pops where a blow lands, so a fight is
    // visible even when only a body could be seen.
    const sparkGeometry = new SphereGeometry(0.22, 6, 4);
    for (let i = 0; i < 32; i++) {
      const mesh = new Mesh(
        sparkGeometry,
        new MeshBasicMaterial({
          color: new Color("#ffb35a"),
          transparent: true,
          opacity: 0,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      );
      mesh.visible = false;
      mesh.name = `hit-spark-${i}`;
      this.sparkPool.push(mesh);
      this.root.add(mesh);
    }

    // Swing arcs: the bright crescent a blade leaves as it passes. This is the
    // single clearest sign that two units are fighting and not just standing,
    // so it is short, low and small enough to read as a weapon and not a wall.
    const swingGeometry = new TorusGeometry(0.55, 0.04, 3, 14, Math.PI * 0.75);
    swingGeometry.rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) {
      const mesh = new Mesh(
        swingGeometry,
        new MeshBasicMaterial({
          color: new Color("#fff3c4"),
          transparent: true,
          opacity: 0,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      );
      mesh.visible = false;
      mesh.name = `swing-arc-${i}`;
      this.swingPool.push(mesh);
      this.root.add(mesh);
    }

    // Arrows and bolts in flight.
    const shotGeometry = new SphereGeometry(0.08, 4, 3);
    shotGeometry.scale(1, 1, 5);
    for (let i = 0; i < 48; i++) {
      const mesh = new Mesh(
        shotGeometry,
        new MeshBasicMaterial({
          color: new Color("#ffe9a8"),
          transparent: true,
          opacity: 0,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      );
      mesh.visible = false;
      mesh.name = `shot-${i}`;
      this.shotPool.push(mesh);
      this.root.add(mesh);
    }

    this.healthBack = this.buildHealthMesh("#1b1a17", 0.55);
    this.healthFill = this.buildHealthMesh("#5ee05e", 1);
    scene.add(this.root);
  }

  /**
   * Gives every vertex of a model the two things the walk cycle needs: how far
   * it swings about the hip (so a foot travels further than a knee) and which
   * leg it belongs to (so the two legs step out of phase). It also reserves the
   * per-instance slots for the phase and strength of the stride.
   *
   * A merged model cannot move its legs on the CPU, but the vertex shader can,
   * for every instance at once, which is what makes a marching column read as
   * walking rather than sliding.
   */
  private bakeGait(geometry: BufferGeometry, hipY: number, legLength: number, trot: boolean, gaitScale: number): void {
    const position = geometry.getAttribute("position");
    const count = position.count;
    const legArm = new Float32Array(count);
    const legPhase = new Float32Array(count);
    const reach = legLength * STRIDE * gaitScale;
    for (let i = 0; i < count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      // Nothing at the hip, a full reach at the feet, already in world units so
      // the shader only has to multiply. The curve keeps bodywork just under
      // the hip line (a horse's belly, a carriage frame) from shearing.
      const arm = Math.min(1, Math.max(0, (hipY - y) / legLength));
      legArm[i] = Math.pow(arm, 1.35) * reach;
      // Bipeds alternate left/right legs. Quadrupeds trot: diagonal pairs step
      // together, so front-left moves with back-right.
      legPhase[i] = trot ? ((x >= 0) === (z >= 0) ? 0 : Math.PI) : x < 0 ? 0 : Math.PI;
    }
    geometry.setAttribute("aLegArm", new BufferAttribute(legArm, 1));
    geometry.setAttribute("aLegPhase", new BufferAttribute(legPhase, 1));
    // aPhase and aGait are per instance: written once per unit every frame.
    geometry.setAttribute("aPhase", new InstancedBufferAttribute(new Float32Array(MAX_UNITS_PER_MODEL), 1));
    geometry.setAttribute("aGait", new InstancedBufferAttribute(new Float32Array(MAX_UNITS_PER_MODEL), 1));
  }

  /** Where a model's hips sit: the height below which vertices are legs. */
  private hipLine(geometry: BufferGeometry): { hipY: number; legLength: number; height: number } {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const height = Math.max(0.001, box.max.y - box.min.y);
    const hipY = box.min.y + height * HIP_HEIGHT;
    return { hipY, legLength: Math.max(0.001, hipY - box.min.y), height };
  }

  /** Teaches a material to swing legs, without disturbing anything else it does. */
  private addGaitToMaterial(material: MeshStandardMaterial): void {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = `attribute float aPhase;
attribute float aGait;
attribute float aLegArm;
attribute float aLegPhase;
${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          // The two legs are half a cycle apart, so one swings forward as the
          // other swings back and the body rides over the top of the step.
          float step = sin(aPhase + aLegPhase) * aLegArm * aGait;
          transformed.z += step;
          // The foot that is out in front is off the ground; the one behind
          // carries the weight. Lifting only the leading leg is what stops this
          // looking like a hop.
          transformed.y += max(0.0, step) * 0.35;
        }`,
      );
    };
    // A different cache key, or three would hand this program to other materials.
    material.customProgramCacheKey = () => "gait";
  }

  /** Writes one unit's walk cycle into its instance slot. */
  private writeGait(geometry: BufferGeometry, index: number, phase: number, gait: number): void {
    const phases = geometry.getAttribute("aPhase") as InstancedBufferAttribute | undefined;
    const gaits = geometry.getAttribute("aGait") as InstancedBufferAttribute | undefined;
    if (!phases || !gaits) return;
    phases.setX(index, phase);
    gaits.setX(index, gait);
  }

  /**
   * Marks a model's gait buffers for upload, limited to the instance slots in
   * use. Without an update range three re-uploads all 600 slots of every model
   * every frame — megabytes of buffer traffic for a handful of soldiers.
   */
  private flushGait(geometry: BufferGeometry, meshCount: number): void {
    const floats = Math.max(1, meshCount);
    for (const name of ["aPhase", "aGait"] as const) {
      const attribute = geometry.getAttribute(name) as BufferAttribute | undefined;
      if (!attribute) continue;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, floats);
      attribute.needsUpdate = true;
    }
  }

  /** Marks an instanced mesh's matrix/colour buffers for upload of only the live instances. */
  private markUploaded(mesh: InstancedMesh): void {
    const instances = Math.max(1, mesh.count);
    const matrix = mesh.instanceMatrix;
    matrix.clearUpdateRanges();
    matrix.addUpdateRange(0, instances * 16);
    matrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.clearUpdateRanges();
      mesh.instanceColor.addUpdateRange(0, instances * 3);
      mesh.instanceColor.needsUpdate = true;
    }
  }

  /** One instanced quad for a health bar, lying in the plane the camera sees. */
  private buildHealthMesh(color: string, opacity: number): InstancedMesh {
    const geometry = new PlaneGeometry(1, 1);
    const mesh = new InstancedMesh(
      geometry,
      new MeshBasicMaterial({ color: new Color(color), transparent: true, opacity, depthWrite: false, depthTest: false }),
      this.healthCapacity,
    );
    mesh.name = `health-${color}`;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    this.root.add(mesh);
    return mesh;
  }

  /**
   * A free mesh from a pool, or the one held by the oldest live effect. Reusing
   * a mesh that is still animating would leave two effects driving one object,
   * so the stale entry is dropped from the live list first.
   */
  private takeMesh<T extends { mesh: Mesh }>(pool: readonly Mesh[], live: T[]): Mesh {
    const free = pool.find((m) => !m.visible);
    if (free !== undefined) return free;
    const oldest = live.shift();
    return oldest ? oldest.mesh : pool[0]!;
  }

  /** Adds a fading ring at a ground point, marking a move order or a blow. */
  addMarker(
    x: number,
    z: number,
    timeSeconds: number,
    color = "#ffe9a8",
    life = MARKER_LIFE_SECONDS,
    grow = 2.6,
  ): void {
    const mesh = this.takeMesh(this.markerPool, this.markers);
    mesh.position.set(x, heightAt(this.world.terrain, x, z) + 0.12, z);
    mesh.visible = true;
    const material = mesh.material as MeshBasicMaterial;
    material.color.set(color);
    material.opacity = 0.95;
    mesh.scale.setScalar(0.6);
    this.markers.push({ mesh, born: timeSeconds, life, grow });
  }

  /**
   * Turns one landed blow into what the player sees: a flash on the victim, a
   * spark and a ground ring at the point of impact, an arrow flying in from a
   * ranged attacker, and a sweep of the blade for a melee one.
   */
  addHit(hit: HitEvent, timeSeconds: number): void {
    if (hit.targetId >= 0) this.lastHitAt.set(hit.targetId, timeSeconds);
    // The spark sits a little above the feet, at chest height.
    const baseY = heightAt(this.world.terrain, hit.x, hit.z) + 1.1;
    const spark = this.takeMesh(this.sparkPool, this.sparks);
    spark.position.set(hit.x, baseY, hit.z);
    spark.visible = true;
    const material = spark.material as MeshBasicMaterial;
    material.color.set(hit.ranged ? "#ffe9a8" : "#ffb35a");
    material.opacity = 1;
    // A harder blow makes a bigger flash, within reason.
    spark.scale.setScalar(Math.min(1.6, 0.8 + hit.damage * 0.02) * (hit.ranged ? 1.2 : 1));
    this.sparks.push({ mesh: spark, born: timeSeconds, baseY });
    // A quick ring on the ground under the blow, so a fight is readable even
    // at the far zoom where the figures are only a few pixels tall.
    this.addMarker(hit.x, hit.z, timeSeconds, hit.ranged ? "#ffe9b0" : "#ff8a5c", 0.42, 1.5);

    if (hit.ranged) {
      // An arrow that crosses the gap, aimed at where the target is now.
      const fromY = heightAt(this.world.terrain, hit.fromX, hit.fromZ) + 1.2;
      const shot = this.takeMesh(this.shotPool, this.shots);
      const target = hit.targetId >= 0 ? this.world.units.find((u) => u.id === hit.targetId) ?? null : null;
      shot.position.set(hit.fromX, fromY, hit.fromZ);
      shot.visible = true;
      (shot.material as MeshBasicMaterial).opacity = 1;
      shot.scale.setScalar(1);
      // Longer shots take longer to cross, within limits, so a bolt from
      // across the map does not teleport and a point-blank one is not slow.
      const distance = Math.hypot(hit.x - hit.fromX, hit.z - hit.fromZ);
      this.shots.push({
        mesh: shot,
        born: timeSeconds,
        fromX: hit.fromX,
        fromY,
        fromZ: hit.fromZ,
        toX: hit.x,
        toZ: hit.z,
        target,
        life: Math.min(0.55, Math.max(0.16, SHOT_SECONDS * 0.6 + distance * 0.028)),
      });
    } else {
      // The sweep of the blade, drawn in front of the attacker toward the target.
      const angle = Math.atan2(hit.x - hit.fromX, hit.z - hit.fromZ);
      if (hit.fromX !== hit.x || hit.fromZ !== hit.z) {
        const arc = this.takeMesh(this.swingPool, this.swings);
        const groundY = heightAt(this.world.terrain, hit.fromX, hit.fromZ);
        arc.position.set(hit.fromX + Math.sin(angle) * 0.75, groundY + 1.0, hit.fromZ + Math.cos(angle) * 0.75);
        arc.visible = true;
        const arcMaterial = arc.material as MeshBasicMaterial;
        arcMaterial.color.set("#fff6d8");
        arcMaterial.opacity = 0.9;
        arc.scale.setScalar(0.9);
        // Turn the arc so its crescent sweeps along the line of the blow.
        arc.rotation.set(0, angle + Math.PI * 0.5, 0);
        this.swings.push({ mesh: arc, born: timeSeconds, angle: angle + Math.PI * 0.5 });
      }
    }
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

  /** Grows the health bar meshes when more units are hurt than they can hold. */
  private ensureHealthCapacity(needed: number): void {
    if (needed <= this.healthCapacity) return;
    const capacity = Math.max(needed, this.healthCapacity * 2);
    for (const mesh of [this.healthBack, this.healthFill]) {
      this.root.remove(mesh);
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    this.healthBack = this.buildHealthMesh("#1b1a17", 0.55);
    this.healthFill = this.buildHealthMesh("#5ee05e", 1);
    this.healthCapacity = capacity;
  }

  /** How far into its swing a unit is: 0 standing, 1 at the moment of impact. */
  private swingOf(unit: Unit): number {
    const attack = unit.def.attack;
    if (!attack || unit.state !== "attack") return 0;
    const since = attack.rate - unit.attackCooldown;
    const until = unit.attackCooldown;
    if (since < 0) return 0;
    // Coming up to the blow: lean further the closer it gets.
    if (until < WINDUP_SECONDS) return 1 - until / WINDUP_SECONDS;
    // Just after it: follow through.
    if (since < FOLLOW_SECONDS) return 1 - since / FOLLOW_SECONDS;
    return 0;
  }

  /** Draws rings under the selected units and refreshes every unit's matrix. */
  update(alpha: number, timeSeconds: number): void {
    const terrain = this.world.terrain;
    this.frameDt = Math.min(0.1, Math.max(0, timeSeconds - this.lastUpdateTime));
    this.lastUpdateTime = timeSeconds;

    // Return the slots of dead units so new units can reuse them, but keep the
    // body a moment longer so it can fall over instead of blinking out.
    for (const [id, slot] of this.slots) {
      if (slot.unit.alive && slot.unit.hp > 0) {
        slot.diedAt = 0;
        continue;
      }
      if (slot.diedAt === 0) slot.diedAt = timeSeconds;
      if (timeSeconds - slot.diedAt < DEATH_SECONDS) continue;
      this.freeSlots.get(slot.model)?.push(slot.index);
      this.slots.delete(id);
      this.lastHitAt.delete(id);
      const body = this.bodyMeshes.get(slot.model);
      const accent = this.accentMeshes.get(slot.model);
      if (body && accent) {
        this.matrix.makeScale(0.001, 0.001, 0.001);
        body.setMatrixAt(slot.index, this.matrix);
        accent.setMatrixAt(slot.index, this.matrix);
        this.writeGait(body.geometry, slot.index, 0, 0);
        this.writeGait(accent.geometry, slot.index, 0, 0);
        body.geometry.getAttribute("aGait").needsUpdate = true;
        accent.geometry.getAttribute("aGait").needsUpdate = true;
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
        this.slots.set(unit.id, {
          unit,
          index,
          model: unit.def.model,
          diedAt: 0,
          gait: 0,
          phase: (unit.id * 1.37) % (Math.PI * 2),
          lastX: unit.x,
          lastZ: unit.z,
          speedSm: 0,
          headingSm: unit.heading,
        });
        body.count = Math.max(body.count, index + 1);
        accent.count = Math.max(accent.count, index + 1);
      }
    }

    const flashOut = FLASH_SECONDS;
    for (const slot of this.slots.values()) {
      const { unit, index, diedAt } = slot;
      // Fog of war: enemy units outside the visible area are not drawn.
      if (unit.owner !== 0 && !this.world.fog.isVisibleWorld(unit.x, unit.z)) {
        this.matrix.makeScale(0.001, 0.001, 0.001);
        const hiddenBody = this.bodyMeshes.get(unit.def.model);
        const hiddenAccent = this.accentMeshes.get(unit.def.model);
        if (hiddenBody && hiddenAccent) {
          hiddenBody.setMatrixAt(index, this.matrix);
          hiddenAccent.setMatrixAt(index, this.matrix);
          this.writeGait(hiddenBody.geometry, index, 0, 0);
          this.writeGait(hiddenAccent.geometry, index, 0, 0);
        }
        continue;
      }
      const x = unit.prevX + (unit.x - unit.prevX) * alpha;
      const z = unit.prevZ + (unit.z - unit.prevZ) * alpha;
      const dying = diedAt > 0;
      const deathT = dying ? Math.min(1, (timeSeconds - diedAt) / DEATH_SECONDS) : 0;
      const moving = unit.moving && !dying;
      // The gait follows the distance the drawn unit actually travelled this
      // frame, not the order state: path steps, separation shoves and slides
      // all move the body, and legs driven only by "has a path" freeze while
      // the body glides — the classic skating look, worst in a crowd fight.
      const cadence = this.cadences.get(unit.def.model) ?? 4;
      const frameDx = x - slot.lastX;
      const frameDz = z - slot.lastZ;
      const frameDist = Math.hypot(frameDx, frameDz);
      // Cap the stride credit at what this unit could plausibly stride this
      // frame: separation shoves and one-tick snaps would otherwise spin the
      // legs through whole cycles while the body barely moves.
      const maxStride = Math.max(0.02, unit.def.speed * Math.max(this.frameDt, 1 / 60) * 1.6);
      const gaitDist = Math.min(frameDist, maxStride);
      slot.phase += gaitDist * cadence;
      const rawSpeed = this.frameDt > 0 ? gaitDist / this.frameDt : 0;
      slot.speedSm += (rawSpeed - slot.speedSm) * 0.25;
      if (slot.speedSm < 0.02) slot.speedSm = 0;
      slot.lastX = x;
      slot.lastZ = z;
      // Ships sit in the water and fliers beat their wings rather than stride, so
      // only things that walk get a gait. It eases in and out over a few frames.
      const walks = !dying && unit.def.role !== "ship" && unit.def.flying !== true;
      const gaitTarget = walks ? Math.min(1, slot.speedSm / 1.1) : 0;
      slot.gait += (gaitTarget - slot.gait) * 0.22;
      if (slot.gait < 0.002) slot.gait = 0;
      // Turn smoothly towards travel (or the sim's facing when standing), at a
      // bounded rate, instead of snapping heading every 20 Hz tick — and face
      // the way the body actually moved when shoved sideways in a crowd.
      let desiredHeading = unit.heading;
      if (slot.speedSm > 1.1 && frameDist > 0.0001) desiredHeading = Math.atan2(frameDx, frameDz);
      let headingDiff = desiredHeading - slot.headingSm;
      while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
      while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
      const maxTurn = this.frameDt > 0 ? 7 * this.frameDt : Math.PI;
      slot.headingSm += Math.max(-maxTurn, Math.min(maxTurn, headingDiff));
      // The shader swings the legs; the body keeps a bob and a rock on top of
      // that, which is what still reads as walking from the normal camera
      // distance, where the legs are only a few pixels tall. The bob is driven
      // by the same stride phase as the shader's legs, so body and feet agree.
      const stridePhase = slot.phase;
      const modelHeight = this.modelHeights.get(unit.def.model) ?? 2;
      const bobAmp = Math.min(0.09, modelHeight * 0.035);
      const bob = Math.abs(Math.sin(stridePhase)) * bobAmp * slot.gait;
      const sway = Math.sin(stridePhase) * 0.045 * slot.gait;
      // A blow is a wind-up, a lunge into the target and a lean: three poses the
      // eye can tell apart, so a standing fight is never a still picture.
      // Ranged units draw back for the shot instead of lunging into it.
      const swing = dying ? 0 : this.swingOf(unit);
      const rangedAttack = unit.def.attack?.ranged === true;
      const lunge = rangedAttack ? 0 : swing * 0.3;
      // Ships and flying units ride on/above the water, not the sea floor.
      const isShip = unit.def.role === "ship";
      const isFlying = unit.def.flying === true;
      // Per-unit phase so a crowd does not bob in perfect unison.
      const idPhase = unit.id * 1.37;
      let rideY = 0;
      let rideTilt = 0;
      let rideRoll = 0;
      if (isShip) {
        // Hulls rock on the swell whether under way or moored.
        rideY = Math.sin(timeSeconds * 0.7 + idPhase * 2.1) * 0.06 + bob * 0.5;
        rideTilt = Math.sin(timeSeconds * 0.55 + idPhase) * 0.022;
        rideRoll = Math.sin(timeSeconds * 0.42 + idPhase * 1.7) * 0.025;
      } else if (isFlying) {
        // Wings cannot flap (one merged mesh), so the whole body beats up and
        // banks in time with the stroke — enough to read as flying, not gliding.
        const flap = timeSeconds * (moving ? 7.5 : 4.5) + idPhase;
        rideY = Math.sin(flap) * 0.11 + bob;
        rideRoll = Math.sin(flap) * (moving ? 0.09 : 0.045);
      }
      // Idle life: breathing sway for everyone standing still, and a rhythmic
      // chop/hammer nod for workers at their task instead of a frozen pose.
      const working =
        !moving && !dying && (unit.state === "build" || (unit.state === "gather" && unit.gatherPhase === "toSource"));
      const idleSway = !moving && !dying && !isShip && !isFlying ? Math.sin(timeSeconds * 1.6 + idPhase * 1.9) * 0.02 : 0;
      const workNod = working ? Math.max(0, Math.sin(timeSeconds * 4.4 + idPhase)) * 0.13 : 0;
      const groundY = isShip
        ? terrain.waterLevel + 0.05 + rideY
        : isFlying
          ? Math.max(heightAt(terrain, x, z), terrain.waterLevel) + 2.2 + rideY
          : heightAt(terrain, x, z) + bob + (moving ? 0 : Math.sin(timeSeconds * 2.1 + idPhase * 1.7) * 0.012);
      this.position.set(
        x + Math.sin(slot.headingSm) * lunge,
        groundY + (rangedAttack ? 0 : swing * 0.07) - (dying ? deathT * 0.12 : 0),
        z + Math.cos(slot.headingSm) * lunge,
      );
      // Every model faces +Z locally (forward-X models were turned at load),
      // and heading is atan2(dx, dz), so heading alone aims +Z along travel.
      this.rotation.setFromAxisAngle(this.up, slot.headingSm);
      // A walking unit rocks side to side; a melee blow tips it into the target
      // and rolls it, a ranged one leans back for the draw. People fall flat
      // forward; four-legged beasts topple sideways, like real animals.
      const quadruped = TOPPLE_SIDEWAYS.has(unit.def.model);
      const deathFall = deathT * (Math.PI / 2) * 0.95;
      const tilt =
        (moving ? sway : 0) +
        (rangedAttack ? -swing * 0.16 : swing * 0.26) +
        workNod +
        rideTilt +
        (dying && !quadruped ? deathFall : 0);
      const roll =
        swing * Math.sin(swing * Math.PI) * (rangedAttack ? 0.1 : 0.3) +
        idleSway +
        rideRoll +
        (dying && quadruped ? deathFall : 0);
      // Fade out at the end of the fall so the body does not just disappear.
      const aliveScale = unit.garrisonedIn === null && !(dying && deathT > 0.75) ? 1 : 0.001;
      const shrink = dying ? Math.max(0.001, 1 - Math.max(0, deathT - 0.6) / 0.4) : 1;
      this.matrix.compose(
        this.position,
        this.rotation,
        this.scale.set(aliveScale * shrink, aliveScale * shrink, aliveScale * shrink),
      );
      this.matrix.multiply(this.extra.makeRotationX(tilt));
      if (roll !== 0) this.matrix.multiply(this.extra.makeRotationZ(roll));
      const body = this.bodyMeshes.get(unit.def.model)!;
      const accent = this.accentMeshes.get(unit.def.model)!;
      body.setMatrixAt(index, this.matrix);
      accent.setMatrixAt(index, this.matrix);
      // A dying unit stops striding even if it was walking a moment ago.
      const gait = dying ? 0 : slot.gait;
      this.writeGait(body.geometry, index, stridePhase, gait);
      this.writeGait(accent.geometry, index, stridePhase, gait);
      const color = PLAYER_COLORS[unit.owner % PLAYER_COLORS.length]!;
      // A warm flush for the second or so after a blow lands, so it is obvious
      // who is winning the exchange without reading numbers.
      const hitAt = this.lastHitAt.get(unit.id);
      const sinceHit = hitAt === undefined ? Infinity : timeSeconds - hitAt;
      if (unit.petrified) {
        // Turned to stone: flat, cold and grey, the way a Medusa leaves a man.
        // The accent (tunic/cloak) goes grey too, or the statue keeps its
        // bright player-coloured clothes.
        body.setColorAt(index, this.tintColor.setRGB(0.62, 0.64, 0.68));
        accent.setColorAt(index, this.tintColor.setRGB(0.55, 0.57, 0.61));
      } else if (sinceHit < flashOut) {
        accent.setColorAt(index, color);
        const strength = 1 - sinceHit / flashOut;
        const glow = 1 + strength * 1.8;
        body.setColorAt(index, this.tintColor.setRGB(glow, glow * 0.94, glow * 0.86));
      } else {
        accent.setColorAt(index, color);
        body.setColorAt(index, NO_TINT);
      }
    }
    for (const mesh of this.bodyMeshes.values()) {
      if (mesh.count > 0) this.flushGait(mesh.geometry, mesh.count);
      this.markUploaded(mesh);
    }
    for (const mesh of this.accentMeshes.values()) {
      if (mesh.count > 0) this.flushGait(mesh.geometry, mesh.count);
      this.markUploaded(mesh);
    }

    // Health bars over anything hurt or selected, drawn after the bodies.
    this.drawHealthBars(alpha, timeSeconds);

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
      const life = marker.life ?? MARKER_LIFE_SECONDS;
      const age = timeSeconds - marker.born;
      if (age >= life) {
        marker.mesh.visible = false;
        this.markers.splice(i, 1);
        continue;
      }
      const t = age / life;
      marker.mesh.scale.setScalar(0.55 + t * (marker.grow ?? 2.6));
      (marker.mesh.material as MeshBasicMaterial).opacity = 0.95 * (1 - t);
    }

    // Hit sparks pop, rise a little and fade fast.
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i]!;
      const age = timeSeconds - spark.born;
      if (age >= SPARK_LIFE_SECONDS) {
        spark.mesh.visible = false;
        this.sparks.splice(i, 1);
        continue;
      }
      const t = age / SPARK_LIFE_SECONDS;
      spark.mesh.position.y = spark.baseY + t * 0.9;
      spark.mesh.scale.setScalar((1 - t * 0.6) * 1.1);
      (spark.mesh.material as MeshBasicMaterial).opacity = 1 - t;
    }

    // Swing arcs sweep outward and fade.
    for (let i = this.swings.length - 1; i >= 0; i--) {
      const swing = this.swings[i]!;
      const age = timeSeconds - swing.born;
      if (age >= SWING_LIFE_SECONDS) {
        swing.mesh.visible = false;
        this.swings.splice(i, 1);
        continue;
      }
      const t = age / SWING_LIFE_SECONDS;
      // The crescent sweeps round as it fades, like the blade carrying through.
      swing.mesh.scale.setScalar(0.85 + t * 0.45);
      swing.mesh.rotation.set(0, (swing.angle ?? 0) + t * Math.PI * 0.5, 0);
      (swing.mesh.material as MeshBasicMaterial).opacity = (1 - t) * 0.9;
    }

    // Arrows fly a slight arc toward their target and vanish on arrival.
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i]!;
      const age = timeSeconds - shot.born;
      const t = Math.min(1, age / shot.life);
      if (t >= 1) {
        shot.mesh.visible = false;
        this.shots.splice(i, 1);
        continue;
      }
      const toX = shot.target && shot.target.alive ? shot.target.x : shot.toX;
      const toZ = shot.target && shot.target.alive ? shot.target.z : shot.toZ;
      const toY = heightAt(terrain, toX, toZ) + 1.1;
      const x = shot.fromX + (toX - shot.fromX) * t;
      const z = shot.fromZ + (toZ - shot.fromZ) * t;
      // A small hop in the middle of the flight.
      const y = shot.fromY + (toY - shot.fromY) * t + Math.sin(t * Math.PI) * 0.6;
      shot.mesh.position.set(x, y, z);
      shot.mesh.lookAt(toX, toY, toZ);
      (shot.mesh.material as MeshBasicMaterial).opacity = 1 - t * 0.5;
    }
  }

  /**
   * Draws a bar over every unit that is selected or was hit a moment ago: a
   * dark backing with a fill that runs green to red. The bars turn with the
   * camera, so they read from any angle.
   */
  private drawHealthBars(alpha: number, timeSeconds: number): void {
    const bars: { unit: Unit; x: number; z: number; y: number; fraction: number }[] = [];
    const selected = new Set(this.selectedUnits);
    const terrain = this.world.terrain;
    for (const { unit } of this.slots.values()) {
      if (!unit.alive || unit.hp <= 0 || unit.garrisonedIn !== null) continue;
      if (unit.owner !== 0 && !this.world.fog.isVisibleWorld(unit.x, unit.z)) continue;
      const hitAt = this.lastHitAt.get(unit.id);
      const recentlyHit = hitAt !== undefined && timeSeconds - hitAt < HEALTH_BAR_SECONDS;
      if (!recentlyHit && !selected.has(unit)) continue;
      const x = unit.prevX + (unit.x - unit.prevX) * alpha;
      const z = unit.prevZ + (unit.z - unit.prevZ) * alpha;
      // The bar floats just over this model's own head (a chicken's is low, a
      // titan's high), above the water for ships and fliers like the model.
      const modelHeight = this.modelHeights.get(unit.def.model) ?? 2;
      const base = unit.def.role === "ship"
        ? terrain.waterLevel
        : unit.def.flying === true
          ? Math.max(heightAt(terrain, x, z), terrain.waterLevel) + 2.2
          : heightAt(terrain, x, z);
      bars.push({
        unit,
        x,
        z,
        y: base + modelHeight * 1.12 + 0.3,
        fraction: Math.max(0.02, unit.hp / unit.def.hitPoints),
      });
    }
    if (bars.length === 0) {
      this.healthBack.count = 0;
      this.healthFill.count = 0;
      return;
    }
    this.ensureHealthCapacity(bars.length);
    const width = 1.15;
    const barHeight = 0.16;
    const facing = this.cameraOrientation;
    // The bar's local +X in world space (the camera's right): the fill is
    // anchored on the bar's left edge along this direction, not along world X,
    // so it stays put when the camera is rotated.
    const right = this.barRight.set(1, 0, 0).applyQuaternion(facing);
    bars.forEach((bar, i) => {
      this.position.set(bar.x, bar.y, bar.z);
      this.scale.set(width, barHeight, 1);
      this.matrix.compose(this.position, facing, this.scale);
      this.healthBack.setMatrixAt(i, this.matrix);
      const filled = Math.max(0.02, width * bar.fraction);
      const inset = (width - filled) / 2;
      this.position.set(bar.x - right.x * inset, bar.y, bar.z - right.z * inset);
      this.scale.set(filled, barHeight * 0.66, 1);
      this.matrix.compose(this.position, facing, this.scale);
      this.healthFill.setMatrixAt(i, this.matrix);
      // Green when healthy, red when nearly dead.
      this.barColor.setRGB(0.92 - bar.fraction * 0.62, 0.2 + bar.fraction * 0.62, 0.22);
      this.healthFill.setColorAt(i, this.barColor);
    });
    this.healthBack.count = bars.length;
    this.healthFill.count = bars.length;
    this.healthBack.instanceMatrix.needsUpdate = true;
    this.healthFill.instanceMatrix.needsUpdate = true;
    if (this.healthFill.instanceColor) this.healthFill.instanceColor.needsUpdate = true;
  }

  private readonly barRight = new Vector3();

  /** The camera's rotation, so health bars face the viewer. */
  private readonly cameraOrientation = new Quaternion();

  /** Called once a frame with the camera's rotation, before update(). */
  setCameraOrientation(quaternion: Quaternion): void {
    this.cameraOrientation.copy(quaternion);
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
    for (const mesh of [...this.markerPool, ...this.sparkPool, ...this.swingPool, ...this.shotPool]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    for (const mesh of [this.healthBack, this.healthFill]) {
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    for (const model of Object.values(this.models)) {
      model.body.dispose();
      model.accent.dispose();
    }
  }
}
