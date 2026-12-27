import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export interface PostProcessHandle {
  composer: EffectComposer;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  setParams: (opts: {
    bloomStrength?: number;
    bloomThreshold?: number;
    vignetteStrength?: number;
    tiltShiftMaxBlur?: number;
  }) => void;
  dispose: () => void;
}

const TiltShiftShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uFocusMin: { value: 0.35 },
    uFocusMax: { value: 0.65 },
    uMaxBlur: { value: 4.5 },
    uVignetteStrength: { value: 0.28 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uFocusMin;
    uniform float uFocusMax;
    uniform float uMaxBlur;
    uniform float uVignetteStrength;

    varying vec2 vUv;

    void main() {
      vec3 color;

      // Keep vertical center band (0.35..0.65) 100% razor-sharp
      if (vUv.y >= uFocusMin && vUv.y <= uFocusMax) {
        color = texture2D(tDiffuse, vUv).rgb;
      } else {
        float dist = vUv.y < uFocusMin
          ? (uFocusMin - vUv.y) / max(uFocusMin, 0.0001)
          : (vUv.y - uFocusMax) / max(1.0 - uFocusMax, 0.0001);

        float s = smoothstep(0.0, 1.0, clamp(dist, 0.0, 1.0));
        float blurRadius = s * s * uMaxBlur;
        vec2 texel = blurRadius / uResolution;

        // 13-tap 2-ring Gaussian blur kernel
        vec3 acc = texture2D(tDiffuse, vUv).rgb * 0.22;

        // Inner diagonal ring (4 taps at 0.45 * radius)
        vec2 inner = texel * 0.45;
        acc += texture2D(tDiffuse, vUv + vec2( inner.x,  inner.y)).rgb * 0.085;
        acc += texture2D(tDiffuse, vUv + vec2(-inner.x,  inner.y)).rgb * 0.085;
        acc += texture2D(tDiffuse, vUv + vec2( inner.x, -inner.y)).rgb * 0.085;
        acc += texture2D(tDiffuse, vUv + vec2(-inner.x, -inner.y)).rgb * 0.085;

        // Outer circular ring (8 taps at 1.0 * radius)
        const float d = 0.70710678;
        acc += texture2D(tDiffuse, vUv + vec2( texel.x,     0.0)).rgb * 0.055;
        acc += texture2D(tDiffuse, vUv + vec2(-texel.x,     0.0)).rgb * 0.055;
        acc += texture2D(tDiffuse, vUv + vec2( 0.0,         texel.y)).rgb * 0.055;
        acc += texture2D(tDiffuse, vUv + vec2( 0.0,        -texel.y)).rgb * 0.055;
        acc += texture2D(tDiffuse, vUv + vec2( texel.x * d,  texel.y * d)).rgb * 0.055;
        acc += texture2D(tDiffuse, vUv + vec2(-texel.x * d,  texel.y * d)).rgb * 0.055;
        acc += texture2D(tDiffuse, vUv + vec2( texel.x * d, -texel.y * d)).rgb * 0.055;
        acc += texture2D(tDiffuse, vUv + vec2(-texel.x * d, -texel.y * d)).rgb * 0.055;

        color = acc;
      }

      // Subtle atmospheric vignette
      float edgeDist = length(vUv - vec2(0.5));
      float vignette = smoothstep(0.42, 0.96, edgeDist) * uVignetteStrength;
      color *= (1.0 - vignette);

      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

export function createPostProcess(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  pixelRatio: number,
): PostProcessHandle {
  const renderTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(width * pixelRatio)),
    Math.max(1, Math.floor(height * pixelRatio)),
    {
      type: THREE.HalfFloatType,
      samples: renderer.capabilities.isWebGL2 ? 2 : 0,
    },
  );

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Restrained selective bloom at half resolution for soft lamp/window glow with 4x less fill cost
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
    0.35,
    0.4,
    0.82,
  );
  composer.addPass(bloomPass);

  let baseMaxBlur = 4.5;
  let currentPixelRatio = pixelRatio;

  const tiltShiftPass = new ShaderPass(TiltShiftShader);
  tiltShiftPass.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio);
  tiltShiftPass.uniforms.uMaxBlur.value = baseMaxBlur * currentPixelRatio;
  composer.addPass(tiltShiftPass);

  // Applies renderer ACESFilmic tone mapping and linear -> sRGB output conversion once
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    setSize(newWidth: number, newHeight: number, newPixelRatio: number) {
      currentPixelRatio = newPixelRatio;
      composer.setPixelRatio(newPixelRatio);
      composer.setSize(newWidth, newHeight);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(newWidth * 0.5)),
        Math.max(1, Math.floor(newHeight * 0.5)),
      );
      tiltShiftPass.uniforms.uResolution.value.set(
        newWidth * newPixelRatio,
        newHeight * newPixelRatio,
      );
      tiltShiftPass.uniforms.uMaxBlur.value = baseMaxBlur * newPixelRatio;
    },
    setParams(opts) {
      if (opts.bloomStrength !== undefined) bloomPass.strength = opts.bloomStrength;
      if (opts.bloomThreshold !== undefined) bloomPass.threshold = opts.bloomThreshold;
      if (opts.vignetteStrength !== undefined) {
        tiltShiftPass.uniforms.uVignetteStrength.value = opts.vignetteStrength;
      }
      if (opts.tiltShiftMaxBlur !== undefined) {
        baseMaxBlur = opts.tiltShiftMaxBlur;
        tiltShiftPass.uniforms.uMaxBlur.value = baseMaxBlur * currentPixelRatio;
      }
    },
    dispose() {
      bloomPass.dispose();
      tiltShiftPass.dispose();
      outputPass.dispose();
      composer.dispose();
      renderTarget.dispose();
    },
  };
}
