/**
 * The 3D picture of the world: renderer, lights, sky, sea, ground and props,
 * plus the camera that looks at them.
 */
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  ACESFilmicToneMapping,
  PCFShadowMap,
} from "three";
import type { Prop, Terrain } from "../sim/terrain";
import { CameraRig } from "./CameraRig";
import { GroundCover } from "./GroundCover";
import { Props } from "./Props";
import { Sky } from "./Sky";
import { groundTheme, TerrainMesh } from "./TerrainMesh";
import { Water } from "./Water";

/** Detail levels the player can choose from. Lower levels drop effects first, never gameplay. */
export type QualityLevel = "low" | "medium" | "high";

const QUALITY: Record<QualityLevel, { pixelRatio: number; shadows: boolean; shadowMapSize: number }> = {
  low: { pixelRatio: 1, shadows: false, shadowMapSize: 1024 },
  medium: { pixelRatio: 1.5, shadows: true, shadowMapSize: 1536 },
  high: { pixelRatio: 2, shadows: true, shadowMapSize: 2048 },
};

export class WorldView {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  readonly cameraRig: CameraRig;
  readonly sky: Sky;
  readonly water: Water;
  readonly terrainMesh: TerrainMesh;
  readonly props: Props;
  readonly groundCover: GroundCover;

  private readonly sun: DirectionalLight;
  private readonly sunDirection = new Vector3(0.52, 0.72, 0.46).normalize();
  private quality: QualityLevel = "high";
  /** The deep sea floor under the water, stretching past the island so no edge shows through. */
  private readonly oceanFloor: Mesh;
  private readonly oceanFloorGeometry: PlaneGeometry;
  private readonly oceanFloorMaterial: MeshBasicMaterial;

  constructor(canvas: HTMLCanvasElement, terrain: Terrain, props: readonly Prop[], seed: number) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    const horizon = new Color("#c9dcea");
    this.scene.fog = new Fog(horizon, 150, 460);
    this.scene.background = horizon;

    // Warm sun from one side, cool light from the sky above.
    this.sun = new DirectionalLight(new Color("#fff0d2"), 2.5);
    this.sun.position.copy(this.sunDirection).multiplyScalar(160);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(QUALITY.high.shadowMapSize, QUALITY.high.shadowMapSize);
    const reach = terrain.cells * terrain.cellSize * 0.62;
    const shadowCamera = this.sun.shadow.camera;
    shadowCamera.left = -reach;
    shadowCamera.right = reach;
    shadowCamera.top = reach;
    shadowCamera.bottom = -reach;
    shadowCamera.near = 20;
    shadowCamera.far = 380;
    shadowCamera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    const skyLight = new HemisphereLight(new Color("#bcd9ff"), new Color("#8d8059"), 0.95);
    this.scene.add(skyLight);

    this.sky = new Sky(this.sunDirection);
    this.sky.addTo(this.scene);

    this.terrainMesh = new TerrainMesh(terrain, seed);
    this.scene.add(this.terrainMesh.mesh);

    // The terrain ends at the map edge; the sea keeps going. A dark floor far
    // below keeps the water reading as deep sea out there instead of sky.
    // Match the sea bed so the edge of the island's terrain is not visible through the water.
    const seaBed = new Color(groundTheme(terrain.theme).seaBed);
    this.oceanFloorGeometry = new PlaneGeometry(6000, 6000);
    this.oceanFloorMaterial = new MeshBasicMaterial({ color: seaBed, fog: true });
    this.oceanFloor = new Mesh(this.oceanFloorGeometry, this.oceanFloorMaterial);
    this.oceanFloor.rotation.x = -Math.PI / 2;
    this.oceanFloor.position.y = terrain.minHeight - 3;
    this.oceanFloor.name = "ocean-floor";
    this.scene.add(this.oceanFloor);

    this.water = new Water(terrain, this.sunDirection, new Color("#9fd2e6"));
    this.water.addTo(this.scene);

    this.props = new Props(terrain, props);
    this.props.addTo(this.scene);

    this.groundCover = new GroundCover(terrain, seed);
    this.groundCover.addTo(this.scene);

    const camera = new PerspectiveCamera(45, 1, 1, 2500);
    this.cameraRig = new CameraRig(camera, terrain, canvas);
    this.scene.add(camera);

    this.setQuality("high");
    this.resize();
  }

  /**
   * Lighting settings (the IN DARKEST NIGHT cheat cycles four of them):
   * 0 day, 1 golden hour, 2 night, 3 dawn.
   */
  setLightingMode(mode: number): void {
    const palettes = [
      { zenith: "#2f6fb8", horizon: "#c9dcea", sun: "#fff0d2", sunIntensity: 2.5, sky: 0.95, fog: "#c9dcea", exposure: 1.05 },
      { zenith: "#3a4a8c", horizon: "#e8b06a", sun: "#ffb066", sunIntensity: 1.7, sky: 0.7, fog: "#e8c9a8", exposure: 0.98 },
      { zenith: "#0a1030", horizon: "#1c2a4a", sun: "#8fa8d8", sunIntensity: 0.55, sky: 0.35, fog: "#16203a", exposure: 0.85 },
      { zenith: "#4a6a9c", horizon: "#d8c8d8", sun: "#ffd8b0", sunIntensity: 1.9, sky: 0.8, fog: "#d0c8d8", exposure: 1.0 },
    ];
    const p = palettes[mode % palettes.length]!;
    this.sun.color.set(p.sun);
    this.sun.intensity = p.sunIntensity;
    this.sky.setPalette(p.zenith, p.horizon, p.sun);
    (this.scene.fog as Fog).color.set(p.fog);
    this.scene.background = new Color(p.fog);
    this.renderer.toneMappingExposure = p.exposure;
    const hemi = this.scene.children.find((c) => c instanceof HemisphereLight) as HemisphereLight | undefined;
    if (hemi) hemi.intensity = p.sky;
  }

  /** Applies a detail level: picture sharpness and shadows. */
  setQuality(level: QualityLevel): void {
    this.quality = level;
    const settings = QUALITY[level];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
    this.renderer.shadowMap.enabled = settings.shadows;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.groundCover.setEnabled(level !== "low");
    this.sun.castShadow = settings.shadows;
    if (this.sun.shadow.mapSize.x !== settings.shadowMapSize) {
      this.sun.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
      // The old shadow picture is the wrong size; let the renderer make a new one.
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.resize();
  }

  get currentQuality(): QualityLevel {
    return this.quality;
  }

  /** Matches the picture to the size of the window. */
  resize(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.renderer.setSize(width, height, false);
    this.cameraRig.camera.aspect = width / height;
    this.cameraRig.camera.updateProjectionMatrix();
  }

  /** Advances everything that moves on its own. */
  update(deltaSeconds: number, timeSeconds: number): void {
    this.cameraRig.update(deltaSeconds);
    this.water.update(timeSeconds);
    this.sky.update(timeSeconds);
  }

  /** Draws the world. */
  render(): void {
    this.renderer.render(this.scene, this.cameraRig.camera);
  }

  /** Frees the graphics memory used by the world. */
  dispose(): void {
    this.cameraRig.detach();
    this.props.dispose();
    this.groundCover.dispose();
    this.oceanFloorGeometry.dispose();
    this.oceanFloorMaterial.dispose();
    this.water.dispose();
    this.sky.dispose();
    this.terrainMesh.dispose();
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
  }
}
