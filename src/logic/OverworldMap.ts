export type OverworldRegionId =
  | 'sunny_town'
  | 'windmill_meadow'
  | 'north_city'
  | 'wild_forest'
  | 'sluice_dungeon';
export type OverworldBiomeId =
  | 'town'
  | 'meadow'
  | 'north_city'
  | 'wild_forest'
  | 'sluice_dungeon';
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
  'wild_forest',
  'sluice_dungeon',
];

export const OVERWORLD_BIOME_WHITELIST: readonly OverworldBiomeId[] = [
  'town',
  'meadow',
  'north_city',
  'wild_forest',
  'sluice_dungeon',
];

export const OVERWORLD_TO_BIOME_ID: Record<OverworldRegionId, OverworldBiomeId> = {
  sunny_town: 'town',
  windmill_meadow: 'meadow',
  north_city: 'north_city',
  wild_forest: 'wild_forest',
  sluice_dungeon: 'sluice_dungeon',
};

export const BIOME_TO_OVERWORLD_ID: Record<OverworldBiomeId, OverworldRegionId> = {
  town: 'sunny_town',
  meadow: 'windmill_meadow',
  north_city: 'north_city',
  wild_forest: 'wild_forest',
  sluice_dungeon: 'sluice_dungeon',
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
      {
        id: 'meadow_east_to_wild_forest',
        fromRegion: 'windmill_meadow',
        toRegion: 'wild_forest',
        label: '前往：风声林地',
        signText: '风声林地 ➔',
        exitDirection: { x: 1, z: 0 },
        targetSpawn: { x: -17.6, z: 0.8, facing: 'E' },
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
  wild_forest: {
    id: 'wild_forest',
    biomeId: 'wild_forest',
    name: '风声林地',
    subtitle: '古木参天、溪涧幽深的斑驳大林',
    defaultSpawn: { x: -17.6, z: 0.8, facing: 'E' },
    portals: [
      {
        id: 'wild_forest_west_to_meadow',
        fromRegion: 'wild_forest',
        toRegion: 'windmill_meadow',
        label: '返回：风车草坡',
        signText: '⬅ 风车草坡',
        exitDirection: { x: -1, z: 0 },
        targetSpawn: { x: 8.35, z: 0.6, facing: 'W' },
      },
      {
        id: 'wild_forest_ne_to_sluice_dungeon',
        fromRegion: 'wild_forest',
        toRegion: 'sluice_dungeon',
        label: '进入：旧水闸暗渠',
        signText: '旧水闸暗渠 ↑',
        exitDirection: { x: 0, z: -1 },
        targetSpawn: { x: 0.0, z: 12.2, facing: 'N' },
      },
    ],
  },
  sluice_dungeon: {
    id: 'sluice_dungeon',
    biomeId: 'sluice_dungeon',
    name: '旧水闸暗渠',
    subtitle: '多翼回廊与天井交织的红砖水工迷宫',
    defaultSpawn: { x: 0.0, z: 12.2, facing: 'N' },
    portals: [
      {
        id: 'sluice_dungeon_south_to_wild_forest',
        fromRegion: 'sluice_dungeon',
        toRegion: 'wild_forest',
        label: '返回：风声林地',
        signText: '↓ 风声林地',
        exitDirection: { x: 0, z: 1 },
        targetSpawn: { x: 13.6, z: -11.1, facing: 'S' },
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
