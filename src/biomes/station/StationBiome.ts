import { DEFAULT_STATION_STAGE } from '../../logic/TacticalEngine';
import { buildStationDiorama } from '../../render/StationDiorama';
import type { BiomeDefinition } from '../BiomeTypes';

export const stationBiome: BiomeDefinition = {
  id: 'station',
  name: '失焦站台',
  atmosphere: {
    backgroundColor: '#1a1d2e',
    fogColor: '#1a1d2e',
    fogDensity: 0.032,
    hemiSkyColor: '#4b5d82',
    hemiGroundColor: '#1e1b26',
    hemiIntensity: 0.65,
    dirColor: '#7a92c4',
    dirIntensity: 0.55,
    dirPosition: [-8, 12, -6],
    fillColor: '#6b7fa3',
    fillIntensity: 0.25,
    fillPosition: [2, 4, 16],
    pointLightColor: '#ffaa44',
    pointLightIntensity: 3.5,
    pointLightDistance: 10,
    particleMode: 'rain_dust',
  },
  exploreSpawn: { x: -0.5, z: 0.7 },
  tacticalStage: DEFAULT_STATION_STAGE,
  buildDiorama(sharedTextures) {
    return buildStationDiorama(sharedTextures);
  },
};
