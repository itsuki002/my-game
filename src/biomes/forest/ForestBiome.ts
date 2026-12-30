import * as THREE from 'three';
import {
  FOREST_SLUICE_PORTAL_POS,
  FOREST_SLUICE_PORTAL_RADIUS,
} from '../../logic/SluiceDungeonState';
import { TOWN_PLAZA_STAGE } from '../../logic/TacticalEngine';
import {
  CHEST_FOREST_HIDDEN_ID,
  FOREST_HIDDEN_CHEST_POS,
  FOREST_HIGH_TERRACE_ELEVATION,
  FOREST_LOG_BRIDGE_SPAN,
  FOREST_ROAMING_ENEMIES,
  FOREST_SLUICE_GATE_POS,
  FOREST_WALK_BOUNDS,
  FOREST_WEST_PORTAL_POS,
  FOREST_WEST_PORTAL_RADIUS,
  FOREST_WORLD_DEPTH,
  FOREST_WORLD_WIDTH,
  getForestElevation,
} from '../../logic/WildForestState';
import {
  UNIFIED_WIND,
  createButterflyPool,
  createDappledShadows,
  createGodRays,
  createTerracedCloudShadow,
  createWaterDepthLayer,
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
import { FOREST_SKY_TOP_HEX, createForestBackdrop } from './ForestBackdrop';
import { generateForestTextures } from './ForestTextures';

export { getForestElevation };

/**
 * 86 layered ancient woodland trees (42 cypress, 32 oak, 12 blossom_shrub).
 * Every tree in PixelTrees carries applyOccluderCutout + single batched InstancedMesh contact shadows.
 * Interior placements preserve >= 3.0m trail clear widths and wide open combat formation clearings.
 */
export const FOREST_TREE_PLACEMENTS: ReadonlyArray<PixelTreePlacement> = [
  // A. North-West Deep Ancient Forest Wall (16 trees, x: -21.4..-5.2, z: -16.0..-5.6)
  { x: -21.0, y: 0.0, z: -15.6, scale: 1.28, kind: 'cypress' },
  { x: -18.2, y: 0.0, z: -15.8, scale: 1.24, kind: 'oak' },
  { x: -15.2, y: 0.0, z: -15.4, scale: 1.3, kind: 'cypress' },
  { x: -12.2, y: 0.0, z: -15.7, scale: 1.22, kind: 'oak' },
  { x: -9.2, y: 0.0, z: -15.5, scale: 1.28, kind: 'cypress' },
  { x: -6.2, y: 0.0, z: -15.6, scale: 1.2, kind: 'oak' },
  { x: -20.2, y: 0.0, z: -11.8, scale: 1.24, kind: 'oak' },
  { x: -17.0, y: 0.0, z: -12.2, scale: 1.28, kind: 'cypress' },
  { x: -13.8, y: 0.0, z: -11.6, scale: 1.22, kind: 'oak' },
  { x: -10.6, y: 0.0, z: -12.0, scale: 1.26, kind: 'cypress' },
  { x: -7.2, y: 0.0, z: -11.4, scale: 1.18, kind: 'oak' },
  { x: -19.2, y: 0.0, z: -7.8, scale: 1.24, kind: 'cypress' },
  { x: -15.8, y: 0.0, z: -8.2, scale: 1.2, kind: 'oak' },
  { x: -12.4, y: 0.0, z: -7.6, scale: 1.22, kind: 'cypress' },
  { x: -8.8, y: 0.0, z: -7.9, scale: 1.16, kind: 'oak' },
  { x: -5.8, y: 0.0, z: -7.2, scale: 1.08, kind: 'blossom_shrub' },

  // B. North Slope High Terrace Perimeter & Sluice Grove (16 trees, y = 1.1)
  { x: -3.6, y: 1.1, z: -15.4, scale: 1.26, kind: 'cypress' },
  { x: -0.8, y: 1.1, z: -15.6, scale: 1.22, kind: 'oak' },
  { x: 2.2, y: 1.1, z: -15.5, scale: 1.28, kind: 'cypress' },
  { x: 5.2, y: 1.1, z: -15.7, scale: 1.22, kind: 'oak' },
  { x: 8.2, y: 1.1, z: -15.4, scale: 1.26, kind: 'cypress' },
  { x: 10.8, y: 1.1, z: -15.2, scale: 1.24, kind: 'cypress' },
  { x: 16.4, y: 1.1, z: -15.2, scale: 1.26, kind: 'cypress' },
  { x: 18.8, y: 1.1, z: -14.8, scale: 1.24, kind: 'oak' },
  { x: -3.4, y: 1.1, z: -12.2, scale: 1.18, kind: 'oak' },
  { x: -0.4, y: 1.1, z: -13.2, scale: 1.12, kind: 'blossom_shrub' },
  { x: 9.8, y: 1.1, z: -13.4, scale: 1.2, kind: 'oak' },
  { x: 17.2, y: 1.1, z: -12.6, scale: 1.24, kind: 'cypress' },
  { x: 18.6, y: 1.1, z: -9.6, scale: 1.22, kind: 'oak' },
  { x: 18.4, y: 1.1, z: -6.4, scale: 1.24, kind: 'cypress' },
  { x: 11.4, y: 1.1, z: -5.2, scale: 1.08, kind: 'blossom_shrub' },
  { x: -3.5, y: 1.1, z: -5.4, scale: 1.16, kind: 'cypress' },

  // C. West Entrance Cypress Archway & Lateral Deep Woods (14 trees, clear of z = -1.0..2.6 lane)
  { x: -20.4, y: 0.0, z: -2.4, scale: 1.3, kind: 'cypress' },
  { x: -17.6, y: 0.0, z: -3.2, scale: 1.24, kind: 'cypress' },
  { x: -15.0, y: 0.0, z: -3.6, scale: 1.18, kind: 'oak' },
  { x: -20.4, y: 0.0, z: 4.0, scale: 1.3, kind: 'cypress' },
  { x: -17.8, y: 0.0, z: 4.4, scale: 1.24, kind: 'oak' },
  { x: -15.2, y: 0.0, z: 5.0, scale: 1.22, kind: 'cypress' },
  { x: -19.8, y: 0.0, z: 8.2, scale: 1.22, kind: 'oak' },
  { x: -16.8, y: 0.0, z: 9.2, scale: 1.26, kind: 'cypress' },
  { x: -19.6, y: 0.0, z: 12.4, scale: 1.24, kind: 'cypress' },
  { x: -15.8, y: 0.0, z: 13.4, scale: 1.14, kind: 'blossom_shrub' },
  // Non-walkable west wing deep forest
  { x: -24.6, y: 0.0, z: -8.6, scale: 1.3, kind: 'cypress' },
  { x: -25.8, y: 0.0, z: -3.2, scale: 1.26, kind: 'oak' },
  { x: -25.4, y: 0.0, z: 4.6, scale: 1.28, kind: 'cypress' },
  { x: -24.8, y: 0.0, z: 11.2, scale: 1.24, kind: 'oak' },

  // D. Central Ancient-Tree Ring Glade & Trail Divider Islands (14 trees)
  { x: -7.4, y: 0.0, z: -3.2, scale: 1.24, kind: 'oak' },
  { x: -5.6, y: 0.0, z: -2.4, scale: 1.1, kind: 'blossom_shrub' },
  { x: -7.2, y: 0.0, z: 6.8, scale: 1.26, kind: 'oak' },
  { x: -5.0, y: 0.0, z: 7.5, scale: 1.22, kind: 'cypress' },
  { x: 2.2, y: 0.0, z: 7.6, scale: 1.26, kind: 'oak' },
  { x: 4.0, y: 0.0, z: 6.6, scale: 1.08, kind: 'blossom_shrub' },
  { x: 3.4, y: 0.0, z: 0.4, scale: 1.24, kind: 'oak' },
  { x: 5.0, y: 0.0, z: -0.4, scale: 1.18, kind: 'cypress' },
  { x: -11.8, y: 0.0, z: 7.4, scale: 1.2, kind: 'oak' },
  { x: -12.8, y: 0.0, z: 9.2, scale: 1.18, kind: 'cypress' },
  { x: 2.8, y: 1.1, z: -5.0, scale: 1.12, kind: 'blossom_shrub' },
  { x: 4.4, y: 1.1, z: -5.2, scale: 1.18, kind: 'oak' },
  { x: 14.2, y: 1.1, z: -5.3, scale: 1.2, kind: 'oak' },
  { x: 16.4, y: 1.1, z: -5.1, scale: 1.22, kind: 'cypress' },

  // E. Southeast Creek Banks, Hidden Treasure Pocket & East Wing Woods (14 trees)
  { x: 8.2, y: 0.0, z: 3.2, scale: 1.14, kind: 'blossom_shrub' },
  { x: 8.0, y: 0.0, z: 11.4, scale: 1.22, kind: 'oak' },
  { x: 7.6, y: 0.0, z: 14.2, scale: 1.24, kind: 'cypress' },
  { x: 13.6, y: 0.0, z: 2.8, scale: 1.22, kind: 'cypress' },
  { x: 15.4, y: 0.0, z: 1.6, scale: 1.26, kind: 'oak' },
  { x: 19.6, y: 0.0, z: 2.4, scale: 1.28, kind: 'cypress' },
  { x: 20.2, y: 0.0, z: 5.8, scale: 1.24, kind: 'oak' },
  { x: 20.0, y: 0.0, z: 9.6, scale: 1.26, kind: 'cypress' },
  { x: 19.6, y: 0.0, z: 13.2, scale: 1.22, kind: 'oak' },
  { x: 13.6, y: 0.0, z: 13.6, scale: 1.1, kind: 'blossom_shrub' },
  // Non-walkable east wing deep forest
  { x: 24.4, y: 1.1, z: -11.4, scale: 1.28, kind: 'cypress' },
  { x: 25.2, y: 0.0, z: -2.4, scale: 1.24, kind: 'oak' },
  { x: 24.8, y: 0.0, z: 5.4, scale: 1.28, kind: 'cypress' },
  { x: 25.0, y: 0.0, z: 12.6, scale: 1.22, kind: 'oak' },

  // F. South Foreground Canopy Wall (12 trees, applyOccluderCutout keeps hero clearly visible)
  { x: -19.0, y: 0.0, z: 15.6, scale: 1.24, kind: 'oak' },
  { x: -15.0, y: 0.0, z: 15.8, scale: 1.26, kind: 'cypress' },
  { x: -11.0, y: 0.0, z: 15.5, scale: 1.22, kind: 'oak' },
  { x: -7.0, y: 0.0, z: 15.9, scale: 1.14, kind: 'blossom_shrub' },
  { x: -3.2, y: 0.0, z: 15.6, scale: 1.26, kind: 'cypress' },
  { x: 0.8, y: 0.0, z: 15.8, scale: 1.24, kind: 'oak' },
  { x: 4.6, y: 0.0, z: 15.5, scale: 1.22, kind: 'cypress' },
  { x: 14.4, y: 0.0, z: 15.7, scale: 1.24, kind: 'oak' },
  { x: 18.2, y: 0.0, z: 15.6, scale: 1.26, kind: 'cypress' },
  { x: -9.2, y: 0.0, z: 18.4, scale: 1.28, kind: 'cypress' },
  { x: 2.6, y: 0.0, z: 18.6, scale: 1.26, kind: 'oak' },
  { x: 16.0, y: 0.0, z: 18.4, scale: 1.28, kind: 'cypress' },
];

export const FOREST_GOD_RAY_COUNT = 8;

function wrapRange(value: number, min: number, max: number): number {
  const span = max - min;
  if (span <= 0) return min;
  let v = (value - min) % span;
  if (v < 0) v += span;
  return min + v;
}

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
      opacity: 0.44,
      blending: THREE.NormalBlending,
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

  // --- Shared PBR pixel materials (strictly matte HD-2D pixel PBR, zero gradients) ---
  const mossLowerPbr = clonePixelPbrMaps(forestTex.forestMossGrass, 14.5, 11.2, trackedTextures);
  const mossUpperPbr = clonePixelPbrMaps(forestTex.forestMossGrass, 8.0, 4.2, trackedTextures);
  const dirtPbr = clonePixelPbrMaps(forestTex.forestDirtTrail, 4.2, 1.2, trackedTextures);
  const stoneWallPbr = clonePixelPbrMaps(forestTex.forestStoneSlab, 8.0, 1.0, trackedTextures);
  const stoneTopPbr = clonePixelPbrMaps(forestTex.forestStoneSlab, 1.8, 1.0, trackedTextures);
  const barkPbr = clonePixelPbrMaps(forestTex.forestBark, 2.2, 1.0, trackedTextures);
  const archStonePbr = clonePixelPbrMaps(forestTex.sluiceStoneArch, 1.6, 1.6, trackedTextures);

  const mossLowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mossLowerPbr.map,
      bumpMap: mossLowerPbr.bumpMap,
      bumpScale: 0.046,
      roughnessMap: mossLowerPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const mossUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mossUpperPbr.map,
      bumpMap: mossUpperPbr.bumpMap,
      bumpScale: 0.046,
      roughnessMap: mossUpperPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const dirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dirtPbr.map,
      bumpMap: dirtPbr.bumpMap,
      bumpScale: 0.038,
      roughnessMap: dirtPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.01,
    }),
  );
  const stoneWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneWallPbr.map,
      bumpMap: stoneWallPbr.bumpMap,
      bumpScale: 0.058,
      roughnessMap: stoneWallPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const stoneTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTopPbr.map,
      bumpMap: stoneTopPbr.bumpMap,
      bumpScale: 0.052,
      roughnessMap: stoneTopPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
    }),
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: barkPbr.map,
      bumpMap: barkPbr.bumpMap,
      bumpScale: 0.058,
      roughnessMap: barkPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  const timberCutoutMat = applyOccluderCutout(
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7a5638',
        map: barkPbr.map,
        bumpMap: barkPbr.bumpMap,
        bumpScale: 0.044,
        roughnessMap: barkPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.02,
      }),
    ),
  );
  const chestMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: forestTex.forestWoodChest.map,
      bumpMap: forestTex.forestWoodChest.bumpMap,
      bumpScale: 0.05,
      roughnessMap: forestTex.forestWoodChest.roughnessMap,
      roughness: 1.0,
      metalness: 0.16,
    }),
  );
  const chestInnerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1c150f', roughness: 0.96, metalness: 0.02 }),
  );
  const darkBottomMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#242e23', roughness: 0.96, metalness: 0.0 }),
  );
  const mossyBoulderMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#617173', roughness: 0.92, metalness: 0.03 }),
  );
  const creekBedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1d494f', roughness: 0.94, metalness: 0.02 }),
  );
  const creekWaterMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: forestTex.forestCreekWater,
      transparent: true,
      opacity: 0.84,
      blending: THREE.NormalBlending,
      depthWrite: false,
    }),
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
  const invisibleMat = trackMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );

  // --- 1. Large 44x34 Deep Woodland Ground & North Slope High Terrace (y = 1.1) ---
  // Split lower floor around SE Creek (x: 9.4..12.4, z: 0.8..17.0) so the creek bed is genuinely recessed!
  const westMainFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(31.4, 1.4, 34.0)), [
    stoneWallMat,
    stoneWallMat,
    mossLowerMat,
    darkBottomMat,
    stoneWallMat,
    stoneWallMat,
  ]);
  westMainFloor.position.set(-6.3, -0.7, 0);
  westMainFloor.userData.noCastShadow = true;
  group.add(westMainFloor);
  walkableMeshes.push(westMainFloor);

  const northEastLowerFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.6, 1.4, 17.8)), [
    stoneWallMat,
    stoneWallMat,
    mossLowerMat,
    darkBottomMat,
    stoneWallMat,
    stoneWallMat,
  ]);
  northEastLowerFloor.position.set(15.7, -0.7, -8.1);
  northEastLowerFloor.userData.noCastShadow = true;
  group.add(northEastLowerFloor);
  walkableMeshes.push(northEastLowerFloor);

  const eastCreekBankFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 1.4, 16.2)), [
    stoneWallMat,
    stoneWallMat,
    mossLowerMat,
    darkBottomMat,
    stoneWallMat,
    stoneWallMat,
  ]);
  eastCreekBankFloor.position.set(17.2, -0.7, 8.9);
  eastCreekBankFloor.userData.noCastShadow = true;
  group.add(eastCreekBankFloor);
  walkableMeshes.push(eastCreekBankFloor);

  // Recessed SE Forest Creek Bed & Clear Flowing Stream (x: 9.4..12.4, z: 0.8..17.0)
  const creekBaseBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.0, 1.12, 16.2)), [
    stoneWallMat,
    stoneWallMat,
    creekBedMat,
    darkBottomMat,
    stoneWallMat,
    stoneWallMat,
  ]);
  creekBaseBlock.position.set(10.9, -0.84, 8.9);
  creekBaseBlock.userData.noCastShadow = true;
  group.add(creekBaseBlock);

  const creekWaterMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.0, 16.2)), creekWaterMat);
  creekWaterMesh.rotation.x = -Math.PI / 2;
  creekWaterMesh.position.set(10.9, -0.06, 8.9);
  creekWaterMesh.renderOrder = 2;
  creekWaterMesh.userData.noCastShadow = true;
  group.add(creekWaterMesh);

  // Mossy stone creek bank lips north & south of the fallen-log bridge
  const bankCurbGeoN = trackGeo(new THREE.BoxGeometry(0.24, 0.14, 5.1));
  const bankCurbGeoS = trackGeo(new THREE.BoxGeometry(0.24, 0.14, 7.6));
  for (const bx of [9.32, 12.48]) {
    const curbN = new THREE.Mesh(bankCurbGeoN, stoneTopMat);
    curbN.position.set(bx, 0.02, 3.35);
    curbN.userData.noCastShadow = true;
    const curbS = new THREE.Mesh(bankCurbGeoS, stoneTopMat);
    curbS.position.set(bx, 0.02, 13.1);
    curbS.userData.noCastShadow = true;
    group.add(curbN, curbS);
  }

  // Wide Mossy Fallen-Log Bridge (x: 8.8..13.0, z: 6.0..9.2 -> clear walkable width 3.2m >= 2.6m)
  const bridgeGroup = new THREE.Group();
  const bridgeSpanX = FOREST_LOG_BRIDGE_SPAN.maxX - FOREST_LOG_BRIDGE_SPAN.minX;
  const bridgeMidX = (FOREST_LOG_BRIDGE_SPAN.minX + FOREST_LOG_BRIDGE_SPAN.maxX) * 0.5;
  const bridgeMidZ = (FOREST_LOG_BRIDGE_SPAN.minZ + FOREST_LOG_BRIDGE_SPAN.maxZ) * 0.5;
  const mainLogGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.46, bridgeSpanX + 0.4, 8));
  for (const lz of [6.55, 7.6, 8.65]) {
    const trunk = new THREE.Mesh(mainLogGeo, barkMat);
    trunk.rotation.z = Math.PI / 2;
    trunk.scale.set(0.45, 1.0, 1.15);
    trunk.position.set(bridgeMidX, -0.08, lz);
    bridgeGroup.add(trunk);
  }
  const bridgeDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bridgeSpanX + 0.2, 0.12, 3.26)),
    barkMat,
  );
  bridgeDeck.position.set(bridgeMidX, 0.04, bridgeMidZ);
  bridgeDeck.userData.noCastShadow = true;
  bridgeGroup.add(bridgeDeck);
  walkableMeshes.push(bridgeDeck);

  // Low mossy side-guard logs sitting strictly outside z = 6.0..9.2 so 3.2m clear width never snags joystick
  const sideGuardGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, bridgeSpanX + 0.1, 7));
  for (const gz of [5.86, 9.34]) {
    const guard = new THREE.Mesh(sideGuardGeo, barkMat);
    guard.rotation.z = Math.PI / 2;
    guard.position.set(bridgeMidX, 0.17, gz);
    bridgeGroup.add(guard);
  }
  group.add(bridgeGroup);

  // North Slope High Terrace (x: -4.5..19.8, z: -16.8..-4.4, top y = 1.1)
  const upperTerrace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(24.3, FOREST_HIGH_TERRACE_ELEVATION, 12.4)),
    [stoneWallMat, stoneWallMat, mossUpperMat, darkBottomMat, stoneWallMat, stoneWallMat],
  );
  upperTerrace.position.set(7.65, FOREST_HIGH_TERRACE_ELEVATION * 0.5, -10.6);
  upperTerrace.userData.noCastShadow = true;
  group.add(upperTerrace);
  walkableMeshes.push(upperTerrace);

  // Twin Wide Mossy Bluestone Staircases (each 3.2m clear width >= 2.6m, z: -2.2 -> -4.4)
  const buildBluestoneStaircase = (stairXCenter: number) => {
    const stairW = 3.2;
    const stairRun = 2.2;
    const stairRise = FOREST_HIGH_TERRACE_ELEVATION;
    const stepCount = 6;
    const stepDepth = stairRun / stepCount;
    const stepGeo = trackGeo(new THREE.BoxGeometry(stairW, 0.18, stepDepth + 0.05));
    for (let i = 0; i < stepCount; i++) {
      const t = (i + 0.5) / stepCount;
      const stepMesh = new THREE.Mesh(stepGeo, stoneTopMat);
      stepMesh.position.set(stairXCenter, t * stairRise - 0.07, -2.2 - t * stairRun);
      group.add(stepMesh);
    }
    const curbLen = Math.hypot(stairRun, stairRise);
    const curbPitch = Math.atan2(stairRise, stairRun);
    const curbGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.26, curbLen));
    const curbW = new THREE.Mesh(curbGeo, stoneWallMat);
    curbW.position.set(stairXCenter - stairW * 0.5 - 0.12, stairRise * 0.5 + 0.1, -3.3);
    curbW.rotation.x = curbPitch;
    const curbE = new THREE.Mesh(curbGeo, stoneWallMat);
    curbE.position.set(stairXCenter + stairW * 0.5 + 0.12, stairRise * 0.5 + 0.1, -3.3);
    curbE.rotation.x = curbPitch;
    group.add(curbW, curbE);

    const stairRamp = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(stairW, curbLen)), invisibleMat);
    stairRamp.position.set(stairXCenter, stairRise * 0.5 + 0.02, -3.3);
    stairRamp.rotation.x = -Math.PI / 2 + curbPitch;
    stairRamp.userData.noCastShadow = true;
    group.add(stairRamp);
    walkableMeshes.push(stairRamp);
  };
  buildBluestoneStaircase(-0.8); // West Bluestone Stair (x: -2.4..0.8)
  buildBluestoneStaircase(7.8); // East Bluestone Stair (x: 6.2..9.4)

  // Winding damp humus & leaf-litter footpaths linking all 4 woodland zones
  const addPathStrip = (x: number, y: number, z: number, w: number, d: number, rotY = 0) => {
    const strip = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), dirtMat);
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = rotY;
    strip.position.set(x, y, z);
    strip.userData.noCastShadow = true;
    group.add(strip);
  };
  // West Entrance -> Fork
  addPathStrip(-15.6, 0.011, 0.8, 10.6, 2.8);
  // North Shaded Loop -> West & East Bluestone Stairs
  addPathStrip(-5.2, 0.011, -1.0, 10.8, 2.5, 0.14);
  addPathStrip(3.6, 0.011, -1.1, 9.2, 2.5);
  // Central Sunlit Ancient-Tree Glade floor & connectors
  addPathStrip(-6.8, 0.011, 2.6, 6.4, 2.6, -0.28);
  addPathStrip(-1.8, 0.012, 4.3, 6.6, 5.2);
  addPathStrip(4.8, 0.011, 5.8, 7.6, 2.8, -0.22);
  // South Shaded Loop
  addPathStrip(-9.6, 0.011, 6.4, 2.7, 9.2, 0.18);
  addPathStrip(-4.8, 0.011, 11.4, 10.6, 2.8);
  addPathStrip(3.4, 0.011, 9.6, 7.4, 2.7, 0.25);
  // SE Creek East-Bank Glade & Hidden Chest Pocket
  addPathStrip(15.2, 0.011, 8.4, 4.8, 4.6);
  addPathStrip(16.6, 0.011, 5.4, 3.2, 3.4);
  // North High Terrace Bluestone & Humus Trail to Sluice Gate
  addPathStrip(3.5, 1.111, -6.8, 11.8, 2.8);
  addPathStrip(10.8, 1.111, -9.8, 6.6, 3.2, -0.32);
  addPathStrip(13.6, 1.112, -11.6, 3.8, 3.6);

  // --- 2. West Woodland Entrance Cypress Gateway & Trail Signposts ---
  const westGateGroup = new THREE.Group();
  const gatePostGeo = trackGeo(new THREE.BoxGeometry(0.22, 2.45, 0.22));
  const postN = new THREE.Mesh(gatePostGeo, timberCutoutMat);
  postN.position.set(-20.6, 1.225, FOREST_WEST_PORTAL_POS.z - 1.65);
  const postS = new THREE.Mesh(gatePostGeo, timberCutoutMat);
  postS.position.set(-20.6, 1.225, FOREST_WEST_PORTAL_POS.z + 1.65);
  const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.22, 3.74)), timberCutoutMat);
  beam.position.set(-20.6, 2.4, FOREST_WEST_PORTAL_POS.z);
  westGateGroup.add(postN, postS, beam);

  const signPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 1.1, 0.1)), barkMat);
  signPost.position.set(-19.55, 0.55, FOREST_WEST_PORTAL_POS.z - 1.95);
  const signBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: forestTex.signpostToMeadow,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const signBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.4, 0.07)), signBoardMat);
  signBoard.position.set(-19.68, 0.98, FOREST_WEST_PORTAL_POS.z - 1.95);
  signBoard.rotation.y = -0.16;
  westGateGroup.add(signPost, signBoard);

  const westHitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 2.6, 3.2)), invisibleMat);
  westHitBox.position.set(-20.35, 1.3, FOREST_WEST_PORTAL_POS.z);
  westHitBox.userData.noCastShadow = true;
  westGateGroup.add(westHitBox);
  group.add(westGateGroup);

  // Internal junction signpost guiding toward North Bluestone Stairs & SE Creek Bridge
  const innerSignPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 1.12, 0.1)), barkMat);
  innerSignPost.position.set(4.5, 0.56, 2.15);
  const innerSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: forestTex.signpostToSluice,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const innerSignBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.94, 0.44, 0.07)),
    innerSignMat,
  );
  innerSignBoard.position.set(4.5, 1.0, 2.19);
  innerSignBoard.rotation.y = 0.12;
  group.add(innerSignPost, innerSignBoard);
  addContactShadow(group, 4.5, 0.013, 2.15, 0.7, 0.55);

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

  // --- 3. Deep Woodland Props (Fallen Logs, Stumps, Mossy Boulders, Mushrooms & Wildflowers) ---
  const addFallenLog = (x: number, y: number, z: number, len: number, rotY: number) => {
    const log = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.25, 0.3, len, 7)),
      barkMat,
    );
    log.rotation.z = Math.PI / 2;
    log.rotation.y = rotY;
    log.position.set(x, y + 0.25, z);
    group.add(log);
    addContactShadow(group, x, y + 0.013, z, len * 0.96, 0.76);
  };
  addFallenLog(-14.6, 0.0, -4.8, 2.5, 0.24);
  addFallenLog(-14.2, 0.0, 6.8, 2.4, -0.2);
  addFallenLog(0.8, 0.0, 13.8, 2.6, 0.12);
  addFallenLog(-1.8, 1.1, -12.6, 2.3, -0.18);

  const stumpGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.33, 0.44, 7));
  const addStump = (x: number, y: number, z: number) => {
    const st = new THREE.Mesh(stumpGeo, barkMat);
    st.position.set(x, y + 0.22, z);
    group.add(st);
    addContactShadow(group, x, y + 0.013, z, 0.9, 0.9);
  };
  addStump(-16.2, 0.0, 3.2);
  addStump(-4.2, 0.0, -4.2);
  addStump(-9.8, 0.0, 13.6);
  addStump(18.6, 0.0, 7.2);
  addStump(8.4, 1.1, -12.8);

  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.46, 0));
  const addBoulder = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const b = new THREE.Mesh(boulderGeo, mossyBoulderMat);
    b.scale.set(sx, sy, sz);
    b.position.set(x, y + 0.26 * sy, z);
    group.add(b);
    addContactShadow(group, x, y + 0.013, z, sx * 1.2, sz * 1.15);
  };
  // Ancient boulders framing the Central Sunlit Glade, Creek Banks & High Terrace
  addBoulder(-5.8, 0.0, 2.0, 1.4, 1.0, 1.18);
  addBoulder(1.8, 0.0, 2.2, 1.32, 0.95, 1.12);
  addBoulder(-4.2, 0.0, 7.9, 1.25, 0.9, 1.05);
  addBoulder(8.6, 0.0, 5.1, 1.22, 0.88, 1.08);
  addBoulder(13.2, 0.0, 10.4, 1.3, 0.96, 1.14);
  addBoulder(16.2, 0.0, 3.0, 1.35, 1.05, 1.15);
  addBoulder(-2.6, 1.1, -9.4, 1.3, 0.95, 1.1);
  addBoulder(16.2, 1.1, -11.2, 1.38, 1.04, 1.16);

  // Instanced Woodland Mushroom Clusters beside damp logs, roots & creek stones (castShadow = false)
  const mushroomSpots: Array<[number, number, number, string, number]> = [
    [-14.2, 0.0, -4.3, '#d96b43', 1.05],
    [-13.8, 0.0, -4.4, '#e6b85c', 0.78],
    [-7.0, 0.0, 6.3, '#d96b43', 1.0],
    [-4.6, 0.0, 7.8, '#e6b85c', 0.86],
    [2.1, 0.0, 7.2, '#d96b43', 0.95],
    [8.6, 0.0, 5.6, '#e6b85c', 0.92],
    [13.3, 0.0, 9.8, '#d96b43', 1.04],
    [16.8, 0.0, 3.7, '#e6b85c', 1.08],
    [18.3, 0.0, 4.9, '#d96b43', 0.88],
    [-1.5, 1.1, -12.1, '#e6b85c', 0.94],
    [9.4, 1.1, -13.0, '#d96b43', 0.96],
    [16.0, 1.1, -11.7, '#e6b85c', 0.85],
  ];
  const mushCapGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.11, 0.18));
  const mushMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0.0 }),
  );
  const mushInst = new THREE.InstancedMesh(mushCapGeo, mushMat, mushroomSpots.length);
  const swayDummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  mushroomSpots.forEach(([mx, my, mz, col, sc], i) => {
    swayDummy.position.set(mx, my + 0.09 * sc, mz);
    swayDummy.rotation.set(0, i * 0.8, 0);
    swayDummy.scale.setScalar(sc);
    swayDummy.updateMatrix();
    mushInst.setMatrixAt(i, swayDummy.matrix);
    colorTmp.set(col);
    mushInst.setColorAt(i, colorTmp);
  });
  mushInst.instanceMatrix.needsUpdate = true;
  if (mushInst.instanceColor) mushInst.instanceColor.needsUpdate = true;
  mushInst.userData.noCastShadow = true;
  group.add(mushInst);

  // Swaying instanced woodland wildflowers & fern tufts across glades (castShadow = false)
  const flowerSpots: Array<[number, number, number, string]> = [
    [-16.4, 0.0, -0.6, '#fff5c2'],
    [-11.4, 0.0, 2.8, '#e8f4ff'],
    [-3.8, 0.0, 2.6, '#fff5c2'],
    [-0.6, 0.0, 3.2, '#ffd6de'],
    [-2.4, 0.0, 5.8, '#e8f4ff'],
    [0.8, 0.0, 5.4, '#fff5c2'],
    [-8.4, 0.0, 11.8, '#ffd6de'],
    [-2.2, 0.0, 12.2, '#fff5c2'],
    [6.8, 0.0, 6.2, '#e8f4ff'],
    [8.4, 0.0, 9.6, '#fff5c2'],
    [14.2, 0.0, 6.8, '#e8f4ff'],
    [16.4, 0.0, 5.2, '#fff5c2'],
    [18.2, 0.0, 10.6, '#ffd6de'],
    [0.8, 1.1, -6.2, '#fff5c2'],
    [5.4, 1.1, -6.6, '#e8f4ff'],
    [8.8, 1.1, -8.2, '#ffd6de'],
    [12.0, 1.1, -10.8, '#fff5c2'],
    [15.2, 1.1, -9.8, '#e8f4ff'],
  ];
  const flowerGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.1, 0.13));
  const flowerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0.0 }),
  );
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerSpots.length);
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

  // --- 4. Hidden Woodland Chest: 「林间遗落旧木箱」 (SE Treasure Pocket across Creek Bridge) ---
  const hiddenChestGroup = new THREE.Group();
  hiddenChestGroup.position.set(
    FOREST_HIDDEN_CHEST_POS.x,
    FOREST_HIDDEN_CHEST_POS.y,
    FOREST_HIDDEN_CHEST_POS.z,
  );
  hiddenChestGroup.rotation.y = -0.35;
  const chestBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.98, 0.48, 0.66)), chestMat);
  chestBody.position.set(0, 0.24, 0);
  const chestInterior = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.84, 0.1, 0.52)),
    chestInnerMat,
  );
  chestInterior.position.set(0, 0.46, 0);
  const chestLidPivot = new THREE.Group();
  chestLidPivot.position.set(0, 0.48, -0.33);
  const chestLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.02, 0.18, 0.7)), chestMat);
  chestLid.position.set(0, 0.09, 0.33);
  chestLidPivot.add(chestLid);
  hiddenChestGroup.add(chestBody, chestInterior, chestLidPivot);
  group.add(hiddenChestGroup);
  addContactShadow(
    group,
    FOREST_HIDDEN_CHEST_POS.x,
    FOREST_HIDDEN_CHEST_POS.y + 0.014,
    FOREST_HIDDEN_CHEST_POS.z,
    1.32,
    0.96,
  );

  let forestChestSyncedOnce = false;
  let forestChestOpened = false;
  let forestChestOpenProgress = 0;

  // --- 5. Stage 18 Landmark & Dungeon Entrance: 「锈蚀旧水闸铁门」 ---
  const sluiceGroup = new THREE.Group();
  sluiceGroup.position.set(
    FOREST_SLUICE_GATE_POS.x,
    FOREST_SLUICE_GATE_POS.y,
    FOREST_SLUICE_GATE_POS.z,
  );

  const sluiceBackWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.6, 2.5, 0.76)),
    archStoneMat,
  );
  sluiceBackWall.position.set(0, 1.25, -0.38);

  const sluicePillarGeo = trackGeo(new THREE.BoxGeometry(0.5, 2.28, 0.6));
  const sluicePillarL = new THREE.Mesh(sluicePillarGeo, archStoneMat);
  sluicePillarL.position.set(-0.98, 1.14, 0.06);
  const sluicePillarR = new THREE.Mesh(sluicePillarGeo, archStoneMat);
  sluicePillarR.position.set(0.98, 1.14, 0.06);

  const sluiceLintel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.68, 0.48, 0.76)),
    archStoneMat,
  );
  sluiceLintel.position.set(0, 2.4, 0.02);

  const gatePanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.5, 2.02, 0.16)),
    ironGateMat,
  );
  gatePanel.position.set(0, 1.01, 0.02);

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, 1.12, 0.22);
  const wheelRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.29, 0.045, 6, 12)),
    rustWheelMat,
  );
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.58, 0.05, 0.05));
  const spokeA = new THREE.Mesh(spokeGeo, rustWheelMat);
  const spokeB = new THREE.Mesh(spokeGeo, rustWheelMat);
  spokeB.rotation.z = Math.PI / 2;
  const socketNut = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.12, 6)),
    brassSocketMat,
  );
  socketNut.rotation.x = Math.PI / 2;
  socketNut.position.z = 0.02;
  wheelGroup.add(wheelRing, spokeA, spokeB, socketNut);

  const sluiceStep = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.16, 0.12, 0.62)),
    stoneTopMat,
  );
  sluiceStep.position.set(0, 0.06, 0.44);
  sluiceStep.userData.noCastShadow = true;

  const sluicePassage = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.48, 2.04)),
    trackMat(new THREE.MeshBasicMaterial({ color: '#18242e' })),
  );
  sluicePassage.position.set(0, 1.02, -0.02);
  sluicePassage.userData.noCastShadow = true;

  const sluicePortalHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.2, 2.3, 2.1)),
    invisibleMat,
  );
  sluicePortalHitBox.position.set(0, 1.15, 0.18);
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
    FOREST_SLUICE_GATE_POS.y + 0.013,
    FOREST_SLUICE_GATE_POS.z + 0.22,
    3.1,
    1.7,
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

  // --- 6. Five Wandering 24x32 Pixel Enemy Standees ---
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
        FOREST_SLUICE_GATE_POS.z + 0.24,
      ),
      interactRadius: 2.15,
      hitMeshes: [gatePanel, wheelRing, socketNut, sluicePillarL, sluicePillarR],
      isAvailable: () => !sluiceOpened,
    },
    {
      id: CHEST_FOREST_HIDDEN_ID,
      kind: 'chest_forest_hidden',
      label: '开启：林间遗落旧木箱',
      position: new THREE.Vector3(
        FOREST_HIDDEN_CHEST_POS.x,
        FOREST_HIDDEN_CHEST_POS.y,
        FOREST_HIDDEN_CHEST_POS.z,
      ),
      interactRadius: 1.95,
      hitMeshes: [chestBody, chestLid],
      isAvailable: () => !forestChestOpened,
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
      pauseRemaining: 0.35 * idx,
      speed: spec.patrolSpeed,
      pauseSec: spec.pauseSec,
      baseY: spec.elevation,
      facingLeft: false,
      phase: idx * 1.9,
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
      kind: 'forest_enemy',
      enemySpawnId: spec.id,
      label: `交锋：${spec.name}`,
      position: root.position,
      interactRadius: spec.interactRadius,
      hitMeshes: [mesh],
      isAvailable: () => !runner.defeated && runner.cooldownRemainingSec <= 0,
    });
  });

  // Enforce shadow flags strictly BEFORE mounting margins/backdrop/trees/atmosphere
  const noReceiveSet = new Set<THREE.Object3D>([
    westHitBox,
    sluicePortalHitBox,
    creekWaterMesh,
    ...contactShadowMeshes,
    ...enemyRunners.map((r) => r.mesh),
  ]);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.receiveShadow = !noReceiveSet.has(obj);
      obj.castShadow = !obj.userData.noCastShadow;
    }
  });

  // --- 7. Non-Walkable Lateral & South Woodland Margins + 3-Layer 2D Pixel Parallax Backdrop ---
  const marginGroup = new THREE.Group();
  marginGroup.name = 'ForestLateralMargins';

  const westWing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(14.0, 1.4, 38.0)),
    [stoneWallMat, stoneWallMat, mossLowerMat, darkBottomMat, stoneWallMat, stoneWallMat],
  );
  westWing.position.set(-29.0, -0.7, 1.0);
  westWing.castShadow = false;
  westWing.receiveShadow = true;

  const westWingTrail = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14.0, 2.8)), dirtMat);
  westWingTrail.rotation.x = -Math.PI / 2;
  westWingTrail.position.set(-29.0, 0.011, FOREST_WEST_PORTAL_POS.z);
  westWingTrail.castShadow = false;
  westWingTrail.receiveShadow = true;

  const eastWing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(14.0, 1.4, 38.0)),
    [stoneWallMat, stoneWallMat, mossLowerMat, darkBottomMat, stoneWallMat, stoneWallMat],
  );
  eastWing.position.set(29.0, -0.7, 1.0);
  eastWing.castShadow = false;
  eastWing.receiveShadow = true;

  const eastUpperWing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(14.4, FOREST_HIGH_TERRACE_ELEVATION, 12.4)),
    [stoneWallMat, stoneWallMat, mossUpperMat, darkBottomMat, stoneWallMat, stoneWallMat],
  );
  eastUpperWing.position.set(27.0, FOREST_HIGH_TERRACE_ELEVATION * 0.5, -10.6);
  eastUpperWing.castShadow = false;
  eastUpperWing.receiveShadow = true;

  const southSkirt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(72.0, 1.4, 6.0)),
    [stoneWallMat, stoneWallMat, mossLowerMat, darkBottomMat, stoneWallMat, stoneWallMat],
  );
  southSkirt.position.set(0, -0.72, 20.0);
  southSkirt.castShadow = false;
  southSkirt.receiveShadow = true;

  marginGroup.add(westWing, westWingTrail, eastWing, eastUpperWing, southSkirt);
  group.add(marginGroup);

  const backdrop = createForestBackdrop();
  group.add(backdrop.group);

  // Dense 86-tree ancient woodland (applyOccluderCutout + single InstancedMesh contact shadows, castShadow = false)
  const pixelTrees = createPixelTrees([...FOREST_TREE_PLACEMENTS]);
  group.add(pixelTrees.group);

  // --- 8. Deep Woodland Light-and-Shadow Contrast, Low Mist Ribbons & Pollen Motes ---
  // Strictly NormalBlending for all forest-local canopy shade, mist & pollen (zero new lights, zero castShadow)
  const canopyShadeSpots: ReadonlyArray<{
    x: number;
    y: number;
    z: number;
    rx: number;
    rz: number;
    phase: number;
  }> = [
    // Deep shade framing West Entrance & NW woods
    { x: -18.2, y: 0.015, z: -2.6, rx: 5.4, rz: 4.2, phase: 0.2 },
    { x: -17.6, y: 0.015, z: 5.2, rx: 5.6, rz: 4.4, phase: 1.1 },
    { x: -13.6, y: 0.015, z: -8.6, rx: 6.4, rz: 5.2, phase: 2.0 },
    { x: -8.2, y: 0.015, z: -8.4, rx: 6.2, rz: 5.0, phase: 2.8 },
    // Shade encircling the bright Central Sunlit Glade (-2.0, 4.2) to maximize light/dark contrast
    { x: -6.8, y: 0.015, z: -2.4, rx: 4.6, rz: 3.6, phase: 0.7 },
    { x: -6.4, y: 0.015, z: 7.4, rx: 4.8, rz: 3.8, phase: 1.9 },
    { x: 3.2, y: 0.015, z: 7.4, rx: 4.6, rz: 3.6, phase: 3.1 },
    { x: 4.2, y: 0.015, z: -0.2, rx: 4.4, rz: 3.4, phase: 4.2 },
    // Shaded South Loop & SE Creek Woods
    { x: -14.8, y: 0.015, z: 12.2, rx: 5.8, rz: 4.6, phase: 1.5 },
    { x: -6.4, y: 0.015, z: 14.2, rx: 5.4, rz: 3.8, phase: 2.6 },
    { x: 3.8, y: 0.015, z: 13.8, rx: 5.2, rz: 3.8, phase: 3.8 },
    { x: 8.2, y: 0.015, z: 12.4, rx: 4.2, rz: 3.6, phase: 4.9 },
    { x: 15.0, y: 0.015, z: 2.4, rx: 4.8, rz: 3.6, phase: 0.9 },
    { x: 19.2, y: 0.015, z: 8.6, rx: 4.6, rz: 5.2, phase: 2.2 },
    { x: 16.4, y: 0.015, z: 13.8, rx: 5.0, rz: 3.8, phase: 3.4 },
    // High Sluice Terrace deep conifer shade
    { x: -2.4, y: 1.115, z: -13.2, rx: 5.0, rz: 4.0, phase: 1.3 },
    { x: 3.8, y: 1.115, z: -14.0, rx: 5.6, rz: 3.8, phase: 2.7 },
    { x: 9.8, y: 1.115, z: -13.8, rx: 4.6, rz: 3.6, phase: 4.0 },
    { x: 17.4, y: 1.115, z: -12.2, rx: 4.8, rz: 4.4, phase: 5.1 },
    { x: 16.2, y: 1.115, z: -6.0, rx: 4.6, rz: 3.4, phase: 0.4 },
  ];
  const canopyShadeGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  canopyShadeGeo.rotateX(-Math.PI / 2);
  const canopyShadeMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: forestTex.forestCanopyShade,
      transparent: true,
      opacity: 0.31,
      blending: THREE.NormalBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  const canopyShadeInst = new THREE.InstancedMesh(
    canopyShadeGeo,
    canopyShadeMat,
    canopyShadeSpots.length,
  );
  canopyShadeInst.renderOrder = 3;
  canopyShadeInst.castShadow = false;
  canopyShadeInst.receiveShadow = false;
  canopyShadeSpots.forEach((sp, i) => {
    swayDummy.position.set(sp.x, sp.y, sp.z);
    swayDummy.rotation.set(0, 0, 0);
    swayDummy.scale.set(sp.rx, 1, sp.rz);
    swayDummy.updateMatrix();
    canopyShadeInst.setMatrixAt(i, swayDummy.matrix);
  });
  canopyShadeInst.instanceMatrix.needsUpdate = true;
  group.add(canopyShadeInst);

  // Ground-hugging low woodland mist ribbons (12 wisps, NormalBlending, UNIFIED_WIND drift)
  const mistRibbonStates = [
    { x: -16.0, baseY: 0.38, z: -3.4, w: 6.2, h: 1.15, speed: 0.36, phase: 0.3 },
    { x: -9.5, baseY: 0.42, z: -6.2, w: 7.0, h: 1.25, speed: 0.32, phase: 1.4 },
    { x: -12.4, baseY: 0.36, z: 7.6, w: 6.4, h: 1.15, speed: 0.38, phase: 2.5 },
    { x: -4.2, baseY: 0.34, z: 9.8, w: 6.0, h: 1.1, speed: 0.34, phase: 3.6 },
    { x: 3.4, baseY: 0.36, z: 12.2, w: 6.4, h: 1.15, speed: 0.35, phase: 4.7 },
    { x: 10.9, baseY: 0.28, z: 4.4, w: 5.4, h: 1.05, speed: 0.42, phase: 0.9 },
    { x: 10.9, baseY: 0.28, z: 12.4, w: 5.6, h: 1.1, speed: 0.4, phase: 2.1 },
    { x: 16.8, baseY: 0.36, z: 6.6, w: 5.8, h: 1.1, speed: 0.33, phase: 3.3 },
    { x: -1.2, baseY: 1.46, z: -11.4, w: 6.2, h: 1.15, speed: 0.36, phase: 1.8 },
    { x: 6.4, baseY: 1.48, z: -12.6, w: 6.6, h: 1.2, speed: 0.34, phase: 2.9 },
    { x: 13.6, baseY: 1.44, z: -9.6, w: 6.0, h: 1.12, speed: 0.37, phase: 4.1 },
    { x: 16.6, baseY: 1.46, z: -7.2, w: 5.6, h: 1.08, speed: 0.35, phase: 5.2 },
  ];
  const mistGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const mistMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: forestTex.forestMistRibbon,
      transparent: true,
      opacity: 0.26,
      blending: THREE.NormalBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  const mistInst = new THREE.InstancedMesh(mistGeo, mistMat, mistRibbonStates.length);
  mistInst.renderOrder = 6;
  mistInst.castShadow = false;
  mistInst.receiveShadow = false;
  group.add(mistInst);

  // Luminescent woodland pollen motes (22 motes, NormalBlending, UNIFIED_WIND drift, castShadow = false)
  const pollenCount = 22;
  const pollenStates = Array.from({ length: pollenCount }, (_, i) => {
    const onHighTerrace = i >= 16;
    const t = (i * 0.6180339887) % 1;
    const u = ((i * 7 + 3) % pollenCount) / pollenCount;
    const x = onHighTerrace ? -3.5 + t * 21.5 : -19.5 + u * 39.0;
    const z = onHighTerrace ? -14.4 + u * 9.2 : -3.5 + t * 18.0;
    const groundY = onHighTerrace ? FOREST_HIGH_TERRACE_ELEVATION : 0.0;
    return {
      x,
      z,
      minX: onHighTerrace ? -3.8 : -20.0,
      maxX: onHighTerrace ? 18.5 : 20.0,
      minZ: onHighTerrace ? -14.8 : -3.8,
      maxZ: onHighTerrace ? -5.0 : 15.0,
      baseY: groundY + 0.48 + (i % 5) * 0.36,
      speed: 0.22 + (i % 4) * 0.07,
      scale: 0.85 + (i % 3) * 0.22,
      phase: i * 1.37,
    };
  });
  const pollenGeo = trackGeo(new THREE.PlaneGeometry(0.13, 0.13));
  const pollenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: forestTex.forestPollenMote,
      transparent: true,
      opacity: 0.78,
      blending: THREE.NormalBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  const pollenInst = new THREE.InstancedMesh(pollenGeo, pollenMat, pollenCount);
  pollenInst.renderOrder = 7;
  pollenInst.castShadow = false;
  pollenInst.receiveShadow = false;
  group.add(pollenInst);

  const weatherState = {
    windStrength: 1.0,
    godRayScale: 1.0,
    cloudOpacity: 0.08,
    cloudSpeedScale: 1.0,
    skyTintHex: '#ffffff',
  };
  let breezePhase = 0;

  // Shared AtmosphereEffects (mounted after shadow traversal -> ZERO castShadow)
  const atmosphereEffects: AtmosphereEffectHandle[] = [];
  const mountEffect = (eff: AtmosphereEffectHandle) => {
    atmosphereEffects.push(eff);
    group.add(eff.group);
  };

  // 8 Slanted Woodland God-Rays focusing on the Central Sunlit Glade, Creek Bridge, Hidden Chest & Sluice
  mountEffect(
    createGodRays([
      { x: -15.8, y: 4.1, z: 0.8, width: 2.5, height: 8.8, opacity: 0.078, phase: 0.2 },
      { x: -3.1, y: 4.4, z: 3.5, width: 2.8, height: 9.2, opacity: 0.088, phase: 1.1 },
      { x: -1.1, y: 4.5, z: 4.3, width: 3.1, height: 9.4, opacity: 0.09, phase: 2.0 },
      { x: -2.1, y: 4.3, z: 5.4, width: 2.6, height: 9.0, opacity: 0.084, phase: 2.9 },
      { x: -0.8, y: 4.7, z: -3.3, width: 2.4, height: 8.8, opacity: 0.078, phase: 3.7 },
      { x: 10.9, y: 4.2, z: 7.6, width: 2.7, height: 9.0, opacity: 0.086, phase: 4.5 },
      { x: 17.3, y: 4.1, z: 4.5, width: 2.3, height: 8.6, opacity: 0.082, phase: 5.2 },
      { x: 13.4, y: 5.3, z: -11.6, width: 2.9, height: 9.2, opacity: 0.088, phase: 5.9 },
    ]),
  );

  mountEffect(
    createTerracedCloudShadow(
      [
        { minX: -34.0, maxX: 34.0, minZ: -4.35, maxZ: 17.2, y: 0.024 },
        { minX: -22.5, maxX: -4.55, minZ: -17.0, maxZ: -4.35, y: 0.024 },
        { minX: -4.45, maxX: 34.0, minZ: -17.0, maxZ: -4.45, y: 1.124 },
      ],
      { opacity: 0.085, tileSize: 28 },
    ),
  );

  mountEffect(
    createDappledShadows([
      { x: -12.6, y: 0.014, z: 0.9, rx: 2.6, rz: 2.1, opacity: 0.21, phase: 0.2 },
      { x: -5.4, y: 0.014, z: -1.1, rx: 2.5, rz: 2.0, opacity: 0.2, phase: 1.1 },
      { x: 3.6, y: 0.014, z: -1.2, rx: 2.4, rz: 1.9, opacity: 0.2, phase: 2.0 },
      { x: -9.2, y: 0.014, z: 10.6, rx: 2.7, rz: 2.2, opacity: 0.22, phase: 2.8 },
      { x: -3.6, y: 0.014, z: 11.4, rx: 2.6, rz: 2.1, opacity: 0.21, phase: 3.6 },
      { x: 5.8, y: 0.014, z: 6.4, rx: 2.4, rz: 2.0, opacity: 0.2, phase: 4.3 },
      { x: 15.6, y: 0.014, z: 8.8, rx: 2.6, rz: 2.1, opacity: 0.21, phase: 5.0 },
      { x: 2.2, y: 1.114, z: -7.8, rx: 2.6, rz: 2.1, opacity: 0.21, phase: 1.7 },
      { x: 7.6, y: 1.114, z: -8.4, rx: 2.5, rz: 2.0, opacity: 0.2, phase: 3.2 },
      { x: 12.2, y: 1.114, z: -9.8, rx: 2.4, rz: 2.0, opacity: 0.2, phase: 4.8 },
    ]),
  );

  // SE Forest Creek living water details (swimming creek minnows, bridge log foam & drifting leaves)
  mountEffect(
    createWaterDepthLayer({
      fish: [
        { minX: 10.0, maxX: 11.8, minZ: 2.0, maxZ: 5.2, y: -0.14, speed: 0.85, axis: 'z', phase: 0.4, size: 0.85 },
        { minX: 10.0, maxX: 11.8, minZ: 10.2, maxZ: 15.2, y: -0.14, speed: 0.78, axis: 'z', phase: 2.3, size: 0.9 },
      ],
      foamStrips: [
        { x: 10.9, y: -0.045, z: 5.95, w: 2.4, d: 0.34, phase: 0.3 },
        { x: 10.9, y: -0.045, z: 9.28, w: 2.4, d: 0.34, phase: 1.9 },
        { x: 9.65, y: -0.045, z: 12.4, w: 0.35, d: 2.2, phase: 3.1 },
      ],
      leaves: {
        count: 9,
        minX: 9.65,
        maxX: 12.15,
        minZ: 1.4,
        maxZ: 16.4,
        y: -0.042,
        velX: -0.03,
        velZ: 0.42,
        seed: 18244,
      },
    }),
  );

  mountEffect(
    createButterflyPool([
      { x: -2.0, y: 0.74, z: 4.2, radius: 1.45, phase: 0.5 },
      { x: 16.8, y: 0.7, z: 5.2, radius: 1.1, phase: 2.3 },
      { x: 5.2, y: 1.82, z: -7.8, radius: 1.25, phase: 4.1 },
    ]),
  );

  // --- 9. Accurate Obstacle AABBs (all trails >= 2.6m clear, combat clearings unobstructed) ---
  const interiorTreeTrunkObstacles: ObstacleRect[] = FOREST_TREE_PLACEMENTS.filter(
    (t) =>
      t.x >= FOREST_WALK_BOUNDS.minX + 0.6 &&
      t.x <= FOREST_WALK_BOUNDS.maxX - 0.6 &&
      t.z >= FOREST_WALK_BOUNDS.minZ + 0.6 &&
      t.z <= FOREST_WALK_BOUNDS.maxZ - 0.6,
  ).map((t) => ({
    minX: t.x - 0.25,
    maxX: t.x + 0.25,
    minZ: t.z - 0.22,
    maxZ: t.z + 0.22,
  }));

  const baseObstacles: ObstacleRect[] = [
    // Deep NW forest thicket boundary north of z = -5.2 (keeps player on clear woodland trails)
    { minX: -22.0, maxX: -4.5, minZ: -17.0, maxZ: -5.2 },
    // North Slope High Terrace retaining walls (leaving West Stair x: -2.4..0.8 & East Stair x: 6.2..9.4 open with 3.2m clear width!)
    { minX: -4.75, maxX: -4.25, minZ: -16.8, maxZ: -4.2 },
    { minX: -4.5, maxX: -2.42, minZ: -4.66, maxZ: -4.2 },
    { minX: 0.82, maxX: 6.18, minZ: -4.66, maxZ: -4.2 },
    { minX: 9.42, maxX: 20.2, minZ: -4.66, maxZ: -4.2 },
    { minX: 19.35, maxX: 22.0, minZ: -16.8, maxZ: -4.2 },
    // SE Forest Creek channel north & south of the 3.2m-wide Fallen-Log Bridge (z: 6.0..9.2 completely open!)
    { minX: 9.25, maxX: 12.55, minZ: 0.75, maxZ: 5.98 },
    { minX: 9.25, maxX: 12.55, minZ: 9.22, maxZ: 17.0 },
    // West Entrance timber arch posts & signpost (clear 2.9m lane across z: -0.65..2.25)
    { minX: -20.82, maxX: -20.38, minZ: -1.08, maxZ: -0.65 },
    { minX: -20.82, maxX: -20.38, minZ: 2.25, maxZ: 2.68 },
    { minX: -19.95, maxX: -19.3, minZ: -1.38, maxZ: -0.95 },
    // Internal trail junction signpost
    { minX: 4.18, maxX: 4.82, minZ: 1.98, maxZ: 2.36 },
    // Hidden forest wooden chest
    { minX: 17.05, maxX: 18.15, minZ: 3.98, maxZ: 4.82 },
    // Fallen logs
    { minX: -15.85, maxX: -13.35, minZ: -5.25, maxZ: -4.35 },
    { minX: -15.4, maxX: -13.0, minZ: 6.35, maxZ: 7.25 },
    { minX: -0.5, maxX: 2.1, minZ: 13.35, maxZ: 14.25 },
    { minX: -2.95, maxX: -0.65, minZ: -13.05, maxZ: -12.15 },
    // Stumps
    { minX: -16.54, maxX: -15.86, minZ: 2.86, maxZ: 3.54 },
    { minX: -4.54, maxX: -3.86, minZ: -4.54, maxZ: -3.86 },
    { minX: -10.14, maxX: -9.46, minZ: 13.26, maxZ: 13.94 },
    { minX: 18.26, maxX: 18.94, minZ: 6.86, maxZ: 7.54 },
    { minX: 8.06, maxX: 8.74, minZ: -13.14, maxZ: -12.46 },
    // Mossy boulders
    { minX: -6.42, maxX: -5.18, minZ: 1.46, maxZ: 2.54 },
    { minX: 1.22, maxX: 2.38, minZ: 1.68, maxZ: 2.72 },
    { minX: -4.76, maxX: -3.64, minZ: 7.42, maxZ: 8.38 },
    { minX: 8.05, maxX: 9.15, minZ: 4.6, maxZ: 5.6 },
    { minX: 12.62, maxX: 13.78, minZ: 9.88, maxZ: 10.92 },
    { minX: 15.6, maxX: 16.8, minZ: 2.48, maxZ: 3.52 },
    { minX: -3.18, maxX: -2.02, minZ: -9.9, maxZ: -8.9 },
    { minX: 15.58, maxX: 16.82, minZ: -11.72, maxZ: -10.68 },
    ...interiorTreeTrunkObstacles,
  ];

  const sluiceClosedBlocker: ObstacleRect = {
    minX: FOREST_SLUICE_GATE_POS.x - 1.22,
    maxX: FOREST_SLUICE_GATE_POS.x + 1.22,
    minZ: FOREST_SLUICE_GATE_POS.z - 0.78,
    maxZ: FOREST_SLUICE_GATE_POS.z + 0.75,
  };
  const sluiceOpenPillars: ObstacleRect[] = [
    {
      minX: FOREST_SLUICE_GATE_POS.x - 1.24,
      maxX: FOREST_SLUICE_GATE_POS.x - 0.72,
      minZ: FOREST_SLUICE_GATE_POS.z - 0.58,
      maxZ: FOREST_SLUICE_GATE_POS.z + 0.42,
    },
    {
      minX: FOREST_SLUICE_GATE_POS.x + 0.72,
      maxX: FOREST_SLUICE_GATE_POS.x + 1.24,
      minZ: FOREST_SLUICE_GATE_POS.z - 0.58,
      maxZ: FOREST_SLUICE_GATE_POS.z + 0.42,
    },
    {
      minX: FOREST_SLUICE_GATE_POS.x - 1.24,
      maxX: FOREST_SLUICE_GATE_POS.x + 1.24,
      minZ: FOREST_SLUICE_GATE_POS.z - 0.96,
      maxZ: FOREST_SLUICE_GATE_POS.z - 0.42,
    },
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
    gatePanel.position.x = 1.38 * eased;
    wheelGroup.position.x = 1.38 * eased;
    wheelGroup.rotation.z = -Math.PI * 2.25 * eased;
  };

  const applyForestChestPose = (p: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), 3);
    chestLidPivot.rotation.x = -1.72 * eased;
  };

  const gridSpec: GridSpec = {
    originX: -4.0,
    originZ: 1.0,
    cols: 8,
    rows: 6,
    cellSize: 1.0,
    elevation: 0.0,
  };

  return {
    group,
    platformMesh: westMainFloor,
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
    syncWorldState({ forestSluiceOpened, forestHiddenChestOpened }) {
      const wantSluiceOpen = Boolean(forestSluiceOpened);
      if (!sluiceSyncedOnce) {
        sluiceSyncedOnce = true;
        sluiceOpened = wantSluiceOpen;
        sluiceOpenProgress = wantSluiceOpen ? 1 : 0;
        applySluiceGatePose(sluiceOpenProgress);
        rebuildSluiceObstacles();
      } else if (wantSluiceOpen !== sluiceOpened) {
        sluiceOpened = wantSluiceOpen;
        rebuildSluiceObstacles();
      }

      const wantChestOpen = Boolean(forestHiddenChestOpened);
      if (!forestChestSyncedOnce) {
        forestChestSyncedOnce = true;
        forestChestOpened = wantChestOpen;
        forestChestOpenProgress = wantChestOpen ? 1 : 0;
        applyForestChestPose(forestChestOpenProgress);
      } else if (wantChestOpen !== forestChestOpened) {
        forestChestOpened = wantChestOpen;
      }
    },
    getElevation: getForestElevation,
    platformBounds: {
      minX: FOREST_WALK_BOUNDS.minX,
      maxX: FOREST_WALK_BOUNDS.maxX,
      minZ: FOREST_WALK_BOUNDS.minZ,
      maxZ: FOREST_WALK_BOUNDS.maxZ,
      platformEdgeZ: 16.8,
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

      const targetChest = forestChestOpened ? 1 : 0;
      if (Math.abs(forestChestOpenProgress - targetChest) > 0.001) {
        const dir = targetChest > forestChestOpenProgress ? 1 : -1;
        forestChestOpenProgress = THREE.MathUtils.clamp(
          forestChestOpenProgress + dir * stepDt * 1.85,
          0,
          1,
        );
        applyForestChestPose(forestChestOpenProgress);
      }

      // Gentle creek flow UV scroll (+Z downstream)
      forestTex.forestCreekWater.offset.y = (forestTex.forestCreekWater.offset.y - stepDt * 0.22) % 1;

      backdrop.update(elapsed, camera, wind, stepDt);
      pixelTrees.update(elapsed, wind, stepDt);
      for (const eff of atmosphereEffects) {
        eff.update(elapsed, stepDt, camera, weatherState);
      }

      // Breathing wind-swayed deep canopy umbra patches
      for (let i = 0; i < canopyShadeSpots.length; i++) {
        const sp = canopyShadeSpots[i];
        const drift = Math.sin(breezePhase * 1.2 + sp.phase) * 0.14 * swayMul;
        const pulse = 1 + Math.sin(elapsed * 0.85 + sp.phase) * 0.025;
        swayDummy.position.set(
          sp.x + UNIFIED_WIND.dirX * drift,
          sp.y,
          sp.z + UNIFIED_WIND.dirZ * drift,
        );
        swayDummy.rotation.set(0, 0, 0);
        swayDummy.scale.set(sp.rx * pulse, 1, sp.rz * pulse);
        swayDummy.updateMatrix();
        canopyShadeInst.setMatrixAt(i, swayDummy.matrix);
      }
      canopyShadeInst.instanceMatrix.needsUpdate = true;

      // Ground-hugging low woodland mist ribbons drifting along UNIFIED_WIND
      const mistDriftMul = 0.75 + 0.35 * wind;
      for (let i = 0; i < mistRibbonStates.length; i++) {
        const m = mistRibbonStates[i];
        m.x = wrapRange(m.x + UNIFIED_WIND.dirX * m.speed * mistDriftMul * stepDt, -20.5, 20.5);
        const bobY = Math.sin(elapsed * 0.8 + m.phase) * 0.06;
        const stretch = 1 + Math.sin(elapsed * 0.55 + m.phase) * 0.08;
        swayDummy.position.set(m.x, m.baseY + bobY, m.z);
        if (camera) {
          swayDummy.rotation.set(
            0,
            Math.atan2(camera.position.x - m.x, camera.position.z - m.z) * 0.35,
            0,
          );
        } else {
          swayDummy.rotation.set(0, 0, 0);
        }
        swayDummy.scale.set(m.w * stretch, m.h, 1);
        swayDummy.updateMatrix();
        mistInst.setMatrixAt(i, swayDummy.matrix);
      }
      mistInst.instanceMatrix.needsUpdate = true;

      // Luminescent woodland pollen motes drifting gently along UNIFIED_WIND
      for (let i = 0; i < pollenStates.length; i++) {
        const p = pollenStates[i];
        p.x = wrapRange(
          p.x + UNIFIED_WIND.dirX * p.speed * mistDriftMul * stepDt,
          p.minX,
          p.maxX,
        );
        p.z = wrapRange(
          p.z + UNIFIED_WIND.dirZ * p.speed * 0.65 * mistDriftMul * stepDt,
          p.minZ,
          p.maxZ,
        );
        const py = p.baseY + Math.sin(elapsed * 1.45 + p.phase) * 0.16;
        const pulse = p.scale * (0.86 + Math.sin(elapsed * 2.2 + p.phase) * 0.16);
        swayDummy.position.set(p.x, py, p.z);
        if (camera) {
          swayDummy.rotation.set(
            0,
            Math.atan2(camera.position.x - p.x, camera.position.z - p.z),
            0,
          );
        } else {
          swayDummy.rotation.set(0, 0, 0);
        }
        swayDummy.scale.setScalar(pulse);
        swayDummy.updateMatrix();
        pollenInst.setMatrixAt(i, swayDummy.matrix);
      }
      pollenInst.instanceMatrix.needsUpdate = true;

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

      // Update 5 wandering woodland enemy groups along patrol waypoints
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
  worldWidth: FOREST_WORLD_WIDTH,
  worldDepth: FOREST_WORLD_DEPTH,
  hasTacticalMode: false,
  atmosphere: {
    backgroundColor: FOREST_SKY_TOP_HEX,
    fogColor: FOREST_SKY_TOP_HEX,
    fogDensity: 0,
    fogMode: 'none',
    hemiSkyColor: '#d9eef7',
    hemiGroundColor: '#5f7a55',
    hemiIntensity: 1.14,
    dirColor: '#fff2d2',
    dirIntensity: 1.96,
    dirPosition: [-14, 24, 15],
    fillColor: '#bcdce8',
    fillIntensity: 0.38,
    fillPosition: [10, 8, 18],
    pointLightColor: '#ffe0a8',
    pointLightIntensity: 0.0,
    pointLightDistance: 1,
    particleMode: 'none',
    shadowExtent: 24.5,
    particleBounds: {
      minX: -20.5,
      maxX: 20.5,
      minZ: -15.5,
      maxZ: 15.5,
      minY: 0.3,
      maxY: 4.8,
    },
    bloomStrength: 0.12,
    bloomThreshold: 1.08,
    vignetteStrength: 0.14,
    tiltShiftMaxBlur: 0,
  },
  exploreSpawn: { x: -17.6, z: 0.8 },
  tacticalStage: TOWN_PLAZA_STAGE,
  tacticalZones: [],
  buildDiorama: buildForestDiorama,
};
