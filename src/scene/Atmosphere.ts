import * as THREE from 'three';
import { CINEMATIC_LIGHTING } from '../shaders/pageCurl.glsl';
import type { TimelineState } from '../types';

export interface AtmosphereLampPositions {
  lamp1: THREE.Vector3;
  lamp2: THREE.Vector3;
}

const BACKDROP_VERTEX_SHADER = /* glsl */ `
varying vec3 vLocalDir;

void main() {
  vLocalDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uNadirColor;
uniform vec3 uLamp1GlowColor;
uniform vec3 uLamp2GlowColor;
uniform vec3 uLamp1Dir;
uniform vec3 uLamp2Dir;

varying vec3 vLocalDir;

void main() {
  vec3 dir = normalize(vLocalDir);
  float h = dir.y;

  // Deep moody dark charcoal-umber studio dome gradient
  vec3 baseGrad = h >= 0.0
    ? mix(uHorizonColor, uZenithColor, pow(clamp(h, 0.0, 1.0), 0.68))
    : mix(uHorizonColor, uNadirColor, pow(clamp(-h, 0.0, 1.0), 0.62));

  // Subtle warm golden-brown overhead radial halos from the twin lamp directions
  float align1 = max(dot(dir, normalize(uLamp1Dir)), 0.0);
  float align2 = max(dot(dir, normalize(uLamp2Dir)), 0.0);

  vec3 halo1 = uLamp1GlowColor * (pow(align1, 4.2) * 0.16 + pow(align1, 14.0) * 0.10);
  vec3 halo2 = uLamp2GlowColor * (pow(align2, 4.4) * 0.14 + pow(align2, 14.0) * 0.09);

  gl_FragColor = vec4(baseGrad + halo1 + halo2, 1.0);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const LIGHT_CONE_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const LIGHT_CONE_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uBeamColor;
uniform float uMaxOpacity;
uniform float uTime;
uniform float uPhaseOffset;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  // vUv.y = 1.0 at lamp apex, 0.0 at bottom of light shaft
  float topFade = smoothstep(1.0, 0.78, vUv.y);
  float bottomFade = smoothstep(0.0, 0.56, vUv.y);
  float axialFade = topFade * pow(bottomFade, 1.35);

  // Soft view-angle Fresnel edge feathering so cone walls never show hard geometric silhouettes
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(vWorldNormal);
  float edgeFeather = pow(abs(dot(N, V)), 1.75);

  // Delicate slow atmospheric drift inside the museum beam
  float airWave = 0.90 + 0.10 * sin(vUv.y * 7.5 - uTime * 0.45 + uPhaseOffset);

  // Fade gently near the newspaper plane so volumetric mist never washes out crisp ink
  float tableGuard = smoothstep(-0.3, 1.6, vWorldPos.y);

  float alpha = axialFade * edgeFeather * airWave * tableGuard * uMaxOpacity;
  if (alpha < 0.0008) discard;

  gl_FragColor = vec4(uBeamColor, alpha);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const DUST_VERTEX_SHADER = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;

uniform float uTime;
uniform float uPixelRatio;
uniform float uSweepDrift;

varying float vAlpha;
varying vec3 vColor;

void main() {
  vec3 pos = position;

  // Ultra-slow museum-air drift + gentle horizontal breeze during fast page sweeps
  pos.x = mod(pos.x - uSweepDrift + 9.0, 18.0) - 9.0;
  pos.y += sin(uTime * 0.28 + aPhase) * 0.18;
  pos.z += cos(uTime * 0.24 + aPhase * 1.37) * 0.14;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float twinkle = 0.42 + 0.58 * sin(uTime * 0.95 + aPhase * 2.9);
  float edgeFade = 1.0 - smoothstep(5.8, 9.0, length(pos.xz));
  float heightFade = smoothstep(-1.8, 0.4, pos.y) * (1.0 - smoothstep(5.8, 7.6, pos.y));
  vAlpha = twinkle * edgeFade * heightFade * 0.52;
  vColor = aColor;

  gl_PointSize = aSize * uPixelRatio * (15.5 / max(-mvPosition.z, 1.0));
}
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
varying float vAlpha;
varying vec3 vColor;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float dist = length(c);
  if (dist > 0.5) discard;

  float glow = pow(1.0 - dist * 2.0, 2.6);
  gl_FragColor = vec4(vColor, glow * vAlpha);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const DOWN_AXIS = new THREE.Vector3(0, -1, 0);

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Museum-grade dark charcoal-umber atmospheric dome with twin warm lamp halos,
 * two ultra-subtle feathered volumetric lamp light cones descending from the
 * brown-amber & golden-yellow overhead point lights, and ~160 ultra-fine warm
 * amber dust motes drifting lazily through the beams.
 */
export class Atmosphere {
  public readonly group: THREE.Group;

  private readonly domeGeo: THREE.SphereGeometry;
  private readonly domeMat: THREE.ShaderMaterial;
  private readonly coneGeo: THREE.CylinderGeometry;
  private readonly cone1Mat: THREE.ShaderMaterial;
  private readonly cone2Mat: THREE.ShaderMaterial;
  private readonly cone1Mesh: THREE.Mesh;
  private readonly cone2Mesh: THREE.Mesh;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.ShaderMaterial;

  private readonly cone1Target = new THREE.Vector3(-0.7, -0.6, 0.45);
  private readonly cone2Target = new THREE.Vector3(0.7, -0.6, -0.35);
  private readonly tempDir = new THREE.Vector3();

  private sweepDrift = 0;
  private lastTime = -1;

  constructor(moteCount = 160) {
    this.group = new THREE.Group();
    this.group.name = 'Atmosphere';

    const lamp1Base = CINEMATIC_LIGHTING.lamp1Position;
    const lamp2Base = CINEMATIC_LIGHTING.lamp2Position;

    // 1. Deep Moody Charcoal-Umber Studio Dome with Subtle Overhead Twin-Lamp Halos
    this.domeGeo = new THREE.SphereGeometry(52, 32, 20);
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x060509) },
        uHorizonColor: { value: new THREE.Color(0x130f0d) },
        uNadirColor: { value: new THREE.Color(0x08060a) },
        uLamp1GlowColor: { value: new THREE.Color(CINEMATIC_LIGHTING.lamp1ColorHex) },
        uLamp2GlowColor: { value: new THREE.Color(CINEMATIC_LIGHTING.lamp2ColorHex) },
        uLamp1Dir: { value: lamp1Base.clone().normalize() },
        uLamp2Dir: { value: lamp2Base.clone().normalize() },
      },
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const domeMesh = new THREE.Mesh(this.domeGeo, this.domeMat);
    domeMesh.renderOrder = -10;
    this.group.add(domeMesh);

    // 2. Two Ultra-Subtle Volumetric Warm Lamp Light Cones (apex at local origin, pointing -Y)
    const coneHeight = 11.2;
    this.coneGeo = new THREE.CylinderGeometry(0.42, 4.9, coneHeight, 36, 1, true);
    this.coneGeo.translate(0, -coneHeight * 0.5, 0);

    this.cone1Mat = new THREE.ShaderMaterial({
      uniforms: {
        uBeamColor: { value: new THREE.Color(CINEMATIC_LIGHTING.lamp1ColorHex) },
        uMaxOpacity: { value: 0.055 },
        uTime: { value: 0 },
        uPhaseOffset: { value: 0.0 },
      },
      vertexShader: LIGHT_CONE_VERTEX_SHADER,
      fragmentShader: LIGHT_CONE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.cone2Mat = new THREE.ShaderMaterial({
      uniforms: {
        uBeamColor: { value: new THREE.Color(CINEMATIC_LIGHTING.lamp2ColorHex) },
        uMaxOpacity: { value: 0.05 },
        uTime: { value: 0 },
        uPhaseOffset: { value: 2.4 },
      },
      vertexShader: LIGHT_CONE_VERTEX_SHADER,
      fragmentShader: LIGHT_CONE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.cone1Mesh = new THREE.Mesh(this.coneGeo, this.cone1Mat);
    this.cone1Mesh.renderOrder = 2;
    this.cone1Mesh.frustumCulled = false;
    this.aimCone(this.cone1Mesh, lamp1Base, this.cone1Target);
    this.group.add(this.cone1Mesh);

    this.cone2Mesh = new THREE.Mesh(this.coneGeo, this.cone2Mat);
    this.cone2Mesh.renderOrder = 2;
    this.cone2Mesh.frustumCulled = false;
    this.aimCone(this.cone2Mesh, lamp2Base, this.cone2Target);
    this.group.add(this.cone2Mesh);

    // 3. ~160 Refined, Ultra-Fine Warm Amber Dust Motes Drifting Through the Two Light Cones
    const rng = createSeededRng(19891109);
    const positions = new Float32Array(moteCount * 3);
    const sizes = new Float32Array(moteCount);
    const phases = new Float32Array(moteCount);
    const colors = new Float32Array(moteCount * 3);

    const brownAmber = new THREE.Color(0xe58a34);
    const vintageGold = new THREE.Color(0xf7c654);
    const warmParchment = new THREE.Color(0xf5dfac);
    const tempColor = new THREE.Color();

    for (let i = 0; i < moteCount; i++) {
      // Cluster ~72% of motes softly within the twin overhead lamp corridors
      let x: number;
      let y: number;
      let z: number;

      if (i < Math.floor(moteCount * 0.36)) {
        // Lamp 1 (brown-amber) shaft corridor
        const t = rng();
        const spread = 1.4 + t * 3.8;
        x = THREE.MathUtils.lerp(lamp1Base.x, this.cone1Target.x, t) + (rng() - 0.5) * spread;
        y = THREE.MathUtils.lerp(lamp1Base.y - 0.8, 0.35, t) + (rng() - 0.5) * 0.9;
        z = THREE.MathUtils.lerp(lamp1Base.z, this.cone1Target.z, t) + (rng() - 0.5) * spread;
        tempColor.copy(brownAmber).lerp(warmParchment, rng() * 0.45);
      } else if (i < Math.floor(moteCount * 0.72)) {
        // Lamp 2 (golden-yellow) shaft corridor
        const t = rng();
        const spread = 1.4 + t * 3.8;
        x = THREE.MathUtils.lerp(lamp2Base.x, this.cone2Target.x, t) + (rng() - 0.5) * spread;
        y = THREE.MathUtils.lerp(lamp2Base.y - 0.8, 0.35, t) + (rng() - 0.5) * 0.9;
        z = THREE.MathUtils.lerp(lamp2Base.z, this.cone2Target.z, t) + (rng() - 0.5) * spread;
        tempColor.copy(vintageGold).lerp(warmParchment, rng() * 0.42);
      } else {
        // Ambient perimeter air motes (upper & subtle lower void)
        x = (rng() - 0.5) * 16.5;
        y = -1.2 + rng() * 7.6;
        z = (rng() - 0.5) * 13.5;
        tempColor.copy(brownAmber).lerp(vintageGold, rng());
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      // Ultra-fine cinematic dust motes (smaller than before)
      sizes[i] = 1.15 + rng() * 2.1;
      phases[i] = rng() * Math.PI * 2;

      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.dustGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uSweepDrift: { value: 0 },
      },
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(this.dustGeo, this.dustMat);
    points.frustumCulled = false;
    points.renderOrder = 15;
    this.group.add(points);
  }

  private aimCone(
    cone: THREE.Mesh,
    origin: THREE.Vector3,
    target: THREE.Vector3,
  ): void {
    cone.position.copy(origin);
    this.tempDir.subVectors(target, origin).normalize();
    cone.quaternion.setFromUnitVectors(DOWN_AXIS, this.tempDir);
  }

  public update(
    elapsedTime: number,
    timeline?: TimelineState,
    lampPositions?: AtmosphereLampPositions,
  ): void {
    const dt =
      this.lastTime < 0
        ? 0
        : Math.min(0.1, Math.max(0, elapsedTime - this.lastTime));
    this.lastTime = elapsedTime;

    const sweepBoost = timeline ? timeline.sweepVelocity * 1.25 : 0;
    this.sweepDrift += dt * (0.075 + sweepBoost);

    this.dustMat.uniforms.uTime.value = elapsedTime;
    this.dustMat.uniforms.uSweepDrift.value = this.sweepDrift;

    this.cone1Mat.uniforms.uTime.value = elapsedTime;
    this.cone2Mat.uniforms.uTime.value = elapsedTime;

    if (lampPositions) {
      this.aimCone(this.cone1Mesh, lampPositions.lamp1, this.cone1Target);
      this.aimCone(this.cone2Mesh, lampPositions.lamp2, this.cone2Target);
      (this.domeMat.uniforms.uLamp1Dir.value as THREE.Vector3)
        .copy(lampPositions.lamp1)
        .normalize();
      (this.domeMat.uniforms.uLamp2Dir.value as THREE.Vector3)
        .copy(lampPositions.lamp2)
        .normalize();
    }
  }

  public resize(): void {
    this.dustMat.uniforms.uPixelRatio.value = Math.min(
      window.devicePixelRatio || 1,
      2,
    );
  }

  public dispose(): void {
    this.domeGeo.dispose();
    this.domeMat.dispose();
    this.coneGeo.dispose();
    this.cone1Mat.dispose();
    this.cone2Mat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
  }
}
