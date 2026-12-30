import * as THREE from 'three';

export const DUNGEON_BG_TOP_HEX = '#56758c';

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

/** Layer 1: Bright skylight-lit slate vault bands + distant brick arch silhouettes (320x128). */
function buildFarVaultLayer(): THREE.CanvasTexture {
  const W = 320;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);

  const bands: Array<[number, string]> = [
    [0, '#56758c'],
    [28, '#6588a1'],
    [54, '#79a0b8'],
    [78, '#95b9c9'],
    [102, '#b0cfd6'],
  ];
  for (let i = 0; i < bands.length; i++) {
    const y0 = bands[i][0];
    const y1 = i + 1 < bands.length ? bands[i + 1][0] : H;
    rectPx(ctx, 0, y0, W, y1 - y0, bands[i][1]);
  }
  // 1px checkerboard dithering across horizon bands
  for (let i = 1; i < bands.length; i++) {
    const y = bands[i][0];
    for (let x = 0; x < W; x++) {
      if ((x + y) % 2 === 0) rectPx(ctx, x, y - 1, 1, 1, bands[i][1]);
      if ((x + y) % 2 === 1) rectPx(ctx, x, y, 1, 1, bands[i - 1][1]);
    }
  }

  // Soft sunlit skylight shaft rectangles descending into far vault
  for (const sx of [56, 152, 248]) {
    rectPx(ctx, sx, 0, 22, 92, '#c8e4ea');
    rectPx(ctx, sx + 4, 0, 14, 108, '#daf0f2');
  }

  // Distant stone vaulted silhouettes
  for (let i = 0; i < 5; i++) {
    const ax = i * 64;
    rectPx(ctx, ax, 48, 12, 80, '#495a69');
    rectPx(ctx, ax + 52, 48, 12, 80, '#495a69');
    rectPx(ctx, ax, 36, 64, 14, '#495a69');
    rectPx(ctx, ax + 12, 50, 40, 8, '#4f6272');
  }
  return makeTex(canvas, 1);
}

/** Layer 2: Mid-ground red-brick arches, copper pressure pipes & waterfall mist (320x128). */
function buildMidArcadeLayer(): THREE.CanvasTexture {
  const W = 320;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);

  // Repeating mid-ground red-brick piers & arch spandrels
  for (let i = 0; i < 4; i++) {
    const px = i * 80;
    rectPx(ctx, px, 22, 16, 106, '#7a4a3f');
    rectPx(ctx, px + 2, 24, 4, 104, '#945b4c');
    rectPx(ctx, px + 64, 22, 16, 106, '#7a4a3f');
    rectPx(ctx, px, 14, 80, 14, '#6e4238');
    rectPx(ctx, px + 16, 28, 48, 6, '#5c362e');

    // Arched stepped pixel spandrel
    rectPx(ctx, px + 16, 34, 8, 6, '#6e4238');
    rectPx(ctx, px + 56, 34, 8, 6, '#6e4238');
    rectPx(ctx, px + 16, 40, 4, 6, '#6e4238');
    rectPx(ctx, px + 60, 40, 4, 6, '#6e4238');

    // Distant spillway stream under alternate arches
    if (i % 2 === 1) {
      rectPx(ctx, px + 34, 58, 12, 70, '#72b8c9');
      rectPx(ctx, px + 37, 58, 4, 70, '#a6e4ee');
      rectPx(ctx, px + 28, 118, 24, 10, '#c8f0f4');
    }
  }

  // Horizontal weathered copper pipes & brass brackets
  rectPx(ctx, 0, 52, W, 5, '#8c6b3d');
  rectPx(ctx, 0, 53, W, 2, '#b89052');
  rectPx(ctx, 0, 62, W, 4, '#5a6e6a');
  rectPx(ctx, 0, 63, W, 1, '#7ea098');
  for (let gx = 40; gx < W; gx += 80) {
    rectPx(ctx, gx - 3, 49, 6, 19, '#5e4d3a');
    rectPx(ctx, gx - 2, 50, 4, 4, '#e0c06c');
  }

  return makeTex(canvas, 1);
}

/** Layer 3: 3-frame vertical 320x216 ping-pong UV atlas (320x72/frame) with hanging moss & skylight droplets. */
function buildNearRimAtlas(): THREE.CanvasTexture {
  const W = 320;
  const frameH = 72;
  const frames = 3;
  const { canvas, ctx } = makeCanvas(W, frameH * frames);
  ctx.clearRect(0, 0, W, frameH * frames);

  const vineAnchors = [14, 38, 72, 108, 134, 176, 206, 248, 282, 304];

  for (let f = 0; f < frames; f++) {
    const oy = f * frameH;
    // Upper red-brick cornice rim
    rectPx(ctx, 0, oy, W, 8, '#693c33');
    rectPx(ctx, 0, oy + 8, W, 4, '#8a5346');
    for (let x = 0; x < W; x += 16) {
      rectPx(ctx, x, oy + 10, 8, 2, '#532f28');
    }

    // Hanging moss vines swaying gently across 3 frames
    const shift = f === 0 ? 0 : f === 1 ? 1 : -1;
    vineAnchors.forEach((vx, idx) => {
      const len = 14 + ((idx * 7) % 18);
      for (let y = 0; y < len; y++) {
        const sway = y > 6 ? shift : 0;
        const col = y % 3 === 0 ? '#5c8c50' : '#436b3c';
        rectPx(ctx, vx + sway, oy + 11 + y, 3, 2, col);
        if (y === len - 1 && (idx + f) % 3 === 0) {
          // Tiny sunlit water droplet glint at vine tip
          rectPx(ctx, vx + sway + 1, oy + 13 + y, 2, 2, '#b8f2fa');
        }
      }
    });

    // Descending skylight droplets
    for (let d = 0; d < 6; d++) {
      const dx = 28 + d * 48;
      const dy = oy + 18 + ((f * 14 + d * 9) % 36);
      rectPx(ctx, dx, dy, 1, 3, '#c8f2fa');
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

  const farGeo = new THREE.PlaneGeometry(54, 19);
  const midGeo = new THREE.PlaneGeometry(46, 15.5);
  const nearGeo = new THREE.PlaneGeometry(36, 9.2);
  geometries.push(farGeo, midGeo, nearGeo);

  const farMat = makeMat(farTex, false);
  const midMat = makeMat(midTex, true);
  const nearMat = makeMat(nearTex, true);
  materials.push(farMat, midMat, nearMat);

  const farMesh = new THREE.Mesh(farGeo, farMat);
  farMesh.position.set(0, 6.2, -18.5);
  farMesh.renderOrder = -30;
  farMesh.userData.noCastShadow = true;

  const midMesh = new THREE.Mesh(midGeo, midMat);
  midMesh.position.set(0, 4.4, -14.2);
  midMesh.renderOrder = -20;
  midMesh.userData.noCastShadow = true;

  const nearMesh = new THREE.Mesh(nearGeo, nearMat);
  nearMesh.position.set(0, 5.2, -10.4);
  nearMesh.renderOrder = -10;
  nearMesh.userData.noCastShadow = true;

  group.add(farMesh, midMesh, nearMesh);

  // Ping-pong 3-frame sequence: 0 -> 1 -> 2 -> 1
  const frameSeq = [0, 1, 2, 1];
  let seqAccum = 0;

  return {
    group,
    update(_elapsed, camera, dt = 0.016) {
      seqAccum += Math.min(Math.max(dt, 0), 0.05);
      const seqIdx = Math.floor(seqAccum / 0.55) % frameSeq.length;
      const frame = frameSeq[seqIdx];
      // Top frame is V = 2/3, bottom frame is V = 0
      nearTex.offset.y = (2 - frame) / 3;

      if (camera) {
        const cx = camera.position.x;
        farMesh.position.x = cx * 0.14;
        midMesh.position.x = cx * 0.08;
        nearMesh.position.x = cx * 0.03;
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
