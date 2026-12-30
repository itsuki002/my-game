import assert from 'node:assert/strict';
import fs from 'node:fs';
import { recommendSmartClashPairs } from '../src/logic/ClashPresentation.ts';
import {
  OVERWORLD_ENEMY_TEMPLATES,
  assignClashPairs,
  createDefaultOverworldParty,
  createOverworldEncounter,
  resolveCombatRound,
} from '../src/logic/OverworldCombat.ts';
import {
  BIOME_TO_OVERWORLD_ID,
  OVERWORLD_BIOME_WHITELIST,
  OVERWORLD_REGIONS,
  OVERWORLD_TO_BIOME_ID,
  OVERWORLD_WHITELIST,
  getOverworldRegion,
  isOverworldBiomeId,
  isOverworldRegion,
  resolveOverworldPortal,
} from '../src/logic/OverworldMap.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';
import {
  BRASS_PRESSURE_CHARM_ID,
  BRASS_PRESSURE_CHARM_MORALE_BONUS,
  DUNGEON_ENEMIES,
  DUNGEON_SOUTH_PORTAL_POS,
  DUNGEON_SOUTH_PORTAL_RADIUS,
  FOREST_SLUICE_PORTAL_POS,
  FOREST_SLUICE_PORTAL_RADIUS,
  RPG_STORAGE_KEY,
  RpgProfileManager,
  SLUICE_DUNGEON_BOSS_CHEST_ID,
  SLUICE_DUNGEON_CHEST_MATERIALS,
  createDungeonEncounterTracker,
  isDungeonBridgePassable,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import { canTriggerRoamingEnemy } from '../src/logic/WildForestState.ts';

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

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

runTest('forest sluice gate rejects without brass_wrench and unlocks permanently without consuming wrench', () => {
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  // Without brass_wrench
  const locked = mgr.unlockForestSluiceGate();
  assert.equal(locked.ok, false);
  assert.equal(locked.missingWrench, true);
  assert.match(locked.message, /周叔/);
  assert.match(locked.message, /六角黄铜扳手/);
  assert.equal(mgr.getState().sluiceDungeon.forestSluiceOpened, false);

  // Obtain brass_wrench via legit quest flow
  assert.equal(mgr.searchTownSackPile().ok, true);
  assert.equal(mgr.handOverFlourSlipToZhou().ok, true);
  assert.equal(mgr.getState().keyItems.includes('brass_wrench'), true);

  // Unlock succeeds and retains brass_wrench
  const unlocked = mgr.unlockForestSluiceGate();
  assert.equal(unlocked.ok, true);
  assert.equal(mgr.getState().sluiceDungeon.forestSluiceOpened, true);
  assert.equal(mgr.getState().keyItems.includes('brass_wrench'), true);

  // Idempotent second call
  const dup = mgr.unlockForestSluiceGate();
  assert.equal(dup.ok, false);
  assert.equal(dup.alreadyOpened, true);

  // Reload persistence
  const reloaded = new RpgProfileManager(mem);
  assert.equal(reloaded.getState().sluiceDungeon.forestSluiceOpened, true);
  assert.equal(reloaded.getState().keyItems.includes('brass_wrench'), true);
});

runTest('dungeon mid-canal bridge valve gates passage and persists unlocked state', () => {
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  assert.equal(isDungeonBridgePassable(mgr.getState().sluiceDungeon), false);
  const blocked = mgr.openDungeonBridgeValve();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.missingWrench, true);
  assert.equal(isDungeonBridgePassable(mgr.getState().sluiceDungeon), false);

  assert.equal(mgr.searchTownSackPile().ok, true);
  assert.equal(mgr.handOverFlourSlipToZhou().ok, true);
  const opened = mgr.openDungeonBridgeValve();
  assert.equal(opened.ok, true);
  assert.equal(isDungeonBridgePassable(mgr.getState().sluiceDungeon), true);
  assert.equal(mgr.getState().keyItems.includes('brass_wrench'), true);

  const dup = mgr.openDungeonBridgeValve();
  assert.equal(dup.ok, false);
  assert.equal(dup.alreadyOpened, true);

  const reloaded = new RpgProfileManager(mem);
  assert.equal(isDungeonBridgePassable(reloaded.getState().sluiceDungeon), true);
});

runTest('5-map overworld topology connects wild_forest <-> sluice_dungeon with anti-bounce spawn clearance', () => {
  assert.deepEqual(
    [...OVERWORLD_WHITELIST],
    ['sunny_town', 'windmill_meadow', 'north_city', 'wild_forest', 'sluice_dungeon'],
  );
  assert.deepEqual(
    [...OVERWORLD_BIOME_WHITELIST],
    ['town', 'meadow', 'north_city', 'wild_forest', 'sluice_dungeon'],
  );
  assert.equal(isOverworldRegion('sluice_dungeon'), true);
  assert.equal(isOverworldBiomeId('sluice_dungeon'), true);
  assert.equal(isOverworldRegion('station'), false);
  assert.equal(isOverworldBiomeId('library'), false);
  assert.equal(getOverworldRegion('sluice_dungeon').name, '旧水闸暗渠');
  assert.equal(OVERWORLD_TO_BIOME_ID[BIOME_TO_OVERWORLD_ID.sluice_dungeon], 'sluice_dungeon');
  assert.equal(OVERWORLD_REGIONS.wild_forest.portals.length, 2);
  assert.equal(OVERWORLD_REGIONS.sluice_dungeon.portals.length, 1);

  const toDungeon = resolveOverworldPortal('wild_forest', 'wild_forest_ne_to_sluice_dungeon');
  assert.ok(toDungeon);
  assert.equal(toDungeon.toRegion, 'sluice_dungeon');
  assert.equal(toDungeon.exitDirection.z, -1);
  assert.equal(toDungeon.targetSpawn.facing, 'N');
  const dungeonDist = Math.hypot(
    toDungeon.targetSpawn.x - DUNGEON_SOUTH_PORTAL_POS.x,
    toDungeon.targetSpawn.z - DUNGEON_SOUTH_PORTAL_POS.z,
  );
  assert.ok(
    dungeonDist > DUNGEON_SOUTH_PORTAL_RADIUS,
    `dungeon arrival spawn must clear south portal radius, got ${dungeonDist}`,
  );

  const backToForest = resolveOverworldPortal('sluice_dungeon', 'sluice_dungeon_south_to_wild_forest');
  assert.ok(backToForest);
  assert.equal(backToForest.toRegion, 'wild_forest');
  assert.equal(backToForest.exitDirection.z, 1);
  assert.equal(backToForest.targetSpawn.facing, 'S');
  const forestDist = Math.hypot(
    backToForest.targetSpawn.x - FOREST_SLUICE_PORTAL_POS.x,
    backToForest.targetSpawn.z - FOREST_SLUICE_PORTAL_POS.z,
  );
  assert.ok(
    forestDist > FOREST_SLUICE_PORTAL_RADIUS,
    `forest sluice return spawn must clear portal radius, got ${forestDist}`,
  );
});

runTest('elite sluice_crab and mini-boss bronze_automaton resolve full combat and honor brass_pressure_charm', () => {
  assert.equal(DUNGEON_ENEMIES.length, 5);
  const crabTpl = OVERWORLD_ENEMY_TEMPLATES.sluice_crab;
  const bossTpl = OVERWORLD_ENEMY_TEMPLATES.bronze_automaton;
  assert.ok(crabTpl.defenseBonus && crabTpl.defenseBonus >= 1);
  assert.ok(crabTpl.skills.some((s) => s.kind === 'GUARD'));
  assert.ok(crabTpl.skills.some((s) => s.kind === 'COUNTER'));
  assert.ok(bossTpl.maxHp > crabTpl.maxHp);
  assert.ok(bossTpl.skills.some((s) => s.segments === 3));

  // Verify brass_pressure_charm adds +5 opening morale
  const baseEnc = createOverworldEncounter(createDefaultOverworldParty(), ['sluice_crab']);
  const charmedEnc = createOverworldEncounter(createDefaultOverworldParty(), ['sluice_crab'], {
    hasBrassPressureCharm: true,
  });
  assert.equal(baseEnc.allies[0].morale, 0);
  assert.equal(charmedEnc.allies[0].morale, BRASS_PRESSURE_CHARM_MORALE_BONUS);
  assert.equal(charmedEnc.allies[1].morale, BRASS_PRESSURE_CHARM_MORALE_BONUS);
  assert.equal(charmedEnc.enemies[0].defenseBonus, 1);

  // Full combat simulation against sluice_crab & bronze_automaton
  let crabState = createOverworldEncounter(createDefaultOverworldParty({ powerBonus: 2 }), ['sluice_crab'], {
    hasBrassPressureCharm: true,
  });
  for (let i = 0; i < 12 && crabState.status === 'ONGOING'; i++) {
    const res = resolveCombatRound(assignClashPairs(crabState, recommendSmartClashPairs(crabState)));
    crabState = res.state;
  }
  assert.equal(crabState.status, 'VICTORY');

  let bossState = createOverworldEncounter(createDefaultOverworldParty({ powerBonus: 3 }), ['bronze_automaton'], {
    hasBrassPressureCharm: true,
  });
  for (let i = 0; i < 15 && bossState.status === 'ONGOING'; i++) {
    const res = resolveCombatRound(assignClashPairs(bossState, recommendSmartClashPairs(bossState)));
    bossState = res.state;
  }
  assert.equal(bossState.status, 'VICTORY');
});

runTest('boss defeat gates brass chest reward, grants materials + charm idempotently, and persists defeat across re-entry', () => {
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  // Blocked while boss is alive
  const early = mgr.claimDungeonBossReward();
  assert.equal(early.ok, false);
  assert.equal(early.bossBlocking, true);
  assert.equal(mgr.getState().sluiceDungeon.dungeonRewardClaimed, false);

  // Tracker before defeat has both enemies active
  const preTracker = createDungeonEncounterTracker(mgr.getState().sluiceDungeon.dungeonBossDefeated);
  assert.equal(canTriggerRoamingEnemy(preTracker, 'dungeon_crab_elite'), true);
  assert.equal(canTriggerRoamingEnemy(preTracker, 'dungeon_boss_automaton'), true);

  // Mark boss defeated
  const mark1 = mgr.markDungeonBossDefeated();
  assert.equal(mark1.newlyDefeated, true);
  const mark2 = mgr.markDungeonBossDefeated();
  assert.equal(mark2.newlyDefeated, false);

  // Claim reward once
  const claim = mgr.claimDungeonBossReward();
  assert.equal(claim.ok, true);
  assert.equal(claim.keyItemGained, BRASS_PRESSURE_CHARM_ID);
  assert.deepEqual(claim.materialsGained, SLUICE_DUNGEON_CHEST_MATERIALS);
  assert.equal(mgr.getState().materials.dream_dust, 3);
  assert.equal(mgr.getState().materials.mirror_shard, 2);
  assert.equal(mgr.getState().materials.star_thread, 1);
  assert.equal(mgr.getState().keyItems.includes(BRASS_PRESSURE_CHARM_ID), true);
  assert.equal(mgr.getState().openedChests.includes(SLUICE_DUNGEON_BOSS_CHEST_ID), true);
  assert.equal(mgr.getOverworldCharmMoraleBonus(), BRASS_PRESSURE_CHARM_MORALE_BONUS);

  // Duplicate claim is blocked
  const dup = mgr.claimDungeonBossReward();
  assert.equal(dup.ok, false);
  assert.equal(dup.alreadyClaimed, true);
  assert.equal(mgr.getState().materials.dream_dust, 3);

  // Reload persistence & Boss stays absent on re-entry
  const reloaded = new RpgProfileManager(mem);
  assert.equal(reloaded.getState().sluiceDungeon.dungeonBossDefeated, true);
  assert.equal(reloaded.getState().sluiceDungeon.dungeonRewardClaimed, true);
  const postTracker = createDungeonEncounterTracker(reloaded.getState().sluiceDungeon.dungeonBossDefeated);
  assert.equal(canTriggerRoamingEnemy(postTracker, 'dungeon_crab_elite'), true);
  assert.equal(canTriggerRoamingEnemy(postTracker, 'dungeon_boss_automaton'), false);
});

runTest('Stage 17B legacy save compatibility and zero coupling with RoguelikeRun/TacticalEngine', () => {
  const mem = createMemoryStorage();
  mem.setItem(
    RPG_STORAGE_KEY,
    JSON.stringify({
      gold: 95,
      keyItems: ['brass_wrench'],
      materials: { dream_dust: 2, mirror_shard: 1, star_thread: 0 },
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

  const loaded = new RpgProfileManager(mem);
  const s = loaded.getState();
  assert.equal(s.gold, 95);
  assert.deepEqual(s.keyItems, ['brass_wrench']);
  assert.deepEqual(s.materials, { dream_dust: 2, mirror_shard: 1, star_thread: 0 });
  assert.equal(s.quests.rusty_box_quest.boxOpened, true);
  assert.deepEqual(s.sluiceDungeon, {
    forestSluiceOpened: false,
    dungeonBridgeValveOpened: false,
    dungeonEastShortcutOpened: false,
    dungeonSideChestOpened: false,
    dungeonBossDefeated: false,
    dungeonRewardClaimed: false,
  });

  // Zero contamination of RoguelikeRun
  const rogue = new RoguelikeRun();
  const snap = rogue.getSnapshot();
  assert.equal('sluiceDungeon' in snap, false);
  assert.equal('keyItems' in snap, false);

  const src = fs.readFileSync('src/logic/SluiceDungeonState.ts', 'utf8');
  assert.equal(src.includes('RoguelikeRun'), false);
  assert.equal(src.includes('TacticalEngine'), false);
  assert.equal(/\bfrom\s+['"]three['"]/.test(src), false);
});
