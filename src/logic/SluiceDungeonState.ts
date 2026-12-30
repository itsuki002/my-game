import { MATERIAL_MAX_STACK, type MaterialBag, type MaterialId } from './DeepSimRewards.ts';
import type { KeyItemId } from './ExplorationQuest.ts';
import {
  createForestEncounterTracker,
  markRoamingEnemyDefeated,
  type ForestEncounterTracker,
  type ForestRoamingEnemySpec,
} from './WildForestState.ts';

export const SLUICE_DUNGEON_BOSS_CHEST_ID = 'sluice-dungeon-boss-chest';
export const BRASS_PRESSURE_CHARM_ID: KeyItemId = 'brass_pressure_charm';
export const BRASS_PRESSURE_CHARM_MORALE_BONUS = 5;

export const SLUICE_DUNGEON_CHEST_MATERIALS: Readonly<Record<MaterialId, number>> = {
  dream_dust: 3,
  mirror_shard: 2,
  star_thread: 1,
};

export const FOREST_SLUICE_PORTAL_POS = { x: 13.6, y: 1.1, z: -13.25 } as const;
export const FOREST_SLUICE_PORTAL_RADIUS = 1.65;

export const DUNGEON_SOUTH_PORTAL_POS = { x: 0.0, y: 0.0, z: 8.2 } as const;
export const DUNGEON_SOUTH_PORTAL_RADIUS = 1.65;

export const DUNGEON_BRIDGE_VALVE_POS = { x: -4.8, y: 0.0, z: 0.9 } as const;
export const DUNGEON_BOSS_CHEST_POS = { x: 7.8, y: 0.55, z: -6.9 } as const;

export const DUNGEON_ENEMIES: ReadonlyArray<ForestRoamingEnemySpec> = [
  {
    id: 'dungeon_crab_elite',
    enemyTemplateId: 'sluice_crab',
    encounterEnemyIds: ['sluice_crab'],
    name: '铁锈水闸蟹（精英）',
    elevation: 0.0,
    waypoints: [
      { x: -2.2, z: 2.6 },
      { x: 1.8, z: 2.6 },
      { x: -0.2, z: 4.0 },
    ],
    patrolSpeed: 0.68,
    pauseSec: 1.8,
    aggroRadius: 1.25,
    interactRadius: 2.05,
  },
  {
    id: 'dungeon_boss_automaton',
    enemyTemplateId: 'bronze_automaton',
    encounterEnemyIds: ['bronze_automaton'],
    name: '失修黄铜水压偶（守关）',
    elevation: 0.55,
    waypoints: [{ x: 3.8, z: -5.2 }],
    patrolSpeed: 0,
    pauseSec: 99,
    aggroRadius: 1.65,
    interactRadius: 2.4,
  },
];

export interface SluiceDungeonProgress {
  forestSluiceOpened: boolean;
  dungeonBridgeValveOpened: boolean;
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

export function createInitialSluiceDungeonProgress(): SluiceDungeonProgress {
  return {
    forestSluiceOpened: false,
    dungeonBridgeValveOpened: false,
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
      message: '泄水阀门已完全开启，通往深处石台的铁闸桥已经放下。',
    };
  }
  if (!state.keyItems.includes('brass_wrench')) {
    return {
      ok: false,
      missingWrench: true,
      message: '暗渠泄水阀卡得很死，需要「六角黄铜扳手」才能拧动。',
    };
  }
  state.sluiceDungeon.dungeonBridgeValveOpened = true;
  return {
    ok: true,
    message: '拧动泄水阀门！闸门降下，通往东北深处石台的铁闸桥已永久贯通。',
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
