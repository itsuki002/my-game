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
  setPlayerTurnActive: (active: boolean) => void;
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
  playDisplacementTrail: (
    fromCol: number,
    fromRow: number,
    toCol: number,
    toRow: number,
    collided: boolean,
  ) => void;
  playInsightBeam: (
    fromCol: number,
    fromRow: number,
    toCol: number,
    toRow: number,
    isCascade?: boolean,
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
  isSelected: boolean;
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
  factionBase: THREE.Mesh;
  selectPulseRing: THREE.Mesh;
  selectPointer: THREE.Mesh;
  echoBadge: THREE.Mesh | null;
  anchorRing: THREE.Group;
  bossShieldRing: THREE.Mesh | null;
  unfocusedMark: THREE.Group;
  hpGroup: THREE.Group;
  hpBgStrip: THREE.Mesh;
  hpPips: THREE.Mesh[];
  identityBadge: THREE.Mesh | null;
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

function makePixelTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function buildFlatRibbonGeo(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  width: number,
  y: number,
): THREE.BufferGeometry {
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * (width * 0.5);
  const nz = (dx / len) * (width * 0.5);
  const positions = new Float32Array([
    p0.x - nx, y, p0.z - nz,
    p0.x + nx, y, p0.z + nz,
    p1.x + nx, y, p1.z + nz,
    p1.x - nx, y, p1.z - nz,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

function createFakeShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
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
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Pixel solid circle ring base (Allies: warm amber for Pusher/Conductor, sky cyan for Observer/Astral). */
function buildCircleBaseTex(
  outline: string,
  ring: string,
  innerRim: string,
  fillRgba: string,
): THREE.CanvasTexture {
  return makePixelTex(48, 48, (ctx) => {
    const cx = 23.5;
    const cy = 23.5;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= 15.2) {
          ctx.fillStyle = fillRgba;
          ctx.fillRect(x, y, 1, 1);
        } else if (d <= 16.5) {
          ctx.fillStyle = innerRim;
          ctx.fillRect(x, y, 1, 1);
        } else if (d <= 19.6) {
          ctx.fillStyle = ring;
          ctx.fillRect(x, y, 1, 1);
        } else if (d <= 22.0) {
          ctx.fillStyle = outline;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    // Thin dark inner separator for extra punch on bright marble
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 14.3 && d <= 15.3) {
          ctx.fillStyle = outline;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });
}

/** Pixel double thin cyan circle ring base for Echo units (isEcho: true). */
function buildEchoBaseTex(): THREE.CanvasTexture {
  return makePixelTex(48, 48, (ctx) => {
    const cx = 23.5;
    const cy = 23.5;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if ((d >= 20.6 && d <= 22.0) || (d >= 16.8 && d <= 18.0) || (d >= 12.6 && d <= 13.8)) {
          ctx.fillStyle = '#0b2530';
          ctx.fillRect(x, y, 1, 1);
        } else if (d > 18.0 && d < 20.6) {
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(x, y, 1, 1);
        } else if (d > 13.8 && d < 16.0) {
          ctx.fillStyle = '#a5f3fc';
          ctx.fillRect(x, y, 1, 1);
        } else if (d < 12.6) {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });
}

/** Pixel sharp pointed diamond base (Enemy real body: crimson/orange-red with dark #2a0a10 outline). */
function buildDiamondBaseTex(dashed: boolean): THREE.CanvasTexture {
  return makePixelTex(48, 48, (ctx) => {
    const cx = 23.5;
    const cy = 23.5;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const md = Math.abs(x - cx) + Math.abs(y - cy);
        if (dashed) {
          // Segmented dashed purple/magenta diamond for phantoms
          const sidePhase = Math.floor((Math.abs(x - cx) + (y >= cy ? 4 : 0)) / 3);
          const isGap = sidePhase % 2 === 1 && md >= 15.8;
          if (isGap) continue;
          if (md >= 19.6 && md <= 22.2) {
            ctx.fillStyle = '#260e33';
            ctx.fillRect(x, y, 1, 1);
          } else if (md >= 16.8 && md < 19.6) {
            ctx.fillStyle = (x + y) % 5 === 0 ? '#f5d0fe' : '#d946ef';
            ctx.fillRect(x, y, 1, 1);
          } else if (md >= 15.6 && md < 16.8) {
            ctx.fillStyle = '#260e33';
            ctx.fillRect(x, y, 1, 1);
          } else if (md < 15.6) {
            ctx.fillStyle = 'rgba(217, 70, 239, 0.14)';
            ctx.fillRect(x, y, 1, 1);
          }
        } else {
          // Solid sharp pointed diamond for real enemies
          if (md >= 19.8 && md <= 22.8) {
            ctx.fillStyle = '#2a0a10';
            ctx.fillRect(x, y, 1, 1);
          } else if (md >= 16.2 && md < 19.8) {
            const nearTip = Math.abs(x - cx) < 4 || Math.abs(y - cy) < 4;
            ctx.fillStyle = nearTip ? '#f97316' : '#ef4444';
            ctx.fillRect(x, y, 1, 1);
          } else if (md >= 14.8 && md < 16.2) {
            ctx.fillStyle = '#2a0a10';
            ctx.fillRect(x, y, 1, 1);
          } else if (md < 14.8) {
            ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
  });
}

/** Double-layer crimson-gold pointed diamond base for Boss「三面穿衣镜」. */
function buildBossDiamondBaseTex(): THREE.CanvasTexture {
  return makePixelTex(64, 64, (ctx) => {
    const cx = 31.5;
    const cy = 31.5;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const md = Math.abs(x - cx) + Math.abs(y - cy);
        const nearTip = Math.abs(x - cx) < 5 || Math.abs(y - cy) < 5;
        if (md >= 27.6 && md <= 30.8) {
          ctx.fillStyle = '#2a0a10';
          ctx.fillRect(x, y, 1, 1);
        } else if (md >= 23.6 && md < 27.6) {
          ctx.fillStyle = nearTip ? '#fbbf24' : '#ef4444';
          ctx.fillRect(x, y, 1, 1);
        } else if (md >= 21.8 && md < 23.6) {
          ctx.fillStyle = '#2a0a10';
          ctx.fillRect(x, y, 1, 1);
        } else if (md >= 17.6 && md < 20.0) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(x, y, 1, 1);
        } else if (md >= 15.8 && md < 17.6) {
          ctx.fillStyle = '#2a0a10';
          ctx.fillRect(x, y, 1, 1);
        } else if (md < 15.8) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });
}

/** High-contrast pulsing selection ring around active ally's foot. */
function buildSelectPulseRingTex(): THREE.CanvasTexture {
  return makePixelTex(48, 48, (ctx) => {
    const cx = 23.5;
    const cy = 23.5;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d >= 21.4 && d <= 23.4) {
          ctx.fillStyle = '#0c111d';
          ctx.fillRect(x, y, 1, 1);
        } else if (d >= 19.6 && d < 21.4) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(x, y, 1, 1);
        } else if (d >= 18.2 && d < 19.6) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, y, 1, 1);
        } else if (d >= 16.8 && d < 18.2) {
          ctx.fillStyle = '#0c111d';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });
}

/** High-contrast bouncing inverted triangle pointer (▼) above active selected ally. */
function buildSelectPointerTex(): THREE.CanvasTexture {
  return makePixelTex(24, 24, (ctx) => {
    ctx.clearRect(0, 0, 24, 24);
    for (let y = 2; y <= 21; y++) {
      const progress = (y - 2) / 19;
      const halfW = Math.round((1 - progress) * 10);
      for (let x = 12 - halfW; x <= 11 + halfW; x++) {
        const edgeDistX = Math.min(x - (12 - halfW), (11 + halfW) - x);
        const isOutline = y <= 4 || y >= 19 || edgeDistX <= 1;
        if (isOutline) {
          ctx.fillStyle = '#0c111d';
        } else if (y >= 7 && y <= 14 && Math.abs(x - 11.5) <= Math.max(0, (1 - (y - 5) / 12) * 5)) {
          ctx.fillStyle = '#ffffff';
        } else {
          ctx.fillStyle = '#facc15';
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
}

/** Compact 28x28 pixel identity badge (行 / 列 / 观 / 星) sitting left of ally HP bar. */
function buildIdentityBadgeTex(
  glyph: string,
  borderHex: string,
  bgHex: string,
  textHex: string,
): THREE.CanvasTexture {
  return makePixelTex(28, 28, (ctx) => {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 28, 28);
    ctx.fillStyle = borderHex;
    ctx.fillRect(2, 2, 24, 24);
    ctx.fillStyle = bgHex;
    ctx.fillRect(4, 4, 20, 20);
    ctx.fillStyle = textHex;
    ctx.font = '900 15px "Noto Serif SC", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, 14, 15);
  });
}

/** Upgraded 76x30 Echo badge with top identity-color accent stripe. */
function buildEchoBadgeTex(accentHex: string): THREE.CanvasTexture {
  return makePixelTex(76, 30, (ctx) => {
    ctx.fillStyle = '#091520';
    ctx.fillRect(0, 0, 76, 30);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(2, 2, 72, 26);
    ctx.fillStyle = '#0b2230';
    ctx.fillRect(4, 4, 68, 22);
    // Identity accent bar along top inside frame
    ctx.fillStyle = accentHex;
    ctx.fillRect(4, 4, 68, 4);
    ctx.fillStyle = '#e0faff';
    ctx.font = '700 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('残响', 38, 17);
  });
}

/** Dark-outlined 32x32 pixel shockwave ring texture for combat bursts & casts. */
function buildShockwaveTex(outline: string, outerColor: string, innerColor: string): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    const cx = 15.5;
    const cy = 15.5;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if ((d >= 13.0 && d <= 15.2) || (d >= 7.8 && d <= 9.2)) {
          ctx.fillStyle = outline;
          ctx.fillRect(x, y, 1, 1);
        } else if (d > 10.6 && d < 13.0) {
          ctx.fillStyle = outerColor;
          ctx.fillRect(x, y, 1, 1);
        } else if (d > 9.2 && d <= 10.6) {
          ctx.fillStyle = innerColor;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });
}

/** 8x8 pixel spark particle with dark border so sparks read clearly on pure white Boss floors. */
function buildSparkSpriteTex(): THREE.CanvasTexture {
  return makePixelTex(8, 8, (ctx) => {
    ctx.fillStyle = '#121622';
    ctx.fillRect(1, 0, 6, 8);
    ctx.fillRect(0, 1, 8, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 1, 4, 6);
    ctx.fillRect(1, 2, 6, 4);
  });
}

/** Dark-outlined enemy intent target tile (32x32 NormalBlending). */
function buildIntentTileTex(outline: string, border: string, fillRgba: string): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    ctx.fillStyle = fillRgba;
    ctx.fillRect(3, 3, 26, 26);
    ctx.fillStyle = outline;
    ctx.fillRect(0, 0, 32, 4);
    ctx.fillRect(0, 28, 32, 4);
    ctx.fillRect(0, 0, 4, 32);
    ctx.fillRect(28, 0, 4, 32);
    ctx.fillStyle = border;
    ctx.fillRect(1, 1, 30, 2);
    ctx.fillRect(1, 29, 30, 2);
    ctx.fillRect(1, 1, 2, 30);
    ctx.fillRect(29, 1, 2, 30);
  });
}

/** Dark-outlined sniper / Boss target lock reticle (32x32 NormalBlending). */
function buildSniperReticleTex(outline: string, core: string): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    const cx = 15.5;
    const cy = 15.5;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d >= 11.8 && d <= 14.8) {
          ctx.fillStyle = d < 12.6 || d > 14.0 ? outline : core;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    // 4 dark-outlined cardinal ticks
    ctx.fillStyle = outline;
    ctx.fillRect(14, 0, 4, 7);
    ctx.fillRect(14, 25, 4, 7);
    ctx.fillRect(0, 14, 7, 4);
    ctx.fillRect(25, 14, 7, 4);
    ctx.fillStyle = core;
    ctx.fillRect(15, 1, 2, 5);
    ctx.fillRect(15, 26, 2, 5);
    ctx.fillRect(1, 15, 5, 2);
    ctx.fillRect(26, 15, 5, 2);
  });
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

  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];
  const extraTexs: THREE.Texture[] = [];
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    extraGeos.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    extraMats.push(m);
    return m;
  };
  const tTex = <T extends THREE.Texture>(t: T): T => {
    extraTexs.push(t);
    return t;
  };

  // --- Stage 14.1 Geometric Faction Bases (Shape + Color + Dark Outline, NormalBlending) ---
  const baseDiscGeo = tGeo(new THREE.PlaneGeometry(0.86, 0.86));
  baseDiscGeo.rotateX(-Math.PI / 2);
  const baseEchoDiscGeo = tGeo(new THREE.PlaneGeometry(0.88, 0.88));
  baseEchoDiscGeo.rotateX(-Math.PI / 2);
  const baseDiamondGeo = tGeo(new THREE.PlaneGeometry(0.92, 0.92));
  baseDiamondGeo.rotateX(-Math.PI / 2);
  const baseBossDiamondGeo = tGeo(new THREE.PlaneGeometry(1.18, 1.18));
  baseBossDiamondGeo.rotateX(-Math.PI / 2);

  const baseAllyPusherTex = tTex(
    buildCircleBaseTex('#101a2b', '#f59e0b', '#fef08a', 'rgba(245, 158, 11, 0.16)'),
  );
  const baseAllyObserverTex = tTex(
    buildCircleBaseTex('#101a2b', '#38bdf8', '#e0f2fe', 'rgba(56, 189, 248, 0.16)'),
  );
  const baseEchoTex = tTex(buildEchoBaseTex());
  const baseEnemyRealTex = tTex(buildDiamondBaseTex(false));
  const basePhantomTex = tTex(buildDiamondBaseTex(true));
  const baseBossMirrorTex = tTex(buildBossDiamondBaseTex());

  const makeBaseMat = (map: THREE.Texture) =>
    tMat(
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        fog: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
      }),
    );

  const baseAllyPusherMat = makeBaseMat(baseAllyPusherTex);
  const baseAllyObserverMat = makeBaseMat(baseAllyObserverTex);
  const baseEchoMat = makeBaseMat(baseEchoTex);
  const baseEnemyRealMat = makeBaseMat(baseEnemyRealTex);
  const basePhantomMat = makeBaseMat(basePhantomTex);
  const baseBossMirrorMat = makeBaseMat(baseBossMirrorTex);

  // Active Selection Foot Pulse Ring & Bouncing Inverted Triangle Pointer (▼)
  const selectPulseGeo = tGeo(new THREE.PlaneGeometry(1.06, 1.06));
  selectPulseGeo.rotateX(-Math.PI / 2);
  const selectPulseTex = tTex(buildSelectPulseRingTex());
  const selectPulseMat = tMat(
    new THREE.MeshBasicMaterial({
      map: selectPulseTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
  );

  const selectPointerGeo = tGeo(new THREE.PlaneGeometry(0.26, 0.24));
  const selectPointerTex = tTex(buildSelectPointerTex());
  const selectPointerMat = tMat(
    new THREE.MeshBasicMaterial({
      map: selectPointerTex,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      fog: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
  );

  // Compact 28x28 Ally Identity Pixel Badges (行 / 列 / 观 / 星)
  const identityBadgeGeo = tGeo(new THREE.PlaneGeometry(0.22, 0.22));
  const idBadgePusherTex = tTex(buildIdentityBadgeTex('行', '#f59e0b', '#1c140a', '#fef3c7'));
  const idBadgeConductorTex = tTex(buildIdentityBadgeTex('列', '#f59e0b', '#1c140a', '#fef3c7'));
  const idBadgeObserverTex = tTex(buildIdentityBadgeTex('观', '#38bdf8', '#0b1a29', '#e0f2fe'));
  const idBadgeAstralTex = tTex(buildIdentityBadgeTex('星', '#38bdf8', '#0b1a29', '#e0f2fe'));
  const makeBadgeMat = (map: THREE.Texture) =>
    tMat(
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        fog: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
      }),
    );
  const idBadgePusherMat = makeBadgeMat(idBadgePusherTex);
  const idBadgeConductorMat = makeBadgeMat(idBadgeConductorTex);
  const idBadgeObserverMat = makeBadgeMat(idBadgeObserverTex);
  const idBadgeAstralMat = makeBadgeMat(idBadgeAstralTex);

  // Dark charcoal backing pill behind HP pips & action pips for crisp light-floor readability
  const hpBgGeo = tGeo(new THREE.PlaneGeometry(1, 0.14));
  const hpBgMat = tMat(
    new THREE.MeshBasicMaterial({
      color: '#101726',
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      fog: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
  );

  // Anchored octagonal iron + antique-gold ring
  const anchorOuterGeo = new THREE.RingGeometry(0.36, 0.44, 8);
  anchorOuterGeo.rotateX(-Math.PI / 2);
  const anchorInnerGeo = new THREE.RingGeometry(0.27, 0.31, 8);
  anchorInnerGeo.rotateX(-Math.PI / 2);
  const anchorOuterMat = new THREE.MeshBasicMaterial({
    color: '#1f2937',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const anchorInnerMat = new THREE.MeshBasicMaterial({
    color: '#eab308',
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });

  // Unfocused warm-amber reticle brackets & top diamond pip
  const unfocusBarHGeo = new THREE.PlaneGeometry(0.11, 0.028);
  const unfocusBarVGeo = new THREE.PlaneGeometry(0.028, 0.11);
  const unfocusDiamondGeo = new THREE.PlaneGeometry(0.085, 0.085);
  const unfocusMat = new THREE.MeshBasicMaterial({
    color: '#f59e0b',
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });

  const hpPipGeo = new THREE.PlaneGeometry(0.095, 0.06);
  const hpAllyMat = new THREE.MeshBasicMaterial({ color: '#f5c06b', side: THREE.DoubleSide });
  const hpEnemyMat = new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide });
  const hpEmptyMat = new THREE.MeshBasicMaterial({ color: '#262938', side: THREE.DoubleSide });

  // Ally action status micro-pips (cool cyan = move ready, warm gold = skill ready)
  const statusPipGeo = new THREE.CircleGeometry(0.036, 12);
  const moveReadyMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide });
  const skillReadyMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide });
  const statusSpentMat = new THREE.MeshBasicMaterial({ color: '#334155', side: THREE.DoubleSide });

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
      ctx2d.imageSmoothingEnabled = false;
      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      ctx2d.fillStyle = '#14090d';
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      ctx2d.fillStyle = '#ef4444';
      ctx2d.fillRect(2, 2, canvas.width - 4, canvas.height - 4);
      ctx2d.fillStyle = '#2e0e14';
      ctx2d.fillRect(4, 4, canvas.width - 8, canvas.height - 8);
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

  // Enhanced Sniper Ray charge dot (dark outer + bright core) & dark-outlined target reticles
  const sniperChargeGeo = new THREE.SphereGeometry(0.072, 10, 10);
  const sniperChargeOuterGeo = tGeo(new THREE.SphereGeometry(0.105, 10, 10));
  const sniperChargeOuterMat = tMat(new THREE.MeshBasicMaterial({ color: '#2a0912', fog: false }));
  const sniperChargeMat = new THREE.MeshBasicMaterial({ color: '#ff4d4d', fog: false });
  const sniperChargeFfMat = new THREE.MeshBasicMaterial({ color: '#fb923c', fog: false });

  const sniperReticleGeo = tGeo(new THREE.PlaneGeometry(0.96, 0.96));
  sniperReticleGeo.rotateX(-Math.PI / 2);
  const sniperReticleTex = tTex(buildSniperReticleTex('#2a0a10', '#ef4444'));
  const sniperReticleFfTex = tTex(buildSniperReticleTex('#2c1006', '#fb923c'));
  const sniperReticleMat = new THREE.MeshBasicMaterial({
    map: sniperReticleTex,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const sniperReticleFfMat = new THREE.MeshBasicMaterial({
    map: sniperReticleFfTex,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  // Dark-outlined Shockwave & Spark Sprite textures (NormalBlending only)
  const shockPushTex = tTex(buildShockwaveTex('#1c1208', '#f59e0b', '#fffbeb'));
  const shockInsightTex = tTex(buildShockwaveTex('#1e1038', '#38bdf8', '#fde047'));
  const shockDangerTex = tTex(buildShockwaveTex('#240a18', '#ef4444', '#e879f9'));
  const sparkSpriteTex = tTex(buildSparkSpriteTex());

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

  // Dark-outlined Intent Target Tiles (32x32 NormalBlending) & Dual-Shell Ray Telegraph Materials
  const intentTileGeo = tGeo(new THREE.PlaneGeometry(0.92, 0.92));
  intentTileGeo.rotateX(-Math.PI / 2);
  const intentTileDangerTex = tTex(buildIntentTileTex('#2a0a10', '#ef4444', 'rgba(239, 68, 68, 0.28)'));
  const intentTileFfTex = tTex(buildIntentTileTex('#2c1006', '#fb923c', 'rgba(251, 146, 60, 0.32)'));
  const intentTileRiftTex = tTex(buildIntentTileTex('#1e1038', '#a855f7', 'rgba(168, 85, 247, 0.28)'));
  const intentTilePhantomTex = tTex(buildIntentTileTex('#0e2936', '#22d3ee', 'rgba(34, 211, 238, 0.26)'));
  const intentTileRepoTex = tTex(buildIntentTileTex('#2a1f0a', '#eab308', 'rgba(234, 179, 8, 0.22)'));

  const makeIntentTileMat = (map: THREE.Texture, opacity = 0.78) =>
    tMat(
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity,
        depthWrite: false,
        fog: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
      }),
    );
  const intentTileDangerMat = makeIntentTileMat(intentTileDangerTex, 0.8);
  const intentTileFfMat = makeIntentTileMat(intentTileFfTex, 0.88);
  const intentTileRiftMat = makeIntentTileMat(intentTileRiftTex, 0.82);
  const intentTilePhantomMat = makeIntentTileMat(intentTilePhantomTex, 0.82);
  const intentTileRepoMat = makeIntentTileMat(intentTileRepoTex, 0.74);

  const makeSolidMat = (color: string, opacity: number) =>
    tMat(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        fog: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
      }),
    );
  const rayDarkCrimsonMat = makeSolidMat('#2a0912', 0.8);
  const rayCoreCrimsonMat = makeSolidMat('#ff4d4d', 0.96);
  const rayDarkFfMat = makeSolidMat('#2e1406', 0.82);
  const rayCoreFfMat = makeSolidMat('#fb923c', 0.98);
  const rayDarkBossMat = makeSolidMat('#240c36', 0.82);
  const rayCoreBossMat = makeSolidMat('#e879f9', 0.96);
  const groundDarkCrimsonMat = makeSolidMat('#2a0912', 0.72);
  const groundCoreCrimsonMat = makeSolidMat('#ef4444', 0.92);
  const groundDarkFfMat = makeSolidMat('#2e1406', 0.74);
  const groundCoreFfMat = makeSolidMat('#fb923c', 0.94);
  const groundDarkBossMat = makeSolidMat('#240c36', 0.74);
  const groundCoreBossMat = makeSolidMat('#d946ef', 0.94);

  const intentLineMat = new THREE.LineDashedMaterial({
    color: '#ef4444',
    dashSize: 0.16,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
  });
  const intentLineDarkMat = tMat(
    new THREE.LineBasicMaterial({
      color: '#2a0912',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false,
    }),
  );
  const sniperFfLineMat = new THREE.LineDashedMaterial({
    color: '#fb923c',
    dashSize: 0.22,
    gapSize: 0.09,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    fog: false,
  });
  const weaverRiftLineMat = new THREE.LineDashedMaterial({
    color: '#a855f7',
    dashSize: 0.15,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
  });
  const weaverPhantomLineMat = new THREE.LineDashedMaterial({
    color: '#22d3ee',
    dashSize: 0.15,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
  });
  const repositionLineMat = new THREE.LineDashedMaterial({
    color: '#eab308',
    dashSize: 0.14,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    fog: false,
  });
  const bossSwapLineMat = new THREE.LineDashedMaterial({
    color: '#d946ef',
    dashSize: 0.16,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    fog: false,
  });
  const bossSwapLineDarkMat = tMat(
    new THREE.LineBasicMaterial({
      color: '#240c36',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      fog: false,
    }),
  );

  // Boss Mirror shield ring (cyan hex/12-gon when mirror shield active)
  const bossShieldGeo = new THREE.RingGeometry(0.56, 0.65, 12);
  bossShieldGeo.rotateX(-Math.PI / 2);
  const bossShieldMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });

  // Upgraded Echo badges (identity-color accent stripe at top)
  const echoBadgePusherTex = tTex(buildEchoBadgeTex('#f59e0b'));
  const echoBadgeObserverTex = tTex(buildEchoBadgeTex('#38bdf8'));
  const echoBadgeGeo = new THREE.PlaneGeometry(0.56, 0.22);
  const echoBadgePusherMat = makeBadgeMat(echoBadgePusherTex);
  const echoBadgeObserverMat = makeBadgeMat(echoBadgeObserverTex);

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

  // Observer diegetic anchor (sky-cyan circle base, identity badge, selection pulse & bouncing pointer)
  const observerAnchor = new THREE.Group();
  const observerBase = new THREE.Mesh(baseDiscGeo, baseAllyObserverMat);
  observerBase.position.y = 0.025;
  observerBase.renderOrder = 5;
  observerAnchor.add(observerBase);

  const observerSelectPulse = new THREE.Mesh(selectPulseGeo, selectPulseMat);
  observerSelectPulse.position.y = 0.027;
  observerSelectPulse.renderOrder = 6;
  observerSelectPulse.visible = false;
  observerAnchor.add(observerSelectPulse);

  const observerSelectPointer = new THREE.Mesh(selectPointerGeo, selectPointerMat);
  observerSelectPointer.position.y = 1.4;
  observerSelectPointer.renderOrder = 9;
  observerSelectPointer.visible = false;
  observerAnchor.add(observerSelectPointer);

  const observerHpGroup = new THREE.Group();
  observerHpGroup.position.y = 1.14;
  observerAnchor.add(observerHpGroup);
  const observerHpBgStrip = new THREE.Mesh(hpBgGeo, hpBgMat);
  observerHpBgStrip.position.z = -0.004;
  observerHpBgStrip.renderOrder = 7;
  const observerIdentityBadge = new THREE.Mesh(identityBadgeGeo, idBadgeObserverMat);
  observerIdentityBadge.renderOrder = 8;
  const observerHpPips: THREE.Mesh[] = [];
  const observerMovePip = new THREE.Mesh(statusPipGeo, moveReadyMat);
  observerMovePip.renderOrder = 8;
  const observerSkillPip1 = new THREE.Mesh(statusPipGeo, skillReadyMat);
  observerSkillPip1.renderOrder = 8;
  const observerSkillPip2 = new THREE.Mesh(statusPipGeo, skillReadyMat);
  observerSkillPip2.renderOrder = 8;
  observerHpGroup.add(
    observerHpBgStrip,
    observerIdentityBadge,
    observerMovePip,
    observerSkillPip1,
    observerSkillPip2,
  );

  const observerDangerBadgeMat = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const observerDangerBadge = new THREE.Mesh(dangerBadgeGeo, observerDangerBadgeMat);
  observerDangerBadge.position.y = 1.38;
  observerDangerBadge.renderOrder = 8;
  observerDangerBadge.visible = false;
  observerAnchor.add(observerDangerBadge);
  unitsGroup.add(observerAnchor);

  let observerSelected = false;
  let playerTurnActive = true;
  const upAxis = new THREE.Vector3(0, 1, 0);

  const standees = new Map<string, StandeeNode>();
  const tileNodes = new Map<string, TileNode>();
  const intentDisposables: THREE.BufferGeometry[] = [];
  const bursts: BurstState[] = [];
  const flashEffects: FlashEffect[] = [];

  const updateHpGroup = (
    container: THREE.Group,
    bgStrip: THREE.Mesh,
    pips: THREE.Mesh[],
    hp: number,
    maxHp: number,
    isAlly: boolean,
    identityBadge?: THREE.Mesh | null,
    movePip?: THREE.Mesh | null,
    skillPip1?: THREE.Mesh | null,
    skillPip2?: THREE.Mesh | null,
    movesLeft?: number,
    skillUsesLeft?: number,
  ) => {
    while (pips.length < maxHp) {
      const pip = new THREE.Mesh(hpPipGeo, hpEmptyMat);
      pip.renderOrder = 8;
      container.add(pip);
      pips.push(pip);
    }
    const spacing = 0.135;
    const totalW = (maxHp - 1) * spacing;
    const hasAllyMeta = Boolean(isAlly && movePip && skillPip1 && skillPip2);
    const leftShift = hasAllyMeta ? -0.115 : 0;
    const leftEdge = -totalW * 0.5 + leftShift;
    const rightEdge = totalW * 0.5 + leftShift;

    for (let i = 0; i < pips.length; i++) {
      const pip = pips[i];
      if (i < maxHp) {
        pip.visible = true;
        pip.position.set(i * spacing + leftEdge, 0, 0.002);
        pip.material = i < hp ? (isAlly ? hpAllyMat : hpEnemyMat) : hpEmptyMat;
      } else {
        pip.visible = false;
      }
    }

    if (identityBadge) {
      if (isAlly) {
        identityBadge.visible = true;
        identityBadge.position.set(leftEdge - 0.165, 0, 0.004);
      } else {
        identityBadge.visible = false;
      }
    }

    if (hasAllyMeta && movePip && skillPip1 && skillPip2) {
      const mLeft = movesLeft ?? 0;
      const sLeft = skillUsesLeft ?? 0;
      movePip.visible = true;
      skillPip1.visible = true;
      skillPip2.visible = true;
      movePip.position.set(rightEdge + 0.115, 0, 0.003);
      skillPip1.position.set(rightEdge + 0.21, 0, 0.003);
      skillPip2.position.set(rightEdge + 0.305, 0, 0.003);
      movePip.material = mLeft > 0 ? moveReadyMat : statusSpentMat;
      skillPip1.material = sLeft >= 1 ? skillReadyMat : statusSpentMat;
      skillPip2.material = sLeft >= 2 ? skillReadyMat : statusSpentMat;

      const bgMinX = identityBadge ? leftEdge - 0.065 : leftEdge - 0.08;
      const bgMaxX = rightEdge + 0.365;
      bgStrip.scale.set(Math.max(0.24, bgMaxX - bgMinX), 1, 1);
      bgStrip.position.set((bgMinX + bgMaxX) * 0.5, 0, -0.004);
    } else {
      if (movePip) movePip.visible = false;
      if (skillPip1) skillPip1.visible = false;
      if (skillPip2) skillPip2.visible = false;
      bgStrip.scale.set(Math.max(0.22, totalW + 0.18), 1, 1);
      bgStrip.position.set(0, 0, -0.004);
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

    const getIdentityBadgeMat = () => {
      if (desc.role === 'OBSERVER') {
        return observerPersona === 'ASTRAL_LIBRARIAN' ? idBadgeAstralMat : idBadgeObserverMat;
      }
      return persona === 'CONDUCTOR' ? idBadgeConductorMat : idBadgePusherMat;
    };

    // Geometric faction base disc (Shape + Color + Dark Outline, renderOrder: 5)
    let factionBaseGeo: THREE.BufferGeometry;
    let factionBaseMat: THREE.MeshBasicMaterial;
    if (isEcho) {
      factionBaseGeo = baseEchoDiscGeo;
      factionBaseMat = baseEchoMat;
    } else if (desc.team === 'ALLY') {
      factionBaseGeo = baseDiscGeo;
      factionBaseMat = desc.role === 'OBSERVER' ? baseAllyObserverMat : baseAllyPusherMat;
    } else if (isBoss) {
      factionBaseGeo = baseBossDiamondGeo;
      factionBaseMat = baseBossMirrorMat;
    } else if (desc.isPhantom && !hideTell) {
      factionBaseGeo = baseDiamondGeo;
      factionBaseMat = basePhantomMat;
    } else {
      factionBaseGeo = baseDiamondGeo;
      factionBaseMat = baseEnemyRealMat;
    }
    const factionBase = new THREE.Mesh(factionBaseGeo, factionBaseMat);
    factionBase.position.y = 0.025;
    factionBase.renderOrder = 5;
    root.add(factionBase);

    let echoBadge: THREE.Mesh | null = null;
    if (isEcho) {
      echoBadge = new THREE.Mesh(
        echoBadgeGeo,
        desc.role === 'OBSERVER' ? echoBadgeObserverMat : echoBadgePusherMat,
      );
      echoBadge.position.y = 1.36;
      echoBadge.renderOrder = 8;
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

    // Active selection pulsing foot ring & bouncing inverted triangle pointer (▼)
    const selectPulseRing = new THREE.Mesh(selectPulseGeo, selectPulseMat);
    selectPulseRing.position.y = 0.027;
    selectPulseRing.renderOrder = 6;
    selectPulseRing.visible = desc.selected && playerTurnActive;
    root.add(selectPulseRing);

    const selectPointer = new THREE.Mesh(selectPointerGeo, selectPointerMat);
    selectPointer.position.y = 1.4;
    selectPointer.renderOrder = 9;
    selectPointer.visible = desc.selected && playerTurnActive;
    root.add(selectPointer);

    const anchorRing = new THREE.Group();
    anchorRing.position.y = 0.029;
    const outerAnchor = new THREE.Mesh(anchorOuterGeo, anchorOuterMat);
    outerAnchor.renderOrder = 6;
    const innerAnchor = new THREE.Mesh(anchorInnerGeo, anchorInnerMat);
    innerAnchor.position.y = 0.0015;
    innerAnchor.renderOrder = 6;
    anchorRing.add(outerAnchor, innerAnchor);
    if (isBoss) anchorRing.scale.setScalar(1.18);
    anchorRing.visible = desc.anchored;
    root.add(anchorRing);

    let bossShieldRing: THREE.Mesh | null = null;
    if (isBoss) {
      bossShieldRing = new THREE.Mesh(bossShieldGeo, bossShieldMat);
      bossShieldRing.position.y = 0.03;
      bossShieldRing.renderOrder = 6;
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
    const hpBgStrip = new THREE.Mesh(hpBgGeo, hpBgMat);
    hpBgStrip.position.z = -0.004;
    hpBgStrip.renderOrder = 7;
    hpGroup.add(hpBgStrip);

    const hpPips: THREE.Mesh[] = [];
    let identityBadge: THREE.Mesh | null = null;
    let movePip: THREE.Mesh | null = null;
    let skillPip1: THREE.Mesh | null = null;
    let skillPip2: THREE.Mesh | null = null;
    let dangerBadge: THREE.Mesh | null = null;
    let dangerBadgeMat: THREE.MeshBasicMaterial | null = null;

    if (desc.team === 'ALLY') {
      identityBadge = new THREE.Mesh(identityBadgeGeo, getIdentityBadgeMat());
      identityBadge.renderOrder = 8;
      movePip = new THREE.Mesh(statusPipGeo, moveReadyMat);
      movePip.renderOrder = 8;
      skillPip1 = new THREE.Mesh(statusPipGeo, skillReadyMat);
      skillPip1.renderOrder = 8;
      skillPip2 = new THREE.Mesh(statusPipGeo, skillReadyMat);
      skillPip2.renderOrder = 8;
      hpGroup.add(identityBadge, movePip, skillPip1, skillPip2);

      dangerBadgeMat = new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
      });
      dangerBadge = new THREE.Mesh(dangerBadgeGeo, dangerBadgeMat);
      dangerBadge.position.y = isEcho ? 1.56 : 1.38;
      dangerBadge.renderOrder = 8;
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
      hpBgStrip,
      hpPips,
      desc.hp,
      desc.maxHp,
      desc.team === 'ALLY',
      identityBadge,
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
      isSelected: desc.selected,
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
      factionBase,
      selectPulseRing,
      selectPointer,
      echoBadge,
      anchorRing,
      bossShieldRing,
      unfocusedMark,
      hpGroup,
      hpBgStrip,
      hpPips,
      identityBadge,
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

  const addDualLaserTelegraph = (
    pFrom: THREE.Vector3,
    pTo: THREE.Vector3,
    heightY: number,
    tone: 'CRIMSON' | 'FF' | 'BOSS',
  ) => {
    const start = new THREE.Vector3(pFrom.x, heightY, pFrom.z);
    const end = new THREE.Vector3(pTo.x, heightY, pTo.z);
    const dir = end.clone().sub(start);
    const len = Math.max(dir.length(), 0.08);
    dir.normalize();
    const mid = start.clone().add(end).multiplyScalar(0.5);

    const outerGeo = new THREE.CylinderGeometry(0.032, 0.032, len, 6);
    const innerGeo = new THREE.CylinderGeometry(0.015, 0.015, len, 6);
    intentDisposables.push(outerGeo, innerGeo);

    const outerMat =
      tone === 'FF' ? rayDarkFfMat : tone === 'BOSS' ? rayDarkBossMat : rayDarkCrimsonMat;
    const innerMat =
      tone === 'FF' ? rayCoreFfMat : tone === 'BOSS' ? rayCoreBossMat : rayCoreCrimsonMat;

    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.position.copy(mid);
    outerMesh.quaternion.setFromUnitVectors(upAxis, dir);
    outerMesh.renderOrder = 7;

    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.copy(mid);
    innerMesh.quaternion.setFromUnitVectors(upAxis, dir);
    innerMesh.renderOrder = 7;
    intentGroup.add(outerMesh, innerMesh);

    // Flat dark-outlined ground danger corridor ribbon (renderOrder: 3, y: 0.031)
    const gOuterGeo = buildFlatRibbonGeo(pFrom, pTo, 0.16, 0.0305);
    const gInnerGeo = buildFlatRibbonGeo(pFrom, pTo, 0.068, 0.0315);
    intentDisposables.push(gOuterGeo, gInnerGeo);

    const gOuterMat =
      tone === 'FF' ? groundDarkFfMat : tone === 'BOSS' ? groundDarkBossMat : groundDarkCrimsonMat;
    const gInnerMat =
      tone === 'FF' ? groundCoreFfMat : tone === 'BOSS' ? groundCoreBossMat : groundCoreCrimsonMat;

    const gOuterMesh = new THREE.Mesh(gOuterGeo, gOuterMat);
    gOuterMesh.renderOrder = 3;
    const gInnerMesh = new THREE.Mesh(gInnerGeo, gInnerMat);
    gInnerMesh.renderOrder = 3;
    intentGroup.add(gOuterMesh, gInnerMesh);
  };

  const addChargeDot = (pos: THREE.Vector3, y: number, isFf: boolean, scale = 1.0) => {
    const outer = new THREE.Mesh(sniperChargeOuterGeo, sniperChargeOuterMat);
    outer.scale.setScalar(scale);
    outer.position.set(pos.x, y, pos.z);
    outer.renderOrder = 7;
    const inner = new THREE.Mesh(sniperChargeGeo, isFf ? sniperChargeFfMat : sniperChargeMat);
    inner.scale.setScalar(scale);
    inner.position.set(pos.x, y, pos.z);
    inner.renderOrder = 8;
    intentGroup.add(outer, inner);
  };

  const addSniperReticle = (pos: THREE.Vector3, isFf: boolean) => {
    const ret = new THREE.Mesh(sniperReticleGeo, isFf ? sniperReticleFfMat : sniperReticleMat);
    ret.position.set(pos.x, 0.032, pos.z);
    ret.renderOrder = 4;
    intentGroup.add(ret);
  };

  const addIntentTile = (pos: THREE.Vector3, mat: THREE.MeshBasicMaterial) => {
    const tile = new THREE.Mesh(intentTileGeo, mat);
    tile.position.set(pos.x, 0.018, pos.z);
    tile.renderOrder = 3;
    intentGroup.add(tile);
  };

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
        addChargeDot(startW, 0.62, false, 1.3);
        for (const branch of it.crossRays ?? []) {
          if (branch.rayPath.length === 0) continue;
          const bEnd = cellToWorld(branch.targetCol, branch.targetRow);
          addDualLaserTelegraph(startW, bEnd, 0.62, branch.hitsEnemy ? 'FF' : 'BOSS');
          addIntentTile(bEnd, branch.hitsEnemy ? intentTileFfMat : intentTileDangerMat);
          if (branch.hasHitTarget) {
            addSniperReticle(bEnd, branch.hitsEnemy);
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
          const swapDark = new THREE.Line(swapGeo, bossSwapLineDarkMat);
          swapDark.position.y = -0.015;
          const swapLine = new THREE.Line(swapGeo, bossSwapLineMat);
          swapLine.computeLineDistances();
          intentGroup.add(swapDark, swapLine);
          addIntentTile(toW, intentTileRiftMat);
        }

        addChargeDot(fireW, 0.62, Boolean(it.hitsEnemy), 1.2);
        const rayEndW =
          it.rayPath && it.rayPath.length > 0
            ? cellToWorld(
                it.rayPath[it.rayPath.length - 1].col,
                it.rayPath[it.rayPath.length - 1].row,
              )
            : endW;

        if (it.rayPath && it.rayPath.length > 0) {
          addDualLaserTelegraph(fireW, rayEndW, 0.62, it.hitsEnemy ? 'FF' : 'BOSS');
          addIntentTile(rayEndW, it.hitsEnemy ? intentTileFfMat : intentTileDangerMat);
          if (it.hasHitTarget) {
            addSniperReticle(rayEndW, Boolean(it.hitsEnemy));
          }
        }
        continue;
      }

      if (it.kind === 'SNIPER_RAY') {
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
          const moveDark = new THREE.Line(moveGeo, intentLineDarkMat);
          moveDark.position.y = -0.008;
          const moveLine = new THREE.Line(moveGeo, intentLineMat);
          moveLine.computeLineDistances();
          intentGroup.add(moveDark, moveLine);
        }

        addChargeDot(fireW, 0.56, Boolean(it.hitsEnemy), 1.0);
        const rayEndW =
          it.rayPath && it.rayPath.length > 0
            ? cellToWorld(
                it.rayPath[it.rayPath.length - 1].col,
                it.rayPath[it.rayPath.length - 1].row,
              )
            : endW;

        addDualLaserTelegraph(fireW, rayEndW, 0.56, it.hitsEnemy ? 'FF' : 'CRIMSON');
        addIntentTile(rayEndW, it.hitsEnemy ? intentTileFfMat : intentTileDangerMat);
        if (it.hasHitTarget) {
          addSniperReticle(rayEndW, Boolean(it.hitsEnemy));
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
        const darkLine = new THREE.Line(geo, bossSwapLineDarkMat);
        darkLine.position.y = -0.014;
        const line = new THREE.Line(geo, isRift ? weaverRiftLineMat : weaverPhantomLineMat);
        line.computeLineDistances();
        intentGroup.add(darkLine, line);
        addIntentTile(endW, isRift ? intentTileRiftMat : intentTilePhantomMat);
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
          const darkLine = new THREE.Line(geo, intentLineDarkMat);
          darkLine.position.y = -0.008;
          const line = new THREE.Line(geo, repositionLineMat);
          line.computeLineDistances();
          intentGroup.add(darkLine, line);
          addIntentTile(endW, intentTileRepoMat);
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
      const darkLine = new THREE.Line(geo, intentLineDarkMat);
      darkLine.position.y = -0.012;
      const line = new THREE.Line(geo, it.hitsEnemy ? sniperFfLineMat : intentLineMat);
      line.computeLineDistances();
      intentGroup.add(darkLine, line);
      addIntentTile(endW, it.hitsEnemy ? intentTileFfMat : intentTileDangerMat);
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

    setPlayerTurnActive(active: boolean) {
      playerTurnActive = active;
      if (!active) {
        observerSelectPulse.visible = false;
        observerSelectPointer.visible = false;
        observerBase.scale.setScalar(1.0);
        for (const node of standees.values()) {
          node.selectPulseRing.visible = false;
          node.selectPointer.visible = false;
          if (node.team === 'ALLY' && !node.isEcho) {
            node.factionBase.scale.setScalar(1.0);
          }
        }
      }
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
          observerSelected = desc.selected;
          const showObsSel = observerSelected && playerTurnActive;
          observerSelectPulse.visible = showObsSel;
          observerSelectPointer.visible = showObsSel;
          if (!showObsSel) {
            observerBase.scale.setScalar(1.0);
          }
          const desiredObsPersona: ObserverPersonaId = desc.observerPersona ?? 'DEFAULT';
          observerIdentityBadge.material =
            desiredObsPersona === 'ASTRAL_LIBRARIAN' ? idBadgeAstralMat : idBadgeObserverMat;
          updateHpGroup(
            observerHpGroup,
            observerHpBgStrip,
            observerHpPips,
            desc.hp,
            desc.maxHp,
            true,
            observerIdentityBadge,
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
        node.isSelected = desc.selected;
        const showSel = node.isSelected && playerTurnActive;
        node.selectPulseRing.visible = showSel;
        node.selectPointer.visible = showSel;
        if (!showSel && node.team === 'ALLY' && !node.isEcho) {
          node.factionBase.scale.setScalar(1.0);
        }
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
          node.factionBase.material = hideTell ? baseEnemyRealMat : basePhantomMat;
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
          node.hpBgStrip,
          node.hpPips,
          desc.hp,
          desc.maxHp,
          desc.team === 'ALLY',
          node.identityBadge,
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
      const center = cellToWorld(col, row);
      const count = 26;
      const positions = new Float32Array(count * 3);
      const velocities = new Float32Array(count * 3);
      const baseY = kind === 'RIFT_SHATTER' ? 0.14 : kind === 'ANCHOR_BREAK' ? 0.22 : 0.48;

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
          ? '#fde047'
          : kind === 'RIFT_SHATTER'
            ? '#38bdf8'
            : kind === 'ANCHOR_BREAK'
              ? '#eab308'
              : kind === 'UNFOCUS_MARK'
                ? '#f59e0b'
                : kind === 'SNIPER_SHOT'
                  ? '#ef4444'
                  : kind === 'MIRROR_SHATTER'
                    ? '#22d3ee'
                    : kind === 'BOSS_PHASE'
                      ? '#e879f9'
                      : kind === 'BOSS_SWAP'
                        ? '#a855f7'
                        : '#f97316';

      // Dark-bordered pixel spark sprites using NormalBlending (crisp on white marble!)
      const mat = new THREE.PointsMaterial({
        color,
        map: sparkSpriteTex,
        size: 0.16,
        sizeAttenuation: true,
        alphaTest: 0.1,
        transparent: true,
        opacity: 0.96,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
      });

      const points = new THREE.Points(geo, mat);
      points.renderOrder = 8;
      burstGroup.add(points);
      bursts.push({ points, geo, mat, velocities, age: 0, duration: 0.55 });

      // Dark-outlined expanding pixel shockwave ring on the tile
      const ringTex =
        kind === 'RIFT_SHATTER' || kind === 'PHANTOM_DISSOLVE' || kind === 'MIRROR_SHATTER'
          ? shockInsightTex
          : kind === 'SNIPER_SHOT' || kind === 'BOSS_PHASE' || kind === 'BOSS_SWAP'
            ? shockDangerTex
            : shockPushTex;
      const ringGeo = new THREE.PlaneGeometry(0.88, 0.88);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        map: ringTex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(center.x, 0.06, center.z);
      ring.renderOrder = 8;
      burstGroup.add(ring);
      flashEffects.push({
        group: ring,
        geometries: [ringGeo],
        materials: [ringMat],
        age: 0,
        duration: 0.36,
        kind: 'ring',
      });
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
      const normDir = dir.clone().normalize();
      const mid = start.clone().addScaledVector(dir, 0.5);

      const coreColor = colorOverride ?? (isFriendlyFire ? '#fb923c' : '#ff4d4d');
      const sleeveColor = isFriendlyFire ? '#2e1406' : colorOverride ? '#220b38' : '#2a0912';

      const holder = new THREE.Group();
      const outerBeamGeo = new THREE.CylinderGeometry(0.088, 0.088, len, 8);
      const outerBeamMat = new THREE.MeshBasicMaterial({
        color: sleeveColor,
        transparent: true,
        opacity: 0.9,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
      });
      const outerBeam = new THREE.Mesh(outerBeamGeo, outerBeamMat);
      outerBeam.position.copy(mid);
      outerBeam.quaternion.setFromUnitVectors(upAxis, normDir);
      outerBeam.renderOrder = 8;

      const innerBeamGeo = new THREE.CylinderGeometry(0.044, 0.044, len, 8);
      const innerBeamMat = new THREE.MeshBasicMaterial({
        color: coreColor,
        transparent: true,
        opacity: 0.98,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
      });
      const innerBeam = new THREE.Mesh(innerBeamGeo, innerBeamMat);
      innerBeam.position.copy(mid);
      innerBeam.quaternion.setFromUnitVectors(upAxis, normDir);
      innerBeam.renderOrder = 9;

      const muzzleOuterGeo = new THREE.SphereGeometry(0.19, 10, 10);
      const muzzleOuterMat = new THREE.MeshBasicMaterial({
        color: sleeveColor,
        transparent: true,
        opacity: 0.92,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
      });
      const muzzleOuter = new THREE.Mesh(muzzleOuterGeo, muzzleOuterMat);
      muzzleOuter.position.copy(start);
      muzzleOuter.renderOrder = 8;

      const muzzleInnerGeo = new THREE.SphereGeometry(0.125, 10, 10);
      const muzzleInnerMat = new THREE.MeshBasicMaterial({
        color: isFriendlyFire ? '#fef08a' : colorOverride ? '#f5d0fe' : '#ffe4e6',
        transparent: true,
        opacity: 0.98,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
      });
      const muzzleInner = new THREE.Mesh(muzzleInnerGeo, muzzleInnerMat);
      muzzleInner.position.copy(start);
      muzzleInner.renderOrder = 9;

      holder.add(outerBeam, innerBeam, muzzleOuter, muzzleInner);
      burstGroup.add(holder);
      flashEffects.push({
        group: holder,
        geometries: [outerBeamGeo, innerBeamGeo, muzzleOuterGeo, muzzleInnerGeo],
        materials: [outerBeamMat, innerBeamMat, muzzleOuterMat, muzzleInnerMat],
        age: 0,
        duration: 0.34,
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
        const ringGeo = new THREE.PlaneGeometry(0.92, 0.92);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          map: shockDangerTex,
          transparent: true,
          opacity: 0.96,
          blending: THREE.NormalBlending,
          depthWrite: false,
          fog: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(pos.x, 0.08, pos.z);
        ring.renderOrder = 8;
        burstGroup.add(ring);
        flashEffects.push({
          group: ring,
          geometries: [ringGeo],
          materials: [ringMat],
          age: 0,
          duration: 0.38,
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
      const outerArcGeo = new THREE.TubeGeometry(curve, 18, 0.072, 6, false);
      const outerArcMat = new THREE.MeshBasicMaterial({
        color: '#1e0d33',
        transparent: true,
        opacity: 0.92,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
      });
      const innerArcGeo = new THREE.TubeGeometry(curve, 18, 0.036, 6, false);
      const innerArcMat = new THREE.MeshBasicMaterial({
        color: '#e879f9',
        transparent: true,
        opacity: 0.96,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
      });
      const holder = new THREE.Group();
      const outerArc = new THREE.Mesh(outerArcGeo, outerArcMat);
      outerArc.renderOrder = 8;
      const innerArc = new THREE.Mesh(innerArcGeo, innerArcMat);
      innerArc.renderOrder = 9;
      holder.add(outerArc, innerArc);
      burstGroup.add(holder);
      flashEffects.push({
        group: holder,
        geometries: [outerArcGeo, innerArcGeo],
        materials: [outerArcMat, innerArcMat],
        age: 0,
        duration: 0.36,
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
      const ringGeo = new THREE.PlaneGeometry(0.86, 0.86);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        map: isPhantom ? shockInsightTex : shockDangerTex,
        transparent: true,
        opacity: 0.94,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(targetW.x, 0.055, targetW.z);
      ring.renderOrder = 8;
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

    playDisplacementTrail(
      fromCol: number,
      fromRow: number,
      toCol: number,
      toRow: number,
      collided: boolean,
    ) {
      const fromW = cellToWorld(fromCol, fromRow);
      const toW = cellToWorld(toCol, toRow);
      if (Math.hypot(toW.x - fromW.x, toW.z - fromW.z) < 0.05) return;

      const outerGeo = buildFlatRibbonGeo(fromW, toW, 0.22, 0.31);
      const innerGeo = buildFlatRibbonGeo(fromW, toW, 0.1, 0.32);
      const outerMat = new THREE.MeshBasicMaterial({
        color: '#1c1420',
        transparent: true,
        opacity: 0.9,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: collided ? '#ef4444' : '#f59e0b',
        transparent: true,
        opacity: 0.96,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      });
      const holder = new THREE.Group();
      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
      outerMesh.renderOrder = 8;
      const innerMesh = new THREE.Mesh(innerGeo, innerMat);
      innerMesh.renderOrder = 9;
      holder.add(outerMesh, innerMesh);
      burstGroup.add(holder);
      flashEffects.push({
        group: holder,
        geometries: [outerGeo, innerGeo],
        materials: [outerMat, innerMat],
        age: 0,
        duration: 0.3,
        kind: 'beam',
      });

      if (collided) {
        const ringGeo = new THREE.PlaneGeometry(0.95, 0.95);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          map: shockPushTex,
          transparent: true,
          opacity: 0.96,
          blending: THREE.NormalBlending,
          depthWrite: false,
          fog: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(toW.x, 0.065, toW.z);
        ring.renderOrder = 8;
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
    },

    playInsightBeam(
      fromCol: number,
      fromRow: number,
      toCol: number,
      toRow: number,
      isCascade = false,
    ) {
      const fromW = cellToWorld(fromCol, fromRow);
      const toW = cellToWorld(toCol, toRow);
      const start = new THREE.Vector3(fromW.x, 0.54, fromW.z);
      const end = new THREE.Vector3(toW.x, 0.54, toW.z);
      const dir = end.clone().sub(start);
      const len = dir.length();

      if (len >= 0.08) {
        const normDir = dir.clone().normalize();
        const mid = start.clone().addScaledVector(dir, 0.5);
        const outerGeo = new THREE.CylinderGeometry(isCascade ? 0.048 : 0.056, isCascade ? 0.048 : 0.056, len, 6);
        const innerGeo = new THREE.CylinderGeometry(isCascade ? 0.022 : 0.026, isCascade ? 0.022 : 0.026, len, 6);
        const outerMat = new THREE.MeshBasicMaterial({
          color: '#1e1038',
          transparent: true,
          opacity: 0.92,
          blending: THREE.NormalBlending,
          depthWrite: false,
          fog: false,
        });
        const innerMat = new THREE.MeshBasicMaterial({
          color: isCascade ? '#fde047' : '#38bdf8',
          transparent: true,
          opacity: 0.98,
          blending: THREE.NormalBlending,
          depthWrite: false,
          fog: false,
        });
        const holder = new THREE.Group();
        const outerMesh = new THREE.Mesh(outerGeo, outerMat);
        outerMesh.position.copy(mid);
        outerMesh.quaternion.setFromUnitVectors(upAxis, normDir);
        outerMesh.renderOrder = 8;
        const innerMesh = new THREE.Mesh(innerGeo, innerMat);
        innerMesh.position.copy(mid);
        innerMesh.quaternion.setFromUnitVectors(upAxis, normDir);
        innerMesh.renderOrder = 9;
        holder.add(outerMesh, innerMesh);
        burstGroup.add(holder);
        flashEffects.push({
          group: holder,
          geometries: [outerGeo, innerGeo],
          materials: [outerMat, innerMat],
          age: 0,
          duration: 0.32,
          kind: 'beam',
        });
      }

      const ringGeo = new THREE.PlaneGeometry(0.92, 0.92);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        map: shockInsightTex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.NormalBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(toW.x, 0.062, toW.z);
      ring.renderOrder = 8;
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
      const obsDangerVis = observerDangerBadge.visible;
      if (obsDangerVis) {
        const pulse = Math.sin(elapsed * 5.4);
        observerDangerBadge.position.y = 1.38 + pulse * 0.035;
        observerDangerBadge.scale.setScalar(1 + pulse * 0.055);
      }

      const showObsSel = observerSelected && playerTurnActive;
      observerSelectPulse.visible = showObsSel;
      observerSelectPointer.visible = showObsSel;
      if (showObsSel) {
        observerBase.scale.setScalar(1.08 + Math.sin(elapsed * 4.2) * 0.04);
        observerSelectPulse.scale.setScalar(0.96 + Math.sin(elapsed * 4.5) * 0.08);
        selectPulseMat.opacity = 0.84 + Math.sin(elapsed * 4.5) * 0.12;
        const obsBasePtrY = obsDangerVis ? 1.64 : 1.4;
        observerSelectPointer.position.y = obsBasePtrY + Math.sin(elapsed * 5.2) * 0.065;
      } else {
        observerBase.scale.setScalar(1.0);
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

        // Echo double cyan ring gently spins; Boss diamond gently breathes
        if (node.isEcho) {
          node.factionBase.rotation.y = elapsed * 0.35;
        } else if (node.role === 'BOSS_MIRROR') {
          node.factionBase.scale.setScalar(0.98 + Math.sin(elapsed * 2.6) * 0.03);
        }

        const showSel = node.isSelected && playerTurnActive;
        node.selectPulseRing.visible = showSel;
        node.selectPointer.visible = showSel;
        const echoVis = Boolean(node.echoBadge && node.echoBadge.visible);
        const dangerVis = Boolean(node.dangerBadge && node.dangerBadge.visible);
        if (showSel) {
          if (node.team === 'ALLY' && !node.isEcho) {
            node.factionBase.scale.setScalar(1.08 + Math.sin(elapsed * 4.2) * 0.04);
          }
          node.selectPulseRing.scale.setScalar(0.96 + Math.sin(elapsed * 4.5) * 0.08);
          const basePtrY =
            dangerVis && echoVis ? 1.8 : dangerVis || echoVis ? 1.64 : 1.4;
          node.selectPointer.position.y = basePtrY + Math.sin(elapsed * 5.2) * 0.065;
        } else if (node.team === 'ALLY' && !node.isEcho) {
          node.factionBase.scale.setScalar(1.0);
        }

        if (node.echoBadge) {
          node.echoBadge.position.y = 1.36 + Math.sin(elapsed * 3.2) * 0.025;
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
          const dBaseY = echoVis ? 1.56 : 1.38;
          node.dangerBadge.position.y = dBaseY + pulse * 0.035;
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
        b.mat.opacity = 0.96 * (1 - t);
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
          fx.group.scale.setScalar(0.85 + t * 1.15);
        }
        for (const m of fx.materials) {
          if ('opacity' in m) {
            (m as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.96;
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
      echoBadgeGeo.dispose();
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
      sniperReticleMat.dispose();
      sniperReticleFfMat.dispose();
      bossShieldGeo.dispose();
      bossShieldMat.dispose();
      bossSwapLineMat.dispose();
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
      intentLineMat.dispose();
      sniperFfLineMat.dispose();
      weaverRiftLineMat.dispose();
      weaverPhantomLineMat.dispose();
      repositionLineMat.dispose();
      for (const g of extraGeos) g.dispose();
      for (const m of extraMats) m.dispose();
      for (const t of extraTexs) t.dispose();
    },
  };
}
