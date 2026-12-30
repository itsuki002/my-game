import * as THREE from 'three';
import { TOWN_PLATEAU_STAGE, TOWN_PLAZA_STAGE } from '../../logic/TacticalEngine';
import { applyOccluderCutout } from '../../render/OccluderCutout';
import {
  clonePixelPbrMaps,
  clonePixelTexture,
  type PixelPbrMaps,
  type PixelTextures,
} from '../../render/PixelTextureGen';
import type { GridSpec, ObstacleRect } from '../../render/StationDiorama';
import type {
  AnomalyAnchor,
  BiomeDefinition,
  BiomeDioramaResult,
  PortalAnchor,
  TacticalZone,
  WorldInteractable,
} from '../BiomeTypes';
import {
  type AtmosphereEffectHandle,
  UNIFIED_WIND,
  createAmbientMotePool,
  createButterflyPool,
  createChimneySmokePool,
  createDappledShadows,
  createGodRays,
  createTerracedCloudShadow,
  createWaterDepthLayer,
} from '../../render/AtmosphereEffects';
import { createPixelTrees, type PixelTreePlacement } from '../../render/PixelTrees';
import { TOWN_SKY_TOP_HEX, createTownBackdrop } from './TownBackdrop';
import { generateTownTextures } from './TownTextures';

/** Continuous terrain height function across plateau, stone stairs, arched bridge, and waterfront. */
export function getTownElevation(x: number, z: number): number {
  // North Upper Plateau (timber village)
  if (z <= -3.0) {
    return 0.8;
  }
  // West & East stone stair slopes connecting plateau (z=-3.0, y=0.8) to promenade (z=-1.0, y=0.0)
  if (z > -3.0 && z < -1.0) {
    const onWestStairs = x >= -6.4 && x <= -3.6;
    const onEastStairs = x >= 3.6 && x <= 6.4;
    if (onWestStairs || onEastStairs) {
      return 0.8 * ((-1.0 - z) / 2.0);
    }
  }
  // Central arched stone bridge spanning shallow river (z=0.2..3.0, peaking at y=0.45)
  if (z > 0.2 && z < 3.0 && Math.abs(x) <= 1.45) {
    return 0.45 * Math.sin(Math.PI * ((z - 0.2) / 2.8));
  }
  // North riverbank promenade & South waterfront cobblestone streets
  return 0.0;
}

const SLICE_A_PLAZA: TacticalZone = {
  id: 'town-plaza',
  name: '水岸广场',
  promptLabel: '推演：水岸广场',
  originX: -2.0,
  originZ: 3.5,
  elevation: 0.0,
  cols: 8,
  rows: 6,
  cellSize: 1.0,
  stage: TOWN_PLAZA_STAGE,
};

const SLICE_B_PLATEAU: TacticalZone = {
  id: 'town-plateau',
  name: '高台空地',
  promptLabel: '推演：高台空地',
  originX: -10.0,
  originZ: -9.0,
  elevation: 0.8,
  cols: 8,
  rows: 6,
  cellSize: 1.0,
  stage: TOWN_PLATEAU_STAGE,
};

function makeBoxMaterials(
  basePbr: PixelPbrMaps,
  w: number,
  h: number,
  d: number,
  density: number,
  bumpScale: number,
  metalness: number,
  trackedTextures: THREE.Texture[],
  trackedMaterials: THREE.Material[],
  clampV = false,
): THREE.MeshStandardMaterial[] {
  const specs: Array<[number, number]> = [
    [d * density, clampV ? 1 : h * density],
    [d * density, clampV ? 1 : h * density],
    [w * density, d * density],
    [w * density, d * density],
    [w * density, clampV ? 1 : h * density],
    [w * density, clampV ? 1 : h * density],
  ];
  return specs.map(([rx, ry]) => {
    const pbr = clonePixelPbrMaps(basePbr, rx, ry, trackedTextures, clampV);
    const mat = new THREE.MeshStandardMaterial({
      map: pbr.map,
      bumpMap: pbr.bumpMap,
      bumpScale,
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness,
    });
    trackedMaterials.push(mat);
    return mat;
  });
}

function buildTownDiorama(sharedTextures: PixelTextures): BiomeDioramaResult {
  const townTex = generateTownTextures();
  const group = new THREE.Group();
  const trackedGeometries = new Set<THREE.BufferGeometry>();
  const trackedMaterials: THREE.Material[] = [];
  const trackedTextures: THREE.Texture[] = [];
  const walkableMeshes: THREE.Object3D[] = [];
  const contactShadowMeshes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeometries.add(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMaterials.push(m);
    return m;
  };

  // Shared zero-cost grounding decal material for building/prop bases & wall feet
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: townTex.contactShadow,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      fog: false,
    }),
  );
  const contactPlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const addContactShadow = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
  ) => {
    const decal = new THREE.Mesh(contactPlaneGeo, contactShadowMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(x, y, z);
    decal.scale.set(w, d, 1);
    decal.userData.noCastShadow = true;
    parent.add(decal);
    contactShadowMeshes.push(decal);
  };

  // --- Shared PBR Materials (64x64 tileable maps halve UV repeat to preserve 16 px/m texel density) ---
  const grassTopPbr = clonePixelPbrMaps(townTex.grassDusk, 6.5, 1.75, trackedTextures);
  const cobbleSouthPbr = clonePixelPbrMaps(townTex.cobblePlaza, 6.5, 1.75, trackedTextures);
  const cobblePromPbr = clonePixelPbrMaps(townTex.cobblePlaza, 6.5, 0.4, trackedTextures);
  const quayWallPbr = clonePixelPbrMaps(townTex.quayWallWet, 2.0, 1.0, trackedTextures, true);
  const cottageWallPbr = clonePixelPbrMaps(townTex.cottageWall, 1.0, 1.0, trackedTextures, true);
  const cottageStonePbr = clonePixelPbrMaps(townTex.quayWallWet, 1.2, 1.0, trackedTextures, true);
  const roofPbr = clonePixelPbrMaps(townTex.roofShingle, 1.1, 0.8, trackedTextures);
  const dirtPathPbr = clonePixelPbrMaps(townTex.dirtPath, 3.0, 0.6, trackedTextures);
  const timberPbr = clonePixelPbrMaps(townTex.timberGrain, 1.5, 1.2, trackedTextures);
  const woodBoardPbr = clonePixelPbrMaps(townTex.timberGrain, 6.0, 0.5, trackedTextures);
  const darkBeamPbr = clonePixelPbrMaps(townTex.timberGrain, 1.2, 1.2, trackedTextures);
  const stoneTrimPbr = clonePixelPbrMaps(townTex.cobblePlaza, 1.5, 0.8, trackedTextures);
  const earthSideX = clonePixelTexture(sharedTextures.earthCrossSection, 10, 1.2);
  const earthSideZ = clonePixelTexture(sharedTextures.earthCrossSection, 14, 1.2);
  const waterAnimTex = clonePixelTexture(townTex.waterTile, 12, 1.8);
  trackedTextures.push(earthSideX, earthSideZ, waterAnimTex);

  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassTopPbr.map,
      bumpMap: grassTopPbr.bumpMap,
      bumpScale: 0.026,
      roughnessMap: grassTopPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const cobbleSouthMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: cobbleSouthPbr.map,
      bumpMap: cobbleSouthPbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: cobbleSouthPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const cobblePromMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: cobblePromPbr.map,
      bumpMap: cobblePromPbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: cobblePromPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const cobbleWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: quayWallPbr.map,
      bumpMap: quayWallPbr.bumpMap,
      bumpScale: 0.052,
      roughnessMap: quayWallPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const timberWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: timberPbr.map,
      bumpMap: timberPbr.bumpMap,
      bumpScale: 0.038,
      roughnessMap: timberPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const roofShingleMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: roofPbr.map,
        bumpMap: roofPbr.bumpMap,
        bumpScale: 0.052,
        roughnessMap: roofPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
      }),
    ),
  );
  const darkBeamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#7a583b',
      map: darkBeamPbr.map,
      bumpMap: darkBeamPbr.bumpMap,
      bumpScale: 0.036,
      roughnessMap: darkBeamPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const stoneTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTrimPbr.map,
      bumpMap: stoneTrimPbr.bumpMap,
      bumpScale: 0.042,
      roughnessMap: stoneTrimPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  // Dedicated shared cottage structural materials (cutout applies ONLY to cottages & trees)
  const cottageTimberMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: cottageWallPbr.map,
        bumpMap: cottageWallPbr.bumpMap,
        bumpScale: 0.038,
        roughnessMap: cottageWallPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.03,
      }),
    ),
  );
  const cottageStoneMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: cottageStonePbr.map,
        bumpMap: cottageStonePbr.bumpMap,
        bumpScale: 0.05,
        roughnessMap: cottageStonePbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
      }),
    ),
  );
  const cottageBeamMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7a583b',
        map: darkBeamPbr.map,
        bumpMap: darkBeamPbr.bumpMap,
        bumpScale: 0.036,
        roughnessMap: darkBeamPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.03,
      }),
    ),
  );
  const cottagePlinthMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: stoneTrimPbr.map,
        bumpMap: stoneTrimPbr.bumpMap,
        bumpScale: 0.042,
        roughnessMap: stoneTrimPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
      }),
    ),
  );
  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#39404d', roughness: 0.45, metalness: 0.65 }),
  );
  const dirtPathMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dirtPathPbr.map,
      bumpMap: dirtPathPbr.bumpMap,
      bumpScale: 0.032,
      roughnessMap: dirtPathPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const woodBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: woodBoardPbr.map,
      bumpMap: woodBoardPbr.bumpMap,
      bumpScale: 0.038,
      roughnessMap: woodBoardPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const baseSideXMat = trackMat(
    new THREE.MeshStandardMaterial({ map: earthSideX, roughness: 0.94, metalness: 0.0 }),
  );
  const baseSideZMat = trackMat(
    new THREE.MeshStandardMaterial({ map: earthSideZ, roughness: 0.94, metalness: 0.0 }),
  );
  const darkBottomMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#433935', roughness: 0.95, metalness: 0.0 }),
  );
  const riverbedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#2f7082', roughness: 0.9, metalness: 0.04 }),
  );
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: waterAnimTex,
      emissive: new THREE.Color('#2c8499'),
      emissiveMap: waterAnimTex,
      emissiveIntensity: 0.18,
      roughness: 0.42,
      metalness: 0.05,
      opacity: 0.66,
      transparent: true,
      depthWrite: false,
    }),
  );
  // Daytime windows reflect cool sky softly (no strong night emissive glow)
  const houseWindowMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: townTex.houseWindowWarm,
        emissive: new THREE.Color('#dbeeff'),
        emissiveMap: townTex.houseWindowWarm,
        emissiveIntensity: 0.12,
        roughness: 0.25,
        metalness: 0.1,
      }),
    ),
  );
  const foliageWarmMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({ color: '#689950', roughness: 0.84, metalness: 0.02 }),
    ),
  );

  // --- 1. Cutaway Diorama Rock Base (25.4 x 1.6 x 19.4) ---
  const rockBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(25.4, 1.6, 19.4)), [
    baseSideXMat,
    baseSideXMat,
    darkBottomMat,
    darkBottomMat,
    baseSideZMat,
    baseSideZMat,
  ]);
  rockBase.position.set(0, -1.6, 0);
  rockBase.userData.noCastShadow = true;
  group.add(rockBase);

  // --- 2. South Waterfront Cobblestone Platform (z: 3.0..10.0, top y = 0.0) ---
  const southPlatform = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(26.0, 0.8, 7.0)),
    [cobbleWallMat, cobbleWallMat, cobbleSouthMat, darkBottomMat, cobbleWallMat, cobbleWallMat],
  );
  southPlatform.position.set(0, -0.4, 6.5);
  southPlatform.userData.noCastShadow = true;
  group.add(southPlatform);
  walkableMeshes.push(southPlatform);

  // Wooden waterfront boardwalk strip along south river quay
  const boardwalkGeo = trackGeo(new THREE.BoxGeometry(10.8, 0.04, 0.72));
  const boardWest = new THREE.Mesh(boardwalkGeo, woodBoardMat);
  boardWest.position.set(-7.1, 0.008, 3.38);
  boardWest.userData.noCastShadow = true;
  const boardEast = new THREE.Mesh(boardwalkGeo, woodBoardMat);
  boardEast.position.set(7.1, 0.008, 3.38);
  boardEast.userData.noCastShadow = true;
  group.add(boardWest, boardEast);

  // Stone quay curbs framing river channel
  const curbGeo = trackGeo(new THREE.BoxGeometry(26.0, 0.14, 0.24));
  const northCurb = new THREE.Mesh(curbGeo, stoneTrimMat);
  northCurb.position.set(0, -0.02, 0.12);
  const southCurb = new THREE.Mesh(curbGeo, stoneTrimMat);
  southCurb.position.set(0, -0.02, 3.08);
  group.add(northCurb, southCurb);

  // --- 3. North Riverbank Promenade (z: -1.0..0.2, top y = 0.0) ---
  const northPromenade = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(26.0, 0.8, 1.2)),
    [cobbleWallMat, cobbleWallMat, cobblePromMat, darkBottomMat, cobbleWallMat, cobbleWallMat],
  );
  northPromenade.position.set(0, -0.4, -0.4);
  northPromenade.userData.noCastShadow = true;
  group.add(northPromenade);
  walkableMeshes.push(northPromenade);

  // --- 4. Shallow River Channel (z: 0.2..3.0, water surface y = -0.35) ---
  const riverbed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(26.0, 0.1, 2.8)), riverbedMat);
  riverbed.position.set(0, -0.78, 1.6);
  riverbed.userData.noCastShadow = true;
  group.add(riverbed);

  const waterPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(26.0, 2.8)), waterMat);
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.set(0, -0.35, 1.6);
  waterPlane.renderOrder = 1;
  waterPlane.userData.noCastShadow = true;
  group.add(waterPlane);

  // --- 5. North Upper Plateau (z: -10.0..-3.0, top y = 0.8) ---
  const upperPlateau = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(26.0, 1.6, 7.0)),
    [baseSideXMat, baseSideXMat, grassMat, darkBottomMat, cobbleWallMat, baseSideZMat],
  );
  upperPlateau.position.set(0, 0.0, -6.5);
  upperPlateau.userData.noCastShadow = true;
  group.add(upperPlateau);
  walkableMeshes.push(upperPlateau);

  // Rural dirt path strips (y = 0.806, NO negative polygonOffset)
  const addPathStrip = (x: number, z: number, w: number, d: number) => {
    const strip = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), dirtPathMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.806, z);
    strip.userData.noCastShadow = true;
    group.add(strip);
  };
  addPathStrip(0.0, -4.4, 21.0, 1.25);
  addPathStrip(-5.0, -3.6, 2.2, 1.6);
  addPathStrip(5.0, -3.6, 2.2, 1.6);
  addPathStrip(6.8, -5.6, 1.5, 4.0);

  // Retaining stone embankment split around West (x=-6.2..-3.8) and East (x=3.8..6.2) stairs
  const wallMats = makeBoxMaterials(
    townTex.quayWallWet,
    1,
    0.8,
    2,
    0.5,
    0.052,
    0.04,
    trackedTextures,
    trackedMaterials,
    true,
  );
  const embSegs: Array<[number, number, number]> = [
    [-9.65, -2.0, 6.7],
    [0.0, -2.0, 7.4],
    [9.65, -2.0, 6.7],
  ];
  for (const [cx, cz, width] of embSegs) {
    const emb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 0.8, 2.0)), wallMats);
    emb.position.set(cx, 0.4, cz);
    group.add(emb);
    walkableMeshes.push(emb);
    addContactShadow(group, cx, 0.012, -0.95, width, 0.42);
  }
  addContactShadow(group, -5.0, 0.012, -0.95, 2.6, 0.36);
  addContactShadow(group, 5.0, 0.012, -0.95, 2.6, 0.36);

  // Two Stone Staircases (6 stepped treads each from y=0.8 to y=0.0)
  const stairTreadGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.14, 0.36));
  const stairSideGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.96, 2.06));
  for (const stairX of [-5.0, 5.0]) {
    for (let i = 0; i < 6; i++) {
      const frac = (i + 0.5) / 6;
      const topY = 0.8 * (1 - frac);
      const tread = new THREE.Mesh(stairTreadGeo, stoneTrimMat);
      tread.position.set(stairX, topY - 0.07, -3.0 + (i + 0.5) * (2.0 / 6));
      group.add(tread);
      walkableMeshes.push(tread);
    }
    const leftCheek = new THREE.Mesh(stairSideGeo, cobbleWallMat);
    leftCheek.position.set(stairX - 1.28, 0.42, -2.0);
    const rightCheek = new THREE.Mesh(stairSideGeo, cobbleWallMat);
    rightCheek.position.set(stairX + 1.28, 0.42, -2.0);
    group.add(leftCheek, rightCheek);
  }

  // --- 6. Central Arched Stone Bridge (9 deck segments peaking at y = 0.45) ---
  const bridgeDeckGeo = trackGeo(new THREE.BoxGeometry(2.55, 0.16, 0.36));
  const bridgeParapetGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.36, 0.36));
  const bridgeSegs = 9;
  for (let i = 0; i < bridgeSegs; i++) {
    const u = (i + 0.5) / bridgeSegs;
    const z = 0.2 + u * 2.8;
    const y = 0.45 * Math.sin(Math.PI * u);
    const slope = (0.45 * Math.PI / 2.8) * Math.cos(Math.PI * u);
    const rotX = -Math.atan(slope);

    const seg = new THREE.Mesh(bridgeDeckGeo, stoneTrimMat);
    seg.position.set(0, y - 0.08, z);
    seg.rotation.x = rotX;
    group.add(seg);
    walkableMeshes.push(seg);

    const pL = new THREE.Mesh(bridgeParapetGeo, cobbleWallMat);
    pL.position.set(-1.32, y + 0.14, z);
    const pR = new THREE.Mesh(bridgeParapetGeo, cobbleWallMat);
    pR.position.set(1.32, y + 0.14, z);
    group.add(pL, pR);
  }
  // Curved stone arch piers anchoring bridge into riverbed
  const pierGeo = trackGeo(new THREE.BoxGeometry(2.8, 0.72, 0.34));
  const northPier = new THREE.Mesh(pierGeo, cobbleWallMat);
  northPier.position.set(0, -0.42, 0.36);
  const southPier = new THREE.Mesh(pierGeo, cobbleWallMat);
  southPier.position.set(0, -0.42, 2.84);
  group.add(northPier, southPier);

  // --- 7. Shared Cottage Builder (0 PointLights; glowing emissive windows only) ---
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const windowPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.5));
  const doorPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.52, 0.86));
  const chimneyGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.75, 0.32));

  const addCottage = (
    cx: number,
    baseY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    rotY = 0,
    isStoneLower = false,
  ) => {
    const house = new THREE.Group();
    house.position.set(cx, baseY, cz);
    house.rotation.y = rotY;

    // Wall shell
    const body = new THREE.Mesh(unitBoxGeo, isStoneLower ? cottageStoneMat : cottageTimberMat);
    body.scale.set(w, h, d);
    body.position.y = h * 0.5;
    house.add(body);

    // Timber foundation plinth
    const plinth = new THREE.Mesh(unitBoxGeo, cottagePlinthMat);
    plinth.scale.set(w + 0.1, 0.18, d + 0.1);
    plinth.position.y = 0.09;
    house.add(plinth);

    // Pitched dual-slope shingled roof
    const slopeLen = d * 0.58 + 0.25;
    const roofAngle = 0.52;
    const roofFront = new THREE.Mesh(unitBoxGeo, roofShingleMat);
    roofFront.scale.set(w + 0.42, 0.12, slopeLen);
    roofFront.position.set(0, h + Math.sin(roofAngle) * slopeLen * 0.44, d * 0.28);
    roofFront.rotation.x = roofAngle;

    const roofBack = new THREE.Mesh(unitBoxGeo, roofShingleMat);
    roofBack.scale.set(w + 0.42, 0.12, slopeLen);
    roofBack.position.set(0, h + Math.sin(roofAngle) * slopeLen * 0.44, -d * 0.28);
    roofBack.rotation.x = -roofAngle;

    const ridge = new THREE.Mesh(unitBoxGeo, cottageBeamMat);
    ridge.scale.set(w + 0.48, 0.14, 0.18);
    ridge.position.set(0, h + Math.sin(roofAngle) * slopeLen * 0.88, 0);

    const gable = new THREE.Mesh(unitBoxGeo, isStoneLower ? cottageTimberMat : cottageBeamMat);
    gable.scale.set(w - 0.04, 0.48, d * 0.46);
    gable.position.set(0, h + 0.22, 0);
    house.add(gable, roofFront, roofBack, ridge);

    // Chimney
    const chimney = new THREE.Mesh(chimneyGeo, cottageStoneMat);
    chimney.position.set(w * 0.26, h + 0.65, -d * 0.18);
    house.add(chimney);

    // Glowing warm windows (front & side) + wooden door
    const winL = new THREE.Mesh(windowPlaneGeo, houseWindowMat);
    winL.position.set(-w * 0.26, h * 0.56, d * 0.5 + 0.015);
    winL.userData.noCastShadow = true;
    const winR = new THREE.Mesh(windowPlaneGeo, houseWindowMat);
    winR.position.set(w * 0.26, h * 0.56, d * 0.5 + 0.015);
    winR.userData.noCastShadow = true;
    const winSide = new THREE.Mesh(windowPlaneGeo, houseWindowMat);
    winSide.rotation.y = Math.PI * 0.5;
    winSide.position.set(w * 0.5 + 0.015, h * 0.56, 0);
    winSide.userData.noCastShadow = true;
    const door = new THREE.Mesh(doorPlaneGeo, cottageBeamMat);
    door.position.set(0, 0.44, d * 0.5 + 0.012);
    house.add(winL, winR, winSide, door);
    addContactShadow(house, 0, 0.012, 0, w + 0.55, d + 0.55);

    group.add(house);
  };

  // 5 Upper Plateau Timber Cottages
  addCottage(-11.4, 0.8, -5.8, 1.9, 1.55, 2.2, Math.PI * 0.5);
  addCottage(0.5, 0.8, -7.8, 2.5, 1.65, 2.0, 0);
  addCottage(4.6, 0.8, -6.2, 2.3, 1.5, 2.0, 0);
  addCottage(8.8, 0.8, -7.4, 2.5, 1.7, 2.1, -0.08);
  addCottage(10.7, 0.8, -4.5, 2.1, 1.45, 1.9, -Math.PI * 0.5);

  // 2 South Waterfront Stone-Timber Cottages
  addCottage(-10.5, 0.0, 5.8, 2.5, 1.85, 2.3, Math.PI * 0.5, true);
  addCottage(10.2, 0.0, 6.4, 2.5, 1.75, 2.2, -Math.PI * 0.5, true);

  // --- 8. Slice A & Slice B Aligned Tactical Props ---
  const addSolidBox = (x: number, baseY: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(unitBoxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, baseY + h * 0.5, z);
    group.add(m);
    return m;
  };

  // Slice A Props (originX = -2.0, originZ = 3.5, y = 0.0)
  // [0, 0] -> (-1.5, 4.0): bridgehead crates
  addSolidBox(-1.55, 0, 4.0, 0.62, 0.48, 0.58, timberWallMat);
  addSolidBox(-1.26, 0, 4.18, 0.38, 0.32, 0.38, darkBeamMat);
  // [5, 1] -> (3.5, 5.0): riverside wooden bench
  addSolidBox(3.5, 0, 5.0, 0.88, 0.24, 0.38, woodBoardMat);
  addSolidBox(3.5, 0.24, 4.86, 0.88, 0.26, 0.08, darkBeamMat);
  // [1, 4] -> (-0.5, 8.0): stone planter
  addSolidBox(-0.5, 0, 8.0, 0.72, 0.36, 0.72, stoneTrimMat);
  addSolidBox(-0.5, 0.36, 8.0, 0.54, 0.16, 0.54, foliageWarmMat);
  // [6, 4] -> (4.5, 8.0): quay stone bollard cluster
  addSolidBox(4.5, 0, 8.0, 0.48, 0.58, 0.48, cobbleWallMat);

  // Slice B Props (originX = -10.0, originZ = -9.0, y = 0.8)
  // [0..1, 0] -> (-9.5, -8.5) & (-8.5, -8.5): firewood shed
  addSolidBox(-9.0, 0.8, -8.5, 1.75, 0.86, 0.72, timberWallMat);
  const shedRoof = new THREE.Mesh(unitBoxGeo, roofShingleMat);
  shedRoof.scale.set(1.9, 0.1, 0.9);
  shedRoof.position.set(-9.0, 1.7, -8.5);
  shedRoof.rotation.x = 0.22;
  group.add(shedRoof);
  addContactShadow(group, -9.0, 0.812, -8.5, 2.05, 1.05);
  // [6..7, 0] -> (-3.5, -8.5) & (-2.5, -8.5): northeast wood fence corner
  addSolidBox(-3.0, 0.8, -8.5, 1.85, 0.55, 0.16, darkBeamMat);
  // [5, 2] -> (-4.5, -6.5): village stone well
  const wellBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.58, 8)), stoneTrimMat);
  wellBase.position.set(-4.5, 1.09, -6.5);
  const wellRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.56, 0.38, 4)), roofShingleMat);
  wellRoof.position.set(-4.5, 2.02, -6.5);
  wellRoof.rotation.y = Math.PI * 0.25;
  group.add(wellBase, wellRoof);
  addContactShadow(group, -4.5, 0.812, -6.5, 1.25, 1.25);
  addSolidBox(-4.84, 0.8, -6.5, 0.08, 1.05, 0.08, darkBeamMat);
  addSolidBox(-4.16, 0.8, -6.5, 0.08, 1.05, 0.08, darkBeamMat);
  // [5, 3] -> (-4.5, -5.5): rustic fence divider
  addSolidBox(-4.5, 0.8, -5.5, 0.18, 0.58, 0.88, darkBeamMat);
  // [0, 3] -> (-9.5, -5.5): west wooden barrel/post (emissive cap, NO PointLight)
  const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.56, 8)), timberWallMat);
  barrel.position.set(-9.5, 1.08, -5.5);
  group.add(barrel);

  // --- 9. InstancedMesh Batching: Trees (26), Wooden Fences (34), Bollards (16) ---
  const dummy = new THREE.Object3D();

  const townTreePlacements: PixelTreePlacement[] = [
    // North plateau border & courtyard (13)
    { x: -12.0, y: 0.8, z: -8.5, scale: 1.05, kind: 'cypress' },
    { x: -10.8, y: 0.8, z: -8.9, scale: 0.92, kind: 'oak' },
    { x: -7.2, y: 0.8, z: -8.8, scale: 1.12, kind: 'oak' },
    { x: -1.4, y: 0.8, z: -8.8, scale: 0.95, kind: 'cypress' },
    { x: 4.5, y: 0.8, z: -8.7, scale: 1.08, kind: 'oak' },
    { x: 6.8, y: 0.8, z: -8.6, scale: 1.0, kind: 'cypress' },
    { x: 11.4, y: 0.8, z: -8.2, scale: 1.1, kind: 'oak' },
    { x: 11.9, y: 0.8, z: -6.6, scale: 0.94, kind: 'cypress' },
    { x: -11.8, y: 0.8, z: -3.9, scale: 0.92, kind: 'blossom_shrub' },
    { x: -8.2, y: 0.8, z: -3.6, scale: 0.84, kind: 'blossom_shrub' },
    { x: 2.5, y: 0.8, z: -3.8, scale: 0.86, kind: 'blossom_shrub' },
    { x: 7.8, y: 0.8, z: -4.1, scale: 1.0, kind: 'oak' },
    { x: 11.8, y: 0.8, z: -3.5, scale: 0.9, kind: 'blossom_shrub' },
    // South waterfront & plaza (9)
    { x: -12.0, y: 0.0, z: 3.8, scale: 0.96, kind: 'oak' },
    { x: -11.8, y: 0.0, z: 8.6, scale: 1.08, kind: 'oak' },
    { x: -9.2, y: 0.0, z: 8.8, scale: 0.9, kind: 'blossom_shrub' },
    { x: -5.2, y: 0.0, z: 8.9, scale: 0.86, kind: 'blossom_shrub' },
    { x: -3.2, y: 0.0, z: 4.4, scale: 0.82, kind: 'blossom_shrub' },
    { x: 7.5, y: 0.0, z: 4.3, scale: 0.92, kind: 'blossom_shrub' },
    { x: 8.8, y: 0.0, z: 8.7, scale: 1.05, kind: 'oak' },
    { x: 11.8, y: 0.0, z: 8.4, scale: 0.98, kind: 'cypress' },
    { x: 12.3, y: 0.0, z: 5.85, scale: 0.92, kind: 'blossom_shrub' },
    // North promenade riverside accents (4)
    { x: -7.5, y: 0.0, z: -0.4, scale: 0.78, kind: 'blossom_shrub' },
    { x: 7.8, y: 0.0, z: -0.4, scale: 0.8, kind: 'blossom_shrub' },
    { x: -2.4, y: 0.0, z: -0.45, scale: 0.72, kind: 'blossom_shrub' },
    { x: 2.6, y: 0.0, z: -0.45, scale: 0.74, kind: 'blossom_shrub' },
    // West flank border trees (7, anchored on West visual margin wings)
    { x: -13.8, y: 0.8, z: -8.1, scale: 1.1, kind: 'oak' },
    { x: -15.2, y: 0.8, z: -5.6, scale: 0.96, kind: 'cypress' },
    { x: -17.4, y: 0.8, z: -7.8, scale: 1.12, kind: 'oak' },
    { x: -18.8, y: 0.8, z: -4.4, scale: 0.98, kind: 'cypress' },
    { x: -14.2, y: 0.0, z: 5.4, scale: 1.04, kind: 'oak' },
    { x: -16.6, y: 0.0, z: 7.2, scale: 1.08, kind: 'cypress' },
    { x: -18.4, y: 0.0, z: 4.4, scale: 0.95, kind: 'blossom_shrub' },
    // East plateau & bank border trees (6, keeping eastTrail lane z=3.0..5.1 clear)
    { x: 14.0, y: 0.8, z: -8.2, scale: 1.08, kind: 'cypress' },
    { x: 16.2, y: 0.8, z: -6.4, scale: 0.98, kind: 'oak' },
    { x: 18.8, y: 0.8, z: -7.6, scale: 1.1, kind: 'cypress' },
    { x: 19.2, y: 0.0, z: 1.6, scale: 0.96, kind: 'oak' },
    { x: 20.6, y: 0.0, z: 6.4, scale: 1.05, kind: 'cypress' },
    { x: 18.4, y: 0.0, z: 7.8, scale: 1.0, kind: 'blossom_shrub' },
  ];

  // Fence posts & rails
  const fencePts: Array<[number, number, number, number]> = [];
  for (let x = -12.0; x <= -6.8; x += 0.95) fencePts.push([x, 0.8, -3.12, 0]);
  for (let x = -3.2; x <= 3.2; x += 1.05) fencePts.push([x, 0.8, -3.12, 0]);
  for (let x = 6.8; x <= 12.0; x += 0.95) fencePts.push([x, 0.8, -3.12, 0]);
  for (let x = -11.5; x <= -6.5; x += 1.25) fencePts.push([x, 0.0, 9.55, 0]);
  for (let x = 6.5; x <= 11.5; x += 1.25) fencePts.push([x, 0.0, 9.55, 0]);

  const fencePostGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.5, 0.11));
  const fenceRailGeo = trackGeo(new THREE.BoxGeometry(1.02, 0.08, 0.07));
  const postInst = new THREE.InstancedMesh(fencePostGeo, darkBeamMat, fencePts.length);
  const railInst = new THREE.InstancedMesh(fenceRailGeo, timberWallMat, fencePts.length);
  fencePts.forEach(([fx, fy, fz, ry], i) => {
    dummy.position.set(fx, fy + 0.25, fz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(fx, fy + 0.34, fz);
    dummy.updateMatrix();
    railInst.setMatrixAt(i, dummy.matrix);
  });
  postInst.instanceMatrix.needsUpdate = true;
  railInst.instanceMatrix.needsUpdate = true;
  group.add(postInst, railInst);

  // Stone quay bollards along river edges
  const bollardCoords: Array<[number, number]> = [
    [-11.0, 3.2], [-9.0, 3.2], [-7.0, 3.2], [-5.0, 3.2], [-3.0, 3.2], [-1.85, 3.2],
    [1.85, 3.2], [3.0, 3.2], [5.0, 3.2], [7.0, 3.2], [9.0, 3.2], [11.0, 3.2],
    [-8.5, 0.06], [-3.5, 0.06], [3.5, 0.06], [8.5, 0.06],
  ];
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.36, 6));
  const bollardInst = new THREE.InstancedMesh(bollardGeo, stoneTrimMat, bollardCoords.length);
  bollardCoords.forEach(([bx, bz], i) => {
    dummy.position.set(bx, 0.18, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollardInst.setMatrixAt(i, dummy.matrix);
  });
  bollardInst.instanceMatrix.needsUpdate = true;
  group.add(bollardInst);

  // --- 10. EXACTLY 3 Real Streetlamps (PointLights <= 3 redline!) ---
  const lampPostGeo = trackGeo(new THREE.BoxGeometry(0.11, 2.15, 0.11));
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.32));
  const lampBulbGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.24, 0.18));
  const emissiveBulbs: THREE.MeshStandardMaterial[] = [];

  const lampDefs: Array<{ x: number; baseY: number; z: number; lightPos: THREE.Vector3 }> = [
    { x: 1.65, baseY: 0.0, z: 3.25, lightPos: new THREE.Vector3(1.65, 2.35, 3.25) }, // Bridgehead lamp
    { x: 4.5, baseY: 0.0, z: 6.0, lightPos: new THREE.Vector3(4.5, 2.35, 6.0) }, // Slice A plaza lamp [6,2]
    { x: -2.5, baseY: 0.8, z: -5.5, lightPos: new THREE.Vector3(-2.5, 3.15, -5.5) }, // Plateau lamp
  ];

  const lampLightPositions: THREE.Vector3[] = [];
  for (const l of lampDefs) {
    const post = new THREE.Mesh(lampPostGeo, ironMat);
    post.position.set(l.x, l.baseY + 1.075, l.z);
    const hood = new THREE.Mesh(lampHeadGeo, ironMat);
    hood.position.set(l.x, l.baseY + 2.22, l.z);
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f2ead8',
        emissive: new THREE.Color('#ffe0a8'),
        emissiveIntensity: 0.25,
        roughness: 0.25,
      }),
    );
    emissiveBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(lampBulbGeo, bulbMat);
    bulb.position.set(l.x, l.baseY + 2.04, l.z);
    bulb.userData.noCastShadow = true;
    group.add(post, hood, bulb);
    lampLightPositions.push(l.lightPos);
  }

  // --- 11. East Real-World Exit (Stone Arched Bridge + Vine Timber Arch + Signpost -> 「风车草坡」) ---
  const createEastSignTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 48;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#5c3c22';
      g.fillRect(0, 0, 96, 48);
      g.fillStyle = '#a87c4f';
      g.fillRect(3, 3, 74, 42);
      // Pointed arrow tip on right (+X direction)
      g.fillStyle = '#a87c4f';
      g.beginPath();
      g.moveTo(77, 3);
      g.lineTo(93, 24);
      g.lineTo(77, 45);
      g.closePath();
      g.fill();
      // Cream top highlight grain
      g.fillStyle = '#d4ad7d';
      g.fillRect(6, 6, 68, 5);
      g.fillStyle = '#755030';
      g.fillRect(6, 36, 68, 4);
      // Crisp pixel arrow glyph & wooden rivets
      g.fillStyle = '#3b2414';
      g.fillRect(62, 22, 16, 4);
      g.fillRect(72, 16, 4, 16);
      g.fillRect(76, 19, 4, 10);
      g.fillRect(80, 22, 4, 4);
      // Stylized readable text
      g.fillStyle = '#2d1c10';
      g.font = 'bold 14px "Noto Serif SC", sans-serif';
      g.textBaseline = 'middle';
      g.fillText('风车坡', 10, 24);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    trackedTextures.push(tex);
    return tex;
  };

  const eastExitGroup = new THREE.Group();
  const exitZ = 4.05;

  // Cobble apron & eastward arched stone bridge extending past x=13.0 into countryside trail
  const bridgeDeckPbr = clonePixelPbrMaps(townTex.cobblePlaza, 2.25, 0.7, trackedTextures);
  const bridgeDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: bridgeDeckPbr.map,
      bumpMap: bridgeDeckPbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: bridgeDeckPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const eastRoadApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.2, 0.24, 2.0)),
    bridgeDeckMat,
  );
  eastRoadApron.position.set(12.2, -0.1, exitZ);
  eastExitGroup.add(eastRoadApron);

  // Arched stone bridge spans (x = 13.0..17.8)
  const archSpanCount = 6;
  const archSegGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.28, 1.96));
  const parapetGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.34, 0.16));
  for (let i = 0; i < archSpanCount; i++) {
    const t = i / (archSpanCount - 1);
    const segX = 13.2 + t * 4.4;
    const archY = Math.sin(t * Math.PI) * 0.36;
    const seg = new THREE.Mesh(archSegGeo, bridgeDeckMat);
    seg.position.set(segX, archY - 0.14, exitZ);
    seg.rotation.z = Math.cos(t * Math.PI) * 0.14;
    eastExitGroup.add(seg);

    const railN = new THREE.Mesh(parapetGeo, stoneTrimMat);
    railN.position.set(segX, archY + 0.16, exitZ - 0.89);
    const railS = new THREE.Mesh(parapetGeo, stoneTrimMat);
    railS.position.set(segX, archY + 0.16, exitZ + 0.89);
    eastExitGroup.add(railN, railS);
  }
  // Bridge stone abutments & scenic continuation path curving up toward east meadow
  const eastAbutmentGeo = trackGeo(new THREE.BoxGeometry(0.9, 1.5, 2.2));
  const eastAbutmentW = new THREE.Mesh(eastAbutmentGeo, cobbleWallMat);
  eastAbutmentW.position.set(13.1, -0.82, exitZ);
  const eastAbutmentE = new THREE.Mesh(eastAbutmentGeo, cobbleWallMat);
  eastAbutmentE.position.set(17.7, -0.78, exitZ);
  eastExitGroup.add(eastAbutmentW, eastAbutmentE);

  // Grounded east grass bank beyond stone bridge abutment (non-walkable visual margin)
  const eastBank = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.4, 0.8, 9.8)),
    [cobbleWallMat, cobbleWallMat, grassMat, darkBottomMat, cobbleWallMat, cobbleWallMat],
  );
  eastBank.position.set(21.8, -0.4, 5.1);
  eastBank.userData.noCastShadow = true;
  eastExitGroup.add(eastBank);

  const eastTrail = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.4, 1.9)), dirtPathMat);
  eastTrail.rotation.x = -Math.PI / 2;
  eastTrail.position.set(21.8, 0.008, exitZ);
  eastTrail.userData.noCastShadow = true;
  eastExitGroup.add(eastTrail);

  // Side brook passing underneath the east stone arched bridge (z = 0.2..10.0, flush at y = -0.35)
  const eastBrookBed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.6, 0.1, 9.8)), riverbedMat);
  eastBrookBed.position.set(15.3, -0.78, 5.1);
  eastBrookBed.userData.noCastShadow = true;
  eastExitGroup.add(eastBrookBed);

  const eastBrookTex = clonePixelTexture(townTex.waterTile, 2.2, 4.5);
  trackedTextures.push(eastBrookTex);
  const eastBrookMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: eastBrookTex,
      emissive: new THREE.Color('#2c8499'),
      emissiveMap: eastBrookTex,
      emissiveIntensity: 0.16,
      roughness: 0.42,
      metalness: 0.05,
      opacity: 0.68,
      transparent: true,
      depthWrite: false,
    }),
  );
  const eastBrook = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.6, 9.8)), eastBrookMat);
  eastBrook.rotation.x = -Math.PI / 2;
  eastBrook.position.set(15.3, -0.35, 5.1);
  eastBrook.renderOrder = 1;
  eastBrook.userData.noCastShadow = true;
  eastExitGroup.add(eastBrook);

  // Vine-wrapped oak timber archway spanning the road at x = 12.25
  const archWoodMat = cottageBeamMat;
  const archRoofMat = roofShingleMat;
  const archVineMat = foliageWarmMat;
  const archPostGeo = trackGeo(new THREE.BoxGeometry(0.18, 2.25, 0.18));
  const archPostN = new THREE.Mesh(archPostGeo, archWoodMat);
  archPostN.position.set(12.25, 1.125, exitZ - 0.94);
  const archPostS = new THREE.Mesh(archPostGeo, archWoodMat);
  archPostS.position.set(12.25, 1.125, exitZ + 0.94);
  const archBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.22, 2.4)), archWoodMat);
  archBeam.position.set(12.25, 2.25, exitZ);
  const archRoofCapA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.1, 2.58)), archRoofMat);
  archRoofCapA.position.set(12.11, 2.42, exitZ);
  archRoofCapA.rotation.z = 0.28;
  const archRoofCapB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.1, 2.58)), archRoofMat);
  archRoofCapB.position.set(12.39, 2.42, exitZ);
  archRoofCapB.rotation.z = -0.28;
  const vineBlockGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.28, 0.42));
  const vineA = new THREE.Mesh(vineBlockGeo, archVineMat);
  vineA.position.set(12.25, 2.14, exitZ - 0.72);
  const vineB = new THREE.Mesh(vineBlockGeo, archVineMat);
  vineB.position.set(12.25, 1.9, exitZ - 0.86);
  vineB.scale.set(0.85, 1.25, 0.75);
  const vineC = new THREE.Mesh(vineBlockGeo, archVineMat);
  vineC.position.set(12.25, 2.16, exitZ + 0.68);
  const vineD = new THREE.Mesh(vineBlockGeo, archVineMat);
  vineD.position.set(12.25, 1.82, exitZ + 0.86);
  vineD.scale.set(0.85, 1.15, 0.75);
  const blossomMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#fff3d6', roughness: 0.8, metalness: 0.0 }),
  );
  const blossomGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.11, 0.11));
  const blossom1 = new THREE.Mesh(blossomGeo, blossomMat);
  blossom1.position.set(12.42, 2.08, exitZ - 0.76);
  const blossom2 = new THREE.Mesh(blossomGeo, blossomMat);
  blossom2.position.set(12.08, 2.12, exitZ + 0.65);
  eastExitGroup.add(
    archPostN,
    archPostS,
    archBeam,
    archRoofCapA,
    archRoofCapB,
    vineA,
    vineB,
    vineC,
    vineD,
    blossom1,
    blossom2,
  );

  // Directional wooden signpost pointing East -> 「风车草坡」
  const signPost = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.09, 1.05, 0.09)),
    darkBeamMat,
  );
  signPost.position.set(11.75, 0.525, exitZ - 0.86);
  const eastSignTex = createEastSignTex();
  const signBoardMat = trackMat(
    new THREE.MeshStandardMaterial({ map: eastSignTex, roughness: 0.78, metalness: 0.02 }),
  );
  const signBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.76, 0.34, 0.07)),
    signBoardMat,
  );
  signBoard.position.set(11.98, 0.92, exitZ - 0.86);
  signBoard.rotation.y = 0.18;
  eastExitGroup.add(signPost, signBoard);

  // Generous invisible tap collider spanning archway & bridge entrance
  const eastHitMat = trackMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  const eastHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.6, 2.5, 2.5)),
    eastHitMat,
  );
  eastHitBox.position.set(12.6, 1.25, exitZ);
  eastHitBox.userData.noCastShadow = true;
  eastExitGroup.add(eastHitBox);

  group.add(eastExitGroup);

  const portalHitMeshes: THREE.Object3D[] = [
    eastHitBox,
    archPostN,
    archPostS,
    archBeam,
    archRoofCapA,
    archRoofCapB,
    signBoard,
    signPost,
  ];

  // --- 11b. North Real-World Exit (Stone lane + boundary pillars + signpost -> 「北旧城」) ---
  const createNorthSignTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 48;
    const g = c.getContext('2d');
    if (g) {
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#243d32';
      g.fillRect(0, 0, 96, 48);
      g.fillStyle = '#f2ead8';
      g.fillRect(3, 3, 90, 42);
      g.fillStyle = '#2e5745';
      g.fillRect(5, 5, 86, 38);
      // Upward pixel arrow on right side
      g.fillStyle = '#f5ecd8';
      g.fillRect(77, 13, 4, 4);
      g.fillRect(74, 17, 10, 4);
      g.fillRect(71, 21, 16, 4);
      g.fillRect(77, 25, 4, 10);
      g.fillStyle = '#faf4e6';
      g.font = 'bold 14px "Noto Serif SC", sans-serif';
      g.textBaseline = 'middle';
      g.fillText('北旧城', 13, 24);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    trackedTextures.push(tex);
    return tex;
  };

  const northExitX = 2.6;
  const northExitZ = -9.45;
  const northExitGroup = new THREE.Group();

  // Flagstone lane connecting plateau dirt path (z=-4.4) to north boundary (z=-10.0)
  const northLanePbr = clonePixelPbrMaps(townTex.cobblePlaza, 0.75, 2.8, trackedTextures);
  const northLaneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: northLanePbr.map,
      bumpMap: northLanePbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: northLanePbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const northLane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.45, 5.6)),
    northLaneMat,
  );
  northLane.rotation.x = -Math.PI / 2;
  northLane.position.set(northExitX, 0.808, -7.2);
  northLane.userData.noCastShadow = true;
  northExitGroup.add(northLane);

  // Twin modest stone/brick boundary pillars (cutout-enabled via cottageStoneMat / cottagePlinthMat)
  const nPillarGeo = trackGeo(new THREE.BoxGeometry(0.42, 1.35, 0.42));
  const nCapGeo = trackGeo(new THREE.BoxGeometry(0.54, 0.14, 0.54));
  const nPillarL = new THREE.Mesh(nPillarGeo, cottageStoneMat);
  nPillarL.position.set(1.78, 0.8 + 0.675, northExitZ);
  const nCapL = new THREE.Mesh(nCapGeo, cottagePlinthMat);
  nCapL.position.set(1.78, 0.8 + 1.42, northExitZ);
  const nPillarR = new THREE.Mesh(nPillarGeo, cottageStoneMat);
  nPillarR.position.set(3.42, 0.8 + 0.675, northExitZ);
  const nCapR = new THREE.Mesh(nCapGeo, cottagePlinthMat);
  nCapR.position.set(3.42, 0.8 + 1.42, northExitZ);
  northExitGroup.add(nPillarL, nCapL, nPillarR, nCapR);
  addContactShadow(northExitGroup, 1.78, 0.812, northExitZ, 0.72, 0.72);
  addContactShadow(northExitGroup, 3.42, 0.812, northExitZ, 0.72, 0.72);

  // Signpost pointing North -> 「北旧城」
  const northSignPost = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.09, 1.05, 0.09)),
    darkBeamMat,
  );
  northSignPost.position.set(3.62, 0.8 + 0.525, -8.85);
  const northSignTex = createNorthSignTex();
  const northSignBoardMat = trackMat(
    new THREE.MeshStandardMaterial({ map: northSignTex, roughness: 0.78, metalness: 0.02 }),
  );
  const northSignBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.84, 0.38, 0.07)),
    northSignBoardMat,
  );
  northSignBoard.position.set(3.62, 0.8 + 0.94, -8.85);
  northSignBoard.rotation.y = -0.16;
  northExitGroup.add(northSignPost, northSignBoard);

  // Generous invisible tap collider spanning north exit opening
  const northHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.6, 2.4, 2.2)),
    eastHitMat,
  );
  northHitBox.position.set(northExitX, 1.85, northExitZ);
  northHitBox.userData.noCastShadow = true;
  northExitGroup.add(northHitBox);
  group.add(northExitGroup);

  const northPortalHitMeshes: THREE.Object3D[] = [
    northHitBox,
    nPillarL,
    nCapL,
    nPillarR,
    nCapR,
    northSignPost,
    northSignBoard,
  ];

  // --- 12. Everyday Town NPCs, Shop Stall, Easel, Chest, Parcel & Rest Bench ---
  const npcStandeeGeo = trackGeo(new THREE.PlaneGeometry(0.75, 1.0));
  const bubbleGeo = trackGeo(new THREE.PlaneGeometry(0.42, 0.42));
  const bubbleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: townTex.interactBubbleTex,
      transparent: true,
      alphaTest: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e5b85c',
      emissive: new THREE.Color('#b5842a'),
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: 0.7,
    }),
  );
  const awningMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#c45b4b', roughness: 0.85, metalness: 0.02 }),
  );
  const awningStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f7eedb', roughness: 0.85, metalness: 0.02 }),
  );
  const shimmerGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
  const shimmerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffe899',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  const benchDreamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#b8e8ff',
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  );

  const billboardNodes: THREE.Object3D[] = [];
  const animatedBubbles: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  const breathingNpcs: Array<{ mesh: THREE.Mesh; phase: number }> = [];

  const createNpcStandee = (
    tex: THREE.CanvasTexture,
    x: number,
    baseY: number,
    z: number,
    phase: number,
  ): { root: THREE.Group; hitMesh: THREE.Mesh; bubble: THREE.Mesh } => {
    const root = new THREE.Group();
    root.position.set(x, baseY, z);

    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.5,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.85,
        metalness: 0.02,
      }),
    );
    const mesh = new THREE.Mesh(npcStandeeGeo, mat);
    mesh.position.y = 0.5;
    root.add(mesh);

    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble.position.y = 1.24;
    bubble.userData.noCastShadow = true;
    root.add(bubble);

    group.add(root);
    billboardNodes.push(root);
    animatedBubbles.push({ mesh: bubble, baseY: 1.24, phase });
    breathingNpcs.push({ mesh, phase });
    return { root, hitMesh: mesh, bubble };
  };

  // 1) Plaza Shopkeeper Lin Bo + mini wooden counter & striped awning
  const npcLin = createNpcStandee(townTex.npcLinSprite, 8.0, 0.0, 6.2, 0.0);
  const shopGroup = new THREE.Group();
  shopGroup.position.set(8.62, 0.0, 5.5);
  const shopCounter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.62, 1.18)), timberWallMat);
  shopCounter.position.y = 0.31;
  const shopTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.07, 1.26)), woodBoardMat);
  shopTop.position.y = 0.65;
  const shopPostGeo = trackGeo(new THREE.BoxGeometry(0.06, 1.55, 0.06));
  const shopPostA = new THREE.Mesh(shopPostGeo, darkBeamMat);
  shopPostA.position.set(0.28, 0.77, -0.52);
  const shopPostB = new THREE.Mesh(shopPostGeo, darkBeamMat);
  shopPostB.position.set(0.28, 0.77, 0.52);
  const shopAwningA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.07, 0.68)), awningMat);
  shopAwningA.position.set(-0.04, 1.48, -0.32);
  shopAwningA.rotation.z = 0.28;
  const shopAwningB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.07, 0.68)), awningStripeMat);
  shopAwningB.position.set(-0.04, 1.48, 0.32);
  shopAwningB.rotation.z = 0.28;

  // Hanging wooden shop sign swinging softly from awning underside (pivot at top bar)
  const shopHangSignGroup = new THREE.Group();
  shopHangSignGroup.position.set(-0.42, 1.32, -0.32);
  const shopHangRopeGeo = trackGeo(new THREE.BoxGeometry(0.025, 0.14, 0.025));
  const shopHangRopeL = new THREE.Mesh(shopHangRopeGeo, ironMat);
  shopHangRopeL.position.set(0, -0.07, -0.1);
  shopHangRopeL.userData.noCastShadow = true;
  const shopHangRopeR = new THREE.Mesh(shopHangRopeGeo, ironMat);
  shopHangRopeR.position.set(0, -0.07, 0.1);
  shopHangRopeR.userData.noCastShadow = true;
  const shopHangBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.22, 0.32)), woodBoardMat);
  shopHangBoard.position.set(0, -0.22, 0);
  shopHangBoard.userData.noCastShadow = true;
  const shopHangTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.06, 0.24)), awningMat);
  shopHangTrim.position.set(0, -0.22, 0);
  shopHangTrim.userData.noCastShadow = true;
  shopHangSignGroup.add(shopHangRopeL, shopHangRopeR, shopHangBoard, shopHangTrim);

  shopGroup.add(shopCounter, shopTop, shopPostA, shopPostB, shopAwningA, shopAwningB, shopHangSignGroup);
  group.add(shopGroup);
  addContactShadow(group, 8.62, 0.012, 5.5, 1.05, 1.55);

  // 2) Riverside Old Fisherman
  const npcFisherman = createNpcStandee(townTex.npcFishermanSprite, -2.6, 0.0, 3.65, 1.6);

  // 3) Plateau Sketching Girl + wooden easel
  const npcPainter = createNpcStandee(townTex.npcPainterSprite, -1.4, 0.8, -5.6, 3.1);
  const easelGroup = new THREE.Group();
  easelGroup.position.set(-1.85, 0.8, -5.85);
  easelGroup.rotation.y = 0.55;
  const legGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.92, 0.045));
  const legL = new THREE.Mesh(legGeo, darkBeamMat);
  legL.position.set(-0.14, 0.44, 0.06);
  legL.rotation.z = -0.14;
  const legR = new THREE.Mesh(legGeo, darkBeamMat);
  legR.position.set(0.14, 0.44, 0.06);
  legR.rotation.z = 0.14;
  const legB = new THREE.Mesh(legGeo, darkBeamMat);
  legB.position.set(0, 0.43, -0.16);
  legB.rotation.x = 0.28;
  const canvasBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.34, 0.04)), awningStripeMat);
  canvasBoard.position.set(0, 0.66, 0.09);
  canvasBoard.rotation.x = -0.14;
  easelGroup.add(legL, legR, legB, canvasBoard);
  group.add(easelGroup);

  // 4) Plateau Treasure Chest (opens to grant 30 G + BOOT_WADING)
  const chestGroup = new THREE.Group();
  chestGroup.position.set(6.8, 0.8, -7.6);
  const chestBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.28, 0.4)), timberWallMat);
  chestBase.position.y = 0.14;
  const chestBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.61, 0.06, 0.43)), brassMat);
  chestBand.position.y = 0.24;
  const chestLidGroup = new THREE.Group();
  chestLidGroup.position.set(0, 0.28, -0.2);
  const chestLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.14, 0.42)), darkBeamMat);
  chestLid.position.set(0, 0.07, 0.2);
  const chestClasp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.1, 0.06)), brassMat);
  chestClasp.position.set(0, 0.01, 0.41);
  chestLidGroup.add(chestLid, chestClasp);
  const chestShimmer = new THREE.Mesh(shimmerGeo, shimmerMat);
  chestShimmer.position.y = 0.68;
  chestShimmer.userData.noCastShadow = true;
  chestGroup.add(chestBase, chestBand, chestLidGroup, chestShimmer);
  group.add(chestGroup);

  // 5) Quest Parcel Pickup (visible only when parcel quest is ACCEPTED)
  const parcelGroup = new THREE.Group();
  parcelGroup.position.set(8.6, 0.8, -4.4);
  parcelGroup.visible = false;
  const parcelBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.26, 0.3)), woodBoardMat);
  parcelBox.position.y = 0.13;
  const parcelStrap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.41, 0.06, 0.33)), brassMat);
  parcelStrap.position.y = 0.14;
  const parcelShimmer = new THREE.Mesh(shimmerGeo, shimmerMat);
  parcelShimmer.position.y = 0.56;
  parcelShimmer.userData.noCastShadow = true;
  parcelGroup.add(parcelBox, parcelStrap, parcelShimmer);
  group.add(parcelGroup);

  // 6) Riverside Shaded Rest Bench (natural Roguelike entry)
  const restBenchGroup = new THREE.Group();
  restBenchGroup.position.set(-4.6, 0.0, 4.1);
  const benchSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.96, 0.08, 0.38)), woodBoardMat);
  benchSeat.position.y = 0.28;
  const benchBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.96, 0.26, 0.06)), darkBeamMat);
  benchBack.position.set(0, 0.45, -0.16);
  const benchLegGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.28, 0.34));
  const benchLegL = new THREE.Mesh(benchLegGeo, ironMat);
  benchLegL.position.set(-0.36, 0.14, 0);
  const benchLegR = new THREE.Mesh(benchLegGeo, ironMat);
  benchLegR.position.set(0.36, 0.14, 0);
  const benchMote = new THREE.Mesh(shimmerGeo, benchDreamMat);
  benchMote.position.set(0, 0.88, 0);
  benchMote.scale.setScalar(0.9);
  benchMote.userData.noCastShadow = true;
  restBenchGroup.add(benchSeat, benchBack, benchLegL, benchLegR, benchMote);
  group.add(restBenchGroup);
  addContactShadow(group, -4.6, 0.012, 4.1, 1.35, 0.72);

  // 6b) Old Burlap Sack Pile beside Lin Bo's Shop (Stage 16 quest contraption)
  const sackPileGroup = new THREE.Group();
  sackPileGroup.position.set(7.35, 0.0, 7.55);
  const burlapMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: townTex.burlapSackTex,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const sackTwineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#5e3c1f', roughness: 0.92, metalness: 0.0 }),
  );
  const sackA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.38)), burlapMat);
  sackA.position.set(-0.18, 0.17, 0.05);
  sackA.rotation.y = 0.24;
  sackA.userData.noCastShadow = true;

  const sackB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.32, 0.38)), burlapMat);
  sackB.position.set(0.22, 0.16, -0.06);
  sackB.rotation.y = -0.3;
  sackB.userData.noCastShadow = true;

  const sackC = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.28, 0.34)), burlapMat);
  sackC.position.set(0.02, 0.44, -0.02);
  sackC.rotation.set(0.06, 0.18, -0.08);
  sackC.userData.noCastShadow = true;

  const sackTopKnot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 0.08, 6)), sackTwineMat);
  sackTopKnot.position.set(0.02, 0.6, -0.02);
  sackTopKnot.userData.noCastShadow = true;

  const slipMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: townTex.paperSlipCornerTex,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const slipCornerMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.22, 0.16)), slipMat);
  slipCornerMesh.position.set(-0.08, 0.09, 0.27);
  slipCornerMesh.rotation.set(-0.52, 0.28, 0.22);
  slipCornerMesh.userData.noCastShadow = true;

  const slipShimmer = new THREE.Mesh(shimmerGeo, shimmerMat);
  slipShimmer.position.set(-0.04, 0.42, 0.28);
  slipShimmer.scale.setScalar(0.62);
  slipShimmer.userData.noCastShadow = true;

  sackPileGroup.add(sackA, sackB, sackC, sackTopKnot, slipCornerMesh, slipShimmer);
  group.add(sackPileGroup);
  addContactShadow(group, 7.35, 0.012, 7.55, 1.25, 1.05);

  let chestOpenedState = false;
  let parcelVisibleState = false;

  const interactables: WorldInteractable[] = [
    {
      id: 'npc-lin',
      kind: 'npc_lin',
      label: '交谈：林伯（杂货铺）',
      position: new THREE.Vector3(8.0, 0.0, 6.2),
      interactRadius: 2.0,
      hitMeshes: [npcLin.hitMesh, npcLin.bubble, shopCounter, shopTop],
    },
    {
      id: 'npc-fisherman',
      kind: 'npc_fisherman',
      label: '交谈：老渔夫',
      position: new THREE.Vector3(-2.6, 0.0, 3.65),
      interactRadius: 1.9,
      hitMeshes: [npcFisherman.hitMesh, npcFisherman.bubble],
    },
    {
      id: 'npc-painter',
      kind: 'npc_painter',
      label: '交谈：写生少女',
      position: new THREE.Vector3(-1.4, 0.8, -5.6),
      interactRadius: 1.9,
      hitMeshes: [npcPainter.hitMesh, npcPainter.bubble, canvasBoard],
    },
    {
      id: 'chest-plateau',
      kind: 'chest_plateau',
      label: '开启：旧宝箱',
      position: new THREE.Vector3(6.8, 0.8, -7.6),
      interactRadius: 1.85,
      hitMeshes: [chestBase, chestLid, chestShimmer],
      isAvailable: () => !chestOpenedState,
    },
    {
      id: 'quest-parcel',
      kind: 'quest_parcel',
      label: '调查：黄铜包裹',
      position: new THREE.Vector3(8.6, 0.8, -4.4),
      interactRadius: 1.85,
      hitMeshes: [parcelBox, parcelStrap, parcelShimmer],
      isAvailable: () => parcelVisibleState,
    },
    {
      id: 'bench-rest',
      kind: 'bench_rest',
      label: '小憩 · 潜入深层推演',
      position: new THREE.Vector3(-4.6, 0.0, 4.1),
      interactRadius: 1.9,
      hitMeshes: [benchSeat, benchBack, benchMote],
    },
    {
      id: 'town-sack-pile',
      kind: 'town_sack_pile',
      label: '查看：旧麻袋货堆',
      position: new THREE.Vector3(7.35, 0.0, 7.55),
      interactRadius: 1.75,
      hitMeshes: [sackA, sackB, sackC, slipCornerMesh, slipShimmer],
    },
  ];

  // --- 13. Two Animated Anomaly Anchors (Slice A & Slice B) ---
  const anomalyCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.18, 0));
  const anomalyWireGeo = trackGeo(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.28, 0)));
  const anomalyHaloGeo = trackGeo(new THREE.PlaneGeometry(0.82, 0.82));
  const anomalyCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffe0a3',
      emissive: new THREE.Color('#ffaa44'),
      emissiveIntensity: 0.72,
      roughness: 0.25,
      transparent: true,
      opacity: 0.84,
      flatShading: true,
    }),
  );
  const anomalyWireMat = trackMat(
    new THREE.LineBasicMaterial({ color: '#45a3bd', transparent: true, opacity: 0.62, depthWrite: false }),
  );
  const anomalyHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sharedTextures.anomalyRune,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const animatedAnomalies: Array<{
    core: THREE.Mesh;
    wire: THREE.LineSegments;
    halo: THREE.Mesh;
    baseY: number;
  }> = [];

  const createAnomaly = (zone: TacticalZone, x: number, y: number, z: number): AnomalyAnchor => {
    const ag = new THREE.Group();
    ag.position.set(x, y, z);

    const core = new THREE.Mesh(anomalyCoreGeo, anomalyCoreMat);
    core.scale.set(0.85, 1.35, 0.85);
    core.position.y = 0.62;
    core.userData.noCastShadow = true;

    const wire = new THREE.LineSegments(anomalyWireGeo, anomalyWireMat);
    wire.scale.set(0.95, 1.25, 0.95);
    wire.position.y = 0.62;

    const halo = new THREE.Mesh(anomalyHaloGeo, anomalyHaloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.02;
    halo.userData.noCastShadow = true;

    ag.add(core, wire, halo);
    group.add(ag);
    animatedAnomalies.push({ core, wire, halo, baseY: 0.62 });

    return {
      zoneId: zone.id,
      label: zone.promptLabel,
      position: new THREE.Vector3(x, y, z),
      interactRadius: 1.9,
      hitMeshes: [core, halo],
    };
  };

  const anomalyA = createAnomaly(SLICE_A_PLAZA, 0.5, 0.0, 4.0);
  const anomalyB = createAnomaly(SLICE_B_PLATEAU, -4.5, 0.8, -4.5);
  const anomalies: AnomalyAnchor[] = [anomalyA, anomalyB];

  // Enforce shadow flags across all meshes (exclude transparent bubbles/shimmers/anomalies/water)
  const noReceiveSet = new Set<THREE.Object3D>([
    anomalyA.hitMeshes[0],
    anomalyB.hitMeshes[0],
    waterPlane,
    eastBrook,
    eastHitBox,
    npcLin.bubble,
    npcFisherman.bubble,
    npcPainter.bubble,
    chestShimmer,
    parcelShimmer,
    slipShimmer,
    benchMote,
    ...contactShadowMeshes,
  ]);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.receiveShadow = !noReceiveSet.has(obj);
      obj.castShadow = !obj.userData.noCastShadow;
    }
  });

  // --- 13b. Non-Walkable Lateral Visual Margins & 3-Layer 2D Pixel Parallax Backdrop ---
  const marginGroup = new THREE.Group();
  marginGroup.name = 'TownLateralMargins';

  const wingPlateauGeo = trackGeo(new THREE.BoxGeometry(13.0, 1.6, 7.0));
  const wingEmbGeo = trackGeo(new THREE.BoxGeometry(13.0, 0.8, 2.0));
  const wingPromGeo = trackGeo(new THREE.BoxGeometry(13.0, 0.8, 1.2));
  const wingGrassBankGeo = trackGeo(new THREE.BoxGeometry(13.0, 0.8, 7.0));
  const plateauWingMats = [baseSideXMat, baseSideXMat, grassMat, darkBottomMat, cobbleWallMat, baseSideZMat];
  const promWingMats = [cobbleWallMat, cobbleWallMat, cobblePromMat, darkBottomMat, cobbleWallMat, cobbleWallMat];
  const southGrassMats = [cobbleWallMat, cobbleWallMat, grassMat, darkBottomMat, cobbleWallMat, cobbleWallMat];

  // West & East Upper Plateau Wings (x = -26..-13 and +13..+26, z = -10..-3, top y = 0.8)
  const westPlateauWing = new THREE.Mesh(wingPlateauGeo, plateauWingMats);
  westPlateauWing.position.set(-19.5, 0.0, -6.5);
  const eastPlateauWing = new THREE.Mesh(wingPlateauGeo, plateauWingMats);
  eastPlateauWing.position.set(19.5, 0.0, -6.5);

  // West & East Retaining Embankment Continuations (z = -3..-1, top y = 0.8)
  const westEmbWing = new THREE.Mesh(wingEmbGeo, wallMats);
  westEmbWing.position.set(-19.5, 0.4, -2.0);
  const eastEmbWing = new THREE.Mesh(wingEmbGeo, wallMats);
  eastEmbWing.position.set(19.5, 0.4, -2.0);

  // West & East North Promenade Continuations (z = -1..0.2, top y = 0.0)
  const westPromWing = new THREE.Mesh(wingPromGeo, promWingMats);
  westPromWing.position.set(-19.5, -0.4, -0.4);
  const eastPromWing = new THREE.Mesh(wingPromGeo, promWingMats);
  eastPromWing.position.set(19.5, -0.4, -0.4);

  // West South Grass Bank & River Channel Continuation (x = -26..-13, flush with main river at x = -13)
  const westSouthBank = new THREE.Mesh(wingGrassBankGeo, southGrassMats);
  westSouthBank.position.set(-19.5, -0.4, 6.5);
  const westRiverbed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.0, 0.1, 2.8)), riverbedMat);
  westRiverbed.position.set(-19.5, -0.78, 1.6);
  const westWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(13.0, 2.8)), waterMat);
  westWater.rotation.x = -Math.PI / 2;
  westWater.position.set(-19.5, -0.35, 1.6);
  westWater.renderOrder = 1;
  const westCurbGeo = trackGeo(new THREE.BoxGeometry(13.0, 0.14, 0.24));
  const westNorthCurb = new THREE.Mesh(westCurbGeo, stoneTrimMat);
  westNorthCurb.position.set(-19.5, -0.02, 0.12);
  const westSouthCurb = new THREE.Mesh(westCurbGeo, stoneTrimMat);
  westSouthCurb.position.set(-19.5, -0.02, 3.08);
  const eastNorthCurb = new THREE.Mesh(westCurbGeo, stoneTrimMat);
  eastNorthCurb.position.set(19.5, -0.02, 0.12);

  marginGroup.add(
    westPlateauWing,
    eastPlateauWing,
    westEmbWing,
    eastEmbWing,
    westPromWing,
    eastPromWing,
    westSouthBank,
    westRiverbed,
    westWater,
    westNorthCurb,
    westSouthCurb,
    eastNorthCurb,
  );
  marginGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = obj !== westWater;
    }
  });
  group.add(marginGroup);

  // Subtle sunlit pixel sparkle overlays floating +0.015 above water planes (no Z-fighting, depthWrite: false)
  const mainGlintTex = clonePixelTexture(townTex.waterGlint, 6.5, 1.0);
  const eastBrookGlintTex = clonePixelTexture(townTex.waterGlint, 1.2, 2.4);
  trackedTextures.push(mainGlintTex, eastBrookGlintTex);

  const waterGlintMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: mainGlintTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      fog: false,
    }),
  );
  const eastBrookGlintMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: eastBrookGlintTex,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      fog: false,
    }),
  );

  const mainRiverGlint = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(26.0, 2.8)), waterGlintMat);
  mainRiverGlint.rotation.x = -Math.PI / 2;
  mainRiverGlint.position.set(0, -0.335, 1.6);
  mainRiverGlint.renderOrder = 3;
  mainRiverGlint.castShadow = false;
  mainRiverGlint.receiveShadow = false;

  const westRiverGlint = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(13.0, 2.8)), waterGlintMat);
  westRiverGlint.rotation.x = -Math.PI / 2;
  westRiverGlint.position.set(-19.5, -0.335, 1.6);
  westRiverGlint.renderOrder = 3;
  westRiverGlint.castShadow = false;
  westRiverGlint.receiveShadow = false;

  const eastBrookGlint = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.6, 9.8)), eastBrookGlintMat);
  eastBrookGlint.rotation.x = -Math.PI / 2;
  eastBrookGlint.position.set(15.3, -0.335, 5.1);
  eastBrookGlint.renderOrder = 3;
  eastBrookGlint.castShadow = false;
  eastBrookGlint.receiveShadow = false;

  group.add(mainRiverGlint, westRiverGlint, eastBrookGlint);

  // Small roadside pixel flowers along south banks, planter edge & plateau path (butterfly anchors + breeze sway)
  const townFlowerSpots: Array<[number, number, number, string]> = [
    [-1.05, 0.0, 7.65, '#fff5c2'], [-0.08, 0.0, 8.35, '#ffd6de'], [-7.9, 0.0, 8.3, '#fff5c2'],
    [-6.6, 0.0, 8.6, '#e8f4ff'], [-4.2, 0.0, 8.75, '#ffd6de'], [6.4, 0.0, 4.15, '#fff5c2'],
    [7.15, 0.0, 4.65, '#ffd6de'], [7.8, 0.0, 8.2, '#e8f4ff'], [9.8, 0.0, 8.35, '#fff5c2'],
    [-2.8, 0.8, -3.55, '#fff5c2'], [1.9, 0.8, -3.65, '#ffd6de'], [3.3, 0.8, -3.55, '#e8f4ff'],
    [7.6, 0.8, -3.55, '#fff5c2'], [9.1, 0.8, -3.7, '#ffd6de'],
  ];
  const townFlowerGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.1, 0.12));
  const townFlowerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0.0 }),
  );
  const townFlowerInst = new THREE.InstancedMesh(townFlowerGeo, townFlowerMat, townFlowerSpots.length);
  const flowerColorTmp = new THREE.Color();
  const swayDummy = new THREE.Object3D();
  townFlowerSpots.forEach(([fx, fy, fz, col], i) => {
    swayDummy.position.set(fx, fy + 0.055, fz);
    swayDummy.rotation.set(0, i * 0.55, 0);
    swayDummy.scale.set(1, 1, 1);
    swayDummy.updateMatrix();
    townFlowerInst.setMatrixAt(i, swayDummy.matrix);
    flowerColorTmp.set(col);
    townFlowerInst.setColorAt(i, flowerColorTmp);
  });
  townFlowerInst.instanceMatrix.needsUpdate = true;
  if (townFlowerInst.instanceColor) townFlowerInst.instanceColor.needsUpdate = true;
  townFlowerInst.castShadow = false;
  townFlowerInst.receiveShadow = true;
  group.add(townFlowerInst);

  const backdrop = createTownBackdrop();
  group.add(backdrop.group);

  // Stage 14.3: 2D pixel standee trees mounted after shadow traversal (castShadow = false guaranteed)
  const pixelTrees = createPixelTrees(townTreePlacements);
  group.add(pixelTrees.group);

  const weatherState = {
    windStrength: 1.0,
    godRayScale: 1.0,
    cloudOpacity: 0.075,
    cloudSpeedScale: 1.0,
    skyTintHex: '#ffffff',
  };
  let breezePhase = 0;

  // --- 13c. Stage 14.2 Atmosphere & Living Town (mounted after shadow traversal -> 0 castShadow) ---
  const atmosphereEffects: AtmosphereEffectHandle[] = [];
  const mountEffect = (eff: AtmosphereEffectHandle) => {
    atmosphereEffects.push(eff);
    group.add(eff.group);
  };

  // 4 slanted afternoon God-Rays avoiding spawn (-0.2, 4.4) & NPC faces
  mountEffect(
    createGodRays([
      { x: -6.8, y: 3.6, z: 5.2, width: 2.3, height: 8.2, opacity: 0.066, phase: 0.2 },
      { x: -3.8, y: 3.5, z: 1.2, width: 2.1, height: 8.0, opacity: 0.072, phase: 1.7 },
      { x: 3.4, y: 3.8, z: 2.2, width: 2.4, height: 8.4, opacity: 0.076, phase: 3.0 },
      { x: 6.2, y: 4.4, z: -4.6, width: 2.2, height: 8.2, opacity: 0.064, phase: 4.4 },
    ]),
  );

  // Single merged BufferGeometry cloud shadow across south plaza, promenade, plateau & river (1 Draw Call)
  mountEffect(
    createTerracedCloudShadow(
      [
        { minX: -24, maxX: 24, minZ: 3.05, maxZ: 9.95, y: 0.024 },
        { minX: -24, maxX: 24, minZ: -0.98, maxZ: 0.18, y: 0.024 },
        { minX: -24, maxX: 24, minZ: -9.95, maxZ: -3.05, y: 0.824 },
        { minX: -24, maxX: 13.0, minZ: 0.25, maxZ: 2.95, y: -0.326 },
      ],
      { opacity: 0.075 },
    ),
  );

  // 6 swaying dappled tree shadows on south plaza (0.014) and north plateau (0.814)
  mountEffect(
    createDappledShadows([
      { x: -3.0, y: 0.014, z: 4.6, rx: 1.9, rz: 1.6, opacity: 0.16, phase: 0.1 },
      { x: 7.3, y: 0.014, z: 4.5, rx: 1.8, rz: 1.5, opacity: 0.16, phase: 1.2 },
      { x: -8.8, y: 0.014, z: 8.2, rx: 2.1, rz: 1.7, opacity: 0.16, phase: 2.3 },
      { x: 8.5, y: 0.014, z: 8.1, rx: 2.0, rz: 1.6, opacity: 0.16, phase: 3.4 },
      { x: 2.4, y: 0.814, z: -4.1, rx: 1.9, rz: 1.6, opacity: 0.16, phase: 4.5 },
      { x: -7.4, y: 0.814, z: -8.1, rx: 2.1, rz: 1.7, opacity: 0.16, phase: 5.4 },
    ]),
  );

  // Layered river depth: fake pixel reflections, 3 swimming fish, pier/quay foam, 5 drifting leaves & fisherman bobber
  mountEffect(
    createWaterDepthLayer({
      reflections: [
        { x: 0.0, y: -0.5, z: 1.6, w: 3.4, d: 2.4, kind: 'bridge', opacity: 0.5 },
        { x: -6.2, y: -0.5, z: 1.15, w: 3.2, d: 1.5, kind: 'roof', opacity: 0.48 },
        { x: 5.4, y: -0.5, z: 1.15, w: 3.2, d: 1.5, kind: 'roof', opacity: 0.48 },
      ],
      fish: [
        { minX: -10.5, maxX: -2.2, minZ: 0.8, maxZ: 2.3, y: -0.6, speed: 0.34, axis: 'x', phase: 0.2, size: 1.0 },
        { minX: 2.2, maxX: 8.5, minZ: 0.7, maxZ: 2.3, y: -0.6, speed: 0.3, axis: 'x', phase: 2.1, size: 0.94 },
        { minX: 6.5, maxX: 12.0, minZ: 0.9, maxZ: 2.2, y: -0.6, speed: 0.27, axis: 'x', phase: 4.0, size: 1.05 },
      ],
      foamStrips: [
        { x: 0, y: -0.342, z: 0.62, w: 3.0, d: 0.28, phase: 0.0 },
        { x: 0, y: -0.342, z: 2.58, w: 3.0, d: 0.28, phase: 1.1 },
        { x: -7.0, y: -0.342, z: 0.3, w: 9.5, d: 0.22, phase: 2.0 },
        { x: 7.0, y: -0.342, z: 0.3, w: 9.5, d: 0.22, phase: 2.8 },
        { x: -7.0, y: -0.342, z: 2.9, w: 9.5, d: 0.22, phase: 3.6 },
        { x: 7.0, y: -0.342, z: 2.9, w: 9.5, d: 0.22, phase: 4.4 },
        { x: 13.65, y: -0.342, z: 4.05, w: 2.3, d: 0.28, rotY: Math.PI / 2, phase: 1.7 },
        { x: 17.15, y: -0.342, z: 4.05, w: 2.3, d: 0.28, rotY: Math.PI / 2, phase: 2.9 },
      ],
      leaves: {
        count: 5,
        minX: -12.5,
        maxX: 12.5,
        minZ: 0.55,
        maxZ: 2.65,
        y: -0.339,
        velX: -0.42,
        velZ: 0.0,
        seed: 3117,
      },
      bobber: { x: -2.6, y: -0.337, z: 2.55 },
    }),
  );

  // Chimney smoke wisps (pool 10 across 2 visible plateau cottages)
  mountEffect(
    createChimneySmokePool(
      [
        { x: 1.15, y: 3.48, z: -8.16 },
        { x: 5.2, y: 3.33, z: -6.56 },
      ],
      10,
    ),
  );

  // Faint sunlit afternoon dust motes (14)
  mountEffect(
    createAmbientMotePool({
      count: 14,
      minX: -11.5,
      maxX: 11.5,
      minZ: -8.5,
      maxZ: 8.5,
      minY: 0.4,
      maxY: 3.2,
      color: '#fff7d6',
      opacity: 0.52,
      speed: 0.24,
    }),
  );

  // Two white pixel butterflies fluttering near flower beds
  mountEffect(
    createButterflyPool([
      { x: -0.5, y: 0.72, z: 7.4, radius: 1.1, phase: 0.4 },
      { x: 7.2, y: 0.68, z: 4.4, radius: 1.0, phase: 2.9 },
    ]),
  );

  // --- 14. Complete Collision AABBs (keeping bridge, both stairs, east exit, Slice A & B clear) ---
  const obstacles: ObstacleRect[] = [
    // River west & east of arched bridge
    { minX: -13.0, maxX: -1.3, minZ: 0.25, maxZ: 2.95 },
    { minX: 1.3, maxX: 13.0, minZ: 0.25, maxZ: 2.95 },
    // Embankment retaining walls outside West (-6.3..-3.7) & East (3.7..6.3) stairs
    { minX: -13.0, maxX: -6.3, minZ: -3.05, maxZ: -1.05 },
    { minX: -3.7, maxX: 3.7, minZ: -3.05, maxZ: -1.05 },
    { minX: 6.3, maxX: 13.0, minZ: -3.05, maxZ: -1.05 },
    // 7 Cottage footprints
    { minX: -12.6, maxX: -10.2, minZ: -6.9, maxZ: -4.7 },
    { minX: -0.8, maxX: 1.8, minZ: -8.9, maxZ: -6.7 },
    { minX: 3.4, maxX: 5.8, minZ: -7.3, maxZ: -5.1 },
    { minX: 7.5, maxX: 10.1, minZ: -8.5, maxZ: -6.3 },
    { minX: 9.7, maxX: 11.7, minZ: -5.6, maxZ: -3.4 },
    { minX: -11.8, maxX: -9.2, minZ: 4.5, maxZ: 7.1 },
    { minX: 8.9, maxX: 11.5, minZ: 5.1, maxZ: 7.7 },
    // Slice A aligned props
    { minX: -1.9, maxX: -1.05, minZ: 3.7, maxZ: 4.35 }, // crate [0,0]
    { minX: 3.05, maxX: 3.95, minZ: 4.78, maxZ: 5.22 }, // bench [5,1]
    { minX: 4.3, maxX: 4.7, minZ: 5.8, maxZ: 6.2 }, // plaza lamp [6,2]
    { minX: -0.9, maxX: -0.1, minZ: 7.6, maxZ: 8.4 }, // planter [1,4]
    { minX: 4.25, maxX: 4.75, minZ: 7.75, maxZ: 8.25 }, // bollard [6,4]
    // Slice B aligned props
    { minX: -9.95, maxX: -8.05, minZ: -8.95, maxZ: -8.05 }, // shed [0..1,0]
    { minX: -3.95, maxX: -2.05, minZ: -8.7, maxZ: -8.3 }, // fence [6..7,0]
    { minX: -4.96, maxX: -4.04, minZ: -6.96, maxZ: -6.04 }, // well [5,2]
    { minX: -4.65, maxX: -4.35, minZ: -5.95, maxZ: -5.05 }, // fence [5,3]
    { minX: -9.82, maxX: -9.18, minZ: -5.82, maxZ: -5.18 }, // barrel [0,3]
    // Lamp posts outside slices
    { minX: 1.48, maxX: 1.82, minZ: 3.08, maxZ: 3.42 }, // bridgehead lamp
    { minX: -2.68, maxX: -2.32, minZ: -5.68, maxZ: -5.32 }, // plateau lamp
    // East archway posts & signpost (leaving wide central lane z = 3.28..4.82)
    { minX: 11.6, maxX: 12.38, minZ: 2.98, maxZ: 3.28 },
    { minX: 12.12, maxX: 12.38, minZ: 4.82, maxZ: 5.14 },
    // North exit boundary pillars & signpost (leaving x = 1.98..3.22 clear)
    { minX: 1.56, maxX: 2.0, minZ: -9.68, maxZ: -9.22 },
    { minX: 3.2, maxX: 3.64, minZ: -9.68, maxZ: -9.22 },
    { minX: 3.45, maxX: 3.8, minZ: -9.0, maxZ: -8.7 },
    // Everyday RPG props outside tactical slices
    { minX: 8.2, maxX: 9.0, minZ: 4.9, maxZ: 6.1 }, // shop counter
    { minX: -2.05, maxX: -1.65, minZ: -6.1, maxZ: -5.6 }, // painter easel
    { minX: 6.45, maxX: 7.15, minZ: -7.9, maxZ: -7.3 }, // plateau chest
    { minX: -5.1, maxX: -4.1, minZ: 3.85, maxZ: 4.35 }, // riverside rest bench
    { minX: 6.9, maxX: 7.8, minZ: 7.18, maxZ: 7.92 }, // old burlap sack pile
  ];

  const eastPortal: PortalAnchor = {
    targetBiomeId: 'meadow',
    portalId: 'town_east_to_meadow',
    exitDirection: { x: 1, z: 0 },
    label: '前往：风车草坡',
    position: new THREE.Vector3(12.35, 0.0, exitZ),
    interactRadius: 1.85,
    hitMeshes: portalHitMeshes,
  };

  const northPortal: PortalAnchor = {
    targetBiomeId: 'north_city',
    portalId: 'town_north_to_north_city',
    exitDirection: { x: 0, z: -1 },
    label: '前往：北旧城',
    position: new THREE.Vector3(northExitX, 0.8, northExitZ),
    interactRadius: 1.65,
    hitMeshes: northPortalHitMeshes,
  };

  const gridSpec: GridSpec = {
    originX: SLICE_A_PLAZA.originX,
    originZ: SLICE_A_PLAZA.originZ,
    cols: SLICE_A_PLAZA.cols,
    rows: SLICE_A_PLAZA.rows,
    cellSize: SLICE_A_PLAZA.cellSize,
    elevation: SLICE_A_PLAZA.elevation,
  };

  return {
    group,
    platformMesh: southPlatform,
    walkableMeshes,
    gridSpec,
    obstacles,
    lampLightPositions,
    emissiveBulbs,
    portal: eastPortal,
    portals: [eastPortal, northPortal],
    anomalyPosition: anomalyA.position.clone(),
    anomalies,
    interactables,
    syncWorldState({ chestOpened, sackSlipTaken, parcelVisible }) {
      chestOpenedState = chestOpened;
      parcelVisibleState = parcelVisible;
      chestLidGroup.rotation.x = chestOpened ? -1.15 : 0;
      chestShimmer.visible = !chestOpened;
      parcelGroup.visible = parcelVisible;

      const slipTaken = Boolean(sackSlipTaken);
      slipCornerMesh.visible = !slipTaken;
      slipShimmer.visible = !slipTaken;
    },
    getElevation: getTownElevation,
    platformBounds: {
      minX: -12.6,
      maxX: 12.6,
      minZ: -9.6,
      maxZ: 9.6,
      platformEdgeZ: 9.6,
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

      waterAnimTex.offset.x = (elapsed * 0.04) % 1;
      waterAnimTex.offset.y = Math.sin(elapsed * 0.3) * 0.02;
      eastBrookTex.offset.y = (elapsed * 0.05) % 1;
      mainGlintTex.offset.x = (elapsed * 0.058) % 1;
      mainGlintTex.offset.y = Math.sin(elapsed * 0.45) * 0.03;
      eastBrookGlintTex.offset.y = (elapsed * 0.068) % 1;
      waterGlintMat.opacity = 0.48 + Math.sin(elapsed * 2.1) * 0.14;
      eastBrookGlintMat.opacity = 0.46 + Math.sin(elapsed * 2.4 + 1.1) * 0.14;
      backdrop.update(elapsed, camera, wind, stepDt);
      pixelTrees.update(elapsed, wind, stepDt);
      for (const eff of atmosphereEffects) {
        eff.update(elapsed, stepDt, camera, weatherState);
      }

      // Roadside pixel flowers ripple gently in unified breeze
      for (let i = 0; i < townFlowerSpots.length; i++) {
        const [fx, fy, fz] = townFlowerSpots[i];
        const fSway = Math.sin(breezePhase * 2.25 + i * 0.85 + fx * 0.35) * 0.08 * swayMul;
        swayDummy.position.set(
          fx + UNIFIED_WIND.dirX * fSway * 0.16,
          fy + 0.055,
          fz + UNIFIED_WIND.dirZ * fSway * 0.16,
        );
        swayDummy.rotation.set(UNIFIED_WIND.dirZ * fSway, i * 0.55, -UNIFIED_WIND.dirX * fSway);
        swayDummy.scale.set(1, 1, 1);
        swayDummy.updateMatrix();
        townFlowerInst.setMatrixAt(i, swayDummy.matrix);
      }
      townFlowerInst.instanceMatrix.needsUpdate = true;

      // Cloth awning, hanging shop sign, east/north signposts, blossoms & trailing vines share UNIFIED_WIND
      shopAwningA.rotation.z = 0.28 + Math.sin(breezePhase * 2.2 + 0.3) * 0.025 * swayMul;
      shopAwningB.rotation.z = 0.28 + Math.sin(breezePhase * 2.2 + 0.7) * 0.025 * swayMul;
      shopHangSignGroup.rotation.z = Math.sin(breezePhase * 2.0 + 0.1) * 0.065 * swayMul;
      signBoard.rotation.z = Math.sin(breezePhase * 2.05 + 0.6) * 0.028 * swayMul;
      northSignBoard.rotation.z = Math.sin(breezePhase * 2.05 + 1.4) * 0.024 * swayMul;
      blossom1.rotation.z = Math.sin(breezePhase * 2.6 + 0.2) * 0.07 * swayMul;
      blossom2.rotation.z = Math.sin(breezePhase * 2.6 + 1.5) * 0.07 * swayMul;
      vineB.rotation.z = Math.sin(breezePhase * 1.9 + 0.5) * 0.045 * swayMul;
      vineD.rotation.z = Math.sin(breezePhase * 1.9 + 1.7) * 0.045 * swayMul;

      for (let i = 0; i < animatedAnomalies.length; i++) {
        const a = animatedAnomalies[i];
        const phase = i * 1.4;
        const bob = Math.sin(elapsed * 1.8 + phase) * 0.06;
        a.core.position.y = a.baseY + bob;
        a.core.rotation.y = elapsed * 0.65 + phase;
        a.wire.position.y = a.baseY + bob;
        a.wire.rotation.y = -elapsed * 0.48 + phase;
        a.halo.rotation.z = elapsed * 0.16;
      }
      anomalyHaloMat.opacity = 0.52 + Math.sin(elapsed * 1.8) * 0.08;

      if (camera) {
        for (const node of billboardNodes) {
          node.rotation.y = Math.atan2(
            camera.position.x - node.position.x,
            camera.position.z - node.position.z,
          );
        }
      }
      // Overworld NPC staggered bottom-anchored breathing (scale.y in 1.00..1.028, feet pinned at 0)
      for (const npc of breathingNpcs) {
        const breathS = 1.014 + Math.sin(elapsed * 2.35 + npc.phase) * 0.014;
        npc.mesh.scale.y = breathS;
        npc.mesh.position.y = 0.5 * breathS;
      }
      for (const b of animatedBubbles) {
        b.mesh.position.y = b.baseY + Math.sin(elapsed * 2.5 + b.phase) * 0.045;
      }
      if (chestShimmer.visible) {
        chestShimmer.position.y = 0.68 + Math.sin(elapsed * 2.8) * 0.05;
        chestShimmer.rotation.y = elapsed * 1.2;
      }
      if (parcelGroup.visible) {
        parcelShimmer.position.y = 0.56 + Math.sin(elapsed * 3.1 + 0.8) * 0.05;
        parcelShimmer.rotation.y = elapsed * 1.4;
      }
      if (slipShimmer.visible) {
        slipShimmer.position.y = 0.42 + Math.sin(elapsed * 3.0 + 0.4) * 0.04;
        slipShimmer.rotation.y = elapsed * 1.3;
      }
      benchMote.position.y = 0.88 + Math.sin(elapsed * 1.9 + 0.5) * 0.06;
      benchMote.rotation.y = elapsed * 0.8;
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
      townTex.dispose();
    },
  };
}

export const townBiome: BiomeDefinition = {
  id: 'town',
  name: '晴昼河镇',
  worldWidth: 26,
  worldDepth: 20,
  hasTacticalMode: true,
  atmosphere: {
    backgroundColor: TOWN_SKY_TOP_HEX,
    fogColor: TOWN_SKY_TOP_HEX,
    fogDensity: 0,
    fogMode: 'none',
    hemiSkyColor: '#e4f2ff',
    hemiGroundColor: '#8c9470',
    hemiIntensity: 1.25,
    dirColor: '#fff4dc',
    dirIntensity: 1.9,
    dirPosition: [-10, 18, 12],
    fillColor: '#cfe6fa',
    fillIntensity: 0.45,
    fillPosition: [8, 7, 14],
    pointLightColor: '#ffe0a8',
    pointLightIntensity: 0.55,
    pointLightDistance: 7,
    particleMode: 'none',
    shadowExtent: 15.5,
    particleBounds: {
      minX: -11.5,
      maxX: 11.5,
      minZ: -8.5,
      maxZ: 8.5,
      minY: 0.25,
      maxY: 3.4,
    },
    bloomStrength: 0.12,
    bloomThreshold: 1.08,
    vignetteStrength: 0.1,
    tiltShiftMaxBlur: 0,
  },
  exploreSpawn: { x: -0.2, z: 4.4 },
  tacticalStage: TOWN_PLAZA_STAGE,
  tacticalZones: [SLICE_A_PLAZA, SLICE_B_PLATEAU],
  buildDiorama: buildTownDiorama,
};
