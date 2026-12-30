import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  canTriggerPortalTransition,
  computeJoystickVector,
} from '../src/logic/JoystickMath.ts';
import { OVERWORLD_REGIONS } from '../src/logic/OverworldMap.ts';
import {
  DUNGEON_SOUTH_PORTAL_POS,
  DUNGEON_SOUTH_PORTAL_RADIUS,
  FOREST_SLUICE_PORTAL_POS,
  FOREST_SLUICE_PORTAL_RADIUS,
} from '../src/logic/SluiceDungeonState.ts';
import {
  FOREST_WEST_PORTAL_POS,
  FOREST_WEST_PORTAL_RADIUS,
  MEADOW_EAST_PORTAL_POS,
  MEADOW_EAST_PORTAL_RADIUS,
} from '../src/logic/WildForestState.ts';

const EPS = 1e-6;
function assertNear(actual: number, expected: number, msg: string) {
  assert.ok(
    Math.abs(actual - expected) <= EPS,
    `${msg}: expected ${expected}, got ${actual}`,
  );
}

// 1. Deadzone zeroing prevents touch drift
{
  const center = computeJoystickVector(0, 0, 40, 0.14);
  assert.equal(center.active, false);
  assert.equal(center.moveX, 0);
  assert.equal(center.moveZ, 0);
  assert.equal(center.magnitude, 0);

  const edgeDz = computeJoystickVector(5.6, 0, 40, 0.14); // 5.6 / 40 = 0.14 exact boundary
  assert.equal(edgeDz.active, false);
  assert.equal(edgeDz.moveX, 0);
  assert.equal(edgeDz.moveZ, 0);
  assert.equal(edgeDz.magnitude, 0);
  assertNear(edgeDz.clampedDx, 5.6, 'clampedDx preserves knob feedback inside deadzone');

  const justOutside = computeJoystickVector(6.0, 0, 40, 0.14);
  assert.equal(justOutside.active, true);
  assert.ok(justOutside.moveX > 0 && justOutside.moveX < 0.05, 'smooth remap starts near 0');
  assert.equal(justOutside.moveZ, 0);
}

// 2. Fixed due-south 4-way cardinal mapping
{
  const up = computeJoystickVector(0, -40, 40);
  assert.equal(up.active, true);
  assertNear(up.moveX, 0, 'up moveX');
  assertNear(up.moveZ, -1, 'up maps to -Z (North)');
  assertNear(up.magnitude, 1, 'up magnitude');

  const down = computeJoystickVector(0, 40, 40);
  assertNear(down.moveX, 0, 'down moveX');
  assertNear(down.moveZ, 1, 'down maps to +Z (South)');

  const left = computeJoystickVector(-40, 0, 40);
  assertNear(left.moveX, -1, 'left maps to -X (West)');
  assertNear(left.moveZ, 0, 'left moveZ');

  const right = computeJoystickVector(40, 0, 40);
  assertNear(right.moveX, 1, 'right maps to +X (East)');
  assertNear(right.moveZ, 0, 'right moveZ');
}

// 3. Analog mid-range smooth remap & diagonal magnitude clamping (<= 1)
{
  const mid = computeJoystickVector(0, -22.8, 40, 0.14); // rawRatio = 0.57 -> (0.57-0.14)/0.86 = 0.5
  assert.equal(mid.active, true);
  assertNear(mid.magnitude, 0.5, 'mid-range magnitude remapped linearly');
  assertNear(mid.moveZ, -0.5, 'mid-range moveZ');

  const diag = computeJoystickVector(120, -120, 38, 0.14);
  assert.equal(diag.active, true);
  assert.ok(Math.hypot(diag.moveX, diag.moveZ) <= 1 + EPS, 'diagonal vector length <= 1');
  assert.ok(Math.hypot(diag.clampedDx, diag.clampedDy) <= 38 + EPS, 'knob offset clamped to maxRadius');
  assert.ok(diag.moveX > 0 && diag.moveZ < 0, 'NE push gives +X, -Z');
}

// 4. Invalid / extreme input guards (maxRadius <= 0, NaN, Infinity, extreme deadzoneRatio)
{
  const badRadius0 = computeJoystickVector(10, 10, 0);
  assert.equal(badRadius0.active, false);
  assert.equal(badRadius0.moveX, 0);
  assert.equal(badRadius0.moveZ, 0);

  const badRadiusNeg = computeJoystickVector(10, -10, -25);
  assert.equal(badRadiusNeg.active, false);

  const nanInput = computeJoystickVector(Number.NaN, 10, 40);
  assert.equal(nanInput.active, false);

  const infInput = computeJoystickVector(Number.POSITIVE_INFINITY, 0, 40);
  assert.equal(infInput.active, false);

  const infRadius = computeJoystickVector(10, 10, Number.POSITIVE_INFINITY);
  assert.equal(infRadius.active, false);

  const badDz = computeJoystickVector(40, 0, 40, Number.NaN);
  assert.equal(badDz.active, true);
  assertNear(badDz.moveX, 1, 'NaN deadzone falls back safely');

  const hugeDz = computeJoystickVector(40, 0, 40, 5);
  assert.equal(hugeDz.active, true, 'deadzone clamped to 0.95 allows full drag');
}

// 5. Explicit portal confirmation guard (never transition by click alone or passive walk-by)
{
  const outClick = canTriggerPortalTransition({
    playerX: 0,
    playerZ: 0,
    portalX: 10.35,
    portalZ: 0.6,
    interactRadius: 1.55,
    explicitConfirm: true,
  });
  assert.equal(outClick.allowed, false);
  assert.equal(outClick.inRange, false);
  assert.equal(outClick.reason, 'OUT_OF_RANGE');

  const walkBy = canTriggerPortalTransition({
    playerX: 10.0,
    playerZ: 0.6,
    portalX: 10.35,
    portalZ: 0.6,
    interactRadius: 1.55,
    explicitConfirm: false,
  });
  assert.equal(walkBy.allowed, false);
  assert.equal(walkBy.inRange, true);
  assert.equal(walkBy.reason, 'NOT_CONFIRMED');

  const blocked = canTriggerPortalTransition({
    playerX: 10.35,
    playerZ: 0.6,
    portalX: 10.35,
    portalZ: 0.6,
    interactRadius: 1.55,
    explicitConfirm: true,
    blocked: true,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'BLOCKED');

  const badCoords = canTriggerPortalTransition({
    playerX: Number.NaN,
    playerZ: 0,
    portalX: 10,
    portalZ: 0,
    interactRadius: 1.5,
    explicitConfirm: true,
  });
  assert.equal(badCoords.allowed, false);
  assert.equal(badCoords.reason, 'INVALID_COORDS');

  const ok = canTriggerPortalTransition({
    playerX: 10.0,
    playerZ: 0.6,
    portalX: 10.35,
    portalZ: 0.6,
    interactRadius: 1.55,
    explicitConfirm: true,
  });
  assert.equal(ok.allowed, true);
  assert.equal(ok.inRange, true);
  assert.equal(ok.reason, undefined);
}

// 6. Overworld arrival spawns: Stage 15+ portals sit outside radius; legacy Stage 13 portals remain bounce-safe without explicitConfirm
{
  const checks = [
    {
      name: 'meadow -> town (legacy east portal)',
      spawn: OVERWORLD_REGIONS.windmill_meadow.portals.find((p) => p.id === 'meadow_west_to_town')!
        .targetSpawn,
      portal: { x: 12.35, z: 4.05 },
      radius: 1.85,
      expectOutside: false,
    },
    {
      name: 'north_city -> town (north portal)',
      spawn: OVERWORLD_REGIONS.north_city.portals.find((p) => p.id === 'north_city_south_to_town')!
        .targetSpawn,
      portal: { x: 2.6, z: -9.45 },
      radius: 1.65,
      expectOutside: true,
    },
    {
      name: 'town -> north_city (south portal)',
      spawn: OVERWORLD_REGIONS.sunny_town.portals.find((p) => p.id === 'town_north_to_north_city')!
        .targetSpawn,
      portal: { x: 0.0, z: 9.25 },
      radius: 1.75,
      expectOutside: true,
    },
    {
      name: 'town -> meadow (legacy west portal)',
      spawn: OVERWORLD_REGIONS.sunny_town.portals.find((p) => p.id === 'town_east_to_meadow')!
        .targetSpawn,
      portal: { x: -10.25, z: 0.6 },
      radius: 1.85,
      expectOutside: false,
    },
    {
      name: 'wild_forest -> meadow (east portal)',
      spawn: OVERWORLD_REGIONS.wild_forest.portals.find(
        (p) => p.id === 'wild_forest_west_to_meadow',
      )!.targetSpawn,
      portal: { x: MEADOW_EAST_PORTAL_POS.x, z: MEADOW_EAST_PORTAL_POS.z },
      radius: MEADOW_EAST_PORTAL_RADIUS,
      expectOutside: true,
    },
    {
      name: 'meadow -> wild_forest (west portal)',
      spawn: OVERWORLD_REGIONS.windmill_meadow.portals.find(
        (p) => p.id === 'meadow_east_to_wild_forest',
      )!.targetSpawn,
      portal: { x: FOREST_WEST_PORTAL_POS.x, z: FOREST_WEST_PORTAL_POS.z },
      radius: FOREST_WEST_PORTAL_RADIUS,
      expectOutside: true,
    },
    {
      name: 'sluice_dungeon -> wild_forest (sluice portal)',
      spawn: OVERWORLD_REGIONS.sluice_dungeon.portals.find(
        (p) => p.id === 'sluice_dungeon_south_to_wild_forest',
      )!.targetSpawn,
      portal: { x: FOREST_SLUICE_PORTAL_POS.x, z: FOREST_SLUICE_PORTAL_POS.z },
      radius: FOREST_SLUICE_PORTAL_RADIUS,
      expectOutside: true,
    },
    {
      name: 'wild_forest -> sluice_dungeon (south portal)',
      spawn: OVERWORLD_REGIONS.wild_forest.portals.find(
        (p) => p.id === 'wild_forest_ne_to_sluice_dungeon',
      )!.targetSpawn,
      portal: { x: DUNGEON_SOUTH_PORTAL_POS.x, z: DUNGEON_SOUTH_PORTAL_POS.z },
      radius: DUNGEON_SOUTH_PORTAL_RADIUS,
      expectOutside: true,
    },
  ];

  for (const c of checks) {
    const passive = canTriggerPortalTransition({
      playerX: c.spawn.x,
      playerZ: c.spawn.z,
      portalX: c.portal.x,
      portalZ: c.portal.z,
      interactRadius: c.radius,
      explicitConfirm: false,
    });
    assert.equal(passive.allowed, false, `${c.name} must never auto-transition without confirm`);

    if (c.expectOutside) {
      assert.equal(
        passive.inRange,
        false,
        `${c.name} arrival spawn must sit outside portal radius (dist=${passive.distance.toFixed(3)}, r=${c.radius})`,
      );
      assert.equal(passive.reason, 'OUT_OF_RANGE');
    } else {
      assert.equal(
        passive.reason,
        'NOT_CONFIRMED',
        `${c.name} legacy spawn inside radius must require explicit confirmation`,
      );
    }
  }
}

// 7. Strict isolation checks on pure logic module
{
  const src = fs.readFileSync(new URL('../src/logic/JoystickMath.ts', import.meta.url), 'utf8');
  assert.ok(!src.includes('three'), 'JoystickMath.ts must not import three');
  assert.ok(!src.includes('RoguelikeRun'), 'JoystickMath.ts must not couple with RoguelikeRun');
  assert.ok(!src.includes('TacticalEngine'), 'JoystickMath.ts must not couple with TacticalEngine');
}

console.log('phase18_1-controls-and-portals.test.ts: PASS');
