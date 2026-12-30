import * as THREE from 'three';
import {
  DUNGEON_BOSS_CHEST_POS,
  DUNGEON_BRIDGE_VALVE_POS,
  DUNGEON_ENEMIES,
  DUNGEON_SOUTH_PORTAL_POS,
  DUNGEON_SOUTH_PORTAL_RADIUS,
} from '../../logic/SluiceDungeonState';
import { TOWN_PLAZA_STAGE } from '../../logic/TacticalEngine';
import {
  createAmbientMotePool,
  createGodRays,
  type AtmosphereEffectHandle,
} from '../../render/AtmosphereEffects';
import { applyOccluderCutout } from '../../render/OccluderCutout';
import { clonePixelPbrMaps, type PixelTextures } from '../../render/PixelTextureGen';
import type { GridSpec, ObstacleRect } from '../../render/StationDiorama';
import type {
  BiomeDefinition,
  BiomeDioramaResult,
  PortalAnchor,
  RoamingEnemyAnchor,
  WorldInteractable,
} from '../BiomeTypes';
import { DUNGEON_BG_TOP_HEX, createDungeonBackdrop } from './DungeonBackdrop';
import { generateDungeonTextures } from './DungeonTextures';

/** Exact continuous terrain height: South/Mid plaza (0.0), bridge (0.0), ramp (0.0->0.55), North Boss Arena (0.55). */
export function getDungeonElevation(x: number, z: number): number {
  if (z <= -2.6) return 0.55;
  if (x >= 1.8 && x <= 6.2 && z < -1.6 && z > -2.6) {
    const t = (-1.6 - z) / (-1.6 - -2.6);
    return THREE.MathUtils.clamp(t, 0, 1) * 0.55;
  }
  return 0.0;
}

function buildDungeonDiorama(_sharedTextures: PixelTextures): BiomeDioramaResult {
  const group = new THREE.Group();
  group.name = 'sluice-dungeon-diorama';

  const trackedGeometries: THREE.BufferGeometry[] = [];
  const trackedMaterials: THREE.Material[] = [];
  const trackedTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMaterials.push(m);
    return m;
  };

  const dungeonTex = generateDungeonTextures();
  const backdrop = createDungeonBackdrop();
  group.add(backdrop.group);

  const atmosphereEffects: AtmosphereEffectHandle[] = [];

  // Shared materials (matte PBR + bump maps, zero extra real-time lights)
  const brickWallMaps = clonePixelPbrMaps(dungeonTex.culvertBrick, 4, 2, trackedTextures);
  const brickPillarMaps = clonePixelPbrMaps(dungeonTex.culvertBrick, 1, 2, trackedTextures);
  const floorSouthMaps = clonePixelPbrMaps(dungeonTex.culvertStoneFloor, 8, 3, trackedTextures);
  const floorBossMaps = clonePixelPbrMaps(dungeonTex.culvertStoneFloor, 7, 2.2, trackedTextures);
  const deckMaps = clonePixelPbrMaps(dungeonTex.ironBridgeDeck, 2, 1.5, trackedTextures);

  const brickWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brickWallMaps.map,
      bumpMap: brickWallMaps.bumpMap,
      bumpScale: 0.04,
      roughnessMap: brickWallMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const brickPillarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brickPillarMaps.map,
      bumpMap: brickPillarMaps.bumpMap,
      bumpScale: 0.045,
      roughnessMap: brickPillarMaps.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const southFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorSouthMaps.map,
      bumpMap: floorSouthMaps.bumpMap,
      bumpScale: 0.025,
      roughnessMap: floorSouthMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const bossFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorBossMaps.map,
      bumpMap: floorBossMaps.bumpMap,
      bumpScale: 0.025,
      roughnessMap: floorBossMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: deckMaps.map,
      bumpMap: deckMaps.bumpMap,
      bumpScale: 0.03,
      roughnessMap: deckMaps.roughnessMap,
      roughness: 0.72,
      metalness: 0.28,
    }),
  );
  const chestMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dungeonTex.brassChestTex.map,
      bumpMap: dungeonTex.brassChestTex.bumpMap,
      bumpScale: 0.03,
      roughnessMap: dungeonTex.brassChestTex.roughnessMap,
      roughness: 0.62,
      metalness: 0.35,
    }),
  );
  const chestInnerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#2b211a', roughness: 0.95, metalness: 0.0 }),
  );
  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#455059', roughness: 0.62, metalness: 0.55 }),
  );
  const rustIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#784836', roughness: 0.78, metalness: 0.35 }),
  );
  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#a87c4b', roughness: 0.52, metalness: 0.45 }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#d8b45a', roughness: 0.42, metalness: 0.6 }),
  );
  const stoneTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#8f9ca6', roughness: 0.88, metalness: 0.0 }),
  );
  const invisibleMat = trackMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: dungeonTex.contactShadow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
  );
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const addContactShadow = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    sx: number,
    sz: number,
  ) => {
    const s = new THREE.Mesh(shadowGeo, shadowMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, y, z);
    s.scale.set(sx, sz, 1);
    s.userData.noCastShadow = true;
    parent.add(s);
    return s;
  };

  const walkableMeshes: THREE.Object3D[] = [];

  // --- 1. Floors, Canal Basin, Ramp & South Skirt (4-edge anti-floating) ---
  const southFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(24.0, 1.2, 8.8)),
    southFloorMat,
  );
  southFloor.position.set(0, -0.6, 4.8);
  southFloor.receiveShadow = true;
  group.add(southFloor);
  walkableMeshes.push(southFloor);

  // South masonry continuation skirt preventing floating diorama edge on 390x844 portrait
  const southSkirt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(26.0, 1.2, 4.4)),
    brickWallMat,
  );
  southSkirt.position.set(0, -0.62, 11.4);
  southSkirt.userData.noCastShadow = true;
  group.add(southSkirt);

  // North Boss Arena terrace (y = 0.55)
  const bossArenaFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(22.4, 1.75, 6.8)),
    bossFloorMat,
  );
  bossArenaFloor.position.set(0, 0.55 - 0.875, -5.8);
  bossArenaFloor.receiveShadow = true;
  group.add(bossArenaFloor);
  walkableMeshes.push(bossArenaFloor);

  // Retaining stone lip along south side of canal & boss terrace
  const southCurb = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(23.6, 0.24, 0.34)),
    stoneTrimMat,
  );
  southCurb.position.set(0, 0.04, 0.42);
  southCurb.receiveShadow = true;
  group.add(southCurb);

  const northCurbLeft = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.2, 0.8, 0.4)),
    stoneTrimMat,
  );
  northCurbLeft.position.set(-4.6, 0.22, -2.35);
  const northCurbRight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.2, 0.8, 0.4)),
    stoneTrimMat,
  );
  northCurbRight.position.set(8.6, 0.22, -2.35);
  group.add(northCurbLeft, northCurbRight);

  // Shallow luminous turquoise canal water bed
  const canalBed = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(24.0, 2.8)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#275966', roughness: 0.92, metalness: 0.0 })),
  );
  canalBed.rotation.x = -Math.PI / 2;
  canalBed.position.set(0, -0.58, -1.0);
  canalBed.userData.noCastShadow = true;
  group.add(canalBed);

  const waterMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: dungeonTex.culvertWater,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  const waterSurface = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(24.0, 2.8)), waterMat);
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.set(0, -0.3, -1.0);
  waterSurface.userData.noCastShadow = true;
  group.add(waterSurface);

  // North stone ramp connecting bridge deck (y=0) to Boss Arena (y=0.55)
  const rampGeo = trackGeo(new THREE.BoxGeometry(4.0, 0.18, 1.24));
  const rampMesh = new THREE.Mesh(rampGeo, stoneTrimMat);
  rampMesh.position.set(4.0, 0.22, -2.05);
  rampMesh.rotation.x = Math.atan2(0.55, 1.0);
  rampMesh.receiveShadow = true;
  group.add(rampMesh);
  walkableMeshes.push(rampMesh);

  // --- 2. Red-Brick Side Walls, Arched Piers & Copper Pressure Pipes ---
  const wallGeo = trackGeo(new THREE.BoxGeometry(1.1, 4.2, 18.8));
  const westWall = new THREE.Mesh(wallGeo, brickWallMat);
  westWall.position.set(-11.8, 2.1, 0.2);
  westWall.receiveShadow = true;
  const eastWall = new THREE.Mesh(wallGeo, brickWallMat);
  eastWall.position.set(11.8, 2.1, 0.2);
  eastWall.receiveShadow = true;
  group.add(westWall, eastWall);

  // Decorative buttress piers & copper conduit pipes along walls
  const pierGeo = trackGeo(new THREE.BoxGeometry(0.65, 3.6, 0.85));
  for (const pz of [-6.8, -2.8, 1.4, 5.4]) {
    const pL = new THREE.Mesh(pierGeo, brickPillarMat);
    pL.position.set(-11.05, 1.8, pz);
    const pR = new THREE.Mesh(pierGeo, brickPillarMat);
    pR.position.set(11.05, 1.8, pz);
    group.add(pL, pR);
  }
  const sidePipeGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 17.6, 8));
  const sidePipeL = new THREE.Mesh(sidePipeGeo, copperMat);
  sidePipeL.rotation.x = Math.PI / 2;
  sidePipeL.position.set(-11.1, 2.85, 0.0);
  sidePipeL.userData.noCastShadow = true;
  const sidePipeR = new THREE.Mesh(sidePipeGeo, copperMat);
  sidePipeR.rotation.x = Math.PI / 2;
  sidePipeR.position.set(11.1, 2.85, 0.0);
  sidePipeR.userData.noCastShadow = true;
  group.add(sidePipeL, sidePipeR);

  // Back brick archway border behind Boss arena (low enough to show DungeonBackdrop skylight shafts)
  const backWallGeo = trackGeo(new THREE.BoxGeometry(2.6, 3.2, 0.7));
  for (const bx of [-9.4, -4.6, 9.4]) {
    const bw = new THREE.Mesh(backWallGeo, brickPillarMat);
    bw.position.set(bx, 2.0, -9.2);
    group.add(bw);
  }

  // Tall foreground arch pillars with occluder cutout
  const fgPillarGeo = trackGeo(new THREE.BoxGeometry(1.1, 3.8, 1.0));
  const fgPillarMat = trackMat(applyOccluderCutout(brickPillarMat.clone()));
  const fgPillarL = new THREE.Mesh(fgPillarGeo, fgPillarMat);
  fgPillarL.position.set(-6.2, 1.9, 8.6);
  const fgPillarR = new THREE.Mesh(fgPillarGeo, fgPillarMat);
  fgPillarR.position.set(6.2, 1.9, 8.6);
  group.add(fgPillarL, fgPillarR);

  // --- 3. South Return Portal (back to Wild Forest) ---
  const southPortalGroup = new THREE.Group();
  southPortalGroup.position.set(
    DUNGEON_SOUTH_PORTAL_POS.x,
    DUNGEON_SOUTH_PORTAL_POS.y,
    DUNGEON_SOUTH_PORTAL_POS.z,
  );
  const signPost = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 1.35, 6)),
    rustIronMat,
  );
  signPost.position.set(-1.35, 0.675, -0.15);
  const signBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.18, 0.56, 0.08)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: dungeonTex.signpostToForest,
        roughness: 0.86,
        metalness: 0.0,
      }),
    ),
  );
  signBoard.position.set(-1.35, 1.25, -0.1);
  const matStone = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.4, 0.08, 1.2)),
    stoneTrimMat,
  );
  matStone.position.set(0, 0.04, 0.15);
  matStone.userData.noCastShadow = true;
  const southHitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 2.2, 2.2)), invisibleMat);
  southHitBox.position.set(0, 1.1, 0);
  southHitBox.userData.noCastShadow = true;
  southPortalGroup.add(signPost, signBoard, matStone, southHitBox);
  group.add(southPortalGroup);

  const southPortal: PortalAnchor = {
    targetBiomeId: 'wild_forest',
    portalId: 'sluice_dungeon_south_to_wild_forest',
    exitDirection: { x: 0, z: 1 },
    label: '返回：风声林地',
    position: new THREE.Vector3(
      DUNGEON_SOUTH_PORTAL_POS.x,
      DUNGEON_SOUTH_PORTAL_POS.y,
      DUNGEON_SOUTH_PORTAL_POS.z,
    ),
    interactRadius: DUNGEON_SOUTH_PORTAL_RADIUS,
    hitMeshes: [southHitBox, signBoard, signPost, matStone],
  };

  // --- 4. Contraption A: Mid-Canal Drain Valve + Retractable Iron Grate & Drawbridge ---
  const valveGroup = new THREE.Group();
  valveGroup.position.set(
    DUNGEON_BRIDGE_VALVE_POS.x,
    DUNGEON_BRIDGE_VALVE_POS.y,
    DUNGEON_BRIDGE_VALVE_POS.z,
  );
  const valveStand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 1.12, 8)),
    copperMat,
  );
  valveStand.position.set(0, 0.56, 0);
  const valveCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.28, 0.24, 0.16, 8)),
    ironMat,
  );
  valveCap.position.set(0, 0.08, 0);
  const valveWheelGroup = new THREE.Group();
  valveWheelGroup.position.set(0, 1.0, 0.26);
  const valveRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.32, 0.05, 6, 12)),
    rustIronMat,
  );
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.64, 0.055, 0.055));
  const spokeA = new THREE.Mesh(spokeGeo, rustIronMat);
  const spokeB = new THREE.Mesh(spokeGeo, rustIronMat);
  spokeB.rotation.z = Math.PI / 2;
  const valveNut = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 6)),
    brassMat,
  );
  valveNut.rotation.x = Math.PI / 2;
  valveNut.position.z = 0.03;
  valveWheelGroup.add(valveRing, spokeA, spokeB, valveNut);
  valveGroup.add(valveStand, valveCap, valveWheelGroup);
  group.add(valveGroup);
  addContactShadow(group, DUNGEON_BRIDGE_VALVE_POS.x, 0.015, DUNGEON_BRIDGE_VALVE_POS.z, 1.0, 0.9);

  // Drawbridge & retractable iron grate across canal at x = 2.0..6.0
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(4.0, 0, -0.6);
  const bridgeDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.85, 0.22, 2.25)),
    deckMat,
  );
  bridgeDeck.position.set(0, -0.32, 0);
  bridgeDeck.receiveShadow = true;
  bridgeGroup.add(bridgeDeck);
  walkableMeshes.push(bridgeDeck);

  // Side low rails on bridge
  const railGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.34, 2.2));
  const railL = new THREE.Mesh(railGeo, ironMat);
  railL.position.set(-1.86, 0.08, 0);
  const railR = new THREE.Mesh(railGeo, ironMat);
  railR.position.set(1.86, 0.08, 0);
  bridgeGroup.add(railL, railR);

  // Iron grate blocking bridge before valve is opened
  const grateGroup = new THREE.Group();
  grateGroup.position.set(0, 0, 1.05);
  for (let gx = -1.5; gx <= 1.501; gx += 0.5) {
    const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 1.45, 0.08)), rustIronMat);
    bar.position.set(gx, 0.72, 0);
    grateGroup.add(bar);
  }
  const grateTopBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.14, 0.12)), ironMat);
  grateTopBar.position.set(0, 1.38, 0);
  grateGroup.add(grateTopBar);
  bridgeGroup.add(grateGroup);
  group.add(bridgeGroup);

  // --- 5. Contraption B: Guard Boss Brass Chest ---
  const chestGroup = new THREE.Group();
  chestGroup.position.set(
    DUNGEON_BOSS_CHEST_POS.x,
    DUNGEON_BOSS_CHEST_POS.y,
    DUNGEON_BOSS_CHEST_POS.z,
  );
  const chestBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 0.56, 0.78)), chestMat);
  chestBody.position.set(0, 0.28, 0);
  const chestInterior = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.0, 0.14, 0.6)),
    chestInnerMat,
  );
  chestInterior.position.set(0, 0.54, 0);
  const chestLidPivot = new THREE.Group();
  chestLidPivot.position.set(0, 0.56, -0.39);
  const chestLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.22, 0.82)), chestMat);
  chestLid.position.set(0, 0.11, 0.39);
  chestLidPivot.add(chestLid);
  chestGroup.add(chestBody, chestInterior, chestLidPivot);
  group.add(chestGroup);
  addContactShadow(
    group,
    DUNGEON_BOSS_CHEST_POS.x,
    DUNGEON_BOSS_CHEST_POS.y + 0.015,
    DUNGEON_BOSS_CHEST_POS.z,
    1.55,
    1.1,
  );

  // --- 6. Daylight Skylight God-Rays & Gentle Motes (zero real-time lights, castShadow = false) ---
  atmosphereEffects.push(
    createGodRays([
      { x: 0.0, y: 4.5, z: 4.2, width: 3.4, height: 9.0, opacity: 0.14, phase: 0.0, tiltZ: 0.16 },
      { x: -4.8, y: 4.5, z: 0.9, width: 2.6, height: 9.0, opacity: 0.13, phase: 1.4, tiltZ: 0.14 },
      { x: 4.0, y: 4.6, z: -0.6, width: 3.2, height: 9.2, opacity: 0.15, phase: 2.6, tiltZ: 0.15 },
      { x: 3.8, y: 5.1, z: -5.2, width: 4.2, height: 9.4, opacity: 0.16, phase: 0.9, tiltZ: 0.12 },
    ]),
    createAmbientMotePool({
      count: 22,
      minX: -9.5,
      maxX: 9.5,
      minZ: -7.5,
      maxZ: 7.2,
      minY: 0.6,
      maxY: 4.2,
      color: '#eaf6ff',
      opacity: 0.48,
      speed: 0.25,
    }),
  );
  for (const eff of atmosphereEffects) {
    group.add(eff.group);
  }

  // --- 7. Dungeon Enemy Standees (Elite Crab 24x32 + Mini-Boss Automaton 32x40) ---
  interface DungeonEnemyRunner {
    spawnId: string;
    isBoss: boolean;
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
    standeeH: number;
    facingLeft: boolean;
    phase: number;
    defeated: boolean;
    cooldownRemainingSec: number;
  }

  const enemyRunners: DungeonEnemyRunner[] = [];
  const roamingEnemies: RoamingEnemyAnchor[] = [];
  const interactables: WorldInteractable[] = [
    {
      id: 'dungeon-bridge-valve',
      kind: 'dungeon_bridge_valve',
      label: '检查：泄水阀门手轮',
      position: new THREE.Vector3(
        DUNGEON_BRIDGE_VALVE_POS.x,
        DUNGEON_BRIDGE_VALVE_POS.y,
        DUNGEON_BRIDGE_VALVE_POS.z,
      ),
      interactRadius: 2.0,
      hitMeshes: [valveStand, valveRing, valveNut, spokeA, spokeB],
    },
    {
      id: 'dungeon-boss-chest',
      kind: 'dungeon_boss_chest',
      label: '开启：守关黄铜宝箱',
      position: new THREE.Vector3(
        DUNGEON_BOSS_CHEST_POS.x,
        DUNGEON_BOSS_CHEST_POS.y,
        DUNGEON_BOSS_CHEST_POS.z,
      ),
      interactRadius: 2.0,
      hitMeshes: [chestBody, chestLid],
    },
  ];

  DUNGEON_ENEMIES.forEach((spec, idx) => {
    const isBoss = spec.enemyTemplateId === 'bronze_automaton';
    const standeeW = isBoss ? 1.28 : 0.96;
    const standeeH = isBoss ? 1.6 : 1.28;
    const startWp = spec.waypoints[0];
    const baseSprite = isBoss ? dungeonTex.enemyAutomatonSprite : dungeonTex.enemyCrabSprite;
    const clonedTex = baseSprite.clone();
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
        alphaTest: 0.45,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.8,
        metalness: isBoss ? 0.12 : 0.04,
      }),
    );

    const root = new THREE.Group();
    root.position.set(startWp.x, spec.elevation, startWp.z);
    const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(standeeW, standeeH)), mat);
    mesh.position.y = standeeH * 0.5;
    mesh.userData.noCastShadow = true;
    root.add(mesh);

    const shadow = addContactShadow(
      root,
      0,
      0.014,
      0,
      isBoss ? 1.18 : 0.88,
      isBoss ? 0.62 : 0.48,
    );
    group.add(root);

    const runner: DungeonEnemyRunner = {
      spawnId: spec.id,
      isBoss,
      root,
      mesh,
      shadow,
      spriteTex: clonedTex,
      waypoints: spec.waypoints,
      wpIndex: 1 % spec.waypoints.length,
      pauseRemaining: 0.5 * idx,
      speed: spec.patrolSpeed,
      pauseSec: spec.pauseSec,
      baseY: spec.elevation,
      standeeH,
      facingLeft: true,
      phase: idx * 2.2,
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
          mesh.visible =
            cooldownRemainingSec <= 0 ? true : Math.floor(cooldownRemainingSec * 10) % 2 === 0;
        }
      },
    };
    roamingEnemies.push(anchor);

    interactables.push({
      id: `enemy-${spec.id}`,
      kind: 'dungeon_enemy',
      label: `迎战：${spec.name}`,
      position: root.position,
      interactRadius: spec.interactRadius,
      hitMeshes: [mesh],
      enemySpawnId: spec.id,
      isAvailable: () => !runner.defeated && runner.cooldownRemainingSec <= 0,
    });
  });

  // --- 8. Dynamic Obstacles (in-place mutation so PixelCharacter keeps live reference) ---
  const baseObstacles: ObstacleRect[] = [
    // East / West brick culvert walls
    { minX: -12.4, maxX: -11.0, minZ: -9.5, maxZ: 9.5 },
    { minX: 11.0, maxX: 12.4, minZ: -9.5, maxZ: 9.5 },
    // Canal water blocks outside bridge lane (x = 2.0..6.0)
    { minX: -11.5, maxX: 1.9, minZ: -2.3, maxZ: 0.48 },
    { minX: 6.1, maxX: 11.5, minZ: -2.3, maxZ: 0.48 },
    // Drain valve pedestal
    { minX: -5.25, maxX: -4.35, minZ: 0.45, maxZ: 1.35 },
    // Foreground brick arch pillars
    { minX: -6.85, maxX: -5.55, minZ: 8.0, maxZ: 9.2 },
    { minX: 5.55, maxX: 6.85, minZ: 8.0, maxZ: 9.2 },
    // Guard Boss chest footprint
    { minX: 7.1, maxX: 8.5, minZ: -7.4, maxZ: -6.4 },
  ];
  const bridgeLockedBlocker: ObstacleRect = { minX: 1.85, maxX: 6.15, minZ: -1.85, maxZ: 0.65 };
  const obstacles: ObstacleRect[] = [...baseObstacles, bridgeLockedBlocker];

  let syncedOnce = false;
  let bridgeOpened = false;
  let bridgeProgress = 0;
  let chestClaimed = false;
  let chestLidProgress = 0;

  const rebuildObstacles = () => {
    obstacles.length = 0;
    obstacles.push(...baseObstacles);
    if (!bridgeOpened) {
      obstacles.push(bridgeLockedBlocker);
    }
  };

  const applyBridgePose = (p: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), 3);
    valveWheelGroup.rotation.z = -Math.PI * 2.25 * eased;
    bridgeDeck.position.y = THREE.MathUtils.lerp(-0.32, -0.11, eased);
    grateGroup.position.y = THREE.MathUtils.lerp(0, -1.65, eased);
    grateGroup.visible = p < 0.96;
  };

  const applyChestPose = (p: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), 3);
    chestLidPivot.rotation.x = -THREE.MathUtils.degToRad(104) * eased;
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
    platformMesh: southFloor,
    walkableMeshes,
    gridSpec,
    obstacles,
    lampLightPositions: [],
    emissiveBulbs: [],
    portal: southPortal,
    portals: [southPortal],
    anomalyPosition: new THREE.Vector3(0, 0, 0),
    anomalies: [],
    interactables,
    roamingEnemies,
    getElevation: getDungeonElevation,
    platformBounds: {
      minX: -11.0,
      maxX: 11.0,
      minZ: -8.6,
      maxZ: 8.8,
      platformEdgeZ: 8.8,
      platformTopY: 0.0,
      trackTopY: 0.0,
    },
    syncWorldState({ dungeonBridgeValveOpened, dungeonRewardClaimed }) {
      const wantBridge = Boolean(dungeonBridgeValveOpened);
      const wantChest = Boolean(dungeonRewardClaimed);
      if (!syncedOnce) {
        syncedOnce = true;
        bridgeOpened = wantBridge;
        bridgeProgress = wantBridge ? 1 : 0;
        chestClaimed = wantChest;
        chestLidProgress = wantChest ? 1 : 0;
        applyBridgePose(bridgeProgress);
        applyChestPose(chestLidProgress);
        rebuildObstacles();
        return;
      }
      if (wantBridge !== bridgeOpened) {
        bridgeOpened = wantBridge;
        rebuildObstacles();
      }
      chestClaimed = wantChest;
    },
    update(elapsed: number, camera?: THREE.Camera, dt?: number) {
      const stepDt = Math.min(Math.max(dt ?? 0.016, 0), 0.05);

      backdrop.update(elapsed, camera, stepDt);
      for (const eff of atmosphereEffects) {
        eff.update(elapsed, stepDt, camera);
      }

      // Gentle canal water UV scroll
      dungeonTex.culvertWater.offset.x = (elapsed * 0.085) % 1;

      // Animate bridge valve / drawbridge & boss chest lid
      const targetBridge = bridgeOpened ? 1 : 0;
      if (Math.abs(bridgeProgress - targetBridge) > 0.001) {
        const dir = targetBridge > bridgeProgress ? 1 : -1;
        bridgeProgress = THREE.MathUtils.clamp(bridgeProgress + dir * stepDt * 1.25, 0, 1);
        applyBridgePose(bridgeProgress);
      }
      const targetChest = chestClaimed ? 1 : 0;
      if (Math.abs(chestLidProgress - targetChest) > 0.001) {
        const dir = targetChest > chestLidProgress ? 1 : -1;
        chestLidProgress = THREE.MathUtils.clamp(chestLidProgress + dir * stepDt * 1.8, 0, 1);
        applyChestPose(chestLidProgress);
      }

      for (const runner of enemyRunners) {
        if (runner.defeated) continue;

        if (runner.speed > 0 && runner.waypoints.length > 1) {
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
                runner.spriteTex.repeat.x = wantLeft ? 1 : -1;
                runner.spriteTex.offset.x = wantLeft ? 0 : 1;
              }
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

        const breathAmp = runner.isBoss ? 0.022 : 0.016;
        const breathFreq = runner.isBoss ? 2.1 : 2.8;
        const breath = 1 + breathAmp + Math.sin(elapsed * breathFreq + runner.phase) * breathAmp;
        runner.mesh.scale.y = breath;
        runner.mesh.position.y = runner.standeeH * 0.5 * breath;
        runner.shadow.scale.set(runner.isBoss ? 1.18 : 0.88, runner.isBoss ? 0.62 : 0.48, 1);
      }
    },
    dispose() {
      backdrop.dispose();
      for (const eff of atmosphereEffects) eff.dispose();
      for (const geo of trackedGeometries) geo.dispose();
      for (const mat of trackedMaterials) mat.dispose();
      for (const tex of trackedTextures) tex.dispose();
      dungeonTex.dispose();
      group.clear();
    },
  };
}

export const dungeonBiome: BiomeDefinition = {
  id: 'sluice_dungeon',
  name: '旧水闸暗渠',
  worldWidth: 26,
  worldDepth: 20,
  hasTacticalMode: false,
  atmosphere: {
    backgroundColor: DUNGEON_BG_TOP_HEX,
    fogColor: DUNGEON_BG_TOP_HEX,
    fogDensity: 0,
    fogMode: 'none',
    hemiSkyColor: '#d8eef9',
    hemiGroundColor: '#867e74',
    hemiIntensity: 1.24,
    dirColor: '#fff2d2',
    dirIntensity: 1.72,
    dirPosition: [-8, 18, 10],
    fillColor: '#c6e2f0',
    fillIntensity: 0.45,
    fillPosition: [6, 7, 14],
    pointLightColor: '#ffe0a8',
    pointLightIntensity: 0.0,
    pointLightDistance: 1,
    particleMode: 'none',
    shadowExtent: 15.0,
    bloomStrength: 0.12,
    bloomThreshold: 1.08,
    vignetteStrength: 0.08,
    tiltShiftMaxBlur: 0,
  },
  exploreSpawn: { x: 0.0, z: 6.0 },
  tacticalStage: TOWN_PLAZA_STAGE,
  tacticalZones: [],
  buildDiorama: buildDungeonDiorama,
};
