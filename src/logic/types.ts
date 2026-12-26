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

export type MemoryShardId =
  | 'INERTIA_RESIDUE'
  | 'REFRACT_INSIGHT'
  | 'SHATTER_AFTERSHOCK'
  | 'FRIENDLY_FIRE_AMP'
  | 'FIRST_MOVER'
  | 'LUCID_ANCHOR';

export type DepthModifierId =
  | 'FLICKER_LAMPS'
  | 'EDGE_UNFOCUS'
  | 'OBSESSION_SYMBIOSIS'
  | 'PHANTOM_PROLIFERATION'
  | 'OVERLOAD_UNDO';

export interface BattleRules {
  shards: MemoryShardId[];
  depths: DepthModifierId[];
  seed?: number;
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
  lucidAnchorUsed: boolean;
  rngState: number;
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
  knockbackSteps: number;
  immuneToKnockback: boolean;
  blockedNoDamage: boolean;
  blockedKind?: 'OBSTACLE' | 'EDGE' | 'RIFT';
  collided: boolean;
  collisionKind?: 'UNIT';
  collidedUnitId?: string;
  dominoUnitId?: string;
  dominoToX?: number;
  dominoToY?: number;
  breaksAnchor: boolean;
  symbiosisReduced?: boolean;
  aftershockDamage?: number;
  unfocusedBonus: number;
  secondaryUnfocusedBonus: number;
  totalDamage: number;
  secondaryDamage: number;
  willKillTarget: boolean;
  triggersFriendlyFire: boolean;
  friendlyFire?: FriendlyFirePreview;
}

export type PreviewTone = 'neutral' | 'free' | 'warn';

export interface ActionPreview {
  skill: SkillType;
  actorId: string;
  targetX: number;
  targetY: number;
  apCost: number;
  apRefund: number;
  label: string;
  previewTone?: PreviewTone;
  movePath?: GridPos[];
  pushResult?: PushPreviewResult;
  friendlyFire?: FriendlyFirePreview;
}

export interface EnemyTurnStep {
  enemyId: string;
  kind: EnemyIntentKind;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  targetX: number;
  targetY: number;
  rayEndX?: number;
  rayEndY?: number;
  hitUnitId?: string;
  hitX?: number;
  hitY?: number;
  damageDealt: number;
  isFriendlyFire: boolean;
  targetKilled?: boolean;
  spawnedKind?: 'FAKE_RIFT' | 'PHANTOM_ENEMY';
}

export type ActionFeedbackKind =
  | 'MOVE'
  | 'INSIGHT_RIFT'
  | 'INSIGHT_PHANTOM'
  | 'INSIGHT_REAL'
  | 'INSIGHT_SWAP'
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
  splashHits?: GridPos[];
  spawnedRifts?: GridPos[];
  friendlyFireHits?: GridPos[];
  turnSteps?: EnemyTurnStep[];
}
