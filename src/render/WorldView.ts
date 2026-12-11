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

/** Half-width (world units) of the camera-following shadow frustum. */
const SHADOW_REACH = 130;
/** Distance from the shadow camera to its target. */
const SHADOW_DISTANCE = 170;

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
  private readonly seaBedColor: Color;
  /** Camera ground point the shadow frustum is centred on (texel-snapped). */
  private shadowFocusX = Number.NaN;
  private shadowFocusZ = Number.NaN;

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
    // The shadow frustum follows the camera (see update) at a fixed reach, so
    // shadows near the action stay crisp instead of being smeared over the
    // whole island at a fraction of a texel per unit.
    const shadowCamera = this.sun.shadow.camera;
    shadowCamera.left = -SHADOW_REACH;
    shadowCamera.right = SHADOW_REACH;
    shadowCamera.top = SHADOW_REACH;
    shadowCamera.bottom = -SHADOW_REACH;
    shadowCamera.near = 30;
    shadowCamera.far = 340;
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
    this.scene.add(this.terrainMesh.root);

    // The terrain ends at the map edge; the sea keeps going. A dark floor far
    // below keeps the water reading as deep sea out there instead of sky.
    // Match the sea bed so the edge of the island's terrain is not visible through the water.
    const seaBed = new Color(groundTheme(terrain.theme).seaBed);
    this.seaBedColor = seaBed.clone();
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
      { zenith: "#2f6fb8", horizon: "#c9dcea", sun: "#fff0d2", sunIntensity: 2.5, sky: 0.95, fog: "#c9dcea", exposure: 1.05, waterSky: "#9fd2e6", glint: "#fff2d9", deep: "#1d6f86", shallow: "#55c0c4" },
      { zenith: "#3a4a8c", horizon: "#e8b06a", sun: "#ffb066", sunIntensity: 1.7, sky: 0.7, fog: "#e8b06a", exposure: 1.0, waterSky: "#d9a878", glint: "#ffb066", deep: "#17506a", shallow: "#4d8f95" },
      // Night stays readable: moonlight plus a stronger sky fill, not a blackout.
      // Fog colour equals the sky horizon in every palette, so the fully
      // fogged sea meets the sky with no visible square edge.
      { zenith: "#0a1030", horizon: "#24365e", sun: "#9db8e8", sunIntensity: 1.05, sky: 0.58, fog: "#24365e", exposure: 1.02, waterSky: "#2a3d63", glint: "#b9cdf5", deep: "#0d2f47", shallow: "#1f5a72" },
      { zenith: "#4a6a9c", horizon: "#d8c8d8", sun: "#ffd8b0", sunIntensity: 1.9, sky: 0.8, fog: "#d0c8d8", exposure: 1.0, waterSky: "#b8b4c4", glint: "#ffd8b0", deep: "#1a5a74", shallow: "#4d9aa4" },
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
    // The sea and the (unlit) ocean floor follow the time of day too, or the
    // water stays noon-blue under a night sky.
    this.water.setLighting(new Color(p.waterSky), new Color(p.glint), new Color(p.deep), new Color(p.shallow));
    const dim = Math.min(1, Math.max(0.3, p.sunIntensity / 2.5));
    this.oceanFloorMaterial.color.copy(this.seaBedColor).multiplyScalar(dim);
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
    this.followShadowCamera();
  }

  /**
   * Recentres the sun's shadow frustum on the camera's ground point, snapped
   * to shadow texels so the shadows do not crawl as the camera moves.
   */
  private followShadowCamera(): void {
    const target = this.cameraRig.targetPoint;
    const texel = (SHADOW_REACH * 2) / Math.max(1, this.sun.shadow.mapSize.x);
    const snap = (v: number) => Math.round(v / texel) * texel;
    const focusX = snap(target.x);
    const focusZ = snap(target.z);
    if (focusX === this.shadowFocusX && focusZ === this.shadowFocusZ) return;
    this.shadowFocusX = focusX;
    this.shadowFocusZ = focusZ;
    this.sun.target.position.set(focusX, 0, focusZ);
    this.sun.position.set(
      focusX + this.sunDirection.x * SHADOW_DISTANCE,
      this.sunDirection.y * SHADOW_DISTANCE,
      focusZ + this.sunDirection.z * SHADOW_DISTANCE,
    );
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
