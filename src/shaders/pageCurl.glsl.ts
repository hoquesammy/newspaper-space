import * as THREE from 'three';
import { LIGHTING_CONFIG, PAGE_HEIGHT, PAGE_WIDTH } from '../config/theme';

/**
 * Shared twin-lamp high-contrast moody lighting parameters used by both
 * `SceneManager` and our custom GLSL page shaders so PBR surfaces (paper stacks,
 * spine cord) and custom shader surfaces (turning leaves + sculpted open spread)
 * respond identically to the twin saturated top point lights.
 */
export const CINEMATIC_LIGHTING = {
  backgroundHex: LIGHTING_CONFIG.background,
  fogHex: LIGHTING_CONFIG.fogColor,
  fogDensity: 0.017,
  // Low moody ambient & hemisphere fill so lighting feels theatrical & directional
  ambientHex: LIGHTING_CONFIG.ambientColor,
  ambientIntensity: LIGHTING_CONFIG.ambientIntensity,
  hemiSkyHex: LIGHTING_CONFIG.hemiSkyColor,
  hemiGroundHex: LIGHTING_CONFIG.hemiGroundColor,
  hemiIntensity: LIGHTING_CONFIG.hemiIntensity,
  // Lamp 1: Top-Left-Front saturated warm brown-amber point light
  lamp1ColorHex: LIGHTING_CONFIG.brownLampColor,
  lamp1Intensity: LIGHTING_CONFIG.brownLampIntensity,
  lamp1Position: new THREE.Vector3(
    LIGHTING_CONFIG.brownLampPosition.x,
    LIGHTING_CONFIG.brownLampPosition.y,
    LIGHTING_CONFIG.brownLampPosition.z,
  ),
  // Lamp 2: Top-Right-Back saturated golden-yellow point light
  lamp2ColorHex: LIGHTING_CONFIG.yellowLampColor,
  lamp2Intensity: LIGHTING_CONFIG.yellowLampIntensity,
  lamp2Position: new THREE.Vector3(
    LIGHTING_CONFIG.yellowLampPosition.x,
    LIGHTING_CONFIG.yellowLampPosition.y,
    LIGHTING_CONFIG.yellowLampPosition.z,
  ),
  // Interactive mouse lamp parallax displacement (±0.45 world units)
  lampParallaxRange: 0.45,
  // Richer, less bright museum-grade cinema exposure
  toneMappingExposure: LIGHTING_CONFIG.toneMappingExposure,
} as const;

export interface SharedLampUniformTargets {
  lamp1Pos?: THREE.Vector3;
  lamp2Pos?: THREE.Vector3;
}

function createSharedLightingUniforms(targets?: SharedLampUniformTargets) {
  return {
    uLamp1Pos: {
      value: targets?.lamp1Pos ?? CINEMATIC_LIGHTING.lamp1Position.clone(),
    },
    uLamp1Color: { value: new THREE.Color(CINEMATIC_LIGHTING.lamp1ColorHex) },
    uLamp2Pos: {
      value: targets?.lamp2Pos ?? CINEMATIC_LIGHTING.lamp2Position.clone(),
    },
    uLamp2Color: { value: new THREE.Color(CINEMATIC_LIGHTING.lamp2ColorHex) },
    uHemiSkyColor: { value: new THREE.Color(CINEMATIC_LIGHTING.hemiSkyHex) },
    uHemiGroundColor: {
      value: new THREE.Color(CINEMATIC_LIGHTING.hemiGroundHex),
    },
  };
}

/**
 * Shared GLSL cinematic color-grade helper applied before ACES tone mapping:
 * - Boosts saturation (~1.28x) around perceptual luminance so brown & yellow
 *   lamp pools render richly archival on crisp white newsprint.
 * - Applies a velvety filmic S-curve contrast (pow 1.12 + smooth toe/shoulder)
 *   preserving HDR highlights while deepening carbon inks.
 */
const CINEMATIC_GRADE_GLSL = /* glsl */ `
vec3 applyCinematicGrade(vec3 col) {
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 graded = max(mix(vec3(luma), col, 1.28), vec3(0.0));
  graded = pow(graded, vec3(1.12));
  vec3 base = clamp(graded, 0.0, 1.0);
  vec3 over = max(graded - 1.0, vec3(0.0));
  vec3 sCurve = base * base * (3.0 - 2.0 * base);
  return mix(base, sCurve, 0.22) + over;
}
`;

/**
 * Shared GLSL page deformation math used identically by both the shaded
 * `TurningPageMaterial` and `TurningPageDepthMaterial` so cast shadows match
 * curved turning pages with exact precision.
 */
const PAGE_CURL_COMMON_GLSL = /* glsl */ `
const float PI = 3.14159265359;

uniform float uTurnProgress;
uniform float uCurlStrength;
uniform float uVelocity;
uniform float uTime;
uniform float uDropFlex;
uniform float uCornerLead;
uniform float uRestArchScale;
uniform float uPageWidth;
uniform float uPageHeight;

// Evaluates curved 3D local position for a hinged leaf:
// pageUv.x in [0, 1] (0 = spine at x=0, 1 = outer edge at x=uPageWidth)
// pageUv.y in [0, 1] (1 = top edge -Z, 0 = bottom edge +Z)
vec3 evalTurningPagePos(vec2 pageUv) {
  float u = clamp(pageUv.x, 0.0, 1.0);
  float v = clamp(pageUv.y, 0.0, 1.0);
  float zNorm = (0.5 - v) * 2.0; // -1 at top (-Z), +1 at bottom (+Z)
  float zBase = zNorm * (uPageHeight * 0.5);

  float p = clamp(uTurnProgress, 0.0, 1.0);
  float turnEnv = sin(p * PI);

  // Subtle diagonal corner-lead twist (bottom/top corner leads like fingertips lifting paper)
  // Strictly zero at p=0 and p=1 thanks to turnEnv.
  float cornerOffset = uCornerLead * zNorm * turnEnv * (0.28 + 0.72 * u);
  float pLocal = clamp(p + cornerOffset, 0.0, 1.0);
  float localEnv = sin(pLocal * PI);

  // Organic outer-edge lag due to air resistance and paper flexibility
  float lag = (0.30 + 0.24 * uVelocity) * uCurlStrength;
  float pBent = clamp(pLocal * (1.0 + lag) - lag * pow(u, 1.22), 0.0, 1.0);

  // Subtle lift lead right as the page starts peeling off the right stack
  float liftPeel = sin(pLocal * PI) * (1.0 - pLocal) * 0.14 * uCurlStrength * pow(u, 1.6);
  float angle = clamp(pBent * PI + liftPeel, 0.0, PI);

  float c = cos(angle);
  float s = sin(angle);

  // Exact sculpted resting spread contour so turning leaves NEVER intersect the open spread
  // at uTurnProgress -> 0.0 (lifting off right page) or uTurnProgress -> 1.0 (settling on left page)
  float restArch = 0.052 * sin(pow(u, 0.72) * PI * 0.90);
  float restRipple = 0.004 * sin(zNorm * PI * 1.5 + u * 2.2) * u;
  float restContour = (restArch + restRipple) * uRestArchScale;

  // Parabolic-cylindrical broadsheet arch peaking gracefully ~1.2 - 1.55 units above table
  float xPos = u * uPageWidth * c;
  // Subtle outward horizontal arch bow to preserve natural broadsheet fullness
  xPos += s * sin(u * PI) * 0.30 * uCurlStrength * cos(pLocal * PI);

  float archShape = (0.86 * sin(u * PI * 0.76) + 0.20 * u) * s;
  float peakScale = 1.16 + 0.24 * uCurlStrength + 0.14 * uVelocity;
  float yPos = restContour + archShape * peakScale;

  // Aerodynamic flutter waves traveling along outer edge proportional to sweep velocity
  float flutterMask = pow(u, 1.55) * localEnv * uVelocity;
  float wave1 = sin(u * 9.5 - uTime * 21.0 + zNorm * 2.5);
  float wave2 = cos(u * 15.5 - uTime * 30.0 - zNorm * 3.6) * 0.42;
  float flutter = (wave1 + wave2) * 0.085 * flutterMask;
  yPos += flutter * (0.45 + 0.55 * abs(c));
  xPos -= flutter * 0.45 * s;

  // Subtle conical Z pull-in when bent diagonally so paper feels taut
  float zPos = zBase * (1.0 - 0.018 * u * localEnv * uCurlStrength);

  // Organic aerodynamic billowing & drape while flying through open space before opening
  float flyBillow = sin(u * PI) * 0.34 + 0.16 * u * (1.0 - 0.42 * zNorm * zNorm);
  float flyWave = 0.075 * sin(u * 4.5 - uTime * 5.2 + zNorm * 1.4) * u;
  float dropArch = uDropFlex * (flyBillow + flyWave) * (1.0 - turnEnv);
  yPos += dropArch;

  // Floor guarantee keeps flexed/fluttered edges strictly above the sculpted resting contour
  yPos = max(yPos, restContour);

  return vec3(xPos, yPos, zPos);
}
`;

const TURNING_PAGE_VERTEX_SHADER = /* glsl */ `
${PAGE_CURL_COMMON_GLSL}

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vArchHeight;

void main() {
  vUv = uv;

  vec3 pos = evalTurningPagePos(uv);
  vArchHeight = pos.y;

  // Accurate finite-difference bent surface normal in local space
  float eps = 0.005;
  vec3 posUPlus  = evalTurningPagePos(vec2(min(1.0, uv.x + eps), uv.y));
  vec3 posUMinus = evalTurningPagePos(vec2(max(0.0, uv.x - eps), uv.y));
  vec3 posVPlus  = evalTurningPagePos(vec2(uv.x, min(1.0, uv.y + eps)));
  vec3 posVMinus = evalTurningPagePos(vec2(uv.x, max(0.0, uv.y - eps)));

  // Increasing uv.x moves +X (at p=0); increasing uv.y moves -Z.
  // Right-handed cross(+X, -Z) = +Y (upward normal on front face).
  vec3 tangentU = posUPlus - posUMinus;
  vec3 tangentV = posVPlus - posVMinus;
  vec3 bentNormal = normalize(cross(tangentU, tangentV));

  vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * bentNormal);

  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const TURNING_PAGE_FRAGMENT_SHADER = /* glsl */ `
const float PI = 3.14159265359;

uniform sampler2D uFrontMap;
uniform sampler2D uBackMap;
uniform sampler2D uBumpMap;
uniform float uHasBumpMap;
uniform float uTurnProgress;
uniform float uVelocity;
uniform float uOpacity;
uniform float uSheenTime;

uniform vec3 uLamp1Pos;
uniform vec3 uLamp1Color;
uniform vec3 uLamp2Pos;
uniform vec3 uLamp2Color;
uniform vec3 uHemiSkyColor;
uniform vec3 uHemiGroundColor;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vArchHeight;

${CINEMATIC_GRADE_GLSL}

vec3 samplePaperMotionBlur(sampler2D tex, vec2 uv, float blurRadius) {
  if (blurRadius < 0.0008) {
    return texture2D(tex, uv).rgb;
  }
  vec3 c0 = texture2D(tex, vec2(clamp(uv.x - blurRadius * 1.5, 0.002, 0.998), uv.y)).rgb * 0.12;
  vec3 c1 = texture2D(tex, vec2(clamp(uv.x - blurRadius * 0.7, 0.002, 0.998), uv.y)).rgb * 0.22;
  vec3 c2 = texture2D(tex, uv).rgb * 0.32;
  vec3 c3 = texture2D(tex, vec2(clamp(uv.x + blurRadius * 0.7, 0.002, 0.998), uv.y)).rgb * 0.22;
  vec3 c4 = texture2D(tex, vec2(clamp(uv.x + blurRadius * 1.5, 0.002, 0.998), uv.y)).rgb * 0.12;
  return c0 + c1 + c2 + c3 + c4;
}

void main() {
  // Horizontally mirror U on back face so flipped print reads left-to-right naturally
  vec2 sampleUv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);

  // Motion-blur scales naturally with sweep velocity, mid-turn envelope, and distance from spine
  float turnEnv = sin(clamp(uTurnProgress, 0.0, 1.0) * PI);
  float motionBlur = uVelocity * turnEnv * (0.20 + 0.80 * vUv.x) * 0.026;

  vec3 albedo = gl_FrontFacing
    ? samplePaperMotionBlur(uFrontMap, sampleUv, motionBlur)
    : samplePaperMotionBlur(uBackMap, sampleUv, motionBlur);

  vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);

  // Subtle fibrous newsprint micro-bump perturbation
  if (uHasBumpMap > 0.5) {
    float bC = texture2D(uBumpMap, sampleUv).r;
    float bX = texture2D(uBumpMap, sampleUv + vec2(0.002, 0.0)).r;
    float bY = texture2D(uBumpMap, sampleUv + vec2(0.0, 0.002)).r;
    vec3 bumpPerturb = vec3((bC - bX) * 0.24, 0.0, (bY - bC) * 0.24);
    N = normalize(N + bumpPerturb);
  }

  vec3 V = normalize(cameraPosition - vWorldPos);

  // --- Twin Top Point Lights with Physical Distance Falloff ---
  vec3 toL1 = uLamp1Pos - vWorldPos;
  float d1 = length(toL1);
  vec3 L1 = toL1 / max(d1, 0.001);
  float att1 = 1.0 / (1.0 + 0.016 * d1 * d1);

  vec3 toL2 = uLamp2Pos - vWorldPos;
  float d2 = length(toL2);
  vec3 L2 = toL2 / max(d2, 0.001);
  float att2 = 1.0 / (1.0 + 0.016 * d2 * d2);

  // Rich warm incandescent filament core blended into strongly saturated lamp colors
  vec3 lamp1Tint = mix(uLamp1Color, vec3(0.98, 0.80, 0.56), 0.36);
  vec3 lamp2Tint = mix(uLamp2Color, vec3(1.00, 0.92, 0.68), 0.34);

  // Curved-paper normal shading with subtle wrap
  float diff1 = max((dot(N, L1) + 0.08) / 1.08, 0.0) * att1;
  float diff2 = max((dot(N, L2) + 0.08) / 1.08, 0.0) * att2;

  // Warm backlit translucency through curved airborne newsprint
  float back1 = pow(max(dot(-N, L1), 0.0), 1.55) * att1 * turnEnv * 0.32;
  float back2 = pow(max(dot(-N, L2), 0.0), 1.55) * att2 * turnEnv * 0.30;

  // Subtle warm matte-fiber specular sheen from both lamps
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 22.0) * att1 * 0.16;
  float spec2 = pow(max(dot(N, H2), 0.0), 26.0) * att2 * 0.15;

  // Low moody warm hemisphere fill (no flat global daylight!)
  float hemiFactor = N.y * 0.5 + 0.5;
  vec3 hemiLight = mix(uHemiGroundColor, uHemiSkyColor, hemiFactor) * 0.30 + vec3(0.024, 0.018, 0.012);

  // Spine crease ambient occlusion near hinge (vUv.x -> 0)
  float spineAO = mix(0.60, 1.0, smoothstep(0.0, 0.10, vUv.x));
  // Subtle dramatic perimeter falloff so outer corners dip into velvety warm shadow
  float poolFalloff = 1.0 - 0.14 * smoothstep(3.6, 8.2, length(vWorldPos.xz));
  // Arch elevation lifts the leaf gently closer to the twin overhead lamp pools
  float archLiftLight = 1.0 + clamp(vArchHeight * 0.055, 0.0, 0.14);

  vec3 lighting =
    lamp1Tint * ((diff1 * 1.50 + back1) * poolFalloff) +
    lamp2Tint * ((diff2 * 1.40 + back2) * poolFalloff) +
    hemiLight;

  vec3 specContrib = lamp1Tint * spec1 + lamp2Tint * spec2;

  // Delicate golden lamp shimmer sweeping once across the front cover right after Shot 2 cut
  vec3 sheenContrib = vec3(0.0);
  if (gl_FrontFacing && uSheenTime > 0.0 && uSheenTime < 1.0) {
    float diag = sampleUv.x * 0.68 + (1.0 - sampleUv.y) * 0.52;
    float sweepPos = mix(-0.22, 1.38, uSheenTime);
    float band = exp(-pow((diag - sweepPos) / 0.11, 2.0));
    float env = sin(uSheenTime * PI);
    sheenContrib = vec3(1.0, 0.78, 0.34) * (band * env * 0.19);
  }

  vec3 litColor = (albedo * lighting * archLiftLight + specContrib + sheenContrib) * spineAO;
  vec3 finalColor = applyCinematicGrade(litColor);

  gl_FragColor = vec4(finalColor, uOpacity);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const TURNING_PAGE_DEPTH_VERTEX_SHADER = /* glsl */ `
${PAGE_CURL_COMMON_GLSL}

varying vec2 vHighPrecisionZW;

void main() {
  vec3 pos = evalTurningPagePos(uv);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  vHighPrecisionZW = gl_Position.zw;
}
`;

const TURNING_PAGE_DEPTH_FRAGMENT_SHADER = /* glsl */ `
#include <packing>

varying vec2 vHighPrecisionZW;

void main() {
  float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
  gl_FragColor = packDepthToRGBA(fragCoordZ);
}
`;

export interface TurningPageMaterialOptions {
  frontMap: THREE.Texture;
  backMap: THREE.Texture;
  bumpMap?: THREE.Texture | null;
  curlStrength?: number;
  cornerLead?: number;
  restArchScale?: number;
  pageWidth?: number;
  pageHeight?: number;
  transparent?: boolean;
  sharedLamps?: SharedLampUniformTargets;
}

export interface TurningPageUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uFrontMap: THREE.IUniform<THREE.Texture>;
  uBackMap: THREE.IUniform<THREE.Texture>;
  uBumpMap: THREE.IUniform<THREE.Texture | null>;
  uHasBumpMap: THREE.IUniform<number>;
  uTurnProgress: THREE.IUniform<number>;
  uCurlStrength: THREE.IUniform<number>;
  uVelocity: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uDropFlex: THREE.IUniform<number>;
  uCornerLead: THREE.IUniform<number>;
  uRestArchScale: THREE.IUniform<number>;
  uPageWidth: THREE.IUniform<number>;
  uPageHeight: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uSheenTime: THREE.IUniform<number>;
  uLamp1Pos: THREE.IUniform<THREE.Vector3>;
  uLamp1Color: THREE.IUniform<THREE.Color>;
  uLamp2Pos: THREE.IUniform<THREE.Vector3>;
  uLamp2Color: THREE.IUniform<THREE.Color>;
  uHemiSkyColor: THREE.IUniform<THREE.Color>;
  uHemiGroundColor: THREE.IUniform<THREE.Color>;
}

/**
 * Creates a double-sided GLSL ShaderMaterial with realistic 3D parabolic/cylindrical
 * page bending, diagonal corner-lead twist, aerodynamic flutter, twin-lamp brown &
 * yellow shading, cinematic saturation/contrast grading, and velocity-coupled 5-tap motion blur.
 */
export function createTurningPageMaterial(
  options: TurningPageMaterialOptions,
): THREE.ShaderMaterial {
  const uniforms: TurningPageUniforms = {
    uFrontMap: { value: options.frontMap },
    uBackMap: { value: options.backMap },
    uBumpMap: { value: options.bumpMap ?? null },
    uHasBumpMap: { value: options.bumpMap ? 1.0 : 0.0 },
    uTurnProgress: { value: 0.0 },
    uCurlStrength: { value: options.curlStrength ?? 1.0 },
    uVelocity: { value: 0.0 },
    uTime: { value: 0.0 },
    uDropFlex: { value: 0.0 },
    uCornerLead: { value: options.cornerLead ?? 0.075 },
    uRestArchScale: { value: options.restArchScale ?? 1.0 },
    uPageWidth: { value: options.pageWidth ?? PAGE_WIDTH },
    uPageHeight: { value: options.pageHeight ?? PAGE_HEIGHT },
    uOpacity: { value: 1.0 },
    uSheenTime: { value: -1.0 },
    ...createSharedLightingUniforms(options.sharedLamps),
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: TURNING_PAGE_VERTEX_SHADER,
    fragmentShader: TURNING_PAGE_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    transparent: options.transparent ?? false,
    depthWrite: true,
  });
}

/**
 * Creates a matching custom depth material for `mesh.customDepthMaterial` that
 * shares the exact vertex curl uniform objects from `sourceMaterial` so turning
 * pages cast accurate curved moving shadows from the twin top point lights.
 */
export function createTurningPageDepthMaterial(
  sourceMaterial: THREE.ShaderMaterial,
): THREE.ShaderMaterial {
  const src = sourceMaterial.uniforms;
  return new THREE.ShaderMaterial({
    uniforms: {
      uTurnProgress: src.uTurnProgress,
      uCurlStrength: src.uCurlStrength,
      uVelocity: src.uVelocity,
      uTime: src.uTime,
      uDropFlex: src.uDropFlex,
      uCornerLead: src.uCornerLead,
      uRestArchScale: src.uRestArchScale,
      uPageWidth: src.uPageWidth,
      uPageHeight: src.uPageHeight,
    },
    vertexShader: TURNING_PAGE_DEPTH_VERTEX_SHADER,
    fragmentShader: TURNING_PAGE_DEPTH_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// Final Spread Reveal, Target-Directed Per-Section Clarity & Twin-Lamp Material
// ============================================================================

const SPREAD_PAGE_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const SPREAD_PAGE_FRAGMENT_SHADER = /* glsl */ `
const float PI = 3.14159265359;

uniform sampler2D uBasePaperMap;
uniform sampler2D uPrintMap;
uniform sampler2D uBodyMaskMap;
uniform sampler2D uBumpMap;
uniform float uHasBumpMap;

uniform float uMastheadReveal;
uniform float uMastheadCutV;
uniform float uSectionReveals[3];
uniform vec4 uSectionRects[3];

// Target-directed per-section clarity & focus-crystallize wave uniforms
uniform float uSectionClarity[3];
uniform float uSectionFocusWave[3];
uniform float uActiveSectionIdx; // -1.0 if none active on this page, else 0.0 | 1.0 | 2.0
uniform float uSheenTime;        // 0..1 triggers subtle golden light sheen sweep

uniform vec4 uActiveRect;
uniform float uHasAnyActiveSection;
uniform float uPageSide;     // -1.0 = left page, +1.0 = right page
uniform vec3 uSweepShadow;   // x = shadow world X center, y = opacity 0..1, z = width
uniform float uTime;

// Twin top point lights synced live from SceneManager
uniform vec3 uLamp1Pos;
uniform vec3 uLamp1Color;
uniform vec3 uLamp2Pos;
uniform vec3 uLamp2Color;
uniform vec3 uHemiSkyColor;
uniform vec3 uHemiGroundColor;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

${CINEMATIC_GRADE_GLSL}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float paperGrainFbm(vec2 p) {
  float v = 0.0;
  v += 0.55 * valueNoise(p);
  v += 0.30 * valueNoise(p * 2.13 + vec2(7.1, 3.4));
  v += 0.15 * valueNoise(p * 4.57 + vec2(2.3, 9.8));
  return v;
}

// Computes organic ink-soak reveal factor + frontier bloom for a progress value r in [0,1]
vec2 evalInkWave(float r, float flowCoord, float grain) {
  if (r <= 0.001) return vec2(0.0, 0.0);
  if (r >= 0.999) return vec2(1.0, 0.0);

  float frontier = r * 1.28 - 0.14;
  float warpedCoord = flowCoord + (grain - 0.5) * 0.22;
  float reveal = smoothstep(warpedCoord - 0.09, warpedCoord + 0.07, frontier);

  // Soft ink-soak darkening bloom right along the moving reveal edge
  float edgeBand = smoothstep(0.02, 0.48, reveal) * smoothstep(0.98, 0.52, reveal);
  float edgeBloom = edgeBand * sin(r * PI);
  return vec2(reveal, edgeBloom);
}

// Signed distance to a hairline L-shaped corner bracket in aspect-normalized UV space
float sdCornerBracket(vec2 p, vec2 corner, vec2 dir, vec2 armLen) {
  vec2 rel = (p - corner) * dir; // positive along both arm directions
  // Horizontal arm: x in [0, armLen.x], y = 0
  vec2 qH = vec2(rel.x - clamp(rel.x, 0.0, armLen.x), rel.y);
  // Vertical arm: x = 0, y in [0, armLen.y]
  vec2 qV = vec2(rel.x, rel.y - clamp(rel.y, 0.0, armLen.y));
  // Normalize vertical UV distance to match page aspect (4.4 / 7.2 = 0.611)
  vec2 aspect = vec2(1.0, 1.636);
  float dH = length(qH * aspect);
  float dV = length(qV * aspect);
  return min(dH, dV);
}

void main() {
  // Convert WebGL UV (vUv.y = 1 at top) into document UV (docUv.y = 0 at top, 1 at bottom)
  // matching NormalizedRect { u, v, w, h } and uMastheadCutV exactly.
  vec2 docUv = vec2(vUv.x, 1.0 - vUv.y);

  vec3 basePaper = texture2D(uBasePaperMap, vUv).rgb;
  vec3 sharpPrint = texture2D(uPrintMap, vUv).rgb;
  vec4 maskSample = texture2D(uBodyMaskMap, vUv);
  float bodyMask = maskSample.r;
  float rawColorPlateMask = smoothstep(0.25, 0.75, maskSample.g);

  // --- 1. Magic Sequential Ink Reveal & Per-Section Lookup ---
  float grain = paperGrainFbm(docUv * 24.0 + vec2(uPageSide * 3.7, 1.2));
  vec2 revealState = vec2(0.0, 0.0);

  int matchedSecIdx = -1;
  vec2 matchedLocalUv = vec2(0.5);
  float matchedClarity = 0.0;
  float matchedWave = 0.0;

  // Determine which section owns this fragment (independent of masthead cut so full-page
  // sweep bases can pass a [0,0,1,1] clear rect cleanly).
  float pad = 0.012;
  for (int i = 0; i < 3; i++) {
    vec4 rect = uSectionRects[i];
    if (rect.z <= 0.0001 || rect.w <= 0.0001) continue;
    if (
      docUv.x >= rect.x - pad &&
      docUv.x <= rect.x + rect.z + pad &&
      docUv.y >= rect.y - pad &&
      docUv.y <= rect.y + rect.w + pad
    ) {
      matchedSecIdx = i;
      matchedLocalUv = clamp((docUv - rect.xy) / rect.zw, 0.0, 1.0);
      matchedClarity = uSectionClarity[i];
      matchedWave = uSectionFocusWave[i];
    }
  }

  // Masthead / top banner band reveal
  if (docUv.y < uMastheadCutV) {
    float mhV = docUv.y / max(uMastheadCutV, 0.001);
    float mhFlow = docUv.x * 0.72 + mhV * 0.28;
    revealState = evalInkWave(uMastheadReveal, mhFlow, grain);
  } else {
    bool matchedReveal = false;
    for (int i = 0; i < 3; i++) {
      vec4 rect = uSectionRects[i];
      if (rect.z <= 0.0001 || rect.w <= 0.0001) continue;
      if (
        docUv.x >= rect.x - pad &&
        docUv.x <= rect.x + rect.z + pad &&
        docUv.y >= rect.y - pad &&
        docUv.y <= rect.y + rect.w + pad
      ) {
        vec2 local = clamp((docUv - rect.xy) / rect.zw, 0.0, 1.0);
        float secFlow = local.y * 0.66 + local.x * 0.34;
        vec2 secState = evalInkWave(uSectionReveals[i], secFlow, grain);
        if (secState.x >= revealState.x) {
          revealState = secState;
        }
        matchedReveal = true;
      }
    }

    if (!matchedReveal) {
      float anyReveal = max(
        uMastheadReveal,
        max(uSectionReveals[0], max(uSectionReveals[1], uSectionReveals[2]))
      );
      float marginFlow = docUv.y * 0.6 + docUv.x * 0.4;
      revealState = evalInkWave(anyReveal, marginFlow, grain);
    }
  }

  float revealMask = revealState.x;
  float frontierBloom = revealState.y;
  // Gate color-plate lighting by revealMask so unrevealed blank paper never flashes white during page turns!
  float colorPlateMask = rawColorPlateMask * revealMask;

  // --- 2. Target-Directed Per-Section Clarity & 9-Tap Frosted Gaussian Blur ---
  // Unselected sections (including adjacent articles right beside the active section!)
  // keep body text (bodyMask > 0.25) genuinely frosted with a 9-tap Gaussian blur blended
  // ~52% toward white newsprint. Headlines & illustrations remain crisp layout anchors.
  float effectiveClarity = 0.0;
  float focusWaveGleam = 0.0;

  if (matchedSecIdx >= 0) {
    float c = clamp(matchedClarity, 0.0, 1.0);
    float w = clamp(matchedWave, 0.0, 1.0);

    // Silky top-to-bottom focus-crystallize wave as section activates
    float waveFront = w * 1.24 - 0.12;
    float waveCoord = matchedLocalUv.y + (grain - 0.5) * 0.07;
    float waveClear = smoothstep(waveCoord - 0.10, waveCoord + 0.08, waveFront);
    float waveMask = mix(waveClear, 1.0, smoothstep(0.92, 1.0, w));
    effectiveClarity = c * waveMask;

    // Subtle warm amber gleam riding the focus-crystallize frontier
    float edgeBand = smoothstep(0.04, 0.48, waveClear) * smoothstep(0.96, 0.52, waveClear);
    focusWaveGleam = edgeBand * sin(w * PI) * smoothstep(0.02, 0.25, c);
  }

  float bodyWeight = smoothstep(0.22, 0.42, bodyMask);
  float blurAmount = (1.0 - effectiveClarity) * bodyWeight;

  vec3 printColor = sharpPrint;
  if (blurAmount > 0.005) {
    // True 9-tap 2D Gaussian-style frosted blur (aspect-compensated ~0.0055 UV radius)
    vec2 r = vec2(0.0058, 0.0036) * (0.42 + 0.58 * blurAmount);
    vec2 rD = r * 0.72;
    vec3 frosted =
      sharpPrint * 0.20 +
      texture2D(uPrintMap, clamp(vUv + vec2( r.x,  0.0), 0.001, 0.999)).rgb * 0.12 +
      texture2D(uPrintMap, clamp(vUv + vec2(-r.x,  0.0), 0.001, 0.999)).rgb * 0.12 +
      texture2D(uPrintMap, clamp(vUv + vec2( 0.0,  r.y), 0.001, 0.999)).rgb * 0.12 +
      texture2D(uPrintMap, clamp(vUv + vec2( 0.0, -r.y), 0.001, 0.999)).rgb * 0.12 +
      texture2D(uPrintMap, clamp(vUv + vec2( rD.x,  rD.y), 0.001, 0.999)).rgb * 0.08 +
      texture2D(uPrintMap, clamp(vUv + vec2(-rD.x,  rD.y), 0.001, 0.999)).rgb * 0.08 +
      texture2D(uPrintMap, clamp(vUv + vec2( rD.x, -rD.y), 0.001, 0.999)).rgb * 0.08 +
      texture2D(uPrintMap, clamp(vUv + vec2(-rD.x, -rD.y), 0.001, 0.999)).rgb * 0.08;

    // Blend ~52% toward white paper base so unselected body text is cleanly frosted
    printColor = mix(sharpPrint, mix(frosted, basePaper, 0.52), blurAmount);
  }

  // Combine blank newsprint with revealed print + warm ink-soak bloom along reveal edge
  vec3 inkBloomTint = basePaper * vec3(0.76, 0.68, 0.56);
  vec3 albedo = mix(basePaper, printColor, revealMask);
  albedo = mix(albedo, inkBloomTint, frontierBloom * 0.28);

  // --- 3. Theatrical Focus Pool & Warm-Gold Hairline Corner-Bracket Frame ---
  float focusDim = 1.0;
  float inActiveRegion = 0.0;
  float cornerBracketGlow = 0.0;

  if (uHasAnyActiveSection > 0.5) {
    if (uActiveRect.z > 0.0001 && uActiveRect.w > 0.0001) {
      float fPad = 0.013;
      float insideX =
        smoothstep(uActiveRect.x - fPad - 0.022, uActiveRect.x - fPad, docUv.x) *
        (1.0 - smoothstep(uActiveRect.x + uActiveRect.z + fPad, uActiveRect.x + uActiveRect.z + fPad + 0.022, docUv.x));
      float insideY =
        smoothstep(uActiveRect.y - fPad - 0.018, uActiveRect.y - fPad, docUv.y) *
        (1.0 - smoothstep(uActiveRect.y + uActiveRect.w + fPad, uActiveRect.y + uActiveRect.w + fPad + 0.018, docUv.y));
      inActiveRegion = insideX * insideY;
      // Unselected articles dim softly to 0.58; ONLY active section shines at 1.05
      focusDim = mix(0.58, 1.05, inActiveRegion);

      // Animated warm-gold hairline corner brackets framing uActiveRect
      vec2 rMin = uActiveRect.xy - vec2(0.009, 0.006);
      vec2 rMax = uActiveRect.xy + uActiveRect.zw + vec2(0.009, 0.006);
      vec2 armLen = vec2(min(0.042, uActiveRect.z * 0.18), min(0.026, uActiveRect.w * 0.18));

      float dTL = sdCornerBracket(docUv, vec2(rMin.x, rMin.y), vec2( 1.0,  1.0), armLen);
      float dTR = sdCornerBracket(docUv, vec2(rMax.x, rMin.y), vec2(-1.0,  1.0), armLen);
      float dBL = sdCornerBracket(docUv, vec2(rMin.x, rMax.y), vec2( 1.0, -1.0), armLen);
      float dBR = sdCornerBracket(docUv, vec2(rMax.x, rMax.y), vec2(-1.0, -1.0), armLen);
      float dCorner = min(min(dTL, dTR), min(dBL, dBR));

      float crispLine = 1.0 - smoothstep(0.0014, 0.0030, dCorner);
      float softHalo  = 1.0 - smoothstep(0.0020, 0.0110, dCorner);
      float pulse = 0.80 + 0.20 * sin(uTime * 2.5);
      // Scale bracket intensity by the active section's clarity so it fades in/out gracefully
      float activeClarityScale = 1.0;
      if (uActiveSectionIdx > -0.5) {
        if (uActiveSectionIdx < 0.5) activeClarityScale = uSectionClarity[0];
        else if (uActiveSectionIdx < 1.5) activeClarityScale = uSectionClarity[1];
        else activeClarityScale = uSectionClarity[2];
      }
      cornerBracketGlow = (crispLine * 0.92 + softHalo * 0.28) * pulse * smoothstep(0.05, 0.65, activeClarityScale);
    } else {
      // Active section lives on the opposite page — softly dim this entire page
      focusDim = 0.58;
    }
  }

  // --- 4. Physical Twin Top Point Lights, Spine Crease AO & Sweep Shadow ---
  vec3 N = normalize(vWorldNormal);
  if (uHasBumpMap > 0.5) {
    float bC = texture2D(uBumpMap, vUv).r;
    float bX = texture2D(uBumpMap, vUv + vec2(0.0018, 0.0)).r;
    float bY = texture2D(uBumpMap, vUv + vec2(0.0, 0.0018)).r;
    N = normalize(N + vec3((bC - bX) * 0.22, 0.0, (bY - bC) * 0.22));
  }

  vec3 V = normalize(cameraPosition - vWorldPos);

  vec3 toL1 = uLamp1Pos - vWorldPos;
  float d1 = length(toL1);
  vec3 L1 = toL1 / max(d1, 0.001);
  float att1 = 1.0 / (1.0 + 0.016 * d1 * d1);

  vec3 toL2 = uLamp2Pos - vWorldPos;
  float d2 = length(toL2);
  vec3 L2 = toL2 / max(d2, 0.001);
  float att2 = 1.0 / (1.0 + 0.016 * d2 * d2);

  vec3 lamp1Tint = mix(uLamp1Color, vec3(0.98, 0.80, 0.56), 0.36);
  vec3 lamp2Tint = mix(uLamp2Color, vec3(1.00, 0.92, 0.68), 0.34);

  float diff1 = max((dot(N, L1) + 0.08) / 1.08, 0.0) * att1;
  float diff2 = max((dot(N, L2) + 0.08) / 1.08, 0.0) * att2;

  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 24.0) * att1 * 0.14;
  float spec2 = pow(max(dot(N, H2), 0.0), 28.0) * att2 * 0.13;

  // Low moody warm hemisphere fill
  float hemiFactor = N.y * 0.5 + 0.5;
  vec3 hemiLight = mix(uHemiGroundColor, uHemiSkyColor, hemiFactor) * 0.30 + vec3(0.024, 0.018, 0.012);

  // Subtle theatrical pool falloff so outer corners settle into rich moody archival shadows
  float poolFalloff = 1.0 - 0.15 * smoothstep(3.6, 8.2, length(vWorldPos.xz));

  // Physical center spine valley AO (right edge of left page, left edge of right page)
  float spineDist = uPageSide < 0.0 ? (1.0 - vUv.x) : vUv.x;
  float spineAO = mix(0.54, 1.0, smoothstep(0.0, 0.092, spineDist));
  float creaseHairline = mix(0.68, 1.0, smoothstep(0.0, 0.012, spineDist));

  // Soft curved shadow cast onto the open spread by passing turning leaves
  float sweepShadowMask = 1.0;
  if (uSweepShadow.y > 0.005) {
    float dx = abs(vWorldPos.x - uSweepShadow.x);
    float band = 1.0 - smoothstep(0.15, max(uSweepShadow.z, 0.5), dx);
    sweepShadowMask = 1.0 - band * uSweepShadow.y * 0.48;
  }

  vec3 warmLighting =
    lamp1Tint * (diff1 * 1.48 * poolFalloff * sweepShadowMask) +
    lamp2Tint * (diff2 * 1.38 * poolFalloff * sweepShadowMask) +
    hemiLight;

  // Preserve faithful lithograph colors inside color plates (green mask channel) with
  // only a very slight warm amber touch (~16%) from the overhead brown/yellow lamps.
  float warmLuma = dot(warmLighting, vec3(0.299, 0.587, 0.114));
  vec3 neutralLighting = vec3(warmLuma) * vec3(1.02, 1.00, 0.97);
  vec3 lighting = mix(warmLighting, mix(neutralLighting, warmLighting, 0.16), colorPlateMask);

  vec3 rawSpec = (lamp1Tint * spec1 + lamp2Tint * spec2) * sweepShadowMask;
  float specLuma = dot(rawSpec, vec3(0.299, 0.587, 0.114));
  vec3 specContrib = mix(rawSpec, vec3(specLuma) * 0.45, colorPlateMask);

  // Delicate warm golden specular light sheen sweeping across headlines/illustrations
  // when settled or when a section is focused
  vec3 sheenContrib = vec3(0.0);
  if (uSheenTime > 0.0 && uSheenTime < 1.0) {
    float diag = docUv.x * 0.72 + docUv.y * 0.48;
    float sweepPos = mix(-0.22, 1.42, uSheenTime);
    float band = exp(-pow((diag - sweepPos) / 0.095, 2.0));
    float env = sin(uSheenTime * PI);
    float anchorWeight = mix(1.0, 0.35, bodyWeight);
    float regionMask = (uHasAnyActiveSection > 0.5 && uActiveRect.z > 0.0001) ? inActiveRegion : 1.0;
    sheenContrib = vec3(1.0, 0.80, 0.38) * (band * env * anchorWeight * regionMask * 0.21);
  }

  // Subtle warm amber gleam riding the focus-crystallize wave edge
  vec3 waveGleamContrib = vec3(1.0, 0.72, 0.28) * (focusWaveGleam * 0.16);

  vec3 litColor =
    (albedo * lighting + specContrib + sheenContrib + waveGleamContrib) *
    spineAO *
    creaseHairline *
    focusDim;

  // Add subtle warm-gold corner-bracket frame glow over the active section
  litColor += vec3(1.0, 0.74, 0.28) * (cornerBracketGlow * 0.42);

  vec3 gradedWarm = applyCinematicGrade(litColor);
  // Gentle true-color filmic grade for color lithograph plates so pastels & blues stay authentic
  float plateLuma = dot(litColor, vec3(0.2126, 0.7152, 0.0722));
  vec3 plateGraded = pow(max(mix(vec3(plateLuma), litColor, 1.08), vec3(0.0)), vec3(1.04));
  vec3 finalColor = mix(gradedWarm, plateGraded, colorPlateMask);

  gl_FragColor = vec4(finalColor, 1.0);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface SpreadPageMaterialOptions {
  basePaperMap: THREE.Texture;
  printMap: THREE.Texture;
  bodyMaskMap: THREE.Texture;
  bumpMap?: THREE.Texture | null;
  pageSide: 'left' | 'right';
  mastheadCutV: number;
  sectionRects: THREE.Vector4[];
  sharedLamps?: SharedLampUniformTargets;
}

export interface SpreadPageUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uBasePaperMap: THREE.IUniform<THREE.Texture>;
  uPrintMap: THREE.IUniform<THREE.Texture>;
  uBodyMaskMap: THREE.IUniform<THREE.Texture>;
  uBumpMap: THREE.IUniform<THREE.Texture | null>;
  uHasBumpMap: THREE.IUniform<number>;
  uMastheadReveal: THREE.IUniform<number>;
  uMastheadCutV: THREE.IUniform<number>;
  uSectionReveals: THREE.IUniform<number[]>;
  uSectionRects: THREE.IUniform<THREE.Vector4[]>;
  uSectionClarity: THREE.IUniform<number[]>;
  uSectionFocusWave: THREE.IUniform<number[]>;
  uActiveSectionIdx: THREE.IUniform<number>;
  uSheenTime: THREE.IUniform<number>;
  uActiveRect: THREE.IUniform<THREE.Vector4>;
  uHasAnyActiveSection: THREE.IUniform<number>;
  uPageSide: THREE.IUniform<number>;
  uSweepShadow: THREE.IUniform<THREE.Vector3>;
  uTime: THREE.IUniform<number>;
  uLamp1Pos: THREE.IUniform<THREE.Vector3>;
  uLamp1Color: THREE.IUniform<THREE.Color>;
  uLamp2Pos: THREE.IUniform<THREE.Vector3>;
  uLamp2Color: THREE.IUniform<THREE.Color>;
  uHemiSkyColor: THREE.IUniform<THREE.Color>;
  uHemiGroundColor: THREE.IUniform<THREE.Color>;
}

/**
 * Creates the GLSL ShaderMaterial for the resting open broadsheet spread
 * featuring sequential organic ink-soak reveal, target-directed per-section
 * 9-tap frosted blur & focus-crystallize reveal wave, warm-gold hairline corner
 * brackets, golden specular sheen, twin-lamp brown & yellow lighting, and
 * high-contrast cinema color grading.
 */
export function createSpreadPageMaterial(
  options: SpreadPageMaterialOptions,
): THREE.ShaderMaterial {
  const paddedRects: THREE.Vector4[] = [
    options.sectionRects[0]?.clone() ?? new THREE.Vector4(0, 0, 0, 0),
    options.sectionRects[1]?.clone() ?? new THREE.Vector4(0, 0, 0, 0),
    options.sectionRects[2]?.clone() ?? new THREE.Vector4(0, 0, 0, 0),
  ];

  const uniforms: SpreadPageUniforms = {
    uBasePaperMap: { value: options.basePaperMap },
    uPrintMap: { value: options.printMap },
    uBodyMaskMap: { value: options.bodyMaskMap },
    uBumpMap: { value: options.bumpMap ?? null },
    uHasBumpMap: { value: options.bumpMap ? 1.0 : 0.0 },
    uMastheadReveal: { value: 0.0 },
    uMastheadCutV: { value: options.mastheadCutV },
    uSectionReveals: { value: [0.0, 0.0, 0.0] },
    uSectionRects: { value: paddedRects },
    uSectionClarity: { value: [0.0, 0.0, 0.0] },
    uSectionFocusWave: { value: [0.0, 0.0, 0.0] },
    uActiveSectionIdx: { value: -1.0 },
    uSheenTime: { value: -1.0 },
    uActiveRect: { value: new THREE.Vector4(0, 0, 0, 0) },
    uHasAnyActiveSection: { value: 0.0 },
    uPageSide: { value: options.pageSide === 'left' ? -1.0 : 1.0 },
    uSweepShadow: { value: new THREE.Vector3(0, 0, 2.2) },
    uTime: { value: 0.0 },
    ...createSharedLightingUniforms(options.sharedLamps),
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SPREAD_PAGE_VERTEX_SHADER,
    fragmentShader: SPREAD_PAGE_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
  });
}
