import type { BiomeDefinition, BiomeId } from './BiomeTypes';
import { northCityBiome } from './city/NorthCityBiome';
import { dungeonBiome } from './dungeon/DungeonBiome';
import { forestBiome } from './forest/ForestBiome';
import { libraryBiome } from './library/LibraryBiome';
import { meadowBiome } from './meadow/MeadowBiome';
import { stationBiome } from './station/StationBiome';
import { townBiome } from './town/TownBiome';

export const BIOMES: Record<BiomeId, BiomeDefinition> = {
  town: townBiome,
  meadow: meadowBiome,
  north_city: northCityBiome,
  wild_forest: forestBiome,
  sluice_dungeon: dungeonBiome,
  station: stationBiome,
  library: libraryBiome,
};

export const BIOME_LIST: BiomeDefinition[] = [
  townBiome,
  meadowBiome,
  northCityBiome,
  forestBiome,
  dungeonBiome,
  stationBiome,
  libraryBiome,
];

/** Strictly overworld explorable regions (station & library belong exclusively to Roguelike mode). */
export const OVERWORLD_BIOME_LIST: BiomeDefinition[] = [
  townBiome,
  meadowBiome,
  northCityBiome,
  forestBiome,
  dungeonBiome,
];

export function getBiome(id: BiomeId): BiomeDefinition {
  return BIOMES[id];
}
