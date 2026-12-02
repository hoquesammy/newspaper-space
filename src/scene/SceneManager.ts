import * as THREE from 'three';
import { CINEMATIC_LIGHTING } from '../shaders/pageCurl.glsl';

export interface SceneManagerOptions {
  canvas: HTMLCanvasElement;
  width?: number;
  height?: number;
}

export interface SceneLights {
  ambientLight: THREE.AmbientLight;
  hemiLight: THREE.HemisphereLight;
  brownLamp: THREE.PointLight;
  yellowLamp: THREE.PointLight;
}

export interface LiveLampPositions {
  lamp1: THREE.Vector3;
  lamp2: THREE.Vector3;
}

function clampUnit(value: number): number {
  if (value < -1) return -1;
  if (value > 1) return 1;
  return value;
}

/**
 * Manages the WebGLRenderer, Three.js Scene, deep museum-dark fog, and the
 * twin saturated brown-amber + golden-yellow overhead PointLight rig with
 * interactive mouse lamp parallax.
 */
export class SceneManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly lights: SceneLights;

  private readonly baseLamp1Pos: THREE.Vector3;
  private readonly baseLamp2Pos: THREE.Vector3;
  private readonly liveLampPositions: LiveLampPositions;
  private disposed = false;

  constructor(options: SceneManagerOptions) {
    const width = options.width ?? window.innerWidth;
    const height = options.height ?? window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = CINEMATIC_LIGHTING.toneMappingExposure;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(CINEMATIC_LIGHTING.backgroundHex);
    this.scene.fog = new THREE.FogExp2(
      CINEMATIC_LIGHTING.fogHex,
      CINEMATIC_LIGHTING.fogDensity,
    );

    // 1. Very low moody warm ambient + hemisphere fill so twin overhead lamps
    // carve dramatic pools of warm light and deep archival shadow (no flat wash).
    const ambientLight = new THREE.AmbientLight(
      CINEMATIC_LIGHTING.ambientHex,
      CINEMATIC_LIGHTING.ambientIntensity,
    );
    this.scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(
      CINEMATIC_LIGHTING.hemiSkyHex,
      CINEMATIC_LIGHTING.hemiGroundHex,
      CINEMATIC_LIGHTING.hemiIntensity,
    );
    this.scene.add(hemiLight);

    // 2. Top-Left-Front Warm Brown-Amber Lamp (#d96e1c) casting crisp 2048x2048 soft shadows
    this.baseLamp1Pos = CINEMATIC_LIGHTING.lamp1Position.clone();
    const brownLamp = new THREE.PointLight(
      CINEMATIC_LIGHTING.lamp1ColorHex,
      CINEMATIC_LIGHTING.lamp1Intensity,
      36.0,
      2.0,
    );
    brownLamp.position.copy(this.baseLamp1Pos);
    brownLamp.castShadow = true;
    brownLamp.shadow.mapSize.set(2048, 2048);
    brownLamp.shadow.bias = -0.0005;
    brownLamp.shadow.normalBias = 0.02;
    brownLamp.shadow.radius = 3.2;
    brownLamp.shadow.camera.near = 0.8;
    brownLamp.shadow.camera.far = 26.0;
    this.scene.add(brownLamp);

    // 3. Top-Right-Back Saturated Golden-Yellow Lamp (#f5b824) casting 1024x1024 soft shadows
    this.baseLamp2Pos = CINEMATIC_LIGHTING.lamp2Position.clone();
    const yellowLamp = new THREE.PointLight(
      CINEMATIC_LIGHTING.lamp2ColorHex,
      CINEMATIC_LIGHTING.lamp2Intensity,
      36.0,
      2.0,
    );
    yellowLamp.position.copy(this.baseLamp2Pos);
    yellowLamp.castShadow = true;
    yellowLamp.shadow.mapSize.set(1024, 1024);
    yellowLamp.shadow.bias = -0.0005;
    yellowLamp.shadow.normalBias = 0.02;
    yellowLamp.shadow.radius = 3.4;
    yellowLamp.shadow.camera.near = 0.8;
    yellowLamp.shadow.camera.far = 26.0;
    this.scene.add(yellowLamp);

    this.lights = {
      ambientLight,
      hemiLight,
      brownLamp,
      yellowLamp,
    };

    this.liveLampPositions = {
      lamp1: brownLamp.position,
      lamp2: yellowLamp.position,
    };
  }

  /**
   * Gently shifts the twin overhead point lights by ±0.45 world units in response
   * to normalized desktop pointer coordinates (`nx, ny ∈ [-1, 1]`), creating subtle
   * living specular sheen and micro-shadow drift across the sculpted paper crease.
   */
  public setLampParallax(nx: number, ny: number): void {
    if (this.disposed) return;
    const cx = clampUnit(nx);
    const cy = clampUnit(ny);
    const range = CINEMATIC_LIGHTING.lampParallaxRange;

    const dx = cx * range;
    const dz = cy * range;
    const dy = -cy * (range * 0.28);

    this.lights.brownLamp.position.set(
      this.baseLamp1Pos.x + dx,
      this.baseLamp1Pos.y + dy,
      this.baseLamp1Pos.z + dz,
    );
    this.lights.yellowLamp.position.set(
      this.baseLamp2Pos.x - dx * 0.88,
      this.baseLamp2Pos.y - dy,
      this.baseLamp2Pos.z - dz * 0.88,
    );
  }

  /**
   * Returns live references to both overhead point-light world positions so
   * `NewspaperRig` and `Atmosphere` stay frame-synced with lamp parallax.
   */
  public getLampPositions(): LiveLampPositions {
    return this.liveLampPositions;
  }

  public add(...objects: THREE.Object3D[]): void {
    this.scene.add(...objects);
  }

  public resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
  }

  public render(camera: THREE.Camera): void {
    if (this.disposed) return;
    this.renderer.render(this.scene, camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.lights.brownLamp.shadow.map?.dispose();
    this.lights.yellowLamp.shadow.map?.dispose();
    this.renderer.dispose();
  }
}
