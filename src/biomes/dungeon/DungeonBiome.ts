import * as THREE from 'three';
import {
  DUNGEON_BOSS_CHEST_POS,
  DUNGEON_BOSS_HALL_ELEVATION,
  DUNGEON_BRIDGE_VALVE_POS,
  DUNGEON_EAST_VALVE_POS,
  DUNGEON_ENEMIES,
  DUNGEON_GUIDE_PLAQUE_POS,
  DUNGEON_SIDE_CHEST_POS,
  DUNGEON_SOUTH_PORTAL_POS,
  DUNGEON_SOUTH_PORTAL_RADIUS,
  DUNGEON_WALK_BOUNDS,
  DUNGEON_WEST_GALLERY_ELEVATION,
  DUNGEON_WORLD_DEPTH,
  DUNGEON_WORLD_WIDTH,
  SLUICE_DUNGEON_SIDE_CHEST_ID,
  getDungeonElevation,
} from '../../logic/SluiceDungeonState';
import { TOWN_PLAZA_STAGE } from '../../logic/TacticalEngine';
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

export { getDungeonElevation };

export const DUNGEON_SKYLIGHT_RAY_COUNT = 7;

function wrapRange(value: number, min: number, max: number): number {
  const span = max - min;
  if (span <= 0) return min;
  let v = (value - min) % span;
  if (v < 0) v += span;
  return min + v;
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

  // --- Shared Matte Pixel PBR Materials (zero extra real-time lights, zero gradients) ---
  const brickWallMaps = clonePixelPbrMaps(dungeonTex.culvertBrick, 7.5, 2.2, trackedTextures);
  const brickShortMaps = clonePixelPbrMaps(dungeonTex.culvertBrick, 2.4, 2.0, trackedTextures);
  const brickPillarMaps = clonePixelPbrMaps(dungeonTex.culvertBrick, 1.2, 2.2, trackedTextures);
  const floorHallMaps = clonePixelPbrMaps(dungeonTex.culvertStoneFloor, 13.0, 2.4, trackedTextures);
  const floorWingMaps = clonePixelPbrMaps(dungeonTex.culvertStoneFloor, 4.6, 5.6, trackedTextures);
  const floorCausewayMaps = clonePixelPbrMaps(dungeonTex.culvertStoneFloor, 1.6, 2.6, trackedTextures);
  const floorBossMaps = clonePixelPbrMaps(dungeonTex.culvertStoneFloor, 8.2, 3.0, trackedTextures);
  const mossyCurbMaps = clonePixelPbrMaps(dungeonTex.culvertMossyCurb, 4.0, 1.0, trackedTextures);
  const deckMaps = clonePixelPbrMaps(dungeonTex.ironBridgeDeck, 1.8, 1.8, trackedTextures);

  const brickWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brickWallMaps.map,
      bumpMap: brickWallMaps.bumpMap,
      bumpScale: 0.044,
      roughnessMap: brickWallMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const brickShortMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brickShortMaps.map,
      bumpMap: brickShortMaps.bumpMap,
      bumpScale: 0.044,
      roughnessMap: brickShortMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const brickPillarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brickPillarMaps.map,
      bumpMap: brickPillarMaps.bumpMap,
      bumpScale: 0.046,
      roughnessMap: brickPillarMaps.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  // Independently cloned occluder-cutout materials for foreground/interior brick arches & partitions
  const brickCutoutWallMat = trackMat(applyOccluderCutout(brickShortMat.clone()));
  const brickCutoutPillarMat = trackMat(applyOccluderCutout(brickPillarMat.clone()));

  const hallFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorHallMaps.map,
      bumpMap: floorHallMaps.bumpMap,
      bumpScale: 0.028,
      roughnessMap: floorHallMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const wingFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorWingMaps.map,
      bumpMap: floorWingMaps.bumpMap,
      bumpScale: 0.028,
      roughnessMap: floorWingMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const causewayFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorCausewayMaps.map,
      bumpMap: floorCausewayMaps.bumpMap,
      bumpScale: 0.028,
      roughnessMap: floorCausewayMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const bossFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorBossMaps.map,
      bumpMap: floorBossMaps.bumpMap,
      bumpScale: 0.028,
      roughnessMap: floorBossMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const mossyCurbMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mossyCurbMaps.map,
      bumpMap: mossyCurbMaps.bumpMap,
      bumpScale: 0.036,
      roughnessMap: mossyCurbMaps.roughnessMap,
      roughness: 0.88,
      metalness: 0.03,
    }),
  );
  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: deckMaps.map,
      bumpMap: deckMaps.bumpMap,
      bumpScale: 0.032,
      roughnessMap: deckMaps.roughnessMap,
      roughness: 0.72,
      metalness: 0.28,
    }),
  );
  const bossChestMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dungeonTex.brassChestTex.map,
      bumpMap: dungeonTex.brassChestTex.bumpMap,
      bumpScale: 0.03,
      roughnessMap: dungeonTex.brassChestTex.roughnessMap,
      roughness: 0.62,
      metalness: 0.35,
    }),
  );
  const sideChestMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dungeonTex.ironMaintenanceChestTex.map,
      bumpMap: dungeonTex.ironMaintenanceChestTex.bumpMap,
      bumpScale: 0.032,
      roughnessMap: dungeonTex.ironMaintenanceChestTex.roughnessMap,
      roughness: 0.68,
      metalness: 0.28,
    }),
  );
  const chestInnerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#241b15', roughness: 0.95, metalness: 0.0 }),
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
    new THREE.MeshStandardMaterial({ color: '#8f9ea8', roughness: 0.88, metalness: 0.0 }),
  );
  const darkMasonryBottomMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#232c33', roughness: 0.96, metalness: 0.0 }),
  );
  const reservoirBedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#174450', roughness: 0.92, metalness: 0.0 }),
  );
  const waterMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: dungeonTex.culvertWater,
      transparent: true,
      opacity: 0.88,
      blending: THREE.NormalBlending,
      depthWrite: false,
    }),
  );
  const foamMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: dungeonTex.spillwayFoam,
      transparent: true,
      opacity: 0.78,
      blending: THREE.NormalBlending,
      depthWrite: false,
    }),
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

  const addFloorBlock = (
    x: number,
    topY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    topMat: THREE.Material,
    walkable = true,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), [
      mossyCurbMat,
      mossyCurbMat,
      topMat,
      darkMasonryBottomMat,
      mossyCurbMat,
      mossyCurbMat,
    ]);
    m.position.set(x, topY - h * 0.5, z);
    m.receiveShadow = true;
    m.userData.noCastShadow = true;
    group.add(m);
    if (walkable) walkableMeshes.push(m);
    return m;
  };

  const buildStaircase = (
    centerX: number,
    width: number,
    zStart: number,
    zEnd: number,
    yStart: number,
    yEnd: number,
    steps: number,
  ) => {
    const run = Math.abs(zStart - zEnd);
    const rise = yEnd - yStart;
    const stepDepth = run / steps;
    const stepGeo = trackGeo(new THREE.BoxGeometry(width, 0.18, stepDepth + 0.05));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const step = new THREE.Mesh(stepGeo, stoneTrimMat);
      step.position.set(
        centerX,
        yStart + t * rise - 0.07,
        THREE.MathUtils.lerp(zStart, zEnd, t),
      );
      step.receiveShadow = true;
      group.add(step);
    }
    const rampLen = Math.hypot(run, rise);
    const pitch = Math.atan2(rise, run);
    const curbGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.26, rampLen));
    const midZ = (zStart + zEnd) * 0.5;
    const midY = (yStart + yEnd) * 0.5 + 0.08;
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, mossyCurbMat);
      curb.position.set(centerX + side * (width * 0.5 + 0.11), midY, midZ);
      curb.rotation.x = pitch;
      group.add(curb);
    }
    const ramp = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(width, rampLen)), invisibleMat);
    ramp.position.set(centerX, (yStart + yEnd) * 0.5 + 0.02, midZ);
    ramp.rotation.x = -Math.PI / 2 + pitch;
    ramp.userData.noCastShadow = true;
    group.add(ramp);
    walkableMeshes.push(ramp);
  };

  // --- 1. Five-Zone 42x34 Waterworks Floors, Partitioned Reservoir & Twin Staircases ---
  // Zone 1: South Collector Hall (z: 9.6..16.2, x: -20.4..20.4, y = 0.0) + South Anti-Floating Skirt
  const southHallFloor = addFloorBlock(0, 0.0, 12.9, 40.8, 1.3, 6.6, hallFloorMat, true);
  addFloorBlock(0, -0.02, 18.6, 44.0, 1.3, 4.8, brickWallMat, false);

  // Lateral exterior masonry skirts preventing camera edge leaks at x = +-21
  addFloorBlock(-24.2, -0.02, 0.0, 7.6, 1.3, 36.0, brickWallMat, false);
  addFloorBlock(24.2, -0.02, 0.0, 7.6, 1.3, 36.0, brickWallMat, false);

  // Zone 2: Central Large-Scale Partitioned Main Reservoir (x: -6.4..6.4, z: -5.4..9.6)
  const reservoirBed = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(13.2, 15.4)),
    reservoirBedMat,
  );
  reservoirBed.rotation.x = -Math.PI / 2;
  reservoirBed.position.set(0, -0.68, 2.1);
  reservoirBed.userData.noCastShadow = true;
  group.add(reservoirBed);

  const reservoirWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(13.2, 15.4)), waterMat);
  reservoirWater.rotation.x = -Math.PI / 2;
  reservoirWater.position.set(0, -0.32, 2.1);
  reservoirWater.renderOrder = 2;
  reservoirWater.userData.noCastShadow = true;
  group.add(reservoirWater);

  // Intersecting Bluestone Causeways & Brick-Arch Footbridges across Central Reservoir (all >= 2.8m..3.8m wide)
  addFloorBlock(0, 0.0, 6.8, 3.6, 0.9, 5.6, causewayFloorMat, true); // South Central Causeway (x: -1.8..1.8)
  addFloorBlock(0, 0.0, 2.4, 6.0, 0.9, 3.2, causewayFloorMat, true); // Central Reservoir Hub Island (x: -3.0..3.0, z: 0.8..4.0)
  addFloorBlock(-4.7, 0.0, 2.4, 3.6, 0.72, 2.8, causewayFloorMat, true); // West Cross-Bridge (z: 1.0..3.8)
  addFloorBlock(4.7, 0.0, 2.4, 3.6, 0.72, 2.8, causewayFloorMat, true); // East Cross-Bridge (z: 1.0..3.8)
  addFloorBlock(0, 0.0, -4.5, 4.6, 0.9, 2.0, causewayFloorMat, true); // North Landing before Central Boss Stair

  // Spillway outfall drains & animated white foam strips along reservoir walls
  const foamStrips: Array<{ mesh: THREE.Mesh; baseW: number; baseD: number; phase: number }> = [];
  const foamGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  foamGeo.rotateX(-Math.PI / 2);
  const drainBoxGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.52, 0.9));
  const addSpillwayOutfall = (
    x: number,
    z: number,
    fw: number,
    fd: number,
    rotY: number,
    phase: number,
  ) => {
    const drain = new THREE.Mesh(
      drainBoxGeo,
      trackMat(new THREE.MeshBasicMaterial({ color: '#11262e' })),
    );
    drain.position.set(x, -0.14, z);
    drain.rotation.y = rotY;
    drain.userData.noCastShadow = true;
    group.add(drain);

    const fm = new THREE.Mesh(foamGeo, foamMat);
    fm.position.set(
      x + Math.cos(rotY) * (fw * 0.35),
      -0.305,
      z - Math.sin(rotY) * (fw * 0.35),
    );
    fm.rotation.y = rotY;
    fm.scale.set(fw, 1, fd);
    fm.renderOrder = 3;
    fm.userData.noCastShadow = true;
    group.add(fm);
    foamStrips.push({ mesh: fm, baseW: fw, baseD: fd, phase });
  };
  addSpillwayOutfall(-6.35, 6.8, 1.5, 1.2, 0, 0.2);
  addSpillwayOutfall(-6.35, -2.2, 1.5, 1.2, 0, 1.6);
  addSpillwayOutfall(6.35, 6.8, 1.5, 1.2, Math.PI, 0.9);
  addSpillwayOutfall(6.35, -2.2, 1.5, 1.2, Math.PI, 2.4);
  addSpillwayOutfall(-4.1, -5.32, 1.4, 1.3, -Math.PI / 2, 3.1);
  addSpillwayOutfall(4.1, -5.32, 1.4, 1.3, -Math.PI / 2, 4.3);

  // Zone 3: West Wing Reservoir Arcade (lower y = 0.0 + upper valve gallery y = 0.55)
  addFloorBlock(-13.2, 0.0, 2.1, 13.6, 1.3, 15.4, wingFloorMat, true); // x: -20.0..-6.4, z: -5.6..9.8
  // Recessed SW Dead-End Water Trough (x: -19.6..-17.6, z: 5.4..9.2)
  const westTroughWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.9, 3.7)), waterMat);
  westTroughWater.rotation.x = -Math.PI / 2;
  westTroughWater.position.set(-18.6, 0.015, 7.3);
  westTroughWater.renderOrder = 2;
  westTroughWater.userData.noCastShadow = true;
  group.add(westTroughWater);
  const westTroughCurb = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 0.22, 3.9)),
    rustIronMat,
  );
  westTroughCurb.position.set(-18.6, 0.0, 7.3);
  group.add(westTroughCurb);

  // West Upper Valve Gallery (y = 0.55, x: -19.8..-12.8, z: -8.6..-1.6) + 3.2m Stair (x: -17.6..-14.4, z: 0.4 -> -1.6)
  addFloorBlock(
    -16.3,
    DUNGEON_WEST_GALLERY_ELEVATION,
    -5.1,
    7.0,
    1.85,
    7.0,
    wingFloorMat,
    true,
  );
  buildStaircase(-16.0, 3.2, 0.4, -1.6, 0.0, DUNGEON_WEST_GALLERY_ELEVATION, 4);

  // Zone 4: East Wing Pump-Room Underpass & Hidden Maintenance Chamber (x: 6.4..20.0, z: -5.6..9.8, y = 0.0)
  addFloorBlock(13.2, 0.0, 2.1, 13.6, 1.3, 15.4, wingFloorMat, true);

  // Zone 5: North Twin-Stair Vaulted Boss Hall (y = 0.75, x: -10.4..14.4, z: -16.2..-7.6)
  addFloorBlock(
    2.0,
    DUNGEON_BOSS_HALL_ELEVATION,
    -11.9,
    24.8,
    2.05,
    8.6,
    bossFloorMat,
    true,
  );
  // Central Main Sluice Stair (width 4.0m >= 2.6m, x: -2.0..2.0, z: -5.4 -> -7.6)
  buildStaircase(0.0, 4.0, -5.4, -7.6, 0.0, DUNGEON_BOSS_HALL_ELEVATION, 5);
  // East Shortcut Loop Stair (width 3.4m >= 2.6m, x: 9.4..12.8, z: -5.4 -> -7.6)
  buildStaircase(11.1, 3.4, -5.4, -7.6, 0.0, DUNGEON_BOSS_HALL_ELEVATION, 5);

  // --- 2. Multi-Wing Red-Brick Arches, L-Partitions, Copper Pump Machinery & Occluder Cutouts ---
  // Outer East & West Perimeter Culvert Walls + Copper Pressure Mains
  const outerWallGeo = trackGeo(new THREE.BoxGeometry(1.2, 4.4, 33.2));
  const westOuterWall = new THREE.Mesh(outerWallGeo, brickWallMat);
  westOuterWall.position.set(-20.4, 2.1, 0.0);
  westOuterWall.receiveShadow = true;
  const eastOuterWall = new THREE.Mesh(outerWallGeo, brickWallMat);
  eastOuterWall.position.set(20.4, 2.1, 0.0);
  eastOuterWall.receiveShadow = true;
  group.add(westOuterWall, eastOuterWall);

  const buttressGeo = trackGeo(new THREE.BoxGeometry(0.7, 3.8, 0.9));
  for (const pz of [-13.0, -7.5, -2.0, 3.5, 9.0, 14.2]) {
    const bL = new THREE.Mesh(buttressGeo, brickPillarMat);
    bL.position.set(-19.65, 1.9, pz);
    const bR = new THREE.Mesh(buttressGeo, brickPillarMat);
    bR.position.set(19.65, 1.9, pz);
    group.add(bL, bR);
  }

  const mainPipeGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 32.0, 8));
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(mainPipeGeo, copperMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * 19.6, 3.05, 0.0);
    pipe.userData.noCastShadow = true;
    group.add(pipe);
  }

  // North Vaulted Hall Back Arches (low enough to showcase 5 skylight shafts in DungeonBackdrop)
  const northArchPierGeo = trackGeo(new THREE.BoxGeometry(2.6, 3.5, 0.8));
  for (const bx of [-8.8, -3.6, 2.4, 8.4, 13.0]) {
    const np = new THREE.Mesh(northArchPierGeo, brickPillarMat);
    np.position.set(bx, DUNGEON_BOSS_HALL_ELEVATION + 1.75, -16.2);
    group.add(np);
  }
  // retaining masonry walls separating lower reservoir/wings from North Boss Hall (z = -5.6..-7.6)
  const retainWallWest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.2, 2.6, 2.2)),
    brickShortMat,
  );
  retainWallWest.position.set(-6.3, 1.1, -6.6);
  const retainWallMid = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.1, 2.6, 2.2)),
    brickShortMat,
  );
  retainWallMid.position.set(5.7, 1.1, -6.6);
  const retainWallEast = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.8, 2.6, 2.2)),
    brickShortMat,
  );
  retainWallEast.position.set(16.4, 1.1, -6.6);
  group.add(retainWallWest, retainWallMid, retainWallEast);

  // South Collector Hall Foreground Divide Arches (all applyOccluderCutout so hero is never hidden!)
  const buildCutoutArchDivider = (x: number, z: number, w: number, h: number, d: number) => {
    const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), brickCutoutWallMat);
    wall.position.set(x, h * 0.5, z);
    group.add(wall);
    return wall;
  };
  // Dividers framing the 3 grand portals from South Hall (West Arch x:-12.2..-7.4, Center x:-2.0..2.0, East x:7.4..12.2)
  buildCutoutArchDivider(-4.7, 9.9, 5.2, 3.4, 0.85);
  buildCutoutArchDivider(4.7, 9.9, 5.2, 3.4, 0.85);
  // Overhead lintel beams spanning across West & East Wing entrances (purely visual at y = 3.2, applyOccluderCutout)
  const lintelGeo = trackGeo(new THREE.BoxGeometry(5.2, 0.55, 0.85));
  const westLintel = new THREE.Mesh(lintelGeo, brickCutoutWallMat);
  westLintel.position.set(-9.8, 3.15, 9.9);
  const eastLintel = new THREE.Mesh(lintelGeo, brickCutoutWallMat);
  eastLintel.position.set(9.8, 3.15, 9.9);
  group.add(westLintel, eastLintel);

  const fgColGeo = trackGeo(new THREE.BoxGeometry(0.95, 3.5, 0.95));
  for (const cx of [-12.5, -7.3, 7.3, 12.5]) {
    const col = new THREE.Mesh(fgColGeo, brickCutoutPillarMat);
    col.position.set(cx, 1.75, 9.9);
    group.add(col);
  }

  // West Wing L-Corridor Brick Partition Wall (splits Inner Reservoir Walk & Outer Bypass, applyOccluderCutout)
  buildCutoutArchDivider(-13.65, 6.0, 1.0, 3.1, 4.3);

  // East Wing Copper Pressure-Pump Machinery Cluster (x: 12.0..13.8, z: 4.8..7.8)
  const pumpCluster = new THREE.Group();
  pumpCluster.position.set(12.9, 0.0, 6.3);
  const pumpPlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.75, 0.34, 2.9)),
    stoneTrimMat,
  );
  pumpPlinth.position.set(0, 0.17, 0);
  const boilerGeo = trackGeo(new THREE.CylinderGeometry(0.54, 0.58, 2.15, 10));
  const boilerN = new THREE.Mesh(boilerGeo, copperMat);
  boilerN.position.set(0, 1.4, -0.72);
  const boilerS = new THREE.Mesh(boilerGeo, copperMat);
  boilerS.position.set(0, 1.4, 0.72);
  const boilerBandGeo = trackGeo(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 10));
  const bandN = new THREE.Mesh(boilerBandGeo, brassMat);
  bandN.position.set(0, 1.75, -0.72);
  const bandS = new THREE.Mesh(boilerBandGeo, brassMat);
  bandS.position.set(0, 1.75, 0.72);
  const crossPipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 8)),
    ironMat,
  );
  crossPipe.rotation.x = Math.PI / 2;
  crossPipe.position.set(0, 2.35, 0);
  pumpCluster.add(pumpPlinth, boilerN, boilerS, bandN, bandS, crossPipe);
  group.add(pumpCluster);
  addContactShadow(group, 12.9, 0.015, 6.3, 2.2, 3.3);

  // East Wing Hidden Maintenance Chamber L-Partition Wall (applyOccluderCutout, doorway z: -1.6..1.4 = 3.0m clear!)
  buildCutoutArchDivider(14.7, 2.9, 0.8, 3.0, 2.9);
  buildCutoutArchDivider(17.25, 4.15, 5.1, 3.0, 0.75);

  // --- 3. South Return Portal & Interactive Waterworks Guide Plaque ---
  const southPortalGroup = new THREE.Group();
  southPortalGroup.position.set(
    DUNGEON_SOUTH_PORTAL_POS.x,
    DUNGEON_SOUTH_PORTAL_POS.y,
    DUNGEON_SOUTH_PORTAL_POS.z,
  );
  const signPost = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.065, 0.08, 1.38, 6)),
    rustIronMat,
  );
  signPost.position.set(-1.45, 0.69, -0.15);
  const signBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.2, 0.56, 0.08)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: dungeonTex.signpostToForest,
        roughness: 0.86,
        metalness: 0.0,
      }),
    ),
  );
  signBoard.position.set(-1.45, 1.26, -0.1);
  const matStone = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.6, 0.08, 1.3)),
    stoneTrimMat,
  );
  matStone.position.set(0, 0.04, 0.15);
  matStone.userData.noCastShadow = true;
  const southHitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.9, 2.2, 2.2)), invisibleMat);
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

  // Waterworks Guide Plaque Pedestal in South Collector Hall
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(
    DUNGEON_GUIDE_PLAQUE_POS.x,
    DUNGEON_GUIDE_PLAQUE_POS.y,
    DUNGEON_GUIDE_PLAQUE_POS.z,
  );
  const plaquePedestal = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.72, 0.92, 0.44)),
    brickPillarMat,
  );
  plaquePedestal.position.set(0, 0.46, 0);
  const plaqueCap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.84, 0.1, 0.54)),
    stoneTrimMat,
  );
  plaqueCap.position.set(0, 0.94, 0);
  const plaqueFace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.98, 0.66, 0.08)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: dungeonTex.waterworksGuidePlaque,
        roughness: 0.58,
        metalness: 0.25,
      }),
    ),
  );
  plaqueFace.position.set(0, 1.32, 0.04);
  plaqueFace.rotation.x = -0.18;
  plaqueGroup.add(plaquePedestal, plaqueCap, plaqueFace);
  group.add(plaqueGroup);
  addContactShadow(
    group,
    DUNGEON_GUIDE_PLAQUE_POS.x,
    0.015,
    DUNGEON_GUIDE_PLAQUE_POS.z,
    1.15,
    0.82,
  );

  // --- 4. Dual Valve Contraptions (Valve #1 Main Sluice Bridge + Valve #2 East Loop Shortcut) ---
  const buildValveRig = (pos: { x: number; y: number; z: number }) => {
    const rigGroup = new THREE.Group();
    rigGroup.position.set(pos.x, pos.y, pos.z);
    const stand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 1.12, 8)),
      copperMat,
    );
    stand.position.set(0, 0.56, 0);
    const cap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.24, 0.16, 8)),
      ironMat,
    );
    cap.position.set(0, 0.08, 0);
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, 1.0, 0.26);
    const ring = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.32, 0.05, 6, 12)),
      rustIronMat,
    );
    const spokeGeo = trackGeo(new THREE.BoxGeometry(0.64, 0.055, 0.055));
    const spokeA = new THREE.Mesh(spokeGeo, rustIronMat);
    const spokeB = new THREE.Mesh(spokeGeo, rustIronMat);
    spokeB.rotation.z = Math.PI / 2;
    const nut = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 6)),
      brassMat,
    );
    nut.rotation.x = Math.PI / 2;
    nut.position.z = 0.03;
    wheelGroup.add(ring, spokeA, spokeB, nut);
    rigGroup.add(stand, cap, wheelGroup);
    group.add(rigGroup);
    addContactShadow(group, pos.x, pos.y + 0.015, pos.z, 1.05, 0.92);
    return { rigGroup, wheelGroup, hitMeshes: [stand, ring, nut, spokeA, spokeB] };
  };

  const mainValve = buildValveRig(DUNGEON_BRIDGE_VALVE_POS);
  const eastValve = buildValveRig(DUNGEON_EAST_VALVE_POS);

  // Contraption 1 Target: Central Reservoir Main Sluice Drawbridge & Iron Grate (x: -1.9..1.9, z: -3.5..0.8, width 3.8m)
  const centralBridgeGroup = new THREE.Group();
  centralBridgeGroup.position.set(0.0, 0.0, -1.35);
  const centralBridgeDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.24, 4.35)),
    deckMat,
  );
  centralBridgeDeck.position.set(0, -0.34, 0);
  centralBridgeDeck.receiveShadow = true;
  centralBridgeGroup.add(centralBridgeDeck);
  walkableMeshes.push(centralBridgeDeck);

  const centralRailGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.34, 4.25));
  const centralRailL = new THREE.Mesh(centralRailGeo, ironMat);
  centralRailL.position.set(-1.84, 0.08, 0);
  const centralRailR = new THREE.Mesh(centralRailGeo, ironMat);
  centralRailR.position.set(1.84, 0.08, 0);
  centralBridgeGroup.add(centralRailL, centralRailR);

  const centralGrateGroup = new THREE.Group();
  centralGrateGroup.position.set(0, 0, 1.95);
  const barGeo = trackGeo(new THREE.BoxGeometry(0.085, 1.55, 0.085));
  for (let gx = -1.5; gx <= 1.501; gx += 0.5) {
    const bar = new THREE.Mesh(barGeo, rustIronMat);
    bar.position.set(gx, 0.77, 0);
    centralGrateGroup.add(bar);
  }
  const centralGrateTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.55, 0.15, 0.14)),
    ironMat,
  );
  centralGrateTop.position.set(0, 1.48, 0);
  centralGrateGroup.add(centralGrateTop);
  centralBridgeGroup.add(centralGrateGroup);
  group.add(centralBridgeGroup);

  // Contraption 2 Target: East Wing Loop Shortcut Iron Grate (x: 9.4..12.8, z = -4.9, width 3.4m >= 2.6m)
  const eastShortcutFrame = new THREE.Group();
  eastShortcutFrame.position.set(11.1, 0.0, -4.9);
  const eastPillarGeo = trackGeo(new THREE.BoxGeometry(0.45, 2.3, 0.55));
  const eastPostL = new THREE.Mesh(eastPillarGeo, brickCutoutPillarMat);
  eastPostL.position.set(-1.92, 1.15, 0);
  const eastPostR = new THREE.Mesh(eastPillarGeo, brickCutoutPillarMat);
  eastPostR.position.set(1.92, 1.15, 0);
  const eastThreshold = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.6, 0.08, 0.44)),
    stoneTrimMat,
  );
  eastThreshold.position.set(0, 0.04, 0);
  eastThreshold.userData.noCastShadow = true;

  const eastGrateGroup = new THREE.Group();
  for (let gx = -1.4; gx <= 1.401; gx += 0.466) {
    const bar = new THREE.Mesh(barGeo, rustIronMat);
    bar.position.set(gx, 0.77, 0);
    eastGrateGroup.add(bar);
  }
  const eastGrateTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.35, 0.15, 0.14)),
    copperMat,
  );
  eastGrateTop.position.set(0, 1.48, 0);
  eastGrateGroup.add(eastGrateTop);
  eastShortcutFrame.add(eastPostL, eastPostR, eastThreshold, eastGrateGroup);
  group.add(eastShortcutFrame);

  // --- 5. Two Persistent Chests: East Maintenance Chest & North Guard Boss Brass Chest ---
  const buildHingedChest = (
    pos: { x: number; y: number; z: number },
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    rotY = 0,
  ) => {
    const cGroup = new THREE.Group();
    cGroup.position.set(pos.x, pos.y, pos.z);
    cGroup.rotation.y = rotY;
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    body.position.set(0, h * 0.5, 0);
    const interior = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w - 0.16, 0.12, d - 0.16)),
      chestInnerMat,
    );
    interior.position.set(0, h - 0.02, 0);
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, h, -d * 0.5);
    const lid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.04, 0.2, d + 0.04)), mat);
    lid.position.set(0, 0.1, d * 0.5);
    lidPivot.add(lid);
    cGroup.add(body, interior, lidPivot);
    group.add(cGroup);
    addContactShadow(group, pos.x, pos.y + 0.015, pos.z, w * 1.32, d * 1.38);
    return { cGroup, body, lid, lidPivot };
  };

  const sideChest = buildHingedChest(DUNGEON_SIDE_CHEST_POS, 1.02, 0.5, 0.68, sideChestMat, -0.25);
  const bossChest = buildHingedChest(DUNGEON_BOSS_CHEST_POS, 1.22, 0.58, 0.8, bossChestMat, 0);

  // --- 6. Pure NormalBlending Skylight God-Rays (7), Low Damp Mist Ribbons (12) & Droplet Motes (24) ---
  // Strictly NormalBlending only, zero dynamic local lights, shadow casting disabled
  const skylightRaySpecs: ReadonlyArray<{
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    opacity: number;
    tiltZ: number;
    phase: number;
  }> = [
    { x: 0.0, y: 4.5, z: 12.2, w: 3.2, h: 9.2, opacity: 0.14, tiltZ: 0.15, phase: 0.0 },
    { x: 0.0, y: 4.4, z: 2.4, w: 3.8, h: 9.4, opacity: 0.16, tiltZ: 0.14, phase: 1.1 },
    { x: -10.4, y: 4.4, z: -1.6, w: 2.9, h: 9.0, opacity: 0.13, tiltZ: 0.16, phase: 2.2 },
    { x: -16.0, y: 4.9, z: -6.2, w: 2.7, h: 9.0, opacity: 0.15, tiltZ: 0.13, phase: 3.1 },
    { x: 10.8, y: 4.4, z: -1.2, w: 3.0, h: 9.0, opacity: 0.13, tiltZ: 0.15, phase: 4.0 },
    { x: 17.4, y: 4.3, z: 2.2, w: 2.4, h: 8.8, opacity: 0.13, tiltZ: 0.14, phase: 4.9 },
    { x: 2.4, y: 5.3, z: -11.6, w: 4.4, h: 9.8, opacity: 0.17, tiltZ: 0.12, phase: 5.7 },
  ];
  const skylightRays = skylightRaySpecs.map((cfg) => {
    const geo = trackGeo(new THREE.PlaneGeometry(cfg.w, cfg.h));
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        map: dungeonTex.skylightRayTex,
        transparent: true,
        opacity: cfg.opacity,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cfg.x, cfg.y, cfg.z);
    mesh.rotation.set(-0.16, 0, cfg.tiltZ);
    mesh.renderOrder = 8;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.noCastShadow = true;
    group.add(mesh);
    return { mesh, mat, cfg };
  });

  // Low damp mist ribbons hovering over reservoir water & stone corridors (12 wisps, NormalBlending)
  const dampMistStates = [
    { x: -3.6, baseY: 0.12, z: 6.4, w: 5.4, h: 1.0, speed: 0.24, minX: -6.2, maxX: 6.2, phase: 0.3 },
    { x: 3.4, baseY: 0.12, z: 5.2, w: 5.2, h: 0.96, speed: -0.22, minX: -6.2, maxX: 6.2, phase: 1.5 },
    { x: -3.2, baseY: 0.1, z: -2.0, w: 5.6, h: 1.04, speed: 0.26, minX: -6.2, maxX: 6.2, phase: 2.7 },
    { x: 3.8, baseY: 0.1, z: -3.2, w: 5.2, h: 0.98, speed: -0.25, minX: -6.2, maxX: 6.2, phase: 3.9 },
    { x: -11.0, baseY: 0.32, z: 5.6, w: 5.0, h: 0.95, speed: 0.2, minX: -18.8, maxX: -7.2, phase: 0.8 },
    { x: -10.4, baseY: 0.32, z: -2.4, w: 5.2, h: 0.98, speed: -0.22, minX: -18.8, maxX: -7.2, phase: 2.1 },
    { x: -16.0, baseY: 0.88, z: -5.2, w: 4.8, h: 0.92, speed: 0.18, minX: -19.2, maxX: -13.2, phase: 3.4 },
    { x: 10.6, baseY: 0.32, z: 7.4, w: 5.2, h: 0.96, speed: -0.21, minX: 7.2, maxX: 18.8, phase: 1.2 },
    { x: 11.4, baseY: 0.32, z: -1.8, w: 5.4, h: 0.98, speed: 0.22, minX: 7.2, maxX: 18.8, phase: 2.9 },
    { x: 0.0, baseY: 0.34, z: 12.8, w: 6.0, h: 1.05, speed: 0.2, minX: -14.0, maxX: 14.0, phase: 4.4 },
    { x: -3.2, baseY: 1.08, z: -11.2, w: 5.8, h: 1.04, speed: 0.22, minX: -9.5, maxX: 13.5, phase: 1.9 },
    { x: 6.8, baseY: 1.08, z: -13.2, w: 5.8, h: 1.04, speed: -0.2, minX: -9.5, maxX: 13.5, phase: 5.1 },
  ];
  const dampMistGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const dampMistMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: dungeonTex.dampMistRibbonTex,
      transparent: true,
      opacity: 0.24,
      blending: THREE.NormalBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  const dampMistInst = new THREE.InstancedMesh(dampMistGeo, dampMistMat, dampMistStates.length);
  dampMistInst.renderOrder = 6;
  dampMistInst.castShadow = false;
  dampMistInst.receiveShadow = false;
  group.add(dampMistInst);

  // Water-droplet skylight motes (24 crisp pixel sparkles, NormalBlending, castShadow = false)
  const dropletCount = 24;
  const dropletStates = Array.from({ length: dropletCount }, (_, i) => {
    const inNorthHall = i >= 18;
    const t = (i * 0.6180339887) % 1;
    const u = ((i * 5 + 2) % dropletCount) / dropletCount;
    return {
      x: inNorthHall ? -8.5 + t * 21.0 : -18.0 + u * 36.0,
      z: inNorthHall ? -14.8 + u * 6.4 : -4.8 + t * 19.2,
      minY: inNorthHall ? 1.15 : 0.4,
      maxY: inNorthHall ? 4.4 : 3.8,
      y: (inNorthHall ? 1.15 : 0.4) + ((i * 0.37) % 2.8),
      fallSpeed: 0.32 + (i % 4) * 0.11,
      scale: 0.85 + (i % 3) * 0.2,
      phase: i * 1.41,
    };
  });
  const dropletGeo = trackGeo(new THREE.PlaneGeometry(0.12, 0.12));
  const dropletMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: dungeonTex.dropletSparkleTex,
      transparent: true,
      opacity: 0.8,
      blending: THREE.NormalBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  const dropletInst = new THREE.InstancedMesh(dropletGeo, dropletMat, dropletCount);
  dropletInst.renderOrder = 7;
  dropletInst.castShadow = false;
  dropletInst.receiveShadow = false;
  group.add(dropletInst);

  const fxDummy = new THREE.Object3D();

  // --- 7. Five Dungeon Enemy Standees (4 Patrol/Ambush Guards + 1 Mini-Boss Automaton) ---
  interface DungeonEnemyRunner {
    spawnId: string;
    templateId: string;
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
    defaultFacesLeft: boolean;
    phase: number;
    defeated: boolean;
    cooldownRemainingSec: number;
  }

  const enemyRunners: DungeonEnemyRunner[] = [];
  const roamingEnemies: RoamingEnemyAnchor[] = [];

  let syncedOnce = false;
  let bridgeOpened = false;
  let bridgeProgress = 0;
  let eastShortcutOpened = false;
  let eastShortcutProgress = 0;
  let sideChestOpened = false;
  let sideChestProgress = 0;
  let bossChestClaimed = false;
  let bossChestProgress = 0;

  const interactables: WorldInteractable[] = [
    {
      id: 'dungeon-guide-plaque',
      kind: 'dungeon_guide_plaque',
      label: '阅览：水工区导览铭牌',
      position: new THREE.Vector3(
        DUNGEON_GUIDE_PLAQUE_POS.x,
        DUNGEON_GUIDE_PLAQUE_POS.y,
        DUNGEON_GUIDE_PLAQUE_POS.z,
      ),
      interactRadius: 2.0,
      hitMeshes: [plaquePedestal, plaqueCap, plaqueFace],
    },
    {
      id: 'dungeon-bridge-valve',
      kind: 'dungeon_bridge_valve',
      label: '检查：1 号主泄水阀门',
      position: new THREE.Vector3(
        DUNGEON_BRIDGE_VALVE_POS.x,
        DUNGEON_BRIDGE_VALVE_POS.y,
        DUNGEON_BRIDGE_VALVE_POS.z,
      ),
      interactRadius: 2.05,
      hitMeshes: mainValve.hitMeshes,
    },
    {
      id: 'dungeon-east-shortcut-valve',
      kind: 'dungeon_east_shortcut_valve',
      label: '检查：2 号侧翼检修阀门',
      position: new THREE.Vector3(
        DUNGEON_EAST_VALVE_POS.x,
        DUNGEON_EAST_VALVE_POS.y,
        DUNGEON_EAST_VALVE_POS.z,
      ),
      interactRadius: 2.05,
      hitMeshes: eastValve.hitMeshes,
    },
    {
      id: SLUICE_DUNGEON_SIDE_CHEST_ID,
      kind: 'dungeon_side_chest',
      label: '开启：暗渠维修箱',
      position: new THREE.Vector3(
        DUNGEON_SIDE_CHEST_POS.x,
        DUNGEON_SIDE_CHEST_POS.y,
        DUNGEON_SIDE_CHEST_POS.z,
      ),
      interactRadius: 1.95,
      hitMeshes: [sideChest.body, sideChest.lid],
      isAvailable: () => !sideChestOpened,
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
      interactRadius: 2.05,
      hitMeshes: [bossChest.body, bossChest.lid],
    },
  ];

  const getBaseEnemySprite = (templateId: string): {
    tex: THREE.CanvasTexture;
    defaultFacesLeft: boolean;
  } => {
    if (templateId === 'bronze_automaton') {
      return { tex: dungeonTex.enemyAutomatonSprite, defaultFacesLeft: true };
    }
    if (templateId === 'sluice_crab') {
      return { tex: dungeonTex.enemyCrabSprite, defaultFacesLeft: true };
    }
    if (templateId === 'moss_beetle') {
      return { tex: dungeonTex.enemyBeetleSprite, defaultFacesLeft: false };
    }
    return { tex: dungeonTex.enemyMothSprite, defaultFacesLeft: false };
  };

  DUNGEON_ENEMIES.forEach((spec, idx) => {
    const isBoss = spec.enemyTemplateId === 'bronze_automaton';
    const standeeW = isBoss ? 1.28 : 0.92;
    const standeeH = isBoss ? 1.6 : 1.22;
    const startWp = spec.waypoints[0];
    const spriteInfo = getBaseEnemySprite(spec.enemyTemplateId);
    const clonedTex = spriteInfo.tex.clone();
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
      isBoss ? 1.18 : 0.84,
      isBoss ? 0.62 : 0.46,
    );
    group.add(root);

    const runner: DungeonEnemyRunner = {
      spawnId: spec.id,
      templateId: spec.enemyTemplateId,
      isBoss,
      root,
      mesh,
      shadow,
      spriteTex: clonedTex,
      waypoints: spec.waypoints,
      wpIndex: 1 % spec.waypoints.length,
      pauseRemaining: 0.45 * idx,
      speed: spec.patrolSpeed,
      pauseSec: spec.pauseSec,
      baseY: spec.elevation,
      standeeH,
      facingLeft: spriteInfo.defaultFacesLeft,
      defaultFacesLeft: spriteInfo.defaultFacesLeft,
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

  // --- 8. Accurate Labyrinth Obstacles (all corridors/bridges/stairs >= 2.8m..4.0m clear width) ---
  const baseObstacles: ObstacleRect[] = [
    // Outer East & West perimeter brick walls
    { minX: -21.0, maxX: -19.5, minZ: -17.0, maxZ: 17.0 },
    { minX: 19.5, maxX: 21.0, minZ: -17.0, maxZ: 17.0 },
    // South Collector Hall foreground arch dividers (leaving West Arch x:-12.0..-7.8, Center x:-1.8..1.8, East x:7.8..12.0 wide open!)
    { minX: -7.75, maxX: -2.05, minZ: 9.42, maxZ: 10.36 },
    { minX: 2.05, maxX: 7.75, minZ: 9.42, maxZ: 10.36 },
    { minX: -13.0, maxX: -12.02, minZ: 9.42, maxZ: 10.36 },
    { minX: 12.02, maxX: 13.0, minZ: 9.42, maxZ: 10.36 },
    // South Hall Guide Plaque pedestal
    { minX: 2.32, maxX: 3.28, minZ: 11.26, maxZ: 11.94 },

    // Central Partitioned Reservoir 4 Deep-Water Cells (keeping N-S causeway x:-1.8..1.8 & E-W cross-bridges z:1.0..3.8 open!)
    { minX: -6.38, maxX: -1.85, minZ: 3.85, maxZ: 9.55 },
    { minX: 1.85, maxX: 6.38, minZ: 3.85, maxZ: 9.55 },
    { minX: -6.38, maxX: -1.95, minZ: -5.45, maxZ: 0.95 },
    { minX: 1.95, maxX: 6.38, minZ: -5.45, maxZ: 0.95 },

    // West Wing L-Corridor partition wall & SW Dead-End Water Trough
    { minX: -14.2, maxX: -13.1, minZ: 3.85, maxZ: 8.15 },
    { minX: -19.8, maxX: -17.52, minZ: 5.32, maxZ: 9.28 },
    // West Upper Valve Gallery parapets (leaving 3.2m West Stair x:-17.6..-14.4 open!)
    { minX: -13.05, maxX: -12.58, minZ: -8.8, maxZ: -1.38 },
    { minX: -14.38, maxX: -12.58, minZ: -1.82, maxZ: -1.36 },
    { minX: -19.8, maxX: -17.62, minZ: -1.82, maxZ: -1.36 },
    { minX: -19.8, maxX: -12.58, minZ: -9.2, maxZ: -8.45 },
    // Valve #1 pedestal
    { minX: -16.45, maxX: -15.55, minZ: -6.85, maxZ: -5.95 },

    // East Wing Copper Pressure-Pump Cluster
    { minX: 11.98, maxX: 13.82, minZ: 4.82, maxZ: 7.78 },
    // East Wing Hidden Maintenance Chamber L-Partition (leaving 3.0m north doorway z:-1.6..1.4 open!)
    { minX: 14.28, maxX: 15.12, minZ: 1.45, maxZ: 4.45 },
    { minX: 14.28, maxX: 19.8, minZ: 3.78, maxZ: 4.52 },
    // East Maintenance Chest & Valve #2 pedestal
    { minX: 17.02, maxX: 18.18, minZ: 1.76, maxZ: 2.64 },
    { minX: 13.75, maxX: 14.65, minZ: -4.05, maxZ: -3.15 },

    // North Retaining Masonry & Twin-Stair Vaulted Boss Hall Walls
    // (leaving 4.0m Central Stair x:-2.0..2.0 & 3.4m East Shortcut Stair x:9.4..12.8 open!)
    { minX: -12.6, maxX: -2.04, minZ: -7.75, maxZ: -5.45 },
    { minX: 2.04, maxX: 9.36, minZ: -7.75, maxZ: -5.45 },
    { minX: 12.84, maxX: 19.8, minZ: -7.75, maxZ: -5.45 },
    { minX: -11.0, maxX: -10.1, minZ: -16.4, maxZ: -7.5 },
    { minX: 14.1, maxX: 15.2, minZ: -16.4, maxZ: -7.5 },
    { minX: -10.6, maxX: 14.6, minZ: -16.5, maxZ: -15.75 },
    // North Guard Boss Brass Chest footprint
    { minX: 1.72, maxX: 3.08, minZ: -14.88, maxZ: -13.92 },
  ];

  const centralBridgeLockedBlocker: ObstacleRect = {
    minX: -2.02,
    maxX: 2.02,
    minZ: -3.55,
    maxZ: 0.85,
  };
  const eastShortcutLockedBlocker: ObstacleRect = {
    minX: 9.25,
    maxX: 12.95,
    minZ: -5.4,
    maxZ: -4.4,
  };
  const obstacles: ObstacleRect[] = [
    ...baseObstacles,
    centralBridgeLockedBlocker,
    eastShortcutLockedBlocker,
  ];

  const rebuildObstacles = () => {
    obstacles.length = 0;
    obstacles.push(...baseObstacles);
    if (!bridgeOpened) {
      obstacles.push(centralBridgeLockedBlocker);
    }
    if (!eastShortcutOpened) {
      obstacles.push(eastShortcutLockedBlocker);
    }
  };

  const applyBridgePose = (p: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), 3);
    mainValve.wheelGroup.rotation.z = -Math.PI * 2.25 * eased;
    centralBridgeDeck.position.y = THREE.MathUtils.lerp(-0.34, -0.12, eased);
    centralGrateGroup.position.y = THREE.MathUtils.lerp(0, -1.72, eased);
    centralGrateGroup.visible = p < 0.96;
  };

  const applyEastShortcutPose = (p: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), 3);
    eastValve.wheelGroup.rotation.z = -Math.PI * 2.25 * eased;
    eastGrateGroup.position.y = THREE.MathUtils.lerp(0, -1.68, eased);
    eastGrateGroup.visible = p < 0.96;
  };

  const applySideChestPose = (p: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), 3);
    sideChest.lidPivot.rotation.x = -THREE.MathUtils.degToRad(102) * eased;
  };

  const applyBossChestPose = (p: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), 3);
    bossChest.lidPivot.rotation.x = -THREE.MathUtils.degToRad(104) * eased;
  };

  const gridSpec: GridSpec = {
    originX: -4.0,
    originZ: 9.0,
    cols: 8,
    rows: 6,
    cellSize: 1.0,
    elevation: 0.0,
  };

  return {
    group,
    platformMesh: southHallFloor,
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
      minX: DUNGEON_WALK_BOUNDS.minX,
      maxX: DUNGEON_WALK_BOUNDS.maxX,
      minZ: DUNGEON_WALK_BOUNDS.minZ,
      maxZ: DUNGEON_WALK_BOUNDS.maxZ,
      platformEdgeZ: 16.4,
      platformTopY: 0.0,
      trackTopY: 0.0,
    },
    syncWorldState({
      dungeonBridgeValveOpened,
      dungeonEastShortcutOpened,
      dungeonSideChestOpened,
      dungeonRewardClaimed,
    }) {
      const wantBridge = Boolean(dungeonBridgeValveOpened);
      const wantEast = Boolean(dungeonEastShortcutOpened);
      const wantSideChest = Boolean(dungeonSideChestOpened);
      const wantBossChest = Boolean(dungeonRewardClaimed);

      if (!syncedOnce) {
        syncedOnce = true;
        bridgeOpened = wantBridge;
        bridgeProgress = wantBridge ? 1 : 0;
        eastShortcutOpened = wantEast;
        eastShortcutProgress = wantEast ? 1 : 0;
        sideChestOpened = wantSideChest;
        sideChestProgress = wantSideChest ? 1 : 0;
        bossChestClaimed = wantBossChest;
        bossChestProgress = wantBossChest ? 1 : 0;
        applyBridgePose(bridgeProgress);
        applyEastShortcutPose(eastShortcutProgress);
        applySideChestPose(sideChestProgress);
        applyBossChestPose(bossChestProgress);
        rebuildObstacles();
        return;
      }

      let obstaclesDirty = false;
      if (wantBridge !== bridgeOpened) {
        bridgeOpened = wantBridge;
        obstaclesDirty = true;
      }
      if (wantEast !== eastShortcutOpened) {
        eastShortcutOpened = wantEast;
        obstaclesDirty = true;
      }
      if (obstaclesDirty) {
        rebuildObstacles();
      }
      sideChestOpened = wantSideChest;
      bossChestClaimed = wantBossChest;
    },
    update(elapsed: number, camera?: THREE.Camera, dt?: number) {
      const stepDt = Math.min(Math.max(dt ?? 0.016, 0), 0.05);

      backdrop.update(elapsed, camera, stepDt);

      // Gentle reservoir water & spillway foam animation
      dungeonTex.culvertWater.offset.x = (elapsed * 0.065) % 1;
      dungeonTex.culvertWater.offset.y = -(elapsed * 0.045) % 1;
      for (const f of foamStrips) {
        const w = Math.sin(elapsed * 2.4 + f.phase);
        f.mesh.scale.set(f.baseW * (1 + w * 0.07), 1, f.baseD * (1 + w * 0.05));
      }

      // Skylight shafts breathing softly (NormalBlending)
      for (const ray of skylightRays) {
        const pulse = Math.sin(elapsed * 0.6 + ray.cfg.phase) * 0.02;
        ray.mat.opacity = THREE.MathUtils.clamp(ray.cfg.opacity + pulse, 0.08, 0.22);
        ray.mesh.position.x = ray.cfg.x + Math.sin(elapsed * 0.34 + ray.cfg.phase) * 0.14;
      }

      // Low damp mist ribbons drifting over reservoir & corridors (NormalBlending)
      for (let i = 0; i < dampMistStates.length; i++) {
        const m = dampMistStates[i];
        m.x = wrapRange(m.x + m.speed * stepDt, m.minX, m.maxX);
        const bobY = Math.sin(elapsed * 0.85 + m.phase) * 0.05;
        const stretch = 1 + Math.sin(elapsed * 0.55 + m.phase) * 0.08;
        fxDummy.position.set(m.x, m.baseY + bobY, m.z);
        if (camera) {
          fxDummy.rotation.set(
            0,
            Math.atan2(camera.position.x - m.x, camera.position.z - m.z) * 0.3,
            0,
          );
        } else {
          fxDummy.rotation.set(0, 0, 0);
        }
        fxDummy.scale.set(m.w * stretch, m.h, 1);
        fxDummy.updateMatrix();
        dampMistInst.setMatrixAt(i, fxDummy.matrix);
      }
      dampMistInst.instanceMatrix.needsUpdate = true;

      // Descending skylight water-droplet sparkles (NormalBlending)
      for (let i = 0; i < dropletStates.length; i++) {
        const d = dropletStates[i];
        d.y -= d.fallSpeed * stepDt;
        if (d.y < d.minY) {
          d.y = d.maxY;
        }
        const swayX = Math.sin(elapsed * 1.4 + d.phase) * 0.1;
        const glint = d.scale * (0.82 + Math.sin(elapsed * 3.1 + d.phase) * 0.2);
        fxDummy.position.set(d.x + swayX, d.y, d.z);
        if (camera) {
          fxDummy.rotation.set(
            0,
            Math.atan2(camera.position.x - d.x, camera.position.z - d.z),
            0,
          );
        } else {
          fxDummy.rotation.set(0, 0, 0);
        }
        fxDummy.scale.setScalar(glint);
        fxDummy.updateMatrix();
        dropletInst.setMatrixAt(i, fxDummy.matrix);
      }
      dropletInst.instanceMatrix.needsUpdate = true;

      // Animate dual valves, retractable iron grates & dual chests
      const targetBridge = bridgeOpened ? 1 : 0;
      if (Math.abs(bridgeProgress - targetBridge) > 0.001) {
        const dir = targetBridge > bridgeProgress ? 1 : -1;
        bridgeProgress = THREE.MathUtils.clamp(bridgeProgress + dir * stepDt * 1.25, 0, 1);
        applyBridgePose(bridgeProgress);
      }

      const targetEast = eastShortcutOpened ? 1 : 0;
      if (Math.abs(eastShortcutProgress - targetEast) > 0.001) {
        const dir = targetEast > eastShortcutProgress ? 1 : -1;
        eastShortcutProgress = THREE.MathUtils.clamp(
          eastShortcutProgress + dir * stepDt * 1.35,
          0,
          1,
        );
        applyEastShortcutPose(eastShortcutProgress);
      }

      const targetSideChest = sideChestOpened ? 1 : 0;
      if (Math.abs(sideChestProgress - targetSideChest) > 0.001) {
        const dir = targetSideChest > sideChestProgress ? 1 : -1;
        sideChestProgress = THREE.MathUtils.clamp(sideChestProgress + dir * stepDt * 1.8, 0, 1);
        applySideChestPose(sideChestProgress);
      }

      const targetBossChest = bossChestClaimed ? 1 : 0;
      if (Math.abs(bossChestProgress - targetBossChest) > 0.001) {
        const dir = targetBossChest > bossChestProgress ? 1 : -1;
        bossChestProgress = THREE.MathUtils.clamp(bossChestProgress + dir * stepDt * 1.8, 0, 1);
        applyBossChestPose(bossChestProgress);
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
                const sameAsDefault = wantLeft === runner.defaultFacesLeft;
                runner.spriteTex.repeat.x = sameAsDefault ? 1 : -1;
                runner.spriteTex.offset.x = sameAsDefault ? 0 : 1;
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
        const hover =
          runner.templateId === 'mist_moth' ? 0.14 + Math.sin(elapsed * 3.8 + runner.phase) * 0.07 : 0;
        runner.mesh.scale.y = breath;
        runner.mesh.position.y = runner.standeeH * 0.5 * breath + hover;
        runner.shadow.scale.set(
          runner.isBoss ? 1.18 : 0.84 - hover * 0.4,
          runner.isBoss ? 0.62 : 0.46 - hover * 0.2,
          1,
        );
      }
    },
    dispose() {
      backdrop.dispose();
      group.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) obj.dispose();
      });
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
  worldWidth: DUNGEON_WORLD_WIDTH,
  worldDepth: DUNGEON_WORLD_DEPTH,
  hasTacticalMode: false,
  atmosphere: {
    backgroundColor: DUNGEON_BG_TOP_HEX,
    fogColor: DUNGEON_BG_TOP_HEX,
    fogDensity: 0,
    fogMode: 'none',
    hemiSkyColor: '#d8eef5',
    hemiGroundColor: '#5e5652',
    hemiIntensity: 1.24,
    dirColor: '#fff3db',
    dirIntensity: 1.72,
    dirPosition: [9, 22, 13],
    fillColor: '#98c7d9',
    fillIntensity: 0.48,
    fillPosition: [-10, 10, 15],
    pointLightColor: '#ffdca8',
    pointLightIntensity: 0,
    pointLightDistance: 0.1,
    particleMode: 'none',
    shadowExtent: 23.5,
    bloomStrength: 0.1,
    bloomThreshold: 0.94,
    vignetteStrength: 0.18,
    tiltShiftMaxBlur: 0,
  },
  exploreSpawn: { x: 0.0, z: 12.2 },
  tacticalStage: TOWN_PLAZA_STAGE,
  tacticalZones: [],
  buildDiorama: buildDungeonDiorama,
};
