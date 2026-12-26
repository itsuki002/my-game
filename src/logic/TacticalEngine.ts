import type {
  ActionFeedbackEvent,
  ActionPreview,
  BattleRules,
  DepthModifierId,
  EnemyIntent,
  EnemyTurnStep,
  FriendlyFirePreview,
  GameState,
  GridPos,
  MemoryShardId,
  SkillType,
  StageConfig,
  TileType,
  Unit,
} from './types';

export const BOARD_WIDTH = 8;
export const BOARD_HEIGHT = 6;
export const MAX_AP = 3;
export const MAX_BONUS_AP = 2;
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
  shards: [],
  depths: [],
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

function createInitialState(
  config: StageConfig,
  rules: BattleRules = DEFAULT_RULES,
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

  const firstMoverBonus = rules.shards.includes('FIRST_MOVER') ? 2 : 0;
  const state: GameState = {
    width: config.width,
    height: config.height,
    grid,
    units: cloneValue(config.units),
    turn: 1,
    ap: config.maxAp + firstMoverBonus,
    maxAp: config.maxAp,
    intents: [],
    status: 'PLAYING',
    lucidAnchorUsed: false,
    rngState: (rules.seed ?? 104729) >>> 0,
  };

  if (rules.depths.includes('PHANTOM_PROLIFERATION')) {
    const emptyStone: GridPos[] = [];
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        if (state.grid[y][x] === 'STONE' && !getUnitAt(state, x, y)) {
          emptyStone.push({ x, y });
        }
      }
    }
    if (emptyStone.length > 0) {
      const idx = Math.floor(nextRng(state) * emptyStone.length);
      const riftCell = emptyStone[idx];
      state.grid[riftCell.y][riftCell.x] = 'FAKE_RIFT';
    }

    const emptyPassable: GridPos[] = [];
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        if (isTilePassable(state.grid[y][x]) && !getUnitAt(state, x, y)) {
          emptyPassable.push({ x, y });
        }
      }
    }
    if (emptyPassable.length > 0) {
      const idx = Math.floor(nextRng(state) * emptyPassable.length);
      const spawnCell = emptyPassable[idx];
      state.units.push({
        id: 'enemy-phantom-depth-1',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'PHANTOM_ENEMY',
        x: spawnCell.x,
        y: spawnCell.y,
        hp: 2,
        maxHp: 2,
        isPhantom: true,
        hasMoved: false,
        hasActed: false,
      });
    }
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
): GridPos[] | null {
  if (!isInBounds(state, targetX, targetY)) return null;
  if (!isTilePassable(state.grid[targetY][targetX])) return null;
  if (getUnitAt(state, targetX, targetY)) return null;
  if (unit.x === targetX && unit.y === targetY) return null;

  const queue: Array<{ x: number; y: number; dist: number }> = [{ x: unit.x, y: unit.y, dist: 0 }];
  const visited = new Set<string>([posKey(unit.x, unit.y)]);
  const parent = new Map<string, GridPos>();

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.dist >= maxRange) continue;

    for (const [dx, dy] of ORTHO_DIRS) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      const nk = posKey(nx, ny);
      if (visited.has(nk) || !isInBounds(state, nx, ny)) continue;
      if (!isTilePassable(state.grid[ny][nx])) continue;

      const occupant = getUnitAt(state, nx, ny);
      // Allies may be passed through; enemies block pathing
      if (occupant && occupant.team !== unit.team) continue;

      visited.add(nk);
      parent.set(nk, { x: curr.x, y: curr.y });

      if (nx === targetX && ny === targetY) {
        const path: GridPos[] = [];
        let cx = targetX;
        let cy = targetY;
        while (!(cx === unit.x && cy === unit.y)) {
          path.push({ x: cx, y: cy });
          const p = parent.get(posKey(cx, cy));
          if (!p) break;
          cx = p.x;
          cy = p.y;
        }
        path.reverse();
        return path;
      }

      queue.push({ x: nx, y: ny, dist: curr.dist + 1 });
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
    // Ray ignores OBSTACLE and FAKE_RIFT; stops at first living entity unit
    const hit = state.units.find((u) => u.hp > 0 && u.id !== shooterId && u.x === cx && u.y === cy);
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

function refreshSniperRays(state: GameState): void {
  for (const intent of state.intents) {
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

    if (intent.kind === 'SNIPER_RAY' && intent.hitUnitId) {
      const victim = simState.units.find(
        (u) => u.hp > 0 && u.id === intent.hitUnitId && u.id !== attacker.id,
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

function computeEnemyIntents(state: GameState): EnemyIntent[] {
  const allies = state.units.filter((u) => u.team === 'ALLY');
  if (allies.length === 0) return [];

  const intents: EnemyIntent[] = [];
  const reservedDest = new Set<string>();
  const reservedSpawns = new Set<string>();

  const enemies = state.units.filter((u) => u.team === 'ENEMY');
  for (const enemy of enemies) {
    if (enemy.role === 'SNIPER_ENEMY') {
      const reachable = bfsReachable(state, enemy.x, enemy.y, SNIPER_MOVE_RANGE);
      let bestChoice: {
        node: ReachableNode;
        rayDx: number;
        rayDy: number;
        score: number;
      } | null = null;

      for (const node of reachable) {
        const nk = posKey(node.x, node.y);
        if (node.path.length > 0 && reservedDest.has(nk)) continue;
        for (const ally of allies) {
          if (node.x !== ally.x && node.y !== ally.y) continue;
          const rayDx = Math.sign(ally.x - node.x);
          const rayDy = Math.sign(ally.y - node.y);
          if (rayDx === 0 && rayDy === 0) continue;
          const ray = traceSniperRay(state, node.x, node.y, rayDx, rayDy, enemy.id);
          const hitUnit = ray.hitUnitId
            ? state.units.find((u) => u.id === ray.hitUnitId)
            : undefined;
          const hitsAlly = hitUnit?.team === 'ALLY';
          const distToAlly = manhattan(node.x, node.y, ally.x, ally.y);
          const score =
            (hitsAlly ? 0 : 1000) + (node.dist === 0 ? 0 : 100) + distToAlly;
          if (!bestChoice || score < bestChoice.score) {
            bestChoice = { node, rayDx, rayDy, score };
          }
        }
      }

      if (!bestChoice) {
        const targetAlly = pickNearestAlly(enemy.x, enemy.y, allies);
        let bestStop = reachable[0];
        let bestFallbackScore = Infinity;
        for (const node of reachable) {
          const nk = posKey(node.x, node.y);
          if (node.path.length > 0 && reservedDest.has(nk)) continue;
          const alignDist = Math.min(
            Math.abs(node.x - targetAlly.x),
            Math.abs(node.y - targetAlly.y),
          );
          const totalDist = manhattan(node.x, node.y, targetAlly.x, targetAlly.y);
          const score = alignDist * 20 + totalDist + node.dist * 0.1;
          if (score < bestFallbackScore) {
            bestFallbackScore = score;
            bestStop = node;
          }
        }
        const adx = targetAlly.x - bestStop.x;
        const ady = targetAlly.y - bestStop.y;
        const rayDx = Math.abs(adx) >= Math.abs(ady) ? Math.sign(adx) : 0;
        const rayDy = Math.abs(adx) >= Math.abs(ady) ? 0 : Math.sign(ady);
        bestChoice = {
          node: bestStop,
          rayDx: rayDx === 0 && rayDy === 0 ? 1 : rayDx,
          rayDy,
          score: bestFallbackScore,
        };
      }

      reservedDest.add(posKey(bestChoice.node.x, bestChoice.node.y));
      const ray = traceSniperRay(
        state,
        bestChoice.node.x,
        bestChoice.node.y,
        bestChoice.rayDx,
        bestChoice.rayDy,
        enemy.id,
      );
      intents.push({
        enemyId: enemy.id,
        kind: 'SNIPER_RAY',
        movePath: bestChoice.node.path,
        attackFromX: bestChoice.node.x,
        attackFromY: bestChoice.node.y,
        targetX: ray.targetX,
        targetY: ray.targetY,
        damage: 2,
        rayDx: bestChoice.rayDx,
        rayDy: bestChoice.rayDy,
        rayPath: ray.rayPath,
        hitUnitId: ray.hitUnitId,
      });
      continue;
    }

    if (enemy.role === 'WEAVER_ENEMY') {
      const reachable = bfsReachable(state, enemy.x, enemy.y, WEAVER_MOVE_RANGE);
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

      const riftCount = countFakeRifts(state);
      const phantomCount = countPhantoms(state);
      const wantRift = riftCount < WEAVER_MAX_RIFTS;
      const wantPhantom = !wantRift && phantomCount < WEAVER_MAX_PHANTOMS;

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
  const hasAlly = state.units.some((u) => u.team === 'ALLY');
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
  private state: GameState;
  private historyStack: GameState[] = [];
  private battleUndoCount = 0;
  private overloadRngState = 1337;

  constructor(
    config: StageConfig = DEFAULT_STATION_STAGE,
    rules: BattleRules = DEFAULT_RULES,
  ) {
    this.stageConfig = cloneValue(config);
    this.rules = cloneValue(rules);
    this.overloadRngState = ((this.rules.seed ?? 104729) ^ 0x9e3779b9) >>> 0;
    this.state = createInitialState(this.stageConfig, this.rules);
  }

  private hasShard(id: MemoryShardId): boolean {
    return this.rules.shards.includes(id);
  }

  private hasDepth(id: DepthModifierId): boolean {
    return this.rules.depths.includes(id);
  }

  private hasActivePhantom(): boolean {
    return this.state.units.some((u) => u.team === 'ENEMY' && u.isPhantom);
  }

  private hasUnresolvedIllusion(): boolean {
    return countFakeRifts(this.state) > 0 || countPhantoms(this.state) > 0;
  }

  public getIncomingDamageMap(): Record<string, number> {
    if (this.state.status !== 'PLAYING') return {};
    const sim = cloneValue(this.state);
    const ffBonus = this.hasShard('FRIENDLY_FIRE_AMP') ? 2 : 0;
    const dmgMap: Record<string, number> = {};

    for (const intent of [...sim.intents]) {
      if (intent.kind !== 'MELEE' && intent.kind !== 'SNIPER_RAY') continue;
      const enemy = sim.units.find((u) => u.id === intent.enemyId && u.hp > 0);
      if (!enemy) continue;

      for (const step of intent.movePath) {
        if (!isInBounds(sim, step.x, step.y)) break;
        if (!isTilePassable(sim.grid[step.y][step.x])) break;
        if (getUnitAt(sim, step.x, step.y)) break;
        enemy.x = step.x;
        enemy.y = step.y;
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
        const baseDmg = victim.team === 'ENEMY' ? intent.damage + ffBonus : intent.damage;
        const actual = baseDmg + (victim.unfocused ? 1 : 0);
        if (victim.unfocused) {
          victim.unfocused = false;
        }
        dmgMap[victim.id] = (dmgMap[victim.id] ?? 0) + actual;
        if (victim.team === 'ENEMY') {
          victim.hp -= actual;
        }
      }

      // Remove defeated enemies so they stop blocking/acting; keep allies alive to sum focus fire
      sim.units = sim.units.filter((u) => u.team === 'ALLY' || u.hp > 0);
    }

    return dmgMap;
  }

  public loadStage(config: StageConfig, rules?: BattleRules): void {
    this.stageConfig = cloneValue(config);
    this.rules = cloneValue(rules ?? DEFAULT_RULES);
    this.historyStack = [];
    this.battleUndoCount = 0;
    this.overloadRngState = ((this.rules.seed ?? 104729) ^ 0x9e3779b9) >>> 0;
    this.state = createInitialState(this.stageConfig, this.rules);
  }

  public getRules(): BattleRules {
    return cloneValue(this.rules);
  }

  public arePhantomTellsHidden(): boolean {
    return this.hasDepth('FLICKER_LAMPS') && this.state.turn % 2 === 0;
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
    if (unit.role === 'PUSHER') return ['MOVE', 'PUSH'];
    return ['MOVE'];
  }

  public getValidTargets(unitId: string, skill: SkillType): GridPos[] {
    if (this.state.status !== 'PLAYING') return [];
    const unit = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (!unit) return [];

    if (skill === 'MOVE') {
      if (this.state.ap <= 0 || unit.hasMoved) return [];
      const results: GridPos[] = [];
      for (let y = 0; y < this.state.height; y++) {
        for (let x = 0; x < this.state.width; x++) {
          if (computeMovePath(this.state, unit, x, y, MOVE_RANGE)) {
            results.push({ x, y });
          }
        }
      }
      return results;
    }

    if (skill === 'INSIGHT') {
      if (unit.role !== 'OBSERVER' || unit.hasActed) return [];
      const canSwapBridge =
        this.hasShard('LUCID_ANCHOR') &&
        !this.state.lucidAnchorUsed &&
        this.state.units.some((u) => u.team === 'ALLY' && u.role === 'PUSHER');
      const results: GridPos[] = [];
      for (let y = 0; y < this.state.height; y++) {
        for (let x = 0; x < this.state.width; x++) {
          const tile = this.state.grid[y][x];
          const occupant = getUnitAt(this.state, x, y);
          if (
            canSwapBridge &&
            tile === 'LUCID_BRIDGE' &&
            !(x === unit.x && y === unit.y) &&
            (!occupant || occupant.team === 'ALLY')
          ) {
            results.push({ x, y });
            continue;
          }
          const dist = manhattan(unit.x, unit.y, x, y);
          if (dist < 1 || dist > INSIGHT_RANGE) continue;
          if (
            tile === 'FAKE_RIFT' ||
            (occupant && occupant.team === 'ENEMY' && (occupant.isPhantom || this.state.ap > 0))
          ) {
            results.push({ x, y });
          }
        }
      }
      return results;
    }

    if (skill === 'PUSH') {
      if (this.state.ap <= 0 || unit.role !== 'PUSHER' || unit.hasActed) return [];
      const results: GridPos[] = [];
      for (const [dx, dy] of ORTHO_DIRS) {
        const nx = unit.x + dx;
        const ny = unit.y + dy;
        const occupant = getUnitAt(this.state, nx, ny);
        if (occupant && occupant.team === 'ENEMY') {
          results.push({ x: nx, y: ny });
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
      if (this.state.ap <= 0 || actor.hasMoved) return null;
      const movePath = computeMovePath(this.state, actor, targetX, targetY, MOVE_RANGE);
      if (!movePath) return null;

      // Dry-run to detect if stepping out of a sniper ray exposes an enemy
      const simState = cloneValue(this.state);
      const simActor = simState.units.find((u) => u.id === actor.id)!;
      simActor.x = targetX;
      simActor.y = targetY;
      refreshSniperRays(simState);
      const friendlyFire = detectFriendlyFire(simState);

      let label = `移动至 (${targetX}, ${targetY}) · 消耗 1 AP`;
      if (friendlyFire) {
        const ffTag = this.hasShard('FRIENDLY_FIRE_AMP') ? ' +2 误伤增幅' : '';
        label += ` · 预计触发敌方误伤（命中${friendlyFire.victimName}${ffTag}）`;
      }

      return {
        skill: 'MOVE',
        actorId: actor.id,
        targetX,
        targetY,
        apCost: 1,
        apRefund: 0,
        movePath,
        friendlyFire,
        label,
      };
    }

    if (skill === 'INSIGHT') {
      if (actor.role !== 'OBSERVER' || actor.hasActed || !isInBounds(this.state, targetX, targetY)) {
        return null;
      }
      const tile = this.state.grid[targetY][targetX];
      const occupant = getUnitAt(this.state, targetX, targetY);

      if (
        this.hasShard('LUCID_ANCHOR') &&
        !this.state.lucidAnchorUsed &&
        tile === 'LUCID_BRIDGE' &&
        !(targetX === actor.x && targetY === actor.y) &&
        (!occupant || occupant.team === 'ALLY') &&
        this.state.units.some((u) => u.team === 'ALLY' && u.role === 'PUSHER')
      ) {
        return {
          skill: 'INSIGHT',
          actorId: actor.id,
          targetX,
          targetY,
          apCost: 0,
          apRefund: 0,
          previewTone: 'free',
          label: '清醒锚点 · 不消耗 AP，观测者与行者瞬间互换位置（本场限 1 次）',
        };
      }

      const dist = manhattan(actor.x, actor.y, targetX, targetY);
      if (dist < 1 || dist > INSIGHT_RANGE) {
        return null;
      }
      const canGain = this.state.ap < this.state.maxAp + MAX_BONUS_AP;
      if (tile === 'FAKE_RIFT') {
        return {
          skill: 'INSIGHT',
          actorId: actor.id,
          targetX,
          targetY,
          apCost: 0,
          apRefund: canGain ? 1 : 0,
          previewTone: 'free',
          label: canGain
            ? '免费 · +1 AP · 不消耗次数（可连用）· 化为清醒桥'
            : '免费 · 不消耗次数（可连用，AP 已达上限）· 化为清醒桥',
        };
      }
      if (occupant && occupant.team === 'ENEMY') {
        if (!occupant.isPhantom && this.state.ap <= 0) {
          return null;
        }
        const illusionReminder = this.hasUnresolvedIllusion() ? ' · 建议先拆穿幻觉' : '';
        if (occupant.anchored) {
          const shockNote = this.hasShard('SHATTER_AFTERSHOCK')
            ? '（余震 +1 伤/+1 AP）'
            : '';
          return {
            skill: 'INSIGHT',
            actorId: actor.id,
            targetX,
            targetY,
            apCost: 1,
            apRefund: this.hasShard('SHATTER_AFTERSHOCK') ? 1 : 0,
            previewTone: 'warn',
            label: `消耗 1 AP · 破除稳固并施加失焦${shockNote}（将结束本回合技能）${illusionReminder}`,
          };
        }
        if (occupant.role === 'REAL_ENEMY' || occupant.role === 'PHANTOM_ENEMY') {
          if (this.arePhantomTellsHidden() && this.state.ap > 0) {
            const riftReminder = countFakeRifts(this.state) > 0 ? ' · 建议先拆穿幻觉' : '';
            return {
              skill: 'INSIGHT',
              actorId: actor.id,
              targetX,
              targetY,
              apCost: occupant.isPhantom ? 0 : 1,
              apRefund: occupant.isPhantom && canGain ? 1 : 0,
              previewTone: 'neutral',
              label: `幻影：免费 +1 AP 且不消耗次数；实体：消耗 1 AP（将结束本回合技能）${riftReminder}`,
            };
          }
          if (occupant.isPhantom) {
            const refractNote = this.hasShard('REFRACT_INSIGHT') ? ' · 折光溅射相邻敌 1 伤' : '';
            return {
              skill: 'INSIGHT',
              actorId: actor.id,
              targetX,
              targetY,
              apCost: 0,
              apRefund: canGain ? 1 : 0,
              previewTone: 'free',
              label: canGain
                ? `免费 · +1 AP · 不消耗次数（可连用）${refractNote}`
                : `免费 · 不消耗次数（可连用，AP 已达上限）${refractNote}`,
            };
          }
          return {
            skill: 'INSIGHT',
            actorId: actor.id,
            targetX,
            targetY,
            apCost: 1,
            apRefund: 0,
            previewTone: 'warn',
            label: `消耗 1 AP · 施加失焦易伤（将结束本回合技能）${illusionReminder}`,
          };
        }
        return {
          skill: 'INSIGHT',
          actorId: actor.id,
          targetX,
          targetY,
          apCost: 1,
          apRefund: 0,
          previewTone: 'warn',
          label: `消耗 1 AP · 施加失焦易伤（将结束本回合技能）${illusionReminder}`,
        };
      }
      return null;
    }

    if (skill === 'PUSH') {
      if (this.state.ap <= 0 || actor.role !== 'PUSHER' || actor.hasActed) return null;
      const dist = manhattan(actor.x, actor.y, targetX, targetY);
      if (dist !== PUSH_RANGE) return null;
      const target = getUnitAt(this.state, targetX, targetY);
      if (!target || target.team !== 'ENEMY') return null;

      const dx = targetX - actor.x;
      const dy = targetY - actor.y;
      const maxSteps = this.hasShard('INERTIA_RESIDUE') ? 2 : 1;
      const symbiosisReduced =
        this.hasDepth('OBSESSION_SYMBIOSIS') && this.hasActivePhantom() && !target.isPhantom;
      const directBase = symbiosisReduced ? 0 : 1;

      const immuneToKnockback = Boolean(target.anchored);
      let curX = targetX;
      let curY = targetY;
      let blockedNoDamage = false;
      let blockedKind: 'OBSTACLE' | 'EDGE' | 'RIFT' | undefined;
      let collided = false;
      let collisionKind: 'UNIT' | undefined;
      let collidedUnitId: string | undefined;
      let collidedUnitName: string | undefined;
      let dominoUnitId: string | undefined;
      let dominoToX: number | undefined;
      let dominoToY: number | undefined;
      let breaksAnchor = false;
      let secondaryUnfocusedBonus = 0;
      let secondaryDamage = 0;
      let aftershockDamage = 0;

      if (!immuneToKnockback) {
        for (let step = 1; step <= maxSteps; step++) {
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
            collided = true;
            collisionKind = 'UNIT';
            collidedUnitId = behindUnit.id;
            collidedUnitName = behindUnit.name;
            breaksAnchor = Boolean(behindUnit.anchored);
            aftershockDamage =
              breaksAnchor && this.hasShard('SHATTER_AFTERSHOCK') ? 1 : 0;
            secondaryUnfocusedBonus = behindUnit.unfocused ? 1 : 0;
            secondaryDamage = 1 + secondaryUnfocusedBonus + aftershockDamage;

            if (this.hasShard('INERTIA_RESIDUE') && !behindUnit.anchored) {
              const dnx = nx + dx;
              const dny = ny + dy;
              if (
                isInBounds(this.state, dnx, dny) &&
                isTilePassable(this.state.grid[dny][dnx]) &&
                !getUnitAt(this.state, dnx, dny)
              ) {
                dominoUnitId = behindUnit.id;
                dominoToX = dnx;
                dominoToY = dny;
              }
            }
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
          }
        }
      }

      const knockbackSteps = Math.abs(curX - targetX) + Math.abs(curY - targetY);
      const baseTotal = collided ? directBase + 1 : directBase;
      const unfocusedBonus = baseTotal > 0 && target.unfocused ? 1 : 0;
      const totalDamage = baseTotal + unfocusedBonus;
      const willKillTarget = target.hp - totalDamage <= 0;

      // Exact dry-run simulation for friendly-fire prediction
      const simState = cloneValue(this.state);
      const simTarget = simState.units.find((u) => u.id === target.id)!;
      applyDamage(simTarget, baseTotal);
      if (knockbackSteps > 0) {
        const shiftX = curX - targetX;
        const shiftY = curY - targetY;
        simTarget.x = curX;
        simTarget.y = curY;
        const simIntent = simState.intents.find((it) => it.enemyId === simTarget.id);
        if (simIntent) {
          const aimDx = simIntent.targetX - simIntent.attackFromX;
          const aimDy = simIntent.targetY - simIntent.attackFromY;
          simIntent.movePath = [];
          simIntent.attackFromX = simTarget.x;
          simIntent.attackFromY = simTarget.y;
          if (simIntent.kind !== 'SNIPER_RAY') {
            simIntent.targetX = simTarget.x + aimDx + (shiftX * 0);
            simIntent.targetY = simTarget.y + aimDy + (shiftY * 0);
          }
        }
      }
      if (collided && collidedUnitId) {
        const simOther = simState.units.find((u) => u.id === collidedUnitId);
        if (simOther) {
          applyDamage(simOther, 1);
          if (simOther.anchored) {
            simOther.anchored = false;
            if (this.hasShard('SHATTER_AFTERSHOCK')) {
              simOther.hp -= 1;
            }
          }
          if (dominoUnitId && dominoToX !== undefined && dominoToY !== undefined && simOther.hp > 0) {
            simOther.x = dominoToX;
            simOther.y = dominoToY;
            const simOtherIntent = simState.intents.find((it) => it.enemyId === simOther.id);
            if (simOtherIntent) {
              const oAimDx = simOtherIntent.targetX - simOtherIntent.attackFromX;
              const oAimDy = simOtherIntent.targetY - simOtherIntent.attackFromY;
              simOtherIntent.movePath = [];
              simOtherIntent.attackFromX = simOther.x;
              simOtherIntent.attackFromY = simOther.y;
              if (simOtherIntent.kind !== 'SNIPER_RAY') {
                simOtherIntent.targetX = simOther.x + oAimDx;
                simOtherIntent.targetY = simOther.y + oAimDy;
              }
            }
          }
        }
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
      refreshSniperRays(simState);
      const friendlyFire = detectFriendlyFire(simState);
      const triggersFriendlyFire = Boolean(friendlyFire);

      const bonusTag = unfocusedBonus > 0 ? ' +1 失焦易伤' : '';
      const symTag = symbiosisReduced ? '（执念共生 -1）' : '';
      let label: string;
      if (immuneToKnockback) {
        label = `推撞 · 目标稳固，无法击退 · 造成 ${totalDamage} 伤${bonusTag}${symTag}${willKillTarget ? '（击杀）' : ''}`;
      } else if (collided && collidedUnitName) {
        const secBonus = secondaryUnfocusedBonus > 0 ? '（含 +1 易伤）' : '';
        const anchorTag = breaksAnchor
          ? aftershockDamage > 0
            ? '，震碎稳固（余震 +1 伤/+1 AP）'
            : '，震碎稳固'
          : '';
        const dominoTag = dominoUnitId ? '，多米诺击退' : '';
        label = `推撞互撞 · ${totalDamage} 伤${bonusTag}${symTag}${willKillTarget ? '（击杀）' : ''}，${collidedUnitName}受 ${secondaryDamage} 伤${secBonus}${anchorTag}${dominoTag}`;
      } else if (blockedNoDamage) {
        const blockText =
          blockedKind === 'EDGE' ? '站台边缘' : blockedKind === 'RIFT' ? '裂隙' : '掩体';
        const stepNote = knockbackSteps > 0 ? `击退 ${knockbackSteps} 格后` : '';
        label = `推撞 · ${totalDamage} 伤${bonusTag}${symTag}（${stepNote}${blockText}阻挡，无额外撞伤）${willKillTarget ? '（击杀）' : ''}`;
      } else {
        label = `推撞 · 造成 ${totalDamage} 点伤害并击退 ${knockbackSteps} 格${bonusTag}${symTag}${willKillTarget ? '（击杀）' : ''}`;
      }

      if (friendlyFire) {
        const ffAmp = this.hasShard('FRIENDLY_FIRE_AMP') ? ' +2 误伤增幅' : '';
        label += ` · 预计触发敌方误伤（命中${friendlyFire.victimName}${ffAmp}）`;
      }

      return {
        skill: 'PUSH',
        actorId: actor.id,
        targetX,
        targetY,
        apCost: 1,
        apRefund: 0,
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
          dominoUnitId,
          dominoToX,
          dominoToY,
          breaksAnchor,
          symbiosisReduced,
          aftershockDamage,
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
    if (!preview) {
      return { kind: 'INVALID', message: '无法移动到该格' };
    }
    this.historyStack.push(cloneValue(this.state));
    const unit = this.state.units.find((u) => u.id === unitId)!;
    unit.x = targetX;
    unit.y = targetY;
    unit.hasMoved = true;
    this.state.ap = Math.max(0, this.state.ap - 1);
    refreshSniperRays(this.state);
    return { kind: 'MOVE', x: targetX, y: targetY };
  }

  public executeInsight(unitId: string, targetX: number, targetY: number): ActionFeedbackEvent {
    const preview = this.previewAction(unitId, 'INSIGHT', targetX, targetY);
    if (!preview) {
      const actor = this.state.units.find((u) => u.id === unitId && u.team === 'ALLY');
      const occupant = isInBounds(this.state, targetX, targetY)
        ? getUnitAt(this.state, targetX, targetY)
        : undefined;
      if (
        actor &&
        actor.role === 'OBSERVER' &&
        !actor.hasActed &&
        manhattan(actor.x, actor.y, targetX, targetY) >= 1 &&
        manhattan(actor.x, actor.y, targetX, targetY) <= INSIGHT_RANGE &&
        this.state.ap <= 0 &&
        occupant &&
        occupant.team === 'ENEMY' &&
        !occupant.isPhantom
      ) {
        return { kind: 'INVALID', message: 'AP 不足，识破真实实体需要 1 AP' };
      }
      return { kind: 'INVALID', message: '无效的识破目标' };
    }
    this.historyStack.push(cloneValue(this.state));
    const actor = this.state.units.find((u) => u.id === unitId)!;
    const tile = this.state.grid[targetY][targetX];
    const target = getUnitAt(this.state, targetX, targetY);
    const apCap = this.state.maxAp + MAX_BONUS_AP;

    // LUCID_ANCHOR: once per battle, Insight on any LUCID_BRIDGE swaps Observer & Pusher (0 AP)
    if (
      this.hasShard('LUCID_ANCHOR') &&
      !this.state.lucidAnchorUsed &&
      tile === 'LUCID_BRIDGE' &&
      (!target || target.team === 'ALLY')
    ) {
      const pusher = this.state.units.find((u) => u.team === 'ALLY' && u.role === 'PUSHER');
      if (pusher) {
        const ax = actor.x;
        const ay = actor.y;
        actor.x = pusher.x;
        actor.y = pusher.y;
        pusher.x = ax;
        pusher.y = ay;
        this.state.lucidAnchorUsed = true;
        refreshSniperRays(this.state);
        return {
          kind: 'INSIGHT_SWAP',
          x: actor.x,
          y: actor.y,
          secondaryX: pusher.x,
          secondaryY: pusher.y,
          apGained: 0,
          message: '清醒锚点！观测者与行者瞬间互换位置',
          triggerJuice: true,
        };
      }
    }

    if (tile === 'FAKE_RIFT') {
      this.state.grid[targetY][targetX] = 'LUCID_BRIDGE';
      // Scheme A: 0 AP cost, directly gain +1 AP (up to maxAp + MAX_BONUS_AP); keeps hasActed false
      const prevAp = this.state.ap;
      this.state.ap = Math.min(apCap, this.state.ap + 1);
      const apGained = this.state.ap - prevAp;
      return {
        kind: 'INSIGHT_RIFT',
        x: targetX,
        y: targetY,
        apGained,
        message:
          apGained > 0
            ? '识破拟态裂隙！化为清醒桥 · 回复 +1 AP'
            : '识破拟态裂隙！化为清醒桥（AP 已达临时上限）',
        triggerJuice: true,
      };
    }

    if (target && target.team === 'ENEMY' && target.isPhantom) {
      this.state.units = this.state.units.filter((u) => u.id !== target.id);
      this.state.intents = this.state.intents.filter((it) => it.enemyId !== target.id);

      const splashHits: GridPos[] = [];
      if (this.hasShard('REFRACT_INSIGHT')) {
        for (const [dx, dy] of ORTHO_DIRS) {
          const sx = targetX + dx;
          const sy = targetY + dy;
          const neighbor = this.state.units.find(
            (u) => u.team === 'ENEMY' && !u.isPhantom && u.hp > 0 && u.x === sx && u.y === sy,
          );
          if (neighbor) {
            applyDamage(neighbor, 1);
            splashHits.push({ x: sx, y: sy });
          }
        }
        const aliveIds = new Set<string>();
        this.state.units = this.state.units.filter((u) => {
          if (u.hp > 0) {
            aliveIds.add(u.id);
            return true;
          }
          return false;
        });
        this.state.intents = this.state.intents.filter((it) => aliveIds.has(it.enemyId));
      }

      refreshSniperRays(this.state);
      evaluateStatus(this.state);
      // Scheme A: 0 AP cost, directly gain +1 AP (up to maxAp + MAX_BONUS_AP); keeps hasActed false
      const prevAp = this.state.ap;
      this.state.ap = Math.min(apCap, this.state.ap + 1);
      const apGained = this.state.ap - prevAp;
      const splashText = splashHits.length > 0 ? ` · 折光震伤 ${splashHits.length} 名敌人` : '';
      return {
        kind: 'INSIGHT_PHANTOM',
        x: targetX,
        y: targetY,
        apGained,
        splashHits: splashHits.length > 0 ? splashHits : undefined,
        message:
          apGained > 0
            ? `识破幻像空风衣！幻像消散 · 回复 +1 AP${splashText}`
            : `识破幻像空风衣！幻像消散（AP 已达临时上限）${splashText}`,
        triggerJuice: true,
      };
    }

    // Real enemy: spends 1 AP, marks acted, clears anchored (if any), and applies unfocused
    this.state.ap = Math.max(0, this.state.ap - 1);
    actor.hasActed = true;
    const brokeAnchor = Boolean(target?.anchored);
    let apGained = 0;
    let aftershockHit = false;
    if (target) {
      target.anchored = false;
      if (brokeAnchor && this.hasShard('SHATTER_AFTERSHOCK')) {
        // Apply shock damage before applying fresh unfocused so the mark is preserved
        target.hp -= 1;
        aftershockHit = true;
        const prevAp = this.state.ap;
        this.state.ap = Math.min(apCap, this.state.ap + 1);
        apGained = this.state.ap - prevAp;
      }
      if (target.hp > 0) {
        target.unfocused = true;
      } else {
        this.state.units = this.state.units.filter((u) => u.id !== target.id);
        this.state.intents = this.state.intents.filter((it) => it.enemyId !== target.id);
        refreshSniperRays(this.state);
        evaluateStatus(this.state);
      }
    }
    return {
      kind: 'INSIGHT_REAL',
      x: targetX,
      y: targetY,
      brokeAnchor,
      appliedUnfocused: Boolean(target && target.hp > 0),
      apGained,
      message: brokeAnchor
        ? aftershockHit
          ? `识破实体！解除稳固 · 余震 1 伤${apGained > 0 ? `并回复 +${apGained} AP` : ''}`
          : '识破实体！解除稳固并施加失焦易伤（下次受伤 +1）'
        : '识破实体！施加失焦易伤（下次受伤 +1）',
      triggerJuice: true,
    };
  }

  public executePush(unitId: string, targetX: number, targetY: number): ActionFeedbackEvent {
    const preview = this.previewAction(unitId, 'PUSH', targetX, targetY);
    if (!preview || !preview.pushResult) {
      return { kind: 'INVALID', message: '无法推撞该格' };
    }
    this.historyStack.push(cloneValue(this.state));
    const actor = this.state.units.find((u) => u.id === unitId)!;
    const target = getUnitAt(this.state, targetX, targetY)!;
    const pr = preview.pushResult;
    const apCap = this.state.maxAp + MAX_BONUS_AP;

    this.state.ap = Math.max(0, this.state.ap - 1);
    actor.hasActed = true;

    const directBase = pr.symbiosisReduced ? 0 : 1;
    applyDamage(target, pr.collided ? directBase + 1 : directBase);

    if (pr.knockbackSteps > 0) {
      target.x = pr.knockbackX;
      target.y = pr.knockbackY;
      // Shift enemy's locked intent along knockback vector, preserving relative aim direction
      const intent = this.state.intents.find((it) => it.enemyId === target.id);
      if (intent) {
        const aimDx = intent.targetX - intent.attackFromX;
        const aimDy = intent.targetY - intent.attackFromY;
        intent.movePath = [];
        intent.attackFromX = target.x;
        intent.attackFromY = target.y;
        if (intent.kind !== 'SNIPER_RAY') {
          intent.targetX = target.x + aimDx;
          intent.targetY = target.y + aimDy;
        }
      }
    }

    let brokeAnchor = false;
    let apGained = 0;
    if (pr.collided && pr.collidedUnitId) {
      const other = this.state.units.find((u) => u.id === pr.collidedUnitId);
      if (other) {
        applyDamage(other, 1);
        if (other.anchored) {
          other.anchored = false;
          brokeAnchor = true;
          if (this.hasShard('SHATTER_AFTERSHOCK')) {
            other.hp -= 1;
            const prevAp = this.state.ap;
            this.state.ap = Math.min(apCap, this.state.ap + 1);
            apGained = this.state.ap - prevAp;
          }
        }
        if (
          pr.dominoUnitId &&
          pr.dominoToX !== undefined &&
          pr.dominoToY !== undefined &&
          other.hp > 0
        ) {
          other.x = pr.dominoToX;
          other.y = pr.dominoToY;
          const otherIntent = this.state.intents.find((it) => it.enemyId === other.id);
          if (otherIntent) {
            const oAimDx = otherIntent.targetX - otherIntent.attackFromX;
            const oAimDy = otherIntent.targetY - otherIntent.attackFromY;
            otherIntent.movePath = [];
            otherIntent.attackFromX = other.x;
            otherIntent.attackFromY = other.y;
            if (otherIntent.kind !== 'SNIPER_RAY') {
              otherIntent.targetX = other.x + oAimDx;
              otherIntent.targetY = other.y + oAimDy;
            }
          }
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

    refreshSniperRays(this.state);
    evaluateStatus(this.state);

    if (pr.collided) {
      const anchorSuffix = brokeAnchor
        ? apGained > 0
          ? ` · 稳固震碎（余震 +1 伤/+${apGained} AP）`
          : ' · 稳固已震碎'
        : '';
      const dominoSuffix = pr.dominoUnitId ? ' · 多米诺击退' : '';
      return {
        kind: 'PUSH_COLLISION',
        x: targetX,
        y: targetY,
        secondaryX: pr.knockbackX,
        secondaryY: pr.knockbackY,
        brokeAnchor,
        apGained,
        message: pr.willKillTarget
          ? `互撞重击！造成 ${pr.totalDamage} 点伤害并击破${anchorSuffix}${dominoSuffix}`
          : `触发互撞！造成 ${pr.totalDamage} 点伤害${anchorSuffix}${dominoSuffix}`,
        triggerJuice: true,
      };
    }

    if (pr.immuneToKnockback) {
      return {
        kind: 'PUSH_HIT',
        x: targetX,
        y: targetY,
        apGained: 0,
        message: `目标稳固，未击退 · 造成 ${pr.totalDamage} 点伤害${pr.symbiosisReduced ? '（执念共生 -1）' : ''}`,
        triggerJuice: true,
      };
    }

    if (pr.blockedNoDamage) {
      return {
        kind: 'PUSH_HIT',
        x: pr.knockbackX,
        y: pr.knockbackY,
        apGained: 0,
        message: `被地形阻挡（无额外撞伤）· 造成 ${pr.totalDamage} 点伤害${pr.symbiosisReduced ? '（执念共生 -1）' : ''}`,
        triggerJuice: true,
      };
    }

    return {
      kind: 'PUSH_HIT',
      x: pr.knockbackX,
      y: pr.knockbackY,
      apGained: 0,
      message: pr.willKillTarget
        ? `推撞击破目标（${pr.totalDamage} 伤）`
        : `推撞造成 ${pr.totalDamage} 点伤害并击退 ${pr.knockbackSteps} 格${pr.symbiosisReduced ? '（执念共生 -1）' : ''}`,
      triggerJuice: true,
    };
  }

  public endTurn(): ActionFeedbackEvent {
    if (this.state.status !== 'PLAYING') {
      return { kind: 'INVALID', message: '本局已结束' };
    }
    this.historyStack.push(cloneValue(this.state));

    const intentSnapshot = [...this.state.intents];
    const friendlyFireHits: GridPos[] = [];
    const turnSteps: EnemyTurnStep[] = [];
    const ffBonus = this.hasShard('FRIENDLY_FIRE_AMP') ? 2 : 0;

    // Pass 1: Resolve MELEE & SNIPER_RAY attacks (friendly fire enabled on ANY unit)
    for (const intent of intentSnapshot) {
      if (intent.kind !== 'MELEE' && intent.kind !== 'SNIPER_RAY') continue;
      const enemy = this.state.units.find((u) => u.id === intent.enemyId);
      if (!enemy) continue;

      const fromX = enemy.x;
      const fromY = enemy.y;
      for (const step of intent.movePath) {
        if (!isInBounds(this.state, step.x, step.y)) break;
        if (!isTilePassable(this.state.grid[step.y][step.x])) break;
        if (getUnitAt(this.state, step.x, step.y)) break;
        enemy.x = step.x;
        enemy.y = step.y;
      }
      const toX = enemy.x;
      const toY = enemy.y;

      if (intent.kind === 'MELEE') {
        if (manhattan(toX, toY, intent.targetX, intent.targetY) === 1) {
          const victim = getUnitAt(this.state, intent.targetX, intent.targetY);
          if (victim) {
            const dmg = victim.team === 'ENEMY' ? intent.damage + ffBonus : intent.damage;
            const res = applyDamage(victim, dmg);
            if (victim.team === 'ENEMY') {
              friendlyFireHits.push({ x: victim.x, y: victim.y });
            }
            if (res.dealt > 0) {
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

        if (ray.hitUnitId) {
          const victim = this.state.units.find((u) => u.hp > 0 && u.id === ray.hitUnitId);
          if (victim) {
            const dmg = victim.team === 'ENEMY' ? intent.damage + ffBonus : intent.damage;
            const res = applyDamage(victim, dmg);
            hitUnitId = victim.id;
            hitX = victim.x;
            hitY = victim.y;
            damageDealt = res.dealt;
            isFriendlyFire = victim.team === 'ENEMY';
            targetKilled = victim.hp <= 0;
            if (victim.team === 'ENEMY') {
              friendlyFireHits.push({ x: victim.x, y: victim.y });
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
        });
      }

      // Clean up defeated units mid-sequence so dead units stop blocking or acting
      this.state.units = this.state.units.filter((u) => u.hp > 0);
    }

    // Pass 2: Resolve Weaver spawns (FAKE_RIFT or PHANTOM_ENEMY)
    let spawnSeq = 1;
    const spawnedRifts: GridPos[] = [];
    for (const intent of intentSnapshot) {
      if (intent.kind !== 'WEAVER_RIFT' && intent.kind !== 'WEAVER_PHANTOM') continue;
      const enemy = this.state.units.find((u) => u.id === intent.enemyId);
      if (!enemy) continue;

      const fromX = enemy.x;
      const fromY = enemy.y;
      for (const step of intent.movePath) {
        if (!isInBounds(this.state, step.x, step.y)) break;
        if (!isTilePassable(this.state.grid[step.y][step.x])) break;
        if (getUnitAt(this.state, step.x, step.y)) break;
        enemy.x = step.x;
        enemy.y = step.y;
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

    evaluateStatus(this.state);

    if (this.state.status === 'PLAYING') {
      // EDGE_UNFOCUS: outer-ring random empty STONE degrades into FAKE_RIFT
      if (this.hasDepth('EDGE_UNFOCUS')) {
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

      this.state.turn += 1;
      this.state.ap = this.state.maxAp;
      for (const unit of this.state.units) {
        if (unit.team === 'ALLY') {
          unit.hasMoved = false;
          unit.hasActed = false;
        }
      }
      this.state.intents = computeEnemyIntents(this.state);
      const ffMsg =
        friendlyFireHits.length > 0
          ? `敌方误伤生效${ffBonus > 0 ? '（+2 增幅）' : ''}！`
          : '';
      const edgeMsg = this.hasDepth('EDGE_UNFOCUS') && spawnedRifts.length > 0 ? ' · 边缘裂隙扩散' : '';
      const flickerMsg = this.arePhantomTellsHidden() ? ' · 路灯频闪，幻影隐去破绽' : '';
      return {
        kind: 'END_TURN',
        friendlyFireHits,
        spawnedRifts: spawnedRifts.length > 0 ? spawnedRifts : undefined,
        turnSteps,
        triggerJuice: friendlyFireHits.length > 0,
        message: `${ffMsg}第 ${this.state.turn} 回合开始${edgeMsg}${flickerMsg}`,
      };
    }

    this.state.intents = [];
    return {
      kind: 'END_TURN',
      friendlyFireHits,
      spawnedRifts: spawnedRifts.length > 0 ? spawnedRifts : undefined,
      turnSteps,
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

    if (this.hasDepth('OVERLOAD_UNDO') && this.battleUndoCount >= 3) {
      const emptyStone: GridPos[] = [];
      for (let y = 0; y < this.state.height; y++) {
        for (let x = 0; x < this.state.width; x++) {
          if (this.state.grid[y][x] === 'STONE' && !getUnitAt(this.state, x, y)) {
            emptyStone.push({ x, y });
          }
        }
      }
      if (emptyStone.length > 0) {
        const step = lcgStep(this.overloadRngState);
        this.overloadRngState = step.nextSeed;
        const cell = emptyStone[Math.floor(step.value * emptyStone.length)];
        this.state.grid[cell.y][cell.x] = 'FAKE_RIFT';
        return {
          kind: 'UNDO',
          x: cell.x,
          y: cell.y,
          spawnedRifts: [{ x: cell.x, y: cell.y }],
          message: `过载回溯！第 ${this.battleUndoCount} 次回溯滋生 1 格拟态裂隙`,
          triggerJuice: true,
        };
      }
    }

    return {
      kind: 'UNDO',
      message: '清醒回溯完成',
    };
  }

  public reset(): ActionFeedbackEvent {
    this.state = createInitialState(this.stageConfig, this.rules);
    this.historyStack = [];
    this.battleUndoCount = 0;
    this.overloadRngState = ((this.rules.seed ?? 104729) ^ 0x9e3779b9) >>> 0;
    return {
      kind: 'RESET',
      message: '已重塑本局',
    };
  }
}
