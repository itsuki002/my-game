import assert from 'node:assert/strict';
import {
  DEPTH_MODIFIERS,
  MEMORY_SHARDS,
  ROGUELIKE_NODES,
  RoguelikeRun,
} from '../src/logic/RoguelikeRun.ts';
import { TacticalEngine } from '../src/logic/TacticalEngine.ts';
import type { StageConfig } from '../src/logic/types.ts';

function baseStage(): StageConfig {
  return {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [[3, 2]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 3, y: 4, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real-2', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 4, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
}

// 0. Sanity: all 3 Roguelike nodes have zero overlapping obstacles/rifts/units
{
  assert.equal(MEMORY_SHARDS.length, 6);
  assert.equal(DEPTH_MODIFIERS.length, 5);
  assert.equal(ROGUELIKE_NODES.length, 3);
  for (const node of ROGUELIKE_NODES) {
    const blocked = new Set<string>();
    for (const [x, y] of node.stage.obstacles) {
      const k = `${x},${y}`;
      assert.equal(blocked.has(k), false, `${node.id} duplicate obstacle ${k}`);
      blocked.add(k);
    }
    for (const [x, y] of node.stage.fakeRifts) {
      const k = `${x},${y}`;
      assert.equal(blocked.has(k), false, `${node.id} rift overlaps obstacle ${k}`);
      blocked.add(k);
    }
    for (const u of node.stage.units) {
      const k = `${u.x},${u.y}`;
      assert.equal(blocked.has(k), false, `${node.id} unit ${u.id} overlaps ${k}`);
      blocked.add(k);
    }
  }
}

// 1. Shard: INERTIA_RESIDUE (2-tile knockback + domino chain + undo)
{
  const st = baseStage();
  const engine = new TacticalEngine(st, { shards: ['INERTIA_RESIDUE'], depths: [], seed: 42 });
  // Push (3,4) east: moves 1 step to (4,4), collides with (5,4), dominoes (5,4) to (6,4)
  const before = JSON.stringify(engine.getState());
  const preview = engine.previewAction('ally-pusher', 'PUSH', 3, 4);
  assert.ok(preview?.pushResult);
  assert.equal(preview.pushResult.knockbackSteps, 1);
  assert.equal(preview.pushResult.collided, true);
  assert.equal(preview.pushResult.dominoUnitId, 'enemy-real-2');
  assert.equal(preview.pushResult.dominoToX, 6);

  const evt = engine.executePush('ally-pusher', 3, 4);
  assert.equal(evt.kind, 'PUSH_COLLISION');
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-real')?.x, 4);
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-real-2')?.x, 6);
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), before);

  // Also test open 2-tile push without collision
  const open = baseStage();
  open.units = open.units.filter((u) => u.id !== 'enemy-real-2');
  const e2 = new TacticalEngine(open, { shards: ['INERTIA_RESIDUE'], depths: [], seed: 42 });
  e2.executePush('ally-pusher', 3, 4);
  assert.equal(e2.getState().units.find((u) => u.id === 'enemy-real')?.x, 5);
  e2.undo();
  assert.equal(e2.getState().units.find((u) => u.id === 'enemy-real')?.x, 3);
}

// 2. Shard: REFRACT_INSIGHT (phantom shatter splashes 1 dmg to orthogonal real enemies, not phantoms)
{
  const st = baseStage();
  st.units.push(
    { id: 'enemy-phantom', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 2, y: 2, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
    { id: 'enemy-adj-real', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 2, y: 1, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    { id: 'enemy-adj-phantom', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 2, y: 3, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
  );
  const engine = new TacticalEngine(st, { shards: ['REFRACT_INSIGHT'], depths: [], seed: 7 });
  const before = JSON.stringify(engine.getState());
  const evt = engine.executeInsight('ally-observer', 2, 2);
  assert.equal(evt.kind, 'INSIGHT_PHANTOM');
  assert.equal(evt.apGained, 1);
  assert.equal(evt.splashHits?.length, 1);
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-adj-real')?.hp, 2);
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-adj-phantom')?.hp, 2);
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), before);
}

// 3. Shard: SHATTER_AFTERSHOCK (both INSIGHT_REAL and PUSH_COLLISION)
{
  const st = baseStage();
  st.units = [
    { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    { id: 'enemy-real', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 3, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
    { id: 'enemy-anchor', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 4, y: 4, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
  ];
  const engine = new TacticalEngine(st, { shards: ['SHATTER_AFTERSHOCK'], depths: [], seed: 11 });
  // Via INSIGHT_REAL on (4,4) (dist from (1,2) is 5 -> move observer closer first or place at (3,2))
  st.units[0].x = 3;
  st.units[0].y = 2;
  const e1 = new TacticalEngine(st, { shards: ['SHATTER_AFTERSHOCK'], depths: [], seed: 11 });
  const beforeInsight = JSON.stringify(e1.getState());
  const iEvt = e1.executeInsight('ally-observer', 4, 4);
  assert.equal(iEvt.kind, 'INSIGHT_REAL');
  assert.equal(iEvt.brokeAnchor, true);
  assert.equal(iEvt.apGained, 1);
  assert.equal(e1.getState().ap, 3); // 3 - 1 + 1 = 3
  const anchorAfterInsight = e1.getState().units.find((u) => u.id === 'enemy-anchor');
  assert.equal(anchorAfterInsight?.anchored, false);
  assert.equal(anchorAfterInsight?.unfocused, true);
  assert.equal(anchorAfterInsight?.hp, 3); // 1 aftershock dmg
  e1.undo();
  assert.equal(JSON.stringify(e1.getState()), beforeInsight);

  // Via PUSH_COLLISION into anchored enemy
  const e2 = new TacticalEngine(st, { shards: ['SHATTER_AFTERSHOCK'], depths: [], seed: 11 });
  const beforePush = JSON.stringify(e2.getState());
  const pEvt = e2.executePush('ally-pusher', 3, 4);
  assert.equal(pEvt.kind, 'PUSH_COLLISION');
  assert.equal(pEvt.brokeAnchor, true);
  assert.equal(pEvt.apGained, 1);
  assert.equal(e2.getState().ap, 3); // 3 - 1 + 1 = 3
  assert.equal(e2.getState().units.find((u) => u.id === 'enemy-anchor')?.hp, 2); // 1 collision + 1 aftershock
  assert.equal(e2.getState().units.find((u) => u.id === 'enemy-anchor')?.anchored, false);
  e2.undo();
  assert.equal(JSON.stringify(e2.getState()), beforePush);
}

// 4. Shard: FRIENDLY_FIRE_AMP (+2 dmg on enemy friendly fire)
{
  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 5, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-sniper', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 6, y: 2, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-blocker', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 4, y: 1, hp: 5, maxHp: 5, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const engine = new TacticalEngine(st, { shards: ['FRIENDLY_FIRE_AMP'], depths: [], seed: 13 });
  // Move pusher from (5,5) to (4,2)? Actually place observer at (1,2), sniper aims west along row 2.
  // Move observer? No, move blocker into row 2? Better: start with pusher adjacent to blocker at (4,0), push south into (4,2) — or just push blocker from (4,1) to (4,2).
  st.units[1].x = 4;
  st.units[1].y = 0;
  const e = new TacticalEngine(st, { shards: ['FRIENDLY_FIRE_AMP'], depths: [], seed: 13 });
  // Initial intent locks sniper west toward observer along row 2
  const sniperIntent = e.getState().intents.find((i) => i.enemyId === 'enemy-sniper');
  assert.equal(sniperIntent?.rayDx, -1);
  assert.equal(sniperIntent?.rayDy, 0);
  // Push blocker south from (4,1) to (4,2) into the sniper ray!
  const beforePush = JSON.stringify(e.getState());
  const p = e.previewAction('ally-pusher', 'PUSH', 4, 1);
  assert.equal(p?.friendlyFire?.victimId, 'enemy-blocker');
  e.executePush('ally-pusher', 4, 1);
  assert.equal(e.getState().units.find((u) => u.id === 'enemy-blocker')?.hp, 4); // 5 - 1 push
  const endEvt = e.endTurn();
  assert.equal(endEvt.friendlyFireHits?.length, 1);
  // Sniper base dmg 2 + FRIENDLY_FIRE_AMP 2 = 4 dmg -> blocker hp 4 - 4 = 0 (defeated!)
  assert.equal(e.getState().units.some((u) => u.id === 'enemy-blocker'), false);
  e.undo();
  e.undo();
  assert.equal(JSON.stringify(e.getState()), beforePush);
}

// 5. Shard: FIRST_MOVER (+2 AP turn 1 only)
{
  const engine = new TacticalEngine(baseStage(), { shards: ['FIRST_MOVER'], depths: [], seed: 5 });
  assert.equal(engine.getState().ap, 5);
  engine.endTurn();
  assert.equal(engine.getState().turn, 2);
  assert.equal(engine.getState().ap, 3);
  engine.undo();
  assert.equal(engine.getState().ap, 5);
}

// 6. Shard: LUCID_ANCHOR (0 AP swap once per battle on LUCID_BRIDGE + undo)
{
  const st = baseStage();
  const engine = new TacticalEngine(st, { shards: ['LUCID_ANCHOR'], depths: [], seed: 9 });
  // Turn rift (3,2) into LUCID_BRIDGE (ap: 3 -> 4)
  engine.executeInsight('ally-observer', 3, 2);
  assert.equal(engine.getState().grid[2][3], 'LUCID_BRIDGE');
  // Spend AP down to 0 via observer move + pusher move + pusher push + observer move? Simpler: spend ap via move/push
  assert.equal(engine.executeMove('ally-observer', 1, 1).kind, 'MOVE'); // ap 3
  assert.equal(engine.executeMove('ally-pusher', 1, 4).kind, 'MOVE'); // ap 2
  // Use custom stage starting at ap=0? Actually maxAp: 1!
  const swapStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 1,
    obstacles: [],
    fakeRifts: [[2, 2], [4, 2]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 6, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 7, y: 0, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const e = new TacticalEngine(swapStage, { shards: ['LUCID_ANCHOR'], depths: [], seed: 9 });
  e.executeInsight('ally-observer', 2, 2); // LUCID_BRIDGE #1 (ap 1->2)
  e.executeInsight('ally-observer', 4, 2); // LUCID_BRIDGE #2 (ap 2->3)
  e.executeMove('ally-pusher', 6, 2); // free move (ap stays 3)
  e.executeMove('ally-observer', 1, 3); // free move (ap stays 3)
  const beforeSwap = JSON.stringify(e.getState());
  const swapEvt = e.executeInsight('ally-observer', 4, 2);
  assert.equal(swapEvt.kind, 'INSIGHT_SWAP');
  assert.equal(e.getState().ap, 3); // 0 AP cost
  assert.equal(e.getState().lucidAnchorUsed, true);
  assert.equal(e.getState().units.find((u) => u.id === 'ally-observer')?.x, 6);
  assert.equal(e.getState().units.find((u) => u.id === 'ally-pusher')?.x, 1);
  // Second bridge is no longer valid (once per battle)
  assert.equal(e.previewAction('ally-observer', 'INSIGHT', 2, 2), null);
  e.undo();
  assert.equal(JSON.stringify(e.getState()), beforeSwap);
  assert.equal(e.getState().lucidAnchorUsed, false);
  assert.ok(e.previewAction('ally-observer', 'INSIGHT', 2, 2));
}

// 7. Depth: FLICKER_LAMPS (even turns hide phantom tells)
{
  const engine = new TacticalEngine(baseStage(), { shards: [], depths: ['FLICKER_LAMPS'], seed: 1 });
  assert.equal(engine.arePhantomTellsHidden(), false); // turn 1
  engine.endTurn();
  assert.equal(engine.getState().turn, 2);
  assert.equal(engine.arePhantomTellsHidden(), true); // turn 2
  engine.endTurn();
  assert.equal(engine.getState().turn, 3);
  assert.equal(engine.arePhantomTellsHidden(), false); // turn 3
  engine.undo();
  assert.equal(engine.arePhantomTellsHidden(), true); // back to turn 2
}

// 8. Depth: EDGE_UNFOCUS (endTurn spawns 1 outer-ring FAKE_RIFT + undo)
{
  const engine = new TacticalEngine(baseStage(), { shards: [], depths: ['EDGE_UNFOCUS'], seed: 23 });
  const countRifts = () =>
    engine.getState().grid.flat().filter((t) => t === 'FAKE_RIFT').length;
  assert.equal(countRifts(), 1);
  const evt = engine.endTurn();
  assert.equal(countRifts(), 2);
  assert.equal(evt.spawnedRifts?.length, 1);
  const rc = evt.spawnedRifts![0];
  assert.equal(rc.x === 0 || rc.x === 7 || rc.y === 0 || rc.y === 5, true);
  engine.undo();
  assert.equal(countRifts(), 1);
}

// 9. Depth: OBSESSION_SYMBIOSIS (phantom reduces direct push base dmg by 1 without wasting unfocused)
{
  const st = baseStage();
  st.units.push({
    id: 'enemy-phantom', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY',
    x: 2, y: 2, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false,
  });
  st.units.find((u) => u.id === 'enemy-real')!.unfocused = true;
  st.units = st.units.filter((u) => u.id !== 'enemy-real-2');
  const engine = new TacticalEngine(st, { shards: [], depths: ['OBSESSION_SYMBIOSIS'], seed: 3 });
  const p = engine.previewAction('ally-pusher', 'PUSH', 3, 4);
  assert.equal(p?.pushResult?.symbiosisReduced, true);
  assert.equal(p?.pushResult?.totalDamage, 0);
  engine.executePush('ally-pusher', 3, 4);
  const real = engine.getState().units.find((u) => u.id === 'enemy-real');
  assert.equal(real?.hp, 4); // reduced to 0
  assert.equal(real?.unfocused, true); // not consumed by 0 dmg
  engine.undo();
  engine.executeInsight('ally-observer', 2, 2); // dissolve phantom
  const p2 = engine.previewAction('ally-pusher', 'PUSH', 3, 4);
  assert.equal(p2?.pushResult?.symbiosisReduced, false);
  assert.equal(p2?.pushResult?.totalDamage, 2); // 1 base + 1 unfocused
}

// 10. Depth: PHANTOM_PROLIFERATION (+1 rift & +1 phantom on battle start)
{
  const st = baseStage();
  const engine = new TacticalEngine(st, { shards: [], depths: ['PHANTOM_PROLIFERATION'], seed: 99 });
  assert.equal(engine.getState().grid.flat().filter((t) => t === 'FAKE_RIFT').length, 2);
  assert.equal(engine.getState().units.filter((u) => u.isPhantom).length, 1);
  assert.equal(engine.getState().units.some((u) => u.id === 'enemy-phantom-depth-1'), true);
}

// 11. Depth: OVERLOAD_UNDO (first 2 free, 3rd spawns 1 FAKE_RIFT, reset clears counter)
{
  const engine = new TacticalEngine(baseStage(), { shards: [], depths: ['OVERLOAD_UNDO'], seed: 77 });
  const countRifts = () =>
    engine.getState().grid.flat().filter((t) => t === 'FAKE_RIFT').length;
  engine.executeMove('ally-observer', 1, 1);
  const u1 = engine.undo();
  assert.equal(u1.spawnedRifts, undefined);
  assert.equal(countRifts(), 1);
  engine.executeMove('ally-observer', 1, 1);
  const u2 = engine.undo();
  assert.equal(u2.spawnedRifts, undefined);
  assert.equal(countRifts(), 1);
  engine.executeMove('ally-observer', 1, 1);
  const u3 = engine.undo();
  assert.equal(u3.spawnedRifts?.length, 1);
  assert.equal(countRifts(), 2);
  engine.reset();
  assert.equal(engine.getBattleUndoCount(), 0);
  assert.equal(countRifts(), 1);
}

// 12. RoguelikeRun 3-node progression, +1 heal, 3-choose-1 drafts, and deterministic endings
{
  const run = new RoguelikeRun();
  run.openPrep();
  assert.equal(run.getSnapshot().previewEnding.id, 'STATION_GLOW');
  run.toggleDepth('FLICKER_LAMPS');
  assert.equal(run.getSnapshot().previewEnding.id, 'STATION_GLOW'); // 1 depth
  run.toggleDepth('EDGE_UNFOCUS');
  assert.equal(run.getSnapshot().previewEnding.id, 'LUCID_OBSERVER'); // 2 depths

  run.startRun(12345);
  assert.equal(run.getSnapshot().phase, 'BATTLE');
  assert.equal(run.getCurrentNode()?.biomeId, 'station');

  // Clear node 1 with observer at 1 HP -> heals to 2 HP
  const s1 = run.buildCurrentStageConfig();
  s1.units.find((u) => u.id === 'ally-observer')!.hp = 1;
  run.recordNodeVictory(s1.units, 3, 1);
  let snap = run.getSnapshot();
  assert.equal(snap.phase, 'REWARD');
  assert.equal(snap.rewardChoices.length, 3);
  assert.equal(new Set(snap.rewardChoices).size, 3);
  assert.equal(snap.allyHp['ally-observer'], 2);

  // Pick shard 1 -> node 2 (library)
  const firstPick = snap.rewardChoices[0];
  assert.equal(run.chooseShard(firstPick), true);
  assert.equal(run.getCurrentNode()?.biomeId, 'library');
  assert.equal(run.buildCurrentStageConfig().units.find((u) => u.id === 'ally-observer')?.hp, 2);

  // Clear node 2 -> reward excludes owned shard
  run.recordNodeVictory(run.buildCurrentStageConfig().units, 4, 0);
  snap = run.getSnapshot();
  assert.equal(snap.phase, 'REWARD');
  assert.equal(snap.rewardChoices.includes(firstPick), false);
  const secondPick = snap.rewardChoices[0];
  assert.equal(run.chooseShard(secondPick), true);
  assert.equal(run.getCurrentNode()?.biomeId, 'town');

  // Clear node 3 -> deterministic ending LUCID_OBSERVER (2 depths)
  run.recordNodeVictory(run.buildCurrentStageConfig().units, 5, 2);
  snap = run.getSnapshot();
  assert.equal(snap.phase, 'ENDING');
  assert.equal(snap.ending?.id, 'LUCID_OBSERVER');
  assert.equal(snap.ending?.title, '《清醒观测者》');
  assert.equal(snap.totalTurns, 12);
  assert.equal(snap.totalUndos, 3);
  assert.equal(snap.ownedShards.length, 2);

  // Verify 0-depth ending
  run.openPrep();
  run.toggleDepth('FLICKER_LAMPS');
  run.toggleDepth('EDGE_UNFOCUS');
  run.startRun(99);
  for (let i = 0; i < 3; i++) {
    run.recordNodeVictory(run.buildCurrentStageConfig().units, 2, 0);
    if (i < 2) run.chooseShard(run.getSnapshot().rewardChoices[0]);
  }
  assert.equal(run.getSnapshot().ending?.id, 'STATION_GLOW');
  assert.equal(run.getSnapshot().ending?.title, '《站台微光》');

  run.exitToRpg();
  assert.equal(run.getSnapshot().phase, 'INACTIVE');
}

console.log('OK: all Phase 9 Roguelike tests passed');
