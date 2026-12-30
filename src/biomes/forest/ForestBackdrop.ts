import * as THREE from 'three';

export const FOREST_SKY_TOP_HEX = '#76c2ea';

export interface ForestBackdropHandle {
  group: THREE.Group;
  update: (
    elapsed: number,
    camera?: THREE.Camera,
    windStrength?: number,
    dt?: number,
  ) => void;
  setWeatherTint: (tintHex: string) => void;
  dispose: () => void;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
    throw new Error('Failed to obtain 2D canvas context for forest backdrop generation.');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  wrapW = 0,
): void {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const dx = wrapW > 0 ? ((ix % wrapW) + wrapW) % wrapW : ix;
  if (dx < 0 || dx >= ctx.canvas.width || iy < 0 || iy >= ctx.canvas.height) return;
  ctx.fillStyle = color;
  ctx.fillRect(dx, iy, 1, 1);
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

function makeBackdropTexture(canvas: HTMLCanvasElement, repeatX: number): THREE.CanvasTexture {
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

function makeBackdropMaterial(
  map: THREE.CanvasTexture,
  transparent: boolean,
): THREE.MeshBasicMaterial {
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

/** Layer 1a: 5-band sunlit afternoon sky with 1px checkerboard dithering (320x128). */
function buildSkyBandsTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);
  const bands: Array<{ start: number; color: string }> = [
    { start: 0, color: FOREST_SKY_TOP_HEX },
    { start: 46, color: '#92d2f0' },
    { start: 58, color: '#b4e3f2' },
    { start: 70, color: '#d7f0eb' },
    { start: 82, color: '#eef0d6' },
  ];

  for (let i = 0; i < bands.length; i++) {
    const y0 = bands[i].start;
    const y1 = i + 1 < bands.length ? bands[i + 1].start : H;
    rectPx(ctx, 0, y0, W, y1 - y0, bands[i].color);
  }
  for (let i = 1; i < bands.length; i++) {
    const b = bands[i].start;
    const prevCol = bands[i - 1].color;
    const nextCol = bands[i].color;
    for (let x = 0; x < W; x++) {
      if ((x + b - 2) % 4 === 0) px(ctx, x, b - 2, nextCol);
      if ((x + b - 1) % 2 === 0) px(ctx, x, b - 1, nextCol);
      if ((x + b) % 2 === 1) px(ctx, x, b, prevCol);
      if ((x + b + 1) % 4 === 0) px(ctx, x, b + 1, prevCol);
    }
  }
  return makeBackdropTexture(canvas, 3);
}

function drawPixelCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  lobes: Array<{ dx: number; dy: number; rx: number; ry: number }>,
  wrapW: number,
): void {
  const mask = new Set<string>();
  let minY = baseY;
  for (const lobe of lobes) {
    const lx = cx + lobe.dx;
    const ly = baseY + lobe.dy;
    const x0 = Math.floor(lx - lobe.rx);
    const x1 = Math.ceil(lx + lobe.rx);
    const y0 = Math.floor(ly - lobe.ry);
    const y1 = Math.min(baseY, Math.ceil(ly + lobe.ry));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x - lx) / lobe.rx;
        const ny = (y - ly) / lobe.ry;
        if (nx * nx + ny * ny <= 1.0) {
          mask.add(`${x},${y}`);
          if (y < minY) minY = y;
        }
      }
    }
  }
  for (const key of mask) {
    const [sx, sy] = key.split(',').map(Number);
    const distFromBase = baseY - sy;
    let col = '#f1f8fc';
    if (distFromBase <= 1) col = '#9fc2db';
    else if (distFromBase === 2) col = (sx + sy) % 2 === 0 ? '#9fc2db' : '#b9d6e8';
    else if (distFromBase === 3) col = (sx + sy) % 2 === 0 ? '#b9d6e8' : '#f1f8fc';
    else if (sy <= minY + 2) col = '#fffef6';
    px(ctx, sx, sy, col, wrapW);
  }
}

/** Layer 1b: Drifting sunlit cumulus clouds (320x128, seamless wrapping X). */
function buildCloudsTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);
  drawPixelCloud(
    ctx,
    56,
    68,
    [
      { dx: -14, dy: -2, rx: 10, ry: 6 },
      { dx: -2, dy: -7, rx: 12, ry: 9 },
      { dx: 12, dy: -4, rx: 10, ry: 7 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    182,
    64,
    [
      { dx: -18, dy: -1, rx: 9, ry: 6 },
      { dx: -5, dy: -7, rx: 13, ry: 10 },
      { dx: 9, dy: -9, rx: 13, ry: 10 },
      { dx: 22, dy: -3, rx: 9, ry: 6 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    292,
    72,
    [
      { dx: -15, dy: -1, rx: 9, ry: 5 },
      { dx: -3, dy: -6, rx: 11, ry: 8 },
      { dx: 10, dy: -3, rx: 9, ry: 6 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    120,
    38,
    [
      { dx: -12, dy: -1, rx: 8, ry: 5 },
      { dx: 0, dy: -5, rx: 10, ry: 7 },
      { dx: 11, dy: -2, rx: 8, ry: 5 },
    ],
    W,
  );
  return makeBackdropTexture(canvas, 3);
}

/** Layer 2: Distant sunlit pine hills & faint far-west windmill silhouette (480x96). */
function buildWoodlandHillsTexture(): THREE.CanvasTexture {
  const W = 480;
  const H = 96;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(170210);

  // Far hazy blue-green mountain ridge
  for (let x = 0; x < W; x++) {
    const ridgeY = Math.round(39 + Math.sin(x * 0.022) * 7 + Math.sin(x * 0.055 + 1.2) * 3);
    for (let y = ridgeY; y < H; y++) {
      px(ctx, x, y, y < ridgeY + 2 ? '#98c2c7' : '#7ba6ad');
    }
  }

  // Mid pine hillside
  for (let x = 0; x < W; x++) {
    const midY = Math.round(52 + Math.sin(x * 0.03 + 0.7) * 6 + Math.cos(x * 0.07) * 2.5);
    for (let y = midY; y < H; y++) {
      px(ctx, x, y, y < midY + 2 ? '#6fa166' : y < midY + 12 ? '#508253' : '#3d6945');
    }
    // Conifer spires along silhouette
    if (x % 6 === 0 && rand() > 0.25) {
      const th = 5 + Math.floor(rand() * 5);
      for (let h = 0; h < th; h++) {
        const hw = Math.floor((th - h) * 0.35);
        for (let dx = -hw; dx <= hw; dx++) {
          px(ctx, x + dx, midY - h, h === th - 1 ? '#7fb26c' : dx < 0 ? '#5c9159' : '#3c6844');
        }
      }
    }
  }

  // Tiny distant windmill silhouette on the far western horizon linking back to Windmill Meadow
  const wmX = 92;
  const wmBase = 53;
  rectPx(ctx, wmX - 2, wmBase - 11, 5, 11, '#c9bda4');
  rectPx(ctx, wmX + 1, wmBase - 11, 2, 11, '#a6987e');
  rectPx(ctx, wmX - 3, wmBase - 13, 7, 2, '#9e6248');
  rectPx(ctx, wmX - 1, wmBase - 15, 3, 2, '#b87658');
  // Faint diagonal sails
  for (let i = -6; i <= 6; i++) {
    px(ctx, wmX + i, wmBase - 10 + i, '#d9d0ba');
    px(ctx, wmX + i, wmBase - 10 - i, '#d9d0ba');
  }

  // Nearer soft sunlit meadow-woodland skirt
  for (let x = 0; x < W; x++) {
    const nearY = Math.round(67 + Math.sin(x * 0.042 + 2.1) * 4);
    for (let y = nearY; y < H; y++) {
      px(ctx, x, y, y < nearY + 2 ? '#83b55c' : y < nearY + 10 ? '#5b8f47' : '#3e6839');
    }
  }

  return makeBackdropTexture(canvas, 1);
}

/** Layer 3: 320x216 vertical 3-frame canopy & fern border atlas with subtle wind sway. */
function buildForestEdgeAtlas(): THREE.CanvasTexture {
  const W = 320;
  const H = 72;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(170299);

  const groundRow = new Array<number>(W);
  for (let x = 0; x < W; x++) {
    // Slightly higher canopy on the northeast sluice terrace edge (right side)
    const terraceRise = x > 180 ? -5 : 0;
    groundRow[x] = Math.round(60 + terraceRise + Math.sin(x * 0.07) * 2);
  }

  // Dense background trunks
  for (let x = 8; x < W - 6; x += 17 + Math.floor(rand() * 8)) {
    const gy = groundRow[x];
    const tw = 3 + (rand() > 0.5 ? 1 : 0);
    const th = 22 + Math.floor(rand() * 14);
    rectPx(ctx, x - 1, gy - th, tw, th + 12, '#4d3321');
    rectPx(ctx, x - 1, gy - th, 1, th + 12, '#6b4931');
  }

  // Multi-lobe pixel foliage canopies (lush sunlit top-left, cool pine shadow bottom-right)
  const drawCanopy = (cx: number, cy: number, rx: number, ry: number) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      if (y < 2 || y >= H) continue;
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (x < 0 || x >= W) continue;
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny > 1.0 + (rand() - 0.5) * 0.16) continue;
        let col = '#4f8543';
        if (ny < -0.3 && nx < 0.25) col = '#9fd069';
        else if (ny < 0.0 && nx < 0.45) col = '#79b256';
        else if (ny > 0.4 || nx > 0.55) col = '#2d5734';
        else if (ny > 0.15) col = '#3c6d3c';
        px(ctx, x, y, col);
      }
    }
  };

  for (let x = 6; x < W - 2; x += 14 + Math.floor(rand() * 6)) {
    const gy = groundRow[x];
    const cy = gy - 22 - Math.floor(rand() * 14);
    drawCanopy(x, cy, 12 + rand() * 5, 11 + rand() * 4);
  }

  // Low sunlit ferns & wildflowers along bottom edge sealing seams
  const flowers = ['#fff4ba', '#dceeff', '#ffdce4'];
  for (let x = 0; x < W; x++) {
    const gy = groundRow[x];
    for (let y = gy; y < H; y++) {
      const r = rand();
      px(ctx, x, y, y <= gy + 1 ? (r > 0.4 ? '#79b256' : '#9fd069') : r > 0.5 ? '#3c6d3c' : '#2d5734');
    }
    if (x % 9 === 3 && rand() > 0.32) {
      px(ctx, x, gy - 1, flowers[Math.floor(rand() * flowers.length)]);
    }
  }

  // Bake 3-frame vertical atlas (320x216) shifting foliage edge pixels slightly along -X
  const FOLIAGE_RGB: ReadonlyArray<readonly [number, number, number]> = [
    [0x9f, 0xd0, 0x69],
    [0x79, 0xb2, 0x56],
    [0x4f, 0x85, 0x43],
    [0x3c, 0x6d, 0x3c],
    [0x2d, 0x57, 0x34],
  ];
  const isFoliage = (r: number, g: number, b: number, a: number): boolean => {
    if (a < 200) return false;
    for (const [fr, fg, fb] of FOLIAGE_RGB) {
      if (Math.abs(r - fr) <= 2 && Math.abs(g - fg) <= 2 && Math.abs(b - fb) <= 2) return true;
    }
    return false;
  };

  const baseData = ctx.getImageData(0, 0, W, H).data;
  const { canvas: atlas, ctx: atlasCtx } = makeCanvas(W, H * 3);
  atlasCtx.drawImage(canvas, 0, 0);
  atlasCtx.drawImage(canvas, 0, H);
  atlasCtx.drawImage(canvas, 0, H * 2);

  const bakeFrame = (frameIdx: 1 | 2) => {
    const oy = frameIdx * H;
    const frameImg = atlasCtx.getImageData(0, oy, W, H);
    const dst = frameImg.data;
    const readIdx = (x: number, y: number) =>
      (y * W + Math.max(0, Math.min(W - 1, x))) * 4;

    for (let x = 0; x < W; x++) {
      const gy = groundRow[x];
      for (let y = 4; y < gy; y++) {
        const idx = readIdx(x, y);
        const r = baseData[idx];
        const g = baseData[idx + 1];
        const b = baseData[idx + 2];
        const a = baseData[idx + 3];
        if (!isFoliage(r, g, b, a)) continue;

        const leftIdx = readIdx(x - 1, y);
        const topIdx = readIdx(x, Math.max(0, y - 1));
        const rightIdx = readIdx(x + 1, y);
        const onOuter =
          (x > 0 && baseData[leftIdx + 3] < 128) || (y > 0 && baseData[topIdx + 3] < 128);
        const onRightEdge = x < W - 1 && baseData[rightIdx + 3] < 128;
        const bucket = (Math.floor(x / 6) + Math.floor(y / 5) * 3) % 3;

        if (onOuter && ((frameIdx === 1 && bucket !== 0) || (frameIdx === 2 && bucket !== 2))) {
          const shift = frameIdx === 2 && x % 8 === 0 ? 2 : 1;
          if (x - shift >= 0) {
            const targetIdx = readIdx(x - shift, y);
            if (baseData[targetIdx + 3] < 128) {
              dst[targetIdx] = Math.min(255, r + 12);
              dst[targetIdx + 1] = Math.min(255, g + 14);
              dst[targetIdx + 2] = Math.min(255, b + 8);
              dst[targetIdx + 3] = 255;
            }
          }
        } else if (
          onRightEdge &&
          ((frameIdx === 1 && bucket === 1) || (frameIdx === 2 && bucket === 0))
        ) {
          dst[idx + 3] = 0;
        }

        const isBright =
          (Math.abs(r - 0x9f) <= 2 && Math.abs(g - 0xd0) <= 2) ||
          (Math.abs(r - 0x79) <= 2 && Math.abs(g - 0xb2) <= 2);
        if (isBright && (x * 5 + y * 3 + frameIdx * 7) % 11 === 0) {
          if (r > 0x8b) {
            dst[idx] = 0x79;
            dst[idx + 1] = 0xb2;
            dst[idx + 2] = 0x56;
          } else {
            dst[idx] = 0x9f;
            dst[idx + 1] = 0xd0;
            dst[idx + 2] = 0x69;
          }
        }
      }
    }
    atlasCtx.putImageData(frameImg, 0, oy);
  };

  bakeFrame(1);
  bakeFrame(2);

  const tex = makeBackdropTexture(atlas, 1);
  tex.repeat.set(1, 1 / 3);
  tex.offset.set(0, 2 / 3);
  return tex;
}

export function createForestBackdrop(): ForestBackdropHandle {
  const group = new THREE.Group();
  group.name = 'ForestPixelBackdrop';

  const skyGroup = new THREE.Group();
  skyGroup.position.set(0, 0.75, -20.5);
  skyGroup.rotation.x = -0.18;

  const skyGeo = new THREE.PlaneGeometry(114.0, 14.4);
  const skyTex = buildSkyBandsTexture();
  const skyMat = makeBackdropMaterial(skyTex, false);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -30;
  skyMesh.castShadow = false;
  skyMesh.receiveShadow = false;

  const cloudTex = buildCloudsTexture();
  const cloudMat = makeBackdropMaterial(cloudTex, true);
  const cloudMesh = new THREE.Mesh(skyGeo, cloudMat);
  cloudMesh.position.z = 0.18;
  cloudMesh.renderOrder = -29;
  cloudMesh.castShadow = false;
  cloudMesh.receiveShadow = false;
  skyGroup.add(skyMesh, cloudMesh);
  group.add(skyGroup);

  const hillGeo = new THREE.PlaneGeometry(62.0, 11.2);
  const hillTex = buildWoodlandHillsTexture();
  const hillMat = makeBackdropMaterial(hillTex, true);
  const hillMesh = new THREE.Mesh(hillGeo, hillMat);
  hillMesh.position.set(0, 1.15, -14.2);
  hillMesh.rotation.x = -0.14;
  hillMesh.renderOrder = -20;
  hillMesh.castShadow = false;
  hillMesh.receiveShadow = false;
  group.add(hillMesh);

  const treeGeo = new THREE.PlaneGeometry(50.0, 7.6);
  const treeTex = buildForestEdgeAtlas();
  const treeMat = makeBackdropMaterial(treeTex, true);
  const treeMesh = new THREE.Mesh(treeGeo, treeMat);
  treeMesh.position.set(0, 1.85, -9.25);
  treeMesh.renderOrder = -10;
  treeMesh.castShadow = false;
  treeMesh.receiveShadow = false;
  group.add(treeMesh);

  const frameOffsetsY = [2 / 3, 1 / 3, 0, 1 / 3] as const;
  let frameTimer = 0;
  let frameStep = 0;
  let cloudOffset = 0;

  return {
    group,
    update(_elapsed: number, camera?: THREE.Camera, windStrength = 1.0, dt = 0.016) {
      const wind = Math.max(0.5, windStrength);
      const stepDt = Math.min(Math.max(dt, 0), 0.05);
      const camX = camera ? THREE.MathUtils.clamp(camera.position.x, -12, 12) : 0;
      skyGroup.position.x = camX * 0.8;
      hillMesh.position.x = camX * 0.62;

      cloudOffset = (cloudOffset + stepDt * 0.0026 * wind) % 1;
      cloudTex.offset.x = cloudOffset;

      const frameInterval = THREE.MathUtils.clamp(0.38 - (wind - 1.0) * 0.213, 0.2, 0.4);
      frameTimer += stepDt;
      if (frameTimer >= frameInterval) {
        frameTimer -= frameInterval;
        frameStep = (frameStep + 1) % frameOffsetsY.length;
        treeTex.offset.y = frameOffsetsY[frameStep];
      }
    },
    setWeatherTint(tintHex: string) {
      skyMat.color.set(tintHex);
      cloudMat.color.set(tintHex);
      hillMat.color.set(tintHex);
      treeMat.color.set(tintHex);
    },
    dispose() {
      skyGeo.dispose();
      hillGeo.dispose();
      treeGeo.dispose();
      skyMat.dispose();
      cloudMat.dispose();
      hillMat.dispose();
      treeMat.dispose();
      skyTex.dispose();
      cloudTex.dispose();
      hillTex.dispose();
      treeTex.dispose();
    },
  };
}
