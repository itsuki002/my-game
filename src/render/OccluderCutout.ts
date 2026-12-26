import * as THREE from 'three';

/** Shared global uniforms driving the camera-to-character cone Bayer dither cutout. */
export const occluderCutoutUniforms = {
  uCutoutCamPos: { value: new THREE.Vector3() },
  uCutoutCharPos: { value: new THREE.Vector3() },
  uCutoutEnabled: { value: 1.0 },
  uConeRadius: { value: 1.15 },
};

/** Update cone endpoints and smoothly interpolate cutout visibility each frame. */
export function updateOccluderCutout(
  camPos: THREE.Vector3,
  charPos: THREE.Vector3,
  dt: number,
  targetEnabled: number,
): void {
  occluderCutoutUniforms.uCutoutCamPos.value.copy(camPos);
  // Anchor cutout apex near hero chest center
  occluderCutoutUniforms.uCutoutCharPos.value.set(charPos.x, charPos.y + 0.55, charPos.z);

  const cur = occluderCutoutUniforms.uCutoutEnabled.value;
  if (Math.abs(targetEnabled - cur) < 0.002) {
    occluderCutoutUniforms.uCutoutEnabled.value = targetEnabled;
  } else {
    occluderCutoutUniforms.uCutoutEnabled.value = THREE.MathUtils.lerp(
      cur,
      targetEnabled,
      Math.min(dt * 8, 1),
    );
  }
}

const BAYER_GLSL = /* glsl */ `
float bayer4x4(vec2 p) {
  vec2 f = mod(floor(p), 4.0);
  int x = int(f.x);
  int y = int(f.y);
  int m = 0;
  if (y == 0) {
    m = (x == 0) ? 0 : (x == 1) ? 8 : (x == 2) ? 2 : 10;
  } else if (y == 1) {
    m = (x == 0) ? 12 : (x == 1) ? 4 : (x == 2) ? 14 : 6;
  } else if (y == 2) {
    m = (x == 0) ? 3 : (x == 1) ? 11 : (x == 2) ? 1 : 9;
  } else {
    m = (x == 0) ? 15 : (x == 1) ? 7 : (x == 2) ? 13 : 5;
  }
  return (float(m) + 0.5) / 16.0;
}
`;

/**
 * Inject cone-shaped 4x4 Bayer pixel-dither cutout discard logic into an opaque
 * MeshStandardMaterial (never uses transparent: true, preserving crisp depth sorting).
 * Supports both regular Mesh and InstancedMesh via #ifdef USE_INSTANCING.
 */
export function applyOccluderCutout<T extends THREE.MeshStandardMaterial>(material: T): T {
  material.customProgramCacheKey = () => 'occluder_cutout_v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCutoutCamPos = occluderCutoutUniforms.uCutoutCamPos;
    shader.uniforms.uCutoutCharPos = occluderCutoutUniforms.uCutoutCharPos;
    shader.uniforms.uCutoutEnabled = occluderCutoutUniforms.uCutoutEnabled;
    shader.uniforms.uConeRadius = occluderCutoutUniforms.uConeRadius;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vCutoutWorldPos;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 cutoutWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  cutoutWp = instanceMatrix * cutoutWp;
#endif
cutoutWp = modelMatrix * cutoutWp;
vCutoutWorldPos = cutoutWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uCutoutCamPos;
uniform vec3 uCutoutCharPos;
uniform float uCutoutEnabled;
uniform float uConeRadius;
varying vec3 vCutoutWorldPos;
${BAYER_GLSL}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
if (uCutoutEnabled > 0.001) {
  vec3 camToChar = uCutoutCharPos - uCutoutCamPos;
  float distToChar = length(camToChar);
  vec3 rayDir = camToChar / max(distToChar, 0.0001);
  float projT = dot(vCutoutWorldPos - uCutoutCamPos, rayDir);
  if (projT > 0.05 && projT < distToChar - 0.15) {
    vec3 closestPt = uCutoutCamPos + rayDir * projT;
    float perpDist = length(vCutoutWorldPos - closestPt);
    float depthFrac = clamp(1.0 - projT / max(distToChar, 0.0001), 0.0, 1.0);
    float coneR = uConeRadius * (1.0 + 0.35 * depthFrac);
    float innerR = max(0.0, coneR - 0.45);
    float fade = (1.0 - smoothstep(innerR, coneR, perpDist)) * uCutoutEnabled;
    if (fade > bayer4x4(gl_FragCoord.xy * 0.5)) {
      discard;
    }
  }
}`,
      );
  };
  material.needsUpdate = true;
  return material;
}
