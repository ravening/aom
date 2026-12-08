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
  Shape,
  ShapeGeometry,
  Path,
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
  varying vec3 vNormal;

  #include <fog_pars_vertex>

  void main() {
    vec3 p = position;

    // Waves are strongest near the island and flat far out, where the surface is coarse.
    float fromCentre = length(p.xz);
    float waveStrength = 1.0 - smoothstep(uWaveRadius * 0.5, uWaveRadius * 0.92, fromCentre);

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

    // Slope of the waves, for lighting.
    float dx = cos(p1) * a1 * f1 * d1.x + cos(p2) * a2 * f2 * d2.x + cos(p3) * a3 * f3 * d3.x;
    float dz = cos(p1) * a1 * f1 * d1.y + cos(p2) * a2 * f2 * d2.y + cos(p3) * a3 * f3 * d3.y;
    vNormal = normalize(vec3(-dx, 1.0, -dz));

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
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunDirection;

  varying vec3 vWorldPosition;
  varying vec3 vNormal;

  #include <fog_pars_fragment>

  void main() {
    vec2 uv = (vWorldPosition.xz - uMin) / uSize;
    float ground = texture2D(uHeightMap, clamp(uv, 0.0, 1.0)).r * uHeightRange + uHeightOffset;
    // Outside the island's height map there is only open sea.
    float outside = max(max(-uv.x, uv.x - 1.0), max(-uv.y, uv.y - 1.0));
    ground = mix(ground, uWaterLevel - 30.0, clamp(outside * 8.0, 0.0, 1.0));
    float depth = uWaterLevel - ground;

    vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
    // Fine ripples added here do not depend on how finely the surface is meshed,
    // so the near and far water look the same.
    vec2 ripplePosition = vWorldPosition.xz * 2.3;
    float rippleX = sin(ripplePosition.x * 1.3 + uTime * 1.9) * cos(ripplePosition.y * 1.1 - uTime * 1.4);
    float rippleZ = cos(ripplePosition.x * 0.9 - uTime * 1.2) * sin(ripplePosition.y * 1.5 + uTime * 1.7);
    // A finer second octave breaks up the regular pattern of the first.
    vec2 finePosition = vWorldPosition.xz * 5.7;
    float fineX = sin(finePosition.x * 0.8 - uTime * 2.6) * cos(finePosition.y * 1.4 + uTime * 2.1);
    float fineZ = cos(finePosition.x * 1.6 + uTime * 2.3) * sin(finePosition.y * 0.7 - uTime * 2.8);
    // Fade the ripples (and the per-vertex wave slopes) out far away, where
    // they would only shimmer as aliasing dots.
    float fromCamera = length(cameraPosition - vWorldPosition);
    float rippleFade = 1.0 - smoothstep(70.0, 190.0, fromCamera);
    float waveFade = smoothstep(40.0, 120.0, fromCamera);
    vec3 baseNormal = normalize(mix(vNormal, vec3(0.0, 1.0, 0.0), waveFade));
    vec3 normal = normalize(baseNormal + vec3(rippleX + fineX * 0.55, 0.0, rippleZ + fineZ * 0.55) * 0.16 * rippleFade);
    float facing = max(dot(normal, viewDirection), 0.0);
    float skyMix = pow(1.0 - facing, 3.0) * 0.65;

    float shallowness = 1.0 - clamp(depth / 1.8, 0.0, 1.0);
    vec3 color = mix(uDeepColor, uShallowColor, shallowness);
    color = mix(color, uSkyColor, skyMix);

    // Sunlight glinting off the ripples: a wide sheen with short sparkles on top.
    vec3 reflected = reflect(-uSunDirection, normal);
    float sunFacing = max(dot(reflected, viewDirection), 0.0);
    float sheen = pow(sunFacing, 18.0);
    float glint = pow(sunFacing, 380.0);
    color += vec3(1.0, 0.96, 0.85) * (sheen * 0.07 + glint * 0.6);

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
  private readonly geometry: PlaneGeometry;
  private readonly outerGeometry: ShapeGeometry;
  private readonly heightTexture: Texture;

  /** RED TIDE cheat: turns the water red. */
  setTint(hex: number): void {
    const c = new Color(hex);
    this.material.uniforms.uDeepColor!.value.copy(c).multiplyScalar(0.7);
    this.material.uniforms.uShallowColor!.value.copy(c).lerp(new Color("#ffffff"), 0.25);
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

    // The outer sheet is a large square with a square hole for the detailed surface.
    const outer = innerExtent * 12;
    const shape = new Shape();
    shape.moveTo(-outer, -outer);
    shape.lineTo(outer, -outer);
    shape.lineTo(outer, outer);
    shape.lineTo(-outer, outer);
    shape.closePath();
    const hole = new Path();
    // Slightly smaller than the detailed sheet so the two overlap and no
    // hairline gap between their triangles can show.
    const inner = innerExtent * 0.5 - 2;
    hole.moveTo(-inner, -inner);
    hole.lineTo(-inner, inner);
    hole.lineTo(inner, inner);
    hole.lineTo(inner, -inner);
    hole.closePath();
    shape.holes.push(hole);
    this.outerGeometry = new ShapeGeometry(shape);
    this.outerGeometry.rotateX(-Math.PI / 2);
    this.outerMesh = new Mesh(this.outerGeometry, this.material);
    this.outerMesh.position.y = terrain.waterLevel;
    this.outerMesh.name = "water-outer";
    this.outerMesh.renderOrder = 2;
  }

  addTo(scene: Scene): void {
    scene.add(this.mesh);
    scene.add(this.outerMesh);
  }

  /** Moves the waves forward. Call once per frame. */
  update(timeSeconds: number): void {
    this.material.uniforms.uTime!.value = timeSeconds;
  }

  dispose(): void {
    this.geometry.dispose();
    this.outerGeometry.dispose();
    this.material.dispose();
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
