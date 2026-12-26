import assert from 'node:assert/strict';
import { ROGUELIKE_NODES } from '../src/logic/RoguelikeRun.ts';
import {
  DEFAULT_LIBRARY_STAGE,
  DEFAULT_STATION_STAGE,
  TOWN_PLATEAU_STAGE,
  TOWN_PLAZA_STAGE,
  TacticalEngine,
} from '../src/logic/TacticalEngine.ts';
import type { StageConfig } from '../src/logic/types.ts';

function makeReadabilityStage(): StageConfig {
  return {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [[3, 2]],
    units: [
      {
        id: 'ally-observer',
        name: '观测者',
        team: 'ALLY',
        role: 'OBSERVER',
        x: 2,
        y: 2,
        hp: 4,
        maxHp: 4,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'ally-pusher',
        name: '行者',
        team: 'ALLY',
        role: 'PUSHER',
        x: 4,
        y: 0,
        hp: 3,
        maxHp: 3,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-sniper',
        name: '错焦放映机',
        team: 'ENEMY',
        role: 'SNIPER_ENEMY',
        x: 6,
        y: 2,
        hp: 2,
        maxHp: 2,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-real',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'REAL_ENEMY',
        x: 2,
        y: 3,
        hp: 2,
        maxHp: 2,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-anchor',
        name: '倒走落地钟',
        team: 'ENEMY',
        role: 'ANCHOR_ENEMY',
        x: 4,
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
        x: 1,
        y: 2,
        hp: 2,
        maxHp: 2,
        isPhantom: true,
        hasMoved: false,
        hasActed: false,
      },
    ],
  };
}

// 1. getIncomingDamageMap() sums cumulative focus fire (sniper 2 + melee 1 = 3)
//    and reflects dodge & blocking enemy friendly fire (with FRIENDLY_FIRE_AMP + unfocused once)
{
  const engine = new TacticalEngine(makeReadabilityStage());
  const dmg1 = engine.getIncomingDamageMap();
  // Observer at (2,2) targeted by sniper ray (2) + real melee at (2,3) (1) + phantom melee at (1,2) (1) = 4
  assert.equal(dmg1['ally-observer'], 4);
  // Pusher at (4,0) is directly targeted by enemy-anchor at (4,1) for 2 damage
  assert.equal(dmg1['ally-pusher'], 2);

  // Move observer north to (2,1) out of sniper ray — ray stays locked west on row 2 and hits enemy-phantom behind
  engine.executeMove('ally-observer', 2, 1);
  const dmgAfterDodge = engine.getIncomingDamageMap();
  assert.equal(dmgAfterDodge['ally-observer'] ?? 0, 0);
  assert.equal(dmgAfterDodge['enemy-phantom'], 2);
  assert.equal(dmgAfterDodge['ally-pusher'], 2);
}

// 1b. Focus fire with unfocused (+1 counted only ONCE) and friendly-fire blocking
{
  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 4,
    obstacles: [],
    fakeRifts: [],
    units: [
      {
        id: 'ally-observer',
        name: '观测者',
        team: 'ALLY',
        role: 'OBSERVER',
        x: 1,
        y: 2,
        hp: 5,
        maxHp: 5,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
        unfocused: true,
      },
      {
        id: 'ally-pusher',
        name: '行者',
        team: 'ALLY',
        role: 'PUSHER',
        x: 4,
        y: 0,
        hp: 3,
        maxHp: 3,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-sniper',
        name: '错焦放映机',
        team: 'ENEMY',
        role: 'SNIPER_ENEMY',
        x: 6,
        y: 2,
        hp: 2,
        maxHp: 2,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-melee',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'REAL_ENEMY',
        x: 1,
        y: 3,
        hp: 2,
        maxHp: 2,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-blocker',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'REAL_ENEMY',
        x: 4,
        y: 1,
        hp: 5,
        maxHp: 5,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
    ],
  };

  const e = new TacticalEngine(st, { shards: ['FRIENDLY_FIRE_AMP'], depths: [], seed: 1 });
  const initialMap = e.getIncomingDamageMap();
  // First attacker (sniper 2 + unfocused 1 = 3) + melee (1, unfocused already consumed) = 4
  assert.equal(initialMap['ally-observer'], 4);

  // Push blocker south from (4,1) into (4,2), blocking the sniper ray on row 2
  e.executePush('ally-pusher', 4, 1);
  const blockedMap = e.getIncomingDamageMap();
  assert.equal(blockedMap['enemy-blocker'], 4); // sniper 2 + FRIENDLY_FIRE_AMP 2
  assert.equal(blockedMap['ally-observer'], 2); // only melee 1 + unfocused 1
}

// 2. previewAction('INSIGHT') tones & reminders (and FLICKER_LAMPS anti-spoiler)
{
  const engine = new TacticalEngine(makeReadabilityStage());
  const riftPrev = engine.previewAction('ally-observer', 'INSIGHT', 3, 2);
  assert.equal(riftPrev?.previewTone, 'free');
  assert.ok(riftPrev?.label.includes('免费'));
  assert.ok(riftPrev?.label.includes('+1 AP'));
  assert.ok(riftPrev?.label.includes('不消耗次数'));

  const phantomPrev = engine.previewAction('ally-observer', 'INSIGHT', 1, 2);
  assert.equal(phantomPrev?.previewTone, 'free');
  assert.ok(phantomPrev?.label.includes('免费'));
  assert.ok(phantomPrev?.label.includes('不消耗次数'));

  const realPrev = engine.previewAction('ally-observer', 'INSIGHT', 2, 3);
  assert.equal(realPrev?.previewTone, 'warn');
  assert.ok(realPrev?.label.includes('消耗 1 次技能，余 1 次'));
  assert.ok(realPrev?.label.includes('建议先拆穿幻觉'));

  // Remove rift and phantom -> reminder disappears on real enemies
  assert.equal(engine.executeInsight('ally-observer', 3, 2).kind, 'INSIGHT_RIFT');
  assert.equal(engine.executeInsight('ally-observer', 1, 2).kind, 'INSIGHT_PHANTOM');
  const realPrevClean = engine.previewAction('ally-observer', 'INSIGHT', 2, 3);
  assert.equal(realPrevClean?.previewTone, 'warn');
  assert.equal(realPrevClean?.label.includes('建议先拆穿幻觉'), false);

  // Under FLICKER_LAMPS on even turn (turn 2), REAL_ENEMY / PHANTOM_ENEMY at ap > 0 stay neutral (non-spoiler)
  const flickerStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 2, y: 2, hp: 5, maxHp: 5, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 7, y: 5, hp: 5, maxHp: 5, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-real', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 2, y: 4, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-phantom', name: '徘徊空风衣', team: 'ENEMY', role: 'PHANTOM_ENEMY', x: 3, y: 4, hp: 2, maxHp: 2, isPhantom: true, hasMoved: false, hasActed: false },
    ],
  };
  const fe = new TacticalEngine(flickerStage, { shards: [], depths: ['FLICKER_LAMPS'], seed: 3 });
  fe.endTurn();
  assert.equal(fe.getState().turn, 2);
  assert.equal(fe.arePhantomTellsHidden(), true);
  const stNow = fe.getState();
  const realNow = stNow.units.find((u) => u.id === 'enemy-real')!;
  const phantomNow = stNow.units.find((u) => u.id === 'enemy-phantom')!;
  const rp = fe.previewAction('ally-observer', 'INSIGHT', realNow.x, realNow.y);
  const pp = fe.previewAction('ally-observer', 'INSIGHT', phantomNow.x, phantomNow.y);
  assert.equal(rp?.previewTone, 'neutral');
  assert.equal(pp?.previewTone, 'neutral');
  assert.equal(rp?.label, pp?.label);
}

// 3. endTurn() emits ordered turnSteps (SNIPER_RAY friendly fire, MELEE, WEAVER_RIFT) & undo() rolls back cleanly
{
  const st: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 1, y: 2, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 4, y: 0, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-sniper', name: '错焦放映机', team: 'ENEMY', role: 'SNIPER_ENEMY', x: 6, y: 2, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-blocker', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 4, y: 1, hp: 5, maxHp: 5, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-melee', name: '徘徊空风衣', team: 'ENEMY', role: 'REAL_ENEMY', x: 1, y: 3, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-weaver', name: '晴空滴雨伞', team: 'ENEMY', role: 'WEAVER_ENEMY', x: 7, y: 5, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const e = new TacticalEngine(st, { shards: ['FRIENDLY_FIRE_AMP'], depths: [], seed: 19 });
  e.executePush('ally-pusher', 4, 1); // blocker (hp 4) pushed to (4,2) in front of sniper ray
  const preEnd = JSON.stringify(e.getState());
  const evt = e.endTurn();
  assert.equal(evt.kind, 'END_TURN');
  assert.ok(evt.turnSteps && evt.turnSteps.length >= 3);

  const sniperStep = evt.turnSteps.find((s) => s.kind === 'SNIPER_RAY');
  assert.ok(sniperStep);
  assert.equal(sniperStep.isFriendlyFire, true);
  assert.equal(sniperStep.hitUnitId, 'enemy-blocker');
  assert.equal(sniperStep.damageDealt, 4); // 2 + 2 amp
  assert.equal(sniperStep.targetKilled, true);

  const meleeStep = evt.turnSteps.find((s) => s.kind === 'MELEE' && s.hitUnitId === 'ally-observer');
  assert.ok(meleeStep);
  assert.equal(meleeStep.isFriendlyFire, false);
  assert.equal(meleeStep.damageDealt, 1);

  const weaverStep = evt.turnSteps.find((s) => s.kind === 'WEAVER_RIFT');
  assert.ok(weaverStep);
  assert.equal(weaverStep.spawnedKind, 'FAKE_RIFT');

  // Verify exact undo rollback
  e.undo();
  assert.equal(JSON.stringify(e.getState()), preEnd);
}

// 4. Phase 9.6: All built-in RPG & Roguelike stages and dynamic spawns use everyday misplaced anomaly names
{
  const legacyNames = ['重锚体', '织梦者', '回声射手', '执念体'];
  const expectedByRole: Record<string, string> = {
    ANCHOR_ENEMY: '倒走落地钟',
    WEAVER_ENEMY: '晴空滴雨伞',
    SNIPER_ENEMY: '错焦放映机',
    REAL_ENEMY: '徘徊空风衣',
    PHANTOM_ENEMY: '徘徊空风衣',
    BOSS_MIRROR: '三面穿衣镜',
  };

  const stages = [
    DEFAULT_STATION_STAGE,
    DEFAULT_LIBRARY_STAGE,
    TOWN_PLAZA_STAGE,
    TOWN_PLATEAU_STAGE,
    ...ROGUELIKE_NODES.map((n) => n.stage),
  ];

  for (const stage of stages) {
    for (const u of stage.units) {
      if (u.team !== 'ENEMY') continue;
      assert.equal(legacyNames.includes(u.name), false, `legacy name leaked: ${u.name}`);
      assert.equal(u.name, expectedByRole[u.role], `unexpected name for role ${u.role}: ${u.name}`);
    }
  }

  // Dynamic PHANTOM_PROLIFERATION spawn uses 徘徊空风衣
  const proliferated = new TacticalEngine(DEFAULT_STATION_STAGE, {
    shards: [],
    depths: ['PHANTOM_PROLIFERATION'],
    seed: 101,
  });
  const depthPhantom = proliferated
    .getState()
    .units.find((u) => u.id === 'enemy-phantom-depth-1');
  assert.ok(depthPhantom);
  assert.equal(depthPhantom.name, '徘徊空风衣');

  // Dynamic WEAVER_PHANTOM spawn (when fake rifts >= 3) uses 徘徊空风衣
  const weaverStage: StageConfig = {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    units: [
      { id: 'ally-observer', name: '观测者', team: 'ALLY', role: 'OBSERVER', x: 0, y: 5, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'ally-pusher', name: '行者', team: 'ALLY', role: 'PUSHER', x: 1, y: 5, hp: 4, maxHp: 4, isPhantom: false, hasMoved: false, hasActed: false },
      { id: 'enemy-weaver', name: '晴空滴雨伞', team: 'ENEMY', role: 'WEAVER_ENEMY', x: 7, y: 0, hp: 2, maxHp: 2, isPhantom: false, hasMoved: false, hasActed: false },
    ],
  };
  const we = new TacticalEngine(weaverStage);
  we.endTurn();
  const spawned = we.getState().units.find((u) => u.id.startsWith('enemy-phantom-w'));
  assert.ok(spawned);
  assert.equal(spawned.name, '徘徊空风衣');
}

console.log('phase9_5-readability tests passed');
