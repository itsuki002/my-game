import * as THREE from 'three';
import { createDungeonEnemySpriteTexture } from '../biomes/dungeon/DungeonTextures';
import { createForestEnemySpriteTexture } from '../biomes/forest/ForestTextures';
import type { WalkBounds } from './PixelCharacter';
import { createContactShadowTexture, type PixelTextures } from './PixelTextureGen';
import type { ObstacleRect } from './StationDiorama';

export interface FormationUnitSpec {
  id: string;
  templateId: string;
  team: 'ALLY' | 'ENEMY';
  defeated: boolean;
}

export interface FormationStateLike {
  allies: readonly FormationUnitSpec[];
  enemies: readonly FormationUnitSpec[];
}

export interface UnitScreenAnchor {
  unitId: string;
  headX: number;
  headY: number;
  chestX: number;
  chestY: number;
  footX: number;
  footY: number;
  visible: boolean;
}

export interface OverworldFormationInit {
  state: FormationStateLike;
  heroPos: THREE.Vector3;
  enemyPos: THREE.Vector3;
  platformBounds: WalkBounds;
  obstacles: ObstacleRect[];
  getElevation?: (x: number, z: number) => number;
  textures: PixelTextures;
}

export interface OverworldFormationViewHandle {
  group: THREE.Group;
  getCenter: () => THREE.Vector3;
  playLunge: (attackerId: string, targetId: string) => void;
  playHitRecoil: (unitId: string) => void;
  playDefeatFade: (unitId: string) => void;
  setHighlightedUnits: (ids: readonly string[]) => void;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
  ) => Record<string, UnitScreenAnchor>;
  dispose: () => void;
}

interface FormationUnitRig {
  unitId: string;
  team: 'ALLY' | 'ENEMY';
  facingX: 1 | -1;
  basePos: THREE.Vector3;
  standeeHeight: number;
  root: THREE.Group;
  spriteMesh: THREE.Mesh;
  spriteMat: THREE.MeshStandardMaterial;
  spriteTex: THREE.CanvasTexture;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  phase: number;
  lungeAge: number;
  lungeDuration: number;
  lungeDirX: number;
  lungeDirZ: number;
  recoilAge: number;
  recoilDuration: number;
  defeated: boolean;
  defeatAge: number;
  defeatDuration: number;
  highlighted: boolean;
}

const ALLY_STANDEE_W = 0.84;
const ALLY_STANDEE_H = 1.12;
const ENEMY_STANDEE_W = 0.98;
const ENEMY_STANDEE_H = 1.3;

const RING_SIZE = 0.96;
const FORMATION_HALF_SPAN_X = 1.5;
const OBSTACLE_PAD = 0.55;

function createPixelRingTexture(outerHex: string, innerHex: string): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for formation ring texture.');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);

  const cx = 15.5;
  const cy = 15.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist >= 11.2 && dist <= 13.4) {
        ctx.fillStyle = outerHex;
        ctx.fillRect(x, y, 1, 1);
      } else if (dist >= 8.6 && dist < 10.0) {
        // Subtle dashed inner ring for crisp HD-2D tactical readability
        const angle = Math.atan2(dy, dx);
        const seg = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 12);
        if (seg % 2 === 0) {
          ctx.fillStyle = innerHex;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function overlapsAnyObstacle(x: number, z: number, obstacles: ObstacleRect[]): boolean {
  for (const ob of obstacles) {
    if (
      x > ob.minX - OBSTACLE_PAD &&
      x < ob.maxX + OBSTACLE_PAD &&
      z > ob.minZ - OBSTACLE_PAD &&
      z < ob.maxZ + OBSTACLE_PAD
    ) {
      return true;
    }
  }
  return false;
}

function computeSlotOffsets(count: number, spreadZ: number): number[] {
  if (count <= 1) return [0];
  if (count === 2) return [-spreadZ, spreadZ];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(-spreadZ + (i * spreadZ * 2) / (count - 1));
  }
  return out;
}

function chooseSafeFormationCenter(
  heroPos: THREE.Vector3,
  enemyPos: THREE.Vector3,
  allyCount: number,
  enemyCount: number,
  bounds: WalkBounds,
  obstacles: ObstacleRect[],
): { x: number; z: number } {
  const minX = bounds.minX + 2.6;
  const maxX = bounds.maxX - 2.6;
  const minZ = bounds.minZ + 2.2;
  const maxZ = bounds.platformEdgeZ - 2.0;

  const baseCx = THREE.MathUtils.clamp((heroPos.x + enemyPos.x) * 0.5, minX, maxX);
  const baseCz = THREE.MathUtils.clamp((heroPos.z + enemyPos.z) * 0.5, minZ, maxZ);

  const allyZs = computeSlotOffsets(allyCount, allyCount >= 3 ? 0.9 : 0.6);
  const enemyZs = computeSlotOffsets(enemyCount, enemyCount >= 3 ? 0.9 : 0.62);

  const candidateOffsets: Array<[number, number]> = [
    [0, 0],
    [0, 0.9],
    [0, -0.9],
    [0.9, 0],
    [-0.9, 0],
    [0, 1.8],
    [0, -1.8],
    [1.8, 0],
    [-1.8, 0],
    [1.1, 1.1],
    [-1.1, 1.1],
    [1.1, -1.1],
    [-1.1, -1.1],
  ];

  const countCollisions = (cx: number, cz: number): number => {
    let hits = 0;
    for (const dz of allyZs) {
      if (overlapsAnyObstacle(cx - FORMATION_HALF_SPAN_X, cz + dz, obstacles)) hits += 1;
    }
    for (const dz of enemyZs) {
      if (overlapsAnyObstacle(cx + FORMATION_HALF_SPAN_X, cz + dz, obstacles)) hits += 1;
    }
    return hits;
  };

  let bestX = baseCx;
  let bestZ = baseCz;
  let bestHits = countCollisions(baseCx, baseCz);
  if (bestHits === 0) return { x: bestX, z: bestZ };

  for (const [ox, oz] of candidateOffsets) {
    const cx = THREE.MathUtils.clamp(baseCx + ox, minX, maxX);
    const cz = THREE.MathUtils.clamp(baseCz + oz, minZ, maxZ);
    const hits = countCollisions(cx, cz);
    if (hits < bestHits) {
      bestHits = hits;
      bestX = cx;
      bestZ = cz;
      if (hits === 0) break;
    }
  }

  return { x: bestX, z: bestZ };
}

function projectPoint(
  worldPos: THREE.Vector3,
  camera: THREE.Camera,
  viewportW: number,
  viewportH: number,
  scratch: THREE.Vector3,
): { x: number; y: number; visible: boolean } {
  scratch.copy(worldPos).project(camera);
  return {
    x: (scratch.x * 0.5 + 0.5) * viewportW,
    y: (-scratch.y * 0.5 + 0.5) * viewportH,
    visible: scratch.z >= -1 && scratch.z <= 1,
  };
}

export function createOverworldFormationView(
  init: OverworldFormationInit,
): OverworldFormationViewHandle {
  const { state, heroPos, enemyPos, platformBounds, obstacles, textures } = init;
  const getElevation = init.getElevation ?? (() => 0);

  const group = new THREE.Group();
  group.name = 'overworld-formation-view';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const ownTextures: THREE.Texture[] = [];

  const allyRingTex = createPixelRingTexture('#7be8ff', '#ffe29c');
  const enemyRingTex = createPixelRingTexture('#ff996b', '#ffd58c');
  const shadowTex = createContactShadowTexture();
  ownTextures.push(allyRingTex, enemyRingTex, shadowTex);

  const allyStandeeGeo = new THREE.PlaneGeometry(ALLY_STANDEE_W, ALLY_STANDEE_H);
  const enemyStandeeGeo = new THREE.PlaneGeometry(ENEMY_STANDEE_W, ENEMY_STANDEE_H);
  const ringGeo = new THREE.PlaneGeometry(RING_SIZE, RING_SIZE);
  const shadowGeo = new THREE.PlaneGeometry(0.76, 0.44);
  geometries.push(allyStandeeGeo, enemyStandeeGeo, ringGeo, shadowGeo);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  materials.push(shadowMat);

  const safeCenter = chooseSafeFormationCenter(
    heroPos,
    enemyPos,
    state.allies.length,
    state.enemies.length,
    platformBounds,
    obstacles,
  );

  const allyZs = computeSlotOffsets(
    state.allies.length,
    state.allies.length >= 3 ? 0.9 : 0.6,
  );
  const enemyZs = computeSlotOffsets(
    state.enemies.length,
    state.enemies.length >= 3 ? 0.9 : 0.62,
  );

  const rigs = new Map<string, FormationUnitRig>();
  const centerAccum = new THREE.Vector3();

  const bossStandeeGeo = new THREE.PlaneGeometry(1.24, 1.56);
  const bossRingGeo = new THREE.PlaneGeometry(1.18, 1.18);
  geometries.push(bossStandeeGeo, bossRingGeo);

  const buildUnitRig = (
    unit: FormationUnitSpec,
    x: number,
    z: number,
    idx: number,
  ) => {
    const isAlly = unit.team === 'ALLY';
    const isBoss = !isAlly && unit.templateId === 'bronze_automaton';
    const y = getElevation(x, z);
    const basePos = new THREE.Vector3(x, y, z);
    centerAccum.add(basePos);

    const root = new THREE.Group();
    root.position.copy(basePos);

    let spriteTex: THREE.CanvasTexture;
    if (isAlly) {
      const baseTex =
        unit.templateId === 'traveler' ||
        unit.id === 'traveler' ||
        unit.templateId === 'ally-pusher' ||
        unit.id === 'ally-pusher'
          ? textures.pusherSprite
          : textures.observerSprite;
      spriteTex = baseTex.clone();
      spriteTex.magFilter = THREE.NearestFilter;
      spriteTex.minFilter = THREE.NearestFilter;
      spriteTex.generateMipmaps = false;
      spriteTex.colorSpace = THREE.SRGBColorSpace;
      // Mirror allies subtly if needed so they orient clearly right toward enemies (+X)
      spriteTex.wrapS = THREE.RepeatWrapping;
      spriteTex.repeat.set(1, 1);
      spriteTex.offset.set(0, 0);
      spriteTex.needsUpdate = true;
    } else if (unit.templateId === 'sluice_crab' || unit.templateId === 'bronze_automaton') {
      spriteTex = createDungeonEnemySpriteTexture(unit.templateId);
    } else {
      const enemyKey: 'thorn_boar' | 'moss_beetle' | 'mist_moth' =
        unit.templateId === 'moss_beetle' || unit.templateId === 'mist_moth'
          ? unit.templateId
          : 'thorn_boar';
      spriteTex = createForestEnemySpriteTexture(enemyKey);
    }
    ownTextures.push(spriteTex);

    const standeeH = isAlly ? ALLY_STANDEE_H : isBoss ? 1.56 : ENEMY_STANDEE_H;
    const spriteMat = new THREE.MeshStandardMaterial({
      map: spriteTex,
      transparent: true,
      alphaTest: 0.35,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0,
    });
    materials.push(spriteMat);

    const spriteMesh = new THREE.Mesh(
      isAlly ? allyStandeeGeo : isBoss ? bossStandeeGeo : enemyStandeeGeo,
      spriteMat,
    );
    spriteMesh.position.set(0, standeeH * 0.5 + 0.02, 0);
    spriteMesh.castShadow = false;
    spriteMesh.receiveShadow = false;
    root.add(spriteMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      map: isAlly ? allyRingTex : enemyRingTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    materials.push(ringMat);

    const ringMesh = new THREE.Mesh(isBoss ? bossRingGeo : ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(0, 0.025, 0);
    ringMesh.castShadow = false;
    ringMesh.receiveShadow = false;
    root.add(ringMesh);

    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, 0.015, 0);
    shadowMesh.castShadow = false;
    shadowMesh.receiveShadow = false;
    root.add(shadowMesh);

    group.add(root);

    rigs.set(unit.id, {
      unitId: unit.id,
      team: unit.team,
      facingX: isAlly ? 1 : -1,
      basePos,
      standeeHeight: standeeH,
      root,
      spriteMesh,
      spriteMat,
      spriteTex,
      ringMesh,
      ringMat,
      phase: idx * 1.45 + (isAlly ? 0 : 0.7),
      lungeAge: -1,
      lungeDuration: 0.24,
      lungeDirX: isAlly ? 1 : -1,
      lungeDirZ: 0,
      recoilAge: -1,
      recoilDuration: 0.26,
      defeated: unit.defeated,
      defeatAge: unit.defeated ? 1 : -1,
      defeatDuration: 0.38,
      highlighted: false,
    });
  };

  state.allies.forEach((ally, idx) => {
    buildUnitRig(ally, safeCenter.x - FORMATION_HALF_SPAN_X, safeCenter.z + allyZs[idx], idx);
  });

  state.enemies.forEach((enemy, idx) => {
    buildUnitRig(enemy, safeCenter.x + FORMATION_HALF_SPAN_X, safeCenter.z + enemyZs[idx], idx);
  });

  const totalUnits = Math.max(1, rigs.size);
  const center = centerAccum.multiplyScalar(1 / totalUnits);

  const headWorld = new THREE.Vector3();
  const chestWorld = new THREE.Vector3();
  const footWorld = new THREE.Vector3();
  const projScratch = new THREE.Vector3();

  return {
    group,
    getCenter() {
      return center.clone();
    },
    playLunge(attackerId, targetId) {
      const atk = rigs.get(attackerId);
      if (!atk || atk.defeated) return;
      const tgt = rigs.get(targetId);
      let dx = atk.facingX;
      let dz = 0;
      if (tgt) {
        const vx = tgt.basePos.x - atk.basePos.x;
        const vz = tgt.basePos.z - atk.basePos.z;
        const len = Math.hypot(vx, vz);
        if (len > 0.05) {
          dx = vx / len;
          dz = vz / len;
        }
      }
      atk.lungeDirX = dx;
      atk.lungeDirZ = dz;
      atk.lungeAge = 0;
    },
    playHitRecoil(unitId) {
      const rig = rigs.get(unitId);
      if (!rig) return;
      rig.recoilAge = 0;
    },
    playDefeatFade(unitId) {
      const rig = rigs.get(unitId);
      if (!rig || rig.defeated) return;
      rig.defeated = true;
      rig.defeatAge = 0;
    },
    setHighlightedUnits(ids) {
      const set = new Set(ids);
      for (const rig of rigs.values()) {
        rig.highlighted = set.has(rig.unitId);
      }
    },
    update(dt, elapsed, camera, viewportW, viewportH) {
      const anchors: Record<string, UnitScreenAnchor> = {};

      for (const rig of rigs.values()) {
        let ox = 0;
        let oz = 0;
        let oy = 0;
        let scale = 1;
        let bobY = 1 + Math.sin(elapsed * 2.8 + rig.phase) * 0.032;

        if (rig.lungeAge >= 0) {
          rig.lungeAge += dt;
          if (rig.lungeAge >= rig.lungeDuration) {
            rig.lungeAge = -1;
          } else {
            const t = rig.lungeAge / rig.lungeDuration;
            const pulse = Math.sin(t * Math.PI);
            ox += rig.lungeDirX * 0.68 * pulse;
            oz += rig.lungeDirZ * 0.68 * pulse;
          }
        }

        if (rig.recoilAge >= 0) {
          rig.recoilAge += dt;
          if (rig.recoilAge >= rig.recoilDuration) {
            rig.recoilAge = -1;
            rig.spriteMat.emissiveIntensity = 0;
          } else {
            const t = rig.recoilAge / rig.recoilDuration;
            const decay = 1 - t;
            ox -= rig.facingX * 0.34 * Math.sin(t * Math.PI);
            rig.spriteMat.emissiveIntensity = 0.92 * decay;
          }
        } else {
          rig.spriteMat.emissiveIntensity = 0;
        }

        if (rig.defeated) {
          if (rig.defeatAge >= 0 && rig.defeatAge < rig.defeatDuration) {
            rig.defeatAge = Math.min(rig.defeatDuration, rig.defeatAge + dt);
          }
          const t = rig.defeatAge >= 0 ? rig.defeatAge / rig.defeatDuration : 1;
          oy -= 0.22 * t;
          scale = 1 - 0.22 * t;
          bobY = 1;
          rig.spriteMat.opacity = 1 - 0.78 * t;
          rig.ringMat.opacity = 0.9 * (1 - t);
        } else {
          rig.spriteMat.opacity = 1;
          const pulse = rig.highlighted ? 1.13 + Math.sin(elapsed * 6.0) * 0.05 : 1.0;
          rig.ringMesh.scale.set(pulse, pulse, 1);
          rig.ringMat.opacity = rig.highlighted ? 1.0 : 0.76;
        }

        rig.root.position.set(rig.basePos.x + ox, rig.basePos.y + oy, rig.basePos.z + oz);
        rig.spriteMesh.scale.set(scale, scale * bobY, 1);
        rig.spriteMesh.position.set(0, rig.standeeHeight * 0.5 * scale * bobY + 0.02, 0);
      }

      group.updateMatrixWorld(true);

      for (const rig of rigs.values()) {
        const rx = rig.root.position.x;
        const ry = rig.root.position.y;
        const rz = rig.root.position.z;

        headWorld.set(rx, ry + rig.standeeHeight + 0.14, rz);
        chestWorld.set(rx, ry + rig.standeeHeight * 0.56, rz);
        footWorld.set(rx, ry + 0.04, rz);

        const h = projectPoint(headWorld, camera, viewportW, viewportH, projScratch);
        const c = projectPoint(chestWorld, camera, viewportW, viewportH, projScratch);
        const f = projectPoint(footWorld, camera, viewportW, viewportH, projScratch);

        anchors[rig.unitId] = {
          unitId: rig.unitId,
          headX: h.x,
          headY: h.y,
          chestX: c.x,
          chestY: c.y,
          footX: f.x,
          footY: f.y,
          visible: h.visible || c.visible || f.visible,
        };
      }

      return anchors;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of ownTextures) t.dispose();
      rigs.clear();
      group.clear();
    },
  };
}
