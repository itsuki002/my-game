import * as THREE from 'three';
import type { GridSpec } from './StationDiorama';

export interface GridCell {
  col: number;
  row: number;
}

export type TargetRangeStyle = 'MOVE' | 'INSIGHT' | 'PUSH' | 'PULL' | 'ITEM' | 'ECHO';

export interface PreviewVisual {
  kind: 'MOVE' | 'INSIGHT' | 'PUSH' | 'PULL' | 'ITEM' | 'ECHO';
  targetCell: GridCell;
  movePath?: GridCell[];
  pushArrow?: {
    fromCell: GridCell;
    toCell: GridCell;
    collided: boolean;
    blockedNoDamage?: boolean;
    immuneAnchored?: boolean;
    isGrapple?: boolean;
  };
  recoilArrow?: {
    fromCell: GridCell;
    toCell: GridCell;
  };
  astralPullArrow?: {
    fromCell: GridCell;
    toCell: GridCell;
  };
  friendlyFireHighlight?: {
    victimCell: GridCell;
    rayFromCell?: GridCell;
  };
}

export interface TacticalGridHandle {
  group: THREE.Group;
  setTacticalActive: (active: boolean) => void;
  setHighlightedCell: (cell: GridCell | null) => void;
  setValidTargets: (cells: GridCell[], style: TargetRangeStyle) => void;
  clearValidTargets: () => void;
  setActionPreview: (preview: PreviewVisual | null) => void;
  worldToCell: (x: number, z: number) => GridCell | null;
  cellToWorld: (col: number, row: number) => THREE.Vector3;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const FADE_DURATION = 0.5;
const GRID_DARK_MAX_OPACITY = 0.34;
const GRID_LIGHT_MAX_OPACITY = 0.26;
const HIGHLIGHT_MAX_OPACITY = 0.94;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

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

/** Build a flat horizontal ribbon BufferGeometry along XZ polyline points at height y. */
function buildFlatRibbonGeo(
  points: THREE.Vector3[],
  width: number,
  y: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const halfW = width * 0.5;
  const upDir = new THREE.Vector3(0, 1, 0);
  const segDir = new THREE.Vector3();
  const prevDir = new THREE.Vector3();
  const miter = new THREE.Vector3();
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i === 0) {
      segDir.subVectors(points[1], p).setY(0);
      if (segDir.lengthSq() < 1e-6) segDir.set(1, 0, 0);
      segDir.normalize();
      sideA.crossVectors(upDir, segDir).normalize();
      miter.copy(sideA).multiplyScalar(halfW);
    } else if (i === points.length - 1) {
      segDir.subVectors(p, points[i - 1]).setY(0);
      if (segDir.lengthSq() < 1e-6) segDir.set(1, 0, 0);
      segDir.normalize();
      sideA.crossVectors(upDir, segDir).normalize();
      miter.copy(sideA).multiplyScalar(halfW);
    } else {
      prevDir.subVectors(p, points[i - 1]).setY(0);
      segDir.subVectors(points[i + 1], p).setY(0);
      if (prevDir.lengthSq() < 1e-6) prevDir.set(1, 0, 0);
      if (segDir.lengthSq() < 1e-6) segDir.copy(prevDir);
      prevDir.normalize();
      segDir.normalize();
      sideA.crossVectors(upDir, prevDir).normalize();
      sideB.crossVectors(upDir, segDir).normalize();
      miter.addVectors(sideA, sideB);
      if (miter.lengthSq() < 1e-4) {
        miter.copy(sideA).multiplyScalar(halfW);
      } else {
        miter.normalize();
        const dot = Math.max(0.45, Math.abs(miter.dot(sideA)));
        miter.multiplyScalar(Math.min(halfW * 1.45, halfW / dot));
      }
    }

    positions.push(p.x - miter.x, y, p.z - miter.z);
    positions.push(p.x + miter.x, y, p.z + miter.z);

    if (i < points.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  color: string,
  inset: number,
  arm: number,
  thickness = 1,
) {
  ctx.fillStyle = color;
  const max = 32 - inset;
  // Top-left
  ctx.fillRect(inset, inset, arm, thickness);
  ctx.fillRect(inset, inset, thickness, arm);
  // Top-right
  ctx.fillRect(max - arm, inset, arm, thickness);
  ctx.fillRect(max - thickness, inset, thickness, arm);
  // Bottom-left
  ctx.fillRect(inset, max - thickness, arm, thickness);
  ctx.fillRect(inset, max - arm, thickness, arm);
  // Bottom-right
  ctx.fillRect(max - arm, max - thickness, arm, thickness);
  ctx.fillRect(max - thickness, max - arm, thickness, arm);
}

function buildRangeCellTex(style: TargetRangeStyle): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);

    if (style === 'MOVE') {
      // 2px deep ink-blue outer border + saturated cyan-blue fill + crisp white corner brackets
      ctx.fillStyle = '#142847';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#2894ff';
      ctx.fillRect(2, 2, 28, 28);
      ctx.fillStyle = '#62b8ff';
      ctx.fillRect(2, 2, 28, 1);
      ctx.fillRect(2, 29, 28, 1);
      ctx.fillRect(2, 2, 1, 28);
      ctx.fillRect(29, 2, 1, 28);
      drawCornerBrackets(ctx, '#e8f6ff', 4, 5, 1);
      // Small subtle center diamond dot for easy mobile tap centering
      ctx.fillStyle = '#e8f6ff';
      ctx.fillRect(15, 15, 2, 2);
      return;
    }

    if (style === 'PUSH') {
      // 2px dark crimson outline + amber-orange core + diagonal pixel hatch + corner ticks
      ctx.fillStyle = '#2b0d14';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(2, 2, 28, 28);
      // Crisp crimson inner rim
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(3, 3, 26, 26);
      // Diagonal 1px pixel hatch
      ctx.fillStyle = '#fed7aa';
      for (let y = 4; y < 28; y++) {
        for (let x = 4; x < 28; x++) {
          if ((x + y) % 6 === 0) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      drawCornerBrackets(ctx, '#fff7ed', 4, 5, 2);
      return;
    }

    if (style === 'PULL') {
      // 2px deep purple-black outline + vivid purple core + diagonal pixel hatch + center bullseye pips
      ctx.fillStyle = '#1d1038';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#8b5cf6';
      ctx.fillRect(2, 2, 28, 28);
      ctx.fillStyle = '#c4b5fd';
      ctx.fillRect(2, 2, 28, 1);
      ctx.fillRect(2, 29, 28, 1);
      ctx.fillRect(2, 2, 1, 28);
      ctx.fillRect(29, 2, 1, 28);
      ctx.fillStyle = '#ede9fe';
      for (let y = 4; y < 28; y++) {
        for (let x = 4; x < 28; x++) {
          if ((x - y + 32) % 7 === 0) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      drawCornerBrackets(ctx, '#f5f3ff', 4, 5, 2);
      ctx.fillStyle = '#1d1038';
      ctx.fillRect(14, 14, 4, 4);
      ctx.fillStyle = '#ede9fe';
      ctx.fillRect(15, 15, 2, 2);
      return;
    }

    if (style === 'INSIGHT') {
      // 2px deep dark-purple outline + saturated amber-gold core + bullseye ticks & cross
      ctx.fillStyle = '#1e1038';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(2, 2, 28, 28);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(2, 2, 28, 1);
      ctx.fillRect(2, 29, 28, 1);
      ctx.fillRect(2, 2, 1, 28);
      ctx.fillRect(29, 2, 1, 28);
      // Subtle diagonal shimmer pixels
      ctx.fillStyle = '#fef3c7';
      for (let y = 5; y < 27; y++) {
        for (let x = 5; x < 27; x++) {
          if ((x + y) % 8 === 0) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      drawCornerBrackets(ctx, '#fef3c7', 4, 5, 2);
      // Center pixel bullseye cross
      ctx.fillStyle = '#1e1038';
      ctx.fillRect(14, 11, 4, 10);
      ctx.fillRect(11, 14, 10, 4);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(15, 12, 2, 8);
      ctx.fillRect(12, 15, 8, 2);
      return;
    }

    if (style === 'ITEM') {
      // 2px deep emerald-ink outline + saturated jade-teal core + corner ticks
      ctx.fillStyle = '#0d2e26';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#14b8a6';
      ctx.fillRect(2, 2, 28, 28);
      ctx.fillStyle = '#5eead4';
      ctx.fillRect(2, 2, 28, 1);
      ctx.fillRect(2, 29, 28, 1);
      ctx.fillRect(2, 2, 1, 28);
      ctx.fillRect(29, 2, 1, 28);
      drawCornerBrackets(ctx, '#ccfbf1', 4, 5, 2);
      ctx.fillStyle = '#0d2e26';
      ctx.fillRect(14, 14, 4, 4);
      ctx.fillStyle = '#ccfbf1';
      ctx.fillRect(15, 12, 2, 8);
      ctx.fillRect(12, 15, 8, 2);
      return;
    }

    // ECHO: 2px deep cyan-black outline + vivid cyan core + dotted inner frame + L-brackets
    ctx.fillStyle = '#0f2d38';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(2, 2, 28, 28);
    ctx.fillStyle = '#e0faff';
    for (let i = 4; i < 28; i += 4) {
      ctx.fillRect(i, 3, 2, 1);
      ctx.fillRect(i, 28, 2, 1);
      ctx.fillRect(3, i, 1, 2);
      ctx.fillRect(28, i, 1, 2);
    }
    drawCornerBrackets(ctx, '#e0faff', 5, 5, 2);
    ctx.fillStyle = '#0f2d38';
    ctx.fillRect(14, 14, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(15, 15, 2, 2);
  });
}

function buildHoverCrosshairTex(): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    // Faint warm wash inside frame
    ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
    ctx.fillRect(3, 3, 26, 26);

    // Thick 2px dark ink backing frame
    ctx.fillStyle = '#121826';
    ctx.fillRect(0, 0, 32, 4);
    ctx.fillRect(0, 28, 32, 4);
    ctx.fillRect(0, 0, 4, 32);
    ctx.fillRect(28, 0, 4, 32);

    // Bright gold 2px inner frame
    ctx.fillStyle = '#fde047';
    ctx.fillRect(1, 1, 30, 2);
    ctx.fillRect(1, 29, 30, 2);
    ctx.fillRect(1, 1, 2, 30);
    ctx.fillRect(29, 1, 2, 30);

    // Pure white reinforced corners & cardinal mid-edge ticks
    drawCornerBrackets(ctx, '#ffffff', 1, 6, 2);
    ctx.fillStyle = '#121826';
    ctx.fillRect(14, 0, 4, 5);
    ctx.fillRect(14, 27, 4, 5);
    ctx.fillRect(0, 14, 5, 4);
    ctx.fillRect(27, 14, 5, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(15, 0, 2, 4);
    ctx.fillRect(15, 28, 2, 4);
    ctx.fillRect(0, 15, 4, 2);
    ctx.fillRect(28, 15, 4, 2);
  });
}

function buildImpactRingTex(): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    // Dark outline box ring
    ctx.fillStyle = '#2a0a10';
    ctx.fillRect(1, 1, 30, 6);
    ctx.fillRect(1, 25, 30, 6);
    ctx.fillRect(1, 1, 6, 30);
    ctx.fillRect(25, 1, 6, 30);
    // Saturated crimson inner ring
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(2, 2, 28, 4);
    ctx.fillRect(2, 26, 28, 4);
    ctx.fillRect(2, 2, 4, 28);
    ctx.fillRect(26, 2, 4, 28);
    // Gold impact sparks at corners
    drawCornerBrackets(ctx, '#fde047', 2, 5, 2);
    ctx.fillStyle = '#2a0a10';
    ctx.fillRect(13, 13, 6, 6);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(14, 14, 4, 4);
  });
}

function buildReticleTex(outline: string, core: string, accent: string): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    // Dark backing corners
    drawCornerBrackets(ctx, outline, 0, 10, 4);
    // Bright inner corners
    drawCornerBrackets(ctx, core, 1, 8, 2);
    // Subtle pixel crosshair ticks at edges
    ctx.fillStyle = outline;
    ctx.fillRect(14, 0, 4, 6);
    ctx.fillRect(14, 26, 4, 6);
    ctx.fillRect(0, 14, 6, 4);
    ctx.fillRect(26, 14, 6, 4);
    ctx.fillStyle = accent;
    ctx.fillRect(15, 1, 2, 4);
    ctx.fillRect(15, 27, 2, 4);
    ctx.fillRect(1, 15, 4, 2);
    ctx.fillRect(27, 15, 4, 2);
  });
}

function buildAnchoredBlockTex(): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    // Octagonal dark outline + antique gold shield frame
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const dx = Math.abs(x - 15.5);
        const dy = Math.abs(y - 15.5);
        const oct = Math.max(dx, dy, (dx + dy) * 0.72);
        if (oct >= 10.2 && oct <= 15.0) {
          ctx.fillStyle = oct < 11.4 || oct > 13.8 ? '#18181b' : '#eab308';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    ctx.fillStyle = '#18181b';
    ctx.fillRect(12, 12, 8, 8);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(13, 13, 6, 6);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(14, 14, 4, 4);
  });
}

function buildFriendlyFireRingTex(): THREE.CanvasTexture {
  return makePixelTex(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    ctx.fillStyle = '#2c0b14';
    ctx.fillRect(0, 0, 32, 5);
    ctx.fillRect(0, 27, 32, 5);
    ctx.fillRect(0, 0, 5, 32);
    ctx.fillRect(27, 0, 5, 32);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(1, 1, 30, 3);
    ctx.fillRect(1, 28, 30, 3);
    ctx.fillRect(1, 1, 3, 30);
    ctx.fillRect(28, 1, 3, 30);
    drawCornerBrackets(ctx, '#fef08a', 1, 5, 2);
  });
}

const RANGE_PEAK_OPACITY: Record<TargetRangeStyle, number> = {
  MOVE: 0.62,
  PUSH: 0.66,
  PULL: 0.66,
  INSIGHT: 0.66,
  ITEM: 0.64,
  ECHO: 0.64,
};

export function createTacticalGrid(spec: GridSpec): TacticalGridHandle {
  const group = new THREE.Group();
  group.visible = false;

  const { originX, originZ, cols, rows, cellSize } = spec;
  const baseY = spec.elevation ?? 0;
  group.position.y = baseY;
  const totalW = cols * cellSize;
  const totalD = rows * cellSize;

  // 1. Dual-layer 8x6 base grid lines (dark slate backing + warm highlight) for light/dark floor clarity
  const darkLinePos: number[] = [];
  const lightLinePos: number[] = [];
  for (let c = 0; c <= cols; c++) {
    const x = originX + c * cellSize;
    darkLinePos.push(x, 0.0142, originZ, x, 0.0142, originZ + totalD);
    lightLinePos.push(x, 0.0146, originZ, x, 0.0146, originZ + totalD);
  }
  for (let r = 0; r <= rows; r++) {
    const z = originZ + r * cellSize;
    darkLinePos.push(originX, 0.0142, z, originX + totalW, 0.0142, z);
    lightLinePos.push(originX, 0.0146, z, originX + totalW, 0.0146, z);
  }

  const linesDarkGeo = new THREE.BufferGeometry();
  linesDarkGeo.setAttribute('position', new THREE.Float32BufferAttribute(darkLinePos, 3));
  const linesDarkMat = new THREE.LineBasicMaterial({
    color: '#182235',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
  });
  const linesDarkMesh = new THREE.LineSegments(linesDarkGeo, linesDarkMat);
  linesDarkMesh.renderOrder = 1;
  group.add(linesDarkMesh);

  const linesLightGeo = new THREE.BufferGeometry();
  linesLightGeo.setAttribute('position', new THREE.Float32BufferAttribute(lightLinePos, 3));
  const linesLightMat = new THREE.LineBasicMaterial({
    color: '#ffe8c8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
  });
  const linesLightMesh = new THREE.LineSegments(linesLightGeo, linesLightMat);
  linesLightMesh.renderOrder = 1;
  group.add(linesLightMesh);

  // 2. Pooled valid-target cells with dark-outlined 32x32 pixel textures (NormalBlending)
  const rangeTextures: Record<TargetRangeStyle, THREE.CanvasTexture> = {
    MOVE: buildRangeCellTex('MOVE'),
    PUSH: buildRangeCellTex('PUSH'),
    PULL: buildRangeCellTex('PULL'),
    INSIGHT: buildRangeCellTex('INSIGHT'),
    ITEM: buildRangeCellTex('ITEM'),
    ECHO: buildRangeCellTex('ECHO'),
  };
  const rangeCellGeo = new THREE.PlaneGeometry(0.92, 0.92);
  rangeCellGeo.rotateX(-Math.PI / 2);
  const rangeCellMat = new THREE.MeshBasicMaterial({
    map: rangeTextures.MOVE,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  const rangeGroup = new THREE.Group();
  const cellPool: Array<{ mesh: THREE.Mesh; active: boolean }> = [];
  for (let i = 0; i < cols * rows; i++) {
    const m = new THREE.Mesh(rangeCellGeo, rangeCellMat);
    m.visible = false;
    m.renderOrder = 2;
    m.castShadow = false;
    m.receiveShadow = false;
    rangeGroup.add(m);
    cellPool.push({ mesh: m, active: false });
  }
  group.add(rangeGroup);

  let rangePeakOpacity = RANGE_PEAK_OPACITY.MOVE;

  // 3. High-contrast hover / confirm crosshair (thick dark backing + bright gold/white frame)
  const highlightTex = buildHoverCrosshairTex();
  const highlightGeo = new THREE.PlaneGeometry(0.98, 0.98);
  highlightGeo.rotateX(-Math.PI / 2);
  const highlightMat = new THREE.MeshBasicMaterial({
    map: highlightTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const highlightMesh = new THREE.Mesh(highlightGeo, highlightMat);
  highlightMesh.position.y = 0.022;
  highlightMesh.renderOrder = 4;
  highlightMesh.castShadow = false;
  highlightMesh.receiveShadow = false;
  highlightMesh.visible = false;
  group.add(highlightMesh);

  // 4. Dark-backed action previews (move ribbon, arrows, reticles, FF beam)
  const previewGroup = new THREE.Group();
  previewGroup.visible = false;
  group.add(previewGroup);

  // Dynamic flat move path ribbon pair (dark outline under bright cyan core)
  let pathOuterGeo: THREE.BufferGeometry | null = null;
  let pathInnerGeo: THREE.BufferGeometry | null = null;
  const pathOuterMat = new THREE.MeshBasicMaterial({
    color: '#142847',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const pathInnerMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const pathOuterMesh = new THREE.Mesh(new THREE.BufferGeometry(), pathOuterMat);
  pathOuterMesh.renderOrder = 7;
  pathOuterMesh.visible = false;
  const pathInnerMesh = new THREE.Mesh(new THREE.BufferGeometry(), pathInnerMat);
  pathInnerMesh.renderOrder = 7;
  pathInnerMesh.visible = false;
  // Dispose placeholder empties once assigned
  pathOuterGeo = pathOuterMesh.geometry;
  pathInnerGeo = pathInnerMesh.geometry;
  previewGroup.add(pathOuterMesh, pathInnerMesh);

  // Primary push/pull/grapple arrow with thick dark #1c1420 backing shell
  const arrowGroup = new THREE.Group();
  arrowGroup.visible = false;
  const arrowBackMat = new THREE.MeshBasicMaterial({
    color: '#1c1420',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const arrowMat = new THREE.MeshBasicMaterial({
    color: '#f59e0b',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const arrowShaftBackGeo = new THREE.PlaneGeometry(0.21, 0.66);
  arrowShaftBackGeo.rotateX(-Math.PI / 2);
  const arrowShaftGeo = new THREE.PlaneGeometry(0.11, 0.62);
  arrowShaftGeo.rotateX(-Math.PI / 2);

  const headBackShape = new THREE.Shape();
  headBackShape.moveTo(0, 0.35);
  headBackShape.lineTo(0.26, -0.04);
  headBackShape.lineTo(-0.26, -0.04);
  headBackShape.closePath();
  const arrowHeadBackGeo = new THREE.ShapeGeometry(headBackShape);
  arrowHeadBackGeo.rotateX(-Math.PI / 2);

  const headShape = new THREE.Shape();
  headShape.moveTo(0, 0.28);
  headShape.lineTo(0.19, 0);
  headShape.lineTo(-0.19, 0);
  headShape.closePath();
  const arrowHeadGeo = new THREE.ShapeGeometry(headShape);
  arrowHeadGeo.rotateX(-Math.PI / 2);

  const arrowShaftBack = new THREE.Mesh(arrowShaftBackGeo, arrowBackMat);
  arrowShaftBack.position.set(0, 0.043, 0.31);
  arrowShaftBack.renderOrder = 7;
  const arrowShaft = new THREE.Mesh(arrowShaftGeo, arrowMat);
  arrowShaft.position.set(0, 0.045, 0.31);
  arrowShaft.renderOrder = 7;
  const arrowHeadBack = new THREE.Mesh(arrowHeadBackGeo, arrowBackMat);
  arrowHeadBack.position.set(0, 0.044, 0.6);
  arrowHeadBack.renderOrder = 7;
  const arrowHead = new THREE.Mesh(arrowHeadGeo, arrowMat);
  arrowHead.position.set(0, 0.046, 0.6);
  arrowHead.renderOrder = 7;
  arrowGroup.add(arrowShaftBack, arrowHeadBack, arrowShaft, arrowHead);
  previewGroup.add(arrowGroup);

  // Secondary arrow (Conductor recoil / Astral Librarian pull) with dark backing
  const auxArrowGroup = new THREE.Group();
  auxArrowGroup.visible = false;
  const auxArrowMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const auxArrowShaftBack = new THREE.Mesh(arrowShaftBackGeo, arrowBackMat);
  auxArrowShaftBack.position.set(0, 0.042, 0.31);
  auxArrowShaftBack.renderOrder = 7;
  const auxArrowShaft = new THREE.Mesh(arrowShaftGeo, auxArrowMat);
  auxArrowShaft.position.set(0, 0.044, 0.31);
  auxArrowShaft.renderOrder = 7;
  const auxArrowHeadBack = new THREE.Mesh(arrowHeadBackGeo, arrowBackMat);
  auxArrowHeadBack.position.set(0, 0.043, 0.6);
  auxArrowHeadBack.renderOrder = 7;
  const auxArrowHead = new THREE.Mesh(arrowHeadGeo, auxArrowMat);
  auxArrowHead.position.set(0, 0.045, 0.6);
  auxArrowHead.renderOrder = 7;
  auxArrowGroup.add(auxArrowShaftBack, auxArrowHeadBack, auxArrowShaft, auxArrowHead);
  previewGroup.add(auxArrowGroup);

  // Dark-outlined pixel preview rings (collision, reticle, anchored block, friendly-fire victim)
  const previewPlaneGeo = new THREE.PlaneGeometry(0.96, 0.96);
  previewPlaneGeo.rotateX(-Math.PI / 2);

  const impactRingTex = buildImpactRingTex();
  const impactRingMat = new THREE.MeshBasicMaterial({
    map: impactRingTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const impactRing = new THREE.Mesh(previewPlaneGeo, impactRingMat);
  impactRing.position.y = 0.042;
  impactRing.renderOrder = 7;
  impactRing.visible = false;
  previewGroup.add(impactRing);

  const reticleInsightTex = buildReticleTex('#1e1038', '#38bdf8', '#fde047');
  const reticleItemTex = buildReticleTex('#0d2e26', '#2dd4bf', '#fef08a');
  const reticleEchoTex = buildReticleTex('#0f2d38', '#22d3ee', '#ffffff');
  const reticleMat = new THREE.MeshBasicMaterial({
    map: reticleInsightTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const reticleMesh = new THREE.Mesh(previewPlaneGeo, reticleMat);
  reticleMesh.position.y = 0.038;
  reticleMesh.renderOrder = 7;
  reticleMesh.visible = false;
  previewGroup.add(reticleMesh);

  const anchoredBlockTex = buildAnchoredBlockTex();
  const anchoredBlockMat = new THREE.MeshBasicMaterial({
    map: anchoredBlockTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const anchoredBlockRing = new THREE.Mesh(previewPlaneGeo, anchoredBlockMat);
  anchoredBlockRing.position.y = 0.04;
  anchoredBlockRing.renderOrder = 7;
  anchoredBlockRing.visible = false;
  previewGroup.add(anchoredBlockRing);

  const ffVictimTex = buildFriendlyFireRingTex();
  const ffVictimMat = new THREE.MeshBasicMaterial({
    map: ffVictimTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const ffVictimRing = new THREE.Mesh(previewPlaneGeo, ffVictimMat);
  ffVictimRing.position.y = 0.048;
  ffVictimRing.renderOrder = 7;
  ffVictimRing.visible = false;
  previewGroup.add(ffVictimRing);

  // Dual-shell Friendly-Fire preview beam (dark crimson sleeve + bright orange core)
  let ffOuterGeo: THREE.BufferGeometry | null = null;
  let ffInnerGeo: THREE.BufferGeometry | null = null;
  const ffOuterMat = new THREE.MeshBasicMaterial({
    color: '#2c0b14',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
  });
  const ffInnerMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.NormalBlending,
  });
  const ffOuterMesh = new THREE.Mesh(new THREE.BufferGeometry(), ffOuterMat);
  ffOuterMesh.renderOrder = 7;
  ffOuterMesh.visible = false;
  const ffInnerMesh = new THREE.Mesh(new THREE.BufferGeometry(), ffInnerMat);
  ffInnerMesh.renderOrder = 7;
  ffInnerMesh.visible = false;
  ffOuterGeo = ffOuterMesh.geometry;
  ffInnerGeo = ffInnerMesh.geometry;
  previewGroup.add(ffOuterMesh, ffInnerMesh);

  let targetActive = false;
  let fadeProgress = 0;
  let highlightedCell: GridCell | null = null;
  let activePreview: PreviewVisual | null = null;
  const upAxis = new THREE.Vector3(0, 1, 0);

  const cellToWorld = (col: number, row: number): THREE.Vector3 => {
    return new THREE.Vector3(
      originX + (col + 0.5) * cellSize,
      baseY,
      originZ + (row + 0.5) * cellSize,
    );
  };

  const worldToCell = (x: number, z: number): GridCell | null => {
    const col = Math.floor((x - originX) / cellSize);
    const row = Math.floor((z - originZ) / cellSize);
    if (col < 0 || col >= cols || row < 0 || row >= rows) {
      return null;
    }
    return { col, row };
  };

  return {
    group,

    setTacticalActive(active: boolean) {
      targetActive = active;
      if (active) {
        group.visible = true;
      }
    },

    setHighlightedCell(cell: GridCell | null) {
      if (!cell) {
        highlightedCell = null;
        highlightMesh.visible = false;
        return;
      }
      highlightedCell = {
        col: THREE.MathUtils.clamp(cell.col, 0, cols - 1),
        row: THREE.MathUtils.clamp(cell.row, 0, rows - 1),
      };
      const pos = cellToWorld(highlightedCell.col, highlightedCell.row);
      highlightMesh.position.set(pos.x, 0.022, pos.z);
    },

    setValidTargets(cells: GridCell[], style: TargetRangeStyle) {
      const nextTex = rangeTextures[style];
      if (rangeCellMat.map !== nextTex) {
        rangeCellMat.map = nextTex;
        rangeCellMat.needsUpdate = true;
      }
      rangePeakOpacity = RANGE_PEAK_OPACITY[style];

      for (let i = 0; i < cellPool.length; i++) {
        const slot = cellPool[i];
        const cell = cells[i];
        if (cell) {
          slot.active = true;
          const pos = cellToWorld(cell.col, cell.row);
          slot.mesh.position.set(pos.x, 0.016, pos.z);
        } else {
          slot.active = false;
          slot.mesh.visible = false;
        }
      }
    },

    clearValidTargets() {
      for (const slot of cellPool) {
        slot.active = false;
        slot.mesh.visible = false;
      }
    },

    setActionPreview(preview: PreviewVisual | null) {
      activePreview = preview;
      pathOuterMesh.visible = false;
      pathInnerMesh.visible = false;
      arrowGroup.visible = false;
      auxArrowGroup.visible = false;
      impactRing.visible = false;
      reticleMesh.visible = false;
      anchoredBlockRing.visible = false;
      ffVictimRing.visible = false;
      ffOuterMesh.visible = false;
      ffInnerMesh.visible = false;

      if (!preview) {
        previewGroup.visible = false;
        return;
      }

      const drawAuxArrow = (fromCell: GridCell, toCell: GridCell, colorHex: string) => {
        const fw = cellToWorld(fromCell.col, fromCell.row);
        const tw = cellToWorld(toCell.col, toCell.row);
        const dx = tw.x - fw.x;
        const dz = tw.z - fw.z;
        const rawLen = Math.hypot(dx, dz);
        if (rawLen < 0.01) return;
        const shaftLen = Math.max(0.45, rawLen - 0.36);
        auxArrowGroup.position.set(fw.x, 0, fw.z);
        auxArrowGroup.rotation.y = Math.atan2(dx, dz);
        auxArrowMat.color.set(colorHex);
        auxArrowShaft.scale.z = shaftLen / 0.62;
        auxArrowShaft.position.z = shaftLen * 0.5;
        auxArrowShaftBack.scale.z = (shaftLen + 0.04) / 0.66;
        auxArrowShaftBack.position.z = shaftLen * 0.5;
        auxArrowHead.position.z = shaftLen - 0.02;
        auxArrowHeadBack.position.z = shaftLen - 0.02;
        auxArrowGroup.visible = true;
      };

      previewGroup.visible = true;
      if (preview.kind === 'MOVE' && preview.movePath && preview.movePath.length >= 2) {
        const pts = preview.movePath.map((p) => {
          const wp = cellToWorld(p.col, p.row);
          return new THREE.Vector3(wp.x, 0, wp.z);
        });
        pathOuterGeo?.dispose();
        pathInnerGeo?.dispose();
        pathOuterGeo = buildFlatRibbonGeo(pts, 0.16, 0.033);
        pathInnerGeo = buildFlatRibbonGeo(pts, 0.075, 0.035);
        pathOuterMesh.geometry = pathOuterGeo;
        pathInnerMesh.geometry = pathInnerGeo;
        pathOuterMesh.visible = true;
        pathInnerMesh.visible = true;
      } else if ((preview.kind === 'PUSH' || preview.kind === 'PULL') && preview.pushArrow) {
        const fromW = cellToWorld(preview.pushArrow.fromCell.col, preview.pushArrow.fromCell.row);
        if (preview.pushArrow.immuneAnchored) {
          anchoredBlockRing.position.set(fromW.x, 0.04, fromW.z);
          anchoredBlockRing.visible = true;
        } else {
          const toW = cellToWorld(preview.pushArrow.toCell.col, preview.pushArrow.toCell.row);
          const dirX = toW.x - fromW.x;
          const dirZ = toW.z - fromW.z;
          const rawLen = Math.hypot(dirX, dirZ);
          const arrowLen = Math.max(rawLen, 1.0);
          const extra = Math.max(0, arrowLen - 1.0);
          const angle = rawLen > 0.001 ? Math.atan2(dirX, dirZ) : 0;

          arrowGroup.position.set(fromW.x, 0, fromW.z);
          arrowGroup.rotation.y = angle;
          arrowGroup.visible = true;

          let shaftLen: number;
          let headZ: number;
          if (preview.pushArrow.isGrapple) {
            shaftLen = Math.max(0.55, rawLen - 0.25);
            headZ = shaftLen - 0.01;
            arrowMat.color.set('#38bdf8');
          } else if (preview.pushArrow.collided) {
            shaftLen = 0.44 + extra;
            headZ = shaftLen;
            arrowMat.color.set('#ef4444');
            const ringFrac = rawLen > 0.001 ? (rawLen - 0.55) / rawLen : 0.45;
            impactRing.position.set(fromW.x + dirX * ringFrac, 0.042, fromW.z + dirZ * ringFrac);
            impactRing.visible = true;
          } else if (preview.pushArrow.blockedNoDamage) {
            shaftLen = 0.41 + extra;
            headZ = shaftLen + 0.01;
            arrowMat.color.set(preview.kind === 'PULL' ? '#a855f7' : '#d97706');
          } else {
            shaftLen = 0.62 + extra;
            headZ = shaftLen - 0.02;
            arrowMat.color.set(preview.kind === 'PULL' ? '#38bdf8' : '#f59e0b');
          }
          arrowShaft.scale.z = shaftLen / 0.62;
          arrowShaft.position.z = shaftLen * 0.5;
          arrowShaftBack.scale.z = (shaftLen + 0.04) / 0.66;
          arrowShaftBack.position.z = shaftLen * 0.5;
          arrowHead.position.z = headZ;
          arrowHeadBack.position.z = headZ;
        }
      } else if (preview.kind === 'INSIGHT') {
        const tw = cellToWorld(preview.targetCell.col, preview.targetCell.row);
        if (reticleMat.map !== reticleInsightTex) {
          reticleMat.map = reticleInsightTex;
          reticleMat.needsUpdate = true;
        }
        reticleMesh.position.set(tw.x, 0.038, tw.z);
        reticleMesh.visible = true;
      } else if (preview.kind === 'ITEM') {
        const tw = cellToWorld(preview.targetCell.col, preview.targetCell.row);
        if (reticleMat.map !== reticleItemTex) {
          reticleMat.map = reticleItemTex;
          reticleMat.needsUpdate = true;
        }
        reticleMesh.position.set(tw.x, 0.038, tw.z);
        reticleMesh.visible = true;
      } else if (preview.kind === 'ECHO') {
        const tw = cellToWorld(preview.targetCell.col, preview.targetCell.row);
        if (reticleMat.map !== reticleEchoTex) {
          reticleMat.map = reticleEchoTex;
          reticleMat.needsUpdate = true;
        }
        reticleMesh.position.set(tw.x, 0.038, tw.z);
        reticleMesh.visible = true;
      }

      if (preview.recoilArrow) {
        drawAuxArrow(preview.recoilArrow.fromCell, preview.recoilArrow.toCell, '#fbbf24');
      } else if (preview.astralPullArrow) {
        drawAuxArrow(preview.astralPullArrow.fromCell, preview.astralPullArrow.toCell, '#a855f7');
      }

      if (preview.friendlyFireHighlight) {
        const vw = cellToWorld(
          preview.friendlyFireHighlight.victimCell.col,
          preview.friendlyFireHighlight.victimCell.row,
        );
        ffVictimRing.position.set(vw.x, 0.048, vw.z);
        ffVictimRing.visible = true;

        if (preview.friendlyFireHighlight.rayFromCell) {
          const rw = cellToWorld(
            preview.friendlyFireHighlight.rayFromCell.col,
            preview.friendlyFireHighlight.rayFromCell.row,
          );
          const start = new THREE.Vector3(rw.x, 0.58, rw.z);
          const end = new THREE.Vector3(vw.x, 0.58, vw.z);
          const dir = end.clone().sub(start);
          const len = Math.max(dir.length(), 0.08);
          dir.normalize();

          ffOuterGeo?.dispose();
          ffInnerGeo?.dispose();
          ffOuterGeo = new THREE.CylinderGeometry(0.042, 0.042, len, 6);
          ffInnerGeo = new THREE.CylinderGeometry(0.02, 0.02, len, 6);
          ffOuterMesh.geometry = ffOuterGeo;
          ffInnerMesh.geometry = ffInnerGeo;
          const mid = start.clone().add(end).multiplyScalar(0.5);
          ffOuterMesh.position.copy(mid);
          ffInnerMesh.position.copy(mid);
          ffOuterMesh.quaternion.setFromUnitVectors(upAxis, dir);
          ffInnerMesh.quaternion.setFromUnitVectors(upAxis, dir);
          ffOuterMesh.visible = true;
          ffInnerMesh.visible = true;
        }
      }
    },

    worldToCell,
    cellToWorld,

    update(dt: number, elapsed: number) {
      const step = dt / FADE_DURATION;
      if (targetActive && fadeProgress < 1) {
        fadeProgress = Math.min(1, fadeProgress + step);
      } else if (!targetActive && fadeProgress > 0) {
        fadeProgress = Math.max(0, fadeProgress - step);
      }

      if (fadeProgress <= 0.001) {
        group.visible = false;
        highlightMesh.visible = false;
        previewGroup.visible = false;
        linesDarkMat.opacity = 0;
        linesLightMat.opacity = 0;
        highlightMat.opacity = 0;
        rangeCellMat.opacity = 0;
        return;
      }

      group.visible = true;
      const eased = easeInOutCubic(fadeProgress);
      linesDarkMat.opacity = GRID_DARK_MAX_OPACITY * eased;
      linesLightMat.opacity = GRID_LIGHT_MAX_OPACITY * eased;

      const softPulse = 0.93 + Math.sin(elapsed * 2.8) * 0.07;
      rangeCellMat.opacity = rangePeakOpacity * eased * softPulse;
      for (const slot of cellPool) {
        slot.mesh.visible = slot.active;
      }

      if (highlightedCell) {
        highlightMesh.visible = true;
        const pulse = 0.94 + Math.sin(elapsed * 4.5) * 0.06;
        highlightMat.opacity = HIGHLIGHT_MAX_OPACITY * eased * pulse;
        highlightMesh.scale.setScalar(0.96 + Math.sin(elapsed * 4.5) * 0.04);
      } else {
        highlightMesh.visible = false;
      }

      if (activePreview) {
        previewGroup.visible = true;
        const pPulse = 0.88 + Math.sin(elapsed * 5.0) * 0.12;
        pathOuterMat.opacity = 0.88 * eased;
        pathInnerMat.opacity = 0.96 * eased;
        arrowBackMat.opacity = 0.9 * eased * pPulse;
        arrowMat.opacity = 0.95 * eased * pPulse;
        auxArrowMat.opacity = 0.95 * eased * pPulse;
        impactRingMat.opacity = 0.94 * eased * pPulse;
        impactRing.scale.setScalar(0.92 + Math.sin(elapsed * 6.0) * 0.08);
        reticleMat.opacity = 0.94 * eased * pPulse;
        reticleMesh.scale.setScalar(0.95 + Math.sin(elapsed * 4.5) * 0.05);
        anchoredBlockMat.opacity = 0.94 * eased * pPulse;
        ffVictimMat.opacity = 0.96 * eased * pPulse;
        ffVictimRing.scale.setScalar(0.96 + Math.sin(elapsed * 6.5) * 0.06);
        ffOuterMat.opacity = 0.84 * eased * pPulse;
        ffInnerMat.opacity = 0.96 * eased * pPulse;
      }
    },

    dispose() {
      linesDarkGeo.dispose();
      linesDarkMat.dispose();
      linesLightGeo.dispose();
      linesLightMat.dispose();
      rangeCellGeo.dispose();
      rangeCellMat.dispose();
      for (const tex of Object.values(rangeTextures)) tex.dispose();
      highlightGeo.dispose();
      highlightMat.dispose();
      highlightTex.dispose();
      pathOuterGeo?.dispose();
      pathInnerGeo?.dispose();
      pathOuterMat.dispose();
      pathInnerMat.dispose();
      arrowShaftBackGeo.dispose();
      arrowShaftGeo.dispose();
      arrowHeadBackGeo.dispose();
      arrowHeadGeo.dispose();
      arrowBackMat.dispose();
      arrowMat.dispose();
      auxArrowMat.dispose();
      previewPlaneGeo.dispose();
      impactRingTex.dispose();
      impactRingMat.dispose();
      reticleInsightTex.dispose();
      reticleItemTex.dispose();
      reticleEchoTex.dispose();
      reticleMat.dispose();
      anchoredBlockTex.dispose();
      anchoredBlockMat.dispose();
      ffVictimTex.dispose();
      ffVictimMat.dispose();
      ffOuterGeo?.dispose();
      ffInnerGeo?.dispose();
      ffOuterMat.dispose();
      ffInnerMat.dispose();
    },
  };
}
