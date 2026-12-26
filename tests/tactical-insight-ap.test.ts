import assert from 'node:assert/strict';
import {
  DEFAULT_STATION_STAGE,
  MAX_BONUS_AP,
  TacticalEngine,
  TOWN_PLAZA_STAGE,
} from '../src/logic/TacticalEngine.ts';
import type { StageConfig } from '../src/logic/types.ts';

function makeTestStage(): StageConfig {
  return {
    width: 8,
    height: 6,
    maxAp: 3,
    obstacles: [],
    fakeRifts: [
      [3, 2], // dist 1 from observer (2,2), dist 2 from (2,1)
      [4, 2], // dist 2 from observer (2,2), dist 3 from (2,1)
      [3, 1], // dist 2 from observer (2,2), dist 1 from (2,1)
    ],
    units: [
      {
        id: 'ally-observer',
        name: '观测者',
        team: 'ALLY',
        role: 'OBSERVER',
        x: 2,
        y: 2,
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
        x: 5,
        y: 4,
        hp: 3,
        maxHp: 3,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-phantom',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'PHANTOM_ENEMY',
        x: 2,
        y: 3, // dist 1 from observer
        hp: 2,
        maxHp: 2,
        isPhantom: true,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-anchor',
        name: '倒走落地钟',
        team: 'ENEMY',
        role: 'ANCHOR_ENEMY',
        x: 1,
        y: 2, // dist 1 from observer
        hp: 4,
        maxHp: 4,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
        anchored: true,
      },
      {
        id: 'enemy-real',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'REAL_ENEMY',
        x: 5,
        y: 5, // adjacent to pusher (5,4) and reachable after observer moves or keep at (3,3)?
        hp: 2,
        maxHp: 2,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
      {
        id: 'enemy-real-near',
        name: '徘徊空风衣',
        team: 'ENEMY',
        role: 'REAL_ENEMY',
        x: 1,
        y: 3, // dist 2 from observer (2,2)
        hp: 2,
        maxHp: 2,
        isPhantom: false,
        hasMoved: false,
        hasActed: false,
      },
    ],
  };
}

// 1. ap = 3 -> insight phantom -> ap = 4, undo -> ap = 3 & phantom restored
{
  const engine = new TacticalEngine(makeTestStage());
  const before = JSON.stringify(engine.getState());
  assert.equal(engine.getState().ap, 3);

  const evt = engine.executeInsight('ally-observer', 2, 3);
  assert.equal(evt.kind, 'INSIGHT_PHANTOM');
  assert.equal(evt.apGained, 1);
  assert.equal(engine.getState().ap, 4);
  assert.equal(
    engine.getState().units.some((u) => u.id === 'enemy-phantom'),
    false,
  );
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-observer')?.hasActed,
    false,
  );
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 2);

  const undoEvt = engine.undo();
  assert.equal(undoEvt.kind, 'UNDO');
  assert.equal(JSON.stringify(engine.getState()), before);
}

// 2. Overflow cap: maxAp + MAX_BONUS_AP (3 -> 4 -> 5 -> 5), then undo chain (5 -> 5 -> 4 -> 3)
{
  const engine = new TacticalEngine(makeTestStage());
  const cap = engine.getState().maxAp + MAX_BONUS_AP;
  assert.equal(cap, 5);

  const e1 = engine.executeInsight('ally-observer', 2, 3); // phantom: 3 -> 4
  assert.equal(e1.apGained, 1);
  assert.equal(engine.getState().ap, 4);

  const e2 = engine.executeInsight('ally-observer', 3, 2); // rift 1: 4 -> 5
  assert.equal(e2.apGained, 1);
  assert.equal(engine.getState().ap, 5);

  const e3 = engine.executeInsight('ally-observer', 4, 2); // rift 2: capped at 5
  assert.equal(e3.kind, 'INSIGHT_RIFT');
  assert.equal(e3.apGained, 0);
  assert.equal(engine.getState().ap, 5);
  assert.equal(engine.getState().grid[2][4], 'LUCID_BRIDGE');

  engine.undo();
  assert.equal(engine.getState().ap, 5);
  assert.equal(engine.getState().grid[2][4], 'FAKE_RIFT');

  engine.undo();
  assert.equal(engine.getState().ap, 4);
  assert.equal(engine.getState().grid[2][3], 'FAKE_RIFT');

  engine.undo();
  assert.equal(engine.getState().ap, 3);
  assert.equal(
    engine.getState().units.some((u) => u.id === 'enemy-phantom'),
    true,
  );
}

// 3-6. ap = 0 (reached via 1 AP pushes + 1 AP real insight, while observer still has 1/2 skill uses left)
{
  const st = makeTestStage();
  st.maxAp = 2;
  const engine = new TacticalEngine(st);
  // Push (5,5) -> ap: 2 -> 1 (pusher skill uses 2 -> 1), then move pusher free (0 AP) & insight real (1,3) -> ap: 1 -> 0 (observer skill uses 2 -> 1)
  assert.equal(engine.executePush('ally-pusher', 5, 5).kind, 'PUSH_HIT');
  assert.equal(engine.executeMove('ally-pusher', 5, 3).kind, 'MOVE'); // free move!
  assert.equal(engine.getState().ap, 1);
  assert.equal(engine.executeInsight('ally-observer', 1, 3).kind, 'INSIGHT_REAL'); // ap: 1 -> 0, skillUses 2 -> 1
  assert.equal(engine.getState().ap, 0);
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 1);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-observer')?.hasActed,
    false,
  );

  // 3. Valid targets at 0 AP include rift & phantom, exclude real & anchor; free MOVE is still available!
  const targets = engine.getValidTargets('ally-observer', 'INSIGHT');
  const has = (x: number, y: number) => targets.some((t) => t.x === x && t.y === y);
  assert.equal(has(3, 2), true, 'FAKE_RIFT should remain targetable at 0 AP');
  assert.equal(has(2, 3), true, 'PHANTOM_ENEMY should remain targetable at 0 AP');
  assert.equal(has(1, 2), false, 'ANCHOR_ENEMY must be excluded at 0 AP');
  assert.equal(has(1, 3), false, 'REAL_ENEMY must be excluded at 0 AP');
  assert.ok(engine.getValidTargets('ally-observer', 'MOVE').length > 0, 'free MOVE remains available at 0 AP');

  // 4. 0 AP -> insight FAKE_RIFT -> ap = 1, tile becomes LUCID_BRIDGE, undo -> ap = 0 & FAKE_RIFT
  const riftEvt = engine.executeInsight('ally-observer', 3, 2);
  assert.equal(riftEvt.kind, 'INSIGHT_RIFT');
  assert.equal(riftEvt.apGained, 1);
  assert.equal(engine.getState().ap, 1);
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 1, 'rift insight does not consume skill use');
  assert.equal(engine.getState().grid[2][3], 'LUCID_BRIDGE');
  engine.undo();
  assert.equal(engine.getState().ap, 0);
  assert.equal(engine.getState().grid[2][3], 'FAKE_RIFT');

  // 5. 0 AP -> insight PHANTOM_ENEMY -> ap = 1, phantom removed, undo -> ap = 0 & phantom restored
  const phantomEvt = engine.executeInsight('ally-observer', 2, 3);
  assert.equal(phantomEvt.kind, 'INSIGHT_PHANTOM');
  assert.equal(phantomEvt.apGained, 1);
  assert.equal(engine.getState().ap, 1);
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 1, 'phantom insight does not consume skill use');
  assert.equal(
    engine.getState().units.some((u) => u.id === 'enemy-phantom'),
    false,
  );
  engine.undo();
  assert.equal(engine.getState().ap, 0);
  assert.equal(
    engine.getState().units.some((u) => u.id === 'enemy-phantom'),
    true,
  );

  // 6. 0 AP -> insight real/anchor enemy -> INVALID, ap stays 0, skillUsesLeft stays 1
  const invalidReal = engine.executeInsight('ally-observer', 1, 3);
  assert.equal(invalidReal.kind, 'INVALID');
  assert.match(invalidReal.message ?? '', /AP/);
  const invalidAnchor = engine.executeInsight('ally-observer', 1, 2);
  assert.equal(invalidAnchor.kind, 'INVALID');
  assert.equal(engine.getState().ap, 0);
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 1);
}

// 7. ap > 0 -> insight ANCHOR_ENEMY spends 1 AP, removes anchored, adds unfocused, decrements skillUsesLeft (2 -> 1)
{
  const engine = new TacticalEngine(makeTestStage());
  const evt = engine.executeInsight('ally-observer', 1, 2);
  assert.equal(evt.kind, 'INSIGHT_REAL');
  assert.equal(evt.apGained, 0);
  assert.equal(evt.brokeAnchor, true);
  assert.equal(evt.appliedUnfocused, true);
  assert.equal(engine.getState().ap, 2);
  const anchor = engine.getState().units.find((u) => u.id === 'enemy-anchor');
  assert.equal(anchor?.anchored, false);
  assert.equal(anchor?.unfocused, true);
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 1);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-observer')?.hasActed,
    false,
  );
  // 2nd real insight exhausts skillUsesLeft (1 -> 0) and sets hasActed = true
  const evt2 = engine.executeInsight('ally-observer', 1, 3);
  assert.equal(evt2.kind, 'INSIGHT_REAL');
  assert.equal(engine.getSkillUsesLeft('ally-observer'), 0);
  assert.equal(
    engine.getState().units.find((u) => u.id === 'ally-observer')?.hasActed,
    true,
  );
}

// 8. endTurn resets temporary overflow AP back to maxAp (3)
{
  const engine = new TacticalEngine(makeTestStage());
  engine.executeInsight('ally-observer', 2, 3); // 3 -> 4
  engine.executeInsight('ally-observer', 3, 2); // 4 -> 5
  assert.equal(engine.getState().ap, 5);
  engine.endTurn();
  assert.equal(engine.getState().status, 'PLAYING');
  assert.equal(engine.getState().ap, engine.getState().maxAp);
  assert.equal(engine.getState().ap, 3);
}

// 9. Sanity check built-in stages (DEFAULT_STATION_STAGE & TOWN_PLAZA_STAGE)
{
  const st = new TacticalEngine(DEFAULT_STATION_STAGE);
  const stEvt = st.executeInsight('ally-observer', 2, 5); // enemy-phantom-1
  assert.equal(stEvt.kind, 'INSIGHT_PHANTOM');
  assert.equal(st.getState().ap, 4);
  st.undo();
  assert.equal(st.getState().ap, 3);

  const tw = new TacticalEngine(TOWN_PLAZA_STAGE);
  const twEvt = tw.executeInsight('ally-observer', 2, 3); // enemy-phantom-1
  assert.equal(twEvt.kind, 'INSIGHT_PHANTOM');
  assert.equal(tw.getState().ap, 4);
  tw.undo();
  assert.equal(tw.getState().ap, 3);
}

console.log('OK: all tactical INSIGHT AP tests passed');
