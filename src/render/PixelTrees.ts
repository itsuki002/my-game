import * as THREE from 'three';
import { UNIFIED_WIND } from './AtmosphereEffects';
import { applyOccluderCutout } from './OccluderCutout';

export type PixelTreeKind = 'oak' | 'cypress' | 'blossom_shrub';

export interface PixelTreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  kind: PixelTreeKind;
}

export interface PixelTreesHandle {
  group: THREE.Group;
  counts: Record<PixelTreeKind, number>;
  total: number;
  update: (elapsed: number, windStrength?: number, dt?: number) => void;
  dispose: () => void;
}

const TREE_SPECS: Record<
  PixelTreeKind,
  { w: number; h: number; texW: number; texH: number; shadowW: number; shadowD: number }
> = {
  oak: { w: 1.68, h: 2.14, texW: 44, texH: 56, shadowW: 1.24, shadowD: 0.72 },
  cypress: { w: 1.38, h: 2.28, texW: 36, texH: 56, shadowW: 0.96, shadowD: 0.6 },
  blossom_shrub: { w: 1.46, h: 1.54, texW: 40, texH: 42, shadowW: 1.16, shadowD: 0.68 },
};

const BAYER_2X2 = [
  [0.0, 0.5],
  [0.75, 0.25],
] as const;

function makeRng(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

/** Paint a single-pixel-outlined multi-lobe foliage canvas with sunlit top-left shading. */
function drawFoliageRim(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rimColor: string,
  mask: Uint8Array,
): void {
  ctx.fillStyle = rimColor;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x] === 0) continue;
      const nUp = y === 0 || mask[(y - 1) * w + x] === 0;
      const nDn = y === h - 1 || mask[(y + 1) * w + x] === 0;
      const nLt = x === 0 || mask[y * w + (x - 1)] === 0;
      const nRt = x === w - 1 || mask[y * w + (x + 1)] === 0;
      if (nUp || nDn || nLt || nRt) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

/** 1. Round-crowned warm Oak (44x56 px) — sturdy trunk + lush sunlit pixel leaf clusters. */
function buildOakTexture(): THREE.CanvasTexture {
  const W = 44;
  const H = 56;
  return makePixelTex(W, H, (ctx) => {
    const rand = makeRng(1430101);
    const mask = new Uint8Array(W * H);

    // Flared trunk anchored squarely at bottom row y = 55
    for (let y = 34; y < H; y++) {
      const t = (y - 34) / (H - 35);
      const flare = y >= 50 ? Math.floor((y - 49) * 0.9) : 0;
      const halfL = Math.round(3 + t * 0.8 + flare);
      const halfR = Math.round(3 + t * 0.8 + flare);
      for (let x = 22 - halfL; x <= 22 + halfR; x++) {
        if (x < 0 || x >= W) continue;
        const isEdge = x === 22 - halfL || x === 22 + halfR;
        if (isEdge) {
          ctx.fillStyle = '#2d1c12';
        } else if (x <= 20) {
          ctx.fillStyle = (y + x) % 5 === 0 ? '#8c633e' : '#765134';
        } else if (x <= 22) {
          ctx.fillStyle = (y % 4 === 0) ? '#4f3320' : '#634129';
        } else {
          ctx.fillStyle = '#4a301e';
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Root fork notches at ground line
    ctx.clearRect(21, 55, 2, 1);

    // Multi-lobe oak canopy mask
    const lobes = [
      { cx: 22, cy: 19, rx: 14.5, ry: 12.5 },
      { cx: 12, cy: 24, rx: 9.8, ry: 8.8 },
      { cx: 32, cy: 24, rx: 9.6, ry: 8.6 },
      { cx: 16, cy: 12, rx: 8.8, ry: 7.4 },
      { cx: 28, cy: 13, rx: 8.4, ry: 7.0 },
      { cx: 22, cy: 28, rx: 13.0, ry: 7.5 },
    ];
    for (let y = 2; y <= 38; y++) {
      for (let x = 1; x < W - 1; x++) {
        let best = 99;
        for (const l of lobes) {
          const d = Math.hypot((x - l.cx) / l.rx, (y - l.cy) / l.ry);
          if (d < best) best = d;
        }
        if (best <= 0.96 + (rand() - 0.5) * 0.14) {
          mask[y * W + x] = 1;
        }
      }
    }

    // Internal directional pixel leaf clumps (warm afternoon top-left light)
    const subLeafShade = [
      { cx: 22, cy: 23, r: 5.5, tone: '#2e5a34' },
      { cx: 30, cy: 25, r: 5.2, tone: '#2e5a34' },
      { cx: 14, cy: 28, r: 4.5, tone: '#2e5a34' },
      { cx: 17, cy: 14, r: 5.4, tone: '#8fc45e' },
      { cx: 11, cy: 21, r: 4.4, tone: '#8fc45e' },
      { cx: 25, cy: 12, r: 4.2, tone: '#8fc45e' },
    ];

    for (let y = 2; y <= 38; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (!mask[y * W + x]) continue;
        const nx = (x - 22) / 19;
        const ny = (y - 20) / 16;
        let col = '#5b9448';
        if (ny > 0.42 || (nx > 0.36 && ny > 0.05)) {
          col = rand() < 0.45 ? '#214228' : '#2e5a34';
        } else if (ny < -0.35 && nx < 0.25) {
          col = rand() < 0.48 ? '#b4dc76' : '#8fc45e';
        } else if (ny < -0.05 && nx < 0.15) {
          col = rand() < 0.52 ? '#8fc45e' : '#5b9448';
        } else if (ny > 0.18) {
          col = rand() < 0.5 ? '#2e5a34' : '#477d3e';
        } else {
          col = rand() < 0.52 ? '#5b9448' : '#477d3e';
        }
        // Layer crisp clump highlights & inner shadow pockets
        for (const s of subLeafShade) {
          const sd = Math.hypot(x - s.cx, y - s.cy);
          if (sd < s.r && ((x + y * 2) % 3 !== 0)) {
            if (s.tone === '#8fc45e' && y < 18 && x < 24 && rand() < 0.35) {
              col = '#b4dc76';
            } else {
              col = s.tone;
            }
          }
        }
        // Crisp 2x2 leaf dither highlight on very upper-left edge
        if (y < 14 && x < 24 && mask[(y - 1) * W + x] === 0) {
          col = '#c6ea8c';
        }
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }

    drawFoliageRim(ctx, W, H, '#1a3022', mask);
  });
}

/** 2. Tall slender Cypress / Cedar (36x56 px) — 5 staggered bough tiers for skyline rhythm. */
function buildCypressTexture(): THREE.CanvasTexture {
  const W = 36;
  const H = 56;
  return makePixelTex(W, H, (ctx) => {
    const rand = makeRng(1430207);
    const mask = new Uint8Array(W * H);

    // Straight timber trunk grounded at bottom row y = 55
    for (let y = 40; y < H; y++) {
      const flare = y >= 52 ? 1 : 0;
      const half = 2 + flare;
      for (let x = 18 - half; x <= 18 + half; x++) {
        ctx.fillStyle =
          x === 18 - half || x === 18 + half
            ? '#241710'
            : x < 18
              ? '#6e4b30'
              : '#422a1b';
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // 5 staggered tapering conical bough tiers
    const tiers = [
      { y0: 2, y1: 14, wTop: 1, wBot: 7 },
      { y0: 10, y1: 23, wTop: 3, wBot: 10 },
      { y0: 19, y1: 32, wTop: 5, wBot: 13 },
      { y0: 28, y1: 40, wTop: 7, wBot: 15 },
      { y0: 36, y1: 46, wTop: 8, wBot: 15 },
    ];
    for (const tier of tiers) {
      for (let y = tier.y0; y <= tier.y1; y++) {
        const t = (y - tier.y0) / Math.max(1, tier.y1 - tier.y0);
        const half = Math.round(tier.wTop + (tier.wBot - tier.wTop) * t + (rand() - 0.5) * 0.9);
        for (let x = 18 - half; x <= 18 + half; x++) {
          if (x < 1 || x >= W - 1) continue;
          // Scalloped bottom droop on each tier
          if (y === tier.y1 && Math.abs(x - 18) % 3 === 1) continue;
          mask[y * W + x] = 1;
        }
      }
    }

    for (let y = 2; y <= 46; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (!mask[y * W + x]) continue;
        const side = (x - 18) / 14;
        // Tier under-shadow right below each bough overlap
        const isUnder =
          y === 14 || y === 15 || y === 23 || y === 24 || y === 32 || y === 33 || y === 40 || y === 41;
        let col: string;
        if (isUnder && rand() < 0.72) {
          col = '#1b382d';
        } else if (side < -0.22) {
          col = rand() < 0.42 ? '#85b868' : '#629954';
        } else if (side < 0.16) {
          col = rand() < 0.48 ? '#629954' : '#37694a';
        } else if (side < 0.52) {
          col = rand() < 0.45 ? '#37694a' : '#28503c';
        } else {
          col = rand() < 0.5 ? '#1b382d' : '#28503c';
        }
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }

    drawFoliageRim(ctx, W, H, '#172b24', mask);
  });
}

/** 3. Blossom Shrub Tree (40x42 px) — lush flowering shrub with warm-white & yellow buds. */
function buildBlossomShrubTexture(): THREE.CanvasTexture {
  const W = 40;
  const H = 42;
  return makePixelTex(W, H, (ctx) => {
    const rand = makeRng(1430313);
    const mask = new Uint8Array(W * H);

    // Forked woody stem grounded at bottom row y = 41
    for (let y = 30; y < H; y++) {
      for (let x = 18; x <= 22; x++) {
        ctx.fillStyle = x === 18 || x === 22 ? '#2c1b11' : x < 20 ? '#785235' : '#4f3320';
        ctx.fillRect(x, y, 1, 1);
      }
      if (y <= 35) {
        ctx.fillStyle = '#5c3c24';
        ctx.fillRect(16, y - 1, 2, 2);
        ctx.fillRect(23, y - 1, 2, 2);
      }
    }

    const lobes = [
      { cx: 20, cy: 20, rx: 12.5, ry: 10.5 },
      { cx: 10, cy: 24, rx: 8.6, ry: 7.4 },
      { cx: 30, cy: 24, rx: 8.6, ry: 7.4 },
      { cx: 15, cy: 13, rx: 7.5, ry: 6.4 },
      { cx: 25, cy: 13, rx: 7.5, ry: 6.4 },
    ];
    for (let y = 4; y <= 33; y++) {
      for (let x = 1; x < W - 1; x++) {
        let best = 99;
        for (const l of lobes) {
          const d = Math.hypot((x - l.cx) / l.rx, (y - l.cy) / l.ry);
          if (d < best) best = d;
        }
        if (best <= 0.96 + (rand() - 0.5) * 0.16) {
          mask[y * W + x] = 1;
        }
      }
    }

    for (let y = 4; y <= 33; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (!mask[y * W + x]) continue;
        const nx = (x - 20) / 16;
        const ny = (y - 20) / 12;
        let col = '#6ea84f';
        if (ny > 0.36 || nx > 0.45) {
          col = rand() < 0.46 ? '#2b5230' : '#487c3d';
        } else if (ny < -0.22 && nx < 0.28) {
          col = rand() < 0.52 ? '#a4d46c' : '#6ea84f';
        } else if (ny > 0.12) {
          col = '#487c3d';
        }
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // Crisp 2x2 / 1px warm-white, pale-yellow & blush blossoms scattered on sunlit canopy
    const blossoms: Array<[number, number, string]> = [
      [11, 17, '#fff8dc'], [16, 11, '#ffe88a'], [22, 14, '#fff8dc'],
      [27, 16, '#ffdbe2'], [13, 23, '#ffdbe2'], [19, 20, '#ffe88a'],
      [24, 22, '#fff8dc'], [30, 21, '#ffe88a'], [8, 22, '#fff8dc'],
      [21, 9, '#fff8dc'], [15, 20, '#fff8dc'], [28, 25, '#ffdbe2'],
      [18, 26, '#ffe88a'],
    ];
    for (const [bx, by, col] of blossoms) {
      if (mask[by * W + bx]) {
        ctx.fillStyle = col;
        ctx.fillRect(bx, by, 2, 1);
        ctx.fillRect(bx, by + 1, 1, 1);
        ctx.fillStyle = '#fff8dc';
        ctx.fillRect(bx, by, 1, 1);
      }
    }

    drawFoliageRim(ctx, W, H, '#1e3824', mask);
  });
}

function buildContactShadowTex(): THREE.CanvasTexture {
  return makePixelTex(16, 12, (ctx) => {
    ctx.fillStyle = '#12201b';
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = (x - 7.5) / 7.2;
        const dy = (y - 5.5) / 5.2;
        const d = dx * dx + dy * dy;
        const thresh = BAYER_2X2[y & 1][x & 1] * 0.25;
        if (d < 0.92 - thresh) {
          ctx.globalAlpha = d < 0.45 ? 0.92 : 0.56;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    ctx.globalAlpha = 1;
  });
}

/**
 * Build batched 2D pixel standee trees (Oak, Cypress, Blossom Shrub) anchored at trunk base,
 * facing due South with applyOccluderCutout dither transparency and unified wind sway.
 */
export function createPixelTrees(placements: PixelTreePlacement[]): PixelTreesHandle {
  const group = new THREE.Group();
  group.name = 'OverworldPixelTrees';

  const byKind: Record<PixelTreeKind, PixelTreePlacement[]> = {
    oak: [],
    cypress: [],
    blossom_shrub: [],
  };
  for (const p of placements) {
    byKind[p.kind].push(p);
  }

  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const instancedMeshes: THREE.InstancedMesh[] = [];

  const texBuilders: Record<PixelTreeKind, () => THREE.CanvasTexture> = {
    oak: buildOakTexture,
    cypress: buildCypressTexture,
    blossom_shrub: buildBlossomShrubTexture,
  };

  interface AnimatedTreeBatch {
    inst: THREE.InstancedMesh;
    items: Array<{ x: number; y: number; z: number; scale: number; phase: number }>;
  }
  const batches: AnimatedTreeBatch[] = [];
  const dummy = new THREE.Object3D();

  // Tree standee batches (<= 3 Draw Calls total, castShadow: false, receiveShadow: true)
  const kinds: PixelTreeKind[] = ['oak', 'cypress', 'blossom_shrub'];
  kinds.forEach((kind, kIdx) => {
    const list = byKind[kind];
    if (list.length === 0) return;

    const spec = TREE_SPECS[kind];
    const tex = texBuilders[kind]();
    textures.push(tex);

    // Anchor bottom edge of trunk strictly at local y = 0 so sway never floats roots
    const geo = new THREE.PlaneGeometry(spec.w, spec.h);
    geo.translate(0, spec.h * 0.5, 0);
    geometries.push(geo);

    const mat = applyOccluderCutout(
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.5,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.02,
      }),
    );
    materials.push(mat);

    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.userData.noCastShadow = true;

    const items = list.map((p, i) => ({
      x: p.x,
      y: p.y,
      z: p.z,
      scale: p.scale,
      phase: kIdx * 1.9 + i * 0.78 + p.x * 0.24 + p.z * 0.17,
    }));
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(it.scale, it.scale, it.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;

    group.add(inst);
    instancedMeshes.push(inst);
    batches.push({ inst, items });
  });

  // Single batched pixel contact shadow InstancedMesh (1 Draw Call, depthWrite: false)
  if (placements.length > 0) {
    const shadowTex = buildContactShadowTex();
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      fog: false,
    });
    const shadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, placements.length);
    shadowInst.renderOrder = 1;
    shadowInst.castShadow = false;
    shadowInst.receiveShadow = false;
    shadowInst.userData.noCastShadow = true;

    placements.forEach((p, i) => {
      const sp = TREE_SPECS[p.kind];
      dummy.position.set(p.x, p.y + 0.013, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sp.shadowW * p.scale, 1, sp.shadowD * p.scale);
      dummy.updateMatrix();
      shadowInst.setMatrixAt(i, dummy.matrix);
    });
    shadowInst.instanceMatrix.needsUpdate = true;

    group.add(shadowInst);
    textures.push(shadowTex);
    geometries.push(shadowGeo);
    materials.push(shadowMat);
    instancedMeshes.push(shadowInst);
  }

  let swayPhase = 0;

  return {
    group,
    counts: {
      oak: byKind.oak.length,
      cypress: byKind.cypress.length,
      blossom_shrub: byKind.blossom_shrub.length,
    },
    total: placements.length,
    update(_elapsed: number, windStrength = 1.0, dt = 0.016) {
      const wind = Math.max(0.5, windStrength);
      const stepDt = Math.min(Math.max(dt, 0), 0.05);
      const baseLean = (wind - 1.0) * 0.04;
      const amp = 0.022 * wind;
      const freq = 1.45 * (0.75 + 0.25 * wind);
      swayPhase += stepDt * freq;

      for (const batch of batches) {
        const items = batch.items;
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const rz =
            -UNIFIED_WIND.dirX *
            (baseLean +
              Math.sin(swayPhase + it.phase) * amp +
              Math.sin(swayPhase * 2.1 + it.phase * 1.7) * (amp * 0.26));
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, 0, rz);
          dummy.scale.set(it.scale, it.scale, it.scale);
          dummy.updateMatrix();
          batch.inst.setMatrixAt(i, dummy.matrix);
        }
        batch.inst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const inst of instancedMeshes) inst.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
