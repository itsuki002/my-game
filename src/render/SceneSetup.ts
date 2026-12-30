import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { BiomeDefinition, BiomeDioramaResult } from '../biomes/BiomeTypes';
import type { ObserverPersonaId } from '../logic/types';
import { createAtmosphereParticles, type AtmosphereHandle } from './AtmosphereParticles';
import { updateOccluderCutout } from './OccluderCutout';
import { createPixelCharacter, type PixelCharacterHandle } from './PixelCharacter';
import { generatePixelTextures, textureToDataUrl, type PixelTextures } from './PixelTextureGen';
import { createPostProcess } from './PostProcess';
import { createTacticalGrid, type TacticalGridHandle } from './TacticalGrid';
import { createTacticalUnitsView, type TacticalUnitsViewHandle } from './TacticalUnitsView';
import { createWeatherSystem, type OverworldWeather } from './WeatherSystem';

const BASE_FOV = 32;
const PORTRAIT_DISTANCE_SCALE = 1.35;
const BASE_MAX_DISTANCE = 24.0;
const PORTRAIT_MAX_DISTANCE = 32.0;
const BASE_CAMERA_TARGET = new THREE.Vector3(0, 0.4, 0);
const BASE_CAMERA_OFFSET = new THREE.Vector3(0, 5.2, 10.4);

function buildSceneFog(atm: BiomeDefinition['atmosphere']): THREE.Fog | THREE.FogExp2 | null {
  if (atm.fogMode === 'none') return null;
  if (atm.fogMode === 'linear') {
    return new THREE.Fog(atm.fogColor, atm.fogNear ?? 28, atm.fogFar ?? 84);
  }
  return new THREE.FogExp2(atm.fogColor, atm.fogDensity);
}

function isOverworldBiome(id: BiomeDefinition['id']): boolean {
  // Outdoor weather (rain/leaves/gust tint) runs exclusively in outdoor overworld biomes.
  return id === 'town' || id === 'meadow' || id === 'north_city' || id === 'wild_forest';
}

export interface PersonaAvatarUrls {
  DEFAULT_PUSHER: string;
  CONDUCTOR: string;
  DEFAULT_OBSERVER: string;
  ASTRAL_LIBRARIAN: string;
}

export interface StationSceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  currentBiome: BiomeDefinition;
  diorama: BiomeDioramaResult;
  character: PixelCharacterHandle;
  tacticalGrid: TacticalGridHandle;
  tacticalUnits: TacticalUnitsViewHandle;
  textures: PixelTextures;
  container: HTMLElement;
  loadBiome: (biome: BiomeDefinition, spawnOverride?: { x: number; z: number }) => void;
  setActiveGridSpec: (spec: { originX: number; originZ: number; cols: number; rows: number; cellSize: number; elevation?: number }) => void;
  setObserverPersona: (persona: ObserverPersonaId) => void;
  getPersonaAvatars: () => PersonaAvatarUrls;
  setCutoutEnabled: (enabled: boolean) => void;
  setOverworldWeather: (weather: OverworldWeather) => void;
  getOverworldWeather: () => OverworldWeather;
  cycleOverworldWeather: () => OverworldWeather;
  setWeatherActive: (active: boolean) => void;
  requestShadowUpdate: () => void;
  triggerJuice: (hitstopSec?: number, shakeAmp?: number) => void;
  setFrameHook: (fn: ((dt: number, elapsed: number) => void) | null) => void;
  setResizeHook: (fn: ((width: number, height: number) => void) | null) => void;
  dispose: () => void;
}

export function initStationScene(
  container: HTMLElement,
  initialBiome: BiomeDefinition,
): StationSceneContext {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(initialBiome.atmosphere.backgroundColor);
  scene.fog = buildSceneFog(initialBiome.atmosphere);

  const camera = new THREE.PerspectiveCamera(BASE_FOV, width / height, 0.1, 200);
  camera.position.copy(BASE_CAMERA_TARGET).add(BASE_CAMERA_OFFSET);
  camera.lookAt(BASE_CAMERA_TARGET);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(BASE_CAMERA_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableRotate = false;
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.minPolarAngle = Math.PI * 0.14;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 5.0;
  controls.maxDistance = BASE_MAX_DISTANCE;

  let currentDistanceScale = 1.0;

  const fallbackResponsiveCamera = (w: number, h: number) => {
    const aspect = Math.max(w / Math.max(h, 1), 0.1);
    const isPortrait = aspect < 1;
    const nextScale = isPortrait ? PORTRAIT_DISTANCE_SCALE : 1.0;

    controls.maxDistance = isPortrait ? PORTRAIT_MAX_DISTANCE : BASE_MAX_DISTANCE;

    if (nextScale !== currentDistanceScale) {
      const offset = camera.position.clone().sub(controls.target);
      const nextDist = THREE.MathUtils.clamp(
        offset.length() * (nextScale / currentDistanceScale),
        controls.minDistance,
        controls.maxDistance,
      );
      offset.setLength(nextDist);
      camera.position.copy(controls.target).add(offset);
      currentDistanceScale = nextScale;
    }

    if (isPortrait) {
      const dist = camera.position.distanceTo(controls.target);
      const minHalfWidth = 6.6;
      const neededFov = THREE.MathUtils.radToDeg(2 * Math.atan(minHalfWidth / (dist * aspect)));
      camera.fov = THREE.MathUtils.clamp(neededFov, BASE_FOV, 68);
    } else {
      camera.fov = BASE_FOV;
    }

    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    controls.update();
  };

  fallbackResponsiveCamera(width, height);

  // Shared procedural pixel textures (kept across biome switches for standees & FX)
  const textures = generatePixelTextures();

  // Persistent lights (colors/positions updated dynamically per biome)
  const hemiLight = new THREE.HemisphereLight('#4b5d82', '#1e1b26', 0.65);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight('#7a92c4', 0.55);
  moonLight.position.set(-8, 12, -6);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.02;
  moonLight.shadow.camera.left = -7.5;
  moonLight.shadow.camera.right = 7.5;
  moonLight.shadow.camera.top = 7.5;
  moonLight.shadow.camera.bottom = -7.5;
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 32;
  scene.add(moonLight);

  const trackFillLight = new THREE.DirectionalLight('#6b7fa3', 0.25);
  trackFillLight.position.set(2, 4, 16);
  trackFillLight.castShadow = false;
  scene.add(trackFillLight);

  // Initial biome instantiation
  let currentBiome = initialBiome;
  let diorama = initialBiome.buildDiorama(textures);
  scene.add(diorama.group);

  const initialWalkSpeed = (initialBiome.worldWidth ?? 8) > 12 ? 3.25 : 2.35;
  const character = createPixelCharacter(
    textures,
    diorama.obstacles,
    diorama.platformBounds,
    diorama.getElevation,
    initialWalkSpeed,
  );
  character.reconfigure(
    diorama.obstacles,
    diorama.platformBounds,
    initialBiome.exploreSpawn.x,
    initialBiome.exploreSpawn.z,
    diorama.getElevation,
    initialWalkSpeed,
  );
  scene.add(character.group);

  let tacticalGrid = createTacticalGrid(diorama.gridSpec);
  scene.add(tacticalGrid.group);

  let tacticalUnits = createTacticalUnitsView(
    textures,
    diorama.gridSpec,
    diorama.lampLightPositions,
  );
  scene.add(tacticalUnits.group);

  let atmosphere: AtmosphereHandle = createAtmosphereParticles(
    diorama.lampLightPositions,
    initialBiome.atmosphere.particleMode,
    diorama.platformBounds.platformEdgeZ,
    initialBiome.atmosphere.particleBounds,
  );
  scene.add(atmosphere.group);

  const warmLights: THREE.PointLight[] = [];
  let baseBulbIntensities: number[] = [];
  const flickerPhases = [0.0, 2.35, 4.18, 1.15];

  const postProcess = createPostProcess(renderer, scene, camera, width, height, pixelRatio);

  const weatherSystem = createWeatherSystem();
  scene.add(weatherSystem.group);
  let weatherActive = isOverworldBiome(initialBiome.id);

  // Pre-allocated scratch colors so weather tinting produces zero per-frame garbage
  const baseBgColor = new THREE.Color(initialBiome.atmosphere.backgroundColor);
  const weatherTintColor = new THREE.Color('#ffffff');
  const tmpBgColor = new THREE.Color();
  const SUNNY_RESET_STATE = {
    windStrength: 1.0,
    godRayScale: 1.0,
    cloudOpacity: 0.075,
    cloudSpeedScale: 1.0,
    skyTintHex: '#ffffff',
  };

  const restoreBiomeBaseLighting = () => {
    const atm = currentBiome.atmosphere;
    if (scene.background instanceof THREE.Color) {
      scene.background.set(atm.backgroundColor);
    }
    hemiLight.color.set(atm.hemiSkyColor);
    hemiLight.groundColor.set(atm.hemiGroundColor);
    hemiLight.intensity = atm.hemiIntensity;
    moonLight.color.set(atm.dirColor);
    moonLight.intensity = atm.dirIntensity;
    if (isOverworldBiome(currentBiome.id)) {
      diorama.setWeatherState?.(SUNNY_RESET_STATE);
    }
  };

  const configureWeatherForCurrentBiome = () => {
    weatherSystem.configureForBiome(
      currentBiome.id,
      diorama.platformBounds,
      diorama.getElevation,
    );
    const activeHere = weatherActive && isOverworldBiome(currentBiome.id);
    weatherSystem.setActive(activeHere);
    if (!activeHere) {
      restoreBiomeBaseLighting();
    }
  };

  const applyAtmosphereLights = (biome: BiomeDefinition) => {
    const atm = biome.atmosphere;
    baseBgColor.set(atm.backgroundColor);
    scene.background = new THREE.Color(atm.backgroundColor);
    scene.fog = buildSceneFog(atm);

    postProcess.setParams({
      bloomStrength: atm.bloomStrength ?? 0.35,
      bloomThreshold: atm.bloomThreshold ?? 0.82,
      vignetteStrength: atm.vignetteStrength ?? 0.28,
      tiltShiftMaxBlur: atm.tiltShiftMaxBlur ?? 4.5,
    });

    hemiLight.color.set(atm.hemiSkyColor);
    hemiLight.groundColor.set(atm.hemiGroundColor);
    hemiLight.intensity = atm.hemiIntensity;

    moonLight.color.set(atm.dirColor);
    moonLight.intensity = atm.dirIntensity;
    moonLight.position.set(...atm.dirPosition);
    const ext = atm.shadowExtent ?? 7.5;
    moonLight.shadow.camera.left = -ext;
    moonLight.shadow.camera.right = ext;
    moonLight.shadow.camera.top = ext;
    moonLight.shadow.camera.bottom = -ext;
    moonLight.shadow.camera.far = Math.max(32, ext * 3.5);
    moonLight.shadow.camera.updateProjectionMatrix();

    trackFillLight.color.set(atm.fillColor);
    trackFillLight.intensity = atm.fillIntensity;
    trackFillLight.position.set(...atm.fillPosition);

    baseBulbIntensities = diorama.emissiveBulbs.map((mat) => mat.emissiveIntensity);

    const isLarge = (biome.worldWidth ?? 8) > 12;
    for (const pos of diorama.lampLightPositions) {
      const point = new THREE.PointLight(
        atm.pointLightColor,
        atm.pointLightIntensity,
        atm.pointLightDistance,
        2,
      );
      point.position.copy(pos);
      if (!isLarge) {
        point.castShadow = true;
        point.shadow.mapSize.set(256, 256);
        point.shadow.bias = -0.002;
        point.shadow.normalBias = 0.025;
        point.shadow.camera.near = 0.15;
        point.shadow.camera.far = atm.pointLightDistance;
      } else {
        point.castShadow = false;
      }
      scene.add(point);
      warmLights.push(point);
    }
  };

  const disposeCurrentBiomeResources = () => {
    scene.remove(diorama.group);
    diorama.dispose();

    scene.remove(atmosphere.group);
    atmosphere.dispose();

    scene.remove(tacticalGrid.group);
    tacticalGrid.dispose();

    scene.remove(tacticalUnits.group);
    tacticalUnits.dispose();

    for (const point of warmLights) {
      scene.remove(point);
      point.shadow.map?.dispose();
      point.dispose();
    }
    warmLights.length = 0;
  };

  applyAtmosphereLights(initialBiome);
  configureWeatherForCurrentBiome();

  let frameHook: ((dt: number, elapsed: number) => void) | null = null;
  let resizeHook: ((w: number, h: number) => void) | null = null;

  let hitstopRemaining = 0;
  let shakeRemaining = 0;
  let shakeDuration = 0.18;
  let shakeAmplitude = 0;
  const shakeOffset = new THREE.Vector3();

  let cutoutTargetEnabled = 1.0;
  let shadowDirtyFrames = 2;
  const prevCamPos = camera.position.clone();
  const prevObsPos = character.getPosition();

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (resizeHook) {
      resizeHook(w, h);
    } else {
      fallbackResponsiveCamera(w, h);
    }
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    postProcess.setSize(w, h, dpr);
    shadowDirtyFrames = Math.max(shadowDirtyFrames, 1);
  };
  window.addEventListener('resize', onResize);

  const clock = new THREE.Clock();
  let elapsed = 0;
  let rafId = 0;
  let disposed = false;

  const animate = () => {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);

    const rawDt = Math.min(clock.getDelta(), 0.05);

    let simDt = rawDt;
    if (hitstopRemaining > 0) {
      hitstopRemaining = Math.max(0, hitstopRemaining - rawDt);
      simDt = 0;
    }
    elapsed += simDt;

    const basePointIntensity = currentBiome.atmosphere.pointLightIntensity;
    for (let i = 0; i < warmLights.length; i++) {
      const phase = flickerPhases[i] ?? i * 1.9;
      const wave =
        0.1 * Math.sin(elapsed * 2.1 + phase) +
        0.05 * Math.sin(elapsed * 4.7 + phase * 1.7);
      warmLights[i].intensity = basePointIntensity + wave;

      const bulb = diorama.emissiveBulbs[i];
      if (bulb) {
        bulb.emissiveIntensity = baseBulbIntensities[i] + wave * 0.8;
      }
    }

    if (weatherActive && isOverworldBiome(currentBiome.id)) {
      const ws = weatherSystem.update(simDt, elapsed, camera);
      const atm = currentBiome.atmosphere;
      hemiLight.color.copy(ws.hemiSkyColor);
      hemiLight.groundColor.copy(ws.hemiGroundColor);
      hemiLight.intensity = atm.hemiIntensity * ws.hemiIntensityMul;
      moonLight.color.copy(ws.dirColor);
      moonLight.intensity = atm.dirIntensity * ws.dirIntensityMul;
      if (scene.background instanceof THREE.Color) {
        weatherTintColor.set(ws.skyTintHex);
        tmpBgColor.copy(baseBgColor).multiply(weatherTintColor);
        scene.background.copy(tmpBgColor);
      }
      diorama.setWeatherState?.(ws);
    }

    diorama.update(elapsed, camera, simDt);
    frameHook?.(simDt, elapsed);
    character.update(simDt, elapsed, camera);
    const obsPos = character.getPosition();
    tacticalUnits.update(simDt, elapsed, camera, obsPos);
    tacticalGrid.update(simDt, elapsed);
    atmosphere.update(simDt, elapsed);

    if (controls.enabled) {
      controls.update();
    }

    updateOccluderCutout(camera.position, obsPos, rawDt, cutoutTargetEnabled);

    if (
      camera.position.distanceToSquared(prevCamPos) > 1e-6 ||
      obsPos.distanceToSquared(prevObsPos) > 1e-6 ||
      tacticalUnits.consumeShadowDirty()
    ) {
      prevCamPos.copy(camera.position);
      prevObsPos.copy(obsPos);
      shadowDirtyFrames = Math.max(shadowDirtyFrames, 1);
    }

    if (shadowDirtyFrames > 0) {
      renderer.shadowMap.needsUpdate = true;
      shadowDirtyFrames--;
    }

    let appliedShake = false;
    if (shakeRemaining > 0) {
      shakeRemaining = Math.max(0, shakeRemaining - rawDt);
      const decay = shakeRemaining / Math.max(shakeDuration, 0.001);
      shakeOffset.set(
        (Math.random() - 0.5) * 2 * shakeAmplitude * decay,
        (Math.random() - 0.5) * 1.4 * shakeAmplitude * decay,
        (Math.random() - 0.5) * 2 * shakeAmplitude * decay,
      );
      camera.position.add(shakeOffset);
      appliedShake = true;
    }

    postProcess.composer.render();

    if (appliedShake) {
      camera.position.sub(shakeOffset);
    }
  };

  animate();

  const ctx: StationSceneContext = {
    scene,
    camera,
    renderer,
    controls,
    currentBiome,
    diorama,
    character,
    tacticalGrid,
    tacticalUnits,
    textures,
    container,
    loadBiome(biome: BiomeDefinition, spawnOverride?: { x: number; z: number }) {
      // Strictly release GPU memory of previous biome before allocating next
      disposeCurrentBiomeResources();

      currentBiome = biome;
      diorama = biome.buildDiorama(textures);
      scene.add(diorama.group);

      applyAtmosphereLights(biome);
      configureWeatherForCurrentBiome();

      atmosphere = createAtmosphereParticles(
        diorama.lampLightPositions,
        biome.atmosphere.particleMode,
        diorama.platformBounds.platformEdgeZ,
        biome.atmosphere.particleBounds,
      );
      scene.add(atmosphere.group);

      tacticalGrid = createTacticalGrid(diorama.gridSpec);
      scene.add(tacticalGrid.group);

      tacticalUnits = createTacticalUnitsView(
        textures,
        diorama.gridSpec,
        diorama.lampLightPositions,
      );
      scene.add(tacticalUnits.group);

      const walkSpeed = (biome.worldWidth ?? 8) > 12 ? 3.25 : 2.35;
      const spawnX = spawnOverride?.x ?? biome.exploreSpawn.x;
      const spawnZ = spawnOverride?.z ?? biome.exploreSpawn.z;
      character.reconfigure(
        diorama.obstacles,
        diorama.platformBounds,
        spawnX,
        spawnZ,
        diorama.getElevation,
        walkSpeed,
      );

      ctx.currentBiome = currentBiome;
      ctx.diorama = diorama;
      ctx.tacticalGrid = tacticalGrid;
      ctx.tacticalUnits = tacticalUnits;

      hitstopRemaining = 0;
      shakeRemaining = 0;
      shadowDirtyFrames = 3;
      prevObsPos.copy(character.getPosition());
    },
    setActiveGridSpec(spec) {
      scene.remove(tacticalGrid.group);
      tacticalGrid.dispose();
      scene.remove(tacticalUnits.group);
      tacticalUnits.dispose();

      tacticalGrid = createTacticalGrid(spec);
      scene.add(tacticalGrid.group);

      tacticalUnits = createTacticalUnitsView(
        textures,
        spec,
        diorama.lampLightPositions,
      );
      scene.add(tacticalUnits.group);

      ctx.tacticalGrid = tacticalGrid;
      ctx.tacticalUnits = tacticalUnits;
      shadowDirtyFrames = Math.max(shadowDirtyFrames, 2);
    },
    setObserverPersona(persona: ObserverPersonaId) {
      const baseTex =
        persona === 'ASTRAL_LIBRARIAN'
          ? textures.astralLibrarianSprite
          : textures.observerSprite;
      character.setSpriteTexture(baseTex);
      shadowDirtyFrames = Math.max(shadowDirtyFrames, 2);
    },
    getPersonaAvatars() {
      return {
        DEFAULT_PUSHER: textureToDataUrl(textures.pusherSprite),
        CONDUCTOR: textureToDataUrl(textures.conductorSprite),
        DEFAULT_OBSERVER: textureToDataUrl(textures.observerSprite),
        ASTRAL_LIBRARIAN: textureToDataUrl(textures.astralLibrarianSprite),
      };
    },
    setCutoutEnabled(enabled: boolean) {
      cutoutTargetEnabled = enabled ? 1.0 : 0.0;
    },
    setOverworldWeather(weather: OverworldWeather) {
      weatherSystem.setWeather(weather);
    },
    getOverworldWeather() {
      return weatherSystem.getWeather();
    },
    cycleOverworldWeather() {
      return weatherSystem.cycleWeather();
    },
    setWeatherActive(active: boolean) {
      weatherActive = active;
      const activeHere = active && isOverworldBiome(currentBiome.id);
      weatherSystem.setActive(activeHere);
      if (!activeHere) {
        restoreBiomeBaseLighting();
      }
    },
    requestShadowUpdate() {
      shadowDirtyFrames = 2;
    },
    triggerJuice(hitstopSec = 0.08, shakeAmp = 0.11) {
      hitstopRemaining = Math.max(hitstopRemaining, hitstopSec);
      shakeDuration = 0.18;
      shakeRemaining = shakeDuration;
      shakeAmplitude = Math.max(shakeAmplitude * 0.5, shakeAmp);
    },
    setFrameHook(fn) {
      frameHook = fn;
    },
    setResizeHook(fn) {
      resizeHook = fn;
    },
    dispose() {
      disposed = true;
      frameHook = null;
      resizeHook = null;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      postProcess.dispose();
      scene.remove(weatherSystem.group);
      weatherSystem.dispose();
      disposeCurrentBiomeResources();
      character.dispose();
      textures.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };

  return ctx;
}
