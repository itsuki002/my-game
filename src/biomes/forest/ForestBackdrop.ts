import * as THREE from 'three';

export const FOREST_SKY_TOP_HEX = '#5ea6cc';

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

/**
 * Layer 1a: Deep woodland sky light rifts & misty jade distant mountains (360x136, pure pixel dithering).
 */
function buildSkyAndMistyMountainsTexture(): THREE.CanvasTexture {
  const W = 360;
  const H = 136;
  const { canvas, ctx } = makeCanvas(W, H);
  const bands: Array<{ start: number; color: string }> = [
    { start: 0, color: FOREST_SKY_TOP_HEX },
    { start: 28, color: '#78bddb' },
    { start: 46, color: '#9ed2dc' },
    { start: 64, color: '#c4e3d8' },
    { start: 80, color: '#dcecd6' },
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

  // Skylight rifts filtering down through high valley haze
  for (const riftX of [58, 164, 278]) {
    for (let dy = 18; dy < 76; dy++) {
      const cx = riftX + Math.floor((dy - 18) * 0.24);
      for (let dx = -5; dx <= 5; dx++) {
        if ((cx + dx + dy) % 3 === 0) {
          px(ctx, cx + dx, dy, dy < 48 ? '#d5f2f0' : '#eef8dc', W);
        }
      }
    }
  }

  // Far misty emerald-slate mountain ranges veiled in woodland valley mist
  for (let x = 0; x < W; x++) {
    const theta = (x / W) * Math.PI * 2;
    const farPeak = Math.round(68 + Math.sin(theta * 2) * 8 + Math.cos(theta * 5 + 0.8) * 4);
    for (let y = farPeak; y < H; y++) {
      const depth = y - farPeak;
      let col = '#7ba8a4';
      if (depth < 2) col = '#9ec6bf';
      else if (depth > 14 && depth < 21 && (x + y) % 2 === 0) col = '#b8dad0'; // valley mist belt
      else if (depth >= 21) col = '#648f8c';
      px(ctx, x, y, col, W);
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
    let col = '#ecf6f9';
    if (distFromBase <= 1) col = '#92b9ce';
    else if (distFromBase === 2) col = (sx + sy) % 2 === 0 ? '#92b9ce' : '#b2d2e0';
    else if (distFromBase === 3) col = (sx + sy) % 2 === 0 ? '#b2d2e0' : '#ecf6f9';
    else if (sy <= minY + 2) col = '#fffef4';
    px(ctx, sx, sy, col, wrapW);
  }
}

/** Layer 1b: Drifting sunlit clouds & misty canopy wisps (360x136, seamless wrapping X). */
function buildCloudsTexture(): THREE.CanvasTexture {
  const W = 360;
  const H = 136;
  const { canvas, ctx } = makeCanvas(W, H);
  drawPixelCloud(
    ctx,
    58,
    58,
    [
      { dx: -15, dy: -2, rx: 11, ry: 6 },
      { dx: -2, dy: -7, rx: 13, ry: 9 },
      { dx: 13, dy: -4, rx: 10, ry: 7 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    196,
    52,
    [
      { dx: -18, dy: -1, rx: 9, ry: 6 },
      { dx: -5, dy: -8, rx: 14, ry: 10 },
      { dx: 10, dy: -9, rx: 13, ry: 10 },
      { dx: 23, dy: -3, rx: 9, ry: 6 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    316,
    62,
    [
      { dx: -14, dy: -1, rx: 9, ry: 5 },
      { dx: -2, dy: -6, rx: 12, ry: 8 },
      { dx: 11, dy: -3, rx: 9, ry: 6 },
    ],
    W,
  );
  return makeBackdropTexture(canvas, 3);
}

/**
 * Layer 2: Multi-tiered deep conifer & broadleaf forest-sea silhouettes with valley mist pockets (560x112).
 */
function buildDeepForestSeaTexture(): THREE.CanvasTexture {
  const W = 560;
  const H = 112;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(182010);

  // Tier A: Distant blue-pine mountain ridge
  for (let x = 0; x < W; x++) {
    const ridgeY = Math.round(36 + Math.sin(x * 0.018) * 7 + Math.sin(x * 0.047 + 1.1) * 3.5);
    for (let y = ridgeY; y < H; y++) {
      px(ctx, x, y, y < ridgeY + 2 ? '#7ea9a1' : y < ridgeY + 12 ? '#58827b' : '#456b66');
    }
    if (x % 5 === 0 && rand() > 0.3) {
      const spireH = 4 + Math.floor(rand() * 4);
      for (let s = 0; s < spireH; s++) {
        const hw = Math.floor((spireH - s) * 0.32);
        for (let dx = -hw; dx <= hw; dx++) {
          px(ctx, x + dx, ridgeY - s, s === spireH - 1 ? '#8cb6ab' : '#58827b');
        }
      }
    }
  }

  // Tiny distant windmill silhouette on the far-west horizon gap linking back to Windmill Meadow
  const wmX = 86;
  const wmBase = 44;
  rectPx(ctx, wmX - 2, wmBase - 10, 5, 10, '#c2bca8');
  rectPx(ctx, wmX + 1, wmBase - 10, 2, 10, '#9ba096');
  rectPx(ctx, wmX - 3, wmBase - 12, 7, 2, '#8f5d49');
  for (let i = -5; i <= 5; i++) {
    px(ctx, wmX + i, wmBase - 9 + i, '#d7d3be');
    px(ctx, wmX + i, wmBase - 9 - i, '#d7d3be');
  }

  // Soft forest mist pocket floating between distant ridge and mid forest sea
  for (let x = 0; x < W; x++) {
    const mistY = Math.round(52 + Math.sin(x * 0.025 + 0.5) * 3);
    for (let dy = 0; dy < 6; dy++) {
      if ((x + dy) % 2 === 0 || dy >= 2) {
        px(ctx, x, mistY + dy, dy < 2 ? '#b4d6ca' : '#96bfb4');
      }
    }
  }

  // Tier B: Mid towering mixed needle-and-broadleaf woodland sea
  for (let x = 0; x < W; x++) {
    const midY = Math.round(56 + Math.sin(x * 0.026 + 0.9) * 5 + Math.cos(x * 0.068) * 2.5);
    for (let y = midY; y < H; y++) {
      px(ctx, x, y, y < midY + 2 ? '#598956' : y < midY + 14 ? '#386246' : '#284b37');
    }
    // Tall ancient fir spires alternating with broad oak domes
    if (x % 7 === 0) {
      if (rand() > 0.42) {
        const th = 9 + Math.floor(rand() * 8);
        for (let h = 0; h < th; h++) {
          const hw = Math.floor((th - h) * 0.34);
          for (let dx = -hw; dx <= hw; dx++) {
            px(
              ctx,
              x + dx,
              midY - h,
              h >= th - 2 ? '#6fa061' : dx <= 0 ? '#46744e' : '#2b4f3a',
            );
          }
        }
      } else {
        const rx = 6 + Math.floor(rand() * 4);
        const ry = 5 + Math.floor(rand() * 3);
        const cy = midY - 2;
        for (let dy = -ry; dy <= 2; dy++) {
          for (let dx = -rx; dx <= rx; dx++) {
            if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1.0) {
              px(ctx, x + dx, cy + dy, dy < -ry * 0.45 ? '#6ca05d' : '#386246');
            }
          }
        }
      }
    }
  }

  // Tier C: Deep ancient woodland interior wall with silhouetted giant trunks & light slits
  for (let x = 0; x < W; x++) {
    const nearY = Math.round(74 + Math.sin(x * 0.038 + 2.0) * 3.5);
    for (let y = nearY; y < H; y++) {
      px(ctx, x, y, y < nearY + 2 ? '#4d7f46' : y < nearY + 11 ? '#294e36' : '#1b3727');
    }
  }
  for (let x = 14; x < W - 14; x += 18 + Math.floor(rand() * 11)) {
    const tw = 2 + (rand() > 0.55 ? 1 : 0);
    rectPx(ctx, x, 68, tw, H - 68, '#172c21');
    if (rand() > 0.45) {
      // Filtered vertical skylight slit beside trunk
      for (let y = 72; y < 96; y += 2) {
        px(ctx, x + tw + 1, y, '#7eb07a');
      }
    }
  }

  return makeBackdropTexture(canvas, 1);
}

/**
 * Layer 3: 320x216 vertical 3-frame ping-pong ancient canopy, hanging vines & fern border atlas.
 */
function buildForestEdgeAtlas(): THREE.CanvasTexture {
  const W = 320;
  const H = 72;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(182099);

  const groundRow = new Array<number>(W);
  for (let x = 0; x < W; x++) {
    // Rise gently across central-east to seal the y = 1.1 North Sluice High Terrace
    const terraceRise = x > 132 ? -6 : x > 116 ? -Math.round(((x - 116) / 16) * 6) : 0;
    groundRow[x] = Math.round(61 + terraceRise + Math.sin(x * 0.08) * 2);
  }

  // Deep shadowy woodland hollow backing behind trunks so zero bright gaps leak at horizon
  for (let x = 0; x < W; x++) {
    const gy = groundRow[x];
    const backTop = gy - 19 - Math.round(Math.sin(x * 0.11) * 3);
    rectPx(ctx, x, backTop, 1, H - backTop, '#183322');
  }

  // Dense ancient trunks with mossy bark highlights
  for (let x = 5; x < W - 4; x += 11 + Math.floor(rand() * 6)) {
    const gy = groundRow[x];
    const tw = 3 + (rand() > 0.45 ? 1 : 0);
    const th = 26 + Math.floor(rand() * 16);
    rectPx(ctx, x - 1, gy - th, tw, th + 12, '#3a2518');
    rectPx(ctx, x - 1, gy - th, 1, th + 12, '#593c28');
    if (rand() > 0.4) {
      rectPx(ctx, x, gy - Math.floor(th * 0.45), 1, Math.floor(th * 0.45), '#3e6837');
    }
  }

  // Multi-lobe ancient oak crowns & tall cypress spires
  const drawCanopy = (cx: number, cy: number, rx: number, ry: number) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      if (y < 1 || y >= H) continue;
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (x < 0 || x >= W) continue;
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny > 1.0 + (rand() - 0.5) * 0.16) continue;
        let col = '#3c703b';
        if (ny < -0.34 && nx < 0.22) col = '#8ec25e';
        else if (ny < -0.04 && nx < 0.42) col = '#629a4b';
        else if (ny > 0.38 || nx > 0.52) col = '#1b3a24';
        else if (ny > 0.12) col = '#295331';
        px(ctx, x, y, col);
      }
    }
  };

  for (let x = 4; x < W - 2; x += 10 + Math.floor(rand() * 5)) {
    const gy = groundRow[x];
    const cy = gy - 25 - Math.floor(rand() * 15);
    drawCanopy(x, cy, 12 + rand() * 5.5, 11 + rand() * 4.5);
  }

  // Hanging woodland vines dangling under ancient boughs
  for (let x = 10; x < W - 10; x += 13 + Math.floor(rand() * 9)) {
    const gy = groundRow[x];
    const vineTop = gy - 22 - Math.floor(rand() * 8);
    const vineLen = 6 + Math.floor(rand() * 8);
    for (let v = 0; v < vineLen; v++) {
      px(ctx, x, vineTop + v, v % 2 === 0 ? '#629a4b' : '#3c703b');
    }
  }

  // Thick fern & mossy forest floor seal along bottom edge
  const blossoms = ['#eef2a6', '#d6f0eb', '#f5d8de'];
  for (let x = 0; x < W; x++) {
    const gy = groundRow[x];
    for (let y = gy; y < H; y++) {
      const r = rand();
      px(
        ctx,
        x,
        y,
        y <= gy + 1 ? (r > 0.45 ? '#629a4b' : '#8ec25e') : r > 0.5 ? '#295331' : '#1b3a24',
      );
    }
    if (x % 11 === 4 && rand() > 0.36) {
      px(ctx, x, gy - 1, blossoms[Math.floor(rand() * blossoms.length)]);
    }
  }

  // Bake 3-frame vertical ping-pong atlas (320x216) shifting foliage & vines along -X wind
  const FOLIAGE_RGB: ReadonlyArray<readonly [number, number, number]> = [
    [0x8e, 0xc2, 0x5e],
    [0x62, 0x9a, 0x4b],
    [0x3c, 0x70, 0x3b],
    [0x29, 0x53, 0x31],
    [0x1b, 0x3a, 0x24],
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
      for (let y = 2; y < gy; y++) {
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
          const shift = frameIdx === 2 && x % 7 === 0 ? 2 : 1;
          if (x - shift >= 0) {
            const targetIdx = readIdx(x - shift, y);
            if (baseData[targetIdx + 3] < 128) {
              dst[targetIdx] = Math.min(255, r + 10);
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
          (Math.abs(r - 0x8e) <= 2 && Math.abs(g - 0xc2) <= 2) ||
          (Math.abs(r - 0x62) <= 2 && Math.abs(g - 0x9a) <= 2);
        if (isBright && (x * 5 + y * 3 + frameIdx * 7) % 11 === 0) {
          if (r > 0x78) {
            dst[idx] = 0x62;
            dst[idx + 1] = 0x9a;
            dst[idx + 2] = 0x4b;
          } else {
            dst[idx] = 0x8e;
            dst[idx + 1] = 0xc2;
            dst[idx + 2] = 0x5e;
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
  skyGroup.position.set(0, 1.9, -30.5);
  skyGroup.rotation.x = -0.18;

  const skyGeo = new THREE.PlaneGeometry(156.0, 18.6);
  const skyTex = buildSkyAndMistyMountainsTexture();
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

  const hillGeo = new THREE.PlaneGeometry(106.0, 14.2);
  const hillTex = buildDeepForestSeaTexture();
  const hillMat = makeBackdropMaterial(hillTex, true);
  const hillMesh = new THREE.Mesh(hillGeo, hillMat);
  hillMesh.position.set(0, 2.1, -23.5);
  hillMesh.rotation.x = -0.14;
  hillMesh.renderOrder = -20;
  hillMesh.castShadow = false;
  hillMesh.receiveShadow = false;
  group.add(hillMesh);

  const treeGeo = new THREE.PlaneGeometry(82.0, 9.4);
  const treeTex = buildForestEdgeAtlas();
  const treeMat = makeBackdropMaterial(treeTex, true);
  const treeMesh = new THREE.Mesh(treeGeo, treeMat);
  treeMesh.position.set(0, 2.45, -17.35);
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
      const camX = camera ? THREE.MathUtils.clamp(camera.position.x, -22, 22) : 0;
      skyGroup.position.x = camX * 0.8;
      hillMesh.position.x = camX * 0.62;
      treeMesh.position.x = camX * 0.1;

      cloudOffset = (cloudOffset + stepDt * 0.0024 * wind) % 1;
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
