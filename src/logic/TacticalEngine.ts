import type {
  ActionFeedbackEvent,
  ActionPreview,
  EnemyIntent,
  FriendlyFirePreview,
  GameState,
  GridPos,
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
      name: '重锚体',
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
      name: '回声射手',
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
      name: '执念体',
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
      name: '执念体',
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
      name: '织梦者',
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
      name: '重锚体',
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
      name: '回声射手',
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
      // Shares display name with real shade so player deduces truth via fake shadow
      id: 'enemy-phantom-1',
      name: '执念体',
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
      name: '重锚体',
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
      name: '回声射手',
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
      name: '执念体',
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
      name: '执念体',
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
      name: '织梦者',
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
      name: '重锚体',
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
      name: '回声射手',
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
      name: '执念体',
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

function createInitialState(config: StageConfig): GameState {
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

  const state: GameState = {
    width: config.width,
    height: config.height,
    grid,
    units: cloneValue(config.units),
    turn: 1,
    ap: config.maxAp,
    maxAp: config.maxAp,
    intents: [],
    status: 'PLAYING',
  };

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
  private state: GameState;
  private historyStack: GameState[] = [];

  constructor(config: StageConfig = DEFAULT_STATION_STAGE) {
    this.stageConfig = cloneValue(config);
    this.state = createInitialState(this.stageConfig);
  }

  public loadStage(config: StageConfig): void {
    this.stageConfig = cloneValue(config);
    this.state = createInitialState(this.stageConfig);
    this.historyStack = [];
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
      const results: GridPos[] = [];
      for (let y = 0; y < this.state.height; y++) {
        for (let x = 0; x < this.state.width; x++) {
          const dist = manhattan(unit.x, unit.y, x, y);
          if (dist < 1 || dist > INSIGHT_RANGE) continue;
          const tile = this.state.grid[y][x];
          const occupant = getUnitAt(this.state, x, y);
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
        label += ` · 预计触发敌方误伤（命中${friendlyFire.victimName}）`;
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
      if (actor.role !== 'OBSERVER' || actor.hasActed) return null;
      const dist = manhattan(actor.x, actor.y, targetX, targetY);
      if (dist < 1 || dist > INSIGHT_RANGE || !isInBounds(this.state, targetX, targetY)) {
        return null;
      }
      const canGain = this.state.ap < this.state.maxAp + MAX_BONUS_AP;
      const tile = this.state.grid[targetY][targetX];
      const occupant = getUnitAt(this.state, targetX, targetY);
      if (tile === 'FAKE_RIFT') {
        return {
          skill: 'INSIGHT',
          actorId: actor.id,
          targetX,
          targetY,
          apCost: 0,
          apRefund: canGain ? 1 : 0,
          label: canGain
            ? '识破拟态裂隙 · 不消耗 AP，化为清醒桥并回复 +1 AP'
            : '识破拟态裂隙 · 不消耗 AP，化为清醒桥（AP 已达临时上限）',
        };
      }
      if (occupant && occupant.team === 'ENEMY') {
        if (!occupant.isPhantom && this.state.ap <= 0) {
          return null;
        }
        if (occupant.anchored) {
          return {
            skill: 'INSIGHT',
            actorId: actor.id,
            targetX,
            targetY,
            apCost: 1,
            apRefund: 0,
            label: '识破重锚体 · 消耗 1 AP，解除稳固并施加失焦易伤（下次受伤 +1）',
          };
        }
        if (occupant.role === 'REAL_ENEMY' || occupant.role === 'PHANTOM_ENEMY') {
          if (this.state.ap <= 0) {
            return {
              skill: 'INSIGHT',
              actorId: actor.id,
              targetX,
              targetY,
              apCost: 0,
              apRefund: canGain ? 1 : 0,
              label: canGain
                ? '识破错影幻像 · 不消耗 AP，幻影消散并回复 +1 AP'
                : '识破错影幻像 · 不消耗 AP，幻影消散（AP 已达临时上限）',
            };
          }
          // Non-spoiler preview when player has AP: encourages deducing from the shadow tell
          return {
            skill: 'INSIGHT',
            actorId: actor.id,
            targetX,
            targetY,
            apCost: occupant.isPhantom ? 0 : 1,
            apRefund: occupant.isPhantom && canGain ? 1 : 0,
            label:
              '识破目标 · 幻影不耗 AP 并回复 +1 AP；实体消耗 1 AP 并挂失焦易伤（下次受伤 +1）',
          };
        }
        return {
          skill: 'INSIGHT',
          actorId: actor.id,
          targetX,
          targetY,
          apCost: 1,
          apRefund: 0,
          label: '识破目标 · 消耗 1 AP，施加失焦易伤（下次受伤 +1）',
        };
      }
      return null;
    }

    if (skill === 'PUSH') {
      if (actor.role !== 'PUSHER' || actor.hasActed) return null;
      const dist = manhattan(actor.x, actor.y, targetX, targetY);
      if (dist !== PUSH_RANGE) return null;
      const target = getUnitAt(this.state, targetX, targetY);
      if (!target || target.team !== 'ENEMY') return null;

      const dx = targetX - actor.x;
      const dy = targetY - actor.y;
      const kx = targetX + dx;
      const ky = targetY + dy;

      const unfocusedBonus = target.unfocused ? 1 : 0;
      let immuneToKnockback = Boolean(target.anchored);
      let blockedNoDamage = false;
      let blockedKind: 'OBSTACLE' | 'EDGE' | 'RIFT' | undefined;
      let collided = false;
      let collisionKind: 'UNIT' | undefined;
      let collidedUnitId: string | undefined;
      let collidedUnitName: string | undefined;
      let breaksAnchor = false;
      let secondaryUnfocusedBonus = 0;
      let secondaryDamage = 0;

      if (!immuneToKnockback) {
        if (!isInBounds(this.state, kx, ky)) {
          blockedNoDamage = true;
          blockedKind = 'EDGE';
        } else {
          const behindTile = this.state.grid[ky][kx];
          const behindUnit = getUnitAt(this.state, kx, ky);
          if (behindUnit) {
            collided = true;
            collisionKind = 'UNIT';
            collidedUnitId = behindUnit.id;
            collidedUnitName = behindUnit.name;
            breaksAnchor = Boolean(behindUnit.anchored);
            secondaryUnfocusedBonus = behindUnit.unfocused ? 1 : 0;
            secondaryDamage = 1 + secondaryUnfocusedBonus;
          } else if (behindTile === 'OBSTACLE') {
            blockedNoDamage = true;
            blockedKind = 'OBSTACLE';
          } else if (behindTile === 'FAKE_RIFT') {
            blockedNoDamage = true;
            blockedKind = 'RIFT';
          }
        }
      }

      const baseTotal = collided ? 2 : 1;
      const totalDamage = baseTotal + unfocusedBonus;
      const willKillTarget = target.hp - totalDamage <= 0;

      // Exact dry-run simulation for friendly-fire prediction
      const simState = cloneValue(this.state);
      const simTarget = simState.units.find((u) => u.id === target.id)!;
      applyDamage(simTarget, baseTotal);
      if (collided && collidedUnitId) {
        const simOther = simState.units.find((u) => u.id === collidedUnitId);
        if (simOther) {
          applyDamage(simOther, 1);
          if (simOther.anchored) simOther.anchored = false;
        }
      } else if (!immuneToKnockback && !blockedNoDamage) {
        simTarget.x = kx;
        simTarget.y = ky;
        const simIntent = simState.intents.find((it) => it.enemyId === simTarget.id);
        if (simIntent) {
          const aimDx = simIntent.targetX - simIntent.attackFromX;
          const aimDy = simIntent.targetY - simIntent.attackFromY;
          simIntent.movePath = [];
          simIntent.attackFromX = simTarget.x;
          simIntent.attackFromY = simTarget.y;
          if (simIntent.kind !== 'SNIPER_RAY') {
            simIntent.targetX = simTarget.x + aimDx;
            simIntent.targetY = simTarget.y + aimDy;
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
      let label: string;
      if (immuneToKnockback) {
        label = `推撞 · 目标稳固，无法击退 · 造成 ${totalDamage} 伤${bonusTag}${willKillTarget ? '（击杀）' : ''}`;
      } else if (collided && collidedUnitName) {
        const secBonus = secondaryUnfocusedBonus > 0 ? '（含 +1 失焦易伤）' : '';
        const anchorTag = breaksAnchor ? '，震碎稳固' : '';
        label = `推撞互撞 · 伤害 2${bonusTag}=${totalDamage}${willKillTarget ? '（击杀）' : ''}，${collidedUnitName}受 ${secondaryDamage} 伤${secBonus}${anchorTag}`;
      } else if (blockedNoDamage) {
        const blockText =
          blockedKind === 'EDGE' ? '站台边缘' : blockedKind === 'RIFT' ? '裂隙' : '掩体';
        label = `推撞 · ${totalDamage} 伤${bonusTag}（${blockText}阻挡，无额外撞伤）${willKillTarget ? '（击杀）' : ''}`;
      } else {
        label = `推撞 · 造成 ${totalDamage} 点伤害并击退 1 格${bonusTag}${willKillTarget ? '（击杀）' : ''}`;
      }

      if (friendlyFire) {
        label += ` · 预计触发敌方误伤（命中${friendlyFire.victimName}）`;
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
          knockbackX: kx,
          knockbackY: ky,
          immuneToKnockback,
          blockedNoDamage,
          blockedKind,
          collided,
          collisionKind,
          collidedUnitId,
          breaksAnchor,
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
      refreshSniperRays(this.state);
      evaluateStatus(this.state);
      // Scheme A: 0 AP cost, directly gain +1 AP (up to maxAp + MAX_BONUS_AP); keeps hasActed false
      const prevAp = this.state.ap;
      this.state.ap = Math.min(apCap, this.state.ap + 1);
      const apGained = this.state.ap - prevAp;
      return {
        kind: 'INSIGHT_PHANTOM',
        x: targetX,
        y: targetY,
        apGained,
        message:
          apGained > 0
            ? '识破错影幻像！幻影消散 · 回复 +1 AP'
            : '识破错影幻像！幻影消散（AP 已达临时上限）',
        triggerJuice: true,
      };
    }

    // Real enemy: spends 1 AP, marks acted, clears anchored (if any), and applies unfocused
    this.state.ap = Math.max(0, this.state.ap - 1);
    actor.hasActed = true;
    const brokeAnchor = Boolean(target?.anchored);
    if (target) {
      target.anchored = false;
      target.unfocused = true;
    }
    return {
      kind: 'INSIGHT_REAL',
      x: targetX,
      y: targetY,
      brokeAnchor,
      appliedUnfocused: true,
      apGained: 0,
      message: brokeAnchor
        ? '识破实体！解除稳固并施加失焦易伤（下次受伤 +1）'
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

    this.state.ap = Math.max(0, this.state.ap - 1);
    actor.hasActed = true;

    applyDamage(target, pr.collided ? 2 : 1);
    let brokeAnchor = false;
    if (pr.collided && pr.collidedUnitId) {
      const other = this.state.units.find((u) => u.id === pr.collidedUnitId);
      if (other) {
        applyDamage(other, 1);
        if (other.anchored) {
          other.anchored = false;
          brokeAnchor = true;
        }
      }
    } else if (!pr.immuneToKnockback && !pr.blockedNoDamage) {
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
      const anchorSuffix = brokeAnchor ? ' · 稳固已震碎' : '';
      return {
        kind: 'PUSH_COLLISION',
        x: targetX,
        y: targetY,
        secondaryX: pr.knockbackX,
        secondaryY: pr.knockbackY,
        brokeAnchor,
        message: pr.willKillTarget
          ? `互撞重击！造成 ${pr.totalDamage} 点伤害并击破${anchorSuffix}`
          : `触发互撞！造成 ${pr.totalDamage} 点伤害${anchorSuffix}`,
        triggerJuice: true,
      };
    }

    if (pr.immuneToKnockback) {
      return {
        kind: 'PUSH_HIT',
        x: targetX,
        y: targetY,
        message: `目标稳固，未击退 · 造成 ${pr.totalDamage} 点伤害`,
        triggerJuice: true,
      };
    }

    if (pr.blockedNoDamage) {
      return {
        kind: 'PUSH_HIT',
        x: targetX,
        y: targetY,
        message: `被地形阻挡（无额外撞伤）· 造成 ${pr.totalDamage} 点伤害`,
        triggerJuice: true,
      };
    }

    return {
      kind: 'PUSH_HIT',
      x: pr.knockbackX,
      y: pr.knockbackY,
      message: pr.willKillTarget
        ? `推撞击破目标（${pr.totalDamage} 伤）`
        : `推撞造成 ${pr.totalDamage} 点伤害并击退 1 格`,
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

    // Pass 1: Resolve MELEE & SNIPER_RAY attacks (friendly fire enabled on ANY unit)
    for (const intent of intentSnapshot) {
      if (intent.kind !== 'MELEE' && intent.kind !== 'SNIPER_RAY') continue;
      const enemy = this.state.units.find((u) => u.id === intent.enemyId);
      if (!enemy) continue;

      for (const step of intent.movePath) {
        if (!isInBounds(this.state, step.x, step.y)) break;
        if (!isTilePassable(this.state.grid[step.y][step.x])) break;
        if (getUnitAt(this.state, step.x, step.y)) break;
        enemy.x = step.x;
        enemy.y = step.y;
      }

      if (intent.kind === 'MELEE') {
        if (manhattan(enemy.x, enemy.y, intent.targetX, intent.targetY) === 1) {
          const victim = getUnitAt(this.state, intent.targetX, intent.targetY);
          if (victim) {
            applyDamage(victim, intent.damage);
            if (victim.team === 'ENEMY') {
              friendlyFireHits.push({ x: victim.x, y: victim.y });
            }
          }
        }
      } else {
        const ray = traceSniperRay(
          this.state,
          enemy.x,
          enemy.y,
          intent.rayDx ?? 0,
          intent.rayDy ?? 0,
          enemy.id,
        );
        if (ray.hitUnitId) {
          const victim = this.state.units.find((u) => u.hp > 0 && u.id === ray.hitUnitId);
          if (victim) {
            applyDamage(victim, intent.damage);
            if (victim.team === 'ENEMY') {
              friendlyFireHits.push({ x: victim.x, y: victim.y });
            }
          }
        }
      }

      // Clean up defeated units mid-sequence so dead units stop blocking or acting
      this.state.units = this.state.units.filter((u) => u.hp > 0);
    }

    // Pass 2: Resolve Weaver spawns (FAKE_RIFT or PHANTOM_ENEMY)
    let spawnSeq = 1;
    for (const intent of intentSnapshot) {
      if (intent.kind !== 'WEAVER_RIFT' && intent.kind !== 'WEAVER_PHANTOM') continue;
      const enemy = this.state.units.find((u) => u.id === intent.enemyId);
      if (!enemy) continue;

      for (const step of intent.movePath) {
        if (!isInBounds(this.state, step.x, step.y)) break;
        if (!isTilePassable(this.state.grid[step.y][step.x])) break;
        if (getUnitAt(this.state, step.x, step.y)) break;
        enemy.x = step.x;
        enemy.y = step.y;
      }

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
          }
        } else {
          if (
            isTilePassable(this.state.grid[intent.targetY][intent.targetX]) &&
            countPhantoms(this.state) < WEAVER_MAX_PHANTOMS
          ) {
            this.state.units.push({
              id: `enemy-phantom-w${this.state.turn}-${spawnSeq++}`,
              name: '执念体',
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
          }
        }
      }
    }

    evaluateStatus(this.state);

    if (this.state.status === 'PLAYING') {
      this.state.turn += 1;
      this.state.ap = this.state.maxAp;
      for (const unit of this.state.units) {
        if (unit.team === 'ALLY') {
          unit.hasMoved = false;
          unit.hasActed = false;
        }
      }
      this.state.intents = computeEnemyIntents(this.state);
      return {
        kind: 'END_TURN',
        friendlyFireHits,
        triggerJuice: friendlyFireHits.length > 0,
        message:
          friendlyFireHits.length > 0
            ? `敌方误伤生效！第 ${this.state.turn} 回合开始`
            : `第 ${this.state.turn} 回合开始 · 行动点已恢复`,
      };
    }

    this.state.intents = [];
    return {
      kind: 'END_TURN',
      friendlyFireHits,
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
    return {
      kind: 'UNDO',
      message: '清醒回溯完成',
    };
  }

  public reset(): ActionFeedbackEvent {
    this.state = createInitialState(this.stageConfig);
    this.historyStack = [];
    return {
      kind: 'RESET',
      message: '已重塑本局',
    };
  }
}
