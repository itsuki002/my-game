import type { BiomeDefinition, BiomeId } from './BiomeTypes';
import { libraryBiome } from './library/LibraryBiome';
import { stationBiome } from './station/StationBiome';
import { townBiome } from './town/TownBiome';

export const BIOMES: Record<BiomeId, BiomeDefinition> = {
  town: townBiome,
  station: stationBiome,
  library: libraryBiome,
};

export const BIOME_LIST: BiomeDefinition[] = [townBiome, stationBiome, libraryBiome];

export function getBiome(id: BiomeId): BiomeDefinition {
  return BIOMES[id];
}
