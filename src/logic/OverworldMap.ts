export type OverworldRegionId = 'sunny_town' | 'windmill_meadow' | 'north_city';
export type OverworldBiomeId = 'town' | 'meadow' | 'north_city';
export type CardinalFacing = 'N' | 'S' | 'E' | 'W';

export interface OverworldSpawn {
  x: number;
  z: number;
  facing: CardinalFacing;
}

export interface OverworldPortalDef {
  id: string;
  fromRegion: OverworldRegionId;
  toRegion: OverworldRegionId;
  label: string;
  signText: string;
  exitDirection: { x: number; z: number };
  targetSpawn: OverworldSpawn;
}

export interface OverworldRegionDef {
  id: OverworldRegionId;
  biomeId: OverworldBiomeId;
  name: string;
  subtitle: string;
  defaultSpawn: OverworldSpawn;
  portals: OverworldPortalDef[];
}

export const OVERWORLD_WHITELIST: readonly OverworldRegionId[] = [
  'sunny_town',
  'windmill_meadow',
  'north_city',
];

export const OVERWORLD_BIOME_WHITELIST: readonly OverworldBiomeId[] = [
  'town',
  'meadow',
  'north_city',
];

export const OVERWORLD_TO_BIOME_ID: Record<OverworldRegionId, OverworldBiomeId> = {
  sunny_town: 'town',
  windmill_meadow: 'meadow',
  north_city: 'north_city',
};

export const BIOME_TO_OVERWORLD_ID: Record<OverworldBiomeId, OverworldRegionId> = {
  town: 'sunny_town',
  meadow: 'windmill_meadow',
  north_city: 'north_city',
};

export const OVERWORLD_REGIONS: Record<OverworldRegionId, OverworldRegionDef> = {
  sunny_town: {
    id: 'sunny_town',
    biomeId: 'town',
    name: '晴昼河镇',
    subtitle: '午后阳光下的石桥水乡',
    defaultSpawn: { x: 1.5, z: 6.2, facing: 'E' },
    portals: [
      {
        id: 'town_east_to_meadow',
        fromRegion: 'sunny_town',
        toRegion: 'windmill_meadow',
        label: '前往：风车草坡',
        signText: '风车草坡 ➔',
        exitDirection: { x: 1, z: 0 },
        targetSpawn: { x: -8.65, z: 0.6, facing: 'E' },
      },
      {
        id: 'town_north_to_north_city',
        fromRegion: 'sunny_town',
        toRegion: 'north_city',
        label: '前往：北旧城',
        signText: '北旧城 ↑',
        exitDirection: { x: 0, z: -1 },
        targetSpawn: { x: 0.0, z: 6.95, facing: 'N' },
      },
    ],
  },
  windmill_meadow: {
    id: 'windmill_meadow',
    biomeId: 'meadow',
    name: '风车草坡',
    subtitle: '镇东高地上的向阳风车',
    defaultSpawn: { x: -8.65, z: 0.6, facing: 'E' },
    portals: [
      {
        id: 'meadow_west_to_town',
        fromRegion: 'windmill_meadow',
        toRegion: 'sunny_town',
        label: '返回：晴昼河镇',
        signText: '⬅ 晴昼河镇',
        exitDirection: { x: -1, z: 0 },
        targetSpawn: { x: 10.95, z: 4.05, facing: 'W' },
      },
    ],
  },
  north_city: {
    id: 'north_city',
    biomeId: 'north_city',
    name: '北旧城',
    subtitle: '暖阳红砖街巷与旧城烟火',
    defaultSpawn: { x: 0.0, z: 6.95, facing: 'N' },
    portals: [
      {
        id: 'north_city_south_to_town',
        fromRegion: 'north_city',
        toRegion: 'sunny_town',
        label: '返回：晴昼河镇',
        signText: '↓ 晴昼河镇',
        exitDirection: { x: 0, z: 1 },
        targetSpawn: { x: 2.6, z: -7.45, facing: 'S' },
      },
    ],
  },
};

export function isOverworldRegion(id: string): id is OverworldRegionId {
  return (OVERWORLD_WHITELIST as readonly string[]).includes(id);
}

export function isOverworldBiomeId(id: string): id is OverworldBiomeId {
  return (OVERWORLD_BIOME_WHITELIST as readonly string[]).includes(id);
}

export function getOverworldRegion(id: OverworldRegionId): OverworldRegionDef {
  return OVERWORLD_REGIONS[id];
}

export function getOverworldRegionByBiomeId(biomeId: string): OverworldRegionDef | null {
  if (!isOverworldBiomeId(biomeId)) return null;
  return OVERWORLD_REGIONS[BIOME_TO_OVERWORLD_ID[biomeId]];
}

export function resolveOverworldPortal(
  fromRegion: OverworldRegionId,
  portalId: string,
): OverworldPortalDef | null {
  const region = OVERWORLD_REGIONS[fromRegion];
  if (!region) return null;
  return region.portals.find((p) => p.id === portalId) ?? null;
}
