import * as THREE from 'three';
import { applyOccluderCutout } from './OccluderCutout';
import { clonePixelTexture, type PixelTextures } from './PixelTextureGen';

export interface ObstacleRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GridSpec {
  originX: number;
  originZ: number;
  cols: number;
  rows: number;
  cellSize: number;
  elevation?: number;
}

export interface DioramaResult {
  group: THREE.Group;
  platformMesh: THREE.Mesh;
  gridSpec: GridSpec;
  obstacles: ObstacleRect[];
  lampLightPositions: THREE.Vector3[];
  emissiveBulbs: THREE.MeshStandardMaterial[];
  portal: {
    targetBiomeId:
      | 'town'
      | 'meadow'
      | 'north_city'
      | 'wild_forest'
      | 'sluice_dungeon'
      | 'station'
      | 'library';
    portalId?: string;
    exitDirection?: { x: number; z: number };
    label: string;
    position: THREE.Vector3;
    interactRadius: number;
    hitMeshes: THREE.Object3D[];
  };
  anomalyPosition: THREE.Vector3;
  platformBounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    platformEdgeZ: number;
    platformTopY: number;
    trackTopY: number;
  };
  update: (elapsed: number, camera?: THREE.Camera, dt?: number) => void;
  dispose: () => void;
}

/** Create a BoxGeometry material array whose UV repeats match world-unit dimensions. */
function makeBoxStoneMaterials(
  baseTexture: THREE.CanvasTexture,
  width: number,
  height: number,
  depth: number,
  density: number,
  roughness: number,
  metalness: number,
  trackedTextures: THREE.Texture[],
  trackedMaterials: THREE.Material[],
): THREE.MeshStandardMaterial[] {
  const specs: Array<[number, number]> = [
    [depth * density, height * density], // +X
    [depth * density, height * density], // -X
    [width * density, depth * density], // +Y
    [width * density, depth * density], // -Y
    [width * density, height * density], // +Z
    [width * density, height * density], // -Z
  ];
  return specs.map(([rx, ry]) => {
    const map = clonePixelTexture(baseTexture, rx, ry);
    trackedTextures.push(map);
    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness,
      metalness,
    });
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

function makeTexturedMat(
  baseTexture: THREE.CanvasTexture,
  rx: number,
  ry: number,
  roughness: number,
  metalness: number,
  trackedTextures: THREE.Texture[],
  trackedMaterials: THREE.Material[],
): THREE.MeshStandardMaterial {
  const map = clonePixelTexture(baseTexture, rx, ry);
  trackedTextures.push(map);
  const mat = new THREE.MeshStandardMaterial({ map, roughness, metalness });
  trackedMaterials.push(mat);
  return mat;
}

function buildStreetlamp(
  ironMat: THREE.MeshStandardMaterial,
  bulbMat: THREE.MeshStandardMaterial,
  position: THREE.Vector3,
  rotationY: number,
): { group: THREE.Group; lightWorldPos: THREE.Vector3 } {
  const lamp = new THREE.Group();
  lamp.position.copy(position);
  lamp.rotation.y = rotationY;

  // Stepped square plinth base
  const plinthBottom = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), ironMat);
  plinthBottom.position.y = 0.04;
  lamp.add(plinthBottom);

  const plinthMid = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.2), ironMat);
  plinthMid.position.y = 0.15;
  lamp.add(plinthMid);

  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.12, 8), ironMat);
  baseFlange.position.y = 0.28;
  lamp.add(baseFlange);

  // Tapered main post
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.056, 1.72, 8), ironMat);
  post.position.y = 1.2;
  lamp.add(post);

  // Decorative collar rings
  const collarHeights = [0.65, 1.38, 2.02];
  for (const cy of collarHeights) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.045, 8), ironMat);
    collar.position.y = cy;
    lamp.add(collar);
  }

  // Post cap finial
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 8), ironMat);
  cap.position.y = 2.1;
  lamp.add(cap);

  // Cantilever arm extending along local +X
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.042, 0.042), ironMat);
  arm.position.set(0.23, 2.0, 0);
  lamp.add(arm);

  // Diagonal scroll brace beneath arm
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.028), ironMat);
  brace.position.set(0.14, 1.88, 0);
  brace.rotation.z = Math.PI * 0.24;
  lamp.add(brace);

  // Hanging lantern head at x = 0.44
  const lanternX = 0.44;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 6), ironMat);
  stem.position.set(lanternX, 1.95, 0);
  lamp.add(stem);

  // Pyramidal hood
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.12, 4), ironMat);
  hood.rotation.y = Math.PI * 0.25;
  hood.position.set(lanternX, 1.88, 0);
  lamp.add(hood);

  const hoodRim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.026, 0.24), ironMat);
  hoodRim.position.set(lanternX, 1.82, 0);
  lamp.add(hoodRim);

  // Four thin corner struts (leaving bottom and sides open so PointLight casts freely)
  const strutGeo = new THREE.BoxGeometry(0.016, 0.2, 0.016);
  const strutOffsets: Array<[number, number]> = [
    [-0.095, -0.095],
    [0.095, -0.095],
    [-0.095, 0.095],
    [0.095, 0.095],
  ];
  for (const [ox, oz] of strutOffsets) {
    const strut = new THREE.Mesh(strutGeo, ironMat);
    strut.position.set(lanternX + ox, 1.72, oz);
    lamp.add(strut);
  }

  // Thin open lower collar rim
  const lowerFrameThickness = 0.016;
  const lowerBars: Array<[number, number, number, number]> = [
    [0.2, lowerFrameThickness, 0, -0.095],
    [0.2, lowerFrameThickness, 0, 0.095],
    [lowerFrameThickness, 0.2, -0.095, 0],
    [lowerFrameThickness, 0.2, 0.095, 0],
  ];
  for (const [bw, bd, bx, bz] of lowerBars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.018, bd), ironMat);
    bar.position.set(lanternX + bx, 1.63, bz);
    lamp.add(bar);
  }

  // Glowing inner filament/bulb core (never casts shadow so it does not block its PointLight)
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.11), bulbMat);
  bulb.position.set(lanternX, 1.73, 0);
  bulb.userData.noCastShadow = true;
  lamp.add(bulb);

  lamp.updateMatrixWorld(true);
  // PointLight sits slightly below open lantern bottom so light pools brightly on the stone
  const lightWorldPos = new THREE.Vector3(lanternX, 1.54, 0).applyMatrix4(lamp.matrixWorld);

  return { group: lamp, lightWorldPos };
}

function buildWaitingShelter(
  textures: PixelTextures,
  ironMat: THREE.MeshStandardMaterial,
  roofMat: THREE.MeshStandardMaterial,
  trackedTextures: THREE.Texture[],
  trackedMaterials: THREE.Material[],
): { group: THREE.Group; windowLightWorldPos: THREE.Vector3; windowEmissiveMat: THREE.MeshStandardMaterial } {
  const shelter = new THREE.Group();
  shelter.position.set(-1.65, 0, -2.15);

  const woodDeckMat = makeTexturedMat(textures.woodPlank, 1.1, 1.5, 0.74, 0.04, trackedTextures, trackedMaterials);
  const woodPostMat = applyOccluderCutout(
    makeTexturedMat(textures.woodPlank, 0.35, 1.4, 0.72, 0.05, trackedTextures, trackedMaterials),
  );
  const woodWallMat = applyOccluderCutout(
    makeTexturedMat(textures.woodPlank, 1.0, 1.35, 0.76, 0.04, trackedTextures, trackedMaterials),
  );
  const woodSideMat = applyOccluderCutout(
    makeTexturedMat(textures.woodPlank, 0.75, 0.75, 0.76, 0.04, trackedTextures, trackedMaterials),
  );
  const woodTrimMat = applyOccluderCutout(makeSolidMat('#3d261c', 0.72, 0.06, trackedMaterials));
  const shelterRoofMat = applyOccluderCutout(roofMat.clone());
  const shelterIronMat = applyOccluderCutout(ironMat.clone());
  trackedMaterials.push(shelterRoofMat, shelterIronMat);

  const w = 2.8;
  const d = 1.7;

  // Slightly raised timber deck platform (top at y = 0.06)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.06, d + 0.08), woodDeckMat);
  deck.position.y = 0.03;
  shelter.add(deck);

  // Corner timber posts (front taller than back for pitched roof)
  const postPositions: Array<[number, number, number]> = [
    [-w / 2 + 0.09, 1.94, d / 2 - 0.09],
    [w / 2 - 0.09, 1.94, d / 2 - 0.09],
    [-w / 2 + 0.09, 1.62, -d / 2 + 0.09],
    [w / 2 - 0.09, 1.62, -d / 2 + 0.09],
  ];
  for (const [px, topY, pz] of postPositions) {
    const h = topY - 0.06;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, h, 0.11), woodPostMat);
    post.position.set(px, 0.06 + h / 2, pz);
    shelter.add(post);

    // Dark iron post base shoe
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.09, 0.135), shelterIronMat);
    shoe.position.set(px, 0.105, pz);
    shelter.add(shoe);
  }

  // Front top lintel beam & side knee braces
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, 0.11), woodPostMat);
  frontBeam.position.set(0, 1.92, d / 2 - 0.09);
  shelter.add(frontBeam);

  for (const sign of [-1, 1]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.06), woodTrimMat);
    brace.position.set(sign * (w / 2 - 0.24), 1.76, d / 2 - 0.09);
    brace.rotation.z = sign * Math.PI * 0.25;
    shelter.add(brace);
  }

  // Back wall (wood planks)
  const backWallH = 1.6;
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, backWallH, 0.09), woodWallMat);
  backWall.position.set(0, 0.06 + backWallH / 2, -d / 2 + 0.09);
  shelter.add(backWall);

  // Back baseboard trim
  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.1, 0.12), woodTrimMat);
  baseboard.position.set(0, 0.11, -d / 2 + 0.09);
  shelter.add(baseboard);

  // Side half-height wainscoting walls + top beams
  for (const sign of [-1, 1]) {
    const sx = sign * (w / 2 - 0.09);
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, d - 0.22), woodSideMat);
    wainscot.position.set(sx, 0.42, 0);
    shelter.add(wainscot);

    const railCap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, d - 0.18), woodTrimMat);
    railCap.position.set(sx, 0.8, 0);
    shelter.add(railCap);

    // Upper angled side rafter supporting roof
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, d + 0.25), woodTrimMat);
    sideBeam.position.set(sx, 1.81, 0);
    sideBeam.rotation.x = Math.atan2(1.98 - 1.64, d);
    shelter.add(sideBeam);
  }

  // Warm glowing lattice window embedded on back wall facing +Z
  const winW = 1.02;
  const winH = 0.82;
  const winY = 1.08;
  const winZ = -d / 2 + 0.148;

  const windowEmissiveMat = applyOccluderCutout(
    new THREE.MeshStandardMaterial({
      map: textures.windowWarm,
      emissive: new THREE.Color('#ffaa44'),
      emissiveMap: textures.windowWarm,
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.05,
    }),
  );
  trackedMaterials.push(windowEmissiveMat);

  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), windowEmissiveMat);
  windowPane.position.set(0, winY, winZ);
  windowPane.userData.noCastShadow = true;
  shelter.add(windowPane);

  // Outer recessed wooden casing & sill around window
  const frameDepth = 0.06;
  const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.18, 0.065, frameDepth + 0.045), woodTrimMat);
  sill.position.set(0, winY - winH / 2 - 0.02, winZ + 0.015);
  shelter.add(sill);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.16, 0.06, frameDepth), woodTrimMat);
  lintel.position.set(0, winY + winH / 2 + 0.02, winZ + 0.005);
  shelter.add(lintel);

  for (const sign of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.06, winH + 0.04, frameDepth), woodTrimMat);
    jamb.position.set(sign * (winW / 2 + 0.02), winY, winZ + 0.005);
    shelter.add(jamb);
  }

  // Also show a tiny dark wooden rear shutter frame on outside of back wall (-Z)
  const rearWindowBack = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.14, winH + 0.14, 0.04), woodTrimMat);
  rearWindowBack.position.set(0, winY, -d / 2 + 0.04);
  shelter.add(rearWindowBack);

  // Pitched roof (higher in front +Z at ~2.02, sloping down to back -Z at ~1.66)
  const roofSlopeAngle = Math.atan2(2.02 - 1.66, d);
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 1.88, 0);
  roofGroup.rotation.x = roofSlopeAngle;

  const roofOverhangW = w + 0.56;
  const roofOverhangD = d + 0.62;

  const roofDeck = new THREE.Mesh(
    new THREE.BoxGeometry(roofOverhangW, 0.075, roofOverhangD),
    shelterRoofMat,
  );
  roofDeck.position.y = 0.06;
  roofGroup.add(roofDeck);

  // Standing-seam roof ridges for crisp miniature light catch
  const ridgeCount = 7;
  for (let i = 0; i < ridgeCount; i++) {
    const rx = -roofOverhangW / 2 + 0.16 + (i / (ridgeCount - 1)) * (roofOverhangW - 0.32);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.035, roofOverhangD + 0.02), shelterIronMat);
    ridge.position.set(rx, 0.105, 0);
    roofGroup.add(ridge);
  }

  // Exposed wooden rafters underneath eaves
  for (let i = 0; i < 5; i++) {
    const rx = -w / 2 + 0.12 + (i / 4) * (w - 0.24);
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, roofOverhangD - 0.12), woodTrimMat);
    rafter.position.set(rx, 0.0, 0);
    roofGroup.add(rafter);
  }

  // Front fascia board
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(roofOverhangW + 0.02, 0.08, 0.045), woodTrimMat);
  fascia.position.set(0, 0.035, roofOverhangD / 2);
  roofGroup.add(fascia);

  shelter.add(roofGroup);

  // Small weathered luggage trunk tucked by inner left post
  const trunkWoodMat = makeTexturedMat(textures.woodPlank, 0.8, 0.5, 0.72, 0.06, trackedTextures, trackedMaterials);
  const trunk = new THREE.Group();
  trunk.position.set(-0.92, 0.06, -0.25);
  trunk.rotation.y = 0.24;

  const trunkBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.26, 0.3), trunkWoodMat);
  trunkBody.position.y = 0.13;
  trunk.add(trunkBody);

  for (const sx of [-0.17, 0.17]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.275, 0.315), shelterIronMat);
    strap.position.set(sx, 0.13, 0);
    trunk.add(strap);
  }
  shelter.add(trunk);

  shelter.updateMatrixWorld(true);
  const windowLightWorldPos = new THREE.Vector3(0, winY, -d / 2 + 0.55).applyMatrix4(shelter.matrixWorld);

  return { group: shelter, windowLightWorldPos, windowEmissiveMat };
}

function buildBench(
  textures: PixelTextures,
  ironMat: THREE.MeshStandardMaterial,
  trackedTextures: THREE.Texture[],
  trackedMaterials: THREE.Material[],
): THREE.Group {
  const bench = new THREE.Group();
  bench.position.set(1.65, 0, -0.55);
  bench.rotation.y = 0.05;

  const slatMat = makeTexturedMat(textures.woodPlank, 1.5, 0.25, 0.74, 0.04, trackedTextures, trackedMaterials);
  const length = 1.45;

  // Cast-iron leg & armrest frames
  for (const sx of [-0.58, 0.58]) {
    const frontLeg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.055), ironMat);
    frontLeg.position.set(sx, 0.21, 0.19);
    bench.add(frontLeg);

    const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.84, 0.055), ironMat);
    backLeg.position.set(sx, 0.42, -0.19);
    backLeg.rotation.x = -0.14;
    bench.add(backLeg);

    const seatBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.048, 0.44), ironMat);
    seatBar.position.set(sx, 0.36, 0);
    bench.add(seatBar);

    const armRest = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.42), ironMat);
    armRest.position.set(sx, 0.54, 0.01);
    bench.add(armRest);

    const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.18, 0.042), ironMat);
    armPost.position.set(sx, 0.45, 0.19);
    bench.add(armPost);
  }

  // 3 seat slats
  for (const sz of [-0.12, 0.02, 0.16]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(length, 0.036, 0.105), slatMat);
    slat.position.set(0, 0.39, sz);
    bench.add(slat);
  }

  // 2 angled backrest slats
  const backSlat1 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.12, 0.036), slatMat);
  backSlat1.position.set(0, 0.6, -0.2);
  backSlat1.rotation.x = -0.14;
  bench.add(backSlat1);

  const backSlat2 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.12, 0.036), slatMat);
  backSlat2.position.set(0, 0.76, -0.225);
  backSlat2.rotation.x = -0.14;
  bench.add(backSlat2);

  return bench;
}

function buildStationSign(
  textures: PixelTextures,
  ironMat: THREE.MeshStandardMaterial,
  trackedMaterials: THREE.Material[],
): THREE.Group {
  const sign = new THREE.Group();
  sign.position.set(2.9, 0, -0.95);
  sign.rotation.y = -0.18;

  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.signFace,
    roughness: 0.45,
    metalness: 0.12,
  });
  trackedMaterials.push(faceMat);

  // Dual iron posts
  for (const sx of [-0.42, 0.42]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.38, 8), ironMat);
    post.position.set(sx, 0.69, 0);
    sign.add(post);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), ironMat);
    base.position.set(sx, 0.03, 0);
    sign.add(base);
  }

  // Frame casing
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.46, 0.065), ironMat);
  frame.position.set(0, 1.12, 0);
  sign.add(frame);

  // Tiny sloped rain hood cap over sign
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.04, 0.19), ironMat);
  hood.position.set(0, 1.375, 0.01);
  hood.rotation.x = 0.14;
  sign.add(hood);

  // Front & back enamel pixel faces
  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.39), faceMat);
  frontFace.position.set(0, 1.12, 0.036);
  sign.add(frontFace);

  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.39), faceMat);
  backFace.position.set(0, 1.12, -0.036);
  backFace.rotation.y = Math.PI;
  sign.add(backFace);

  return sign;
}

function buildRearRailing(ironMat: THREE.MeshStandardMaterial, woodRailMat: THREE.MeshStandardMaterial): THREE.Group {
  const railing = new THREE.Group();
  const startX = 0.15;
  const endX = 3.65;
  const z = -3.55;
  const height = 0.68;
  const span = endX - startX;

  const postCount = 5;
  for (let i = 0; i < postCount; i++) {
    const x = startX + (i / (postCount - 1)) * span;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, 0.06), ironMat);
    post.position.set(x, height / 2, z);
    railing.add(post);
  }

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(span + 0.08, 0.055, 0.08), woodRailMat);
  topRail.position.set((startX + endX) / 2, height, z);
  railing.add(topRail);

  const midBar = new THREE.Mesh(new THREE.BoxGeometry(span, 0.03, 0.03), ironMat);
  midBar.position.set((startX + endX) / 2, 0.36, z);
  railing.add(midBar);

  return railing;
}

function buildPuddleShape(points: Array<[number, number]>): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = (prev[0] + curr[0]) * 0.5;
    const midY = (prev[1] + curr[1]) * 0.5;
    shape.quadraticCurveTo(prev[0], prev[1], midX, midY);
  }
  const last = points[points.length - 1];
  const first = points[0];
  shape.quadraticCurveTo(last[0], last[1], first[0], first[1]);
  const geo = new THREE.ShapeGeometry(shape, 10);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function buildStationDiorama(textures: PixelTextures): DioramaResult {
  const group = new THREE.Group();
  const trackedTextures: THREE.Texture[] = [];
  const trackedMaterials: THREE.Material[] = [];

  // Shared materials
  const ironMat = makeSolidMat('#252830', 0.42, 0.65, trackedMaterials);
  const railMetalMat = makeSolidMat('#2a2d34', 0.3, 0.7, trackedMaterials);
  const roofMat = makeSolidMat('#2d313d', 0.55, 0.45, trackedMaterials);
  const bedrockBottomMat = makeSolidMat('#211f29', 0.95, 0.0, trackedMaterials);
  const woodRailMat = makeTexturedMat(textures.woodPlank, 2.2, 0.3, 0.74, 0.04, trackedTextures, trackedMaterials);
  const sleeperMat = makeTexturedMat(textures.woodPlank, 1.2, 0.35, 0.78, 0.04, trackedTextures, trackedMaterials);

  // 1. Main Stone Platform (8 x 6 x 0.6), top surface at Y = 0.0
  const platformMats = makeBoxStoneMaterials(
    textures.stoneTile,
    8.0,
    0.6,
    6.0,
    1.0,
    0.45,
    0.1,
    trackedTextures,
    trackedMaterials,
  );
  const platform = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.6, 6.0), platformMats);
  platform.position.set(0, -0.3, -0.8);
  group.add(platform);

  // Stone platform coping edge curb overhanging +Z slightly above track trench
  const copingMats = makeBoxStoneMaterials(
    textures.stoneTile,
    8.04,
    0.07,
    0.24,
    1.25,
    0.42,
    0.12,
    trackedTextures,
    trackedMaterials,
  );
  const coping = new THREE.Mesh(new THREE.BoxGeometry(8.04, 0.07, 0.24), copingMats);
  coping.position.set(0, -0.02, 2.16);
  group.add(coping);

  // 2. Lower Pedestal (7.6 x 5.6 x 1.0), inset cutaway earth cross-section
  const mainPedestalSides = [
    makeTexturedMat(textures.earthCrossSection, 4.5, 1.0, 0.92, 0.02, trackedTextures, trackedMaterials), // +X
    makeTexturedMat(textures.earthCrossSection, 4.5, 1.0, 0.92, 0.02, trackedTextures, trackedMaterials), // -X
    bedrockBottomMat, // +Y (hidden)
    bedrockBottomMat, // -Y
    makeTexturedMat(textures.earthCrossSection, 6.0, 1.0, 0.92, 0.02, trackedTextures, trackedMaterials), // +Z
    makeTexturedMat(textures.earthCrossSection, 6.0, 1.0, 0.92, 0.02, trackedTextures, trackedMaterials), // -Z
  ];
  const lowerPedestal = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.0, 5.6), mainPedestalSides);
  lowerPedestal.position.set(0, -1.1, -0.8);
  group.add(lowerPedestal);

  // 3. Track Trench along +Z front side (ballast top at Y = -0.5, 0.5 below platform)
  const ballastMats = [
    makeTexturedMat(textures.ballast, 2.2, 0.35, 0.9, 0.02, trackedTextures, trackedMaterials), // +X
    makeTexturedMat(textures.ballast, 2.2, 0.35, 0.9, 0.02, trackedTextures, trackedMaterials), // -X
    makeTexturedMat(textures.ballast, 8.0, 2.2, 0.88, 0.02, trackedTextures, trackedMaterials), // +Y
    bedrockBottomMat, // -Y
    makeTexturedMat(textures.ballast, 8.0, 0.35, 0.9, 0.02, trackedTextures, trackedMaterials), // +Z
    makeTexturedMat(textures.ballast, 8.0, 0.35, 0.9, 0.02, trackedTextures, trackedMaterials), // -Z
  ];
  const ballastBed = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.35, 2.2), ballastMats);
  ballastBed.position.set(0, -0.675, 3.3);
  group.add(ballastBed);

  // Continuous earth pedestal beneath track trench (bottom flush at Y = -1.6)
  const trackPedestalSides = [
    makeTexturedMat(textures.earthCrossSection, 1.8, 0.75, 0.92, 0.02, trackedTextures, trackedMaterials), // +X
    makeTexturedMat(textures.earthCrossSection, 1.8, 0.75, 0.92, 0.02, trackedTextures, trackedMaterials), // -X
    bedrockBottomMat,
    bedrockBottomMat,
    makeTexturedMat(textures.earthCrossSection, 6.0, 0.75, 0.92, 0.02, trackedTextures, trackedMaterials), // +Z
    makeTexturedMat(textures.earthCrossSection, 6.0, 0.75, 0.92, 0.02, trackedTextures, trackedMaterials), // -Z
  ];
  const trackPedestal = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.75, 2.2), trackPedestalSides);
  trackPedestal.position.set(0, -1.225, 3.1);
  group.add(trackPedestal);

  // 13 wooden sleepers across X in [-3.7, +3.7]
  const sleeperGeo = new THREE.BoxGeometry(0.22, 0.08, 1.48);
  const clipGeo = new THREE.BoxGeometry(0.055, 0.025, 0.14);
  const sleeperCount = 13;
  const railZs = [2.85, 3.75];
  for (let i = 0; i < sleeperCount; i++) {
    const t = i / (sleeperCount - 1);
    const sx = -3.7 + t * 7.4;
    const jitter = Math.sin(i * 2.13) * 0.008;

    const sleeper = new THREE.Mesh(sleeperGeo, sleeperMat);
    sleeper.position.set(sx, -0.46, 3.3);
    sleeper.rotation.y = jitter;
    group.add(sleeper);

    // Tiny iron sleeper tie clips under each rail
    for (const rz of railZs) {
      const clip = new THREE.Mesh(clipGeo, railMetalMat);
      clip.position.set(sx, -0.415, rz);
      group.add(clip);
    }
  }

  // Two steel rails along X in [-4.05, +4.05]
  const railLength = 8.1;
  const flangeGeo = new THREE.BoxGeometry(railLength, 0.025, 0.11);
  const webGeo = new THREE.BoxGeometry(railLength, 0.045, 0.04);
  const headGeo = new THREE.BoxGeometry(railLength, 0.03, 0.068);
  for (const rz of railZs) {
    const flange = new THREE.Mesh(flangeGeo, railMetalMat);
    flange.position.set(0, -0.4075, rz);
    group.add(flange);

    const web = new THREE.Mesh(webGeo, railMetalMat);
    web.position.set(0, -0.3725, rz);
    group.add(web);

    const head = new THREE.Mesh(headGeo, railMetalMat);
    head.position.set(0, -0.335, rz);
    group.add(head);
  }

  // 4. Two Vintage Wrought-Iron Streetlamps
  const bulbMatLeft = new THREE.MeshStandardMaterial({
    color: '#ffe4a8',
    emissive: new THREE.Color('#ffaa44'),
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.05,
  });
  const bulbMatRight = bulbMatLeft.clone();
  trackedMaterials.push(bulbMatLeft, bulbMatRight);

  const leftLamp = buildStreetlamp(ironMat, bulbMatLeft, new THREE.Vector3(-2.95, 0, 1.05), -0.32);
  const rightLamp = buildStreetlamp(ironMat, bulbMatRight, new THREE.Vector3(2.75, 0, 0.45), Math.PI - 0.25);
  group.add(leftLamp.group, rightLamp.group);

  // 5. Small Wooden Waiting Shelter
  const shelterResult = buildWaitingShelter(textures, ironMat, roofMat, trackedTextures, trackedMaterials);
  group.add(shelterResult.group);

  // 6. Wooden Bench & Miniature Station Sign (within right streetlamp warm glow)
  group.add(buildBench(textures, ironMat, trackedTextures, trackedMaterials));
  group.add(buildStationSign(textures, ironMat, trackedMaterials));

  // 7. Back-right minimalist railing silhouette
  group.add(buildRearRailing(ironMat, woodRailMat));

  // 8. Three Rainy-Night Puddles sitting 0.005 above stone platform
  const puddleMat = new THREE.MeshStandardMaterial({
    color: '#1a2030',
    roughness: 0.08,
    metalness: 0.3,
    opacity: 0.55,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  trackedMaterials.push(puddleMat);

  const puddleDefs: Array<{ pos: [number, number]; pts: Array<[number, number]> }> = [
    {
      pos: [-1.85, 0.95],
      pts: [
        [-0.78, -0.18],
        [-0.38, -0.46],
        [0.26, -0.4],
        [0.72, -0.12],
        [0.58, 0.32],
        [0.08, 0.48],
        [-0.56, 0.34],
      ],
    },
    {
      pos: [1.95, 0.7],
      pts: [
        [-0.64, -0.22],
        [-0.18, -0.48],
        [0.44, -0.34],
        [0.68, 0.08],
        [0.34, 0.44],
        [-0.32, 0.38],
        [-0.68, 0.14],
      ],
    },
    {
      pos: [-0.05, 1.3],
      pts: [
        [-0.54, -0.14],
        [-0.1, -0.32],
        [0.42, -0.24],
        [0.6, 0.06],
        [0.28, 0.28],
        [-0.28, 0.24],
      ],
    },
  ];
  for (const def of puddleDefs) {
    const puddle = new THREE.Mesh(buildPuddleShape(def.pts), puddleMat);
    puddle.position.set(def.pos[0], 0.005, def.pos[1]);
    puddle.userData.noCastShadow = true;
    group.add(puddle);
  }

  // 9. Unfocused Anomaly Anchor (subtle floating diamond beside station sign on tile 7,3)
  const anomalyPos = new THREE.Vector3(3.5, 0, -0.3);
  const anomalyGroup = new THREE.Group();
  anomalyGroup.position.copy(anomalyPos);

  const anomalyCoreMat = new THREE.MeshStandardMaterial({
    color: '#ffe0a3',
    emissive: new THREE.Color('#ffaa44'),
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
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
    map: textures.anomalyRune,
    transparent: true,
    opacity: 0.44,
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

  // 10. Old Wooden Anchor Door (leads to "静默书库") on left platform edge
  const doorGroup = new THREE.Group();
  doorGroup.position.set(-3.68, 0, -0.65);
  doorGroup.rotation.y = Math.PI * 0.5; // faces +X onto the stone platform

  const doorWoodMat = makeTexturedMat(textures.woodPlank, 0.75, 1.35, 0.72, 0.05, trackedTextures, trackedMaterials);
  const doorGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffe4ad',
    emissive: new THREE.Color('#ffba5c'),
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.05,
  });
  trackedMaterials.push(doorGlowMat);

  // Stone threshold step
  const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.34), ironMat);
  stepMesh.position.set(0, 0.03, 0.14);
  doorGroup.add(stepMesh);

  // Timber frame surround
  const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.66, 0.16), ironMat);
  frameBack.position.set(0, 0.85, -0.04);
  doorGroup.add(frameBack);

  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.11, 0.24), roofMat);
  frameTop.position.set(0, 1.72, 0.02);
  doorGroup.add(frameTop);

  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.62, 0.2), roofMat);
  frameLeft.position.set(-0.44, 0.86, 0.02);
  doorGroup.add(frameLeft);

  const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.62, 0.2), roofMat);
  frameRight.position.set(0.44, 0.86, 0.02);
  doorGroup.add(frameRight);

  // Recessed old wood door panel
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.34, 0.07), doorWoodMat);
  doorPanel.position.set(0, 0.72, 0.04);
  doorGroup.add(doorPanel);

  // Warm softly-lit top transom & doorway crack glow inviting the player
  const transomGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.2), doorGlowMat);
  transomGlow.position.set(0, 1.52, 0.085);
  transomGlow.userData.noCastShadow = true;
  doorGroup.add(transomGlow);

  const crackGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 1.3), doorGlowMat);
  crackGlow.position.set(0.365, 0.72, 0.085);
  crackGlow.userData.noCastShadow = true;
  doorGroup.add(crackGlow);

  // Tiny brass doorknob
  const brassMat = makeSolidMat('#d9b061', 0.35, 0.75, trackedMaterials);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), brassMat);
  knob.position.set(0.24, 0.72, 0.11);
  doorGroup.add(knob);

  group.add(doorGroup);

  const portalHitMeshes: THREE.Object3D[] = [
    doorPanel,
    frameBack,
    frameTop,
    frameLeft,
    frameRight,
    transomGlow,
    knob,
  ];

  // Enforce castShadow / receiveShadow across diorama meshes (skipping emissive cores, puddles & anomaly)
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
    { minX: -3.12, maxX: -0.18, minZ: -3.08, maxZ: -1.22 }, // Waiting shelter
    { minX: 0.88, maxX: 2.42, minZ: -0.84, maxZ: -0.26 }, // Wooden bench
    { minX: -3.12, maxX: -2.78, minZ: 0.88, maxZ: 1.22 }, // Left lamp plinth
    { minX: 2.58, maxX: 2.92, minZ: 0.28, maxZ: 0.62 }, // Right lamp plinth
    { minX: 2.42, maxX: 3.38, minZ: -1.08, maxZ: -0.82 }, // Station sign posts
    { minX: -3.95, maxX: -3.45, minZ: -1.12, maxZ: -0.18 }, // Anchor door frame
  ];

  return {
    group,
    platformMesh: platform,
    gridSpec,
    obstacles,
    lampLightPositions: [
      leftLamp.lightWorldPos,
      rightLamp.lightWorldPos,
      shelterResult.windowLightWorldPos,
    ],
    emissiveBulbs: [bulbMatLeft, bulbMatRight, shelterResult.windowEmissiveMat],
    portal: {
      targetBiomeId: 'library',
      label: '前往：静默书库',
      position: new THREE.Vector3(-3.2, 0, -0.65),
      interactRadius: 1.55,
      hitMeshes: portalHitMeshes,
    },
    anomalyPosition: anomalyPos.clone(),
    platformBounds: {
      minX: -4.0,
      maxX: 4.0,
      minZ: -3.8,
      maxZ: 4.4,
      platformEdgeZ: 2.2,
      platformTopY: 0.0,
      trackTopY: -0.5,
    },
    update(elapsed: number) {
      const bob = Math.sin(elapsed * 1.9) * 0.055;
      anomalyCore.position.y = 0.56 + bob;
      anomalyCore.rotation.y = elapsed * 0.72;
      anomalyWire.position.y = 0.56 + bob;
      anomalyWire.rotation.y = -elapsed * 0.52;
      anomalyWire.rotation.x = Math.sin(elapsed * 0.9) * 0.14;
      anomalyHaloMat.opacity = 0.44 + Math.sin(elapsed * 1.9) * 0.08;
      anomalyHalo.rotation.z = elapsed * 0.16;
    },
    dispose() {
      for (const geo of trackedGeometries) geo.dispose();
      for (const mat of trackedMaterials) mat.dispose();
      for (const tex of trackedTextures) tex.dispose();
    },
  };
}
