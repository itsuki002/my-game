export type TileType = 'STONE' | 'OBSTACLE' | 'FAKE_RIFT' | 'LUCID_BRIDGE';

export type Team = 'ALLY' | 'ENEMY';

export type UnitRole =
  | 'OBSERVER'
  | 'PUSHER'
  | 'REAL_ENEMY'
  | 'PHANTOM_ENEMY'
  | 'ANCHOR_ENEMY'
  | 'WEAVER_ENEMY'
  | 'SNIPER_ENEMY'
  | 'BOSS_MIRROR';

export type GameStatus = 'PLAYING' | 'VICTORY' | 'DEFEAT';

export type SkillType = 'MOVE' | 'INSIGHT' | 'PUSH' | 'PULL';

export type PusherPersonaId = 'DEFAULT' | 'CONDUCTOR';
export type ObserverPersonaId = 'DEFAULT' | 'ASTRAL_LIBRARIAN';

export type EnemyIntentKind =
  | 'MELEE'
  | 'SNIPER_RAY'
  | 'WEAVER_RIFT'
  | 'WEAVER_PHANTOM'
  | 'REPOSITION'
  | 'BOSS_CROSS_RAY'
  | 'BOSS_SWAP_RAY';

export interface GridPos {
  x: number;
  y: number;
}

export interface BossCrossRayBranch {
  rayDx: number;
  rayDy: number;
  rayPath: GridPos[];
  targetX: number;
  targetY: number;
  hitUnitId?: string;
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
  movesLeft?: number;
  maxMoves?: number;
  skillUsesLeft?: number;
  maxSkillUses?: number;
  anchored?: boolean;
  unfocused?: boolean;
  bossPhase?: 1 | 2;
  mirrorShieldBrokenThisTurn?: boolean;
  isEcho?: boolean;
  skipNextTurn?: boolean;
  anchorSuppressedTurns?: number;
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
  crossRays?: BossCrossRayBranch[];
  swapTargetId?: string;
  swapPlanned?: boolean;
  swapToX?: number;
  swapToY?: number;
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

export type DifficultyLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type FormationTier = 'BASIC' | 'ADVANCED' | 'ELITE';

export type DreamLawId =
  | 'OVERLOAD_INERTIA'
  | 'FRAGILE_RESONANCE'
  | 'AFTERGLOW_SPREAD'
  | 'RIFT_MOMENTUM'
  | 'DEFOCUS_REFRACTION';

export interface BattleRules {
  law?: DreamLawId | null;
  difficulty?: DifficultyLevel;
  turn1ApDelta?: number;
  turn1MoveRangeBonus?: number;
  n5MidlineRift?: boolean;
  bossExtraPhantom?: boolean;
  turn5EdgeRift?: boolean;
  isBossNode?: boolean;
  pusherPersona?: PusherPersonaId;
  observerPersona?: ObserverPersonaId;
  seed?: number;
}

export type ConsumableId = 'HOT_COCOA' | 'HERB_BANDAGE' | 'SMOKE_BOMB' | 'POCKET_SPRING';

export type EquipmentSlot = 'FOOTWEAR' | 'KEEPSAKE';

export type EquipmentId =
  | 'BOOT_LIGHT'
  | 'BOOT_CLEATS'
  | 'BOOT_WADING'
  | 'breeze_boots'
  | 'KEEP_WATCH'
  | 'KEEP_KNUCKLE'
  | 'KEEP_WHISTLE';

export type AllyUnitId = 'ally-observer' | 'ally-pusher';

export interface UnitLoadout {
  footwear: EquipmentId | null;
  keepsake: EquipmentId | null;
}

export type RpgLoadoutMap = Record<AllyUnitId, UnitLoadout>;

export type ConsumableBag = Record<ConsumableId, number>;

export type QuestStatus = 'NOT_STARTED' | 'ACCEPTED' | 'PARCEL_FOUND' | 'COMPLETED';

export interface RpgBattleOptions {
  loadouts: RpgLoadoutMap;
  battleBag: ConsumableBag;
}

export interface SmokeTile {
  x: number;
  y: number;
  turnsLeft: number;
}

export interface InitialAllySpec {
  id: string;
  name: string;
  role: 'OBSERVER' | 'PUSHER';
  maxHp: number;
}

export interface GameState {
  width: number;
  height: number;
  grid: TileType[][];
  units: Unit[];
  initialAllies: InitialAllySpec[];
  turn: number;
  ap: number;
  maxAp: number;
  intents: EnemyIntent[];
  status: GameStatus;
  insightApRefundedThisTurn: number;
  riftMomentumPrimed: boolean;
  riftMomentumConsumedThisTurn: boolean;
  rngState: number;
  smokeTiles: SmokeTile[];
  springTiles: GridPos[];
  battleBag?: ConsumableBag;
  consumableUsedThisTurn: boolean;
  whistleUsedIds: string[];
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
  shieldReduced?: boolean;
  breaksMirrorShield?: boolean;
  fragileResonance?: boolean;
  springTriggered?: boolean;
  grappleLeap?: boolean;
  actorMoveToX?: number;
  actorMoveToY?: number;
  recoilX?: number;
  recoilY?: number;
  recoilBlocked?: boolean;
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
  consumableId?: ConsumableId;
  echoSummon?: boolean;
  movePath?: GridPos[];
  pushResult?: PushPreviewResult;
  astralPullFrom?: GridPos;
  astralPullTo?: GridPos;
  friendlyFire?: FriendlyFirePreview;
}

export interface BossCrossRayStepResult {
  fromX: number;
  fromY: number;
  endX: number;
  endY: number;
  hitUnitId?: string;
  hitX?: number;
  hitY?: number;
  damageDealt: number;
  isFriendlyFire: boolean;
  targetKilled?: boolean;
  refractionStunned?: boolean;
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
  refractionStunned?: boolean;
  spawnedKind?: 'FAKE_RIFT' | 'PHANTOM_ENEMY' | 'REAL_ENEMY';
  spawnedX?: number;
  spawnedY?: number;
  swapTargetId?: string;
  swapFromX?: number;
  swapFromY?: number;
  swapToX?: number;
  swapToY?: number;
  crossRays?: BossCrossRayStepResult[];
  bossPhaseChangedTo?: 2;
}

export type ActionFeedbackKind =
  | 'MOVE'
  | 'INSIGHT_RIFT'
  | 'INSIGHT_PHANTOM'
  | 'INSIGHT_REAL'
  | 'PUSH_HIT'
  | 'PUSH_COLLISION'
  | 'GRAPPLE_LEAP'
  | 'ECHO_SUMMON'
  | 'CONSUMABLE_USE'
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
  shieldBroken?: boolean;
  shieldBrokenPos?: GridPos;
  bossPhaseChangedTo?: 2;
  bossPhasePos?: GridPos;
  appliedUnfocused?: boolean;
  apGained?: number;
  splashHits?: GridPos[];
  cascadedPhantoms?: GridPos[];
  moveRefreshed?: boolean;
  unfocusedSplashHits?: GridPos[];
  pulledUnitTo?: GridPos;
  recoilTo?: GridPos;
  spawnedRifts?: GridPos[];
  friendlyFireHits?: GridPos[];
  turnSteps?: EnemyTurnStep[];
  echoSummonedUnitId?: string;
  echoDissolved?: boolean;
  echoDissolvedPos?: GridPos;
}
