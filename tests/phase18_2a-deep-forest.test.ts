import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canTriggerPortalTransition } from '../src/logic/JoystickMath.ts';
import {
  OVERWORLD_REGIONS,
  resolveOverworldPortal,
} from '../src/logic/OverworldMap.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';
import {
  CHEST_FOREST_HIDDEN_ID,
  DUNGEON_SOUTH_PORTAL_POS,
  DUNGEON_SOUTH_PORTAL_RADIUS,
  FOREST_HIDDEN_CHEST_MATERIALS,
  FOREST_HIDDEN_CHEST_POS,
  FOREST_SLUICE_PORTAL_POS,
  FOREST_SLUICE_PORTAL_RADIUS,
  RPG_STORAGE_KEY,
  RpgProfileManager,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import {
  FOREST_HIGH_TERRACE_ELEVATION,
  FOREST_LOG_BRIDGE_SPAN,
  FOREST_ROAMING_ENEMIES,
  FOREST_SLUICE_GATE_POS,
  FOREST_WALK_BOUNDS,
  FOREST_WEST_PORTAL_POS,
  FOREST_WEST_PORTAL_RADIUS,
  FOREST_WORLD_DEPTH,
  FOREST_WORLD_WIDTH,
  MEADOW_EAST_PORTAL_POS,
  MEADOW_EAST_PORTAL_RADIUS,
  RETREAT_IMMUNITY_SEC,
  canTriggerRoamingEnemy,
  createForestEncounterTracker,
  findTriggeredRoamingEnemy,
  getForestElevation,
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

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. 44x34 deep woodland bounds, bridge clear width (>= 2.6), and continuous terrain elevation queries
runTest('44x34 woodland bounds, >=2.6m bridge/stair widths, and multi-zone elevation queries', () => {
  assert.equal(FOREST_WORLD_WIDTH, 44);
  assert.equal(FOREST_WORLD_DEPTH, 34);
  assert.ok(FOREST_WALK_BOUNDS.minX <= -21.0 && FOREST_WALK_BOUNDS.maxX >= 21.0);
  assert.ok(FOREST_WALK_BOUNDS.minZ <= -16.0 && FOREST_WALK_BOUNDS.maxZ >= 16.0);
  assert.ok(
    FOREST_LOG_BRIDGE_SPAN.clearWidth >= 2.6,
    `fallen-log bridge clearWidth must be >= 2.6, got ${FOREST_LOG_BRIDGE_SPAN.clearWidth}`,
  );
  assert.ok(
    FOREST_LOG_BRIDGE_SPAN.maxZ - FOREST_LOG_BRIDGE_SPAN.minZ >= 2.6,
    'bridge Z span must be >= 2.6m',
  );

  // Lower trails, central ancient-tree glade & SE treasure glade sit at y = 0.0
  assert.equal(getForestElevation(-17.6, 0.8), 0.0);
  assert.equal(getForestElevation(-2.0, 4.2), 0.0);
  assert.equal(getForestElevation(FOREST_HIDDEN_CHEST_POS.x, FOREST_HIDDEN_CHEST_POS.z), 0.0);

  // SE fallen-log creek bridge has a gentle walkable arch crown (0.04..0.10)
  const bridgeMidY = getForestElevation(10.9, 7.6);
  assert.ok(bridgeMidY > 0.08 && bridgeMidY <= 0.11, `expected bridge crown ~0.10, got ${bridgeMidY}`);

  // Twin mossy bluestone stairs (west x = -0.8, east x = 7.8) interpolate smoothly 0.0 -> 1.1
  assert.equal(getForestElevation(-0.8, -2.2), 0.0);
  const westMid = getForestElevation(-0.8, -3.3);
  assert.ok(Math.abs(westMid - 0.55) < 1e-6, `west stair midpoint expected 0.55, got ${westMid}`);
  assert.equal(getForestElevation(-0.8, -4.4), FOREST_HIGH_TERRACE_ELEVATION);

  assert.equal(getForestElevation(7.8, -2.2), 0.0);
  const eastMid = getForestElevation(7.8, -3.3);
  assert.ok(Math.abs(eastMid - 0.55) < 1e-6, `east stair midpoint expected 0.55, got ${eastMid}`);
  assert.equal(getForestElevation(7.8, -4.4), FOREST_HIGH_TERRACE_ELEVATION);

  // Retaining wall between the two stairs stays at lower floor y = 0.0 south of z = -4.4
  assert.equal(getForestElevation(3.5, -3.0), 0.0);

  // North slope high terrace & deep sluice gate sit at y = 1.1
  assert.equal(getForestElevation(4.2, -9.0), FOREST_HIGH_TERRACE_ELEVATION);
  assert.equal(
    getForestElevation(FOREST_SLUICE_GATE_POS.x, FOREST_SLUICE_GATE_POS.z),
    FOREST_HIGH_TERRACE_ELEVATION,
  );
});

// 2. Bidirectional West Gate & NE Sluice portals with anti-bounce OUT_OF_RANGE & NOT_CONFIRMED guards
runTest('west entrance and NE sluice portals enforce anti-bounce clearance and explicit confirmation', () => {
  const toForest = resolveOverworldPortal('windmill_meadow', 'meadow_east_to_wild_forest');
  assert.ok(toForest);
  assert.deepEqual(toForest.targetSpawn, OVERWORLD_REGIONS.wild_forest.defaultSpawn);

  const westArrivalCheck = canTriggerPortalTransition({
    playerX: toForest.targetSpawn.x,
    playerZ: toForest.targetSpawn.z,
    portalX: FOREST_WEST_PORTAL_POS.x,
    portalZ: FOREST_WEST_PORTAL_POS.z,
    interactRadius: FOREST_WEST_PORTAL_RADIUS,
    explicitConfirm: true,
  });
  assert.equal(westArrivalCheck.allowed, false);
  assert.equal(westArrivalCheck.reason, 'OUT_OF_RANGE');

  const backToMeadow = resolveOverworldPortal('wild_forest', 'wild_forest_west_to_meadow');
  assert.ok(backToMeadow);
  const meadowArrivalCheck = canTriggerPortalTransition({
    playerX: backToMeadow.targetSpawn.x,
    playerZ: backToMeadow.targetSpawn.z,
    portalX: MEADOW_EAST_PORTAL_POS.x,
    portalZ: MEADOW_EAST_PORTAL_POS.z,
    interactRadius: MEADOW_EAST_PORTAL_RADIUS,
    explicitConfirm: true,
  });
  assert.equal(meadowArrivalCheck.allowed, false);
  assert.equal(meadowArrivalCheck.reason, 'OUT_OF_RANGE');

  const toDungeon = resolveOverworldPortal('wild_forest', 'wild_forest_ne_to_sluice_dungeon');
  assert.ok(toDungeon);
  const dungeonArrivalCheck = canTriggerPortalTransition({
    playerX: toDungeon.targetSpawn.x,
    playerZ: toDungeon.targetSpawn.z,
    portalX: DUNGEON_SOUTH_PORTAL_POS.x,
    portalZ: DUNGEON_SOUTH_PORTAL_POS.z,
    interactRadius: DUNGEON_SOUTH_PORTAL_RADIUS,
    explicitConfirm: true,
  });
  assert.equal(dungeonArrivalCheck.allowed, false);
  assert.equal(dungeonArrivalCheck.reason, 'OUT_OF_RANGE');

  const backToForest = resolveOverworldPortal('sluice_dungeon', 'sluice_dungeon_south_to_wild_forest');
  assert.ok(backToForest);
  assert.equal(
    getForestElevation(backToForest.targetSpawn.x, backToForest.targetSpawn.z),
    FOREST_HIGH_TERRACE_ELEVATION,
  );
  const sluiceReturnCheck = canTriggerPortalTransition({
    playerX: backToForest.targetSpawn.x,
    playerZ: backToForest.targetSpawn.z,
    portalX: FOREST_SLUICE_PORTAL_POS.x,
    portalZ: FOREST_SLUICE_PORTAL_POS.z,
    interactRadius: FOREST_SLUICE_PORTAL_RADIUS,
    explicitConfirm: true,
  });
  assert.equal(sluiceReturnCheck.allowed, false);
  assert.equal(sluiceReturnCheck.reason, 'OUT_OF_RANGE');

  // Stepping onto west portal without explicitConfirm must still be blocked by NOT_CONFIRMED
  const unconfirmedStep = canTriggerPortalTransition({
    playerX: FOREST_WEST_PORTAL_POS.x + 0.2,
    playerZ: FOREST_WEST_PORTAL_POS.z,
    portalX: FOREST_WEST_PORTAL_POS.x,
    portalZ: FOREST_WEST_PORTAL_POS.z,
    interactRadius: FOREST_WEST_PORTAL_RADIUS,
    explicitConfirm: false,
  });
  assert.equal(unconfirmedStep.allowed, false);
  assert.equal(unconfirmedStep.reason, 'NOT_CONFIRMED');
});

// 3. Expanded 5 roaming enemy groups: composition, zone distribution, safe spawns, cooldown & defeat hiding
runTest('5 roaming enemy groups cover all 4 forest zones with safe spawn clearance and cooldown/defeat lifecycle', () => {
  assert.equal(FOREST_ROAMING_ENEMIES.length, 5);

  const ids = new Set(FOREST_ROAMING_ENEMIES.map((e) => e.id));
  assert.equal(ids.size, 5);

  const counts = { thorn_boar: 0, moss_beetle: 0, mist_moth: 0 };
  for (const spec of FOREST_ROAMING_ENEMIES) {
    counts[spec.enemyTemplateId as keyof typeof counts] += 1;
    for (const wp of spec.waypoints) {
      assert.ok(wp.x > FOREST_WALK_BOUNDS.minX && wp.x < FOREST_WALK_BOUNDS.maxX);
      assert.ok(wp.z > FOREST_WALK_BOUNDS.minZ && wp.z < FOREST_WALK_BOUNDS.maxZ);
      assert.equal(
        getForestElevation(wp.x, wp.z),
        spec.elevation,
        `${spec.id} waypoint (${wp.x}, ${wp.z}) must match elevation ${spec.elevation}`,
      );
    }
  }
  assert.deepEqual(counts, { thorn_boar: 2, moss_beetle: 2, mist_moth: 1 });

  let tracker = createForestEncounterTracker();
  const positions = FOREST_ROAMING_ENEMIES.map((s) => ({
    spawnId: s.id,
    x: s.waypoints[0].x,
    z: s.waypoints[0].z,
    aggroRadius: s.aggroRadius,
  }));

  // Neither West Entrance spawn nor NE Sluice return spawn triggers an ambush
  const westSpawn = OVERWORLD_REGIONS.wild_forest.defaultSpawn;
  const sluiceReturn = resolveOverworldPortal(
    'sluice_dungeon',
    'sluice_dungeon_south_to_wild_forest',
  )!.targetSpawn;
  assert.equal(findTriggeredRoamingEnemy(tracker, positions, westSpawn.x, westSpawn.z), null);
  assert.equal(findTriggeredRoamingEnemy(tracker, positions, sluiceReturn.x, sluiceReturn.z), null);

  // Triggering, retreating (2.5s immunity), defeating, and re-entering across all 5 groups
  for (const spec of FOREST_ROAMING_ENEMIES) {
    const wp = spec.waypoints[0];
    assert.equal(findTriggeredRoamingEnemy(tracker, positions, wp.x, wp.z), spec.id);

    markRoamingEnemyRetreated(tracker, spec.id);
    assert.equal(canTriggerRoamingEnemy(tracker, spec.id), false);
    tickForestCooldowns(tracker, RETREAT_IMMUNITY_SEC - 0.1);
    assert.equal(canTriggerRoamingEnemy(tracker, spec.id), false);
    tickForestCooldowns(tracker, 0.2);
    assert.equal(canTriggerRoamingEnemy(tracker, spec.id), true);

    markRoamingEnemyDefeated(tracker, spec.id);
    assert.equal(canTriggerRoamingEnemy(tracker, spec.id), false);
  }

  tracker = resetForestEncounterTracker();
  for (const spec of FOREST_ROAMING_ENEMIES) {
    assert.equal(canTriggerRoamingEnemy(tracker, spec.id), true);
  }
});

// 4. Hidden forest wooden chest idempotency, persistence & legacy save compatibility
runTest('forest hidden wooden chest grants materials idempotently and preserves legacy saves seamlessly', () => {
  const mem = createMemoryStorage();
  // Seed a Stage 18.1 legacy save before CHEST_FOREST_HIDDEN_ID existed
  mem.setItem(
    RPG_STORAGE_KEY,
    JSON.stringify({
      gold: 110,
      openedChests: ['plateau-chest'],
      keyItems: ['brass_wrench'],
      materials: { dream_dust: 1, mirror_shard: 2, star_thread: 0 },
      sluiceDungeon: {
        forestSluiceOpened: true,
        dungeonBridgeValveOpened: false,
        dungeonBossDefeated: false,
        dungeonRewardClaimed: false,
      },
    }),
  );

  const mgr = new RpgProfileManager(mem);
  assert.equal(mgr.isChestOpened(CHEST_FOREST_HIDDEN_ID), false);
  assert.equal(mgr.getState().sluiceDungeon.forestSluiceOpened, true);

  // First open awards dream_dust x2 + star_thread x1
  const first = mgr.openChest(CHEST_FOREST_HIDDEN_ID);
  assert.equal(first.ok, true);
  assert.deepEqual(first.materialsGained, FOREST_HIDDEN_CHEST_MATERIALS);
  assert.equal(mgr.isChestOpened(CHEST_FOREST_HIDDEN_ID), true);
  assert.deepEqual(mgr.getState().materials, {
    dream_dust: 3,
    mirror_shard: 2,
    star_thread: 1,
  });

  // Duplicate open is rejected without granting materials again
  const second = mgr.openChest(CHEST_FOREST_HIDDEN_ID);
  assert.equal(second.ok, false);
  assert.deepEqual(mgr.getState().materials, {
    dream_dust: 3,
    mirror_shard: 2,
    star_thread: 1,
  });

  // Reload persistence check
  const reloaded = new RpgProfileManager(mem);
  assert.equal(reloaded.isChestOpened(CHEST_FOREST_HIDDEN_ID), true);
  assert.equal(reloaded.openChest(CHEST_FOREST_HIDDEN_ID).ok, false);
  assert.deepEqual(reloaded.getState().materials, {
    dream_dust: 3,
    mirror_shard: 2,
    star_thread: 1,
  });
});

// 5. Architecture & rendering redline source audit
runTest('WildForestState and src/biomes/forest honor strict isolation and rendering redlines', () => {
  const logicSrc = fs.readFileSync('src/logic/WildForestState.ts', 'utf8');
  assert.equal(/\bfrom\s+['"]three['"]/.test(logicSrc), false);
  assert.equal(logicSrc.includes('RoguelikeRun'), false);
  assert.equal(logicSrc.includes('TacticalEngine'), false);

  for (const file of [
    'src/biomes/forest/ForestTextures.ts',
    'src/biomes/forest/ForestBackdrop.ts',
    'src/biomes/forest/ForestBiome.ts',
  ]) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(src.includes('createLinearGradient'), false, `${file} must have zero linear gradients`);
    assert.equal(src.includes('createRadialGradient'), false, `${file} must have zero radial gradients`);
    assert.equal(src.includes('AdditiveBlending'), false, `${file} must have zero AdditiveBlending`);
    assert.equal(src.includes('WebGLRenderTarget'), false, `${file} must have zero WebGLRenderTarget`);
    assert.equal(src.includes('PointLight'), false, `${file} must not add real-time PointLights`);
  }

  const rogue = new RoguelikeRun();
  assert.equal('materials' in rogue.getSnapshot(), false);
});

console.log('phase18_2a-deep-forest.test.ts: ALL PASS');
