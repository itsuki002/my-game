import type {
  BattleRules,
  DepthModifierId,
  MemoryShardId,
  ObserverPersonaId,
  PusherPersonaId,
  StageConfig,
  Unit,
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

export interface MemoryShardMeta {
  id: MemoryShardId;
  name: string;
  shortTag: string;
  description: string;
}

export interface DepthModifierMeta {
  id: DepthModifierId;
  name: string;
  shortTag: string;
  description: string;
}

export type RoguelikeBiomeId = 'station' | 'library' | 'town';

export interface RoguelikeNodeDef {
  id: string;
  index: number;
  biomeId: RoguelikeBiomeId;
  zoneId?: string;
  title: string;
  shortTitle: string;
  stage: StageConfig;
}

export type RoguelikePhase = 'INACTIVE' | 'PREP' | 'BATTLE' | 'REWARD' | 'ENDING';

export interface RoguelikeEnding {
  id: 'STATION_GLOW' | 'LUCID_OBSERVER';
  title: string;
  subtitle: string;
  body: string;
}

export interface RoguelikeRunSnapshot {
  phase: RoguelikePhase;
  nodeIndex: number;
  totalNodes: number;
  currentNode: RoguelikeNodeDef | null;
  selectedDepths: DepthModifierId[];
  pusherPersona: PusherPersonaId;
  observerPersona: ObserverPersonaId;
  ownedShards: MemoryShardId[];
  rewardChoices: MemoryShardId[];
  allyHp: Record<string, number>;
  totalTurns: number;
  totalUndos: number;
  ending: RoguelikeEnding | null;
  previewEnding: RoguelikeEnding;
}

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

export const MEMORY_SHARDS: ReadonlyArray<MemoryShardMeta> = [
  {
    id: 'INERTIA_RESIDUE',
    name: '惯性残留',
    shortTag: '击退+1 · 多米诺',
    description: '行者「推撞」击退距离 +1 格；若发生单位互撞，被撞者也会沿同方向再击退 1 格。',
  },
  {
    id: 'REFRACT_INSIGHT',
    name: '折光识破',
    shortTag: '幻影溅射 1 伤',
    description: '观测者拆穿幻像（徘徊空风衣）时，对其上下左右相邻的真实异常体造成 1 点震荡伤害。',
  },
  {
    id: 'SHATTER_AFTERSHOCK',
    name: '破稳余震',
    shortTag: '破稳 +1 伤/+1 AP',
    description: '每当识破或互撞震碎敌人的稳固（anchored）状态时，额外造成 1 点伤害并回复 +1 AP。',
  },
  {
    id: 'FRIENDLY_FIRE_AMP',
    name: '误伤增幅',
    shortTag: '借刀伤害 +2',
    description: '敌方近战或错焦放映机光柱触发「借刀杀人（友军误伤）」时，额外造成 +2 点伤害。',
  },
  {
    id: 'FIRST_MOVER',
    name: '先手推演',
    shortTag: '首回合 +2 AP',
    description: '每场战斗的第 1 回合，额外获得 +2 点初始 AP。',
  },
  {
    id: 'LUCID_ANCHOR',
    name: '清醒锚点',
    shortTag: '清醒桥换位',
    description: '观测者每场战斗有 1 次机会，对任意「清醒桥」使用「识破」可与行者瞬间互换位置（不耗 AP）。',
  },
];

export const DEPTH_MODIFIERS: ReadonlyArray<DepthModifierMeta> = [
  {
    id: 'FLICKER_LAMPS',
    name: '频闪路灯',
    shortTag: '偶数回合隐影',
    description: '偶数回合时，所有幻像空风衣隐藏脚下假阴影与抖动穿帮线索。',
  },
  {
    id: 'EDGE_UNFOCUS',
    name: '边缘失焦',
    shortTag: '回合末外圈裂隙',
    description: '每回合结束时，棋盘最外圈随机 1 格空地退化为拟态裂隙，持续压缩战场空间。',
  },
  {
    id: 'OBSESSION_SYMBIOSIS',
    name: '执念共生',
    shortTag: '幻影护体 -1',
    description: '场上存在未拆穿的幻像时，真实异常体受到的直接推撞基础伤害 -1。',
  },
  {
    id: 'PHANTOM_PROLIFERATION',
    name: '幻影滋生',
    shortTag: '开局 +1 裂隙/幻影',
    description: '每场战斗开局额外在空地生成 1 格拟态裂隙与 1 件幻像空风衣。',
  },
  {
    id: 'OVERLOAD_UNDO',
    name: '过载回溯',
    shortTag: '3 次后生裂隙',
    description: '每场战斗前 2 次「清醒回溯」免费；从第 3 次起，每次回溯会在随机空地生成 1 格拟态裂隙。',
  },
];

export const MEMORY_SHARD_MAP: Readonly<Record<MemoryShardId, MemoryShardMeta>> = Object.fromEntries(
  MEMORY_SHARDS.map((s) => [s.id, s]),
) as Record<MemoryShardId, MemoryShardMeta>;

export const DEPTH_MODIFIER_MAP: Readonly<Record<DepthModifierId, DepthModifierMeta>> = Object.fromEntries(
  DEPTH_MODIFIERS.map((d) => [d.id, d]),
) as Record<DepthModifierId, DepthModifierMeta>;

export const ROGUELIKE_NODES: ReadonlyArray<RoguelikeNodeDef> = [
  {
    id: 'node-1-station',
    index: 0,
    biomeId: 'station',
    title: '失焦站台 · 回响',
    shortTitle: '失焦站台',
    stage: {
      width: 8,
      height: 6,
      maxAp: 3,
      obstacles: [
        [1, 0], [2, 0], [3, 0],
        [1, 1], [2, 1], [3, 1],
        [1, 2], [2, 2], [3, 2],
        [5, 3],
        [1, 4], [6, 4],
        [6, 2],
      ],
      fakeRifts: [
        [4, 3],
        [5, 4],
      ],
      units: [
        { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 3, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-anchor-1', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 4, y: 4, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
        { id: 'enemy-sniper-1', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 7, y: 3, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-phantom-1', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 2, y: 5, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      ],
    },
  },
  {
    id: 'node-2-library',
    index: 1,
    biomeId: 'library',
    title: '静默书库 · 回响',
    shortTitle: '静默书库',
    stage: {
      width: 8,
      height: 6,
      maxAp: 3,
      obstacles: [
        [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0],
        [0, 1], [0, 2], [0, 3],
        [5, 2], [5, 3],
      ],
      fakeRifts: [
        [4, 2],
        [4, 3],
      ],
      units: [
        { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 3, y: 3, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-weaver-1', name: '晴空滴雨伞', team: 'ENEMY', role: 'WEAVER_ENEMY', x: 6, y: 1, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-anchor-1', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 4, y: 5, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
        { id: 'enemy-sniper-1', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 3, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-phantom-1', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 2, y: 4, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      ],
    },
  },
  {
    id: 'node-3-town',
    index: 2,
    biomeId: 'town',
    zoneId: 'town-plaza',
    title: '晴昼河镇 · 水岸深层',
    shortTitle: '水岸深层',
    stage: {
      width: 8,
      height: 6,
      maxAp: 3,
      obstacles: [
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
        { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 1, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-anchor-1', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 4, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
        { id: 'enemy-sniper-1', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 7, y: 1, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-weaver-1', name: '晴空滴雨伞', team: 'ENEMY', role: 'WEAVER_ENEMY', x: 7, y: 4, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 3, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-phantom-1', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 2, y: 3, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
        { id: 'enemy-phantom-2', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 4, y: 4, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      ],
    },
  },
];

export function resolveRoguelikeEnding(depthCount: number): RoguelikeEnding {
  if (depthCount >= 2) {
    return {
      id: 'LUCID_OBSERVER',
      title: '《清醒观测者》',
      subtitle: '深度通关 · 真实坐标已锚定',
      body: '你穿透了书库与河镇的重叠倒影，锚定了深层梦境的真实坐标。',
    };
  }
  return {
    id: 'STATION_GLOW',
    title: '《站台微光》',
    subtitle: '常规通关 · 雾中末班',
    body: '幻觉暂时收束，末班车停靠在雾中。',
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

export class RoguelikeRun {
  private phase: RoguelikePhase = 'INACTIVE';
  private nodeIndex = 0;
  private selectedDepths: DepthModifierId[] = [];
  private pusherPersona: PusherPersonaId = 'DEFAULT';
  private observerPersona: ObserverPersonaId = 'DEFAULT';
  private ownedShards: MemoryShardId[] = [];
  private rewardChoices: MemoryShardId[] = [];
  private allyHp: Record<string, number> = {
    'ally-observer': 3,
    'ally-pusher': 3,
  };
  private totalTurns = 0;
  private totalUndos = 0;
  private ending: RoguelikeEnding | null = null;
  private runSeed = 20261226;

  public openPrep(): void {
    this.phase = 'PREP';
    this.nodeIndex = 0;
    this.ownedShards = [];
    this.rewardChoices = [];
    this.allyHp = { 'ally-observer': 3, 'ally-pusher': 3 };
    this.totalTurns = 0;
    this.totalUndos = 0;
    this.ending = null;
  }

  public setPusherPersona(id: PusherPersonaId): void {
    if (this.phase !== 'PREP') return;
    this.pusherPersona = id;
  }

  public setObserverPersona(id: ObserverPersonaId): void {
    if (this.phase !== 'PREP') return;
    this.observerPersona = id;
  }

  public toggleDepth(id: DepthModifierId): void {
    if (this.phase !== 'PREP') return;
    const idx = this.selectedDepths.indexOf(id);
    if (idx >= 0) {
      this.selectedDepths.splice(idx, 1);
    } else {
      this.selectedDepths.push(id);
    }
  }

  public startRun(seed?: number): void {
    this.runSeed = (seed ?? ((Date.now() & 0xffffffff) >>> 0)) || 20261226;
    this.phase = 'BATTLE';
    this.nodeIndex = 0;
    this.ownedShards = [];
    this.rewardChoices = [];
    this.allyHp = {
      'ally-observer': 3,
      'ally-pusher': this.pusherPersona === 'CONDUCTOR' ? 2 : 3,
    };
    this.totalTurns = 0;
    this.totalUndos = 0;
    this.ending = null;
  }

  public restartRun(seed?: number): void {
    this.startRun(seed);
  }

  public exitToRpg(): void {
    this.phase = 'INACTIVE';
    this.rewardChoices = [];
    this.ending = null;
  }

  public getCurrentNode(): RoguelikeNodeDef | null {
    if (this.phase === 'INACTIVE' || this.phase === 'PREP') return null;
    return ROGUELIKE_NODES[this.nodeIndex] ?? null;
  }

  public buildCurrentStageConfig(): StageConfig {
    const node = ROGUELIKE_NODES[this.nodeIndex] ?? ROGUELIKE_NODES[0];
    const config = cloneValue(node.stage);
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
        const carried = this.allyHp[unit.id];
        if (carried !== undefined) {
          unit.hp = Math.max(1, Math.min(unit.maxHp, carried));
        } else {
          unit.hp = Math.min(unit.hp, unit.maxHp);
        }
      }
    }
    return config;
  }

  public getCurrentBattleRules(): BattleRules {
    return {
      shards: [...this.ownedShards],
      depths: [...this.selectedDepths],
      pusherPersona: this.pusherPersona,
      observerPersona: this.observerPersona,
      seed: ((this.runSeed + this.nodeIndex * 7919) >>> 0) || 104729,
    };
  }

  private rollRewardChoices(): MemoryShardId[] {
    const pool = MEMORY_SHARDS.map((s) => s.id).filter((id) => !this.ownedShards.includes(id));
    let seed = (this.runSeed ^ Math.imul(this.nodeIndex + 1, 2654435761)) >>> 0;
    for (let i = pool.length - 1; i > 0; i--) {
      const r = lcgNext(seed);
      seed = r.nextSeed;
      const j = Math.floor(r.value * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, 3);
  }

  public recordNodeVictory(finalUnits: ReadonlyArray<Unit>, turnsUsed: number, undosUsed: number): void {
    if (this.phase !== 'BATTLE') return;
    this.totalTurns += Math.max(1, turnsUsed);
    this.totalUndos += Math.max(0, undosUsed);

    for (const u of finalUnits) {
      if (u.team === 'ALLY') {
        this.allyHp[u.id] = Math.min(u.maxHp, Math.max(1, u.hp + 1));
      }
    }

    if (this.nodeIndex >= ROGUELIKE_NODES.length - 1) {
      this.ending = resolveRoguelikeEnding(this.selectedDepths.length);
      this.rewardChoices = [];
      this.phase = 'ENDING';
    } else {
      this.rewardChoices = this.rollRewardChoices();
      this.phase = 'REWARD';
    }
  }

  public chooseShard(id: MemoryShardId): boolean {
    if (this.phase !== 'REWARD') return false;
    if (!this.rewardChoices.includes(id)) return false;
    if (!this.ownedShards.includes(id)) {
      this.ownedShards.push(id);
    }
    this.rewardChoices = [];
    this.nodeIndex = Math.min(ROGUELIKE_NODES.length - 1, this.nodeIndex + 1);
    this.phase = 'BATTLE';
    return true;
  }

  public getSnapshot(): RoguelikeRunSnapshot {
    return {
      phase: this.phase,
      nodeIndex: this.nodeIndex,
      totalNodes: ROGUELIKE_NODES.length,
      currentNode: this.getCurrentNode(),
      selectedDepths: [...this.selectedDepths],
      pusherPersona: this.pusherPersona,
      observerPersona: this.observerPersona,
      ownedShards: [...this.ownedShards],
      rewardChoices: [...this.rewardChoices],
      allyHp: { ...this.allyHp },
      totalTurns: this.totalTurns,
      totalUndos: this.totalUndos,
      ending: this.ending ? { ...this.ending } : null,
      previewEnding: resolveRoguelikeEnding(this.selectedDepths.length),
    };
  }
}
