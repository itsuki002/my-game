import type { BiomeDefinition, BiomeId } from './BiomeTypes';
import { libraryBiome } from './library/LibraryBiome';
import { meadowBiome } from './meadow/MeadowBiome';
import { stationBiome } from './station/StationBiome';
import { townBiome } from './town/TownBiome';

export const BIOMES: Record<BiomeId, BiomeDefinition> = {
  town: townBiome,
  meadow: meadowBiome,
  station: stationBiome,
  library: libraryBiome,
};

export const BIOME_LIST: BiomeDefinition[] = [townBiome, meadowBiome, stationBiome, libraryBiome];

/** Strictly overworld explorable regions (station & library belong exclusively to Roguelike mode). */
export const OVERWORLD_BIOME_LIST: BiomeDefinition[] = [townBiome, meadowBiome];

export function getBiome(id: BiomeId): BiomeDefinition {
  return BIOMES[id];
}
