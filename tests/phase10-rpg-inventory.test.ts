import assert from 'node:assert/strict';
import {
  CHEST_PLATEAU_GOLD,
  CHEST_PLATEAU_ID,
  CONSUMABLE_MAX_STACK,
  INITIAL_RPG_GOLD,
  QUEST_PARCEL_GOLD,
  RPG_VICTORY_GOLD,
  RpgProfileManager,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';
import { TacticalEngine } from '../src/logic/TacticalEngine.ts';
import type { StageConfig } from '../src/logic/types.ts';

function makeMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
}

// 1. Shop purchases, caps, insufficient gold, duplicate & non-shop equipment
{
  const storage = makeMemoryStorage();
  const mgr = new RpgProfileManager(storage);
  assert.equal(mgr.getState().gold, INITIAL_RPG_GOLD);

  // Buy Hot Cocoa (15 G)
  const buy1 = mgr.buyConsumable('HOT_COCOA');
  assert.equal(buy1.ok, true);
  assert.equal(mgr.getState().gold, 45);
  assert.equal(mgr.getState().consumables.HOT_COCOA, 1);

  // Buy 2 more (15 G each -> gold 15)
  assert.equal(mgr.buyConsumable('HOT_COCOA').ok, true);
  assert.equal(mgr.buyConsumable('HOT_COCOA').ok, true);
  assert.equal(mgr.getState().gold, 15);
  assert.equal(mgr.buyConsumable('HOT_COCOA').ok, true);
  assert.equal(mgr.getState().gold, 0);

  // Insufficient gold rejected
  const noGold = mgr.buyConsumable('HOT_COCOA');
  assert.equal(noGold.ok, false);
  assert.equal(mgr.getState().consumables.HOT_COCOA, 4);

  // Commit victory gold (+25 G) & verify stack cap (5)
  mgr.commitBattleVictory(mgr.getState().consumables, RPG_VICTORY_GOLD);
  assert.equal(mgr.getState().gold, 25);
  assert.equal(mgr.buyConsumable('HOT_COCOA').ok, true);
  assert.equal(mgr.getState().consumables.HOT_COCOA, CONSUMABLE_MAX_STACK);
  mgr.commitBattleVictory(mgr.getState().consumables, 100);
  const capped = mgr.buyConsumable('HOT_COCOA');
  assert.equal(capped.ok, false);
  assert.equal(mgr.getState().consumables.HOT_COCOA, CONSUMABLE_MAX_STACK);

  // Non-shop equipment cannot be bought
  assert.equal(mgr.buyEquipment('BOOT_WADING').ok, false);
  assert.equal(mgr.buyEquipment('KEEP_KNUCKLE').ok, false);

  // Buy shop equipment & reject duplicate
  assert.equal(mgr.buyEquipment('BOOT_LIGHT').ok, true);
  assert.equal(mgr.buyEquipment('BOOT_LIGHT').ok, false);
  assert.ok(mgr.getState().ownedEquipment.includes('BOOT_LIGHT'));

  // Equip + cross-ally auto-transfer + unequip
  assert.equal(mgr.equipItem('ally-pusher', 'BOOT_LIGHT').ok, true);
  assert.equal(mgr.getEquippedOwner('BOOT_LIGHT'), 'ally-pusher');
  assert.equal(mgr.equipItem('ally-observer', 'BOOT_LIGHT').ok, true);
  assert.equal(mgr.getEquippedOwner('BOOT_LIGHT'), 'ally-observer');
  assert.equal(mgr.getState().loadouts['ally-pusher'].footwear, null);

  // Storage roundtrip persistence
  const reloaded = new RpgProfileManager(storage);
  assert.equal(reloaded.getEquippedOwner('BOOT_LIGHT'), 'ally-observer');
  assert.equal(reloaded.getState().consumables.HOT_COCOA, CONSUMABLE_MAX_STACK);

  assert.equal(mgr.unequipSlot('ally-observer', 'FOOTWEAR').ok, true);
  assert.equal(mgr.getEquippedOwner('BOOT_LIGHT'), null);
}

// 2. Plateau chest idempotency & parcel quest full loop
{
  const mgr = new RpgProfileManager(null);
  const startGold = mgr.getState().gold;

  // Chest
  const chestRes = mgr.openChest(CHEST_PLATEAU_ID);
  assert.equal(chestRes.ok, true);
  assert.equal(mgr.getState().gold, startGold + CHEST_PLATEAU_GOLD);
  assert.ok(mgr.getState().ownedEquipment.includes('BOOT_WADING'));
  assert.equal(mgr.openChest(CHEST_PLATEAU_ID).ok, false);
  assert.equal(mgr.getState().gold, startGold + CHEST_PLATEAU_GOLD);

  // Quest cannot jump stages
  assert.equal(mgr.collectParcel().ok, false);
  assert.equal(mgr.completeParcelQuest().ok, false);

  assert.equal(mgr.acceptParcelQuest().ok, true);
  assert.equal(mgr.getState().questState, 'ACCEPTED');
  assert.equal(mgr.acceptParcelQuest().ok, false);

  assert.equal(mgr.collectParcel().ok, true);
  assert.equal(mgr.getState().questState, 'PARCEL_FOUND');
  assert.equal(mgr.collectParcel().ok, false);

  const done = mgr.completeParcelQuest();
  assert.equal(done.ok, true);
  assert.equal(mgr.getState().questState, 'COMPLETED');
  assert.equal(mgr.getState().gold, startGold + CHEST_PLATEAU_GOLD + QUEST_PARCEL_GOLD);
  assert.ok(mgr.getState().ownedEquipment.includes('KEEP_KNUCKLE'));
  assert.equal(mgr.completeParcelQuest().ok, false);
}

// 3. Equipment mechanics: BOOT_LIGHT, BOOT_CLEATS, BOOT_WADING, KEEP_WATCH, KEEP_KNUCKLE, KEEP_WHISTLE
{
  const equipStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [[3, 2]],
    fakeRifts: [[2, 3]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 2, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real-2', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 3, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };

  // KEEP_WATCH (+1 AP on turn 1) + BOOT_LIGHT (Turn 1 free move even at 0 AP) + KEEP_KNUCKLE (+1 collision dmg to both)
  const engine = new TacticalEngine(equipStage, undefined, {
    loadouts: {
      'ally-observer': { footwear: 'BOOT_WADING', keepsake: 'KEEP_WATCH' },
      'ally-pusher': { footwear: 'BOOT_LIGHT', keepsake: 'KEEP_KNUCKLE' },
    },
    battleBag: { HOT_COCOA: 2, HERB_BANDAGE: 1, SMOKE_BOMB: 1, POCKET_SPRING: 2 },
  });
  assert.equal(engine.getState().ap, 4, 'KEEP_WATCH grants +1 AP on turn 1');

  // BOOT_WADING crosses obstacle at (3,2) to reach (4,2)
  const obsMoveTargets = engine.getValidTargets('ally-observer', 'MOVE');
  assert.ok(obsMoveTargets.some((p) => p.x === 4 && p.y === 2), 'BOOT_WADING crosses 1 obstacle');
  // Also crosses fake rift at (2,3) to reach (2,4)
  assert.ok(obsMoveTargets.some((p) => p.x === 2 && p.y === 4), 'BOOT_WADING crosses 1 fake rift');

  // KEEP_KNUCKLE adds +1 collision damage to BOTH collided units (primary: 1+1+1 = 3, secondary: 1+1 = 2)
  const pushPrev = engine.previewAction('ally-pusher', 'PUSH', 2, 0);
  assert.ok(pushPrev && pushPrev.pushResult);
  assert.equal(pushPrev.pushResult.collided, true);
  assert.equal(pushPrev.pushResult.totalDamage, 3);
  assert.equal(pushPrev.pushResult.secondaryDamage, 2);
  const pushEvt = engine.executePush('ally-pusher', 2, 0);
  assert.equal(pushEvt.kind, 'PUSH_COLLISION');
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-real-1'), undefined);
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-real-2')?.hp, 1);

  // Spend 0 AP on Turn 1 move 1, and BOOT_LIGHT grants an extra move (2/2 -> 1/2 -> 0/2)
  const apBefore = engine.getState().ap;
  assert.equal(engine.canMoveForFree('ally-pusher'), true);
  assert.equal(engine.getMovesLeft('ally-pusher'), 2);
  assert.equal(engine.getMaxMoves('ally-pusher'), 2);
  const mvEvt = engine.executeMove('ally-pusher', 0, 0);
  assert.equal(mvEvt.kind, 'MOVE');
  assert.equal(engine.getState().ap, apBefore, 'Move costs 0 AP');
  assert.equal(engine.getMovesLeft('ally-pusher'), 1, 'BOOT_LIGHT allows 2nd move on Turn 1');
  const mvEvt2 = engine.executeMove('ally-pusher', 1, 0);
  assert.equal(mvEvt2.kind, 'MOVE');
  assert.equal(engine.getState().ap, apBefore, '2nd move also costs 0 AP');
  assert.equal(engine.getMovesLeft('ally-pusher'), 0);

  // Turn 2: moves reset to 1/1 and still cost 0 AP
  engine.endTurn();
  assert.equal(engine.getState().turn, 2);
  assert.equal(engine.getMovesLeft('ally-pusher'), 1);
  assert.equal(engine.getMaxMoves('ally-pusher'), 1);
  assert.equal(engine.canMoveForFree('ally-pusher'), true);
  const apT2 = engine.getState().ap;
  engine.executeMove('ally-pusher', 0, 0);
  assert.equal(engine.getState().ap, apT2, 'Turn 2 move is also free (0 AP)');
  assert.equal(engine.getMovesLeft('ally-pusher'), 0);

  // BOOT_CLEATS: move range 4 and immune to POCKET_SPRING bounce
  const cleatEngine = new TacticalEngine(
    {
      width: 8,
      height: 6,
      maxAp: 3,
      obstacles: [],
      fakeRifts: [],
      units: [
        { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 0, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 7, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      ],
    },
    undefined,
    {
      loadouts: {
        'ally-observer': { footwear: null, keepsake: null },
        'ally-pusher': { footwear: 'BOOT_CLEATS', keepsake: null },
      },
      battleBag: { HOT_COCOA: 0, HERB_BANDAGE: 0, SMOKE_BOMB: 0, POCKET_SPRING: 1 },
    },
  );
  assert.equal(cleatEngine.getMoveRangeForUnit('ally-pusher'), 4);
  const cleatTargets = cleatEngine.getValidTargets('ally-pusher', 'MOVE');
  assert.ok(cleatTargets.some((p) => p.x === 4 && p.y === 2), 'BOOT_CLEATS allows moving 4 tiles');
  assert.equal(cleatEngine.executeConsumable('POCKET_SPRING', 2, 2).kind, 'CONSUMABLE_USE');
  cleatEngine.executeMove('ally-pusher', 2, 2);
  const pusherPos = cleatEngine.getState().units.find((u) => u.id === 'ally-pusher')!;
  assert.deepEqual({ x: pusherPos.x, y: pusherPos.y }, { x: 2, y: 2 }, 'BOOT_CLEATS resists spring bounce');
  assert.equal(cleatEngine.getState().springTiles.length, 0, 'spring consumed on step');

  // KEEP_WHISTLE: negates 1 dmg on first hit per battle, mirrored in getIncomingDamageMap, rolled back on undo()
  const whistleEngine = new TacticalEngine(
    {
      width: 8,
      height: 6,
      maxAp: 3,
      obstacles: [],
      fakeRifts: [],
      units: [
        { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-anchor-1', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 3, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
      ],
    },
    undefined,
    {
      loadouts: {
        'ally-observer': { footwear: null, keepsake: 'KEEP_WHISTLE' },
        'ally-pusher': { footwear: null, keepsake: null },
      },
    },
  );
  assert.equal(whistleEngine.getIncomingDamageMap()['ally-observer'], 1, 'KEEP_WHISTLE previews 2 -> 1 dmg');
  whistleEngine.endTurn();
  assert.equal(whistleEngine.getState().units.find((u) => u.id === 'ally-observer')?.hp, 2);
  assert.deepEqual(whistleEngine.getState().whistleUsedIds, ['ally-observer']);
  assert.equal(whistleEngine.getIncomingDamageMap()['ally-observer'], 2, 'second hit takes full 2 dmg');
  whistleEngine.undo();
  assert.equal(whistleEngine.getState().units.find((u) => u.id === 'ally-observer')?.hp, 3);
  assert.deepEqual(whistleEngine.getState().whistleUsedIds, []);
  assert.equal(whistleEngine.getIncomingDamageMap()['ally-observer'], 1);
}

// 4. All 4 consumables, 1-per-turn cap, smoke blocking sniper ray + 1-turn decay, spring push bounce + undo/reset
{
  const stage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-sniper-1', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 6, y: 2, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 2, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real-2', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };

  const engine = new TacticalEngine(stage, undefined, {
    loadouts: {
      'ally-observer': { footwear: null, keepsake: null },
      'ally-pusher': { footwear: null, keepsake: null },
    },
    battleBag: { HOT_COCOA: 2, HERB_BANDAGE: 1, SMOKE_BOMB: 1, POCKET_SPRING: 1 },
  });

  // HOT_COCOA (+1 AP up to maxAp + 2)
  assert.equal(engine.executeConsumable('HOT_COCOA').kind, 'CONSUMABLE_USE');
  assert.equal(engine.getState().ap, 4);
  assert.equal(engine.getState().battleBag?.HOT_COCOA, 1);
  assert.equal(engine.getState().consumableUsedThisTurn, true);

  // 1-consumable-per-turn cap
  assert.equal(engine.canUseConsumable('HOT_COCOA'), false);
  assert.equal(engine.executeConsumable('HERB_BANDAGE', 1, 2).kind, 'INVALID');

  // Undo rolls back HOT_COCOA cleanly
  engine.undo();
  assert.equal(engine.getState().ap, 3);
  assert.equal(engine.getState().battleBag?.HOT_COCOA, 2);
  assert.equal(engine.getState().consumableUsedThisTurn, false);

  // HERB_BANDAGE heals +2 HP (1 -> 3 capped at maxHp)
  assert.equal(engine.executeConsumable('HERB_BANDAGE', 1, 2).kind, 'CONSUMABLE_USE');
  assert.equal(engine.getState().units.find((u) => u.id === 'ally-observer')?.hp, 3);
  engine.undo();

  // SMOKE_BOMB blocks sniper ray on row 2 and decays after 1 enemy turn
  assert.equal(engine.getIncomingDamageMap()['ally-observer'], 2, 'sniper threatens observer initially');
  assert.equal(engine.executeConsumable('SMOKE_BOMB', 3, 2).kind, 'CONSUMABLE_USE');
  assert.equal(engine.getState().smokeTiles.length, 1);
  assert.equal(engine.getIncomingDamageMap()['ally-observer'] ?? 0, 0, 'smoke blocks sniper beam');

  // Undo removes smoke and restores bag
  engine.undo();
  assert.equal(engine.getState().smokeTiles.length, 0);
  assert.equal(engine.getState().battleBag?.SMOKE_BOMB, 1);
  assert.equal(engine.getIncomingDamageMap()['ally-observer'], 2);

  // Re-deploy smoke and end turn -> blocks damage this turn, then disappears next turn
  assert.equal(engine.executeConsumable('SMOKE_BOMB', 3, 2).kind, 'CONSUMABLE_USE');
  engine.endTurn();
  assert.equal(engine.getState().units.find((u) => u.id === 'ally-observer')?.hp, 1, 'smoke prevented sniper hit');
  assert.equal(engine.getState().smokeTiles.length, 0, 'smoke decayed after 1 turn');
  assert.equal(engine.getState().consumableUsedThisTurn, false, 'bag unlocked next turn');

  // Reset restores fresh bag and clears active overlays
  engine.reset();
  assert.equal(engine.getState().battleBag?.SMOKE_BOMB, 1);
  assert.equal(engine.getState().smokeTiles.length, 0);
  assert.equal(engine.getState().consumableUsedThisTurn, false);

  // POCKET_SPRING: push enemy-real-1 (2,4) onto spring (3,4) -> bounces to (4,4) -> collides with enemy-real-2 (5,4)!
  const pushSpringEngine = new TacticalEngine(
    {
      width: 8,
      height: 6,
      maxAp: 3,
      obstacles: [],
      fakeRifts: [],
      units: [
        { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 2, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-real-2', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 4, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      ],
    },
    undefined,
    {
      loadouts: {
        'ally-observer': { footwear: null, keepsake: null },
        'ally-pusher': { footwear: null, keepsake: null },
      },
      battleBag: { HOT_COCOA: 0, HERB_BANDAGE: 0, SMOKE_BOMB: 0, POCKET_SPRING: 1 },
    },
  );
  assert.equal(pushSpringEngine.executeConsumable('POCKET_SPRING', 3, 4).kind, 'CONSUMABLE_USE');
  const sprPrev = pushSpringEngine.previewAction('ally-pusher', 'PUSH', 2, 4);
  assert.ok(sprPrev && sprPrev.pushResult);
  assert.equal(sprPrev.pushResult.springTriggered, true);
  assert.equal(sprPrev.pushResult.knockbackX, 3);
  assert.equal(sprPrev.pushResult.collided, true);
  pushSpringEngine.executePush('ally-pusher', 2, 4);
  assert.equal(pushSpringEngine.getState().springTiles.length, 0);
  assert.equal(pushSpringEngine.getState().units.find((u) => u.id === 'enemy-real-1')?.hp, 1);
  assert.equal(pushSpringEngine.getState().units.find((u) => u.id === 'enemy-real-2')?.hp, 2);

  // Undo spring push restores spring tile & HPs
  pushSpringEngine.undo();
  assert.equal(pushSpringEngine.getState().springTiles.length, 1);
  assert.equal(pushSpringEngine.getState().units.find((u) => u.id === 'enemy-real-1')?.hp, 3);
  assert.equal(pushSpringEngine.getState().units.find((u) => u.id === 'enemy-real-2')?.hp, 3);
}

// 5. Strict RPG vs Roguelike isolation
{
  const run = new RoguelikeRun();
  run.openPrep();
  run.startRun();
  const node = run.getCurrentNode();
  assert.ok(node);
  const rogueEngine = new TacticalEngine(run.buildCurrentStageConfig(), run.getCurrentBattleRules());
  assert.equal(rogueEngine.hasBattleBag(), false);
  assert.equal(rogueEngine.getState().battleBag, undefined);
  assert.equal(rogueEngine.canUseConsumable('HOT_COCOA'), false);
  assert.equal(rogueEngine.executeConsumable('HOT_COCOA').kind, 'INVALID');
}

console.log('OK: all Phase 10 RPG inventory/equipment/consumable tests passed');
