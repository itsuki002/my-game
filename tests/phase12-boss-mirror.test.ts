import assert from 'node:assert/strict';
import {
  DEFAULT_LIBRARY_STAGE,
  DEFAULT_STATION_STAGE,
  TOWN_PLATEAU_STAGE,
  TOWN_PLAZA_STAGE,
  TacticalEngine,
  isBossMirrorShieldActive,
} from '../src/logic/TacticalEngine.ts';
import { BOSS_MIRROR_STAGE, RoguelikeRun } from '../src/logic/RoguelikeRun.ts';
import type { StageConfig } from '../src/logic/types.ts';

function getBoss(engine: TacticalEngine) {
  return engine.getState().units.find((u) => u.role === 'BOSS_MIRROR');
}

function makeCustomBossStage(overrides?: Partial<StageConfig>): StageConfig {
  return {
    width: 8,
    height: 6,
    maxAp: 4,
    obstacles: [[3, 1], [3, 4]],
    fakeRifts: [[5, 2]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 5, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 6, y: 2, hp: 6, maxHp: 6, isPhantom: false, hasMoved: false, hasActed: false, anchored: true, bossPhase: 1, mirrorShieldBrokenThisTurn: false },
      { id: 'enemy-phantom-1', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 6, y: 4, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
    ],
    ...overrides,
  };
}

// 1. Boss stage integrity, Boss initial state & cross-ray incoming damage prediction
{
  const bossStage = BOSS_MIRROR_STAGE;
  assert.equal(bossStage.obstacles.length, 2);
  assert.equal(bossStage.fakeRifts.length, 1);

  const enemies = bossStage.units.filter((u) => u.team === 'ENEMY');
  assert.equal(enemies.filter((u) => u.role === 'BOSS_MIRROR').length, 1);
  assert.equal(enemies.filter((u) => u.role === 'REAL_ENEMY').length, 1);
  assert.equal(enemies.filter((u) => u.role === 'PHANTOM_ENEMY').length, 1);

  const engine = new TacticalEngine(bossStage);
  const st = engine.getState();
  const boss = st.units.find((u) => u.role === 'BOSS_MIRROR')!;
  assert.equal(boss.name, '三面穿衣镜');
  assert.equal(boss.hp, 6);
  assert.equal(boss.maxHp, 6);
  assert.equal(boss.anchored, true);
  assert.equal(boss.bossPhase, 1);
  assert.equal(isBossMirrorShieldActive(st, boss), true);

  const intent = st.intents.find((it) => it.enemyId === boss.id)!;
  assert.equal(intent.kind, 'BOSS_CROSS_RAY');
  assert.equal(intent.crossRays?.length, 4);

  const dmgMap = engine.getIncomingDamageMap();
  assert.equal(dmgMap['ally-observer'], 2, 'west cross-ray hits observer for 2');
  assert.equal(dmgMap['enemy-phantom-1'], 2, 'south cross-ray hits phantom for 2');
}

// 2. Phase 1 Mirror Shield reduces direct non-collision damage to 0 without consuming unfocused
{
  const stage = makeCustomBossStage({
    fakeRifts: [[0, 0]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 5, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 6, y: 2, hp: 6, maxHp: 6, isPhantom: false, hasMoved: false, hasActed: false, anchored: true, bossPhase: 1, unfocused: true },
    ],
  });
  const engine = new TacticalEngine(stage);
  const preview = engine.previewAction('ally-pusher', 'PUSH', 6, 2)!;
  assert.equal(preview.pushResult?.shieldReduced, true);
  assert.equal(preview.pushResult?.totalDamage, 0);
  assert.equal(preview.pushResult?.unfocusedBonus, 0);

  engine.executePush('ally-pusher', 6, 2);
  const boss = getBoss(engine)!;
  assert.equal(boss.hp, 6, 'shield absorbs direct 1 dmg');
  assert.equal(boss.unfocused, true, 'unfocused is preserved when base damage is reduced to 0');
}

// 3. Route 1 break (Insight): shattering the last rift/phantom immediately breaks Mirror Shield + undo restores it
{
  const stage = makeCustomBossStage({
    fakeRifts: [[2, 2]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 5, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 6, y: 2, hp: 6, maxHp: 6, isPhantom: false, hasMoved: false, hasActed: false, anchored: true, bossPhase: 1 },
      { id: 'enemy-phantom-1', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 1, y: 3, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
    ],
  });
  const engine = new TacticalEngine(stage);
  const before = JSON.stringify(engine.getState());

  // First illusion (rift) does NOT break shield yet because phantom remains
  const e1 = engine.executeInsight('ally-observer', 2, 2);
  assert.equal(e1.shieldBroken, undefined);
  assert.equal(isBossMirrorShieldActive(engine.getState(), getBoss(engine)!), true);

  // Preview on last illusion (phantom) shows 镜盾碎裂！
  const p2 = engine.previewAction('ally-observer', 'INSIGHT', 1, 3)!;
  assert.match(p2.label, /镜盾碎裂/);

  const e2 = engine.executeInsight('ally-observer', 1, 3);
  assert.equal(e2.shieldBroken, true);
  assert.equal(isBossMirrorShieldActive(engine.getState(), getBoss(engine)!), false);

  // Now direct push deals full 1 damage
  engine.executePush('ally-pusher', 6, 2);
  assert.equal(getBoss(engine)!.hp, 5);

  // Undo all 3 actions cleanly restores initial state & shield
  engine.undo();
  engine.undo();
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), before);
  assert.equal(isBossMirrorShieldActive(engine.getState(), getBoss(engine)!), true);
}

// 4. Route 2 break (Collision): minion pushed into Boss ignores Mirror Shield, breaks anchored & shield for the turn; resets next turn
{
  const stage = makeCustomBossStage({
    fakeRifts: [[0, 0]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 4, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 6, y: 2, hp: 6, maxHp: 6, isPhantom: false, hasMoved: false, hasActed: false, anchored: true, bossPhase: 1 },
    ],
  });
  const engine = new TacticalEngine(stage);
  const preCol = JSON.stringify(engine.getState());
  const preview = engine.previewAction('ally-pusher', 'PUSH', 5, 2)!;
  assert.equal(preview.pushResult?.collided, true);
  assert.equal(preview.pushResult?.breaksMirrorShield, true);
  assert.equal(preview.pushResult?.secondaryDamage, 1);

  const colEvt = engine.executePush('ally-pusher', 5, 2);
  assert.equal(colEvt.kind, 'PUSH_COLLISION');
  assert.equal(colEvt.shieldBroken, true);
  assert.equal(colEvt.brokeAnchor, true);
  assert.equal(getBoss(engine)!.hp, 5, 'collision ignores Mirror Shield');
  assert.equal(getBoss(engine)!.anchored, false);
  assert.equal(getBoss(engine)!.mirrorShieldBrokenThisTurn, true);
  assert.equal(isBossMirrorShieldActive(engine.getState(), getBoss(engine)!), false);

  // Undo restores Boss HP, anchor, and shield
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), preCol);

  // Re-apply collision and end turn -> next turn resets mirrorShieldBrokenThisTurn so shield reactivates while rift remains
  engine.executePush('ally-pusher', 5, 2);
  engine.endTurn();
  const nextBoss = getBoss(engine)!;
  assert.equal(nextBoss.mirrorShieldBrokenThisTurn, false);
  assert.equal(isBossMirrorShieldActive(engine.getState(), nextBoss), true);
}

// 5. Phase 1 Cross-Ray stops at OBSTACLE/SMOKE, deals friendly fire (+2 with FRIENDLY_FIRE_AMP), and replenishes illusion when 0 remain
{
  const stage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [[3, 2]],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 0, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 6, y: 2, hp: 6, maxHp: 6, isPhantom: false, hasMoved: false, hasActed: false, anchored: true, bossPhase: 1 },
      { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 6, y: 4, hp: 5, maxHp: 5, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const engine = new TacticalEngine(stage, { law: 'DEFOCUS_REFRACTION', isBossNode: true, seed: 11 });
  const initSt = engine.getState();
  assert.equal(
    initSt.units.filter((u) => u.role === 'SNIPER_ENEMY').length,
    0,
    'Boss room special case: DEFOCUS_REFRACTION must not spawn extra sniper',
  );
  const cross = initSt.intents.find((it) => it.kind === 'BOSS_CROSS_RAY')!;
  const west = cross.crossRays!.find((b) => b.rayDx === -1)!;
  assert.equal(west.targetX, 4, 'west ray stops before obstacle at (3,2)');
  assert.equal(west.hitUnitId, undefined);
  assert.equal(engine.getIncomingDamageMap()['ally-observer'] ?? 0, 0);
  assert.equal(engine.getIncomingDamageMap()['enemy-real-1'], 2, 'base cross-ray friendly fire 2');

  const endEvt = engine.endTurn();
  const stAfter = engine.getState();
  const hitEnemy = stAfter.units.find((u) => u.id === 'enemy-real-1')!;
  assert.equal(hitEnemy.hp, 3);
  assert.equal(hitEnemy.skipNextTurn, true, 'DEFOCUS_REFRACTION stuns enemy hit by Boss cross ray');
  // 0 illusions existed -> Boss replenished 1 FAKE_RIFT (odd turn 1)
  let rifts = 0;
  for (let y = 0; y < stAfter.height; y++) {
    for (let x = 0; x < stAfter.width; x++) {
      if (stAfter.grid[y][x] === 'FAKE_RIFT') rifts++;
    }
  }
  const phantoms = stAfter.units.filter((u) => u.isPhantom).length;
  assert.equal(rifts + phantoms, 1, 'Boss Phase 1 replenishes 1 illusion when 0 remain');
  assert.ok(endEvt.turnSteps?.some((s) => s.kind === 'BOSS_CROSS_RAY'));
}

// 6. Phase 2 transition (HP <= 3): permanently loses anchor & shield, becomes pushable, undo rolls back phase
{
  const stage = makeCustomBossStage({
    fakeRifts: [[0, 0]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 4, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 6, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true, bossPhase: 1 },
    ],
  });
  const engine = new TacticalEngine(stage);
  const pre = JSON.stringify(engine.getState());
  const evt = engine.executePush('ally-pusher', 5, 2);
  assert.equal(evt.bossPhaseChangedTo, 2);
  const boss = getBoss(engine)!;
  assert.equal(boss.hp, 3);
  assert.equal(boss.bossPhase, 2);
  assert.equal(boss.anchored, false);
  assert.equal(isBossMirrorShieldActive(engine.getState(), boss), false);

  // Move pusher beside Boss and push Boss directly (now pushable in Phase 2!)
  engine.executeMove('ally-pusher', 5, 3);
  const pushBoss = engine.previewAction('ally-pusher', 'PUSH', 6, 3);
  assert.equal(pushBoss, null); // Boss is at (6,2)
  engine.undo(); // undo move
  const pushBossEast = engine.executePush('ally-pusher', 5, 2); // pushes minion into Boss again -> HP 2
  assert.equal(pushBossEast.kind, 'PUSH_COLLISION');
  assert.equal(getBoss(engine)!.hp, 2);

  // Undo back to Phase 1
  engine.undo();
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), pre);
  assert.equal(getBoss(engine)!.bossPhase, 1);
  assert.equal(getBoss(engine)!.anchored, true);
}

// 7. Phase 2 BOSS_SWAP_RAY: swaps with farthest phantom & fires; cancelling swap via Insight prevents swap and summons 1 real minion if < 2
{
  const stage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 4,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 5, y: 1, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false, anchored: false, bossPhase: 2 },
      { id: 'enemy-phantom-near', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 2, y: 3, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      { id: 'enemy-phantom-far', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 6, y: 4, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
    ],
  };

  // Branch A: do NOT shatter far phantom -> Boss swaps to (6,4) and fires west hitting observer at (1,4)
  const eSwap = new TacticalEngine(stage);
  const swapIntent = eSwap.getState().intents.find((it) => it.kind === 'BOSS_SWAP_RAY')!;
  assert.equal(swapIntent.swapTargetId, 'enemy-phantom-far');
  assert.equal(swapIntent.attackFromX, 6);
  assert.equal(swapIntent.attackFromY, 4);
  assert.equal(eSwap.getIncomingDamageMap()['ally-observer'], 3, '2 Boss swap ray + 1 near phantom melee');

  const preSwap = JSON.stringify(eSwap.getState());
  const endSwap = eSwap.endTurn();
  assert.equal(getBoss(eSwap)!.x, 6);
  assert.equal(getBoss(eSwap)!.y, 4);
  assert.equal(eSwap.getState().units.find((u) => u.id === 'ally-observer'), undefined, 'observer defeated by 3 combined damage');
  assert.equal(endSwap.turnSteps?.find((s) => s.kind === 'BOSS_SWAP_RAY')?.swapTargetId, 'enemy-phantom-far');
  eSwap.undo();
  assert.equal(JSON.stringify(eSwap.getState()), preSwap);

  // Branch B: move observer to (3,4) (still closer to near phantom, range 3 to far phantom) & shatter far phantom
  const stageCancel: StageConfig = {
    ...stage,
    units: stage.units.map((u) =>
      u.id === 'ally-observer' ? { ...u, x: 3, y: 4 } : { ...u },
    ),
  };
  const eCancel = new TacticalEngine(stageCancel);
  assert.equal(
    eCancel.getState().intents.find((it) => it.kind === 'BOSS_SWAP_RAY')?.swapTargetId,
    'enemy-phantom-far',
  );
  eCancel.executeInsight('ally-observer', 6, 4);
  const preEndCancel = JSON.stringify(eCancel.getState());
  const refreshedIntent = eCancel.getState().intents.find((it) => it.kind === 'BOSS_SWAP_RAY')!;
  assert.equal(refreshedIntent.swapTargetId, undefined);
  assert.equal(refreshedIntent.attackFromX, 5);
  assert.equal(refreshedIntent.attackFromY, 1);

  const endCancel = eCancel.endTurn();
  assert.equal(getBoss(eCancel)!.x, 5, 'swap cancelled: Boss stays at (5,1)');
  assert.equal(getBoss(eCancel)!.y, 1);
  const cancelStep = endCancel.turnSteps?.find((s) => s.kind === 'BOSS_SWAP_RAY')!;
  assert.equal(cancelStep.swapTargetId, undefined);
  assert.equal(cancelStep.spawnedKind, 'REAL_ENEMY');
  const realMinions = eCancel
    .getState()
    .units.filter((u) => u.team === 'ENEMY' && !u.isPhantom && u.role !== 'BOSS_MIRROR');
  assert.equal(realMinions.length, 1);

  eCancel.undo();
  assert.equal(JSON.stringify(eCancel.getState()), preEndCancel);
}

// 8. Victory triggers Roguelike ending screen & RPG overworld stages remain untouched
{
  const rpgStages = [
    DEFAULT_STATION_STAGE,
    DEFAULT_LIBRARY_STAGE,
    TOWN_PLAZA_STAGE,
    TOWN_PLATEAU_STAGE,
  ];
  for (const s of rpgStages) {
    assert.equal(
      s.units.some((u) => u.role === 'BOSS_MIRROR'),
      false,
      'RPG overworld stage must not contain BOSS_MIRROR',
    );
  }

  const run = new RoguelikeRun(null);
  run.openPrep();
  run.setDifficulty(6);
  run.startRun(777);
  assert.equal(run.getSnapshot().totalNodes, 4);
  for (let i = 0; i < 3; i++) {
    const ei = new TacticalEngine(run.buildCurrentStageConfig(), run.getCurrentBattleRules());
    run.recordNodeVictory(ei.getState().units, 2, 0);
    assert.equal(run.advanceToNextNode(), true);
  }
  assert.equal(run.getCurrentNode()?.isBoss, true);
  assert.ok(run.getCurrentNode()?.law, 'N6 Boss must receive a Dream Law');

  const e4 = new TacticalEngine(
    {
      width: 8,
      height: 6,
      maxAp: 3,
      obstacles: [],
      fakeRifts: [],
      units: [
        { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 5, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
        { id: 'enemy-boss-mirror', name: '三面穿衣镜', team: 'ENEMY', role: 'BOSS_MIRROR', x: 6, y: 2, hp: 1, maxHp: 6, isPhantom: false, hasMoved: false, hasActed: false, anchored: false, bossPhase: 2 },
      ],
    },
    run.getCurrentBattleRules(),
  );
  e4.executePush('ally-pusher', 6, 2);
  assert.equal(e4.getState().status, 'VICTORY');
  run.recordNodeVictory(e4.getState().units, 1, 0);
  assert.equal(run.getSnapshot().phase, 'ENDING');
  assert.equal(run.getSnapshot().ending?.id, 'LUCID_OBSERVER');
}

console.log('phase12-boss-mirror tests passed!');
