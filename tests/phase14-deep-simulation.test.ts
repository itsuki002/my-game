import assert from 'node:assert/strict';
import {
  BOSS_MIRROR_STAGE,
  DEEP_SIM_RECORD_KEY,
  DIFFICULTY_LEVELS,
  DIFFICULTY_MAP,
  FORMATION_POOLS,
  LIBRARY_LAYOUTS,
  RoguelikeRun,
  STATION_LAYOUTS,
  buildStageFromTemplate,
  type RoguelikeStorage,
} from '../src/logic/RoguelikeRun.ts';
import { TacticalEngine } from '../src/logic/TacticalEngine.ts';
import type { DifficultyLevel, StageConfig } from '../src/logic/types.ts';

function makeMockStorage(): RoguelikeStorage & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, val) => {
      data[key] = val;
    },
  };
}

function countRifts(engine: TacticalEngine): number {
  const st = engine.getState();
  let c = 0;
  for (let y = 0; y < st.height; y++) {
    for (let x = 0; x < st.width; x++) {
      if (st.grid[y][x] === 'FAKE_RIFT') c++;
    }
  }
  return c;
}

let testCasesPassed = 0;
function caseTest(_name: string, fn: () => void) {
  fn();
  testCasesPassed++;
}

// 1. N0 ~ N10 cumulative progression table, zero enemy stat bloat & record persistence
caseTest('N0-N10 table progression', () => {
  assert.equal(DIFFICULTY_LEVELS.length, 11);
  const expectedLengths = [3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5];
  const expectedApDelta = [1, 1, 0, 0, 0, 0, 0, 0, -1, -1, -1];
  const expectedTiers = [
    'BASIC', 'BASIC', 'BASIC', 'BASIC',
    'ADVANCED', 'ADVANCED', 'ADVANCED', 'ADVANCED', 'ADVANCED',
    'ELITE', 'ELITE',
  ];
  for (let d = 0 as DifficultyLevel; d <= 10; d = (d + 1) as DifficultyLevel) {
    const meta = DIFFICULTY_MAP[d];
    assert.equal(meta.totalNodes, expectedLengths[d], `N${d} totalNodes`);
    assert.equal(meta.turn1ApDelta, expectedApDelta[d], `N${d} turn1ApDelta`);
    assert.equal(meta.turn1MoveRangeBonus, d === 0 ? 1 : 0, `N${d} move bonus`);
    assert.equal(meta.formationTier, expectedTiers[d], `N${d} tier`);
    assert.equal(meta.n5MidlineRift, d >= 5, `N${d} n5MidlineRift`);
    assert.equal(meta.bossHasLaw, d >= 6, `N${d} bossHasLaw`);
    assert.equal(meta.bossExtraPhantom, d >= 10, `N${d} bossExtraPhantom`);
    assert.equal(meta.turn5EdgeRift, d >= 10, `N${d} turn5EdgeRift`);
  }
});

// 2. Zero enemy HP stat bloat across BASIC / ADVANCED / ELITE tiers
caseTest('Zero enemy stat bloat across tiers', () => {
  const expectedHp: Record<string, number> = {
    ANCHOR_ENEMY: 4,
    SNIPER_ENEMY: 2,
    WEAVER_ENEMY: 2,
    REAL_ENEMY: 2,
    PHANTOM_ENEMY: 2,
  };
  for (const tier of ['BASIC', 'ADVANCED', 'ELITE'] as const) {
    for (const form of FORMATION_POOLS[tier]) {
      const stage = buildStageFromTemplate(STATION_LAYOUTS[0], form);
      for (const u of stage.units) {
        if (u.team === 'ENEMY') {
          assert.equal(u.maxHp, expectedHp[u.role], `${form.id} ${u.role} HP bloat check`);
          assert.equal(u.hp, expectedHp[u.role]);
        }
      }
    }
  }
});

// 3. N0 Turn 1 +1 AP & +1 move range (reverts Turn 2); N1 +1 AP only; N2 standard 3 AP
caseTest('N0 N1 N2 opening bonuses', () => {
  const base = buildStageFromTemplate(STATION_LAYOUTS[0], FORMATION_POOLS.BASIC[0]);
  const e0 = new TacticalEngine(base, {
    difficulty: 0,
    turn1ApDelta: 1,
    turn1MoveRangeBonus: 1,
    seed: 1,
  });
  assert.equal(e0.getState().ap, 4);
  assert.equal(e0.getMoveRangeForUnit('ally-pusher'), 4);
  e0.endTurn();
  assert.equal(e0.getState().turn, 2);
  assert.equal(e0.getState().ap, 3);
  assert.equal(e0.getMoveRangeForUnit('ally-pusher'), 3);

  const e1 = new TacticalEngine(base, { difficulty: 1, turn1ApDelta: 1, turn1MoveRangeBonus: 0, seed: 1 });
  assert.equal(e1.getState().ap, 4);
  assert.equal(e1.getMoveRangeForUnit('ally-pusher'), 3);

  const e2 = new TacticalEngine(base, { difficulty: 2, turn1ApDelta: 0, turn1MoveRangeBonus: 0, seed: 1 });
  assert.equal(e2.getState().ap, 3);
});

// 4. Law coverage & non-repeating laws across multiple seeds for N0, N1, N6, N10
caseTest('Law coverage and uniqueness across seeds', () => {
  for (const seed of [1, 7, 42, 999, 20261229]) {
    const run0 = new RoguelikeRun(null);
    run0.openPrep();
    run0.setDifficulty(0);
    run0.startRun(seed);
    const r0 = run0.getSnapshot().route;
    assert.equal(r0[0].law, null);
    assert.ok(r0[1].law !== null);
    assert.equal(r0[2].law, null);

    const run1 = new RoguelikeRun(null);
    run1.openPrep();
    run1.setDifficulty(1);
    run1.startRun(seed);
    const r1 = run1.getSnapshot().route;
    assert.ok(r1[0].law && r1[1].law && r1[0].law !== r1[1].law);
    assert.equal(r1[2].law, null);

    const run10 = new RoguelikeRun(null);
    run10.openPrep();
    run10.setDifficulty(10);
    run10.startRun(seed);
    const r10 = run10.getSnapshot().route;
    assert.equal(r10.length, 5);
    const lawIds = r10.map((n) => n.law);
    assert.ok(lawIds.every((id) => id !== null));
    assert.equal(new Set(lawIds).size, 5, 'all 5 laws must be unique in a 5-node run');
    assert.equal(r10[4].isBoss, true);
  }
});

// 5. N5 midline rift preset, N10 Boss extra phantom & Turn 5+ outer-edge rift spawn + undo
caseTest('N5 midline rift and N10 boss phantom + turn 5 edge rift', () => {
  const normalStage = buildStageFromTemplate(STATION_LAYOUTS[0], FORMATION_POOLS.ADVANCED[0]);
  const baseRifts = normalStage.fakeRifts.length;
  const eN5 = new TacticalEngine(normalStage, { difficulty: 5, n5MidlineRift: true, seed: 5 });
  assert.equal(countRifts(eN5), baseRifts + 1);

  const eBossN10 = new TacticalEngine(BOSS_MIRROR_STAGE, {
    difficulty: 10,
    bossExtraPhantom: true,
    turn5EdgeRift: true,
    isBossNode: true,
    turn1ApDelta: -1,
    seed: 10,
  });
  assert.equal(eBossN10.getState().ap, 2);
  assert.ok(eBossN10.getState().units.some((u) => u.id === 'enemy-phantom-n10-1'));

  // Passive stage to cleanly observe Turn 5 edge rift spawn + exact undo rollback
  const stallStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 1, hp: 50, maxHp: 50, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 2, hp: 50, maxHp: 50, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-far', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 6, y: 4, hp: 10, maxHp: 10, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eStall = new TacticalEngine(stallStage, { difficulty: 10, turn5EdgeRift: true, seed: 77 });
  for (let t = 1; t < 4; t++) {
    eStall.endTurn();
    assert.equal(countRifts(eStall), 0, `no edge rift before turn 5 (now turn ${eStall.getState().turn})`);
  }
  const beforeT5 = JSON.stringify(eStall.getState());
  const t5Evt = eStall.endTurn();
  assert.equal(eStall.getState().turn, 5);
  assert.equal(countRifts(eStall), 1);
  assert.equal(t5Evt.spawnedRifts?.length, 1);
  const rc = t5Evt.spawnedRifts![0];
  assert.ok(rc.x === 0 || rc.x === 7 || rc.y === 0 || rc.y === 5, 'spawned rift must be on outer edge');

  eStall.undo();
  assert.equal(JSON.stringify(eStall.getState()), beforeT5);
  assert.equal(countRifts(eStall), 0);
});

// 6. All 5 Dream Laws (benefit + drawback + undo + edge cases)
caseTest('Law 1: OVERLOAD_INERTIA (dist +1, skill cap 1/1, Conductor grapple 3, Astral pull 2)', () => {
  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [[5, 2]],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 3, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const e = new TacticalEngine(st, { law: 'OVERLOAD_INERTIA', pusherPersona: 'CONDUCTOR', seed: 1 });
  assert.equal(e.getMaxSkillUses('ally-pusher'), 1);
  assert.equal(e.getSkillUsesLeft('ally-pusher'), 1);
  // Conductor can grapple obstacle at distance 3: (2,2) -> (5,2), landing at (4,2)? Here (3,2) has enemy so blocked; test clear line!
  const clearSt: StageConfig = {
    ...st,
    obstacles: [[5, 2]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 2, y: 3, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eClear = new TacticalEngine(clearSt, { law: 'OVERLOAD_INERTIA', pusherPersona: 'CONDUCTOR', seed: 1 });
  const grapplePrev = eClear.previewAction('ally-pusher', 'PULL', 5, 2);
  assert.equal(grapplePrev?.pushResult?.grappleLeap, true);
  assert.equal(grapplePrev?.pushResult?.actorMoveToX, 4);
  eClear.executePull('ally-pusher', 5, 2);
  assert.equal(eClear.getSkillUsesLeft('ally-pusher'), 0);

  // Astral pull 2 tiles behind shattered rift
  const astSt: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [[3, 2]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 0, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 4, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eAst = new TacticalEngine(astSt, { law: 'OVERLOAD_INERTIA', observerPersona: 'ASTRAL_LIBRARIAN', seed: 1 });
  const iEvt = eAst.executeInsight('ally-observer', 3, 2);
  assert.deepEqual(iEvt.pulledUnitTo, { x: 2, y: 2 });
  assert.equal(eAst.getState().units.find((u) => u.id === 'enemy-1')?.x, 2);
});

caseTest('Law 2: FRAGILE_RESONANCE (collision strips anchor + unfocused, base AP 2, N8 floor >= 1)', () => {
  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 3, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-anchor', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 4, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false, anchored: true },
    ],
  };
  const e = new TacticalEngine(st, { law: 'FRAGILE_RESONANCE', difficulty: 8, turn1ApDelta: -1, seed: 3 });
  assert.equal(e.getState().maxAp, 2);
  assert.equal(e.getState().ap, 1, 'N8 (-1) + FRAGILE_RESONANCE (base 2) must floor at 1 AP');
  const before = JSON.stringify(e.getState());
  const p = e.previewAction('ally-pusher', 'PUSH', 3, 2);
  assert.equal(p?.pushResult?.fragileResonance, true);
  e.executePush('ally-pusher', 3, 2);
  const anc = e.getState().units.find((u) => u.id === 'enemy-anchor')!;
  assert.equal(anc.anchored, false);
  assert.equal(anc.anchorSuppressedTurns, 1);
  assert.equal(anc.unfocused, true);
  e.undo();
  assert.equal(JSON.stringify(e.getState()), before);
});

caseTest('Law 3: AFTERGLOW_SPREAD (+2 phantoms, cascade, Astral 1 AP cap, move refresh)', () => {
  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 0, y: 5, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 7, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-ph-center', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 3, y: 2, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      { id: 'enemy-ph-n', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 3, y: 1, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
      { id: 'enemy-ph-e', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 4, y: 2, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
    ],
  };
  const e = new TacticalEngine(st, { law: 'AFTERGLOW_SPREAD', observerPersona: 'ASTRAL_LIBRARIAN', seed: 9 });
  assert.ok(e.getState().units.some((u) => u.id === 'enemy-phantom-law-1'));
  assert.ok(e.getState().units.some((u) => u.id === 'enemy-phantom-law-2'));
  e.executeMove('ally-observer', 2, 2);
  assert.equal(e.getMovesLeft('ally-observer'), 0);
  const before = JSON.stringify(e.getState());
  const evt = e.executeInsight('ally-observer', 3, 2);
  assert.equal(evt.kind, 'INSIGHT_PHANTOM');
  assert.ok((evt.cascadedPhantoms?.length ?? 0) >= 2);
  assert.equal(evt.apGained, 1, 'Astral Librarian stays capped at <= 1 AP refunded per turn');
  assert.equal(e.getState().insightApRefundedThisTurn, 1);
  assert.equal(evt.moveRefreshed, true);
  assert.equal(e.getMovesLeft('ally-observer'), 1);
  assert.equal(e.getState().units.some((u) => u.id === 'enemy-ph-n'), false);
  assert.equal(e.getState().units.some((u) => u.id === 'enemy-ph-e'), false);
  e.undo();
  assert.equal(JSON.stringify(e.getState()), before);
});

caseTest('Law 4: RIFT_MOMENTUM (walk/stop on rift, 0 AP displacement at 0 AP, cap <= 4 rifts with N5)', () => {
  const capStage = buildStageFromTemplate(STATION_LAYOUTS[0], FORMATION_POOLS.BASIC[0]); // 2 base rifts
  const eCap = new TacticalEngine(capStage, { law: 'RIFT_MOMENTUM', n5MidlineRift: true, seed: 4 });
  assert.ok(countRifts(eCap) <= 4, 'RIFT_MOMENTUM + N5 total rifts capped at <= 4');

  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 1,
    obstacles: [],
    fakeRifts: [[3, 2]],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 0, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 4, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const e = new TacticalEngine(st, { law: 'RIFT_MOMENTUM', seed: 12 });
  // Move pusher onto FAKE_RIFT (3,2)
  const mEvt = e.executeMove('ally-pusher', 3, 2);
  assert.equal(mEvt.kind, 'MOVE');
  assert.equal(e.getState().riftMomentumPrimed, true);
  assert.equal(e.getDisplacementApCost(), 0);
  // First push costs 0 AP (consumes momentum)
  const beforePush = JSON.stringify(e.getState());
  const pPrev = e.previewAction('ally-pusher', 'PUSH', 4, 2);
  assert.equal(pPrev?.apCost, 0);
  e.executePush('ally-pusher', 4, 2);
  assert.equal(e.getState().ap, 1);
  assert.equal(e.getState().riftMomentumConsumedThisTurn, true);
  assert.equal(e.getDisplacementApCost(), 1);
  e.undo();
  assert.equal(JSON.stringify(e.getState()), beforePush);
  assert.equal(e.getDisplacementApCost(), 0);
});

caseTest('Law 5: DEFOCUS_REFRACTION (normal +1 sniper & stun; Boss no extra sniper & ray stun)', () => {
  const normal = buildStageFromTemplate(STATION_LAYOUTS[0], FORMATION_POOLS.BASIC[0]);
  const baseSnipers = normal.units.filter((u) => u.role === 'SNIPER_ENEMY').length;
  const eNorm = new TacticalEngine(normal, { law: 'DEFOCUS_REFRACTION', isBossNode: false, seed: 2 });
  assert.equal(eNorm.getState().units.filter((u) => u.role === 'SNIPER_ENEMY').length, baseSnipers + 1);

  const eBoss = new TacticalEngine(BOSS_MIRROR_STAGE, { law: 'DEFOCUS_REFRACTION', isBossNode: true, seed: 2 });
  assert.equal(eBoss.getState().units.filter((u) => u.role === 'SNIPER_ENEMY').length, 0);

  // Sniper friendly fire strips anchor + sets skipNextTurn -> skips next turn then acts turn after
  const ffStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 2, hp: 5, maxHp: 5, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 4, y: 0, hp: 5, maxHp: 5, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-sniper', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 6, y: 2, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-anchor', name: '倒走落地钟', team: 'ENEMY', role: 'ANCHOR_ENEMY', x: 4, y: 1, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eFf = new TacticalEngine(ffStage, { law: 'DEFOCUS_REFRACTION', isBossNode: true, seed: 8 });
  // Push blocker south into (4,2), intercepting the sniper ray; re-anchor it to verify DEFOCUS strips anchor too
  eFf.executePush('ally-pusher', 4, 1);
  eFf.getState().units.find((u) => u.id === 'enemy-anchor')!.anchored = true;
  const preFf = JSON.stringify(eFf.getState());
  const end1 = eFf.endTurn();
  const sStep = end1.turnSteps?.find((s) => s.kind === 'SNIPER_RAY');
  assert.equal(sStep?.refractionStunned, true);
  const anc = eFf.getState().units.find((u) => u.id === 'enemy-anchor')!;
  assert.equal(anc.anchored, false);
  assert.equal(anc.skipNextTurn, true);
  assert.equal(eFf.getState().intents.some((i) => i.enemyId === 'enemy-anchor'), false);
  eFf.endTurn();
  assert.equal(eFf.getState().units.find((u) => u.id === 'enemy-anchor')?.skipNextTurn, false);
  eFf.undo();
  eFf.undo();
  assert.equal(JSON.stringify(eFf.getState()), preFf);
});

// 7. Echo Borrowing (「残响借形」) full symmetric lifecycle, fallback, anti-meat-shield & exact undo
caseTest('Echo Borrowing full symmetric lifecycle and undo', () => {
  // Hidden when both real allies alive
  const fullStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 3, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 5, y: 2, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eFull = new TacticalEngine(fullStage);
  assert.equal(eFull.getEchoSummonStatus().visible, false);

  // Case A: Pusher dies (Observer survives) -> summon Pusher Echo, free move + PUSH last enemy -> VICTORY
  const obsAlive: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 5, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-killer', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 1, y: 4, hp: 1, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eA = new TacticalEngine(obsAlive);
  eA.endTurn(); // enemy kills pusher!
  assert.equal(eA.getState().units.some((u) => u.id === 'ally-pusher'), false);
  const stA = eA.getEchoSummonStatus();
  assert.equal(stA.visible, true);
  assert.equal(stA.canSummon, true);
  assert.equal(stA.fallenName, '行者');

  const snapPreSummon = JSON.stringify(eA.getState());
  const sumEvt = eA.executeEchoSummon(2, 3);
  assert.equal(sumEvt.kind, 'ECHO_SUMMON');
  assert.equal(eA.getState().ap, 2);
  const echoId = sumEvt.echoSummonedUnitId!;
  // Cannot summon a second Echo while one is already active
  assert.equal(eA.getEchoSummonStatus().visible, false);

  const snapPreMove = JSON.stringify(eA.getState());
  const mvEvt = eA.executeMove(echoId, 1, 3);
  assert.equal(mvEvt.kind, 'MOVE');
  assert.equal(eA.getState().ap, 2, 'Echo move is free');

  // Test anti-meat-shield: un-acted Echo dissolves at START of endTurn BEFORE enemy acts
  const snapPreEnd = JSON.stringify(eA.getState());
  const endWithEcho = eA.endTurn();
  assert.equal(endWithEcho.echoDissolved, true);
  assert.equal(eA.getState().units.some((u) => u.id === echoId), false);
  eA.undo();
  assert.equal(JSON.stringify(eA.getState()), snapPreEnd);
  assert.equal(eA.getState().units.some((u) => u.id === echoId), true);

  // Move observer closer? No, enemy-killer is at (1,4) right beside Echo at (1,3)! Push kills it -> VICTORY
  const snapPreKill = JSON.stringify(eA.getState());
  const pEvt = eA.executePush(echoId, 1, 4);
  assert.equal(pEvt.echoDissolved, true);
  assert.equal(eA.getState().units.some((u) => u.id === echoId), false);
  assert.equal(eA.getState().status, 'VICTORY');

  // Exact undo rollback chain
  eA.undo();
  assert.equal(JSON.stringify(eA.getState()), snapPreKill);
  eA.undo();
  assert.equal(JSON.stringify(eA.getState()), snapPreMove);
  eA.undo();
  assert.equal(JSON.stringify(eA.getState()), snapPreSummon);

  // Case B: Observer dies (Pusher survives) -> summon Observer Echo, 8-neighbor fallback, NO_AP, NO_SPACE & survivor death DEFEAT
  const pusherAlive: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 1,
    obstacles: [[1, 2], [3, 2], [2, 1], [2, 3]], // all 4 orthogonal neighbors blocked!
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 7, y: 5, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 6, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eB = new TacticalEngine(pusherAlive);
  eB.endTurn(); // enemy kills observer
  const stB = eB.getEchoSummonStatus();
  assert.equal(stB.visible, true);
  assert.equal(stB.canSummon, true);
  assert.equal(stB.fallenName, '观测者');
  assert.ok(stB.targets.every((p) => Math.abs(p.x - 2) === 1 && Math.abs(p.y - 2) === 1), 'diagonal fallback');
  // Summon Observer Echo -> spends last AP (1 -> 0) -> Echo uses free INSIGHT -> dissolves -> NO_AP visible
  const eBSum = eB.executeEchoSummon(stB.targets[0].x, stB.targets[0].y);
  assert.equal(eB.getState().ap, 0);
  assert.ok(eBSum.echoSummonedUnitId);
  const eBAfterEnd = eB.endTurn(); // un-acted Echo dissolves, next turn AP refills to 1 -> can resummon!
  assert.equal(eBAfterEnd.echoDissolved, true);
  assert.equal(eB.getEchoSummonStatus().canSummon, true, 'unlimited resummon across turns');
  // Spend AP to 0 by summoning again, then verify NO_AP once dissolved
  const eBSum2 = eB.executeEchoSummon(eB.getEchoSummonTargets()[0].x, eB.getEchoSummonTargets()[0].y);
  assert.equal(eB.getState().ap, 0);
  assert.ok(eBSum2.echoSummonedUnitId);

  // Incoming damage map ignores Echo completely
  const diagFull: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 1,
    obstacles: [[1, 2], [3, 2], [2, 1], [2, 3], [1, 1], [3, 1], [1, 3], [3, 3]],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 7, y: 5, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 6, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eNoSpace = new TacticalEngine(diagFull);
  eNoSpace.endTurn();
  assert.equal(eNoSpace.getEchoSummonStatus().reason, 'NO_SPACE');

  // NO_AP reason when survivor has 0 AP left after a real action
  const noApStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 1,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 7, y: 5, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-adj', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 2, y: 3, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-killer', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 6, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eNoAp = new TacticalEngine(noApStage);
  eNoAp.endTurn();
  eNoAp.executePush('ally-pusher', 2, 3); // spends the single AP
  assert.equal(eNoAp.getEchoSummonStatus().visible, true);
  assert.equal(eNoAp.getEchoSummonStatus().canSummon, false);
  assert.equal(eNoAp.getEchoSummonStatus().reason, 'NO_AP');

  // Survivor death => immediate DEFEAT even while Echo is standing on the board
  const defeatStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 5, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 2, y: 2, hp: 2, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-1', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 0, y: 4, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-2', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 2, y: 3, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eDef = new TacticalEngine(defeatStage);
  eDef.endTurn(); // observer dies, pusher hp 2 -> 1
  assert.equal(eDef.getState().status, 'PLAYING');
  eDef.executeEchoSummon(3, 2); // summon Observer Echo
  assert.equal(eDef.getIncomingDamageMap()['ally-observer-echo'] ?? 0, 0, 'incoming damage ignores Echo');
  eDef.endTurn(); // Echo dissolves before enemy acts, enemy-2 kills pusher -> DEFEAT
  assert.equal(eDef.getState().status, 'DEFEAT');
});

// 7b. Echo never blocks Sniper ray telegraph or absorbs beam damage
caseTest('Echo does not block sniper ray telegraph or absorb beam', () => {
  const rayStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 5, hp: 1, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 3, y: 2, hp: 3, maxHp: 3, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-killer', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 0, y: 4, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-sniper', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 7, y: 2, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const eRay = new TacticalEngine(rayStage);
  eRay.endTurn(); // enemy-killer kills observer; sniper aims west at pusher (3,2)
  assert.equal(eRay.getState().units.some((u) => u.id === 'ally-observer'), false);
  const pusherNow = eRay.getState().units.find((u) => u.id === 'ally-pusher')!;
  const pusherHpBefore = pusherNow.hp;
  const sniperIntentBefore = eRay.getState().intents.find((i) => i.enemyId === 'enemy-sniper')!;
  assert.equal(sniperIntentBefore.hitUnitId, 'ally-pusher');

  // Summon Observer Echo directly between sniper and pusher at (4,2)
  const echoEvt = eRay.executeEchoSummon(4, 2);
  assert.equal(echoEvt.kind, 'ECHO_SUMMON');
  const sniperIntentAfter = eRay.getState().intents.find((i) => i.enemyId === 'enemy-sniper')!;
  assert.equal(
    sniperIntentAfter.hitUnitId,
    'ally-pusher',
    'sniper telegraph must pass through Echo and stay locked on surviving real ally',
  );
  assert.equal(eRay.getIncomingDamageMap()['ally-pusher'], 2);

  // endTurn dissolves Echo before ray fires -> surviving real ally takes full 2 damage
  const endEvt = eRay.endTurn();
  assert.equal(endEvt.echoDissolved, true);
  assert.equal(eRay.getState().units.some((u) => u.isEcho), false);
  const sniperStep = endEvt.turnSteps?.find((s) => s.kind === 'SNIPER_RAY');
  assert.equal(sniperStep?.hitUnitId, 'ally-pusher');
  assert.equal(sniperStep?.damageDealt, 2);
  const pusherAfter = eRay.getState().units.find((u) => u.id === 'ally-pusher');
  if (pusherHpBefore > 2) {
    assert.equal(pusherAfter?.hp, pusherHpBefore - 2);
  } else {
    assert.equal(pusherAfter, undefined);
    assert.equal(eRay.getState().status, 'DEFEAT');
  }
});

// 8. Record persistence (mock storage) without locking N0-N10
caseTest('highestClearedDifficulty persists without locking options', () => {
  const storage = makeMockStorage();
  const run = new RoguelikeRun(storage);
  run.openPrep();
  run.setDifficulty(8);
  run.startRun(303);
  for (let i = 0; i < 5; i++) {
    run.recordNodeVictory([], 2, 0);
    if (i < 4) run.advanceToNextNode();
  }
  assert.equal(storage.data[DEEP_SIM_RECORD_KEY], '8');
  const reloaded = new RoguelikeRun(storage);
  assert.equal(reloaded.getSnapshot().highestClearedDifficulty, 8);
  reloaded.openPrep();
  reloaded.setDifficulty(0);
  assert.equal(reloaded.getSnapshot().difficulty, 0);
  reloaded.setDifficulty(10);
  assert.equal(reloaded.getSnapshot().difficulty, 10);
});

// 9. Layout & formation non-overlap across all 6 layouts × 3 tiers
caseTest('All 6 layouts × 3 formation tiers have zero overlap', () => {
  for (const layout of [...STATION_LAYOUTS, ...LIBRARY_LAYOUTS]) {
    for (const tier of ['BASIC', 'ADVANCED', 'ELITE'] as const) {
      for (const form of FORMATION_POOLS[tier]) {
        const s = buildStageFromTemplate(layout, form);
        const occ = new Set<string>();
        for (const [x, y] of s.obstacles) {
          assert.equal(occ.has(`${x},${y}`), false);
          occ.add(`${x},${y}`);
        }
        for (const [x, y] of s.fakeRifts) {
          assert.equal(occ.has(`${x},${y}`), false);
          occ.add(`${x},${y}`);
        }
        for (const u of s.units) {
          assert.equal(occ.has(`${u.x},${u.y}`), false);
          occ.add(`${u.x},${u.y}`);
        }
      }
    }
  }
});

console.log(`phase14-deep-simulation tests passed (${testCasesPassed} cases)!`);
