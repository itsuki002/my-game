import * as THREE from 'three';

export const NORTH_CITY_SKY_TOP_HEX = '#74bee9';

export interface NorthCityBackdropHandle {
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
    throw new Error('Failed to obtain 2D canvas context for north city backdrop generation.');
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

/** Layer 1a: 5-band sunny afternoon sky with 1px checkerboard dithering + hazy distant old-city skyline (320x128). */
function buildSkyAndFarSkylineTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(1520101);

  const bands: Array<{ start: number; color: string }> = [
    { start: 0, color: NORTH_CITY_SKY_TOP_HEX },
    { start: 43, color: '#8ed0f2' },
    { start: 55, color: '#aee0f5' },
    { start: 66, color: '#d4eef4' },
    { start: 76, color: '#f4ecd4' },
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
      if ((x + (b - 2)) % 4 === 0) px(ctx, x, b - 2, nextCol);
      if ((x + (b - 1)) % 2 === 0) px(ctx, x, b - 1, nextCol);
      if ((x + b) % 2 === 1) px(ctx, x, b, prevCol);
      if ((x + (b + 1)) % 4 === 0) px(ctx, x, b + 1, prevCol);
    }
  }

  // Far hazy blue-lavender old-city skyline (rows 68..96)
  for (let x = 0; x < W; x += 12) {
    const bw = 9 + Math.floor(rand() * 7);
    const bh = 12 + Math.floor(rand() * 14);
    const topY = 96 - bh;
    const wallCol = rand() < 0.5 ? '#9fb5cc' : '#adc1d4';
    const shadeCol = '#8ca4bd';
    rectPx(ctx, x, topY, bw, bh + 32, wallCol);
    rectPx(ctx, x + bw - 2, topY, 2, bh + 32, shadeCol);
    // Subtle pitched gable cap
    if (rand() < 0.6) {
      rectPx(ctx, x - 1, topY - 1, bw + 2, 1, shadeCol);
      rectPx(ctx, x + 1, topY - 2, Math.max(2, bw - 2), 1, '#b6cadc');
    }
    // Occasional tiny distant smokestack
    if (rand() < 0.34) {
      const sx = x + Math.floor(bw * 0.5);
      rectPx(ctx, sx, topY - 9, 2, 9, '#8399b3');
      px(ctx, sx, topY - 11, '#e8eef2');
      px(ctx, sx - 2, topY - 12, '#eef3f5');
      px(ctx, sx - 4, topY - 13, '#f2f5f7');
    }
  }

  // Iconic distant old elevated water tower silhouette near x=104 & x=242
  for (const wx of [104, 242]) {
    // Stilts
    rectPx(ctx, wx - 4, 72, 1, 24, '#7d93ab');
    rectPx(ctx, wx + 3, 72, 1, 24, '#7d93ab');
    rectPx(ctx, wx - 1, 72, 1, 24, '#8fa6bd');
    rectPx(ctx, wx - 3, 79, 6, 1, '#7d93ab');
    rectPx(ctx, wx - 3, 85, 6, 1, '#7d93ab');
    // Cylindrical tank
    rectPx(ctx, wx - 5, 63, 10, 9, '#97aec4');
    rectPx(ctx, wx - 5, 63, 3, 9, '#b8cce0');
    rectPx(ctx, wx + 3, 63, 2, 9, '#7a90a8');
    // Conical cap
    rectPx(ctx, wx - 6, 62, 12, 1, '#7389a1');
    rectPx(ctx, wx - 4, 61, 8, 1, '#879eb5');
    rectPx(ctx, wx - 2, 60, 4, 1, '#a1b6cc');
  }

  return makeBackdropTexture(canvas, 3);
}

interface CloudLobe {
  dx: number;
  dy: number;
  rx: number;
  ry: number;
}

function drawPixelCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  lobes: CloudLobe[],
  wrapW: number,
): void {
  const mask = new Set<string>();
  let minY = baseY;
  let maxX = -9999;
  let minX = 9999;

  for (const lobe of lobes) {
    const lx = cx + lobe.dx;
    const ly = baseY + lobe.dy;
    const x0 = Math.floor(lx - lobe.rx);
    const x1 = Math.ceil(lx + lobe.rx);
    const y0 = Math.floor(ly - lobe.ry);
    const y1 = Math.min(baseY, Math.ceil(ly + lobe.ry));
    for (let y = y0; y <= y1; y++) {
      if (y < 0 || y >= ctx.canvas.height) continue;
      for (let x = x0; x <= x1; x++) {
        const nx = (x - lx) / lobe.rx;
        const ny = (y - ly) / lobe.ry;
        if (nx * nx + ny * ny <= 1.0) {
          mask.add(`${x},${y}`);
          if (y < minY) minY = y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
  }
  const inMask = (x: number, y: number) => mask.has(`${x},${y}`);

  for (const key of mask) {
    const [sx, sy] = key.split(',').map(Number);
    px(ctx, sx, sy, '#eff7fc', wrapW);
  }
  for (const key of mask) {
    const [sx, sy] = key.split(',').map(Number);
    const distFromBase = baseY - sy;
    const hasLowerEdge = !inMask(sx, sy + 2) || !inMask(sx + 1, sy + 2);
    const hasRightShadow = !inMask(sx + 2, sy) && sy > minY + 3;
    if (distFromBase <= 3 || (distFromBase <= 5 && hasLowerEdge) || hasRightShadow) {
      if (distFromBase <= 1 || (!inMask(sx, sy + 1) && distFromBase <= 2)) {
        px(ctx, sx, sy, '#9cc0db', wrapW);
      } else if (distFromBase === 2) {
        px(ctx, sx, sy, (sx + sy) % 2 === 0 ? '#9cc0db' : '#b5d3e8', wrapW);
      } else if (distFromBase === 3) {
        px(ctx, sx, sy, (sx + sy) % 2 === 0 ? '#b5d3e8' : '#eff7fc', wrapW);
      } else {
        px(ctx, sx, sy, '#b5d3e8', wrapW);
      }
    }
  }
  for (const lobe of lobes) {
    const hx = cx + lobe.dx - 1;
    const hy = baseY + lobe.dy - 2;
    const rxh = Math.max(2, lobe.rx - 2);
    const ryh = Math.max(2, lobe.ry - 2);
    for (let y = Math.floor(hy - ryh); y <= Math.min(baseY - 4, Math.ceil(hy + ryh * 0.45)); y++) {
      for (let x = Math.floor(hx - rxh); x <= Math.ceil(hx + rxh * 0.55); x++) {
        if (!inMask(x, y)) continue;
        const nx = (x - hx) / rxh;
        const ny = (y - hy) / ryh;
        if (nx * nx + ny * ny <= 0.85) {
          if (ny > 0.15) {
            if ((x + y) % 2 === 0) px(ctx, x, y, '#fffef5', wrapW);
          } else {
            px(ctx, x, y, '#fffef5', wrapW);
          }
        }
      }
    }
  }
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= baseY - 4; y++) {
      if (inMask(x, y) && !inMask(x, y - 1) && (!inMask(x - 1, y) || x % 3 !== 0)) {
        px(ctx, x, y, '#fffef5', wrapW);
        break;
      }
    }
  }
}

/** Layer 1b: Drifting sunlit cumulus clouds (320x128, seamless wrapping X). */
function buildCloudsTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);
  drawPixelCloud(
    ctx,
    64,
    66,
    [
      { dx: -16, dy: -2, rx: 10, ry: 7 },
      { dx: -4, dy: -7, rx: 13, ry: 10 },
      { dx: 10, dy: -5, rx: 11, ry: 8 },
      { dx: 22, dy: -1, rx: 8, ry: 5 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    190,
    62,
    [
      { dx: -20, dy: -1, rx: 9, ry: 6 },
      { dx: -8, dy: -6, rx: 12, ry: 9 },
      { dx: 6, dy: -9, rx: 14, ry: 12 },
      { dx: 20, dy: -4, rx: 11, ry: 8 },
      { dx: 31, dy: -1, rx: 7, ry: 5 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    112,
    34,
    [
      { dx: -14, dy: -1, rx: 9, ry: 5 },
      { dx: -2, dy: -5, rx: 11, ry: 8 },
      { dx: 10, dy: -3, rx: 10, ry: 6 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    252,
    30,
    [
      { dx: -13, dy: -1, rx: 8, ry: 5 },
      { dx: -1, dy: -6, rx: 12, ry: 8 },
      { dx: 12, dy: -3, rx: 9, ry: 6 },
    ],
    W,
  );
  return makeBackdropTexture(canvas, 3);
}

/** Layer 2: Mid-ground dense old-town red-brick roofs, grey-blue tiles, utility poles & distant chimney wisps (480x96). */
function buildMidTownscapeTexture(): THREE.CanvasTexture {
  const W = 480;
  const H = 96;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(1520202);

  // Subtle back-row grey-blue tiled rooftops (rows 38..62)
  for (let x = -4; x < W; x += 22) {
    const bw = 18 + Math.floor(rand() * 10);
    const roofY = 39 + Math.floor(rand() * 9);
    rectPx(ctx, x, roofY + 5, bw, H - (roofY + 5), '#9e6252');
    rectPx(ctx, x + bw - 3, roofY + 5, 3, H - (roofY + 5), '#7a483c');
    // Pitched grey-blue roof
    for (let h = 0; h < 6; h++) {
      const rx = x - 2 + Math.floor(h * 0.7);
      const rw = Math.max(4, bw + 4 - Math.floor(h * 1.4));
      rectPx(ctx, rx, roofY + 5 - h, rw, 1, h >= 4 ? '#758599' : h >= 2 ? '#5d6c7f' : '#4a5768');
    }
    // Tiny lit/daylight upper windows
    for (let wx = x + 3; wx < x + bw - 4; wx += 5) {
      rectPx(ctx, wx, roofY + 9, 2, 3, '#c8dce8');
    }
    // Occasional distant chimney + faint smoke puff
    if (rand() < 0.42) {
      const cx = x + 4 + Math.floor(rand() * Math.max(4, bw - 8));
      rectPx(ctx, cx, roofY - 4, 3, 6, '#75463b');
      px(ctx, cx, roofY - 4, '#a66858');
      px(ctx, cx - 1, roofY - 6, '#eef2f5');
      px(ctx, cx - 3, roofY - 7, '#f2f6f7');
      px(ctx, cx - 4, roofY - 8, '#f5f7f8');
    }
  }

  // Front-row closer staggered red-brick & warm cream plaster houses (rows 46..95)
  for (let x = -2; x < W; x += 19) {
    const bw = 16 + Math.floor(rand() * 8);
    const baseTop = 48 + Math.floor(rand() * 8);
    const isBrick = rand() < 0.58;
    const wallMain = isBrick ? '#b35c49' : '#d9d0be';
    const wallShade = isBrick ? '#853f32' : '#b5aa96';

    rectPx(ctx, x, baseTop + 5, bw, H - (baseTop + 5), wallMain);
    rectPx(ctx, x + bw - 3, baseTop + 5, 3, H - (baseTop + 5), wallShade);
    // Horizontal brick course accents
    if (isBrick) {
      for (let by = baseTop + 8; by < 78; by += 4) {
        for (let bx = x + 1; bx < x + bw - 3; bx += 5) {
          px(ctx, bx, by, '#c9725d');
        }
      }
    }
    // Pitched vintage grey-blue or slate roof
    const isWarmTile = rand() < 0.25;
    for (let h = 0; h < 6; h++) {
      const rx = x - 1 + h;
      const rw = Math.max(4, bw + 2 - h * 2);
      const col = isWarmTile
        ? h >= 4
          ? '#a85a47'
          : '#7a3f32'
        : h >= 4
          ? '#6f8194'
          : h >= 2
            ? '#526173'
            : '#3d4957';
      rectPx(ctx, rx, baseTop + 5 - h, rw, 1, col);
    }
    // Shuttered upper windows
    for (let wy = baseTop + 9; wy <= baseTop + 17; wy += 7) {
      for (let wx = x + 3; wx < x + bw - 5; wx += 6) {
        rectPx(ctx, wx, wy, 3, 4, '#6e8c9e');
        px(ctx, wx, wy, '#bad4e3');
        px(ctx, wx + 1, wy, '#a8c8db');
      }
    }
  }

  // Thin pixel utility poles & sagging wires tying the old-town silhouette together
  const poles = [62, 148, 240, 326, 412];
  for (let i = 0; i < poles.length; i++) {
    const pxX = poles[i];
    rectPx(ctx, pxX, 34, 2, 40, '#4f3c2e');
    rectPx(ctx, pxX - 4, 37, 10, 1, '#4f3c2e');
    rectPx(ctx, pxX - 3, 41, 8, 1, '#4f3c2e');
    if (i < poles.length - 1) {
      const nx = poles[i + 1];
      const span = nx - pxX;
      for (let s = 0; s <= span; s++) {
        const t = s / span;
        const sag = Math.round(Math.sin(t * Math.PI) * 5);
        px(ctx, pxX + s, 37 + sag, '#3d3936');
        if (s % 2 === 0) px(ctx, pxX + s, 41 + Math.round(Math.sin(t * Math.PI) * 4), '#4d4844');
      }
    }
  }

  return makeBackdropTexture(canvas, 1);
}

function drawCourtyardCrown(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  wrapW: number,
  rand: () => number,
): void {
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) {
    if (y < 16 || y >= ctx.canvas.height) continue;
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny > 0.96 + (rand() - 0.5) * 0.22) continue;
      let col = '#548748';
      if (ny > 0.34 || nx > 0.55) {
        col = rand() < 0.45 ? '#2c5234' : '#3a6840';
      } else if (ny < -0.22 && nx < 0.32) {
        col = rand() < 0.45 ? '#b0d674' : '#8fc060';
      } else if (ny < 0.1) {
        col = rand() < 0.5 ? '#8fc060' : '#699c52';
      }
      px(ctx, x, y, col, wrapW);
    }
  }
}

/** Layer 3: North alley brick walls, tile roof ridges & 3-frame swaying ivy/courtyard crowns (320x216 atlas). */
function buildAlleyEdgeAtlasTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 72;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(1520303);

  // Solid brick & shadowed courtyard wall base sealing rows 40..71
  for (let y = 40; y < H; y++) {
    const row = Math.floor((y - 40) / 4);
    const off = row % 2 === 0 ? 0 : 4;
    for (let x = 0; x < W; x++) {
      const lx = (x + off) % 8;
      const ly = (y - 40) % 4;
      if (y === 40) {
        px(ctx, x, y, '#c2bbb0');
      } else if (lx === 0 || ly === 0) {
        px(ctx, x, y, '#4a3d38');
      } else {
        const dark = y >= 52 ? '#59362e' : '#7a4437';
        px(ctx, x, y, rand() < 0.2 ? '#693c31' : dark);
      }
    }
  }

  // Alternating brick wall piers & grey-tile roof ridges peering behind upper alley (rows 26..40)
  for (let x = 6; x < W; x += 38) {
    const rw = 24 + Math.floor(rand() * 10);
    const wallTop = 31 + Math.floor(rand() * 4);
    rectPx(ctx, x, wallTop, rw, 40 - wallTop, rand() < 0.5 ? '#9e5342' : '#c9c0ae');
    rectPx(ctx, x - 1, wallTop - 2, rw + 2, 2, '#5a6a7d');
    rectPx(ctx, x + 1, wallTop - 4, Math.max(4, rw - 2), 2, '#6f8194');
    // Subtle upstairs window peek
    px(ctx, x + 6, wallTop + 3, '#a8cce0');
    px(ctx, x + 7, wallTop + 3, '#d4eef7');
    px(ctx, x + rw - 8, wallTop + 3, '#a8cce0');
  }

  // Courtyard oak/ivy crowns overlapping brick walls
  for (let cx = 4; cx < W; cx += 24) {
    const jx = cx + Math.round((rand() - 0.5) * 6);
    const cy = 28 + Math.round((rand() - 0.5) * 5);
    const rx = 8 + Math.round(rand() * 4);
    const ry = 7 + Math.round(rand() * 3);
    drawCourtyardCrown(ctx, jx, cy, rx, ry, W, rand);
  }

  // Hanging ivy vines draping over the brick coping (rows 37..49)
  for (let vx = 10; vx < W; vx += 14) {
    if (rand() < 0.25) continue;
    const len = 5 + Math.floor(rand() * 7);
    for (let dy = 0; dy < len; dy++) {
      const swayX = Math.round(Math.sin(dy * 0.6 + vx) * 0.8);
      px(ctx, vx + swayX, 37 + dy, dy % 2 === 0 ? '#699c52' : '#3a6840', W);
      if (dy < len - 2 && rand() < 0.55) {
        px(ctx, vx + swayX + 1, 37 + dy, '#548748', W);
      }
    }
  }

  // Build 3-frame vertical pixel atlas shifting ONLY foliage pixels along -X (UNIFIED_WIND)
  const FOLIAGE_RGB: ReadonlyArray<readonly [number, number, number]> = [
    [0xb0, 0xd6, 0x74],
    [0x8f, 0xc0, 0x60],
    [0x69, 0x9c, 0x52],
    [0x54, 0x87, 0x48],
    [0x3a, 0x68, 0x40],
    [0x2c, 0x52, 0x34],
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
    const readIdx = (x: number, y: number) => (y * W + (((x % W) + W) % W)) * 4;

    for (let y = 16; y < 50; y++) {
      for (let x = 0; x < W; x++) {
        const idx = readIdx(x, y);
        const r = baseData[idx];
        const g = baseData[idx + 1];
        const b = baseData[idx + 2];
        const a = baseData[idx + 3];
        if (!isFoliage(r, g, b, a)) continue;

        const leftIdx = readIdx(x - 1, y);
        const topIdx = readIdx(x, y - 1);
        const rightIdx = readIdx(x + 1, y);
        const onOuter = baseData[topIdx + 3] < 128 || baseData[leftIdx + 3] < 128;
        const onRightEdge = baseData[rightIdx + 3] < 128;
        const bucket = (Math.floor(x / 6) + Math.floor(y / 5) * 3) % 3;

        if (onOuter && ((frameIdx === 1 && bucket !== 0) || (frameIdx === 2 && bucket !== 2))) {
          const shift = frameIdx === 2 && x % 9 === 0 ? 2 : 1;
          const targetIdx = readIdx(x - shift, y);
          if (baseData[targetIdx + 3] < 128) {
            dst[targetIdx] = Math.min(255, r + 14);
            dst[targetIdx + 1] = Math.min(255, g + 14);
            dst[targetIdx + 2] = Math.min(255, b + 8);
            dst[targetIdx + 3] = 255;
          }
        } else if (onRightEdge && ((frameIdx === 1 && bucket === 1) || (frameIdx === 2 && bucket === 0))) {
          dst[idx + 3] = 0;
        }

        const isBright =
          (Math.abs(r - 0xb0) <= 2 && Math.abs(g - 0xd6) <= 2) ||
          (Math.abs(r - 0x8f) <= 2 && Math.abs(g - 0xc0) <= 2);
        if (isBright && (x * 5 + y * 3 + frameIdx * 7) % 11 === 0) {
          if (r > 0x9f) {
            dst[idx] = 0x8f;
            dst[idx + 1] = 0xc0;
            dst[idx + 2] = 0x60;
          } else {
            dst[idx] = 0xb0;
            dst[idx + 1] = 0xd6;
            dst[idx + 2] = 0x74;
          }
        }
      }
    }
    atlasCtx.putImageData(frameImg, 0, oy);
  };

  bakeFrame(1);
  bakeFrame(2);

  const tex = makeBackdropTexture(atlas, 2);
  tex.repeat.set(2, 1 / 3);
  tex.offset.set(0, 2 / 3);
  return tex;
}

/** Build HD-2D 3-layer procedural 2D pixel parallax backdrop sealing North City's horizon. */
export function createNorthCityBackdrop(): NorthCityBackdropHandle {
  const group = new THREE.Group();
  group.name = 'NorthCityPixelBackdrop';

  // Layer 1: Sunny stepped sky + far old-city skyline + drifting cumulus clouds
  const skyGroup = new THREE.Group();
  skyGroup.position.set(0, 0.85, -21.5);
  skyGroup.rotation.x = -0.18;

  const skyGeo = new THREE.PlaneGeometry(112.5, 14.0);
  const skyTex = buildSkyAndFarSkylineTexture();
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

  // Layer 2: Mid-ground red-brick roofs, grey-blue tiles & distant utility poles
  const midGeo = new THREE.PlaneGeometry(64.0, 10.8);
  const midTex = buildMidTownscapeTexture();
  const midMat = makeBackdropMaterial(midTex, true);
  const midMesh = new THREE.Mesh(midGeo, midMat);
  midMesh.position.set(0, 1.35, -15.5);
  midMesh.rotation.x = -0.14;
  midMesh.renderOrder = -20;
  midMesh.castShadow = false;
  midMesh.receiveShadow = false;
  group.add(midMesh);

  // Layer 3: North alley brick courtyard wall & 3-frame animated ivy/tree crown atlas
  const edgeGeo = new THREE.PlaneGeometry(64.0, 6.4);
  const edgeTex = buildAlleyEdgeAtlasTexture();
  const edgeMat = makeBackdropMaterial(edgeTex, true);
  const edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
  edgeMesh.position.set(0, 1.65, -10.35);
  edgeMesh.renderOrder = -10;
  edgeMesh.castShadow = false;
  edgeMesh.receiveShadow = false;
  group.add(edgeMesh);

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
      midMesh.position.x = camX * 0.62;

      cloudOffset = (cloudOffset + stepDt * 0.0028 * wind) % 1;
      cloudTex.offset.x = cloudOffset;

      const frameInterval = THREE.MathUtils.clamp(0.38 - (wind - 1.0) * 0.213, 0.2, 0.4);
      frameTimer += stepDt;
      if (frameTimer >= frameInterval) {
        frameTimer -= frameInterval;
        frameStep = (frameStep + 1) % frameOffsetsY.length;
        edgeTex.offset.y = frameOffsetsY[frameStep];
      }
    },
    setWeatherTint(tintHex: string) {
      skyMat.color.set(tintHex);
      cloudMat.color.set(tintHex);
      midMat.color.set(tintHex);
      edgeMat.color.set(tintHex);
    },
    dispose() {
      skyGeo.dispose();
      midGeo.dispose();
      edgeGeo.dispose();
      skyMat.dispose();
      cloudMat.dispose();
      midMat.dispose();
      edgeMat.dispose();
      skyTex.dispose();
      cloudTex.dispose();
      midTex.dispose();
      edgeTex.dispose();
    },
  };
}
