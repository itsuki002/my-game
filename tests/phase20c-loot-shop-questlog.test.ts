import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MATERIAL_MAX_STACK } from '../src/logic/DeepSimRewards.ts';
import {
  JRPG_ENEMY_LOOT_TABLE,
  computeJrpgBattleLoot,
  settleJrpgVictoryRewards,
} from '../src/logic/OverworldJrpgLoot.ts';
import { buildQuestLogEntries } from '../src/logic/QuestLog.ts';
import {
  OVERWORLD_GEAR_MAP,
  RPG_GEAR_SLOTS,
  RpgProfileManager,
  SHOP_GEAR_OFFERS,
  getOwnedGearIds,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';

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

// 1. Loot table & multi-enemy aggregation
{
  assert.deepEqual(JRPG_ENEMY_LOOT_TABLE.thorn_boar, {
    exp: 24,
    coins: 16,
    materials: { dream_dust: 1 },
  });
  assert.deepEqual(JRPG_ENEMY_LOOT_TABLE.moss_beetle, {
    exp: 28,
    coins: 20,
    materials: { dream_dust: 1 },
  });
  assert.deepEqual(JRPG_ENEMY_LOOT_TABLE.mist_moth, {
    exp: 26,
    coins: 18,
    materials: { dream_dust: 1 },
  });
  assert.deepEqual(JRPG_ENEMY_LOOT_TABLE.sluice_crab, {
    exp: 60,
    coins: 45,
    materials: { dream_dust: 2, mirror_shard: 1 },
  });
  assert.deepEqual(JRPG_ENEMY_LOOT_TABLE.bronze_automaton, {
    exp: 120,
    coins: 100,
    materials: { dream_dust: 3, mirror_shard: 2, star_thread: 1 },
  });

  const combined = computeJrpgBattleLoot(['thorn_boar', 'moss_beetle', 'sluice_crab']);
  assert.equal(combined.expGained, 112);
  assert.equal(combined.goldGained, 81);
  assert.deepEqual(combined.materialsGained, {
    dream_dust: 4,
    mirror_shard: 1,
    star_thread: 0,
  });
  assert.deepEqual(combined.itemLabels, ['梦境微尘 ×4', '镜面碎晶 ×1']);
}

// 2. Victory settlement: EXP, gold, materials (99 cap), skill unlock banners, HP/SP restore, idempotency
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);
  const settledBattleIds = new Set<string>();

  // Simulate post-battle damaged HP/SP synced right BEFORE victory settlement
  mgr.syncAfterJrpgBattle({
    allies: [
      { id: 'traveler', hp: 12, sp: 3 },
      { id: 'observer', hp: 9, sp: 4 },
    ],
    consumables: mgr.getState().consumables,
    outcome: 'VICTORY',
  });

  const goldBefore = mgr.getState().gold;
  const r1 = settleJrpgVictoryRewards(mgr, ['sluice_crab'], {
    battleId: 'battle-1',
    settledBattleIds,
  });
  assert.equal(r1.settled, true);
  assert.equal(r1.expGained, 60);
  assert.equal(r1.goldGained, 45);
  assert.deepEqual(r1.materialsGained, { dream_dust: 2, mirror_shard: 1, star_thread: 0 });
  assert.equal(r1.levelUps.length, 2);

  const trvLv = r1.levelUps.find((l) => l.charId === 'traveler')!;
  const obsLv = r1.levelUps.find((l) => l.charId === 'observer')!;
  assert.equal(trvLv.fromLevel, 1);
  assert.equal(trvLv.toLevel, 2);
  assert.deepEqual(trvLv.unlockedSkillNames, ['疾风三连']);
  assert.equal(obsLv.fromLevel, 1);
  assert.equal(obsLv.toLevel, 2);
  assert.deepEqual(obsLv.unlockedSkillNames, ['落星骤雨']);

  const st1 = mgr.getState();
  assert.equal(st1.gold, goldBefore + 45);
  assert.equal(st1.materials.dream_dust, 2);
  assert.equal(st1.materials.mirror_shard, 1);
  assert.ok(st1.rpgParty.members.traveler.currentHp > 12, 'level-up restores full HP');
  assert.ok(st1.rpgParty.members.traveler.currentSp > 3, 'level-up restores full SP');

  // Duplicate call with same battleId is strictly ignored
  const rDup = settleJrpgVictoryRewards(mgr, ['sluice_crab'], {
    battleId: 'battle-1',
    settledBattleIds,
  });
  assert.equal(rDup.settled, false);
  assert.equal(rDup.expGained, 0);
  assert.equal(rDup.goldGained, 0);
  assert.equal(mgr.getState().gold, goldBefore + 45);
  assert.equal(mgr.getState().rpgParty.members.traveler.exp, 60);

  // Boss settlement triggers Lv.2 -> Lv.3 (exp 60 + 120 = 180) and grants star_thread
  const rBoss = settleJrpgVictoryRewards(mgr, ['bronze_automaton'], {
    battleId: 'battle-boss',
    settledBattleIds,
  });
  assert.equal(rBoss.settled, true);
  assert.equal(rBoss.materialsGained.star_thread, 1);
  assert.equal(mgr.getState().rpgParty.members.traveler.level, 3);

  // Another crab pushes to Lv.4 (180 + 60 = 240 >= 185) unlocking Lv.4 skills
  const rLv4 = settleJrpgVictoryRewards(mgr, ['sluice_crab'], {
    battleId: 'battle-lv4',
    settledBattleIds,
  });
  const trvLv4 = rLv4.levelUps.find((l) => l.charId === 'traveler')!;
  const obsLv4 = rLv4.levelUps.find((l) => l.charId === 'observer')!;
  assert.equal(trvLv4.toLevel, 4);
  assert.deepEqual(trvLv4.unlockedSkillNames, ['破阵断锋']);
  assert.equal(obsLv4.toLevel, 4);
  assert.deepEqual(obsLv4.unlockedSkillNames, ['晴光齐祷']);

  // Verify material 99 stack clamping
  mgr.addOverworldVictoryResources(0, { dream_dust: 200 });
  assert.equal(mgr.getState().materials.dream_dust, MATERIAL_MAX_STACK);
  const rCap = settleJrpgVictoryRewards(mgr, ['thorn_boar'], {
    battleId: 'battle-cap',
    settledBattleIds,
  });
  assert.equal(mgr.getState().materials.dream_dust, MATERIAL_MAX_STACK);
  assert.equal(rCap.materialsGained.dream_dust, 0);
}

// 3. Shop overworld 4-slot gear offers, insufficient funds, purchase persistence, and duplicate/non-shop blocking
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);

  // Covers all 4 gear slots
  const coveredSlots = new Set(SHOP_GEAR_OFFERS.map((o) => OVERWORLD_GEAR_MAP[o.gearId].slot));
  for (const slot of RPG_GEAR_SLOTS) {
    assert.ok(coveredSlots.has(slot), `shop offers cover ${slot}`);
  }
  assert.equal(SHOP_GEAR_OFFERS.length, 6);

  // Initial gold (60) is insufficient for tempered_gale_blade (85)
  assert.equal(mgr.buyOverworldGear('tempered_gale_blade').ok, false);
  // Non-shop gear blocked
  assert.equal(mgr.buyOverworldGear('breeze_boots').ok, false);
  assert.equal(mgr.buyOverworldGear('brass_pressure_charm').ok, false);

  // Grant coins and purchase tempered_gale_blade
  mgr.addOverworldVictoryResources(200, {});
  const preGold = mgr.getState().gold;
  const buyRes = mgr.buyOverworldGear('tempered_gale_blade');
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.overworldGearGained, 'tempered_gale_blade');
  assert.equal(mgr.getState().gold, preGold - 85);
  assert.ok(getOwnedGearIds(mgr.getState().rpgParty).includes('tempered_gale_blade'));

  // Duplicate purchase of unique gear is blocked
  assert.equal(mgr.buyOverworldGear('tempered_gale_blade').ok, false);

  // Reload persistence & equipping works cleanly
  const reloaded = new RpgProfileManager(storage);
  assert.equal(reloaded.getState().rpgParty.ownedGear.tempered_gale_blade, 1);
  assert.equal(reloaded.equipPartyGear('traveler', 'WEAPON', 'tempered_gale_blade').ok, true);
}

// 4. Structured Quest Log (initial -> mid-progress -> completed)
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);

  // Fresh save: all 5 entries undiscovered with clear next-step & reward hints
  const freshEntries = buildQuestLogEntries(mgr.getState());
  assert.equal(freshEntries.length, 5);
  for (const entry of freshEntries) {
    assert.equal(entry.status, 'UNDISCOVERED');
    assert.ok(entry.nextStepHint.length > 0);
    assert.ok(entry.rewardHint.length > 0);
  }

  // Mid-progress: accept parcel quest, get wrench, unlock forest gate, open bridge valve, defeat boss (no chest), apply 1 tuning
  mgr.acceptParcelQuest();
  mgr.searchTownSackPile();
  let mid = buildQuestLogEntries(mgr.getState());
  assert.equal(mid.find((e) => e.id === 'rusty_windmill_box')?.status, 'ACTIVE');
  assert.ok(
    mid.find((e) => e.id === 'rusty_windmill_box')!.nextStepHint.includes('周叔'),
    'flour slip guides to Zhou',
  );

  mgr.handOverFlourSlipToZhou();
  mgr.openRustyWindmillBox();
  mgr.unlockForestSluiceGate();
  mgr.openDungeonBridgeValve();
  mgr.markDungeonBossDefeated();
  mgr.claimDeepSimRewards('sim-20c', { dream_dust: 10, mirror_shard: 4, star_thread: 1 });
  mgr.applyTuningRecipe('tune_breeze_stride');

  mid = buildQuestLogEntries(mgr.getState());
  assert.equal(mid.find((e) => e.id === 'rusty_windmill_box')?.status, 'COMPLETED');
  assert.equal(mid.find((e) => e.id === 'forest_sluice_gate')?.status, 'COMPLETED');
  assert.equal(mid.find((e) => e.id === 'lin_parcel_quest')?.status, 'ACTIVE');
  assert.equal(mid.find((e) => e.id === 'sluice_dungeon_labyrinth')?.status, 'ACTIVE');
  assert.ok(
    mid.find((e) => e.id === 'sluice_dungeon_labyrinth')!.nextStepHint.includes('守关黄铜宝箱'),
  );
  assert.equal(mid.find((e) => e.id === 'frame_shop_gear_tuning')?.status, 'ACTIVE');

  // Verify sorting: ACTIVE first, COMPLETED last
  const ranks = mid.map((e) => (e.status === 'ACTIVE' ? 0 : e.status === 'UNDISCOVERED' ? 1 : 2));
  for (let i = 1; i < ranks.length; i++) {
    assert.ok(ranks[i] >= ranks[i - 1], 'quest entries sorted ACTIVE -> UNDISCOVERED -> COMPLETED');
  }

  // Finish everything
  mgr.collectParcel();
  mgr.completeParcelQuest();
  mgr.openDungeonEastShortcutValve();
  mgr.claimDungeonSideChest();
  mgr.claimDungeonBossReward();
  mgr.applyTuningRecipe('tune_prism_edge');
  mgr.applyTuningRecipe('tune_starlight_lining');

  const doneEntries = buildQuestLogEntries(mgr.getState());
  assert.equal(doneEntries.length, 5);
  for (const entry of doneEntries) {
    assert.equal(entry.status, 'COMPLETED');
  }
}

// 5. Isolation & redline check
{
  const lootSrc = fs.readFileSync(
    new URL('../src/logic/OverworldJrpgLoot.ts', import.meta.url),
    'utf8',
  );
  const questSrc = fs.readFileSync(
    new URL('../src/logic/QuestLog.ts', import.meta.url),
    'utf8',
  );
  assert.equal(/\bthree\b/i.test(lootSrc), false);
  assert.equal(/\bthree\b/i.test(questSrc), false);

  const runA = new RoguelikeRun();
  runA.setDifficulty(2);
  runA.startRun();
  const snapA = runA.getSnapshot();

  const mgr = new RpgProfileManager(createMemoryStorage());
  mgr.addOverworldVictoryResources(500, { dream_dust: 20 });
  mgr.buyOverworldGear('tempered_gale_blade');
  settleJrpgVictoryRewards(mgr, ['bronze_automaton']);

  const runB = new RoguelikeRun();
  runB.setDifficulty(2);
  runB.startRun();
  const snapB = runB.getSnapshot();
  assert.equal(snapA.currentNode!.stage.maxAp, snapB.currentNode!.stage.maxAp);
  assert.equal(snapA.currentNode!.stage.units.length, snapB.currentNode!.stage.units.length);
}

console.log('phase20c-loot-shop-questlog tests passed!');
