import * as THREE from 'three';

export const DUNGEON_BG_TOP_HEX = '#4e6e85';

export interface DungeonBackdropHandle {
  group: THREE.Group;
  update: (elapsed: number, camera?: THREE.Camera, dt?: number) => void;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for dungeon backdrop.');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function rectPx(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function makeTex(canvas: HTMLCanvasElement, repeatX = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  tex.needsUpdate = true;
  return tex;
}

function makeMat(map: THREE.CanvasTexture, transparent: boolean): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
    fog: false,
    side: THREE.FrontSide,
    transparent,
    alphaTest: transparent ? 0.5 : 0,
    depthWrite: false,
    depthTest: true,
  });
}

/** Layer 1: Daylight skylight shafts illuminating deep vaulted waterworks aqueducts (420x136). */
function buildFarVaultLayer(): THREE.CanvasTexture {
  const W = 420;
  const H = 136;
  const { canvas, ctx } = makeCanvas(W, H);

  const bands: Array<[number, string]> = [
    [0, DUNGEON_BG_TOP_HEX],
    [28, '#5f839c'],
    [56, '#769db5'],
    [82, '#93b9c9'],
    [106, '#b0d2d9'],
  ];
  for (let i = 0; i < bands.length; i++) {
    const y0 = bands[i][0];
    const y1 = i + 1 < bands.length ? bands[i + 1][0] : H;
    rectPx(ctx, 0, y0, W, y1 - y0, bands[i][1]);
  }
  for (let i = 1; i < bands.length; i++) {
    const y = bands[i][0];
    for (let x = 0; x < W; x++) {
      if ((x + y) % 2 === 0) rectPx(ctx, x, y - 1, 1, 1, bands[i][1]);
      if ((x + y) % 2 === 1) rectPx(ctx, x, y, 1, 1, bands[i - 1][1]);
    }
  }

  // Five tall skylight shafts descending from ceiling wells into the far subterranean hall
  for (const sx of [38, 118, 198, 278, 358]) {
    rectPx(ctx, sx, 0, 24, 98, '#c7e5eb');
    rectPx(ctx, sx + 5, 0, 14, 116, '#dff3f5');
  }

  // Multi-bay vaulted stone aqueduct silhouettes receding in mist
  for (let i = 0; i < 7; i++) {
    const ax = i * 60;
    rectPx(ctx, ax, 44, 11, 92, '#415362');
    rectPx(ctx, ax + 49, 44, 11, 92, '#415362');
    rectPx(ctx, ax, 32, 60, 13, '#3b4c5a');
    rectPx(ctx, ax + 11, 45, 38, 7, '#495d6d');
    rectPx(ctx, ax + 11, 52, 6, 5, '#495d6d');
    rectPx(ctx, ax + 43, 52, 6, 5, '#495d6d');
  }

  return makeTex(canvas, 1);
}

/** Layer 2: Mid-ground red-ochre brick arcades, copper manifolds & cascading spillways (420x136). */
function buildMidArcadeLayer(): THREE.CanvasTexture {
  const W = 420;
  const H = 136;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);

  for (let i = 0; i < 6; i++) {
    const px = i * 70;
    rectPx(ctx, px, 20, 14, 116, '#78473c');
    rectPx(ctx, px + 2, 22, 4, 114, '#965c4d');
    rectPx(ctx, px + 56, 20, 14, 116, '#78473c');
    rectPx(ctx, px, 12, 70, 13, '#6b3e34');
    rectPx(ctx, px + 14, 25, 42, 6, '#59332b');

    // Stepped brick arch spandrels
    rectPx(ctx, px + 14, 31, 8, 6, '#6b3e34');
    rectPx(ctx, px + 48, 31, 8, 6, '#6b3e34');
    rectPx(ctx, px + 14, 37, 4, 6, '#6b3e34');
    rectPx(ctx, px + 52, 37, 4, 6, '#6b3e34');

    // Mossy damp skirt on lower piers
    rectPx(ctx, px, 108, 14, 28, '#3f634b');
    rectPx(ctx, px + 56, 108, 14, 28, '#3f634b');

    // Cascading spillway outfall stream under alternate arches
    if (i % 2 === 1) {
      rectPx(ctx, px + 28, 56, 14, 80, '#5eaec0');
      rectPx(ctx, px + 32, 56, 5, 80, '#a6e7f0');
      rectPx(ctx, px + 22, 124, 26, 12, '#d4f6fa');
    }
  }

  // Overhead weathered copper pressure mains & brass pressure gauges
  rectPx(ctx, 0, 50, W, 5, '#8c6a3c');
  rectPx(ctx, 0, 51, W, 2, '#ba9154');
  rectPx(ctx, 0, 61, W, 4, '#526b68');
  rectPx(ctx, 0, 62, W, 1, '#7ea39c');
  for (let gx = 35; gx < W; gx += 70) {
    rectPx(ctx, gx - 3, 47, 6, 20, '#574636');
    rectPx(ctx, gx - 2, 48, 4, 4, '#e6c670');
  }

  return makeTex(canvas, 1);
}

/** Layer 3: 320x216 vertical 3-frame ping-pong UV atlas (320x72/frame) with swaying vines & water glints. */
function buildNearRimAtlas(): THREE.CanvasTexture {
  const W = 320;
  const frameH = 72;
  const frames = 3;
  const { canvas, ctx } = makeCanvas(W, frameH * frames);
  ctx.clearRect(0, 0, W, frameH * frames);

  const vineAnchors = [12, 34, 62, 92, 122, 148, 178, 206, 236, 266, 294, 310];

  for (let f = 0; f < frames; f++) {
    const oy = f * frameH;
    // Upper red-brick cornice rim
    rectPx(ctx, 0, oy, W, 8, '#663a31');
    rectPx(ctx, 0, oy + 8, W, 4, '#8a5245');
    for (let x = 0; x < W; x += 16) {
      rectPx(ctx, x, oy + 10, 8, 2, '#4f2c25');
    }

    // Hanging moss vines swaying gently across 3 ping-pong frames
    const shift = f === 0 ? 0 : f === 1 ? 1 : -1;
    vineAnchors.forEach((vx, idx) => {
      const len = 14 + ((idx * 7) % 20);
      for (let y = 0; y < len; y++) {
        const sway = y > 6 ? shift : 0;
        const col = y % 3 === 0 ? '#5e9052' : '#40693a';
        rectPx(ctx, vx + sway, oy + 11 + y, 3, 2, col);
        if (y === len - 1 && (idx + f) % 3 === 0) {
          rectPx(ctx, vx + sway + 1, oy + 13 + y, 2, 2, '#c2f5fc');
        }
      }
    });

    // Shimmering skylight droplets & reflected water glints
    for (let d = 0; d < 8; d++) {
      const dx = 20 + d * 38;
      const dy = oy + 16 + ((f * 15 + d * 11) % 42);
      rectPx(ctx, dx, dy, 1, 3, '#cef6fc');
      if ((d + f) % 2 === 0) {
        rectPx(ctx, dx + 14, oy + 62 + ((d + f) % 6), 4, 1, '#9de8f2');
      }
    }
  }

  const tex = makeTex(canvas, 1);
  tex.repeat.set(1, 1 / frames);
  tex.offset.set(0, 2 / frames);
  return tex;
}

export function createDungeonBackdrop(): DungeonBackdropHandle {
  const group = new THREE.Group();
  group.name = 'dungeon-backdrop';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const farTex = buildFarVaultLayer();
  const midTex = buildMidArcadeLayer();
  const nearTex = buildNearRimAtlas();
  textures.push(farTex, midTex, nearTex);

  const farGeo = new THREE.PlaneGeometry(114, 22.5);
  const midGeo = new THREE.PlaneGeometry(92, 17.8);
  const nearGeo = new THREE.PlaneGeometry(74, 10.4);
  geometries.push(farGeo, midGeo, nearGeo);

  const farMat = makeMat(farTex, false);
  const midMat = makeMat(midTex, true);
  const nearMat = makeMat(nearTex, true);
  materials.push(farMat, midMat, nearMat);

  const farMesh = new THREE.Mesh(farGeo, farMat);
  farMesh.position.set(0, 6.8, -28.5);
  farMesh.renderOrder = -30;
  farMesh.castShadow = false;
  farMesh.receiveShadow = false;

  const midMesh = new THREE.Mesh(midGeo, midMat);
  midMesh.position.set(0, 5.0, -22.5);
  midMesh.renderOrder = -20;
  midMesh.castShadow = false;
  midMesh.receiveShadow = false;

  const nearMesh = new THREE.Mesh(nearGeo, nearMat);
  nearMesh.position.set(0, 5.6, -17.3);
  nearMesh.renderOrder = -10;
  nearMesh.castShadow = false;
  nearMesh.receiveShadow = false;

  group.add(farMesh, midMesh, nearMesh);

  const frameSeq = [0, 1, 2, 1] as const;
  let seqAccum = 0;

  return {
    group,
    update(_elapsed, camera, dt = 0.016) {
      seqAccum += Math.min(Math.max(dt, 0), 0.05);
      const seqIdx = Math.floor(seqAccum / 0.52) % frameSeq.length;
      const frame = frameSeq[seqIdx];
      nearTex.offset.y = (2 - frame) / 3;

      if (camera) {
        const cx = THREE.MathUtils.clamp(camera.position.x, -21, 21);
        farMesh.position.x = cx * 0.24;
        midMesh.position.x = cx * 0.14;
        nearMesh.position.x = cx * 0.05;
      }
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      group.clear();
    },
  };
}
