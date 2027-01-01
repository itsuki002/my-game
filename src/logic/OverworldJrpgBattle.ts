import type { OverworldEnemyId } from './OverworldCombat.ts';
import {
  RPG_CHARACTER_DEFS,
  RPG_CHARACTER_IDS,
  RPG_ELEMENT_META,
  RPG_SKILL_MAP,
  computeCharacterStats,
  getUnlockedCharacterSkills,
  type RpgActiveSkill,
  type RpgCharacterId,
  type RpgElementTag,
} from './RpgCharacterSystem.ts';
import type { RpgProfileState } from './RpgInventory.ts';
import type { ConsumableBag, ConsumableId } from './types';

export const JRPG_MAX_BP = 5;
export const JRPG_MAX_BOOST = 3;
export const JRPG_BREAK_DAMAGE_MULT = 1.6;
export const JRPG_WEAKNESS_DAMAGE_MULT = 1.25;
export const JRPG_BREAK_BONUS_MULT = 1.35;
export const JRPG_BOOST_SKILL_STEP = 0.35;
export const JRPG_DEFEND_DAMAGE_MULT = 0.5;
export const JRPG_GUARD_STANCE_MULT = 0.6;
export const JRPG_DEFEND_SP_RECOVERY = 4;

export const SAFE_REST_BIOMES: readonly string[] = ['town', 'north_city'];

export function isSafeRestBiome(biomeId: string): boolean {
  return SAFE_REST_BIOMES.includes(biomeId);
}

export type JrpgEnemyTier = 'NORMAL' | 'ELITE' | 'BOSS';

export interface JrpgEnemyTemplate {
  id: OverworldEnemyId;
  name: string;
  tier: JrpgEnemyTier;
  maxShields: number;
  weaknesses: readonly RpgElementTag[];
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
}

export const JRPG_ENEMY_TEMPLATES: Readonly<Record<OverworldEnemyId, JrpgEnemyTemplate>> = {
  thorn_boar: {
    id: 'thorn_boar',
    name: '荆棘小野猪',
    tier: 'NORMAL',
    maxShields: 2,
    weaknesses: ['SLASH', 'WIND'],
    maxHp: 68,
    atk: 17,
    def: 7,
    spd: 13,
  },
  moss_beetle: {
    id: 'moss_beetle',
    name: '苔藓甲虫',
    tier: 'NORMAL',
    maxShields: 3,
    weaknesses: ['STRIKE', 'STAR'],
    maxHp: 82,
    atk: 15,
    def: 11,
    spd: 9,
  },
  mist_moth: {
    id: 'mist_moth',
    name: '雾林蛾',
    tier: 'NORMAL',
    maxShields: 2,
    weaknesses: ['WIND', 'STAR'],
    maxHp: 62,
    atk: 18,
    def: 6,
    spd: 16,
  },
  sluice_crab: {
    id: 'sluice_crab',
    name: '铁锈水闸蟹',
    tier: 'ELITE',
    maxShields: 4,
    weaknesses: ['STRIKE', 'WIND'],
    maxHp: 135,
    atk: 22,
    def: 13,
    spd: 11,
  },
  bronze_automaton: {
    id: 'bronze_automaton',
    name: '失修黄铜水压偶',
    tier: 'BOSS',
    maxShields: 5,
    weaknesses: ['SLASH', 'STRIKE', 'STAR'],
    maxHp: 210,
    atk: 25,
    def: 14,
    spd: 10,
  },
};

export type JrpgBattleStatus = 'ONGOING' | 'VICTORY' | 'DEFEAT' | 'RETREATED';

export interface JrpgAllyUnit {
  id: RpgCharacterId;
  templateId: RpgCharacterId;
  name: string;
  team: 'ALLY';
  level: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  atk: number;
  def: number;
  spd: number;
  bp: number;
  maxBp: number;
  spentBpThisRound: boolean;
  basicElement: 'SLASH' | 'STRIKE';
  skills: RpgActiveSkill[];
  defending: boolean;
  priorityNextRound: boolean;
  atkUpTurns: number;
  guardStanceTurns: number;
  defeated: boolean;
}

export interface JrpgEnemyUnit {
  id: string;
  templateId: OverworldEnemyId;
  name: string;
  team: 'ENEMY';
  tier: JrpgEnemyTier;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  shields: number;
  maxShields: number;
  weaknesses: readonly RpgElementTag[];
  broken: boolean;
  breakSkipRounds: number;
  charging: boolean;
  defDownTurns: number;
  defUpTurns: number;
  atkDownTurns: number;
  defeated: boolean;
  aiStep: number;
}

export interface JrpgLootPreview {
  expGained: number;
  goldGained: number;
  items: string[];
}

export interface JrpgBattleState {
  round: number;
  status: JrpgBattleStatus;
  allies: JrpgAllyUnit[];
  enemies: JrpgEnemyUnit[];
  consumables: ConsumableBag;
  turnOrder: string[];
  turnCursor: number;
  activeUnitId: string | null;
  openingBuffBadges: string[];
  lootPreview: JrpgLootPreview;
}

export type JrpgPlayerCommand =
  | { type: 'ATTACK'; targetId: string; boost: number }
  | { type: 'SKILL'; skillId: string; targetId?: string; boost: number }
  | { type: 'ITEM'; itemId: ConsumableId; targetId?: string }
  | { type: 'DEFEND' }
  | { type: 'RETREAT' };

export type JrpgBattleEvent =
  | { type: 'TURN_START'; round: number; label: string }
  | { type: 'ACTION_CAST'; unitId: string; targetId?: string; label: string }
  | {
      type: 'HIT';
      unitId: string;
      targetId: string;
      amount: number;
      isWeakness: boolean;
      isBroken: boolean;
      hpAfter: number;
      label: string;
    }
  | {
      type: 'WEAKNESS_HIT';
      unitId: string;
      targetId: string;
      shieldsAfter: number;
      element: RpgElementTag;
      label: string;
    }
  | {
      type: 'SHIELD_BREAK';
      unitId: string;
      targetId: string;
      interruptedCharge: boolean;
      label: string;
    }
  | {
      type: 'HEAL';
      unitId: string;
      targetId: string;
      amount: number;
      hpAfter?: number;
      spAfter?: number;
      label: string;
    }
  | { type: 'STATUS_APPLY'; unitId: string; targetId: string; label: string }
  | { type: 'ENEMY_CHARGE'; unitId: string; label: string }
  | { type: 'UNIT_DEFEATED'; unitId: string; targetId: string; label: string }
  | { type: 'BATTLE_END'; outcome: Exclude<JrpgBattleStatus, 'ONGOING'>; label: string };

export interface JrpgStepResult {
  state: JrpgBattleState;
  events: JrpgBattleEvent[];
}

export const JRPG_ITEM_META: Readonly<
  Record<
    ConsumableId,
    {
      id: ConsumableId;
      name: string;
      needsAllyTarget: boolean;
      canTargetDefeated?: boolean;
      description: string;
    }
  >
> = {
  HERB_BANDAGE: {
    id: 'HERB_BANDAGE',
    name: '草药绷带',
    needsAllyTarget: true,
    canTargetDefeated: true,
    description: '恢复友方 55% 最大 HP（可唤醒倒下队友至 40% HP）。',
  },
  HOT_COCOA: {
    id: 'HOT_COCOA',
    name: '热可可',
    needsAllyTarget: true,
    description: '恢复友方 45% 最大 SP 并少量回复 15% HP。',
  },
  SMOKE_BOMB: {
    id: 'SMOKE_BOMB',
    name: '烟雾弹',
    needsAllyTarget: false,
    description: '遮蔽全体敌方视线，降低敌方攻击力 2 回合。',
  },
  POCKET_SPRING: {
    id: 'POCKET_SPRING',
    name: '便携弹簧',
    needsAllyTarget: true,
    description: '立刻为友方 +1 BP 并使其下回合抢先行动。',
  },
};

function cloneState(state: JrpgBattleState): JrpgBattleState {
  if (typeof structuredClone === 'function') {
    return structuredClone(state);
  }
  return JSON.parse(JSON.stringify(state)) as JrpgBattleState;
}

function findAlly(state: JrpgBattleState, id: string | null | undefined): JrpgAllyUnit | undefined {
  if (!id) return undefined;
  return state.allies.find((u) => u.id === id);
}

function findEnemy(state: JrpgBattleState, id: string | null | undefined): JrpgEnemyUnit | undefined {
  if (!id) return undefined;
  return state.enemies.find((u) => u.id === id);
}

function clampBoost(raw: number, availableBp: number): number {
  const safe = Number.isFinite(raw) ? Math.floor(raw) : 0;
  return Math.max(0, Math.min(JRPG_MAX_BOOST, availableBp, safe));
}

function resolveAllySkills(profile: RpgProfileState, charId: RpgCharacterId): RpgActiveSkill[] {
  const member = profile.rpgParty.members[charId];
  const skills: RpgActiveSkill[] = [];
  for (const sid of member.skillLoadout) {
    const sk = RPG_SKILL_MAP[sid];
    if (sk && sk.ownerId === charId && !skills.some((x) => x.id === sk.id)) {
      skills.push({ ...sk });
    }
  }
  if (skills.length === 0) {
    return getUnlockedCharacterSkills(charId, member.level)
      .slice(0, 4)
      .map((s) => ({ ...s }));
  }
  return skills;
}

export function buildRoundTurnOrder(
  allies: readonly JrpgAllyUnit[],
  enemies: readonly JrpgEnemyUnit[],
): string[] {
  const entries: Array<{
    id: string;
    priority: number;
    spd: number;
    isAlly: number;
    index: number;
  }> = [];

  allies.forEach((u, idx) => {
    if (!u.defeated) {
      entries.push({
        id: u.id,
        priority: u.priorityNextRound ? 1 : 0,
        spd: u.spd,
        isAlly: 1,
        index: idx,
      });
    }
  });
  enemies.forEach((e, idx) => {
    if (!e.defeated && !e.broken) {
      entries.push({
        id: e.id,
        priority: 0,
        spd: e.spd,
        isAlly: 0,
        index: allies.length + idx,
      });
    }
  });

  entries.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (b.spd !== a.spd) return b.spd - a.spd;
    if (b.isAlly !== a.isAlly) return b.isAlly - a.isAlly;
    return a.index - b.index;
  });

  return entries.map((e) => e.id);
}

export function createJrpgBattle(
  profile: RpgProfileState,
  enemyTemplateIds: readonly OverworldEnemyId[],
): JrpgBattleState {
  const hasBrassCharm =
    profile.keyItems.includes('brass_pressure_charm') ||
    profile.rpgParty.members.traveler.gear.ACCESSORY === 'brass_pressure_charm' ||
    profile.rpgParty.members.observer.gear.ACCESSORY === 'brass_pressure_charm';
  const hasBreezeTuning = profile.appliedTunings.includes('tune_breeze_stride');

  const openingBp = Math.min(
    JRPG_MAX_BP,
    1 + (hasBrassCharm ? 1 : 0) + (hasBreezeTuning ? 1 : 0),
  );

  const badgeSet = new Set<string>();
  if (hasBrassCharm) badgeSet.add('稳压徽章 BP+1');
  if (hasBreezeTuning) badgeSet.add('微尘打磨 BP+1');

  const allies: JrpgAllyUnit[] = RPG_CHARACTER_IDS.map((charId) => {
    const def = RPG_CHARACTER_DEFS[charId];
    const progress = profile.rpgParty.members[charId];
    const computed = computeCharacterStats(profile.rpgParty, charId, profile);
    for (const tb of computed.tuningBadges) {
      badgeSet.add(tb);
    }
    const maxHp = computed.total.maxHp;
    const maxSp = computed.total.maxSp;
    const startHp = Math.max(1, Math.min(maxHp, Math.floor(progress.currentHp || maxHp)));
    const startSp = Math.max(0, Math.min(maxSp, Math.floor(progress.currentSp ?? maxSp)));

    return {
      id: charId,
      templateId: charId,
      name: def.name,
      team: 'ALLY',
      level: progress.level,
      hp: startHp,
      maxHp,
      sp: startSp,
      maxSp,
      atk: computed.total.atk,
      def: computed.total.def,
      spd: computed.total.spd,
      bp: openingBp,
      maxBp: JRPG_MAX_BP,
      spentBpThisRound: false,
      basicElement: charId === 'traveler' ? 'SLASH' : 'STRIKE',
      skills: resolveAllySkills(profile, charId),
      defending: false,
      priorityNextRound: false,
      atkUpTurns: 0,
      guardStanceTurns: 0,
      defeated: false,
    };
  });

  const enemies: JrpgEnemyUnit[] = enemyTemplateIds.map((tplId, idx) => {
    const tpl = JRPG_ENEMY_TEMPLATES[tplId];
    return {
      id: `enemy-${idx + 1}`,
      templateId: tpl.id,
      name: tpl.name,
      team: 'ENEMY',
      tier: tpl.tier,
      hp: tpl.maxHp,
      maxHp: tpl.maxHp,
      atk: tpl.atk,
      def: tpl.def,
      spd: tpl.spd,
      shields: tpl.maxShields,
      maxShields: tpl.maxShields,
      weaknesses: [...tpl.weaknesses],
      broken: false,
      breakSkipRounds: 0,
      charging: false,
      defDownTurns: 0,
      defUpTurns: 0,
      atkDownTurns: 0,
      defeated: false,
      aiStep: 0,
    };
  });

  const turnOrder = buildRoundTurnOrder(allies, enemies);
  return {
    round: 1,
    status: 'ONGOING',
    allies,
    enemies,
    consumables: {
      HOT_COCOA: Math.max(0, Math.floor(profile.consumables.HOT_COCOA ?? 0)),
      HERB_BANDAGE: Math.max(0, Math.floor(profile.consumables.HERB_BANDAGE ?? 0)),
      SMOKE_BOMB: Math.max(0, Math.floor(profile.consumables.SMOKE_BOMB ?? 0)),
      POCKET_SPRING: Math.max(0, Math.floor(profile.consumables.POCKET_SPRING ?? 0)),
    },
    turnOrder,
    turnCursor: 0,
    activeUnitId: turnOrder[0] ?? null,
    openingBuffBadges: [...badgeSet],
    lootPreview: { expGained: 0, goldGained: 0, items: [] },
  };
}

function checkBattleOutcome(state: JrpgBattleState, events: JrpgBattleEvent[]): boolean {
  if (state.status !== 'ONGOING') return true;
  if (state.enemies.every((e) => e.defeated)) {
    state.status = 'VICTORY';
    state.activeUnitId = null;
    events.push({ type: 'BATTLE_END', outcome: 'VICTORY', label: '战斗胜利！' });
    return true;
  }
  if (state.allies.every((a) => a.defeated)) {
    state.status = 'DEFEAT';
    state.activeUnitId = null;
    events.push({ type: 'BATTLE_END', outcome: 'DEFEAT', label: '全员暂退休整' });
    return true;
  }
  return false;
}

function computeDamageToEnemy(
  ally: JrpgAllyUnit,
  enemy: JrpgEnemyUnit,
  powerMultiplier: number,
  isWeakness: boolean,
  hasBreakBonus: boolean,
): number {
  const atkEff = ally.atk * (ally.atkUpTurns > 0 ? 1.25 : 1.0);
  const defMod = enemy.defDownTurns > 0 ? 0.72 : enemy.defUpTurns > 0 ? 1.32 : 1.0;
  const defEff = enemy.def * defMod;
  const base = Math.max(5, atkEff * 1.35 - defEff * 0.55);

  let mult = powerMultiplier;
  if (enemy.broken) {
    mult *= JRPG_BREAK_DAMAGE_MULT;
    if (hasBreakBonus) {
      mult *= JRPG_BREAK_BONUS_MULT;
    }
  } else if (isWeakness) {
    mult *= JRPG_WEAKNESS_DAMAGE_MULT;
  }
  return Math.max(1, Math.round(base * mult));
}

function computeDamageToAlly(
  enemy: JrpgEnemyUnit,
  ally: JrpgAllyUnit,
  powerMultiplier: number,
): number {
  const atkEff = enemy.atk * (enemy.atkDownTurns > 0 ? 0.72 : 1.0);
  const base = Math.max(4, atkEff * 1.25 - ally.def * 0.55);
  let mult = powerMultiplier;
  if (ally.defending) mult *= JRPG_DEFEND_DAMAGE_MULT;
  if (ally.guardStanceTurns > 0) mult *= JRPG_GUARD_STANCE_MULT;
  return Math.max(1, Math.round(base * mult));
}

function applyHitsToEnemy(
  state: JrpgBattleState,
  ally: JrpgAllyUnit,
  enemy: JrpgEnemyUnit,
  element: RpgElementTag,
  hitCount: number,
  powerMultiplier: number,
  hasBreakBonus: boolean,
  events: JrpgBattleEvent[],
): void {
  const isWeakness = enemy.weaknesses.includes(element);
  for (let i = 0; i < hitCount; i++) {
    if (enemy.defeated) break;

    if (isWeakness && !enemy.broken && enemy.shields > 0) {
      enemy.shields = Math.max(0, enemy.shields - 1);
      events.push({
        type: 'WEAKNESS_HIT',
        unitId: ally.id,
        targetId: enemy.id,
        shieldsAfter: enemy.shields,
        element,
        label: `弱点${RPG_ELEMENT_META[element].shortLabel} · 盾-1`,
      });
      if (enemy.shields === 0) {
        const interruptedCharge = enemy.charging;
        enemy.broken = true;
        enemy.breakSkipRounds = 1;
        enemy.charging = false;
        // Strip enemy from remaining turns this round
        for (let idx = state.turnOrder.length - 1; idx > state.turnCursor; idx--) {
          if (state.turnOrder[idx] === enemy.id) {
            state.turnOrder.splice(idx, 1);
          }
        }
        events.push({
          type: 'SHIELD_BREAK',
          unitId: ally.id,
          targetId: enemy.id,
          interruptedCharge,
          label: interruptedCharge ? 'BREAK! 打断蓄力!' : 'BREAK! 护盾击破!',
        });
      }
    }

    const dmg = computeDamageToEnemy(ally, enemy, powerMultiplier, isWeakness, hasBreakBonus);
    enemy.hp = Math.max(0, enemy.hp - dmg);
    events.push({
      type: 'HIT',
      unitId: ally.id,
      targetId: enemy.id,
      amount: dmg,
      isWeakness,
      isBroken: enemy.broken,
      hpAfter: enemy.hp,
      label: enemy.broken ? `-${dmg} 破防重击` : isWeakness ? `-${dmg} 弱点` : `-${dmg}`,
    });

    if (enemy.hp === 0) {
      enemy.defeated = true;
      enemy.charging = false;
      events.push({
        type: 'UNIT_DEFEATED',
        unitId: ally.id,
        targetId: enemy.id,
        label: `${enemy.name} 倒下！`,
      });
      break;
    }
  }
}

function advanceRound(state: JrpgBattleState, events: JrpgBattleEvent[]): void {
  for (const ally of state.allies) {
    if (ally.atkUpTurns > 0) ally.atkUpTurns -= 1;
    if (ally.guardStanceTurns > 0) ally.guardStanceTurns -= 1;
    if (!ally.defeated && !ally.spentBpThisRound) {
      ally.bp = Math.min(JRPG_MAX_BP, ally.bp + 1);
    }
    ally.spentBpThisRound = false;
    ally.defending = false;
  }

  for (const enemy of state.enemies) {
    if (enemy.defDownTurns > 0) enemy.defDownTurns -= 1;
    if (enemy.defUpTurns > 0) enemy.defUpTurns -= 1;
    if (enemy.atkDownTurns > 0) enemy.atkDownTurns -= 1;
    if (!enemy.defeated && enemy.broken) {
      enemy.breakSkipRounds -= 1;
      if (enemy.breakSkipRounds <= 0) {
        enemy.broken = false;
        enemy.shields = enemy.maxShields;
        events.push({
          type: 'STATUS_APPLY',
          unitId: enemy.id,
          targetId: enemy.id,
          label: `${enemy.name} 恢复护盾`,
        });
      }
    }
  }

  state.round += 1;
  state.turnOrder = buildRoundTurnOrder(state.allies, state.enemies);
  state.turnCursor = 0;
  for (const ally of state.allies) {
    ally.priorityNextRound = false;
  }
  events.push({
    type: 'TURN_START',
    round: state.round,
    label: `第 ${state.round} 回合`,
  });
}

function pickEnemyTarget(state: JrpgBattleState, enemy: JrpgEnemyUnit): JrpgAllyUnit | undefined {
  const alive = state.allies.filter((a) => !a.defeated);
  if (alive.length === 0) return undefined;
  const guardian = alive.find((a) => a.guardStanceTurns > 0);
  if (guardian) return guardian;
  return alive[(state.round + enemy.aiStep) % alive.length];
}

function runEnemyAction(
  state: JrpgBattleState,
  enemy: JrpgEnemyUnit,
  events: JrpgBattleEvent[],
): void {
  if (enemy.defeated || enemy.broken) return;

  if (enemy.templateId === 'bronze_automaton') {
    if (enemy.charging) {
      enemy.charging = false;
      events.push({
        type: 'ACTION_CAST',
        unitId: enemy.id,
        label: `${enemy.name} · 高压蒸汽冲击`,
      });
      for (const ally of state.allies) {
        if (ally.defeated) continue;
        const dmg = computeDamageToAlly(enemy, ally, 1.45);
        ally.hp = Math.max(0, ally.hp - dmg);
        events.push({
          type: 'HIT',
          unitId: enemy.id,
          targetId: ally.id,
          amount: dmg,
          isWeakness: false,
          isBroken: false,
          hpAfter: ally.hp,
          label: `-${dmg}`,
        });
        if (ally.hp === 0) {
          ally.defeated = true;
          events.push({
            type: 'UNIT_DEFEATED',
            unitId: enemy.id,
            targetId: ally.id,
            label: `${ally.name} 倒下`,
          });
        }
      }
      enemy.aiStep += 1;
      return;
    }
    if (enemy.aiStep % 2 === 1) {
      enemy.charging = true;
      enemy.aiStep += 1;
      events.push({
        type: 'ENEMY_CHARGE',
        unitId: enemy.id,
        label: `⚡ ${enemy.name} 高压蓄力！破盾可打断`,
      });
      return;
    }
    const target = pickEnemyTarget(state, enemy);
    enemy.aiStep += 1;
    if (!target) return;
    events.push({
      type: 'ACTION_CAST',
      unitId: enemy.id,
      targetId: target.id,
      label: `${enemy.name} · 黄铜重拳`,
    });
    const dmg = computeDamageToAlly(enemy, target, 1.05);
    target.hp = Math.max(0, target.hp - dmg);
    events.push({
      type: 'HIT',
      unitId: enemy.id,
      targetId: target.id,
      amount: dmg,
      isWeakness: false,
      isBroken: false,
      hpAfter: target.hp,
      label: `-${dmg}`,
    });
    if (target.hp === 0) {
      target.defeated = true;
      events.push({
        type: 'UNIT_DEFEATED',
        unitId: enemy.id,
        targetId: target.id,
        label: `${target.name} 倒下`,
      });
    }
    return;
  }

  if (enemy.templateId === 'sluice_crab') {
    if (enemy.aiStep % 2 === 1 && enemy.defUpTurns === 0) {
      enemy.defUpTurns = 2;
      enemy.aiStep += 1;
      events.push({
        type: 'ACTION_CAST',
        unitId: enemy.id,
        targetId: enemy.id,
        label: `${enemy.name} · 铁壳硬化`,
      });
      events.push({
        type: 'STATUS_APPLY',
        unitId: enemy.id,
        targetId: enemy.id,
        label: '防御提升',
      });
      return;
    }
    const target = pickEnemyTarget(state, enemy);
    enemy.aiStep += 1;
    if (!target) return;
    events.push({
      type: 'ACTION_CAST',
      unitId: enemy.id,
      targetId: target.id,
      label: `${enemy.name} · 重钳横拍`,
    });
    const dmg = computeDamageToAlly(enemy, target, 1.2);
    target.hp = Math.max(0, target.hp - dmg);
    events.push({
      type: 'HIT',
      unitId: enemy.id,
      targetId: target.id,
      amount: dmg,
      isWeakness: false,
      isBroken: false,
      hpAfter: target.hp,
      label: `-${dmg}`,
    });
    if (target.hp === 0) {
      target.defeated = true;
      events.push({
        type: 'UNIT_DEFEATED',
        unitId: enemy.id,
        targetId: target.id,
        label: `${target.name} 倒下`,
      });
    }
    return;
  }

  const target = pickEnemyTarget(state, enemy);
  enemy.aiStep += 1;
  if (!target) return;
  events.push({
    type: 'ACTION_CAST',
    unitId: enemy.id,
    targetId: target.id,
    label: `${enemy.name} · 扑击`,
  });
  const dmg = computeDamageToAlly(enemy, target, 1.0);
  target.hp = Math.max(0, target.hp - dmg);
  events.push({
    type: 'HIT',
    unitId: enemy.id,
    targetId: target.id,
    amount: dmg,
    isWeakness: false,
    isBroken: false,
    hpAfter: target.hp,
    label: `-${dmg}`,
  });
  if (target.hp === 0) {
    target.defeated = true;
    events.push({
      type: 'UNIT_DEFEATED',
      unitId: enemy.id,
      targetId: target.id,
      label: `${target.name} 倒下`,
    });
  }
}

export function advanceToNextAllyTurn(input: JrpgBattleState): JrpgStepResult {
  const state = cloneState(input);
  const events: JrpgBattleEvent[] = [];

  if (checkBattleOutcome(state, events)) {
    return { state, events };
  }

  let safety = 0;
  while (state.status === 'ONGOING' && safety < 48) {
    safety += 1;
    if (state.turnCursor >= state.turnOrder.length) {
      advanceRound(state, events);
      if (state.turnOrder.length === 0) break;
      continue;
    }

    const actorId = state.turnOrder[state.turnCursor];
    const ally = findAlly(state, actorId);
    if (ally) {
      if (ally.defeated) {
        state.turnCursor += 1;
        continue;
      }
      state.activeUnitId = ally.id;
      return { state, events };
    }

    const enemy = findEnemy(state, actorId);
    if (!enemy || enemy.defeated || enemy.broken) {
      state.turnCursor += 1;
      continue;
    }

    state.activeUnitId = enemy.id;
    runEnemyAction(state, enemy, events);
    if (checkBattleOutcome(state, events)) {
      return { state, events };
    }
    state.turnCursor += 1;
  }

  state.activeUnitId = null;
  return { state, events };
}

export function executePlayerCommand(
  input: JrpgBattleState,
  command: JrpgPlayerCommand,
): JrpgStepResult {
  if (input.status !== 'ONGOING') {
    return { state: cloneState(input), events: [] };
  }

  let state = cloneState(input);
  const events: JrpgBattleEvent[] = [];

  if (command.type === 'RETREAT') {
    state.status = 'RETREATED';
    state.activeUnitId = null;
    events.push({ type: 'BATTLE_END', outcome: 'RETREATED', label: '已安全撤退' });
    return { state, events };
  }

  // Ensure an alive ally holds the turn
  let ally = findAlly(state, state.activeUnitId);
  if (!ally || ally.defeated) {
    const prep = advanceToNextAllyTurn(state);
    state = prep.state;
    events.push(...prep.events);
    if (state.status !== 'ONGOING') {
      return { state, events };
    }
    ally = findAlly(state, state.activeUnitId);
    if (!ally || ally.defeated) {
      return { state, events };
    }
  }

  if (command.type === 'ATTACK') {
    const target =
      findEnemy(state, command.targetId) ?? state.enemies.find((e) => !e.defeated);
    if (!target || target.defeated) {
      return { state, events };
    }
    const boost = clampBoost(command.boost, ally.bp);
    ally.bp -= boost;
    ally.spentBpThisRound = boost > 0;

    const hits = 1 + boost;
    events.push({
      type: 'ACTION_CAST',
      unitId: ally.id,
      targetId: target.id,
      label: boost > 0 ? `${ally.name} · 蓄力普攻 ×${hits}` : `${ally.name} · 普攻`,
    });
    applyHitsToEnemy(state, ally, target, ally.basicElement, hits, 1.0, false, events);
  } else if (command.type === 'SKILL') {
    const skill = ally.skills.find((s) => s.id === command.skillId);
    if (!skill || ally.sp < skill.spCost) {
      return { state, events };
    }
    const boost = clampBoost(command.boost, ally.bp);
    ally.sp -= skill.spCost;
    ally.bp -= boost;
    ally.spentBpThisRound = boost > 0;

    const boostMult = 1 + JRPG_BOOST_SKILL_STEP * boost;
    const effMult = skill.powerMultiplier * boostMult;
    const duration = 2 + boost;

    events.push({
      type: 'ACTION_CAST',
      unitId: ally.id,
      targetId: command.targetId,
      label: boost > 0 ? `${ally.name} · ${skill.name} (BP+${boost})` : `${ally.name} · ${skill.name}`,
    });

    if (skill.effectTag === 'HEAL') {
      const targets =
        skill.targetScope === 'ALL_ALLIES'
          ? state.allies.filter((a) => !a.defeated)
          : [findAlly(state, command.targetId) ?? ally].filter((a) => !a.defeated);
      for (const t of targets) {
        const healAmt = Math.max(8, Math.round((ally.atk * 1.45 + 14) * effMult));
        t.hp = Math.min(t.maxHp, t.hp + healAmt);
        events.push({
          type: 'HEAL',
          unitId: ally.id,
          targetId: t.id,
          amount: healAmt,
          hpAfter: t.hp,
          label: `+${healAmt} HP`,
        });
      }
    } else if (skill.effectTag === 'ATK_UP') {
      const targets =
        skill.targetScope === 'ALL_ALLIES'
          ? state.allies.filter((a) => !a.defeated)
          : [ally];
      for (const t of targets) {
        t.atkUpTurns = Math.max(t.atkUpTurns, duration);
        events.push({
          type: 'STATUS_APPLY',
          unitId: ally.id,
          targetId: t.id,
          label: `攻击提升 ${duration}回合`,
        });
      }
    } else if (skill.effectTag === 'GUARD_STANCE') {
      ally.guardStanceTurns = Math.max(ally.guardStanceTurns, duration);
      ally.defending = true;
      events.push({
        type: 'STATUS_APPLY',
        unitId: ally.id,
        targetId: ally.id,
        label: `护势减伤 ${duration}回合`,
      });
    } else {
      const targets =
        skill.targetScope === 'ALL_ENEMIES'
          ? state.enemies.filter((e) => !e.defeated)
          : [findEnemy(state, command.targetId) ?? state.enemies.find((e) => !e.defeated)].filter(
              (e): e is JrpgEnemyUnit => Boolean(e && !e.defeated),
            );
      for (const target of targets) {
        applyHitsToEnemy(
          state,
          ally,
          target,
          skill.element,
          skill.hitCount,
          effMult,
          skill.effectTag === 'BREAK_BONUS',
          events,
        );
        if (!target.defeated && skill.effectTag === 'DEF_DOWN') {
          target.defDownTurns = Math.max(target.defDownTurns, duration);
          events.push({
            type: 'STATUS_APPLY',
            unitId: ally.id,
            targetId: target.id,
            label: `防御降低 ${duration}回合`,
          });
        }
      }
    }
  } else if (command.type === 'ITEM') {
    const stock = state.consumables[command.itemId] ?? 0;
    if (stock <= 0) {
      return { state, events };
    }
    const meta = JRPG_ITEM_META[command.itemId];
    state.consumables[command.itemId] = stock - 1;
    events.push({
      type: 'ACTION_CAST',
      unitId: ally.id,
      targetId: command.targetId,
      label: `${ally.name} 使用「${meta.name}」`,
    });

    if (command.itemId === 'HERB_BANDAGE') {
      const target = findAlly(state, command.targetId) ?? ally;
      if (target.defeated) {
        target.defeated = false;
        const reviveHp = Math.max(1, Math.round(target.maxHp * 0.4));
        target.hp = reviveHp;
        events.push({
          type: 'HEAL',
          unitId: ally.id,
          targetId: target.id,
          amount: reviveHp,
          hpAfter: target.hp,
          label: `苏醒 +${reviveHp} HP`,
        });
      } else {
        const amt = Math.max(10, Math.round(target.maxHp * 0.55));
        target.hp = Math.min(target.maxHp, target.hp + amt);
        events.push({
          type: 'HEAL',
          unitId: ally.id,
          targetId: target.id,
          amount: amt,
          hpAfter: target.hp,
          label: `+${amt} HP`,
        });
      }
    } else if (command.itemId === 'HOT_COCOA') {
      const target = findAlly(state, command.targetId);
      const safeTarget = target && !target.defeated ? target : ally;
      const spAmt = Math.max(6, Math.round(safeTarget.maxSp * 0.45));
      const hpAmt = Math.max(4, Math.round(safeTarget.maxHp * 0.15));
      safeTarget.sp = Math.min(safeTarget.maxSp, safeTarget.sp + spAmt);
      safeTarget.hp = Math.min(safeTarget.maxHp, safeTarget.hp + hpAmt);
      events.push({
        type: 'HEAL',
        unitId: ally.id,
        targetId: safeTarget.id,
        amount: spAmt,
        hpAfter: safeTarget.hp,
        spAfter: safeTarget.sp,
        label: `+${spAmt} SP · +${hpAmt} HP`,
      });
    } else if (command.itemId === 'SMOKE_BOMB') {
      for (const enemy of state.enemies) {
        if (enemy.defeated) continue;
        enemy.atkDownTurns = Math.max(enemy.atkDownTurns, 2);
        events.push({
          type: 'STATUS_APPLY',
          unitId: ally.id,
          targetId: enemy.id,
          label: '烟雾蔽目 · 攻降',
        });
      }
    } else if (command.itemId === 'POCKET_SPRING') {
      const target = findAlly(state, command.targetId);
      const safeTarget = target && !target.defeated ? target : ally;
      safeTarget.bp = Math.min(JRPG_MAX_BP, safeTarget.bp + 1);
      safeTarget.priorityNextRound = true;
      events.push({
        type: 'STATUS_APPLY',
        unitId: ally.id,
        targetId: safeTarget.id,
        label: '+1 BP · 下回合先手',
      });
    }
  } else if (command.type === 'DEFEND') {
    ally.defending = true;
    ally.priorityNextRound = true;
    const spGain = Math.min(ally.maxSp - ally.sp, JRPG_DEFEND_SP_RECOVERY);
    ally.sp = Math.min(ally.maxSp, ally.sp + JRPG_DEFEND_SP_RECOVERY);
    events.push({
      type: 'ACTION_CAST',
      unitId: ally.id,
      targetId: ally.id,
      label: `${ally.name} · 防御`,
    });
    events.push({
      type: 'STATUS_APPLY',
      unitId: ally.id,
      targetId: ally.id,
      label: spGain > 0 ? `减伤50% · SP+${spGain} · 先手` : '减伤50% · 下回合先手',
    });
  }

  if (checkBattleOutcome(state, events)) {
    return { state, events };
  }

  state.turnCursor += 1;
  const next = advanceToNextAllyTurn(state);
  return {
    state: next.state,
    events: [...events, ...next.events],
  };
}
