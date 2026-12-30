import { MATERIAL_MAX_STACK, type MaterialBag } from './DeepSimRewards.ts';
import type {
  ClashPair,
  OverworldEncounterState,
  OverworldEnemyId,
} from './OverworldCombat.ts';

export const RETREAT_IMMUNITY_SEC = 2.5;

export const FOREST_WORLD_WIDTH = 44;
export const FOREST_WORLD_DEPTH = 34;
export const FOREST_WALK_BOUNDS = {
  minX: -21.2,
  maxX: 21.2,
  minZ: -16.2,
  maxZ: 16.2,
} as const;
export const FOREST_HIGH_TERRACE_ELEVATION = 1.1;

export const FOREST_WEST_PORTAL_POS = { x: -20.1, y: 0.0, z: 0.8 } as const;
export const FOREST_WEST_PORTAL_RADIUS = 1.75;

export const MEADOW_EAST_PORTAL_POS = { x: 10.35, y: 1.45, z: 0.6 } as const;
export const MEADOW_EAST_PORTAL_RADIUS = 1.55;

export const FOREST_SLUICE_GATE_POS = { x: 13.6, y: 1.1, z: -13.6 } as const;

export const FOREST_LOG_BRIDGE_SPAN = {
  minX: 8.8,
  maxX: 13.0,
  minZ: 6.0,
  maxZ: 9.2,
  clearWidth: 3.2,
} as const;

export const CHEST_FOREST_HIDDEN_ID = 'forest-hidden-chest';
export const FOREST_HIDDEN_CHEST_POS = { x: 17.6, y: 0.0, z: 4.4 } as const;
export const FOREST_HIDDEN_CHEST_MATERIALS: Readonly<MaterialBag> = {
  dream_dust: 2,
  mirror_shard: 0,
  star_thread: 1,
};

export interface ForestChestClaimResult {
  ok: boolean;
  message: string;
  alreadyOpened?: boolean;
  materialsGained?: MaterialBag;
}

export function tryClaimForestHiddenChest(state: {
  openedChests: string[];
  materials: MaterialBag;
}): ForestChestClaimResult {
  if (state.openedChests.includes(CHEST_FOREST_HIDDEN_ID)) {
    return {
      ok: false,
      alreadyOpened: true,
      message: '林间旧木箱已经空了，箱底只留着几片干松针。',
    };
  }
  state.openedChests.push(CHEST_FOREST_HIDDEN_ID);
  const gained: MaterialBag = {
    dream_dust: FOREST_HIDDEN_CHEST_MATERIALS.dream_dust,
    mirror_shard: FOREST_HIDDEN_CHEST_MATERIALS.mirror_shard,
    star_thread: FOREST_HIDDEN_CHEST_MATERIALS.star_thread,
  };
  state.materials.dream_dust = Math.min(
    MATERIAL_MAX_STACK,
    (state.materials.dream_dust ?? 0) + gained.dream_dust,
  );
  state.materials.star_thread = Math.min(
    MATERIAL_MAX_STACK,
    (state.materials.star_thread ?? 0) + gained.star_thread,
  );
  return {
    ok: true,
    message: '拨开青苔打开林间遗落旧木箱！获得梦境微尘 ×2、星纹丝线 ×1',
    materialsGained: gained,
  };
}

/**
 * Pure-logic continuous terrain height query for the 44x34 Deep Ancient Woodland:
 * - Lower woodland trails, central ancient-tree glade & SE treasure glade: y = 0.0
 * - SE mossy fallen-log bridge across creek (x: 8.8..13.0, z: 6.0..9.2): slight crown y = 0.04..0.10
 * - Twin wide bluestone staircases (west x: -2.4..0.8, east x: 6.2..9.4, z: -4.4..-2.2): smooth 0.0..1.1 ramp
 * - North slope deep sluice terrace (x: -4.5..19.8, z <= -4.4): y = 1.1
 */
export function getForestElevation(x: number, z: number): number {
  if (x >= -4.5 && x <= 19.8 && z <= -4.4) {
    return FOREST_HIGH_TERRACE_ELEVATION;
  }
  const onWestStair = x >= -2.4 && x <= 0.8;
  const onEastStair = x >= 6.2 && x <= 9.4;
  if ((onWestStair || onEastStair) && z > -4.4 && z <= -2.2) {
    const t = (-2.2 - z) / (-2.2 - -4.4);
    const clamped = Math.max(0, Math.min(1, t));
    return clamped * FOREST_HIGH_TERRACE_ELEVATION;
  }
  if (
    x >= FOREST_LOG_BRIDGE_SPAN.minX &&
    x <= FOREST_LOG_BRIDGE_SPAN.maxX &&
    z >= FOREST_LOG_BRIDGE_SPAN.minZ &&
    z <= FOREST_LOG_BRIDGE_SPAN.maxZ
  ) {
    const midX = (FOREST_LOG_BRIDGE_SPAN.minX + FOREST_LOG_BRIDGE_SPAN.maxX) * 0.5;
    const halfSpan = (FOREST_LOG_BRIDGE_SPAN.maxX - FOREST_LOG_BRIDGE_SPAN.minX) * 0.5;
    const crown = Math.max(0, 1 - Math.abs((x - midX) / halfSpan));
    return 0.04 + crown * 0.06;
  }
  return 0.0;
}

export const FOREST_SLUICE_GATE_LANDMARK = {
  id: 'forest-sluice-gate',
  name: '锈蚀旧水闸铁门',
  locked: true,
  requiresKeyItem: 'brass_wrench' as const,
  stage18Placeholder: true,
} as const;

export interface SluiceGateInspectResult {
  locked: true;
  unlockedDungeon: false;
  speaker: string;
  pages: string[];
}

/** Legacy Stage 17A-2 inspect helper preserved for unit-test backward compatibility. */
export function inspectForestSluiceGate(hasBrassWrench: boolean): SluiceGateInspectResult {
  if (hasBrassWrench) {
    return {
      locked: true,
      unlockedDungeon: false,
      speaker: '锈蚀旧水闸铁门',
      pages: [
        '门扇中央的六角阀口与怀里的「六角黄铜扳手」恰好咬合，但水闸内侧似乎还连着沉重的旧排水插销，暂时纹丝不动。',
        '（此处深处水道将在后续章节开放，眼下先在林地里探探周围的动静吧。）',
      ],
    };
  }
  return {
    locked: true,
    unlockedDungeon: false,
    speaker: '锈蚀旧水闸铁门',
    pages: [
      '青苔覆满的石拱门里嵌着一扇厚重铁闸，金属阀门手轮早已锈死，徒手怎么也拧不动。',
      '阀芯是个硕大的六角铜螺母，得找一把趁手的「六角黄铜扳手」，等深处水闸日后检修时再试着开启。',
    ],
  };
}

export interface ForestWaypoint {
  x: number;
  z: number;
}

export interface ForestRoamingEnemySpec {
  id: string;
  enemyTemplateId: OverworldEnemyId;
  encounterEnemyIds: readonly OverworldEnemyId[];
  name: string;
  elevation: number;
  waypoints: readonly ForestWaypoint[];
  patrolSpeed: number;
  pauseSec: number;
  aggroRadius: number;
  interactRadius: number;
}

export const FOREST_ROAMING_ENEMIES: ReadonlyArray<ForestRoamingEnemySpec> = [
  {
    id: 'forest_boar_1',
    enemyTemplateId: 'thorn_boar',
    encounterEnemyIds: ['thorn_boar'],
    name: '荆棘小野猪',
    elevation: 0.0,
    waypoints: [
      { x: -13.4, z: -0.8 },
      { x: -10.2, z: 1.4 },
      { x: -12.8, z: 2.4 },
    ],
    patrolSpeed: 0.95,
    pauseSec: 1.6,
    aggroRadius: 1.15,
    interactRadius: 1.9,
  },
  {
    id: 'forest_beetle_1',
    enemyTemplateId: 'moss_beetle',
    encounterEnemyIds: ['moss_beetle'],
    name: '苔藓甲虫',
    elevation: 0.0,
    waypoints: [
      { x: -3.2, z: 3.4 },
      { x: 0.2, z: 4.4 },
      { x: -1.8, z: 6.2 },
    ],
    patrolSpeed: 0.72,
    pauseSec: 2.0,
    aggroRadius: 1.1,
    interactRadius: 1.85,
  },
  {
    id: 'forest_boar_2',
    enemyTemplateId: 'thorn_boar',
    encounterEnemyIds: ['thorn_boar'],
    name: '深林荆棘猪',
    elevation: 0.0,
    waypoints: [
      { x: -7.4, z: 10.4 },
      { x: -3.2, z: 11.6 },
      { x: -5.8, z: 13.0 },
    ],
    patrolSpeed: 0.92,
    pauseSec: 1.7,
    aggroRadius: 1.15,
    interactRadius: 1.9,
  },
  {
    id: 'forest_beetle_2',
    enemyTemplateId: 'moss_beetle',
    encounterEnemyIds: ['moss_beetle'],
    name: '溪畔苔藓甲虫',
    elevation: 0.0,
    waypoints: [
      { x: 14.8, z: 8.2 },
      { x: 17.4, z: 9.8 },
      { x: 15.4, z: 11.6 },
    ],
    patrolSpeed: 0.74,
    pauseSec: 1.9,
    aggroRadius: 1.1,
    interactRadius: 1.85,
  },
  {
    id: 'forest_moth_1',
    enemyTemplateId: 'mist_moth',
    encounterEnemyIds: ['mist_moth'],
    name: '雾林蛾',
    elevation: FOREST_HIGH_TERRACE_ELEVATION,
    waypoints: [
      { x: 2.4, z: -8.8 },
      { x: 6.2, z: -7.6 },
      { x: 4.2, z: -10.8 },
    ],
    patrolSpeed: 1.05,
    pauseSec: 1.4,
    aggroRadius: 1.15,
    interactRadius: 1.9,
  },
];

export interface RoamingEnemyRuntimeState {
  defeated: boolean;
  cooldownRemainingSec: number;
}

export type ForestEncounterTracker = Record<string, RoamingEnemyRuntimeState>;

export function createForestEncounterTracker(
  specs: ReadonlyArray<ForestRoamingEnemySpec> = FOREST_ROAMING_ENEMIES,
): ForestEncounterTracker {
  const tracker: ForestEncounterTracker = {};
  for (const spec of specs) {
    tracker[spec.id] = { defeated: false, cooldownRemainingSec: 0 };
  }
  return tracker;
}

export function resetForestEncounterTracker(
  specs: ReadonlyArray<ForestRoamingEnemySpec> = FOREST_ROAMING_ENEMIES,
): ForestEncounterTracker {
  return createForestEncounterTracker(specs);
}

export function tickForestCooldowns(tracker: ForestEncounterTracker, dtSec: number): void {
  const dt = Math.max(0, Number.isFinite(dtSec) ? dtSec : 0);
  if (dt <= 0) return;
  for (const entry of Object.values(tracker)) {
    if (entry.cooldownRemainingSec > 0) {
      entry.cooldownRemainingSec = Math.max(0, entry.cooldownRemainingSec - dt);
    }
  }
}

export function canTriggerRoamingEnemy(
  tracker: ForestEncounterTracker,
  spawnId: string,
): boolean {
  const entry = tracker[spawnId];
  if (!entry) return false;
  return !entry.defeated && entry.cooldownRemainingSec <= 0;
}

export function markRoamingEnemyRetreated(
  tracker: ForestEncounterTracker,
  spawnId: string,
): void {
  const entry = tracker[spawnId];
  if (!entry) return;
  entry.cooldownRemainingSec = RETREAT_IMMUNITY_SEC;
}

export function markRoamingEnemyDefeated(
  tracker: ForestEncounterTracker,
  spawnId: string,
): void {
  const entry = tracker[spawnId];
  if (!entry) return;
  entry.defeated = true;
  entry.cooldownRemainingSec = 0;
}

export interface RoamingEnemyPosition {
  spawnId: string;
  x: number;
  z: number;
  aggroRadius?: number;
}

export function findTriggeredRoamingEnemy(
  tracker: ForestEncounterTracker,
  positions: ReadonlyArray<RoamingEnemyPosition>,
  playerX: number,
  playerZ: number,
  specs: ReadonlyArray<ForestRoamingEnemySpec> = FOREST_ROAMING_ENEMIES,
): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const pos of positions) {
    if (!canTriggerRoamingEnemy(tracker, pos.spawnId)) continue;
    const spec = specs.find((s) => s.id === pos.spawnId);
    const radius = pos.aggroRadius ?? spec?.aggroRadius ?? 1.1;
    const dist = Math.hypot(playerX - pos.x, playerZ - pos.z);
    if (dist <= radius && dist < bestDist) {
      bestDist = dist;
      bestId = pos.spawnId;
    }
  }
  return bestId;
}

/** Assign default clash pairings (each alive ally uses their first skill against alive enemies round-robin). */
export function buildDefaultEncounterPairs(state: OverworldEncounterState): ClashPair[] {
  const aliveAllies = state.allies.filter((u) => !u.defeated);
  const aliveEnemies = state.enemies.filter((u) => !u.defeated);
  if (aliveAllies.length === 0 || aliveEnemies.length === 0) return [];

  return aliveAllies.map((ally, idx) => {
    const target = aliveEnemies[idx % aliveEnemies.length];
    return {
      attackerId: ally.id,
      attackerSkillId: ally.skills[0]?.id ?? '',
      defenderId: target.id,
    };
  });
}
