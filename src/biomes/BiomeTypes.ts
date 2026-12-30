import type * as THREE from 'three';
import type { OverworldEnemyId } from '../logic/OverworldCombat';
import type { StageConfig } from '../logic/types';
import type { ParticleMode } from '../render/AtmosphereParticles';
import type { PixelTextures } from '../render/PixelTextureGen';
import type { DioramaResult } from '../render/StationDiorama';

export type BiomeId =
  | 'town'
  | 'meadow'
  | 'north_city'
  | 'wild_forest'
  | 'sluice_dungeon'
  | 'station'
  | 'library';

export interface ParticleBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface BiomeAtmosphere {
  backgroundColor: string;
  fogColor: string;
  fogDensity: number;
  fogMode?: 'exp2' | 'linear' | 'none';
  fogNear?: number;
  fogFar?: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  dirColor: string;
  dirIntensity: number;
  dirPosition: [number, number, number];
  fillColor: string;
  fillIntensity: number;
  fillPosition: [number, number, number];
  pointLightColor: string;
  pointLightIntensity: number;
  pointLightDistance: number;
  particleMode: ParticleMode;
  shadowExtent?: number;
  particleBounds?: ParticleBounds;
  bloomStrength?: number;
  bloomThreshold?: number;
  vignetteStrength?: number;
  tiltShiftMaxBlur?: number;
}

export interface PortalAnchor {
  targetBiomeId: BiomeId;
  portalId?: string;
  exitDirection?: { x: number; z: number };
  label: string;
  position: THREE.Vector3;
  interactRadius: number;
  hitMeshes: THREE.Object3D[];
  isAvailable?: () => boolean;
}

export interface TacticalZone {
  id: string;
  name: string;
  promptLabel: string;
  originX: number;
  originZ: number;
  elevation: number;
  cols: number;
  rows: number;
  cellSize: number;
  stage: StageConfig;
}

export interface AnomalyAnchor {
  zoneId: string;
  label: string;
  position: THREE.Vector3;
  interactRadius: number;
  hitMeshes: THREE.Object3D[];
}

export type WorldInteractableKind =
  | 'npc_lin'
  | 'npc_fisherman'
  | 'npc_painter'
  | 'npc_chen'
  | 'npc_zhou'
  | 'npc_qian'
  | 'npc_lin_aunt'
  | 'npc_framer'
  | 'north_city_bulletin'
  | 'north_city_cat'
  | 'north_city_frame_shop'
  | 'rusty_windmill_box'
  | 'town_sack_pile'
  | 'forest_sluice_gate'
  | 'forest_enemy'
  | 'dungeon_guide_plaque'
  | 'dungeon_bridge_valve'
  | 'dungeon_east_shortcut_valve'
  | 'dungeon_side_chest'
  | 'dungeon_boss_chest'
  | 'dungeon_enemy'
  | 'chest_plateau'
  | 'chest_meadow'
  | 'chest_north_city_street'
  | 'chest_north_city_alley'
  | 'chest_forest_hidden'
  | 'quest_parcel'
  | 'bench_rest';

export interface WorldInteractable {
  id: string;
  kind: WorldInteractableKind;
  label: string;
  position: THREE.Vector3;
  interactRadius: number;
  hitMeshes: THREE.Object3D[];
  enemySpawnId?: string;
  isAvailable?: () => boolean;
}

export interface RoamingEnemyAnchor {
  spawnId: string;
  enemyTemplateId: OverworldEnemyId;
  label: string;
  aggroRadius: number;
  interactRadius: number;
  getPosition: () => THREE.Vector3;
  hitMeshes: THREE.Object3D[];
  setRuntimeVisual: (state: { defeated: boolean; cooldownRemainingSec: number }) => void;
}

export interface BiomeDioramaResult extends DioramaResult {
  portal: PortalAnchor;
  portals?: PortalAnchor[];
  anomalyPosition: THREE.Vector3;
  anomalies?: AnomalyAnchor[];
  interactables?: WorldInteractable[];
  roamingEnemies?: RoamingEnemyAnchor[];
  syncWorldState?: (state: {
    chestOpened: boolean;
    meadowChestOpened?: boolean;
    northCityStreetChestOpened?: boolean;
    northCityAlleyChestOpened?: boolean;
    forestHiddenChestOpened?: boolean;
    rustyBoxOpened?: boolean;
    sackSlipTaken?: boolean;
    parcelVisible: boolean;
    forestSluiceOpened?: boolean;
    dungeonBridgeValveOpened?: boolean;
    dungeonEastShortcutOpened?: boolean;
    dungeonSideChestOpened?: boolean;
    dungeonBossDefeated?: boolean;
    dungeonRewardClaimed?: boolean;
  }) => void;
  walkableMeshes?: THREE.Object3D[];
  getElevation?: (x: number, z: number) => number;
  setWeatherState?: (state: {
    windStrength: number;
    godRayScale: number;
    cloudOpacity: number;
    cloudSpeedScale: number;
    skyTintHex: string;
  }) => void;
}

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  atmosphere: BiomeAtmosphere;
  exploreSpawn: { x: number; z: number };
  worldWidth?: number;
  worldDepth?: number;
  hasTacticalMode?: boolean;
  tacticalStage: StageConfig;
  tacticalZones?: TacticalZone[];
  buildDiorama: (sharedTextures: PixelTextures) => BiomeDioramaResult;
}
