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
  CHEST_MEADOW_ID,
  CHEST_NORTH_CITY_ALLEY_CONSUMABLE,
  CHEST_NORTH_CITY_ALLEY_GOLD,
  CHEST_NORTH_CITY_ALLEY_ID,
  CHEST_NORTH_CITY_STREET_CONSUMABLE,
  CHEST_NORTH_CITY_STREET_GOLD,
  CHEST_NORTH_CITY_STREET_ID,
  CHEST_PLATEAU_ID,
  CONSUMABLE_MAX_STACK,
  INITIAL_RPG_GOLD,
  RPG_STORAGE_KEY,
  RpgProfileManager,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';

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

// 1. 5-map overworld whitelist, display name & strict station/library exclusion
assert.deepEqual([...OVERWORLD_WHITELIST], ['sunny_town', 'windmill_meadow', 'north_city', 'wild_forest', 'sluice_dungeon']);
assert.deepEqual([...OVERWORLD_BIOME_WHITELIST], ['town', 'meadow', 'north_city', 'wild_forest', 'sluice_dungeon']);
assert.equal(isOverworldRegion('north_city'), true);
assert.equal(isOverworldBiomeId('north_city'), true);
assert.equal(isOverworldRegion('station'), false);
assert.equal(isOverworldRegion('library'), false);
assert.equal(isOverworldBiomeId('station'), false);
assert.equal(isOverworldBiomeId('library'), false);
assert.equal(getOverworldRegion('north_city').name, '北旧城');
assert.equal(getOverworldRegionByBiomeId('north_city')?.name, '北旧城');
assert.equal(OVERWORLD_TO_BIOME_ID[BIOME_TO_OVERWORLD_ID.north_city], 'north_city');

// 2. Bidirectional town <-> north_city portals, facings & anti-bounce distances
const toNorthCity = resolveOverworldPortal('sunny_town', 'town_north_to_north_city');
assert.ok(toNorthCity);
assert.equal(toNorthCity.toRegion, 'north_city');
assert.equal(toNorthCity.exitDirection.x, 0);
assert.equal(toNorthCity.exitDirection.z, -1);
assert.equal(toNorthCity.targetSpawn.facing, 'N');
// North City south portal sits at (0.0, 9.25) with interactRadius 1.75
const ncPortalDist = Math.hypot(toNorthCity.targetSpawn.x - 0.0, toNorthCity.targetSpawn.z - 9.25);
assert.ok(ncPortalDist > 1.75, `north_city spawn must clear south portal radius, got ${ncPortalDist}`);

const backToTown = resolveOverworldPortal('north_city', 'north_city_south_to_town');
assert.ok(backToTown);
assert.equal(backToTown.toRegion, 'sunny_town');
assert.equal(backToTown.exitDirection.x, 0);
assert.equal(backToTown.exitDirection.z, 1);
assert.equal(backToTown.targetSpawn.facing, 'S');
// Town north portal sits at (2.6, -9.45) with interactRadius 1.65
const townNorthDist = Math.hypot(backToTown.targetSpawn.x - 2.6, backToTown.targetSpawn.z - -9.45);
assert.ok(townNorthDist > 1.65, `town north arrival spawn must clear portal radius, got ${townNorthDist}`);

assert.equal(OVERWORLD_REGIONS.sunny_town.portals.length, 2);
assert.equal(OVERWORLD_REGIONS.north_city.portals.length, 1);

// 3. Both North City exploration chests: unique IDs, exact rewards, non-repeatable & persisted
const mem = createMemoryStorage();
const mgr = new RpgProfileManager(mem);
const streetRes = mgr.openChest(CHEST_NORTH_CITY_STREET_ID);
assert.equal(streetRes.ok, true);
assert.equal(streetRes.goldDelta, CHEST_NORTH_CITY_STREET_GOLD);
assert.equal(streetRes.consumableGained, CHEST_NORTH_CITY_STREET_CONSUMABLE);
assert.equal(mgr.getState().gold, INITIAL_RPG_GOLD + CHEST_NORTH_CITY_STREET_GOLD);
assert.equal(mgr.getState().consumables.HOT_COCOA, 1);
assert.equal(mgr.openChest(CHEST_NORTH_CITY_STREET_ID).ok, false);

const alleyRes = mgr.openChest(CHEST_NORTH_CITY_ALLEY_ID);
assert.equal(alleyRes.ok, true);
assert.equal(alleyRes.goldDelta, CHEST_NORTH_CITY_ALLEY_GOLD);
assert.equal(alleyRes.consumableGained, CHEST_NORTH_CITY_ALLEY_CONSUMABLE);
assert.equal(
  mgr.getState().gold,
  INITIAL_RPG_GOLD + CHEST_NORTH_CITY_STREET_GOLD + CHEST_NORTH_CITY_ALLEY_GOLD,
);
assert.equal(mgr.getState().consumables.SMOKE_BOMB, 1);
assert.equal(mgr.openChest(CHEST_NORTH_CITY_ALLEY_ID).ok, false);

// Town & Meadow chests remain untouched and independent
assert.equal(mgr.isChestOpened(CHEST_PLATEAU_ID), false);
assert.equal(mgr.isChestOpened(CHEST_MEADOW_ID), false);
assert.equal(mgr.isChestOpened(CHEST_NORTH_CITY_STREET_ID), true);
assert.equal(mgr.isChestOpened(CHEST_NORTH_CITY_ALLEY_ID), true);

const reloaded = new RpgProfileManager(mem);
assert.equal(reloaded.isChestOpened(CHEST_NORTH_CITY_STREET_ID), true);
assert.equal(reloaded.isChestOpened(CHEST_NORTH_CITY_ALLEY_ID), true);
assert.equal(reloaded.getState().consumables.HOT_COCOA, 1);
assert.equal(reloaded.getState().consumables.SMOKE_BOMB, 1);

// 4. Stack-cap fallback logic for both North City chests
const memStreetCap = createMemoryStorage();
memStreetCap.setItem(
  RPG_STORAGE_KEY,
  JSON.stringify({
    gold: 60,
    consumables: { HOT_COCOA: CONSUMABLE_MAX_STACK, HERB_BANDAGE: 0, SMOKE_BOMB: 0, POCKET_SPRING: 0 },
  }),
);
const sCapMgr = new RpgProfileManager(memStreetCap);
const sCapRes = sCapMgr.openChest(CHEST_NORTH_CITY_STREET_ID);
assert.equal(sCapRes.ok, true);
assert.equal(sCapRes.consumableGained, 'HERB_BANDAGE');
assert.equal(sCapMgr.getState().consumables.HOT_COCOA, CONSUMABLE_MAX_STACK);
assert.equal(sCapMgr.getState().consumables.HERB_BANDAGE, 1);

const memStreetBoth = createMemoryStorage();
memStreetBoth.setItem(
  RPG_STORAGE_KEY,
  JSON.stringify({
    gold: 60,
    consumables: {
      HOT_COCOA: CONSUMABLE_MAX_STACK,
      HERB_BANDAGE: CONSUMABLE_MAX_STACK,
      SMOKE_BOMB: 0,
      POCKET_SPRING: 0,
    },
  }),
);
const sBothRes = new RpgProfileManager(memStreetBoth).openChest(CHEST_NORTH_CITY_STREET_ID);
assert.equal(sBothRes.ok, true);
assert.equal(sBothRes.consumableGained, undefined);
assert.equal(sBothRes.goldDelta, CHEST_NORTH_CITY_STREET_GOLD + 15);

const memAlleyCap = createMemoryStorage();
memAlleyCap.setItem(
  RPG_STORAGE_KEY,
  JSON.stringify({
    gold: 60,
    consumables: { HOT_COCOA: 0, HERB_BANDAGE: 0, SMOKE_BOMB: CONSUMABLE_MAX_STACK, POCKET_SPRING: 0 },
  }),
);
const aCapMgr = new RpgProfileManager(memAlleyCap);
const aCapRes = aCapMgr.openChest(CHEST_NORTH_CITY_ALLEY_ID);
assert.equal(aCapRes.ok, true);
assert.equal(aCapRes.consumableGained, 'HERB_BANDAGE');
assert.equal(aCapMgr.getState().consumables.SMOKE_BOMB, CONSUMABLE_MAX_STACK);
assert.equal(aCapMgr.getState().consumables.HERB_BANDAGE, 1);

const memAlleyBoth = createMemoryStorage();
memAlleyBoth.setItem(
  RPG_STORAGE_KEY,
  JSON.stringify({
    gold: 60,
    consumables: {
      HOT_COCOA: 0,
      HERB_BANDAGE: CONSUMABLE_MAX_STACK,
      SMOKE_BOMB: CONSUMABLE_MAX_STACK,
      POCKET_SPRING: 0,
    },
  }),
);
const aBothRes = new RpgProfileManager(memAlleyBoth).openChest(CHEST_NORTH_CITY_ALLEY_ID);
assert.equal(aBothRes.ok, true);
assert.equal(aBothRes.consumableGained, undefined);
assert.equal(aBothRes.goldDelta, CHEST_NORTH_CITY_ALLEY_GOLD + 15);

// 5. Continuous 3-map traversal & NPC dialogue persistence (zero state pollution)
const route: Array<'sunny_town' | 'windmill_meadow' | 'north_city'> = [
  'sunny_town',
  'windmill_meadow',
  'sunny_town',
  'north_city',
  'sunny_town',
  'north_city',
];
for (const region of route) {
  assert.equal(reloaded.setCurrentRegion(region).ok, true);
  assert.equal(reloaded.getState().currentRegion, region);
}
assert.equal(reloaded.recordNpcTalk('npc-zhou'), 1);
assert.equal(reloaded.recordNpcTalk('npc-qian'), 1);
assert.equal(reloaded.recordNpcTalk('npc-lin-aunt'), 1);
assert.equal(reloaded.recordNpcTalk('npc-framer'), 1);
const afterRoute = new RpgProfileManager(mem);
assert.equal(afterRoute.getState().currentRegion, 'north_city');
assert.equal(afterRoute.getNpcTalkCount('npc-zhou'), 1);
assert.equal(afterRoute.getNpcTalkCount('npc-qian'), 1);
assert.equal(afterRoute.getNpcTalkCount('npc-lin-aunt'), 1);
assert.equal(afterRoute.getNpcTalkCount('npc-framer'), 1);
assert.equal(afterRoute.getState().gold, INITIAL_RPG_GOLD + CHEST_NORTH_CITY_STREET_GOLD + CHEST_NORTH_CITY_ALLEY_GOLD);

// 6. Strict isolation between North City frame-shop Deep Simulation entry and overworld profile
const snapshotBefore = JSON.stringify(afterRoute.getState());
const rogue = new RoguelikeRun();
rogue.openPrep();
rogue.startRun();
const node1 = rogue.getCurrentNode();
assert.ok(node1);
assert.equal(node1.biomeId, 'station');
assert.equal(JSON.stringify(afterRoute.getState()), snapshotBefore);

console.log('phase15-north-city.test.ts PASSED');
