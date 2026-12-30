import assert from 'node:assert/strict';
import {
  BIOME_TO_OVERWORLD_ID,
  OVERWORLD_BIOME_WHITELIST,
  OVERWORLD_REGIONS,
  OVERWORLD_TO_BIOME_ID,
  OVERWORLD_WHITELIST,
  getOverworldRegionByBiomeId,
  isOverworldBiomeId,
  isOverworldRegion,
  resolveOverworldPortal,
} from '../src/logic/OverworldMap.ts';
import {
  CHEST_MEADOW_CONSUMABLE,
  CHEST_MEADOW_GOLD,
  CHEST_MEADOW_ID,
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

// 1. Overworld whitelist strictly excludes station & library
assert.deepEqual([...OVERWORLD_WHITELIST], ['sunny_town', 'windmill_meadow', 'north_city', 'wild_forest', 'sluice_dungeon']);
assert.deepEqual([...OVERWORLD_BIOME_WHITELIST], ['town', 'meadow', 'north_city', 'wild_forest', 'sluice_dungeon']);
assert.equal(isOverworldRegion('sunny_town'), true);
assert.equal(isOverworldRegion('windmill_meadow'), true);
assert.equal(isOverworldRegion('north_city'), true);
assert.equal(isOverworldRegion('wild_forest'), true);
assert.equal(isOverworldRegion('sluice_dungeon'), true);
assert.equal(isOverworldRegion('station'), false);
assert.equal(isOverworldRegion('library'), false);
assert.equal(isOverworldBiomeId('town'), true);
assert.equal(isOverworldBiomeId('meadow'), true);
assert.equal(isOverworldBiomeId('north_city'), true);
assert.equal(isOverworldBiomeId('wild_forest'), true);
assert.equal(isOverworldBiomeId('sluice_dungeon'), true);
assert.equal(isOverworldBiomeId('station'), false);
assert.equal(isOverworldBiomeId('library'), false);
assert.equal(getOverworldRegionByBiomeId('station'), null);
assert.equal(getOverworldRegionByBiomeId('library'), null);
assert.equal(OVERWORLD_TO_BIOME_ID[BIOME_TO_OVERWORLD_ID.town], 'town');
assert.equal(OVERWORLD_TO_BIOME_ID[BIOME_TO_OVERWORLD_ID.meadow], 'meadow');
assert.equal(OVERWORLD_TO_BIOME_ID[BIOME_TO_OVERWORLD_ID.north_city], 'north_city');
assert.equal(OVERWORLD_TO_BIOME_ID[BIOME_TO_OVERWORLD_ID.wild_forest], 'wild_forest');
assert.equal(OVERWORLD_TO_BIOME_ID[BIOME_TO_OVERWORLD_ID.sluice_dungeon], 'sluice_dungeon');

// 2. Bidirectional portal topology & paired bridgehead spawn facings
const toMeadow = resolveOverworldPortal('sunny_town', 'town_east_to_meadow');
assert.ok(toMeadow);
assert.equal(toMeadow.toRegion, 'windmill_meadow');
assert.equal(toMeadow.exitDirection.x, 1);
assert.equal(toMeadow.targetSpawn.facing, 'E');
assert.ok(toMeadow.targetSpawn.x < 0, 'meadow spawn should be at west bridgehead');

const toTown = resolveOverworldPortal('windmill_meadow', 'meadow_west_to_town');
assert.ok(toTown);
assert.equal(toTown.toRegion, 'sunny_town');
assert.equal(toTown.exitDirection.x, -1);
assert.equal(toTown.targetSpawn.facing, 'W');
assert.ok(toTown.targetSpawn.x > 0, 'town arrival spawn should be at east bridgehead');
assert.equal(resolveOverworldPortal('sunny_town', 'nonexistent'), null);
assert.equal(OVERWORLD_REGIONS.sunny_town.portals.length, 2);
assert.equal(OVERWORLD_REGIONS.windmill_meadow.portals.length, 2);

// 3. Default profile & backward compatibility for legacy Phase 10-12 saves
const mem = createMemoryStorage();
const fresh = new RpgProfileManager(mem);
assert.equal(fresh.getState().currentRegion, 'sunny_town');
assert.deepEqual(fresh.getState().npcDialogueProgress, {});

mem.setItem(
  RPG_STORAGE_KEY,
  JSON.stringify({
    gold: 110,
    consumables: { HOT_COCOA: 2, HERB_BANDAGE: 1, SMOKE_BOMB: 0, POCKET_SPRING: 0 },
    ownedEquipment: ['BOOT_LIGHT'],
    loadouts: {
      'ally-observer': { footwear: 'BOOT_LIGHT', keepsake: null },
      'ally-pusher': { footwear: null, keepsake: null },
    },
    openedChests: ['plateau-chest'],
    questState: 'ACCEPTED',
  }),
);
const legacyLoaded = new RpgProfileManager(mem);
assert.equal(legacyLoaded.getState().gold, 110);
assert.equal(legacyLoaded.getState().currentRegion, 'sunny_town');
assert.deepEqual(legacyLoaded.getState().npcDialogueProgress, {});
assert.equal(legacyLoaded.getState().questState, 'ACCEPTED');

// Invalid saved region (e.g. station/library) falls back safely to sunny_town
mem.setItem(
  RPG_STORAGE_KEY,
  JSON.stringify({
    gold: 80,
    currentRegion: 'station',
    npcDialogueProgress: { 'npc-chen': 2, bad: -3 },
  }),
);
const sanitized = new RpgProfileManager(mem);
assert.equal(sanitized.getState().currentRegion, 'sunny_town');
assert.deepEqual(sanitized.getState().npcDialogueProgress, { 'npc-chen': 2 });

// 4. Region switching & NPC dialogue progress persistence
const mem2 = createMemoryStorage();
const mgr = new RpgProfileManager(mem2);
assert.equal(mgr.setCurrentRegion('windmill_meadow').ok, true);
assert.equal(mgr.setCurrentRegion('station' as unknown as 'sunny_town').ok, false);
assert.equal(mgr.recordNpcTalk('npc-chen'), 1);
assert.equal(mgr.recordNpcTalk('npc-chen'), 2);
assert.equal(mgr.getNpcTalkCount('npc-chen'), 2);

const reloaded = new RpgProfileManager(mem2);
assert.equal(reloaded.getState().currentRegion, 'windmill_meadow');
assert.equal(reloaded.getNpcTalkCount('npc-chen'), 2);

// 5. Meadow chest reward (35 G + 1 POCKET_SPRING, zero stat bloat, non-repeatable)
const chestRes = reloaded.openChest(CHEST_MEADOW_ID);
assert.equal(chestRes.ok, true);
assert.equal(chestRes.goldDelta, CHEST_MEADOW_GOLD);
assert.equal(chestRes.consumableGained, CHEST_MEADOW_CONSUMABLE);
assert.equal(reloaded.getState().gold, INITIAL_RPG_GOLD + CHEST_MEADOW_GOLD);
assert.equal(reloaded.getState().consumables[CHEST_MEADOW_CONSUMABLE], 1);
assert.equal(reloaded.openChest(CHEST_MEADOW_ID).ok, false);

const chestReloaded = new RpgProfileManager(mem2);
assert.equal(chestReloaded.isChestOpened(CHEST_MEADOW_ID), true);
assert.equal(chestReloaded.getState().consumables[CHEST_MEADOW_CONSUMABLE], 1);

// Max-stack fallback when POCKET_SPRING is already capped at CONSUMABLE_MAX_STACK
const memFull = createMemoryStorage();
memFull.setItem(
  RPG_STORAGE_KEY,
  JSON.stringify({
    gold: 60,
    consumables: {
      HOT_COCOA: 0,
      HERB_BANDAGE: 0,
      SMOKE_BOMB: 0,
      POCKET_SPRING: CONSUMABLE_MAX_STACK,
    },
  }),
);
const fullMgr = new RpgProfileManager(memFull);
const fullRes = fullMgr.openChest(CHEST_MEADOW_ID);
assert.equal(fullRes.ok, true);
assert.equal(fullRes.consumableGained, 'HOT_COCOA');
assert.equal(fullMgr.getState().consumables.POCKET_SPRING, CONSUMABLE_MAX_STACK);
assert.equal(fullMgr.getState().consumables.HOT_COCOA, 1);

// Full-both fallback grants +15 G extra instead of overflowing stack
const memBothFull = createMemoryStorage();
memBothFull.setItem(
  RPG_STORAGE_KEY,
  JSON.stringify({
    gold: 60,
    consumables: {
      HOT_COCOA: CONSUMABLE_MAX_STACK,
      HERB_BANDAGE: 0,
      SMOKE_BOMB: 0,
      POCKET_SPRING: CONSUMABLE_MAX_STACK,
    },
  }),
);
const bothFullMgr = new RpgProfileManager(memBothFull);
const bothRes = bothFullMgr.openChest(CHEST_MEADOW_ID);
assert.equal(bothRes.ok, true);
assert.equal(bothRes.consumableGained, undefined);
assert.equal(bothRes.goldDelta, CHEST_MEADOW_GOLD + 15);
assert.equal(bothFullMgr.getState().gold, 60 + CHEST_MEADOW_GOLD + 15);

// 6. Total isolation from standalone Roguelike mode (station/library still load in Roguelike)
const snapshotBefore = JSON.stringify(reloaded.getState());
const rogue = new RoguelikeRun();
rogue.openPrep();
rogue.startRun();
const node1 = rogue.getCurrentNode();
assert.ok(node1);
assert.equal(node1.biomeId, 'station');
assert.equal(JSON.stringify(reloaded.getState()), snapshotBefore);

console.log('phase13-overworld-transitions.test.ts PASSED');
