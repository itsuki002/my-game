import type * as THREE from 'three';
import type { StageConfig } from '../logic/types';
import type { ParticleMode } from '../render/AtmosphereParticles';
import type { PixelTextures } from '../render/PixelTextureGen';
import type { DioramaResult } from '../render/StationDiorama';

export type BiomeId = 'town' | 'station' | 'library';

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
}

export interface PortalAnchor {
  targetBiomeId: BiomeId;
  label: string;
  position: THREE.Vector3;
  interactRadius: number;
  hitMeshes: THREE.Object3D[];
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

export interface BiomeDioramaResult extends DioramaResult {
  portal: PortalAnchor;
  anomalyPosition: THREE.Vector3;
  anomalies?: AnomalyAnchor[];
  walkableMeshes?: THREE.Object3D[];
  getElevation?: (x: number, z: number) => number;
}

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  atmosphere: BiomeAtmosphere;
  exploreSpawn: { x: number; z: number };
  worldWidth?: number;
  worldDepth?: number;
  tacticalStage: StageConfig;
  tacticalZones?: TacticalZone[];
  buildDiorama: (sharedTextures: PixelTextures) => BiomeDioramaResult;
}
