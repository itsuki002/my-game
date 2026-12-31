import type { OverworldTuningBonus } from './DeepSimRewards.ts';

export const MORALE_MIN = -20;
export const MORALE_MAX = 20;
export const MORALE_STEP_DIVISOR = 5;
export const MORALE_CLASH_DELTA = 3;
export const MAX_CONSECUTIVE_TIES = 3;

export type ClashSkillKind = 'STRIKE' | 'GUARD' | 'COUNTER';

export interface ClashSkill {
  id: string;
  name: string;
  basePower: number;
  segmentBonus: number;
  segments: 1 | 2 | 3;
  kind: ClashSkillKind;
  description: string;
}

export type CombatTeam = 'ALLY' | 'ENEMY';

export type OverworldEnemyId =
  | 'thorn_boar'
  | 'moss_beetle'
  | 'mist_moth'
  | 'sluice_crab'
  | 'bronze_automaton';

export type OverworldCombatStatus = 'ONGOING' | 'VICTORY' | 'DEFEAT' | 'RETREATED';

export interface OverworldCombatant {
  id: string;
  templateId: string;
  name: string;
  team: CombatTeam;
  hp: number;
  maxHp: number;
  staggerThreshold: number;
  staggered: boolean;
  defeated: boolean;
  morale: number;
  skills: ClashSkill[];
  powerBonus?: number;
  defenseBonus?: number;
}

export interface PartyMemberInput {
  id: string;
  name: string;
  maxHp: number;
  hp?: number;
  staggerThreshold?: number;
  morale?: number;
  skills?: ClashSkill[];
  templateId?: string;
  powerBonus?: number;
  defenseBonus?: number;
}

export interface OverworldEnemyTemplate {
  id: OverworldEnemyId;
  name: string;
  maxHp: number;
  staggerThreshold: number;
  skills: ClashSkill[];
  powerBonus?: number;
  defenseBonus?: number;
}

export interface EnemyPlannedAction {
  enemyId: string;
  skillId: string;
  targetAllyId: string;
}

export interface ClashPair {
  attackerId: string;
  attackerSkillId: string;
  defenderId: string;
  defenderSkillId?: string | null;
}

export type ClashEventLog =
  | {
      type: 'ROUND_START';
      round: number;
      aliveAllyIds: string[];
      aliveEnemyIds: string[];
    }
  | {
      type: 'CLASH_STEP';
      round: number;
      clashIndex: number;
      stepIndex: number;
      attackerId: string;
      defenderId: string;
      attackerSkillId: string;
      defenderSkillId: string;
      attackerSegments: number;
      defenderSegments: number;
      attackerPower: number;
      defenderPower: number;
      attackerMoraleBonus: number;
      defenderMoraleBonus: number;
      result: 'ATTACKER_WIN' | 'DEFENDER_WIN' | 'TIE' | 'TIE_CANCELLED';
      consecutiveTies: number;
    }
  | {
      type: 'SEGMENT_SHATTER';
      round: number;
      clashIndex: number;
      stepIndex: number;
      winnerId: string;
      targetId: string;
      skillId: string;
      segmentsBefore: number;
      segmentsAfter: number;
    }
  | {
      type: 'MORALE_SHIFT';
      round: number;
      clashIndex: number;
      stepIndex: number;
      unitId: string;
      requestedDelta: number;
      delta: number;
      moraleBefore: number;
      moraleAfter: number;
      reason: 'CLASH_WIN' | 'CLASH_LOSS';
    }
  | {
      type: 'DAMAGE_HIT';
      round: number;
      clashIndex: number;
      attackerId: string;
      targetId: string;
      skillId: string;
      hitIndex: number;
      totalHits: number;
      rawDamage: number;
      mitigated: number;
      damage: number;
      hpBefore: number;
      hpAfter: number;
      staggered: boolean;
      triggeredStagger: boolean;
      unopposed: boolean;
    }
  | {
      type: 'UNIT_DEFEATED';
      round: number;
      clashIndex: number;
      unitId: string;
      unitName: string;
      team: CombatTeam;
      byUnitId: string;
    }
  | {
      type: 'COMBAT_END';
      round: number;
      status: Exclude<OverworldCombatStatus, 'ONGOING'>;
      survivingAllyIds: string[];
      survivingEnemyIds: string[];
    };

export interface OverworldEncounterState {
  round: number;
  status: OverworldCombatStatus;
  allies: OverworldCombatant[];
  enemies: OverworldCombatant[];
  enemyIntents: EnemyPlannedAction[];
  pendingPairs: ClashPair[];
  eventHistory: ClashEventLog[];
}

export interface ClashResolutionResult {
  outcome: 'ATTACKER_WIN' | 'DEFENDER_WIN' | 'DRAW_CANCELLED';
  winnerId: string | null;
  loserId: string | null;
  attacker: OverworldCombatant;
  defender: OverworldCombatant;
  attackerSegmentsLeft: number;
  defenderSegmentsLeft: number;
  stepsExecuted: number;
  consecutiveTiesEnded: boolean;
  totalDamageDealt: number;
  events: ClashEventLog[];
}

export interface CombatRoundResult {
  state: OverworldEncounterState;
  events: ClashEventLog[];
}

export const OVERWORLD_PARTY_SKILLS: Readonly<Record<string, ReadonlyArray<ClashSkill>>> = {
  'ally-pusher': [
    {
      id: 'pusher_shoulder_check',
      name: '沉肩冲撞',
      basePower: 5,
      segmentBonus: 1,
      segments: 2,
      kind: 'STRIKE',
      description: '稳健的两段前压打击，适合正面拼段。',
    },
    {
      id: 'pusher_triple_stride',
      name: '三连步击',
      basePower: 4,
      segmentBonus: 1,
      segments: 3,
      kind: 'STRIKE',
      description: '借势连出的三段轻击，破段后余势可观。',
    },
    {
      id: 'pusher_iron_brace',
      name: '横臂格架',
      basePower: 6,
      segmentBonus: 1,
      segments: 1,
      kind: 'GUARD',
      description: '高威力单段架势，即使落败也可减半承受伤害。',
    },
  ],
  'ally-observer': [
    {
      id: 'observer_lantern_arc',
      name: '提灯弧扫',
      basePower: 4,
      segmentBonus: 2,
      segments: 2,
      kind: 'STRIKE',
      description: '首段爆发较强的双段光弧，士气顺风时格外锐利。',
    },
    {
      id: 'observer_prism_counter',
      name: '折镜反制',
      basePower: 5,
      segmentBonus: 1,
      segments: 2,
      kind: 'COUNTER',
      description: '反制型双段架势，胜出时伤害 +1，落败亦可小幅卸力。',
    },
    {
      id: 'observer_steady_ward',
      name: '定神护幕',
      basePower: 5,
      segmentBonus: 1,
      segments: 2,
      kind: 'GUARD',
      description: '兼顾守势与稳健拼段的双段护幕。',
    },
  ],
};

export const OVERWORLD_ENEMY_TEMPLATES: Readonly<Record<OverworldEnemyId, OverworldEnemyTemplate>> = {
  thorn_boar: {
    id: 'thorn_boar',
    name: '荆棘小野猪',
    maxHp: 22,
    staggerThreshold: 8,
    skills: [
      {
        id: 'boar_bramble_rush',
        name: '棘刺奔突',
        basePower: 4,
        segmentBonus: 1,
        segments: 2,
        kind: 'STRIKE',
        description: '低头裹着碎叶猛冲而来的两段撞击。',
      },
      {
        id: 'boar_tusk_heave',
        name: '獠牙上挑',
        basePower: 6,
        segmentBonus: 1,
        segments: 1,
        kind: 'STRIKE',
        description: '蓄势沉重的单段獠牙重挑。',
      },
    ],
  },
  moss_beetle: {
    id: 'moss_beetle',
    name: '苔藓甲虫',
    maxHp: 26,
    staggerThreshold: 9,
    skills: [
      {
        id: 'beetle_shell_guard',
        name: '苔壳蜷守',
        basePower: 5,
        segmentBonus: 1,
        segments: 2,
        kind: 'GUARD',
        description: '覆满湿润青苔的厚甲防御，稳重耐撞。',
      },
      {
        id: 'beetle_horn_ram',
        name: '钝角顶撞',
        basePower: 4,
        segmentBonus: 1,
        segments: 2,
        kind: 'STRIKE',
        description: '借着甲壳惯性发动的两段角击。',
      },
    ],
  },
  mist_moth: {
    id: 'mist_moth',
    name: '雾林蛾',
    maxHp: 18,
    staggerThreshold: 7,
    skills: [
      {
        id: 'moth_pollen_flutter',
        name: '雾粉连扑',
        basePower: 3,
        segmentBonus: 1,
        segments: 3,
        kind: 'STRIKE',
        description: '轻盈却绵密的三段磷粉振翅扑击。',
      },
      {
        id: 'moth_veil_counter',
        name: '薄雾回掠',
        basePower: 4,
        segmentBonus: 1,
        segments: 2,
        kind: 'COUNTER',
        description: '借林间薄雾绕身回掠的两段反制招式。',
      },
    ],
  },
  sluice_crab: {
    id: 'sluice_crab',
    name: '铁锈水闸蟹',
    maxHp: 38,
    staggerThreshold: 12,
    defenseBonus: 1,
    skills: [
      {
        id: 'crab_iron_pincer_guard',
        name: '铁螯封闸',
        basePower: 6,
        segmentBonus: 1,
        segments: 2,
        kind: 'GUARD',
        description: '厚重锈甲双钳合拢护身，即使落败也可大幅减伤。',
      },
      {
        id: 'crab_rust_counter',
        name: '锈钳反夹',
        basePower: 5,
        segmentBonus: 1,
        segments: 2,
        kind: 'COUNTER',
        description: '顺势卡住攻势的反击钳击，胜出时伤害 +1。',
      },
      {
        id: 'crab_clamp_crush',
        name: '重钳砸击',
        basePower: 5,
        segmentBonus: 1,
        segments: 2,
        kind: 'STRIKE',
        description: '沉重有力的双段铁钳压砸。',
      },
    ],
  },
  bronze_automaton: {
    id: 'bronze_automaton',
    name: '失修黄铜水压偶',
    maxHp: 56,
    staggerThreshold: 16,
    defenseBonus: 1,
    skills: [
      {
        id: 'automaton_steam_vent',
        name: '泄压蒸汽冲',
        basePower: 5,
        segmentBonus: 1,
        segments: 2,
        kind: 'STRIKE',
        description: '伴随嘶鸣蒸汽喷涌的两段突进重拳。',
      },
      {
        id: 'automaton_pressure_barrage',
        name: '三联水压重锤',
        basePower: 5,
        segmentBonus: 1,
        segments: 3,
        kind: 'STRIKE',
        description: '满压驱动的三段连环重锤，正面硬拼压迫感十足。',
      },
      {
        id: 'automaton_brass_bulwark',
        name: '黄铜阀盾',
        basePower: 6,
        segmentBonus: 1,
        segments: 2,
        kind: 'GUARD',
        description: '厚实铜盾蓄压架势，稳健招架并重整节奏。',
      },
    ],
  },
};

function cloneSkill(skill: ClashSkill): ClashSkill {
  return { ...skill };
}

function cloneCombatant(unit: OverworldCombatant): OverworldCombatant {
  return {
    ...unit,
    skills: unit.skills.map(cloneSkill),
  };
}

function cloneEncounterState(state: OverworldEncounterState): OverworldEncounterState {
  return {
    round: state.round,
    status: state.status,
    allies: state.allies.map(cloneCombatant),
    enemies: state.enemies.map(cloneCombatant),
    enemyIntents: state.enemyIntents.map((intent) => ({ ...intent })),
    pendingPairs: state.pendingPairs.map((pair) => ({ ...pair })),
    eventHistory: state.eventHistory.map((ev) => ({ ...ev })),
  };
}

export function clampMorale(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const truncated = Math.trunc(value);
  const clamped = Math.max(MORALE_MIN, Math.min(MORALE_MAX, truncated));
  return clamped === 0 ? 0 : clamped;
}

export function getMoralePowerBonus(morale: number): number {
  const bonus = Math.trunc(clampMorale(morale) / MORALE_STEP_DIVISOR);
  return bonus === 0 ? 0 : bonus;
}

export function computeClashPower(
  unit: Pick<OverworldCombatant, 'morale' | 'powerBonus'>,
  skill: Pick<ClashSkill, 'basePower' | 'segmentBonus'>,
  remainingSegments: number,
): number {
  const seg = Math.max(0, Math.floor(remainingSegments));
  return skill.basePower + seg * skill.segmentBonus + getMoralePowerBonus(unit.morale) + (unit.powerBonus ?? 0);
}

export function createDefaultOverworldParty(options?: {
  openingMoraleBonus?: number;
  powerBonus?: number;
  defenseBonus?: number;
}): OverworldCombatant[] {
  const openingMorale = clampMorale(options?.openingMoraleBonus ?? 0);
  const powerBonus = options?.powerBonus ?? 0;
  const defenseBonus = options?.defenseBonus ?? 0;
  return [
    {
      id: 'ally-pusher',
      templateId: 'ally-pusher',
      name: '行者',
      team: 'ALLY',
      hp: 28,
      maxHp: 28,
      staggerThreshold: 9,
      staggered: false,
      defeated: false,
      morale: openingMorale,
      skills: OVERWORLD_PARTY_SKILLS['ally-pusher'].map(cloneSkill),
      powerBonus,
      defenseBonus,
    },
    {
      id: 'ally-observer',
      templateId: 'ally-observer',
      name: '观测者',
      team: 'ALLY',
      hp: 24,
      maxHp: 24,
      staggerThreshold: 8,
      staggered: false,
      defeated: false,
      morale: openingMorale,
      skills: OVERWORLD_PARTY_SKILLS['ally-observer'].map(cloneSkill),
      powerBonus,
      defenseBonus,
    },
  ];
}

function normalizePartyMember(member: OverworldCombatant | PartyMemberInput): OverworldCombatant {
  const defaultSkills =
    OVERWORLD_PARTY_SKILLS[member.id] ??
    OVERWORLD_PARTY_SKILLS[member.templateId ?? ''] ??
    OVERWORLD_PARTY_SKILLS['ally-pusher'];
  const maxHp = Math.max(1, Math.floor(member.maxHp));
  const rawHp = member.hp === undefined ? maxHp : Math.floor(member.hp);
  const hp = Math.max(0, Math.min(maxHp, rawHp));
  const staggerThreshold =
    member.staggerThreshold === undefined
      ? Math.max(1, Math.floor(maxHp / 3))
      : Math.max(0, Math.floor(member.staggerThreshold));
  const skills =
    member.skills && member.skills.length > 0
      ? member.skills.map(cloneSkill)
      : defaultSkills.map(cloneSkill);

  return {
    id: member.id,
    templateId: member.templateId ?? member.id,
    name: member.name,
    team: 'ALLY',
    hp,
    maxHp,
    staggerThreshold,
    staggered: hp > 0 && hp <= staggerThreshold,
    defeated: hp === 0,
    morale: clampMorale(member.morale ?? 0),
    skills,
    powerBonus: member.powerBonus ?? 0,
    defenseBonus: member.defenseBonus ?? 0,
  };
}

function applyMoraleShift(
  unit: OverworldCombatant,
  requestedDelta: number,
  round: number,
  clashIndex: number,
  stepIndex: number,
  reason: 'CLASH_WIN' | 'CLASH_LOSS',
  events: ClashEventLog[],
): void {
  const moraleBefore = unit.morale;
  const moraleAfter = clampMorale(moraleBefore + requestedDelta);
  unit.morale = moraleAfter;
  events.push({
    type: 'MORALE_SHIFT',
    round,
    clashIndex,
    stepIndex,
    unitId: unit.id,
    requestedDelta,
    delta: moraleAfter - moraleBefore,
    moraleBefore,
    moraleAfter,
    reason,
  });
}

function applyDamageSequence(
  attacker: OverworldCombatant,
  atkSkill: ClashSkill,
  target: OverworldCombatant,
  defenderSkill: ClashSkill | null,
  hits: number,
  round: number,
  clashIndex: number,
  unopposed: boolean,
  events: ClashEventLog[],
): number {
  let totalDamage = 0;
  const totalHits = Math.max(0, Math.floor(hits));

  for (let hitIndex = 1; hitIndex <= totalHits; hitIndex++) {
    if (target.defeated) break;

    const rawBase = Math.max(
      1,
      atkSkill.basePower +
        (hitIndex - 1) * atkSkill.segmentBonus +
        getMoralePowerBonus(attacker.morale) +
        (attacker.powerBonus ?? 0),
    );
    const offenseAdjusted =
      atkSkill.kind === 'GUARD'
        ? Math.max(1, Math.floor(rawBase * 0.5))
        : atkSkill.kind === 'COUNTER'
          ? rawBase + 1
          : rawBase;

    let afterSkillMit = offenseAdjusted;
    if (defenderSkill) {
      if (defenderSkill.kind === 'GUARD') {
        afterSkillMit = Math.max(1, Math.floor(offenseAdjusted * 0.5));
      } else if (defenderSkill.kind === 'COUNTER') {
        afterSkillMit = Math.max(1, offenseAdjusted - 1);
      }
    }

    const damage = Math.max(1, afterSkillMit - (target.defenseBonus ?? 0));
    const mitigated = Math.max(0, offenseAdjusted - damage);
    const hpBefore = target.hp;
    const hpAfter = Math.max(0, hpBefore - damage);
    const wasStaggered = target.staggered;

    target.hp = hpAfter;
    if (hpAfter > 0 && hpAfter <= target.staggerThreshold) {
      target.staggered = true;
    }
    const triggeredStagger = !wasStaggered && target.staggered;
    totalDamage += damage;

    events.push({
      type: 'DAMAGE_HIT',
      round,
      clashIndex,
      attackerId: attacker.id,
      targetId: target.id,
      skillId: atkSkill.id,
      hitIndex,
      totalHits,
      rawDamage: offenseAdjusted,
      mitigated,
      damage,
      hpBefore,
      hpAfter,
      staggered: target.staggered,
      triggeredStagger,
      unopposed,
    });

    if (hpAfter === 0) {
      target.defeated = true;
      events.push({
        type: 'UNIT_DEFEATED',
        round,
        clashIndex,
        unitId: target.id,
        unitName: target.name,
        team: target.team,
        byUnitId: attacker.id,
      });
      break;
    }
  }

  return totalDamage;
}

export function resolveClash(
  attacker: OverworldCombatant,
  atkSkill: ClashSkill,
  defender: OverworldCombatant,
  defSkill: ClashSkill,
  meta?: { round?: number; clashIndex?: number },
): ClashResolutionResult {
  const round = meta?.round ?? 1;
  const clashIndex = meta?.clashIndex ?? 0;
  const atk = cloneCombatant(attacker);
  const def = cloneCombatant(defender);
  const events: ClashEventLog[] = [];

  let atkSeg: number = atkSkill.segments;
  let defSeg: number = defSkill.segments;
  let consecutiveTies = 0;
  let stepsExecuted = 0;
  let consecutiveTiesEnded = false;

  while (atkSeg > 0 && defSeg > 0) {
    stepsExecuted += 1;
    const atkMoraleBonus = getMoralePowerBonus(atk.morale);
    const defMoraleBonus = getMoralePowerBonus(def.morale);
    const atkPower = computeClashPower(atk, atkSkill, atkSeg);
    const defPower = computeClashPower(def, defSkill, defSeg);

    if (atkPower > defPower) {
      consecutiveTies = 0;
      events.push({
        type: 'CLASH_STEP',
        round,
        clashIndex,
        stepIndex: stepsExecuted,
        attackerId: atk.id,
        defenderId: def.id,
        attackerSkillId: atkSkill.id,
        defenderSkillId: defSkill.id,
        attackerSegments: atkSeg,
        defenderSegments: defSeg,
        attackerPower: atkPower,
        defenderPower: defPower,
        attackerMoraleBonus: atkMoraleBonus,
        defenderMoraleBonus: defMoraleBonus,
        result: 'ATTACKER_WIN',
        consecutiveTies: 0,
      });
      const before = defSeg;
      defSeg = Math.max(0, defSeg - 1);
      events.push({
        type: 'SEGMENT_SHATTER',
        round,
        clashIndex,
        stepIndex: stepsExecuted,
        winnerId: atk.id,
        targetId: def.id,
        skillId: defSkill.id,
        segmentsBefore: before,
        segmentsAfter: defSeg,
      });
      applyMoraleShift(atk, MORALE_CLASH_DELTA, round, clashIndex, stepsExecuted, 'CLASH_WIN', events);
      applyMoraleShift(def, -MORALE_CLASH_DELTA, round, clashIndex, stepsExecuted, 'CLASH_LOSS', events);
    } else if (defPower > atkPower) {
      consecutiveTies = 0;
      events.push({
        type: 'CLASH_STEP',
        round,
        clashIndex,
        stepIndex: stepsExecuted,
        attackerId: atk.id,
        defenderId: def.id,
        attackerSkillId: atkSkill.id,
        defenderSkillId: defSkill.id,
        attackerSegments: atkSeg,
        defenderSegments: defSeg,
        attackerPower: atkPower,
        defenderPower: defPower,
        attackerMoraleBonus: atkMoraleBonus,
        defenderMoraleBonus: defMoraleBonus,
        result: 'DEFENDER_WIN',
        consecutiveTies: 0,
      });
      const before = atkSeg;
      atkSeg = Math.max(0, atkSeg - 1);
      events.push({
        type: 'SEGMENT_SHATTER',
        round,
        clashIndex,
        stepIndex: stepsExecuted,
        winnerId: def.id,
        targetId: atk.id,
        skillId: atkSkill.id,
        segmentsBefore: before,
        segmentsAfter: atkSeg,
      });
      applyMoraleShift(def, MORALE_CLASH_DELTA, round, clashIndex, stepsExecuted, 'CLASH_WIN', events);
      applyMoraleShift(atk, -MORALE_CLASH_DELTA, round, clashIndex, stepsExecuted, 'CLASH_LOSS', events);
    } else {
      consecutiveTies += 1;
      const reachedCap = consecutiveTies >= MAX_CONSECUTIVE_TIES;
      events.push({
        type: 'CLASH_STEP',
        round,
        clashIndex,
        stepIndex: stepsExecuted,
        attackerId: atk.id,
        defenderId: def.id,
        attackerSkillId: atkSkill.id,
        defenderSkillId: defSkill.id,
        attackerSegments: atkSeg,
        defenderSegments: defSeg,
        attackerPower: atkPower,
        defenderPower: defPower,
        attackerMoraleBonus: atkMoraleBonus,
        defenderMoraleBonus: defMoraleBonus,
        result: reachedCap ? 'TIE_CANCELLED' : 'TIE',
        consecutiveTies,
      });
      if (reachedCap) {
        consecutiveTiesEnded = true;
        break;
      }
    }
  }

  if (consecutiveTiesEnded || (atkSeg === 0 && defSeg === 0)) {
    return {
      outcome: 'DRAW_CANCELLED',
      winnerId: null,
      loserId: null,
      attacker: atk,
      defender: def,
      attackerSegmentsLeft: atkSeg,
      defenderSegmentsLeft: defSeg,
      stepsExecuted,
      consecutiveTiesEnded,
      totalDamageDealt: 0,
      events,
    };
  }

  if (atkSeg > 0) {
    const totalDamageDealt = applyDamageSequence(
      atk,
      atkSkill,
      def,
      defSkill,
      atkSeg,
      round,
      clashIndex,
      false,
      events,
    );
    return {
      outcome: 'ATTACKER_WIN',
      winnerId: atk.id,
      loserId: def.id,
      attacker: atk,
      defender: def,
      attackerSegmentsLeft: atkSeg,
      defenderSegmentsLeft: defSeg,
      stepsExecuted,
      consecutiveTiesEnded: false,
      totalDamageDealt,
      events,
    };
  }

  const totalDamageDealt = applyDamageSequence(
    def,
    defSkill,
    atk,
    atkSkill,
    defSeg,
    round,
    clashIndex,
    false,
    events,
  );
  return {
    outcome: 'DEFENDER_WIN',
    winnerId: def.id,
    loserId: atk.id,
    attacker: atk,
    defender: def,
    attackerSegmentsLeft: atkSeg,
    defenderSegmentsLeft: defSeg,
    stepsExecuted,
    consecutiveTiesEnded: false,
    totalDamageDealt,
    events,
  };
}

function buildEnemyIntents(
  round: number,
  allies: readonly OverworldCombatant[],
  enemies: readonly OverworldCombatant[],
): EnemyPlannedAction[] {
  const aliveAllies = allies.filter((u) => !u.defeated);
  if (aliveAllies.length === 0) return [];
  const aliveEnemies = enemies.filter((u) => !u.defeated);
  return aliveEnemies.map((enemy, idx) => {
    const skill = enemy.skills[(round - 1 + idx) % enemy.skills.length] ?? enemy.skills[0];
    const target = aliveAllies[(idx + round - 1) % aliveAllies.length] ?? aliveAllies[0];
    return {
      enemyId: enemy.id,
      skillId: skill.id,
      targetAllyId: target.id,
    };
  });
}

function findUnit(
  state: OverworldEncounterState,
  unitId: string,
): { unit: OverworldCombatant; team: CombatTeam; index: number } | null {
  const allyIdx = state.allies.findIndex((u) => u.id === unitId);
  if (allyIdx >= 0) {
    return { unit: state.allies[allyIdx], team: 'ALLY', index: allyIdx };
  }
  const enemyIdx = state.enemies.findIndex((u) => u.id === unitId);
  if (enemyIdx >= 0) {
    return { unit: state.enemies[enemyIdx], team: 'ENEMY', index: enemyIdx };
  }
  return null;
}

function writeUnit(
  state: OverworldEncounterState,
  unit: OverworldCombatant,
  team: CombatTeam,
  index: number,
): void {
  if (team === 'ALLY') {
    state.allies[index] = unit;
  } else {
    state.enemies[index] = unit;
  }
}

function findSkillOrFirst(unit: OverworldCombatant, skillId: string): ClashSkill {
  return unit.skills.find((s) => s.id === skillId) ?? unit.skills[0];
}

export interface OverworldEncounterOptions {
  openingMoraleBonus?: number;
  allyPowerBonus?: number;
  allyDefenseBonus?: number;
  tuningBonuses?: OverworldTuningBonus;
  hasBrassPressureCharm?: boolean;
}

export function buildEncounterOpeningBuffBadges(
  options?: OverworldEncounterOptions,
): string[] {
  if (!options) return [];
  const badges: string[] = [];
  if (options.hasBrassPressureCharm) {
    badges.push('稳压+5士气');
  }
  const tuningMorale =
    (options.openingMoraleBonus ?? 0) +
    (options.tuningBonuses?.overworldOpeningMoraleBonus ?? 0);
  const tuningPower =
    (options.allyPowerBonus ?? 0) +
    (options.tuningBonuses?.overworldClashPowerBonus ?? 0);
  const tuningDefense =
    (options.allyDefenseBonus ?? 0) +
    (options.tuningBonuses?.overworldDefenseBonus ?? 0);

  const tuningParts: string[] = [];
  if (tuningMorale !== 0) {
    tuningParts.push(`士气${tuningMorale > 0 ? `+${tuningMorale}` : tuningMorale}`);
  }
  if (tuningPower !== 0) {
    tuningParts.push(`威力${tuningPower > 0 ? `+${tuningPower}` : tuningPower}`);
  }
  if (tuningDefense !== 0) {
    tuningParts.push(`减伤${tuningDefense > 0 ? `+${tuningDefense}` : tuningDefense}`);
  }
  if (tuningParts.length > 0) {
    badges.push(`调校生效 · ${tuningParts.join(' ')}`);
  }
  return badges;
}

export function createOverworldEncounter(
  party: readonly (OverworldCombatant | PartyMemberInput)[],
  enemyIds: readonly OverworldEnemyId[],
  options?: OverworldEncounterOptions,
): OverworldEncounterState {
  const extraMorale =
    (options?.openingMoraleBonus ?? 0) +
    (options?.tuningBonuses?.overworldOpeningMoraleBonus ?? 0) +
    (options?.hasBrassPressureCharm ? 5 : 0);
  const extraPower =
    (options?.allyPowerBonus ?? 0) +
    (options?.tuningBonuses?.overworldClashPowerBonus ?? 0);
  const extraDefense =
    (options?.allyDefenseBonus ?? 0) +
    (options?.tuningBonuses?.overworldDefenseBonus ?? 0);
  const allies = party.map((member) => {
    const normalized = normalizePartyMember(member);
    if (extraMorale !== 0) {
      normalized.morale = clampMorale(normalized.morale + extraMorale);
    }
    if (extraPower !== 0) {
      normalized.powerBonus = (normalized.powerBonus ?? 0) + extraPower;
    }
    if (extraDefense !== 0) {
      normalized.defenseBonus = (normalized.defenseBonus ?? 0) + extraDefense;
    }
    return normalized;
  });
  const enemies: OverworldCombatant[] = enemyIds.map((enemyId, idx) => {
    const tpl = OVERWORLD_ENEMY_TEMPLATES[enemyId];
    return {
      id: `enemy-${idx + 1}`,
      templateId: tpl.id,
      name: tpl.name,
      team: 'ENEMY',
      hp: tpl.maxHp,
      maxHp: tpl.maxHp,
      staggerThreshold: tpl.staggerThreshold,
      staggered: false,
      defeated: false,
      morale: 0,
      skills: tpl.skills.map(cloneSkill),
      powerBonus: tpl.powerBonus ?? 0,
      defenseBonus: tpl.defenseBonus ?? 0,
    };
  });

  const round = 1;
  return {
    round,
    status: 'ONGOING',
    allies,
    enemies,
    enemyIntents: buildEnemyIntents(round, allies, enemies),
    pendingPairs: [],
    eventHistory: [],
  };
}

export function assignClashPairs(
  state: OverworldEncounterState,
  pairs: readonly ClashPair[],
): OverworldEncounterState {
  const next = cloneEncounterState(state);
  if (next.status !== 'ONGOING') {
    return next;
  }
  next.pendingPairs = pairs.map((pair) => ({ ...pair }));
  return next;
}

export function resolveCombatRound(state: OverworldEncounterState): CombatRoundResult {
  if (state.status !== 'ONGOING') {
    return { state: cloneEncounterState(state), events: [] };
  }

  const next = cloneEncounterState(state);
  const roundEvents: ClashEventLog[] = [];
  const round = next.round;

  roundEvents.push({
    type: 'ROUND_START',
    round,
    aliveAllyIds: next.allies.filter((u) => !u.defeated).map((u) => u.id),
    aliveEnemyIds: next.enemies.filter((u) => !u.defeated).map((u) => u.id),
  });

  const engagedEnemyIds = new Set<string>();
  let clashIndex = 0;

  for (const pair of next.pendingPairs) {
    const atkRef = findUnit(next, pair.attackerId);
    const defRef = findUnit(next, pair.defenderId);
    if (!atkRef || !defRef || atkRef.unit.defeated || defRef.unit.defeated) {
      continue;
    }

    const atkSkill = findSkillOrFirst(atkRef.unit, pair.attackerSkillId);
    let defSkill: ClashSkill | null = null;
    if (pair.defenderSkillId === null) {
      defSkill = null;
    } else if (typeof pair.defenderSkillId === 'string') {
      defSkill = findSkillOrFirst(defRef.unit, pair.defenderSkillId);
    } else if (defRef.team === 'ENEMY') {
      if (!engagedEnemyIds.has(defRef.unit.id)) {
        const intent = next.enemyIntents.find((it) => it.enemyId === defRef.unit.id);
        defSkill = intent
          ? findSkillOrFirst(defRef.unit, intent.skillId)
          : defRef.unit.skills[0];
      } else {
        defSkill = null;
      }
    } else {
      defSkill = defRef.unit.skills[0];
    }

    if (atkRef.team === 'ENEMY') engagedEnemyIds.add(atkRef.unit.id);
    if (defRef.team === 'ENEMY') engagedEnemyIds.add(defRef.unit.id);

    if (defSkill !== null) {
      const res = resolveClash(atkRef.unit, atkSkill, defRef.unit, defSkill, {
        round,
        clashIndex,
      });
      writeUnit(next, res.attacker, atkRef.team, atkRef.index);
      writeUnit(next, res.defender, defRef.team, defRef.index);
      roundEvents.push(...res.events);
    } else {
      applyDamageSequence(
        atkRef.unit,
        atkSkill,
        defRef.unit,
        null,
        atkSkill.segments,
        round,
        clashIndex,
        true,
        roundEvents,
      );
    }

    clashIndex += 1;
  }

  for (const intent of next.enemyIntents) {
    if (engagedEnemyIds.has(intent.enemyId)) continue;
    const enemyRef = findUnit(next, intent.enemyId);
    if (!enemyRef || enemyRef.unit.defeated) continue;

    let targetRef = findUnit(next, intent.targetAllyId);
    if (!targetRef || targetRef.unit.defeated || targetRef.team !== 'ALLY') {
      const fallbackIdx = next.allies.findIndex((u) => !u.defeated);
      if (fallbackIdx < 0) break;
      targetRef = { unit: next.allies[fallbackIdx], team: 'ALLY', index: fallbackIdx };
    }

    const enemySkill = findSkillOrFirst(enemyRef.unit, intent.skillId);
    applyDamageSequence(
      enemyRef.unit,
      enemySkill,
      targetRef.unit,
      null,
      enemySkill.segments,
      round,
      clashIndex,
      true,
      roundEvents,
    );
    clashIndex += 1;
  }

  const survivingAllies = next.allies.filter((u) => !u.defeated);
  const survivingEnemies = next.enemies.filter((u) => !u.defeated);

  if (survivingEnemies.length === 0) {
    next.status = 'VICTORY';
    next.pendingPairs = [];
    roundEvents.push({
      type: 'COMBAT_END',
      round,
      status: 'VICTORY',
      survivingAllyIds: survivingAllies.map((u) => u.id),
      survivingEnemyIds: [],
    });
  } else if (survivingAllies.length === 0) {
    next.status = 'DEFEAT';
    next.pendingPairs = [];
    roundEvents.push({
      type: 'COMBAT_END',
      round,
      status: 'DEFEAT',
      survivingAllyIds: [],
      survivingEnemyIds: survivingEnemies.map((u) => u.id),
    });
  } else {
    next.round = round + 1;
    next.pendingPairs = [];
    next.enemyIntents = buildEnemyIntents(next.round, next.allies, next.enemies);
  }

  next.eventHistory.push(...roundEvents);
  return { state: next, events: roundEvents };
}

export function retreatFromEncounter(state: OverworldEncounterState): CombatRoundResult {
  if (state.status !== 'ONGOING') {
    return { state: cloneEncounterState(state), events: [] };
  }
  const next = cloneEncounterState(state);
  next.status = 'RETREATED';
  next.pendingPairs = [];
  const endEvent: ClashEventLog = {
    type: 'COMBAT_END',
    round: next.round,
    status: 'RETREATED',
    survivingAllyIds: next.allies.filter((u) => !u.defeated).map((u) => u.id),
    survivingEnemyIds: next.enemies.filter((u) => !u.defeated).map((u) => u.id),
  };
  next.eventHistory.push(endEvent);
  return { state: next, events: [endEvent] };
}
