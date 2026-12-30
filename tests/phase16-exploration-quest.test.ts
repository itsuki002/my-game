import assert from 'node:assert/strict';
import {
  CHEST_PLATEAU_ID,
  INITIAL_RPG_GOLD,
  OVERWORLD_BREEZE_BOOTS_MULTIPLIER,
  RPG_STORAGE_KEY,
  RUSTY_BOX_REWARD_EQUIPMENT,
  RUSTY_BOX_REWARD_GOLD,
  RpgProfileManager,
  getExplorationMemo,
  getOverworldSpeedMultiplier,
  getRustyBoxQuestPhase,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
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

// 1. Key item CRUD, duplicate prevention, non-discardable / non-sellable, permanent tool protection
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  assert.deepEqual(mgr.getState().keyItems, []);
  assert.equal(mgr.hasKeyItem('flour_slip'), false);
  assert.equal(mgr.buyEquipment('breeze_boots').ok, false, 'breeze_boots cannot be bought in shop');

  const addSlip = mgr.addKeyItem('flour_slip');
  assert.equal(addSlip.ok, true);
  assert.equal(addSlip.keyItemGained, 'flour_slip');
  assert.equal(mgr.hasKeyItem('flour_slip'), true);

  // Duplicate rejection
  assert.equal(mgr.addKeyItem('flour_slip').ok, false);
  assert.deepEqual(mgr.getState().keyItems, ['flour_slip']);

  // Discard & sell rejected
  assert.equal(mgr.discardKeyItem('flour_slip').ok, false);
  assert.equal(mgr.sellKeyItem('flour_slip').ok, false);
  assert.equal(mgr.hasKeyItem('flour_slip'), true);

  // Handover consumes flour_slip & grants permanent brass_wrench
  const handRes = mgr.handOverFlourSlipToZhou();
  assert.equal(handRes.ok, true);
  assert.equal(handRes.keyItemConsumed, 'flour_slip');
  assert.equal(handRes.keyItemGained, 'brass_wrench');
  assert.equal(mgr.hasKeyItem('flour_slip'), false);
  assert.equal(mgr.hasKeyItem('brass_wrench'), true);

  // Permanent tool cannot be removed, discarded, or sold
  assert.equal(mgr.removeKeyItem('brass_wrench').ok, false);
  assert.equal(mgr.discardKeyItem('brass_wrench').ok, false);
  assert.equal(mgr.sellKeyItem('brass_wrench').ok, false);
  assert.equal(mgr.hasKeyItem('brass_wrench'), true);
}

// 2. Legacy save backward compatibility (missing keyItems and quests)
{
  const mem = createMemoryStorage();
  mem.setItem(
    RPG_STORAGE_KEY,
    JSON.stringify({
      gold: 145,
      consumables: { HOT_COCOA: 2, HERB_BANDAGE: 1, SMOKE_BOMB: 0, POCKET_SPRING: 0 },
      ownedEquipment: ['BOOT_WADING'],
      loadouts: {
        'ally-observer': { footwear: 'BOOT_WADING', keepsake: null },
        'ally-pusher': { footwear: null, keepsake: null },
      },
      openedChests: [CHEST_PLATEAU_ID],
      questState: 'ACCEPTED',
      npcDialogueProgress: { 'npc-lin': 2 },
      currentRegion: 'sunny_town',
    }),
  );

  const mgr = new RpgProfileManager(mem);
  const st = mgr.getState();
  assert.equal(st.gold, 145);
  assert.deepEqual(st.openedChests, [CHEST_PLATEAU_ID]);
  assert.deepEqual(st.ownedEquipment, ['BOOT_WADING']);
  assert.equal(st.questState, 'ACCEPTED');
  assert.deepEqual(st.keyItems, []);
  assert.equal(st.quests.rusty_box_quest.boxOpened, false);
  assert.equal(getRustyBoxQuestPhase(st.quests.rusty_box_quest), 'NOT_STARTED');
  assert.equal(getExplorationMemo(st.quests.rusty_box_quest, st.keyItems), null);
  assert.equal(mgr.getExplorationMemo(), null);
}

// 3. Path A (standard clockwise): inspect box -> Chen -> Lin -> sack -> Zhou -> open box
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  assert.equal(mgr.getExplorationMemo(), null);
  assert.equal(getRustyBoxQuestPhase(mgr.getState().quests.rusty_box_quest), 'NOT_STARTED');

  assert.equal(mgr.inspectRustyBox().ok, true);
  assert.equal(getRustyBoxQuestPhase(mgr.getState().quests.rusty_box_quest), 'IN_PROGRESS');
  assert.match(mgr.getExplorationMemo() ?? '', /陈伯/);

  // Cannot open without wrench
  assert.equal(mgr.openRustyWindmillBox().ok, false);

  mgr.markRustyBoxNpcAsked('chen');
  assert.match(mgr.getExplorationMemo() ?? '', /周叔/);

  mgr.markRustyBoxNpcAsked('shopkeeper');
  assert.match(mgr.getExplorationMemo() ?? '', /旧麻袋/);

  const sackRes = mgr.searchTownSackPile();
  assert.equal(sackRes.ok, true);
  assert.equal(sackRes.keyItemGained, 'flour_slip');
  assert.match(mgr.getExplorationMemo() ?? '', /压皱的面粉提货单/);

  const zhouRes = mgr.handOverFlourSlipToZhou();
  assert.equal(zhouRes.ok, true);
  assert.equal(zhouRes.keyItemConsumed, 'flour_slip');
  assert.equal(zhouRes.keyItemGained, 'brass_wrench');
  assert.match(mgr.getExplorationMemo() ?? '', /六角黄铜扳手/);

  const openRes = mgr.openRustyWindmillBox();
  assert.equal(openRes.ok, true);
  assert.equal(openRes.goldDelta, RUSTY_BOX_REWARD_GOLD);
  assert.equal(openRes.equipmentGained, RUSTY_BOX_REWARD_EQUIPMENT);

  const st = mgr.getState();
  assert.equal(st.gold, INITIAL_RPG_GOLD + RUSTY_BOX_REWARD_GOLD);
  assert.ok(st.ownedEquipment.includes('breeze_boots'));
  assert.ok(st.keyItems.includes('brass_wrench'), 'brass_wrench remains permanently');
  assert.ok(!st.keyItems.includes('flour_slip'), 'flour_slip is consumed');
  assert.equal(getRustyBoxQuestPhase(st.quests.rusty_box_quest), 'COMPLETED');
  assert.equal(mgr.getExplorationMemo(), '已完成：撬开了风车草坡的旧检修箱');
}

// 4. Path B (early sack search before ever visiting Meadow)
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  assert.equal(mgr.searchTownSackPile().ok, true);
  assert.equal(getRustyBoxQuestPhase(mgr.getState().quests.rusty_box_quest), 'IN_PROGRESS');
  assert.match(mgr.getExplorationMemo() ?? '', /压皱的面粉提货单/);

  assert.equal(mgr.handOverFlourSlipToZhou().ok, true);
  assert.equal(mgr.hasKeyItem('brass_wrench'), true);
  assert.equal(mgr.getState().quests.rusty_box_quest.boxInspected, false);

  // Open on very first Meadow encounter
  assert.equal(mgr.openRustyWindmillBox().ok, true);
  assert.equal(getRustyBoxQuestPhase(mgr.getState().quests.rusty_box_quest), 'COMPLETED');
  assert.equal(mgr.getState().gold, INITIAL_RPG_GOLD + RUSTY_BOX_REWARD_GOLD);
  assert.ok(mgr.getState().ownedEquipment.includes('breeze_boots'));
  assert.ok(mgr.hasKeyItem('brass_wrench'));
}

// 5. Path C (talk to Zhou first in North City -> search sack in Town -> return to Zhou -> open box)
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);

  mgr.markRustyBoxNpcAsked('zhou');
  assert.equal(getRustyBoxQuestPhase(mgr.getState().quests.rusty_box_quest), 'IN_PROGRESS');
  assert.match(mgr.getExplorationMemo() ?? '', /面粉提货单/);
  assert.equal(mgr.handOverFlourSlipToZhou().ok, false, 'cannot handover before picking up slip');

  assert.equal(mgr.searchTownSackPile().ok, true);
  assert.equal(mgr.handOverFlourSlipToZhou().ok, true);
  assert.equal(mgr.openRustyWindmillBox().ok, true);
  assert.equal(getRustyBoxQuestPhase(mgr.getState().quests.rusty_box_quest), 'COMPLETED');
  assert.equal(mgr.getState().gold, INITIAL_RPG_GOLD + RUSTY_BOX_REWARD_GOLD);
}

// 6. Anti-farm idempotency (live and after storage reload)
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);
  assert.equal(mgr.searchTownSackPile().ok, true);
  assert.equal(mgr.searchTownSackPile().ok, false);
  assert.equal(mgr.handOverFlourSlipToZhou().ok, true);
  assert.equal(mgr.handOverFlourSlipToZhou().ok, false);
  assert.equal(mgr.openRustyWindmillBox().ok, true);
  assert.equal(mgr.openRustyWindmillBox().ok, false);

  const goldAfter = mgr.getState().gold;
  const reloaded = new RpgProfileManager(mem);
  assert.equal(reloaded.searchTownSackPile().ok, false);
  assert.equal(reloaded.handOverFlourSlipToZhou().ok, false);
  assert.equal(reloaded.openRustyWindmillBox().ok, false);
  assert.equal(reloaded.getState().gold, goldAfter);
  assert.equal(reloaded.getState().ownedEquipment.filter((e) => e === 'breeze_boots').length, 1);
  assert.deepEqual(reloaded.getState().keyItems, ['brass_wrench']);
}

// 7. getOverworldSpeedMultiplier switches cleanly between 1.0 and 1.15
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.0);
  assert.equal(getOverworldSpeedMultiplier(mgr.getState()), 1.0);

  mgr.searchTownSackPile();
  mgr.handOverFlourSlipToZhou();
  mgr.openRustyWindmillBox();
  mgr.openChest(CHEST_PLATEAU_ID); // gives BOOT_WADING

  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.0, 'owned but unequipped does not boost speed');

  assert.equal(mgr.equipItem('ally-observer', 'breeze_boots').ok, true);
  assert.equal(mgr.getOverworldSpeedMultiplier(), OVERWORLD_BREEZE_BOOTS_MULTIPLIER);
  assert.equal(OVERWORLD_BREEZE_BOOTS_MULTIPLIER, 1.15);

  // Transfer to ally-pusher
  assert.equal(mgr.equipItem('ally-pusher', 'breeze_boots').ok, true);
  assert.equal(mgr.getState().loadouts['ally-observer'].footwear, null);
  assert.equal(mgr.getState().loadouts['ally-pusher'].footwear, 'breeze_boots');
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.15);

  // Swap to BOOT_WADING removes boost
  assert.equal(mgr.equipItem('ally-pusher', 'BOOT_WADING').ok, true);
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.0);

  // Equip again then unequip -> returns to 1.0
  assert.equal(mgr.equipItem('ally-observer', 'breeze_boots').ok, true);
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.15);
  assert.equal(mgr.unequipSlot('ally-observer', 'FOOTWEAR').ok, true);
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.0);
}

// 8. Complete isolation from RoguelikeRun and TacticalEngine
{
  const mem = createMemoryStorage();
  const mgr = new RpgProfileManager(mem);
  mgr.searchTownSackPile();
  mgr.handOverFlourSlipToZhou();
  mgr.openRustyWindmillBox();
  mgr.equipItem('ally-observer', 'breeze_boots');

  const testStage: StageConfig = {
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

  const baselineEngine = new TacticalEngine(testStage, undefined, {
    loadouts: {
      'ally-observer': { footwear: null, keepsake: null },
      'ally-pusher': { footwear: null, keepsake: null },
    },
    battleBag: { HOT_COCOA: 0, HERB_BANDAGE: 0, SMOKE_BOMB: 0, POCKET_SPRING: 0 },
  });
  const bootsEngine = new TacticalEngine(testStage, undefined, {
    loadouts: mgr.getState().loadouts,
    battleBag: mgr.getState().consumables,
  });

  const baseObs = baselineEngine.getState().units.find((u) => u.id === 'ally-observer')!;
  const bootObs = bootsEngine.getState().units.find((u) => u.id === 'ally-observer')!;
  assert.equal(bootObs.hp, baseObs.hp);
  assert.equal(bootObs.maxHp, baseObs.maxHp);
  assert.equal(bootsEngine.getState().ap, baselineEngine.getState().ap);
  assert.equal(
    bootsEngine.getMovesLeft('ally-observer'),
    baselineEngine.getMovesLeft('ally-observer'),
  );
  assert.deepEqual(
    bootsEngine.getValidTargets('ally-observer', 'MOVE'),
    baselineEngine.getValidTargets('ally-observer', 'MOVE'),
  );

  // RoguelikeRun remains fully untouched by keyItems or quests
  const run = new RoguelikeRun();
  const snap = run.getSnapshot();
  assert.equal(snap.phase, 'INACTIVE');
  assert.equal('keyItems' in snap, false);
  assert.equal('quests' in snap, false);
  assert.equal('breeze_boots' in snap, false);
}

console.log('phase16-exploration-quest tests passed!');
