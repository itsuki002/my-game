import * as THREE from 'three';
import { CHEST_MEADOW_ID } from '../../logic/RpgInventory';
import { TOWN_PLAZA_STAGE } from '../../logic/TacticalEngine';
import { applyOccluderCutout } from '../../render/OccluderCutout';
import { clonePixelPbrMaps, clonePixelTexture, type PixelTextures } from '../../render/PixelTextureGen';
import type { GridSpec, ObstacleRect } from '../../render/StationDiorama';
import type {
  BiomeDefinition,
  BiomeDioramaResult,
  WorldInteractable,
} from '../BiomeTypes';
import {
  type AtmosphereEffectHandle,
  UNIFIED_WIND,
  createDandelionPool,
  createDappledShadows,
  createGodRays,
  createTerracedCloudShadow,
  createWaterDepthLayer,
} from '../../render/AtmosphereEffects';
import { createPixelTrees, type PixelTreePlacement } from '../../render/PixelTrees';
import { MEADOW_SKY_TOP_HEX, createMeadowBackdrop } from './MeadowBackdrop';
import { generateMeadowTextures } from './MeadowTextures';

/** Continuous terrain height across Windmill Meadow's 3 terraced sunlit grass levels & 2 stone stairs. */
export function getMeadowElevation(x: number, z: number): number {
  if (x <= -2.5) return 0.0;
  if (x < -0.5) {
    if (z >= -0.95 && z <= 2.35) {
      return 0.75 * ((x + 2.5) / 2.0);
    }
    return x < -1.5 ? 0.0 : 0.75;
  }
  if (x <= 4.2) return 0.75;
  if (x < 6.0) {
    if (z >= -1.75 && z <= 1.55) {
      return 0.75 + 0.7 * ((x - 4.2) / 1.8);
    }
    return x < 5.1 ? 0.75 : 1.45;
  }
  return 1.45;
}

function buildMeadowDiorama(sharedTextures: PixelTextures): BiomeDioramaResult {
  const meadowTex = generateMeadowTextures();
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

  // Shared zero-cost grounding decal material for windmill, retaining walls, bench, chest & cairns
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: meadowTex.contactShadow,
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

  // --- Shared Cloned PBR Maps & Materials (64x64 tileable maps halve UV repeat to preserve texel scale) ---
  const grassT1Pbr = clonePixelPbrMaps(meadowTex.meadowGrass, 2.1, 4.0, trackedTextures);
  const grassT2Pbr = clonePixelPbrMaps(meadowTex.meadowGrass, 1.2, 4.0, trackedTextures);
  const grassT3Pbr = clonePixelPbrMaps(meadowTex.meadowGrass, 1.3, 4.0, trackedTextures);
  const pathT1Pbr = clonePixelPbrMaps(meadowTex.meadowPath, 1.9, 0.5, trackedTextures);
  const pathT2Pbr = clonePixelPbrMaps(meadowTex.meadowPath, 1.3, 0.5, trackedTextures);
  const pathT3Pbr = clonePixelPbrMaps(meadowTex.meadowPath, 0.9, 0.6, trackedTextures);
  const stoneFacePbr = clonePixelPbrMaps(meadowTex.stoneWall, 2.0, 1.0, trackedTextures, true);
  const stoneStepPbr = clonePixelPbrMaps(meadowTex.stoneStep, 0.6, 0.8, trackedTextures);
  const stoneTrimPbr = clonePixelPbrMaps(meadowTex.stoneStep, 1.0, 0.6, trackedTextures);
  const plasterPbr = clonePixelPbrMaps(meadowTex.windmillPlaster, 2.0, 1.0, trackedTextures, true);
  const plinthPbr = clonePixelPbrMaps(meadowTex.windmillPlinth, 2.0, 1.0, trackedTextures, true);
  const roofPbr = clonePixelPbrMaps(meadowTex.windmillRoof, 1.5, 1.0, trackedTextures);
  const woodPbr = clonePixelPbrMaps(meadowTex.woodTimber, 1.4, 1.4, trackedTextures);
  const earthSideX = clonePixelTexture(sharedTextures.earthCrossSection, 11.0, 1.2);
  const earthSideZ = clonePixelTexture(sharedTextures.earthCrossSection, 8.0, 1.2);
  const brookTex = clonePixelTexture(meadowTex.streamWater, 2.2, 7.5);
  trackedTextures.push(earthSideX, earthSideZ, brookTex);

  const grassT1Mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassT1Pbr.map,
      bumpMap: grassT1Pbr.bumpMap,
      bumpScale: 0.026,
      roughnessMap: grassT1Pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const grassT2Mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassT2Pbr.map,
      bumpMap: grassT2Pbr.bumpMap,
      bumpScale: 0.026,
      roughnessMap: grassT2Pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const grassT3Mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassT3Pbr.map,
      bumpMap: grassT3Pbr.bumpMap,
      bumpScale: 0.026,
      roughnessMap: grassT3Pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const pathT1Mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pathT1Pbr.map,
      bumpMap: pathT1Pbr.bumpMap,
      bumpScale: 0.032,
      roughnessMap: pathT1Pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const pathT2Mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pathT2Pbr.map,
      bumpMap: pathT2Pbr.bumpMap,
      bumpScale: 0.032,
      roughnessMap: pathT2Pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const pathT3Mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pathT3Pbr.map,
      bumpMap: pathT3Pbr.bumpMap,
      bumpScale: 0.032,
      roughnessMap: pathT3Pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneFacePbr.map,
      bumpMap: stoneFacePbr.bumpMap,
      bumpScale: 0.054,
      roughnessMap: stoneFacePbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const stoneStepMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneStepPbr.map,
      bumpMap: stoneStepPbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: stoneStepPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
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
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#735035',
      map: woodPbr.map,
      bumpMap: woodPbr.bumpMap,
      bumpScale: 0.036,
      roughnessMap: woodPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const warmWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b88b5d',
      map: woodPbr.map,
      bumpMap: woodPbr.bumpMap,
      bumpScale: 0.036,
      roughnessMap: woodPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const earthXMat = trackMat(new THREE.MeshStandardMaterial({ map: earthSideX, roughness: 0.95, metalness: 0.0 }));
  const earthZMat = trackMat(new THREE.MeshStandardMaterial({ map: earthSideZ, roughness: 0.95, metalness: 0.0 }));
  const darkBottomMat = trackMat(new THREE.MeshStandardMaterial({ color: '#453b35', roughness: 0.96, metalness: 0.0 }));

  // Cutout-enabled materials strictly for tall windmill & trees
  const millPlasterMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: plasterPbr.map,
        bumpMap: plasterPbr.bumpMap,
        bumpScale: 0.036,
        roughnessMap: plasterPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.02,
      }),
    ),
  );
  const millStoneMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        map: plinthPbr.map,
        bumpMap: plinthPbr.bumpMap,
        bumpScale: 0.055,
        roughnessMap: plinthPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
      }),
    ),
  );
  const millRoofMat = applyOccluderCutout(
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
  const millWoodMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#80593a',
        map: woodPbr.map,
        bumpMap: woodPbr.bumpMap,
        bumpScale: 0.038,
        roughnessMap: woodPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.03,
      }),
    ),
  );
  const sailMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: meadowTex.sailCanvas.map,
      bumpMap: meadowTex.sailCanvas.bumpMap,
      bumpScale: 0.034,
      roughnessMap: meadowTex.sailCanvas.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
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
  const shimmerGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
  const shimmerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffe899',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );

  // --- 1. Cutaway Rock Base & 3 Terraced Meadow Tiers ---
  const rockBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21.6, 1.35, 15.6)), [
    earthZMat, earthZMat, darkBottomMat, darkBottomMat, earthXMat, earthXMat,
  ]);
  rockBase.position.set(0, -1.35, 0);
  rockBase.userData.noCastShadow = true;
  group.add(rockBase);

  // Tier 1: West Bridgehead & Lower Meadow (x: -11..-2.5, y: 0.0)
  const tier1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 0.7, 16.0)), [
    stoneMat, stoneMat, grassT1Mat, darkBottomMat, stoneMat, stoneMat,
  ]);
  tier1.position.set(-6.75, -0.35, 0);
  tier1.userData.noCastShadow = true;
  group.add(tier1);
  walkableMeshes.push(tier1);

  // Tier 2: Mid Pasture & Chen Bo's Yard (x: -2.5..4.2, y: 0.75) - retaining face starts at x=-0.5
  const tier2Under = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 0.7, 16.0)), [
    stoneMat, stoneMat, darkBottomMat, darkBottomMat, stoneMat, stoneMat,
  ]);
  tier2Under.position.set(-1.5, -0.35, 0);
  tier2Under.userData.noCastShadow = true;
  group.add(tier2Under);

  const tier2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.7, 1.45, 16.0)), [
    stoneMat, stoneMat, grassT2Mat, darkBottomMat, stoneMat, stoneMat,
  ]);
  tier2.position.set(1.85, 0.025, 0);
  tier2.userData.noCastShadow = true;
  group.add(tier2);
  walkableMeshes.push(tier2);

  // Retaining wings beside Stair 1 (x: -2.5..-0.5, north/south of z=-0.8..2.2)
  const stair1WingN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 0.75, 7.2)), [
    stoneMat, stoneMat, grassT2Mat, darkBottomMat, stoneMat, stoneMat,
  ]);
  stair1WingN.position.set(-1.5, 0.375, -4.4);
  const stair1WingS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 0.75, 5.8)), [
    stoneMat, stoneMat, grassT2Mat, darkBottomMat, stoneMat, stoneMat,
  ]);
  stair1WingS.position.set(-1.5, 0.375, 5.1);
  group.add(stair1WingN, stair1WingS);
  addContactShadow(group, -2.65, 0.012, -4.4, 0.44, 7.2);
  addContactShadow(group, -2.65, 0.012, 5.1, 0.44, 5.8);
  addContactShadow(group, -2.65, 0.012, 0.7, 0.38, 3.2);

  // Tier 3: Upper Windmill Crest (x: 6.0..11.0, y: 1.45)
  const tier3Under = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 1.45, 16.0)), [
    stoneMat, stoneMat, darkBottomMat, darkBottomMat, stoneMat, stoneMat,
  ]);
  tier3Under.position.set(5.1, 0.025, 0);
  tier3Under.userData.noCastShadow = true;
  group.add(tier3Under);

  const tier3 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.0, 2.15, 16.0)), [
    stoneMat, stoneMat, grassT3Mat, darkBottomMat, stoneMat, stoneMat,
  ]);
  tier3.position.set(8.5, 0.375, 0);
  tier3.userData.noCastShadow = true;
  group.add(tier3);
  walkableMeshes.push(tier3);

  // Retaining wings beside Stair 2 (x: 4.2..6.0, north/south of z=-1.6..1.4)
  const stair2WingN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.7, 6.4)), [
    stoneMat, stoneMat, grassT3Mat, darkBottomMat, stoneMat, stoneMat,
  ]);
  stair2WingN.position.set(5.1, 1.1, -4.8);
  const stair2WingS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.7, 6.6)), [
    stoneMat, stoneMat, grassT3Mat, darkBottomMat, stoneMat, stoneMat,
  ]);
  stair2WingS.position.set(5.1, 1.1, 4.7);
  group.add(stair2WingN, stair2WingS);
  addContactShadow(group, 4.05, 0.762, -4.8, 0.44, 6.4);
  addContactShadow(group, 4.05, 0.762, 4.7, 0.44, 6.6);
  addContactShadow(group, 4.05, 0.762, -0.1, 0.38, 3.2);

  // --- 2. Two Wide Stone Staircases + Invisible Smooth Raycast Ramps ---
  const buildStaircase = (
    xStart: number,
    xEnd: number,
    zCenter: number,
    width: number,
    yStart: number,
    yEnd: number,
    steps: number,
  ) => {
    const run = xEnd - xStart;
    const rise = yEnd - yStart;
    const stepW = run / steps;
    const stepGeo = trackGeo(new THREE.BoxGeometry(stepW + 0.04, 0.14, width));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sy = yStart + rise * t;
      const mesh = new THREE.Mesh(stepGeo, stoneStepMat);
      mesh.position.set(xStart + (i + 0.5) * stepW, sy - 0.05, zCenter);
      group.add(mesh);
    }
    const curbLen = Math.hypot(run, rise);
    const curbAngle = Math.atan2(rise, run);
    const curbGeo = trackGeo(new THREE.BoxGeometry(curbLen, 0.24, 0.2));
    const curbN = new THREE.Mesh(curbGeo, stoneTrimMat);
    curbN.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 + 0.1, zCenter - width * 0.5 - 0.08);
    curbN.rotation.z = curbAngle;
    const curbS = new THREE.Mesh(curbGeo, stoneTrimMat);
    curbS.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 + 0.1, zCenter + width * 0.5 + 0.08);
    curbS.rotation.z = curbAngle;
    group.add(curbN, curbS);

    // Walkable sloped picking surface aligned with getMeadowElevation
    const rampMat = trackMat(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    const ramp = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(curbLen, width)), rampMat);
    ramp.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 + 0.02, zCenter);
    // Rotate plane flat via X=-PI/2 first, then tilt upward along +X via Z=curbAngle (ZYX applies X then Z)
    ramp.rotation.set(-Math.PI / 2, 0, curbAngle, 'ZYX');
    ramp.userData.noCastShadow = true;
    group.add(ramp);
    walkableMeshes.push(ramp);
  };

  buildStaircase(-2.5, -0.5, 0.7, 3.0, 0.0, 0.75, 5);
  buildStaircase(4.2, 6.0, -0.1, 3.0, 0.75, 1.45, 5);

  // Decorative warm sandy country trails connecting bridge -> stairs -> windmill yard
  const trail1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 0.03, 1.9)), pathT1Mat);
  trail1.position.set(-6.75, 0.008, 0.65);
  trail1.userData.noCastShadow = true;
  const trail2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.7, 0.03, 2.0)), pathT2Mat);
  trail2.position.set(1.85, 0.758, 0.35);
  trail2.userData.noCastShadow = true;
  const trail3 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.5, 0.03, 2.4)), pathT3Mat);
  trail3.position.set(7.75, 1.458, -0.4);
  trail3.userData.noCastShadow = true;
  group.add(trail1, trail2, trail3);

  // --- 3. West Entrance Stone Arched Bridge & Signpost (「返回：晴昼河镇」) ---
  const westExitZ = 0.6;
  const westBridgeGroup = new THREE.Group();
  const bridgeDeckPbr = clonePixelPbrMaps(meadowTex.stoneStep, 1.8, 0.7, trackedTextures);
  const bridgeDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: bridgeDeckPbr.map,
      bumpMap: bridgeDeckPbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: bridgeDeckPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const archSpanCount = 6;
  const archSegGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.28, 2.0));
  const parapetGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.34, 0.16));
  for (let i = 0; i < archSpanCount; i++) {
    const t = i / (archSpanCount - 1);
    const segX = -11.2 - t * 4.6;
    const archY = Math.sin(t * Math.PI) * 0.38;
    const seg = new THREE.Mesh(archSegGeo, bridgeDeckMat);
    seg.position.set(segX, archY - 0.14, westExitZ);
    seg.rotation.z = -Math.cos(t * Math.PI) * 0.14;
    westBridgeGroup.add(seg);

    const railN = new THREE.Mesh(parapetGeo, stoneTrimMat);
    railN.position.set(segX, archY + 0.16, westExitZ - 0.92);
    const railS = new THREE.Mesh(parapetGeo, stoneTrimMat);
    railS.position.set(segX, archY + 0.16, westExitZ + 0.92);
    westBridgeGroup.add(railN, railS);
  }
  const abutmentGeo = trackGeo(new THREE.BoxGeometry(0.9, 1.4, 2.3));
  const abutE = new THREE.Mesh(abutmentGeo, stoneMat);
  abutE.position.set(-11.1, -0.76, westExitZ);
  const abutW = new THREE.Mesh(abutmentGeo, stoneMat);
  abutW.position.set(-15.9, -0.76, westExitZ);
  westBridgeGroup.add(abutE, abutW);

  // Grounded west grass bank beyond stone bridge abutment (non-walkable visual margin, x = -25.0..-15.8)
  const westBank = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.2, 0.7, 16.0)),
    [stoneMat, stoneMat, grassT1Mat, darkBottomMat, stoneMat, stoneMat],
  );
  westBank.position.set(-20.4, -0.35, 0);
  westBank.userData.noCastShadow = true;
  westBridgeGroup.add(westBank);

  // Country path extending west flush across westBank toward Sunny Town
  const westTrail = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(9.2, 2.0)), pathT1Mat);
  westTrail.rotation.x = -Math.PI / 2;
  westTrail.position.set(-20.4, 0.008, westExitZ);
  westTrail.userData.noCastShadow = true;
  westBridgeGroup.add(westTrail);

  // North-south sparkling sunlit brook flowing under the west bridge (z = -8.0..+8.0)
  const brookBedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#2f7082', roughness: 0.9, metalness: 0.04 }),
  );
  const brookBed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.1, 16.0)), brookBedMat);
  brookBed.position.set(-13.4, -0.78, 0);
  brookBed.userData.noCastShadow = true;
  westBridgeGroup.add(brookBed);

  const brookMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brookTex,
      emissive: new THREE.Color('#3c9ab5'),
      emissiveMap: brookTex,
      emissiveIntensity: 0.16,
      roughness: 0.42,
      metalness: 0.05,
      opacity: 0.68,
      transparent: true,
      depthWrite: false,
    }),
  );
  const brookPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.8, 16.0)), brookMat);
  brookPlane.rotation.x = -Math.PI / 2;
  brookPlane.position.set(-13.4, -0.35, 0);
  brookPlane.renderOrder = 1;
  brookPlane.userData.noCastShadow = true;
  westBridgeGroup.add(brookPlane);

  // Timber signpost pointing West (<- 晴昼河镇)
  const signPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 1.05, 0.09)), darkWoodMat);
  signPost.position.set(-10.05, 0.525, westExitZ - 1.15);
  const signBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: meadowTex.signpostToTown,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const signBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.82, 0.36, 0.07)), signBoardMat);
  signBoard.position.set(-10.22, 0.94, westExitZ - 1.15);
  signBoard.rotation.y = -0.18;
  westBridgeGroup.add(signPost, signBoard);

  // Simple timber gateway posts at the west bridgehead (clear lane z = -0.35..1.55)
  const gatePostGeo = trackGeo(new THREE.BoxGeometry(0.18, 2.1, 0.18));
  const gatePostN = new THREE.Mesh(gatePostGeo, millWoodMat);
  gatePostN.position.set(-10.65, 1.05, westExitZ - 1.02);
  const gatePostS = new THREE.Mesh(gatePostGeo, millWoodMat);
  gatePostS.position.set(-10.65, 1.05, westExitZ + 1.02);
  const gateBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.2, 2.5)), millWoodMat);
  gateBeam.position.set(-10.65, 2.08, westExitZ);
  westBridgeGroup.add(gatePostN, gatePostS, gateBeam);

  // Generous invisible tap collider for easy mobile single-hand return
  const portalHitMat = trackMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  const westHitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 2.5, 2.6)), portalHitMat);
  westHitBox.position.set(-10.9, 1.25, westExitZ);
  westHitBox.userData.noCastShadow = true;
  westBridgeGroup.add(westHitBox);

  group.add(westBridgeGroup);
  const portalHitMeshes: THREE.Object3D[] = [
    westHitBox,
    signBoard,
    signPost,
    gatePostN,
    gatePostS,
    gateBeam,
  ];

  // --- 3b. East Exit Gateway & Signpost (「前往：风声林地」) ---
  const eastExitZ = 0.6;
  const eastGateGroup = new THREE.Group();
  const eastTrailSpur = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 0.03, 1.9)), pathT3Mat);
  eastTrailSpur.position.set(10.0, 1.458, eastExitZ);
  eastTrailSpur.userData.noCastShadow = true;
  eastGateGroup.add(eastTrailSpur);

  const eGatePostN = new THREE.Mesh(gatePostGeo, millWoodMat);
  eGatePostN.position.set(10.65, 1.45 + 1.05, eastExitZ - 1.02);
  const eGatePostS = new THREE.Mesh(gatePostGeo, millWoodMat);
  eGatePostS.position.set(10.65, 1.45 + 1.05, eastExitZ + 1.02);
  const eGateBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.2, 2.48)), millWoodMat);
  eGateBeam.position.set(10.65, 1.45 + 2.08, eastExitZ);
  eastGateGroup.add(eGatePostN, eGatePostS, eGateBeam);

  const eastSignPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 1.05, 0.09)), darkWoodMat);
  eastSignPost.position.set(10.1, 1.45 + 0.525, -0.52);
  const eastSignBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: meadowTex.signpostToForest,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const eastSignBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.38, 0.07)), eastSignBoardMat);
  eastSignBoard.position.set(10.22, 1.45 + 0.94, -0.52);
  eastSignBoard.rotation.y = 0.18;
  eastGateGroup.add(eastSignPost, eastSignBoard);

  const eastHitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 2.4, 2.6)), portalHitMat);
  eastHitBox.position.set(10.65, 2.55, eastExitZ);
  eastHitBox.userData.noCastShadow = true;
  eastGateGroup.add(eastHitBox);
  group.add(eastGateGroup);

  const eastPortalHitMeshes: THREE.Object3D[] = [
    eastHitBox,
    eastSignBoard,
    eastSignPost,
    eGatePostN,
    eGatePostS,
    eGateBeam,
  ];

  // --- 4. Hero Procedural Wood-and-Stone Windmill (dt-driven rotating sails!) ---
  const windmillGroup = new THREE.Group();
  windmillGroup.position.set(8.25, 1.45, -3.4);
  windmillGroup.rotation.y = 0.42; // Faces SE toward default camera

  const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.18, 1.32, 0.95, 8)), millStoneMat);
  plinth.position.y = 0.475;
  const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.82, 1.16, 3.25, 8)), millPlasterMat);
  tower.position.y = 2.55;
  const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.98, 0.98, 0.14, 8)), millWoodMat);
  collar.position.y = 4.18;
  const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.18, 1.45, 8)), millRoofMat);
  roof.position.y = 4.92;
  const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.92, 0.16)), millWoodMat);
  door.position.set(0, 0.46, 1.22);
  const doorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 1.04, 0.1)), stoneTrimMat);
  doorFrame.position.set(0, 0.52, 1.18);

  // Cute round window facing camera
  const winFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.52, 0.12)), millWoodMat);
  winFrame.position.set(0, 2.75, 1.04);
  const winGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#9ccbe0', roughness: 0.25, metalness: 0.12 }),
  );
  const winGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.36, 0.14)), winGlassMat);
  winGlass.position.set(0, 2.75, 1.05);

  // Rotating sail hub & 4 timber-framed linen blades
  const sailHub = new THREE.Group();
  sailHub.position.set(0, 3.82, 1.02);
  const hubAxle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.45, 8)), millWoodMat);
  hubAxle.rotation.x = Math.PI / 2;
  hubAxle.position.z = 0.08;
  sailHub.add(hubAxle);

  const sparGeo = trackGeo(new THREE.BoxGeometry(0.11, 2.95, 0.09));
  const sailPaneGeo = trackGeo(new THREE.BoxGeometry(0.62, 2.15, 0.03));
  for (let i = 0; i < 4; i++) {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = i * (Math.PI / 2);

    const spar = new THREE.Mesh(sparGeo, millWoodMat);
    spar.position.set(0, 1.48, 0.22);
    const pane = new THREE.Mesh(sailPaneGeo, sailMat);
    pane.position.set(0.36, 1.85, 0.24);
    pane.rotation.y = 0.18;
    armGroup.add(spar, pane);
    sailHub.add(armGroup);
  }

  windmillGroup.add(plinth, tower, collar, roof, door, doorFrame, winFrame, winGlass, sailHub);
  group.add(windmillGroup);
  addContactShadow(group, 8.25, 1.462, -3.4, 3.3, 3.3);

  // --- 5. Meadow Trees (InstancedMesh), Fences, Wildflowers, Bench & Cairns ---
  const dummy = new THREE.Object3D();
  const meadowTreePlacements: PixelTreePlacement[] = [
    // Tier 1, 2 & 3 meadow trees (12)
    { x: -9.6, y: 0.0, z: -5.8, scale: 1.05, kind: 'oak' },
    { x: -7.2, y: 0.0, z: -6.5, scale: 0.92, kind: 'cypress' },
    { x: -4.4, y: 0.0, z: -5.2, scale: 1.0, kind: 'blossom_shrub' },
    { x: -9.5, y: 0.0, z: 5.4, scale: 0.98, kind: 'oak' },
    { x: -6.8, y: 0.0, z: 6.2, scale: 1.08, kind: 'blossom_shrub' },
    { x: 0.6, y: 0.75, z: -6.3, scale: 1.12, kind: 'oak' },
    { x: 3.1, y: 0.75, z: -5.5, scale: 0.92, kind: 'cypress' },
    { x: 2.6, y: 0.75, z: 6.2, scale: 1.0, kind: 'oak' },
    { x: -0.1, y: 0.75, z: 6.0, scale: 0.88, kind: 'blossom_shrub' },
    { x: 10.0, y: 1.45, z: 5.9, scale: 1.05, kind: 'oak' },
    { x: 7.2, y: 1.45, z: 6.2, scale: 0.94, kind: 'blossom_shrub' },
    { x: 10.2, y: 1.45, z: -6.5, scale: 0.92, kind: 'cypress' },
    // Grounded West bank trees (6, keeping westTrail lane z=-0.6..1.8 clear)
    { x: -16.8, y: 0.0, z: -5.6, scale: 1.04, kind: 'oak' },
    { x: -19.4, y: 0.0, z: -3.2, scale: 0.96, kind: 'cypress' },
    { x: -17.4, y: 0.0, z: -2.0, scale: 0.92, kind: 'blossom_shrub' },
    { x: -17.2, y: 0.0, z: 3.6, scale: 1.02, kind: 'oak' },
    { x: -20.2, y: 0.0, z: 5.4, scale: 1.08, kind: 'cypress' },
    { x: -18.6, y: 0.0, z: -6.6, scale: 1.0, kind: 'oak' },
    // Grounded East meadow wing trees (6, flush on eastMeadowWing y=1.45)
    { x: 12.4, y: 1.45, z: -5.8, scale: 1.06, kind: 'oak' },
    { x: 14.8, y: 1.45, z: -3.6, scale: 0.96, kind: 'cypress' },
    { x: 16.8, y: 1.45, z: -6.4, scale: 1.1, kind: 'oak' },
    { x: 13.2, y: 1.45, z: 2.8, scale: 1.02, kind: 'blossom_shrub' },
    { x: 15.8, y: 1.45, z: 5.6, scale: 1.08, kind: 'cypress' },
    { x: 18.2, y: 1.45, z: 0.8, scale: 0.98, kind: 'oak' },
  ];

  // Split-rail wooden fences along terrace edges
  const fencePts: Array<[number, number, number]> = [];
  for (let z = -6.8; z <= -1.4; z += 1.1) fencePts.push([-2.55, 0.75, z]);
  for (let z = 2.65; z <= 6.8; z += 1.1) fencePts.push([-2.55, 0.75, z]);
  for (let z = -6.8; z <= -2.1; z += 1.1) fencePts.push([4.15, 1.45, z]);
  for (let z = 1.95; z <= 6.8; z += 1.1) fencePts.push([4.15, 1.45, z]);
  const fencePostGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.52, 0.11));
  const fenceRailGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.08, 1.05));
  const postInst = new THREE.InstancedMesh(fencePostGeo, darkWoodMat, fencePts.length);
  const railInst = new THREE.InstancedMesh(fenceRailGeo, warmWoodMat, fencePts.length);
  fencePts.forEach(([fx, fy, fz], i) => {
    dummy.position.set(fx, fy + 0.26, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(fx, fy + 0.36, fz);
    dummy.updateMatrix();
    railInst.setMatrixAt(i, dummy.matrix);
  });
  postInst.instanceMatrix.needsUpdate = true;
  railInst.instanceMatrix.needsUpdate = true;
  group.add(postInst, railInst);

  // Wildflower clusters (tiny sunlit cream, yellow & pale-pink accents via 1 InstancedMesh)
  const flowerGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.11, 0.13));
  const flowerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0.0 }),
  );
  const flowerSpots: Array<[number, number, number, string]> = [
    [-7.8, 0.0, -2.2, '#fff5c2'], [-7.2, 0.0, -2.5, '#ffd6de'], [-5.2, 0.0, -3.4, '#fff5c2'],
    [-6.2, 0.0, 2.8, '#e8f4ff'], [-4.8, 0.0, 3.3, '#fff5c2'], [-8.4, 0.0, 3.1, '#ffd6de'],
    [0.9, 0.75, -3.1, '#fff5c2'], [1.5, 0.75, -2.8, '#e8f4ff'], [2.9, 0.75, -3.2, '#ffd6de'],
    [0.3, 0.75, 3.4, '#fff5c2'], [3.3, 0.75, 3.6, '#e8f4ff'], [6.8, 1.45, 2.6, '#fff5c2'],
    [9.4, 1.45, 2.4, '#ffd6de'], [9.8, 1.45, -1.6, '#fff5c2'], [6.8, 1.45, -4.8, '#e8f4ff'],
    [7.2, 1.45, -5.2, '#fff5c2'], [9.6, 1.45, -5.0, '#ffd6de'],
  ];
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerSpots.length);
  const colorTmp = new THREE.Color();
  flowerSpots.forEach(([fx, fy, fz, col], i) => {
    dummy.position.set(fx, fy + 0.06, fz);
    dummy.rotation.set(0, i * 0.6, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
    colorTmp.set(col);
    flowerInst.setColorAt(i, colorTmp);
  });
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.userData.noCastShadow = true;
  group.add(flowerInst);

  // Shaded meadow bench on lower terrace
  const benchGroup = new THREE.Group();
  benchGroup.position.set(-5.6, 0.0, 4.5);
  const bSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.09, 0.4)), warmWoodMat);
  bSeat.position.y = 0.28;
  const bBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.28, 0.07)), darkWoodMat);
  bBack.position.set(0, 0.46, -0.17);
  const bLegGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.28, 0.34));
  const bLegL = new THREE.Mesh(bLegGeo, darkWoodMat);
  bLegL.position.set(-0.4, 0.14, 0);
  const bLegR = new THREE.Mesh(bLegGeo, darkWoodMat);
  bLegR.position.set(0.4, 0.14, 0);
  benchGroup.add(bSeat, bBack, bLegL, bLegR);
  group.add(benchGroup);
  addContactShadow(group, -5.6, 0.012, 4.5, 1.45, 0.72);

  // Two stacked stone cairn markers (subtle future exploration hook echoing Chen Bo's hint)
  const addCairn = (cx: number, cy: number, cz: number) => {
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    const s1 = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.28, 0)), stoneTrimMat);
    s1.scale.set(1.1, 0.65, 1.0);
    s1.position.y = 0.16;
    const s2 = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.18, 0)), stoneTrimMat);
    s2.scale.set(1.05, 0.7, 0.95);
    s2.position.y = 0.38;
    const s3 = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.1, 0)), stoneTrimMat);
    s3.position.y = 0.54;
    g.add(s1, s2, s3);
    group.add(g);
  };
  addCairn(0.8, 0.75, 4.2);
  addContactShadow(group, 0.8, 0.762, 4.2, 0.95, 0.95);
  addCairn(7.8, 1.45, 3.6);
  addContactShadow(group, 7.8, 1.462, 3.6, 0.95, 0.95);

  // --- 6. NPC 「守风车的陈伯」 + Upper-Terrace Meadow Chest ---
  const npcRoot = new THREE.Group();
  npcRoot.position.set(2.1, 0.75, 2.25);
  const npcMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: meadowTex.npcChenSprite,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  const npcMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.76, 1.02)), npcMat);
  npcMesh.position.y = 0.51;
  const bubbleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: meadowTex.interactBubbleTex,
      transparent: true,
      alphaTest: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const npcBubble = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 0.42)), bubbleMat);
  npcBubble.position.y = 1.26;
  npcBubble.userData.noCastShadow = true;
  npcRoot.add(npcMesh, npcBubble);
  group.add(npcRoot);

  // Meadow Treasure Chest tucked behind the windmill on Tier 3 (35 G + consumable, zero stat bloat)
  const chestGroup = new THREE.Group();
  chestGroup.position.set(8.25, 1.45, -5.9);
  const chestBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.28, 0.42)), warmWoodMat);
  chestBase.position.y = 0.14;
  const chestBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.63, 0.06, 0.45)), brassMat);
  chestBand.position.y = 0.24;
  const chestLidGroup = new THREE.Group();
  chestLidGroup.position.set(0, 0.28, -0.21);
  const chestLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.14, 0.44)), darkWoodMat);
  chestLid.position.set(0, 0.07, 0.21);
  const chestClasp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.1, 0.06)), brassMat);
  chestClasp.position.set(0, 0.01, 0.43);
  chestLidGroup.add(chestLid, chestClasp);
  const chestShimmer = new THREE.Mesh(shimmerGeo, shimmerMat);
  chestShimmer.position.y = 0.7;
  chestShimmer.userData.noCastShadow = true;
  chestGroup.add(chestBase, chestBand, chestLidGroup, chestShimmer);
  group.add(chestGroup);
  addContactShadow(group, 8.25, 1.462, -5.9, 1.05, 0.85);

  // Meadow Rusty Maintenance Box beside the big windmill stone base (Stage 16 quest contraption)
  const rustyBoxGroup = new THREE.Group();
  rustyBoxGroup.position.set(9.05, 1.45, -1.65);
  const rustyMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: meadowTex.rustyBoxMetal,
      roughness: 0.84,
      metalness: 0.35,
    }),
  );
  const rustyInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: meadowTex.rustyBoxInterior,
      roughness: 0.9,
      metalness: 0.15,
    }),
  );
  const rustyBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.64, 0.34, 0.44)), rustyMetalMat);
  rustyBody.position.y = 0.17;
  rustyBody.userData.noCastShadow = true;

  const rustyInterior = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.54, 0.34)), rustyInteriorMat);
  rustyInterior.rotation.x = -Math.PI / 2;
  rustyInterior.position.y = 0.342;
  rustyInterior.userData.noCastShadow = true;

  const rustyHexNut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 6)), brassMat);
  rustyHexNut.rotation.x = Math.PI / 2;
  rustyHexNut.position.set(0, 0.22, 0.235);
  rustyHexNut.userData.noCastShadow = true;

  // Hinged lid pivoting along rear top edge (0, 0.34, -0.22)
  const rustyLidPivot = new THREE.Group();
  rustyLidPivot.position.set(0, 0.34, -0.22);
  const rustyLidMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.66, 0.08, 0.46)), rustyMetalMat);
  rustyLidMesh.position.set(0, 0.04, 0.22);
  rustyLidMesh.userData.noCastShadow = true;
  const rustyLatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.09, 0.04)), brassMat);
  rustyLatch.position.set(0, 0.01, 0.455);
  rustyLatch.userData.noCastShadow = true;
  rustyLidPivot.add(rustyLidMesh, rustyLatch);

  const rustyBoxHintMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffce7a',
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    }),
  );
  const rustyBoxHint = new THREE.Mesh(shimmerGeo, rustyBoxHintMat);
  rustyBoxHint.position.y = 0.72;
  rustyBoxHint.scale.setScalar(0.85);
  rustyBoxHint.userData.noCastShadow = true;

  rustyBoxGroup.add(rustyBody, rustyInterior, rustyHexNut, rustyLidPivot, rustyBoxHint);
  group.add(rustyBoxGroup);
  addContactShadow(group, 9.05, 1.462, -1.65, 1.02, 0.8);

  let meadowChestOpenedState = false;
  let rustyLidAngle = 0;
  let rustyLidTarget = 0;
  let rustyBoxSyncedOnce = false;

  const interactables: WorldInteractable[] = [
    {
      id: 'npc-chen',
      kind: 'npc_chen',
      label: '交谈：守风车的陈伯',
      position: new THREE.Vector3(2.1, 0.75, 2.25),
      interactRadius: 1.9,
      hitMeshes: [npcMesh, npcBubble],
    },
    {
      id: CHEST_MEADOW_ID,
      kind: 'chest_meadow',
      label: '开启：草坡旧木箱',
      position: new THREE.Vector3(8.25, 1.45, -5.9),
      interactRadius: 1.85,
      hitMeshes: [chestBase, chestLid, chestShimmer],
      isAvailable: () => !meadowChestOpenedState,
    },
    {
      id: 'rusty-windmill-box',
      kind: 'rusty_windmill_box',
      label: '检查：生锈的检修箱',
      position: new THREE.Vector3(9.05, 1.45, -1.65),
      interactRadius: 1.9,
      hitMeshes: [rustyBody, rustyLidMesh, rustyHexNut, rustyBoxHint],
    },
  ];

  // Enforce shadows on foreground diorama meshes
  const noReceiveSet = new Set<THREE.Object3D>([
    brookPlane,
    westHitBox,
    eastHitBox,
    npcBubble,
    chestShimmer,
    rustyBoxHint,
    ...contactShadowMeshes,
  ]);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.receiveShadow = !noReceiveSet.has(obj);
      obj.castShadow = !obj.userData.noCastShadow;
    }
  });

  // --- 7. Non-Walkable Lateral Visual Margin & 3-Layer 2D Pixel Parallax Backdrop ---
  const marginGroup = new THREE.Group();
  marginGroup.name = 'MeadowLateralMargins';

  // East continuation wing flush with Tier 3 (x = +11.0..+24.0, top y = 1.45, non-walkable)
  const eastMeadowWing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.0, 2.15, 16.0)),
    [stoneMat, stoneMat, grassT3Mat, darkBottomMat, stoneMat, stoneMat],
  );
  eastMeadowWing.position.set(17.5, 0.375, 0);
  eastMeadowWing.castShadow = false;
  eastMeadowWing.receiveShadow = true;
  const eastWingTrail = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(13.0, 1.9)), pathT3Mat);
  eastWingTrail.rotation.x = -Math.PI / 2;
  eastWingTrail.position.set(17.5, 1.458, eastExitZ);
  eastWingTrail.castShadow = false;
  eastWingTrail.receiveShadow = true;
  marginGroup.add(eastMeadowWing, eastWingTrail);
  group.add(marginGroup);

  // Subtle sunlit pixel sparkle overlay floating +0.015 above the west brook plane
  const brookGlintTex = clonePixelTexture(meadowTex.waterGlint, 1.2, 3.8);
  trackedTextures.push(brookGlintTex);
  const brookGlintMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: brookGlintTex,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      fog: false,
    }),
  );
  const brookGlintPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.8, 16.0)), brookGlintMat);
  brookGlintPlane.rotation.x = -Math.PI / 2;
  brookGlintPlane.position.set(-13.4, -0.335, 0);
  brookGlintPlane.renderOrder = 3;
  brookGlintPlane.castShadow = false;
  brookGlintPlane.receiveShadow = false;
  group.add(brookGlintPlane);

  const backdrop = createMeadowBackdrop();
  group.add(backdrop.group);

  // Stage 14.3: 2D pixel standee trees mounted after shadow traversal (castShadow = false guaranteed)
  const pixelTrees = createPixelTrees(meadowTreePlacements);
  group.add(pixelTrees.group);

  const weatherState = {
    windStrength: 1.0,
    godRayScale: 1.0,
    cloudOpacity: 0.075,
    cloudSpeedScale: 1.0,
    skyTintHex: '#ffffff',
  };
  let breezePhase = 0;

  // --- 7b. Stage 14.2 Atmosphere & Living Meadow (mounted after shadow traversal -> 0 castShadow) ---
  const atmosphereEffects: AtmosphereEffectHandle[] = [];
  const mountEffect = (eff: AtmosphereEffectHandle) => {
    atmosphereEffects.push(eff);
    group.add(eff.group);
  };

  mountEffect(
    createGodRays([
      { x: -6.2, y: 3.6, z: -2.4, width: 2.3, height: 8.2, opacity: 0.068, phase: 0.3 },
      { x: -1.6, y: 4.1, z: 3.6, width: 2.1, height: 8.0, opacity: 0.066, phase: 1.8 },
      { x: 2.8, y: 4.4, z: -3.2, width: 2.3, height: 8.2, opacity: 0.074, phase: 3.1 },
      { x: 9.6, y: 5.2, z: 1.2, width: 2.5, height: 8.6, opacity: 0.078, phase: 4.6 },
    ]),
  );

  // Single merged BufferGeometry cloud shadow strictly hugging all 3 terrace elevations & brook
  mountEffect(
    createTerracedCloudShadow(
      [
        { minX: -24.5, maxX: -15.85, minZ: -7.95, maxZ: 7.95, y: 0.024 }, // west bank
        { minX: -15.75, maxX: -11.05, minZ: -7.95, maxZ: 7.95, y: -0.326 }, // west brook
        { minX: -10.95, maxX: -2.55, minZ: -7.95, maxZ: 7.95, y: 0.024 }, // Tier 1
        { minX: -0.45, maxX: 4.15, minZ: -7.95, maxZ: 7.95, y: 0.774 }, // Tier 2 main
        { minX: -2.45, maxX: -0.45, minZ: -7.95, maxZ: -0.85, y: 0.774 }, // Stair 1 north wing
        { minX: -2.45, maxX: -0.45, minZ: 2.25, maxZ: 7.95, y: 0.774 }, // Stair 1 south wing
        { minX: 6.05, maxX: 23.5, minZ: -7.95, maxZ: 7.95, y: 1.474 }, // Tier 3 + east wing
        { minX: 4.25, maxX: 6.05, minZ: -7.95, maxZ: -1.65, y: 1.474 }, // Stair 2 north wing
        { minX: 4.25, maxX: 6.05, minZ: 1.45, maxZ: 7.95, y: 1.474 }, // Stair 2 south wing
      ],
      { opacity: 0.075 },
    ),
  );

  // Dappled tree shadows grounded precisely to each terrace elevation (0.0 / 0.75 / 1.45)
  mountEffect(
    createDappledShadows([
      { x: -4.2, y: 0.014, z: -4.8, rx: 2.0, rz: 1.7, opacity: 0.16, phase: 0.0 },
      { x: -6.5, y: 0.014, z: 5.7, rx: 2.1, rz: 1.7, opacity: 0.16, phase: 1.4 },
      { x: 0.8, y: 0.764, z: -5.8, rx: 2.1, rz: 1.7, opacity: 0.16, phase: 2.5 },
      { x: 2.5, y: 0.764, z: 5.7, rx: 1.9, rz: 1.6, opacity: 0.16, phase: 3.7 },
      { x: 9.7, y: 1.464, z: 5.4, rx: 2.0, rz: 1.7, opacity: 0.16, phase: 4.9 },
    ]),
  );

  // West brook depth: 2 swimming fish, bank/pier white foam, 4 leaves drifting North -> South (+Z)
  mountEffect(
    createWaterDepthLayer({
      fish: [
        { minX: -14.8, maxX: -12.0, minZ: -6.5, maxZ: -1.5, y: -0.6, speed: 0.34, axis: 'z', phase: 0.4, size: 1.0 },
        { minX: -14.8, maxX: -12.0, minZ: 2.4, maxZ: 6.8, y: -0.6, speed: 0.29, axis: 'z', phase: 2.6, size: 0.95 },
      ],
      foamStrips: [
        { x: -11.18, y: -0.342, z: -3.6, w: 5.4, d: 0.24, rotY: Math.PI / 2, phase: 0.2 },
        { x: -11.18, y: -0.342, z: 4.6, w: 5.4, d: 0.24, rotY: Math.PI / 2, phase: 1.3 },
        { x: -15.62, y: -0.342, z: 0.0, w: 13.5, d: 0.24, rotY: Math.PI / 2, phase: 2.4 },
        { x: -11.65, y: -0.342, z: 0.6, w: 2.4, d: 0.26, rotY: Math.PI / 2, phase: 3.5 },
        { x: -15.35, y: -0.342, z: 0.6, w: 2.4, d: 0.26, rotY: Math.PI / 2, phase: 4.2 },
      ],
      leaves: {
        count: 4,
        minX: -15.1,
        maxX: -11.7,
        minZ: -7.5,
        maxZ: 7.5,
        y: -0.339,
        velX: 0.0,
        velZ: 0.44,
        seed: 6213,
      },
    }),
  );

  // Wind-borne dandelion fluff (14) & pale-green grass bits (6) matching UNIFIED_WIND & windmill feel
  mountEffect(
    createDandelionPool({
      count: 20,
      minX: -11.5,
      maxX: 12.5,
      minZ: -7.8,
      maxZ: 7.8,
      minY: 0.35,
      maxY: 4.8,
      getGroundY: getMeadowElevation,
    }),
  );

  const swayDummy = new THREE.Object3D();

  // --- 8. Walkability Obstacle AABBs (keeping stairs, west gate, windmill loop & chest wide open) ---
  const obstacles: ObstacleRect[] = [
    // Retaining walls outside Stair 1 (z = -0.95..2.35 open)
    { minX: -2.6, maxX: -0.4, minZ: -8.0, maxZ: -0.95 },
    { minX: -2.6, maxX: -0.4, minZ: 2.35, maxZ: 8.0 },
    // Retaining walls outside Stair 2 (z = -1.75..1.55 open)
    { minX: 4.1, maxX: 6.1, minZ: -8.0, maxZ: -1.75 },
    { minX: 4.1, maxX: 6.1, minZ: 1.55, maxZ: 8.0 },
    // West entrance gate posts & signpost (wide lane z = -0.35..1.55)
    { minX: -10.85, maxX: -9.85, minZ: -0.7, maxZ: -0.35 },
    { minX: -10.85, maxX: -10.45, minZ: 1.5, maxZ: 1.78 },
    // Windmill tower (wide loop west x=6.1..7.2, east x=9.3..10.45, behind z=-4.45..-5.52)
    { minX: 7.2, maxX: 9.3, minZ: -4.45, maxZ: -2.35 },
    // Meadow chest behind windmill
    { minX: 7.8, maxX: 8.7, minZ: -6.28, maxZ: -5.52 },
    // NPC Chen Bo standee footprint
    { minX: 1.78, maxX: 2.42, minZ: 1.95, maxZ: 2.55 },
    // Shaded bench
    { minX: -6.18, maxX: -5.02, minZ: 4.24, maxZ: 4.76 },
    // Decorative stone cairns
    { minX: 0.48, maxX: 1.12, minZ: 3.88, maxZ: 4.52 },
    { minX: 7.48, maxX: 8.12, minZ: 3.28, maxZ: 3.92 },
    { minX: 8.68, maxX: 9.42, minZ: -1.92, maxZ: -1.38 }, // rusty maintenance box
    // East exit timber gate posts & signpost (wide lane z = -0.25..1.45)
    { minX: 10.45, maxX: 10.85, minZ: -0.62, maxZ: -0.25 },
    { minX: 10.45, maxX: 10.85, minZ: 1.45, maxZ: 1.82 },
    { minX: 9.95, maxX: 10.35, minZ: -0.68, maxZ: -0.34 },
  ];

  // Fallback GridSpec (unused since Windmill Meadow is peaceful with hasTacticalMode = false)
  const gridSpec: GridSpec = {
    originX: -4.0,
    originZ: -3.0,
    cols: 8,
    rows: 6,
    cellSize: 1.0,
    elevation: 0.0,
  };

  const westPortal = {
    targetBiomeId: 'town' as const,
    portalId: 'meadow_west_to_town',
    exitDirection: { x: -1, z: 0 },
    label: '返回：晴昼河镇',
    position: new THREE.Vector3(-10.25, 0.0, westExitZ),
    interactRadius: 1.85,
    hitMeshes: portalHitMeshes,
  };

  const eastPortal = {
    targetBiomeId: 'wild_forest' as const,
    portalId: 'meadow_east_to_wild_forest',
    exitDirection: { x: 1, z: 0 },
    label: '前往：风声林地',
    position: new THREE.Vector3(10.35, 1.45, eastExitZ),
    interactRadius: 1.55,
    hitMeshes: eastPortalHitMeshes,
  };

  return {
    group,
    platformMesh: tier1,
    walkableMeshes,
    gridSpec,
    obstacles,
    lampLightPositions: [], // Daytime sunlit meadow uses 0 point lights
    emissiveBulbs: [],
    portal: westPortal,
    portals: [westPortal, eastPortal],
    anomalyPosition: new THREE.Vector3(0, 0, 0),
    anomalies: [],
    interactables,
    syncWorldState({ meadowChestOpened, rustyBoxOpened }) {
      const opened = Boolean(meadowChestOpened);
      meadowChestOpenedState = opened;
      chestLidGroup.rotation.x = opened ? -1.15 : 0;
      chestShimmer.visible = !opened;

      const boxOpen = Boolean(rustyBoxOpened);
      rustyLidTarget = boxOpen ? -THREE.MathUtils.degToRad(105) : 0;
      if (!rustyBoxSyncedOnce) {
        rustyBoxSyncedOnce = true;
        rustyLidAngle = rustyLidTarget;
        rustyLidPivot.rotation.x = rustyLidAngle;
      }
      rustyBoxHint.visible = !boxOpen;
    },
    getElevation: getMeadowElevation,
    platformBounds: {
      minX: -10.8,
      maxX: 10.8,
      minZ: -7.8,
      maxZ: 7.8,
      platformEdgeZ: 7.8,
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

      brookTex.offset.y = (elapsed * 0.045) % 1;
      brookGlintTex.offset.y = (elapsed * 0.064) % 1;
      brookGlintMat.opacity = 0.48 + Math.sin(elapsed * 2.2 + 0.6) * 0.14;
      sailHub.rotation.z -= stepDt * 0.62 * (0.75 + 0.25 * wind);
      backdrop.update(elapsed, camera, wind, stepDt);
      pixelTrees.update(elapsed, wind, stepDt);
      for (const eff of atmosphereEffects) {
        eff.update(elapsed, stepDt, camera, weatherState);
      }

      // Gentle breeze ripple across wildflowers
      for (let i = 0; i < flowerSpots.length; i++) {
        const [fx, fy, fz] = flowerSpots[i];
        const fSway = Math.sin(breezePhase * 2.3 + i * 0.9 + fx * 0.4) * 0.08 * swayMul;
        swayDummy.position.set(fx + UNIFIED_WIND.dirX * fSway * 0.18, fy + 0.06, fz + UNIFIED_WIND.dirZ * fSway * 0.18);
        swayDummy.rotation.set(UNIFIED_WIND.dirZ * fSway, i * 0.6, -UNIFIED_WIND.dirX * fSway);
        swayDummy.scale.set(1, 1, 1);
        swayDummy.updateMatrix();
        flowerInst.setMatrixAt(i, swayDummy.matrix);
      }
      flowerInst.instanceMatrix.needsUpdate = true;

      // Slight signpost breeze rock
      signBoard.rotation.z = Math.sin(breezePhase * 2.1 + 0.4) * 0.028 * swayMul;
      eastSignBoard.rotation.z = Math.sin(breezePhase * 2.1 + 1.2) * 0.026 * swayMul;

      if (camera) {
        npcRoot.rotation.y = Math.atan2(
          camera.position.x - npcRoot.position.x,
          camera.position.z - npcRoot.position.z,
        );
      }
      // Chen Bo bottom-anchored breathing (scale.y in 1.00..1.028, boots pinned at y = 0)
      const breathS = 1.014 + Math.sin(elapsed * 2.25 + 0.9) * 0.014;
      npcMesh.scale.y = breathS;
      npcMesh.position.y = 0.51 * breathS;

      npcBubble.position.y = 1.26 + Math.sin(elapsed * 2.5 + 0.7) * 0.045;
      if (chestShimmer.visible) {
        chestShimmer.position.y = 0.7 + Math.sin(elapsed * 2.8) * 0.05;
        chestShimmer.rotation.y = elapsed * 1.2;
      }
      const lidDiff = rustyLidTarget - rustyLidAngle;
      if (Math.abs(lidDiff) > 0.002) {
        rustyLidAngle += lidDiff * Math.min(1, stepDt * 8.0);
      } else {
        rustyLidAngle = rustyLidTarget;
      }
      rustyLidPivot.rotation.x = rustyLidAngle;
      if (rustyBoxHint.visible) {
        rustyBoxHint.position.y = 0.72 + Math.sin(elapsed * 2.6 + 1.1) * 0.045;
        rustyBoxHint.rotation.y = elapsed * 1.1;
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
      meadowTex.dispose();
    },
  };
}

export const meadowBiome: BiomeDefinition = {
  id: 'meadow',
  name: '风车草坡',
  worldWidth: 22,
  worldDepth: 16,
  hasTacticalMode: false,
  atmosphere: {
    backgroundColor: MEADOW_SKY_TOP_HEX,
    fogColor: MEADOW_SKY_TOP_HEX,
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
    pointLightIntensity: 0.0,
    pointLightDistance: 1,
    particleMode: 'none',
    shadowExtent: 14.5,
    particleBounds: {
      minX: -10.5,
      maxX: 10.5,
      minZ: -7.5,
      maxZ: 7.5,
      minY: 0.3,
      maxY: 4.5,
    },
    bloomStrength: 0.12,
    bloomThreshold: 1.08,
    vignetteStrength: 0.1,
    tiltShiftMaxBlur: 0,
  },
  exploreSpawn: { x: -8.65, z: 0.6 },
  tacticalStage: TOWN_PLAZA_STAGE,
  tacticalZones: [],
  buildDiorama: buildMeadowDiorama,
};
