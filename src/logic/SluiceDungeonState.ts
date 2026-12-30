import { MATERIAL_MAX_STACK, type MaterialBag, type MaterialId } from './DeepSimRewards.ts';
import type { KeyItemId } from './ExplorationQuest.ts';
import {
  createForestEncounterTracker,
  markRoamingEnemyDefeated,
  type ForestEncounterTracker,
  type ForestRoamingEnemySpec,
} from './WildForestState.ts';

export const SLUICE_DUNGEON_BOSS_CHEST_ID = 'sluice-dungeon-boss-chest';
export const SLUICE_DUNGEON_SIDE_CHEST_ID = 'dungeon-side-chest';
export const BRASS_PRESSURE_CHARM_ID: KeyItemId = 'brass_pressure_charm';
export const BRASS_PRESSURE_CHARM_MORALE_BONUS = 5;

export const SLUICE_DUNGEON_CHEST_MATERIALS: Readonly<Record<MaterialId, number>> = {
  dream_dust: 3,
  mirror_shard: 2,
  star_thread: 1,
};

export const SLUICE_DUNGEON_SIDE_CHEST_MATERIALS: Readonly<Record<MaterialId, number>> = {
  dream_dust: 0,
  mirror_shard: 2,
  star_thread: 1,
};

export const DUNGEON_WORLD_WIDTH = 42;
export const DUNGEON_WORLD_DEPTH = 34;
export const DUNGEON_WALK_BOUNDS = {
  minX: -19.8,
  maxX: 19.8,
  minZ: -15.8,
  maxZ: 15.8,
} as const;
export const DUNGEON_WEST_GALLERY_ELEVATION = 0.55;
export const DUNGEON_BOSS_HALL_ELEVATION = 0.75;
export const DUNGEON_MIN_CORRIDOR_WIDTH = 2.6;

export const FOREST_SLUICE_PORTAL_POS = { x: 13.6, y: 1.1, z: -13.25 } as const;
export const FOREST_SLUICE_PORTAL_RADIUS = 1.65;

export const DUNGEON_SOUTH_PORTAL_POS = { x: 0.0, y: 0.0, z: 14.8 } as const;
export const DUNGEON_SOUTH_PORTAL_RADIUS = 1.65;

export const DUNGEON_GUIDE_PLAQUE_POS = { x: 2.8, y: 0.0, z: 11.6 } as const;
export const DUNGEON_BRIDGE_VALVE_POS = { x: -16.0, y: 0.55, z: -6.4 } as const;
export const DUNGEON_EAST_VALVE_POS = { x: 14.2, y: 0.0, z: -3.6 } as const;
export const DUNGEON_SIDE_CHEST_POS = { x: 17.6, y: 0.0, z: 2.2 } as const;
export const DUNGEON_BOSS_CHEST_POS = { x: 2.4, y: 0.75, z: -14.4 } as const;

/**
 * Pure-logic continuous terrain height query for the 42x34 Multi-Wing Waterworks Labyrinth:
 * - South Collector Hall, Central Reservoir Causeways & Bridges, West Lower Arcade, East Pump Passages: y = 0.0
 * - West Wing Upper Valve Gallery (x: -19.8..-12.8, z: -8.8..-1.6): y = 0.55 (stair x: -17.6..-14.4, z: 0.4 -> -1.6)
 * - North Twin-Stair Vaulted Boss Hall (x: -10.4..14.4, z <= -7.6): y = 0.75
 *   (Central Main Stair x: -2.0..2.0 & East Shortcut Stair x: 9.4..12.8, z: -5.4 -> -7.6)
 */
export function getDungeonElevation(x: number, z: number): number {
  if (x >= -10.4 && x <= 14.4 && z <= -7.6) {
    return DUNGEON_BOSS_HALL_ELEVATION;
  }
  const onCentralBossStair = x >= -2.0 && x <= 2.0;
  const onEastShortcutStair = x >= 9.4 && x <= 12.8;
  if ((onCentralBossStair || onEastShortcutStair) && z > -7.6 && z <= -5.4) {
    const t = (-5.4 - z) / (-5.4 - -7.6);
    return Math.max(0, Math.min(1, t)) * DUNGEON_BOSS_HALL_ELEVATION;
  }

  if (x >= -19.8 && x <= -12.8 && z >= -8.8 && z <= -1.6) {
    return DUNGEON_WEST_GALLERY_ELEVATION;
  }
  if (x >= -17.6 && x <= -14.4 && z > -1.6 && z <= 0.4) {
    const t = (0.4 - z) / (0.4 - -1.6);
    return Math.max(0, Math.min(1, t)) * DUNGEON_WEST_GALLERY_ELEVATION;
  }

  return 0.0;
}

export const DUNGEON_ENEMIES: ReadonlyArray<ForestRoamingEnemySpec> = [
  {
    id: 'dungeon_west_moth',
    enemyTemplateId: 'mist_moth',
    encounterEnemyIds: ['mist_moth'],
    name: '暗渠雾林蛾',
    elevation: 0.0,
    waypoints: [
      { x: -9.8, z: 7.6 },
      { x: -9.4, z: 4.4 },
      { x: -10.8, z: 6.0 },
    ],
    patrolSpeed: 1.0,
    pauseSec: 1.4,
    aggroRadius: 1.15,
    interactRadius: 1.9,
  },
  {
    id: 'dungeon_crab_elite',
    enemyTemplateId: 'sluice_crab',
    encounterEnemyIds: ['sluice_crab'],
    name: '铁锈水闸蟹（精英）',
    elevation: 0.0,
    waypoints: [
      { x: -11.4, z: -2.8 },
      { x: -8.6, z: -1.8 },
      { x: -10.4, z: -0.4 },
    ],
    patrolSpeed: 0.68,
    pauseSec: 1.8,
    aggroRadius: 1.25,
    interactRadius: 2.05,
  },
  {
    id: 'dungeon_east_beetle',
    enemyTemplateId: 'moss_beetle',
    encounterEnemyIds: ['moss_beetle'],
    name: '暗渠苔藓甲虫',
    elevation: 0.0,
    waypoints: [
      { x: 9.4, z: 8.2 },
      { x: 10.6, z: 5.2 },
      { x: 15.8, z: 8.6 },
    ],
    patrolSpeed: 0.76,
    pauseSec: 1.7,
    aggroRadius: 1.1,
    interactRadius: 1.85,
  },
  {
    id: 'dungeon_east_crab_elite',
    enemyTemplateId: 'sluice_crab',
    encounterEnemyIds: ['sluice_crab'],
    name: '泵房水闸蟹（精英）',
    elevation: 0.0,
    waypoints: [
      { x: 9.6, z: -2.2 },
      { x: 12.6, z: -1.4 },
      { x: 11.0, z: 0.2 },
    ],
    patrolSpeed: 0.66,
    pauseSec: 1.9,
    aggroRadius: 1.25,
    interactRadius: 2.05,
  },
  {
    id: 'dungeon_boss_automaton',
    enemyTemplateId: 'bronze_automaton',
    encounterEnemyIds: ['bronze_automaton'],
    name: '失修黄铜水压偶（守关）',
    elevation: DUNGEON_BOSS_HALL_ELEVATION,
    waypoints: [{ x: 2.4, z: -11.6 }],
    patrolSpeed: 0,
    pauseSec: 99,
    aggroRadius: 1.65,
    interactRadius: 2.4,
  },
];

export interface SluiceDungeonProgress {
  forestSluiceOpened: boolean;
  dungeonBridgeValveOpened: boolean;
  dungeonEastShortcutOpened: boolean;
  dungeonSideChestOpened: boolean;
  dungeonBossDefeated: boolean;
  dungeonRewardClaimed: boolean;
}

export interface SluiceDungeonMutableState {
  keyItems: KeyItemId[];
  materials: MaterialBag;
  openedChests: string[];
  sluiceDungeon: SluiceDungeonProgress;
}

export interface SluiceValveActionResult {
  ok: boolean;
  message: string;
  alreadyOpened?: boolean;
  missingWrench?: boolean;
}

export interface DungeonRewardClaimResult {
  ok: boolean;
  message: string;
  alreadyClaimed?: boolean;
  bossBlocking?: boolean;
  keyItemGained?: KeyItemId;
  materialsGained?: MaterialBag;
}

export interface DungeonSideChestClaimResult {
  ok: boolean;
  message: string;
  alreadyOpened?: boolean;
  materialsGained?: MaterialBag;
}

export function createInitialSluiceDungeonProgress(): SluiceDungeonProgress {
  return {
    forestSluiceOpened: false,
    dungeonBridgeValveOpened: false,
    dungeonEastShortcutOpened: false,
    dungeonSideChestOpened: false,
    dungeonBossDefeated: false,
    dungeonRewardClaimed: false,
  };
}

export function sanitizeSluiceDungeonProgress(raw: unknown): SluiceDungeonProgress {
  const base = createInitialSluiceDungeonProgress();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<Record<keyof SluiceDungeonProgress, unknown>>;
  if (obj.forestSluiceOpened === true) base.forestSluiceOpened = true;
  if (obj.dungeonBridgeValveOpened === true) base.dungeonBridgeValveOpened = true;
  if (obj.dungeonEastShortcutOpened === true) base.dungeonEastShortcutOpened = true;
  if (obj.dungeonSideChestOpened === true) base.dungeonSideChestOpened = true;
  if (obj.dungeonBossDefeated === true) base.dungeonBossDefeated = true;
  if (obj.dungeonRewardClaimed === true) base.dungeonRewardClaimed = true;
  return base;
}

export function tryUnlockForestSluice(
  state: Pick<SluiceDungeonMutableState, 'keyItems' | 'sluiceDungeon'>,
): SluiceValveActionResult {
  if (state.sluiceDungeon.forestSluiceOpened) {
    return {
      ok: false,
      alreadyOpened: true,
      message: '旧水闸铁门已经敞开，可直接步入旧水闸暗渠。',
    };
  }
  if (!state.keyItems.includes('brass_wrench')) {
    return {
      ok: false,
      missingWrench: true,
      message: '金属阀门手轮早已锈死。阀芯是六角铜螺母——听说北旧城面包房的周叔手里留着一把专用「六角黄铜扳手」。',
    };
  }
  state.sluiceDungeon.forestSluiceOpened = true;
  return {
    ok: true,
    message: '用「六角黄铜扳手」拧开了锈死的水闸手轮！厚重铁门轰然滑开，通往「旧水闸暗渠」的入口已永久打通。',
  };
}

export function tryOpenDungeonBridgeValve(
  state: Pick<SluiceDungeonMutableState, 'keyItems' | 'sluiceDungeon'>,
): SluiceValveActionResult {
  if (state.sluiceDungeon.dungeonBridgeValveOpened) {
    return {
      ok: false,
      alreadyOpened: true,
      message: '1 号主泄水阀门已完全开启，中央主水池北向的升降铁闸主桥已经放下。',
    };
  }
  if (!state.keyItems.includes('brass_wrench')) {
    return {
      ok: false,
      missingWrench: true,
      message: '西翼 1 号主泄水阀卡得很死，需要「六角黄铜扳手」才能拧动。',
    };
  }
  state.sluiceDungeon.dungeonBridgeValveOpened = true;
  return {
    ok: true,
    message: '拧动西翼 1 号主泄水阀门！远方水池铁闸轰鸣降下，中央主水池通往北翼圆拱大厅的主铁闸桥已永久贯通。',
  };
}

export function tryOpenDungeonEastShortcutValve(
  state: Pick<SluiceDungeonMutableState, 'keyItems' | 'sluiceDungeon'>,
): SluiceValveActionResult {
  if (state.sluiceDungeon.dungeonEastShortcutOpened) {
    return {
      ok: false,
      alreadyOpened: true,
      message: '2 号侧翼检修阀门已完全开启，东翼直达北翼大厅的铁栅捷径已经畅通。',
    };
  }
  if (!state.keyItems.includes('brass_wrench')) {
    return {
      ok: false,
      missingWrench: true,
      message: '东翼 2 号侧翼检修阀锈蚀严重，需要「六角黄铜扳手」才能拧动。',
    };
  }
  state.sluiceDungeon.dungeonEastShortcutOpened = true;
  return {
    ok: true,
    message: '拧动 2 号侧翼检修阀门！东翼北口铁栅缓缓沉入地槽，直达北翼圆拱大厅的回环捷径已永久打通。',
  };
}

export function tryClaimDungeonSideChest(
  state: Pick<SluiceDungeonMutableState, 'materials' | 'openedChests' | 'sluiceDungeon'>,
): DungeonSideChestClaimResult {
  if (
    state.sluiceDungeon.dungeonSideChestOpened ||
    state.openedChests.includes(SLUICE_DUNGEON_SIDE_CHEST_ID)
  ) {
    state.sluiceDungeon.dungeonSideChestOpened = true;
    if (!state.openedChests.includes(SLUICE_DUNGEON_SIDE_CHEST_ID)) {
      state.openedChests.push(SLUICE_DUNGEON_SIDE_CHEST_ID);
    }
    return {
      ok: false,
      alreadyOpened: true,
      message: '暗渠维修箱已经空了，隔层里只剩几枚旧铜垫片。',
    };
  }

  state.sluiceDungeon.dungeonSideChestOpened = true;
  state.openedChests.push(SLUICE_DUNGEON_SIDE_CHEST_ID);

  const gained: MaterialBag = {
    dream_dust: SLUICE_DUNGEON_SIDE_CHEST_MATERIALS.dream_dust,
    mirror_shard: SLUICE_DUNGEON_SIDE_CHEST_MATERIALS.mirror_shard,
    star_thread: SLUICE_DUNGEON_SIDE_CHEST_MATERIALS.star_thread,
  };
  state.materials.mirror_shard = Math.min(
    MATERIAL_MAX_STACK,
    (state.materials.mirror_shard ?? 0) + gained.mirror_shard,
  );
  state.materials.star_thread = Math.min(
    MATERIAL_MAX_STACK,
    (state.materials.star_thread ?? 0) + gained.star_thread,
  );

  return {
    ok: true,
    message: '打开东翼隐蔽石室的暗渠维修箱！获得镜面碎晶 ×2、星纹丝线 ×1',
    materialsGained: gained,
  };
}

export function markDungeonBossDefeatedInState(
  state: Pick<SluiceDungeonMutableState, 'sluiceDungeon'>,
): { ok: boolean; newlyDefeated: boolean } {
  if (state.sluiceDungeon.dungeonBossDefeated) {
    return { ok: true, newlyDefeated: false };
  }
  state.sluiceDungeon.dungeonBossDefeated = true;
  return { ok: true, newlyDefeated: true };
}

export function tryClaimDungeonBossReward(
  state: SluiceDungeonMutableState,
): DungeonRewardClaimResult {
  if (state.sluiceDungeon.dungeonRewardClaimed) {
    return {
      ok: false,
      alreadyClaimed: true,
      message: '守关黄铜宝箱已经空了。',
    };
  }
  if (!state.sluiceDungeon.dungeonBossDefeated) {
    return {
      ok: false,
      bossBlocking: true,
      message: '「失修黄铜水压偶」正守在宝箱前，先击败它再开启宝箱吧！',
    };
  }

  state.sluiceDungeon.dungeonRewardClaimed = true;
  if (!state.openedChests.includes(SLUICE_DUNGEON_BOSS_CHEST_ID)) {
    state.openedChests.push(SLUICE_DUNGEON_BOSS_CHEST_ID);
  }

  const gained: MaterialBag = {
    dream_dust: SLUICE_DUNGEON_CHEST_MATERIALS.dream_dust,
    mirror_shard: SLUICE_DUNGEON_CHEST_MATERIALS.mirror_shard,
    star_thread: SLUICE_DUNGEON_CHEST_MATERIALS.star_thread,
  };
  state.materials.dream_dust = Math.min(
    MATERIAL_MAX_STACK,
    (state.materials.dream_dust ?? 0) + gained.dream_dust,
  );
  state.materials.mirror_shard = Math.min(
    MATERIAL_MAX_STACK,
    (state.materials.mirror_shard ?? 0) + gained.mirror_shard,
  );
  state.materials.star_thread = Math.min(
    MATERIAL_MAX_STACK,
    (state.materials.star_thread ?? 0) + gained.star_thread,
  );

  if (!state.keyItems.includes(BRASS_PRESSURE_CHARM_ID)) {
    state.keyItems.push(BRASS_PRESSURE_CHARM_ID);
  }

  return {
    ok: true,
    message: '开启守关黄铜宝箱！获得梦境微尘 ×3、镜面碎晶 ×2、星纹丝线 ×1 与「黄铜稳压徽章」（表世界交锋开局士气 +5）！',
    keyItemGained: BRASS_PRESSURE_CHARM_ID,
    materialsGained: gained,
  };
}

export function isDungeonBridgePassable(progress: SluiceDungeonProgress): boolean {
  return progress.dungeonBridgeValveOpened;
}

export function isDungeonEastShortcutPassable(progress: SluiceDungeonProgress): boolean {
  return progress.dungeonEastShortcutOpened;
}

export function getOverworldCharmMoraleBonus(keyItems: readonly KeyItemId[]): number {
  return keyItems.includes(BRASS_PRESSURE_CHARM_ID) ? BRASS_PRESSURE_CHARM_MORALE_BONUS : 0;
}

export function createDungeonEncounterTracker(bossDefeated: boolean): ForestEncounterTracker {
  const tracker = createForestEncounterTracker(DUNGEON_ENEMIES);
  if (bossDefeated) {
    markRoamingEnemyDefeated(tracker, 'dungeon_boss_automaton');
  }
  return tracker;
}
