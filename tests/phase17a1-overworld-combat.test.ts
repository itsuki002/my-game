import assert from 'node:assert/strict';
import {
  MATERIAL_MAX_STACK,
  MAX_CLAIMED_DEEP_SIM_RUN_IDS,
  OVERWORLD_TUNING_RECIPES,
  RPG_STORAGE_KEY,
  RpgProfileManager,
  applyTuningRecipe,
  canCraftTuningRecipe,
  claimDeepSimRewardsToInventory,
  computeDeepSimMaterialDrop,
  createEmptyMaterialBag,
  getOverworldTuningBonuses,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import {
  MAX_CONSECUTIVE_TIES,
  MORALE_CLASH_DELTA,
  OVERWORLD_ENEMY_TEMPLATES,
  assignClashPairs,
  clampMorale,
  computeClashPower,
  createDefaultOverworldParty,
  createOverworldEncounter,
  getMoralePowerBonus,
  resolveClash,
  resolveCombatRound,
  retreatFromEncounter,
  type ClashEventLog,
  type ClashSkill,
  type OverworldCombatant,
} from '../src/logic/OverworldCombat.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';
import { TacticalEngine } from '../src/logic/TacticalEngine.ts';
import type { StageConfig } from '../src/logic/types.ts';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

function makeUnit(overrides: Partial<OverworldCombatant> & { id: string; name: string; team: 'ALLY' | 'ENEMY' }): OverworldCombatant {
  return {
    templateId: overrides.id,
    hp: 20,
    maxHp: 20,
    staggerThreshold: 7,
    staggered: false,
    defeated: false,
    morale: 0,
    skills: [],
    powerBonus: 0,
    defenseBonus: 0,
    ...overrides,
  };
}

// 1. Deterministic morale power modifier & boundary clamping (no -0)
{
  assert.equal(clampMorale(-99), -20);
  assert.equal(clampMorale(99), 20);
  assert.equal(Object.is(clampMorale(-0), 0), true);
  assert.equal(clampMorale(Number.NaN), 0);

  const expected: Array<[number, number]> = [
    [-99, -4],
    [-20, -4],
    [-19, -3],
    [-5, -1],
    [-4, 0],
    [0, 0],
    [4, 0],
    [5, 1],
    [19, 3],
    [20, 4],
    [99, 4],
  ];
  for (const [morale, bonus] of expected) {
    const actual = getMoralePowerBonus(morale);
    assert.equal(actual, bonus, `morale ${morale} -> bonus ${bonus}`);
    assert.equal(Object.is(actual, -0), false, 'morale bonus must not be -0');
  }

  const strike: ClashSkill = {
    id: 'test_strike',
    name: '试招',
    basePower: 5,
    segmentBonus: 2,
    segments: 2,
    kind: 'STRIKE',
    description: '测试用打击招式。',
  };
  assert.equal(computeClashPower({ morale: 10, powerBonus: 1 }, strike, 2), 5 + 4 + 2 + 1);
  assert.equal(computeClashPower({ morale: -10, powerBonus: 0 }, strike, 1), 5 + 2 - 2);
}

// 2. Multi-segment clash shatter loop, morale shift, GUARD halving, COUNTER mitigation/bonus & stagger
{
  const atkSkill: ClashSkill = {
    id: 'atk_triple',
    name: '三段直击',
    basePower: 6,
    segmentBonus: 1,
    segments: 3,
    kind: 'STRIKE',
    description: '三段。',
  };
  const guardSkill: ClashSkill = {
    id: 'def_guard',
    name: '硬壳护守',
    basePower: 4,
    segmentBonus: 1,
    segments: 2,
    kind: 'GUARD',
    description: '两段格挡。',
  };
  const atk = makeUnit({ id: 'a1', name: '行者', team: 'ALLY', hp: 28, maxHp: 28, morale: 0, skills: [atkSkill] });
  const def = makeUnit({ id: 'e1', name: '苔藓甲虫', team: 'ENEMY', hp: 12, maxHp: 12, staggerThreshold: 6, morale: 0, skills: [guardSkill] });

  const res = resolveClash(atk, atkSkill, def, guardSkill, { round: 1, clashIndex: 0 });
  // Inputs must not be mutated
  assert.equal(atk.morale, 0);
  assert.equal(def.hp, 12);

  assert.equal(res.outcome, 'ATTACKER_WIN');
  assert.equal(res.winnerId, 'a1');
  assert.equal(res.loserId, 'e1');
  assert.equal(res.stepsExecuted, 2, 'defender loses both segments in 2 steps');
  assert.equal(res.attackerSegmentsLeft, 3);
  assert.equal(res.defenderSegmentsLeft, 0);
  assert.equal(res.attacker.morale, MORALE_CLASH_DELTA * 2);
  assert.equal(res.defender.morale, -MORALE_CLASH_DELTA * 2);

  const shatters = res.events.filter((e) => e.type === 'SEGMENT_SHATTER');
  assert.equal(shatters.length, 2);
  const moralShifts = res.events.filter((e) => e.type === 'MORALE_SHIFT');
  assert.equal(moralShifts.length, 4);

  const hits = res.events.filter((e) => e.type === 'DAMAGE_HIT');
  assert.equal(hits.length, 3, 'all 3 remaining attacker segments deal hits');
  for (const hit of hits) {
    assert.equal(hit.type, 'DAMAGE_HIT');
    if (hit.type === 'DAMAGE_HIT') {
      assert.equal(hit.damage, Math.max(1, Math.floor(hit.rawDamage * 0.5)), 'GUARD halves incoming hit damage');
      assert.ok(hit.mitigated > 0);
    }
  }
  assert.equal(res.defender.hp, 12 - res.totalDamageDealt);
  assert.equal(res.defender.staggered, true, 'dropping <= staggerThreshold marks staggered');

  // Verify COUNTER skill gains +1 damage when winning and mitigates -1 when losing
  const counterSkill: ClashSkill = {
    id: 'ctr',
    name: '反制',
    basePower: 7,
    segmentBonus: 1,
    segments: 1,
    kind: 'COUNTER',
    description: '反制。',
  };
  const weakStrike: ClashSkill = {
    id: 'weak',
    name: '轻击',
    basePower: 3,
    segmentBonus: 1,
    segments: 1,
    kind: 'STRIKE',
    description: '轻击。',
  };
  const ctrWin = resolveClash(atk, counterSkill, def, weakStrike);
  assert.equal(ctrWin.outcome, 'ATTACKER_WIN');
  const ctrHit = ctrWin.events.find((e) => e.type === 'DAMAGE_HIT');
  assert.ok(ctrHit && ctrHit.type === 'DAMAGE_HIT');
  assert.equal(ctrHit.rawDamage, 7 + 1, 'COUNTER winner deals rawBase + 1');

  const strongStrike: ClashSkill = { ...weakStrike, id: 'strong', basePower: 8 };
  const ctrLose = resolveClash(atk, strongStrike, def, counterSkill);
  assert.equal(ctrLose.outcome, 'ATTACKER_WIN');
  const loseHit = ctrLose.events.find((e) => e.type === 'DAMAGE_HIT');
  assert.ok(loseHit && loseHit.type === 'DAMAGE_HIT');
  assert.equal(loseHit.mitigated, 1, 'COUNTER loser mitigates 1 damage');
  assert.equal(loseHit.damage, loseHit.rawDamage - 1);
}

// 3. Exact power tie exits cleanly at MAX_CONSECUTIVE_TIES === 3 (no infinite loop)
{
  const mirrorSkill: ClashSkill = {
    id: 'mirror',
    name: '对等招',
    basePower: 5,
    segmentBonus: 1,
    segments: 2,
    kind: 'STRIKE',
    description: '完全对等。',
  };
  const u1 = makeUnit({ id: 'u1', name: '甲', team: 'ALLY', morale: 0, skills: [mirrorSkill] });
  const u2 = makeUnit({ id: 'u2', name: '乙', team: 'ENEMY', morale: 0, skills: [mirrorSkill] });
  const tieRes = resolveClash(u1, mirrorSkill, u2, mirrorSkill);

  assert.equal(tieRes.outcome, 'DRAW_CANCELLED');
  assert.equal(tieRes.winnerId, null);
  assert.equal(tieRes.loserId, null);
  assert.equal(tieRes.stepsExecuted, MAX_CONSECUTIVE_TIES);
  assert.equal(MAX_CONSECUTIVE_TIES, 3);
  assert.equal(tieRes.consecutiveTiesEnded, true);
  assert.equal(tieRes.totalDamageDealt, 0);
  assert.equal(tieRes.attacker.hp, 20);
  assert.equal(tieRes.defender.hp, 20);
  assert.equal(tieRes.events.filter((e) => e.type === 'SEGMENT_SHATTER').length, 0);
  const steps = tieRes.events.filter((e) => e.type === 'CLASH_STEP');
  assert.equal(steps.length, 3);
  assert.equal(steps[0].type === 'CLASH_STEP' && steps[0].result, 'TIE');
  assert.equal(steps[1].type === 'CLASH_STEP' && steps[1].result, 'TIE');
  assert.equal(steps[2].type === 'CLASH_STEP' && steps[2].result, 'TIE_CANCELLED');
}

// 4. Full multi-round encounters: VICTORY, DEFEAT, and RETREATED + ClashEventLog chronological checks
{
  assert.deepEqual(Object.keys(OVERWORLD_ENEMY_TEMPLATES).sort(), [
    'bronze_automaton',
    'mist_moth',
    'moss_beetle',
    'sluice_crab',
    'thorn_boar',
  ]);

  // 4a. VICTORY against all 3 forest enemy templates
  const strongParty = createDefaultOverworldParty({ powerBonus: 4, defenseBonus: 1, openingMoraleBonus: 5 });
  let state = createOverworldEncounter(strongParty, ['thorn_boar', 'moss_beetle', 'mist_moth']);
  assert.equal(state.status, 'ONGOING');
  assert.equal(state.round, 1);
  assert.equal(state.enemyIntents.length, 3);

  const allEvents: ClashEventLog[] = [];
  let safetyRounds = 0;
  while (state.status === 'ONGOING' && safetyRounds < 20) {
    safetyRounds += 1;
    const aliveAllies = state.allies.filter((u) => !u.defeated);
    const aliveEnemies = state.enemies.filter((u) => !u.defeated);
    const pairs = aliveAllies.map((ally, idx) => {
      const target = aliveEnemies[idx % aliveEnemies.length];
      return {
        attackerId: ally.id,
        attackerSkillId: ally.skills[idx % ally.skills.length].id,
        defenderId: target.id,
      };
    });
    const assigned = assignClashPairs(state, pairs);
    const roundRes = resolveCombatRound(assigned);
    state = roundRes.state;
    allEvents.push(...roundRes.events);

    assert.equal(roundRes.events[0].type, 'ROUND_START', 'every round starts with ROUND_START');
  }

  assert.equal(state.status, 'VICTORY');
  assert.ok(safetyRounds >= 1 && safetyRounds < 20);
  const lastEvent = allEvents[allEvents.length - 1];
  assert.equal(lastEvent.type, 'COMBAT_END');
  if (lastEvent.type === 'COMBAT_END') {
    assert.equal(lastEvent.status, 'VICTORY');
    assert.equal(lastEvent.survivingEnemyIds.length, 0);
    assert.ok(lastEvent.survivingAllyIds.length > 0);
  }
  assert.equal(allEvents.filter((e) => e.type === 'UNIT_DEFEATED').length, 3);
  assert.equal(state.eventHistory.length, allEvents.length);

  // Verify HP deltas in DAMAGE_HIT are strictly self-consistent (clamping overkill at 0)
  for (const ev of allEvents) {
    if (ev.type === 'DAMAGE_HIT') {
      assert.ok(ev.damage >= 1);
      assert.equal(Math.max(0, ev.hpBefore - ev.damage), ev.hpAfter);
    }
  }

  // Verify calling resolveCombatRound after VICTORY is a no-op
  const noop = resolveCombatRound(state);
  assert.equal(noop.events.length, 0);
  assert.equal(noop.state.status, 'VICTORY');

  // 4b. DEFEAT when weakened party faces forest enemies
  const weakParty = [
    { id: 'ally-pusher', name: '行者', maxHp: 6, hp: 3, staggerThreshold: 2, morale: -15 },
    { id: 'ally-observer', name: '观测者', maxHp: 6, hp: 3, staggerThreshold: 2, morale: -15 },
  ];
  let defeatState = createOverworldEncounter(weakParty, ['thorn_boar', 'thorn_boar']);
  for (let r = 0; r < 10 && defeatState.status === 'ONGOING'; r++) {
    defeatState = resolveCombatRound(defeatState).state;
  }
  assert.equal(defeatState.status, 'DEFEAT');
  const endDefeat = defeatState.eventHistory[defeatState.eventHistory.length - 1];
  assert.equal(endDefeat.type, 'COMBAT_END');
  if (endDefeat.type === 'COMBAT_END') {
    assert.equal(endDefeat.status, 'DEFEAT');
    assert.equal(endDefeat.survivingAllyIds.length, 0);
  }

  // 4c. Safe retreat (no permanent HP or morale loss)
  const fresh = createOverworldEncounter(createDefaultOverworldParty(), ['mist_moth']);
  const retreated = retreatFromEncounter(fresh);
  assert.equal(retreated.state.status, 'RETREATED');
  assert.equal(retreated.events.length, 1);
  assert.equal(retreated.events[0].type, 'COMBAT_END');
  if (retreated.events[0].type === 'COMBAT_END') {
    assert.equal(retreated.events[0].status, 'RETREATED');
  }
  assert.equal(retreated.state.allies[0].hp, fresh.allies[0].hp);
  assert.equal(retreated.state.allies[0].morale, fresh.allies[0].morale);
  assert.equal(retreated.state.allies[1].hp, fresh.allies[1].hp);
  assert.equal(retreated.state.allies[1].morale, fresh.allies[1].morale);
}

// 5. One-way Deep Sim material drops, runId idempotency, stack cap & tuning recipes
{
  assert.deepEqual(
    computeDeepSimMaterialDrop({ depthReached: 0, difficultyLevel: 0, bossCleared: false }),
    createEmptyMaterialBag(),
  );
  const earlyDrop = computeDeepSimMaterialDrop({ depthReached: 2, difficultyLevel: 0, bossCleared: false });
  const midDrop = computeDeepSimMaterialDrop({ depthReached: 3, difficultyLevel: 5, bossCleared: false });
  const bossDrop = computeDeepSimMaterialDrop({ depthReached: 5, difficultyLevel: 5, bossCleared: true });
  const highBossDrop = computeDeepSimMaterialDrop({ depthReached: 5, difficultyLevel: 10, bossCleared: true });

  assert.equal(earlyDrop.dream_dust, 4);
  assert.equal(earlyDrop.mirror_shard, 1);
  assert.equal(earlyDrop.star_thread, 0);

  assert.ok(midDrop.dream_dust > earlyDrop.dream_dust);
  assert.ok(bossDrop.mirror_shard > midDrop.mirror_shard, 'boss clear grants extra mirror_shard');
  assert.ok(bossDrop.star_thread > midDrop.star_thread, 'boss clear grants extra star_thread');
  assert.ok(highBossDrop.star_thread >= bossDrop.star_thread);

  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  const claim1 = claimDeepSimRewardsToInventory(mgr, 'run-alpha-1', bossDrop);
  assert.equal(claim1.ok, true);
  assert.equal(claim1.alreadyClaimed, false);
  assert.deepEqual(claim1.appliedDrop, bossDrop);

  // Duplicate claim in memory rejected
  const dup1 = claimDeepSimRewardsToInventory(mgr, 'run-alpha-1', bossDrop);
  assert.equal(dup1.ok, false);
  assert.equal(dup1.alreadyClaimed, true);
  assert.deepEqual(dup1.appliedDrop, createEmptyMaterialBag());

  // Duplicate claim after reload rejected
  const reloaded = new RpgProfileManager(mem);
  const dup2 = reloaded.claimDeepSimRewards('run-alpha-1', bossDrop);
  assert.equal(dup2.ok, false);
  assert.equal(dup2.alreadyClaimed, true);
  assert.deepEqual(reloaded.getState().materials, bossDrop);

  // Different runId succeeds & stacks cleanly
  const claim2 = reloaded.claimDeepSimRewards('run-alpha-2', { dream_dust: 999 });
  assert.equal(claim2.ok, true);
  assert.equal(reloaded.getMaterialCount('dream_dust'), MATERIAL_MAX_STACK, 'stack capped at 99');
  assert.equal(claim2.appliedDrop.dream_dust, MATERIAL_MAX_STACK - bossDrop.dream_dust);

  // Claimed runId list stays bounded
  for (let i = 0; i < MAX_CLAIMED_DEEP_SIM_RUN_IDS + 10; i++) {
    reloaded.claimDeepSimRewards(`cap-run-${i}`, { dream_dust: 0 });
  }
  assert.equal(reloaded.getState().claimedDeepSimRunIds.length, MAX_CLAIMED_DEEP_SIM_RUN_IDS);

  // Tuning recipe checks: equipment requirement, material deduction, no double-craft, persistence
  assert.equal(OVERWORLD_TUNING_RECIPES.length, 3);
  assert.equal(canCraftTuningRecipe(reloaded, 'tune_breeze_stride').ok, false, 'requires breeze_boots');
  reloaded.searchTownSackPile();
  reloaded.handOverFlourSlipToZhou();
  reloaded.openRustyWindmillBox(); // grants breeze_boots
  assert.equal(canCraftTuningRecipe(reloaded, 'tune_breeze_stride').ok, true);

  const craft1 = applyTuningRecipe(reloaded, 'tune_breeze_stride');
  assert.equal(craft1.ok, true);
  assert.equal(applyTuningRecipe(reloaded, 'tune_breeze_stride').ok, false, 'cannot craft twice');
  assert.equal(reloaded.applyTuningRecipe('tune_prism_edge').ok, true);
  assert.equal(reloaded.applyTuningRecipe('tune_starlight_lining').ok, true);

  const afterCraftReload = new RpgProfileManager(mem);
  const bonuses = getOverworldTuningBonuses(afterCraftReload.getState().appliedTunings);
  assert.deepEqual(bonuses, {
    overworldClashPowerBonus: 1,
    overworldDefenseBonus: 1,
    overworldOpeningMoraleBonus: 5,
  });
}

// 6. Stage 16 legacy save deserialization preserves keyItems/rusty_box_quest/equipment
{
  const mem = createMemoryStorage();
  mem.setItem(
    RPG_STORAGE_KEY,
    JSON.stringify({
      gold: 185,
      consumables: { HOT_COCOA: 2, HERB_BANDAGE: 1, SMOKE_BOMB: 1, POCKET_SPRING: 0 },
      ownedEquipment: ['breeze_boots', 'BOOT_WADING'],
      loadouts: {
        'ally-observer': { footwear: 'breeze_boots', keepsake: null },
        'ally-pusher': { footwear: 'BOOT_WADING', keepsake: null },
      },
      openedChests: ['plateau-chest', 'meadow-chest'],
      questState: 'COMPLETED',
      currentRegion: 'north_city',
      npcDialogueProgress: { 'npc-zhou': 3 },
      keyItems: ['brass_wrench'],
      quests: {
        rusty_box_quest: {
          boxInspected: true,
          chenAsked: true,
          shopkeeperAsked: true,
          zhouAsked: true,
          slipTaken: true,
          wrenchObtained: true,
          boxOpened: true,
        },
      },
    }),
  );

  const mgr = new RpgProfileManager(mem);
  const st = mgr.getState();
  assert.equal(st.gold, 185);
  assert.deepEqual(st.keyItems, ['brass_wrench']);
  assert.equal(st.quests.rusty_box_quest.boxOpened, true);
  assert.deepEqual(st.ownedEquipment, ['breeze_boots', 'BOOT_WADING']);
  assert.equal(st.currentRegion, 'north_city');
  assert.deepEqual(st.materials, createEmptyMaterialBag());
  assert.deepEqual(st.claimedDeepSimRunIds, []);
  assert.deepEqual(st.appliedTunings, []);
}

// 7. Strict one-way isolation: materials & overworld tunings never affect RoguelikeRun or TacticalEngine
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);
  mgr.claimDeepSimRewards('iso-run-1', { dream_dust: 20, mirror_shard: 10, star_thread: 5 });
  mgr.applyTuningRecipe('tune_prism_edge');
  mgr.applyTuningRecipe('tune_starlight_lining');

  const stage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [[3, 2]],
    fakeRifts: [[2, 3]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 4, y: 1, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };

  const baselineEngine = new TacticalEngine(stage, undefined, {
    loadouts: {
      'ally-observer': { footwear: null, keepsake: null },
      'ally-pusher': { footwear: null, keepsake: null },
    },
    battleBag: { HOT_COCOA: 0, HERB_BANDAGE: 0, SMOKE_BOMB: 0, POCKET_SPRING: 0 },
  });
  const tunedProfileEngine = new TacticalEngine(stage, undefined, {
    loadouts: mgr.getState().loadouts,
    battleBag: mgr.getState().consumables,
  });

  assert.equal(tunedProfileEngine.getState().ap, baselineEngine.getState().ap);
  assert.deepEqual(
    tunedProfileEngine.getState().units.map((u) => ({ id: u.id, hp: u.hp, maxHp: u.maxHp })),
    baselineEngine.getState().units.map((u) => ({ id: u.id, hp: u.hp, maxHp: u.maxHp })),
  );
  assert.deepEqual(
    tunedProfileEngine.getValidTargets('ally-pusher', 'MOVE'),
    baselineEngine.getValidTargets('ally-pusher', 'MOVE'),
  );

  const run = new RoguelikeRun();
  const snap = run.getSnapshot();
  assert.equal('materials' in snap, false);
  assert.equal('appliedTunings' in snap, false);
  assert.equal('overworldClashPowerBonus' in snap, false);
}

console.log('phase17a1-overworld-combat tests passed!');
