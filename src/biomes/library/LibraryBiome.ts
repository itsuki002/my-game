import * as THREE from 'three';
import { DEFAULT_LIBRARY_STAGE } from '../../logic/TacticalEngine';
import { applyOccluderCutout } from '../../render/OccluderCutout';
import { clonePixelTexture, type PixelTextures } from '../../render/PixelTextureGen';
import type { GridSpec, ObstacleRect } from '../../render/StationDiorama';
import type { BiomeDefinition, BiomeDioramaResult } from '../BiomeTypes';
import { generateLibraryTextures } from './LibraryTextures';

export const LIBRARY_STAGE = DEFAULT_LIBRARY_STAGE;

function makeBoxMaterials(
  baseTex: THREE.CanvasTexture,
  w: number,
  h: number,
  d: number,
  density: number,
  roughness: number,
  metalness: number,
  trackedTextures: THREE.Texture[],
  trackedMaterials: THREE.Material[],
): THREE.MeshStandardMaterial[] {
  const specs: Array<[number, number]> = [
    [d * density, h * density],
    [d * density, h * density],
    [w * density, d * density],
    [w * density, d * density],
    [w * density, h * density],
    [w * density, h * density],
  ];
  return specs.map(([rx, ry]) => {
    const map = clonePixelTexture(baseTex, rx, ry);
    trackedTextures.push(map);
    const mat = new THREE.MeshStandardMaterial({ map, roughness, metalness });
    trackedMaterials.push(mat);
    return mat;
  });
}

function makeSolidMat(
  color: string,
  roughness: number,
  metalness: number,
  trackedMaterials: THREE.Material[],
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  trackedMaterials.push(mat);
  return mat;
}

function buildBookshelfUnit(
  width: number,
  height: number,
  depth: number,
  shelfTex: THREE.CanvasTexture,
  woodFrameMat: THREE.MeshStandardMaterial,
  darkTrimMat: THREE.MeshStandardMaterial,
  trackedTextures: THREE.Texture[],
  trackedMaterials: THREE.Material[],
): THREE.Group {
  const unit = new THREE.Group();

  // Solid mahogany carcass
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), woodFrameMat);
  body.position.y = height / 2;
  unit.add(body);

  // Crisp front bookcase face (+Z)
  const frontTex = clonePixelTexture(shelfTex, Math.max(1, Math.round(width / 1.0)), 1.5);
  trackedTextures.push(frontTex);
  const frontMat = applyOccluderCutout(
    new THREE.MeshStandardMaterial({
      map: frontTex,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  trackedMaterials.push(frontMat);

  const booksPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.14, height - 0.24),
    frontMat,
  );
  booksPlane.position.set(0, height / 2 - 0.02, depth / 2 + 0.008);
  unit.add(booksPlane);

  // Top cornice molding cap
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.12, 0.11, depth + 0.12),
    darkTrimMat,
  );
  cornice.position.set(0, height + 0.05, 0.02);
  unit.add(cornice);

  // Base plinth molding
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.06, 0.12, depth + 0.06),
    darkTrimMat,
  );
  plinth.position.set(0, 0.06, 0.01);
  unit.add(plinth);

  return unit;
}

function buildBookStack(
  x: number,
  z: number,
  rotationY: number,
  colors: string[],
  trackedMaterials: THREE.Material[],
): THREE.Group {
  const stack = new THREE.Group();
  stack.position.set(x, 0, z);
  stack.rotation.y = rotationY;

  let curY = 0;
  for (let i = 0; i < colors.length; i++) {
    const bw = 0.28 - i * 0.022;
    const bh = 0.065;
    const bd = 0.22 - i * 0.016;
    const coverMat = makeSolidMat(colors[i], 0.76, 0.05, trackedMaterials);
    const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), coverMat);
    book.position.set((i % 2 === 0 ? 1 : -1) * 0.012, curY + bh / 2, 0);
    book.rotation.y = (i - 1) * 0.18;
    stack.add(book);
    curY += bh;
  }

  return stack;
}

function buildLibraryDiorama(sharedTextures: PixelTextures): BiomeDioramaResult {
  const libTex = generateLibraryTextures();
  const group = new THREE.Group();
  const trackedTextures: THREE.Texture[] = [];
  const trackedMaterials: THREE.Material[] = [];

  const walnutMat = makeSolidMat('#3d2618', 0.62, 0.06, trackedMaterials);
  const darkWoodMat = makeSolidMat('#2b1a10', 0.66, 0.08, trackedMaterials);
  const brassMat = makeSolidMat('#c99d4e', 0.34, 0.78, trackedMaterials);
  const greenGlassMat = new THREE.MeshStandardMaterial({
    color: '#2e6e58',
    emissive: new THREE.Color('#255c47'),
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.2,
  });
  const baseBottomMat = makeSolidMat('#1a1618', 0.95, 0.0, trackedMaterials);
  const leatherBlotterMat = makeSolidMat('#22453b', 0.72, 0.05, trackedMaterials);
  const paperMat = makeSolidMat('#dfd2b8', 0.85, 0.0, trackedMaterials);
  trackedMaterials.push(greenGlassMat);

  // 1. Main Walnut Wooden Floor (8 x 6 x 0.6, top at Y = 0.0)
  const floorMats = makeBoxMaterials(
    libTex.libraryFloor,
    8.0,
    0.6,
    6.0,
    1.0,
    0.55,
    0.08,
    trackedTextures,
    trackedMaterials,
  );
  const platform = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.6, 6.0), floorMats);
  platform.position.set(0, -0.3, -0.8);
  group.add(platform);

  // 2. Inset Cutaway Foundation Base (7.6 x 5.6 x 1.0)
  const baseSideMatX = clonePixelTexture(libTex.libraryBase, 4.5, 1.0);
  const baseSideMatZ = clonePixelTexture(libTex.libraryBase, 6.0, 1.0);
  trackedTextures.push(baseSideMatX, baseSideMatZ);
  const sideMatX = new THREE.MeshStandardMaterial({ map: baseSideMatX, roughness: 0.92, metalness: 0.02 });
  const sideMatZ = new THREE.MeshStandardMaterial({ map: baseSideMatZ, roughness: 0.92, metalness: 0.02 });
  trackedMaterials.push(sideMatX, sideMatZ);
  const lowerBase = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.0, 5.6), [
    sideMatX,
    sideMatX,
    baseBottomMat,
    baseBottomMat,
    sideMatZ,
    sideMatZ,
  ]);
  lowerBase.position.set(0, -1.1, -0.8);
  group.add(lowerBase);

  // 3. Vintage Burgundy Carpet centered on the reading hall floor
  const carpetMat = new THREE.MeshStandardMaterial({
    map: libTex.carpetTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  trackedMaterials.push(carpetMat);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.4), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0.05, 0.004, -0.3);
  carpet.userData.noCastShadow = true;
  group.add(carpet);

  // 4. L-Shaped Towering Bookshelves (along back -Z and left -X walls; dedicated cutout materials)
  const shelfWalnutMat = applyOccluderCutout(makeSolidMat('#3d2618', 0.62, 0.06, trackedMaterials));
  const shelfDarkWoodMat = applyOccluderCutout(makeSolidMat('#2b1a10', 0.66, 0.08, trackedMaterials));

  const backShelfLeft = buildBookshelfUnit(2.0, 2.25, 0.56, libTex.bookshelfTex, shelfWalnutMat, shelfDarkWoodMat, trackedTextures, trackedMaterials);
  backShelfLeft.position.set(-2.92, 0, -3.4);
  group.add(backShelfLeft);

  const backShelfCenter = buildBookshelfUnit(2.0, 2.38, 0.56, libTex.bookshelfTex, shelfWalnutMat, shelfDarkWoodMat, trackedTextures, trackedMaterials);
  backShelfCenter.position.set(-0.92, 0, -3.4);
  group.add(backShelfCenter);

  const backShelfRight = buildBookshelfUnit(1.9, 2.25, 0.56, libTex.bookshelfTex, shelfWalnutMat, shelfDarkWoodMat, trackedTextures, trackedMaterials);
  backShelfRight.position.set(1.03, 0, -3.4);
  group.add(backShelfRight);

  const leftShelfBack = buildBookshelfUnit(1.75, 2.18, 0.54, libTex.bookshelfTex, shelfWalnutMat, shelfDarkWoodMat, trackedTextures, trackedMaterials);
  leftShelfBack.rotation.y = Math.PI * 0.5;
  leftShelfBack.position.set(-3.62, 0, -2.18);
  group.add(leftShelfBack);

  const leftShelfFront = buildBookshelfUnit(1.62, 2.08, 0.54, libTex.bookshelfTex, shelfWalnutMat, shelfDarkWoodMat, trackedTextures, trackedMaterials);
  leftShelfFront.rotation.y = Math.PI * 0.5;
  leftShelfFront.position.set(-3.62, 0, -0.45);
  group.add(leftShelfFront);

  // Low wainscot edge wall backing right rear corner behind return door
  const rightRearWall = new THREE.Mesh(new THREE.BoxGeometry(1.98, 2.02, 0.2), shelfDarkWoodMat);
  rightRearWall.position.set(2.96, 1.01, -3.58);
  group.add(rightRearWall);

  // 5. Leaning Wooden Ladder against back-left bookshelf
  const ladder = new THREE.Group();
  ladder.position.set(-1.72, 0, -2.76);
  ladder.rotation.x = -0.22;
  for (const sx of [-0.18, 0.18]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 2.18, 0.055), walnutMat);
    rail.position.set(sx, 1.08, 0);
    ladder.add(rail);
  }
  for (let i = 0; i < 6; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.036, 0.045), darkWoodMat);
    rung.position.set(0, 0.28 + i * 0.31, 0);
    ladder.add(rung);
  }
  group.add(ladder);

  // 6. Reading Table & Brass/Emerald Banker's Lamp (aligned with obstacle cells 5,2 & 5,3)
  const table = new THREE.Group();
  table.position.set(1.5, 0, -0.8);

  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 1.88), walnutMat);
  tableTop.position.y = 0.68;
  table.add(tableTop);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 1.72), darkWoodMat);
  apron.position.y = 0.6;
  table.add(apron);

  for (const [lx, lz] of [
    [-0.4, -0.78],
    [0.4, -0.78],
    [-0.4, 0.78],
    [0.4, 0.78],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.08), darkWoodMat);
    leg.position.set(lx, 0.32, lz);
    table.add(leg);
  }

  // Green leather blotter + tiny open book
  const blotter = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.012, 0.92), leatherBlotterMat);
  blotter.position.set(0.0, 0.726, 0.1);
  table.add(blotter);

  const openBookCover = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.02, 0.24),
    makeSolidMat('#70292f', 0.75, 0.05, trackedMaterials),
  );
  openBookCover.position.set(0.04, 0.736, 0.34);
  openBookCover.rotation.y = -0.2;
  table.add(openBookCover);

  const openPages = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.025, 0.21), paperMat);
  openPages.position.set(0.04, 0.746, 0.34);
  openPages.rotation.y = -0.2;
  table.add(openPages);

  // Vintage Banker's Lamp on table
  const lampBase = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.036, 0.2), brassMat);
  lampBase.position.set(-0.08, 0.74, -0.35);
  table.add(lampBase);

  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.32, 8), brassMat);
  lampStem.position.set(-0.08, 0.91, -0.35);
  table.add(lampStem);

  const lampShade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.16), greenGlassMat);
  lampShade.position.set(-0.08, 1.07, -0.35);
  table.add(lampShade);

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe5aa',
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 2.15,
    roughness: 0.2,
  });
  trackedMaterials.push(lampBulbMat);
  const lampBulb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.09), lampBulbMat);
  lampBulb.position.set(-0.08, 1.01, -0.35);
  lampBulb.userData.noCastShadow = true;
  table.add(lampBulb);

  group.add(table);

  // 7. Center Bookshelf Brass Wall Sconce
  const sconceBracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.26), brassMat);
  sconceBracket.position.set(-0.4, 1.72, -3.02);
  group.add(sconceBracket);

  const sconceBulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe6ad',
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  trackedMaterials.push(sconceBulbMat);
  const sconceBulb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), sconceBulbMat);
  sconceBulb.position.set(-0.4, 1.62, -2.92);
  sconceBulb.userData.noCastShadow = true;
  group.add(sconceBulb);

  // 8. Return Anchor Door 「归途旧门」 at back-right (col 6, row 0)
  const doorGroup = new THREE.Group();
  doorGroup.position.set(2.55, 0, -3.45);

  const doorPanelMat = new THREE.MeshStandardMaterial({
    map: libTex.doorWoodTex,
    emissive: new THREE.Color('#ffcf82'),
    emissiveMap: libTex.doorWoodTex,
    emissiveIntensity: 0.36,
    roughness: 0.65,
    metalness: 0.08,
  });
  trackedMaterials.push(doorPanelMat);

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.78, 0.14), darkWoodMat);
  doorFrame.position.y = 0.89;
  doorGroup.add(doorFrame);

  const doorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.56), doorPanelMat);
  doorFace.position.set(0, 0.8, 0.075);
  doorGroup.add(doorFace);

  const doorStep = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.06, 0.28), walnutMat);
  doorStep.position.set(0, 0.03, 0.16);
  doorGroup.add(doorStep);

  // Overhead brass anchor lantern
  const doorLampHood = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.22), brassMat);
  doorLampHood.position.set(0, 1.88, 0.22);
  doorGroup.add(doorLampHood);

  const doorLampBulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe5aa',
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 1.95,
    roughness: 0.2,
  });
  trackedMaterials.push(doorLampBulbMat);
  const doorLampBulb = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), doorLampBulbMat);
  doorLampBulb.position.set(0, 1.78, 0.22);
  doorLampBulb.userData.noCastShadow = true;
  doorGroup.add(doorLampBulb);

  group.add(doorGroup);

  const portalHitMeshes: THREE.Object3D[] = [doorFrame, doorFace, doorLampHood];

  // 9. Scattered Miniature Book Stacks
  group.add(buildBookStack(-3.1, 1.58, 0.35, ['#8c3034', '#385c45', '#c9b38c'], trackedMaterials));
  group.add(buildBookStack(-2.85, -2.58, -0.22, ['#32556b', '#a67a3c'], trackedMaterials));
  group.add(buildBookStack(2.26, -1.6, 0.45, ['#5c3954', '#8c3034', '#d4b068'], trackedMaterials));

  // 10. Unfocused Anomaly Anchor on open right-front floor tile (7, 4) -> (3.5, 0, +0.7)
  const anomalyPos = new THREE.Vector3(3.5, 0, 0.7);
  const anomalyGroup = new THREE.Group();
  anomalyGroup.position.copy(anomalyPos);

  const anomalyCoreMat = new THREE.MeshStandardMaterial({
    color: '#ffe0a3',
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.74,
    flatShading: true,
  });
  trackedMaterials.push(anomalyCoreMat);
  const anomalyCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), anomalyCoreMat);
  anomalyCore.scale.set(0.82, 1.35, 0.82);
  anomalyCore.position.y = 0.56;
  anomalyCore.userData.noCastShadow = true;
  anomalyGroup.add(anomalyCore);

  const anomalyWireGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.24, 0));
  const anomalyWireMat = new THREE.LineBasicMaterial({
    color: '#88d4e8',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  trackedMaterials.push(anomalyWireMat);
  const anomalyWire = new THREE.LineSegments(anomalyWireGeo, anomalyWireMat);
  anomalyWire.scale.set(0.95, 1.25, 0.95);
  anomalyWire.position.y = 0.56;
  anomalyGroup.add(anomalyWire);

  const anomalyHaloMat = new THREE.MeshBasicMaterial({
    map: sharedTextures.anomalyRune,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  trackedMaterials.push(anomalyHaloMat);
  const anomalyHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), anomalyHaloMat);
  anomalyHalo.rotation.x = -Math.PI / 2;
  anomalyHalo.position.y = 0.01;
  anomalyHalo.userData.noCastShadow = true;
  anomalyGroup.add(anomalyHalo);

  group.add(anomalyGroup);

  // Enforce shadow flags across all meshes
  const trackedGeometries = new Set<THREE.BufferGeometry>();
  trackedGeometries.add(anomalyWireGeo);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      trackedGeometries.add(obj.geometry);
      obj.receiveShadow = obj !== anomalyCore && obj !== anomalyHalo;
      obj.castShadow = !obj.userData.noCastShadow;
    }
  });

  const gridSpec: GridSpec = {
    originX: -4.0,
    originZ: -3.8,
    cols: 8,
    rows: 6,
    cellSize: 1.0,
  };

  const obstacles: ObstacleRect[] = [
    { minX: -3.95, maxX: 3.15, minZ: -3.75, maxZ: -3.02 }, // Back bookshelves & return door
    { minX: -3.95, maxX: -3.28, minZ: -3.05, maxZ: 0.36 }, // Left bookshelves
    { minX: 0.94, maxX: 2.08, minZ: -1.78, maxZ: 0.18 }, // Reading table
  ];

  return {
    group,
    platformMesh: platform,
    gridSpec,
    obstacles,
    lampLightPositions: [
      new THREE.Vector3(1.42, 0.96, -1.15), // Desk banker's lamp
      new THREE.Vector3(-0.4, 1.56, -2.72), // Back bookshelf sconce
      new THREE.Vector3(2.55, 1.66, -2.92), // Return door lantern
    ],
    emissiveBulbs: [lampBulbMat, sconceBulbMat, doorLampBulbMat],
    portal: {
      targetBiomeId: 'station',
      label: '返回：失焦站台',
      position: new THREE.Vector3(2.55, 0, -2.75),
      interactRadius: 1.65,
      hitMeshes: portalHitMeshes,
    },
    anomalyPosition: anomalyPos.clone(),
    platformBounds: {
      minX: -4.0,
      maxX: 4.0,
      minZ: -3.8,
      maxZ: 2.2,
      platformEdgeZ: 2.2,
      platformTopY: 0.0,
      trackTopY: 0.0,
    },
    update(elapsed: number) {
      const bob = Math.sin(elapsed * 1.8) * 0.055;
      anomalyCore.position.y = 0.56 + bob;
      anomalyCore.rotation.y = elapsed * 0.68;
      anomalyWire.position.y = 0.56 + bob;
      anomalyWire.rotation.y = -elapsed * 0.48;
      anomalyWire.rotation.x = Math.sin(elapsed * 0.85) * 0.14;
      anomalyHaloMat.opacity = 0.46 + Math.sin(elapsed * 1.8) * 0.08;
      anomalyHalo.rotation.z = elapsed * 0.15;
    },
    dispose() {
      for (const geo of trackedGeometries) geo.dispose();
      for (const mat of trackedMaterials) mat.dispose();
      for (const tex of trackedTextures) tex.dispose();
      libTex.dispose();
    },
  };
}

export const libraryBiome: BiomeDefinition = {
  id: 'library',
  name: '静默书库',
  atmosphere: {
    backgroundColor: '#131d21',
    fogColor: '#131d21',
    fogDensity: 0.03,
    hemiSkyColor: '#3e5c63',
    hemiGroundColor: '#211b18',
    hemiIntensity: 0.72,
    dirColor: '#699199',
    dirIntensity: 0.5,
    dirPosition: [7, 12, -6],
    fillColor: '#5d757a',
    fillIntensity: 0.24,
    fillPosition: [-3, 5, 14],
    pointLightColor: '#ff9d3b',
    pointLightIntensity: 3.4,
    pointLightDistance: 10,
    particleMode: 'golden_dust',
  },
  exploreSpawn: { x: -0.5, z: 0.7 },
  tacticalStage: LIBRARY_STAGE,
  buildDiorama: buildLibraryDiorama,
};
