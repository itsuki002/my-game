import * as THREE from 'three';
import {
  CHEST_NORTH_CITY_ALLEY_ID,
  CHEST_NORTH_CITY_STREET_ID,
} from '../../logic/RpgInventory';
import { TOWN_PLAZA_STAGE } from '../../logic/TacticalEngine';
import {
  type AtmosphereEffectHandle,
  UNIFIED_WIND,
  createAmbientMotePool,
  createChimneySmokePool,
  createDappledShadows,
  createGodRays,
  createPigeonPool,
  createTerracedCloudShadow,
} from '../../render/AtmosphereEffects';
import { applyOccluderCutout } from '../../render/OccluderCutout';
import {
  clonePixelPbrMaps,
  clonePixelTexture,
  type PixelPbrMaps,
  type PixelTextures,
} from '../../render/PixelTextureGen';
import { createPixelTrees, type PixelTreePlacement } from '../../render/PixelTrees';
import type { GridSpec, ObstacleRect } from '../../render/StationDiorama';
import type {
  BiomeDefinition,
  BiomeDioramaResult,
  PortalAnchor,
  WorldInteractable,
} from '../BiomeTypes';
import { NORTH_CITY_SKY_TOP_HEX, createNorthCityBackdrop } from './NorthCityBackdrop';
import { generateNorthCityTextures } from './NorthCityTextures';

const UPPER_Y = 1.15;

/** Continuous terrain height across lower commercial street (y=0.0), narrow stone stairs, and upper residential alley (y=1.15). */
export function getNorthCityElevation(x: number, z: number): number {
  if (z <= -3.6) return UPPER_Y;
  if (z < -1.6) {
    const onWestStairs = x >= -5.7 && x <= -3.3;
    const onEastStairs = x >= 4.1 && x <= 6.5;
    if (onWestStairs || onEastStairs) {
      return UPPER_Y * ((-1.6 - z) / 2.0);
    }
    return z < -2.6 ? UPPER_Y : 0.0;
  }
  return 0.0;
}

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
  useCutout = false,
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
    if (useCutout) applyOccluderCutout(mat);
    trackedMaterials.push(mat);
    return mat;
  });
}

function buildNorthCityDiorama(sharedTextures: PixelTextures): BiomeDioramaResult {
  const cityTex = generateNorthCityTextures();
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

  // Grounding decal (zero shadow-map cost)
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: cityTex.contactShadow,
      transparent: true,
      opacity: 0.34,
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

  // --- Shared PBR Materials ---
  const streetPbr = clonePixelPbrMaps(cityTex.slateStreet, 6.5, 2.9, trackedTextures);
  const southContStreetPbr = clonePixelPbrMaps(cityTex.slateStreet, 12.0, 2.0, trackedTextures);
  const sidewalkPbr = clonePixelPbrMaps(cityTex.sidewalkBrick, 6.5, 0.55, trackedTextures);
  const sidewalkSidePbr = clonePixelPbrMaps(cityTex.sidewalkBrick, 0.9, 2.9, trackedTextures);
  const alleyPbr = clonePixelPbrMaps(cityTex.alleyCobble, 6.5, 1.6, trackedTextures);
  const retainPbr = clonePixelPbrMaps(cityTex.retainingBrick, 2.0, 1.0, trackedTextures, true);
  const redBrickPbr = clonePixelPbrMaps(cityTex.redBrickWall, 1.2, 1.0, trackedTextures);
  const plasterPbr = clonePixelPbrMaps(cityTex.plasterWall, 1.1, 1.0, trackedTextures, true);
  const roofPbr = clonePixelPbrMaps(cityTex.greyTileRoof, 1.4, 0.85, trackedTextures);
  const timberPbr = clonePixelPbrMaps(cityTex.timberDark, 1.2, 1.2, trackedTextures);
  const earthSideX = clonePixelTexture(sharedTextures.earthCrossSection, 10, 1.2);
  const earthSideZ = clonePixelTexture(sharedTextures.earthCrossSection, 14, 1.2);
  trackedTextures.push(earthSideX, earthSideZ);

  const streetMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: streetPbr.map,
      bumpMap: streetPbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: streetPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const southContStreetMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: southContStreetPbr.map,
      bumpMap: southContStreetPbr.bumpMap,
      bumpScale: 0.046,
      roughnessMap: southContStreetPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sidewalkPbr.map,
      bumpMap: sidewalkPbr.bumpMap,
      bumpScale: 0.042,
      roughnessMap: sidewalkPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const sidewalkSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sidewalkSidePbr.map,
      bumpMap: sidewalkSidePbr.bumpMap,
      bumpScale: 0.042,
      roughnessMap: sidewalkSidePbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const alleyMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: alleyPbr.map,
      bumpMap: alleyPbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: alleyPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const retainingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: retainPbr.map,
      bumpMap: retainPbr.bumpMap,
      bumpScale: 0.052,
      roughnessMap: retainPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const limestoneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#cbc4b4', roughness: 0.88, metalness: 0.02 }),
  );
  const darkBottomMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#3b3532', roughness: 0.96, metalness: 0.0 }),
  );
  const baseSideXMat = trackMat(
    new THREE.MeshStandardMaterial({ map: earthSideX, roughness: 0.95, metalness: 0.0 }),
  );
  const baseSideZMat = trackMat(
    new THREE.MeshStandardMaterial({ map: earthSideZ, roughness: 0.95, metalness: 0.0 }),
  );
  const timberSolidMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: timberPbr.map,
      bumpMap: timberPbr.bumpMap,
      bumpScale: 0.038,
      roughnessMap: timberPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const warmWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b88b5a',
      map: timberPbr.map,
      bumpMap: timberPbr.bumpMap,
      bumpScale: 0.034,
      roughnessMap: timberPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#303740', roughness: 0.48, metalness: 0.62 }),
  );
  const greenIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#2b5944', roughness: 0.65, metalness: 0.25 }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e2b55a',
      emissive: new THREE.Color('#a67928'),
      emissiveIntensity: 0.22,
      roughness: 0.36,
      metalness: 0.72,
    }),
  );
  const brickCutoutMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: redBrickPbr.map,
        bumpMap: redBrickPbr.bumpMap,
        bumpScale: 0.052,
        roughnessMap: redBrickPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.02,
      }),
    ),
  );
  const plasterCutoutMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: plasterPbr.map,
        bumpMap: plasterPbr.bumpMap,
        bumpScale: 0.038,
        roughnessMap: plasterPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.02,
      }),
    ),
  );
  const roofCutoutMat = applyOccluderCutout(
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
  const trimCutoutMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: timberPbr.map,
        bumpMap: timberPbr.bumpMap,
        bumpScale: 0.038,
        roughnessMap: timberPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.03,
      }),
    ),
  );
  const plinthCutoutMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({ color: '#c4bcb0', roughness: 0.9, metalness: 0.02 }),
    ),
  );
  const ironCutoutMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({ color: '#303740', roughness: 0.48, metalness: 0.62 }),
    ),
  );
  const shopWinMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: cityTex.shopWindowWarm,
        emissive: new THREE.Color('#ffd991'),
        emissiveMap: cityTex.shopWindowWarm,
        emissiveIntensity: 0.24,
        roughness: 0.28,
        metalness: 0.08,
      }),
    ),
  );
  const resWinMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: cityTex.residentialWindow,
        emissive: new THREE.Color('#cfe6f5'),
        emissiveMap: cityTex.residentialWindow,
        emissiveIntensity: 0.08,
        roughness: 0.28,
        metalness: 0.1,
      }),
    ),
  );
  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f5ecd8',
      emissive: new THREE.Color('#ffe0a6'),
      emissiveIntensity: 0.34,
      roughness: 0.25,
    }),
  );

  // Reusable small primitives
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const addBox = (
    parent: THREE.Object3D,
    x: number,
    baseY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
  ) => {
    const m = new THREE.Mesh(unitBoxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, baseY + h * 0.5, z);
    parent.add(m);
    return m;
  };

  // --- 1. Rock Base Cutaway & Dual-Level Platforms ---
  const rockBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(25.4, 1.5, 19.4)), [
    baseSideXMat,
    baseSideXMat,
    darkBottomMat,
    darkBottomMat,
    baseSideZMat,
    baseSideZMat,
  ]);
  rockBase.position.set(0, -1.55, 0);
  rockBase.userData.noCastShadow = true;
  group.add(rockBase);

  // Lower Commercial Main Street (z = -1.6..10.0, top y = 0.0)
  const lowerStreet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(26.0, 0.8, 11.6)), [
    retainingMat,
    retainingMat,
    streetMat,
    darkBottomMat,
    retainingMat,
    retainingMat,
  ]);
  lowerStreet.position.set(0, -0.4, 4.2);
  lowerStreet.userData.noCastShadow = true;
  group.add(lowerStreet);
  walkableMeshes.push(lowerStreet);

  // Sandstone sidewalks framing main street edges (pure ground dressing)
  const northSidewalk = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(26.0, 2.2)), sidewalkMat);
  northSidewalk.rotation.x = -Math.PI / 2;
  northSidewalk.position.set(0, 0.008, -0.4);
  northSidewalk.userData.noCastShadow = true;
  const southSidewalkW = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(10.6, 1.8)), sidewalkMat);
  southSidewalkW.rotation.x = -Math.PI / 2;
  southSidewalkW.position.set(-7.6, 0.008, 8.2);
  southSidewalkW.userData.noCastShadow = true;
  const southSidewalkE = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(10.6, 1.8)), sidewalkMat);
  southSidewalkE.rotation.x = -Math.PI / 2;
  southSidewalkE.position.set(7.6, 0.008, 8.2);
  southSidewalkE.userData.noCastShadow = true;
  const westSidewalk = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.6, 11.4)), sidewalkSideMat);
  westSidewalk.rotation.x = -Math.PI / 2;
  westSidewalk.position.set(-11.4, 0.007, 4.2);
  westSidewalk.userData.noCastShadow = true;
  group.add(northSidewalk, southSidewalkW, southSidewalkE, westSidewalk);

  // 4 roadside iron drainage grates flush with lower street
  const grateMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: cityTex.drainGrateTex,
      depthWrite: false,
    }),
  );
  const grateGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.34));
  grateGeo.rotateX(-Math.PI / 2);
  for (const [gx, gz] of [
    [-5.8, 0.9],
    [-0.4, 0.95],
    [4.4, 0.9],
    [1.8, 7.6],
  ]) {
    const g = new THREE.Mesh(grateGeo, grateMat);
    g.position.set(gx, 0.014, gz);
    g.userData.noCastShadow = true;
    group.add(g);
  }

  // Upper Split-Level Residential Narrow Alley (z = -10.0..-3.6, top y = 1.15)
  const upperAlley = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(26.0, 1.95, 6.4)), [
    baseSideXMat,
    baseSideXMat,
    alleyMat,
    darkBottomMat,
    retainingMat,
    baseSideZMat,
  ]);
  upperAlley.position.set(0, UPPER_Y - 0.975, -6.8);
  upperAlley.userData.noCastShadow = true;
  group.add(upperAlley);
  walkableMeshes.push(upperAlley);

  // Retaining brick embankment split around West Stairs (-5.7..-3.3) & East Stairs (4.1..6.5)
  const embMats = makeBoxMaterials(
    cityTex.retainingBrick,
    1,
    UPPER_Y,
    2.0,
    0.45,
    0.052,
    0.03,
    trackedTextures,
    trackedMaterials,
    true,
  );
  const embSegments: Array<[number, number, number]> = [
    [-9.35, -2.6, 7.3],
    [-0.4, -2.6, 7.4],
    [9.75, -2.6, 6.5],
  ];
  for (const [cx, cz, width] of embSegments) {
    const emb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, UPPER_Y, 2.0)), embMats);
    emb.position.set(cx, UPPER_Y * 0.5, cz);
    group.add(emb);
    walkableMeshes.push(emb);
    addContactShadow(group, cx, 0.012, -1.55, width, 0.42);
  }

  // Two narrow stone staircases (7 treads + smooth sloped raycast ramp rising toward -Z)
  const stairTreadGeo = trackGeo(new THREE.BoxGeometry(2.32, 0.16, 0.31));
  const stairCheekGeo = trackGeo(new THREE.BoxGeometry(0.18, UPPER_Y + 0.18, 2.08));
  const stairRun = 2.0;
  const stairLen = Math.hypot(stairRun, UPPER_Y);
  const stairAngle = Math.atan2(UPPER_Y, stairRun);
  const rampMat = trackMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  const rampGeo = trackGeo(new THREE.PlaneGeometry(2.4, stairLen));

  for (const stairX of [-4.5, 5.3]) {
    for (let i = 0; i < 7; i++) {
      const frac = (i + 0.5) / 7;
      const topY = UPPER_Y * (1 - frac);
      const tread = new THREE.Mesh(stairTreadGeo, limestoneMat);
      tread.position.set(stairX, topY - 0.08, -3.6 + frac * stairRun);
      group.add(tread);
    }
    const cheekL = new THREE.Mesh(stairCheekGeo, retainingMat);
    cheekL.position.set(stairX - 1.24, UPPER_Y * 0.5 + 0.06, -2.6);
    const cheekR = new THREE.Mesh(stairCheekGeo, retainingMat);
    cheekR.position.set(stairX + 1.24, UPPER_Y * 0.5 + 0.06, -2.6);
    group.add(cheekL, cheekR);

    // Walkable sloped ramp: -PI/2 + stairAngle pitches normal toward +Y/+Z so north (-Z) rises cleanly
    const ramp = new THREE.Mesh(rampGeo, rampMat);
    ramp.position.set(stairX, UPPER_Y * 0.5 + 0.02, -2.6);
    ramp.rotation.x = -Math.PI / 2 + stairAngle;
    ramp.userData.noCastShadow = true;
    group.add(ramp);
    walkableMeshes.push(ramp);
    addContactShadow(group, stairX, 0.012, -1.55, 2.6, 0.36);
  }

  // Low wrought-iron railings along upper overlook outside stair openings
  const addRailSeg = (x0: number, x1: number, z: number, y: number) => {
    const len = x1 - x0;
    const mid = (x0 + x1) * 0.5;
    addBox(group, mid, y + 0.56, z, len, 0.05, 0.06, ironMat);
    addBox(group, mid, y + 0.28, z, len, 0.04, 0.04, ironMat);
    const count = Math.max(2, Math.round(len / 0.55));
    for (let i = 0; i <= count; i++) {
      const px = x0 + (i / count) * len;
      addBox(group, px, y, z, 0.05, 0.58, 0.05, ironMat);
    }
  };
  addRailSeg(-12.2, -5.85, -3.72, UPPER_Y);
  addRailSeg(-3.15, 3.95, -3.72, UPPER_Y);
  addRailSeg(6.65, 12.2, -3.72, UPPER_Y);

  // --- 2. Reusable Vintage Red-Brick / Plaster Building Builder (all cutout-enabled) ---
  const winPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.62, 0.72));
  const smallWinGeo = trackGeo(new THREE.PlaneGeometry(0.5, 0.56));
  const doorPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.64, 1.05));
  const flowerBoxSoilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#5c402c', roughness: 0.92 }),
  );
  const flowerGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#4d7d40', roughness: 0.88 }),
  );
  const flowerRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#d46259', roughness: 0.85 }),
  );
  const flowerCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f7ecc8', roughness: 0.85 }),
  );

  const addWindowFlowerBox = (parent: THREE.Object3D, wx: number, wy: number, wz: number) => {
    addBox(parent, wx, wy - 0.36, wz + 0.07, 0.66, 0.14, 0.16, flowerBoxSoilMat);
    addBox(parent, wx, wy - 0.22, wz + 0.07, 0.58, 0.1, 0.13, flowerGreenMat);
    addBox(parent, wx - 0.16, wy - 0.14, wz + 0.09, 0.1, 0.08, 0.09, flowerRedMat);
    addBox(parent, wx + 0.02, wy - 0.13, wz + 0.09, 0.1, 0.09, 0.09, flowerCreamMat);
    addBox(parent, wx + 0.18, wy - 0.14, wz + 0.09, 0.1, 0.08, 0.09, flowerRedMat);
  };

  const addBrickHouse = (opts: {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    usePlaster?: boolean;
    shopFront?: boolean;
    rotY?: number;
    chimneySide?: 'left' | 'right' | 'none';
    winCols?: number;
  }) => {
    const hGroup = new THREE.Group();
    hGroup.position.set(opts.x, opts.y, opts.z);
    hGroup.rotation.y = opts.rotY ?? 0;

    const bodyMat = opts.usePlaster ? plasterCutoutMat : brickCutoutMat;
    addBox(hGroup, 0, 0, 0, opts.w, opts.h, opts.d, bodyMat);
    // Stone foundation plinth & upper floor cornice trim
    addBox(hGroup, 0, 0, 0, opts.w + 0.12, 0.22, opts.d + 0.12, plinthCutoutMat);
    addBox(hGroup, 0, opts.h * 0.48, 0, opts.w + 0.14, 0.12, opts.d + 0.14, plinthCutoutMat);
    addBox(hGroup, 0, opts.h - 0.14, 0, opts.w + 0.24, 0.16, opts.d + 0.24, plinthCutoutMat);

    // Pitched dual-slope grey-blue clay tile roof
    const slopeLen = opts.d * 0.56 + 0.34;
    const roofAngle = 0.46;
    const roofF = new THREE.Mesh(unitBoxGeo, roofCutoutMat);
    roofF.scale.set(opts.w + 0.46, 0.14, slopeLen);
    roofF.position.set(0, opts.h + Math.sin(roofAngle) * slopeLen * 0.42, opts.d * 0.27);
    roofF.rotation.x = roofAngle;
    const roofB = new THREE.Mesh(unitBoxGeo, roofCutoutMat);
    roofB.scale.set(opts.w + 0.46, 0.14, slopeLen);
    roofB.position.set(0, opts.h + Math.sin(roofAngle) * slopeLen * 0.42, -opts.d * 0.27);
    roofB.rotation.x = -roofAngle;
    const ridge = new THREE.Mesh(unitBoxGeo, plinthCutoutMat);
    ridge.scale.set(opts.w + 0.5, 0.15, 0.2);
    ridge.position.set(0, opts.h + Math.sin(roofAngle) * slopeLen * 0.84, 0);
    const gable = new THREE.Mesh(unitBoxGeo, bodyMat);
    gable.scale.set(opts.w - 0.04, 0.52, opts.d * 0.5);
    gable.position.set(0, opts.h + 0.25, 0);
    hGroup.add(gable, roofF, roofB, ridge);

    // Optional brick chimney
    if (opts.chimneySide && opts.chimneySide !== 'none') {
      const cx = (opts.chimneySide === 'right' ? 1 : -1) * opts.w * 0.28;
      addBox(hGroup, cx, opts.h + 0.3, -opts.d * 0.18, 0.38, 0.92, 0.38, brickCutoutMat);
      addBox(hGroup, cx, opts.h + 1.2, -opts.d * 0.18, 0.48, 0.1, 0.48, plinthCutoutMat);
    }

    // Second-floor windows + flower boxes
    const cols = opts.winCols ?? 2;
    for (let i = 0; i < cols; i++) {
      const frac = cols === 1 ? 0 : i / (cols - 1) - 0.5;
      const wx = frac * (opts.w * 0.56);
      const wy = opts.h * 0.72;
      const wMesh = new THREE.Mesh(smallWinGeo, opts.shopFront ? shopWinMat : resWinMat);
      wMesh.position.set(wx, wy, opts.d * 0.5 + 0.016);
      wMesh.userData.noCastShadow = true;
      hGroup.add(wMesh);
      addWindowFlowerBox(hGroup, wx, wy, opts.d * 0.5);
    }

    // Ground floor door + shop or residential windows
    const door = new THREE.Mesh(doorPlaneGeo, trimCutoutMat);
    door.position.set(opts.shopFront ? -opts.w * 0.26 : 0, 0.525, opts.d * 0.5 + 0.015);
    door.userData.noCastShadow = true;
    hGroup.add(door);

    if (opts.shopFront) {
      const displayWin = new THREE.Mesh(winPlaneGeo, shopWinMat);
      displayWin.scale.set(1.85, 1.35, 1);
      displayWin.position.set(opts.w * 0.16, 0.85, opts.d * 0.5 + 0.018);
      displayWin.userData.noCastShadow = true;
      hGroup.add(displayWin);
    } else {
      const gwL = new THREE.Mesh(smallWinGeo, resWinMat);
      gwL.position.set(-opts.w * 0.3, 0.92, opts.d * 0.5 + 0.016);
      gwL.userData.noCastShadow = true;
      const gwR = new THREE.Mesh(smallWinGeo, resWinMat);
      gwR.position.set(opts.w * 0.3, 0.92, opts.d * 0.5 + 0.016);
      gwR.userData.noCastShadow = true;
      hGroup.add(gwL, gwR);
    }

    addContactShadow(group, opts.x, opts.y + 0.012, opts.z, opts.w + 0.65, opts.d + 0.65);
    group.add(hGroup);
    return hGroup;
  };

  // --- 3. South Entry Street (y=0.0, z=5.4..10.0) ---
  // Modest red-brick entry gate pillars (not a palace gate!)
  for (const gx of [-2.15, 2.15]) {
    addBox(group, gx, 0.0, 8.85, 0.64, 1.65, 0.64, brickCutoutMat);
    addBox(group, gx, 1.65, 8.85, 0.78, 0.14, 0.78, plinthCutoutMat);
    // Decorative iron-capped pillar lantern (0 PointLight)
    addBox(group, gx, 1.79, 8.85, 0.24, 0.28, 0.24, lampBulbMat).userData.noCastShadow = true;
    addBox(group, gx, 2.07, 8.85, 0.36, 0.08, 0.36, ironCutoutMat);
    addContactShadow(group, gx, 0.012, 8.85, 0.95, 0.95);
  }
  // Low brick-and-iron wing walls flanking south entry
  for (const [wx0, wx1] of [
    [-12.4, -2.5],
    [2.5, 12.4],
  ]) {
    const len = wx1 - wx0;
    const mid = (wx0 + wx1) * 0.5;
    addBox(group, mid, 0.0, 8.85, len, 0.68, 0.32, brickCutoutMat);
    addBox(group, mid, 0.68, 8.85, len + 0.04, 0.09, 0.38, plinthCutoutMat);
    addBox(group, mid, 1.05, 8.85, len, 0.05, 0.06, ironMat);
  }

  // Southbound enamel signpost -> 「晴昼河镇」
  const southSignPost = addBox(group, 1.65, 0.0, 8.35, 0.09, 1.08, 0.09, trimCutoutMat);
  const southSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: cityTex.signToTownTex,
      roughness: 0.76,
      metalness: 0.08,
    }),
  );
  const southSignBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.42, 0.06)),
    southSignMat,
  );
  southSignBoard.position.set(1.52, 0.96, 8.35);
  southSignBoard.rotation.y = -0.14;
  group.add(southSignBoard);

  // Invisible portal tap collider covering South exit gap
  const invisibleMat = trackMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  const southHitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.5, 2.2)), invisibleMat);
  southHitBox.position.set(0.0, 1.25, 9.25);
  southHitBox.userData.noCastShadow = true;
  group.add(southHitBox);

  // Delivery wooden handcart + flour sacks + stacked crates
  const cartGroup = new THREE.Group();
  cartGroup.position.set(-4.4, 0.0, 7.2);
  cartGroup.rotation.y = 0.24;
  addBox(cartGroup, 0, 0.32, 0, 1.15, 0.14, 0.72, warmWoodMat);
  addBox(cartGroup, 0, 0.46, -0.32, 1.15, 0.28, 0.08, timberSolidMat);
  addBox(cartGroup, 0, 0.46, 0.32, 1.15, 0.28, 0.08, timberSolidMat);
  // Handles
  addBox(cartGroup, 0.85, 0.36, -0.22, 0.65, 0.06, 0.06, timberSolidMat);
  addBox(cartGroup, 0.85, 0.36, 0.22, 0.65, 0.06, 0.06, timberSolidMat);
  // Two iron-rimmed wheels
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 8));
  wheelGeo.rotateX(Math.PI / 2);
  const wL = new THREE.Mesh(wheelGeo, ironMat);
  wL.position.set(-0.2, 0.24, 0.4);
  const wR = new THREE.Mesh(wheelGeo, ironMat);
  wR.position.set(-0.2, 0.24, -0.4);
  // Stacked flour sack + crate on cart
  const sackMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e6dcc5', roughness: 0.94 }));
  addBox(cartGroup, -0.22, 0.46, 0.0, 0.48, 0.26, 0.42, sackMat);
  addBox(cartGroup, 0.26, 0.46, 0.0, 0.38, 0.34, 0.4, warmWoodMat);
  cartGroup.add(wL, wR);
  group.add(cartGroup);
  addContactShadow(group, -4.4, 0.012, 7.2, 1.55, 1.05);
  // Side stacked wooden crates
  addBox(group, -5.35, 0.0, 7.45, 0.48, 0.42, 0.44, warmWoodMat);
  addBox(group, -5.35, 0.42, 7.45, 0.36, 0.32, 0.34, timberSolidMat);

  // Deep-green vintage pillar postbox
  const postbox = new THREE.Group();
  postbox.position.set(-2.7, 0.0, 6.95);
  const pbBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.27, 0.24, 8)), greenIronMat);
  pbBase.position.y = 0.12;
  const pbBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.22, 0.88, 8)), greenIronMat);
  pbBody.position.y = 0.68;
  const pbCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.23, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5)), greenIronMat);
  pbCap.position.y = 1.12;
  const pbSlot = addBox(postbox, 0, 0.86, 0.21, 0.18, 0.06, 0.04, ironMat);
  pbSlot.userData.noCastShadow = true;
  pbSlot.castShadow = false;
  postbox.add(pbBase, pbBody, pbCap);
  group.add(postbox);
  addContactShadow(group, -2.7, 0.012, 6.95, 0.72, 0.72);

  // Interactive roofed wooden street bulletin board
  const bulletinGroup = new THREE.Group();
  bulletinGroup.position.set(3.2, 0.0, 6.85);
  addBox(bulletinGroup, -0.58, 0.0, 0, 0.09, 1.48, 0.09, timberSolidMat);
  addBox(bulletinGroup, 0.58, 0.0, 0, 0.09, 1.48, 0.09, timberSolidMat);
  const boardBack = addBox(bulletinGroup, 0, 0.56, 0, 1.12, 0.76, 0.08, timberSolidMat);
  const boardFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: cityTex.bulletinBoardTex,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const boardFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.02, 0.68)), boardFaceMat);
  boardFace.position.set(0, 0.94, 0.046);
  boardFace.userData.noCastShadow = true;
  const boardRoof = addBox(bulletinGroup, 0, 1.42, 0, 1.38, 0.1, 0.42, roofCutoutMat);
  boardRoof.rotation.x = 0.2;
  bulletinGroup.add(boardFace);
  group.add(bulletinGroup);
  addContactShadow(group, 3.2, 0.012, 6.85, 1.45, 0.65);

  // --- 4. Lower Commercial Main Street (y=0.0, z=-1.6..5.4) ---
  // 4a. Corner Bakery (街角面包房)
  addBrickHouse({
    x: -8.8,
    y: 0.0,
    z: -0.1,
    w: 3.6,
    h: 2.55,
    d: 2.6,
    shopFront: true,
    chimneySide: 'right',
    winCols: 2,
  });
  // Striped burgundy/cream swaying bakery awning
  const awningRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#b84b3e', roughness: 0.88, metalness: 0.02 }),
  );
  const awningCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f5ecda', roughness: 0.88, metalness: 0.02 }),
  );
  const awningBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#3b688a', roughness: 0.88, metalness: 0.02 }),
  );
  const bakeryAwningPivot = new THREE.Group();
  bakeryAwningPivot.position.set(-8.2, 1.56, 1.24);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.05, 0.72)),
      i % 2 === 0 ? awningRedMat : awningCreamMat,
    );
    seg.position.set(-0.69 + i * 0.46, -0.08, 0.34);
    seg.rotation.x = 0.28;
    bakeryAwningPivot.add(seg);
  }
  group.add(bakeryAwningPivot);

  // Bread rack outside bakery with pixel loaves
  const loafMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cf8c42', roughness: 0.86 }));
  const loafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8c5326', roughness: 0.88 }));
  addBox(group, -8.3, 0.0, 1.55, 1.15, 0.56, 0.44, warmWoodMat);
  for (let i = 0; i < 4; i++) {
    addBox(group, -8.72 + i * 0.28, 0.56, 1.55, 0.22, 0.14, 0.28, i % 2 === 0 ? loafMat : loafDarkMat);
  }
  addContactShadow(group, -8.3, 0.012, 1.55, 1.35, 0.65);

  // 4b. Vintage Newsstand (复古报刊亭)
  const kioskGroup = new THREE.Group();
  kioskGroup.position.set(-1.1, 0.0, -0.45);
  addBox(kioskGroup, 0, 0.0, 0, 2.2, 1.85, 1.35, greenIronMat);
  addBox(kioskGroup, 0, 0.0, 0.72, 2.28, 0.72, 0.18, timberSolidMat);
  const rackMat = trackMat(
    new THREE.MeshStandardMaterial({ map: cityTex.newsstandRack, roughness: 0.85, metalness: 0.02 }),
  );
  const rackMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.96, 0.88)), rackMat);
  rackMesh.position.set(0, 1.18, 0.69);
  rackMesh.userData.noCastShadow = true;
  const kioskRoof = addBox(kioskGroup, 0, 1.86, 0.12, 2.55, 0.12, 1.88, roofCutoutMat);
  kioskRoof.rotation.x = 0.16;
  kioskGroup.add(rackMesh);
  group.add(kioskGroup);
  addContactShadow(group, -1.1, 0.012, -0.45, 2.55, 1.78);

  // 4c. Produce & Grocery Stall (蔬果杂货摊) with wind-swaying striped cloth canopy
  const stallGroup = new THREE.Group();
  stallGroup.position.set(2.35, 0.0, -0.45);
  addBox(stallGroup, -1.05, 0.0, 0.56, 0.08, 1.85, 0.08, timberSolidMat);
  addBox(stallGroup, 1.05, 0.0, 0.56, 0.08, 1.85, 0.08, timberSolidMat);
  addBox(stallGroup, -1.05, 0.0, -0.56, 0.08, 2.02, 0.08, timberSolidMat);
  addBox(stallGroup, 1.05, 0.0, -0.56, 0.08, 2.02, 0.08, timberSolidMat);
  addBox(stallGroup, 0, 0.0, 0.0, 2.24, 0.62, 1.18, warmWoodMat);
  // Colorful jumbled vegetable/fruit crates
  const vegColors = ['#cf4d3b', '#6ea348', '#e6993e', '#d95e4c', '#8eb555', '#f0be59'];
  for (let i = 0; i < 6; i++) {
    const cx = -0.82 + (i % 3) * 0.82;
    const cz = i < 3 ? 0.22 : -0.22;
    addBox(stallGroup, cx, 0.62, cz, 0.62, 0.16, 0.42, timberSolidMat);
    const vMat = trackMat(new THREE.MeshStandardMaterial({ color: vegColors[i], roughness: 0.86 }));
    addBox(stallGroup, cx - 0.12, 0.78, cz, 0.2, 0.14, 0.24, vMat);
    addBox(stallGroup, cx + 0.12, 0.78, cz, 0.22, 0.12, 0.22, vMat);
  }
  // Swaying blue-white / red-white striped canopy
  const stallCanopyPivot = new THREE.Group();
  stallCanopyPivot.position.set(0, 1.98, -0.56);
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.49, 0.05, 1.48)),
      i % 2 === 0 ? awningBlueMat : awningCreamMat,
    );
    seg.position.set(-0.98 + i * 0.49, -0.1, 0.68);
    seg.rotation.x = 0.18;
    stallCanopyPivot.add(seg);
  }
  // Small hanging brass scale
  const scaleGroup = new THREE.Group();
  scaleGroup.position.set(0.95, 1.62, 0.56);
  addBox(scaleGroup, 0, -0.28, 0, 0.02, 0.28, 0.02, ironMat).userData.noCastShadow = true;
  const pan = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.1, 0.05, 8)), brassMat);
  pan.position.y = -0.3;
  pan.userData.noCastShadow = true;
  scaleGroup.add(pan);
  stallGroup.add(stallCanopyPivot, scaleGroup);
  group.add(stallGroup);
  addContactShadow(group, 2.35, 0.012, -0.45, 2.65, 1.55);

  // 4d. Corner Tea Shop & Street Tea Terrace (街角茶座)
  addBrickHouse({
    x: 10.4,
    y: 0.0,
    z: 1.1,
    w: 3.1,
    h: 2.65,
    d: 3.4,
    usePlaster: true,
    shopFront: true,
    rotY: -Math.PI * 0.5,
    chimneySide: 'left',
    winCols: 2,
  });

  // Two cast-iron round tea tables & chairs + tiny steaming cups
  const tableTopGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10));
  const tableStemGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.09, 0.62, 6));
  const cupGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 6));
  const cupMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f7f2e8', roughness: 0.4 }));
  const teaSteamSources: Array<{ x: number; y: number; z: number }> = [];

  for (const [tx, tz] of [
    [7.35, 2.55],
    [7.95, 4.1],
  ]) {
    const tStem = new THREE.Mesh(tableStemGeo, ironMat);
    tStem.position.set(tx, 0.31, tz);
    const tTop = new THREE.Mesh(tableTopGeo, ironMat);
    tTop.position.set(tx, 0.64, tz);
    const cup = new THREE.Mesh(cupGeo, cupMat);
    cup.position.set(tx + 0.1, 0.705, tz - 0.06);
    cup.userData.noCastShadow = true;
    teaSteamSources.push({ x: tx + 0.1, y: 0.78, z: tz - 0.06 });
    // Two wooden café chairs flanking table
    for (const dx of [-0.62, 0.62]) {
      addBox(group, tx + dx, 0.0, tz, 0.34, 0.34, 0.34, warmWoodMat);
      addBox(group, tx + dx + (dx < 0 ? -0.14 : 0.14), 0.34, tz, 0.06, 0.38, 0.34, timberSolidMat);
    }
    group.add(tStem, tTop, cup);
    addContactShadow(group, tx, 0.012, tz, 1.8, 0.95);
  }

  // West Street Flank Townhouse framing the west curb cleanly
  addBrickHouse({
    x: -10.8,
    y: 0.0,
    z: 4.4,
    w: 3.4,
    h: 2.55,
    d: 2.6,
    usePlaster: true,
    rotY: Math.PI * 0.5,
    chimneySide: 'none',
    winCols: 2,
  });

  // 4 Cast-iron vintage streetlamps (0 PointLights — soft emissive bulbs only)
  const lampPostGeo = trackGeo(new THREE.BoxGeometry(0.11, 2.25, 0.11));
  const lampHoodGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.12, 0.36));
  const lampGlassGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.28, 0.2));
  const emissiveBulbs: THREE.MeshStandardMaterial[] = [lampBulbMat];
  for (const [lx, ly, lz] of [
    [-5.9, 0.0, 4.9],
    [1.8, 0.0, 4.95],
    [6.65, 0.0, 1.1],
    [-2.4, UPPER_Y, -4.1],
  ]) {
    const post = new THREE.Mesh(lampPostGeo, ironCutoutMat);
    post.position.set(lx, ly + 1.125, lz);
    addBox(group, lx, ly, lz, 0.24, 0.38, 0.24, ironCutoutMat);
    const bulb = new THREE.Mesh(lampGlassGeo, lampBulbMat);
    bulb.position.set(lx, ly + 2.15, lz);
    bulb.userData.noCastShadow = true;
    const hood = new THREE.Mesh(lampHoodGeo, ironCutoutMat);
    hood.position.set(lx, ly + 2.34, lz);
    group.add(post, bulb, hood);
  }

  // 3 Wooden utility poles + sagging black pixel overhead wires (LineSegments, no shadow)
  const poleCoords: Array<[number, number, number]> = [
    [-6.0, 0.0, 1.75],
    [3.65, 0.0, 1.75],
    [9.0, 0.0, -0.4],
  ];
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 3.65, 6));
  for (const [px, py, pz] of poleCoords) {
    const pole = new THREE.Mesh(poleGeo, trimCutoutMat);
    pole.position.set(px, py + 1.825, pz);
    addBox(group, px, py + 3.25, pz, 0.92, 0.08, 0.09, trimCutoutMat);
    addBox(group, px, py + 2.95, pz, 0.72, 0.07, 0.08, trimCutoutMat);
    group.add(pole);
  }
  const wireVerts: number[] = [];
  for (let i = 0; i < poleCoords.length - 1; i++) {
    const a = poleCoords[i];
    const b = poleCoords[i + 1];
    for (const [dy, dxOff] of [
      [3.3, -0.34],
      [3.3, 0.34],
      [3.0, 0.0],
    ]) {
      const segs = 10;
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs;
        const t1 = (s + 1) / segs;
        const sag0 = Math.sin(t0 * Math.PI) * 0.36;
        const sag1 = Math.sin(t1 * Math.PI) * 0.36;
        wireVerts.push(
          THREE.MathUtils.lerp(a[0], b[0], t0) + dxOff * 0.25,
          THREE.MathUtils.lerp(a[1] + dy, b[1] + dy, t0) - sag0,
          THREE.MathUtils.lerp(a[2], b[2], t0) + dxOff,
          THREE.MathUtils.lerp(a[0], b[0], t1) + dxOff * 0.25,
          THREE.MathUtils.lerp(a[1] + dy, b[1] + dy, t1) - sag1,
          THREE.MathUtils.lerp(a[2], b[2], t1) + dxOff,
        );
      }
    }
  }
  const wireGeo = trackGeo(new THREE.BufferGeometry());
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
  const wireMat = trackMat(
    new THREE.LineBasicMaterial({ color: '#2b2d30', transparent: true, opacity: 0.78 }),
  );
  const wires = new THREE.LineSegments(wireGeo, wireMat);
  group.add(wires);

  // --- 5. Upper Split-Level Residential Narrow Alley (y=1.15, z=-10.0..-3.6) ---
  addBrickHouse({
    x: -5.2,
    y: UPPER_Y,
    z: -8.1,
    w: 3.2,
    h: 2.55,
    d: 2.5,
    usePlaster: false,
    chimneySide: 'none',
    winCols: 2,
  });
  addBrickHouse({
    x: -0.2,
    y: UPPER_Y,
    z: -8.3,
    w: 3.5,
    h: 2.65,
    d: 2.5,
    usePlaster: true,
    chimneySide: 'right',
    winCols: 2,
  });
  addBrickHouse({
    x: 4.8,
    y: UPPER_Y,
    z: -8.0,
    w: 3.3,
    h: 2.45,
    d: 2.6,
    usePlaster: false,
    chimneySide: 'none',
    winCols: 2,
  });
  addBrickHouse({
    x: 9.8,
    y: UPPER_Y,
    z: -7.2,
    w: 3.4,
    h: 2.55,
    d: 2.7,
    usePlaster: true,
    chimneySide: 'none',
    winCols: 2,
  });

  // Second-floor window-to-window clothesline (5 colorful pixel garments swaying with UNIFIED_WIND)
  const ropeStart = new THREE.Vector3(-1.95, UPPER_Y + 2.25, -6.92);
  const ropeEnd = new THREE.Vector3(3.15, UPPER_Y + 2.18, -6.68);
  const ropeVerts: number[] = [];
  for (let i = 0; i < 12; i++) {
    const t0 = i / 12;
    const t1 = (i + 1) / 12;
    const sag0 = Math.sin(t0 * Math.PI) * 0.28;
    const sag1 = Math.sin(t1 * Math.PI) * 0.28;
    ropeVerts.push(
      THREE.MathUtils.lerp(ropeStart.x, ropeEnd.x, t0),
      THREE.MathUtils.lerp(ropeStart.y, ropeEnd.y, t0) - sag0,
      THREE.MathUtils.lerp(ropeStart.z, ropeEnd.z, t0),
      THREE.MathUtils.lerp(ropeStart.x, ropeEnd.x, t1),
      THREE.MathUtils.lerp(ropeStart.y, ropeEnd.y, t1) - sag1,
      THREE.MathUtils.lerp(ropeStart.z, ropeEnd.z, t1),
    );
  }
  const ropeGeo = trackGeo(new THREE.BufferGeometry());
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropeVerts, 3));
  const ropeMat = trackMat(new THREE.LineBasicMaterial({ color: '#47382b' }));
  group.add(new THREE.LineSegments(ropeGeo, ropeMat));

  const laundryGeo = trackGeo(new THREE.PlaneGeometry(0.56, 0.72));
  laundryGeo.translate(0, -0.36, 0); // top-anchored pivot for natural wind sway
  const laundryItems: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const laundryFrac = [0.16, 0.33, 0.5, 0.67, 0.84];
  laundryFrac.forEach((t, i) => {
    const sag = Math.sin(t * Math.PI) * 0.28;
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: cityTex.laundrySprites[i % cityTex.laundrySprites.length],
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.9,
        metalness: 0.0,
      }),
    );
    const cloth = new THREE.Mesh(laundryGeo, mat);
    cloth.position.set(
      THREE.MathUtils.lerp(ropeStart.x, ropeEnd.x, t),
      THREE.MathUtils.lerp(ropeStart.y, ropeEnd.y, t) - sag,
      THREE.MathUtils.lerp(ropeStart.z, ropeEnd.z, t),
    );
    cloth.userData.noCastShadow = true;
    group.add(cloth);
    laundryItems.push({ mesh: cloth, phase: i * 1.15 });
  });

  // Low brick wall + napping 16x16 pixel orange cat with wagging tail
  addBox(group, 6.9, UPPER_Y, -5.85, 1.35, 0.74, 0.42, brickCutoutMat);
  addBox(group, 6.9, UPPER_Y + 0.74, -5.85, 1.44, 0.08, 0.48, plinthCutoutMat);
  addContactShadow(group, 6.9, UPPER_Y + 0.012, -5.85, 1.65, 0.65);

  const catGroup = new THREE.Group();
  catGroup.position.set(6.95, UPPER_Y + 0.82, -5.8);
  const catMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: cityTex.catNapSprite,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
  );
  const catMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.54, 0.54)), catMat);
  catMesh.position.y = 0.2;
  catMesh.userData.noCastShadow = true;
  const tailGeo = trackGeo(new THREE.PlaneGeometry(0.24, 0.24));
  tailGeo.translate(0.08, 0.08, 0);
  const tailMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: cityTex.catTailSprite,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
  );
  const catTail = new THREE.Mesh(tailGeo, tailMat);
  catTail.position.set(0.18, 0.14, 0.02);
  catTail.userData.noCastShadow = true;
  catGroup.add(catMesh, catTail);
  group.add(catGroup);

  // Alley-end 「旧镜框铺」 (West upper dead-end, ajar wooden door with restrained cyan-white glow)
  const frameShopGroup = new THREE.Group();
  frameShopGroup.position.set(-10.2, UPPER_Y, -7.35);
  addBox(frameShopGroup, 0, 0.0, 0, 2.8, 2.35, 2.5, trimCutoutMat);
  addBox(frameShopGroup, 0, 2.35, 0.08, 3.1, 0.18, 2.85, roofCutoutMat);
  addBox(frameShopGroup, 0, 0.0, 0, 2.94, 0.2, 2.64, plinthCutoutMat);
  const frameDoorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: cityTex.frameShopDoorTex,
      emissive: new THREE.Color('#8ee0f5'),
      emissiveMap: cityTex.frameShopDoorTex,
      emissiveIntensity: 0.25,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const frameDoorMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.84, 1.24)), frameDoorMat);
  frameDoorMesh.position.set(0, 0.62, 1.265);
  frameDoorMesh.userData.noCastShadow = true;
  // Hanging gilded picture-frame sign above ajar door
  const frameSignPivot = new THREE.Group();
  frameSignPivot.position.set(0, 1.92, 1.48);
  addBox(frameSignPivot, 0, -0.34, 0, 0.56, 0.36, 0.06, brassMat).userData.noCastShadow = true;
  addBox(frameSignPivot, 0, -0.28, 0.02, 0.44, 0.24, 0.05, trimCutoutMat).userData.noCastShadow = true;
  // Tiny subtle restrained cyan-white mote at the ajar door crack
  const frameCrackMoteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#a8ecff',
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    }),
  );
  const frameCrackMote = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.08, 0)), frameCrackMoteMat);
  frameCrackMote.position.set(0.24, 0.72, 1.42);
  frameCrackMote.userData.noCastShadow = true;
  frameShopGroup.add(frameDoorMesh, frameSignPivot, frameCrackMote);
  group.add(frameShopGroup);
  addContactShadow(group, -10.2, UPPER_Y + 0.012, -7.35, 3.25, 2.95);

  // --- 6. Two Exploration Chests (animated lids, golden shimmers) ---
  const shimmerGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
  const shimmerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffe899',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );

  const buildChest = (x: number, y: number, z: number) => {
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.28, 0.4)), timberSolidMat);
    base.position.y = 0.14;
    const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.61, 0.06, 0.43)), brassMat);
    band.position.y = 0.24;
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.28, -0.2);
    const lid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.14, 0.42)), warmWoodMat);
    lid.position.set(0, 0.07, 0.2);
    const clasp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.1, 0.06)), brassMat);
    clasp.position.set(0, 0.01, 0.41);
    lidPivot.add(lid, clasp);
    const shimmer = new THREE.Mesh(shimmerGeo, shimmerMat);
    shimmer.position.y = 0.68;
    shimmer.userData.noCastShadow = true;
    cg.add(base, band, lidPivot, shimmer);
    group.add(cg);
    addContactShadow(group, x, y + 0.012, z, 0.95, 0.72);
    return { base, lid, lidPivot, shimmer };
  };

  const streetChest = buildChest(9.6, 0.0, 5.4);
  const alleyChest = buildChest(8.6, UPPER_Y, -4.75);

  // --- 7. Four Fixed Everyday NPCs + Two Slow-Strolling Citizens ---
  const npcStandeeGeo = trackGeo(new THREE.PlaneGeometry(0.75, 1.0));
  const bubbleGeo = trackGeo(new THREE.PlaneGeometry(0.4, 0.4));
  const bubbleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: cityTex.interactBubbleTex,
      transparent: true,
      alphaTest: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const billboardNodes: THREE.Object3D[] = [];
  const animatedBubbles: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  const breathingNpcs: Array<{ mesh: THREE.Mesh; phase: number }> = [];

  const createNpcStandee = (
    tex: THREE.CanvasTexture,
    x: number,
    y: number,
    z: number,
    phase: number,
  ) => {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    const mesh = new THREE.Mesh(npcStandeeGeo, mat);
    mesh.position.y = 0.5;
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble.position.y = 1.24;
    bubble.userData.noCastShadow = true;
    root.add(mesh, bubble);
    group.add(root);
    billboardNodes.push(root);
    animatedBubbles.push({ mesh: bubble, baseY: 1.24, phase });
    breathingNpcs.push({ mesh, phase });
    return { root, hitMesh: mesh, bubble };
  };

  const npcZhou = createNpcStandee(cityTex.npcZhouSprite, -6.6, 0.0, 1.95, 0.0);
  const npcQian = createNpcStandee(cityTex.npcQianSprite, 0.45, 0.0, 0.95, 1.5);
  const npcLinAunt = createNpcStandee(cityTex.npcLinAuntSprite, 0.9, UPPER_Y, -4.85, 2.9);
  const npcFramer = createNpcStandee(cityTex.npcFramerSprite, -8.35, UPPER_Y, -5.35, 4.1);

  // Two slow-strolling citizens (pure visual life — excluded from obstacles[])
  interface CitizenWalker {
    root: THREE.Group;
    mesh: THREE.Mesh;
    tex: THREE.CanvasTexture;
    waypoints: Array<[number, number]>;
    y: number;
    speed: number;
    pauseDuration: number;
    segIdx: number;
    dir: 1 | -1;
    t: number;
    pauseTimer: number;
    phase: number;
    facingLeft: boolean;
  }

  const createCitizen = (
    baseTex: THREE.CanvasTexture,
    waypoints: Array<[number, number]>,
    y: number,
    speed: number,
    pauseDuration: number,
    phase: number,
  ): CitizenWalker => {
    const tex = baseTex.clone();
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    trackedTextures.push(tex);

    const root = new THREE.Group();
    root.position.set(waypoints[0][0], y, waypoints[0][1]);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    const mesh = new THREE.Mesh(npcStandeeGeo, mat);
    mesh.position.y = 0.5;
    root.add(mesh);
    group.add(root);
    billboardNodes.push(root);
    return {
      root,
      mesh,
      tex,
      waypoints,
      y,
      speed,
      pauseDuration,
      segIdx: 0,
      dir: 1,
      t: 0,
      pauseTimer: 0,
      phase,
      facingLeft: false,
    };
  };

  const citizens: CitizenWalker[] = [
    createCitizen(
      cityTex.citizenLadySprite,
      [
        [-5.2, 3.15],
        [0.8, 3.35],
        [5.4, 3.05],
      ],
      0.0,
      0.78,
      2.1,
      0.8,
    ),
    createCitizen(
      cityTex.citizenGentSprite,
      [
        [-6.2, -4.65],
        [-1.6, -4.75],
        [3.4, -4.65],
      ],
      UPPER_Y,
      0.68,
      2.35,
      2.2,
    ),
  ];

  // --- 8. Interactables & Portals ---
  let streetChestOpenedState = false;
  let alleyChestOpenedState = false;

  const interactables: WorldInteractable[] = [
    {
      id: 'npc-zhou',
      kind: 'npc_zhou',
      label: '交谈：周叔（面包房）',
      position: new THREE.Vector3(-6.6, 0.0, 1.95),
      interactRadius: 1.9,
      hitMeshes: [npcZhou.hitMesh, npcZhou.bubble],
    },
    {
      id: 'npc-qian',
      kind: 'npc_qian',
      label: '交谈：钱伯（报刊亭）',
      position: new THREE.Vector3(0.45, 0.0, 0.95),
      interactRadius: 1.9,
      hitMeshes: [npcQian.hitMesh, npcQian.bubble, rackMesh],
    },
    {
      id: 'npc-lin-aunt',
      kind: 'npc_lin_aunt',
      label: '交谈：林婶',
      position: new THREE.Vector3(0.9, UPPER_Y, -4.85),
      interactRadius: 1.9,
      hitMeshes: [npcLinAunt.hitMesh, npcLinAunt.bubble],
    },
    {
      id: 'npc-framer',
      kind: 'npc_framer',
      label: '交谈：沈老匠（旧镜框铺）',
      position: new THREE.Vector3(-8.35, UPPER_Y, -5.35),
      interactRadius: 2.0,
      hitMeshes: [npcFramer.hitMesh, npcFramer.bubble],
    },
    {
      id: 'north-city-bulletin',
      kind: 'north_city_bulletin',
      label: '查看：街口公告栏',
      position: new THREE.Vector3(3.2, 0.0, 6.85),
      interactRadius: 1.95,
      hitMeshes: [boardBack, boardFace],
    },
    {
      id: 'north-city-cat',
      kind: 'north_city_cat',
      label: '轻抚：打盹小橘猫',
      position: new THREE.Vector3(6.95, UPPER_Y, -5.8),
      interactRadius: 1.85,
      hitMeshes: [catMesh, catTail],
    },
    {
      id: 'north-city-frame-shop',
      kind: 'north_city_frame_shop',
      label: '推门：旧镜框铺 · 深层推演',
      position: new THREE.Vector3(-10.2, UPPER_Y, -6.0),
      interactRadius: 2.15,
      hitMeshes: [frameDoorMesh, frameCrackMote],
    },
    {
      id: CHEST_NORTH_CITY_STREET_ID,
      kind: 'chest_north_city_street',
      label: '开启：街角旧木箱',
      position: new THREE.Vector3(9.6, 0.0, 5.4),
      interactRadius: 1.85,
      hitMeshes: [streetChest.base, streetChest.lid, streetChest.shimmer],
      isAvailable: () => !streetChestOpenedState,
    },
    {
      id: CHEST_NORTH_CITY_ALLEY_ID,
      kind: 'chest_north_city_alley',
      label: '开启：巷角铁皮箱',
      position: new THREE.Vector3(8.6, UPPER_Y, -4.75),
      interactRadius: 1.85,
      hitMeshes: [alleyChest.base, alleyChest.lid, alleyChest.shimmer],
      isAvailable: () => !alleyChestOpenedState,
    },
  ];

  const southPortal: PortalAnchor = {
    targetBiomeId: 'town',
    portalId: 'north_city_south_to_town',
    exitDirection: { x: 0, z: 1 },
    label: '返回：晴昼河镇',
    position: new THREE.Vector3(0.0, 0.0, 9.25),
    interactRadius: 1.75,
    hitMeshes: [southHitBox, southSignBoard, southSignPost],
  };

  // Enforce shadow pass flags strictly on solid diorama geometry BEFORE mounting margins/backdrop/trees/atmosphere
  const noReceiveSet = new Set<THREE.Object3D>([
    southHitBox,
    npcZhou.bubble,
    npcQian.bubble,
    npcLinAunt.bubble,
    npcFramer.bubble,
    streetChest.shimmer,
    alleyChest.shimmer,
    frameCrackMote,
    ...contactShadowMeshes,
  ]);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.receiveShadow = !noReceiveSet.has(obj);
      obj.castShadow = !obj.userData.noCastShadow;
    }
  });

  // --- 9. Lateral & South Anti-Clip Visual Margins (castShadow = false guaranteed) ---
  const marginGroup = new THREE.Group();
  marginGroup.name = 'NorthCityVisualMargins';

  const wingLowerGeo = trackGeo(new THREE.BoxGeometry(11.0, 0.8, 11.6));
  const wingUpperGeo = trackGeo(new THREE.BoxGeometry(11.0, 1.95, 6.4));
  const wingEmbGeo = trackGeo(new THREE.BoxGeometry(11.0, UPPER_Y, 2.0));
  const wingLowerMats = [retainingMat, retainingMat, sidewalkSideMat, darkBottomMat, retainingMat, retainingMat];
  const wingUpperMats = [baseSideXMat, baseSideXMat, alleyMat, darkBottomMat, retainingMat, baseSideZMat];

  for (const side of [-1, 1] as const) {
    const wx = side * 18.5;
    const wl = new THREE.Mesh(wingLowerGeo, wingLowerMats);
    wl.position.set(wx, -0.4, 4.2);
    const wu = new THREE.Mesh(wingUpperGeo, wingUpperMats);
    wu.position.set(wx, UPPER_Y - 0.975, -6.8);
    const we = new THREE.Mesh(wingEmbGeo, embMats);
    we.position.set(wx, UPPER_Y * 0.5, -2.6);
    // Flanking red-brick courtyard gables enclosing East/West edges
    const wall = new THREE.Mesh(unitBoxGeo, brickCutoutMat);
    wall.scale.set(2.8, 2.2, 5.2);
    wall.position.set(side * 14.4, 1.1, 3.0);
    const wallUpper = new THREE.Mesh(unitBoxGeo, plasterCutoutMat);
    wallUpper.scale.set(2.8, 2.4, 4.2);
    wallUpper.position.set(side * 14.4, UPPER_Y + 1.2, -7.2);
    marginGroup.add(wl, wu, we, wall, wallUpper);
  }

  // Broad south street continuation preventing underside island exposure on mobile portrait zoom
  const southCont = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(48.0, 0.8, 8.0)),
    [retainingMat, retainingMat, southContStreetMat, darkBottomMat, retainingMat, retainingMat],
  );
  southCont.position.set(0, -0.4, 14.0);
  marginGroup.add(southCont);

  marginGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = true;
    }
  });
  group.add(marginGroup);

  // --- 10. 3-Layer 2D Pixel Parallax Backdrop & Reused 2D Pixel Street Trees ---
  const backdrop = createNorthCityBackdrop();
  group.add(backdrop.group);

  const cityTreePlacements: PixelTreePlacement[] = [
    // Lower street & south entry trees (8)
    { x: -11.4, y: 0.0, z: 7.4, scale: 0.96, kind: 'oak' },
    { x: -7.2, y: 0.0, z: 7.8, scale: 0.82, kind: 'blossom_shrub' },
    { x: 6.4, y: 0.0, z: 7.7, scale: 0.94, kind: 'oak' },
    { x: 11.2, y: 0.0, z: 7.6, scale: 0.9, kind: 'blossom_shrub' },
    { x: 10.8, y: 0.0, z: 4.1, scale: 0.84, kind: 'blossom_shrub' },
    { x: -6.1, y: 0.0, z: 0.85, scale: 0.78, kind: 'blossom_shrub' },
    { x: 4.3, y: 0.0, z: 0.55, scale: 0.76, kind: 'blossom_shrub' },
    { x: -11.8, y: 0.0, z: 1.4, scale: 0.92, kind: 'oak' },
    // Upper residential alley trees (4)
    { x: -7.45, y: UPPER_Y, z: -7.8, scale: 0.88, kind: 'blossom_shrub' },
    { x: 2.35, y: UPPER_Y, z: -7.6, scale: 0.86, kind: 'blossom_shrub' },
    { x: 7.45, y: UPPER_Y, z: -7.7, scale: 0.92, kind: 'oak' },
    { x: 11.8, y: UPPER_Y, z: -4.6, scale: 0.88, kind: 'blossom_shrub' },
    // Lateral margin trees framing the old brick blocks (4)
    { x: -15.6, y: UPPER_Y, z: -5.4, scale: 1.04, kind: 'oak' },
    { x: 15.8, y: UPPER_Y, z: -5.8, scale: 1.02, kind: 'oak' },
    { x: -15.4, y: 0.0, z: 6.2, scale: 1.0, kind: 'oak' },
    { x: 15.6, y: 0.0, z: 6.0, scale: 1.0, kind: 'oak' },
  ];
  const pixelTrees = createPixelTrees(cityTreePlacements);
  group.add(pixelTrees.group);

  // --- 11. Atmosphere & Living Old City (total active particles/creatures = 29 <= 40, 0 castShadow) ---
  const weatherState = {
    windStrength: 1.0,
    godRayScale: 1.0,
    cloudOpacity: 0.075,
    cloudSpeedScale: 1.0,
    skyTintHex: '#ffffff',
  };
  let breezePhase = 0;

  const atmosphereEffects: AtmosphereEffectHandle[] = [];
  const mountEffect = (eff: AtmosphereEffectHandle) => {
    atmosphereEffects.push(eff);
    group.add(eff.group);
  };

  // 4 slanted afternoon God-Rays
  mountEffect(
    createGodRays([
      { x: -6.5, y: 3.7, z: 4.8, width: 2.2, height: 8.2, opacity: 0.066, phase: 0.4 },
      { x: -1.4, y: 3.9, z: 3.0, width: 2.3, height: 8.4, opacity: 0.072, phase: 1.8 },
      { x: 4.8, y: 3.8, z: 3.6, width: 2.1, height: 8.0, opacity: 0.068, phase: 3.2 },
      { x: 1.8, y: 4.9, z: -5.2, width: 2.2, height: 8.2, opacity: 0.064, phase: 4.6 },
    ]),
  );

  // Single merged Draw Call cloud shadow matching dual elevations (0.0 / 1.15)
  mountEffect(
    createTerracedCloudShadow(
      [
        { minX: -24, maxX: 24, minZ: -1.55, maxZ: 17.5, y: 0.024 },
        { minX: -24, maxX: 24, minZ: -9.95, maxZ: -3.65, y: UPPER_Y + 0.024 },
      ],
      { opacity: 0.075 },
    ),
  );

  // 5 grounded dappled tree shadows across lower street (0.014) and upper alley (1.164)
  mountEffect(
    createDappledShadows([
      { x: -10.8, y: 0.014, z: 7.0, rx: 1.9, rz: 1.5, opacity: 0.16, phase: 0.2 },
      { x: 6.2, y: 0.014, z: 7.2, rx: 2.0, rz: 1.6, opacity: 0.16, phase: 1.5 },
      { x: 10.6, y: 0.014, z: 4.0, rx: 1.8, rz: 1.4, opacity: 0.16, phase: 2.8 },
      { x: 7.2, y: UPPER_Y + 0.014, z: -6.9, rx: 1.8, rz: 1.4, opacity: 0.16, phase: 4.0 },
      { x: 2.2, y: UPPER_Y + 0.014, z: -6.8, rx: 1.7, rz: 1.4, opacity: 0.16, phase: 5.1 },
    ]),
  );

  // Bakery & upper residence chimney smoke wisps (pool 8)
  mountEffect(
    createChimneySmokePool(
      [
        { x: -7.75, y: 3.88, z: -0.58 },
        { x: 0.78, y: 5.12, z: -8.75 },
      ],
      8,
    ),
  );

  // Tiny tea-cup steam wisps (pool 4, delicate 0.14m wisps rising 0.42m above each teacup, zero castShadow)
  const createCupSteamEffect = (sources: Array<{ x: number; y: number; z: number }>): AtmosphereEffectHandle => {
    const sg = new THREE.Group();
    sg.name = 'TeaCupSteam';
    const c = document.createElement('canvas');
    c.width = 6;
    c.height = 6;
    const g = c.getContext('2d');
    if (g) {
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#faf6ee';
      g.fillRect(2, 1, 2, 1);
      g.fillRect(1, 2, 4, 2);
      g.fillRect(2, 4, 2, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      fog: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, 4);
    inst.renderOrder = 7;
    inst.castShadow = false;
    inst.receiveShadow = false;
    sg.add(inst);
    const sDummy = new THREE.Object3D();
    return {
      group: sg,
      update(elapsed: number, _dt: number, camera?: THREE.Camera, weather?: { windStrength?: number }) {
        const wind = Math.max(0.5, weather?.windStrength ?? 1.0);
        for (let i = 0; i < 4; i++) {
          const src = sources[i % sources.length];
          const t = ((elapsed / 2.6) + i * 0.25) % 1;
          const px = src.x + UNIFIED_WIND.dirX * 0.18 * wind * t + Math.sin(elapsed * 2.2 + i * 1.9) * 0.03 * t;
          const py = src.y + 0.42 * t;
          const pz = src.z + UNIFIED_WIND.dirZ * 0.18 * wind * t;
          const sc = t < 0.2 ? 0.35 + (t / 0.2) * 0.45 : Math.max(0.01, 0.8 * (1 - (t - 0.2) / 0.8));
          sDummy.position.set(px, py, pz);
          sDummy.rotation.set(0, camera ? Math.atan2(camera.position.x - px, camera.position.z - pz) : 0, 0);
          sDummy.scale.setScalar(sc);
          sDummy.updateMatrix();
          inst.setMatrixAt(i, sDummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
      },
      dispose() {
        inst.dispose();
        geo.dispose();
        mat.dispose();
        tex.dispose();
      },
    };
  };
  mountEffect(createCupSteamEffect(teaSteamSources));

  // Sunlit afternoon dust motes (pool 14)
  mountEffect(
    createAmbientMotePool({
      count: 14,
      minX: -11.0,
      maxX: 11.0,
      minZ: -8.5,
      maxZ: 8.5,
      minY: 0.4,
      maxY: 3.6,
      color: '#fff7d6',
      opacity: 0.5,
      speed: 0.22,
    }),
  );

  // 3 white pixel street pigeons hopping/fluttering near south plaza
  mountEffect(
    createPigeonPool([
      { x: 4.2, y: 0.0, z: 6.2, radius: 1.1, phase: 0.4 },
      { x: 5.1, y: 0.0, z: 6.6, radius: 1.0, phase: 2.1 },
      { x: -3.8, y: 0.0, z: 5.8, radius: 1.15, phase: 4.2 },
    ]),
  );

  // --- 12. Collision Obstacle AABBs (keeping all exits, stairs, shops, chests & alley wide open) ---
  const obstacles: ObstacleRect[] = [
    // Retaining walls outside West (-5.7..-3.3) & East (4.1..6.5) stairs
    { minX: -13.0, maxX: -5.75, minZ: -3.65, maxZ: -1.6 },
    { minX: -3.25, maxX: 4.05, minZ: -3.65, maxZ: -1.6 },
    { minX: 6.55, maxX: 13.0, minZ: -3.65, maxZ: -1.6 },
    // South entry wing walls & pillars (leaving x=-1.75..1.75 completely clear)
    { minX: -13.0, maxX: -1.8, minZ: 8.52, maxZ: 9.2 },
    { minX: 1.8, maxX: 13.0, minZ: 8.52, maxZ: 9.2 },
    { minX: 1.52, maxX: 1.82, minZ: 8.2, maxZ: 8.5 }, // southbound signpost
    // South street props
    { minX: -5.65, maxX: -3.75, minZ: 6.72, maxZ: 7.72 }, // handcart & crates
    { minX: -2.98, maxX: -2.42, minZ: 6.68, maxZ: 7.22 }, // postbox
    { minX: 2.52, maxX: 3.88, minZ: 6.58, maxZ: 7.12 }, // bulletin board
    // Lower commercial shops & houses
    { minX: -10.65, maxX: -6.95, minZ: -1.55, maxZ: 1.32 }, // Corner Bakery
    { minX: -8.92, maxX: -7.68, minZ: 1.28, maxZ: 1.82 }, // Bread rack
    { minX: -2.25, maxX: 0.05, minZ: -1.2, maxZ: 0.35 }, // Newsstand
    { minX: 1.15, maxX: 3.55, minZ: -1.2, maxZ: 0.25 }, // Produce stall
    { minX: 8.75, maxX: 12.15, minZ: -0.7, maxZ: 2.9 }, // Corner Tea Shop
    { minX: -12.25, maxX: -9.35, minZ: 2.6, maxZ: 6.2 }, // West Flank Townhouse
    // Tea terrace tables
    { minX: 6.75, maxX: 7.95, minZ: 2.1, maxZ: 3.0 },
    { minX: 7.35, maxX: 8.55, minZ: 3.65, maxZ: 4.55 },
    // Utility poles
    { minX: -6.18, maxX: -5.82, minZ: 1.58, maxZ: 1.92 },
    { minX: 3.48, maxX: 3.82, minZ: 1.58, maxZ: 1.92 },
    { minX: 8.82, maxX: 9.18, minZ: -0.58, maxZ: -0.22 },
    // Cast-iron streetlamps
    { minX: -6.08, maxX: -5.72, minZ: 4.72, maxZ: 5.08 },
    { minX: 1.62, maxX: 1.98, minZ: 4.77, maxZ: 5.13 },
    { minX: 6.47, maxX: 6.83, minZ: 0.92, maxZ: 1.28 },
    { minX: -2.58, maxX: -2.22, minZ: -4.28, maxZ: -3.92 },
    // Upper residential townhouses
    { minX: -6.85, maxX: -3.55, minZ: -9.45, maxZ: -6.78 },
    { minX: -2.0, maxX: 1.6, minZ: -9.6, maxZ: -7.0 },
    { minX: 3.1, maxX: 6.5, minZ: -9.35, maxZ: -6.65 },
    { minX: 8.05, maxX: 11.55, minZ: -8.65, maxZ: -5.8 },
    // Upper alley Old Frame Shop & cat wall
    { minX: -11.68, maxX: -8.72, minZ: -8.65, maxZ: -6.05 },
    { minX: 6.2, maxX: 7.6, minZ: -6.1, maxZ: -5.6 },
    // Exploration chests
    { minX: 9.2, maxX: 10.0, minZ: 5.05, maxZ: 5.75 },
    { minX: 8.2, maxX: 9.0, minZ: -5.05, maxZ: -4.45 },
  ];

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
    platformMesh: lowerStreet,
    walkableMeshes,
    gridSpec,
    obstacles,
    lampLightPositions: [],
    emissiveBulbs,
    portal: southPortal,
    portals: [southPortal],
    anomalyPosition: new THREE.Vector3(0, 0, 0),
    anomalies: [],
    interactables,
    syncWorldState({ northCityStreetChestOpened, northCityAlleyChestOpened }) {
      const sOpen = Boolean(northCityStreetChestOpened);
      const aOpen = Boolean(northCityAlleyChestOpened);
      streetChestOpenedState = sOpen;
      alleyChestOpenedState = aOpen;
      streetChest.lidPivot.rotation.x = sOpen ? -1.15 : 0;
      streetChest.shimmer.visible = !sOpen;
      alleyChest.lidPivot.rotation.x = aOpen ? -1.15 : 0;
      alleyChest.shimmer.visible = !aOpen;
    },
    getElevation: getNorthCityElevation,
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
      const swayMul = Math.min(2.1, wind);

      backdrop.update(elapsed, camera, wind, stepDt);
      pixelTrees.update(elapsed, wind, stepDt);
      for (const eff of atmosphereEffects) {
        eff.update(elapsed, stepDt, camera, weatherState);
      }

      // Wind-swaying shop awnings, hanging signs & upstairs clothesline garments
      bakeryAwningPivot.rotation.x = Math.sin(breezePhase * 2.1 + 0.3) * 0.025 * swayMul;
      stallCanopyPivot.rotation.x = Math.sin(breezePhase * 2.3 + 1.1) * 0.04 * swayMul;
      scaleGroup.rotation.z = Math.sin(breezePhase * 2.0 + 0.6) * 0.06 * swayMul;
      frameSignPivot.rotation.z = Math.sin(breezePhase * 1.9 + 0.2) * 0.055 * swayMul;
      southSignBoard.rotation.z = Math.sin(breezePhase * 2.1 + 0.9) * 0.02 * swayMul;

      for (const item of laundryItems) {
        item.mesh.rotation.x =
          (0.05 * wind) + Math.sin(breezePhase * 2.45 + item.phase) * 0.14 * swayMul;
        item.mesh.rotation.z =
          -UNIFIED_WIND.dirX * (0.045 * wind) + Math.sin(breezePhase * 1.85 + item.phase * 1.3) * 0.08 * swayMul;
      }

      // Periodic gentle cat tail wag
      const catCycle = Math.sin(elapsed * 0.9);
      catTail.rotation.z = catCycle > 0.2 ? Math.sin(elapsed * 5.2) * 0.24 : 0.05;

      // Subtle breathing pulse on ajar Frame Shop crack mote
      frameCrackMote.position.y = 0.72 + Math.sin(elapsed * 2.1) * 0.05;
      frameCrackMote.rotation.y = elapsed * 0.9;
      frameCrackMoteMat.opacity = 0.56 + Math.sin(elapsed * 2.4) * 0.16;

      // Strolling citizens ping-pong with 1.8-2.5s endpoint pauses
      for (const c of citizens) {
        let moving = false;
        if (c.pauseTimer > 0) {
          const prevPause = c.pauseTimer;
          c.pauseTimer -= stepDt;
          const midPause = c.pauseDuration * 0.5;
          if (prevPause >= midPause && c.pauseTimer < midPause) {
            c.facingLeft = !c.facingLeft;
          }
        } else {
          const from = c.waypoints[c.segIdx];
          const nextIdx = c.segIdx + c.dir;
          const to = c.waypoints[nextIdx];
          if (!to) {
            c.dir = c.dir === 1 ? -1 : 1;
            c.pauseTimer = c.pauseDuration;
          } else {
            const segLen = Math.max(0.1, Math.hypot(to[0] - from[0], to[1] - from[1]));
            c.t += (c.speed * stepDt) / segLen;
            if (Math.abs(to[0] - from[0]) > 0.05) {
              c.facingLeft = to[0] < from[0];
            }
            if (c.t >= 1) {
              c.root.position.set(to[0], c.y, to[1]);
              c.segIdx = nextIdx;
              c.t = 0;
              if (nextIdx === 0 || nextIdx === c.waypoints.length - 1) {
                c.dir = c.dir === 1 ? -1 : 1;
                c.pauseTimer = c.pauseDuration;
              }
            } else {
              c.root.position.set(
                THREE.MathUtils.lerp(from[0], to[0], c.t),
                c.y,
                THREE.MathUtils.lerp(from[1], to[1], c.t),
              );
              moving = true;
            }
          }
        }
        const rx = c.facingLeft ? -1 : 1;
        const ox = c.facingLeft ? 1 : 0;
        if (c.tex.repeat.x !== rx || c.tex.offset.x !== ox) {
          c.tex.repeat.x = rx;
          c.tex.offset.x = ox;
        }
        if (moving) {
          const hop = Math.abs(Math.sin(elapsed * 8.2 + c.phase));
          c.mesh.position.y = 0.5 + hop * 0.04;
          c.mesh.scale.y = 1.0;
        } else {
          const breathS = 1.014 + Math.sin(elapsed * 2.2 + c.phase) * 0.014;
          c.mesh.scale.y = breathS;
          c.mesh.position.y = 0.5 * breathS;
        }
      }

      if (camera) {
        for (const node of billboardNodes) {
          node.rotation.y = Math.atan2(
            camera.position.x - node.position.x,
            camera.position.z - node.position.z,
          );
        }
        catGroup.rotation.y = Math.atan2(
          camera.position.x - catGroup.position.x,
          camera.position.z - catGroup.position.z,
        );
      }

      for (const npc of breathingNpcs) {
        const breathS = 1.014 + Math.sin(elapsed * 2.3 + npc.phase) * 0.014;
        npc.mesh.scale.y = breathS;
        npc.mesh.position.y = 0.5 * breathS;
      }
      for (const b of animatedBubbles) {
        b.mesh.position.y = b.baseY + Math.sin(elapsed * 2.5 + b.phase) * 0.045;
      }
      if (streetChest.shimmer.visible) {
        streetChest.shimmer.position.y = 0.68 + Math.sin(elapsed * 2.8) * 0.05;
        streetChest.shimmer.rotation.y = elapsed * 1.2;
      }
      if (alleyChest.shimmer.visible) {
        alleyChest.shimmer.position.y = 0.68 + Math.sin(elapsed * 2.8 + 1.1) * 0.05;
        alleyChest.shimmer.rotation.y = elapsed * 1.2 + 0.7;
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
      cityTex.dispose();
    },
  };
}

export const northCityBiome: BiomeDefinition = {
  id: 'north_city',
  name: '北旧城',
  worldWidth: 26,
  worldDepth: 20,
  hasTacticalMode: false,
  atmosphere: {
    backgroundColor: NORTH_CITY_SKY_TOP_HEX,
    fogColor: NORTH_CITY_SKY_TOP_HEX,
    fogDensity: 0,
    fogMode: 'none',
    hemiSkyColor: '#e4f2ff',
    hemiGroundColor: '#968c7c',
    hemiIntensity: 1.25,
    dirColor: '#fff4dc',
    dirIntensity: 1.9,
    dirPosition: [-10, 18, 12],
    fillColor: '#cfe6fa',
    fillIntensity: 0.45,
    fillPosition: [8, 7, 14],
    pointLightColor: '#ffe0a8',
    pointLightIntensity: 0.0,
    pointLightDistance: 1,
    particleMode: 'none',
    shadowExtent: 15.5,
    particleBounds: {
      minX: -11.5,
      maxX: 11.5,
      minZ: -8.5,
      maxZ: 8.5,
      minY: 0.3,
      maxY: 3.6,
    },
    bloomStrength: 0.12,
    bloomThreshold: 1.08,
    vignetteStrength: 0.1,
    tiltShiftMaxBlur: 0,
  },
  exploreSpawn: { x: 0.0, z: 6.95 },
  tacticalStage: TOWN_PLAZA_STAGE,
  tacticalZones: [],
  buildDiorama: buildNorthCityDiorama,
};
