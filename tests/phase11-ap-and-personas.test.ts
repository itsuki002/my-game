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
  );

  const p2 = engine.executePush('ally-pusher', 3, 3);
  assert.equal(p2.kind, 'PUSH_COLLISION');
  assert.equal(engine.getState().ap, 0);
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 0);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-pusher')?.hasActed,
    true,
  );
  assert.equal(engine.executePush('ally-pusher', 3, 3).kind, 'INVALID');

  // Even at ap === 0, MOVE is still FREE and usable
  assert.ok(engine.getValidTargets('ally-pusher', 'MOVE').length > 0);
  const mv = engine.executeMove('ally-pusher', 1, 3);
  assert.equal(mv.kind, 'MOVE');
  assert.equal(engine.getState().ap, 0);
  assert.equal(engine.getMovesLeft('ally-pusher'), 0);

  engine.undo();
  assert.equal(engine.getMovesLeft('ally-pusher'), 1);
  engine.undo();
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 1);
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), initialJson);

  engine.executePush('ally-pusher', 3, 3);
  engine.executeMove('ally-pusher', 1, 3);
  engine.endTurn();
  assert.equal(engine.getMovesLeft('ally-pusher'), 1);
  assert.equal(engine.getSkillUsesLeft('ally-pusher'), 2);

  engine.reset();
  assert.equal(JSON.stringify(engine.getState()), initialJson);
}

// 2. Phase 11.5 CONDUCTOR: move 2, maxHp 2/2, grapple leap onto obstacle & anchored clock, push recoil + safe stop + undo
{
  assert.equal(PUSHER_PERSONAS.length, 2);
  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 4,
    obstacles: [[4, 3]], // grapple anchor east of (2,3)
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 3, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-anchor', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 2, y: 5, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
      { id: 'enemy-far', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 1, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const engine = new TacticalEngine(st, {
    shards: [],
    depths: [],
    pusherPersona: 'CONDUCTOR',
    observerPersona: 'DEFAULT',
  });
  const initJson = JSON.stringify(engine.getState());
  const cond = engine.getState().units.find((u) => u.id === 'ally-pusher')!;
  assert.equal(cond.name, '末班列车员');
  assert.equal(cond.maxHp, 2);
  assert.equal(cond.hp, 2);
  assert.equal(engine.getMoveRangeForUnit('ally-pusher'), 2);
  assert.equal(engine.getPushPullRange('ally-pusher'), 2);
  assert.deepEqual(engine.getSkillsForUnit('ally-pusher'), ['MOVE', 'PUSH', 'PULL']);

  // Grapple leap onto obstacle (4,3) -> lands at (3,3)
  const pullTargets = engine.getValidTargets('ally-pusher', 'PULL');
  assert.ok(pullTargets.some((p) => p.x === 4 && p.y === 3), 'obstacle at dist 2 must be grapple-targetable');
  assert.ok(pullTargets.some((p) => p.x === 2 && p.y === 5), 'anchored clock at dist 2 must be grapple-targetable');
  const obsPrev = engine.previewAction('ally-pusher', 'PULL', 4, 3);
  assert.equal(obsPrev?.pushResult?.grappleLeap, true);
  assert.equal(obsPrev?.pushResult?.actorMoveToX, 3);
  assert.equal(obsPrev?.pushResult?.actorMoveToY, 3);
  assert.match(obsPrev?.label ?? '', /消耗 1 AP · 借力跃迁至目标身前/);
  const obsEvt = engine.executePull('ally-pusher', 4, 3);
  assert.equal(obsEvt.kind, 'GRAPPLE_LEAP');
  assert.equal(engine.getState().units.find((u) => u.id === 'ally-pusher')?.x, 3);
  assert.equal(engine.getState().units.find((u) => u.id === 'ally-pusher')?.y, 3);
  assert.equal(engine.getState().ap, 3);
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), initJson);

  // Grapple leap onto anchored clock (2,5) -> lands at (2,4) with zero damage to clock
  const ancPrev = engine.previewAction('ally-pusher', 'PULL', 2, 5);
  assert.equal(ancPrev?.pushResult?.grappleLeap, true);
  assert.equal(ancPrev?.pushResult?.actorMoveToX, 2);
  assert.equal(ancPrev?.pushResult?.actorMoveToY, 4);
  const ancEvt = engine.executePull('ally-pusher', 2, 5);
  assert.equal(ancEvt.kind, 'GRAPPLE_LEAP');
  assert.equal(engine.getState().units.find((u) => u.id === 'ally-pusher')?.y, 4);
  assert.equal(engine.getState().units.find((u) => u.id === 'enemy-anchor')?.hp, 4);
  engine.undo();

  // Blocked midpoint prevents obstacle grapple
  const blockedMidSt: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [[4, 3]],
    fakeRifts: [[3, 3]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 3, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 7, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const blockedMidEng = new TacticalEngine(blockedMidSt, {
    shards: [],
    depths: [],
    pusherPersona: 'CONDUCTOR',
  });
  assert.equal(blockedMidEng.previewAction('ally-pusher', 'PULL', 4, 3), null);

  // PUSH recoil: slides Conductor back 1 tile opposite push direction & rolls back on undo
  const recoilSt: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [[0, 3]], // will block a second recoil at (1,3)
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 3, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-target', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 3, y: 3, hp: 5, maxHp: 5, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const recEng = new TacticalEngine(recoilSt, {
    shards: [],
    depths: [],
    pusherPersona: 'CONDUCTOR',
  });
  const prePush = JSON.stringify(recEng.getState());
  const pushPrev = recEng.previewAction('ally-pusher', 'PUSH', 3, 3);
  assert.equal(pushPrev?.pushResult?.recoilX, 1);
  assert.equal(pushPrev?.pushResult?.recoilY, 3);
  assert.equal(pushPrev?.pushResult?.recoilBlocked, false);
  assert.match(pushPrev?.label ?? '', /自身后坐滑退至 \(1, 3\)/);
  const pushEvt = recEng.executePush('ally-pusher', 3, 3);
  assert.equal(pushEvt.kind, 'PUSH_HIT');
  assert.deepEqual(pushEvt.recoilTo, { x: 1, y: 3 });
  assert.equal(recEng.getState().units.find((u) => u.id === 'ally-pusher')?.x, 1);
  assert.equal(recEng.getState().units.find((u) => u.id === 'ally-pusher')?.hp, 2);
  recEng.undo();
  assert.equal(JSON.stringify(recEng.getState()), prePush);

  // Blocked recoil (obstacle at (0,3) behind Conductor at (1,3)): stays at (1,3) with 0 self-damage
  recEng.executeMove('ally-pusher', 1, 3);
  const blockedPrev = recEng.previewAction('ally-pusher', 'PUSH', 3, 3);
  assert.equal(blockedPrev?.pushResult?.recoilBlocked, true);
  assert.match(blockedPrev?.label ?? '', /后坐受阻（原地停留）/);
  const blockedEvt = recEng.executePush('ally-pusher', 3, 3);
  assert.equal(blockedEvt.recoilTo, undefined);
  assert.equal(recEng.getState().units.find((u) => u.id === 'ally-pusher')?.x, 1);
  assert.equal(recEng.getState().units.find((u) => u.id === 'ally-pusher')?.hp, 2);
}

// 3. Phase 11.5 ASTRAL_LIBRARIAN: cross-starlight LOS, no diagonals, 1 AP real cost, pull behind on shatter, 1 AP/turn refund cap
{
  assert.equal(OBSERVER_PERSONAS.length, 2);
  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [[3, 0]], // blocks north row ray past col 3
    fakeRifts: [
      [5, 0], // blocked from (0,0) by obstacle at (3,0)
      [0, 3], // clear south ray from (0,0), real enemy right behind at (0,4)
      [2, 0], // clear east ray from (0,0) -> 2nd shatter tests refund cap
    ],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 7, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-south-pull', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 0, y: 4, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-diag', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 1, y: 1, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      { id: 'enemy-anchor-no-pull', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 0, y: 5, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
    ],
  };
  const engine = new TacticalEngine(st, {
    shards: [],
    depths: [],
    pusherPersona: 'DEFAULT',
    observerPersona: 'ASTRAL_LIBRARIAN',
  });
  const initJson = JSON.stringify(engine.getState());
  assert.equal(engine.getState().units.find((u) => u.id === 'ally-observer')?.name, '星象司书');
  assert.equal(engine.getInsightRealApCost(), 1, 'Astral real-enemy Insight restored to 1 AP');

  // Diagonal target (1,1) rejected; obstacle-blocked rift (5,0) rejected; behind-unit anchored (0,5) rejected
  const targets = engine.getValidTargets('ally-observer', 'INSIGHT');
  const has = (x: number, y: number) => targets.some((p) => p.x === x && p.y === y);
  assert.equal(has(1, 1), false, 'diagonal phantom cannot be targeted');
  assert.equal(has(5, 0), false, 'rift behind obstacle cannot be targeted');
  assert.equal(has(0, 5), false, 'enemy behind real unit (0,4) cannot be targeted');
  assert.equal(has(0, 3), true, 'south rift on cross ray is targetable');
  assert.equal(has(0, 4), true, 'first real enemy behind rift is targetable through rift');
  assert.equal(has(2, 0), true, 'east rift before obstacle is targetable');

  // 1st shatter: FAKE_RIFT (0,3) -> +1 AP (3->4), insightApRefundedThisTurn 0->1, pulls enemy-south-pull (0,4 -> 0,3), NO unfocused
  const rift1Prev = engine.previewAction('ally-observer', 'INSIGHT', 0, 3);
  assert.equal(rift1Prev?.apRefund, 1);
  assert.deepEqual(rift1Prev?.astralPullFrom, { x: 0, y: 4 });
  assert.deepEqual(rift1Prev?.astralPullTo, { x: 0, y: 3 });
  assert.match(rift1Prev?.label ?? '', /顺势拉近/);
  const rift1Evt = engine.executeInsight('ally-observer', 0, 3);
  assert.equal(rift1Evt.kind, 'INSIGHT_RIFT');
  assert.equal(rift1Evt.apGained, 1);
  assert.deepEqual(rift1Evt.pulledUnitTo, { x: 0, y: 3 });
  assert.equal(engine.getState().ap, 4);
  assert.equal(engine.getState().insightApRefundedThisTurn, 1);
  const pulled = engine.getState().units.find((u) => u.id === 'enemy-south-pull')!;
  assert.deepEqual({ x: pulled.x, y: pulled.y }, { x: 0, y: 3 });
  assert.equal(Boolean(pulled.unfocused), false, 'Astral no longer applies unfocused splash');

  // 2nd shatter same turn: FAKE_RIFT (2,0) -> FREE, 0 skill uses consumed, but NO AP refund (cap reached!)
  const rift2Prev = engine.previewAction('ally-observer', 'INSIGHT', 2, 0);
  assert.equal(rift2Prev?.apRefund, 0);
  assert.match(rift2Prev?.label ?? '', /本回合回 AP 已达上限/);
  const rift2Evt = engine.executeInsight('ally-observer', 2, 0);
  assert.equal(rift2Evt.kind, 'INSIGHT_RIFT');
  assert.equal(rift2Evt.apGained, 0);
  assert.equal(engine.getState().ap, 4, '2nd shatter in same turn grants 0 AP');
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 2);

  // Undo both restores AP and insightApRefundedThisTurn precisely
  engine.undo();
  assert.equal(engine.getState().insightApRefundedThisTurn, 1);
  engine.undo();
  assert.equal(JSON.stringify(engine.getState()), initJson);
  assert.equal(engine.getState().insightApRefundedThisTurn, 0);

  // Re-shatter & endTurn resets insightApRefundedThisTurn to 0
  engine.executeInsight('ally-observer', 0, 3);
  assert.equal(engine.getState().insightApRefundedThisTurn, 1);
  engine.endTurn();
  assert.equal(engine.getState().insightApRefundedThisTurn, 0);

  // Shattering PHANTOM_ENEMY pulls unanchored real enemy behind it, ignores anchored clock
  const phSt: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-ph-1', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 3, y: 2, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      { id: 'enemy-behind-real', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 4, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-ph-2', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 0, y: 4, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      { id: 'enemy-behind-anchor', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 0, y: 5, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
    ],
  };
  const phEng = new TacticalEngine(phSt, {
    shards: [],
    depths: [],
    observerPersona: 'ASTRAL_LIBRARIAN',
  });
  const ph1 = phEng.executeInsight('ally-observer', 3, 2);
  assert.equal(ph1.kind, 'INSIGHT_PHANTOM');
  assert.deepEqual(ph1.pulledUnitTo, { x: 3, y: 2 });
  assert.equal(phEng.getState().units.find((u) => u.id === 'enemy-behind-real')?.x, 3);

  const ph2 = phEng.executeInsight('ally-observer', 0, 4);
  assert.equal(ph2.kind, 'INSIGHT_PHANTOM');
  assert.equal(ph2.pulledUnitTo, undefined, 'anchored enemy must not be pulled');
  assert.equal(phEng.getState().units.find((u) => u.id === 'enemy-behind-anchor')?.y, 5);
  assert.equal(ph2.apGained, 0, '2nd phantom shatter same turn hits refund cap');

  // Real enemy costs 1 AP (not 2)
  phEng.reset();
  const realEvt = phEng.executeInsight('ally-observer', 4, 2);
  assert.equal(realEvt.kind, 'INSIGHT_REAL');
  assert.equal(phEng.getState().ap, 2);
}

// 4. Anti-camping AI: Sniper blocked by obstacle repositions 1 step; Weaver boxed in corner repositions toward center
{
  const sniperBlockedStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [
      [5, 2], // blocks sniper (6,2) firing west toward observer (1,2)
    ],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-sniper', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 6, y: 2, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const sEng = new TacticalEngine(sniperBlockedStage);
  const sIntent = sEng.getState().intents.find((i) => i.enemyId === 'enemy-sniper')!;
  assert.equal(sIntent.kind, 'REPOSITION');
  assert.equal(sIntent.damage, 0);
  assert.equal(sIntent.movePath.length, 1);
  const endEvt = sEng.endTurn();
  const movedStep = endEvt.turnSteps?.find((s) => s.enemyId === 'enemy-sniper');
  assert.equal(movedStep?.kind, 'REPOSITION');
  const sniperAfter = sEng.getState().units.find((u) => u.id === 'enemy-sniper')!;
  assert.ok(sniperAfter.x !== 6 || sniperAfter.y !== 2, 'sniper actually repositioned out of dead zone');

  // Unobstructed sniper still fires SNIPER_RAY
  const sniperClearStage: StageConfig = {
    ...sniperBlockedStage,
    obstacles: [],
  };
  const cEng = new TacticalEngine(sniperClearStage);
  assert.equal(cEng.getState().intents.find((i) => i.enemyId === 'enemy-sniper')?.kind, 'SNIPER_RAY');

  // Weaver boxed with rift cap=3 & phantom cap=2 (no valid local spawn anywhere) repositions 1 step toward center
  const cappedWeaverStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [[0, 0], [1, 0], [2, 0]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-weaver', name: '晴空滴雨伞', team: 'ENEMY', role: 'WEAVER_ENEMY', x: 7, y: 0, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-ph-a', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 0, y: 1, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      { id: 'enemy-ph-b', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 1, y: 1, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
    ],
  };
  const wEng = new TacticalEngine(cappedWeaverStage);
  const wIntent = wEng.getState().intents.find((i) => i.enemyId === 'enemy-weaver')!;
  assert.equal(wIntent.kind, 'REPOSITION');
  assert.equal(wIntent.movePath.length, 1);
  assert.ok(wIntent.targetX < 7 || wIntent.targetY > 0, 'weaver steps closer to board center');
}

// 5. RoguelikeRun persona HP/rules/metadata & RPG isolation
{
  const run = new RoguelikeRun();
  run.openPrep();
  run.setPusherPersona('CONDUCTOR');
  run.setObserverPersona('ASTRAL_LIBRARIAN');
  run.startRun(7);
  const stage = run.buildCurrentStageConfig();
  assert.equal(stage.units.find((u) => u.id === 'ally-pusher')?.name, '末班列车员');
  assert.equal(stage.units.find((u) => u.id === 'ally-pusher')?.maxHp, 2);
  assert.equal(stage.units.find((u) => u.id === 'ally-pusher')?.hp, 2);
  assert.equal(stage.units.find((u) => u.id === 'ally-observer')?.name, '星象司书');
  assert.match(PUSHER_PERSONAS[1].gain, /借力跃迁/);
  assert.match(PUSHER_PERSONAS[1].debuff, /2\/2/);
  assert.match(OBSERVER_PERSONAS[1].gain, /十字星轨/);
  assert.match(OBSERVER_PERSONAS[1].debuff, /最多回复 1 点 AP/);

  const rpg = new TacticalEngine(makeBaseStage());
  assert.equal(rpg.getState().units.find((u) => u.id === 'ally-pusher')?.name, '行者');
  assert.equal(rpg.getState().units.find((u) => u.id === 'ally-pusher')?.maxHp, 3);
  assert.equal(rpg.getMoveRangeForUnit('ally-pusher'), 3);
  assert.equal(rpg.getInsightRealApCost(), 1);
  assert.deepEqual(rpg.getSkillsForUnit('ally-pusher'), ['MOVE', 'PUSH']);
}

console.log('OK: all Phase 11.5 persona rework and anti-camping AI tests passed');
