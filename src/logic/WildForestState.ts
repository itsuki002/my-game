import type {
  ClashPair,
  OverworldEncounterState,
  OverworldEnemyId,
} from './OverworldCombat.ts';

export const RETREAT_IMMUNITY_SEC = 2.5;

export const FOREST_WEST_PORTAL_POS = { x: -11.85, y: 0.0, z: 0.6 } as const;
export const FOREST_WEST_PORTAL_RADIUS = 1.65;

export const MEADOW_EAST_PORTAL_POS = { x: 10.35, y: 1.45, z: 0.6 } as const;
export const MEADOW_EAST_PORTAL_RADIUS = 1.55;

export const FOREST_SLUICE_GATE_POS = { x: 9.8, y: 0.9, z: -6.4 } as const;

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

/** Stage 18 placeholder landmark: always stays locked in Stage 17A-2. */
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
      { x: -3.6, z: -1.4 },
      { x: -1.1, z: 1.6 },
      { x: -4.2, z: 2.3 },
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
      { x: 3.4, z: 4.1 },
      { x: 6.8, z: 3.2 },
      { x: 4.8, z: 5.7 },
    ],
    patrolSpeed: 0.72,
    pauseSec: 2.0,
    aggroRadius: 1.1,
    interactRadius: 1.85,
  },
  {
    id: 'forest_moth_1',
    enemyTemplateId: 'mist_moth',
    encounterEnemyIds: ['mist_moth'],
    name: '雾林蛾',
    elevation: 0.9,
    waypoints: [
      { x: 3.2, z: -4.6 },
      { x: 6.4, z: -3.2 },
      { x: 4.6, z: -6.1 },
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
