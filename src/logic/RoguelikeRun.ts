import type {
  BattleRules,
  DifficultyLevel,
  DreamLawId,
  FormationTier,
  ObserverPersonaId,
  PusherPersonaId,
  StageConfig,
  Unit,
  UnitRole,
} from './types';

export interface PersonaMeta<TId extends string> {
  id: TId;
  name: string;
  unitName: string;
  gain: string;
  debuff: string;
}

export type PusherPersonaMeta = PersonaMeta<PusherPersonaId>;
export type ObserverPersonaMeta = PersonaMeta<ObserverPersonaId>;

export type LawCoverageMode = 'NODE2_ONLY' | 'NORMAL_ONLY' | 'ALL';

export interface DifficultyMeta {
  level: DifficultyLevel;
  code: string;
  name: string;
  addedSummary: string;
  totalNodes: 3 | 4 | 5;
  turn1ApDelta: number;
  turn1MoveRangeBonus: number;
  lawMode: LawCoverageMode;
  formationTier: FormationTier;
  n5MidlineRift: boolean;
  bossHasLaw: boolean;
  bossExtraPhantom: boolean;
  turn5EdgeRift: boolean;
}

export interface DreamLawMeta {
  id: DreamLawId;
  name: string;
  shortTag: string;
  benefit: string;
  drawback: string;
  bossNote?: string;
}

export type SpawnSlotKey =
  | 'anchor'
  | 'front1'
  | 'front2'
  | 'sniper1'
  | 'sniper2'
  | 'weaver'
  | 'phantom1'
  | 'phantom2';

export interface LayoutTemplate {
  id: string;
  biomeId: 'station' | 'library';
  name: string;
  baseObstacles: ReadonlyArray<[number, number]>;
  extraCover: ReadonlyArray<[number, number]>;
  fakeRifts: ReadonlyArray<[number, number]>;
  allySpawns: {
    observer: [number, number];
    pusher: [number, number];
  };
  enemySlots: Readonly<Record<SpawnSlotKey, [number, number]>>;
}

export interface FormationEnemySpec {
  slot: SpawnSlotKey;
  role: Extract<
    UnitRole,
    'REAL_ENEMY' | 'PHANTOM_ENEMY' | 'ANCHOR_ENEMY' | 'WEAVER_ENEMY' | 'SNIPER_ENEMY'
  >;
}

export interface FormationDef {
  id: string;
  name: string;
  tier: FormationTier;
  enemies: ReadonlyArray<FormationEnemySpec>;
}

export type RoguelikeBiomeId = 'station' | 'library' | 'town';

export interface RoguelikeNodeDef {
  id: string;
  index: number;
  biomeId: RoguelikeBiomeId;
  zoneId?: string;
  title: string;
  shortTitle: string;
  layoutId?: string;
  layoutName?: string;
  formationId?: string;
  formationName?: string;
  isBoss: boolean;
  law: DreamLawId | null;
  stage: StageConfig;
}

export type RoguelikePhase = 'INACTIVE' | 'PREP' | 'BATTLE' | 'TRANSITION' | 'ENDING';

export interface RoguelikeEnding {
  id: 'STATION_GLOW' | 'LUCID_OBSERVER';
  title: string;
  subtitle: string;
  body: string;
}

export interface RoguelikeStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface RoguelikeRunSnapshot {
  phase: RoguelikePhase;
  difficulty: DifficultyLevel;
  difficultyMeta: DifficultyMeta;
  highestClearedDifficulty: DifficultyLevel | null;
  nodeIndex: number;
  totalNodes: number;
  currentNode: RoguelikeNodeDef | null;
  nextNode: RoguelikeNodeDef | null;
  route: RoguelikeNodeDef[];
  pusherPersona: PusherPersonaId;
  observerPersona: ObserverPersonaId;
  totalTurns: number;
  totalUndos: number;
  ending: RoguelikeEnding | null;
  previewEnding: RoguelikeEnding;
}

export const DEEP_SIM_RECORD_KEY = 'hd2d_deep_sim_record_v1';

export const PUSHER_PERSONAS: ReadonlyArray<PusherPersonaMeta> = [
  {
    id: 'DEFAULT',
    name: '本我',
    unitName: '行者',
    gain: '标准属性：移动 3 格，近身推撞 1 格',
    debuff: '无额外减益',
  },
  {
    id: 'CONDUCTOR',
    name: '末班列车员',
    unitName: '末班列车员',
    gain: '移动 2 格；2 格直线「推撞/牵引」可跨裂隙，牵引障碍物或稳固单位可借力跃迁至身前',
    debuff: '生命上限 2/2；每次「推撞」后自身反向滑退 1 格（受阻停在原地不自伤）',
  },
];

export const OBSERVER_PERSONAS: ReadonlyArray<ObserverPersonaMeta> = [
  {
    id: 'DEFAULT',
    name: '本我',
    unitName: '观测者',
    gain: '标准属性：识破 3 格，识破真实异常体消耗 1 AP',
    debuff: '无额外减益',
  },
  {
    id: 'ASTRAL_LIBRARIAN',
    name: '星象司书',
    unitName: '星象司书',
    gain: '十字星轨：四向直线无限识破（受障碍与首个真实单位阻挡）；拆穿幻觉顺势拉近后方非稳固敌 1 格',
    debuff: '不可斜向识破；每回合通过拆穿幻觉最多回复 1 点 AP',
  },
];

export const PUSHER_PERSONA_MAP: Readonly<Record<PusherPersonaId, PusherPersonaMeta>> =
  Object.fromEntries(PUSHER_PERSONAS.map((p) => [p.id, p])) as Record<
    PusherPersonaId,
    PusherPersonaMeta
  >;

export const OBSERVER_PERSONA_MAP: Readonly<Record<ObserverPersonaId, ObserverPersonaMeta>> =
  Object.fromEntries(OBSERVER_PERSONAS.map((p) => [p.id, p])) as Record<
    ObserverPersonaId,
    ObserverPersonaMeta
  >;

export const DIFFICULTY_LEVELS: ReadonlyArray<DifficultyMeta> = [
  {
    level: 0,
    code: 'N0',
    name: '浅层漫游',
    addedSummary: '入门基准：3 关基础阵型，首回合 +1 AP 且移动 +1，仅第 2 关附 1 条双刃律则。',
    totalNodes: 3,
    turn1ApDelta: 1,
    turn1MoveRangeBonus: 1,
    lawMode: 'NODE2_ONLY',
    formationTier: 'BASIC',
    n5MidlineRift: false,
    bossHasLaw: false,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 1,
    code: 'N1',
    name: '轻度推演',
    addedSummary: '取消首回合移动 +1；前 2 关普通战均附带 1 条双刃律则。',
    totalNodes: 3,
    turn1ApDelta: 1,
    turn1MoveRangeBonus: 0,
    lawMode: 'NORMAL_ONLY',
    formationTier: 'BASIC',
    n5MidlineRift: false,
    bossHasLaw: false,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 2,
    code: 'N2',
    name: '标准推演',
    addedSummary: '取消首回合 +1 AP，回归标准 3 AP 起手。',
    totalNodes: 3,
    turn1ApDelta: 0,
    turn1MoveRangeBonus: 0,
    lawMode: 'NORMAL_ONLY',
    formationTier: 'BASIC',
    n5MidlineRift: false,
    bossHasLaw: false,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 3,
    code: 'N3',
    name: '延展回廊',
    addedSummary: '路线拉长至 4 关（3 普通 + Boss），前 3 关各附 1 条双刃律则。',
    totalNodes: 4,
    turn1ApDelta: 0,
    turn1MoveRangeBonus: 0,
    lawMode: 'NORMAL_ONLY',
    formationTier: 'BASIC',
    n5MidlineRift: false,
    bossHasLaw: false,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 4,
    code: 'N4',
    name: '异常集结',
    addedSummary: '普通关切换为进阶复合阵型池（零数值膨胀）。',
    totalNodes: 4,
    turn1ApDelta: 0,
    turn1MoveRangeBonus: 0,
    lawMode: 'NORMAL_ONLY',
    formationTier: 'ADVANCED',
    n5MidlineRift: false,
    bossHasLaw: false,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 5,
    code: 'N5',
    name: '裂隙侵蚀',
    addedSummary: '每场普通战开局中线额外预设 1 处拟态裂隙。',
    totalNodes: 4,
    turn1ApDelta: 0,
    turn1MoveRangeBonus: 0,
    lawMode: 'NORMAL_ONLY',
    formationTier: 'ADVANCED',
    n5MidlineRift: true,
    bossHasLaw: false,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 6,
    code: 'N6',
    name: '镜影覆律',
    addedSummary: '关底 Boss「三面穿衣镜」亦随机套用 1 条双刃律则，全 4 关满覆盖。',
    totalNodes: 4,
    turn1ApDelta: 0,
    turn1MoveRangeBonus: 0,
    lawMode: 'ALL',
    formationTier: 'ADVANCED',
    n5MidlineRift: true,
    bossHasLaw: true,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 7,
    code: 'N7',
    name: '纵深迷局',
    addedSummary: '路线拉长至 5 关（4 普通 + Boss），全 5 关律则满覆盖且不重复。',
    totalNodes: 5,
    turn1ApDelta: 0,
    turn1MoveRangeBonus: 0,
    lawMode: 'ALL',
    formationTier: 'ADVANCED',
    n5MidlineRift: true,
    bossHasLaw: true,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 8,
    code: 'N8',
    name: '紧缩起手',
    addedSummary: '每关首回合共享 AP -1（最低保底 1 AP，防零点死回合）。',
    totalNodes: 5,
    turn1ApDelta: -1,
    turn1MoveRangeBonus: 0,
    lawMode: 'ALL',
    formationTier: 'ADVANCED',
    n5MidlineRift: true,
    bossHasLaw: true,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 9,
    code: 'N9',
    name: '高压封锁',
    addedSummary: '普通关切换为精英封锁阵型池（零数值膨胀）。',
    totalNodes: 5,
    turn1ApDelta: -1,
    turn1MoveRangeBonus: 0,
    lawMode: 'ALL',
    formationTier: 'ELITE',
    n5MidlineRift: true,
    bossHasLaw: true,
    bossExtraPhantom: false,
    turn5EdgeRift: false,
  },
  {
    level: 10,
    code: 'N10',
    name: '渊底失真',
    addedSummary: 'Boss 开局额外多 1 个幻像；任意战斗自第 5 回合起每回合初边缘生 1 处拟态裂隙。',
    totalNodes: 5,
    turn1ApDelta: -1,
    turn1MoveRangeBonus: 0,
    lawMode: 'ALL',
    formationTier: 'ELITE',
    n5MidlineRift: true,
    bossHasLaw: true,
    bossExtraPhantom: true,
    turn5EdgeRift: true,
  },
];

export const DIFFICULTY_MAP: Readonly<Record<DifficultyLevel, DifficultyMeta>> = Object.fromEntries(
  DIFFICULTY_LEVELS.map((d) => [d.level, d]),
) as Record<DifficultyLevel, DifficultyMeta>;

export function getDifficultyCumulativeSummary(level: DifficultyLevel): string[] {
  const meta = DIFFICULTY_MAP[level];
  const tierLabel =
    meta.formationTier === 'ELITE'
      ? '精英封锁'
      : meta.formationTier === 'ADVANCED'
        ? '进阶复合'
        : '基础';
  const apLabel =
    meta.turn1ApDelta > 0
      ? `首回合 +${meta.turn1ApDelta} AP`
      : meta.turn1ApDelta < 0
        ? `首回合 ${meta.turn1ApDelta} AP（保底 1）`
        : '首回合标准 3 AP';
  const moveLabel = meta.turn1MoveRangeBonus > 0 ? `，移动 +${meta.turn1MoveRangeBonus}` : '';
  const lawLabel =
    meta.lawMode === 'NODE2_ONLY'
      ? '仅第 2 关 1 条律则'
      : meta.lawMode === 'NORMAL_ONLY'
        ? `普通关（前 ${meta.totalNodes - 1} 关）各 1 条律则`
        : `全 ${meta.totalNodes} 关满覆盖（含 Boss）`;
  const lines = [
    `路线长度：${meta.totalNodes} 关（${meta.totalNodes - 1} 普通 + Boss） · 过关全队回满 HP`,
    `起手条件：${apLabel}${moveLabel}`,
    `阵型档位：${tierLabel}阵型池（零数值膨胀）`,
    `律则覆盖：${lawLabel}（同局不重复）`,
  ];
  if (meta.n5MidlineRift) {
    lines.push('裂隙预设：普通关开局中线 +1 处拟态裂隙');
  }
  if (meta.bossExtraPhantom) {
    lines.push('Boss 增援：开局额外多 1 个「徘徊空风衣」幻像');
  }
  if (meta.turn5EdgeRift) {
    lines.push('边缘失真：第 5 回合起每回合初在边缘生成 1 处拟态裂隙');
  }
  return lines;
}

export const DREAM_LAWS: ReadonlyArray<DreamLawMeta> = [
  {
    id: 'OVERLOAD_INERTIA',
    name: '过载惯性',
    shortTag: '位移+1 / 技能1次',
    benefit: '全队推/拉/借力跃迁/星轨拉近距离 +1 格',
    drawback: '每名角色每回合技能上限从 2/2 降至 1/1',
  },
  {
    id: 'FRAGILE_RESONANCE',
    name: '脆弱共鸣',
    shortTag: '互撞破稳 / AP-1',
    benefit: '单位互撞时被撞者失去「稳固」1 回合并挂「失焦」',
    drawback: '本关基础 AP 从 3 降至 2（与 N8 叠加保底 1 AP）',
  },
  {
    id: 'AFTERGLOW_SPREAD',
    name: '余光扩散',
    shortTag: '连锁拆幻 / +2幻像',
    benefit: '拆穿幻像连锁拆穿十字相邻幻像（不突破司书回 1 AP 上限）并刷新观测者免费移动',
    drawback: '开局棋盘额外生成 2 个「徘徊空风衣」幻像',
  },
  {
    id: 'RIFT_MOMENTUM',
    name: '裂隙借势',
    shortTag: '借裂隙0费 / 中线3裂',
    benefit: '己方可自由经过/停留拟态裂隙，且下次位移技能消耗 -1 AP（最低 0 AP，每回合 1 次）',
    drawback: '开局中线预设 3 处拟态裂隙（与 N5 叠加合计 ≤ 4 处）',
  },
  {
    id: 'DEFOCUS_REFRACTION',
    name: '错焦折射',
    shortTag: '误伤跳过 / +1放映机',
    benefit: '敌方受友军光柱/折射光束误伤时失去「稳固」且下回合跳过行动',
    drawback: '普通关额外编入 1 台「错焦放映机」',
    bossNote: 'Boss 房特例：不额外编入放映机，改为三面穿衣镜自身折射光束命中敌方/幻像触发破稳固与跳过。',
  },
];

export const DREAM_LAW_MAP: Readonly<Record<DreamLawId, DreamLawMeta>> = Object.fromEntries(
  DREAM_LAWS.map((l) => [l.id, l]),
) as Record<DreamLawId, DreamLawMeta>;

const STATION_BASE_OBSTACLES: ReadonlyArray<[number, number]> = [
  [1, 0], [2, 0], [3, 0],
  [1, 1], [2, 1], [3, 1],
  [1, 2], [2, 2], [3, 2],
  [5, 3],
  [1, 4], [6, 4],
  [6, 2],
];

const STATION_ENEMY_SLOTS: Readonly<Record<SpawnSlotKey, [number, number]>> = {
  anchor: [4, 4],
  front1: [5, 5],
  front2: [4, 5],
  sniper1: [7, 3],
  sniper2: [7, 1],
  weaver: [7, 0],
  phantom1: [2, 5],
  phantom2: [5, 2],
};

export const STATION_LAYOUTS: ReadonlyArray<LayoutTemplate> = [
  {
    id: 'station_corridor',
    biomeId: 'station',
    name: '中路走廊',
    baseObstacles: STATION_BASE_OBSTACLES,
    extraCover: [[4, 0], [5, 0], [6, 5]],
    fakeRifts: [[4, 3], [5, 4]],
    allySpawns: { observer: [2, 3], pusher: [2, 4] },
    enemySlots: STATION_ENEMY_SLOTS,
  },
  {
    id: 'station_courtyard',
    biomeId: 'station',
    name: '回字掩体',
    baseObstacles: STATION_BASE_OBSTACLES,
    extraCover: [[4, 1], [6, 0], [0, 5]],
    fakeRifts: [[4, 3], [5, 4]],
    allySpawns: { observer: [2, 3], pusher: [2, 4] },
    enemySlots: STATION_ENEMY_SLOTS,
  },
  {
    id: 'station_diagonal',
    biomeId: 'station',
    name: '对角错位',
    baseObstacles: STATION_BASE_OBSTACLES,
    extraCover: [[4, 2], [6, 0], [1, 5]],
    fakeRifts: [[4, 3], [5, 4]],
    allySpawns: { observer: [2, 3], pusher: [2, 4] },
    enemySlots: STATION_ENEMY_SLOTS,
  },
];

const LIBRARY_BASE_OBSTACLES: ReadonlyArray<[number, number]> = [
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0],
  [0, 1], [0, 2], [0, 3],
  [5, 2], [5, 3],
];

const LIBRARY_ENEMY_SLOTS: Readonly<Record<SpawnSlotKey, [number, number]>> = {
  anchor: [4, 5],
  front1: [6, 3],
  front2: [6, 4],
  sniper1: [3, 5],
  sniper2: [7, 2],
  weaver: [6, 1],
  phantom1: [2, 4],
  phantom2: [5, 4],
};

export const LIBRARY_LAYOUTS: ReadonlyArray<LayoutTemplate> = [
  {
    id: 'library_corridor',
    biomeId: 'library',
    name: '中路走廊',
    baseObstacles: LIBRARY_BASE_OBSTACLES,
    extraCover: [[3, 1], [1, 4], [6, 5]],
    fakeRifts: [[4, 2], [4, 3]],
    allySpawns: { observer: [2, 2], pusher: [3, 3] },
    enemySlots: LIBRARY_ENEMY_SLOTS,
  },
  {
    id: 'library_cloister',
    biomeId: 'library',
    name: '回字掩体',
    baseObstacles: LIBRARY_BASE_OBSTACLES,
    extraCover: [[4, 1], [1, 3], [7, 5]],
    fakeRifts: [[4, 2], [4, 3]],
    allySpawns: { observer: [2, 2], pusher: [3, 3] },
    enemySlots: LIBRARY_ENEMY_SLOTS,
  },
  {
    id: 'library_diagonal',
    biomeId: 'library',
    name: '对角错位',
    baseObstacles: LIBRARY_BASE_OBSTACLES,
    extraCover: [[2, 1], [0, 5], [5, 5]],
    fakeRifts: [[4, 2], [4, 3]],
    allySpawns: { observer: [2, 2], pusher: [3, 3] },
    enemySlots: LIBRARY_ENEMY_SLOTS,
  },
];

export const FORMATION_POOLS: Readonly<Record<FormationTier, ReadonlyArray<FormationDef>>> = {
  BASIC: [
    {
      id: 'basic_echo_pair',
      name: '残影交错',
      tier: 'BASIC',
      enemies: [
        { slot: 'anchor', role: 'ANCHOR_ENEMY' },
        { slot: 'sniper1', role: 'SNIPER_ENEMY' },
        { slot: 'front1', role: 'REAL_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
      ],
    },
    {
      id: 'basic_rain_watch',
      name: '雨伞巡检',
      tier: 'BASIC',
      enemies: [
        { slot: 'weaver', role: 'WEAVER_ENEMY' },
        { slot: 'anchor', role: 'ANCHOR_ENEMY' },
        { slot: 'sniper1', role: 'SNIPER_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
      ],
    },
    {
      id: 'basic_twin_coat',
      name: '双影徘徊',
      tier: 'BASIC',
      enemies: [
        { slot: 'front1', role: 'REAL_ENEMY' },
        { slot: 'front2', role: 'REAL_ENEMY' },
        { slot: 'sniper1', role: 'SNIPER_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
      ],
    },
  ],
  ADVANCED: [
    {
      id: 'adv_beam_lock',
      name: '光柱封锁',
      tier: 'ADVANCED',
      enemies: [
        { slot: 'anchor', role: 'ANCHOR_ENEMY' },
        { slot: 'sniper1', role: 'SNIPER_ENEMY' },
        { slot: 'sniper2', role: 'SNIPER_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
      ],
    },
    {
      id: 'adv_mist_mirror',
      name: '迷雾镜像',
      tier: 'ADVANCED',
      enemies: [
        { slot: 'weaver', role: 'WEAVER_ENEMY' },
        { slot: 'front1', role: 'REAL_ENEMY' },
        { slot: 'sniper1', role: 'SNIPER_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
        { slot: 'phantom2', role: 'PHANTOM_ENEMY' },
      ],
    },
    {
      id: 'adv_clock_pincer',
      name: '重钟合围',
      tier: 'ADVANCED',
      enemies: [
        { slot: 'anchor', role: 'ANCHOR_ENEMY' },
        { slot: 'weaver', role: 'WEAVER_ENEMY' },
        { slot: 'front1', role: 'REAL_ENEMY' },
        { slot: 'front2', role: 'REAL_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
      ],
    },
  ],
  ELITE: [
    {
      id: 'elite_cross_lock',
      name: '交叉合围',
      tier: 'ELITE',
      enemies: [
        { slot: 'anchor', role: 'ANCHOR_ENEMY' },
        { slot: 'sniper1', role: 'SNIPER_ENEMY' },
        { slot: 'sniper2', role: 'SNIPER_ENEMY' },
        { slot: 'front1', role: 'REAL_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
      ],
    },
    {
      id: 'elite_rain_curtain',
      name: '雨幕错焦',
      tier: 'ELITE',
      enemies: [
        { slot: 'weaver', role: 'WEAVER_ENEMY' },
        { slot: 'sniper1', role: 'SNIPER_ENEMY' },
        { slot: 'sniper2', role: 'SNIPER_ENEMY' },
        { slot: 'anchor', role: 'ANCHOR_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
        { slot: 'phantom2', role: 'PHANTOM_ENEMY' },
      ],
    },
    {
      id: 'elite_mirror_siege',
      name: '重影困局',
      tier: 'ELITE',
      enemies: [
        { slot: 'weaver', role: 'WEAVER_ENEMY' },
        { slot: 'anchor', role: 'ANCHOR_ENEMY' },
        { slot: 'sniper1', role: 'SNIPER_ENEMY' },
        { slot: 'front1', role: 'REAL_ENEMY' },
        { slot: 'front2', role: 'REAL_ENEMY' },
        { slot: 'phantom1', role: 'PHANTOM_ENEMY' },
      ],
    },
  ],
};

export const BOSS_MIRROR_STAGE: StageConfig = {
  width: 8,
  height: 6,
  maxAp: 3,
  obstacles: [
    [3, 1],
    [3, 4],
  ],
  fakeRifts: [[5, 2]],
  units: [
    { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 3, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 6, y: 2, hp: 6, maxHp: 6, isPhantom: false, hasMoved: false, hasActed: false, anchored: true, bossPhase: 1, mirrorShieldBrokenThisTurn: false },
    { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 3, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    { id: 'enemy-phantom-1', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 6, y: 4, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
  ],
};

function makeEnemyUnit(spec: FormationEnemySpec, pos: [number, number], seq: number): Unit {
  if (spec.role === 'ANCHOR_ENEMY') {
    return {
      id: `enemy-anchor-${seq}`,
      name: '倒走落地钟',
      team: 'ENEMY',
      role: 'ANCHOR_ENEMY',
      x: pos[0],
      y: pos[1],
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
      anchored: true,
    };
  }
  if (spec.role === 'SNIPER_ENEMY') {
    return {
      id: `enemy-sniper-${seq}`,
      name: '错焦放映机',
      team: 'ENEMY',
      role: 'SNIPER_ENEMY',
      x: pos[0],
      y: pos[1],
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    };
  }
  if (spec.role === 'WEAVER_ENEMY') {
    return {
      id: `enemy-weaver-${seq}`,
      name: '晴空滴雨伞',
      team: 'ENEMY',
      role: 'WEAVER_ENEMY',
      x: pos[0],
      y: pos[1],
      hp: 2,
      maxHp: 2,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    };
  }
  if (spec.role === 'PHANTOM_ENEMY') {
    return {
      id: `enemy-phantom-${seq}`,
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'PHANTOM_ENEMY',
      x: pos[0],
      y: pos[1],
      hp: 2,
      maxHp: 2,
      isPhantom: true,
      hasMoved: false,
      hasActed: false,
    };
  }
  return {
    id: `enemy-real-${seq}`,
    name: '徘徊空风衣',
    team: 'ENEMY',
    role: 'REAL_ENEMY',
    x: pos[0],
    y: pos[1],
    hp: 2,
    maxHp: 2,
    isPhantom: false,
    hasMoved: false,
    hasActed: false,
  };
}

export function buildStageFromTemplate(
  layout: LayoutTemplate,
  formation: FormationDef,
): StageConfig {
  const obstacles: Array<[number, number]> = [
    ...layout.baseObstacles.map(([x, y]) => [x, y] as [number, number]),
    ...layout.extraCover.map(([x, y]) => [x, y] as [number, number]),
  ];
  const fakeRifts: Array<[number, number]> = layout.fakeRifts.map(
    ([x, y]) => [x, y] as [number, number],
  );
  const units: Unit[] = [
    {
      id: 'ally-observer',
      name: '观测者',
      team: 'ALLY',
      role: 'OBSERVER',
      x: layout.allySpawns.observer[0],
      y: layout.allySpawns.observer[1],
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
      x: layout.allySpawns.pusher[0],
      y: layout.allySpawns.pusher[1],
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    ...formation.enemies.map((spec, idx) =>
      makeEnemyUnit(spec, layout.enemySlots[spec.slot], idx + 1),
    ),
  ];
  return {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles,
    fakeRifts,
    units,
  };
}

/** Representative built-in template stages for static name/integrity validation. */
export const ALL_ROGUELIKE_TEMPLATE_STAGES: ReadonlyArray<StageConfig> = [
  ...STATION_LAYOUTS.map((l) => buildStageFromTemplate(l, FORMATION_POOLS.ELITE[1])),
  ...LIBRARY_LAYOUTS.map((l) => buildStageFromTemplate(l, FORMATION_POOLS.ELITE[2])),
  BOSS_MIRROR_STAGE,
];

export function resolveRoguelikeEnding(difficulty: DifficultyLevel): RoguelikeEnding {
  if (difficulty >= 6) {
    return {
      id: 'LUCID_OBSERVER',
      title: '《清醒观测者》',
      subtitle: `N${difficulty} · ${DIFFICULTY_MAP[difficulty].name}通关`,
      body: '你在覆律与失真中穿透了三面穿衣镜的倒影，稳稳锚定了深层梦境的真实坐标。',
    };
  }
  return {
    id: 'STATION_GLOW',
    title: '《站台微光》',
    subtitle: `N${difficulty} · ${DIFFICULTY_MAP[difficulty].name}通关`,
    body: '幻觉暂时收束，末班车停靠在雾中。可上调难度继续挑战镜影覆律与渊底失真。',
  };
}

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function lcgNext(seed: number): { value: number; nextSeed: number } {
  const nextSeed = (Math.imul(seed >>> 0, 1664525) + 1013904223) >>> 0;
  return { value: nextSeed / 0x100000000, nextSeed };
}

function shuffleWithSeed<T>(items: ReadonlyArray<T>, seedIn: number): { list: T[]; nextSeed: number } {
  const list = [...items];
  let seed = seedIn >>> 0;
  for (let i = list.length - 1; i > 0; i--) {
    const r = lcgNext(seed);
    seed = r.nextSeed;
    const j = Math.floor(r.value * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return { list, nextSeed: seed };
}

function clampDifficulty(level: number): DifficultyLevel {
  return Math.max(0, Math.min(10, Math.round(level))) as DifficultyLevel;
}

function getDefaultStorage(): RoguelikeStorage | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export class RoguelikeRun {
  private storage: RoguelikeStorage | null;
  private phase: RoguelikePhase = 'INACTIVE';
  private difficulty: DifficultyLevel = 0;
  private highestClearedDifficulty: DifficultyLevel | null = null;
  private route: RoguelikeNodeDef[] = [];
  private nodeIndex = 0;
  private pusherPersona: PusherPersonaId = 'DEFAULT';
  private observerPersona: ObserverPersonaId = 'DEFAULT';
  private totalTurns = 0;
  private totalUndos = 0;
  private ending: RoguelikeEnding | null = null;
  private runSeed = 20261226;

  constructor(storage?: RoguelikeStorage | null) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
    this.loadRecord();
  }

  private loadRecord(): void {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(DEEP_SIM_RECORD_KEY);
      if (raw === null) return;
      const parsed = Number(raw);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 10) {
        this.highestClearedDifficulty = parsed as DifficultyLevel;
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  private saveRecord(level: DifficultyLevel): void {
    if (this.highestClearedDifficulty !== null && level <= this.highestClearedDifficulty) {
      return;
    }
    this.highestClearedDifficulty = level;
    if (!this.storage) return;
    try {
      this.storage.setItem(DEEP_SIM_RECORD_KEY, String(level));
    } catch {
      // Ignore quota/access errors
    }
  }

  public openPrep(): void {
    this.phase = 'PREP';
    this.route = [];
    this.nodeIndex = 0;
    this.totalTurns = 0;
    this.totalUndos = 0;
    this.ending = null;
  }

  public setDifficulty(level: number): void {
    if (this.phase !== 'PREP') return;
    this.difficulty = clampDifficulty(level);
  }

  public stepDifficulty(delta: -1 | 1): void {
    if (this.phase !== 'PREP') return;
    this.difficulty = clampDifficulty(this.difficulty + delta);
  }

  public setPusherPersona(id: PusherPersonaId): void {
    if (this.phase !== 'PREP') return;
    this.pusherPersona = id;
  }

  public setObserverPersona(id: ObserverPersonaId): void {
    if (this.phase !== 'PREP') return;
    this.observerPersona = id;
  }

  private generateRoute(seedIn: number): RoguelikeNodeDef[] {
    const diff = DIFFICULTY_MAP[this.difficulty];
    let seed = seedIn >>> 0;

    const stLayouts = shuffleWithSeed(STATION_LAYOUTS, seed);
    seed = stLayouts.nextSeed;
    const libLayouts = shuffleWithSeed(LIBRARY_LAYOUTS, seed);
    seed = libLayouts.nextSeed;
    const formations = shuffleWithSeed(FORMATION_POOLS[diff.formationTier], seed);
    seed = formations.nextSeed;
    const laws = shuffleWithSeed(
      DREAM_LAWS.map((l) => l.id),
      seed,
    );

    let lawCursor = 0;
    let stCursor = 0;
    let libCursor = 0;
    let formCursor = 0;
    const normalCount = diff.totalNodes - 1;
    const nodes: RoguelikeNodeDef[] = [];

    for (let i = 0; i < normalCount; i++) {
      const biomeId: 'station' | 'library' = i % 2 === 0 ? 'station' : 'library';
      const layout =
        biomeId === 'station'
          ? stLayouts.list[stCursor++ % stLayouts.list.length]
          : libLayouts.list[libCursor++ % libLayouts.list.length];
      const formation = formations.list[formCursor++ % formations.list.length];

      let law: DreamLawId | null = null;
      if (diff.lawMode === 'NODE2_ONLY') {
        law = i === 1 ? laws.list[lawCursor++] : null;
      } else {
        law = laws.list[lawCursor++];
      }

      const stageName = biomeId === 'station' ? '失焦站台' : '静默书库';
      nodes.push({
        id: `node-${i + 1}-${biomeId}`,
        index: i,
        biomeId,
        title: `${stageName} · ${layout.name}`,
        shortTitle: stageName,
        layoutId: layout.id,
        layoutName: layout.name,
        formationId: formation.id,
        formationName: formation.name,
        isBoss: false,
        law,
        stage: buildStageFromTemplate(layout, formation),
      });
    }

    const bossLaw = diff.bossHasLaw ? laws.list[lawCursor++] : null;
    nodes.push({
      id: `node-${diff.totalNodes}-boss`,
      index: normalCount,
      biomeId: 'town',
      zoneId: 'town-plaza',
      title: '终局节点 · 三面穿衣镜',
      shortTitle: '三面穿衣镜',
      isBoss: true,
      law: bossLaw,
      stage: cloneValue(BOSS_MIRROR_STAGE),
    });

    return nodes;
  }

  public startRun(seed?: number): void {
    this.runSeed = (seed ?? ((Date.now() & 0xffffffff) >>> 0)) || 20261226;
    this.route = this.generateRoute(this.runSeed);
    this.phase = 'BATTLE';
    this.nodeIndex = 0;
    this.totalTurns = 0;
    this.totalUndos = 0;
    this.ending = null;
  }

  public restartRun(seed?: number): void {
    this.startRun(seed);
  }

  public exitToRpg(): void {
    this.phase = 'INACTIVE';
    this.ending = null;
  }

  public getCurrentNode(): RoguelikeNodeDef | null {
    if (this.phase === 'INACTIVE' || this.phase === 'PREP') return null;
    return this.route[this.nodeIndex] ?? null;
  }

  public buildCurrentStageConfig(): StageConfig {
    const node = this.route[this.nodeIndex] ?? this.route[0];
    const config = node ? cloneValue(node.stage) : cloneValue(BOSS_MIRROR_STAGE);
    // Single-lane rule: every node starts with ALL allies at full HP (zero carryover)
    for (const unit of config.units) {
      if (unit.team === 'ALLY') {
        if (unit.role === 'PUSHER' && this.pusherPersona === 'CONDUCTOR') {
          unit.maxHp = 2;
          unit.name = PUSHER_PERSONA_MAP[this.pusherPersona].unitName;
        } else if (unit.role === 'PUSHER') {
          unit.name = PUSHER_PERSONA_MAP[this.pusherPersona].unitName;
        } else if (unit.role === 'OBSERVER') {
          unit.name = OBSERVER_PERSONA_MAP[this.observerPersona].unitName;
        }
        unit.hp = unit.maxHp;
      }
    }
    return config;
  }

  public getCurrentBattleRules(): BattleRules {
    const diff = DIFFICULTY_MAP[this.difficulty];
    const node = this.route[this.nodeIndex];
    return {
      law: node?.law ?? null,
      difficulty: this.difficulty,
      turn1ApDelta: diff.turn1ApDelta,
      turn1MoveRangeBonus: diff.turn1MoveRangeBonus,
      n5MidlineRift: Boolean(node && !node.isBoss && diff.n5MidlineRift),
      bossExtraPhantom: Boolean(node && node.isBoss && diff.bossExtraPhantom),
      turn5EdgeRift: diff.turn5EdgeRift,
      isBossNode: Boolean(node?.isBoss),
      pusherPersona: this.pusherPersona,
      observerPersona: this.observerPersona,
      seed: ((this.runSeed + this.nodeIndex * 7919) >>> 0) || 104729,
    };
  }

  public recordNodeVictory(
    _finalUnits: ReadonlyArray<Unit>,
    turnsUsed: number,
    undosUsed: number,
  ): void {
    if (this.phase !== 'BATTLE') return;
    this.totalTurns += Math.max(1, turnsUsed);
    this.totalUndos += Math.max(0, undosUsed);

    if (this.nodeIndex >= this.route.length - 1) {
      this.saveRecord(this.difficulty);
      this.ending = resolveRoguelikeEnding(this.difficulty);
      this.phase = 'ENDING';
    } else {
      this.phase = 'TRANSITION';
    }
  }

  public advanceToNextNode(): boolean {
    if (this.phase !== 'TRANSITION') return false;
    if (this.nodeIndex >= this.route.length - 1) return false;
    this.nodeIndex += 1;
    this.phase = 'BATTLE';
    return true;
  }

  public getSnapshot(): RoguelikeRunSnapshot {
    const totalNodes = this.route.length > 0 ? this.route.length : DIFFICULTY_MAP[this.difficulty].totalNodes;
    const currentNode = this.getCurrentNode();
    const nextNode =
      this.phase === 'TRANSITION' ? (this.route[this.nodeIndex + 1] ?? null) : null;
    return {
      phase: this.phase,
      difficulty: this.difficulty,
      difficultyMeta: DIFFICULTY_MAP[this.difficulty],
      highestClearedDifficulty: this.highestClearedDifficulty,
      nodeIndex: this.nodeIndex,
      totalNodes,
      currentNode,
      nextNode,
      route: this.route.map((n) => ({ ...n, stage: cloneValue(n.stage) })),
      pusherPersona: this.pusherPersona,
      observerPersona: this.observerPersona,
      totalTurns: this.totalTurns,
      totalUndos: this.totalUndos,
      ending: this.ending ? { ...this.ending } : null,
      previewEnding: resolveRoguelikeEnding(this.difficulty),
    };
  }
}
