/**
 * The sea: a gently moving water surface with a shallow-to-deep colour, sun glints,
 * a mirror-like tilt towards the sky colour, and foam along the shore.
 * The shore foam reads the ground height from a small texture of the height map.
 */
import {
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  LinearFilter,
  Mesh,
  NoColorSpace,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Texture,
  UniformsLib,
  UniformsUtils,
  UnsignedByteType,
  Vector3,
} from "three";
import type { Terrain } from "../sim/terrain";

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveRadius;

  varying vec3 vWorldPosition;

  #include <fog_pars_vertex>

  void main() {
    vec3 p = position;

    // Waves are strongest near the island, dying to nothing at the edge of
    // this sheet so it meets the flat outer sea at exactly the same height.
    float fromCentre = length(p.xz);
    float waveStrength = 1.0 - smoothstep(uWaveRadius * 0.35, uWaveRadius * 0.985, fromCentre);

    // Three waves travelling in different directions.
    vec2 d1 = vec2(1.0, 0.3);
    vec2 d2 = vec2(-0.4, 1.0);
    vec2 d3 = vec2(0.7, -0.8);
    float f1 = 0.35;
    float f2 = 0.6;
    float f3 = 1.3;
    float a1 = 0.09 * waveStrength;
    float a2 = 0.06 * waveStrength;
    float a3 = 0.03 * waveStrength;
    float s1 = 1.1;
    float s2 = 1.7;
    float s3 = 2.3;

    float p1 = dot(p.xz, d1) * f1 + uTime * s1;
    float p2 = dot(p.xz, d2) * f2 + uTime * s2;
    float p3 = dot(p.xz, d3) * f3 + uTime * s3;

    p.y += sin(p1) * a1 + sin(p2) * a2 + sin(p3) * a3;

    // Lighting normals are computed per fragment (see the fragment shader):
    // interpolating them across these coarse triangles made a woven diamond
    // pattern of facets all over the sea.
    vec4 worldPosition = modelMatrix * vec4(p, 1.0);
    vWorldPosition = worldPosition.xyz;

    vec4 mvPosition = viewMatrix * worldPosition;
    gl_Position = projectionMatrix * mvPosition;

    #include <fog_vertex>
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uHeightMap;
  uniform vec2 uMin;
  uniform float uSize;
  uniform float uHeightOffset;
  uniform float uHeightRange;
  uniform float uWaterLevel;
  uniform float uTime;
  uniform float uWaveRadius;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunDirection;
  uniform vec3 uGlintColor;

  varying vec3 vWorldPosition;

  #include <fog_pars_fragment>

  void main() {
    vec2 uv = (vWorldPosition.xz - uMin) / uSize;
    float ground = texture2D(uHeightMap, clamp(uv, 0.0, 1.0)).r * uHeightRange + uHeightOffset;
    // Outside the island's height map there is only open sea.
    float outside = max(max(-uv.x, uv.x - 1.0), max(-uv.y, uv.y - 1.0));
    ground = mix(ground, uWaterLevel - 30.0, clamp(outside * 8.0, 0.0, 1.0));
    float depth = uWaterLevel - ground;

    vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
    float fromCamera = length(cameraPosition - vWorldPosition);

    // The same three waves the vertex shader displaces, evaluated per
    // fragment so the lighting slope is smooth at any mesh density.
    float fromCentre = length(vWorldPosition.xz);
    float waveStrength = 1.0 - smoothstep(uWaveRadius * 0.35, uWaveRadius * 0.985, fromCentre);
    vec2 wd1 = vec2(1.0, 0.3);
    vec2 wd2 = vec2(-0.4, 1.0);
    vec2 wd3 = vec2(0.7, -0.8);
    float wf1 = 0.35;
    float wf2 = 0.6;
    float wf3 = 1.3;
    float wp1 = dot(vWorldPosition.xz, wd1) * wf1 + uTime * 1.1;
    float wp2 = dot(vWorldPosition.xz, wd2) * wf2 + uTime * 1.7;
    float wp3 = dot(vWorldPosition.xz, wd3) * wf3 + uTime * 2.3;
    float wdx = (cos(wp1) * 0.09 * wf1 * wd1.x + cos(wp2) * 0.06 * wf2 * wd2.x + cos(wp3) * 0.03 * wf3 * wd3.x) * waveStrength * 0.55;
    float wdz = (cos(wp1) * 0.09 * wf1 * wd1.y + cos(wp2) * 0.06 * wf2 * wd2.y + cos(wp3) * 0.03 * wf3 * wd3.y) * waveStrength * 0.55;
    // Fine ripples on top, in two octaves. Everything fades with distance:
    // high-frequency detail far away only shimmers as aliasing dots.
    vec2 ripplePosition = vWorldPosition.xz * 2.3;
    float rippleX = sin(ripplePosition.x * 1.3 + uTime * 1.9) * cos(ripplePosition.y * 1.1 - uTime * 1.4);
    float rippleZ = cos(ripplePosition.x * 0.9 - uTime * 1.2) * sin(ripplePosition.y * 1.5 + uTime * 1.7);
    vec2 finePosition = vWorldPosition.xz * 5.7;
    float fineX = sin(finePosition.x * 0.8 - uTime * 2.6) * cos(finePosition.y * 1.4 + uTime * 2.1);
    float fineZ = cos(finePosition.x * 1.6 + uTime * 2.3) * sin(finePosition.y * 0.7 - uTime * 2.8);
    float rippleFade = 1.0 - smoothstep(30.0, 90.0, fromCamera);
    float fineFade = 1.0 - smoothstep(16.0, 48.0, fromCamera);
    float waveFade = smoothstep(55.0, 150.0, fromCamera);
    vec3 baseNormal = normalize(mix(vec3(-wdx, 1.0, -wdz), vec3(0.0, 1.0, 0.0), waveFade));
    vec3 normal = normalize(baseNormal + vec3(
      rippleX * 0.07 * rippleFade + fineX * 0.04 * fineFade,
      0.0,
      rippleZ * 0.07 * rippleFade + fineZ * 0.04 * fineFade));
    float facing = max(dot(normal, viewDirection), 0.0);
    float skyMix = pow(1.0 - facing, 3.0) * 0.65;

    float shallowness = 1.0 - clamp(depth / 1.8, 0.0, 1.0);
    vec3 color = mix(uDeepColor, uShallowColor, shallowness);
    color = mix(color, uSkyColor, skyMix);

    // Sunlight (or moonlight) glinting off the ripples: a wide sheen with
    // short sparkles on top, sparkles fading out with distance.
    vec3 reflected = reflect(-uSunDirection, normal);
    float sunFacing = max(dot(reflected, viewDirection), 0.0);
    float sheen = pow(sunFacing, 18.0);
    float glint = pow(sunFacing, 240.0);
    color += uGlintColor * (sheen * 0.06 + glint * (0.12 + 0.5 * rippleFade));

    // Foam: a band that breathes in and out along the shore.
    float band = 0.24 + 0.07 * sin(uTime * 1.5 + vWorldPosition.x * 1.1 + vWorldPosition.z * 0.8);
    float foam = 1.0 - smoothstep(band - 0.14, band, depth);
    float streaks = 0.75 + 0.25 * sin(uTime * 2.2 + vWorldPosition.x * 2.3 - vWorldPosition.z * 1.9);
    foam *= streaks;
    foam = clamp(foam + (1.0 - smoothstep(0.0, 0.06, depth)), 0.0, 1.0);
    color = mix(color, vec3(0.93, 0.96, 0.96), foam * 0.85);

    float alpha = mix(0.84, 0.97, foam);
    gl_FragColor = vec4(color, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export class Water {
  /** The detailed surface near the island. */
  readonly mesh: Mesh;
  /** A flat sheet that carries the sea out to the horizon. */
  readonly outerMesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly outerMaterial: ShaderMaterial;
  private readonly geometry: PlaneGeometry;
  private readonly outerGeometry: PlaneGeometry;
  private readonly heightTexture: Texture;

  /** Both sheets share the shader but not the material (inner transparent, outer opaque). */
  private get allMaterials(): ShaderMaterial[] {
    return [this.material, this.outerMaterial];
  }

  /** Recolours sky tint, water bodies and sun glint for a lighting mode. */
  setLighting(skyColor: Color, glintColor: Color, deepColor?: Color, shallowColor?: Color): void {
    for (const material of this.allMaterials) {
      (material.uniforms.uSkyColor!.value as Color).copy(skyColor);
      (material.uniforms.uGlintColor!.value as Color).copy(glintColor);
      if (deepColor) (material.uniforms.uDeepColor!.value as Color).copy(deepColor);
      if (shallowColor) (material.uniforms.uShallowColor!.value as Color).copy(shallowColor);
    }
  }

  /** RED TIDE cheat: turns the water red. */
  setTint(hex: number): void {
    const c = new Color(hex);
    for (const material of this.allMaterials) {
      material.uniforms.uDeepColor!.value.copy(c).multiplyScalar(0.7);
      material.uniforms.uShallowColor!.value.copy(c).lerp(new Color("#ffffff"), 0.25);
    }
  }

  constructor(terrain: Terrain, sunDirection: Vector3, skyColor: Color) {
    const width = terrain.cells * terrain.cellSize;
    // The detailed surface covers the island and a margin around it.
    const innerExtent = width * 1.7;
    this.geometry = new PlaneGeometry(innerExtent, innerExtent, 112, 112);
    this.geometry.rotateX(-Math.PI / 2);

    this.heightTexture = createHeightTexture(terrain);

    this.material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        {
          uTime: { value: 0 },
          uWaveRadius: { value: innerExtent * 0.5 },
          uHeightMap: { value: null },
          uMin: { value: [terrain.minX, terrain.minZ] },
          uSize: { value: width },
          uHeightOffset: { value: terrain.minHeight },
          uHeightRange: { value: terrain.maxHeight - terrain.minHeight },
          uWaterLevel: { value: terrain.waterLevel },
          uDeepColor: { value: new Color("#1d6f86") },
          uShallowColor: { value: new Color("#55c0c4") },
          uSkyColor: { value: skyColor },
          uSunDirection: { value: sunDirection },
          uGlintColor: { value: new Color("#fff2d9") },
        },
      ]),
      transparent: true,
      fog: true,
      depthWrite: false,
    });
    this.material.uniforms.uHeightMap!.value = this.heightTexture;

    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.position.y = terrain.waterLevel;
    this.mesh.name = "water";
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;

    // The outer sea is a subdivided opaque plane just under the detailed
    // sheet, reaching past the horizon (inside the camera's far plane).
    // Earlier versions used a few enormous triangles (a square frame, then a
    // ring) whose fills failed to rasterize over the sea floor on some GPUs
    // when vertices fell behind the camera or past the far plane; a grid of
    // modest triangles has no such failure and needs no hole or seam.
    this.outerMaterial = this.material.clone();
    this.outerMaterial.transparent = false;
    this.outerMaterial.depthWrite = true;
    this.outerGeometry = new PlaneGeometry(4600, 4600, 28, 28);
    this.outerGeometry.rotateX(-Math.PI / 2);
    this.outerMesh = new Mesh(this.outerGeometry, this.outerMaterial);
    this.outerMesh.position.y = terrain.waterLevel - 0.35;
    this.outerMesh.name = "water-outer";
    this.outerMesh.frustumCulled = false;
  }

  addTo(scene: Scene): void {
    scene.add(this.mesh);
    scene.add(this.outerMesh);
  }

  /** Moves the waves forward. Call once per frame. */
  update(timeSeconds: number): void {
    for (const material of this.allMaterials) material.uniforms.uTime!.value = timeSeconds;
  }

  dispose(): void {
    this.geometry.dispose();
    this.outerGeometry.dispose();
    this.material.dispose();
    this.outerMaterial.dispose();
    this.heightTexture.dispose();
  }
}

/** Stores the ground heights in the red channel of a small texture, so the water can find the shore. */
function createHeightTexture(terrain: Terrain): Texture {
  const row = terrain.cells + 1;
  const data = new Uint8Array(row * row * 4);
  const range = terrain.maxHeight - terrain.minHeight;
  for (let i = 0; i < row * row; i++) {
    data[i * 4] = Math.round(((terrain.heights[i]! - terrain.minHeight) / range) * 255);
    data[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(data, row, row, RGBAFormat, UnsignedByteType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}
