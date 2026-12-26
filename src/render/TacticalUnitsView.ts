import * as THREE from 'three';
import type { EnemyIntentKind, UnitRole } from '../logic/types';
import type { PixelTextures } from './PixelTextureGen';
import type { GridSpec } from './StationDiorama';

export interface UnitVisualDesc {
  id: string;
  team: 'ALLY' | 'ENEMY';
  role: UnitRole;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  isPhantom: boolean;
  hidePhantomTell?: boolean;
  anchored: boolean;
  unfocused: boolean;
  dimmed: boolean;
  selected: boolean;
}

export interface IntentVisualDesc {
  enemyId: string;
  kind: EnemyIntentKind;
  fromCol: number;
  fromRow: number;
  movePath: Array<{ col: number; row: number }>;
  targetCol: number;
  targetRow: number;
  rayPath?: Array<{ col: number; row: number }>;
  hitsEnemy?: boolean;
}

export interface TileOverlayDesc {
  col: number;
  row: number;
  kind: 'FAKE_RIFT' | 'LUCID_BRIDGE';
}

export type BurstKind =
  | 'PHANTOM_DISSOLVE'
  | 'RIFT_SHATTER'
  | 'PUSH_SPARK'
  | 'ANCHOR_BREAK'
  | 'UNFOCUS_MARK'
  | 'SNIPER_SHOT';

export interface TacticalUnitsViewHandle {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  syncState: (
    units: UnitVisualDesc[],
    intents: IntentVisualDesc[],
    tiles: TileOverlayDesc[],
  ) => void;
  spawnBurst: (col: number, row: number, kind: BurstKind) => void;
  consumeShadowDirty: () => boolean;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    observerWorldPos: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

interface StandeeNode {
  id: string;
  role: UnitRole;
  isPhantom: boolean;
  hidePhantomTell: boolean;
  root: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  spriteTex: THREE.CanvasTexture;
  ghostMesh: THREE.Mesh | null;
  ghostMat: THREE.MeshBasicMaterial | null;
  fakeShadow: THREE.Mesh | null;
  contactDisc: THREE.Mesh | null;
  selectRing: THREE.Mesh;
  anchorRing: THREE.Group;
  unfocusedMark: THREE.Group;
  hpGroup: THREE.Group;
  hpPips: THREE.Mesh[];
  targetPos: THREE.Vector3;
  facingLeft: boolean;
  glitchTimer: number;
}

interface BurstState {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.PointsMaterial;
  velocities: Float32Array;
  age: number;
  duration: number;
}

interface TileNode {
  key: string;
  kind: 'FAKE_RIFT' | 'LUCID_BRIDGE';
  group: THREE.Group;
  glitchLayer?: THREE.Mesh;
  glitchMat?: THREE.MeshBasicMaterial;
  popAge: number;
}

const CHAR_WIDTH = 0.75;
const CHAR_HEIGHT = 1.0;

function makeHollowRingGeo(outerHalf: number, innerHalf: number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-outerHalf, -outerHalf);
  s.lineTo(outerHalf, -outerHalf);
  s.lineTo(outerHalf, outerHalf);
  s.lineTo(-outerHalf, outerHalf);
  s.closePath();
  const h = new THREE.Path();
  h.moveTo(-innerHalf, -innerHalf);
  h.lineTo(-innerHalf, innerHalf);
  h.lineTo(innerHalf, innerHalf);
  h.lineTo(innerHalf, -innerHalf);
  h.closePath();
  s.holes.push(h);
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

function createFakeShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 16, 32);
    ctx.fillStyle = '#050710';
    ctx.beginPath();
    ctx.ellipse(8, 17, 5.2, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createTacticalUnitsView(
  textures: PixelTextures,
  gridSpec: GridSpec,
  lampLightPositions: THREE.Vector3[],
): TacticalUnitsViewHandle {
  const group = new THREE.Group();
  group.visible = false;

  const { originX, originZ, cellSize } = gridSpec;
  const baseY = gridSpec.elevation ?? 0;
  group.position.y = baseY;
  const cellToWorld = (col: number, row: number): THREE.Vector3 => {
    return new THREE.Vector3(
      originX + (col + 0.5) * cellSize,
      0,
      originZ + (row + 0.5) * cellSize,
    );
  };

  // Shared geometries & materials
  const standeeGeo = new THREE.PlaneGeometry(CHAR_WIDTH, CHAR_HEIGHT);
  const contactGeo = new THREE.CircleGeometry(0.22, 16);
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = new THREE.MeshBasicMaterial({
    color: '#10121d',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  const fakeShadowTex = createFakeShadowTexture();
  const fakeShadowGeo = new THREE.PlaneGeometry(0.54, 1.02);
  fakeShadowGeo.rotateX(-Math.PI / 2);
  fakeShadowGeo.translate(0, 0, 0.42);
  const fakeShadowMat = new THREE.MeshBasicMaterial({
    map: fakeShadowTex,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });

  const selectRingGeo = makeHollowRingGeo(0.42, 0.36);
  const selectRingMat = new THREE.MeshBasicMaterial({
    color: '#ffbd5c',
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Anchored octagonal iron + antique-gold ring
  const anchorOuterGeo = new THREE.RingGeometry(0.36, 0.44, 8);
  anchorOuterGeo.rotateX(-Math.PI / 2);
  const anchorInnerGeo = new THREE.RingGeometry(0.27, 0.31, 8);
  anchorInnerGeo.rotateX(-Math.PI / 2);
  const anchorOuterMat = new THREE.MeshBasicMaterial({
    color: '#6e778a',
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const anchorInnerMat = new THREE.MeshBasicMaterial({
    color: '#c29b55',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Unfocused warm-amber reticle brackets & top diamond pip
  const unfocusBarHGeo = new THREE.PlaneGeometry(0.11, 0.028);
  const unfocusBarVGeo = new THREE.PlaneGeometry(0.028, 0.11);
  const unfocusDiamondGeo = new THREE.PlaneGeometry(0.085, 0.085);
  const unfocusMat = new THREE.MeshBasicMaterial({
    color: '#ffbd5c',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const hpPipGeo = new THREE.PlaneGeometry(0.095, 0.06);
  const hpAllyMat = new THREE.MeshBasicMaterial({ color: '#e6b974', side: THREE.DoubleSide });
  const hpEnemyMat = new THREE.MeshBasicMaterial({ color: '#d96b6b', side: THREE.DoubleSide });
  const hpEmptyMat = new THREE.MeshBasicMaterial({ color: '#262938', side: THREE.DoubleSide });

  const riftBaseGeo = new THREE.PlaneGeometry(0.94, 0.94);
  riftBaseGeo.rotateX(-Math.PI / 2);
  const riftBaseMat = new THREE.MeshBasicMaterial({
    map: textures.riftGlitchTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const bridgeGeo = new THREE.BoxGeometry(0.96, 0.04, 0.96);
  const bridgeMat = new THREE.MeshStandardMaterial({
    map: textures.lucidBridgeTex,
    emissive: new THREE.Color('#e8dcc8'),
    emissiveMap: textures.lucidBridgeTex,
    emissiveIntensity: 0.22,
    roughness: 0.58,
    metalness: 0.06,
  });

  const intentFrameGeo = makeHollowRingGeo(0.44, 0.38);
  const intentFillGeo = new THREE.PlaneGeometry(0.76, 0.76);
  intentFillGeo.rotateX(-Math.PI / 2);

  const intentFrameMat = new THREE.MeshBasicMaterial({
    color: '#d96b6b',
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const intentFillMat = new THREE.MeshBasicMaterial({
    color: '#d96b6b',
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const intentLineMat = new THREE.LineDashedMaterial({
    color: '#d96b6b',
    dashSize: 0.16,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });

  const sniperLineMat = new THREE.LineDashedMaterial({
    color: '#d96b6b',
    dashSize: 0.2,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const sniperGroundLineMat = new THREE.LineDashedMaterial({
    color: '#d96b6b',
    dashSize: 0.16,
    gapSize: 0.12,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const sniperFfLineMat = new THREE.LineDashedMaterial({
    color: '#f08a5d',
    dashSize: 0.22,
    gapSize: 0.09,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  const sniperFfFrameMat = new THREE.MeshBasicMaterial({
    color: '#f08a5d',
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sniperFfFillMat = new THREE.MeshBasicMaterial({
    color: '#f08a5d',
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const weaverRiftLineMat = new THREE.LineDashedMaterial({
    color: '#9b7dd4',
    dashSize: 0.15,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const weaverRiftFrameMat = new THREE.MeshBasicMaterial({
    color: '#9b7dd4',
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const weaverRiftFillMat = new THREE.MeshBasicMaterial({
    color: '#9b7dd4',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const weaverPhantomLineMat = new THREE.LineDashedMaterial({
    color: '#7cc9de',
    dashSize: 0.15,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const weaverPhantomFrameMat = new THREE.MeshBasicMaterial({
    color: '#7cc9de',
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const weaverPhantomFillMat = new THREE.MeshBasicMaterial({
    color: '#7cc9de',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Sub-groups
  const tileGroup = new THREE.Group();
  const intentGroup = new THREE.Group();
  const unitsGroup = new THREE.Group();
  const burstGroup = new THREE.Group();
  group.add(tileGroup, intentGroup, unitsGroup, burstGroup);

  // Observer diegetic anchor
  const observerAnchor = new THREE.Group();
  const observerRing = new THREE.Mesh(selectRingGeo, selectRingMat);
  observerRing.position.y = 0.02;
  observerRing.visible = false;
  observerAnchor.add(observerRing);

  const observerHpGroup = new THREE.Group();
  observerHpGroup.position.y = 1.14;
  observerAnchor.add(observerHpGroup);
  const observerHpPips: THREE.Mesh[] = [];
  unitsGroup.add(observerAnchor);

  const standees = new Map<string, StandeeNode>();
  const tileNodes = new Map<string, TileNode>();
  const intentDisposables: THREE.BufferGeometry[] = [];
  const bursts: BurstState[] = [];

  const updateHpGroup = (
    container: THREE.Group,
    pips: THREE.Mesh[],
    hp: number,
    maxHp: number,
    isAlly: boolean,
  ) => {
    while (pips.length < maxHp) {
      const pip = new THREE.Mesh(hpPipGeo, hpEmptyMat);
      container.add(pip);
      pips.push(pip);
    }
    const spacing = 0.135;
    const totalW = (maxHp - 1) * spacing;
    for (let i = 0; i < pips.length; i++) {
      const pip = pips[i];
      if (i < maxHp) {
        pip.visible = true;
        pip.position.set(i * spacing - totalW * 0.5, 0, 0);
        pip.material = i < hp ? (isAlly ? hpAllyMat : hpEnemyMat) : hpEmptyMat;
      } else {
        pip.visible = false;
      }
    }
  };

  const orientFakeShadowTowardLamp = (shadow: THREE.Mesh, worldPos: THREE.Vector3) => {
    if (lampLightPositions.length === 0) return;
    let nearest = lampLightPositions[0];
    let bestDistSq = Infinity;
    for (const lp of lampLightPositions) {
      const dx = lp.x - worldPos.x;
      const dz = lp.z - worldPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        nearest = lp;
      }
    }
    shadow.rotation.y = Math.atan2(nearest.x - worldPos.x, nearest.z - worldPos.z);
  };

  const buildUnfocusedMark = (): THREE.Group => {
    const mg = new THREE.Group();
    const cy = 0.66;
    const hw = 0.34;
    const hh = 0.28;
    const zOff = 0.03;

    const corners: Array<[number, number, number, number]> = [
      [-hw, hh, 1, -1],
      [hw, hh, -1, -1],
      [-hw, -hh, 1, 1],
      [hw, -hh, -1, 1],
    ];
    for (const [cx, dy, sx, sy] of corners) {
      const hBar = new THREE.Mesh(unfocusBarHGeo, unfocusMat);
      hBar.position.set(cx + sx * 0.042, cy + dy, zOff);
      const vBar = new THREE.Mesh(unfocusBarVGeo, unfocusMat);
      vBar.position.set(cx, cy + dy + sy * 0.042, zOff);
      mg.add(hBar, vBar);
    }

    const diamond = new THREE.Mesh(unfocusDiamondGeo, unfocusMat);
    diamond.position.set(0, 1.3, 0);
    diamond.rotation.z = Math.PI * 0.25;
    mg.add(diamond);
    return mg;
  };

  const getSpriteForRole = (role: UnitRole): THREE.CanvasTexture => {
    if (role === 'PUSHER') return textures.pusherSprite;
    if (role === 'ANCHOR_ENEMY') return textures.anchorEnemySprite;
    if (role === 'WEAVER_ENEMY') return textures.weaverEnemySprite;
    if (role === 'SNIPER_ENEMY') return textures.sniperEnemySprite;
    return textures.enemySprite;
  };

  const createStandeeNode = (desc: UnitVisualDesc): StandeeNode => {
    const baseTex = getSpriteForRole(desc.role);
    const spriteTex = baseTex.clone();
    spriteTex.magFilter = THREE.NearestFilter;
    spriteTex.minFilter = THREE.NearestFilter;
    spriteTex.generateMipmaps = false;
    spriteTex.colorSpace = THREE.SRGBColorSpace;
    spriteTex.wrapS = THREE.RepeatWrapping;
    spriteTex.wrapT = THREE.ClampToEdgeWrapping;
    spriteTex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: spriteTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: spriteTex,
      emissiveIntensity: desc.dimmed ? 0.1 : 0.24,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.04,
    });

    const hideTell = Boolean(desc.isPhantom && desc.hidePhantomTell);
    const mesh = new THREE.Mesh(standeeGeo, mat);
    mesh.position.y = CHAR_HEIGHT * 0.5;
    mesh.castShadow = !desc.isPhantom || hideTell;
    mesh.receiveShadow = true;

    const root = new THREE.Group();
    const startPos = cellToWorld(desc.col, desc.row);
    root.position.copy(startPos);
    root.add(mesh);

    let fakeShadow: THREE.Mesh | null = null;
    const contactDisc = new THREE.Mesh(contactGeo, contactMat);
    contactDisc.position.y = 0.004;
    contactDisc.visible = !desc.isPhantom || hideTell;
    root.add(contactDisc);

    let ghostMesh: THREE.Mesh | null = null;
    let ghostMat: THREE.MeshBasicMaterial | null = null;

    if (desc.isPhantom) {
      fakeShadow = new THREE.Mesh(fakeShadowGeo, fakeShadowMat);
      fakeShadow.position.y = 0.008;
      fakeShadow.castShadow = false;
      fakeShadow.receiveShadow = false;
      fakeShadow.visible = !hideTell;
      orientFakeShadowTowardLamp(fakeShadow, startPos);

      ghostMat = new THREE.MeshBasicMaterial({
        map: spriteTex,
        color: '#8cc9de',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      ghostMesh = new THREE.Mesh(standeeGeo, ghostMat);
      ghostMesh.position.set(0.06, CHAR_HEIGHT * 0.5, -0.04);
      root.add(ghostMesh);
    }

    const selectRing = new THREE.Mesh(selectRingGeo, selectRingMat);
    selectRing.position.y = 0.02;
    selectRing.visible = desc.selected;
    root.add(selectRing);

    const anchorRing = new THREE.Group();
    anchorRing.position.y = 0.024;
    const outerAnchor = new THREE.Mesh(anchorOuterGeo, anchorOuterMat);
    const innerAnchor = new THREE.Mesh(anchorInnerGeo, anchorInnerMat);
    innerAnchor.position.y = 0.002;
    anchorRing.add(outerAnchor, innerAnchor);
    anchorRing.visible = desc.anchored;
    root.add(anchorRing);

    const unfocusedMark = buildUnfocusedMark();
    unfocusedMark.visible = desc.unfocused;
    root.add(unfocusedMark);

    const hpGroup = new THREE.Group();
    hpGroup.position.y = 1.14;
    root.add(hpGroup);
    const hpPips: THREE.Mesh[] = [];
    updateHpGroup(hpGroup, hpPips, desc.hp, desc.maxHp, desc.team === 'ALLY');

    unitsGroup.add(root);

    if (fakeShadow) {
      fakeShadow.position.set(startPos.x, 0.008, startPos.z);
      tileGroup.add(fakeShadow);
    }

    return {
      id: desc.id,
      role: desc.role,
      isPhantom: desc.isPhantom,
      hidePhantomTell: hideTell,
      root,
      mesh,
      mat,
      spriteTex,
      ghostMesh,
      ghostMat,
      fakeShadow,
      contactDisc,
      selectRing,
      anchorRing,
      unfocusedMark,
      hpGroup,
      hpPips,
      targetPos: startPos.clone(),
      facingLeft: false,
      glitchTimer: 0,
    };
  };

  const clearIntents = () => {
    while (intentGroup.children.length > 0) {
      intentGroup.remove(intentGroup.children[0]);
    }
    for (const geo of intentDisposables) geo.dispose();
    intentDisposables.length = 0;
  };

  let lastIntentSignature = '';

  const rebuildIntents = (intents: IntentVisualDesc[]) => {
    const signature = intents
      .map(
        (it) =>
          `${it.enemyId}:${it.kind}:${it.hitsEnemy ? 1 : 0}:${it.fromCol},${it.fromRow}:${it.movePath.map((p) => `${p.col},${p.row}`).join('>')}:${it.targetCol},${it.targetRow}:${(it.rayPath ?? []).map((p) => `${p.col},${p.row}`).join('~')}`,
      )
      .join('|');
    if (signature === lastIntentSignature) return;
    lastIntentSignature = signature;

    clearIntents();
    for (const it of intents) {
      const startW = cellToWorld(it.fromCol, it.fromRow);
      const endW = cellToWorld(it.targetCol, it.targetRow);

      if (it.kind === 'SNIPER_RAY') {
        // Ground dashed movement segment if sniper steps before shooting
        let fireW = startW;
        if (it.movePath.length > 0) {
          const movePts: THREE.Vector3[] = [new THREE.Vector3(startW.x, 0.08, startW.z)];
          for (const step of it.movePath) {
            const sw = cellToWorld(step.col, step.row);
            movePts.push(new THREE.Vector3(sw.x, 0.08, sw.z));
          }
          const lastStep = it.movePath[it.movePath.length - 1];
          fireW = cellToWorld(lastStep.col, lastStep.row);
          const moveGeo = new THREE.BufferGeometry().setFromPoints(movePts);
          intentDisposables.push(moveGeo);
          const moveLine = new THREE.Line(moveGeo, sniperGroundLineMat);
          moveLine.computeLineDistances();
          intentGroup.add(moveLine);
        }

        // Straight dashed laser beam at head/barrel height (y = 0.56)
        const rayEndW =
          it.rayPath && it.rayPath.length > 0
            ? cellToWorld(
                it.rayPath[it.rayPath.length - 1].col,
                it.rayPath[it.rayPath.length - 1].row,
              )
            : endW;

        const beamGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(fireW.x, 0.56, fireW.z),
          new THREE.Vector3(rayEndW.x, 0.56, rayEndW.z),
        ]);
        intentDisposables.push(beamGeo);
        const beamLine = new THREE.Line(
          beamGeo,
          it.hitsEnemy ? sniperFfLineMat : sniperLineMat,
        );
        beamLine.computeLineDistances();
        intentGroup.add(beamLine);

        // Subtle ground-projection dashed trace
        const groundRayGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(fireW.x, 0.025, fireW.z),
          new THREE.Vector3(rayEndW.x, 0.025, rayEndW.z),
        ]);
        intentDisposables.push(groundRayGeo);
        const groundRayLine = new THREE.Line(groundRayGeo, sniperGroundLineMat);
        groundRayLine.computeLineDistances();
        intentGroup.add(groundRayLine);

        const frame = new THREE.Mesh(
          intentFrameGeo,
          it.hitsEnemy ? sniperFfFrameMat : intentFrameMat,
        );
        frame.position.set(rayEndW.x, 0.0175, rayEndW.z);
        intentGroup.add(frame);

        const fill = new THREE.Mesh(
          intentFillGeo,
          it.hitsEnemy ? sniperFfFillMat : intentFillMat,
        );
        fill.position.set(rayEndW.x, 0.016, rayEndW.z);
        intentGroup.add(fill);
        continue;
      }

      if (it.kind === 'WEAVER_RIFT' || it.kind === 'WEAVER_PHANTOM') {
        const isRift = it.kind === 'WEAVER_RIFT';
        const pts: THREE.Vector3[] = [new THREE.Vector3(startW.x, 0.45, startW.z)];
        for (const step of it.movePath) {
          const sw = cellToWorld(step.col, step.row);
          pts.push(new THREE.Vector3(sw.x, 0.16, sw.z));
        }
        const last = pts[pts.length - 1];
        pts.push(
          new THREE.Vector3((last.x + endW.x) * 0.5, 0.58, (last.z + endW.z) * 0.5),
          new THREE.Vector3(endW.x, 0.06, endW.z),
        );
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(22));
        intentDisposables.push(geo);
        const line = new THREE.Line(geo, isRift ? weaverRiftLineMat : weaverPhantomLineMat);
        line.computeLineDistances();
        intentGroup.add(line);

        const frame = new THREE.Mesh(
          intentFrameGeo,
          isRift ? weaverRiftFrameMat : weaverPhantomFrameMat,
        );
        frame.position.set(endW.x, 0.0175, endW.z);
        intentGroup.add(frame);

        const fill = new THREE.Mesh(
          intentFillGeo,
          isRift ? weaverRiftFillMat : weaverPhantomFillMat,
        );
        fill.position.set(endW.x, 0.016, endW.z);
        intentGroup.add(fill);
        continue;
      }

      // Default MELEE telegraph
      const pts: THREE.Vector3[] = [new THREE.Vector3(startW.x, 0.09, startW.z)];
      for (const step of it.movePath) {
        const sw = cellToWorld(step.col, step.row);
        pts.push(new THREE.Vector3(sw.x, 0.09, sw.z));
      }
      const last = pts[pts.length - 1];
      pts.push(
        new THREE.Vector3((last.x + endW.x) * 0.5, 0.26, (last.z + endW.z) * 0.5),
        new THREE.Vector3(endW.x, 0.06, endW.z),
      );

      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(20));
      intentDisposables.push(geo);
      const line = new THREE.Line(geo, it.hitsEnemy ? sniperFfLineMat : intentLineMat);
      line.computeLineDistances();
      intentGroup.add(line);

      const frame = new THREE.Mesh(
        intentFrameGeo,
        it.hitsEnemy ? sniperFfFrameMat : intentFrameMat,
      );
      frame.position.set(endW.x, 0.0175, endW.z);
      intentGroup.add(frame);

      const fill = new THREE.Mesh(
        intentFillGeo,
        it.hitsEnemy ? sniperFfFillMat : intentFillMat,
      );
      fill.position.set(endW.x, 0.016, endW.z);
      intentGroup.add(fill);
    }
  };

  const syncTileOverlays = (tiles: TileOverlayDesc[]) => {
    const seen = new Set<string>();
    for (const td of tiles) {
      const key = `${td.col},${td.row}`;
      seen.add(key);
      const existing = tileNodes.get(key);
      if (existing && existing.kind === td.kind) continue;

      if (existing) {
        tileGroup.remove(existing.group);
        existing.glitchMat?.dispose();
        tileNodes.delete(key);
      }

      const wp = cellToWorld(td.col, td.row);
      const tg = new THREE.Group();
      tg.position.set(wp.x, 0, wp.z);

      if (td.kind === 'FAKE_RIFT') {
        const base = new THREE.Mesh(riftBaseGeo, riftBaseMat);
        base.position.y = 0.013;
        tg.add(base);

        const glitchMat = new THREE.MeshBasicMaterial({
          map: textures.riftGlitchTex,
          color: '#7cc9de',
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const glitchLayer = new THREE.Mesh(riftBaseGeo, glitchMat);
        glitchLayer.position.set(0.03, 0.0145, 0);
        tg.add(glitchLayer);

        tileGroup.add(tg);
        tileNodes.set(key, { key, kind: td.kind, group: tg, glitchLayer, glitchMat, popAge: 1 });
      } else {
        const slab = new THREE.Mesh(bridgeGeo, bridgeMat);
        slab.position.y = 0.01;
        slab.receiveShadow = true;
        slab.castShadow = false;
        tg.add(slab);
        tg.scale.setScalar(1.12);

        tileGroup.add(tg);
        tileNodes.set(key, { key, kind: td.kind, group: tg, popAge: 0 });
      }
    }

    for (const [key, node] of tileNodes.entries()) {
      if (!seen.has(key)) {
        tileGroup.remove(node.group);
        node.glitchMat?.dispose();
        tileNodes.delete(key);
      }
    }
  };

  let dirtyShadowFrames = 0;

  return {
    group,

    setVisible(visible: boolean) {
      group.visible = visible;
      dirtyShadowFrames = 2;
    },

    consumeShadowDirty() {
      if (dirtyShadowFrames > 0) {
        dirtyShadowFrames--;
        return true;
      }
      return false;
    },

    syncState(
      units: UnitVisualDesc[],
      intents: IntentVisualDesc[],
      tiles: TileOverlayDesc[],
    ) {
      dirtyShadowFrames = 2;
      const aliveIds = new Set<string>();
      let observerFound = false;

      for (const desc of units) {
        if (desc.role === 'OBSERVER') {
          observerFound = true;
          observerRing.visible = desc.selected;
          updateHpGroup(observerHpGroup, observerHpPips, desc.hp, desc.maxHp, true);
          continue;
        }

        aliveIds.add(desc.id);
        let node = standees.get(desc.id);
        if (!node) {
          node = createStandeeNode(desc);
          standees.set(desc.id, node);
        }
        node.targetPos.copy(cellToWorld(desc.col, desc.row));
        node.selectRing.visible = desc.selected;
        node.anchorRing.visible = desc.anchored;
        node.unfocusedMark.visible = desc.unfocused;
        node.mat.emissiveIntensity = desc.dimmed ? 0.1 : 0.24;
        if (node.isPhantom) {
          const hideTell = Boolean(desc.hidePhantomTell);
          if (node.hidePhantomTell !== hideTell) {
            node.hidePhantomTell = hideTell;
            dirtyShadowFrames = 2;
          }
          if (node.fakeShadow) node.fakeShadow.visible = !hideTell;
          if (node.contactDisc) node.contactDisc.visible = hideTell;
          node.mesh.castShadow = hideTell;
          if (hideTell) {
            node.mesh.position.x = 0;
            if (node.ghostMat) node.ghostMat.opacity = 0;
          }
        }
        updateHpGroup(node.hpGroup, node.hpPips, desc.hp, desc.maxHp, desc.team === 'ALLY');
      }

      observerAnchor.visible = observerFound;

      for (const [id, node] of standees.entries()) {
        if (!aliveIds.has(id)) {
          unitsGroup.remove(node.root);
          if (node.fakeShadow) tileGroup.remove(node.fakeShadow);
          node.mat.dispose();
          node.spriteTex.dispose();
          node.ghostMat?.dispose();
          standees.delete(id);
        }
      }

      rebuildIntents(intents);
      syncTileOverlays(tiles);
    },

    spawnBurst(col: number, row: number, kind: BurstKind) {
      const count = 30;
      const positions = new Float32Array(count * 3);
      const velocities = new Float32Array(count * 3);
      const center = cellToWorld(col, row);
      const baseY = kind === 'RIFT_SHATTER' ? 0.12 : kind === 'ANCHOR_BREAK' ? 0.2 : 0.45;

      for (let i = 0; i < count; i++) {
        positions[i * 3] = center.x + (Math.random() - 0.5) * 0.42;
        positions[i * 3 + 1] = baseY + (Math.random() - 0.5) * 0.28;
        positions[i * 3 + 2] = center.z + (Math.random() - 0.5) * 0.42;

        const angle = Math.random() * Math.PI * 2;
        const speed = 0.7 + Math.random() * 1.9;
        velocities[i * 3] = Math.cos(angle) * speed;
        velocities[i * 3 + 1] =
          kind === 'PHANTOM_DISSOLVE'
            ? 1.4 + Math.random() * 1.8
            : 0.9 + Math.random() * 1.6;
        velocities[i * 3 + 2] = Math.sin(angle) * speed;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const color =
        kind === 'PHANTOM_DISSOLVE'
          ? '#ffd98a'
          : kind === 'RIFT_SHATTER'
            ? '#88d4e8'
            : kind === 'ANCHOR_BREAK'
              ? '#c29b55'
              : kind === 'UNFOCUS_MARK'
                ? '#ffbd5c'
                : kind === 'SNIPER_SHOT'
                  ? '#e06a6a'
                  : '#ffaa44';

      const mat = new THREE.PointsMaterial({
        color,
        size: 0.11,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const points = new THREE.Points(geo, mat);
      burstGroup.add(points);
      bursts.push({ points, geo, mat, velocities, age: 0, duration: 0.55 });
    },

    update(
      dt: number,
      elapsed: number,
      camera: THREE.Camera,
      observerWorldPos: THREE.Vector3,
    ) {
      observerAnchor.position.set(observerWorldPos.x, observerWorldPos.y - baseY, observerWorldPos.z);
      observerAnchor.rotation.y = Math.atan2(
        camera.position.x - observerWorldPos.x,
        camera.position.z - observerWorldPos.z,
      );

      for (const node of standees.values()) {
        const prevX = node.root.position.x;
        const lerpAlpha = Math.min(dt * 12, 1);
        node.root.position.x = THREE.MathUtils.lerp(node.root.position.x, node.targetPos.x, lerpAlpha);
        node.root.position.z = THREE.MathUtils.lerp(node.root.position.z, node.targetPos.z, lerpAlpha);

        const moveDist = Math.hypot(
          node.targetPos.x - node.root.position.x,
          node.targetPos.z - node.root.position.z,
        );

        node.root.rotation.y = Math.atan2(
          camera.position.x - node.root.position.x,
          camera.position.z - node.root.position.z,
        );

        if (moveDist > 0.002) {
          dirtyShadowFrames = Math.max(dirtyShadowFrames, 1);
        }

        if (moveDist > 0.025) {
          const hop = Math.abs(Math.sin(elapsed * 16));
          node.mesh.position.y = CHAR_HEIGHT * 0.5 + hop * 0.07;
          if (Math.abs(node.root.position.x - prevX) > 0.002) {
            node.facingLeft = node.root.position.x < prevX;
            node.spriteTex.repeat.x = node.facingLeft ? -1 : 1;
            node.spriteTex.offset.x = node.facingLeft ? 1 : 0;
          }
        } else if (node.role === 'WEAVER_ENEMY') {
          const hover = 0.065 + Math.sin(elapsed * 2.1 + node.root.position.x) * 0.045;
          node.mesh.position.y = CHAR_HEIGHT * 0.5 + hover;
        } else {
          const breath = Math.sin(elapsed * 2.4 + node.root.position.x);
          node.mesh.position.y = CHAR_HEIGHT * 0.5 + breath * 0.012;
        }

        if (node.unfocusedMark.visible) {
          const p = 0.96 + Math.sin(elapsed * 4.5) * 0.05;
          node.unfocusedMark.scale.setScalar(p);
        }

        if (node.isPhantom) {
          if (node.fakeShadow && moveDist > 0.001) {
            node.fakeShadow.position.set(node.root.position.x, 0.008, node.root.position.z);
            orientFakeShadowTowardLamp(node.fakeShadow, node.root.position);
          }
          if (node.hidePhantomTell) {
            node.mesh.position.x = 0;
            if (node.ghostMat) node.ghostMat.opacity = 0;
          } else {
            node.glitchTimer += dt;
            const phase = node.glitchTimer % 2.4;
            const isGlitching = phase > 2.24 && phase < 2.34;
            node.mesh.position.x = isGlitching ? Math.sin(elapsed * 90) * 0.032 : 0;
            if (node.ghostMat && node.ghostMesh) {
              node.ghostMat.opacity = isGlitching ? 0.34 : 0.0;
              node.ghostMesh.position.x = isGlitching ? -Math.sin(elapsed * 70) * 0.07 : 0.05;
            }
          }
        }
      }

      for (const tn of tileNodes.values()) {
        if (tn.kind === 'FAKE_RIFT' && tn.glitchLayer && tn.glitchMat) {
          const wave = Math.sin(elapsed * 7.5 + tn.group.position.x * 2.1);
          const snap = Math.sin(elapsed * 19.0 + tn.group.position.z * 3.7) > 0.86;
          tn.glitchLayer.position.x = snap ? 0.055 : wave * 0.02;
          tn.glitchMat.opacity = snap ? 0.62 : 0.24 + (wave * 0.5 + 0.5) * 0.16;
        } else if (tn.kind === 'LUCID_BRIDGE' && tn.popAge < 0.26) {
          tn.popAge = Math.min(0.26, tn.popAge + dt);
          const t = tn.popAge / 0.26;
          const s = THREE.MathUtils.lerp(1.12, 1.0, 1 - Math.pow(1 - t, 3));
          tn.group.scale.setScalar(s);
        }
      }

      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        const t = Math.min(b.age / b.duration, 1);
        const posAttr = b.geo.getAttribute('position') as THREE.BufferAttribute;
        for (let p = 0; p < posAttr.count; p++) {
          posAttr.setXYZ(
            p,
            posAttr.getX(p) + b.velocities[p * 3] * dt,
            posAttr.getY(p) + b.velocities[p * 3 + 1] * dt,
            posAttr.getZ(p) + b.velocities[p * 3 + 2] * dt,
          );
          b.velocities[p * 3 + 1] -= 2.2 * dt;
        }
        posAttr.needsUpdate = true;
        b.mat.opacity = 0.95 * (1 - t);
        if (t >= 1) {
          burstGroup.remove(b.points);
          b.geo.dispose();
          b.mat.dispose();
          bursts.splice(i, 1);
        }
      }
    },

    dispose() {
      clearIntents();
      for (const node of standees.values()) {
        node.mat.dispose();
        node.spriteTex.dispose();
        node.ghostMat?.dispose();
      }
      standees.clear();
      for (const tn of tileNodes.values()) tn.glitchMat?.dispose();
      tileNodes.clear();
      for (const b of bursts) {
        b.geo.dispose();
        b.mat.dispose();
      }
      bursts.length = 0;
      standeeGeo.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      fakeShadowGeo.dispose();
      fakeShadowMat.dispose();
      fakeShadowTex.dispose();
      selectRingGeo.dispose();
      selectRingMat.dispose();
      anchorOuterGeo.dispose();
      anchorInnerGeo.dispose();
      anchorOuterMat.dispose();
      anchorInnerMat.dispose();
      unfocusBarHGeo.dispose();
      unfocusBarVGeo.dispose();
      unfocusDiamondGeo.dispose();
      unfocusMat.dispose();
      hpPipGeo.dispose();
      hpAllyMat.dispose();
      hpEnemyMat.dispose();
      hpEmptyMat.dispose();
      riftBaseGeo.dispose();
      riftBaseMat.dispose();
      bridgeGeo.dispose();
      bridgeMat.dispose();
      intentFrameGeo.dispose();
      intentFillGeo.dispose();
      intentFrameMat.dispose();
      intentFillMat.dispose();
      intentLineMat.dispose();
      sniperLineMat.dispose();
      sniperGroundLineMat.dispose();
      sniperFfLineMat.dispose();
      sniperFfFrameMat.dispose();
      sniperFfFillMat.dispose();
      weaverRiftLineMat.dispose();
      weaverRiftFrameMat.dispose();
      weaverRiftFillMat.dispose();
      weaverPhantomLineMat.dispose();
      weaverPhantomFrameMat.dispose();
      weaverPhantomFillMat.dispose();
    },
  };
}
