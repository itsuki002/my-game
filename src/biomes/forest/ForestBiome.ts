import * as THREE from 'three';
import {
  FOREST_SLUICE_PORTAL_POS,
  FOREST_SLUICE_PORTAL_RADIUS,
} from '../../logic/SluiceDungeonState';
import {
  FOREST_ROAMING_ENEMIES,
  FOREST_SLUICE_GATE_POS,
  FOREST_WEST_PORTAL_POS,
  FOREST_WEST_PORTAL_RADIUS,
} from '../../logic/WildForestState';
import {
  UNIFIED_WIND,
  createAmbientMotePool,
  createButterflyPool,
  createDappledShadows,
  createGodRays,
  createTerracedCloudShadow,
  type AtmosphereEffectHandle,
} from '../../render/AtmosphereEffects';
import { applyOccluderCutout } from '../../render/OccluderCutout';
import { clonePixelPbrMaps, type PixelTextures } from '../../render/PixelTextureGen';
import { createPixelTrees, type PixelTreePlacement } from '../../render/PixelTrees';
import type { GridSpec, ObstacleRect } from '../../render/StationDiorama';
import type {
  BiomeDefinition,
  BiomeDioramaResult,
  PortalAnchor,
  RoamingEnemyAnchor,
  WorldInteractable,
} from '../BiomeTypes';
import { TOWN_PLAZA_STAGE } from '../../logic/TacticalEngine';
import { FOREST_SKY_TOP_HEX, createForestBackdrop } from './ForestBackdrop';
import { generateForestTextures } from './ForestTextures';

/** Exact continuous terrain height helper matching lower clearing (0.0), stair ramp, and NE terrace (0.9). */
export function getForestElevation(x: number, z: number): number {
  if (x >= 1.6 && z <= -2.4) return 0.9;
  if (x >= 2.0 && x <= 4.8 && z > -2.4 && z <= -0.6) {
    const t = (-0.6 - z) / (-0.6 - -2.4);
    return THREE.MathUtils.clamp(t, 0, 1) * 0.9;
  }
  return 0.0;
}

const FOREST_TREE_PLACEMENTS: PixelTreePlacement[] = [
  // North forest wall framing the clearing
  { x: -10.8, y: 0.0, z: -7.4, scale: 1.18, kind: 'cypress' },
  { x: -8.6, y: 0.0, z: -7.8, scale: 1.15, kind: 'oak' },
  { x: -5.4, y: 0.0, z: -7.5, scale: 1.12, kind: 'cypress' },
  { x: -2.6, y: 0.0, z: -7.7, scale: 1.14, kind: 'oak' },
  { x: -0.2, y: 0.0, z: -7.4, scale: 1.08, kind: 'blossom_shrub' },
  // Upper NE terrace perimeter framing the sluice gate
  { x: 2.2, y: 0.9, z: -8.2, scale: 1.06, kind: 'cypress' },
  { x: 6.4, y: 0.9, z: -8.2, scale: 1.1, kind: 'oak' },
  { x: 11.9, y: 0.9, z: -7.8, scale: 1.16, kind: 'cypress' },
  { x: 12.1, y: 0.9, z: -4.1, scale: 1.04, kind: 'blossom_shrub' },
  // West & south grove accents (clear of west portal lane z = -0.3..1.5)
  { x: -11.2, y: 0.0, z: -3.2, scale: 1.12, kind: 'oak' },
  { x: -11.1, y: 0.0, z: 4.5, scale: 1.15, kind: 'cypress' },
  { x: -9.2, y: 0.0, z: 6.8, scale: 1.06, kind: 'blossom_shrub' },
  { x: -4.4, y: 0.0, z: 7.4, scale: 1.12, kind: 'oak' },
  { x: 1.2, y: 0.0, z: 7.6, scale: 1.08, kind: 'cypress' },
  { x: 8.6, y: 0.0, z: 7.3, scale: 1.14, kind: 'oak' },
  { x: 11.6, y: 0.0, z: 5.4, scale: 1.04, kind: 'blossom_shrub' },
  // Lateral wing trees beyond walkable borders
  { x: -15.4, y: 0.0, z: -4.6, scale: 1.18, kind: 'oak' },
  { x: -16.8, y: 0.0, z: 4.8, scale: 1.16, kind: 'cypress' },
  { x: 15.6, y: 0.9, z: -5.4, scale: 1.15, kind: 'oak' },
  { x: 15.2, y: 0.0, z: 3.4, scale: 1.14, kind: 'cypress' },
];

export function buildForestDiorama(_sharedTextures: PixelTextures): BiomeDioramaResult {
  const group = new THREE.Group();
  const forestTex = generateForestTextures();
  const trackedGeometries: THREE.BufferGeometry[] = [];
  const trackedMaterials: THREE.Material[] = [];
  const trackedTextures: THREE.Texture[] = [];
  const walkableMeshes: THREE.Object3D[] = [];
  const contactShadowMeshes: THREE.Mesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMaterials.push(m);
    return m;
  };

  const contactGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: forestTex.contactShadow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const addContactShadow = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    sx: number,
    sz: number,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(contactGeo, contactMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.scale.set(sx, sz, 1);
    m.userData.noCastShadow = true;
    parent.add(m);
    contactShadowMeshes.push(m);
    return m;
  };

  // --- Shared PBR pixel materials ---
  const mossLowerPbr = clonePixelPbrMaps(forestTex.forestMossGrass, 8.5, 6.0, trackedTextures);
  const mossUpperPbr = clonePixelPbrMaps(forestTex.forestMossGrass, 3.8, 2.2, trackedTextures);
  const dirtPbr = clonePixelPbrMaps(forestTex.forestDirtTrail, 4.8, 1.0, trackedTextures);
  const stoneWallPbr = clonePixelPbrMaps(forestTex.forestStoneSlab, 4.2, 0.8, trackedTextures);
  const stoneTopPbr = clonePixelPbrMaps(forestTex.forestStoneSlab, 1.4, 0.9, trackedTextures);
  const barkPbr = clonePixelPbrMaps(forestTex.forestBark, 1.6, 0.8, trackedTextures);
  const archStonePbr = clonePixelPbrMaps(forestTex.sluiceStoneArch, 1.5, 1.5, trackedTextures);

  const mossLowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mossLowerPbr.map,
      bumpMap: mossLowerPbr.bumpMap,
      bumpScale: 0.044,
      roughnessMap: mossLowerPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const mossUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mossUpperPbr.map,
      bumpMap: mossUpperPbr.bumpMap,
      bumpScale: 0.044,
      roughnessMap: mossUpperPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const dirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dirtPbr.map,
      bumpMap: dirtPbr.bumpMap,
      bumpScale: 0.036,
      roughnessMap: dirtPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.01,
    }),
  );
  const stoneWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneWallPbr.map,
      bumpMap: stoneWallPbr.bumpMap,
      bumpScale: 0.056,
      roughnessMap: stoneWallPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const stoneTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTopPbr.map,
      bumpMap: stoneTopPbr.bumpMap,
      bumpScale: 0.05,
      roughnessMap: stoneTopPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: barkPbr.map,
      bumpMap: barkPbr.bumpMap,
      bumpScale: 0.055,
      roughnessMap: barkPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const timberCutoutMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#805b3c',
        map: barkPbr.map,
        bumpMap: barkPbr.bumpMap,
        bumpScale: 0.042,
        roughnessMap: barkPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.02,
      }),
    ),
  );
  const darkBottomMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#333b2e', roughness: 0.96, metalness: 0.0 }),
  );
  const boulderMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#788487', roughness: 0.9, metalness: 0.03 }),
  );
  const ironGateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: forestTex.sluiceIronGate.map,
      bumpMap: forestTex.sluiceIronGate.bumpMap,
      bumpScale: 0.05,
      roughnessMap: forestTex.sluiceIronGate.roughnessMap,
      roughness: 1.0,
      metalness: 0.42,
    }),
  );
  const archStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: archStonePbr.map,
      bumpMap: archStonePbr.bumpMap,
      bumpScale: 0.056,
      roughnessMap: archStonePbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const rustWheelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#8f4f33', roughness: 0.72, metalness: 0.55 }),
  );
  const brassSocketMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.42, metalness: 0.68 }),
  );

  // --- 1. Ground Base, Lower Clearing (y = 0.0) & Upper NE Stone Terrace (y = 0.9) ---
  const lowerFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(26.0, 1.2, 18.0)), [
    stoneWallMat,
    stoneWallMat,
    mossLowerMat,
    darkBottomMat,
    stoneWallMat,
    stoneWallMat,
  ]);
  lowerFloor.position.set(0, -0.6, 0);
  lowerFloor.userData.noCastShadow = true;
  group.add(lowerFloor);
  walkableMeshes.push(lowerFloor);

  // Upper NE terrace (x: 1.6..13.0, z: -9.0..-2.4, top y = 0.9)
  const upperTerrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.4, 0.9, 6.6)), [
    stoneWallMat,
    stoneWallMat,
    mossUpperMat,
    darkBottomMat,
    stoneWallMat,
    stoneWallMat,
  ]);
  upperTerrace.position.set(7.3, 0.45, -5.7);
  upperTerrace.userData.noCastShadow = true;
  group.add(upperTerrace);
  walkableMeshes.push(upperTerrace);

  // Mossy stone staircase rising north from z = -0.6 (y = 0.0) to z = -2.4 (y = 0.9)
  const stairXCenter = 3.4;
  const stairW = 2.8;
  const stairRun = 1.8;
  const stairRise = 0.9;
  const stepCount = 5;
  const stepDepth = stairRun / stepCount;
  const stepGeo = trackGeo(new THREE.BoxGeometry(stairW, 0.16, stepDepth + 0.04));
  for (let i = 0; i < stepCount; i++) {
    const t = (i + 0.5) / stepCount;
    const stepMesh = new THREE.Mesh(stepGeo, stoneTopMat);
    stepMesh.position.set(stairXCenter, t * stairRise - 0.06, -0.6 - t * stairRun);
    group.add(stepMesh);
  }
  const curbLen = Math.hypot(stairRun, stairRise);
  const curbPitch = Math.atan2(stairRise, stairRun);
  const curbGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.24, curbLen));
  const curbW = new THREE.Mesh(curbGeo, stoneWallMat);
  curbW.position.set(stairXCenter - stairW * 0.5 - 0.09, 0.45 + 0.1, -1.5);
  curbW.rotation.x = curbPitch;
  const curbE = new THREE.Mesh(curbGeo, stoneWallMat);
  curbE.position.set(stairXCenter + stairW * 0.5 + 0.09, 0.45 + 0.1, -1.5);
  curbE.rotation.x = curbPitch;
  group.add(curbW, curbE);

  // Invisible sloped ramp for smooth picking on stairs
  const invisibleMat = trackMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  const stairRamp = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(stairW, curbLen)), invisibleMat);
  stairRamp.position.set(stairXCenter, 0.47, -1.5);
  stairRamp.rotation.x = -Math.PI / 2 + curbPitch;
  stairRamp.userData.noCastShadow = true;
  group.add(stairRamp);
  walkableMeshes.push(stairRamp);

  // Decorative winding dirt woodland paths
  const addPathStrip = (x: number, y: number, z: number, w: number, d: number) => {
    const strip = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), dirtMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, y, z);
    strip.userData.noCastShadow = true;
    group.add(strip);
  };
  addPathStrip(-7.8, 0.01, 0.6, 10.4, 2.0);
  addPathStrip(-1.0, 0.01, 0.6, 4.6, 2.2);
  addPathStrip(3.4, 0.01, 0.6, 4.4, 2.4);
  addPathStrip(4.4, 0.01, 3.6, 3.6, 4.8);
  addPathStrip(6.6, 0.91, -4.4, 6.2, 2.0);
  addPathStrip(3.4, 0.91, -3.2, 2.8, 2.0);

  // --- 2. West Exit Timber Gateway & Signpost (「返回：风车草坡」) ---
  const westGateGroup = new THREE.Group();
  const gatePostGeo = trackGeo(new THREE.BoxGeometry(0.18, 2.15, 0.18));
  const postN = new THREE.Mesh(gatePostGeo, timberCutoutMat);
  postN.position.set(-12.25, 1.075, FOREST_WEST_PORTAL_POS.z - 1.05);
  const postS = new THREE.Mesh(gatePostGeo, timberCutoutMat);
  postS.position.set(-12.25, 1.075, FOREST_WEST_PORTAL_POS.z + 1.05);
  const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.2, 2.52)), timberCutoutMat);
  beam.position.set(-12.25, 2.1, FOREST_WEST_PORTAL_POS.z);
  westGateGroup.add(postN, postS, beam);

  const signPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 1.05, 0.09)), barkMat);
  signPost.position.set(-11.55, 0.525, -0.58);
  const signBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: forestTex.signpostToMeadow,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const signBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.38, 0.07)), signBoardMat);
  signBoard.position.set(-11.68, 0.94, -0.58);
  signBoard.rotation.y = -0.18;
  westGateGroup.add(signPost, signBoard);

  const westHitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 2.5, 2.6)), invisibleMat);
  westHitBox.position.set(-12.2, 1.25, FOREST_WEST_PORTAL_POS.z);
  westHitBox.userData.noCastShadow = true;
  westGateGroup.add(westHitBox);
  group.add(westGateGroup);

  const westPortal: PortalAnchor = {
    targetBiomeId: 'meadow',
    portalId: 'wild_forest_west_to_meadow',
    exitDirection: { x: -1, z: 0 },
    label: '返回：风车草坡',
    position: new THREE.Vector3(
      FOREST_WEST_PORTAL_POS.x,
      FOREST_WEST_PORTAL_POS.y,
      FOREST_WEST_PORTAL_POS.z,
    ),
    interactRadius: FOREST_WEST_PORTAL_RADIUS,
    hitMeshes: [westHitBox, signBoard, signPost, postN, postS, beam],
  };

  // --- 3. Woodland Props (fallen logs, timber stumps, mossy boulders, wildflowers) ---
  const addFallenLog = (x: number, y: number, z: number, len: number, rotY: number) => {
    const log = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.28, len, 7)),
      barkMat,
    );
    log.rotation.z = Math.PI / 2;
    log.rotation.y = rotY;
    log.position.set(x, y + 0.24, z);
    group.add(log);
    addContactShadow(group, x, y + 0.012, z, len * 0.95, 0.72);
  };
  addFallenLog(-7.2, 0.0, -3.8, 2.1, 0.22);
  addFallenLog(-6.8, 0.0, 5.4, 2.2, -0.18);

  const stumpGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.3, 0.42, 7));
  const addStump = (x: number, y: number, z: number) => {
    const st = new THREE.Mesh(stumpGeo, barkMat);
    st.position.set(x, y + 0.21, z);
    group.add(st);
    addContactShadow(group, x, y + 0.012, z, 0.85, 0.85);
  };
  addStump(-8.4, 0.0, 3.4);
  addStump(-0.4, 0.0, -5.2);
  addStump(9.2, 0.0, 4.8);

  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.42, 0));
  const addBoulder = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const b = new THREE.Mesh(boulderGeo, boulderMat);
    b.scale.set(sx, sy, sz);
    b.position.set(x, y + 0.24 * sy, z);
    group.add(b);
    addContactShadow(group, x, y + 0.012, z, sx * 1.15, sz * 1.1);
  };
  addBoulder(-5.6, 0.0, -5.8, 1.35, 0.95, 1.15);
  addBoulder(0.2, 0.0, 5.8, 1.1, 0.85, 1.0);
  addBoulder(10.6, 0.0, 1.2, 1.25, 1.05, 1.05);
  addBoulder(2.6, 0.9, -7.8, 1.15, 0.88, 1.0);

  // Swaying instanced wildflower tufts (castShadow = false)
  const flowerSpots: Array<[number, number, number, string]> = [
    [-8.6, 0.0, -1.6, '#fff5c2'],
    [-6.2, 0.0, 2.8, '#e8f4ff'],
    [-3.1, 0.0, -3.5, '#ffd6de'],
    [-1.4, 0.0, 3.9, '#fff5c2'],
    [1.8, 0.0, 2.6, '#e8f4ff'],
    [6.9, 0.0, 1.4, '#ffd6de'],
    [8.2, 0.0, 6.1, '#fff5c2'],
    [4.4, 0.9, -3.4, '#fff5c2'],
    [7.2, 0.9, -5.2, '#e8f4ff'],
    [8.1, 0.9, -3.3, '#ffd6de'],
    [11.0, 0.9, -3.6, '#fff5c2'],
    [-9.5, 0.0, 4.9, '#ffd6de'],
  ];
  const flowerGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.1, 0.12));
  const flowerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0.0 }),
  );
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerSpots.length);
  const swayDummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  flowerSpots.forEach(([fx, fy, fz, col], i) => {
    swayDummy.position.set(fx, fy + 0.06, fz);
    swayDummy.rotation.set(0, i * 0.65, 0);
    swayDummy.scale.set(1, 1, 1);
    swayDummy.updateMatrix();
    flowerInst.setMatrixAt(i, swayDummy.matrix);
    colorTmp.set(col);
    flowerInst.setColorAt(i, colorTmp);
  });
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.userData.noCastShadow = true;
  group.add(flowerInst);

  // --- 4. Stage 18 Placeholder Landmark: 「锈蚀旧水闸铁门」 ---
  const sluiceGroup = new THREE.Group();
  sluiceGroup.position.set(
    FOREST_SLUICE_GATE_POS.x,
    FOREST_SLUICE_GATE_POS.y,
    FOREST_SLUICE_GATE_POS.z,
  );

  const sluiceBackWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.3, 2.35, 0.72)),
    archStoneMat,
  );
  sluiceBackWall.position.set(0, 1.175, -0.36);

  const sluicePillarGeo = trackGeo(new THREE.BoxGeometry(0.46, 2.15, 0.56));
  const sluicePillarL = new THREE.Mesh(sluicePillarGeo, archStoneMat);
  sluicePillarL.position.set(-0.92, 1.075, 0.06);
  const sluicePillarR = new THREE.Mesh(sluicePillarGeo, archStoneMat);
  sluicePillarR.position.set(0.92, 1.075, 0.06);

  const sluiceLintel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.48, 0.44, 0.72)),
    archStoneMat,
  );
  sluiceLintel.position.set(0, 2.28, 0.02);

  const gatePanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.44, 1.92, 0.16)),
    ironGateMat,
  );
  gatePanel.position.set(0, 0.96, 0.02);

  // 3D pixel metal valve handwheel + central hex brass wrench socket
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, 1.08, 0.22);
  const wheelRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.28, 0.045, 6, 12)),
    rustWheelMat,
  );
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.05, 0.05));
  const spokeA = new THREE.Mesh(spokeGeo, rustWheelMat);
  const spokeB = new THREE.Mesh(spokeGeo, rustWheelMat);
  spokeB.rotation.z = Math.PI / 2;
  const socketNut = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 6)),
    brassSocketMat,
  );
  socketNut.rotation.x = Math.PI / 2;
  socketNut.position.z = 0.02;
  wheelGroup.add(wheelRing, spokeA, spokeB, socketNut);

  const sluiceStep = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.0, 0.12, 0.56)),
    stoneTopMat,
  );
  sluiceStep.position.set(0, 0.06, 0.42);
  sluiceStep.userData.noCastShadow = true;

  const sluicePassage = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.42, 1.94)),
    trackMat(new THREE.MeshBasicMaterial({ color: '#1b2833' })),
  );
  sluicePassage.position.set(0, 0.97, -0.02);
  sluicePassage.userData.noCastShadow = true;

  const sluicePortalHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 2.2, 2.0)),
    invisibleMat,
  );
  sluicePortalHitBox.position.set(0, 1.1, 0.15);
  sluicePortalHitBox.userData.noCastShadow = true;

  sluiceGroup.add(
    sluiceBackWall,
    sluicePassage,
    sluicePillarL,
    sluicePillarR,
    sluiceLintel,
    gatePanel,
    wheelGroup,
    sluiceStep,
    sluicePortalHitBox,
  );
  group.add(sluiceGroup);
  addContactShadow(
    group,
    FOREST_SLUICE_GATE_POS.x,
    FOREST_SLUICE_GATE_POS.y + 0.012,
    FOREST_SLUICE_GATE_POS.z + 0.2,
    2.9,
    1.6,
  );

  let sluiceSyncedOnce = false;
  let sluiceOpened = false;
  let sluiceOpenProgress = 0;

  const sluicePortal: PortalAnchor = {
    targetBiomeId: 'sluice_dungeon',
    portalId: 'wild_forest_ne_to_sluice_dungeon',
    exitDirection: { x: 0, z: -1 },
    label: '进入：旧水闸暗渠',
    position: new THREE.Vector3(
      FOREST_SLUICE_PORTAL_POS.x,
      FOREST_SLUICE_PORTAL_POS.y,
      FOREST_SLUICE_PORTAL_POS.z,
    ),
    interactRadius: FOREST_SLUICE_PORTAL_RADIUS,
    hitMeshes: [sluicePortalHitBox, sluicePillarL, sluicePillarR, sluiceLintel],
    isAvailable: () => sluiceOpened,
  };

  // --- 5. Three Wandering 24x32 Pixel Enemy Standees ---
  interface EnemyPatrolRunner {
    specId: string;
    templateId: 'thorn_boar' | 'moss_beetle' | 'mist_moth';
    root: THREE.Group;
    mesh: THREE.Mesh;
    shadow: THREE.Mesh;
    spriteTex: THREE.CanvasTexture;
    waypoints: ReadonlyArray<{ x: number; z: number }>;
    wpIndex: number;
    pauseRemaining: number;
    speed: number;
    pauseSec: number;
    baseY: number;
    facingLeft: boolean;
    phase: number;
    defeated: boolean;
    cooldownRemainingSec: number;
  }

  const enemyRunners: EnemyPatrolRunner[] = [];
  const roamingEnemies: RoamingEnemyAnchor[] = [];
  const interactables: WorldInteractable[] = [
    {
      id: 'forest-sluice-gate',
      kind: 'forest_sluice_gate',
      label: '检查：锈蚀旧水闸铁门',
      position: new THREE.Vector3(
        FOREST_SLUICE_GATE_POS.x,
        FOREST_SLUICE_GATE_POS.y,
        FOREST_SLUICE_GATE_POS.z + 0.2,
      ),
      interactRadius: 2.05,
      hitMeshes: [gatePanel, wheelRing, socketNut, sluicePillarL, sluicePillarR],
      isAvailable: () => !sluiceOpened,
    },
  ];

  const enemyGeo = trackGeo(new THREE.PlaneGeometry(0.84, 1.12));
  const getSpriteForTemplate = (id: string) => {
    if (id === 'thorn_boar') return forestTex.enemyBoarSprite;
    if (id === 'moss_beetle') return forestTex.enemyBeetleSprite;
    return forestTex.enemyMothSprite;
  };

  FOREST_ROAMING_ENEMIES.forEach((spec, idx) => {
    const startWp = spec.waypoints[0];
    const clonedTex = getSpriteForTemplate(spec.enemyTemplateId).clone();
    clonedTex.magFilter = THREE.NearestFilter;
    clonedTex.minFilter = THREE.NearestFilter;
    clonedTex.generateMipmaps = false;
    clonedTex.colorSpace = THREE.SRGBColorSpace;
    clonedTex.wrapS = THREE.RepeatWrapping;
    clonedTex.wrapT = THREE.ClampToEdgeWrapping;
    clonedTex.needsUpdate = true;
    trackedTextures.push(clonedTex);

    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: clonedTex,
        alphaTest: 0.5,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.02,
      }),
    );

    const root = new THREE.Group();
    root.position.set(startWp.x, spec.elevation, startWp.z);
    const mesh = new THREE.Mesh(enemyGeo, mat);
    mesh.position.y = 0.56;
    mesh.userData.noCastShadow = true;
    root.add(mesh);

    const shadow = addContactShadow(root, 0, 0.012, 0, 0.72, 0.42);
    group.add(root);

    const runner: EnemyPatrolRunner = {
      specId: spec.id,
      templateId:
        spec.enemyTemplateId === 'thorn_boar' || spec.enemyTemplateId === 'moss_beetle'
          ? spec.enemyTemplateId
          : 'mist_moth',
      root,
      mesh,
      shadow,
      spriteTex: clonedTex,
      waypoints: spec.waypoints,
      wpIndex: 1 % spec.waypoints.length,
      pauseRemaining: 0.4 * idx,
      speed: spec.patrolSpeed,
      pauseSec: spec.pauseSec,
      baseY: spec.elevation,
      facingLeft: false,
      phase: idx * 2.1,
      defeated: false,
      cooldownRemainingSec: 0,
    };
    enemyRunners.push(runner);

    const anchor: RoamingEnemyAnchor = {
      spawnId: spec.id,
      enemyTemplateId: spec.enemyTemplateId,
      label: `交锋：${spec.name}`,
      aggroRadius: spec.aggroRadius,
      interactRadius: spec.interactRadius,
      getPosition: () => root.position,
      hitMeshes: [mesh],
      setRuntimeVisual({ defeated, cooldownRemainingSec }) {
        runner.defeated = defeated;
        runner.cooldownRemainingSec = cooldownRemainingSec;
        root.visible = !defeated;
        if (!defeated) {
          // Crisp pixel invulnerability blink during post-retreat cooldown (no alpha sort artifacts)
          mesh.visible =
            cooldownRemainingSec <= 0 ? true : Math.floor(cooldownRemainingSec * 10) % 2 === 0;
        }
      },
    };
    roamingEnemies.push(anchor);

    interactables.push({
      id: `enemy-${spec.id}`,
      kind: 'forest_enemy',
      enemySpawnId: spec.id,
      label: `交锋：${spec.name}`,
      position: root.position,
      interactRadius: spec.interactRadius,
      hitMeshes: [mesh],
      isAvailable: () => !runner.defeated && runner.cooldownRemainingSec <= 0,
    });
  });

  // Enforce shadow flags (no real-time PointLights, no castShadow on particles/flowers/standees)
  const noReceiveSet = new Set<THREE.Object3D>([
    westHitBox,
    ...contactShadowMeshes,
    ...enemyRunners.map((r) => r.mesh),
  ]);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.receiveShadow = !noReceiveSet.has(obj);
      obj.castShadow = !obj.userData.noCastShadow;
    }
  });

  // --- 6. Non-Walkable Lateral Woodland Margins & 3-Layer 2D Pixel Parallax Backdrop ---
  const marginGroup = new THREE.Group();
  marginGroup.name = 'ForestLateralMargins';

  const westWing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.0, 1.2, 18.0)),
    [stoneWallMat, stoneWallMat, mossLowerMat, darkBottomMat, stoneWallMat, stoneWallMat],
  );
  westWing.position.set(-19.0, -0.6, 0);
  westWing.castShadow = false;
  westWing.receiveShadow = true;

  const westWingTrail = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(12.0, 2.0)), dirtMat);
  westWingTrail.rotation.x = -Math.PI / 2;
  westWingTrail.position.set(-19.0, 0.01, FOREST_WEST_PORTAL_POS.z);
  westWingTrail.castShadow = false;
  westWingTrail.receiveShadow = true;

  const eastWing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.0, 1.2, 18.0)),
    [stoneWallMat, stoneWallMat, mossLowerMat, darkBottomMat, stoneWallMat, stoneWallMat],
  );
  eastWing.position.set(19.0, -0.6, 0);
  eastWing.castShadow = false;
  eastWing.receiveShadow = true;

  const eastUpperWing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.0, 0.9, 6.6)),
    [stoneWallMat, stoneWallMat, mossUpperMat, darkBottomMat, stoneWallMat, stoneWallMat],
  );
  eastUpperWing.position.set(19.0, 0.45, -5.7);
  eastUpperWing.castShadow = false;
  eastUpperWing.receiveShadow = true;

  marginGroup.add(westWing, westWingTrail, eastWing, eastUpperWing);
  group.add(marginGroup);

  const backdrop = createForestBackdrop();
  group.add(backdrop.group);

  // Reuse 2D pixel trees (applyOccluderCutout + single InstancedMesh contact shadows, castShadow = false)
  const pixelTrees = createPixelTrees(FOREST_TREE_PLACEMENTS);
  group.add(pixelTrees.group);

  const weatherState = {
    windStrength: 1.0,
    godRayScale: 1.0,
    cloudOpacity: 0.075,
    cloudSpeedScale: 1.0,
    skyTintHex: '#ffffff',
  };
  let breezePhase = 0;

  // Reuse AtmosphereEffects (mounted after shadow traversal -> ZERO castShadow)
  const atmosphereEffects: AtmosphereEffectHandle[] = [];
  const mountEffect = (eff: AtmosphereEffectHandle) => {
    atmosphereEffects.push(eff);
    group.add(eff.group);
  };

  mountEffect(
    createGodRays([
      { x: -7.8, y: 3.9, z: -1.8, width: 2.3, height: 8.4, opacity: 0.074, phase: 0.2 },
      { x: -2.4, y: 4.0, z: 2.8, width: 2.1, height: 8.0, opacity: 0.068, phase: 1.6 },
      { x: 3.8, y: 4.6, z: -2.4, width: 2.4, height: 8.4, opacity: 0.078, phase: 2.9 },
      { x: 8.8, y: 4.8, z: -4.2, width: 2.2, height: 8.2, opacity: 0.068, phase: 4.1 },
    ]),
  );

  mountEffect(
    createTerracedCloudShadow(
      [
        { minX: -24.0, maxX: 24.0, minZ: -2.35, maxZ: 8.95, y: 0.024 },
        { minX: -12.95, maxX: 1.55, minZ: -8.95, maxZ: -2.35, y: 0.024 },
        { minX: 1.65, maxX: 24.0, minZ: -8.95, maxZ: -2.45, y: 0.924 },
      ],
      { opacity: 0.08 },
    ),
  );

  mountEffect(
    createDappledShadows([
      { x: -8.6, y: 0.014, z: -2.0, rx: 2.0, rz: 1.6, opacity: 0.17, phase: 0.2 },
      { x: -4.8, y: 0.014, z: 4.4, rx: 2.1, rz: 1.7, opacity: 0.16, phase: 1.4 },
      { x: 0.6, y: 0.014, z: -2.6, rx: 1.9, rz: 1.6, opacity: 0.16, phase: 2.5 },
      { x: 6.2, y: 0.014, z: 4.6, rx: 2.1, rz: 1.8, opacity: 0.17, phase: 3.7 },
      { x: 4.4, y: 0.914, z: -5.4, rx: 2.0, rz: 1.6, opacity: 0.16, phase: 4.8 },
      { x: 9.2, y: 0.914, z: -3.6, rx: 1.9, rz: 1.5, opacity: 0.16, phase: 5.5 },
    ]),
  );

  mountEffect(
    createAmbientMotePool({
      count: 14,
      minX: -11.5,
      maxX: 11.5,
      minZ: -7.8,
      maxZ: 7.8,
      minY: 0.45,
      maxY: 3.4,
      color: '#fff5c8',
      opacity: 0.56,
      speed: 0.24,
    }),
  );

  mountEffect(
    createButterflyPool([
      { x: -4.2, y: 0.72, z: -1.8, radius: 1.2, phase: 0.5 },
      { x: 6.2, y: 1.42, z: -4.0, radius: 1.1, phase: 2.8 },
    ]),
  );

  // --- 7. Accurate Obstacle AABBs (sluice gate swaps in-place when unlocked) ---
  const baseObstacles: ObstacleRect[] = [
    // Upper NE terrace retaining walls (only staircase x = 2.0..4.8 open)
    { minX: 1.45, maxX: 1.85, minZ: -9.0, maxZ: -2.2 },
    { minX: 4.95, maxX: 13.0, minZ: -2.65, maxZ: -2.2 },
    // West exit gate posts & signpost (wide lane z = -0.25..1.45)
    { minX: -12.45, maxX: -12.05, minZ: -0.62, maxZ: -0.25 },
    { minX: -12.45, maxX: -12.05, minZ: 1.45, maxZ: 1.82 },
    { minX: -11.75, maxX: -11.35, minZ: -0.74, maxZ: -0.4 },
    // Fallen logs
    { minX: -8.25, maxX: -6.15, minZ: -4.2, maxZ: -3.4 },
    { minX: -7.9, maxX: -5.7, minZ: 5.0, maxZ: 5.8 },
    // Stumps
    { minX: -8.72, maxX: -8.08, minZ: 3.08, maxZ: 3.72 },
    { minX: -0.72, maxX: -0.08, minZ: -5.52, maxZ: -4.88 },
    { minX: 8.88, maxX: 9.52, minZ: 4.48, maxZ: 5.12 },
    // Mossy boulders
    { minX: -6.2, maxX: -5.0, minZ: -6.32, maxZ: -5.28 },
    { minX: -0.32, maxX: 0.72, minZ: 5.32, maxZ: 6.28 },
    { minX: 10.05, maxX: 11.15, minZ: 0.72, maxZ: 1.68 },
    { minX: 2.08, maxX: 3.12, minZ: -8.24, maxZ: -7.36 },
  ];
  const sluiceClosedBlocker: ObstacleRect = { minX: 8.65, maxX: 10.95, minZ: -7.15, maxZ: -5.65 };
  const sluiceOpenPillars: ObstacleRect[] = [
    { minX: 8.65, maxX: 9.12, minZ: -6.95, maxZ: -6.0 },
    { minX: 10.48, maxX: 10.95, minZ: -6.95, maxZ: -6.0 },
    { minX: 8.65, maxX: 10.95, minZ: -7.35, maxZ: -6.82 },
  ];
  const obstacles: ObstacleRect[] = [...baseObstacles, sluiceClosedBlocker];

  const rebuildSluiceObstacles = () => {
    obstacles.length = 0;
    obstacles.push(...baseObstacles);
    if (sluiceOpened) {
      obstacles.push(...sluiceOpenPillars);
    } else {
      obstacles.push(sluiceClosedBlocker);
    }
  };

  const applySluiceGatePose = (p: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), 3);
    gatePanel.position.x = 1.32 * eased;
    wheelGroup.position.x = 1.32 * eased;
    wheelGroup.rotation.z = -Math.PI * 2.25 * eased;
  };

  const gridSpec: GridSpec = {
    originX: -4.0,
    originZ: -3.0,
    cols: 8,
    rows: 6,
    cellSize: 1.0,
    elevation: 0.0,
  };

  return {
    group,
    platformMesh: lowerFloor,
    walkableMeshes,
    gridSpec,
    obstacles,
    lampLightPositions: [],
    emissiveBulbs: [],
    portal: westPortal,
    portals: [westPortal, sluicePortal],
    anomalyPosition: new THREE.Vector3(0, 0, 0),
    anomalies: [],
    interactables,
    roamingEnemies,
    syncWorldState({ forestSluiceOpened }) {
      const wantOpen = Boolean(forestSluiceOpened);
      if (!sluiceSyncedOnce) {
        sluiceSyncedOnce = true;
        sluiceOpened = wantOpen;
        sluiceOpenProgress = wantOpen ? 1 : 0;
        applySluiceGatePose(sluiceOpenProgress);
        rebuildSluiceObstacles();
        return;
      }
      if (wantOpen !== sluiceOpened) {
        sluiceOpened = wantOpen;
        rebuildSluiceObstacles();
      }
    },
    getElevation: getForestElevation,
    platformBounds: {
      minX: -12.6,
      maxX: 12.6,
      minZ: -8.6,
      maxZ: 8.6,
      platformEdgeZ: 8.6,
      platformTopY: 0.0,
      trackTopY: 0.0,
    },
    setWeatherState(state) {
      weatherState.windStrength = state.windStrength;
      weatherState.godRayScale = state.godRayScale;
      weatherState.cloudOpacity = state.cloudOpacity;
      weatherState.cloudSpeedScale = state.cloudSpeedScale;
      weatherState.skyTintHex = state.skyTintHex;
      backdrop.setWeatherTint(state.skyTintHex);
    },
    update(elapsed: number, camera?: THREE.Camera, dt?: number) {
      const stepDt = Math.min(Math.max(dt ?? 0.016, 0), 0.05);
      const wind = weatherState.windStrength;
      breezePhase += stepDt * (0.75 + 0.25 * wind);
      const swayMul = Math.min(1.85, wind);

      const targetSluice = sluiceOpened ? 1 : 0;
      if (Math.abs(sluiceOpenProgress - targetSluice) > 0.001) {
        const dir = targetSluice > sluiceOpenProgress ? 1 : -1;
        sluiceOpenProgress = THREE.MathUtils.clamp(sluiceOpenProgress + dir * stepDt * 1.18, 0, 1);
        applySluiceGatePose(sluiceOpenProgress);
      }

      backdrop.update(elapsed, camera, wind, stepDt);
      pixelTrees.update(elapsed, wind, stepDt);
      for (const eff of atmosphereEffects) {
        eff.update(elapsed, stepDt, camera, weatherState);
      }

      for (let i = 0; i < flowerSpots.length; i++) {
        const [fx, fy, fz] = flowerSpots[i];
        const fSway = Math.sin(breezePhase * 2.3 + i * 0.9 + fx * 0.35) * 0.08 * swayMul;
        swayDummy.position.set(
          fx + UNIFIED_WIND.dirX * fSway * 0.16,
          fy + 0.06,
          fz + UNIFIED_WIND.dirZ * fSway * 0.16,
        );
        swayDummy.rotation.set(UNIFIED_WIND.dirZ * fSway, i * 0.65, -UNIFIED_WIND.dirX * fSway);
        swayDummy.scale.set(1, 1, 1);
        swayDummy.updateMatrix();
        flowerInst.setMatrixAt(i, swayDummy.matrix);
      }
      flowerInst.instanceMatrix.needsUpdate = true;

      signBoard.rotation.z = Math.sin(breezePhase * 2.1 + 0.6) * 0.028 * swayMul;

      // Update wandering woodland enemies along patrol waypoints (paused visually when defeated)
      for (const runner of enemyRunners) {
        if (runner.defeated) continue;

        if (runner.pauseRemaining > 0) {
          runner.pauseRemaining = Math.max(0, runner.pauseRemaining - stepDt);
        } else {
          const target = runner.waypoints[runner.wpIndex];
          const dx = target.x - runner.root.position.x;
          const dz = target.z - runner.root.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist <= 0.08) {
            runner.wpIndex = (runner.wpIndex + 1) % runner.waypoints.length;
            runner.pauseRemaining = runner.pauseSec;
          } else {
            const step = Math.min(dist, runner.speed * stepDt);
            runner.root.position.x += (dx / dist) * step;
            runner.root.position.z += (dz / dist) * step;
            const wantLeft = dx < -0.01;
            if (dx !== 0 && wantLeft !== runner.facingLeft) {
              runner.facingLeft = wantLeft;
              runner.spriteTex.repeat.x = wantLeft ? -1 : 1;
              runner.spriteTex.offset.x = wantLeft ? 1 : 0;
            }
          }
        }

        runner.root.position.y = runner.baseY;
        if (camera) {
          runner.root.rotation.y = Math.atan2(
            camera.position.x - runner.root.position.x,
            camera.position.z - runner.root.position.z,
          );
        }

        // Bottom-anchored breathing (+ subtle wing hover for mist_moth)
        const breath = 1.016 + Math.sin(elapsed * 2.6 + runner.phase) * 0.016;
        runner.mesh.scale.y = breath;
        const hover =
          runner.templateId === 'mist_moth' ? 0.14 + Math.sin(elapsed * 3.8 + runner.phase) * 0.07 : 0;
        runner.mesh.position.y = 0.56 * breath + hover;
        runner.shadow.scale.set(
          runner.templateId === 'mist_moth' ? 0.62 - hover * 0.4 : 0.72,
          runner.templateId === 'mist_moth' ? 0.36 - hover * 0.2 : 0.42,
          1,
        );
      }
    },
    dispose() {
      backdrop.dispose();
      group.remove(pixelTrees.group);
      pixelTrees.dispose();
      for (const eff of atmosphereEffects) eff.dispose();
      group.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) obj.dispose();
      });
      for (const geo of trackedGeometries) geo.dispose();
      for (const mat of trackedMaterials) mat.dispose();
      for (const tex of trackedTextures) tex.dispose();
      forestTex.dispose();
    },
  };
}

export const forestBiome: BiomeDefinition = {
  id: 'wild_forest',
  name: '风声林地',
  worldWidth: 26,
  worldDepth: 18,
  hasTacticalMode: false,
  atmosphere: {
    backgroundColor: FOREST_SKY_TOP_HEX,
    fogColor: FOREST_SKY_TOP_HEX,
    fogDensity: 0,
    fogMode: 'none',
    hemiSkyColor: '#e4f3ff',
    hemiGroundColor: '#7f936a',
    hemiIntensity: 1.24,
    dirColor: '#fff4da',
    dirIntensity: 1.88,
    dirPosition: [-10, 18, 12],
    fillColor: '#cee8f5',
    fillIntensity: 0.44,
    fillPosition: [8, 7, 14],
    pointLightColor: '#ffe0a8',
    pointLightIntensity: 0.0,
    pointLightDistance: 1,
    particleMode: 'none',
    shadowExtent: 15.5,
    particleBounds: {
      minX: -12.0,
      maxX: 12.0,
      minZ: -8.2,
      maxZ: 8.2,
      minY: 0.3,
      maxY: 4.5,
    },
    bloomStrength: 0.12,
    bloomThreshold: 1.08,
    vignetteStrength: 0.1,
    tiltShiftMaxBlur: 0,
  },
  exploreSpawn: { x: -9.85, z: 0.6 },
  tacticalStage: TOWN_PLAZA_STAGE,
  tacticalZones: [],
  buildDiorama: buildForestDiorama,
};
