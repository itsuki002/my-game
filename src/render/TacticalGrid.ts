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
const GRID_MAX_OPACITY = 0.22;
const HIGHLIGHT_BORDER_MAX_OPACITY = 0.62;
const HIGHLIGHT_FILL_MAX_OPACITY = 0.1;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function makeHollowFrameGeometry(outerHalf: number, innerHalf: number): THREE.ShapeGeometry {
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-outerHalf, -outerHalf);
  frameShape.lineTo(outerHalf, -outerHalf);
  frameShape.lineTo(outerHalf, outerHalf);
  frameShape.lineTo(-outerHalf, outerHalf);
  frameShape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-innerHalf, -innerHalf);
  hole.lineTo(-innerHalf, innerHalf);
  hole.lineTo(innerHalf, innerHalf);
  hole.lineTo(innerHalf, -innerHalf);
  hole.closePath();
  frameShape.holes.push(hole);

  const geo = new THREE.ShapeGeometry(frameShape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function createTacticalGrid(spec: GridSpec): TacticalGridHandle {
  const group = new THREE.Group();
  group.visible = false;

  const { originX, originZ, cols, rows, cellSize } = spec;
  const baseY = spec.elevation ?? 0;
  group.position.y = baseY;
  const totalW = cols * cellSize;
  const totalD = rows * cellSize;
  const gridY = 0.015;

  // 1. Soft warm-white (#ffe8c8) 8x6 fine tactical grid lines
  const linePositions: number[] = [];
  for (let c = 0; c <= cols; c++) {
    const x = originX + c * cellSize;
    linePositions.push(x, gridY, originZ, x, gridY, originZ + totalD);
  }
  for (let r = 0; r <= rows; r++) {
    const z = originZ + r * cellSize;
    linePositions.push(originX, gridY, z, originX + totalW, gridY, z);
  }

  const linesGeo = new THREE.BufferGeometry();
  linesGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  const linesMat = new THREE.LineBasicMaterial({
    color: '#ffe8c8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const linesMesh = new THREE.LineSegments(linesGeo, linesMat);
  group.add(linesMesh);

  // 2. Pooled valid-target cells overlay (max 48 cells)
  const rangeGroup = new THREE.Group();
  const rangeBorderGeo = makeHollowFrameGeometry(0.455, 0.42);
  const rangeFillGeo = new THREE.PlaneGeometry(0.84, 0.84);
  rangeFillGeo.rotateX(-Math.PI / 2);

  const rangeBorderMat = new THREE.MeshBasicMaterial({
    color: '#e8dec8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rangeFillMat = new THREE.MeshBasicMaterial({
    color: '#e8dec8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const cellPool: Array<{ group: THREE.Group; active: boolean }> = [];
  for (let i = 0; i < cols * rows; i++) {
    const cg = new THREE.Group();
    cg.visible = false;
    const bm = new THREE.Mesh(rangeBorderGeo, rangeBorderMat);
    bm.position.y = 0.0165;
    const fm = new THREE.Mesh(rangeFillGeo, rangeFillMat);
    fm.position.y = 0.0155;
    cg.add(bm, fm);
    rangeGroup.add(cg);
    cellPool.push({ group: cg, active: false });
  }
  group.add(rangeGroup);

  let rangeBorderPeak = 0.36;
  let rangeFillPeak = 0.11;

  // 3. Soft warm-amber hovered/selected cell hollow highlight border + faint wash
  const highlightGroup = new THREE.Group();
  highlightGroup.position.y = 0.019;
  highlightGroup.visible = false;

  const borderGeo = makeHollowFrameGeometry(0.47, 0.425);
  const borderMat = new THREE.MeshBasicMaterial({
    color: '#ffbd5c',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  highlightGroup.add(new THREE.Mesh(borderGeo, borderMat));

  const fillGeo = new THREE.PlaneGeometry(0.85, 0.85);
  fillGeo.rotateX(-Math.PI / 2);
  const fillMat = new THREE.MeshBasicMaterial({
    color: '#ffaa44',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fillMesh = new THREE.Mesh(fillGeo, fillMat);
  fillMesh.position.y = -0.001;
  highlightGroup.add(fillMesh);
  group.add(highlightGroup);

  // 4. Action Preview Visuals (Move path line, Push knockback arrow, Collision ring, Insight reticle)
  const previewGroup = new THREE.Group();
  previewGroup.visible = false;
  group.add(previewGroup);

  const pathMat = new THREE.LineBasicMaterial({
    color: '#fff0d2',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const pathGeo = new THREE.BufferGeometry();
  const pathLine = new THREE.Line(pathGeo, pathMat);
  pathLine.visible = false;
  previewGroup.add(pathLine);

  // Flat push knockback arrow group
  const arrowGroup = new THREE.Group();
  arrowGroup.visible = false;
  const arrowMat = new THREE.MeshBasicMaterial({
    color: '#ffbd5c',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const arrowShaftGeo = new THREE.PlaneGeometry(0.11, 0.62);
  arrowShaftGeo.rotateX(-Math.PI / 2);
  const arrowShaft = new THREE.Mesh(arrowShaftGeo, arrowMat);
  arrowShaft.position.set(0, 0.045, 0.31);
  arrowGroup.add(arrowShaft);

  const headShape = new THREE.Shape();
  headShape.moveTo(0, 0.28);
  headShape.lineTo(0.19, 0);
  headShape.lineTo(-0.19, 0);
  headShape.closePath();
  const arrowHeadGeo = new THREE.ShapeGeometry(headShape);
  arrowHeadGeo.rotateX(-Math.PI / 2);
  const arrowHead = new THREE.Mesh(arrowHeadGeo, arrowMat);
  arrowHead.position.set(0, 0.046, 0.6);
  arrowGroup.add(arrowHead);
  previewGroup.add(arrowGroup);

  // Secondary reusable arrow (Conductor recoil or Astral Librarian pull)
  const auxArrowGroup = new THREE.Group();
  auxArrowGroup.visible = false;
  const auxArrowMat = new THREE.MeshBasicMaterial({
    color: '#d9b589',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const auxArrowShaft = new THREE.Mesh(arrowShaftGeo, auxArrowMat);
  auxArrowShaft.position.set(0, 0.044, 0.31);
  const auxArrowHead = new THREE.Mesh(arrowHeadGeo, auxArrowMat);
  auxArrowHead.position.set(0, 0.045, 0.6);
  auxArrowGroup.add(auxArrowShaft, auxArrowHead);
  previewGroup.add(auxArrowGroup);

  // Soft dusty-red/amber collision impact ring
  const impactRingGeo = makeHollowFrameGeometry(0.41, 0.31);
  const impactRingMat = new THREE.MeshBasicMaterial({
    color: '#e07065',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const impactRing = new THREE.Mesh(impactRingGeo, impactRingMat);
  impactRing.position.y = 0.042;
  impactRing.visible = false;
  previewGroup.add(impactRing);

  // Insight focus reticle (soft golden-cyan ring framing target tile)
  const reticleGeo = makeHollowFrameGeometry(0.48, 0.435);
  const reticleMat = new THREE.MeshBasicMaterial({
    color: '#88d4e8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const reticleMesh = new THREE.Mesh(reticleGeo, reticleMat);
  reticleMesh.position.y = 0.036;
  reticleMesh.visible = false;
  previewGroup.add(reticleMesh);

  // Iron-amber block border when pushing an anchored unit
  const anchoredBlockGeo = makeHollowFrameGeometry(0.46, 0.39);
  const anchoredBlockMat = new THREE.MeshBasicMaterial({
    color: '#c29b55',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const anchoredBlockRing = new THREE.Mesh(anchoredBlockGeo, anchoredBlockMat);
  anchoredBlockRing.position.y = 0.04;
  anchoredBlockRing.visible = false;
  previewGroup.add(anchoredBlockRing);

  // Friendly-fire victim ring & optional preview ray line
  const ffVictimGeo = makeHollowFrameGeometry(0.49, 0.415);
  const ffVictimMat = new THREE.MeshBasicMaterial({
    color: '#ff9c5a',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ffVictimRing = new THREE.Mesh(ffVictimGeo, ffVictimMat);
  ffVictimRing.position.y = 0.048;
  ffVictimRing.visible = false;
  previewGroup.add(ffVictimRing);

  const ffBeamGeo = new THREE.BufferGeometry();
  const ffBeamMat = new THREE.LineBasicMaterial({
    color: '#ff9c5a',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const ffBeamLine = new THREE.Line(ffBeamGeo, ffBeamMat);
  ffBeamLine.visible = false;
  previewGroup.add(ffBeamLine);

  let targetActive = false;
  let fadeProgress = 0;
  let highlightedCell: GridCell | null = null;
  let activePreview: PreviewVisual | null = null;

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
        highlightGroup.visible = false;
        return;
      }
      highlightedCell = {
        col: THREE.MathUtils.clamp(cell.col, 0, cols - 1),
        row: THREE.MathUtils.clamp(cell.row, 0, rows - 1),
      };
      const pos = cellToWorld(highlightedCell.col, highlightedCell.row);
      highlightGroup.position.set(pos.x, 0.019, pos.z);
    },

    setValidTargets(cells: GridCell[], style: TargetRangeStyle) {
      if (style === 'MOVE') {
        rangeBorderMat.color.set('#e8dec8');
        rangeFillMat.color.set('#e8dec8');
        rangeBorderPeak = 0.36;
        rangeFillPeak = 0.11;
      } else if (style === 'INSIGHT') {
        rangeBorderMat.color.set('#ffbd5c');
        rangeFillMat.color.set('#ffbd5c');
        rangeBorderPeak = 0.6;
        rangeFillPeak = 0.16;
      } else if (style === 'PULL') {
        rangeBorderMat.color.set('#78c7d4');
        rangeFillMat.color.set('#78c7d4');
        rangeBorderPeak = 0.62;
        rangeFillPeak = 0.17;
      } else if (style === 'ITEM') {
        rangeBorderMat.color.set('#6fd4c0');
        rangeFillMat.color.set('#6fd4c0');
        rangeBorderPeak = 0.62;
        rangeFillPeak = 0.17;
      } else if (style === 'ECHO') {
        rangeBorderMat.color.set('#78e8ff');
        rangeFillMat.color.set('#78e8ff');
        rangeBorderPeak = 0.68;
        rangeFillPeak = 0.19;
      } else {
        rangeBorderMat.color.set('#e8945a');
        rangeFillMat.color.set('#e8945a');
        rangeBorderPeak = 0.62;
        rangeFillPeak = 0.18;
      }

      for (let i = 0; i < cellPool.length; i++) {
        const slot = cellPool[i];
        const cell = cells[i];
        if (cell) {
          slot.active = true;
          const pos = cellToWorld(cell.col, cell.row);
          slot.group.position.set(pos.x, 0, pos.z);
        } else {
          slot.active = false;
          slot.group.visible = false;
        }
      }
    },

    clearValidTargets() {
      for (const slot of cellPool) {
        slot.active = false;
        slot.group.visible = false;
      }
    },

    setActionPreview(preview: PreviewVisual | null) {
      activePreview = preview;
      pathLine.visible = false;
      arrowGroup.visible = false;
      auxArrowGroup.visible = false;
      impactRing.visible = false;
      reticleMesh.visible = false;
      anchoredBlockRing.visible = false;
      ffVictimRing.visible = false;
      ffBeamLine.visible = false;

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
        auxArrowHead.position.z = shaftLen - 0.02;
        auxArrowGroup.visible = true;
      };

      previewGroup.visible = true;
      if (preview.kind === 'MOVE' && preview.movePath && preview.movePath.length >= 2) {
        const pts: number[] = [];
        for (const p of preview.movePath) {
          const wp = cellToWorld(p.col, p.row);
          pts.push(wp.x, 0.032, wp.z);
        }
        pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        pathGeo.computeBoundingSphere();
        pathLine.visible = true;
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

          if (preview.pushArrow.isGrapple) {
            const shaftLen = Math.max(0.55, rawLen - 0.25);
            arrowMat.color.set('#78c7d4');
            arrowShaft.scale.z = shaftLen / 0.62;
            arrowShaft.position.z = shaftLen * 0.5;
            arrowHead.position.z = shaftLen - 0.01;
          } else if (preview.pushArrow.collided) {
            const shaftLen = 0.44 + extra;
            arrowMat.color.set('#e07065');
            arrowShaft.scale.z = shaftLen / 0.62;
            arrowShaft.position.z = shaftLen * 0.5;
            arrowHead.position.z = shaftLen;
            const ringFrac = rawLen > 0.001 ? (rawLen - 0.55) / rawLen : 0.45;
            impactRing.position.set(fromW.x + dirX * ringFrac, 0.042, fromW.z + dirZ * ringFrac);
            impactRing.visible = true;
          } else if (preview.pushArrow.blockedNoDamage) {
            const shaftLen = 0.41 + extra;
            arrowMat.color.set(preview.kind === 'PULL' ? '#78c7d4' : '#c7a474');
            arrowShaft.scale.z = shaftLen / 0.62;
            arrowShaft.position.z = shaftLen * 0.5;
            arrowHead.position.z = shaftLen + 0.01;
          } else {
            const shaftLen = 0.62 + extra;
            arrowMat.color.set(preview.kind === 'PULL' ? '#78c7d4' : '#ffbd5c');
            arrowShaft.scale.z = shaftLen / 0.62;
            arrowShaft.position.z = shaftLen * 0.5;
            arrowHead.position.z = shaftLen - 0.02;
          }
        }
      } else if (preview.kind === 'INSIGHT') {
        const tw = cellToWorld(preview.targetCell.col, preview.targetCell.row);
        reticleMat.color.set('#88d4e8');
        reticleMesh.position.set(tw.x, 0.036, tw.z);
        reticleMesh.visible = true;
      } else if (preview.kind === 'ITEM') {
        const tw = cellToWorld(preview.targetCell.col, preview.targetCell.row);
        reticleMat.color.set('#6fd4c0');
        reticleMesh.position.set(tw.x, 0.036, tw.z);
        reticleMesh.visible = true;
      } else if (preview.kind === 'ECHO') {
        const tw = cellToWorld(preview.targetCell.col, preview.targetCell.row);
        reticleMat.color.set('#78e8ff');
        reticleMesh.position.set(tw.x, 0.036, tw.z);
        reticleMesh.visible = true;
      }

      if (preview.recoilArrow) {
        drawAuxArrow(preview.recoilArrow.fromCell, preview.recoilArrow.toCell, '#d9b589');
      } else if (preview.astralPullArrow) {
        drawAuxArrow(preview.astralPullArrow.fromCell, preview.astralPullArrow.toCell, '#88d4e8');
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
          ffBeamGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute([rw.x, 0.58, rw.z, vw.x, 0.58, vw.z], 3),
          );
          ffBeamGeo.computeBoundingSphere();
          ffBeamLine.visible = true;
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
        highlightGroup.visible = false;
        previewGroup.visible = false;
        linesMat.opacity = 0;
        borderMat.opacity = 0;
        fillMat.opacity = 0;
        rangeBorderMat.opacity = 0;
        rangeFillMat.opacity = 0;
        return;
      }

      group.visible = true;
      const eased = easeInOutCubic(fadeProgress);
      linesMat.opacity = GRID_MAX_OPACITY * eased;

      const softPulse = 0.92 + Math.sin(elapsed * 2.8) * 0.08;
      rangeBorderMat.opacity = rangeBorderPeak * eased * softPulse;
      rangeFillMat.opacity = rangeFillPeak * eased * softPulse;
      for (const slot of cellPool) {
        slot.group.visible = slot.active;
      }

      if (highlightedCell) {
        highlightGroup.visible = true;
        const pulse = 0.95 + Math.sin(elapsed * 3.0) * 0.05;
        borderMat.opacity = HIGHLIGHT_BORDER_MAX_OPACITY * eased * pulse;
        fillMat.opacity = HIGHLIGHT_FILL_MAX_OPACITY * eased * pulse;
      } else {
        highlightGroup.visible = false;
      }

      if (activePreview) {
        previewGroup.visible = true;
        const pPulse = 0.85 + Math.sin(elapsed * 5.0) * 0.15;
        pathMat.opacity = 0.72 * eased;
        arrowMat.opacity = 0.82 * eased * pPulse;
        auxArrowMat.opacity = 0.82 * eased * pPulse;
        impactRingMat.opacity = 0.78 * eased * pPulse;
        impactRing.scale.setScalar(0.92 + Math.sin(elapsed * 6.0) * 0.08);
        reticleMat.opacity = 0.8 * eased * pPulse;
        reticleMesh.scale.setScalar(0.95 + Math.sin(elapsed * 4.5) * 0.05);
        anchoredBlockMat.opacity = 0.86 * eased * pPulse;
        ffVictimMat.opacity = 0.88 * eased * pPulse;
        ffVictimRing.scale.setScalar(0.96 + Math.sin(elapsed * 6.5) * 0.06);
        ffBeamMat.opacity = 0.85 * eased * pPulse;
      }
    },

    dispose() {
      linesGeo.dispose();
      linesMat.dispose();
      rangeBorderGeo.dispose();
      rangeFillGeo.dispose();
      rangeBorderMat.dispose();
      rangeFillMat.dispose();
      borderGeo.dispose();
      borderMat.dispose();
      fillGeo.dispose();
      fillMat.dispose();
      pathGeo.dispose();
      pathMat.dispose();
      arrowShaftGeo.dispose();
      arrowHeadGeo.dispose();
      arrowMat.dispose();
      auxArrowMat.dispose();
      impactRingGeo.dispose();
      impactRingMat.dispose();
      reticleGeo.dispose();
      reticleMat.dispose();
      anchoredBlockGeo.dispose();
      anchoredBlockMat.dispose();
      ffVictimGeo.dispose();
      ffVictimMat.dispose();
      ffBeamGeo.dispose();
      ffBeamMat.dispose();
    },
  };
}
