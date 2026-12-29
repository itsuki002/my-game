import assert from 'node:assert/strict';
import {
  ALL_ROGUELIKE_TEMPLATE_STAGES,
  BOSS_MIRROR_STAGE,
  DIFFICULTY_LEVELS,
  DREAM_LAWS,
  FORMATION_POOLS,
  LIBRARY_LAYOUTS,
  RoguelikeRun,
  STATION_LAYOUTS,
  buildStageFromTemplate,
} from '../src/logic/RoguelikeRun.ts';
import { TacticalEngine } from '../src/logic/TacticalEngine.ts';
import type { DifficultyLevel } from '../src/logic/types.ts';

// 0. Sanity: Stage 14 definitions & all layout × formation combos have zero overlaps
{
  assert.equal(DIFFICULTY_LEVELS.length, 11);
  assert.equal(DREAM_LAWS.length, 5);
  assert.equal(STATION_LAYOUTS.length, 3);
  assert.equal(LIBRARY_LAYOUTS.length, 3);
  assert.ok(ALL_ROGUELIKE_TEMPLATE_STAGES.length >= 7);

  const allLayouts = [...STATION_LAYOUTS, ...LIBRARY_LAYOUTS];
  const allFormations = [
    ...FORMATION_POOLS.BASIC,
    ...FORMATION_POOLS.ADVANCED,
    ...FORMATION_POOLS.ELITE,
  ];
  for (const layout of allLayouts) {
    for (const form of allFormations) {
      const stage = buildStageFromTemplate(layout, form);
      const blocked = new Set<string>();
      for (const [x, y] of stage.obstacles) {
        const k = `${x},${y}`;
        assert.equal(blocked.has(k), false, `${layout.id}/${form.id} dup obstacle ${k}`);
        blocked.add(k);
      }
      for (const [x, y] of stage.fakeRifts) {
        const k = `${x},${y}`;
        assert.equal(blocked.has(k), false, `${layout.id}/${form.id} rift overlaps ${k}`);
        blocked.add(k);
      }
      for (const u of stage.units) {
        const k = `${u.x},${u.y}`;
        assert.equal(blocked.has(k), false, `${layout.id}/${form.id} unit ${u.id} overlaps ${k}`);
        blocked.add(k);
      }
    }
  }

  // Boss stage sanity
  const bossBlocked = new Set<string>();
  for (const [x, y] of BOSS_MIRROR_STAGE.obstacles) bossBlocked.add(`${x},${y}`);
  for (const [x, y] of BOSS_MIRROR_STAGE.fakeRifts) {
    assert.equal(bossBlocked.has(`${x},${y}`), false);
    bossBlocked.add(`${x},${y}`);
  }
  for (const u of BOSS_MIRROR_STAGE.units) {
    assert.equal(bossBlocked.has(`${u.x},${u.y}`), false);
    bossBlocked.add(`${u.x},${u.y}`);
  }
}

// 1. Single-lane RoguelikeRun flow (N0, N3, N7): TRANSITION replaces REWARD, full HP heal per node
{
  const cases: Array<{ difficulty: DifficultyLevel; nodes: number; ending: 'STATION_GLOW' | 'LUCID_OBSERVER' }> = [
    { difficulty: 0, nodes: 3, ending: 'STATION_GLOW' },
    { difficulty: 3, nodes: 4, ending: 'STATION_GLOW' },
    { difficulty: 7, nodes: 5, ending: 'LUCID_OBSERVER' },
  ];

  for (const c of cases) {
    const run = new RoguelikeRun(null);
    run.openPrep();
    run.setDifficulty(c.difficulty);
    run.setPusherPersona('CONDUCTOR');
    run.setObserverPersona('ASTRAL_LIBRARIAN');
    assert.equal(run.getSnapshot().previewEnding.id, c.ending);
    run.startRun(4200 + c.difficulty);

    assert.equal(run.getSnapshot().totalNodes, c.nodes);
    assert.equal(run.getSnapshot().phase, 'BATTLE');

    for (let i = 0; i < c.nodes; i++) {
      const cfg = run.buildCurrentStageConfig();
      const pusher = cfg.units.find((u) => u.role === 'PUSHER')!;
      const observer = cfg.units.find((u) => u.role === 'OBSERVER')!;
      assert.equal(pusher.name, '末班列车员');
      assert.equal(pusher.maxHp, 2);
      assert.equal(pusher.hp, 2, 'full HP at start of every node');
      assert.equal(observer.name, '星象司书');
      assert.equal(observer.hp, observer.maxHp, 'observer full HP at start of every node');

      // Simulate heavy damage & fallen ally at end of node — must NOT carry over
      const damagedUnits = cfg.units.map((u) =>
        u.id === 'ally-observer' ? { ...u, hp: 1 } : u,
      ).filter((u) => u.id !== 'ally-pusher');
      run.recordNodeVictory(damagedUnits, 2, 1);

      if (i < c.nodes - 1) {
        assert.equal(run.getSnapshot().phase, 'TRANSITION');
        assert.ok(run.getSnapshot().nextNode);
        assert.equal(run.advanceToNextNode(), true);
        assert.equal(run.getSnapshot().phase, 'BATTLE');
      } else {
        assert.equal(run.getSnapshot().phase, 'ENDING');
        assert.equal(run.getSnapshot().ending?.id, c.ending);
        assert.equal(run.getSnapshot().totalTurns, c.nodes * 2);
        assert.equal(run.getSnapshot().totalUndos, c.nodes);
      }
    }
  }
}

// 2. Restart resets node index and totals cleanly
{
  const run = new RoguelikeRun(null);
  run.openPrep();
  run.setDifficulty(2);
  run.startRun(101);
  run.recordNodeVictory([], 3, 2);
  assert.equal(run.getSnapshot().phase, 'TRANSITION');
  run.restartRun(202);
  const snap = run.getSnapshot();
  assert.equal(snap.phase, 'BATTLE');
  assert.equal(snap.nodeIndex, 0);
  assert.equal(snap.totalTurns, 0);
  assert.equal(snap.totalUndos, 0);
}

console.log('roguelike-phase9 tests passed (updated for Stage 14 single-lane flow)!');
