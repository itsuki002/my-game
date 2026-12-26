import assert from 'node:assert/strict';
import {
  OBSERVER_PERSONAS,
  PUSHER_PERSONAS,
  RoguelikeRun,
} from '../src/logic/RoguelikeRun.ts';
import { MAX_SKILL_USES, TacticalEngine } from '../src/logic/TacticalEngine.ts';
import type { StageConfig } from '../src/logic/types.ts';

function makeBaseStage(): StageConfig {
  return {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [[6, 0]],
    units: [
      {
        id: 'ally-observer',
        name: '观测者',
        team: 'ALLY',
        role: 'OBSERVER',
        x: 0,
        y: 0,
        hp: 3,
        maxHp: 3,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'ally-pusher',
        name: '行者',
        team: 'ALLY',
        role: 'PUSHER',
        x: 2,
        y: 3,
        hp: 3,
        maxHp: 3,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-1',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'REAL_ENEMY',
        x: 4,
        y: 3,
        hp: 4,
        maxHp: 4,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-2',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'REAL_ENEMY',
        x: 3,
        y: 3,
        hp: 4,
        maxHp: 4,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-anchor',
        name: '倒走落地钟',
        team: 'ENEMY',
        role: 'ANCHOR_ENEMY',
        x: 6,
        y: 1,
        hp: 4,
        maxHp: 4,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
        anchored: true,
      },
      {
        id: 'enemy-phantom',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'PHANTOM_ENEMY',
        x: 7,
        y: 5,
        hp: 2,
        maxHp: 2,
        isPhantom: true,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-adj-phantom',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'REAL_ENEMY',
        x: 6,
        y: 5,
        hp: 3,
        maxHp: 3,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
    ],
  };
}

// 1. Free 0 AP movement (even at ap === 0) & 2/2 skill uses double-cast + endTurn reset + undo/reset
{
  const st = makeBaseStage();
  st.maxAp = 2;
  const engine = new TacticalEngine(st);
  const initialJson = JSON.stringify(engine.getState());

  assert.equal(engine.getSkillUsesLeft('ally-pusher'), MAX_SKILL_USES);
  assert.equal(engine.getMaxSkillUses('ally-pusher'), 2);
  assert.equal(engine.getMovesLeft('ally-pusher'), 1);
  assert.equal(engine.getMaxMoves('ally-pusher'), 1);
  assert.equal(engine.canMoveForFree('ally-pusher'), true);

  // Double-cast PUSH (ap: 2 -> 1 -> 0, skillUsesLeft: 2 -> 1 -> 0)
  const p1 = engine.executePush('ally-pusher', 3, 3);
  assert.equal(p1.kind, 'PUSH_COLLISION');
  assert.equal(engine.getState().ap, 1);
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 1);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-pusher')?.hasActed,
    false,
    'hasActed remains false while 1 skill use remains',
  );

  const p2 = engine.executePush('ally-pusher', 3, 3);
  assert.equal(p2.kind, 'PUSH_COLLISION');
  assert.equal(engine.getState().ap, 0);
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 0);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-pusher')?.hasActed,
    true,
    'hasActed flips true when skill uses hit 0',
  );
  // 3rd push rejected
  assert.equal(engine.executePush('ally-pusher', 3, 3).kind, 'INVALID');

  // Even at ap === 0, MOVE is still FREE and usable!
  assert.equal(engine.getState().ap, 0);
  assert.ok(engine.getValidTargets('ally-pusher', 'MOVE').length > 0);
  const mv = engine.executeMove('ally-pusher', 1, 3);
  assert.equal(mv.kind, 'MOVE');
  assert.equal(engine.getState().ap, 0);
  assert.equal(engine.getMovesLeft('ally-pusher'), 0);
  assert.equal(engine.getValidTargets('ally-pusher', 'MOVE').length, 0);

  // Undo restores move, skillUsesLeft, and AP precisely
  engine.undo();
  assert.equal(engine.getMovesLeft('ally-pusher'), 1);
  engine.undo();
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 1);
  assert.equal(engine.getState().ap, 1);
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), initialJson);

  // Spend again and endTurn -> resets movesLeft (1/1) and skillUsesLeft (2/2)
  engine.executePush('ally-pusher', 3, 3);
  engine.executeMove('ally-pusher', 1, 3);
  engine.endTurn();
  assert.equal(engine.getMovesLeft('ally-pusher'), 1);
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 2);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-pusher')?.hasMoved,
    false,
  );
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-pusher')?.hasActed,
    false,
  );

  // Reset returns to initial snapshot
  engine.reset();
  assert.equal(JSON.stringify(engine.getState()), initialJson);
}

// 2. CONDUCTOR persona: name, move range = 1, 2-tile straight PUSH & PULL sharing 2/2 uses, PULL collision/anchor/self-stop
{
  assert.equal(PUSHER_PERSONAS.length, 2);
  const st = makeBaseStage();
  st.units = [
    {
      id: 'ally-observer',
      name: '观测者',
      team: 'ALLY',
      role: 'OBSERVER',
      x: 0,
      y: 0,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'ally-pusher',
      name: '行者',
      team: 'ALLY',
      role: 'PUSHER',
      x: 2,
      y: 3,
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-far',
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'REAL_ENEMY',
      x: 4,
      y: 3, // distance 2 east of Conductor (2,3)
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-mid-anchor',
      name: '倒走落地钟',
      team: 'ENEMY',
      role: 'ANCHOR_ENEMY',
      x: 3,
      y: 3, // distance 1 east of Conductor (2,3)
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
      anchored: true,
    },
  ];
  const engine = new TacticalEngine(st, {
    shards: [],
    depths: [],
    pusherPersona: 'CONDUCTOR',
    observerPersona: 'DEFAULT',
  });

  // Renamed unit & move range fixed to 1
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-pusher')?.name,
    '末班列车员',
  );
  assert.equal(engine.getMoveRangeForUnit('ally-pusher'), 1);
  assert.deepEqual(engine.getSkillsForUnit('ally-pusher'), ['MOVE', 'PUSH', 'PULL']);
  assert.equal(engine.getPushPullRange('ally-pusher'), 2);

  // Pull enemy-far (4,3) west into anchored enemy-mid-anchor (3,3) -> collision & anchor shatter!
  const beforePullCollision = JSON.stringify(engine.getState());
  const pullPrev = engine.previewAction('ally-pusher', 'PULL', 4, 3);
  assert.ok(pullPrev?.pushResult);
  assert.equal(pullPrev.pushResult.collided, true);
  assert.equal(pullPrev.pushResult.breaksAnchor, true);
  assert.equal(pullPrev.pushResult.totalDamage, 2);
  const pullEvt = engine.executePull('ally-pusher', 4, 3);
  assert.equal(pullEvt.kind, 'PUSH_COLLISION');
  assert.equal(pullEvt.brokeAnchor, true);
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-far')?.hp, 2);
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-mid-anchor')?.hp, 3);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'enemy-mid-anchor')?.anchored,
    false,
  );
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 1);

  // Now share remaining 1 skill use with 2-tile PUSH on (4,3) -> pushes east to (5,3)
  const pushEvt = engine.executePush('ally-pusher', 4, 3);
  assert.equal(pushEvt.kind, 'PUSH_HIT');
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-far')?.x, 5);
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 0);
  // Both PUSH and PULL share the 2/2 pool
  assert.equal(engine.executePull('ally-pusher', 3, 3).kind, 'INVALID');

  // Undo back to before pull collision
  engine.undo();
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), beforePullCollision);

  // Anchored enemy directly pulled takes 1 dmg without moving
  const ancPull = engine.executePull('ally-pusher', 3, 3);
  assert.equal(ancPull.kind, 'PUSH_HIT');
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-mid-anchor')?.x, 3);
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-mid-anchor')?.hp, 3);

  // Pulling an adjacent unanchored enemy stops cleanly before the Conductor with ZERO self-harm
  const soloSt = makeBaseStage();
  soloSt.units = [
    {
      id: 'ally-observer',
      name: '观测者',
      team: 'ALLY',
      role: 'OBSERVER',
      x: 0,
      y: 0,
      hp: 3,
      maxHp: 3,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'ally-pusher',
      name: '行者',
      team: 'ALLY',
      role: 'PUSHER',
      x: 2,
      y: 3,
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
    {
      id: 'enemy-adj',
      name: '徘徊空风衣',
      team: 'ENEMY',
      role: 'REAL_ENEMY',
      x: 3,
      y: 3,
      hp: 4,
      maxHp: 4,
      isPhantom: false,
      hasMoved: false,
      hasActed: false,
    },
  ];
  const solo = new TacticalEngine(soloSt, {
    shards: [],
    depths: [],
    pusherPersona: 'CONDUCTOR',
  });
  const selfStopPrev = solo.previewAction('ally-pusher', 'PULL', 3, 3);
  assert.equal(selfStopPrev?.pushResult?.collided, false);
  assert.equal(selfStopPrev?.pushResult?.blockedNoDamage, true);
  assert.equal(selfStopPrev?.pushResult?.totalDamage, 1);
  const selfStopEvt = solo.executePull('ally-pusher', 3, 3);
  assert.equal(selfStopEvt.kind, 'PUSH_HIT');
  assert.equal(solo.getState().units.find((u) => u.id === 'ally-pusher')?.hp, 4);
  assert.equal(solo.getState().units.find((u) => u.id === 'enemy-adj')?.x, 3);
  assert.equal(solo.getState().units.find((u) => u.id === 'enemy-adj')?.hp, 3);
  assert.match(selfStopEvt.message ?? '', /列车员前/);
}

// 3. ASTRAL_LIBRARIAN persona: name, infinite-range INSIGHT, rift/phantom splash unfocused, 2 AP cost on real enemy
{
  assert.equal(OBSERVER_PERSONAS.length, 2);
  const engine = new TacticalEngine(makeBaseStage(), {
    shards: [],
    depths: [],
    pusherPersona: 'DEFAULT',
    observerPersona: 'ASTRAL_LIBRARIAN',
  });
  const initJson = JSON.stringify(engine.getState());

  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-observer')?.name,
    '星象司书',
  );
  assert.equal(engine.getInsightRange(), 14);
  assert.equal(engine.getInsightRealApCost(), 2);

  // Far FAKE_RIFT at (6,0) is dist 6 from (0,0) -> reachable! Splashes unfocused onto enemy-anchor (6,1)!
  const riftPrev = engine.previewAction('ally-observer', 'INSIGHT', 6, 0);
  assert.equal(riftPrev?.previewTone, 'free');
  assert.match(riftPrev?.label ?? '', /相邻敌挂失焦易伤/);
  const riftEvt = engine.executeInsight('ally-observer', 6, 0);
  assert.equal(riftEvt.kind, 'INSIGHT_RIFT');
  assert.equal(riftEvt.apGained, 1);
  assert.match(riftEvt.message ?? '', /星图溅射/);
  assert.equal(engine.getState().ap, 4);
  assert.equal(riftEvt.unfocusedSplashHits?.length, 1);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'enemy-anchor')?.unfocused,
    true,
  );
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 2);

  // Far PHANTOM_ENEMY at (7,5) is dist 12 from (0,0) -> reachable! Splashes unfocused onto enemy-adj-phantom (6,5)!
  const phEvt = engine.executeInsight('ally-observer', 7, 5);
  assert.equal(phEvt.kind, 'INSIGHT_PHANTOM');
  assert.equal(phEvt.apGained, 1);
  assert.equal(engine.getState().ap, 5);
  assert.equal(phEvt.unfocusedSplashHits?.length, 1);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'enemy-adj-phantom')?.unfocused,
    true,
  );

  // Undo both restores unfocused flags and phantom/rift cleanly
  engine.undo();
  assert.equal(
    engine.getState().units.find((u) => u.id === 'enemy-adj-phantom')?.unfocused,
    undefined,
  );
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), initJson);

  // Real-enemy INSIGHT costs 2 AP (ap: 3 -> 1) and consumes 1 skill use (2 -> 1)
  const realPrev = engine.previewAction('ally-observer', 'INSIGHT', 6, 1);
  assert.equal(realPrev?.apCost, 2);
  assert.match(realPrev?.label ?? '', /消耗 2 AP/);
  const realEvt = engine.executeInsight('ally-observer', 6, 1);
  assert.equal(realEvt.kind, 'INSIGHT_REAL');
  assert.equal(engine.getState().ap, 1);
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 1);

  // At ap === 1, real enemy is no longer targetable because Astral Librarian requires 2 AP!
  const targetsAt1 = engine.getValidTargets('ally-observer', 'INSIGHT');
  assert.equal(
    targetsAt1.some((p) => p.x === 6 && p.y === 5),
    false,
    'real enemy must require 2 AP for Astral Librarian',
  );
  const failAt1 = engine.executeInsight('ally-observer', 6, 5);
  assert.equal(failAt1.kind, 'INVALID');
  assert.match(failAt1.message ?? '', /2 AP/);
}

// 4. RoguelikeRun persona state, renaming, rule forwarding, persistence across restarts, & RPG isolation
{
  const run = new RoguelikeRun();
  run.openPrep();
  assert.equal(run.getSnapshot().pusherPersona, 'DEFAULT');
  assert.equal(run.getSnapshot().observerPersona, 'DEFAULT');
  run.setPusherPersona('CONDUCTOR');
  run.setObserverPersona('ASTRAL_LIBRARIAN');
  assert.equal(run.getSnapshot().pusherPersona, 'CONDUCTOR');
  assert.equal(run.getSnapshot().observerPersona, 'ASTRAL_LIBRARIAN');

  run.startRun(7);
  // Cannot mutate persona mid-battle
  run.setPusherPersona('DEFAULT');
  assert.equal(run.getSnapshot().pusherPersona, 'CONDUCTOR');

  const stage = run.buildCurrentStageConfig();
  assert.equal(stage.units.find((u) => u.id === 'ally-pusher')?.name, '末班列车员');
  assert.equal(stage.units.find((u) => u.id === 'ally-observer')?.name, '星象司书');
  const rules = run.getCurrentBattleRules();
  assert.equal(rules.pusherPersona, 'CONDUCTOR');
  assert.equal(rules.observerPersona, 'ASTRAL_LIBRARIAN');

  // Restart keeps chosen personas
  run.restartRun(9);
  assert.equal(run.getSnapshot().pusherPersona, 'CONDUCTOR');
  assert.equal(run.getSnapshot().observerPersona, 'ASTRAL_LIBRARIAN');

  // RPG mode TacticalEngine (no rules) stays strictly default
  const rpg = new TacticalEngine(makeBaseStage());
  assert.equal(rpg.getState().units.find((u) => u.id === 'ally-pusher')?.name, '行者');
  assert.equal(rpg.getState().units.find((u) => u.id === 'ally-observer')?.name, '观测者');
  assert.equal(rpg.getMoveRangeForUnit('ally-pusher'), 3);
  assert.equal(rpg.getInsightRange(), 3);
  assert.equal(rpg.getInsightRealApCost(), 1);
  assert.deepEqual(rpg.getSkillsForUnit('ally-pusher'), ['MOVE', 'PUSH']);
}

console.log('OK: all Phase 11 free move, 2x skill uses, and Dream Persona tests passed');
