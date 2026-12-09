/**
 * The sky: a large dome with a colour gradient from the horizon to the zenith,
 * a sun with a soft glow, and slow drifting clouds. Drawn behind everything.
 */
import {
  BackSide,
  Color,
  Mesh,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vDirection;

  void main() {
    vDirection = position;
    vec4 positionOnDome = modelMatrix * vec4(position, 1.0);
    // The dome follows the camera, so the horizon never slides away when the camera moves.
    vec4 cameraPositionOnDome = vec4(cameraPosition.x, 0.0, cameraPosition.z, 1.0);
    gl_Position = projectionMatrix * viewMatrix * (positionOnDome + cameraPositionOnDome);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  uniform float uTime;

  varying vec3 vDirection;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec3 direction = normalize(vDirection);
    float height = direction.y;

    vec3 color = mix(uHorizonColor, uZenithColor, pow(smoothstep(-0.04, 0.62, height), 0.75));

    // Warm light around the sun, and the sun itself.
    float sunAmount = max(dot(direction, uSunDirection), 0.0);
    color += uSunColor * pow(sunAmount, 10.0) * 0.2;
    color += uSunColor * pow(sunAmount, 900.0) * 2.2;

    // Clouds: soft bands that drift slowly across the sky.
    if (height > 0.0) {
      vec2 skyPlane = direction.xz / (height + 0.12);
      vec2 drift = vec2(uTime * 0.004, uTime * 0.0016);
      float cloudNoise = noise(skyPlane * 0.9 + drift) * 0.6
                       + noise(skyPlane * 2.1 - drift * 1.3) * 0.28
                       + noise(skyPlane * 4.7 + drift * 0.7) * 0.12;
      float clouds = smoothstep(0.52, 0.78, cloudNoise);
      clouds *= smoothstep(0.02, 0.16, height);
      // Clouds take the sun's brightness: bright by day, dim under the night
      // palette's dark blue sun instead of glowing white after dark.
      float sunBrightness = clamp(dot(uSunColor, vec3(0.3333)) * 1.35, 0.18, 1.0);
      vec3 cloudColor = mix(vec3(0.82, 0.85, 0.9), vec3(1.0, 0.99, 0.96), sunAmount) * sunBrightness;
      color = mix(color, cloudColor, clouds * 0.85);
    }

    // A haze that hides the seam between the sea and the sky.
    float haze = 1.0 - smoothstep(-0.02, 0.1, height);
    color = mix(color, uHorizonColor, haze * 0.6);

    gl_FragColor = vec4(color, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Sky {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly geometry: SphereGeometry;

  constructor(sunDirection: Vector3) {
    this.geometry = new SphereGeometry(900, 32, 16);
    this.material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uZenithColor: { value: new Color("#2f6fb8") },
        uHorizonColor: { value: new Color("#c9dcea") },
        uSunColor: { value: new Color("#fff1c9") },
        uSunDirection: { value: sunDirection },
        uTime: { value: 0 },
      },
      side: BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.name = "sky";
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }

  addTo(scene: Scene): void {
    scene.add(this.mesh);
  }

  update(timeSeconds: number): void {
    this.material.uniforms.uTime!.value = timeSeconds;
  }

  /** Changes the sky's colours, for the lighting settings (IN DARKEST NIGHT). */
  setPalette(zenith: string, horizon: string, sun: string): void {
    (this.material.uniforms.uZenithColor!.value as Color).set(zenith);
    (this.material.uniforms.uHorizonColor!.value as Color).set(horizon);
    (this.material.uniforms.uSunColor!.value as Color).set(sun);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
