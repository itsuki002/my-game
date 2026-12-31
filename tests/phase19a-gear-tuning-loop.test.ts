import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  MORALE_MAX,
  assignClashPairs,
  buildEncounterOpeningBuffBadges,
  computeClashPower,
  createDefaultOverworldParty,
  createOverworldEncounter,
  getMoralePowerBonus,
  resolveCombatRound,
} from '../src/logic/OverworldCombat.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';
import {
  BRASS_PRESSURE_CHARM_ID,
  OVERWORLD_TUNING_RECIPES,
  RpgProfileManager,
  applyTuningRecipe,
  canCraftTuningRecipe,
  getOverworldTuningBonuses,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import { TacticalEngine } from '../src/logic/TacticalEngine.ts';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

// 1. Insufficient materials & prerequisite equipment guard in canCraftTuningRecipe
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);

  // Fresh profile has 0 materials
  for (const recipe of OVERWORLD_TUNING_RECIPES) {
    const check = canCraftTuningRecipe(mgr, recipe.id);
    assert.equal(check.ok, false, `Expected ${recipe.id} to be blocked with 0 materials`);
  }

  // Grant enough dream_dust (4) for tune_breeze_stride, still blocked until breeze_boots is owned
  const claim1 = mgr.claimDeepSimRewards('run-19a-1', {
    dream_dust: 4,
    mirror_shard: 1,
    star_thread: 0,
  });
  assert.equal(claim1.ok, true);
  assert.equal(mgr.getMaterialCount('dream_dust'), 4);

  const missingBootCheck = canCraftTuningRecipe(mgr, 'tune_breeze_stride');
  assert.equal(missingBootCheck.ok, false);
  assert.match(missingBootCheck.reason ?? '', /装备/);

  // tune_prism_edge requires dream_dust: 3, mirror_shard: 2 -> short on mirror_shard (only 1)
  const shortShardCheck = canCraftTuningRecipe(mgr, 'tune_prism_edge');
  assert.equal(shortShardCheck.ok, false);
  assert.match(shortShardCheck.reason ?? '', /镜面碎晶不足/);
  const failedApply = mgr.applyTuningRecipe('tune_prism_edge');
  assert.equal(failedApply.ok, false);
  assert.equal(mgr.getMaterialCount('dream_dust'), 4);
  assert.equal(mgr.getMaterialCount('mirror_shard'), 1);
}

// 2. Material deduction, persistence across reload, and strict idempotency (no double charge)
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);

  // Complete rusty_box_quest sequence to obtain breeze_boots legitimately
  assert.equal(mgr.searchTownSackPile().ok, true);
  assert.equal(mgr.handOverFlourSlipToZhou().ok, true);
  assert.equal(mgr.openRustyWindmillBox().ok, true);
  assert.ok(mgr.getState().ownedEquipment.includes('breeze_boots'));

  // Stock materials: dream_dust: 13, mirror_shard: 6, star_thread: 2
  mgr.claimDeepSimRewards('run-19a-stock', {
    dream_dust: 13,
    mirror_shard: 6,
    star_thread: 2,
  });

  // Craft all 3 recipes
  // 1) tune_breeze_stride: costs dream_dust 4 -> leaves 9, 6, 2
  assert.equal(canCraftTuningRecipe(mgr, 'tune_breeze_stride').ok, true);
  const res1 = mgr.applyTuningRecipe('tune_breeze_stride');
  assert.equal(res1.ok, true);
  assert.equal(mgr.getMaterialCount('dream_dust'), 9);
  assert.equal(mgr.getMaterialCount('mirror_shard'), 6);
  assert.equal(mgr.getMaterialCount('star_thread'), 2);

  // Idempotency check: second call must fail and NOT deduct materials again
  const dup1 = applyTuningRecipe(mgr, 'tune_breeze_stride');
  assert.equal(dup1.ok, false);
  assert.equal(mgr.getMaterialCount('dream_dust'), 9);
  assert.deepEqual(mgr.getState().appliedTunings, ['tune_breeze_stride']);

  // 2) tune_prism_edge: costs dream_dust 3, mirror_shard 2 -> leaves 6, 4, 2
  const res2 = mgr.applyTuningRecipe('tune_prism_edge');
  assert.equal(res2.ok, true);
  assert.equal(mgr.getMaterialCount('dream_dust'), 6);
  assert.equal(mgr.getMaterialCount('mirror_shard'), 4);

  // 3) tune_starlight_lining: costs dream_dust 4, mirror_shard 2, star_thread 1 -> leaves 2, 2, 1
  const res3 = mgr.applyTuningRecipe('tune_starlight_lining');
  assert.equal(res3.ok, true);
  assert.equal(mgr.getMaterialCount('dream_dust'), 2);
  assert.equal(mgr.getMaterialCount('mirror_shard'), 2);
  assert.equal(mgr.getMaterialCount('star_thread'), 1);

  // Reload from storage and verify persistence + getOverworldTuningBonuses overloads
  const reloaded = new RpgProfileManager(storage);
  assert.equal(reloaded.getMaterialCount('dream_dust'), 2);
  assert.equal(reloaded.getMaterialCount('mirror_shard'), 2);
  assert.equal(reloaded.getMaterialCount('star_thread'), 1);
  assert.deepEqual(reloaded.getState().appliedTunings, [
    'tune_breeze_stride',
    'tune_prism_edge',
    'tune_starlight_lining',
  ]);

  const bonusFromMgr = getOverworldTuningBonuses(reloaded);
  const bonusFromState = getOverworldTuningBonuses(reloaded.getState());
  const bonusFromArray = getOverworldTuningBonuses(reloaded.getState().appliedTunings);
  assert.deepEqual(bonusFromMgr, {
    overworldOpeningMoraleBonus: 5,
    overworldClashPowerBonus: 1,
    overworldDefenseBonus: 1,
  });
  assert.deepEqual(bonusFromState, bonusFromMgr);
  assert.deepEqual(bonusFromArray, bonusFromMgr);

  // Still idempotent after reload
  const dupAfterReload = reloaded.applyTuningRecipe('tune_starlight_lining');
  assert.equal(dupAfterReload.ok, false);
  assert.equal(reloaded.getMaterialCount('star_thread'), 1);
}

// 3. Combat integration: tuningBonuses + brass_pressure_charm affect morale, clash power, and incoming damage
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);

  // Unlock breeze_boots + brass_pressure_charm + all 3 tunings
  mgr.searchTownSackPile();
  mgr.handOverFlourSlipToZhou();
  mgr.openRustyWindmillBox();
  mgr.markDungeonBossDefeated();
  assert.equal(mgr.claimDungeonBossReward().ok, true);
  assert.ok(mgr.hasKeyItem(BRASS_PRESSURE_CHARM_ID));

  mgr.claimDeepSimRewards('run-19a-full', {
    dream_dust: 15,
    mirror_shard: 8,
    star_thread: 4,
  });
  assert.equal(mgr.applyTuningRecipe('tune_breeze_stride').ok, true);
  assert.equal(mgr.applyTuningRecipe('tune_prism_edge').ok, true);
  assert.equal(mgr.applyTuningRecipe('tune_starlight_lining').ok, true);

  const snap = mgr.getState();
  const tuning = getOverworldTuningBonuses(snap);
  const hasBrassPressureCharm = snap.keyItems.includes(BRASS_PRESSURE_CHARM_ID);

  // Baseline encounter without tuning or charm
  const baseEnc = createOverworldEncounter(createDefaultOverworldParty(), ['sluice_crab']);
  // Tuned + charm encounter
  const opts = {
    tuningBonuses: tuning,
    hasBrassPressureCharm,
  };
  const tunedEnc = createOverworldEncounter(createDefaultOverworldParty(), ['sluice_crab'], opts);

  for (let i = 0; i < baseEnc.allies.length; i++) {
    const baseAlly = baseEnc.allies[i];
    const tunedAlly = tunedEnc.allies[i];
    // +5 from charm + +5 from tune_breeze_stride = +10 morale -> +2 morale power bonus
    assert.equal(baseAlly.morale, 0);
    assert.equal(tunedAlly.morale, 10);
    assert.equal(getMoralePowerBonus(tunedAlly.morale), 2);
    // +1 powerBonus from tune_prism_edge
    assert.equal(baseAlly.powerBonus, 0);
    assert.equal(tunedAlly.powerBonus, 1);
    // +1 defenseBonus from tune_starlight_lining
    assert.equal(baseAlly.defenseBonus, 0);
    assert.equal(tunedAlly.defenseBonus, 1);

    const skill = tunedAlly.skills[0];
    const basePower = computeClashPower(baseAlly, skill, skill.segments);
    const tunedPower = computeClashPower(tunedAlly, skill, skill.segments);
    // +2 from morale (+10) + +1 from powerBonus = +3 effective clash power!
    assert.equal(tunedPower - basePower, 3);
  }

  // Opening buff badges helper
  assert.deepEqual(buildEncounterOpeningBuffBadges(), []);
  assert.deepEqual(
    buildEncounterOpeningBuffBadges({
      tuningBonuses: {
        overworldOpeningMoraleBonus: 0,
        overworldClashPowerBonus: 0,
        overworldDefenseBonus: 0,
      },
      hasBrassPressureCharm: false,
    }),
    [],
  );
  const badges = buildEncounterOpeningBuffBadges(opts);
  assert.equal(badges.length, 2);
  assert.equal(badges[0], '稳压+5士气');
  assert.match(badges[1], /调校生效/);
  assert.match(badges[1], /士气\+5/);
  assert.match(badges[1], /威力\+1/);
  assert.match(badges[1], /减伤\+1/);

  // Morale clamping safety when extreme bonuses stack
  const clampedEnc = createOverworldEncounter(createDefaultOverworldParty(), ['thorn_boar'], {
    openingMoraleBonus: 18,
    tuningBonuses: tuning,
    hasBrassPressureCharm: true,
  });
  assert.equal(clampedEnc.allies[0].morale, MORALE_MAX);

  // Incoming damage reduction verification via defenseBonus (+1) on unopposed enemy strike
  const unopposedBase = resolveCombatRound(assignClashPairs(baseEnc, []));
  const unopposedTuned = resolveCombatRound(assignClashPairs(tunedEnc, []));
  const baseHit = unopposedBase.events.find((e) => e.type === 'DAMAGE_HIT');
  const tunedHit = unopposedTuned.events.find((e) => e.type === 'DAMAGE_HIT');
  assert.ok(baseHit && baseHit.type === 'DAMAGE_HIT');
  assert.ok(tunedHit && tunedHit.type === 'DAMAGE_HIT');
  assert.equal(tunedHit.damage, Math.max(1, baseHit.damage - 1));
  assert.equal(tunedHit.mitigated, baseHit.mitigated + (baseHit.damage - tunedHit.damage));
}

// 4. Strict one-way isolation: RoguelikeRun and TacticalEngine remain 100% decoupled
{
  const runA = new RoguelikeRun();
  runA.setDifficulty(2);
  runA.startRun();
  const snapA = runA.getSnapshot();

  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);
  mgr.claimDeepSimRewards('run-iso', { dream_dust: 20, mirror_shard: 10, star_thread: 5 });
  mgr.applyTuningRecipe('tune_prism_edge');
  mgr.applyTuningRecipe('tune_starlight_lining');

  const runB = new RoguelikeRun();
  runB.setDifficulty(2);
  runB.startRun();
  const snapB = runB.getSnapshot();

  assert.equal(snapA.currentNode!.stage.maxAp, snapB.currentNode!.stage.maxAp);
  assert.deepEqual(
    snapA.currentNode!.stage.units
      .filter((u) => u.team === 'ALLY')
      .map((u) => ({ id: u.id, hp: u.hp, maxHp: u.maxHp })),
    snapB.currentNode!.stage.units
      .filter((u) => u.team === 'ALLY')
      .map((u) => ({ id: u.id, hp: u.hp, maxHp: u.maxHp })),
  );
  assert.equal('appliedTunings' in snapB, false);

  const engine = new TacticalEngine(snapB.currentNode!.stage);
  assert.ok(engine.getState().units.length > 0);

  const rogueSrc = fs.readFileSync(
    new URL('../src/logic/RoguelikeRun.ts', import.meta.url),
    'utf8',
  );
  const tacticalSrc = fs.readFileSync(
    new URL('../src/logic/TacticalEngine.ts', import.meta.url),
    'utf8',
  );
  assert.ok(!rogueSrc.includes('appliedTunings'));
  assert.ok(!rogueSrc.includes('OverworldCombat'));
  assert.ok(!tacticalSrc.includes('appliedTunings'));
  assert.ok(!tacticalSrc.includes('OverworldCombat'));
}

console.log('PASS: phase19a-gear-tuning-loop (all assertions green)');
