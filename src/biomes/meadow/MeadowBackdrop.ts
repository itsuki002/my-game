import * as THREE from 'three';

export const MEADOW_SKY_TOP_HEX = '#74bee9';

export interface MeadowBackdropHandle {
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

/** Deterministic PRNG (Mulberry32) so pixel backdrop art is identical every load. */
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
    throw new Error('Failed to obtain 2D canvas context for meadow backdrop generation.');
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

/** Layer 1a: 5-band sunny afternoon sky with 1px checkerboard dithering (320x128, seamless). */
function buildSkyBandsTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);

  const bands: Array<{ start: number; color: string }> = [
    { start: 0, color: MEADOW_SKY_TOP_HEX }, // Rows 0..46
    { start: 47, color: '#8ed0f2' }, // Rows 47..58
    { start: 59, color: '#aee0f5' }, // Rows 59..69
    { start: 70, color: '#d4eef4' }, // Rows 70..79
    { start: 80, color: '#f4ecd4' }, // Rows 80..127 (warm sunlit horizon cream)
  ];

  for (let i = 0; i < bands.length; i++) {
    const y0 = bands[i].start;
    const y1 = i + 1 < bands.length ? bands[i + 1].start : H;
    rectPx(ctx, 0, y0, W, y1 - y0, bands[i].color);
  }

  // 4-row integer 1px checkerboard dithering across each band boundary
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

  return makeBackdropTexture(canvas, 3);
}

interface CloudLobe {
  dx: number;
  dy: number;
  rx: number;
  ry: number;
}

/** Draw a sculpted flat-bottomed cumulus cloud with 3-tier pixel shading and wrapping X. */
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

  // Pass 1: bright white main volume
  for (const key of mask) {
    const [sx, sy] = key.split(',').map(Number);
    px(ctx, sx, sy, '#eff7fc', wrapW);
  }

  // Pass 2: soft cool shadow base & right/lower interior shelves
  for (const key of mask) {
    const [sx, sy] = key.split(',').map(Number);
    const distFromBase = baseY - sy;
    const isBottomShadow = distFromBase <= 3;
    const hasLowerEdge = !inMask(sx, sy + 2) || !inMask(sx + 1, sy + 2);
    const hasRightShadow = !inMask(sx + 2, sy) && sy > minY + 3;
    if (isBottomShadow || (distFromBase <= 5 && hasLowerEdge) || hasRightShadow) {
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

  // Pass 3: warm cream-white sunlit top-left domes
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

  // Top-left rim highlight for thick-painted crispness
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= baseY - 4; y++) {
      if (inMask(x, y) && !inMask(x, y - 1) && (!inMask(x - 1, y) || x % 3 !== 0)) {
        px(ctx, x, y, '#fffef5', wrapW);
        break;
      }
    }
  }
}

/** Layer 1b: Transparent drifting pixel cumulus clouds (320x128, seamless wrapping X). */
function buildCloudsTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);

  // 3 mid-lower cumulus banks visible uncropped over hills across all 3 tiers on 16:9 desktop
  drawPixelCloud(
    ctx,
    48,
    74,
    [
      { dx: -15, dy: -2, rx: 10, ry: 7 },
      { dx: -3, dy: -7, rx: 13, ry: 10 },
      { dx: 11, dy: -5, rx: 11, ry: 8 },
      { dx: 22, dy: -1, rx: 8, ry: 5 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    168,
    70,
    [
      { dx: -19, dy: -1, rx: 9, ry: 6 },
      { dx: -7, dy: -6, rx: 12, ry: 9 },
      { dx: 7, dy: -9, rx: 14, ry: 11 },
      { dx: 21, dy: -4, rx: 11, ry: 8 },
      { dx: 31, dy: -1, rx: 7, ry: 5 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    286,
    76,
    [
      { dx: -18, dy: -1, rx: 10, ry: 6 },
      { dx: -5, dy: -7, rx: 13, ry: 10 },
      { dx: 9, dy: -4, rx: 11, ry: 7 },
      { dx: 20, dy: -1, rx: 7, ry: 5 },
    ],
    W,
  );

  // 2 upper cumulus clouds for balanced tall sky on 390x844 mobile portrait
  drawPixelCloud(
    ctx,
    104,
    42,
    [
      { dx: -15, dy: -1, rx: 9, ry: 5 },
      { dx: -3, dy: -5, rx: 11, ry: 8 },
      { dx: 10, dy: -4, rx: 10, ry: 7 },
      { dx: 20, dy: 0, rx: 7, ry: 4 },
    ],
    W,
  );
  drawPixelCloud(
    ctx,
    238,
    34,
    [
      { dx: -13, dy: -1, rx: 8, ry: 5 },
      { dx: -1, dy: -6, rx: 12, ry: 8 },
      { dx: 12, dy: -3, rx: 9, ry: 6 },
    ],
    W,
  );

  return makeBackdropTexture(canvas, 3);
}

/** Helper to draw one miniature pixel cottage with pitched warm terracotta roof & optional chimney. */
function drawMiniCottage(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  w: number,
  wallH: number,
  roofH: number,
  hasChimney: boolean,
  chimneyRight: boolean,
): void {
  const yWallTop = groundY - wallH;
  // Honey-cream plaster & timber facade (shaded right edge)
  for (let y = yWallTop; y < groundY; y++) {
    for (let dx = 0; dx < w; dx++) {
      const shade = dx === w - 1 || (dx === w - 2 && w >= 6);
      px(ctx, x + dx, y, shade ? '#baa88b' : '#dfd0b4');
    }
  }
  // Tiny cool-sky window glint(s)
  if (w >= 4 && wallH >= 3) {
    px(ctx, x + 1, yWallTop + 1, '#cde8f7');
    if (w >= 6) px(ctx, x + w - 3, yWallTop + 1, '#cde8f7');
  }
  // Pitched warm terracotta shingle roof
  for (let h = 0; h < roofH; h++) {
    const ry = yWallTop - h;
    const inset = Math.max(0, h - 1);
    const left = x - 1 + inset;
    const right = x + w - inset;
    for (let rx = left; rx <= right; rx++) {
      const col = h === roofH - 1 ? '#e09270' : rx <= x + Math.floor(w * 0.45) ? '#d67c5c' : '#b85c42';
      px(ctx, rx, ry, col);
    }
  }
  // Tiny stone chimney
  if (hasChimney) {
    const chX = chimneyRight ? x + w - 2 : x + 1;
    px(ctx, chX, yWallTop - roofH, '#8d96a3');
    px(ctx, chX, yWallTop - roofH + 1, '#6d7582');
  }
}

/** Layer 2: Rolling countryside hills + West Sunny River Town red-roof & arched-bridge silhouette (480x96). */
function buildHillsTexture(): THREE.CanvasTexture {
  const W = 480;
  const H = 96;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(1320207);

  // Far atmospheric blue-lavender mountain ridge (rows 32..44, dipping in western valley x=165..245)
  const farRidgeY = new Int16Array(W);
  for (let x = 0; x < W; x++) {
    const westValleyDip = Math.exp(-Math.pow((x - 204) / 42, 2)) * 10.5;
    const eastRidge = Math.exp(-Math.pow((x - 376) / 56, 2)) * 10.5;
    const farWestRidge = Math.exp(-Math.pow((x - 84) / 52, 2)) * 9.5;
    const midShoulder = Math.exp(-Math.pow((x - 292) / 38, 2)) * 6.5;
    const undul =
      Math.sin(x * 0.038 + 0.6) * 2.1 +
      Math.sin(x * 0.088 + 1.9) * 1.1 +
      Math.cos(x * 0.19 + 0.3) * 0.6;
    const rawY = 43 - eastRidge - farWestRidge - midShoulder + westValleyDip + undul;
    farRidgeY[x] = Math.max(32, Math.min(52, Math.round(rawY)));
  }

  for (let x = 0; x < W; x++) {
    const topY = farRidgeY[x];
    const slopeRight = x + 2 < W ? farRidgeY[x + 2] - farRidgeY[x] : 0;
    const slopeLeft = x - 2 >= 0 ? farRidgeY[x] - farRidgeY[x - 2] : 0;
    const isLitLeft = slopeRight > 0 || slopeLeft < 0;
    const isDarkRight = slopeLeft > 1 || slopeRight < -1;

    for (let y = topY; y < H; y++) {
      const depth = y - topY;
      let col = '#8ca8c7';
      if (depth === 0) {
        col = isLitLeft ? '#b7cee3' : '#96b2cf';
      } else if (depth === 1 && isLitLeft) {
        col = '#acc4dc';
      } else if (isDarkRight && depth < 9) {
        col = '#7794b5';
      } else if (depth >= 10 && depth <= 13) {
        col = (x + y) % 2 === 0 ? '#b4cde0' : '#8ca8c7';
      } else if (depth > 13) {
        col = '#b4cde0';
      }
      px(ctx, x, y, col);
    }
  }

  // Near sunlit countryside hills & pasture slopes (rows 44..55, valley saddle at x=180..230 for Sunny Town)
  const nearRidgeY = new Int16Array(W);
  for (let x = 0; x < W; x++) {
    const townValley = Math.exp(-Math.pow((x - 204) / 34, 2)) * 5.8;
    const eastMeadowRise = Math.exp(-Math.pow((x - 322) / 56, 2)) * 6.4;
    const westKnoll = Math.exp(-Math.pow((x - 122) / 40, 2)) * 5.2;
    const farEastKnoll = Math.exp(-Math.pow((x - 428) / 44, 2)) * 5.0;
    const wave =
      Math.sin(x * 0.048 + 0.9) * 1.9 +
      Math.sin(x * 0.12 + 2.1) * 0.8 +
      Math.cos(x * 0.25) * 0.4;
    const rawY = 52 - eastMeadowRise - westKnoll - farEastKnoll + townValley + wave;
    nearRidgeY[x] = Math.max(44, Math.min(56, Math.round(rawY)));
  }

  // Paint near hills, golden pasture stripes, distant pine teeth & solid under-horizon seal
  for (let x = 0; x < W; x++) {
    const topY = nearRidgeY[x];
    const slope = x + 2 < W ? nearRidgeY[x + 2] - nearRidgeY[x] : 0;
    const inTownPad = x >= 180 && x <= 230;

    if (!inTownPad && x > 4 && x < W - 4 && rand() < 0.24) {
      const th = rand() < 0.4 ? 3 : 2;
      for (let ty = topY - th; ty < topY; ty++) {
        px(ctx, x, ty, ty === topY - th ? '#648f60' : '#4c7056');
      }
      if (th === 3) px(ctx, x + 1, topY - 1, '#4c7056');
    }

    for (let y = topY; y < H; y++) {
      const depth = y - topY;
      let col = '#6e9474';
      if (y >= 67) {
        col = '#537854';
      } else if (y >= 63) {
        col = (x + y) % 2 === 0 ? '#688f68' : '#537854';
      } else if (y >= 57) {
        col = '#688f68';
      } else if (depth === 0) {
        col = slope >= 0 ? '#8db582' : '#739a76';
      } else if (depth === 1 && slope > 0) {
        col = '#9cbd7c';
      } else if (depth >= 2 && depth <= 4 && !inTownPad && (x + y * 3) % 9 < 2) {
        col = '#9cbd7c';
      } else if (depth >= 3 && depth <= 6 && (x * 7 + y * 13) % 11 === 0) {
        col = '#577a60';
      } else if (depth >= 4 && depth <= 8 && (x + y) % 5 === 0) {
        col = '#4c7056';
      }
      px(ctx, x, y, col);
    }
  }

  // Unique West Sunny River Town Silhouette (x = 184..224, centered at x = 204, u ≈ 0.425)
  // Painted right above the valley river ribbon, clear of the top-left region badge.
  const townBaseY = 53;
  // Back tier cottages (slightly higher)
  drawMiniCottage(ctx, 191, townBaseY - 1, 6, 3, 3, true, true);
  drawMiniCottage(ctx, 206, townBaseY - 2, 7, 4, 4, true, false);
  drawMiniCottage(ctx, 217, townBaseY - 1, 5, 3, 3, false, false);
  // Front riverside cottages flanking the stone arch bridge
  drawMiniCottage(ctx, 185, townBaseY, 6, 3, 3, false, false);
  drawMiniCottage(ctx, 199, townBaseY, 5, 3, 3, false, false);
  drawMiniCottage(ctx, 213, townBaseY, 6, 3, 3, true, true);
  // Tiny town shade trees tucked between roofs
  for (const tx of [183, 198, 224]) {
    const ty = townBaseY;
    px(ctx, tx, ty - 2, '#4c7056');
    px(ctx, tx, ty - 3, '#6e9474');
    px(ctx, tx + 1, ty - 2, '#4c7056');
    px(ctx, tx - 1, ty - 1, '#3a6840');
  }

  // Shimmering turquoise river ribbon beneath the West town silhouette (x = 172..242, rows 53..57)
  for (let x = 172; x <= 242; x++) {
    const t = (x - 172) / 70;
    const centerY = Math.round(54.5 + Math.sin(t * Math.PI * 1.5 - 0.4) * 1.1);
    const halfSpan = x > 184 && x < 228 ? 1 : 0;
    for (let dy = -halfSpan; dy <= halfSpan; dy++) {
      const ry = centerY + dy;
      if (ry >= 53 && ry <= 57) {
        const sparkle = dy === 0 && (x % 6 === 0 || x % 11 === 0);
        const col = sparkle ? '#d9f6ff' : dy === 0 ? '#60b8cc' : '#3d9ab3';
        px(ctx, x, ry, col);
      }
    }
  }

  // Miniature pixel stone arched bridge spanning the valley river at x = 200..210
  for (let dx = -5; dx <= 5; dx++) {
    const bx = 205 + dx;
    const lift = Math.abs(dx) <= 2 ? 2 : Math.abs(dx) <= 4 ? 1 : 0;
    const deckY = 55 - lift;
    px(ctx, bx, deckY, '#c8cfd6');
    px(ctx, bx, deckY + 1, Math.abs(dx) <= 3 ? '#858e9c' : '#6d7582');
    // Dark river arch shadow opening centered under bridge span
    if (Math.abs(dx) <= 2 && lift === 2) {
      px(ctx, bx, 55, '#2d687d');
      if (Math.abs(dx) <= 1) px(ctx, bx, 56, '#2d687d');
    }
  }

  return makeBackdropTexture(canvas, 1);
}

/** Terrace-matched ground profile mapping Layer 3 pixel X -> Meadow elevation (0.0 / 0.75 / 1.45). */
function meadowTerraceHeightAt(worldX: number): number {
  if (worldX <= -2.5) return 0.0;
  if (worldX < -0.5) return 0.75 * ((worldX + 2.5) / 2.0);
  if (worldX <= 4.2) return 0.75;
  if (worldX < 6.0) return 0.75 + 0.7 * ((worldX - 4.2) / 1.8);
  return 1.45;
}

/** Paint a 3-tone crisp pixel tree crown cluster clamped within canvas horizontal bounds. */
function drawMeadowTreeCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rand: () => number,
): void {
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);

  for (let y = y0; y <= y1; y++) {
    if (y < 14 || y >= ctx.canvas.height) continue;
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= ctx.canvas.width) continue;
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const edgeDist = nx * nx + ny * ny;
      const jitter = (rand() - 0.5) * 0.24;
      if (edgeDist > 0.96 + jitter) continue;

      let col = '#548748';
      if (ny > 0.34 || nx > 0.58) {
        col = rand() < 0.45 ? '#2c5234' : '#3a6840';
      } else if (ny < -0.25 && nx < 0.32) {
        col = rand() < 0.42 ? '#b0d674' : '#8fc060';
      } else if (ny < 0.08 && nx < 0.15) {
        col = rand() < 0.48 ? '#8fc060' : '#699c52';
      } else if (ny < 0.25) {
        col = rand() < 0.55 ? '#699c52' : '#548748';
      } else {
        col = rand() < 0.45 ? '#3a6840' : '#548748';
      }
      px(ctx, x, y, col);
    }
  }
}

/** Layer 3: Terrace-matched near shrub wall, split-rail fences, dandelions & woodland trees (320x72). */
function buildMeadowEdgeTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 72;
  const PLANE_W = 48.0;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(1320309);

  const groundRow = new Int16Array(W);
  for (let x = 0; x < W; x++) {
    const worldX = (x / W - 0.5) * PLANE_W;
    groundRow[x] = Math.round(52.5 - meadowTerraceHeightAt(worldX) * 10);
  }

  // Pass 1: solid deep woodland undergrowth hermetically sealing all 3 terrace north edges
  for (let x = 0; x < W; x++) {
    const gy = groundRow[x];
    for (let y = gy; y < H; y++) {
      let col = '#26452b';
      if (y <= gy + 4) {
        col = (x + y) % 2 === 0 ? '#345c38' : '#2c5234';
      } else if (y <= gy + 11) {
        col = rand() < 0.34 ? '#345c38' : '#26452b';
      } else if (rand() < 0.14) {
        col = '#2c5234';
      }
      px(ctx, x, y, col);
    }
  }

  // Pass 2: undulating back shrub silhouette keeping West Valley window (worldX=-11.5..-3.0) lower
  for (let x = 0; x < W; x++) {
    const worldX = (x / W - 0.5) * PLANE_W;
    const inWestView = worldX >= -11.5 && worldX <= -3.0;
    const baseHeight = inWestView ? 5.5 : 10.5;
    const wave =
      Math.sin(x * 0.11 + 0.4) * (inWestView ? 1.5 : 2.8) +
      Math.sin(x * 0.24 + 1.5) * (inWestView ? 0.9 : 1.6) +
      Math.cos(x * 0.37) * 0.8;
    const topY = Math.max(22, Math.round(groundRow[x] - baseHeight - wave));
    for (let y = topY; y < groundRow[x] + 1; y++) {
      const col = y - topY <= 2 ? '#3a6840' : y < groundRow[x] - 4 ? '#2c5234' : '#26452b';
      px(ctx, x, y, col);
    }
  }

  // Pass 3: fuller overlapping back-row tree crowns outside the West Valley sightseeing window
  for (let cx = 6; cx < W; cx += 15) {
    const worldX = (cx / W - 0.5) * PLANE_W;
    if (worldX >= -11.2 && worldX <= -3.2) continue;
    const jitterX = cx + Math.round((rand() - 0.5) * 4);
    const clampedX = Math.max(0, Math.min(W - 1, jitterX));
    const gy = groundRow[clampedX];
    // Cap Tier 3 crown rise below row 19 so windmill sails & sky soar cleanly above
    const isHighTier = worldX >= 5.5;
    const rx = isHighTier ? 8 + Math.round(rand() * 2) : 9 + Math.round(rand() * 3);
    const ry = isHighTier ? 6 + Math.round(rand() * 1.5) : 7 + Math.round(rand() * 2);
    const cy = Math.max(isHighTier ? 27 : 29, gy - (isHighTier ? 10 : 11) + Math.round((rand() - 0.5) * 2));
    drawMeadowTreeCluster(ctx, clampedX, cy, rx, ry, rand);
  }

  // Pass 4: foreground staggered shrub clusters along full width (low inside West Valley window)
  for (let cx = 4; cx < W; cx += 11) {
    const jitterX = Math.max(0, Math.min(W - 1, cx + Math.round((rand() - 0.5) * 3)));
    const worldX = (jitterX / W - 0.5) * PLANE_W;
    const inWestView = worldX >= -11.5 && worldX <= -3.0;
    const gy = groundRow[jitterX];
    const rx = inWestView ? 5 + Math.round(rand() * 2) : 7 + Math.round(rand() * 2);
    const ry = inWestView ? 3 + Math.round(rand() * 1) : 5 + Math.round(rand() * 1.5);
    const cy = gy - (inWestView ? 3 : 5) + Math.round((rand() - 0.5) * 1.5);
    drawMeadowTreeCluster(ctx, jitterX, cy, rx, ry, rand);
    if (!inWestView && rand() < 0.45) {
      px(ctx, jitterX, gy, '#5e4028');
      px(ctx, jitterX, gy + 1, '#4a311f');
      px(ctx, jitterX + 1, gy, '#4a311f');
    }
  }

  // Pass 5: terrace-following rustic split-rail wooden fence segments
  for (const [x0, x1] of [
    [82, 134],
    [152, 186],
    [226, 266],
    [282, 308],
  ]) {
    for (let x = x0; x <= x1; x++) {
      const gy = groundRow[x];
      if ((x - x0) % 7 === 0) {
        for (let dy = -3; dy <= 1; dy++) {
          px(ctx, x, gy + dy, dy === -3 ? '#9c6e44' : '#5e4028');
        }
      }
      px(ctx, x, gy - 2, '#9c6e44');
      px(ctx, x, gy, '#7a5432');
    }
  }

  // Pass 6: sunny wildflower clusters & dandelion puffs along all terrace baselines
  const wildflowerPalette = ['#fff5c2', '#ffd6de', '#e8f4ff'];
  for (let x = 5; x < W - 4; x += 8) {
    const gy = groundRow[x];
    const sr = 2 + Math.round(rand() * 1.5);
    for (let dx = -sr; dx <= sr; dx++) {
      px(ctx, x + dx, gy, dx < 0 ? '#8fc060' : '#548748');
      px(ctx, x + dx, gy + 1, '#3a6840');
    }
    const roll = rand();
    if (roll < 0.42) {
      // Tiny sunlit dandelion puff on a crisp pixel stalk
      const fx = x + Math.round((rand() - 0.5) * 2);
      px(ctx, fx, gy - 1, '#699c52');
      px(ctx, fx, gy - 2, rand() < 0.5 ? '#ffea70' : '#fff9d6');
      if (rand() < 0.5) px(ctx, fx + 1, gy - 2, '#fff9d6');
    } else if (roll < 0.8) {
      const col = wildflowerPalette[Math.floor(rand() * wildflowerPalette.length)];
      px(ctx, x + Math.round((rand() - 0.5) * 2), gy - 1, col);
    }
  }

  // Build 3-frame vertical pixel atlas (320x216) shifting only foliage pixels by 1-2px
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
    const readIdx = (x: number, y: number) =>
      (y * W + Math.max(0, Math.min(W - 1, x))) * 4;

    for (let x = 0; x < W; x++) {
      const gy = groundRow[x];
      for (let y = 12; y < gy; y++) {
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

        // Subtle outer-edge 1-2px sway (-X matching UNIFIED_WIND) without wrapping edges
        if (onOuter && ((frameIdx === 1 && bucket !== 0) || (frameIdx === 2 && bucket !== 2))) {
          const shift = frameIdx === 2 && x % 9 === 0 ? 2 : 1;
          if (x - shift >= 0) {
            const targetIdx = readIdx(x - shift, y);
            if (baseData[targetIdx + 3] < 128) {
              dst[targetIdx] = Math.min(255, r + 14);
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

        // Gentle sunlit leaf highlight shimmer inside upper crowns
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

  const tex = makeBackdropTexture(atlas, 1);
  tex.repeat.set(1, 1 / 3);
  tex.offset.set(0, 2 / 3);
  return tex;
}

/** Build HD-2D 3-layer procedural 2D pixel parallax backdrop for Windmill Meadow. */
export function createMeadowBackdrop(): MeadowBackdropHandle {
  const group = new THREE.Group();
  group.name = 'MeadowPixelBackdrop';

  // Layer 1: Sky bands (1a) + drifting cumulus clouds (1b)
  const skyGroup = new THREE.Group();
  skyGroup.position.set(0, 0.65, -19.5);
  skyGroup.rotation.x = -0.18;

  const skyGeo = new THREE.PlaneGeometry(112.5, 14.0);
  const skyTex = buildSkyBandsTexture();
  const skyMat = makeBackdropMaterial(skyTex, false);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -30;
  skyMesh.castShadow = false;
  skyMesh.receiveShadow = false;

  const cloudTex = buildCloudsTexture();
  const cloudMat = makeBackdropMaterial(cloudTex, true);
  const cloudMesh = new THREE.Mesh(skyGeo, cloudMat);
  cloudMesh.position.z = 0.18; // z ≈ -19.32 world (slightly in front of sky bands)
  cloudMesh.renderOrder = -29;
  cloudMesh.castShadow = false;
  cloudMesh.receiveShadow = false;

  skyGroup.add(skyMesh, cloudMesh);
  group.add(skyGroup);

  // Layer 2: Rolling countryside hills + West Sunny River Town red-roof & arched-bridge silhouette
  const hillGeo = new THREE.PlaneGeometry(60.0, 10.8);
  const hillTex = buildHillsTexture();
  const hillMat = makeBackdropMaterial(hillTex, true);
  const hillMesh = new THREE.Mesh(hillGeo, hillMat);
  hillMesh.position.set(0, 1.05, -13.5);
  hillMesh.rotation.x = -0.14;
  hillMesh.renderOrder = -20;
  hillMesh.castShadow = false;
  hillMesh.receiveShadow = false;
  group.add(hillMesh);

  // Layer 3: Terrace-matched near shrub wall, fences, dandelions & trees sealing all 3 north edges (3-frame UV atlas)
  const treeGeo = new THREE.PlaneGeometry(48.0, 7.2);
  const treeTex = buildMeadowEdgeTexture();
  const treeMat = makeBackdropMaterial(treeTex, true);
  const treeMesh = new THREE.Mesh(treeGeo, treeMat);
  treeMesh.position.set(0, 1.65, -8.35);
  treeMesh.renderOrder = -10;
  treeMesh.castShadow = false;
  treeMesh.receiveShadow = false;
  group.add(treeMesh);

  // Ping-pong 3-frame sequence (flipY=true -> frame 0 at top offset.y = 2/3)
  const frameOffsetsY = [2 / 3, 1 / 3, 0, 1 / 3] as const;
  let frameTimer = 0;
  let frameStep = 0;
  let cloudOffset = 0;

  return {
    group,
    update(_elapsed: number, camera?: THREE.Camera, windStrength = 1.0, dt = 0.016) {
      const wind = Math.max(0.5, windStrength);
      const stepDt = Math.min(Math.max(dt, 0), 0.05);
      const camX = camera ? THREE.MathUtils.clamp(camera.position.x, -11, 11) : 0;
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
