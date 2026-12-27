import * as THREE from 'three';
import { CHEST_MEADOW_ID } from '../../logic/RpgInventory';
import { TOWN_PLAZA_STAGE } from '../../logic/TacticalEngine';
import { applyOccluderCutout } from '../../render/OccluderCutout';
import { clonePixelTexture, type PixelTextures } from '../../render/PixelTextureGen';
import type { GridSpec, ObstacleRect } from '../../render/StationDiorama';
import type {
  BiomeDefinition,
  BiomeDioramaResult,
  WorldInteractable,
} from '../BiomeTypes';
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

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeometries.add(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMaterials.push(m);
    return m;
  };

  // --- Shared Cloned Textures & Materials ---
  const grassT1Tex = clonePixelTexture(meadowTex.meadowGrass, 4.2, 8.0);
  const grassT2Tex = clonePixelTexture(meadowTex.meadowGrass, 2.4, 8.0);
  const grassT3Tex = clonePixelTexture(meadowTex.meadowGrass, 2.6, 8.0);
  const pathT1Tex = clonePixelTexture(meadowTex.meadowPath, 3.8, 1.0);
  const pathT2Tex = clonePixelTexture(meadowTex.meadowPath, 2.6, 1.0);
  const pathT3Tex = clonePixelTexture(meadowTex.meadowPath, 1.8, 1.2);
  const stoneFaceTex = clonePixelTexture(meadowTex.stoneWall, 4.0, 1.0);
  const stoneStepTex = clonePixelTexture(meadowTex.stoneWall, 1.2, 1.6);
  const earthSideX = clonePixelTexture(sharedTextures.earthCrossSection, 11.0, 1.2);
  const earthSideZ = clonePixelTexture(sharedTextures.earthCrossSection, 8.0, 1.2);
  const plasterTex = clonePixelTexture(meadowTex.windmillPlaster, 3.0, 2.5);
  const roofTex = clonePixelTexture(meadowTex.windmillRoof, 3.0, 2.0);
  const brookTex = clonePixelTexture(meadowTex.streamWater, 1.8, 16.0);
  trackedTextures.push(
    grassT1Tex,
    grassT2Tex,
    grassT3Tex,
    pathT1Tex,
    pathT2Tex,
    pathT3Tex,
    stoneFaceTex,
    stoneStepTex,
    earthSideX,
    earthSideZ,
    plasterTex,
    roofTex,
    brookTex,
  );

  const grassT1Mat = trackMat(new THREE.MeshStandardMaterial({ map: grassT1Tex, roughness: 0.92, metalness: 0.02 }));
  const grassT2Mat = trackMat(new THREE.MeshStandardMaterial({ map: grassT2Tex, roughness: 0.92, metalness: 0.02 }));
  const grassT3Mat = trackMat(new THREE.MeshStandardMaterial({ map: grassT3Tex, roughness: 0.92, metalness: 0.02 }));
  const pathT1Mat = trackMat(new THREE.MeshStandardMaterial({ map: pathT1Tex, roughness: 0.9, metalness: 0.02 }));
  const pathT2Mat = trackMat(new THREE.MeshStandardMaterial({ map: pathT2Tex, roughness: 0.9, metalness: 0.02 }));
  const pathT3Mat = trackMat(new THREE.MeshStandardMaterial({ map: pathT3Tex, roughness: 0.9, metalness: 0.02 }));
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ map: stoneFaceTex, roughness: 0.8, metalness: 0.04 }));
  const stoneStepMat = trackMat(new THREE.MeshStandardMaterial({ map: stoneStepTex, roughness: 0.78, metalness: 0.04 }));
  const stoneTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#aba79c', roughness: 0.78, metalness: 0.04 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5e4028', roughness: 0.84, metalness: 0.03 }));
  const warmWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9c6e44', roughness: 0.82, metalness: 0.03 }));
  const earthXMat = trackMat(new THREE.MeshStandardMaterial({ map: earthSideX, roughness: 0.95, metalness: 0.0 }));
  const earthZMat = trackMat(new THREE.MeshStandardMaterial({ map: earthSideZ, roughness: 0.95, metalness: 0.0 }));
  const darkBottomMat = trackMat(new THREE.MeshStandardMaterial({ color: '#453b35', roughness: 0.96, metalness: 0.0 }));

  // Cutout-enabled materials strictly for tall windmill & trees
  const millPlasterMat = applyOccluderCutout(
    trackMat(new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.84, metalness: 0.02 })),
  );
  const millStoneMat = applyOccluderCutout(
    trackMat(new THREE.MeshStandardMaterial({ map: stoneFaceTex, roughness: 0.82, metalness: 0.04 })),
  );
  const millRoofMat = applyOccluderCutout(
    trackMat(new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.78, metalness: 0.04 })),
  );
  const millWoodMat = applyOccluderCutout(
    trackMat(new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.84, metalness: 0.03 })),
  );
  const sailMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: meadowTex.sailCanvas,
      roughness: 0.82,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const treeTrunkMat = applyOccluderCutout(
    trackMat(new THREE.MeshStandardMaterial({ color: '#6b4930', roughness: 0.9, metalness: 0.02 })),
  );
  const foliageDarkMat = applyOccluderCutout(
    trackMat(new THREE.MeshStandardMaterial({ color: '#417344', roughness: 0.86, metalness: 0.02 })),
  );
  const foliageWarmMat = applyOccluderCutout(
    trackMat(new THREE.MeshStandardMaterial({ color: '#74a854', roughness: 0.84, metalness: 0.02 })),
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
  const bridgeDeckTex = clonePixelTexture(meadowTex.stoneWall, 3.6, 1.4);
  trackedTextures.push(bridgeDeckTex);
  const bridgeDeckMat = trackMat(
    new THREE.MeshStandardMaterial({ map: bridgeDeckTex, roughness: 0.74, metalness: 0.04 }),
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

  // Country path extending west from bridge toward Sunny Town
  const westTrail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.0, 0.16, 2.0)), pathT1Mat);
  westTrail.position.set(-21.2, -0.06, westExitZ + 0.4);
  westTrail.rotation.y = -0.14;
  westTrail.userData.noCastShadow = true;
  westBridgeGroup.add(westTrail);

  // North-south sparkling sunlit brook flowing under the west bridge
  const brookMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brookTex,
      emissive: new THREE.Color('#3c9ab5'),
      emissiveMap: brookTex,
      emissiveIntensity: 0.16,
      roughness: 0.42,
      metalness: 0.05,
      opacity: 0.88,
      transparent: true,
    }),
  );
  const brookPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.8, 92)), brookMat);
  brookPlane.rotation.x = -Math.PI / 2;
  brookPlane.position.set(-13.5, -0.45, 0);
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

  // --- 5. Meadow Trees (InstancedMesh), Fences, Wildflowers, Bench & Cairns ---
  const dummy = new THREE.Object3D();
  const meadowTreeCoords: Array<[number, number, number, number]> = [
    [-9.6, 0.0, -5.8, 1.05], [-7.2, 0.0, -6.5, 0.92], [-4.4, 0.0, -5.2, 1.0],
    [-9.5, 0.0, 5.4, 0.98], [-6.8, 0.0, 6.2, 1.08], [-12.2, -0.1, -2.5, 0.9],
    [-12.2, -0.1, 3.6, 0.95], [0.6, 0.75, -6.3, 1.12], [3.1, 0.75, -5.5, 0.92],
    [2.6, 0.75, 6.2, 1.0], [-0.1, 0.75, 6.0, 0.88], [10.0, 1.45, 5.9, 1.05],
    [7.2, 1.45, 6.2, 0.94], [10.2, 1.45, -6.5, 0.92],
  ];
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 0.74, 6));
  const coneLowGeo = trackGeo(new THREE.ConeGeometry(0.62, 1.05, 6));
  const coneTopGeo = trackGeo(new THREE.ConeGeometry(0.44, 0.82, 6));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, treeTrunkMat, meadowTreeCoords.length);
  const coneLowInst = new THREE.InstancedMesh(coneLowGeo, foliageDarkMat, meadowTreeCoords.length);
  const coneTopInst = new THREE.InstancedMesh(coneTopGeo, foliageWarmMat, meadowTreeCoords.length);
  meadowTreeCoords.forEach(([tx, ty, tz, s], i) => {
    dummy.position.set(tx, ty + 0.37 * s, tz);
    dummy.rotation.set(0, i * 0.8, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, ty + 0.98 * s, tz);
    dummy.updateMatrix();
    coneLowInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, ty + 1.46 * s, tz);
    dummy.rotation.set(0, i * 0.8 + 0.5, 0);
    dummy.updateMatrix();
    coneTopInst.setMatrixAt(i, dummy.matrix);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  coneLowInst.instanceMatrix.needsUpdate = true;
  coneTopInst.instanceMatrix.needsUpdate = true;
  group.add(trunkInst, coneLowInst, coneTopInst);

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
  addCairn(7.8, 1.45, 3.6);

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

  let meadowChestOpenedState = false;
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
  ];

  // Enforce shadows on foreground diorama meshes
  const noReceiveSet = new Set<THREE.Object3D>([
    brookPlane,
    westHitBox,
    npcBubble,
    chestShimmer,
  ]);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.receiveShadow = !noReceiveSet.has(obj);
      obj.castShadow = !obj.userData.noCastShadow;
    }
  });

  // --- 7. Non-Walkable Distant Horizon Ring + Westward Town Rooftop Silhouette ---
  const horizonGroup = new THREE.Group();
  const valleyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#a8cca0', roughness: 0.98, metalness: 0.0 }),
  );
  const valleySkirt = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(165, 165)), valleyMat);
  valleySkirt.rotation.x = -Math.PI / 2;
  valleySkirt.position.set(0, -2.0, 0);
  horizonGroup.add(valleySkirt);

  const hillMidGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));
  const hillConeGeo = trackGeo(new THREE.ConeGeometry(1, 1.4, 6));
  const hillMatNear = trackMat(
    new THREE.MeshStandardMaterial({ color: '#84b572', roughness: 0.96, metalness: 0.0, flatShading: true }),
  );
  const hillMatMid = trackMat(
    new THREE.MeshStandardMaterial({ color: '#78a872', roughness: 0.96, metalness: 0.0, flatShading: true }),
  );
  const hillMatFar = trackMat(
    new THREE.MeshStandardMaterial({ color: '#a0c4bc', roughness: 0.98, metalness: 0.0, flatShading: true }),
  );

  const hillDefs: Array<[number, number, number, number, number, number, THREE.Material, boolean]> = [
    [24, -0.4, -10, 12, 6.2, 10, hillMatNear, false],
    [25, -0.8, 10, 11, 5.2, 9.5, hillMatNear, false],
    [10, -1.0, -22, 13, 6.5, 9.5, hillMatMid, false],
    [-8, -1.2, -23, 12, 5.4, 9.0, hillMatNear, false],
    [-26, -1.4, -12, 11, 4.4, 9.0, hillMatMid, false],
    [-28, -1.5, 14, 12, 4.0, 9.5, hillMatNear, false],
    [-6, -1.5, 23, 14, 3.6, 8.5, hillMatMid, false],
    [14, -1.2, 22, 13, 4.6, 8.5, hillMatNear, false],
    [45, -0.5, -24, 18, 12.0, 15, hillMatFar, true],
    [48, -0.8, 16, 17, 9.5, 14, hillMatFar, true],
    [14, -0.5, -45, 22, 13.0, 16, hillMatFar, true],
    [-24, -0.8, -42, 20, 11.5, 15, hillMatFar, true],
    [-48, -1.0, -6, 18, 9.0, 14, hillMatFar, true],
    [-40, -1.2, 36, 19, 8.5, 14, hillMatFar, true],
    [26, -1.0, 42, 18, 9.2, 14, hillMatFar, true],
  ];
  for (const [hx, hy, hz, sx, sy, sz, mat, isCone] of hillDefs) {
    const hMesh = new THREE.Mesh(isCone ? hillConeGeo : hillMidGeo, mat);
    hMesh.position.set(hx, hy + (isCone ? sy * 0.65 : 0), hz);
    hMesh.scale.set(sx, sy, sz);
    hMesh.rotation.y = hx * 0.19 + hz * 0.13;
    horizonGroup.add(hMesh);
  }

  // Distant hillside tree silhouettes
  const farTreeGeo = trackGeo(new THREE.ConeGeometry(0.95, 2.2, 5));
  const farTreeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#5f8f59', roughness: 0.96, metalness: 0.0, flatShading: true }),
  );
  const farTreeCoords: Array<[number, number, number, number]> = [
    [19, 2.4, -8, 1.15], [20, 2.1, 4, 1.0], [16, 1.8, 13, 1.05],
    [2, 1.6, -14, 1.1], [-12, 0.8, -15, 1.0], [-21, 0.6, -6, 1.05],
    [-20, 0.4, 9, 0.95], [-6, 0.3, 15, 0.95], [8, 0.8, 15, 1.0],
  ];
  const farTreeInst = new THREE.InstancedMesh(farTreeGeo, farTreeMat, farTreeCoords.length);
  farTreeCoords.forEach(([fx, fy, fz, s], i) => {
    dummy.position.set(fx, fy + 1.0 * s, fz);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    farTreeInst.setMatrixAt(i, dummy.matrix);
  });
  farTreeInst.instanceMatrix.needsUpdate = true;
  horizonGroup.add(farTreeInst);

  // Westward Sunny Town rooftop silhouette (echoing 「晴昼河镇」!)
  const townSil = new THREE.Group();
  townSil.position.set(-29.5, -0.35, 1.8);
  const silWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#d6be9c', roughness: 0.94, metalness: 0.0, flatShading: true }),
  );
  const silRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ba634a', roughness: 0.92, metalness: 0.0, flatShading: true }),
  );
  const silHouses: Array<[number, number, number, number, number]> = [
    [0, 0, -2.5, 2.6, 2.1],
    [-1.8, 0.4, 0.6, 3.0, 2.4],
    [0.8, -0.1, 2.8, 2.4, 1.9],
    [-3.6, 0.6, -1.8, 2.5, 2.2],
  ];
  const silBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const silRoofGeo = trackGeo(new THREE.ConeGeometry(0.85, 0.85, 4));
  for (const [sx, sy, sz, w, h] of silHouses) {
    const body = new THREE.Mesh(silBoxGeo, silWallMat);
    body.scale.set(w, h, w * 0.9);
    body.position.set(sx, sy + h * 0.5, sz);
    const r = new THREE.Mesh(silRoofGeo, silRoofMat);
    r.scale.set(w, h * 0.72, w);
    r.position.set(sx, sy + h + h * 0.25, sz);
    r.rotation.y = Math.PI * 0.25;
    townSil.add(body, r);
  }
  horizonGroup.add(townSil);

  horizonGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
  group.add(horizonGroup);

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

  return {
    group,
    platformMesh: tier1,
    walkableMeshes,
    gridSpec,
    obstacles,
    lampLightPositions: [], // Daytime sunlit meadow uses 0 point lights
    emissiveBulbs: [],
    portal: {
      targetBiomeId: 'town',
      portalId: 'meadow_west_to_town',
      exitDirection: { x: -1, z: 0 },
      label: '返回：晴昼河镇',
      position: new THREE.Vector3(-10.25, 0.0, westExitZ),
      interactRadius: 1.85,
      hitMeshes: portalHitMeshes,
    },
    anomalyPosition: new THREE.Vector3(0, 0, 0),
    anomalies: [],
    interactables,
    syncWorldState({ meadowChestOpened }) {
      const opened = Boolean(meadowChestOpened);
      meadowChestOpenedState = opened;
      chestLidGroup.rotation.x = opened ? -1.15 : 0;
      chestShimmer.visible = !opened;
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
    update(elapsed: number, camera?: THREE.Camera, dt?: number) {
      brookTex.offset.y = (elapsed * 0.045) % 1;
      sailHub.rotation.z -= (dt ?? 0.016) * 0.62;

      if (camera) {
        npcRoot.rotation.y = Math.atan2(
          camera.position.x - npcRoot.position.x,
          camera.position.z - npcRoot.position.z,
        );
      }
      npcBubble.position.y = 1.26 + Math.sin(elapsed * 2.5 + 0.7) * 0.045;
      if (chestShimmer.visible) {
        chestShimmer.position.y = 0.7 + Math.sin(elapsed * 2.8) * 0.05;
        chestShimmer.rotation.y = elapsed * 1.2;
      }
    },
    dispose() {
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
    backgroundColor: '#d3e9f8',
    fogColor: '#e0eff9',
    fogDensity: 0.01,
    fogMode: 'linear',
    fogNear: 26,
    fogFar: 82,
    hemiSkyColor: '#e5f3ff',
    hemiGroundColor: '#849668',
    hemiIntensity: 1.32,
    dirColor: '#fff5de',
    dirIntensity: 1.88,
    dirPosition: [-10, 17, -6],
    fillColor: '#cde4f7',
    fillIntensity: 0.58,
    fillPosition: [8, 7, 15],
    pointLightColor: '#ffe0a8',
    pointLightIntensity: 0.0,
    pointLightDistance: 1,
    particleMode: 'sunny_breeze',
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
    bloomThreshold: 1.1,
    vignetteStrength: 0.1,
  },
  exploreSpawn: { x: -8.65, z: 0.6 },
  tacticalStage: TOWN_PLAZA_STAGE,
  tacticalZones: [],
  buildDiorama: buildMeadowDiorama,
};
