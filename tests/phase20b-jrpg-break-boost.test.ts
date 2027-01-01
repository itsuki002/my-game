import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  JRPG_BREAK_DAMAGE_MULT,
  JRPG_ENEMY_TEMPLATES,
  JRPG_MAX_BP,
  advanceToNextAllyTurn,
  createJrpgBattle,
  executePlayerCommand,
  isSafeRestBiome,
} from '../src/logic/OverworldJrpgBattle.ts';
import {
  RpgProfileManager,
  computeCharacterStats,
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

// 1. Opening state loads 20A stats/skills/gear/tunings + opening BP bonuses
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);
  mgr.searchTownSackPile();
  mgr.handOverFlourSlipToZhou();
  mgr.openRustyWindmillBox();
  mgr.markDungeonBossDefeated();
  mgr.claimDungeonBossReward(); // brass_pressure_charm -> +1 BP
  mgr.claimDeepSimRewards('r20b-1', { dream_dust: 12, mirror_shard: 6, star_thread: 3 });
  mgr.applyTuningRecipe('tune_breeze_stride'); // +1 BP
  mgr.applyTuningRecipe('tune_prism_edge'); // +2 ATK in 20A stats
  mgr.grantPartyExp(45); // Lv.2

  const snap = mgr.getState();
  const battle = createJrpgBattle(snap, ['thorn_boar']);

  assert.equal(battle.allies.length, 2);
  const trv = battle.allies.find((a) => a.id === 'traveler')!;
  const trvStats = computeCharacterStats(snap.rpgParty, 'traveler', snap).total;
  assert.equal(trv.maxHp, trvStats.maxHp);
  assert.equal(trv.atk, trvStats.atk);
  assert.equal(trv.spd, trvStats.spd);
  assert.equal(trv.bp, 3); // base 1 + brass_pressure_charm 1 + tune_breeze_stride 1
  assert.equal(trv.skills.length, 4);
  assert.ok(battle.openingBuffBadges.some((b) => b.includes('稳压')));
  assert.ok(battle.openingBuffBadges.some((b) => b.includes('微尘打磨')));

  // Base profile without charm/tuning starts at 1 BP
  const fresh = new RpgProfileManager(createMemoryStorage());
  const freshBattle = createJrpgBattle(fresh.getState(), ['moss_beetle']);
  assert.equal(freshBattle.allies[0].bp, 1);
}

// 2. Speed turn order + DEFEND (50% damage reduction, +SP, priority next round)
{
  const mgr = new RpgProfileManager(createMemoryStorage());
  // Starter traveler has SPD 18 (14 + dagger 2 + boots 2); swap to copper_longblade (-1) & unequip boots -> SPD 13
  mgr.equipPartyGear('traveler', 'WEAPON', 'copper_longblade');
  mgr.unequipPartyGear('traveler', 'FOOTWEAR');
  const b0 = createJrpgBattle(mgr.getState(), ['mist_moth']); // mist_moth SPD 16 > observer 14 > traveler 13
  assert.equal(b0.turnOrder[0], 'enemy-1');

  const opened = advanceToNextAllyTurn(b0);
  assert.equal(opened.state.activeUnitId, 'observer');
  const mothHitEvent = opened.events.find((e) => e.type === 'HIT');
  assert.ok(mothHitEvent);

  // Observer defends -> gains SP + sets priorityNextRound
  opened.state.allies[1].sp = 10;
  const r1 = executePlayerCommand(opened.state, { type: 'DEFEND' });
  const obsDef = r1.state.allies.find((a) => a.id === 'observer')!;
  assert.equal(obsDef.defending, true);
  assert.equal(obsDef.sp, 14);
  assert.equal(r1.state.activeUnitId, 'traveler');

  // Traveler also defends -> advances to Round 2 where both allies act BEFORE mist_moth (priority!)
  const r2 = executePlayerCommand(r1.state, { type: 'DEFEND' });
  assert.equal(r2.state.round, 2);
  assert.equal(r2.state.turnOrder[0], 'observer');
  assert.equal(r2.state.turnOrder[1], 'traveler');
  assert.equal(r2.state.turnOrder[2], 'enemy-1');
  assert.equal(r2.state.allies.find((a) => a.id === 'traveler')!.bp, 2); // did not spend BP in R1
}

// 3. Boost multi-hit attack strips shields -> BREAK cancels Boss charge + 1.6x dmg + BP regen rule
{
  const mgr = new RpgProfileManager(createMemoryStorage());
  mgr.grantPartyExp(200); // Lv.4 so trv_shatter_finisher unlocks
  mgr.setPartySkillSlot('traveler', 3, 'trv_shatter_finisher');

  let state = createJrpgBattle(mgr.getState(), ['bronze_automaton']);
  // Give traveler 3 BP and boss charging=true with 2 shields left
  state.allies[0].bp = 3;
  state.enemies[0].charging = true;
  state.enemies[0].shields = 2;

  // Normal attack (SLASH, boss weakness) with boost=2 -> 3 hits!
  const step = executePlayerCommand(state, {
    type: 'ATTACK',
    targetId: 'enemy-1',
    boost: 2,
  });
  const breakEv = step.events.find((e) => e.type === 'SHIELD_BREAK');
  assert.ok(breakEv && breakEv.type === 'SHIELD_BREAK');
  assert.equal(breakEv.interruptedCharge, true);

  const hits = step.events.filter((e) => e.type === 'HIT' && e.targetId === 'enemy-1');
  assert.equal(hits.length, 3);
  assert.equal(step.state.enemies[0].broken, true);
  assert.equal(step.state.enemies[0].charging, false);
  // Third hit while broken deals significantly more than the first non-broken weakness hit
  if (hits[0].type === 'HIT' && hits[2].type === 'HIT') {
    assert.ok(hits[2].amount > hits[0].amount * (JRPG_BREAK_DAMAGE_MULT / 1.25 - 0.1));
  }

  // Traveler spent BP in R1 -> next round starts without +1 BP regen (3 - 2 = 1)
  const trvAfterSpend = step.state.allies.find((a) => a.id === 'traveler')!;
  assert.equal(trvAfterSpend.bp, 1);

  // Observer uses basic attack (0 BP) to finish round -> broken boss skips turn & restores shields after round
  const obsTurn = executePlayerCommand(step.state, {
    type: 'ATTACK',
    targetId: 'enemy-1',
    boost: 0,
  });
  assert.equal(obsTurn.state.round, 2);
  assert.equal(obsTurn.state.allies.find((a) => a.id === 'traveler')!.bp, 1); // no regen after boost
  assert.equal(obsTurn.state.allies.find((a) => a.id === 'observer')!.bp, 2); // natural +1 BP regen
  assert.equal(obsTurn.state.enemies[0].broken, false);
  assert.equal(obsTurn.state.enemies[0].shields, JRPG_ENEMY_TEMPLATES.bronze_automaton.maxShields);
}

// 4. All skill effects (HEAL, DEF_DOWN, ATK_UP, GUARD_STANCE, BREAK_BONUS) & all 4 consumables
{
  const mgr = new RpgProfileManager(createMemoryStorage());
  mgr.grantPartyExp(200); // Lv.4
  mgr.setPartySkillSlot('traveler', 1, 'trv_shatter_finisher'); // BREAK_BONUS (keeps trv_break_thrust in slot 3)
  // Ensure enough gold to buy 1 of each consumable
  mgr.commitBattleVictory(mgr.getState().consumables, 120);
  mgr.buyConsumable('HERB_BANDAGE');
  mgr.buyConsumable('HOT_COCOA');
  mgr.buyConsumable('SMOKE_BOMB');
  mgr.buyConsumable('POCKET_SPRING');

  let state = createJrpgBattle(mgr.getState(), ['sluice_crab']);
  state.allies[0].hp = 20;
  state.allies[0].sp = 20;
  state.allies[0].bp = 2;
  state.allies[1].bp = 2;

  // Traveler: trv_break_thrust (SP 6, DEF_DOWN)
  let res = executePlayerCommand(state, {
    type: 'SKILL',
    skillId: 'trv_break_thrust',
    targetId: 'enemy-1',
    boost: 0,
  });
  assert.ok(res.state.enemies[0].defDownTurns >= 2);

  // Observer: obs_warm_mend (HEAL) with boost 1 on traveler
  res = executePlayerCommand(res.state, {
    type: 'SKILL',
    skillId: 'obs_warm_mend',
    targetId: 'traveler',
    boost: 1,
  });
  assert.ok(res.state.allies[0].hp > 20);

  // Round 2: Traveler uses GUARD_STANCE
  res.state.allies[0].sp = 20;
  res = executePlayerCommand(res.state, {
    type: 'SKILL',
    skillId: 'trv_guard_brace',
    boost: 0,
  });
  assert.ok(res.state.allies[0].guardStanceTurns >= 2);

  // Observer uses ATK_UP
  res = executePlayerCommand(res.state, {
    type: 'SKILL',
    skillId: 'obs_focus_hymn',
    boost: 0,
  });
  assert.ok(res.state.allies[0].atkUpTurns >= 1);

  // Test consumables deducting real stock
  res = executePlayerCommand(res.state, { type: 'ITEM', itemId: 'SMOKE_BOMB' });
  assert.equal(res.state.consumables.SMOKE_BOMB, 0);
  assert.ok(res.state.enemies[0].atkDownTurns >= 1);

  const preSpringBp = res.state.allies[0].bp;
  res = executePlayerCommand(res.state, {
    type: 'ITEM',
    itemId: 'POCKET_SPRING',
    targetId: 'traveler',
  });
  assert.equal(res.state.consumables.POCKET_SPRING, 0);
  assert.equal(res.state.allies[0].bp, Math.min(JRPG_MAX_BP, preSpringBp + 1));

  res.state.allies[0].sp = 2;
  res = executePlayerCommand(res.state, {
    type: 'ITEM',
    itemId: 'HOT_COCOA',
    targetId: 'traveler',
  });
  assert.equal(res.state.consumables.HOT_COCOA, 0);
  assert.ok(res.state.allies[0].sp > 2);

  res.state.allies[0].hp = 10;
  res = executePlayerCommand(res.state, {
    type: 'ITEM',
    itemId: 'HERB_BANDAGE',
    targetId: 'traveler',
  });
  assert.equal(res.state.consumables.HERB_BANDAGE, 0);
  assert.ok(res.state.allies[0].hp > 10);

  // Sync back to RpgProfileManager and verify safe town auto-rest
  mgr.syncAfterJrpgBattle({
    allies: res.state.allies.map((a) => ({ id: a.id, hp: a.hp, sp: a.sp })),
    consumables: res.state.consumables,
    outcome: 'RETREATED',
  });
  assert.equal(mgr.getState().consumables.HERB_BANDAGE, 0);
  assert.equal(isSafeRestBiome('town'), true);
  assert.equal(isSafeRestBiome('north_city'), true);
  assert.equal(isSafeRestBiome('wild_forest'), false);
  assert.equal(isSafeRestBiome('sluice_dungeon'), false);

  assert.equal(mgr.restPartyInSafeTown(), true);
  const fullStats = computeCharacterStats(mgr.getState().rpgParty, 'traveler', mgr.getState()).total;
  assert.equal(mgr.getState().rpgParty.members.traveler.currentHp, fullStats.maxHp);
  assert.equal(mgr.getState().rpgParty.members.traveler.currentSp, fullStats.maxSp);
  assert.equal(mgr.restPartyInSafeTown(), false); // already full
}

// 5. Defeat/Retreat clamps HP to min 1 & strict isolation from inner world
{
  const mgr = new RpgProfileManager(createMemoryStorage());
  const battle = createJrpgBattle(mgr.getState(), ['thorn_boar']);
  const retreat = executePlayerCommand(battle, { type: 'RETREAT' });
  assert.equal(retreat.state.status, 'RETREATED');
  mgr.syncAfterJrpgBattle({
    allies: [{ id: 'traveler', hp: 0, sp: 0 }, { id: 'observer', hp: 0, sp: 0 }],
    consumables: retreat.state.consumables,
    outcome: 'DEFEAT',
  });
  assert.equal(mgr.getState().rpgParty.members.traveler.currentHp, 1);
  assert.equal(mgr.getState().rpgParty.members.observer.currentHp, 1);

  const src = fs.readFileSync(
    new URL('../src/logic/OverworldJrpgBattle.ts', import.meta.url),
    'utf8',
  );
  assert.equal(/\bthree\b/i.test(src), false);
  const rogue = new RoguelikeRun();
  assert.equal('jrpgBattle' in rogue.getSnapshot(), false);
  const rogueSrc = fs.readFileSync(
    new URL('../src/logic/RoguelikeRun.ts', import.meta.url),
    'utf8',
  );
  const tacSrc = fs.readFileSync(
    new URL('../src/logic/TacticalEngine.ts', import.meta.url),
    'utf8',
  );
  assert.equal(rogueSrc.includes('OverworldJrpgBattle'), false);
  assert.equal(tacSrc.includes('OverworldJrpgBattle'), false);
}

console.log('PASS: phase20b-jrpg-break-boost (all assertions green)');
