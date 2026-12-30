import assert from 'node:assert/strict';
import {
  BIOME_TO_OVERWORLD_ID,
  OVERWORLD_BIOME_WHITELIST,
  OVERWORLD_REGIONS,
  OVERWORLD_TO_BIOME_ID,
  OVERWORLD_WHITELIST,
  getOverworldRegion,
  getOverworldRegionByBiomeId,
  isOverworldBiomeId,
  isOverworldRegion,
  resolveOverworldPortal,
} from '../src/logic/OverworldMap.ts';
import {
  assignClashPairs,
  createDefaultOverworldParty,
  createOverworldEncounter,
  resolveCombatRound,
} from '../src/logic/OverworldCombat.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';
import {
  RpgProfileManager,
  claimDeepSimRewardsToInventory,
  computeDeepSimMaterialDrop,
  createEmptyMaterialBag,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import {
  FOREST_ROAMING_ENEMIES,
  FOREST_SLUICE_GATE_LANDMARK,
  FOREST_WEST_PORTAL_POS,
  FOREST_WEST_PORTAL_RADIUS,
  MEADOW_EAST_PORTAL_POS,
  MEADOW_EAST_PORTAL_RADIUS,
  RETREAT_IMMUNITY_SEC,
  buildDefaultEncounterPairs,
  canTriggerRoamingEnemy,
  createForestEncounterTracker,
  findTriggeredRoamingEnemy,
  inspectForestSluiceGate,
  markRoamingEnemyDefeated,
  markRoamingEnemyRetreated,
  resetForestEncounterTracker,
  tickForestCooldowns,
} from '../src/logic/WildForestState.ts';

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

// 1. 5-map overworld topology & strict station/library exclusion
{
  assert.deepEqual(
    [...OVERWORLD_WHITELIST],
    ['sunny_town', 'windmill_meadow', 'north_city', 'wild_forest', 'sluice_dungeon'],
  );
  assert.deepEqual(
    [...OVERWORLD_BIOME_WHITELIST],
    ['town', 'meadow', 'north_city', 'wild_forest', 'sluice_dungeon'],
  );
  assert.equal(isOverworldRegion('wild_forest'), true);
  assert.equal(isOverworldBiomeId('wild_forest'), true);
  assert.equal(isOverworldRegion('station'), false);
  assert.equal(isOverworldRegion('library'), false);
  assert.equal(getOverworldRegion('wild_forest').name, '风声林地');
  assert.equal(getOverworldRegionByBiomeId('wild_forest')?.name, '风声林地');
  assert.equal(OVERWORLD_TO_BIOME_ID[BIOME_TO_OVERWORLD_ID.wild_forest], 'wild_forest');
  assert.equal(OVERWORLD_REGIONS.windmill_meadow.portals.length, 2);
  assert.equal(OVERWORLD_REGIONS.wild_forest.portals.length, 2);

  // Bidirectional meadow <-> wild_forest portals with anti-bounce spawn clearance
  const toForest = resolveOverworldPortal('windmill_meadow', 'meadow_east_to_wild_forest');
  assert.ok(toForest);
  assert.equal(toForest.toRegion, 'wild_forest');
  assert.equal(toForest.exitDirection.x, 1);
  assert.equal(toForest.exitDirection.z, 0);
  assert.equal(toForest.targetSpawn.facing, 'E');
  const forestDist = Math.hypot(
    toForest.targetSpawn.x - FOREST_WEST_PORTAL_POS.x,
    toForest.targetSpawn.z - FOREST_WEST_PORTAL_POS.z,
  );
  assert.ok(
    forestDist > FOREST_WEST_PORTAL_RADIUS,
    `wild_forest arrival spawn must clear west portal radius, got ${forestDist}`,
  );

  const backToMeadow = resolveOverworldPortal('wild_forest', 'wild_forest_west_to_meadow');
  assert.ok(backToMeadow);
  assert.equal(backToMeadow.toRegion, 'windmill_meadow');
  assert.equal(backToMeadow.exitDirection.x, -1);
  assert.equal(backToMeadow.exitDirection.z, 0);
  assert.equal(backToMeadow.targetSpawn.facing, 'W');
  const meadowDist = Math.hypot(
    backToMeadow.targetSpawn.x - MEADOW_EAST_PORTAL_POS.x,
    backToMeadow.targetSpawn.z - MEADOW_EAST_PORTAL_POS.z,
  );
  assert.ok(
    meadowDist > MEADOW_EAST_PORTAL_RADIUS,
    `meadow east arrival spawn must clear east portal radius, got ${meadowDist}`,
  );
}

// 2. Roaming woodland enemies: proximity trigger, 2.5s retreat cooldown, defeat hide & re-entry respawn
{
  assert.equal(FOREST_ROAMING_ENEMIES.length, 5);
  assert.deepEqual(
    FOREST_ROAMING_ENEMIES.map((e) => e.enemyTemplateId).sort(),
    ['mist_moth', 'moss_beetle', 'moss_beetle', 'thorn_boar', 'thorn_boar'],
  );

  let tracker = createForestEncounterTracker();
  const positions = FOREST_ROAMING_ENEMIES.map((spec) => ({
    spawnId: spec.id,
    x: spec.waypoints[0].x,
    z: spec.waypoints[0].z,
    aggroRadius: spec.aggroRadius,
  }));

  // Far away at west arrival spawn -> no trigger
  assert.equal(findTriggeredRoamingEnemy(tracker, positions, -17.6, 0.8), null);

  // Step onto boar -> triggers boar
  const boarPos = positions.find((p) => p.spawnId === 'forest_boar_1')!;
  assert.equal(
    findTriggeredRoamingEnemy(tracker, positions, boarPos.x + 0.2, boarPos.z),
    'forest_boar_1',
  );

  // Retreat grants exactly 2.5s anti-sticking immunity
  markRoamingEnemyRetreated(tracker, 'forest_boar_1');
  assert.equal(RETREAT_IMMUNITY_SEC, 2.5);
  assert.equal(canTriggerRoamingEnemy(tracker, 'forest_boar_1'), false);
  assert.equal(findTriggeredRoamingEnemy(tracker, positions, boarPos.x, boarPos.z), null);

  tickForestCooldowns(tracker, 1.0);
  assert.equal(canTriggerRoamingEnemy(tracker, 'forest_boar_1'), false);
  tickForestCooldowns(tracker, 1.4);
  assert.equal(canTriggerRoamingEnemy(tracker, 'forest_boar_1'), false);
  tickForestCooldowns(tracker, 0.15);
  assert.equal(canTriggerRoamingEnemy(tracker, 'forest_boar_1'), true);
  assert.equal(
    findTriggeredRoamingEnemy(tracker, positions, boarPos.x, boarPos.z),
    'forest_boar_1',
  );

  // Defeated enemy stays hidden during current forest stay
  markRoamingEnemyDefeated(tracker, 'forest_boar_1');
  assert.equal(canTriggerRoamingEnemy(tracker, 'forest_boar_1'), false);
  tickForestCooldowns(tracker, 10.0);
  assert.equal(canTriggerRoamingEnemy(tracker, 'forest_boar_1'), false);

  // Re-entering forest resets all 3 roaming enemies
  tracker = resetForestEncounterTracker();
  for (const spec of FOREST_ROAMING_ENEMIES) {
    assert.equal(canTriggerRoamingEnemy(tracker, spec.id), true);
  }

  // Default encounter pairing & round step smoke check
  const encounter = createOverworldEncounter(createDefaultOverworldParty(), ['thorn_boar']);
  const pairs = buildDefaultEncounterPairs(encounter);
  assert.equal(pairs.length, 2);
  const roundRes = resolveCombatRound(assignClashPairs(encounter, pairs));
  assert.ok(roundRes.events.length > 0);
  assert.equal(roundRes.events[0].type, 'ROUND_START');
}

// 3. Stage 18 sluice gate placeholder stays locked with or without brass wrench
{
  assert.equal(FOREST_SLUICE_GATE_LANDMARK.locked, true);
  assert.equal(FOREST_SLUICE_GATE_LANDMARK.requiresKeyItem, 'brass_wrench');
  assert.equal(FOREST_SLUICE_GATE_LANDMARK.stage18Placeholder, true);

  const withoutWrench = inspectForestSluiceGate(false);
  assert.equal(withoutWrench.locked, true);
  assert.equal(withoutWrench.unlockedDungeon, false);
  assert.match(withoutWrench.pages.join(' '), /六角黄铜扳手/);

  const withWrench = inspectForestSluiceGate(true);
  assert.equal(withWrench.locked, true);
  assert.equal(withWrench.unlockedDungeon, false);
  assert.match(withWrench.pages.join(' '), /后续/);
}

// 4. One-way Deep Sim material settlement idempotency across ENDING and exitToRpg
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  const drop = computeDeepSimMaterialDrop({
    depthReached: 3,
    difficultyLevel: 5,
    bossCleared: true,
  });
  assert.ok(drop.dream_dust > 0);
  assert.ok(drop.mirror_shard > 0);
  assert.ok(drop.star_thread > 0);

  // First settlement on ENDING
  const endingClaim = claimDeepSimRewardsToInventory(mgr, 'deepsim_stage17a2_1', drop);
  assert.equal(endingClaim.ok, true);
  assert.equal(endingClaim.alreadyClaimed, false);
  assert.deepEqual(mgr.getState().materials, drop);

  // Duplicate settlement on exitToRpg with same runId is rejected
  const exitDup = claimDeepSimRewardsToInventory(mgr, 'deepsim_stage17a2_1', drop);
  assert.equal(exitDup.ok, false);
  assert.equal(exitDup.alreadyClaimed, true);
  assert.deepEqual(exitDup.appliedDrop, createEmptyMaterialBag());
  assert.deepEqual(mgr.getState().materials, drop);

  // Persistence check after reload
  const reloaded = new RpgProfileManager(mem);
  assert.deepEqual(reloaded.getState().materials, drop);
  const reloadDup = reloaded.claimDeepSimRewards('deepsim_stage17a2_1', drop);
  assert.equal(reloadDup.ok, false);
  assert.equal(reloadDup.alreadyClaimed, true);

  // RoguelikeRun remains completely decoupled
  const rogue = new RoguelikeRun();
  const snap = rogue.getSnapshot();
  assert.equal('materials' in snap, false);
  assert.equal('forestTracker' in snap, false);
}

console.log('phase17a2-wild-forest tests passed!');
