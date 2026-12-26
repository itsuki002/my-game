export type TileType = 'STONE' | 'OBSTACLE' | 'FAKE_RIFT' | 'LUCID_BRIDGE';

export type Team = 'ALLY' | 'ENEMY';

export type UnitRole =
  | 'OBSERVER'
  | 'PUSHER'
  | 'REAL_ENEMY'
  | 'PHANTOM_ENEMY'
  | 'ANCHOR_ENEMY'
  | 'WEAVER_ENEMY'
  | 'SNIPER_ENEMY';

export type GameStatus = 'PLAYING' | 'VICTORY' | 'DEFEAT';

export type SkillType = 'MOVE' | 'INSIGHT' | 'PUSH';

export type EnemyIntentKind = 'MELEE' | 'SNIPER_RAY' | 'WEAVER_RIFT' | 'WEAVER_PHANTOM';

export interface GridPos {
  x: number;
  y: number;
}

export interface Unit {
  id: string;
  name: string;
  team: Team;
  role: UnitRole;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  isPhantom: boolean;
  hasMoved: boolean;
  hasActed: boolean;
  anchored?: boolean;
  unfocused?: boolean;
}

export interface EnemyIntent {
  enemyId: string;
  kind: EnemyIntentKind;
  movePath: GridPos[];
  attackFromX: number;
  attackFromY: number;
  targetX: number;
  targetY: number;
  damage: number;
  rayDx?: number;
  rayDy?: number;
  rayPath?: GridPos[];
  hitUnitId?: string;
}

export interface FriendlyFirePreview {
  attackerId: string;
  victimId: string;
  victimName: string;
  victimX: number;
  victimY: number;
  rayFromX?: number;
  rayFromY?: number;
}

export interface GameState {
  width: number;
  height: number;
  grid: TileType[][];
  units: Unit[];
  turn: number;
  ap: number;
  maxAp: number;
  intents: EnemyIntent[];
  status: GameStatus;
}

export interface StageConfig {
  width: number;
  height: number;
  maxAp: number;
  obstacles: Array<[number, number]>;
  fakeRifts: Array<[number, number]>;
  units: Unit[];
}

export interface PushPreviewResult {
  dx: number;
  dy: number;
  knockbackX: number;
  knockbackY: number;
  immuneToKnockback: boolean;
  blockedNoDamage: boolean;
  blockedKind?: 'OBSTACLE' | 'EDGE' | 'RIFT';
  collided: boolean;
  collisionKind?: 'UNIT';
  collidedUnitId?: string;
  breaksAnchor: boolean;
  unfocusedBonus: number;
  secondaryUnfocusedBonus: number;
  totalDamage: number;
  secondaryDamage: number;
  willKillTarget: boolean;
  triggersFriendlyFire: boolean;
  friendlyFire?: FriendlyFirePreview;
}

export interface ActionPreview {
  skill: SkillType;
  actorId: string;
  targetX: number;
  targetY: number;
  apCost: number;
  apRefund: number;
  label: string;
  movePath?: GridPos[];
  pushResult?: PushPreviewResult;
  friendlyFire?: FriendlyFirePreview;
}

export type ActionFeedbackKind =
  | 'MOVE'
  | 'INSIGHT_RIFT'
  | 'INSIGHT_PHANTOM'
  | 'INSIGHT_REAL'
  | 'PUSH_HIT'
  | 'PUSH_COLLISION'
  | 'END_TURN'
  | 'UNDO'
  | 'RESET'
  | 'INVALID';

export interface ActionFeedbackEvent {
  kind: ActionFeedbackKind;
  x?: number;
  y?: number;
  secondaryX?: number;
  secondaryY?: number;
  message?: string;
  triggerJuice?: boolean;
  brokeAnchor?: boolean;
  appliedUnfocused?: boolean;
  apGained?: number;
  friendlyFireHits?: GridPos[];
}
