import {
  computeClashPower,
  type ClashEventLog,
  type ClashPair,
  type ClashSkill,
  type CombatTeam,
  type OverworldCombatStatus,
  type OverworldCombatant,
  type OverworldEncounterState,
} from './OverworldCombat.ts';

export type MatchupRating = 'ADVANTAGE' | 'EVEN' | 'DISADVANTAGE';
export type MatchupLabel = '优势' | '均势' | '劣势';

export interface ClashMatchupPreview {
  rating: MatchupRating;
  label: MatchupLabel;
  allyPower: number;
  enemyPower: number;
  allySegments: number;
  enemySegments: number;
  powerDelta: number;
  segmentDelta: number;
  unopposed: boolean;
  summary: string;
}

export interface PlaybackUnitDisplayState {
  id: string;
  name: string;
  team: CombatTeam;
  hp: number;
  maxHp: number;
  morale: number;
  staggered: boolean;
  defeated: boolean;
}

export interface ClashPlaybackMoraleShift {
  unitId: string;
  delta: number;
  moraleAfter: number;
}

export interface ClashPlaybackDamagePopup {
  attackerId: string;
  targetId: string;
  damage: number;
  mitigated: number;
  hpAfter: number;
  triggeredStagger: boolean;
  unopposed: boolean;
  hitIndex: number;
  totalHits: number;
}

export interface ClashPlaybackFrame {
  id: number;
  kind: 'ROUND_START' | 'CLASH_EXCHANGE' | 'DAMAGE_HIT' | 'UNIT_DEFEATED' | 'COMBAT_END';
  durationMs: number;
  headline: string;
  subline?: string;
  attackerId?: string;
  defenderId?: string;
  attackerSkillId?: string;
  defenderSkillId?: string;
  attackerSkillName?: string;
  defenderSkillName?: string;
  attackerPower?: number;
  defenderPower?: number;
  attackerSegmentsBefore?: number;
  attackerSegmentsAfter?: number;
  defenderSegmentsBefore?: number;
  defenderSegmentsAfter?: number;
  shatteredUnitId?: string;
  shatteredSegmentsAfter?: number;
  clashResult?: 'ATTACKER_WIN' | 'DEFENDER_WIN' | 'TIE' | 'TIE_CANCELLED';
  consecutiveTies?: number;
  moraleShifts: ClashPlaybackMoraleShift[];
  damagePopup?: ClashPlaybackDamagePopup;
  defeatedUnitId?: string;
  endStatus?: Exclude<OverworldCombatStatus, 'ONGOING'>;
  unitStates: Record<string, PlaybackUnitDisplayState>;
}

const RATING_LABEL: Record<MatchupRating, MatchupLabel> = {
  ADVANTAGE: '优势',
  EVEN: '均势',
  DISADVANTAGE: '劣势',
};

const RATING_SCORE: Record<MatchupRating, number> = {
  ADVANTAGE: 2,
  EVEN: 0,
  DISADVANTAGE: -2,
};

function cloneUnitDisplayMap(
  map: Record<string, PlaybackUnitDisplayState>,
): Record<string, PlaybackUnitDisplayState> {
  const out: Record<string, PlaybackUnitDisplayState> = {};
  for (const [id, unit] of Object.entries(map)) {
    out[id] = { ...unit };
  }
  return out;
}

function findUnit(
  state: OverworldEncounterState | undefined,
  unitId: string,
): OverworldCombatant | undefined {
  if (!state) return undefined;
  return (
    state.allies.find((u) => u.id === unitId) ??
    state.enemies.find((u) => u.id === unitId)
  );
}

function findSkillName(
  state: OverworldEncounterState | undefined,
  unitId: string,
  skillId: string,
): string {
  const unit = findUnit(state, unitId);
  return unit?.skills.find((s) => s.id === skillId)?.name ?? skillId;
}

function ensureUnitRecord(
  map: Record<string, PlaybackUnitDisplayState>,
  unitId: string,
  teamHint: CombatTeam = 'ENEMY',
): PlaybackUnitDisplayState {
  let rec = map[unitId];
  if (!rec) {
    rec = {
      id: unitId,
      name: unitId,
      team: unitId.startsWith('ally-') ? 'ALLY' : teamHint,
      hp: 0,
      maxHp: 0,
      morale: 0,
      staggered: false,
      defeated: false,
    };
    map[unitId] = rec;
  }
  return rec;
}

export function previewClashMatchup(
  ally: Pick<OverworldCombatant, 'morale' | 'powerBonus'>,
  allySkill: Pick<ClashSkill, 'basePower' | 'segmentBonus' | 'segments'>,
  enemy: Pick<OverworldCombatant, 'morale' | 'powerBonus'> | null,
  enemySkill: Pick<ClashSkill, 'basePower' | 'segmentBonus' | 'segments'> | null,
): ClashMatchupPreview {
  const allyPower = computeClashPower(ally, allySkill, allySkill.segments);
  const allySegments = allySkill.segments;

  if (!enemy || !enemySkill) {
    return {
      rating: 'ADVANTAGE',
      label: '优势',
      allyPower,
      enemyPower: 0,
      allySegments,
      enemySegments: 0,
      powerDelta: allyPower,
      segmentDelta: allySegments,
      unopposed: true,
      summary: `我方 ${allyPower} vs 无防备`,
    };
  }

  const enemyPower = computeClashPower(enemy, enemySkill, enemySkill.segments);
  const enemySegments = enemySkill.segments;
  const powerDelta = allyPower - enemyPower;
  const segmentDelta = allySegments - enemySegments;

  let rating: MatchupRating;
  if (powerDelta >= 2) {
    rating = 'ADVANTAGE';
  } else if (powerDelta <= -2) {
    rating = 'DISADVANTAGE';
  } else if (powerDelta === 1) {
    rating = segmentDelta <= -2 ? 'EVEN' : 'ADVANTAGE';
  } else if (powerDelta === -1) {
    rating = segmentDelta >= 2 ? 'EVEN' : 'DISADVANTAGE';
  } else {
    rating = segmentDelta >= 1 ? 'ADVANTAGE' : segmentDelta <= -1 ? 'DISADVANTAGE' : 'EVEN';
  }

  return {
    rating,
    label: RATING_LABEL[rating],
    allyPower,
    enemyPower,
    allySegments,
    enemySegments,
    powerDelta,
    segmentDelta,
    unopposed: false,
    summary: `我方 ${allyPower} vs 敌方 ${enemyPower}`,
  };
}

export function recommendSmartClashPairs(state: OverworldEncounterState): ClashPair[] {
  if (state.status !== 'ONGOING') return [];
  const aliveAllies = state.allies.filter((u) => !u.defeated && u.skills.length > 0);
  const aliveEnemies = state.enemies.filter((u) => !u.defeated);
  if (aliveAllies.length === 0 || aliveEnemies.length === 0) return [];

  const remainingAllies = [...aliveAllies];
  const uncoveredEnemies = [...aliveEnemies];
  const pairs: ClashPair[] = [];

  // Phase 1: cover every alive enemy intent with the strongest matchup available.
  while (uncoveredEnemies.length > 0 && remainingAllies.length > 0) {
    let bestScore = -Infinity;
    let bestAllyIdx = 0;
    let bestEnemyIdx = 0;
    let bestSkillId = remainingAllies[0].skills[0].id;
    let bestEnemySkillId: string | undefined;

    for (let eIdx = 0; eIdx < uncoveredEnemies.length; eIdx++) {
      const enemy = uncoveredEnemies[eIdx];
      const intent = state.enemyIntents.find((it) => it.enemyId === enemy.id);
      const enemySkill =
        (intent ? enemy.skills.find((s) => s.id === intent.skillId) : undefined) ??
        enemy.skills[0] ??
        null;

      for (let aIdx = 0; aIdx < remainingAllies.length; aIdx++) {
        const ally = remainingAllies[aIdx];
        for (const skill of ally.skills) {
          const preview = previewClashMatchup(ally, skill, enemy, enemySkill);
          const score =
            RATING_SCORE[preview.rating] * 10 +
            preview.powerDelta * 3 +
            preview.segmentDelta +
            (enemySkill && intent?.targetAllyId === ally.id ? 0.5 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestAllyIdx = aIdx;
            bestEnemyIdx = eIdx;
            bestSkillId = skill.id;
            bestEnemySkillId = enemySkill?.id;
          }
        }
      }
    }

    const chosenAlly = remainingAllies.splice(bestAllyIdx, 1)[0];
    const chosenEnemy = uncoveredEnemies.splice(bestEnemyIdx, 1)[0];
    pairs.push({
      attackerId: chosenAlly.id,
      attackerSkillId: bestSkillId,
      defenderId: chosenEnemy.id,
      defenderSkillId: bestEnemySkillId,
    });
  }

  // Phase 2: assign extra allies to unopposed follow-up on the lowest-HP alive enemy.
  if (remainingAllies.length > 0) {
    const focusEnemy = [...aliveEnemies].sort((a, b) => a.hp - b.hp)[0];
    for (const ally of remainingAllies) {
      let bestSkill = ally.skills[0];
      let bestExpected = -Infinity;
      for (const skill of ally.skills) {
        const expected =
          computeClashPower(ally, skill, skill.segments) * skill.segments;
        if (expected > bestExpected) {
          bestExpected = expected;
          bestSkill = skill;
        }
      }
      pairs.push({
        attackerId: ally.id,
        attackerSkillId: bestSkill.id,
        defenderId: focusEnemy.id,
        defenderSkillId: null,
      });
    }
  }

  return pairs;
}

export function buildFinalDisplaySnapshot(
  state: OverworldEncounterState,
): Record<string, PlaybackUnitDisplayState> {
  const map: Record<string, PlaybackUnitDisplayState> = {};
  for (const unit of state.allies) {
    map[unit.id] = {
      id: unit.id,
      name: unit.name,
      team: unit.team,
      hp: unit.hp,
      maxHp: unit.maxHp,
      morale: unit.morale,
      staggered: unit.staggered,
      defeated: unit.defeated,
    };
  }
  for (const unit of state.enemies) {
    map[unit.id] = {
      id: unit.id,
      name: unit.name,
      team: unit.team,
      hp: unit.hp,
      maxHp: unit.maxHp,
      morale: unit.morale,
      staggered: unit.staggered,
      defeated: unit.defeated,
    };
  }
  return map;
}

export function buildClashPlaybackFrames(
  events: readonly ClashEventLog[],
  initialState?: OverworldEncounterState,
): ClashPlaybackFrame[] {
  const workingStates: Record<string, PlaybackUnitDisplayState> = initialState
    ? buildFinalDisplaySnapshot(initialState)
    : {};
  const frames: ClashPlaybackFrame[] = [];
  let frameId = 1;

  let i = 0;
  while (i < events.length) {
    const ev = events[i];

    if (ev.type === 'ROUND_START') {
      for (const id of ev.aliveAllyIds) {
        ensureUnitRecord(workingStates, id, 'ALLY');
      }
      for (const id of ev.aliveEnemyIds) {
        ensureUnitRecord(workingStates, id, 'ENEMY');
      }
      frames.push({
        id: frameId++,
        kind: 'ROUND_START',
        durationMs: 420,
        headline: `第 ${ev.round} 回合 · 开始交锋`,
        moraleShifts: [],
        unitStates: cloneUnitDisplayMap(workingStates),
      });
      i += 1;
      continue;
    }

    if (ev.type === 'CLASH_STEP') {
      const atkRec = ensureUnitRecord(workingStates, ev.attackerId, 'ALLY');
      const defRec = ensureUnitRecord(workingStates, ev.defenderId, 'ENEMY');
      const atkSkillName = findSkillName(initialState, ev.attackerId, ev.attackerSkillId);
      const defSkillName = findSkillName(initialState, ev.defenderId, ev.defenderSkillId);

      let atkSegAfter = ev.attackerSegments;
      let defSegAfter = ev.defenderSegments;
      let shatteredUnitId: string | undefined;
      let shatteredSegmentsAfter: number | undefined;
      const moraleShifts: ClashPlaybackMoraleShift[] = [];

      let j = i + 1;
      while (j < events.length) {
        const nextEv = events[j];
        if (
          nextEv.type === 'SEGMENT_SHATTER' &&
          nextEv.clashIndex === ev.clashIndex &&
          nextEv.stepIndex === ev.stepIndex
        ) {
          shatteredUnitId = nextEv.targetId;
          shatteredSegmentsAfter = nextEv.segmentsAfter;
          if (nextEv.targetId === ev.attackerId) {
            atkSegAfter = nextEv.segmentsAfter;
          } else if (nextEv.targetId === ev.defenderId) {
            defSegAfter = nextEv.segmentsAfter;
          }
          j += 1;
          continue;
        }
        if (
          nextEv.type === 'MORALE_SHIFT' &&
          nextEv.clashIndex === ev.clashIndex &&
          nextEv.stepIndex === ev.stepIndex
        ) {
          const rec = ensureUnitRecord(workingStates, nextEv.unitId);
          rec.morale = nextEv.moraleAfter;
          moraleShifts.push({
            unitId: nextEv.unitId,
            delta: nextEv.delta,
            moraleAfter: nextEv.moraleAfter,
          });
          j += 1;
          continue;
        }
        break;
      }

      let headline: string;
      let subline: string | undefined;
      if (ev.result === 'TIE_CANCELLED') {
        headline = `连续平局 ${ev.consecutiveTies} 次 · 收招抵消`;
        subline = `${atkRec.name} 与 ${defRec.name} 势均力敌`;
      } else if (ev.result === 'TIE') {
        headline = `威力持平 · 重拼 (${ev.consecutiveTies}/3)`;
        subline = `${atkRec.name} ${ev.attackerPower} = ${defRec.name} ${ev.defenderPower}`;
      } else if (ev.result === 'ATTACKER_WIN') {
        headline = `${atkRec.name} 胜出 · 击碎对手 1 段`;
        subline = `${defRec.name} 残余 ${defSegAfter} 段`;
      } else {
        headline = `${defRec.name} 胜出 · 击碎对手 1 段`;
        subline = `${atkRec.name} 残余 ${atkSegAfter} 段`;
      }

      frames.push({
        id: frameId++,
        kind: 'CLASH_EXCHANGE',
        durationMs: ev.result === 'TIE_CANCELLED' ? 760 : 640,
        headline,
        subline,
        attackerId: ev.attackerId,
        defenderId: ev.defenderId,
        attackerSkillId: ev.attackerSkillId,
        defenderSkillId: ev.defenderSkillId,
        attackerSkillName: atkSkillName,
        defenderSkillName: defSkillName,
        attackerPower: ev.attackerPower,
        defenderPower: ev.defenderPower,
        attackerSegmentsBefore: ev.attackerSegments,
        attackerSegmentsAfter: atkSegAfter,
        defenderSegmentsBefore: ev.defenderSegments,
        defenderSegmentsAfter: defSegAfter,
        shatteredUnitId,
        shatteredSegmentsAfter,
        clashResult: ev.result,
        consecutiveTies: ev.consecutiveTies,
        moraleShifts,
        unitStates: cloneUnitDisplayMap(workingStates),
      });

      i = j;
      continue;
    }

    if (ev.type === 'MORALE_SHIFT') {
      const rec = ensureUnitRecord(workingStates, ev.unitId);
      rec.morale = ev.moraleAfter;
      i += 1;
      continue;
    }

    if (ev.type === 'SEGMENT_SHATTER') {
      i += 1;
      continue;
    }

    if (ev.type === 'DAMAGE_HIT') {
      const atkRec = ensureUnitRecord(workingStates, ev.attackerId, 'ALLY');
      const tgtRec = ensureUnitRecord(workingStates, ev.targetId, 'ENEMY');
      tgtRec.hp = ev.hpAfter;
      tgtRec.staggered = ev.staggered;

      const modeTag = ev.unopposed ? '直击' : '追击';
      const staggerTag = ev.triggeredStagger ? ' · 失衡!' : '';
      const mitTag = ev.mitigated > 0 ? `（减伤 ${ev.mitigated}）` : '';

      frames.push({
        id: frameId++,
        kind: 'DAMAGE_HIT',
        durationMs: ev.triggeredStagger ? 620 : 520,
        headline: `${modeTag}命中 · ${tgtRec.name} -${ev.damage}${staggerTag}`,
        subline: `${atkRec.name}（${ev.hitIndex}/${ev.totalHits}）${mitTag}`,
        attackerId: ev.attackerId,
        defenderId: ev.targetId,
        attackerSkillId: ev.skillId,
        attackerSkillName: findSkillName(initialState, ev.attackerId, ev.skillId),
        moraleShifts: [],
        damagePopup: {
          attackerId: ev.attackerId,
          targetId: ev.targetId,
          damage: ev.damage,
          mitigated: ev.mitigated,
          hpAfter: ev.hpAfter,
          triggeredStagger: ev.triggeredStagger,
          unopposed: ev.unopposed,
          hitIndex: ev.hitIndex,
          totalHits: ev.totalHits,
        },
        unitStates: cloneUnitDisplayMap(workingStates),
      });
      i += 1;
      continue;
    }

    if (ev.type === 'UNIT_DEFEATED') {
      const rec = ensureUnitRecord(workingStates, ev.unitId, ev.team);
      rec.name = ev.unitName;
      rec.team = ev.team;
      rec.hp = 0;
      rec.defeated = true;

      frames.push({
        id: frameId++,
        kind: 'UNIT_DEFEATED',
        durationMs: 560,
        headline: `${ev.unitName} 已退场`,
        defeatedUnitId: ev.unitId,
        moraleShifts: [],
        unitStates: cloneUnitDisplayMap(workingStates),
      });
      i += 1;
      continue;
    }

    if (ev.type === 'COMBAT_END') {
      const headline =
        ev.status === 'VICTORY'
          ? '交锋胜利！击退林地敌影'
          : ev.status === 'DEFEAT'
            ? '队伍暂时受挫'
            : '已安全撤退';
      frames.push({
        id: frameId++,
        kind: 'COMBAT_END',
        durationMs: 480,
        headline,
        endStatus: ev.status,
        moraleShifts: [],
        unitStates: cloneUnitDisplayMap(workingStates),
      });
      i += 1;
      continue;
    }

    i += 1;
  }

  return frames;
}
