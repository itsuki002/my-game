import * as THREE from 'three';
import type {
  EnemyIntentKind,
  ObserverPersonaId,
  PusherPersonaId,
  UnitRole,
} from '../logic/types';
import type { PixelTextures } from './PixelTextureGen';
import type { GridSpec } from './StationDiorama';

export interface UnitVisualDesc {
  id: string;
  team: 'ALLY' | 'ENEMY';
  role: UnitRole;
  persona?: PusherPersonaId;
  observerPersona?: ObserverPersonaId;
  isEcho?: boolean;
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
  hasMoved?: boolean;
  hasActed?: boolean;
  movesLeft?: number;
  skillUsesLeft?: number;
  incomingDamage?: number;
  bossPhase?: 1 | 2;
  mirrorShieldActive?: boolean;
}

export interface BossCrossRayVisualDesc {
  fromCol: number;
  fromRow: number;
  rayPath: Array<{ col: number; row: number }>;
  targetCol: number;
  targetRow: number;
  hitsEnemy: boolean;
  hasHitTarget: boolean;
}

export interface IntentVisualDesc {
  enemyId: string;
  kind: EnemyIntentKind;
  fromCol: number;
  fromRow: number;
  fireFromCol?: number;
  fireFromRow?: number;
  movePath: Array<{ col: number; row: number }>;
  targetCol: number;
  targetRow: number;
  rayPath?: Array<{ col: number; row: number }>;
  crossRays?: BossCrossRayVisualDesc[];
  swapLink?: { fromCol: number; fromRow: number; toCol: number; toRow: number };
  hitsEnemy?: boolean;
  hasHitTarget?: boolean;
}

export interface TileOverlayDesc {
  col: number;
  row: number;
  kind: 'FAKE_RIFT' | 'LUCID_BRIDGE' | 'SMOKE' | 'SPRING' | 'COVER';
}

export type BurstKind =
  | 'PHANTOM_DISSOLVE'
  | 'RIFT_SHATTER'
  | 'PUSH_SPARK'
  | 'ANCHOR_BREAK'
  | 'UNFOCUS_MARK'
  | 'SNIPER_SHOT'
  | 'MIRROR_SHATTER'
  | 'BOSS_PHASE'
  | 'BOSS_SWAP';

export interface TacticalUnitsViewHandle {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  syncState: (
    units: UnitVisualDesc[],
    intents: IntentVisualDesc[],
    tiles: TileOverlayDesc[],
  ) => void;
  getStandeeMeshes: () => THREE.Object3D[];
  spawnBurst: (col: number, row: number, kind: BurstKind) => void;
  moveStandeeTo: (unitId: string, col: number, row: number) => void;
  playMeleeLunge: (enemyId: string, targetCol: number, targetRow: number) => void;
  playSniperFlash: (
    fromCol: number,
    fromRow: number,
    toCol: number,
    toRow: number,
    isFriendlyFire: boolean,
    colorOverride?: string,
  ) => void;
  playBossSwapFlash: (
    fromCol: number,
    fromRow: number,
    toCol: number,
    toRow: number,
  ) => void;
  playWeaverCast: (
    enemyId: string,
    targetCol: number,
    targetRow: number,
    isPhantom: boolean,
  ) => void;
  consumeShadowDirty: () => boolean;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    observerWorldPos: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

interface LungeAnim {
  dx: number;
  dz: number;
  age: number;
  duration: number;
}

interface FlashEffect {
  group: THREE.Object3D;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  age: number;
  duration: number;
  kind: 'beam' | 'ring';
}

interface StandeeNode {
  id: string;
  team: 'ALLY' | 'ENEMY';
  role: UnitRole;
  persona: PusherPersonaId;
  observerPersona: ObserverPersonaId;
  isEcho: boolean;
  bossPhase?: 1 | 2;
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
  echoRing: THREE.Mesh | null;
  echoBadge: THREE.Mesh | null;
  anchorRing: THREE.Group;
  bossHalo: THREE.Mesh | null;
  bossShieldRing: THREE.Mesh | null;
  unfocusedMark: THREE.Group;
  hpGroup: THREE.Group;
  hpPips: THREE.Mesh[];
  movePip: THREE.Mesh | null;
  skillPip1: THREE.Mesh | null;
  skillPip2: THREE.Mesh | null;
  dangerBadge: THREE.Mesh | null;
  dangerBadgeMat: THREE.MeshBasicMaterial | null;
  targetPos: THREE.Vector3;
  baseEmissive: number;
  castGlowAge: number;
  lunge: LungeAnim | null;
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
  kind: 'FAKE_RIFT' | 'LUCID_BRIDGE' | 'SMOKE' | 'SPRING' | 'COVER';
  group: THREE.Group;
  glitchLayer?: THREE.Mesh;
  glitchMat?: THREE.MeshBasicMaterial;
  smokePuffs?: THREE.Mesh[];
  springPad?: THREE.Mesh;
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

  // Ally action status micro-pips (cool cyan = move ready, warm gold = skill ready)
  const statusPipGeo = new THREE.CircleGeometry(0.036, 12);
  const moveReadyMat = new THREE.MeshBasicMaterial({ color: '#6ad8ee', side: THREE.DoubleSide });
  const skillReadyMat = new THREE.MeshBasicMaterial({ color: '#ffbd5c', side: THREE.DoubleSide });
  const statusSpentMat = new THREE.MeshBasicMaterial({ color: '#262938', side: THREE.DoubleSide });

  // Overhead incoming danger badge (⚠ -X)
  const dangerBadgeGeo = new THREE.PlaneGeometry(0.62, 0.25);
  const dangerBadgeTextures = new Map<number, THREE.CanvasTexture>();
  const getDangerBadgeTexture = (dmg: number): THREE.CanvasTexture => {
    const existing = dangerBadgeTextures.get(dmg);
    if (existing) return existing;
    const canvas = document.createElement('canvas');
    canvas.width = 84;
    canvas.height = 34;
    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      ctx2d.fillStyle = 'rgba(46, 14, 20, 0.94)';
      ctx2d.strokeStyle = '#e86868';
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      ctx2d.roundRect(3, 3, canvas.width - 6, canvas.height - 6, 8);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = '#ffe0dc';
      ctx2d.font = '700 18px system-ui, -apple-system, sans-serif';
      ctx2d.textAlign = 'center';
      ctx2d.textBaseline = 'middle';
      ctx2d.fillText(`⚠ -${dmg}`, canvas.width * 0.5, canvas.height * 0.5 + 1);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    dangerBadgeTextures.set(dmg, tex);
    return tex;
  };

  // Enhanced Sniper Ray charge dot & target reticle
  const sniperChargeGeo = new THREE.SphereGeometry(0.072, 10, 10);
  const sniperChargeMat = new THREE.MeshBasicMaterial({ color: '#ff5252' });
  const sniperChargeFfMat = new THREE.MeshBasicMaterial({ color: '#ff9c5a' });
  const sniperReticleOuterGeo = makeHollowRingGeo(0.47, 0.40);
  const sniperReticleTickGeo = new THREE.PlaneGeometry(0.16, 0.045);
  sniperReticleTickGeo.rotateX(-Math.PI / 2);
  const sniperReticleMat = new THREE.MeshBasicMaterial({
    color: '#f05c5c',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sniperReticleFfMat = new THREE.MeshBasicMaterial({
    color: '#ff9c5a',
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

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

  // Shared tactical item tile overlays (Smoke Bomb & Pocket Spring)
  const smokePuffGeo = new THREE.DodecahedronGeometry(0.24, 0);
  const smokePuffMat = new THREE.MeshStandardMaterial({
    color: '#d8e3ea',
    emissive: new THREE.Color('#95b2c2'),
    emissiveIntensity: 0.22,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const springBaseGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.04, 8);
  const springCoilGeo = new THREE.TorusGeometry(0.18, 0.032, 6, 12);
  springCoilGeo.rotateX(Math.PI / 2);
  const springPadGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.045, 8);
  const springBaseMat = new THREE.MeshStandardMaterial({
    color: '#46505e',
    roughness: 0.45,
    metalness: 0.72,
  });
  const springBrassMat = new THREE.MeshStandardMaterial({
    color: '#e5ba62',
    emissive: new THREE.Color('#a37b2c'),
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.68,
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

  const repositionLineMat = new THREE.LineDashedMaterial({
    color: '#d8c59e',
    dashSize: 0.14,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const repositionFrameMat = new THREE.MeshBasicMaterial({
    color: '#d8c59e',
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const repositionFillMat = new THREE.MeshBasicMaterial({
    color: '#d8c59e',
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Phase 12 Boss「三面穿衣镜」halos, shield ring & ray materials
  const bossHaloGeo = new THREE.RingGeometry(0.46, 0.56, 16);
  bossHaloGeo.rotateX(-Math.PI / 2);
  const bossHaloMat = new THREE.MeshBasicMaterial({
    color: '#cfa4ff',
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bossShieldGeo = new THREE.RingGeometry(0.56, 0.63, 12);
  bossShieldGeo.rotateX(-Math.PI / 2);
  const bossShieldMat = new THREE.MeshBasicMaterial({
    color: '#7ce8ff',
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bossRayLineMat = new THREE.LineDashedMaterial({
    color: '#df7fb8',
    dashSize: 0.2,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const bossRayGroundMat = new THREE.LineDashedMaterial({
    color: '#df7fb8',
    dashSize: 0.16,
    gapSize: 0.12,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const bossSwapLineMat = new THREE.LineDashedMaterial({
    color: '#c896ff',
    dashSize: 0.16,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const bossSwapFrameMat = new THREE.MeshBasicMaterial({
    color: '#c896ff',
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Stage 14 Echo Borrowing spectral ring & overhead badge
  const echoRingGeo = new THREE.RingGeometry(0.32, 0.42, 16);
  echoRingGeo.rotateX(-Math.PI / 2);
  const echoRingMat = new THREE.MeshBasicMaterial({
    color: '#78e8ff',
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const echoBadgeCanvas = document.createElement('canvas');
  echoBadgeCanvas.width = 76;
  echoBadgeCanvas.height = 30;
  const echoBadgeCtx = echoBadgeCanvas.getContext('2d');
  if (echoBadgeCtx) {
    echoBadgeCtx.imageSmoothingEnabled = false;
    echoBadgeCtx.clearRect(0, 0, echoBadgeCanvas.width, echoBadgeCanvas.height);
    echoBadgeCtx.fillStyle = 'rgba(12, 34, 48, 0.92)';
    echoBadgeCtx.strokeStyle = '#78e8ff';
    echoBadgeCtx.lineWidth = 2;
    echoBadgeCtx.fillRect(2, 2, echoBadgeCanvas.width - 4, echoBadgeCanvas.height - 4);
    echoBadgeCtx.strokeRect(2, 2, echoBadgeCanvas.width - 4, echoBadgeCanvas.height - 4);
    echoBadgeCtx.fillStyle = '#c8f8ff';
    echoBadgeCtx.font = '700 16px system-ui, -apple-system, sans-serif';
    echoBadgeCtx.textAlign = 'center';
    echoBadgeCtx.textBaseline = 'middle';
    echoBadgeCtx.fillText('残响', echoBadgeCanvas.width * 0.5, echoBadgeCanvas.height * 0.5 + 1);
  }
  const echoBadgeTex = new THREE.CanvasTexture(echoBadgeCanvas);
  echoBadgeTex.magFilter = THREE.NearestFilter;
  echoBadgeTex.minFilter = THREE.NearestFilter;
  echoBadgeTex.generateMipmaps = false;
  echoBadgeTex.colorSpace = THREE.SRGBColorSpace;
  echoBadgeTex.needsUpdate = true;
  const echoBadgeGeo = new THREE.PlaneGeometry(0.56, 0.22);
  const echoBadgeMat = new THREE.MeshBasicMaterial({
    map: echoBadgeTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Stage 14 dynamic layout COVER obstacle (slate-obsidian plinth + antique brass cap)
  const coverBodyGeo = new THREE.BoxGeometry(0.78, 0.52, 0.78);
  const coverCapGeo = new THREE.BoxGeometry(0.84, 0.06, 0.84);
  const coverBodyMat = new THREE.MeshStandardMaterial({
    color: '#2c3140',
    roughness: 0.84,
    metalness: 0.14,
  });
  const coverCapMat = new THREE.MeshStandardMaterial({
    color: '#b08b53',
    roughness: 0.48,
    metalness: 0.42,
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
  const observerMovePip = new THREE.Mesh(statusPipGeo, moveReadyMat);
  const observerSkillPip1 = new THREE.Mesh(statusPipGeo, skillReadyMat);
  const observerSkillPip2 = new THREE.Mesh(statusPipGeo, skillReadyMat);
  observerHpGroup.add(observerMovePip, observerSkillPip1, observerSkillPip2);

  const observerDangerBadgeMat = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const observerDangerBadge = new THREE.Mesh(dangerBadgeGeo, observerDangerBadgeMat);
  observerDangerBadge.position.y = 1.38;
  observerDangerBadge.visible = false;
  observerAnchor.add(observerDangerBadge);
  unitsGroup.add(observerAnchor);

  const standees = new Map<string, StandeeNode>();
  const tileNodes = new Map<string, TileNode>();
  const intentDisposables: THREE.BufferGeometry[] = [];
  const bursts: BurstState[] = [];
  const flashEffects: FlashEffect[] = [];

  const updateHpGroup = (
    container: THREE.Group,
    pips: THREE.Mesh[],
    hp: number,
    maxHp: number,
    isAlly: boolean,
    movePip?: THREE.Mesh | null,
    skillPip1?: THREE.Mesh | null,
    skillPip2?: THREE.Mesh | null,
    movesLeft?: number,
    skillUsesLeft?: number,
  ) => {
    while (pips.length < maxHp) {
      const pip = new THREE.Mesh(hpPipGeo, hpEmptyMat);
      container.add(pip);
      pips.push(pip);
    }
    const spacing = 0.135;
    const totalW = (maxHp - 1) * spacing;
    const leftShift = isAlly && movePip && skillPip1 && skillPip2 ? -0.155 : 0;
    for (let i = 0; i < pips.length; i++) {
      const pip = pips[i];
      if (i < maxHp) {
        pip.visible = true;
        pip.position.set(i * spacing - totalW * 0.5 + leftShift, 0, 0);
        pip.material = i < hp ? (isAlly ? hpAllyMat : hpEnemyMat) : hpEmptyMat;
      } else {
        pip.visible = false;
      }
    }
    if (isAlly && movePip && skillPip1 && skillPip2) {
      const rightEdge = totalW * 0.5 + leftShift;
      const mLeft = movesLeft ?? 0;
      const sLeft = skillUsesLeft ?? 0;
      movePip.visible = true;
      skillPip1.visible = true;
      skillPip2.visible = true;
      movePip.position.set(rightEdge + 0.115, 0, 0.002);
      skillPip1.position.set(rightEdge + 0.21, 0, 0.002);
      skillPip2.position.set(rightEdge + 0.305, 0, 0.002);
      movePip.material = mLeft > 0 ? moveReadyMat : statusSpentMat;
      skillPip1.material = sLeft >= 1 ? skillReadyMat : statusSpentMat;
      skillPip2.material = sLeft >= 2 ? skillReadyMat : statusSpentMat;
    } else if (movePip && skillPip1 && skillPip2) {
      movePip.visible = false;
      skillPip1.visible = false;
      skillPip2.visible = false;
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

  const getSpriteForRole = (
    role: UnitRole,
    persona?: PusherPersonaId,
    observerPersona?: ObserverPersonaId,
    bossPhase?: 1 | 2,
  ): THREE.CanvasTexture => {
    if (role === 'OBSERVER') {
      return observerPersona === 'ASTRAL_LIBRARIAN'
        ? textures.astralLibrarianSprite
        : textures.observerSprite;
    }
    if (role === 'PUSHER') {
      return persona === 'CONDUCTOR' ? textures.conductorSprite : textures.pusherSprite;
    }
    if (role === 'ANCHOR_ENEMY') return textures.anchorEnemySprite;
    if (role === 'WEAVER_ENEMY') return textures.weaverEnemySprite;
    if (role === 'SNIPER_ENEMY') return textures.sniperEnemySprite;
    if (role === 'BOSS_MIRROR') {
      return bossPhase === 2 ? textures.bossMirrorCrackedSprite : textures.bossMirrorSprite;
    }
    return textures.enemySprite;
  };

  const createStandeeNode = (desc: UnitVisualDesc): StandeeNode => {
    const persona: PusherPersonaId = desc.persona ?? 'DEFAULT';
    const observerPersona: ObserverPersonaId = desc.observerPersona ?? 'DEFAULT';
    const isEcho = Boolean(desc.isEcho);
    const isBoss = desc.role === 'BOSS_MIRROR';
    const bossPhase: 1 | 2 | undefined = isBoss ? (desc.bossPhase ?? 1) : undefined;
    const baseTex = getSpriteForRole(desc.role, persona, observerPersona, bossPhase);
    const spriteTex = baseTex.clone();
    spriteTex.magFilter = THREE.NearestFilter;
    spriteTex.minFilter = THREE.NearestFilter;
    spriteTex.generateMipmaps = false;
    spriteTex.colorSpace = THREE.SRGBColorSpace;
    spriteTex.wrapS = THREE.RepeatWrapping;
    spriteTex.wrapT = THREE.ClampToEdgeWrapping;
    spriteTex.needsUpdate = true;

    const baseEmissive = isEcho ? 0.42 : desc.dimmed ? 0.1 : isBoss ? 0.3 : 0.24;
    const mat = isEcho
      ? new THREE.MeshStandardMaterial({
          map: spriteTex,
          color: new THREE.Color('#9ce8ff'),
          emissive: new THREE.Color('#7ee8ff'),
          emissiveMap: spriteTex,
          emissiveIntensity: baseEmissive,
          alphaTest: 0.25,
          transparent: true,
          opacity: 0.58,
          depthWrite: false,
          side: THREE.DoubleSide,
          roughness: 0.65,
          metalness: 0.08,
        })
      : new THREE.MeshStandardMaterial({
          map: spriteTex,
          emissive: new THREE.Color('#ffffff'),
          emissiveMap: spriteTex,
          emissiveIntensity: baseEmissive,
          alphaTest: 0.5,
          transparent: false,
          side: THREE.DoubleSide,
          roughness: 0.85,
          metalness: 0.04,
        });

    const hideTell = Boolean(desc.isPhantom && desc.hidePhantomTell);
    const mesh = new THREE.Mesh(standeeGeo, mat);
    if (isBoss) {
      mesh.scale.setScalar(1.28);
      mesh.position.y = CHAR_HEIGHT * 0.5 * 1.28;
    } else {
      mesh.position.y = CHAR_HEIGHT * 0.5;
    }
    mesh.castShadow = !isEcho && (!desc.isPhantom || hideTell);
    mesh.receiveShadow = !isEcho;
    mesh.userData.unitId = desc.id;

    const root = new THREE.Group();
    const startPos = cellToWorld(desc.col, desc.row);
    root.position.copy(startPos);
    root.add(mesh);

    let fakeShadow: THREE.Mesh | null = null;
    const contactDisc = new THREE.Mesh(contactGeo, contactMat);
    contactDisc.position.y = 0.004;
    contactDisc.visible = !isEcho && (!desc.isPhantom || hideTell);
    if (isBoss) contactDisc.scale.setScalar(1.32);
    root.add(contactDisc);

    let echoRing: THREE.Mesh | null = null;
    let echoBadge: THREE.Mesh | null = null;
    if (isEcho) {
      echoRing = new THREE.Mesh(echoRingGeo, echoRingMat);
      echoRing.position.y = 0.026;
      root.add(echoRing);

      echoBadge = new THREE.Mesh(echoBadgeGeo, echoBadgeMat);
      echoBadge.position.y = 1.32;
      root.add(echoBadge);
    }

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
    if (isBoss) anchorRing.scale.setScalar(1.18);
    anchorRing.visible = desc.anchored;
    root.add(anchorRing);

    let bossHalo: THREE.Mesh | null = null;
    let bossShieldRing: THREE.Mesh | null = null;
    if (isBoss) {
      bossHalo = new THREE.Mesh(bossHaloGeo, bossHaloMat);
      bossHalo.position.y = 0.015;
      root.add(bossHalo);

      bossShieldRing = new THREE.Mesh(bossShieldGeo, bossShieldMat);
      bossShieldRing.position.y = 0.028;
      bossShieldRing.visible = Boolean(desc.mirrorShieldActive);
      root.add(bossShieldRing);
    }

    const unfocusedMark = buildUnfocusedMark();
    if (isBoss) unfocusedMark.position.y = 0.22;
    unfocusedMark.visible = desc.unfocused;
    root.add(unfocusedMark);

    const hpGroup = new THREE.Group();
    hpGroup.position.y = isBoss ? 1.48 : 1.14;
    root.add(hpGroup);
    const hpPips: THREE.Mesh[] = [];
    let movePip: THREE.Mesh | null = null;
    let skillPip1: THREE.Mesh | null = null;
    let skillPip2: THREE.Mesh | null = null;
    let dangerBadge: THREE.Mesh | null = null;
    let dangerBadgeMat: THREE.MeshBasicMaterial | null = null;

    if (desc.team === 'ALLY') {
      movePip = new THREE.Mesh(statusPipGeo, moveReadyMat);
      skillPip1 = new THREE.Mesh(statusPipGeo, skillReadyMat);
      skillPip2 = new THREE.Mesh(statusPipGeo, skillReadyMat);
      hpGroup.add(movePip, skillPip1, skillPip2);

      dangerBadgeMat = new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      dangerBadge = new THREE.Mesh(dangerBadgeGeo, dangerBadgeMat);
      dangerBadge.position.y = 1.38;
      dangerBadge.visible = false;
      if ((desc.incomingDamage ?? 0) > 0) {
        dangerBadgeMat.map = getDangerBadgeTexture(desc.incomingDamage!);
        dangerBadgeMat.needsUpdate = true;
        dangerBadge.visible = true;
      }
      root.add(dangerBadge);
    }

    updateHpGroup(
      hpGroup,
      hpPips,
      desc.hp,
      desc.maxHp,
      desc.team === 'ALLY',
      movePip,
      skillPip1,
      skillPip2,
      desc.movesLeft ?? (desc.hasMoved ? 0 : 1),
      desc.skillUsesLeft ?? (desc.hasActed ? 0 : 2),
    );

    unitsGroup.add(root);

    if (fakeShadow) {
      fakeShadow.position.set(startPos.x, 0.008, startPos.z);
      tileGroup.add(fakeShadow);
    }

    return {
      id: desc.id,
      team: desc.team,
      role: desc.role,
      persona,
      observerPersona,
      isEcho,
      bossPhase,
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
      echoRing,
      echoBadge,
      anchorRing,
      bossHalo,
      bossShieldRing,
      unfocusedMark,
      hpGroup,
      hpPips,
      movePip,
      skillPip1,
      skillPip2,
      dangerBadge,
      dangerBadgeMat,
      targetPos: startPos.clone(),
      baseEmissive,
      castGlowAge: 0,
      lunge: null,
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
          `${it.enemyId}:${it.kind}:${it.hitsEnemy ? 1 : 0}:${it.hasHitTarget ? 1 : 0}:${it.fromCol},${it.fromRow}:${it.fireFromCol ?? ''},${it.fireFromRow ?? ''}:${it.swapLink ? `${it.swapLink.fromCol},${it.swapLink.fromRow}>${it.swapLink.toCol},${it.swapLink.toRow}` : ''}:${it.movePath.map((p) => `${p.col},${p.row}`).join('>')}:${it.targetCol},${it.targetRow}:${(it.rayPath ?? []).map((p) => `${p.col},${p.row}`).join('~')}:${(it.crossRays ?? []).map((b) => `${b.targetCol},${b.targetRow}:${b.hitsEnemy ? 1 : 0}:${b.hasHitTarget ? 1 : 0}:${b.rayPath.length}`).join(';')}`,
      )
      .join('|');
    if (signature === lastIntentSignature) return;
    lastIntentSignature = signature;

    clearIntents();
    for (const it of intents) {
      const startW = cellToWorld(it.fromCol, it.fromRow);
      const endW = cellToWorld(it.targetCol, it.targetRow);

      if (it.kind === 'BOSS_CROSS_RAY') {
        const chargeDot = new THREE.Mesh(sniperChargeGeo, sniperChargeMat);
        chargeDot.scale.setScalar(1.3);
        chargeDot.position.set(startW.x, 0.62, startW.z);
        intentGroup.add(chargeDot);

        for (const branch of it.crossRays ?? []) {
          if (branch.rayPath.length === 0) continue;
          const bEnd = cellToWorld(branch.targetCol, branch.targetRow);
          const beamGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(startW.x, 0.62, startW.z),
            new THREE.Vector3(bEnd.x, 0.62, bEnd.z),
          ]);
          intentDisposables.push(beamGeo);
          const beamLine = new THREE.Line(
            beamGeo,
            branch.hitsEnemy ? sniperFfLineMat : bossRayLineMat,
          );
          beamLine.computeLineDistances();
          intentGroup.add(beamLine);

          const groundGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(startW.x, 0.025, startW.z),
            new THREE.Vector3(bEnd.x, 0.025, bEnd.z),
          ]);
          intentDisposables.push(groundGeo);
          const groundLine = new THREE.Line(groundGeo, bossRayGroundMat);
          groundLine.computeLineDistances();
          intentGroup.add(groundLine);

          const frame = new THREE.Mesh(
            intentFrameGeo,
            branch.hitsEnemy ? sniperFfFrameMat : intentFrameMat,
          );
          frame.position.set(bEnd.x, 0.0175, bEnd.z);
          intentGroup.add(frame);

          const fill = new THREE.Mesh(
            intentFillGeo,
            branch.hitsEnemy ? sniperFfFillMat : intentFillMat,
          );
          fill.position.set(bEnd.x, 0.016, bEnd.z);
          intentGroup.add(fill);

          if (branch.hasHitTarget) {
            const retMat = branch.hitsEnemy ? sniperReticleFfMat : sniperReticleMat;
            const reticle = new THREE.Group();
            reticle.position.set(bEnd.x, 0.024, bEnd.z);
            reticle.add(new THREE.Mesh(sniperReticleOuterGeo, retMat));
            const dirs: Array<[number, number, number]> = [
              [-0.36, 0, 0],
              [0.36, 0, 0],
              [0, -0.36, Math.PI * 0.5],
              [0, 0.36, Math.PI * 0.5],
            ];
            for (const [tx, tz, rotY] of dirs) {
              const tick = new THREE.Mesh(sniperReticleTickGeo, retMat);
              tick.position.set(tx, 0.002, tz);
              tick.rotation.y = rotY;
              reticle.add(tick);
            }
            intentGroup.add(reticle);
          }
        }
        continue;
      }

      if (it.kind === 'BOSS_SWAP_RAY') {
        const fireW =
          it.fireFromCol !== undefined && it.fireFromRow !== undefined
            ? cellToWorld(it.fireFromCol, it.fireFromRow)
            : startW;

        if (it.swapLink) {
          const fromW = cellToWorld(it.swapLink.fromCol, it.swapLink.fromRow);
          const toW = cellToWorld(it.swapLink.toCol, it.swapLink.toRow);
          const midX = (fromW.x + toW.x) * 0.5;
          const midZ = (fromW.z + toW.z) * 0.5;
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(fromW.x, 0.65, fromW.z),
            new THREE.Vector3(midX, 1.35, midZ),
            new THREE.Vector3(toW.x, 0.65, toW.z),
          ]);
          const swapGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
          intentDisposables.push(swapGeo);
          const swapLine = new THREE.Line(swapGeo, bossSwapLineMat);
          swapLine.computeLineDistances();
          intentGroup.add(swapLine);

          const swapRing = new THREE.Mesh(intentFrameGeo, bossSwapFrameMat);
          swapRing.position.set(toW.x, 0.032, toW.z);
          intentGroup.add(swapRing);
        }

        const chargeDot = new THREE.Mesh(
          sniperChargeGeo,
          it.hitsEnemy ? sniperChargeFfMat : sniperChargeMat,
        );
        chargeDot.scale.setScalar(1.2);
        chargeDot.position.set(fireW.x, 0.62, fireW.z);
        intentGroup.add(chargeDot);

        const rayEndW =
          it.rayPath && it.rayPath.length > 0
            ? cellToWorld(
                it.rayPath[it.rayPath.length - 1].col,
                it.rayPath[it.rayPath.length - 1].row,
              )
            : endW;

        if (it.rayPath && it.rayPath.length > 0) {
          const beamGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(fireW.x, 0.62, fireW.z),
            new THREE.Vector3(rayEndW.x, 0.62, rayEndW.z),
          ]);
          intentDisposables.push(beamGeo);
          const beamLine = new THREE.Line(
            beamGeo,
            it.hitsEnemy ? sniperFfLineMat : bossRayLineMat,
          );
          beamLine.computeLineDistances();
          intentGroup.add(beamLine);

          const groundGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(fireW.x, 0.025, fireW.z),
            new THREE.Vector3(rayEndW.x, 0.025, rayEndW.z),
          ]);
          intentDisposables.push(groundGeo);
          const groundLine = new THREE.Line(groundGeo, bossRayGroundMat);
          groundLine.computeLineDistances();
          intentGroup.add(groundLine);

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

          if (it.hasHitTarget) {
            const retMat = it.hitsEnemy ? sniperReticleFfMat : sniperReticleMat;
            const reticle = new THREE.Group();
            reticle.position.set(rayEndW.x, 0.024, rayEndW.z);
            reticle.add(new THREE.Mesh(sniperReticleOuterGeo, retMat));
            const dirs: Array<[number, number, number]> = [
              [-0.36, 0, 0],
              [0.36, 0, 0],
              [0, -0.36, Math.PI * 0.5],
              [0, 0.36, Math.PI * 0.5],
            ];
            for (const [tx, tz, rotY] of dirs) {
              const tick = new THREE.Mesh(sniperReticleTickGeo, retMat);
              tick.position.set(tx, 0.002, tz);
              tick.rotation.y = rotY;
              reticle.add(tick);
            }
            intentGroup.add(reticle);
          }
        }
        continue;
      }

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

        // Charge dot at firing origin
        const chargeDot = new THREE.Mesh(
          sniperChargeGeo,
          it.hitsEnemy ? sniperChargeFfMat : sniperChargeMat,
        );
        chargeDot.position.set(fireW.x, 0.56, fireW.z);
        intentGroup.add(chargeDot);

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

        if (it.hasHitTarget) {
          const retMat = it.hitsEnemy ? sniperReticleFfMat : sniperReticleMat;
          const reticle = new THREE.Group();
          reticle.position.set(rayEndW.x, 0.024, rayEndW.z);
          reticle.add(new THREE.Mesh(sniperReticleOuterGeo, retMat));
          const dirs: Array<[number, number, number]> = [
            [-0.36, 0, 0],
            [0.36, 0, 0],
            [0, -0.36, Math.PI * 0.5],
            [0, 0.36, Math.PI * 0.5],
          ];
          for (const [tx, tz, rotY] of dirs) {
            const tick = new THREE.Mesh(sniperReticleTickGeo, retMat);
            tick.position.set(tx, 0.002, tz);
            tick.rotation.y = rotY;
            reticle.add(tick);
          }
          intentGroup.add(reticle);
        }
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

      if (it.kind === 'REPOSITION') {
        if (it.movePath.length > 0) {
          const pts: THREE.Vector3[] = [new THREE.Vector3(startW.x, 0.08, startW.z)];
          for (const step of it.movePath) {
            const sw = cellToWorld(step.col, step.row);
            pts.push(new THREE.Vector3(sw.x, 0.08, sw.z));
          }
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          intentDisposables.push(geo);
          const line = new THREE.Line(geo, repositionLineMat);
          line.computeLineDistances();
          intentGroup.add(line);

          const frame = new THREE.Mesh(intentFrameGeo, repositionFrameMat);
          frame.position.set(endW.x, 0.0175, endW.z);
          intentGroup.add(frame);

          const fill = new THREE.Mesh(intentFillGeo, repositionFillMat);
          fill.position.set(endW.x, 0.016, endW.z);
          intentGroup.add(fill);
        }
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
      const key = `${td.col},${td.row}:${td.kind}`;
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
      } else if (td.kind === 'LUCID_BRIDGE') {
        const slab = new THREE.Mesh(bridgeGeo, bridgeMat);
        slab.position.y = 0.01;
        slab.receiveShadow = true;
        slab.castShadow = false;
        tg.add(slab);
        tg.scale.setScalar(1.12);

        tileGroup.add(tg);
        tileNodes.set(key, { key, kind: td.kind, group: tg, popAge: 0 });
      } else if (td.kind === 'SMOKE') {
        const offsets: Array<[number, number, number, number]> = [
          [-0.16, 0.34, 0.08, 1.05],
          [0.18, 0.44, -0.1, 1.2],
          [0.0, 0.56, 0.14, 0.92],
        ];
        const smokePuffs: THREE.Mesh[] = [];
        for (const [ox, oy, oz, s] of offsets) {
          const puff = new THREE.Mesh(smokePuffGeo, smokePuffMat);
          puff.position.set(ox, oy, oz);
          puff.scale.setScalar(s);
          puff.castShadow = false;
          puff.receiveShadow = false;
          tg.add(puff);
          smokePuffs.push(puff);
        }
        tileGroup.add(tg);
        tileNodes.set(key, { key, kind: td.kind, group: tg, smokePuffs, popAge: 0 });
      } else if (td.kind === 'COVER') {
        const body = new THREE.Mesh(coverBodyGeo, coverBodyMat);
        body.position.y = 0.26;
        body.castShadow = true;
        body.receiveShadow = true;
        const cap = new THREE.Mesh(coverCapGeo, coverCapMat);
        cap.position.y = 0.51;
        cap.castShadow = true;
        cap.receiveShadow = true;
        tg.add(body, cap);
        tileGroup.add(tg);
        tileNodes.set(key, { key, kind: td.kind, group: tg, popAge: 1 });
      } else {
        const base = new THREE.Mesh(springBaseGeo, springBaseMat);
        base.position.y = 0.03;
        base.receiveShadow = true;
        const coil1 = new THREE.Mesh(springCoilGeo, springBrassMat);
        coil1.position.y = 0.07;
        const coil2 = new THREE.Mesh(springCoilGeo, springBrassMat);
        coil2.position.y = 0.12;
        const pad = new THREE.Mesh(springPadGeo, springBrassMat);
        pad.position.y = 0.16;
        pad.castShadow = true;
        tg.add(base, coil1, coil2, pad);
        tg.scale.setScalar(1.08);
        tileGroup.add(tg);
        tileNodes.set(key, { key, kind: td.kind, group: tg, springPad: pad, popAge: 0 });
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
        if (desc.role === 'OBSERVER' && !desc.isEcho) {
          observerFound = true;
          observerRing.visible = desc.selected;
          updateHpGroup(
            observerHpGroup,
            observerHpPips,
            desc.hp,
            desc.maxHp,
            true,
            observerMovePip,
            observerSkillPip1,
            observerSkillPip2,
            desc.movesLeft ?? (desc.hasMoved ? 0 : 1),
            desc.skillUsesLeft ?? (desc.hasActed ? 0 : 2),
          );
          const obsDmg = desc.incomingDamage ?? 0;
          if (obsDmg > 0) {
            const tex = getDangerBadgeTexture(obsDmg);
            if (observerDangerBadgeMat.map !== tex) {
              observerDangerBadgeMat.map = tex;
              observerDangerBadgeMat.needsUpdate = true;
            }
            observerDangerBadge.visible = true;
          } else {
            observerDangerBadge.visible = false;
          }
          continue;
        }

        aliveIds.add(desc.id);
        const desiredPersona: PusherPersonaId = desc.persona ?? 'DEFAULT';
        const desiredObserverPersona: ObserverPersonaId = desc.observerPersona ?? 'DEFAULT';
        const desiredIsEcho = Boolean(desc.isEcho);
        const desiredBossPhase: 1 | 2 | undefined =
          desc.role === 'BOSS_MIRROR' ? (desc.bossPhase ?? 1) : undefined;
        let node = standees.get(desc.id);
        if (
          node &&
          (node.persona !== desiredPersona ||
            node.observerPersona !== desiredObserverPersona ||
            node.isEcho !== desiredIsEcho ||
            (desc.role === 'BOSS_MIRROR' && node.bossPhase !== desiredBossPhase))
        ) {
          const prevPos = node.root.position.clone();
          unitsGroup.remove(node.root);
          if (node.fakeShadow) tileGroup.remove(node.fakeShadow);
          node.mat.dispose();
          node.spriteTex.dispose();
          node.ghostMat?.dispose();
          node.dangerBadgeMat?.dispose();
          standees.delete(desc.id);
          node = createStandeeNode(desc);
          node.root.position.copy(prevPos);
          standees.set(desc.id, node);
        }
        if (!node) {
          node = createStandeeNode(desc);
          standees.set(desc.id, node);
        }
        node.targetPos.copy(cellToWorld(desc.col, desc.row));
        node.selectRing.visible = desc.selected;
        node.anchorRing.visible = desc.anchored;
        if (node.bossShieldRing) {
          node.bossShieldRing.visible = Boolean(desc.mirrorShieldActive);
        }
        node.unfocusedMark.visible = desc.unfocused;
        node.baseEmissive = node.isEcho
          ? desc.dimmed
            ? 0.26
            : 0.42
          : desc.dimmed
            ? 0.1
            : desc.role === 'BOSS_MIRROR'
              ? 0.3
              : 0.24;
        if (node.castGlowAge <= 0) {
          node.mat.emissiveIntensity = node.baseEmissive;
        }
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
        updateHpGroup(
          node.hpGroup,
          node.hpPips,
          desc.hp,
          desc.maxHp,
          desc.team === 'ALLY',
          node.movePip,
          node.skillPip1,
          node.skillPip2,
          desc.movesLeft ?? (desc.hasMoved ? 0 : 1),
          desc.skillUsesLeft ?? (desc.hasActed ? 0 : 2),
        );
        if (node.dangerBadge && node.dangerBadgeMat) {
          const dmg = desc.team === 'ALLY' ? (desc.incomingDamage ?? 0) : 0;
          if (dmg > 0) {
            const tex = getDangerBadgeTexture(dmg);
            if (node.dangerBadgeMat.map !== tex) {
              node.dangerBadgeMat.map = tex;
              node.dangerBadgeMat.needsUpdate = true;
            }
            node.dangerBadge.visible = true;
          } else {
            node.dangerBadge.visible = false;
          }
        }
      }

      observerAnchor.visible = observerFound;

      for (const [id, node] of standees.entries()) {
        if (!aliveIds.has(id)) {
          unitsGroup.remove(node.root);
          if (node.fakeShadow) tileGroup.remove(node.fakeShadow);
          node.mat.dispose();
          node.spriteTex.dispose();
          node.ghostMat?.dispose();
          node.dangerBadgeMat?.dispose();
          standees.delete(id);
        }
      }

      rebuildIntents(intents);
      syncTileOverlays(tiles);
    },

    getStandeeMeshes() {
      return Array.from(standees.values(), (n) => n.mesh);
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
          kind === 'PHANTOM_DISSOLVE' || kind === 'BOSS_SWAP'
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
                  : kind === 'MIRROR_SHATTER'
                    ? '#7ce8ff'
                    : kind === 'BOSS_PHASE'
                      ? '#d9a7ff'
                      : kind === 'BOSS_SWAP'
                        ? '#c896ff'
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

    moveStandeeTo(unitId: string, col: number, row: number) {
      const node = standees.get(unitId);
      if (!node) return;
      node.targetPos.copy(cellToWorld(col, row));
      dirtyShadowFrames = 2;
    },

    playMeleeLunge(enemyId: string, targetCol: number, targetRow: number) {
      const node = standees.get(enemyId);
      if (!node) return;
      const targetW = cellToWorld(targetCol, targetRow);
      const dx = targetW.x - node.targetPos.x;
      const dz = targetW.z - node.targetPos.z;
      const len = Math.hypot(dx, dz) || 1;
      node.lunge = {
        dx: (dx / len) * 0.48,
        dz: (dz / len) * 0.48,
        age: 0,
        duration: 0.3,
      };
    },

    playSniperFlash(
      fromCol: number,
      fromRow: number,
      toCol: number,
      toRow: number,
      isFriendlyFire: boolean,
      colorOverride?: string,
    ) {
      const fromW = cellToWorld(fromCol, fromRow);
      const toW = cellToWorld(toCol, toRow);
      const start = new THREE.Vector3(fromW.x, 0.56, fromW.z);
      const end = new THREE.Vector3(toW.x, 0.56, toW.z);
      const dir = end.clone().sub(start);
      const len = Math.max(dir.length(), 0.1);
      const color = colorOverride ?? (isFriendlyFire ? '#ffaa55' : '#ff4d4d');

      const holder = new THREE.Group();
      const beamGeo = new THREE.CylinderGeometry(0.048, 0.048, len, 8);
      const beamMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.copy(start).addScaledVector(dir, 0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      holder.add(beam);

      const muzzleGeo = new THREE.SphereGeometry(0.14, 10, 10);
      const muzzleMat = new THREE.MeshBasicMaterial({
        color: isFriendlyFire ? '#ffd699' : colorOverride ? '#f2dcff' : '#ffb3b3',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const muzzle = new THREE.Mesh(muzzleGeo, muzzleMat);
      muzzle.position.copy(start);
      holder.add(muzzle);

      burstGroup.add(holder);
      flashEffects.push({
        group: holder,
        geometries: [beamGeo, muzzleGeo],
        materials: [beamMat, muzzleMat],
        age: 0,
        duration: 0.32,
        kind: 'beam',
      });
    },

    playBossSwapFlash(
      fromCol: number,
      fromRow: number,
      toCol: number,
      toRow: number,
    ) {
      const fromW = cellToWorld(fromCol, fromRow);
      const toW = cellToWorld(toCol, toRow);

      for (const pos of [fromW, toW]) {
        const ringGeo = new THREE.RingGeometry(0.22, 0.42, 16);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#d9a7ff',
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(pos.x, 0.08, pos.z);
        burstGroup.add(ring);
        flashEffects.push({
          group: ring,
          geometries: [ringGeo],
          materials: [ringMat],
          age: 0,
          duration: 0.36,
          kind: 'ring',
        });
      }

      const midX = (fromW.x + toW.x) * 0.5;
      const midZ = (fromW.z + toW.z) * 0.5;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fromW.x, 0.72, fromW.z),
        new THREE.Vector3(midX, 1.45, midZ),
        new THREE.Vector3(toW.x, 0.72, toW.z),
      ]);
      const arcGeo = new THREE.TubeGeometry(curve, 18, 0.045, 6, false);
      const arcMat = new THREE.MeshBasicMaterial({
        color: '#e6c2ff',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const arcMesh = new THREE.Mesh(arcGeo, arcMat);
      burstGroup.add(arcMesh);
      flashEffects.push({
        group: arcMesh,
        geometries: [arcGeo],
        materials: [arcMat],
        age: 0,
        duration: 0.34,
        kind: 'beam',
      });
    },

    playWeaverCast(
      enemyId: string,
      targetCol: number,
      targetRow: number,
      isPhantom: boolean,
    ) {
      const node = standees.get(enemyId);
      if (node) {
        node.castGlowAge = 0.34;
        node.mat.emissiveIntensity = 0.92;
      }
      const targetW = cellToWorld(targetCol, targetRow);
      const ringGeo = new THREE.RingGeometry(0.18, 0.34, 16);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: isPhantom ? '#7cc9de' : '#b294f2',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(targetW.x, 0.05, targetW.z);
      burstGroup.add(ring);
      flashEffects.push({
        group: ring,
        geometries: [ringGeo],
        materials: [ringMat],
        age: 0,
        duration: 0.34,
        kind: 'ring',
      });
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
      if (observerDangerBadge.visible) {
        const pulse = Math.sin(elapsed * 5.4);
        observerDangerBadge.position.y = 1.38 + pulse * 0.035;
        observerDangerBadge.scale.setScalar(1 + pulse * 0.055);
      }

      for (const node of standees.values()) {
        // Compute previous lunge offset and remove it before lerping base position
        let prevOffX = 0;
        let prevOffZ = 0;
        if (node.lunge) {
          const prevT = Math.min(node.lunge.age / node.lunge.duration, 1);
          const prevMag = Math.sin(prevT * Math.PI);
          prevOffX = node.lunge.dx * prevMag;
          prevOffZ = node.lunge.dz * prevMag;
        }
        const baseX = node.root.position.x - prevOffX;
        const baseZ = node.root.position.z - prevOffZ;

        const lerpAlpha = Math.min(dt * 12, 1);
        const nextBaseX = THREE.MathUtils.lerp(baseX, node.targetPos.x, lerpAlpha);
        const nextBaseZ = THREE.MathUtils.lerp(baseZ, node.targetPos.z, lerpAlpha);

        let curOffX = 0;
        let curOffZ = 0;
        if (node.lunge) {
          node.lunge.age += dt;
          const t = Math.min(node.lunge.age / node.lunge.duration, 1);
          const mag = Math.sin(t * Math.PI);
          curOffX = node.lunge.dx * mag;
          curOffZ = node.lunge.dz * mag;
          dirtyShadowFrames = Math.max(dirtyShadowFrames, 1);
          if (t >= 1) {
            node.lunge = null;
          }
        }

        node.root.position.x = nextBaseX + curOffX;
        node.root.position.z = nextBaseZ + curOffZ;

        const moveDist = Math.hypot(
          node.targetPos.x - nextBaseX,
          node.targetPos.z - nextBaseZ,
        );

        node.root.rotation.y = Math.atan2(
          camera.position.x - node.root.position.x,
          camera.position.z - node.root.position.z,
        );

        if (moveDist > 0.002) {
          dirtyShadowFrames = Math.max(dirtyShadowFrames, 1);
        }

        const baseYCenter = node.role === 'BOSS_MIRROR' ? CHAR_HEIGHT * 0.5 * 1.28 : CHAR_HEIGHT * 0.5;
        if (moveDist > 0.025) {
          const hop = Math.abs(Math.sin(elapsed * 16));
          node.mesh.position.y = baseYCenter + hop * 0.07;
          if (Math.abs(nextBaseX - baseX) > 0.002) {
            node.facingLeft = nextBaseX < baseX;
            node.spriteTex.repeat.x = node.facingLeft ? -1 : 1;
            node.spriteTex.offset.x = node.facingLeft ? 1 : 0;
          }
        } else if (node.isEcho) {
          const hover = 0.055 + Math.sin(elapsed * 3.0 + node.root.position.x) * 0.032;
          node.mesh.position.y = baseYCenter + hover;
        } else if (node.role === 'WEAVER_ENEMY') {
          const hover = 0.065 + Math.sin(elapsed * 2.1 + node.root.position.x) * 0.045;
          node.mesh.position.y = baseYCenter + hover;
        } else {
          const breath = Math.sin(elapsed * 2.4 + node.root.position.x);
          node.mesh.position.y = baseYCenter + breath * 0.012;
        }

        if (node.echoRing) {
          node.echoRing.rotation.z = elapsed * 0.4;
          node.echoRing.scale.setScalar(0.95 + Math.sin(elapsed * 3.4) * 0.05);
        }
        if (node.echoBadge) {
          node.echoBadge.position.y = 1.32 + Math.sin(elapsed * 3.2) * 0.025;
        }

        if (node.bossHalo) {
          const hp = 0.97 + Math.sin(elapsed * 2.6) * 0.04;
          node.bossHalo.scale.setScalar(hp);
        }
        if (node.bossShieldRing && node.bossShieldRing.visible) {
          node.bossShieldRing.rotation.z = elapsed * 0.5;
          const sp = 0.98 + Math.sin(elapsed * 4.2) * 0.035;
          node.bossShieldRing.scale.setScalar(sp);
        }

        if (node.castGlowAge > 0) {
          node.castGlowAge = Math.max(0, node.castGlowAge - dt);
          const glowT = node.castGlowAge / 0.34;
          node.mat.emissiveIntensity = node.baseEmissive + glowT * 0.68;
        }

        if (node.dangerBadge && node.dangerBadge.visible) {
          const pulse = Math.sin(elapsed * 5.4 + 0.6);
          node.dangerBadge.position.y = 1.38 + pulse * 0.035;
          node.dangerBadge.scale.setScalar(1 + pulse * 0.055);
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
        } else if (tn.kind === 'SMOKE' && tn.smokePuffs) {
          tn.smokePuffs.forEach((p, idx) => {
            p.position.y =
              (idx === 0 ? 0.34 : idx === 1 ? 0.44 : 0.56) +
              Math.sin(elapsed * 2.2 + idx * 1.7 + tn.group.position.x) * 0.045;
            p.rotation.y = elapsed * (0.28 + idx * 0.12);
          });
        } else if (tn.kind === 'SPRING') {
          if (tn.popAge < 0.22) {
            tn.popAge = Math.min(0.22, tn.popAge + dt);
            const t = tn.popAge / 0.22;
            tn.group.scale.setScalar(THREE.MathUtils.lerp(1.16, 1.0, 1 - Math.pow(1 - t, 3)));
          }
          if (tn.springPad) {
            tn.springPad.position.y = 0.16 + Math.sin(elapsed * 3.8 + tn.group.position.x) * 0.014;
          }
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

      for (let i = flashEffects.length - 1; i >= 0; i--) {
        const fx = flashEffects[i];
        fx.age += dt;
        const t = Math.min(fx.age / fx.duration, 1);
        if (fx.kind === 'ring') {
          fx.group.scale.setScalar(1 + t * 1.45);
        }
        for (const m of fx.materials) {
          if ('opacity' in m) {
            (m as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.95;
          }
        }
        if (t >= 1) {
          burstGroup.remove(fx.group);
          for (const g of fx.geometries) g.dispose();
          for (const m of fx.materials) m.dispose();
          flashEffects.splice(i, 1);
        }
      }
    },

    dispose() {
      clearIntents();
      for (const node of standees.values()) {
        node.mat.dispose();
        node.spriteTex.dispose();
        node.ghostMat?.dispose();
        node.dangerBadgeMat?.dispose();
      }
      standees.clear();
      for (const tn of tileNodes.values()) tn.glitchMat?.dispose();
      tileNodes.clear();
      for (const b of bursts) {
        b.geo.dispose();
        b.mat.dispose();
      }
      bursts.length = 0;
      for (const fx of flashEffects) {
        burstGroup.remove(fx.group);
        for (const g of fx.geometries) g.dispose();
        for (const m of fx.materials) m.dispose();
      }
      flashEffects.length = 0;
      for (const tex of dangerBadgeTextures.values()) {
        tex.dispose();
      }
      dangerBadgeTextures.clear();
      observerDangerBadgeMat.dispose();
      repositionLineMat.dispose();
      repositionFrameMat.dispose();
      repositionFillMat.dispose();
      bossHaloGeo.dispose();
      bossHaloMat.dispose();
      bossShieldGeo.dispose();
      bossShieldMat.dispose();
      bossRayLineMat.dispose();
      bossRayGroundMat.dispose();
      bossSwapLineMat.dispose();
      bossSwapFrameMat.dispose();
      echoRingGeo.dispose();
      echoRingMat.dispose();
      echoBadgeTex.dispose();
      echoBadgeGeo.dispose();
      echoBadgeMat.dispose();
      coverBodyGeo.dispose();
      coverCapGeo.dispose();
      coverBodyMat.dispose();
      coverCapMat.dispose();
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
      statusPipGeo.dispose();
      moveReadyMat.dispose();
      skillReadyMat.dispose();
      statusSpentMat.dispose();
      dangerBadgeGeo.dispose();
      sniperChargeGeo.dispose();
      sniperChargeMat.dispose();
      sniperChargeFfMat.dispose();
      sniperReticleOuterGeo.dispose();
      sniperReticleTickGeo.dispose();
      sniperReticleMat.dispose();
      sniperReticleFfMat.dispose();
      riftBaseGeo.dispose();
      riftBaseMat.dispose();
      bridgeGeo.dispose();
      bridgeMat.dispose();
      smokePuffGeo.dispose();
      smokePuffMat.dispose();
      springBaseGeo.dispose();
      springCoilGeo.dispose();
      springPadGeo.dispose();
      springBaseMat.dispose();
      springBrassMat.dispose();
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
