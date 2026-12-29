import { CONSUMABLE_MAP } from './RpgInventory.ts';
import type {
  ActionFeedbackEvent,
  ActionPreview,
  AllyUnitId,
  BattleRules,
  BossCrossRayBranch,
  BossCrossRayStepResult,
  ConsumableId,
  DreamLawId,
  EnemyIntent,
  EnemyTurnStep,
  EquipmentId,
  FriendlyFirePreview,
  GameState,
  GridPos,
  InitialAllySpec,
  RpgBattleOptions,
  SkillType,
  StageConfig,
  TileType,
  Unit,
} from './types';

export const BOARD_WIDTH = 8;
export const BOARD_HEIGHT = 6;
export const MAX_AP = 3;
export const MAX_BONUS_AP = 2;
export const MAX_SKILL_USES = 2;
export const MOVE_RANGE = 3;
export const INSIGHT_RANGE = 3;
export const PUSH_RANGE = 1;
export const ENEMY_MOVE_RANGE = 2;
export const ANCHOR_MOVE_RANGE = 1;
export const SNIPER_MOVE_RANGE = 1;
export const WEAVER_MOVE_RANGE = 2;
export const WEAVER_MAX_RIFTS = 3;
export const WEAVER_MAX_PHANTOMS = 2;

const ORTHO_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function posKey(x: number, y: number): string {
  return `${x},${y}`;
}

function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export const DEFAULT_STATION_STAGE: StageConfig = {
  width: BOARD_WIDTH,
  height: BOARD_HEIGHT,
  maxAp: MAX_AP,
  obstacles: [
    // Waiting shelter & back wall
    [1, 0],
    [2, 0],
    [3, 0],
    [1, 1],
    [2, 1],
    [3, 1],
    [1, 2],
    [2, 2],
    [3, 2],
    // Wooden bench
    [5, 3],
    // Left & right streetlamp plinths
    [1, 4],
    [6, 4],
    // Station sign posts
    [6, 2],
  ],
  fakeRifts: [
    [4, 3],
    [5, 4],
  ],
  units: [
    {
      id: 'ally-observer',
      name: '观测者',
      team: 'ALLY',
      role: 'OBSERVER',
      x: 2,
      y: 3,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'ally-pusher',
      name: '行者',
      team: 'ALLY',
      role: 'PUSHER',
      x: 2,
      y: 4,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-anchor-1',
      name: '倒走落地钟',
      team: 'ENEMY',
      role: 'ANCHOR_ENEMY',
      x: 4,
      y: 4,
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
      anchored: true,
    },
    {
      id: 'enemy-sniper-1',
      name: '错焦放映机',
      team: 'ENEMY',
      role: 'SNIPER_ENEMY',
      x: 7,
      y: 3,
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-real-1',
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'REAL_ENEMY',
      x: 5,
      y: 5,
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      // Intentionally shares display name so player deduces truth via shadow tell
      id: 'enemy-phantom-1',
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'PHANTOM_ENEMY',
      x: 2,
      y: 5,
      hp: 2,
      maxHp: 2,
      isPhantom: true,
      hasMoved: false,
      hasActed: false,
    },
  ],
};

export const DEFAULT_LIBRARY_STAGE: StageConfig = {
  width: BOARD_WIDTH,
  height: BOARD_HEIGHT,
  maxAp: MAX_AP,
  obstacles: [
    // Back L-wall bookshelves, return door & rear wall corner
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 0],
    [6, 0],
    [7, 0],
    // Left L-wall bookshelves
    [0, 1],
    [0, 2],
    [0, 3],
    // Right walnut reading table
    [5, 2],
    [5, 3],
  ],
  fakeRifts: [
    [4, 2],
    [4, 3],
  ],
  units: [
    {
      id: 'ally-observer',
      name: '观测者',
      team: 'ALLY',
      role: 'OBSERVER',
      x: 2,
      y: 2,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'ally-pusher',
      name: '行者',
      team: 'ALLY',
      role: 'PUSHER',
      x: 3,
      y: 3,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-weaver-1',
      name: '晴空滴雨伞',
      team: 'ENEMY',
      role: 'WEAVER_ENEMY',
      x: 6,
      y: 1,
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-anchor-1',
      name: '倒走落地钟',
      team: 'ENEMY',
      role: 'ANCHOR_ENEMY',
      x: 4,
      y: 5,
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
      anchored: true,
    },
    {
      id: 'enemy-sniper-1',
      name: '错焦放映机',
      team: 'ENEMY',
      role: 'SNIPER_ENEMY',
      x: 3,
      y: 5,
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      // Shares display name with real coat so player deduces truth via fake shadow
      id: 'enemy-phantom-1',
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'PHANTOM_ENEMY',
      x: 2,
      y: 4,
      hp: 2,
      maxHp: 2,
      isPhantom: true,
      hasMoved: false,
      hasActed: false,
    },
  ],
};

export const TOWN_PLAZA_STAGE: StageConfig = {
  width: BOARD_WIDTH,
  height: BOARD_HEIGHT,
  maxAp: MAX_AP,
  obstacles: [
    // Aligned with bridgehead crates, riverside bench, plaza streetlamp, stone planter, quay bollard
    [0, 0],
    [5, 1],
    [6, 2],
    [1, 4],
    [6, 4],
  ],
  fakeRifts: [
    [4, 1],
    [5, 2],
  ],
  units: [
    {
      id: 'ally-observer',
      name: '观测者',
      team: 'ALLY',
      role: 'OBSERVER',
      x: 2,
      y: 1,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'ally-pusher',
      name: '行者',
      team: 'ALLY',
      role: 'PUSHER',
      x: 2,
      y: 2,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-anchor-1',
      name: '倒走落地钟',
      team: 'ENEMY',
      role: 'ANCHOR_ENEMY',
      x: 4,
      y: 2,
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
      anchored: true,
    },
    {
      id: 'enemy-sniper-1',
      name: '错焦放映机',
      team: 'ENEMY',
      role: 'SNIPER_ENEMY',
      x: 7,
      y: 1,
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-real-1',
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'REAL_ENEMY',
      x: 5,
      y: 3,
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-phantom-1',
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'PHANTOM_ENEMY',
      x: 2,
      y: 3,
      hp: 2,
      maxHp: 2,
      isPhantom: true,
      hasMoved: false,
      hasActed: false,
    },
  ],
};

export const TOWN_PLATEAU_STAGE: StageConfig = {
  width: BOARD_WIDTH,
  height: BOARD_HEIGHT,
  maxAp: MAX_AP,
  obstacles: [
    // Aligned with firewood shed/pine, northeast fence, stone well & fence divider, west barrel/post
    [0, 0],
    [1, 0],
    [6, 0],
    [7, 0],
    [5, 2],
    [5, 3],
    [0, 3],
  ],
  fakeRifts: [
    [4, 2],
    [4, 3],
  ],
  units: [
    {
      id: 'ally-observer',
      name: '观测者',
      team: 'ALLY',
      role: 'OBSERVER',
      x: 2,
      y: 2,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'ally-pusher',
      name: '行者',
      team: 'ALLY',
      role: 'PUSHER',
      x: 3,
      y: 3,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-weaver-1',
      name: '晴空滴雨伞',
      team: 'ENEMY',
      role: 'WEAVER_ENEMY',
      x: 6,
      y: 1,
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-anchor-1',
      name: '倒走落地钟',
      team: 'ENEMY',
      role: 'ANCHOR_ENEMY',
      x: 4,
      y: 5,
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
      anchored: true,
    },
    {
      id: 'enemy-sniper-1',
      name: '错焦放映机',
      team: 'ENEMY',
      role: 'SNIPER_ENEMY',
      x: 3,
      y: 5,
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-phantom-1',
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'PHANTOM_ENEMY',
      x: 2,
      y: 4,
      hp: 2,
      maxHp: 2,
      isPhantom: true,
      hasMoved: false,
      hasActed: false,
    },
  ],
};

const DEFAULT_RULES: BattleRules = {
  law: null,
  seed: 104729,
};

function lcgStep(seed: number): { value: number; nextSeed: number } {
  const nextSeed = (Math.imul(seed >>> 0, 1664525) + 1013904223) >>> 0;
  return { value: nextSeed / 0x100000000, nextSeed };
}

function nextRng(state: GameState): number {
  const step = lcgStep(state.rngState);
  state.rngState = step.nextSeed;
  return step.value;
}

function hasUnitEquipped(
  rpgOptions: RpgBattleOptions | undefined,
  unitId: string,
  eqId: EquipmentId,
): boolean {
  if (!rpgOptions) return false;
  if (unitId !== 'ally-observer' && unitId !== 'ally-pusher') return false;
  const l = rpgOptions.loadouts[unitId as AllyUnitId];
  return l.footwear === eqId || l.keepsake === eqId;
}

function anyAllyEquipped(
  rpgOptions: RpgBattleOptions | undefined,
  eqId: EquipmentId,
): boolean {
  return (
    hasUnitEquipped(rpgOptions, 'ally-observer', eqId) ||
    hasUnitEquipped(rpgOptions, 'ally-pusher', eqId)
  );
}

function pickEmptySpawnCell(
  state: GameState,
  minX: number,
  requireStone: boolean,
): GridPos | null {
  const preferred: GridPos[] = [];
  const fallback: GridPos[] = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = state.grid[y][x];
      if (requireStone ? tile !== 'STONE' : !isTilePassable(tile)) continue;
      if (getUnitAt(state, x, y)) continue;
      if (x >= minX) preferred.push({ x, y });
      else fallback.push({ x, y });
    }
  }
  const pool = preferred.length > 0 ? preferred : fallback;
  if (pool.length === 0) return null;
  const idx = Math.floor(nextRng(state) * pool.length);
  return pool[idx];
}

function pickMidlineRiftCells(state: GameState, count: number): GridPos[] {
  const placed: GridPos[] = [];
  const chosenKeys = new Set<string>();
  const tryOrder: Array<[number, number]> = [
    [3, 2], [4, 1], [3, 4], [4, 4], [3, 1], [4, 2],
    [3, 3], [4, 3], [3, 5], [4, 5], [3, 0], [4, 0],
  ];
  for (const [x, y] of tryOrder) {
    if (placed.length >= count) break;
    if (!isInBounds(state, x, y)) continue;
    if (state.grid[y][x] !== 'STONE' || getUnitAt(state, x, y)) continue;
    const k = posKey(x, y);
    if (chosenKeys.has(k)) continue;
    chosenKeys.add(k);
    placed.push({ x, y });
  }
  if (placed.length < count) {
    const outerOrder: number[] = [2, 5, 1, 6, 0, 7];
    for (const x of outerOrder) {
      for (let y = 0; y < state.height; y++) {
        if (placed.length >= count) break;
        if (x < 0 || x >= state.width) continue;
        if (state.grid[y][x] !== 'STONE' || getUnitAt(state, x, y)) continue;
        const k = posKey(x, y);
        if (chosenKeys.has(k)) continue;
        chosenKeys.add(k);
        placed.push({ x, y });
      }
      if (placed.length >= count) break;
    }
  }
  return placed;
}

function createInitialState(
  config: StageConfig,
  rules: BattleRules = DEFAULT_RULES,
  rpgOptions?: RpgBattleOptions,
): GameState {
  const grid: TileType[][] = Array.from({ length: config.height }, () =>
    Array.from({ length: config.width }, () => 'STONE' as TileType),
  );

  for (const [ox, oy] of config.obstacles) {
    if (oy >= 0 && oy < config.height && ox >= 0 && ox < config.width) {
      grid[oy][ox] = 'OBSTACLE';
    }
  }

  for (const [rx, ry] of config.fakeRifts) {
    if (ry >= 0 && ry < config.height && rx >= 0 && rx < config.width) {
      grid[ry][rx] = 'FAKE_RIFT';
    }
  }

  const effectiveMaxAp =
    rules.law === 'FRAGILE_RESONANCE' ? Math.max(1, config.maxAp - 1) : config.maxAp;
  const maxSkillUses = rules.law === 'OVERLOAD_INERTIA' ? 1 : MAX_SKILL_USES;
  const watchBonus = anyAllyEquipped(rpgOptions, 'KEEP_WATCH') ? 1 : 0;
  const initialAllies: InitialAllySpec[] = [];

  const initialUnits = cloneValue(config.units).map((u) => {
    if (u.team === 'ALLY') {
      const initMoves = hasUnitEquipped(rpgOptions, u.id, 'BOOT_LIGHT') ? 2 : 1;
      u.movesLeft = initMoves;
      u.maxMoves = initMoves;
      u.hasMoved = false;
      u.skillUsesLeft = maxSkillUses;
      u.maxSkillUses = maxSkillUses;
      u.hasActed = false;
      if (u.role === 'PUSHER' && rules.pusherPersona === 'CONDUCTOR') {
        u.name = '末班列车员';
        u.maxHp = 2;
        u.hp = Math.min(u.hp, 2);
      } else if (u.role === 'OBSERVER' && rules.observerPersona === 'ASTRAL_LIBRARIAN') {
        u.name = '星象司书';
      }
      if (!u.isEcho && (u.role === 'OBSERVER' || u.role === 'PUSHER')) {
        initialAllies.push({
          id: u.id,
          name: u.name,
          role: u.role,
          maxHp: u.maxHp,
        });
      }
    } else if (u.role === 'BOSS_MIRROR') {
      u.bossPhase = u.bossPhase ?? (u.hp <= 3 ? 2 : 1);
      u.mirrorShieldBrokenThisTurn = u.mirrorShieldBrokenThisTurn ?? false;
      if (u.bossPhase === 1 && u.anchored === undefined) {
        u.anchored = true;
      }
    }
    return u;
  });

  const state: GameState = {
    width: config.width,
    height: config.height,
    grid,
    units: initialUnits,
    initialAllies,
    turn: 1,
    // Floor at 1 AP so N8 (-1 AP) + FRAGILE_RESONANCE (base 2 AP) never creates a dead 0-AP turn
    ap: Math.max(1, effectiveMaxAp + (rules.turn1ApDelta ?? 0) + watchBonus),
    maxAp: effectiveMaxAp,
    intents: [],
    status: 'PLAYING',
    insightApRefundedThisTurn: 0,
    riftMomentumPrimed: false,
    riftMomentumConsumedThisTurn: false,
    rngState: (rules.seed ?? 104729) >>> 0,
    smokeTiles: [],
    springTiles: [],
    battleBag: rpgOptions ? cloneValue(rpgOptions.battleBag) : undefined,
    consumableUsedThisTurn: false,
    whistleUsedIds: [],
  };

  // Preset midline rifts: N5 (+1 normal stages) & RIFT_MOMENTUM (+3, capped at <= 4 total with N5)
  const existingRifts = countFakeRifts(state);
  const extraMidRifts = (rules.n5MidlineRift ? 1 : 0) + (rules.law === 'RIFT_MOMENTUM' ? 3 : 0);
  if (extraMidRifts > 0) {
    const maxTotal =
      rules.law === 'RIFT_MOMENTUM' ? 4 : existingRifts + extraMidRifts;
    const toPlace = Math.max(0, Math.min(extraMidRifts, maxTotal - existingRifts));
    const riftCells = pickMidlineRiftCells(state, toPlace);
    for (const rc of riftCells) {
      state.grid[rc.y][rc.x] = 'FAKE_RIFT';
    }
  }

  // AFTERGLOW_SPREAD drawback: +2 opening phantoms
  if (rules.law === 'AFTERGLOW_SPREAD') {
    for (let i = 1; i <= 2; i++) {
      const spot = pickEmptySpawnCell(state, 2, false);
      if (!spot) break;
      state.units.push({
        id: `enemy-phantom-law-${i}`,
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'PHANTOM_ENEMY',
        x: spot.x,
        y: spot.y,
        hp: 2,
        maxHp: 2,
        isPhantom: true,
        hasMoved: false,
        hasActed: false,
      });
    }
  }

  const hasBoss = state.units.some((u) => u.role === 'BOSS_MIRROR') || Boolean(rules.isBossNode);

  // N10 Boss extra phantom
  if (rules.bossExtraPhantom && hasBoss) {
    const spot = pickEmptySpawnCell(state, 4, false);
    if (spot) {
      state.units.push({
        id: 'enemy-phantom-n10-1',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'PHANTOM_ENEMY',
        x: spot.x,
        y: spot.y,
        hp: 2,
        maxHp: 2,
        isPhantom: true,
        hasMoved: false,
        hasActed: false,
      });
    }
  }

  // DEFOCUS_REFRACTION drawback: +1 sniper on normal stages ONLY (Boss房特例：不额外编入放映机)
  if (rules.law === 'DEFOCUS_REFRACTION' && !hasBoss) {
    const spot = pickEmptySpawnCell(state, 5, false);
    if (spot) {
      state.units.push({
        id: 'enemy-sniper-law-1',
        name: '错焦放映机',
        team: 'ENEMY',
        role: 'SNIPER_ENEMY',
        x: spot.x,
        y: spot.y,
        hp: 2,
        maxHp: 2,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      });
    }
  }

  if (
    rules.law === 'RIFT_MOMENTUM' &&
    state.units.some((u) => u.team === 'ALLY' && state.grid[u.y][u.x] === 'FAKE_RIFT')
  ) {
    state.riftMomentumPrimed = true;
  }

  state.intents = computeEnemyIntents(state);
  return state;
}

function isInBounds(state: GameState, x: number, y: number): boolean {
  return x >= 0 && x < state.width && y >= 0 && y < state.height;
}

function isTilePassable(tile: TileType): boolean {
  return tile === 'STONE' || tile === 'LUCID_BRIDGE';
}

function getUnitAt(state: GameState, x: number, y: number): Unit | undefined {
  return state.units.find((u) => u.x === x && u.y === y);
}

function countFakeRifts(state: GameState): number {
  let count = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.grid[y][x] === 'FAKE_RIFT') count++;
    }
  }
  return count;
}

function countPhantoms(state: GameState): number {
  let count = 0;
  for (const u of state.units) {
    if (u.team === 'ENEMY' && u.isPhantom) count++;
  }
  return count;
}

/** Pure check: Phase 1 Boss Mirror Shield is active while not broken this turn and illusions exist. */
export function isBossMirrorShieldActive(state: GameState, boss: Unit): boolean {
  return (
    boss.role === 'BOSS_MIRROR' &&
    (boss.bossPhase ?? 1) === 1 &&
    !boss.mirrorShieldBrokenThisTurn &&
    (countFakeRifts(state) > 0 || countPhantoms(state) > 0)
  );
}

/** Transition Boss from Phase 1 to Phase 2 once HP drops to <= 3 (while still alive). */
function checkBossPhaseTransition(boss: Unit): boolean {
  if (
    boss.role === 'BOSS_MIRROR' &&
    (boss.bossPhase ?? 1) === 1 &&
    boss.hp > 0 &&
    boss.hp <= 3
  ) {
    boss.bossPhase = 2;
    boss.anchored = false;
    boss.mirrorShieldBrokenThisTurn = false;
    return true;
  }
  return false;
}

function findNearestEmptyTile(
  state: GameState,
  originX: number,
  originY: number,
  requireStone: boolean,
): GridPos | null {
  let best: GridPos | null = null;
  let bestScore = Infinity;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (x === originX && y === originY) continue;
      const tile = state.grid[y][x];
      if (requireStone ? tile !== 'STONE' : !isTilePassable(tile)) continue;
      if (getUnitAt(state, x, y)) continue;
      const score = manhattan(originX, originY, x, y) * 100 + y * 10 + x;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

function applyDamage(
  unit: Unit,
  baseDamage: number,
): { dealt: number; consumedUnfocused: boolean } {
  if (baseDamage <= 0) {
    return { dealt: 0, consumedUnfocused: false };
  }
  const consumedUnfocused = Boolean(unit.unfocused);
  const dealt = baseDamage + (consumedUnfocused ? 1 : 0);
  if (consumedUnfocused) {
    unit.unfocused = false;
  }
  unit.hp -= dealt;
  return { dealt, consumedUnfocused };
}

function applyDamageWithRpg(
  state: GameState,
  unit: Unit,
  baseDamage: number,
  rpgOptions?: RpgBattleOptions,
): { dealt: number; consumedUnfocused: boolean; whistleBlocked: boolean } {
  if (baseDamage <= 0) {
    return { dealt: 0, consumedUnfocused: false, whistleBlocked: false };
  }
  const consumedUnfocused = Boolean(unit.unfocused);
  let dealt = baseDamage + (consumedUnfocused ? 1 : 0);
  if (consumedUnfocused) {
    unit.unfocused = false;
  }
  let whistleBlocked = false;
  if (
    unit.team === 'ALLY' &&
    dealt > 0 &&
    hasUnitEquipped(rpgOptions, unit.id, 'KEEP_WHISTLE') &&
    !state.whistleUsedIds.includes(unit.id)
  ) {
    dealt = Math.max(0, dealt - 1);
    state.whistleUsedIds.push(unit.id);
    whistleBlocked = true;
  }
  unit.hp -= dealt;
  return { dealt, consumedUnfocused, whistleBlocked };
}

function hasSmokeAt(state: GameState, x: number, y: number): boolean {
  return state.smokeTiles.some((s) => s.x === x && s.y === y);
}

function hasSpringAt(state: GameState, x: number, y: number): boolean {
  return state.springTiles.some((s) => s.x === x && s.y === y);
}

function consumeSpringAt(state: GameState, x: number, y: number): boolean {
  const idx = state.springTiles.findIndex((s) => s.x === x && s.y === y);
  if (idx < 0) return false;
  state.springTiles.splice(idx, 1);
  return true;
}

function shiftEnemyIntent(state: GameState, enemyId: string, newX: number, newY: number): void {
  const intent = state.intents.find((it) => it.enemyId === enemyId);
  if (!intent) return;
  const aimDx = intent.targetX - intent.attackFromX;
  const aimDy = intent.targetY - intent.attackFromY;
  intent.movePath = [];
  intent.attackFromX = newX;
  intent.attackFromY = newY;
  if (intent.kind === 'REPOSITION' || intent.kind === 'BOSS_CROSS_RAY') {
    intent.targetX = newX;
    intent.targetY = newY;
  } else if (intent.kind !== 'SNIPER_RAY' && intent.kind !== 'BOSS_SWAP_RAY') {
    intent.targetX = newX + aimDx;
    intent.targetY = newY + aimDy;
  }
}

function triggerSpringChain(
  state: GameState,
  unit: Unit,
  dx: number,
  dy: number,
  rpgOptions: RpgBattleOptions | undefined,
  hasFragile: boolean,
): { bounced: boolean; collided: boolean; brokeAnchor: boolean } {
  let bounced = false;
  let collided = false;
  let brokeAnchor = false;
  if (dx === 0 && dy === 0) return { bounced, collided, brokeAnchor };

  let safety = 0;
  while (safety++ < 6 && hasSpringAt(state, unit.x, unit.y)) {
    consumeSpringAt(state, unit.x, unit.y);
    bounced = true;
    if (unit.anchored || hasUnitEquipped(rpgOptions, unit.id, 'BOOT_CLEATS')) {
      break;
    }
    const bx = unit.x + dx;
    const by = unit.y + dy;
    if (!isInBounds(state, bx, by) || !isTilePassable(state.grid[by][bx])) {
      break;
    }
    const blocker = state.units.find((u) => u.hp > 0 && u.id !== unit.id && u.x === bx && u.y === by);
    if (blocker) {
      collided = true;
      // Collision ignores Boss Mirror Shield and shatters it for the rest of this turn
      if (unit.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(state, unit)) {
        unit.mirrorShieldBrokenThisTurn = true;
      }
      if (blocker.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(state, blocker)) {
        blocker.mirrorShieldBrokenThisTurn = true;
      }
      applyDamageWithRpg(state, unit, 1, rpgOptions);
      applyDamageWithRpg(state, blocker, 1, rpgOptions);
      if (blocker.anchored) {
        blocker.anchored = false;
        brokeAnchor = true;
      }
      if (hasFragile && blocker.hp > 0) {
        blocker.anchorSuppressedTurns = 1;
        blocker.unfocused = true;
      }
      checkBossPhaseTransition(unit);
      checkBossPhaseTransition(blocker);
      break;
    }
    unit.x = bx;
    unit.y = by;
    if (unit.team === 'ENEMY') {
      shiftEnemyIntent(state, unit.id, bx, by);
    }
  }
  return { bounced, collided, brokeAnchor };
}

interface ReachableNode {
  x: number;
  y: number;
  dist: number;
  path: GridPos[];
}

function bfsReachable(
  state: GameState,
  startX: number,
  startY: number,
  maxRange: number,
): ReachableNode[] {
  const reachable: ReachableNode[] = [{ x: startX, y: startY, dist: 0, path: [] }];
  const visited = new Set<string>([posKey(startX, startY)]);
  const queue: ReachableNode[] = [{ x: startX, y: startY, dist: 0, path: [] }];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.dist >= maxRange) continue;

    for (const [dx, dy] of ORTHO_DIRS) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      const nk = posKey(nx, ny);
      if (visited.has(nk) || !isInBounds(state, nx, ny)) continue;
      if (!isTilePassable(state.grid[ny][nx])) continue;
      if (getUnitAt(state, nx, ny)) continue;
      visited.add(nk);
      const nextNode: ReachableNode = {
        x: nx,
        y: ny,
        dist: curr.dist + 1,
        path: [...curr.path, { x: nx, y: ny }],
      };
      reachable.push(nextNode);
      queue.push(nextNode);
    }
  }

  return reachable;
}

function computeMovePath(
  state: GameState,
  unit: Unit,
  targetX: number,
  targetY: number,
  maxRange: number,
  allowCrossOne = false,
  allowAllyRift = false,
): GridPos[] | null {
  if (!isInBounds(state, targetX, targetY)) return null;
  const targetTile = state.grid[targetY][targetX];
  if (!isTilePassable(targetTile) && !(allowAllyRift && targetTile === 'FAKE_RIFT')) return null;
  if (getUnitAt(state, targetX, targetY)) return null;
  if (unit.x === targetX && unit.y === targetY) return null;

  const stateKey = (x: number, y: number, c: number) => `${x},${y},${c}`;
  const queue: Array<{ x: number; y: number; dist: number; crossed: 0 | 1 }> = [
    { x: unit.x, y: unit.y, dist: 0, crossed: 0 },
  ];
  const visited = new Set<string>([stateKey(unit.x, unit.y, 0)]);
  const parent = new Map<string, { x: number; y: number; crossed: 0 | 1 }>();

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.dist >= maxRange) continue;

    for (const [dx, dy] of ORTHO_DIRS) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      if (!isInBounds(state, nx, ny)) continue;

      const tile = state.grid[ny][nx];
      let nextCrossed: 0 | 1 = curr.crossed;
      if (!isTilePassable(tile) && !(allowAllyRift && tile === 'FAKE_RIFT')) {
        if (!allowCrossOne || curr.crossed === 1) continue;
        nextCrossed = 1;
      }

      const occupant = getUnitAt(state, nx, ny);
      // Allies may be passed through; enemies block pathing
      if (occupant && occupant.team !== unit.team) continue;

      const nk = stateKey(nx, ny, nextCrossed);
      if (visited.has(nk)) continue;
      visited.add(nk);
      parent.set(nk, { x: curr.x, y: curr.y, crossed: curr.crossed });

      if (nx === targetX && ny === targetY) {
        const path: GridPos[] = [];
        let cx = targetX;
        let cy = targetY;
        let cc: 0 | 1 = nextCrossed;
        while (!(cx === unit.x && cy === unit.y)) {
          path.push({ x: cx, y: cy });
          const p = parent.get(stateKey(cx, cy, cc));
          if (!p) break;
          cx = p.x;
          cy = p.y;
          cc = p.crossed;
        }
        path.reverse();
        return path;
      }

      queue.push({ x: nx, y: ny, dist: curr.dist + 1, crossed: nextCrossed });
    }
  }

  return null;
}

function pickNearestAlly(enemyX: number, enemyY: number, allies: Unit[]): Unit {
  let targetAlly = allies[0];
  let bestDist = manhattan(enemyX, enemyY, targetAlly.x, targetAlly.y);
  for (let i = 1; i < allies.length; i++) {
    const a = allies[i];
    const d = manhattan(enemyX, enemyY, a.x, a.y);
    if (d < bestDist || (d === bestDist && a.id < targetAlly.id)) {
      targetAlly = a;
      bestDist = d;
    }
  }
  return targetAlly;
}

function traceSniperRay(
  state: GameState,
  originX: number,
  originY: number,
  rayDx: number,
  rayDy: number,
  shooterId: string,
): { rayPath: GridPos[]; targetX: number; targetY: number; hitUnitId?: string } {
  const rayPath: GridPos[] = [];
  if (rayDx === 0 && rayDy === 0) {
    return { rayPath, targetX: originX, targetY: originY, hitUnitId: undefined };
  }

  let cx = originX + rayDx;
  let cy = originY + rayDy;
  while (isInBounds(state, cx, cy)) {
    rayPath.push({ x: cx, y: cy });
    // Smoke tile completely blocks the projector beam
    if (hasSmokeAt(state, cx, cy)) {
      return { rayPath, targetX: cx, targetY: cy, hitUnitId: undefined };
    }
    // Ray ignores OBSTACLE, FAKE_RIFT, and Echo units (Echoes dissolve before enemy turn)
    const hit = state.units.find(
      (u) => u.hp > 0 && !u.isEcho && u.id !== shooterId && u.x === cx && u.y === cy,
    );
    if (hit) {
      return { rayPath, targetX: cx, targetY: cy, hitUnitId: hit.id };
    }
    cx += rayDx;
    cy += rayDy;
  }

  if (rayPath.length > 0) {
    const last = rayPath[rayPath.length - 1];
    return { rayPath, targetX: last.x, targetY: last.y, hitUnitId: undefined };
  }
  return { rayPath, targetX: originX, targetY: originY, hitUnitId: undefined };
}

function traceBossMirrorRay(
  state: GameState,
  originX: number,
  originY: number,
  rayDx: number,
  rayDy: number,
  bossId: string,
  overridePositions?: Map<string, GridPos>,
): { rayPath: GridPos[]; targetX: number; targetY: number; hitUnitId?: string } {
  const rayPath: GridPos[] = [];
  if (rayDx === 0 && rayDy === 0) {
    return { rayPath, targetX: originX, targetY: originY, hitUnitId: undefined };
  }

  let cx = originX + rayDx;
  let cy = originY + rayDy;
  while (isInBounds(state, cx, cy)) {
    // Boss mirror rays stop cleanly before obstacles
    if (state.grid[cy][cx] === 'OBSTACLE') {
      break;
    }
    rayPath.push({ x: cx, y: cy });
    if (hasSmokeAt(state, cx, cy)) {
      return { rayPath, targetX: cx, targetY: cy, hitUnitId: undefined };
    }
    const hit = state.units.find((u) => {
      if (u.hp <= 0 || u.id === bossId || u.isEcho) return false;
      const pos = overridePositions?.get(u.id);
      const ux = pos ? pos.x : u.x;
      const uy = pos ? pos.y : u.y;
      return ux === cx && uy === cy;
    });
    if (hit) {
      return { rayPath, targetX: cx, targetY: cy, hitUnitId: hit.id };
    }
    cx += rayDx;
    cy += rayDy;
  }

  if (rayPath.length > 0) {
    const last = rayPath[rayPath.length - 1];
    return { rayPath, targetX: last.x, targetY: last.y, hitUnitId: undefined };
  }
  return { rayPath, targetX: originX, targetY: originY, hitUnitId: undefined };
}

function buildBossCrossRays(state: GameState, boss: Unit): BossCrossRayBranch[] {
  return ORTHO_DIRS.map(([rayDx, rayDy]) => {
    const traced = traceBossMirrorRay(state, boss.x, boss.y, rayDx, rayDy, boss.id);
    return {
      rayDx,
      rayDy,
      rayPath: traced.rayPath,
      targetX: traced.targetX,
      targetY: traced.targetY,
      hitUnitId: traced.hitUnitId,
    };
  });
}

function pickBossSwapRayAxis(
  state: GameState,
  fromX: number,
  fromY: number,
  bossId: string,
  overridePositions?: Map<string, GridPos>,
): { rayDx: number; rayDy: number; rayPath: GridPos[]; targetX: number; targetY: number; hitUnitId?: string } {
  const candidates = ORTHO_DIRS.map(([rayDx, rayDy]) => {
    const traced = traceBossMirrorRay(state, fromX, fromY, rayDx, rayDy, bossId, overridePositions);
    const hitUnit = traced.hitUnitId
      ? state.units.find((u) => u.hp > 0 && u.id === traced.hitUnitId)
      : undefined;
    return { rayDx, rayDy, ...traced, hitUnit };
  });

  // 1. Prefer shortest ray hitting a living ALLY
  let bestAllyRay: (typeof candidates)[number] | null = null;
  for (const c of candidates) {
    if (c.hitUnit?.team === 'ALLY') {
      if (!bestAllyRay || c.rayPath.length < bestAllyRay.rayPath.length) {
        bestAllyRay = c;
      }
    }
  }
  if (bestAllyRay) {
    return {
      rayDx: bestAllyRay.rayDx,
      rayDy: bestAllyRay.rayDy,
      rayPath: bestAllyRay.rayPath,
      targetX: bestAllyRay.targetX,
      targetY: bestAllyRay.targetY,
      hitUnitId: bestAllyRay.hitUnitId,
    };
  }

  // 2. Otherwise aim along the cardinal axis pointing toward the nearest ally (if ray has length > 0)
  const allies = state.units.filter((u) => u.hp > 0 && u.team === 'ALLY');
  if (allies.length > 0) {
    const nearest = pickNearestAlly(fromX, fromY, allies);
    const adx = nearest.x - fromX;
    const ady = nearest.y - fromY;
    const preferredOrder =
      Math.abs(adx) >= Math.abs(ady)
        ? [
            [Math.sign(adx) || 1, 0],
            [0, Math.sign(ady) || 1],
            [0, -(Math.sign(ady) || 1)],
            [-(Math.sign(adx) || 1), 0],
          ]
        : [
            [0, Math.sign(ady) || 1],
            [Math.sign(adx) || 1, 0],
            [-(Math.sign(adx) || 1), 0],
            [0, -(Math.sign(ady) || 1)],
          ];
    for (const [pdx, pdy] of preferredOrder) {
      const match = candidates.find((c) => c.rayDx === pdx && c.rayDy === pdy && c.rayPath.length > 0);
      if (match) {
        return {
          rayDx: match.rayDx,
          rayDy: match.rayDy,
          rayPath: match.rayPath,
          targetX: match.targetX,
          targetY: match.targetY,
          hitUnitId: match.hitUnitId,
        };
      }
    }
  }

  // 3. Fallback: longest unobstructed ray
  let longest = candidates[0];
  for (const c of candidates) {
    if (c.rayPath.length > longest.rayPath.length) longest = c;
  }
  return {
    rayDx: longest.rayDx,
    rayDy: longest.rayDy,
    rayPath: longest.rayPath,
    targetX: longest.targetX,
    targetY: longest.targetY,
    hitUnitId: longest.hitUnitId,
  };
}

function refreshSniperRays(state: GameState): void {
  for (const intent of state.intents) {
    if (intent.kind === 'BOSS_CROSS_RAY') {
      const boss = state.units.find((u) => u.hp > 0 && u.id === intent.enemyId);
      if (!boss) continue;
      intent.attackFromX = boss.x;
      intent.attackFromY = boss.y;
      intent.targetX = boss.x;
      intent.targetY = boss.y;
      intent.crossRays = buildBossCrossRays(state, boss);
      continue;
    }

    if (intent.kind === 'BOSS_SWAP_RAY') {
      const boss = state.units.find((u) => u.hp > 0 && u.id === intent.enemyId);
      if (!boss) continue;
      let originX = boss.x;
      let originY = boss.y;
      let overridePositions: Map<string, GridPos> | undefined;
      if (intent.swapTargetId) {
        const phantom = state.units.find((u) => u.hp > 0 && u.id === intent.swapTargetId);
        if (phantom) {
          originX = phantom.x;
          originY = phantom.y;
          intent.swapToX = phantom.x;
          intent.swapToY = phantom.y;
          overridePositions = new Map([[phantom.id, { x: boss.x, y: boss.y }]]);
        } else {
          intent.swapTargetId = undefined;
          intent.swapToX = undefined;
          intent.swapToY = undefined;
        }
      }
      intent.attackFromX = originX;
      intent.attackFromY = originY;
      const ray = traceBossMirrorRay(
        state,
        originX,
        originY,
        intent.rayDx ?? 0,
        intent.rayDy ?? 0,
        boss.id,
        overridePositions,
      );
      intent.rayPath = ray.rayPath;
      intent.targetX = ray.targetX;
      intent.targetY = ray.targetY;
      intent.hitUnitId = ray.hitUnitId;
      continue;
    }

    if (intent.kind !== 'SNIPER_RAY') continue;
    const shooter = state.units.find((u) => u.hp > 0 && u.id === intent.enemyId);
    if (!shooter) continue;

    let originX = shooter.x;
    let originY = shooter.y;
    for (const step of intent.movePath) {
      if (!isInBounds(state, step.x, step.y)) break;
      if (!isTilePassable(state.grid[step.y][step.x])) break;
      const blocker = state.units.find(
        (u) => u.hp > 0 && u.id !== shooter.id && u.x === step.x && u.y === step.y,
      );
      if (blocker) break;
      originX = step.x;
      originY = step.y;
    }

    intent.attackFromX = originX;
    intent.attackFromY = originY;
    const ray = traceSniperRay(
      state,
      originX,
      originY,
      intent.rayDx ?? 0,
      intent.rayDy ?? 0,
      shooter.id,
    );
    intent.rayPath = ray.rayPath;
    intent.targetX = ray.targetX;
    intent.targetY = ray.targetY;
    intent.hitUnitId = ray.hitUnitId;
  }
}

function detectFriendlyFire(simState: GameState): FriendlyFirePreview | undefined {
  let meleeMatch: FriendlyFirePreview | undefined;

  for (const intent of simState.intents) {
    const attacker = simState.units.find((u) => u.hp > 0 && u.id === intent.enemyId);
    if (!attacker) continue;

    if (intent.kind === 'BOSS_CROSS_RAY' && intent.crossRays) {
      for (const branch of intent.crossRays) {
        if (!branch.hitUnitId) continue;
        const victim = simState.units.find(
          (u) => u.hp > 0 && u.id === branch.hitUnitId && u.id !== attacker.id,
        );
        if (victim && victim.team === 'ENEMY') {
          return {
            attackerId: attacker.id,
            victimId: victim.id,
            victimName: victim.name,
            victimX: victim.x,
            victimY: victim.y,
            rayFromX: intent.attackFromX,
            rayFromY: intent.attackFromY,
          };
        }
      }
    } else if ((intent.kind === 'SNIPER_RAY' || intent.kind === 'BOSS_SWAP_RAY') && intent.hitUnitId) {
      const victim = simState.units.find(
        (u) => u.hp > 0 && u.id === intent.hitUnitId && u.id !== attacker.id,
      );
      if (victim && victim.team === 'ENEMY') {
        const isSwapTarget =
          intent.kind === 'BOSS_SWAP_RAY' && intent.swapTargetId === victim.id;
        return {
          attackerId: attacker.id,
          victimId: victim.id,
          victimName: victim.name,
          victimX: isSwapTarget ? attacker.x : victim.x,
          victimY: isSwapTarget ? attacker.y : victim.y,
          rayFromX: intent.attackFromX,
          rayFromY: intent.attackFromY,
        };
      }
    } else if (intent.kind === 'MELEE' && !meleeMatch) {
      const victim = simState.units.find(
        (u) =>
          u.hp > 0 &&
          u.id !== attacker.id &&
          u.x === intent.targetX &&
          u.y === intent.targetY,
      );
      if (victim && victim.team === 'ENEMY') {
        meleeMatch = {
          attackerId: attacker.id,
          victimId: victim.id,
          victimName: victim.name,
          victimX: victim.x,
          victimY: victim.y,
        };
      }
    }
  }

  return meleeMatch;
}

function checkSniperClearLOS(
  state: GameState,
  fromX: number,
  fromY: number,
  rayDx: number,
  rayDy: number,
  shooterId: string,
): { hitsAlly: boolean; dist: number } {
  let cx = fromX + rayDx;
  let cy = fromY + rayDy;
  let dist = 1;
  while (isInBounds(state, cx, cy)) {
    // Obstacles & smoke block clear line of sight; FAKE_RIFT is ignored
    if (state.grid[cy][cx] === 'OBSTACLE' || hasSmokeAt(state, cx, cy)) {
      return { hitsAlly: false, dist: Infinity };
    }
    const hit = state.units.find((u) => u.hp > 0 && u.id !== shooterId && u.x === cx && u.y === cy);
    if (hit) {
      return { hitsAlly: hit.team === 'ALLY', dist };
    }
    cx += rayDx;
    cy += rayDy;
    dist++;
  }
  return { hitsAlly: false, dist: Infinity };
}

function collectAstralInsightTargets(
  state: GameState,
  actor: Unit,
  ap: number,
): GridPos[] {
  const results: GridPos[] = [];
  for (const [dx, dy] of ORTHO_DIRS) {
    let cx = actor.x + dx;
    let cy = actor.y + dy;
    while (isInBounds(state, cx, cy)) {
      const tile = state.grid[cy][cx];
      if (tile === 'OBSTACLE') break;
      const occupant = getUnitAt(state, cx, cy);
      if (occupant && !occupant.isPhantom) {
        if (occupant.team === 'ENEMY' && ap >= 1) {
          results.push({ x: cx, y: cy });
        }
        // Any real unit (ally or enemy) blocks the star-chart ray
        break;
      }
      if (
        tile === 'FAKE_RIFT' ||
        (occupant && occupant.team === 'ENEMY' && occupant.isPhantom)
      ) {
        results.push({ x: cx, y: cy });
      }
      cx += dx;
      cy += dy;
    }
  }
  return results;
}

function isAstralInsightTarget(
  state: GameState,
  actor: Unit,
  tx: number,
  ty: number,
): boolean {
  if (!isInBounds(state, tx, ty)) return false;
  if (tx !== actor.x && ty !== actor.y) return false;
  if (tx === actor.x && ty === actor.y) return false;
  const dx = Math.sign(tx - actor.x);
  const dy = Math.sign(ty - actor.y);
  let cx = actor.x + dx;
  let cy = actor.y + dy;
  while (isInBounds(state, cx, cy)) {
    const tile = state.grid[cy][cx];
    if (tile === 'OBSTACLE') return false;
    const occupant = getUnitAt(state, cx, cy);
    if (cx === tx && cy === ty) {
      if (occupant && occupant.team === 'ENEMY' && !occupant.isPhantom) return true;
      if (tile === 'FAKE_RIFT') return true;
      if (occupant && occupant.team === 'ENEMY' && occupant.isPhantom) return true;
      return false;
    }
    if (occupant && !occupant.isPhantom) return false;
    cx += dx;
    cy += dy;
  }
  return false;
}

function computeEnemyIntents(state: GameState): EnemyIntent[] {
  const allies = state.units.filter((u) => u.team === 'ALLY');
  if (allies.length === 0) return [];

  const intents: EnemyIntent[] = [];
  const reservedDest = new Set<string>();
  const reservedSpawns = new Set<string>();
  const centerX = (state.width - 1) / 2;
  const centerY = (state.height - 1) / 2;

  const enemies = state.units.filter((u) => u.team === 'ENEMY');
  for (const enemy of enemies) {
    if (enemy.skipNextTurn) continue;
    if (enemy.role === 'BOSS_MIRROR') {
      reservedDest.add(posKey(enemy.x, enemy.y));
      if ((enemy.bossPhase ?? 1) === 1) {
        intents.push({
          enemyId: enemy.id,
          kind: 'BOSS_CROSS_RAY',
          movePath: [],
          attackFromX: enemy.x,
          attackFromY: enemy.y,
          targetX: enemy.x,
          targetY: enemy.y,
          damage: 2,
          crossRays: buildBossCrossRays(state, enemy),
        });
      } else {
        const phantoms = state.units.filter(
          (u) => u.hp > 0 && u.team === 'ENEMY' && u.role === 'PHANTOM_ENEMY',
        );
        if (phantoms.length > 0) {
          let chosen = phantoms[0];
          let bestScore = -Infinity;
          for (const p of phantoms) {
            let minAllyDist = Infinity;
            for (const a of allies) {
              minAllyDist = Math.min(minAllyDist, manhattan(p.x, p.y, a.x, a.y));
            }
            const bossDist = manhattan(p.x, p.y, enemy.x, enemy.y);
            const score = minAllyDist * 100 + bossDist * 10;
            if (
              score > bestScore ||
              (score === bestScore && p.id < chosen.id)
            ) {
              bestScore = score;
              chosen = p;
            }
          }
          const overridePositions = new Map<string, GridPos>([
            [chosen.id, { x: enemy.x, y: enemy.y }],
          ]);
          const ray = pickBossSwapRayAxis(
            state,
            chosen.x,
            chosen.y,
            enemy.id,
            overridePositions,
          );
          intents.push({
            enemyId: enemy.id,
            kind: 'BOSS_SWAP_RAY',
            movePath: [],
            attackFromX: chosen.x,
            attackFromY: chosen.y,
            targetX: ray.targetX,
            targetY: ray.targetY,
            damage: 2,
            rayDx: ray.rayDx,
            rayDy: ray.rayDy,
            rayPath: ray.rayPath,
            hitUnitId: ray.hitUnitId,
            swapTargetId: chosen.id,
            swapPlanned: true,
            swapToX: chosen.x,
            swapToY: chosen.y,
          });
        } else {
          const ray = pickBossSwapRayAxis(state, enemy.x, enemy.y, enemy.id);
          intents.push({
            enemyId: enemy.id,
            kind: 'BOSS_SWAP_RAY',
            movePath: [],
            attackFromX: enemy.x,
            attackFromY: enemy.y,
            targetX: ray.targetX,
            targetY: ray.targetY,
            damage: 2,
            rayDx: ray.rayDx,
            rayDy: ray.rayDy,
            rayPath: ray.rayPath,
            hitUnitId: ray.hitUnitId,
            swapPlanned: false,
          });
        }
      }
      continue;
    }

    if (enemy.role === 'SNIPER_ENEMY') {
      // 1. Check clear unobstructed LOS along the 4 cardinal rays from current position
      let bestRay: { rayDx: number; rayDy: number; dist: number } | null = null;
      for (const [rdx, rdy] of ORTHO_DIRS) {
        const los = checkSniperClearLOS(state, enemy.x, enemy.y, rdx, rdy, enemy.id);
        if (los.hitsAlly && (!bestRay || los.dist < bestRay.dist)) {
          bestRay = { rayDx: rdx, rayDy: rdy, dist: los.dist };
        }
      }

      if (bestRay) {
        reservedDest.add(posKey(enemy.x, enemy.y));
        const ray = traceSniperRay(
          state,
          enemy.x,
          enemy.y,
          bestRay.rayDx,
          bestRay.rayDy,
          enemy.id,
        );
        intents.push({
          enemyId: enemy.id,
          kind: 'SNIPER_RAY',
          movePath: [],
          attackFromX: enemy.x,
          attackFromY: enemy.y,
          targetX: ray.targetX,
          targetY: ray.targetY,
          damage: 2,
          rayDx: bestRay.rayDx,
          rayDy: bestRay.rayDy,
          rayPath: ray.rayPath,
          hitUnitId: ray.hitUnitId,
        });
        continue;
      }

      // 2. Blocked/off-axis: move 1 step toward clear LOS, ally axis, or board center
      const reachable = bfsReachable(state, enemy.x, enemy.y, SNIPER_MOVE_RANGE);
      const oneStep = reachable.filter(
        (n) => n.dist === 1 && !reservedDest.has(posKey(n.x, n.y)),
      );
      let bestStep: ReachableNode | null = null;
      let bestScore = Infinity;
      for (const node of oneStep) {
        let gainsLOS = false;
        for (const [rdx, rdy] of ORTHO_DIRS) {
          if (checkSniperClearLOS(state, node.x, node.y, rdx, rdy, enemy.id).hitsAlly) {
            gainsLOS = true;
            break;
          }
        }
        let minAlign = Infinity;
        let minAllyDist = Infinity;
        for (const a of allies) {
          minAlign = Math.min(minAlign, Math.min(Math.abs(node.x - a.x), Math.abs(node.y - a.y)));
          minAllyDist = Math.min(minAllyDist, manhattan(node.x, node.y, a.x, a.y));
        }
        const centerDist = Math.abs(node.x - centerX) + Math.abs(node.y - centerY);
        const score =
          (gainsLOS ? 0 : 1000) +
          minAlign * 20 +
          centerDist * 5 +
          minAllyDist +
          node.y * 0.01 +
          node.x * 0.001;
        if (score < bestScore) {
          bestScore = score;
          bestStep = node;
        }
      }

      const destX = bestStep ? bestStep.x : enemy.x;
      const destY = bestStep ? bestStep.y : enemy.y;
      reservedDest.add(posKey(destX, destY));
      intents.push({
        enemyId: enemy.id,
        kind: 'REPOSITION',
        movePath: bestStep ? bestStep.path : [],
        attackFromX: destX,
        attackFromY: destY,
        targetX: destX,
        targetY: destY,
        damage: 0,
      });
      continue;
    }

    if (enemy.role === 'WEAVER_ENEMY') {
      const riftCount = countFakeRifts(state);
      const phantomCount = countPhantoms(state);
      const wantRift = riftCount < WEAVER_MAX_RIFTS;
      const wantPhantom = !wantRift && phantomCount < WEAVER_MAX_PHANTOMS;

      const hasLocalSpawnAround = (wx: number, wy: number): boolean => {
        if (!wantRift && !wantPhantom) return false;
        for (let y = 0; y < state.height; y++) {
          for (let x = 0; x < state.width; x++) {
            const d = manhattan(x, y, wx, wy);
            if (d < 1 || d > 2) continue;
            const tile = state.grid[y][x];
            if (wantRift ? tile !== 'STONE' : !isTilePassable(tile)) continue;
            const k = posKey(x, y);
            if (reservedDest.has(k) || reservedSpawns.has(k)) continue;
            if (getUnitAt(state, x, y)) continue;
            return true;
          }
        }
        return false;
      };

      const reachable = bfsReachable(state, enemy.x, enemy.y, WEAVER_MOVE_RANGE);

      if (!hasLocalSpawnAround(enemy.x, enemy.y)) {
        const oneStep = reachable.filter(
          (n) => n.dist === 1 && !reservedDest.has(posKey(n.x, n.y)),
        );
        let bestStep: ReachableNode | null = null;
        let bestScore = Infinity;
        for (const node of oneStep) {
          let openNeighbors = 0;
          for (const [dx, dy] of ORTHO_DIRS) {
            const nx = node.x + dx;
            const ny = node.y + dy;
            if (isInBounds(state, nx, ny) && isTilePassable(state.grid[ny][nx]) && !getUnitAt(state, nx, ny)) {
              openNeighbors++;
            }
          }
          const centerDist = Math.abs(node.x - centerX) + Math.abs(node.y - centerY);
          const score = centerDist * 10 - openNeighbors * 2 + node.y * 0.01 + node.x * 0.001;
          if (score < bestScore) {
            bestScore = score;
            bestStep = node;
          }
        }
        const destX = bestStep ? bestStep.x : enemy.x;
        const destY = bestStep ? bestStep.y : enemy.y;
        reservedDest.add(posKey(destX, destY));
        intents.push({
          enemyId: enemy.id,
          kind: 'REPOSITION',
          movePath: bestStep ? bestStep.path : [],
          attackFromX: destX,
          attackFromY: destY,
          targetX: destX,
          targetY: destY,
          damage: 0,
        });
        continue;
      }

      let bestStop = reachable[0];
      let bestScore = -Infinity;
      for (const node of reachable) {
        const nk = posKey(node.x, node.y);
        if (node.path.length > 0 && reservedDest.has(nk)) continue;
        let minAllyDist = Infinity;
        for (const a of allies) {
          minAllyDist = Math.min(minAllyDist, manhattan(node.x, node.y, a.x, a.y));
        }
        // Maximize distance from nearest ally; tie-break by shorter walk then deterministic pos
        const score = minAllyDist * 100 - node.dist * 1 - (node.y * 0.01 + node.x * 0.001);
        if (score > bestScore) {
          bestScore = score;
          bestStop = node;
        }
      }
      reservedDest.add(posKey(bestStop.x, bestStop.y));

      if (wantRift || wantPhantom) {
        let bestTile: GridPos | null = null;
        let bestTileScore = Infinity;
        for (let y = 0; y < state.height; y++) {
          for (let x = 0; x < state.width; x++) {
            const tile = state.grid[y][x];
            if (wantRift ? tile !== 'STONE' : !isTilePassable(tile)) continue;
            if (x === bestStop.x && y === bestStop.y) continue;
            const k = posKey(x, y);
            if (reservedDest.has(k) || reservedSpawns.has(k)) continue;
            if (getUnitAt(state, x, y)) continue;

            let minAllyDist = Infinity;
            for (const a of allies) {
              minAllyDist = Math.min(minAllyDist, manhattan(x, y, a.x, a.y));
            }
            const distFromWeaver = manhattan(x, y, bestStop.x, bestStop.y);
            const score = wantRift
              ? Math.abs(minAllyDist - 1.5) * 10 + distFromWeaver + (y * 0.01 + x * 0.001)
              : distFromWeaver * 2 + Math.abs(minAllyDist - 2) + (y * 0.01 + x * 0.001);
            if (score < bestTileScore) {
              bestTileScore = score;
              bestTile = { x, y };
            }
          }
        }

        if (bestTile) {
          reservedSpawns.add(posKey(bestTile.x, bestTile.y));
          intents.push({
            enemyId: enemy.id,
            kind: wantRift ? 'WEAVER_RIFT' : 'WEAVER_PHANTOM',
            movePath: bestStop.path,
            attackFromX: bestStop.x,
            attackFromY: bestStop.y,
            targetX: bestTile.x,
            targetY: bestTile.y,
            damage: 0,
          });
        }
      }
      continue;
    }

    // Melee enemies: REAL_ENEMY, PHANTOM_ENEMY, ANCHOR_ENEMY
    const moveRange = enemy.role === 'ANCHOR_ENEMY' ? ANCHOR_MOVE_RANGE : ENEMY_MOVE_RANGE;
    const damage = enemy.role === 'ANCHOR_ENEMY' ? 2 : 1;
    const targetAlly = pickNearestAlly(enemy.x, enemy.y, allies);
    const reachable = bfsReachable(state, enemy.x, enemy.y, moveRange);

    let bestStop = reachable[0];
    let bestScore = Infinity;
    for (const node of reachable) {
      const nk = posKey(node.x, node.y);
      if (node.path.length > 0 && reservedDest.has(nk)) continue;
      const dToAlly = manhattan(node.x, node.y, targetAlly.x, targetAlly.y);
      const score = dToAlly === 1 ? node.dist * 0.1 : dToAlly * 10 + node.dist * 0.1;
      if (score < bestScore) {
        bestScore = score;
        bestStop = node;
      }
    }
    reservedDest.add(posKey(bestStop.x, bestStop.y));

    const finalDist = manhattan(bestStop.x, bestStop.y, targetAlly.x, targetAlly.y);
    let targetX = targetAlly.x;
    let targetY = targetAlly.y;

    if (finalDist > 1) {
      const adx = targetAlly.x - bestStop.x;
      const ady = targetAlly.y - bestStop.y;
      if (Math.abs(adx) >= Math.abs(ady)) {
        targetX = bestStop.x + Math.sign(adx);
        targetY = bestStop.y;
      } else {
        targetX = bestStop.x;
        targetY = bestStop.y + Math.sign(ady);
      }
    }

    intents.push({
      enemyId: enemy.id,
      kind: 'MELEE',
      movePath: bestStop.path,
      attackFromX: bestStop.x,
      attackFromY: bestStop.y,
      targetX,
      targetY,
      damage,
    });
  }

  refreshSniperRays({ ...state, intents });
  return intents;
}

function evaluateStatus(state: GameState): void {
  const hasRealEnemy = state.units.some((u) => u.team === 'ENEMY' && !u.isPhantom);
  const hasAlly = state.units.some((u) => u.team === 'ALLY' && !u.isEcho);
  if (!hasRealEnemy) {
    state.status = 'VICTORY';
  } else if (!hasAlly) {
    state.status = 'DEFEAT';
  } else {
    state.status = 'PLAYING';
  }
}

export class TacticalEngine {
  private stageConfig: StageConfig;
  private rules: BattleRules;
  private rpgOptions?: RpgBattleOptions;
  private state: GameState;
  private historyStack: GameState[] = [];
  private battleUndoCount = 0;

  constructor(
    config: StageConfig = DEFAULT_STATION_STAGE,
    rules: BattleRules = DEFAULT_RULES,
    rpgOptions?: RpgBattleOptions,
  ) {
    this.stageConfig = cloneValue(config);
    this.rules = cloneValue(rules);
    this.rpgOptions = rpgOptions ? cloneValue(rpgOptions) : undefined;
    this.state = createInitialState(this.stageConfig, this.rules, this.rpgOptions);
  }

  private hasLaw(id: DreamLawId): boolean {
    return this.rules.law === id;
  }

  public getDisplacementApCost(): number {
    if (
      this.hasLaw('RIFT_MOMENTUM') &&
      this.state.riftMomentumPrimed &&
      !this.state.riftMomentumConsumedThisTurn
    ) {
      return 0;
    }
    return 1;
  }

  private hasEquipped(unitId: string, eqId: EquipmentId): boolean {
    return hasUnitEquipped(this.rpgOptions, unitId, eqId);
  }

  public getMovesLeft(unitId: string): number {
    const unit = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (!unit) return 0;
    return unit.movesLeft ?? (unit.hasMoved ? 0 : 1);
  }

  public getMaxMoves(unitId: string): number {
    const unit = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (!unit) return 1;
    return unit.maxMoves ?? 1;
  }

  public getSkillUsesLeft(unitId: string): number {
    const unit = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (!unit) return 0;
    return unit.skillUsesLeft ?? (unit.hasActed ? 0 : MAX_SKILL_USES);
  }

  public getMaxSkillUses(unitId: string): number {
    const unit = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (!unit) return MAX_SKILL_USES;
    return unit.maxSkillUses ?? MAX_SKILL_USES;
  }

  public getInsightRange(): number {
    return this.rules.observerPersona === 'ASTRAL_LIBRARIAN'
      ? this.state.width + this.state.height
      : INSIGHT_RANGE;
  }

  public getInsightRealApCost(): number {
    return 1;
  }

  public getPushPullRange(unitId: string): number {
    const unit = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (unit?.role === 'PUSHER' && this.rules.pusherPersona === 'CONDUCTOR') {
      return 2;
    }
    return PUSH_RANGE;
  }

  private canGrappleTarget(
    actor: Unit,
    targetX: number,
    targetY: number,
  ): { landX: number; landY: number } | null {
    if (actor.role !== 'PUSHER' || this.rules.pusherPersona !== 'CONDUCTOR') return null;
    if (!isInBounds(this.state, targetX, targetY)) return null;
    if (actor.x !== targetX && actor.y !== targetY) return null;
    const dist = manhattan(actor.x, actor.y, targetX, targetY);
    const maxDist = this.hasLaw('OVERLOAD_INERTIA') ? 3 : 2;
    if (dist < 2 || dist > maxDist) return null;
    const dx = Math.sign(targetX - actor.x);
    const dy = Math.sign(targetY - actor.y);
    const allowRift = this.hasLaw('RIFT_MOMENTUM');
    const isStepPassable = (tile: TileType) =>
      isTilePassable(tile) || (allowRift && tile === 'FAKE_RIFT');
    for (let s = 1; s < dist - 1; s++) {
      const sx = actor.x + dx * s;
      const sy = actor.y + dy * s;
      if (!isInBounds(this.state, sx, sy)) return null;
      if (this.state.grid[sy][sx] === 'OBSTACLE') return null;
      const midOcc = getUnitAt(this.state, sx, sy);
      if (midOcc && midOcc.team === 'ENEMY') return null;
    }
    const landX = targetX - dx;
    const landY = targetY - dy;
    if (!isInBounds(this.state, landX, landY)) return null;
    if (!isStepPassable(this.state.grid[landY][landX]) || getUnitAt(this.state, landX, landY)) {
      return null;
    }
    const targetTile = this.state.grid[targetY][targetX];
    const targetUnit = getUnitAt(this.state, targetX, targetY);
    const isAnchor =
      targetTile === 'OBSTACLE' ||
      Boolean(targetUnit && targetUnit.team === 'ENEMY' && targetUnit.anchored);
    if (!isAnchor) return null;
    return { landX, landY };
  }

  public getMoveRangeForUnit(unitId: string): number {
    const unit = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    const turn1Bonus = this.state.turn === 1 ? (this.rules.turn1MoveRangeBonus ?? 0) : 0;
    if (unit?.role === 'PUSHER' && this.rules.pusherPersona === 'CONDUCTOR') {
      return 2 + turn1Bonus;
    }
    return MOVE_RANGE + (this.hasEquipped(unitId, 'BOOT_CLEATS') ? 1 : 0) + turn1Bonus;
  }

  public canMoveForFree(unitId: string): boolean {
    return this.getMovesLeft(unitId) > 0;
  }

  private getFallenAllySpec(): InitialAllySpec | null {
    const livingRealAllies = this.state.units.filter((u) => u.team === 'ALLY' && !u.isEcho);
    if (livingRealAllies.length !== 1) return null;
    if (this.state.units.some((u) => u.team === 'ALLY' && u.isEcho)) return null;
    return (
      this.state.initialAllies.find(
        (spec) => !livingRealAllies.some((u) => u.id === spec.id),
      ) ?? null
    );
  }

  public getEchoSummonTargets(): GridPos[] {
    if (this.state.status !== 'PLAYING') return [];
    const livingRealAllies = this.state.units.filter((u) => u.team === 'ALLY' && !u.isEcho);
    if (livingRealAllies.length !== 1) return [];
    if (this.state.units.some((u) => u.team === 'ALLY' && u.isEcho)) return [];
    const survivor = livingRealAllies[0];
    const allowRift = this.hasLaw('RIFT_MOMENTUM');
    const canOccupy = (x: number, y: number): boolean => {
      if (!isInBounds(this.state, x, y)) return false;
      const tile = this.state.grid[y][x];
      if (!isTilePassable(tile) && !(allowRift && tile === 'FAKE_RIFT')) return false;
      return !getUnitAt(this.state, x, y);
    };
    const ortho: GridPos[] = [];
    for (const [dx, dy] of ORTHO_DIRS) {
      const nx = survivor.x + dx;
      const ny = survivor.y + dy;
      if (canOccupy(nx, ny)) ortho.push({ x: nx, y: ny });
    }
    if (ortho.length > 0) return ortho;
    const diag: GridPos[] = [];
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      const nx = survivor.x + dx;
      const ny = survivor.y + dy;
      if (canOccupy(nx, ny)) diag.push({ x: nx, y: ny });
    }
    return diag;
  }

  public getEchoSummonStatus(): {
    visible: boolean;
    canSummon: boolean;
    reason?: 'NO_AP' | 'NO_SPACE';
    fallenName?: string;
    targets: GridPos[];
  } {
    if (this.state.status !== 'PLAYING') {
      return { visible: false, canSummon: false, targets: [] };
    }
    const fallen = this.getFallenAllySpec();
    if (!fallen) {
      return { visible: false, canSummon: false, targets: [] };
    }
    const targets = this.getEchoSummonTargets();
    if (this.state.ap < 1) {
      return {
        visible: true,
        canSummon: false,
        reason: 'NO_AP',
        fallenName: fallen.name,
        targets: [],
      };
    }
    if (targets.length === 0) {
      return {
        visible: true,
        canSummon: false,
        reason: 'NO_SPACE',
        fallenName: fallen.name,
        targets: [],
      };
    }
    return {
      visible: true,
      canSummon: true,
      fallenName: fallen.name,
      targets,
    };
  }

  public previewEchoSummon(targetX: number, targetY: number): ActionPreview | null {
    const status = this.getEchoSummonStatus();
    if (!status.canSummon) return null;
    if (!status.targets.some((p) => p.x === targetX && p.y === targetY)) return null;
    const fallen = this.getFallenAllySpec();
    if (!fallen) return null;
    return {
      skill: 'INSIGHT',
      actorId: fallen.id,
      targetX,
      targetY,
      apCost: 1,
      apRefund: 0,
      previewTone: 'free',
      echoSummon: true,
      label: `消耗 1 AP · 召唤「${fallen.name}·残响」（免费移动 + 1次技能后消散）`,
    };
  }

  public executeEchoSummon(targetX: number, targetY: number): ActionFeedbackEvent {
    const status = this.getEchoSummonStatus();
    if (!status.visible) {
      return { kind: 'INVALID', message: '当前无法施放残响借形' };
    }
    if (!status.canSummon) {
      return {
        kind: 'INVALID',
        message: status.reason === 'NO_AP' ? 'AP 不足，无法召唤残响' : '周围无空地可投影残响',
      };
    }
    if (!status.targets.some((p) => p.x === targetX && p.y === targetY)) {
      return { kind: 'INVALID', message: '请选择存活者周围高亮空格投影残响' };
    }
    const fallen = this.getFallenAllySpec();
    if (!fallen) {
      return { kind: 'INVALID', message: '没有可借形的阵亡队友' };
    }

    this.historyStack.push(cloneValue(this.state));
    this.state.ap -= 1;

    const echoId = `${fallen.id}-echo`;
    const echoUnit: Unit = {
      id: echoId,
      name: `${fallen.name}·残响`,
      team: 'ALLY',
      role: fallen.role,
      x: targetX,
      y: targetY,
      hp: 1,
      maxHp: 1,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
      movesLeft: 1,
      maxMoves: 1,
      skillUsesLeft: 1,
      maxSkillUses: 1,
      isEcho: true,
    };
    this.state.units.push(echoUnit);

    if (
      this.hasLaw('RIFT_MOMENTUM') &&
      this.state.grid[targetY][targetX] === 'FAKE_RIFT' &&
      !this.state.riftMomentumConsumedThisTurn &&
      !this.state.riftMomentumPrimed
    ) {
      this.state.riftMomentumPrimed = true;
    }

    refreshSniperRays(this.state);
    evaluateStatus(this.state);

    return {
      kind: 'ECHO_SUMMON',
      x: targetX,
      y: targetY,
      echoSummonedUnitId: echoId,
      message: `残响借形 · 召唤「${echoUnit.name}」（移动免费，出手1次或回合结束消散）`,
      triggerJuice: true,
    };
  }

  public hasBattleBag(): boolean {
    return this.state.battleBag !== undefined;
  }

  public canUseConsumable(id: ConsumableId): boolean {
    if (this.state.status !== 'PLAYING') return false;
    if (!this.state.battleBag || this.state.consumableUsedThisTurn) return false;
    return (this.state.battleBag[id] ?? 0) > 0;
  }

  public getValidConsumableTargets(id: ConsumableId): GridPos[] {
    if (!this.canUseConsumable(id)) return [];
    const results: GridPos[] = [];
    if (id === 'HOT_COCOA') return results;
    if (id === 'HERB_BANDAGE') {
      for (const u of this.state.units) {
        if (u.team === 'ALLY' && u.hp < u.maxHp) {
          results.push({ x: u.x, y: u.y });
        }
      }
      return results;
    }
    for (let y = 0; y < this.state.height; y++) {
      for (let x = 0; x < this.state.width; x++) {
        if (!isTilePassable(this.state.grid[y][x])) continue;
        if (getUnitAt(this.state, x, y)) continue;
        if (id === 'SMOKE_BOMB' && hasSmokeAt(this.state, x, y)) continue;
        if (id === 'POCKET_SPRING' && hasSpringAt(this.state, x, y)) continue;
        results.push({ x, y });
      }
    }
    return results;
  }

  public previewConsumable(
    id: ConsumableId,
    targetX: number,
    targetY: number,
  ): ActionPreview | null {
    if (!this.canUseConsumable(id)) return null;
    const meta = CONSUMABLE_MAP[id];
    if (id === 'HOT_COCOA') {
      const cap = this.state.maxAp + MAX_BONUS_AP;
      const gain = Math.min(cap, this.state.ap + 1) - this.state.ap;
      return {
        skill: 'MOVE',
        actorId: 'ally-observer',
        targetX: 0,
        targetY: 0,
        apCost: 0,
        apRefund: gain,
        consumableId: id,
        previewTone: 'free',
        label: gain > 0 ? `${meta.name} · 免费，立即回复 +${gain} AP` : `${meta.name} · AP 已达临时上限`,
      };
    }
    if (!isInBounds(this.state, targetX, targetY)) return null;
    if (id === 'HERB_BANDAGE') {
      const ally = getUnitAt(this.state, targetX, targetY);
      if (!ally || ally.team !== 'ALLY' || ally.hp >= ally.maxHp) return null;
      const heal = Math.min(ally.maxHp - ally.hp, 2);
      return {
        skill: 'MOVE',
        actorId: ally.id,
        targetX,
        targetY,
        apCost: 0,
        apRefund: 0,
        consumableId: id,
        previewTone: 'free',
        label: `${meta.name} · 不耗 AP，为${ally.name}回复 +${heal} HP`,
      };
    }
    if (!isTilePassable(this.state.grid[targetY][targetX]) || getUnitAt(this.state, targetX, targetY)) {
      return null;
    }
    if (id === 'SMOKE_BOMB') {
      if (hasSmokeAt(this.state, targetX, targetY)) return null;
      const countRayHits = (s: GameState): number => {
        let total = 0;
        for (const it of s.intents) {
          if (it.kind === 'SNIPER_RAY' || it.kind === 'BOSS_SWAP_RAY') {
            if (it.hitUnitId) total += 1;
          } else if (it.kind === 'BOSS_CROSS_RAY' && it.crossRays) {
            for (const b of it.crossRays) {
              if (b.hitUnitId) total += 1;
            }
          }
        }
        return total;
      };
      const sim = cloneValue(this.state);
      const beforeHits = countRayHits(sim);
      sim.smokeTiles.push({ x: targetX, y: targetY, turnsLeft: 1 });
      refreshSniperRays(sim);
      const afterHits = countRayHits(sim);
      const blocksBeam = afterHits < beforeHits;
      return {
        skill: 'MOVE',
        actorId: 'ally-observer',
        targetX,
        targetY,
        apCost: 0,
        apRefund: 0,
        consumableId: id,
        previewTone: 'free',
        label: blocksBeam
          ? `${meta.name} · 不耗 AP，持续 1 回合（将阻断直线光柱！）`
          : `${meta.name} · 不耗 AP，部署 1 回合烟雾格（阻断直线光柱）`,
      };
    }
    if (id === 'POCKET_SPRING') {
      if (hasSpringAt(this.state, targetX, targetY)) return null;
      return {
        skill: 'MOVE',
        actorId: 'ally-observer',
        targetX,
        targetY,
        apCost: 0,
        apRefund: 0,
        consumableId: id,
        previewTone: 'free',
        label: `${meta.name} · 不耗 AP，单位移入或推入时额外弹飞 1 格`,
      };
    }
    return null;
  }

  public executeConsumable(
    id: ConsumableId,
    targetX = 0,
    targetY = 0,
  ): ActionFeedbackEvent {
    if (!this.canUseConsumable(id) || !this.state.battleBag) {
      return {
        kind: 'INVALID',
        message: this.state.consumableUsedThisTurn ? '本回合已使用过道具（每回合限 1 次）' : '当前无法使用该道具',
      };
    }
    const meta = CONSUMABLE_MAP[id];
    if (id === 'HOT_COCOA') {
      this.historyStack.push(cloneValue(this.state));
      this.state.battleBag.HOT_COCOA -= 1;
      this.state.consumableUsedThisTurn = true;
      const cap = this.state.maxAp + MAX_BONUS_AP;
      const prevAp = this.state.ap;
      this.state.ap = Math.min(cap, this.state.ap + 1);
      const gained = this.state.ap - prevAp;
      const obs = this.state.units.find((u) => u.role === 'OBSERVER');
      return {
        kind: 'CONSUMABLE_USE',
        x: obs?.x,
        y: obs?.y,
        apGained: gained,
        message: gained > 0 ? `使用${meta.name} · 回复 +${gained} AP` : `使用${meta.name}（AP 已达临时上限）`,
        triggerJuice: true,
      };
    }

    const preview = this.previewConsumable(id, targetX, targetY);
    if (!preview) {
      return { kind: 'INVALID', message: '无效的道具目标格' };
    }

    this.historyStack.push(cloneValue(this.state));
    this.state.battleBag[id] -= 1;
    this.state.consumableUsedThisTurn = true;

    if (id === 'HERB_BANDAGE') {
      const ally = getUnitAt(this.state, targetX, targetY)!;
      const heal = Math.min(ally.maxHp - ally.hp, 2);
      ally.hp += heal;
      return {
        kind: 'CONSUMABLE_USE',
        x: targetX,
        y: targetY,
        message: `使用${meta.name} · ${ally.name}回复 +${heal} HP`,
        triggerJuice: true,
      };
    }

    if (id === 'SMOKE_BOMB') {
      this.state.smokeTiles.push({ x: targetX, y: targetY, turnsLeft: 1 });
      refreshSniperRays(this.state);
      return {
        kind: 'CONSUMABLE_USE',
        x: targetX,
        y: targetY,
        message: `部署${meta.name} · 阻断直线光柱（持续 1 回合）`,
        triggerJuice: true,
      };
    }

    // POCKET_SPRING
    this.state.springTiles.push({ x: targetX, y: targetY });
    return {
      kind: 'CONSUMABLE_USE',
      x: targetX,
      y: targetY,
      message: `埋设${meta.name} · 移入或推入单位将额外弹飞 1 格`,
      triggerJuice: true,
    };
  }

  private hasUnresolvedIllusion(): boolean {
    return countFakeRifts(this.state) > 0 || countPhantoms(this.state) > 0;
  }

  public getIncomingDamageMap(): Record<string, number> {
    if (this.state.status !== 'PLAYING') return {};
    const sim = cloneValue(this.state);
    // Echo units dissolve before enemy turn starts so they never soak predicted damage
    sim.units = sim.units.filter((u) => !(u.team === 'ALLY' && u.isEcho));
    refreshSniperRays(sim);
    const dmgMap: Record<string, number> = {};
    const hasFragile = this.hasLaw('FRAGILE_RESONANCE');

    const recordSimHit = (victim: Unit, rawDamage: number) => {
      let baseDmg = rawDamage;
      if (victim.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(sim, victim)) {
        baseDmg = Math.max(0, baseDmg - 1);
      }
      if (baseDmg <= 0) return;
      let actual = baseDmg + (victim.unfocused ? 1 : 0);
      if (victim.unfocused) {
        victim.unfocused = false;
      }
      if (
        victim.team === 'ALLY' &&
        actual > 0 &&
        hasUnitEquipped(this.rpgOptions, victim.id, 'KEEP_WHISTLE') &&
        !sim.whistleUsedIds.includes(victim.id)
      ) {
        actual = Math.max(0, actual - 1);
        sim.whistleUsedIds.push(victim.id);
      }
      if (actual > 0) {
        dmgMap[victim.id] = (dmgMap[victim.id] ?? 0) + actual;
      }
      if (victim.team === 'ENEMY') {
        victim.hp -= actual;
        checkBossPhaseTransition(victim);
      }
    };

    for (const intent of [...sim.intents]) {
      if (
        intent.kind !== 'MELEE' &&
        intent.kind !== 'SNIPER_RAY' &&
        intent.kind !== 'BOSS_CROSS_RAY' &&
        intent.kind !== 'BOSS_SWAP_RAY'
      ) {
        continue;
      }
      const enemy = sim.units.find((u) => u.id === intent.enemyId && u.hp > 0);
      if (!enemy || enemy.skipNextTurn) continue;

      let lastDx = 0;
      let lastDy = 0;
      for (const step of intent.movePath) {
        if (!isInBounds(sim, step.x, step.y)) break;
        if (!isTilePassable(sim.grid[step.y][step.x])) break;
        if (getUnitAt(sim, step.x, step.y)) break;
        lastDx = step.x - enemy.x;
        lastDy = step.y - enemy.y;
        enemy.x = step.x;
        enemy.y = step.y;
        if (hasSpringAt(sim, enemy.x, enemy.y)) {
          triggerSpringChain(sim, enemy, lastDx, lastDy, this.rpgOptions, hasFragile);
          break;
        }
      }

      if (enemy.hp <= 0) {
        sim.units = sim.units.filter((u) => u.team === 'ALLY' || u.hp > 0);
        continue;
      }

      if (intent.kind === 'BOSS_CROSS_RAY') {
        const rays = buildBossCrossRays(sim, enemy);
        for (const branch of rays) {
          if (!branch.hitUnitId) continue;
          const victim = sim.units.find((u) => u.hp > 0 && u.id === branch.hitUnitId);
          if (victim) recordSimHit(victim, intent.damage);
        }
        sim.units = sim.units.filter((u) => u.team === 'ALLY' || u.hp > 0);
        continue;
      }

      if (intent.kind === 'BOSS_SWAP_RAY') {
        if (intent.swapTargetId) {
          const phantom = sim.units.find((u) => u.hp > 0 && u.id === intent.swapTargetId);
          if (phantom) {
            const ox = enemy.x;
            const oy = enemy.y;
            enemy.x = phantom.x;
            enemy.y = phantom.y;
            phantom.x = ox;
            phantom.y = oy;
          }
        }
        const ray = traceBossMirrorRay(
          sim,
          enemy.x,
          enemy.y,
          intent.rayDx ?? 0,
          intent.rayDy ?? 0,
          enemy.id,
        );
        if (ray.hitUnitId) {
          const victim = sim.units.find((u) => u.hp > 0 && u.id === ray.hitUnitId);
          if (victim) recordSimHit(victim, intent.damage);
        }
        sim.units = sim.units.filter((u) => u.team === 'ALLY' || u.hp > 0);
        continue;
      }

      let victim: Unit | undefined;
      if (intent.kind === 'MELEE') {
        if (manhattan(enemy.x, enemy.y, intent.targetX, intent.targetY) === 1) {
          victim = getUnitAt(sim, intent.targetX, intent.targetY);
        }
      } else {
        const ray = traceSniperRay(
          sim,
          enemy.x,
          enemy.y,
          intent.rayDx ?? 0,
          intent.rayDy ?? 0,
          enemy.id,
        );
        if (ray.hitUnitId) {
          victim = sim.units.find((u) => u.hp > 0 && u.id === ray.hitUnitId);
        }
      }

      if (victim) {
        recordSimHit(victim, intent.damage);
      }

      sim.units = sim.units.filter((u) => u.team === 'ALLY' || u.hp > 0);
    }

    return dmgMap;
  }

  public loadStage(
    config: StageConfig,
    rules?: BattleRules,
    rpgOptions?: RpgBattleOptions,
  ): void {
    this.stageConfig = cloneValue(config);
    this.rules = cloneValue(rules ?? DEFAULT_RULES);
    this.rpgOptions = rpgOptions ? cloneValue(rpgOptions) : undefined;
    this.historyStack = [];
    this.battleUndoCount = 0;
    this.state = createInitialState(this.stageConfig, this.rules, this.rpgOptions);
  }

  public getRules(): BattleRules {
    return cloneValue(this.rules);
  }

  public arePhantomTellsHidden(): boolean {
    return false;
  }

  public getBattleUndoCount(): number {
    return this.battleUndoCount;
  }

  public getState(): GameState {
    return cloneValue(this.state);
  }

  public canUndo(): boolean {
    return this.historyStack.length > 0;
  }

  public getUndoCount(): number {
    return this.historyStack.length;
  }

  public getSkillsForUnit(unitId: string): SkillType[] {
    const unit = this.state.units.find((u) => u.id === unitId);
    if (!unit || unit.team !== 'ALLY') return [];
    if (unit.role === 'OBSERVER') return ['MOVE', 'INSIGHT'];
    if (unit.role === 'PUSHER') {
      return this.rules.pusherPersona === 'CONDUCTOR' ? ['MOVE', 'PUSH', 'PULL'] : ['MOVE', 'PUSH'];
    }
    return ['MOVE'];
  }

  public getValidTargets(unitId: string, skill: SkillType): GridPos[] {
    if (this.state.status !== 'PLAYING') return [];
    const unit = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (!unit) return [];

    if (skill === 'MOVE') {
      if (this.getMovesLeft(unit.id) <= 0) return [];
      const range = this.getMoveRangeForUnit(unit.id);
      const allowCrossOne = this.hasEquipped(unit.id, 'BOOT_WADING');
      const allowAllyRift = this.hasLaw('RIFT_MOMENTUM');
      const results: GridPos[] = [];
      for (let y = 0; y < this.state.height; y++) {
        for (let x = 0; x < this.state.width; x++) {
          if (computeMovePath(this.state, unit, x, y, range, allowCrossOne, allowAllyRift)) {
            results.push({ x, y });
          }
        }
      }
      return results;
    }

    if (skill === 'INSIGHT') {
      if (unit.role !== 'OBSERVER' || this.getSkillUsesLeft(unit.id) <= 0) return [];
      const range = this.getInsightRange();
      const realCost = this.getInsightRealApCost();
      const isAstral = this.rules.observerPersona === 'ASTRAL_LIBRARIAN';
      const results: GridPos[] = [];
      const seen = new Set<string>();
      const pushUnique = (x: number, y: number) => {
        const k = posKey(x, y);
        if (seen.has(k)) return;
        seen.add(k);
        results.push({ x, y });
      };

      if (isAstral) {
        for (const p of collectAstralInsightTargets(this.state, unit, this.state.ap)) {
          pushUnique(p.x, p.y);
        }
        return results;
      }

      for (let y = 0; y < this.state.height; y++) {
        for (let x = 0; x < this.state.width; x++) {
          const dist = manhattan(unit.x, unit.y, x, y);
          if (dist < 1 || dist > range) continue;
          const tile = this.state.grid[y][x];
          const occupant = getUnitAt(this.state, x, y);
          if (
            tile === 'FAKE_RIFT' ||
            (occupant &&
              occupant.team === 'ENEMY' &&
              (occupant.isPhantom || this.state.ap >= realCost))
          ) {
            pushUnique(x, y);
          }
        }
      }
      return results;
    }

    if (skill === 'PUSH' || skill === 'PULL') {
      const apCost = this.getDisplacementApCost();
      if (
        this.state.ap < apCost ||
        unit.role !== 'PUSHER' ||
        this.getSkillUsesLeft(unit.id) <= 0
      ) {
        return [];
      }
      if (skill === 'PULL' && this.rules.pusherPersona !== 'CONDUCTOR') {
        return [];
      }
      const baseRange = this.getPushPullRange(unit.id);
      const maxGrappleRange =
        skill === 'PULL' &&
        this.rules.pusherPersona === 'CONDUCTOR' &&
        this.hasLaw('OVERLOAD_INERTIA')
          ? 3
          : baseRange;
      const results: GridPos[] = [];
      for (const [dx, dy] of ORTHO_DIRS) {
        for (let step = 1; step <= Math.max(baseRange, maxGrappleRange); step++) {
          const nx = unit.x + dx * step;
          const ny = unit.y + dy * step;
          if (!isInBounds(this.state, nx, ny)) break;
          const occupant = getUnitAt(this.state, nx, ny);
          if (step <= baseRange && occupant && occupant.team === 'ENEMY') {
            results.push({ x: nx, y: ny });
          } else if (
            skill === 'PULL' &&
            step >= 2 &&
            step <= maxGrappleRange &&
            this.canGrappleTarget(unit, nx, ny) !== null
          ) {
            results.push({ x: nx, y: ny });
          }
        }
      }
      return results;
    }

    return [];
  }

  public previewAction(
    unitId: string,
    skill: SkillType,
    targetX: number,
    targetY: number,
  ): ActionPreview | null {
    if (this.state.status !== 'PLAYING') return null;
    const actor = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (!actor) return null;

    if (skill === 'MOVE') {
      if (this.getMovesLeft(actor.id) <= 0) return null;
      const moveRange = this.getMoveRangeForUnit(actor.id);
      const allowCrossOne = this.hasEquipped(actor.id, 'BOOT_WADING');
      const allowAllyRift = this.hasLaw('RIFT_MOMENTUM');
      const movePath = computeMovePath(
        this.state,
        actor,
        targetX,
        targetY,
        moveRange,
        allowCrossOne,
        allowAllyRift,
      );
      if (!movePath) return null;

      // Dry-run to detect springs, rift momentum & whether stepping out of a sniper ray exposes an enemy
      const simState = cloneValue(this.state);
      const simActor = simState.units.find((u) => u.id === actor.id)!;
      let springBounced = false;
      let touchesRift = false;
      let lastDx = 0;
      let lastDy = 0;
      for (const step of movePath) {
        lastDx = step.x - simActor.x;
        lastDy = step.y - simActor.y;
        simActor.x = step.x;
        simActor.y = step.y;
        if (simState.grid[simActor.y][simActor.x] === 'FAKE_RIFT') {
          touchesRift = true;
        }
        if (hasSpringAt(simState, simActor.x, simActor.y)) {
          const sp = triggerSpringChain(
            simState,
            simActor,
            lastDx,
            lastDy,
            this.rpgOptions,
            this.hasLaw('FRAGILE_RESONANCE'),
          );
          springBounced = sp.bounced;
          if (simState.grid[simActor.y][simActor.x] === 'FAKE_RIFT') {
            touchesRift = true;
          }
          break;
        }
      }
      simState.units = simState.units.filter((u) => u.hp > 0);
      const aliveIds = new Set(simState.units.map((u) => u.id));
      simState.intents = simState.intents.filter((it) => aliveIds.has(it.enemyId));
      refreshSniperRays(simState);
      const friendlyFire = detectFriendlyFire(simState);

      const movesLeft = this.getMovesLeft(actor.id);
      const moveNote = movesLeft > 1 ? `（余 ${movesLeft - 1} 次）` : '';
      let label = `移动至 (${targetX}, ${targetY}) · 免费 (0 AP)${moveNote}`;
      if (
        touchesRift &&
        allowAllyRift &&
        !this.state.riftMomentumConsumedThisTurn &&
        !this.state.riftMomentumPrimed
      ) {
        label += ' · 触发裂隙借势（下次位移 -1 AP）';
      }
      if (springBounced) {
        label += ' · 触发弹簧弹飞';
      }
      if (friendlyFire) {
        label += ` · 预计触发敌方误伤（命中${friendlyFire.victimName}）`;
      }

      return {
        skill: 'MOVE',
        actorId: actor.id,
        targetX,
        targetY,
        apCost: 0,
        apRefund: 0,
        movePath,
        friendlyFire,
        previewTone: 'free',
        label,
      };
    }

    if (skill === 'INSIGHT') {
      const usesLeft = this.getSkillUsesLeft(actor.id);
      if (actor.role !== 'OBSERVER' || usesLeft <= 0 || !isInBounds(this.state, targetX, targetY)) {
        return null;
      }
      const tile = this.state.grid[targetY][targetX];
      const occupant = getUnitAt(this.state, targetX, targetY);

      const range = this.getInsightRange();
      const realCost = this.getInsightRealApCost();
      const isAstral = this.rules.observerPersona === 'ASTRAL_LIBRARIAN';
      if (isAstral) {
        if (!isAstralInsightTarget(this.state, actor, targetX, targetY)) {
          return null;
        }
      } else {
        const dist = manhattan(actor.x, actor.y, targetX, targetY);
        if (dist < 1 || dist > range) {
          return null;
        }
      }

      const hitRefundCap = isAstral && this.state.insightApRefundedThisTurn >= 1;
      const canGain = !hitRefundCap && this.state.ap < this.state.maxAp + MAX_BONUS_AP;
      const echoDissolveSuffix = actor.isEcho ? '（施放后残响消散）' : '';

      const buildAstralPullPreview = (isPhantomShatter: boolean): {
        pullFrom?: GridPos;
        pullTo?: GridPos;
        note: string;
        friendlyFire?: FriendlyFirePreview;
      } => {
        if (!isAstral) return { note: '' };
        const dx = Math.sign(targetX - actor.x);
        const dy = Math.sign(targetY - actor.y);
        const bx = targetX + dx;
        const by = targetY + dy;
        if (!isInBounds(this.state, bx, by)) return { note: '' };
        const behind = getUnitAt(this.state, bx, by);
        if (!behind || behind.team !== 'ENEMY' || behind.isPhantom || behind.anchored) {
          return { note: '' };
        }
        const simState = cloneValue(this.state);
        if (isPhantomShatter && occupant) {
          const removedIds = new Set<string>([occupant.id]);
          if (this.hasLaw('AFTERGLOW_SPREAD')) {
            for (const u of simState.units) {
              if (
                u.id !== occupant.id &&
                u.team === 'ENEMY' &&
                u.isPhantom &&
                u.hp > 0 &&
                manhattan(u.x, u.y, targetX, targetY) === 1
              ) {
                removedIds.add(u.id);
              }
            }
          }
          simState.units = simState.units.filter((u) => !removedIds.has(u.id));
          simState.intents = simState.intents.filter((it) => !removedIds.has(it.enemyId));
        } else {
          simState.grid[targetY][targetX] = 'LUCID_BRIDGE';
        }
        if (actor.isEcho) {
          simState.units = simState.units.filter((u) => u.id !== actor.id);
        }
        const simBehind = simState.units.find((u) => u.id === behind.id);
        if (!simBehind || simBehind.hp <= 0) return { note: '' };
        let destX = targetX;
        let destY = targetY;
        if (this.hasLaw('OVERLOAD_INERTIA')) {
          const nextX = targetX - dx;
          const nextY = targetY - dy;
          if (
            (actor.isEcho || !(nextX === actor.x && nextY === actor.y)) &&
            isInBounds(simState, nextX, nextY) &&
            isTilePassable(simState.grid[nextY][nextX]) &&
            !getUnitAt(simState, nextX, nextY)
          ) {
            destX = nextX;
            destY = nextY;
          }
        }
        const pullDist = manhattan(bx, by, destX, destY);
        simBehind.x = destX;
        simBehind.y = destY;
        shiftEnemyIntent(simState, simBehind.id, destX, destY);
        const aliveIds = new Set(simState.units.map((u) => u.id));
        simState.intents = simState.intents.filter((it) => aliveIds.has(it.enemyId));
        refreshSniperRays(simState);
        const ff = detectFriendlyFire(simState);
        const ffText = ff ? ` · 预计触发敌方误伤（命中${ff.victimName}）` : '';
        return {
          pullFrom: { x: bx, y: by },
          pullTo: { x: destX, y: destY },
          note: ` · 顺势拉近 ${behind.name} ${pullDist} 格${ffText}`,
          friendlyFire: ff,
        };
      };

      const freePrefix = hitRefundCap
        ? '免费 · 不消耗次数（本回合回 AP 已达上限）'
        : canGain
          ? '免费 · +1 AP · 不消耗次数（可连用）'
          : '免费 · 不消耗次数（可连用，AP 已达上限）';

      const isLastIllusionForBossShield = (removeRift: boolean, removePhantomCount: number): boolean => {
        const boss = this.state.units.find((u) => u.hp > 0 && u.role === 'BOSS_MIRROR');
        if (!boss || !isBossMirrorShieldActive(this.state, boss)) return false;
        const riftsLeft = countFakeRifts(this.state) - (removeRift ? 1 : 0);
        const phantomsLeft = countPhantoms(this.state) - removePhantomCount;
        return riftsLeft + phantomsLeft <= 0;
      };

      if (tile === 'FAKE_RIFT') {
        const pull = buildAstralPullPreview(false);
        const shieldBreakNote = isLastIllusionForBossShield(true, 0) ? ' · 镜盾碎裂！' : '';
        return {
          skill: 'INSIGHT',
          actorId: actor.id,
          targetX,
          targetY,
          apCost: 0,
          apRefund: canGain ? 1 : 0,
          previewTone: 'free',
          astralPullFrom: pull.pullFrom,
          astralPullTo: pull.pullTo,
          friendlyFire: pull.friendlyFire,
          label: `${freePrefix}· 化为清醒桥${shieldBreakNote}${pull.note}${echoDissolveSuffix}`,
        };
      }
      if (occupant && occupant.team === 'ENEMY') {
        if (!occupant.isPhantom && this.state.ap < realCost) {
          return null;
        }
        const illusionReminder = this.hasUnresolvedIllusion() ? ' · 建议先拆穿幻觉' : '';
        const useSuffix = actor.isEcho
          ? echoDissolveSuffix
          : usesLeft <= 1
            ? '（将用尽本回合技能）'
            : `（消耗 1 次技能，余 ${usesLeft - 1} 次）`;
        if (occupant.anchored) {
          return {
            skill: 'INSIGHT',
            actorId: actor.id,
            targetX,
            targetY,
            apCost: realCost,
            apRefund: 0,
            previewTone: 'warn',
            label: `消耗 ${realCost} AP · 破除稳固并施加失焦${useSuffix}${illusionReminder}`,
          };
        }
        if (occupant.isPhantom) {
          let cascadeCount = 0;
          if (this.hasLaw('AFTERGLOW_SPREAD')) {
            for (const u of this.state.units) {
              if (
                u.id !== occupant.id &&
                u.team === 'ENEMY' &&
                u.isPhantom &&
                u.hp > 0 &&
                manhattan(u.x, u.y, targetX, targetY) === 1
              ) {
                cascadeCount++;
              }
            }
          }
          const cascadeNote =
            cascadeCount > 0 ? ` · 余光连锁拆穿 ${cascadeCount} 个幻像` : '';
          const refreshNote =
            this.hasLaw('AFTERGLOW_SPREAD') && !actor.isEcho ? ' · 刷新免费移动' : '';
          const shieldBreakNote = isLastIllusionForBossShield(false, 1 + cascadeCount)
            ? ' · 镜盾碎裂！'
            : '';
          const pull = buildAstralPullPreview(true);
          return {
            skill: 'INSIGHT',
            actorId: actor.id,
            targetX,
            targetY,
            apCost: 0,
            apRefund: canGain ? (isAstral ? 1 : Math.min(this.state.maxAp + MAX_BONUS_AP - this.state.ap, 1 + cascadeCount)) : 0,
            previewTone: 'free',
            astralPullFrom: pull.pullFrom,
            astralPullTo: pull.pullTo,
            friendlyFire: pull.friendlyFire,
            label: `${freePrefix}${shieldBreakNote}${cascadeNote}${refreshNote}${pull.note}${echoDissolveSuffix}`,
          };
        }
        return {
          skill: 'INSIGHT',
          actorId: actor.id,
          targetX,
          targetY,
          apCost: realCost,
          apRefund: 0,
          previewTone: 'warn',
          label: `消耗 ${realCost} AP · 施加失焦易伤${useSuffix}${illusionReminder}`,
        };
      }
      return null;
    }

    if (skill === 'PUSH' || skill === 'PULL') {
      const usesLeft = this.getSkillUsesLeft(actor.id);
      const apCost = this.getDisplacementApCost();
      if (this.state.ap < apCost || actor.role !== 'PUSHER' || usesLeft <= 0) return null;
      if (skill === 'PULL' && this.rules.pusherPersona !== 'CONDUCTOR') return null;

      const isPull = skill === 'PULL';
      const baseRange = this.getPushPullRange(actor.id);
      const isStraight = actor.x === targetX || actor.y === targetY;
      const dist = manhattan(actor.x, actor.y, targetX, targetY);
      const maxGrappleRange =
        isPull && this.rules.pusherPersona === 'CONDUCTOR' && this.hasLaw('OVERLOAD_INERTIA')
          ? 3
          : baseRange;
      if (!isStraight || dist < 1 || dist > Math.max(baseRange, maxGrappleRange)) return null;

      const lineDx = Math.sign(targetX - actor.x);
      const lineDy = Math.sign(targetY - actor.y);
      const echoDissolveSuffix = actor.isEcho ? '（施放后残响消散）' : '';
      const momentumPrefix = apCost === 0 ? '裂隙借势 · 消耗 0 AP' : '消耗 1 AP';

      if (isPull) {
        const grapple = this.canGrappleTarget(actor, targetX, targetY);
        if (grapple) {
          const simState = cloneValue(this.state);
          if (actor.isEcho) {
            simState.units = simState.units.filter((u) => u.id !== actor.id);
          } else {
            const simActor = simState.units.find((u) => u.id === actor.id)!;
            simActor.x = grapple.landX;
            simActor.y = grapple.landY;
          }
          refreshSniperRays(simState);
          const ff = detectFriendlyFire(simState);
          const ffText = ff ? ` · 预计触发敌方误伤（命中${ff.victimName}）` : '';
          return {
            skill: 'PULL',
            actorId: actor.id,
            targetX,
            targetY,
            apCost,
            apRefund: 0,
            previewTone: apCost === 0 ? 'free' : 'neutral',
            friendlyFire: ff,
            label: `${momentumPrefix} · 借力跃迁至目标身前${ffText}${echoDissolveSuffix}`,
            pushResult: {
              dx: lineDx,
              dy: lineDy,
              knockbackX: grapple.landX,
              knockbackY: grapple.landY,
              knockbackSteps: manhattan(actor.x, actor.y, grapple.landX, grapple.landY),
              immuneToKnockback: false,
              blockedNoDamage: false,
              collided: false,
              breaksAnchor: false,
              grappleLeap: true,
              actorMoveToX: grapple.landX,
              actorMoveToY: grapple.landY,
              unfocusedBonus: 0,
              secondaryUnfocusedBonus: 0,
              totalDamage: 0,
              secondaryDamage: 0,
              willKillTarget: false,
              triggersFriendlyFire: Boolean(ff),
              friendlyFire: ff,
            },
          };
        }
      }

      if (dist > baseRange) return null;
      const target = getUnitAt(this.state, targetX, targetY);
      if (!target || target.team !== 'ENEMY') return null;

      const dx = isPull ? -lineDx : lineDx;
      const dy = isPull ? -lineDy : lineDy;
      const maxSteps = this.hasLaw('OVERLOAD_INERTIA') ? 2 : 1;
      const hasKnuckle = this.hasEquipped(actor.id, 'KEEP_KNUCKLE');
      const hasFragile = this.hasLaw('FRAGILE_RESONANCE');
      const allowAllyRift = this.hasLaw('RIFT_MOMENTUM');

      const immuneToKnockback = Boolean(target.anchored);
      let curX = targetX;
      let curY = targetY;
      let blockedNoDamage = false;
      let blockedBySelf = false;
      let blockedKind: 'OBSTACLE' | 'EDGE' | 'RIFT' | undefined;
      let collided = false;
      let collisionKind: 'UNIT' | undefined;
      let collidedUnitId: string | undefined;
      let collidedUnitName: string | undefined;
      let breaksAnchor = false;
      let breaksMirrorShield = false;
      let springTriggered = false;
      let secondaryUnfocusedBonus = 0;
      let secondaryDamage = 0;
      const consumedSpringKeys = new Set<string>();

      if (!immuneToKnockback) {
        let stepsRemaining = maxSteps;
        let safety = 0;
        for (let step = 0; step < stepsRemaining && safety++ < 8; step++) {
          const nx = curX + dx;
          const ny = curY + dy;
          if (!isInBounds(this.state, nx, ny)) {
            blockedNoDamage = true;
            blockedKind = 'EDGE';
            break;
          }
          const behindTile = this.state.grid[ny][nx];
          const behindUnit = getUnitAt(this.state, nx, ny);
          if (behindUnit) {
            if (isPull && behindUnit.id === actor.id) {
              blockedNoDamage = true;
              blockedBySelf = true;
              blockedKind = 'OBSTACLE';
              break;
            }
            collided = true;
            collisionKind = 'UNIT';
            collidedUnitId = behindUnit.id;
            collidedUnitName = behindUnit.name;
            breaksAnchor = Boolean(behindUnit.anchored);
            if (
              (target.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(this.state, target)) ||
              (behindUnit.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(this.state, behindUnit))
            ) {
              breaksMirrorShield = true;
            }
            const knuckleBonus = hasKnuckle ? 1 : 0;
            secondaryUnfocusedBonus = behindUnit.unfocused ? 1 : 0;
            secondaryDamage = 1 + knuckleBonus + secondaryUnfocusedBonus;
            break;
          } else if (behindTile === 'OBSTACLE') {
            blockedNoDamage = true;
            blockedKind = 'OBSTACLE';
            break;
          } else if (behindTile === 'FAKE_RIFT') {
            blockedNoDamage = true;
            blockedKind = 'RIFT';
            break;
          } else {
            curX = nx;
            curY = ny;
            const sk = posKey(curX, curY);
            if (hasSpringAt(this.state, curX, curY) && !consumedSpringKeys.has(sk)) {
              consumedSpringKeys.add(sk);
              springTriggered = true;
              stepsRemaining += 1;
            }
          }
        }
      }

      const shieldReduced =
        !collided &&
        target.role === 'BOSS_MIRROR' &&
        isBossMirrorShieldActive(this.state, target);
      const directBase = shieldReduced ? 0 : 1;

      const knuckleBonus = collided && hasKnuckle ? 1 : 0;
      const knockbackSteps = Math.abs(curX - targetX) + Math.abs(curY - targetY);
      const baseTotal = collided ? directBase + 1 + knuckleBonus : directBase;
      const unfocusedBonus = baseTotal > 0 && target.unfocused ? 1 : 0;
      const totalDamage = baseTotal + unfocusedBonus;
      const willKillTarget = target.hp - totalDamage <= 0;

      // Exact dry-run simulation for friendly-fire prediction
      const simState = cloneValue(this.state);
      const simTarget = simState.units.find((u) => u.id === target.id)!;
      if (collided && simTarget.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(simState, simTarget)) {
        simTarget.mirrorShieldBrokenThisTurn = true;
      }
      applyDamage(simTarget, baseTotal);
      checkBossPhaseTransition(simTarget);
      for (const sk of consumedSpringKeys) {
        const [sxStr, syStr] = sk.split(',');
        consumeSpringAt(simState, Number(sxStr), Number(syStr));
      }
      if (knockbackSteps > 0) {
        simTarget.x = curX;
        simTarget.y = curY;
        shiftEnemyIntent(simState, simTarget.id, curX, curY);
      }
      if (collided && collidedUnitId) {
        const simOther = simState.units.find((u) => u.id === collidedUnitId);
        if (simOther) {
          if (simOther.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(simState, simOther)) {
            simOther.mirrorShieldBrokenThisTurn = true;
          }
          applyDamageWithRpg(simState, simOther, 1 + knuckleBonus, this.rpgOptions);
          if (simOther.anchored) simOther.anchored = false;
          if (hasFragile) {
            simOther.anchorSuppressedTurns = 1;
            if (simOther.hp > 0) simOther.unfocused = true;
          }
          checkBossPhaseTransition(simOther);
        }
      }
      if (actor.isEcho) {
        simState.units = simState.units.filter((u) => u.id !== actor.id);
      }
      const aliveIds = new Set<string>();
      simState.units = simState.units.filter((u) => {
        if (u.hp > 0) {
          aliveIds.add(u.id);
          return true;
        }
        return false;
      });
      simState.intents = simState.intents.filter((it) => aliveIds.has(it.enemyId));

      let recoilX: number | undefined;
      let recoilY: number | undefined;
      let recoilBlocked: boolean | undefined;
      if (!actor.isEcho && !isPull && this.rules.pusherPersona === 'CONDUCTOR') {
        const rx = actor.x - lineDx;
        const ry = actor.y - lineDy;
        const canRecoil =
          isInBounds(simState, rx, ry) &&
          (isTilePassable(simState.grid[ry][rx]) || (allowAllyRift && simState.grid[ry][rx] === 'FAKE_RIFT')) &&
          !simState.units.some((u) => u.hp > 0 && u.id !== actor.id && u.x === rx && u.y === ry);
        if (canRecoil) {
          recoilX = rx;
          recoilY = ry;
          recoilBlocked = false;
          const simActor = simState.units.find((u) => u.id === actor.id);
          if (simActor) {
            simActor.x = rx;
            simActor.y = ry;
          }
        } else {
          recoilX = actor.x;
          recoilY = actor.y;
          recoilBlocked = true;
        }
      }

      refreshSniperRays(simState);
      const friendlyFire = detectFriendlyFire(simState);
      const triggersFriendlyFire = Boolean(friendlyFire);

      const verb = isPull ? '牵引' : '推撞';
      const moveVerb = isPull ? '拉近' : '击退';
      const bonusTag = unfocusedBonus > 0 ? ' +1 失焦易伤' : '';
      const knuckleTag = knuckleBonus > 0 ? '（铜指虎 +1）' : '';
      const springTag = springTriggered ? ' · 弹簧弹飞' : '';
      const shieldTag = shieldReduced ? '（双翼镜盾 -1）' : '';
      const shieldBreakTag = breaksMirrorShield ? '，无视镜盾并震碎镜盾' : '';
      const costPrefix = apCost === 0 ? '[裂隙借势 0 AP] ' : '';
      let label: string;
      if (immuneToKnockback) {
        label = `${costPrefix}${verb} · 目标稳固，无法位移 · 造成 ${totalDamage} 伤${bonusTag}${shieldTag}${willKillTarget ? '（击杀）' : ''}`;
      } else if (collided && collidedUnitName) {
        const secBonus = secondaryUnfocusedBonus > 0 ? '（含 +1 易伤）' : '';
        const anchorTag = breaksAnchor ? '，震碎稳固' : '';
        const fragileTag = hasFragile ? '，脆弱共鸣（失稳+失焦）' : '';
        label = `${costPrefix}${verb}互撞 · ${totalDamage} 伤${bonusTag}${knuckleTag}${willKillTarget ? '（击杀）' : ''}，${collidedUnitName}受 ${secondaryDamage} 伤${secBonus}${shieldBreakTag}${anchorTag}${fragileTag}${springTag}`;
      } else if (blockedNoDamage) {
        const blockText = blockedBySelf
          ? '列车员前'
          : blockedKind === 'EDGE'
            ? '站台边缘'
            : blockedKind === 'RIFT'
              ? '裂隙'
              : '掩体';
        const stepNote = knockbackSteps > 0 ? `${moveVerb} ${knockbackSteps} 格后` : '';
        label = `${costPrefix}${verb} · ${totalDamage} 伤${bonusTag}${shieldTag}（${stepNote}${blockText}阻挡，无额外撞伤）${springTag}${willKillTarget ? '（击杀）' : ''}`;
      } else {
        label = `${costPrefix}${verb} · 造成 ${totalDamage} 点伤害并${moveVerb} ${knockbackSteps} 格${bonusTag}${shieldTag}${springTag}${willKillTarget ? '（击杀）' : ''}`;
      }

      if (recoilBlocked === false && recoilX !== undefined && recoilY !== undefined) {
        label += ` · 自身后坐滑退至 (${recoilX}, ${recoilY})`;
      } else if (recoilBlocked === true) {
        label += ' · 后坐受阻（原地停留）';
      }

      if (friendlyFire) {
        label += ` · 预计触发敌方误伤（命中${friendlyFire.victimName}）`;
      }
      label += echoDissolveSuffix;

      return {
        skill,
        actorId: actor.id,
        targetX,
        targetY,
        apCost,
        apRefund: 0,
        previewTone: apCost === 0 ? 'free' : undefined,
        label,
        friendlyFire,
        pushResult: {
          dx,
          dy,
          knockbackX: curX,
          knockbackY: curY,
          knockbackSteps,
          immuneToKnockback,
          blockedNoDamage,
          blockedKind,
          collided,
          collisionKind,
          collidedUnitId,
          breaksAnchor,
          shieldReduced,
          breaksMirrorShield,
          fragileResonance: collided && hasFragile ? true : undefined,
          springTriggered,
          recoilX,
          recoilY,
          recoilBlocked,
          unfocusedBonus,
          secondaryUnfocusedBonus,
          totalDamage,
          secondaryDamage,
          willKillTarget,
          triggersFriendlyFire,
          friendlyFire,
        },
      };
    }

    return null;
  }

  public executeMove(unitId: string, targetX: number, targetY: number): ActionFeedbackEvent {
    const preview = this.previewAction(unitId, 'MOVE', targetX, targetY);
    if (!preview || !preview.movePath) {
      return { kind: 'INVALID', message: '无法移动到该格' };
    }
    this.historyStack.push(cloneValue(this.state));
    const unit = this.state.units.find((u) => u.id === unitId)!;
    let springBounced = false;
    let springCollided = false;
    let touchedRift = false;
    let lastDx = 0;
    let lastDy = 0;
    for (const step of preview.movePath) {
      lastDx = step.x - unit.x;
      lastDy = step.y - unit.y;
      unit.x = step.x;
      unit.y = step.y;
      if (this.state.grid[unit.y][unit.x] === 'FAKE_RIFT') {
        touchedRift = true;
      }
      if (hasSpringAt(this.state, unit.x, unit.y)) {
        const sp = triggerSpringChain(
          this.state,
          unit,
          lastDx,
          lastDy,
          this.rpgOptions,
          this.hasLaw('FRAGILE_RESONANCE'),
        );
        springBounced = sp.bounced;
        springCollided = sp.collided;
        if (this.state.grid[unit.y][unit.x] === 'FAKE_RIFT') {
          touchedRift = true;
        }
        break;
      }
    }
    let momentumNote = '';
    if (
      touchedRift &&
      this.hasLaw('RIFT_MOMENTUM') &&
      !this.state.riftMomentumConsumedThisTurn &&
      !this.state.riftMomentumPrimed
    ) {
      this.state.riftMomentumPrimed = true;
      momentumNote = '裂隙借势：下次位移技能 -1 AP';
    }
    const nextMoves = Math.max(0, this.getMovesLeft(unit.id) - 1);
    unit.movesLeft = nextMoves;
    unit.hasMoved = nextMoves <= 0;
    const aliveIds = new Set<string>();
    this.state.units = this.state.units.filter((u) => {
      if (u.hp > 0) {
        aliveIds.add(u.id);
        return true;
      }
      return false;
    });
    this.state.intents = this.state.intents.filter((it) => aliveIds.has(it.enemyId));
    refreshSniperRays(this.state);
    evaluateStatus(this.state);
    const notes: string[] = [];
    if (momentumNote) notes.push(momentumNote);
    if (this.hasEquipped(unit.id, 'BOOT_LIGHT') && this.state.turn === 1 && nextMoves > 0) {
      notes.push('轻便皮靴：可再移动 1 次');
    }
    if (springBounced) notes.push(springCollided ? '触发弹簧弹飞并发生碰撞' : '触发弹簧弹飞');
    return {
      kind: 'MOVE',
      x: unit.x,
      y: unit.y,
      triggerJuice: springBounced,
      message: notes.length > 0 ? notes.join(' · ') : undefined,
    };
  }

  public executeInsight(unitId: string, targetX: number, targetY: number): ActionFeedbackEvent {
    const preview = this.previewAction(unitId, 'INSIGHT', targetX, targetY);
    const isAstral = this.rules.observerPersona === 'ASTRAL_LIBRARIAN';
    if (!preview) {
      const actor = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
      const occupant = isInBounds(this.state, targetX, targetY)
        ? getUnitAt(this.state, targetX, targetY)
        : undefined;
      const realCost = this.getInsightRealApCost();
      const insightRange = this.getInsightRange();
      const inRange =
        actor &&
        (isAstral
          ? isAstralInsightTarget(this.state, actor, targetX, targetY)
          : manhattan(actor.x, actor.y, targetX, targetY) >= 1 &&
            manhattan(actor.x, actor.y, targetX, targetY) <= insightRange);
      if (
        actor &&
        actor.role === 'OBSERVER' &&
        this.getSkillUsesLeft(actor.id) > 0 &&
        inRange &&
        this.state.ap < realCost &&
        occupant &&
        occupant.team === 'ENEMY' &&
        !occupant.isPhantom
      ) {
        return { kind: 'INVALID', message: `AP 不足，识破真实异常体需要 ${realCost} AP` };
      }
      return { kind: 'INVALID', message: '无效的识破目标' };
    }
    this.historyStack.push(cloneValue(this.state));
    const actor = this.state.units.find((u) => u.id === unitId)!;
    const isEchoActor = Boolean(actor.isEcho);
    const echoOrigin = isEchoActor ? { x: actor.x, y: actor.y } : undefined;
    const tile = this.state.grid[targetY][targetX];
    const target = getUnitAt(this.state, targetX, targetY);
    const apCap = this.state.maxAp + MAX_BONUS_AP;

    const dissolveEchoIfNeeded = (): { echoDissolved?: boolean; echoDissolvedPos?: GridPos; note: string } => {
      if (!isEchoActor) return { note: '' };
      this.state.units = this.state.units.filter((u) => u.id !== actor.id);
      refreshSniperRays(this.state);
      evaluateStatus(this.state);
      return {
        echoDissolved: true,
        echoDissolvedPos: echoOrigin,
        note: ' · 残响已消散',
      };
    };

    const tryAstralPullBehind = (
      tx: number,
      ty: number,
    ): { pulledUnitTo?: GridPos; note: string } => {
      if (!isAstral) return { note: '' };
      const dx = Math.sign(tx - actor.x);
      const dy = Math.sign(ty - actor.y);
      const bx = tx + dx;
      const by = ty + dy;
      if (!isInBounds(this.state, bx, by)) return { note: '' };
      const behind = this.state.units.find(
        (u) =>
          u.team === 'ENEMY' &&
          !u.isPhantom &&
          !u.anchored &&
          u.hp > 0 &&
          u.x === bx &&
          u.y === by,
      );
      if (!behind) return { note: '' };
      const maxPull = this.hasLaw('OVERLOAD_INERTIA') ? 2 : 1;
      let destX = tx;
      let destY = ty;
      if (maxPull >= 2) {
        const nextX = tx - dx;
        const nextY = ty - dy;
        if (
          !(nextX === actor.x && nextY === actor.y) &&
          isInBounds(this.state, nextX, nextY) &&
          isTilePassable(this.state.grid[nextY][nextX]) &&
          !getUnitAt(this.state, nextX, nextY)
        ) {
          destX = nextX;
          destY = nextY;
        }
      }
      const distPulled = manhattan(bx, by, destX, destY);
      behind.x = destX;
      behind.y = destY;
      shiftEnemyIntent(this.state, behind.id, destX, destY);
      return {
        pulledUnitTo: { x: destX, y: destY },
        note: ` · 顺势拉近 ${behind.name} ${distPulled} 格`,
      };
    };

    const grantIllusionApRefund = (): { apGained: number; suffix: string } => {
      const hitCap = isAstral && this.state.insightApRefundedThisTurn >= 1;
      if (hitCap) {
        return { apGained: 0, suffix: '（本回合回 AP 已达上限）' };
      }
      const prevAp = this.state.ap;
      this.state.ap = Math.min(apCap, this.state.ap + 1);
      const apGained = this.state.ap - prevAp;
      if (apGained > 0 && isAstral) {
        this.state.insightApRefundedThisTurn += apGained;
      }
      return {
        apGained,
        suffix: apGained > 0 ? ' · 回复 +1 AP' : '（AP 已达临时上限）',
      };
    };

    if (tile === 'FAKE_RIFT') {
      const boss = this.state.units.find((u) => u.hp > 0 && u.role === 'BOSS_MIRROR');
      const wasShieldActive = boss ? isBossMirrorShieldActive(this.state, boss) : false;
      this.state.grid[targetY][targetX] = 'LUCID_BRIDGE';
      const shieldBroken = Boolean(
        wasShieldActive && boss && !isBossMirrorShieldActive(this.state, boss),
      );
      const pull = tryAstralPullBehind(targetX, targetY);
      const refund = grantIllusionApRefund();
      const echoRes = dissolveEchoIfNeeded();
      if (!isEchoActor) {
        refreshSniperRays(this.state);
        evaluateStatus(this.state);
      }
      return {
        kind: 'INSIGHT_RIFT',
        x: targetX,
        y: targetY,
        apGained: refund.apGained,
        shieldBroken: shieldBroken || undefined,
        shieldBrokenPos: shieldBroken && boss ? { x: boss.x, y: boss.y } : undefined,
        pulledUnitTo: pull.pulledUnitTo,
        echoDissolved: echoRes.echoDissolved,
        echoDissolvedPos: echoRes.echoDissolvedPos,
        message: `识破拟态裂隙！化为清醒桥${refund.suffix}${shieldBroken ? ' · 镜盾碎裂！' : ''}${pull.note}${echoRes.note}`,
        triggerJuice: true,
      };
    }

    if (target && target.team === 'ENEMY' && target.isPhantom) {
      const boss = this.state.units.find((u) => u.hp > 0 && u.role === 'BOSS_MIRROR');
      const wasShieldActive = boss ? isBossMirrorShieldActive(this.state, boss) : false;

      const removedIds = new Set<string>([target.id]);
      const cascadedPhantoms: GridPos[] = [];
      if (this.hasLaw('AFTERGLOW_SPREAD')) {
        for (const u of this.state.units) {
          if (
            u.id !== target.id &&
            u.team === 'ENEMY' &&
            u.isPhantom &&
            u.hp > 0 &&
            manhattan(u.x, u.y, targetX, targetY) === 1
          ) {
            removedIds.add(u.id);
            cascadedPhantoms.push({ x: u.x, y: u.y });
          }
        }
      }

      this.state.units = this.state.units.filter((u) => !removedIds.has(u.id));
      this.state.intents = this.state.intents.filter((it) => !removedIds.has(it.enemyId));

      const shieldBroken = Boolean(
        wasShieldActive && boss && !isBossMirrorShieldActive(this.state, boss),
      );

      let totalApGained = 0;
      let lastSuffix = '';
      for (let i = 0; i < 1 + cascadedPhantoms.length; i++) {
        const refund = grantIllusionApRefund();
        totalApGained += refund.apGained;
        lastSuffix = refund.suffix;
      }
      const apNote =
        totalApGained > 0 ? ` · 回复 +${totalApGained} AP` : lastSuffix;

      let moveRefreshed = false;
      if (this.hasLaw('AFTERGLOW_SPREAD') && !isEchoActor) {
        actor.movesLeft = Math.max(actor.movesLeft ?? 0, 1);
        actor.hasMoved = false;
        moveRefreshed = true;
      }

      const pull = tryAstralPullBehind(targetX, targetY);
      const echoRes = dissolveEchoIfNeeded();
      if (!isEchoActor) {
        refreshSniperRays(this.state);
        evaluateStatus(this.state);
      }

      const cascadeNote =
        cascadedPhantoms.length > 0 ? ` · 余光连锁拆穿 ${cascadedPhantoms.length} 个幻像` : '';
      const moveNote = moveRefreshed ? ' · 刷新免费移动' : '';
      return {
        kind: 'INSIGHT_PHANTOM',
        x: targetX,
        y: targetY,
        apGained: totalApGained,
        shieldBroken: shieldBroken || undefined,
        shieldBrokenPos: shieldBroken && boss ? { x: boss.x, y: boss.y } : undefined,
        splashHits: cascadedPhantoms.length > 0 ? cascadedPhantoms : undefined,
        cascadedPhantoms: cascadedPhantoms.length > 0 ? cascadedPhantoms : undefined,
        moveRefreshed: moveRefreshed || undefined,
        pulledUnitTo: pull.pulledUnitTo,
        echoDissolved: echoRes.echoDissolved,
        echoDissolvedPos: echoRes.echoDissolvedPos,
        message: `识破幻像空风衣！幻像消散${apNote}${cascadeNote}${moveNote}${shieldBroken ? ' · 镜盾碎裂！' : ''}${pull.note}${echoRes.note}`,
        triggerJuice: true,
      };
    }

    // Real enemy: spends 1 AP, decrements skillUsesLeft
    const realCost = this.getInsightRealApCost();
    this.state.ap = Math.max(0, this.state.ap - realCost);
    const nextUses = Math.max(0, this.getSkillUsesLeft(actor.id) - 1);
    actor.skillUsesLeft = nextUses;
    actor.hasActed = nextUses <= 0;
    const brokeAnchor = Boolean(target?.anchored);
    if (target) {
      target.anchored = false;
      if (target.hp > 0) {
        target.unfocused = true;
      } else {
        this.state.units = this.state.units.filter((u) => u.id !== target.id);
        this.state.intents = this.state.intents.filter((it) => it.enemyId !== target.id);
        refreshSniperRays(this.state);
        evaluateStatus(this.state);
      }
    }
    const echoRes = dissolveEchoIfNeeded();
    return {
      kind: 'INSIGHT_REAL',
      x: targetX,
      y: targetY,
      brokeAnchor,
      appliedUnfocused: Boolean(target && target.hp > 0),
      apGained: 0,
      echoDissolved: echoRes.echoDissolved,
      echoDissolvedPos: echoRes.echoDissolvedPos,
      message: `${
        brokeAnchor
          ? '识破实体！解除稳固并施加失焦易伤（下次受伤 +1）'
          : '识破实体！施加失焦易伤（下次受伤 +1）'
      }${echoRes.note}`,
      triggerJuice: true,
    };
  }

  public executePush(unitId: string, targetX: number, targetY: number): ActionFeedbackEvent {
    return this.executeDisplacement(unitId, 'PUSH', targetX, targetY);
  }

  public executePull(unitId: string, targetX: number, targetY: number): ActionFeedbackEvent {
    return this.executeDisplacement(unitId, 'PULL', targetX, targetY);
  }

  private executeDisplacement(
    unitId: string,
    skill: 'PUSH' | 'PULL',
    targetX: number,
    targetY: number,
  ): ActionFeedbackEvent {
    const verb = skill === 'PULL' ? '牵引' : '推撞';
    const moveVerb = skill === 'PULL' ? '拉近' : '击退';
    const preview = this.previewAction(unitId, skill, targetX, targetY);
    if (!preview || !preview.pushResult) {
      return { kind: 'INVALID', message: `无法${verb}该格` };
    }
    this.historyStack.push(cloneValue(this.state));
    const actor = this.state.units.find((u) => u.id === unitId)!;
    const isEchoActor = Boolean(actor.isEcho);
    const echoOrigin = isEchoActor ? { x: actor.x, y: actor.y } : undefined;
    const pr = preview.pushResult;

    const apCost = this.getDisplacementApCost();
    this.state.ap = Math.max(0, this.state.ap - apCost);
    if (apCost === 0 && this.hasLaw('RIFT_MOMENTUM')) {
      this.state.riftMomentumPrimed = false;
      this.state.riftMomentumConsumedThisTurn = true;
    }
    const nextUses = Math.max(0, this.getSkillUsesLeft(actor.id) - 1);
    actor.skillUsesLeft = nextUses;
    actor.hasActed = nextUses <= 0;

    const dissolveEchoIfNeeded = (): { echoDissolved?: boolean; echoDissolvedPos?: GridPos; note: string } => {
      if (!isEchoActor) return { note: '' };
      this.state.units = this.state.units.filter((u) => u.id !== actor.id);
      return {
        echoDissolved: true,
        echoDissolvedPos: echoOrigin,
        note: ' · 残响已消散',
      };
    };

    // Conductor grapple leap onto obstacle or anchored enemy
    if (
      pr.grappleLeap &&
      pr.actorMoveToX !== undefined &&
      pr.actorMoveToY !== undefined
    ) {
      actor.x = pr.actorMoveToX;
      actor.y = pr.actorMoveToY;
      if (
        apCost > 0 &&
        this.hasLaw('RIFT_MOMENTUM') &&
        !this.state.riftMomentumConsumedThisTurn &&
        this.state.grid[actor.y][actor.x] === 'FAKE_RIFT'
      ) {
        this.state.riftMomentumPrimed = true;
      }
      const echoRes = dissolveEchoIfNeeded();
      refreshSniperRays(this.state);
      evaluateStatus(this.state);
      return {
        kind: 'GRAPPLE_LEAP',
        x: actor.x,
        y: actor.y,
        apGained: 0,
        echoDissolved: echoRes.echoDissolved,
        echoDissolvedPos: echoRes.echoDissolvedPos,
        message: `钩索借力！跃迁至目标身前${apCost === 0 ? '（裂隙借势 0 AP）' : ''}${echoRes.note}`,
        triggerJuice: true,
      };
    }

    const target = getUnitAt(this.state, targetX, targetY)!;

    const directBase = pr.shieldReduced ? 0 : 1;
    const hasKnuckle = this.hasEquipped(actor.id, 'KEEP_KNUCKLE');
    const knuckleBonus = pr.collided && hasKnuckle ? 1 : 0;

    let shieldBroken = false;
    let shieldBrokenPos: GridPos | undefined;
    let bossPhaseChangedTo: 2 | undefined;
    let bossPhasePos: GridPos | undefined;

    if (pr.collided && target.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(this.state, target)) {
      target.mirrorShieldBrokenThisTurn = true;
      shieldBroken = true;
      shieldBrokenPos = { x: target.x, y: target.y };
    }
    applyDamage(target, pr.collided ? directBase + 1 + knuckleBonus : directBase);
    if (checkBossPhaseTransition(target)) {
      bossPhaseChangedTo = 2;
      bossPhasePos = { x: target.x, y: target.y };
    }

    if (pr.knockbackSteps > 0) {
      let stepX = targetX;
      let stepY = targetY;
      for (let s = 0; s < pr.knockbackSteps; s++) {
        stepX += pr.dx;
        stepY += pr.dy;
        consumeSpringAt(this.state, stepX, stepY);
      }
      target.x = pr.knockbackX;
      target.y = pr.knockbackY;
      shiftEnemyIntent(this.state, target.id, target.x, target.y);
      if (bossPhaseChangedTo === 2 && bossPhasePos && target.role === 'BOSS_MIRROR') {
        bossPhasePos = { x: target.x, y: target.y };
      }
    }

    let brokeAnchor = false;
    const hasFragile = this.hasLaw('FRAGILE_RESONANCE');
    if (pr.collided && pr.collidedUnitId) {
      const other = this.state.units.find((u) => u.id === pr.collidedUnitId);
      if (other) {
        if (other.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(this.state, other)) {
          other.mirrorShieldBrokenThisTurn = true;
          shieldBroken = true;
          shieldBrokenPos = { x: other.x, y: other.y };
        }
        applyDamageWithRpg(this.state, other, 1 + knuckleBonus, this.rpgOptions);
        if (other.anchored) {
          other.anchored = false;
          brokeAnchor = true;
        }
        if (hasFragile) {
          other.anchorSuppressedTurns = 1;
          if (other.hp > 0) {
            other.unfocused = true;
          }
        }
        if (checkBossPhaseTransition(other)) {
          bossPhaseChangedTo = 2;
          bossPhasePos = { x: other.x, y: other.y };
        }
      }
    }

    // Remove defeated units and drop their intents
    const aliveIds = new Set<string>();
    this.state.units = this.state.units.filter((u) => {
      if (u.hp > 0) {
        aliveIds.add(u.id);
        return true;
      }
      return false;
    });
    this.state.intents = this.state.intents.filter((it) => aliveIds.has(it.enemyId));

    // Conductor recoil after PUSH (never deals self-damage if blocked)
    let recoilTo: GridPos | undefined;
    let recoilSuffix = '';
    if (
      !isEchoActor &&
      skill === 'PUSH' &&
      this.rules.pusherPersona === 'CONDUCTOR' &&
      pr.recoilX !== undefined &&
      pr.recoilY !== undefined
    ) {
      if (!pr.recoilBlocked) {
        actor.x = pr.recoilX;
        actor.y = pr.recoilY;
        recoilTo = { x: pr.recoilX, y: pr.recoilY };
        recoilSuffix = ` · 后坐滑退至 (${pr.recoilX}, ${pr.recoilY})`;
        if (
          apCost > 0 &&
          this.hasLaw('RIFT_MOMENTUM') &&
          !this.state.riftMomentumConsumedThisTurn &&
          this.state.grid[actor.y][actor.x] === 'FAKE_RIFT'
        ) {
          this.state.riftMomentumPrimed = true;
        }
      } else {
        recoilSuffix = ' · 后坐受阻（原地停留）';
      }
    }

    const echoRes = dissolveEchoIfNeeded();
    refreshSniperRays(this.state);
    evaluateStatus(this.state);

    const momentumTag = apCost === 0 ? ' · 裂隙借势 0 AP' : '';
    const springSuffix = pr.springTriggered ? ' · 弹簧弹飞' : '';
    const shieldNote = pr.shieldReduced ? '（双翼镜盾 -1）' : '';
    const shieldBreakSuffix = shieldBroken ? ' · 镜盾碎裂！' : '';
    const phaseSuffix = bossPhaseChangedTo === 2 ? ' · 阶段二：裂镜重映！' : '';
    if (pr.collided) {
      const knuckleSuffix = knuckleBonus > 0 ? ' · 铜指虎 +1' : '';
      const anchorSuffix = brokeAnchor ? ' · 稳固已震碎' : '';
      const fragileSuffix = hasFragile ? ' · 脆弱共鸣（失稳+失焦）' : '';
      return {
        kind: 'PUSH_COLLISION',
        x: targetX,
        y: targetY,
        secondaryX: pr.knockbackX,
        secondaryY: pr.knockbackY,
        brokeAnchor,
        shieldBroken: shieldBroken || undefined,
        shieldBrokenPos,
        bossPhaseChangedTo,
        bossPhasePos,
        apGained: 0,
        recoilTo,
        echoDissolved: echoRes.echoDissolved,
        echoDissolvedPos: echoRes.echoDissolvedPos,
        message: `${
          pr.willKillTarget
            ? `互撞重击！造成 ${pr.totalDamage} 点伤害并击破`
            : `触发互撞！造成 ${pr.totalDamage} 点伤害`
        }${momentumTag}${knuckleSuffix}${shieldBreakSuffix}${anchorSuffix}${fragileSuffix}${phaseSuffix}${springSuffix}${recoilSuffix}${echoRes.note}`,
        triggerJuice: true,
      };
    }

    if (pr.immuneToKnockback) {
      return {
        kind: 'PUSH_HIT',
        x: targetX,
        y: targetY,
        bossPhaseChangedTo,
        bossPhasePos,
        apGained: 0,
        recoilTo,
        echoDissolved: echoRes.echoDissolved,
        echoDissolvedPos: echoRes.echoDissolvedPos,
        message: `目标稳固，未位移 · 造成 ${pr.totalDamage} 点伤害${momentumTag}${shieldNote}${phaseSuffix}${recoilSuffix}${echoRes.note}`,
        triggerJuice: true,
      };
    }

    if (pr.blockedNoDamage) {
      const stoppedBeforeSelf =
        skill === 'PULL' &&
        pr.knockbackX + pr.dx === actor.x &&
        pr.knockbackY + pr.dy === actor.y;
      return {
        kind: 'PUSH_HIT',
        x: pr.knockbackX,
        y: pr.knockbackY,
        bossPhaseChangedTo,
        bossPhasePos,
        apGained: 0,
        recoilTo,
        echoDissolved: echoRes.echoDissolved,
        echoDissolvedPos: echoRes.echoDissolvedPos,
        message: `${
          stoppedBeforeSelf
            ? `停在列车员前（无额外撞伤）· 造成 ${pr.totalDamage} 点伤害`
            : `被地形阻挡（无额外撞伤）· 造成 ${pr.totalDamage} 点伤害`
        }${momentumTag}${shieldNote}${phaseSuffix}${springSuffix}${recoilSuffix}${echoRes.note}`,
        triggerJuice: true,
      };
    }

    return {
      kind: 'PUSH_HIT',
      x: pr.knockbackX,
      y: pr.knockbackY,
      bossPhaseChangedTo,
      bossPhasePos,
      apGained: 0,
      recoilTo,
      echoDissolved: echoRes.echoDissolved,
      echoDissolvedPos: echoRes.echoDissolvedPos,
      message: `${
        pr.willKillTarget
          ? `${verb}击破目标（${pr.totalDamage} 伤）`
          : `${verb}造成 ${pr.totalDamage} 点伤害并${moveVerb} ${pr.knockbackSteps} 格`
      }${momentumTag}${shieldNote}${phaseSuffix}${springSuffix}${recoilSuffix}${echoRes.note}`,
      triggerJuice: true,
    };
  }

  public endTurn(): ActionFeedbackEvent {
    if (this.state.status !== 'PLAYING') {
      return { kind: 'INVALID', message: '本局已结束' };
    }
    this.historyStack.push(cloneValue(this.state));

    // Auto-dissolve any un-acted Echo BEFORE enemies resolve attacks (prevents 1 AP meat-shielding)
    let echoDissolved = false;
    let echoDissolvedPos: GridPos | undefined;
    const activeEcho = this.state.units.find((u) => u.team === 'ALLY' && u.isEcho);
    if (activeEcho) {
      echoDissolved = true;
      echoDissolvedPos = { x: activeEcho.x, y: activeEcho.y };
      this.state.units = this.state.units.filter((u) => !(u.team === 'ALLY' && u.isEcho));
      refreshSniperRays(this.state);
    }

    const skippedAtStart = new Set(
      this.state.units
        .filter((u) => u.team === 'ENEMY' && u.skipNextTurn)
        .map((u) => u.id),
    );
    const hasDefocusRefraction = this.hasLaw('DEFOCUS_REFRACTION');
    const hasFragile = this.hasLaw('FRAGILE_RESONANCE');

    const intentSnapshot = [...this.state.intents];
    const friendlyFireHits: GridPos[] = [];
    const turnSteps: EnemyTurnStep[] = [];
    const spawnedRifts: GridPos[] = [];
    let spawnSeq = 1;

    // Pass 1: Resolve MELEE, SNIPER_RAY, BOSS_CROSS_RAY & BOSS_SWAP_RAY attacks
    for (const intent of intentSnapshot) {
      if (
        intent.kind !== 'MELEE' &&
        intent.kind !== 'SNIPER_RAY' &&
        intent.kind !== 'BOSS_CROSS_RAY' &&
        intent.kind !== 'BOSS_SWAP_RAY'
      ) {
        continue;
      }
      const enemy = this.state.units.find((u) => u.id === intent.enemyId);
      if (!enemy || skippedAtStart.has(enemy.id)) continue;

      const fromX = enemy.x;
      const fromY = enemy.y;
      let lastDx = 0;
      let lastDy = 0;
      for (const step of intent.movePath) {
        if (!isInBounds(this.state, step.x, step.y)) break;
        if (!isTilePassable(this.state.grid[step.y][step.x])) break;
        if (getUnitAt(this.state, step.x, step.y)) break;
        lastDx = step.x - enemy.x;
        lastDy = step.y - enemy.y;
        enemy.x = step.x;
        enemy.y = step.y;
        if (hasSpringAt(this.state, enemy.x, enemy.y)) {
          triggerSpringChain(this.state, enemy, lastDx, lastDy, this.rpgOptions, hasFragile);
          break;
        }
      }
      if (enemy.hp <= 0) {
        this.state.units = this.state.units.filter((u) => u.hp > 0);
        continue;
      }
      const toX = enemy.x;
      const toY = enemy.y;

      if (intent.kind === 'BOSS_CROSS_RAY') {
        const rays = buildBossCrossRays(this.state, enemy);
        const branchResults: BossCrossRayStepResult[] = [];
        let totalDealt = 0;
        let anyFf = false;
        let anyStun = false;
        let bossPhaseChangedTo: 2 | undefined;

        for (const branch of rays) {
          let hitUnitId: string | undefined;
          let hitX: number | undefined;
          let hitY: number | undefined;
          let damageDealt = 0;
          let isFriendlyFire = false;
          let targetKilled = false;
          let refractionStunned = false;

          if (branch.hitUnitId) {
            const victim = this.state.units.find((u) => u.hp > 0 && u.id === branch.hitUnitId);
            if (victim) {
              let dmg = intent.damage;
              if (victim.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(this.state, victim)) {
                dmg = Math.max(0, dmg - 1);
              }
              const res = applyDamageWithRpg(this.state, victim, dmg, this.rpgOptions);
              if (checkBossPhaseTransition(victim)) bossPhaseChangedTo = 2;
              hitUnitId = victim.id;
              hitX = victim.x;
              hitY = victim.y;
              damageDealt = res.dealt;
              totalDealt += res.dealt;
              isFriendlyFire = victim.team === 'ENEMY';
              targetKilled = victim.hp <= 0;
              if (victim.team === 'ENEMY') {
                anyFf = true;
                friendlyFireHits.push({ x: victim.x, y: victim.y });
                if (hasDefocusRefraction) {
                  victim.anchored = false;
                  if (victim.hp > 0) {
                    victim.skipNextTurn = true;
                  }
                  refractionStunned = true;
                  anyStun = true;
                }
              }
            }
          }

          branchResults.push({
            fromX: toX,
            fromY: toY,
            endX: branch.targetX,
            endY: branch.targetY,
            hitUnitId,
            hitX,
            hitY,
            damageDealt,
            isFriendlyFire,
            targetKilled,
            refractionStunned: refractionStunned || undefined,
          });
        }

        turnSteps.push({
          enemyId: enemy.id,
          kind: 'BOSS_CROSS_RAY',
          fromX,
          fromY,
          toX,
          toY,
          targetX: toX,
          targetY: toY,
          damageDealt: totalDealt,
          isFriendlyFire: anyFf,
          refractionStunned: anyStun || undefined,
          crossRays: branchResults,
          bossPhaseChangedTo,
        });
      } else if (intent.kind === 'BOSS_SWAP_RAY') {
        let didSwap = false;
        let swapTargetId: string | undefined;
        let swapFromX: number | undefined;
        let swapFromY: number | undefined;
        let swapToX: number | undefined;
        let swapToY: number | undefined;

        if (intent.swapTargetId) {
          const phantom = this.state.units.find(
            (u) => u.hp > 0 && u.id === intent.swapTargetId,
          );
          if (phantom) {
            swapFromX = enemy.x;
            swapFromY = enemy.y;
            swapToX = phantom.x;
            swapToY = phantom.y;
            enemy.x = swapToX;
            enemy.y = swapToY;
            phantom.x = swapFromX;
            phantom.y = swapFromY;
            didSwap = true;
            swapTargetId = phantom.id;
          }
        }

        const fireX = enemy.x;
        const fireY = enemy.y;
        const ray = traceBossMirrorRay(
          this.state,
          fireX,
          fireY,
          intent.rayDx ?? 0,
          intent.rayDy ?? 0,
          enemy.id,
        );

        let hitUnitId: string | undefined;
        let hitX: number | undefined;
        let hitY: number | undefined;
        let damageDealt = 0;
        let isFriendlyFire = false;
        let targetKilled = false;
        let refractionStunned = false;
        let bossPhaseChangedTo: 2 | undefined;

        if (ray.hitUnitId) {
          const victim = this.state.units.find((u) => u.hp > 0 && u.id === ray.hitUnitId);
          if (victim) {
            let dmg = intent.damage;
            if (victim.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(this.state, victim)) {
              dmg = Math.max(0, dmg - 1);
            }
            const res = applyDamageWithRpg(this.state, victim, dmg, this.rpgOptions);
            if (checkBossPhaseTransition(victim)) bossPhaseChangedTo = 2;
            hitUnitId = victim.id;
            hitX = victim.x;
            hitY = victim.y;
            damageDealt = res.dealt;
            isFriendlyFire = victim.team === 'ENEMY';
            targetKilled = victim.hp <= 0;
            if (victim.team === 'ENEMY') {
              friendlyFireHits.push({ x: victim.x, y: victim.y });
              if (hasDefocusRefraction) {
                victim.anchored = false;
                if (victim.hp > 0) {
                  victim.skipNextTurn = true;
                }
                refractionStunned = true;
              }
            }
          }
        }

        // Clean up defeated units before checking minion count for cancelled-swap summon
        this.state.units = this.state.units.filter((u) => u.hp > 0);

        let spawnedKind: 'REAL_ENEMY' | undefined;
        let spawnedX: number | undefined;
        let spawnedY: number | undefined;
        if (!didSwap && intent.swapPlanned) {
          const livingRealMinions = this.state.units.filter(
            (u) => u.team === 'ENEMY' && !u.isPhantom && u.role !== 'BOSS_MIRROR',
          ).length;
          if (livingRealMinions < 2) {
            const spot = findNearestEmptyTile(this.state, fireX, fireY, false);
            if (spot) {
              this.state.units.push({
                id: `enemy-real-boss-${this.state.turn}-${spawnSeq++}`,
                name: '徘徊空风衣',
                team: 'ENEMY',
                role: 'REAL_ENEMY',
                x: spot.x,
                y: spot.y,
                hp: 2,
                maxHp: 2,
                isPhantom: false,
                hasMoved: false,
                hasActed: false,
              });
              spawnedKind = 'REAL_ENEMY';
              spawnedX = spot.x;
              spawnedY = spot.y;
            }
          }
        }

        turnSteps.push({
          enemyId: enemy.id,
          kind: 'BOSS_SWAP_RAY',
          fromX,
          fromY,
          toX: fireX,
          toY: fireY,
          targetX: ray.targetX,
          targetY: ray.targetY,
          rayEndX: ray.targetX,
          rayEndY: ray.targetY,
          hitUnitId,
          hitX,
          hitY,
          damageDealt,
          isFriendlyFire,
          targetKilled,
          refractionStunned: refractionStunned || undefined,
          swapTargetId,
          swapFromX,
          swapFromY,
          swapToX,
          swapToY,
          spawnedKind,
          spawnedX,
          spawnedY,
          bossPhaseChangedTo,
        });
      } else if (intent.kind === 'MELEE') {
        if (manhattan(toX, toY, intent.targetX, intent.targetY) === 1) {
          const victim = getUnitAt(this.state, intent.targetX, intent.targetY);
          if (victim) {
            let dmg = intent.damage;
            if (victim.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(this.state, victim)) {
              dmg = Math.max(0, dmg - 1);
            }
            const res = applyDamageWithRpg(this.state, victim, dmg, this.rpgOptions);
            const bossPhaseChangedTo = checkBossPhaseTransition(victim) ? 2 : undefined;
            if (victim.team === 'ENEMY' && res.dealt > 0) {
              friendlyFireHits.push({ x: victim.x, y: victim.y });
            }
            if (res.dealt > 0 || res.whistleBlocked) {
              turnSteps.push({
                enemyId: enemy.id,
                kind: 'MELEE',
                fromX,
                fromY,
                toX,
                toY,
                targetX: intent.targetX,
                targetY: intent.targetY,
                hitUnitId: victim.id,
                hitX: victim.x,
                hitY: victim.y,
                damageDealt: res.dealt,
                isFriendlyFire: victim.team === 'ENEMY',
                targetKilled: victim.hp <= 0,
                bossPhaseChangedTo,
              });
            }
          }
        }
      } else {
        const ray = traceSniperRay(
          this.state,
          toX,
          toY,
          intent.rayDx ?? 0,
          intent.rayDy ?? 0,
          enemy.id,
        );
        let hitUnitId: string | undefined;
        let hitX: number | undefined;
        let hitY: number | undefined;
        let damageDealt = 0;
        let isFriendlyFire = false;
        let targetKilled = false;
        let refractionStunned = false;
        let bossPhaseChangedTo: 2 | undefined;

        if (ray.hitUnitId) {
          const victim = this.state.units.find((u) => u.hp > 0 && u.id === ray.hitUnitId);
          if (victim) {
            let dmg = intent.damage;
            if (victim.role === 'BOSS_MIRROR' && isBossMirrorShieldActive(this.state, victim)) {
              dmg = Math.max(0, dmg - 1);
            }
            const res = applyDamageWithRpg(this.state, victim, dmg, this.rpgOptions);
            if (checkBossPhaseTransition(victim)) bossPhaseChangedTo = 2;
            hitUnitId = victim.id;
            hitX = victim.x;
            hitY = victim.y;
            damageDealt = res.dealt;
            isFriendlyFire = victim.team === 'ENEMY';
            targetKilled = victim.hp <= 0;
            if (victim.team === 'ENEMY') {
              if (res.dealt > 0) {
                friendlyFireHits.push({ x: victim.x, y: victim.y });
              }
              if (hasDefocusRefraction) {
                victim.anchored = false;
                if (victim.hp > 0) {
                  victim.skipNextTurn = true;
                }
                refractionStunned = true;
              }
            }
          }
        }

        turnSteps.push({
          enemyId: enemy.id,
          kind: 'SNIPER_RAY',
          fromX,
          fromY,
          toX,
          toY,
          targetX: ray.targetX,
          targetY: ray.targetY,
          rayEndX: ray.targetX,
          rayEndY: ray.targetY,
          hitUnitId,
          hitX,
          hitY,
          damageDealt,
          isFriendlyFire,
          targetKilled,
          refractionStunned: refractionStunned || undefined,
          bossPhaseChangedTo,
        });
      }

      // Clean up defeated units mid-sequence so dead units stop blocking or acting
      this.state.units = this.state.units.filter((u) => u.hp > 0);
    }

    // Pass 2: Resolve Weaver spawns (FAKE_RIFT or PHANTOM_ENEMY)
    for (const intent of intentSnapshot) {
      if (intent.kind !== 'WEAVER_RIFT' && intent.kind !== 'WEAVER_PHANTOM') continue;
      const enemy = this.state.units.find((u) => u.id === intent.enemyId);
      if (!enemy || skippedAtStart.has(enemy.id)) continue;

      const fromX = enemy.x;
      const fromY = enemy.y;
      let lastDx = 0;
      let lastDy = 0;
      for (const step of intent.movePath) {
        if (!isInBounds(this.state, step.x, step.y)) break;
        if (!isTilePassable(this.state.grid[step.y][step.x])) break;
        if (getUnitAt(this.state, step.x, step.y)) break;
        lastDx = step.x - enemy.x;
        lastDy = step.y - enemy.y;
        enemy.x = step.x;
        enemy.y = step.y;
        if (hasSpringAt(this.state, enemy.x, enemy.y)) {
          triggerSpringChain(this.state, enemy, lastDx, lastDy, this.rpgOptions, hasFragile);
          break;
        }
      }
      if (enemy.hp <= 0) {
        this.state.units = this.state.units.filter((u) => u.hp > 0);
        continue;
      }
      const toX = enemy.x;
      const toY = enemy.y;

      if (
        isInBounds(this.state, intent.targetX, intent.targetY) &&
        !getUnitAt(this.state, intent.targetX, intent.targetY)
      ) {
        if (intent.kind === 'WEAVER_RIFT') {
          if (
            this.state.grid[intent.targetY][intent.targetX] === 'STONE' &&
            countFakeRifts(this.state) < WEAVER_MAX_RIFTS
          ) {
            this.state.grid[intent.targetY][intent.targetX] = 'FAKE_RIFT';
            spawnedRifts.push({ x: intent.targetX, y: intent.targetY });
            turnSteps.push({
              enemyId: enemy.id,
              kind: 'WEAVER_RIFT',
              fromX,
              fromY,
              toX,
              toY,
              targetX: intent.targetX,
              targetY: intent.targetY,
              damageDealt: 0,
              isFriendlyFire: false,
              spawnedKind: 'FAKE_RIFT',
            });
          }
        } else {
          if (
            isTilePassable(this.state.grid[intent.targetY][intent.targetX]) &&
            countPhantoms(this.state) < WEAVER_MAX_PHANTOMS
          ) {
            this.state.units.push({
              id: `enemy-phantom-w${this.state.turn}-${spawnSeq++}`,
              name: '徘徊空风衣',
              team: 'ENEMY',
              role: 'PHANTOM_ENEMY',
              x: intent.targetX,
              y: intent.targetY,
              hp: 2,
              maxHp: 2,
              isPhantom: true,
              hasMoved: false,
              hasActed: false,
            });
            turnSteps.push({
              enemyId: enemy.id,
              kind: 'WEAVER_PHANTOM',
              fromX,
              fromY,
              toX,
              toY,
              targetX: intent.targetX,
              targetY: intent.targetY,
              damageDealt: 0,
              isFriendlyFire: false,
              spawnedKind: 'PHANTOM_ENEMY',
            });
          }
        }
      }
    }

    // Pass 3: Resolve REPOSITION intents (Sniper seeking LOS / Weaver escaping corners)
    for (const intent of intentSnapshot) {
      if (intent.kind !== 'REPOSITION') continue;
      const enemy = this.state.units.find((u) => u.id === intent.enemyId);
      if (!enemy || skippedAtStart.has(enemy.id)) continue;

      const fromX = enemy.x;
      const fromY = enemy.y;
      let lastDx = 0;
      let lastDy = 0;
      for (const step of intent.movePath) {
        if (!isInBounds(this.state, step.x, step.y)) break;
        if (!isTilePassable(this.state.grid[step.y][step.x])) break;
        if (getUnitAt(this.state, step.x, step.y)) break;
        lastDx = step.x - enemy.x;
        lastDy = step.y - enemy.y;
        enemy.x = step.x;
        enemy.y = step.y;
        if (hasSpringAt(this.state, enemy.x, enemy.y)) {
          triggerSpringChain(this.state, enemy, lastDx, lastDy, this.rpgOptions, hasFragile);
          break;
        }
      }
      if (enemy.hp <= 0) {
        this.state.units = this.state.units.filter((u) => u.hp > 0);
        continue;
      }
      const toX = enemy.x;
      const toY = enemy.y;
      if (toX !== fromX || toY !== fromY) {
        turnSteps.push({
          enemyId: enemy.id,
          kind: 'REPOSITION',
          fromX,
          fromY,
          toX,
          toY,
          targetX: toX,
          targetY: toY,
          damageDealt: 0,
          isFriendlyFire: false,
        });
      }
    }

    // Pass 4: Boss Phase 1 replenishes 1 FAKE_RIFT or PHANTOM_ENEMY when 0 illusions remain (unless stunned)
    const phase1Boss = this.state.units.find(
      (u) =>
        u.hp > 0 &&
        u.role === 'BOSS_MIRROR' &&
        (u.bossPhase ?? 1) === 1 &&
        !skippedAtStart.has(u.id),
    );
    if (phase1Boss && countFakeRifts(this.state) + countPhantoms(this.state) === 0) {
      const preferRift = this.state.turn % 2 === 1;
      const riftSpot = findNearestEmptyTile(this.state, phase1Boss.x, phase1Boss.y, true);
      const phantomSpot = findNearestEmptyTile(this.state, phase1Boss.x, phase1Boss.y, false);
      if (preferRift && riftSpot) {
        this.state.grid[riftSpot.y][riftSpot.x] = 'FAKE_RIFT';
        spawnedRifts.push({ x: riftSpot.x, y: riftSpot.y });
        turnSteps.push({
          enemyId: phase1Boss.id,
          kind: 'WEAVER_RIFT',
          fromX: phase1Boss.x,
          fromY: phase1Boss.y,
          toX: phase1Boss.x,
          toY: phase1Boss.y,
          targetX: riftSpot.x,
          targetY: riftSpot.y,
          damageDealt: 0,
          isFriendlyFire: false,
          spawnedKind: 'FAKE_RIFT',
        });
      } else if (phantomSpot) {
        this.state.units.push({
          id: `enemy-phantom-b${this.state.turn}-${spawnSeq++}`,
          name: '徘徊空风衣',
          team: 'ENEMY',
          role: 'PHANTOM_ENEMY',
          x: phantomSpot.x,
          y: phantomSpot.y,
          hp: 2,
          maxHp: 2,
          isPhantom: true,
          hasMoved: false,
          hasActed: false,
        });
        turnSteps.push({
          enemyId: phase1Boss.id,
          kind: 'WEAVER_PHANTOM',
          fromX: phase1Boss.x,
          fromY: phase1Boss.y,
          toX: phase1Boss.x,
          toY: phase1Boss.y,
          targetX: phantomSpot.x,
          targetY: phantomSpot.y,
          damageDealt: 0,
          isFriendlyFire: false,
          spawnedKind: 'PHANTOM_ENEMY',
        });
      } else if (riftSpot) {
        this.state.grid[riftSpot.y][riftSpot.x] = 'FAKE_RIFT';
        spawnedRifts.push({ x: riftSpot.x, y: riftSpot.y });
        turnSteps.push({
          enemyId: phase1Boss.id,
          kind: 'WEAVER_RIFT',
          fromX: phase1Boss.x,
          fromY: phase1Boss.y,
          toX: phase1Boss.x,
          toY: phase1Boss.y,
          targetX: riftSpot.x,
          targetY: riftSpot.y,
          damageDealt: 0,
          isFriendlyFire: false,
          spawnedKind: 'FAKE_RIFT',
        });
      }
    }

    evaluateStatus(this.state);

    if (this.state.status === 'PLAYING') {
      // Clear skipNextTurn ONLY for enemies that already skipped this turn
      for (const unit of this.state.units) {
        if (skippedAtStart.has(unit.id)) {
          unit.skipNextTurn = false;
        }
        if (unit.anchorSuppressedTurns && unit.anchorSuppressedTurns > 0) {
          unit.anchorSuppressedTurns -= 1;
          if (unit.anchorSuppressedTurns <= 0) {
            unit.anchorSuppressedTurns = undefined;
          }
        }
        if (unit.role === 'BOSS_MIRROR') {
          unit.mirrorShieldBrokenThisTurn = false;
        }
      }

      // Decay smoke clouds placed during the turn
      this.state.smokeTiles = this.state.smokeTiles
        .map((s) => ({ ...s, turnsLeft: s.turnsLeft - 1 }))
        .filter((s) => s.turnsLeft > 0);
      this.state.consumableUsedThisTurn = false;
      this.state.insightApRefundedThisTurn = 0;

      this.state.turn += 1;
      this.state.ap = this.state.maxAp;
      this.state.riftMomentumConsumedThisTurn = false;
      this.state.riftMomentumPrimed =
        this.hasLaw('RIFT_MOMENTUM') &&
        this.state.units.some(
          (u) => u.team === 'ALLY' && this.state.grid[u.y][u.x] === 'FAKE_RIFT',
        );

      const maxUses = this.hasLaw('OVERLOAD_INERTIA') ? 1 : MAX_SKILL_USES;
      for (const unit of this.state.units) {
        if (unit.team === 'ALLY') {
          unit.movesLeft = 1;
          unit.maxMoves = 1;
          unit.hasMoved = false;
          unit.skillUsesLeft = maxUses;
          unit.maxSkillUses = maxUses;
          unit.hasActed = false;
        }
      }

      // N10 Turn 5+ anti-stall: spawn 1 outer-ring empty STONE -> FAKE_RIFT at start of each turn
      if (this.rules.turn5EdgeRift && this.state.turn >= 5) {
        const edgeCandidates: GridPos[] = [];
        for (let y = 0; y < this.state.height; y++) {
          for (let x = 0; x < this.state.width; x++) {
            const onEdge =
              x === 0 || x === this.state.width - 1 || y === 0 || y === this.state.height - 1;
            if (onEdge && this.state.grid[y][x] === 'STONE' && !getUnitAt(this.state, x, y)) {
              edgeCandidates.push({ x, y });
            }
          }
        }
        if (edgeCandidates.length > 0) {
          const idx = Math.floor(nextRng(this.state) * edgeCandidates.length);
          const chosen = edgeCandidates[idx];
          this.state.grid[chosen.y][chosen.x] = 'FAKE_RIFT';
          spawnedRifts.push({ x: chosen.x, y: chosen.y });
        }
      }

      this.state.intents = computeEnemyIntents(this.state);
      const anyStunned = turnSteps.some((s) => s.refractionStunned);
      const ffMsg =
        friendlyFireHits.length > 0
          ? anyStunned
            ? '敌方误伤生效（折射失稳·跳过）！'
            : '敌方误伤生效！'
          : '';
      const echoMsg = echoDissolved ? ' · 残响已消散' : '';
      const edgeMsg =
        this.rules.turn5EdgeRift && this.state.turn >= 5 && spawnedRifts.length > 0
          ? ' · 边缘裂隙扩散'
          : '';
      return {
        kind: 'END_TURN',
        friendlyFireHits,
        spawnedRifts: spawnedRifts.length > 0 ? spawnedRifts : undefined,
        turnSteps,
        echoDissolved: echoDissolved || undefined,
        echoDissolvedPos,
        triggerJuice: friendlyFireHits.length > 0,
        message: `${ffMsg}第 ${this.state.turn} 回合开始${echoMsg}${edgeMsg}`,
      };
    }

    this.state.intents = [];
    return {
      kind: 'END_TURN',
      friendlyFireHits,
      spawnedRifts: spawnedRifts.length > 0 ? spawnedRifts : undefined,
      turnSteps,
      echoDissolved: echoDissolved || undefined,
      echoDissolvedPos,
      triggerJuice: friendlyFireHits.length > 0,
      message: this.state.status === 'VICTORY' ? '幻觉已收束' : '意识陷入迷雾',
    };
  }

  public undo(): ActionFeedbackEvent {
    const prev = this.historyStack.pop();
    if (!prev) {
      return { kind: 'INVALID', message: '已回到初始状态' };
    }
    this.state = prev;
    this.battleUndoCount += 1;

    return {
      kind: 'UNDO',
      message: '清醒回溯完成',
    };
  }

  public reset(): ActionFeedbackEvent {
    this.state = createInitialState(this.stageConfig, this.rules, this.rpgOptions);
    this.historyStack = [];
    this.battleUndoCount = 0;
    return {
      kind: 'RESET',
      message: '已重塑本局',
    };
  }
}
