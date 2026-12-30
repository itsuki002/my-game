import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildClashPlaybackFrames,
  buildFinalDisplaySnapshot,
  previewClashMatchup,
  recommendSmartClashPairs,
} from '../src/logic/ClashPresentation.ts';
import {
  OVERWORLD_ENEMY_TEMPLATES,
  assignClashPairs,
  createDefaultOverworldParty,
  createOverworldEncounter,
  resolveClash,
  resolveCombatRound,
  type ClashSkill,
  type OverworldCombatant,
} from '../src/logic/OverworldCombat.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

runTest('previewClashMatchup handles high-morale advantage, equal even, low-segment disadvantage, and unopposed', () => {
  const highMoraleAlly = { morale: 15, powerBonus: 0 }; // +3 power bonus
  const neutralEnemy = { morale: 0, powerBonus: 0 };

  const allyStrike: ClashSkill = {
    id: 'test_strike_2',
    name: '二段强击',
    basePower: 4,
    segmentBonus: 1,
    segments: 2,
    kind: 'STRIKE',
    description: 'test',
  };
  const enemyStrike: ClashSkill = {
    id: 'test_enemy_2',
    name: '敌方二段',
    basePower: 4,
    segmentBonus: 1,
    segments: 2,
    kind: 'STRIKE',
    description: 'test',
  };

  // High morale: ally 4 + 2 + 3 = 9 vs enemy 4 + 2 = 6 -> ADVANTAGE
  const adv = previewClashMatchup(highMoraleAlly, allyStrike, neutralEnemy, enemyStrike);
  assert.equal(adv.rating, 'ADVANTAGE');
  assert.equal(adv.label, '优势');
  assert.equal(adv.allyPower, 9);
  assert.equal(adv.enemyPower, 6);
  assert.equal(adv.unopposed, false);
  assert.equal(adv.summary, '我方 9 vs 敌方 6');

  // Equal effective power & equal segments -> EVEN
  const even = previewClashMatchup({ morale: 0, powerBonus: 0 }, allyStrike, neutralEnemy, enemyStrike);
  assert.equal(even.rating, 'EVEN');
  assert.equal(even.label, '均势');
  assert.equal(even.allyPower, 6);
  assert.equal(even.enemyPower, 6);
  assert.equal(even.segmentDelta, 0);
  assert.equal(even.summary, '我方 6 vs 敌方 6');

  // Lower segment & power -> DISADVANTAGE
  const weakSingle: ClashSkill = {
    id: 'weak_1',
    name: '单段轻挡',
    basePower: 3,
    segmentBonus: 1,
    segments: 1,
    kind: 'GUARD',
    description: 'test',
  };
  const strongTriple: ClashSkill = {
    id: 'strong_3',
    name: '三段重扑',
    basePower: 4,
    segmentBonus: 1,
    segments: 3,
    kind: 'STRIKE',
    description: 'test',
  };
  const dis = previewClashMatchup({ morale: 0, powerBonus: 0 }, weakSingle, neutralEnemy, strongTriple);
  assert.equal(dis.rating, 'DISADVANTAGE');
  assert.equal(dis.label, '劣势');
  assert.ok(dis.powerDelta < 0);
  assert.ok(dis.segmentDelta < 0);
  assert.equal(dis.summary, '我方 4 vs 敌方 7');

  // Unopposed
  const unop = previewClashMatchup(highMoraleAlly, allyStrike, neutralEnemy, null);
  assert.equal(unop.rating, 'ADVANTAGE');
  assert.equal(unop.label, '优势');
  assert.equal(unop.unopposed, true);
  assert.equal(unop.enemyPower, 0);
});

runTest('buildClashPlaybackFrames folds multi-segment shatter and morale shifts chronologically', () => {
  const party = createDefaultOverworldParty({ openingMoraleBonus: 10 });
  const before = createOverworldEncounter(party, ['thorn_boar']);
  const assigned = assignClashPairs(before, [
    {
      attackerId: 'ally-pusher',
      attackerSkillId: 'pusher_triple_stride',
      defenderId: 'enemy-1',
      defenderSkillId: before.enemyIntents[0].skillId,
    },
    {
      attackerId: 'ally-observer',
      attackerSkillId: 'observer_lantern_arc',
      defenderId: 'enemy-1',
      defenderSkillId: null,
    },
  ]);

  const res = resolveCombatRound(assigned);
  const frames = buildClashPlaybackFrames(res.events, before);

  assert.ok(frames.length >= 4, 'should emit round start, clash exchange(s), and damage hit(s)');
  assert.equal(frames[0].kind, 'ROUND_START');
  for (const frame of frames) {
    assert.ok(frame.durationMs > 0, `frame ${frame.id} must have positive duration`);
  }

  const exchange = frames.find((f) => f.kind === 'CLASH_EXCHANGE');
  assert.ok(exchange, 'expected at least one CLASH_EXCHANGE frame');
  assert.ok(exchange.attackerPower !== undefined && exchange.defenderPower !== undefined);
  assert.ok(exchange.shatteredUnitId !== undefined, 'clash exchange should record shattered unit');
  assert.ok(exchange.shatteredSegmentsAfter !== undefined);
  assert.ok(exchange.moraleShifts.length > 0, 'clash exchange should fold morale shift events');

  // Final frame unit states match resolved state
  const lastFrame = frames[frames.length - 1];
  for (const unit of [...res.state.allies, ...res.state.enemies]) {
    const disp = lastFrame.unitStates[unit.id];
    assert.ok(disp, `missing display state for ${unit.id}`);
    assert.equal(disp.hp, unit.hp);
    assert.equal(disp.morale, unit.morale);
    assert.equal(disp.staggered, unit.staggered);
    assert.equal(disp.defeated, unit.defeated);
  }
});

runTest('buildClashPlaybackFrames captures 3-tie cancellation cleanly with zero damage frames', () => {
  const skill: ClashSkill = {
    id: 'mirror_skill',
    name: '平手招',
    basePower: 4,
    segmentBonus: 1,
    segments: 2,
    kind: 'STRIKE',
    description: 'test',
  };
  const unitA: OverworldCombatant = {
    id: 'ally-pusher',
    templateId: 'ally-pusher',
    name: '行者',
    team: 'ALLY',
    hp: 20,
    maxHp: 20,
    staggerThreshold: 10,
    staggered: false,
    defeated: false,
    morale: 0,
    skills: [skill],
  };
  const unitB: OverworldCombatant = {
    id: 'enemy-1',
    templateId: 'thorn_boar',
    name: '荆棘小野猪',
    team: 'ENEMY',
    hp: 20,
    maxHp: 20,
    staggerThreshold: 10,
    staggered: false,
    defeated: false,
    morale: 0,
    skills: [skill],
  };

  const res = resolveClash(unitA, skill, unitB, skill, { round: 1, clashIndex: 0 });
  assert.equal(res.outcome, 'DRAW_CANCELLED');
  assert.equal(res.consecutiveTiesEnded, true);

  const frames = buildClashPlaybackFrames(res.events);
  const exchanges = frames.filter((f) => f.kind === 'CLASH_EXCHANGE');
  const damages = frames.filter((f) => f.kind === 'DAMAGE_HIT');
  assert.equal(exchanges.length, 3);
  assert.equal(exchanges[2].clashResult, 'TIE_CANCELLED');
  assert.equal(damages.length, 0);
});

runTest('full encounter to VICTORY includes stagger, UNIT_DEFEATED, and COMBAT_END frames', () => {
  const party = createDefaultOverworldParty({ openingMoraleBonus: 20, powerBonus: 4 });
  let state = createOverworldEncounter(party, ['mist_moth']);
  let safety = 0;
  const allFrames = [];
  let sawStagger = false;

  while (state.status === 'ONGOING' && safety < 10) {
    safety += 1;
    const before = state;
    const pairs = recommendSmartClashPairs(state);
    assert.ok(pairs.length >= 1, 'smart pairing must produce at least 1 pair');
    const res = resolveCombatRound(assignClashPairs(state, pairs));
    const frames = buildClashPlaybackFrames(res.events, before);
    if (frames.some((f) => f.damagePopup?.triggeredStagger)) {
      sawStagger = true;
    }
    allFrames.push(...frames);
    state = res.state;
  }

  assert.equal(state.status, 'VICTORY');
  assert.ok(sawStagger, 'expected at least one stagger hit before defeating mist_moth');
  assert.ok(allFrames.some((f) => f.kind === 'UNIT_DEFEATED' && f.defeatedUnitId === 'enemy-1'));
  const endFrame = allFrames[allFrames.length - 1];
  assert.equal(endFrame.kind, 'COMBAT_END');
  assert.equal(endFrame.endStatus, 'VICTORY');
  assert.equal(endFrame.unitStates['enemy-1'].defeated, true);
});

runTest('mid-playback skip snapshot matches OverworldCombat final state identically', () => {
  const party = createDefaultOverworldParty({ openingMoraleBonus: 5 });
  const before = createOverworldEncounter(party, ['thorn_boar', 'mist_moth']);
  const pairs = recommendSmartClashPairs(before);

  // Ensure every alive enemy intent is covered by smart pairing
  assert.equal(pairs.length, 2);
  const coveredEnemyIds = new Set(pairs.map((p) => p.defenderId));
  assert.ok(coveredEnemyIds.has('enemy-1'));
  assert.ok(coveredEnemyIds.has('enemy-2'));

  const res = resolveCombatRound(assignClashPairs(before, pairs));
  const frames = buildClashPlaybackFrames(res.events, before);
  assert.ok(frames.length >= 3);

  // Simulate player stopping playback at frame 1 and clicking Skip
  const partialFrame = frames[1];
  assert.ok(partialFrame);
  const skippedSnap = buildFinalDisplaySnapshot(res.state);
  const lastFrameSnap = frames[frames.length - 1].unitStates;

  for (const unit of [...res.state.allies, ...res.state.enemies]) {
    assert.deepEqual(skippedSnap[unit.id], {
      id: unit.id,
      name: unit.name,
      team: unit.team,
      hp: unit.hp,
      maxHp: unit.maxHp,
      morale: unit.morale,
      staggered: unit.staggered,
      defeated: unit.defeated,
    });
    assert.deepEqual(skippedSnap[unit.id], lastFrameSnap[unit.id]);
  }
});

runTest('Stage 17B clash presentation remains decoupled from RoguelikeRun and TacticalEngine', () => {
  const run = new RoguelikeRun();
  const snapBefore = run.getSnapshot();
  const party = createDefaultOverworldParty();
  const encounter = createOverworldEncounter(party, [OVERWORLD_ENEMY_TEMPLATES.moss_beetle.id]);
  const res = resolveCombatRound(assignClashPairs(encounter, recommendSmartClashPairs(encounter)));
  buildClashPlaybackFrames(res.events, encounter);
  buildFinalDisplaySnapshot(res.state);
  const snapAfter = run.getSnapshot();

  assert.equal(snapAfter.phase, snapBefore.phase);
  assert.equal(snapAfter.nodeIndex, snapBefore.nodeIndex);
  assert.equal(snapAfter.difficulty, snapBefore.difficulty);

  const presentationSrc = fs.readFileSync('src/logic/ClashPresentation.ts', 'utf8');
  assert.equal(presentationSrc.includes('RoguelikeRun'), false);
  assert.equal(presentationSrc.includes('TacticalEngine'), false);
  assert.equal(/\bfrom\s+['"]three['"]/.test(presentationSrc), false);
});
