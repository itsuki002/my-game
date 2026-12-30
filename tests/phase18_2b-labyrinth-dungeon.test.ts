import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canTriggerPortalTransition } from '../src/logic/JoystickMath.ts';
import {
  OVERWORLD_REGIONS,
  resolveOverworldPortal,
} from '../src/logic/OverworldMap.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';
import {
  BRASS_PRESSURE_CHARM_ID,
  DUNGEON_BOSS_CHEST_POS,
  DUNGEON_BOSS_HALL_ELEVATION,
  DUNGEON_BRIDGE_VALVE_POS,
  DUNGEON_EAST_VALVE_POS,
  DUNGEON_ENEMIES,
  DUNGEON_GUIDE_PLAQUE_POS,
  DUNGEON_MIN_CORRIDOR_WIDTH,
  DUNGEON_SIDE_CHEST_POS,
  DUNGEON_SOUTH_PORTAL_POS,
  DUNGEON_SOUTH_PORTAL_RADIUS,
  DUNGEON_WALK_BOUNDS,
  DUNGEON_WEST_GALLERY_ELEVATION,
  DUNGEON_WORLD_DEPTH,
  DUNGEON_WORLD_WIDTH,
  FOREST_SLUICE_PORTAL_POS,
  FOREST_SLUICE_PORTAL_RADIUS,
  RPG_STORAGE_KEY,
  RpgProfileManager,
  SLUICE_DUNGEON_BOSS_CHEST_ID,
  SLUICE_DUNGEON_CHEST_MATERIALS,
  SLUICE_DUNGEON_SIDE_CHEST_ID,
  SLUICE_DUNGEON_SIDE_CHEST_MATERIALS,
  createDungeonEncounterTracker,
  getDungeonElevation,
  isDungeonBridgePassable,
  isDungeonEastShortcutPassable,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import {
  RETREAT_IMMUNITY_SEC,
  canTriggerRoamingEnemy,
  findTriggeredRoamingEnemy,
  markRoamingEnemyDefeated,
  markRoamingEnemyRetreated,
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

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. 42x34 labyrinth bounds & 3-tier continuous elevation queries (0.0 / 0.55 / 0.75)
runTest('42x34 labyrinth bounds, >=2.6m stair/bridge widths, and 3-tier elevation queries (0.0 / 0.55 / 0.75)', () => {
  assert.equal(DUNGEON_WORLD_WIDTH, 42);
  assert.equal(DUNGEON_WORLD_DEPTH, 34);
  assert.ok(DUNGEON_MIN_CORRIDOR_WIDTH >= 2.6);
  assert.ok(DUNGEON_WALK_BOUNDS.minX <= -19.5 && DUNGEON_WALK_BOUNDS.maxX >= 19.5);
  assert.ok(DUNGEON_WALK_BOUNDS.minZ <= -15.5 && DUNGEON_WALK_BOUNDS.maxZ >= 15.5);

  // Tier 0 (y = 0.0): South Collector Hall, Guide Plaque, Central Reservoir Hub, East Valve #2 & Side Chest
  assert.equal(getDungeonElevation(0.0, 12.2), 0.0);
  assert.equal(getDungeonElevation(DUNGEON_GUIDE_PLAQUE_POS.x, DUNGEON_GUIDE_PLAQUE_POS.z), 0.0);
  assert.equal(getDungeonElevation(0.0, 2.4), 0.0);
  assert.equal(getDungeonElevation(DUNGEON_EAST_VALVE_POS.x, DUNGEON_EAST_VALVE_POS.z), 0.0);
  assert.equal(getDungeonElevation(DUNGEON_SIDE_CHEST_POS.x, DUNGEON_SIDE_CHEST_POS.z), 0.0);

  // Tier 1 (y = 0.55): West Wing Upper Valve Gallery + 3.2m West Stair (x: -17.6..-14.4, z: 0.4 -> -1.6)
  assert.equal(getDungeonElevation(-16.0, 0.4), 0.0);
  const westStairMid = getDungeonElevation(-16.0, -0.6);
  assert.ok(
    Math.abs(westStairMid - DUNGEON_WEST_GALLERY_ELEVATION * 0.5) < 1e-6,
    `expected west stair midpoint 0.275, got ${westStairMid}`,
  );
  assert.equal(
    getDungeonElevation(DUNGEON_BRIDGE_VALVE_POS.x, DUNGEON_BRIDGE_VALVE_POS.z),
    DUNGEON_WEST_GALLERY_ELEVATION,
  );

  // Tier 2 (y = 0.75): North Twin-Stair Vaulted Boss Hall via Central Stair (x=0) & East Shortcut Stair (x=11.1)
  assert.equal(getDungeonElevation(0.0, -5.4), 0.0);
  const centralStairMid = getDungeonElevation(0.0, -6.5);
  assert.ok(
    Math.abs(centralStairMid - DUNGEON_BOSS_HALL_ELEVATION * 0.5) < 1e-6,
    `expected central stair midpoint 0.375, got ${centralStairMid}`,
  );
  assert.equal(getDungeonElevation(0.0, -7.6), DUNGEON_BOSS_HALL_ELEVATION);

  assert.equal(getDungeonElevation(11.1, -5.4), 0.0);
  const eastStairMid = getDungeonElevation(11.1, -6.5);
  assert.ok(
    Math.abs(eastStairMid - DUNGEON_BOSS_HALL_ELEVATION * 0.5) < 1e-6,
    `expected east shortcut stair midpoint 0.375, got ${eastStairMid}`,
  );
  assert.equal(getDungeonElevation(11.1, -7.6), DUNGEON_BOSS_HALL_ELEVATION);

  // Retaining wall between Central & East Stairs stays at lower floor y = 0.0 south of z = -7.6
  assert.equal(getDungeonElevation(5.5, -6.5), 0.0);
  assert.equal(
    getDungeonElevation(DUNGEON_BOSS_CHEST_POS.x, DUNGEON_BOSS_CHEST_POS.z),
    DUNGEON_BOSS_HALL_ELEVATION,
  );
});

// 2. South Collector Hall <-> Wild Forest NE Sluice bidirectional anti-bounce & Stage 18.1 explicit confirmation
runTest('south collector portal enforces anti-bounce spawn clearance and explicit confirmation', () => {
  const toDungeon = resolveOverworldPortal('wild_forest', 'wild_forest_ne_to_sluice_dungeon');
  assert.ok(toDungeon);
  assert.deepEqual(toDungeon.targetSpawn, OVERWORLD_REGIONS.sluice_dungeon.defaultSpawn);

  const arrivalCheck = canTriggerPortalTransition({
    playerX: toDungeon.targetSpawn.x,
    playerZ: toDungeon.targetSpawn.z,
    portalX: DUNGEON_SOUTH_PORTAL_POS.x,
    portalZ: DUNGEON_SOUTH_PORTAL_POS.z,
    interactRadius: DUNGEON_SOUTH_PORTAL_RADIUS,
    explicitConfirm: true,
  });
  assert.equal(arrivalCheck.allowed, false);
  assert.equal(arrivalCheck.reason, 'OUT_OF_RANGE');

  // Walking onto South Portal without explicitConfirm is blocked
  const unconfirmed = canTriggerPortalTransition({
    playerX: DUNGEON_SOUTH_PORTAL_POS.x,
    playerZ: DUNGEON_SOUTH_PORTAL_POS.z - 0.3,
    portalX: DUNGEON_SOUTH_PORTAL_POS.x,
    portalZ: DUNGEON_SOUTH_PORTAL_POS.z,
    interactRadius: DUNGEON_SOUTH_PORTAL_RADIUS,
    explicitConfirm: false,
  });
  assert.equal(unconfirmed.allowed, false);
  assert.equal(unconfirmed.reason, 'NOT_CONFIRMED');

  // Explicit confirm inside radius succeeds
  const confirmed = canTriggerPortalTransition({
    playerX: DUNGEON_SOUTH_PORTAL_POS.x,
    playerZ: DUNGEON_SOUTH_PORTAL_POS.z - 0.3,
    portalX: DUNGEON_SOUTH_PORTAL_POS.x,
    portalZ: DUNGEON_SOUTH_PORTAL_POS.z,
    interactRadius: DUNGEON_SOUTH_PORTAL_RADIUS,
    explicitConfirm: true,
  });
  assert.equal(confirmed.allowed, true);

  // Return to Wild Forest NE High Terrace clears sluice portal radius
  const backToForest = resolveOverworldPortal('sluice_dungeon', 'sluice_dungeon_south_to_wild_forest');
  assert.ok(backToForest);
  const forestCheck = canTriggerPortalTransition({
    playerX: backToForest.targetSpawn.x,
    playerZ: backToForest.targetSpawn.z,
    portalX: FOREST_SLUICE_PORTAL_POS.x,
    portalZ: FOREST_SLUICE_PORTAL_POS.z,
    interactRadius: FOREST_SLUICE_PORTAL_RADIUS,
    explicitConfirm: true,
  });
  assert.equal(forestCheck.allowed, false);
  assert.equal(forestCheck.reason, 'OUT_OF_RANGE');
});

// 3. Independent unlocking & persistence of Valve #1 (Main Bridge) and Valve #2 (East Loop Shortcut)
runTest('Valve #1 main sluice bridge and Valve #2 east loop shortcut unlock independently and persist', () => {
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  assert.equal(isDungeonBridgePassable(mgr.getState().sluiceDungeon), false);
  assert.equal(isDungeonEastShortcutPassable(mgr.getState().sluiceDungeon), false);

  // Both reject without brass_wrench
  const v1Locked = mgr.openDungeonBridgeValve();
  assert.equal(v1Locked.ok, false);
  assert.equal(v1Locked.missingWrench, true);

  const v2Locked = mgr.openDungeonEastShortcutValve();
  assert.equal(v2Locked.ok, false);
  assert.equal(v2Locked.missingWrench, true);

  // Acquire brass_wrench
  assert.equal(mgr.searchTownSackPile().ok, true);
  assert.equal(mgr.handOverFlourSlipToZhou().ok, true);

  // Unlock East Shortcut Valve #2 first (non-linear route!) while Main Bridge stays locked
  const v2Open = mgr.openDungeonEastShortcutValve();
  assert.equal(v2Open.ok, true);
  assert.equal(isDungeonEastShortcutPassable(mgr.getState().sluiceDungeon), true);
  assert.equal(isDungeonBridgePassable(mgr.getState().sluiceDungeon), false);
  assert.equal(mgr.getState().keyItems.includes('brass_wrench'), true);

  // Duplicate Valve #2 turn is idempotent
  const v2Dup = mgr.openDungeonEastShortcutValve();
  assert.equal(v2Dup.ok, false);
  assert.equal(v2Dup.alreadyOpened, true);

  // Now unlock Main Drain Valve #1 as well
  const v1Open = mgr.openDungeonBridgeValve();
  assert.equal(v1Open.ok, true);
  assert.equal(isDungeonBridgePassable(mgr.getState().sluiceDungeon), true);
  assert.equal(mgr.getState().keyItems.includes('brass_wrench'), true);

  // Reload persistence check
  const reloaded = new RpgProfileManager(mem);
  assert.equal(isDungeonBridgePassable(reloaded.getState().sluiceDungeon), true);
  assert.equal(isDungeonEastShortcutPassable(reloaded.getState().sluiceDungeon), true);
});

// 4. Dual dungeon chests (East Maintenance Chest + North Guard Boss Brass Chest) idempotent rewards
runTest('east maintenance chest and north boss chest grant rewards idempotently without cross-interference', () => {
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  // East Maintenance Chest can be claimed before defeating Boss
  const side1 = mgr.claimDungeonSideChest();
  assert.equal(side1.ok, true);
  assert.deepEqual(side1.materialsGained, SLUICE_DUNGEON_SIDE_CHEST_MATERIALS);
  assert.equal(mgr.getState().sluiceDungeon.dungeonSideChestOpened, true);
  assert.equal(mgr.isChestOpened(SLUICE_DUNGEON_SIDE_CHEST_ID), true);
  assert.deepEqual(mgr.getState().materials, {
    dream_dust: 0,
    mirror_shard: 2,
    star_thread: 1,
  });

  // Duplicate claim via claimDungeonSideChest() or openChest() is blocked
  assert.equal(mgr.claimDungeonSideChest().ok, false);
  assert.equal(mgr.openChest(SLUICE_DUNGEON_SIDE_CHEST_ID).ok, false);
  assert.deepEqual(mgr.getState().materials, {
    dream_dust: 0,
    mirror_shard: 2,
    star_thread: 1,
  });

  // North Boss Chest still requires defeating bronze_automaton
  const blockedBoss = mgr.claimDungeonBossReward();
  assert.equal(blockedBoss.ok, false);
  assert.equal(blockedBoss.bossBlocking, true);

  mgr.markDungeonBossDefeated();
  const bossClaim = mgr.claimDungeonBossReward();
  assert.equal(bossClaim.ok, true);
  assert.equal(bossClaim.keyItemGained, BRASS_PRESSURE_CHARM_ID);
  assert.deepEqual(bossClaim.materialsGained, SLUICE_DUNGEON_CHEST_MATERIALS);
  assert.equal(mgr.isChestOpened(SLUICE_DUNGEON_BOSS_CHEST_ID), true);

  // Combined materials: (0+3, 2+2, 1+1) = (3, 4, 2)
  assert.deepEqual(mgr.getState().materials, {
    dream_dust: 3,
    mirror_shard: 4,
    star_thread: 2,
  });

  // Reload persistence check
  const reloaded = new RpgProfileManager(mem);
  assert.equal(reloaded.getState().sluiceDungeon.dungeonSideChestOpened, true);
  assert.equal(reloaded.getState().sluiceDungeon.dungeonRewardClaimed, true);
  assert.equal(reloaded.claimDungeonSideChest().ok, false);
  assert.equal(reloaded.claimDungeonBossReward().ok, false);
});

// 5. Stage 18.2A legacy save compatibility & 5-group dungeon encounter lifecycle
runTest('Stage 18.2A legacy saves sanitize new fields cleanly and 5 dungeon enemy groups honor lifecycle rules', () => {
  const mem = createMemoryStorage();
  mem.setItem(
    RPG_STORAGE_KEY,
    JSON.stringify({
      gold: 135,
      openedChests: ['forest-hidden-chest'],
      keyItems: ['brass_wrench'],
      materials: { dream_dust: 2, mirror_shard: 0, star_thread: 1 },
      sluiceDungeon: {
        forestSluiceOpened: true,
        dungeonBridgeValveOpened: true,
        dungeonBossDefeated: false,
        dungeonRewardClaimed: false,
      },
    }),
  );

  const loaded = new RpgProfileManager(mem);
  assert.deepEqual(loaded.getState().sluiceDungeon, {
    forestSluiceOpened: true,
    dungeonBridgeValveOpened: true,
    dungeonEastShortcutOpened: false,
    dungeonSideChestOpened: false,
    dungeonBossDefeated: false,
    dungeonRewardClaimed: false,
  });
  assert.equal(loaded.isChestOpened('forest-hidden-chest'), true);

  // Verify 5 dungeon enemies (mist_moth x1, moss_beetle x1, sluice_crab x2, bronze_automaton x1)
  assert.equal(DUNGEON_ENEMIES.length, 5);
  const ids = new Set(DUNGEON_ENEMIES.map((e) => e.id));
  assert.deepEqual(
    [...ids].sort(),
    [
      'dungeon_boss_automaton',
      'dungeon_crab_elite',
      'dungeon_east_beetle',
      'dungeon_east_crab_elite',
      'dungeon_west_moth',
    ],
  );

  for (const spec of DUNGEON_ENEMIES) {
    for (const wp of spec.waypoints) {
      assert.ok(wp.x > DUNGEON_WALK_BOUNDS.minX && wp.x < DUNGEON_WALK_BOUNDS.maxX);
      assert.ok(wp.z > DUNGEON_WALK_BOUNDS.minZ && wp.z < DUNGEON_WALK_BOUNDS.maxZ);
      assert.equal(getDungeonElevation(wp.x, wp.z), spec.elevation);
    }
  }

  const tracker = createDungeonEncounterTracker(false);
  const positions = DUNGEON_ENEMIES.map((s) => ({
    spawnId: s.id,
    x: s.waypoints[0].x,
    z: s.waypoints[0].z,
    aggroRadius: s.aggroRadius,
  }));

  // South Collector Hall arrival spawn (0, 12.2) is completely safe from ambush
  const arrival = OVERWORLD_REGIONS.sluice_dungeon.defaultSpawn;
  assert.equal(findTriggeredRoamingEnemy(tracker, positions, arrival.x, arrival.z), null);

  // Non-boss patrol enemies honor 2.5s retreat cooldown & defeat hide; boss persists defeated on re-entry
  markRoamingEnemyRetreated(tracker, 'dungeon_west_moth');
  assert.equal(canTriggerRoamingEnemy(tracker, 'dungeon_west_moth'), false);
  tickForestCooldowns(tracker, RETREAT_IMMUNITY_SEC + 0.1);
  assert.equal(canTriggerRoamingEnemy(tracker, 'dungeon_west_moth'), true);
  markRoamingEnemyDefeated(tracker, 'dungeon_east_crab_elite');
  assert.equal(canTriggerRoamingEnemy(tracker, 'dungeon_east_crab_elite'), false);

  const postBossTracker = createDungeonEncounterTracker(true);
  assert.equal(canTriggerRoamingEnemy(postBossTracker, 'dungeon_boss_automaton'), false);
  assert.equal(canTriggerRoamingEnemy(postBossTracker, 'dungeon_east_crab_elite'), true);
});

// 6. Strict architecture isolation & rendering redline audit
runTest('SluiceDungeonState and src/biomes/dungeon honor strict isolation and rendering redlines', () => {
  const logicSrc = fs.readFileSync('src/logic/SluiceDungeonState.ts', 'utf8');
  assert.equal(/\bfrom\s+['"]three['"]/.test(logicSrc), false);
  assert.equal(logicSrc.includes('RoguelikeRun'), false);
  assert.equal(logicSrc.includes('TacticalEngine'), false);

  for (const file of [
    'src/biomes/dungeon/DungeonTextures.ts',
    'src/biomes/dungeon/DungeonBackdrop.ts',
    'src/biomes/dungeon/DungeonBiome.ts',
  ]) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(src.includes('createLinearGradient'), false, `${file} must have zero linear gradients`);
    assert.equal(src.includes('createRadialGradient'), false, `${file} must have zero radial gradients`);
    assert.equal(src.includes('AdditiveBlending'), false, `${file} must have zero AdditiveBlending`);
    assert.equal(src.includes('WebGLRenderTarget'), false, `${file} must have zero WebGLRenderTarget`);
    assert.equal(src.includes('PointLight'), false, `${file} must have zero real-time PointLights`);
  }

  const rogue = new RoguelikeRun();
  assert.equal('sluiceDungeon' in rogue.getSnapshot(), false);
});

console.log('phase18_2b-labyrinth-dungeon.test.ts: ALL PASS');
