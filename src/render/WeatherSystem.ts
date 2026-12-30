import * as THREE from 'three';
import type { BiomeId } from '../biomes/BiomeTypes';
import { UNIFIED_WIND } from './AtmosphereEffects';

export type OverworldWeather = 'sunny' | 'sunshower' | 'breezy_overcast';

export const OVERWORLD_WEATHER_ORDER: readonly OverworldWeather[] = [
  'sunny',
  'sunshower',
  'breezy_overcast',
];

export const OVERWORLD_WEATHER_META: Record<
  OverworldWeather,
  { icon: string; label: string; fullName: string }
> = {
  sunny: { icon: '☀', label: '晴昼', fullName: '晴昼微风' },
  sunshower: { icon: '🌦', label: '太阳雨', fullName: '午后太阳雨' },
  breezy_overcast: { icon: '🍃', label: '阵风', fullName: '微阴阵风' },
};

export interface WeatherVisualState {
  weather: OverworldWeather;
  windStrength: number;
  godRayScale: number;
  cloudOpacity: number;
  cloudSpeedScale: number;
  skyTintHex: string;
  dirColor: THREE.Color;
  dirIntensityMul: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensityMul: number;
}

export interface WeatherSystemHandle {
  group: THREE.Group;
  setWeather: (weather: OverworldWeather) => void;
  getWeather: () => OverworldWeather;
  cycleWeather: () => OverworldWeather;
  setActive: (active: boolean) => void;
  configureForBiome: (
    biomeId: BiomeId,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    getElevation?: (x: number, z: number) => number,
  ) => void;
  update: (dt: number, elapsed: number, camera?: THREE.Camera) => WeatherVisualState;
  dispose: () => void;
}

interface WeatherPreset {
  windStrength: number;
  godRayScale: number;
  cloudOpacity: number;
  cloudSpeedScale: number;
  skyTint: string;
  dirColor: string;
  dirMul: number;
  hemiSky: string;
  hemiGround: string;
  hemiMul: number;
  rainOpacity: number;
  splashOpacity: number;
  leafOpacity: number;
}

const WEATHER_PRESETS: Record<OverworldWeather, WeatherPreset> = {
  sunny: {
    windStrength: 1.0,
    godRayScale: 1.0,
    cloudOpacity: 0.075,
    cloudSpeedScale: 1.0,
    skyTint: '#ffffff',
    dirColor: '#fff4dc',
    dirMul: 1.0,
    hemiSky: '#e4f2ff',
    hemiGround: '#8c9470',
    hemiMul: 1.0,
    rainOpacity: 0.0,
    splashOpacity: 0.0,
    leafOpacity: 0.0,
  },
  sunshower: {
    windStrength: 1.25,
    godRayScale: 0.6,
    cloudOpacity: 0.088,
    cloudSpeedScale: 1.2,
    skyTint: '#edf5fa',
    dirColor: '#f2f4ea',
    dirMul: 0.87,
    hemiSky: '#d4ecfc',
    hemiGround: '#7c8d7a',
    hemiMul: 0.98,
    rainOpacity: 0.62,
    splashOpacity: 0.72,
    leafOpacity: 0.0,
  },
  breezy_overcast: {
    windStrength: 1.75,
    godRayScale: 0.0,
    cloudOpacity: 0.115,
    cloudSpeedScale: 1.65,
    skyTint: '#dce3ea',
    dirColor: '#e2e4e0',
    dirMul: 0.7,
    hemiSky: '#c8d6e2',
    hemiGround: '#7c867a',
    hemiMul: 1.06,
    rainOpacity: 0.0,
    splashOpacity: 0.0,
    leafOpacity: 0.9,
  },
};

const RAIN_COUNT = 40;
const SPLASH_COUNT = 14;
const GUST_LEAF_COUNT = 20;

function makeRng(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makePixelTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function wrapCoord(v: number, min: number, max: number): number {
  const span = max - min;
  if (span <= 0) return min;
  let r = (v - min) % span;
  if (r < 0) r += span;
  return min + r;
}

/**
 * Lightweight overworld weather system with fixed-capacity pixel InstancedMesh pools
 * (<= 54 active particles during sunshower, <= 20 during breezy overcast, 0 in sunny).
 */
export function createWeatherSystem(): WeatherSystemHandle {
  const group = new THREE.Group();
  group.name = 'OverworldWeatherSystem';

  // --- 1. Rain Streak Pool (40 instances, 1 Draw Call, renderOrder: 9) ---
  const rainTex = makePixelTex(4, 16, (ctx) => {
    ctx.fillStyle = '#b8e4f7';
    ctx.fillRect(1, 0, 1, 6);
    ctx.fillRect(2, 12, 1, 4);
    ctx.fillStyle = '#e6f8ff';
    ctx.fillRect(1, 4, 2, 10);
  });
  const rainGeo = new THREE.PlaneGeometry(0.045, 0.56);
  const rainMat = new THREE.MeshBasicMaterial({
    map: rainTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainInst.renderOrder = 9;
  rainInst.castShadow = false;
  rainInst.receiveShadow = false;
  rainInst.visible = false;
  group.add(rainInst);

  // --- 2. Ground & Water Splash Ring Pool (14 instances, 1 Draw Call, renderOrder: 6) ---
  const splashTex = makePixelTex(12, 12, (ctx) => {
    ctx.fillStyle = '#a5dcf0';
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        const d = Math.hypot(x - 5.5, y - 5.5);
        if (d >= 4.0 && d <= 5.2) {
          ctx.fillStyle = (x + y) % 3 === 0 ? '#eefaff' : '#a5dcf0';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    ctx.fillStyle = '#eefaff';
    ctx.fillRect(5, 5, 2, 2);
  });
  const splashGeo = new THREE.PlaneGeometry(0.32, 0.32);
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({
    map: splashTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const splashInst = new THREE.InstancedMesh(splashGeo, splashMat, SPLASH_COUNT);
  splashInst.renderOrder = 6;
  splashInst.castShadow = false;
  splashInst.receiveShadow = false;
  splashInst.visible = false;
  group.add(splashInst);

  // --- 3. Breezy Overcast Gust Leaves & Petals Pool (20 instances, 1 Draw Call, renderOrder: 8) ---
  const leafTex = makePixelTex(8, 8, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(3, 1, 2, 1);
    ctx.fillRect(2, 2, 4, 2);
    ctx.fillRect(1, 3, 5, 2);
    ctx.fillRect(2, 5, 3, 1);
    ctx.fillStyle = '#d8d8d8';
    ctx.fillRect(3, 3, 2, 1);
  });
  const leafGeo = new THREE.PlaneGeometry(0.16, 0.14);
  const leafMat = new THREE.MeshBasicMaterial({
    map: leafTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, GUST_LEAF_COUNT);
  leafInst.renderOrder = 8;
  leafInst.castShadow = false;
  leafInst.receiveShadow = false;
  leafInst.visible = false;

  const leafPalette = ['#8bc95a', '#69a648', '#e8b85c', '#ffdbe2', '#fff5cf'];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < GUST_LEAF_COUNT; i++) {
    tmpColor.set(leafPalette[i % leafPalette.length]);
    leafInst.setColorAt(i, tmpColor);
  }
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  group.add(leafInst);

  // Mutable particle states
  const rand = makeRng(1430901);
  let activeBiomeId: BiomeId = 'town';
  let activeBounds = { minX: -12.6, maxX: 12.6, minZ: -9.6, maxZ: 9.6 };
  let activeGetElevation: (x: number, z: number) => number = () => 0;

  const getSurfaceY = (x: number, z: number): number => {
    if (activeBiomeId === 'town') {
      if (z >= 0.25 && z <= 2.95 && Math.abs(x) > 1.45) return -0.333;
      if (x >= 13.1 && x <= 17.5 && z >= 0.25 && z <= 9.8) return -0.333;
    } else if (activeBiomeId === 'meadow') {
      if (x >= -15.7 && x <= -11.1 && z >= -7.8 && z <= 7.8) return -0.333;
    }
    return activeGetElevation(x, z) + 0.028;
  };

  const rainItems = Array.from({ length: RAIN_COUNT }, () => ({
    x: -12 + rand() * 24,
    y: rand() * 6.5,
    z: -9 + rand() * 18,
    fallSpeed: 7.8 + rand() * 2.0,
    scaleY: 0.85 + rand() * 0.35,
  }));

  const splashItems = Array.from({ length: SPLASH_COUNT }, (_, i) => ({
    x: -10 + rand() * 20,
    z: -7 + rand() * 14,
    y: 0.028,
    age: (i / SPLASH_COUNT) * 0.28,
    duration: 0.28,
  }));

  const leafItems = Array.from({ length: GUST_LEAF_COUNT }, () => ({
    x: -12 + rand() * 24,
    yOffset: 0.55 + rand() * 3.4,
    z: -9 + rand() * 18,
    speed: 2.4 + rand() * 1.2,
    phase: rand() * Math.PI * 2,
    spinX: (rand() - 0.5) * 4.5,
    spinZ: (rand() - 0.5) * 6.0,
    scale: 0.85 + rand() * 0.45,
  }));

  const respawnSplash = (s: (typeof splashItems)[number]) => {
    const padX = Math.min(0.6, (activeBounds.maxX - activeBounds.minX) * 0.05);
    const padZ = Math.min(0.6, (activeBounds.maxZ - activeBounds.minZ) * 0.05);
    s.x = activeBounds.minX + padX + rand() * Math.max(1, activeBounds.maxX - activeBounds.minX - padX * 2);
    s.z = activeBounds.minZ + padZ + rand() * Math.max(1, activeBounds.maxZ - activeBounds.minZ - padZ * 2);
    s.y = getSurfaceY(s.x, s.z);
    s.age = 0;
  };

  const distributeAll = () => {
    const spanX = activeBounds.maxX - activeBounds.minX;
    const spanZ = activeBounds.maxZ - activeBounds.minZ;
    for (const r of rainItems) {
      r.x = activeBounds.minX + rand() * spanX;
      r.y = -0.3 + rand() * 6.5;
      r.z = activeBounds.minZ + rand() * spanZ;
    }
    for (let i = 0; i < splashItems.length; i++) {
      respawnSplash(splashItems[i]);
      splashItems[i].age = (i / splashItems.length) * splashItems[i].duration;
    }
    for (const l of leafItems) {
      l.x = activeBounds.minX + rand() * spanX;
      l.z = activeBounds.minZ + rand() * spanZ;
    }
  };

  let currentWeather: OverworldWeather = 'sunny';
  let active = true;

  // Smoothly interpolated visual state (zero per-frame allocations)
  const targetDirColor = new THREE.Color(WEATHER_PRESETS.sunny.dirColor);
  const targetHemiSky = new THREE.Color(WEATHER_PRESETS.sunny.hemiSky);
  const targetHemiGround = new THREE.Color(WEATHER_PRESETS.sunny.hemiGround);
  const curSkyTint = new THREE.Color(WEATHER_PRESETS.sunny.skyTint);
  const targetSkyTint = new THREE.Color(WEATHER_PRESETS.sunny.skyTint);
  const dummy = new THREE.Object3D();

  const state: WeatherVisualState = {
    weather: 'sunny',
    windStrength: WEATHER_PRESETS.sunny.windStrength,
    godRayScale: WEATHER_PRESETS.sunny.godRayScale,
    cloudOpacity: WEATHER_PRESETS.sunny.cloudOpacity,
    cloudSpeedScale: WEATHER_PRESETS.sunny.cloudSpeedScale,
    skyTintHex: WEATHER_PRESETS.sunny.skyTint,
    dirColor: new THREE.Color(WEATHER_PRESETS.sunny.dirColor),
    dirIntensityMul: WEATHER_PRESETS.sunny.dirMul,
    hemiSkyColor: new THREE.Color(WEATHER_PRESETS.sunny.hemiSky),
    hemiGroundColor: new THREE.Color(WEATHER_PRESETS.sunny.hemiGround),
    hemiIntensityMul: WEATHER_PRESETS.sunny.hemiMul,
  };

  let curRainOpacity = 0;
  let curSplashOpacity = 0;
  let curLeafOpacity = 0;

  return {
    group,
    setWeather(w: OverworldWeather) {
      currentWeather = w;
      state.weather = w;
    },
    getWeather() {
      return currentWeather;
    },
    cycleWeather() {
      const idx = OVERWORLD_WEATHER_ORDER.indexOf(currentWeather);
      const next = OVERWORLD_WEATHER_ORDER[(idx + 1) % OVERWORLD_WEATHER_ORDER.length];
      currentWeather = next;
      state.weather = next;
      return next;
    },
    setActive(nextActive: boolean) {
      active = nextActive;
      group.visible = nextActive;
      if (!nextActive) {
        rainInst.visible = false;
        splashInst.visible = false;
        leafInst.visible = false;
      }
    },
    configureForBiome(biomeId, bounds, getElevation) {
      activeBiomeId = biomeId;
      activeBounds = { ...bounds };
      activeGetElevation = getElevation ?? (() => 0);
      distributeAll();
    },
    update(dt: number, elapsed: number, camera?: THREE.Camera): WeatherVisualState {
      if (!active) {
        group.visible = false;
        return state;
      }
      group.visible = true;

      const preset = WEATHER_PRESETS[currentWeather];
      const alpha = 1 - Math.exp(-3.4 * Math.max(dt, 0.001));

      state.windStrength = THREE.MathUtils.lerp(state.windStrength, preset.windStrength, alpha);
      state.godRayScale = THREE.MathUtils.lerp(state.godRayScale, preset.godRayScale, alpha);
      state.cloudOpacity = THREE.MathUtils.lerp(state.cloudOpacity, preset.cloudOpacity, alpha);
      state.cloudSpeedScale = THREE.MathUtils.lerp(state.cloudSpeedScale, preset.cloudSpeedScale, alpha);
      state.dirIntensityMul = THREE.MathUtils.lerp(state.dirIntensityMul, preset.dirMul, alpha);
      state.hemiIntensityMul = THREE.MathUtils.lerp(state.hemiIntensityMul, preset.hemiMul, alpha);

      targetDirColor.set(preset.dirColor);
      targetHemiSky.set(preset.hemiSky);
      targetHemiGround.set(preset.hemiGround);
      targetSkyTint.set(preset.skyTint);

      state.dirColor.lerp(targetDirColor, alpha);
      state.hemiSkyColor.lerp(targetHemiSky, alpha);
      state.hemiGroundColor.lerp(targetHemiGround, alpha);
      curSkyTint.lerp(targetSkyTint, alpha);
      state.skyTintHex = `#${curSkyTint.getHexString()}`;

      const outAlpha = 1 - Math.exp(-9.0 * Math.max(dt, 0.001));
      const snapZero = (v: number, target: number) => (target === 0 && v < 0.005 ? 0 : v);

      if (preset.rainOpacity === 0) {
        curRainOpacity = snapZero(THREE.MathUtils.lerp(curRainOpacity, 0, outAlpha), 0);
      } else if (curLeafOpacity <= 0.01) {
        curRainOpacity = THREE.MathUtils.lerp(curRainOpacity, preset.rainOpacity, alpha);
      }

      if (preset.splashOpacity === 0) {
        curSplashOpacity = snapZero(THREE.MathUtils.lerp(curSplashOpacity, 0, outAlpha), 0);
      } else if (curLeafOpacity <= 0.01) {
        curSplashOpacity = THREE.MathUtils.lerp(curSplashOpacity, preset.splashOpacity, alpha);
      }

      if (preset.leafOpacity === 0) {
        curLeafOpacity = snapZero(THREE.MathUtils.lerp(curLeafOpacity, 0, outAlpha), 0);
      } else if (curRainOpacity <= 0.01 && curSplashOpacity <= 0.01) {
        curLeafOpacity = THREE.MathUtils.lerp(curLeafOpacity, preset.leafOpacity, alpha);
      }

      const minX = activeBounds.minX - 1.5;
      const maxX = activeBounds.maxX + 1.5;
      const minZ = activeBounds.minZ - 1.0;
      const maxZ = activeBounds.maxZ + 1.0;

      // Update Sunshower Rain Streaks
      if (curRainOpacity > 0.01) {
        rainInst.visible = true;
        rainMat.opacity = curRainOpacity;
        const rainVx = UNIFIED_WIND.dirX * 2.6;
        const rainVz = UNIFIED_WIND.dirZ * 2.6;
        for (let i = 0; i < rainItems.length; i++) {
          const r = rainItems[i];
          r.x = wrapCoord(r.x + rainVx * dt, minX, maxX);
          r.z = wrapCoord(r.z + rainVz * dt, minZ, maxZ);
          r.y -= r.fallSpeed * dt;
          if (r.y < -0.35) {
            r.y = 6.2;
          }
          dummy.position.set(r.x, r.y, r.z);
          // Tilt streak top slightly right so it slants along East -> West fall direction
          dummy.rotation.set(0, 0, -0.25);
          dummy.scale.set(1, r.scaleY, 1);
          dummy.updateMatrix();
          rainInst.setMatrixAt(i, dummy.matrix);
        }
        rainInst.instanceMatrix.needsUpdate = true;
      } else {
        rainInst.visible = false;
      }

      // Update Sunshower Ground & Water Splashes
      if (curSplashOpacity > 0.01) {
        splashInst.visible = true;
        splashMat.opacity = curSplashOpacity;
        for (let i = 0; i < splashItems.length; i++) {
          const s = splashItems[i];
          s.age += dt;
          if (s.age >= s.duration) {
            respawnSplash(s);
          }
          const t = s.age / s.duration;
          const sc = t < 0.72 ? 0.28 + (t / 0.72) * 0.77 : Math.max(0.01, 1.05 * (1 - (t - 0.72) / 0.28));
          dummy.position.set(s.x, s.y, s.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(sc, 1, sc);
          dummy.updateMatrix();
          splashInst.setMatrixAt(i, dummy.matrix);
        }
        splashInst.instanceMatrix.needsUpdate = true;
      } else {
        splashInst.visible = false;
      }

      // Update Breezy Overcast Gust Leaves & Petals
      if (curLeafOpacity > 0.01) {
        leafInst.visible = true;
        leafMat.opacity = curLeafOpacity;
        for (let i = 0; i < leafItems.length; i++) {
          const l = leafItems[i];
          l.x = wrapCoord(l.x + UNIFIED_WIND.dirX * l.speed * dt, minX, maxX);
          l.z = wrapCoord(l.z + UNIFIED_WIND.dirZ * l.speed * dt, minZ, maxZ);
          const groundY = activeGetElevation(l.x, l.z);
          const py = Math.max(
            groundY + 0.35,
            groundY + l.yOffset + Math.sin(elapsed * 3.4 + l.phase) * 0.34,
          );
          dummy.position.set(l.x, py, l.z);
          dummy.rotation.set(
            Math.sin(elapsed * 2.8 + l.phase) * 0.65,
            (camera ? Math.atan2(camera.position.x - l.x, camera.position.z - l.z) : 0) +
              elapsed * l.spinX * 0.35,
            elapsed * l.spinZ,
          );
          dummy.scale.setScalar(l.scale);
          dummy.updateMatrix();
          leafInst.setMatrixAt(i, dummy.matrix);
        }
        leafInst.instanceMatrix.needsUpdate = true;
      } else {
        leafInst.visible = false;
      }

      return state;
    },
    dispose() {
      rainInst.dispose();
      splashInst.dispose();
      leafInst.dispose();
      rainGeo.dispose();
      splashGeo.dispose();
      leafGeo.dispose();
      rainMat.dispose();
      splashMat.dispose();
      leafMat.dispose();
      rainTex.dispose();
      splashTex.dispose();
      leafTex.dispose();
    },
  };
}
