import * as THREE from 'three';

export const TOWN_SKY_TOP_HEX = '#74bee9';

export interface TownBackdropHandle {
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
    throw new Error('Failed to obtain 2D canvas context for town backdrop generation.');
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
    { start: 0, color: TOWN_SKY_TOP_HEX }, // Rows 0..42
    { start: 43, color: '#8ed0f2' }, // Rows 43..54
    { start: 55, color: '#aee0f5' }, // Rows 55..65
    { start: 66, color: '#d4eef4' }, // Rows 66..75
    { start: 76, color: '#f4ecd4' }, // Rows 76..127 (warm sunlit horizon cream)
  ];

  // Fill solid stepped bands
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

  // Pass 1: bright white main body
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

  // Pass 3: warm cream-white sunlit top-left domes (shifted toward top-left sun)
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
          // Crisp 1px dither along lower highlight rim
          if (ny > 0.15) {
            if ((x + y) % 2 === 0) px(ctx, x, y, '#fffef5', wrapW);
          } else {
            px(ctx, x, y, '#fffef5', wrapW);
          }
        }
      }
    }
  }

  // Top-left rim sparkle line for thick-painted crispness
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= baseY - 4; y++) {
      if (inMask(x, y) && !inMask(x, y - 1) && (!inMask(x - 1, y) || (x % 3 !== 0))) {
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

  // 3 mid-lower cumulus banks visible uncropped over the mountains on desktop 16:9
  drawPixelCloud(
    ctx,
    56,
    70,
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
    176,
    66,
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
    292,
    72,
    [
      { dx: -18, dy: -1, rx: 10, ry: 6 },
      { dx: -5, dy: -7, rx: 13, ry: 10 },
      { dx: 9, dy: -4, rx: 11, ry: 7 },
      { dx: 20, dy: -1, rx: 7, ry: 5 },
    ],
    W,
  );

  // 2 airy upper cumulus clouds filling tall mobile portrait sky (390x844)
  drawPixelCloud(
    ctx,
    108,
    38,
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
    244,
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

/** Layer 2: Rolling pixel mountains, river valley & unique East Windmill silhouette (480x96). */
function buildMountainsTexture(): THREE.CanvasTexture {
  const W = 480;
  const H = 96;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(1310202);

  // Compute far mountain ridge profile (peaking rows 35..46, valley dip x=200..260)
  const farRidgeY = new Int16Array(W);
  for (let x = 0; x < W; x++) {
    const valleyDip = Math.exp(-Math.pow((x - 228) / 42, 2)) * 10;
    const leftPeak = Math.exp(-Math.pow((x - 138) / 38, 2)) * 9;
    const rightPeak = Math.exp(-Math.pow((x - 365) / 48, 2)) * 9;
    const farWest = Math.exp(-Math.pow((x - 42) / 35, 2)) * 7;
    const farEast = Math.exp(-Math.pow((x - 442) / 34, 2)) * 6;
    const undul =
      Math.sin(x * 0.042 + 0.4) * 2.3 +
      Math.sin(x * 0.095 + 1.8) * 1.1 +
      Math.sin(x * 0.21 + 0.2) * 0.6;
    const rawY = 44 - leftPeak - rightPeak - farWest - farEast + valleyDip + undul;
    farRidgeY[x] = Math.max(34, Math.min(54, Math.round(rawY)));
  }

  // Paint far blue-lavender mountains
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

  // Compute near rolling foothills (peaking rows 45..55, rising cleanly on East slope x=255..312)
  const nearRidgeY = new Int16Array(W);
  for (let x = 0; x < W; x++) {
    const valley = Math.exp(-Math.pow((x - 224) / 36, 2)) * 4.5;
    const eastWindmillHill = Math.exp(-Math.pow((x - 276) / 34, 2)) * 7.2;
    const westHill = Math.exp(-Math.pow((x - 165) / 32, 2)) * 4.0;
    const flankL = Math.exp(-Math.pow((x - 68) / 48, 2)) * 5.0;
    const flankR = Math.exp(-Math.pow((x - 418) / 48, 2)) * 4.6;
    const wave =
      Math.sin(x * 0.055 + 1.1) * 1.8 +
      Math.sin(x * 0.13 + 2.4) * 0.8 +
      Math.cos(x * 0.27) * 0.4;
    const rawY = 53 - eastWindmillHill - westHill - flankL - flankR + valley + wave;
    nearRidgeY[x] = Math.max(45, Math.min(57, Math.round(rawY)));
  }

  // Paint near foothills + pixel pine silhouettes + solid under-horizon seal
  for (let x = 0; x < W; x++) {
    const topY = nearRidgeY[x];
    const slope = x + 2 < W ? nearRidgeY[x + 2] - nearRidgeY[x] : 0;

    // Sparse jagged 2-3px distant pine silhouettes sitting along mid-slopes (skip windmill pad)
    const onWindmillPad = x >= 268 && x <= 286;
    if (!onWindmillPad && x > 4 && x < W - 4 && rand() < 0.26) {
      const th = rand() < 0.4 ? 3 : 2;
      for (let ty = topY - th; ty < topY; ty++) {
        px(ctx, x, ty, ty === topY - th ? '#5d8560' : '#4c7056');
      }
      if (th === 3) px(ctx, x + 1, topY - 1, '#4c7056');
    }

    for (let y = topY; y < H; y++) {
      const depth = y - topY;
      let col = '#6e9474';
      if (y >= 68) {
        col = '#537854';
      } else if (y >= 64) {
        col = (x + y) % 2 === 0 ? '#688f68' : '#537854';
      } else if (y >= 58) {
        col = '#688f68';
      } else if (depth === 0) {
        col = slope >= 0 ? '#8ab084' : '#739a76';
      } else if (depth === 1 && slope > 0) {
        col = '#8ab084';
      } else if (depth >= 2 && depth <= 5 && ((x * 7 + y * 13) % 11 === 0)) {
        col = '#577a60';
      } else if (depth >= 4 && depth <= 8 && (x + y) % 5 === 0) {
        col = '#4c7056';
      }
      px(ctx, x, y, col);
    }
  }

  // Shimmering distant river valley ribbon across central valley (x=165..275, rows 53..57)
  for (let x = 165; x <= 275; x++) {
    const t = (x - 165) / 110;
    const centerY = Math.round(53.5 + Math.sin(t * Math.PI * 1.4) * 2.2);
    const halfSpan = x > 195 && x < 252 ? 1 : 0;
    for (let dy = -halfSpan; dy <= halfSpan; dy++) {
      const ry = Math.max(nearRidgeY[x] + 1, centerY + dy);
      if (ry < 61) {
        const sparkle = dy === 0 && (x % 7 === 0 || x % 13 === 0);
        px(ctx, x, ry, sparkle ? '#d8f4fc' : '#7bc4d8');
      }
    }
  }

  // Unique East Hillside Mini Pixel Windmill Silhouette at x = 276 (echoing 「风车草坡」)
  const wmX = 276;
  const wmGroundY = nearRidgeY[wmX]; // ~46
  // Foundation stone plinth
  rectPx(ctx, wmX - 2, wmGroundY - 1, 5, 2, '#9c9586');
  // Tapered cream-stone tower (4px wide base -> 2-3px wide top, 7px tall)
  for (let dy = 2; dy <= 7; dy++) {
    const wy = wmGroundY - dy;
    const halfL = dy <= 4 ? 2 : 1;
    const halfR = dy <= 3 ? 2 : 1;
    for (let dx = -halfL; dx <= halfR; dx++) {
      const lit = dx <= 0;
      px(ctx, wmX + dx, wy, lit ? '#e6dec8' : '#b8b09c');
    }
  }
  // Tiny dark doorway & upper window dot
  px(ctx, wmX, wmGroundY - 2, '#5c4b3a');
  px(ctx, wmX, wmGroundY - 5, '#594f43');
  // Terracotta conical roof cap
  rectPx(ctx, wmX - 2, wmGroundY - 8, 5, 1, '#9e4c38');
  rectPx(ctx, wmX - 1, wmGroundY - 9, 3, 1, '#b55d47');
  px(ctx, wmX, wmGroundY - 10, '#cf7558');

  // Crisp diagonal X-shaped white/timber windmill blades centered at hub (wmX, wmGroundY - 7)
  const hubX = wmX;
  const hubY = wmGroundY - 7;
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    // Arm A: top-left to bottom-right
    px(ctx, hubX + i, hubY + i, '#9c8c72');
    px(ctx, hubX + i, hubY + i - (i > 0 ? 1 : -1), '#f7f1e1');
    // Arm B: bottom-left to top-right
    px(ctx, hubX + i, hubY - i, '#9c8c72');
    px(ctx, hubX + i + (i > 0 ? -1 : 1), hubY - i, '#f7f1e1');
  }
  px(ctx, hubX, hubY, '#5c432e');

  // Tiny distant cottage & micro-tree cluster next to the windmill (x=291..300)
  const cX = 292;
  const cY = nearRidgeY[cX];
  rectPx(ctx, cX, cY - 3, 4, 3, '#ded4be');
  px(ctx, cX + 3, cY - 2, '#b3a995');
  px(ctx, cX + 1, cY - 1, '#6e5740');
  rectPx(ctx, cX - 1, cY - 4, 6, 1, '#b55d47');
  rectPx(ctx, cX, cY - 5, 4, 1, '#cf7558');
  // Micro-trees at x=297..300
  for (const tx of [297, 299]) {
    const ty = nearRidgeY[tx];
    px(ctx, tx, ty - 2, '#4c7056');
    px(ctx, tx, ty - 3, '#6e9474');
    px(ctx, tx + 1, ty - 1, '#4c7056');
  }

  return makeBackdropTexture(canvas, 1);
}

/** Paint a 3-tone crisp pixel tree crown cluster with wrapping horizontal coordinates. */
function drawTreeCluster(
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
    if (y < 20 || y >= ctx.canvas.height) continue;
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const edgeDist = nx * nx + ny * ny;
      const jitter = (rand() - 0.5) * 0.24;
      if (edgeDist > 0.96 + jitter) continue;

      let col = '#548748';
      // 3-tier directional shading (warm top-left sun)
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
      px(ctx, x, y, col, wrapW);
    }
  }
}

/** Layer 3: Dense near-edge pixel tree canopy wall & suburban accents (320x72, seamless). */
function buildTreeWallTexture(): THREE.CanvasTexture {
  const W = 320;
  const H = 72;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(1310303);

  // Solid deep woodland undergrowth sealing north cliff edge (rows 42..71)
  for (let y = 42; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let col = '#26452b';
      if (y <= 47) {
        col = (x + y) % 2 === 0 ? '#345c38' : '#2c5234';
      } else if (y <= 54) {
        col = rand() < 0.32 ? '#345c38' : '#26452b';
      } else if (rand() < 0.12) {
        col = '#2c5234';
      }
      px(ctx, x, y, col);
    }
  }

  // Subtle back canopy silhouette wall (rows 21..44, unbroken base below row 33)
  for (let x = 0; x < W; x++) {
    const wave =
      Math.sin((x / W) * Math.PI * 2 * 5 + 0.3) * 3.5 +
      Math.sin((x / W) * Math.PI * 2 * 11 + 1.4) * 2.2 +
      Math.cos((x / W) * Math.PI * 2 * 19) * 1.4;
    const topY = Math.max(22, Math.min(33, Math.round(28 + wave)));
    for (let y = topY; y < 44; y++) {
      const col = y - topY <= 2 ? '#3a6840' : y < 38 ? '#2c5234' : '#26452b';
      px(ctx, x, y, col);
    }
  }

  // Back row overlapping large tree crowns
  for (let cx = 6; cx < W; cx += 18) {
    const jitterX = cx + Math.round((rand() - 0.5) * 6);
    const cy = 30 + Math.round((rand() - 0.5) * 4);
    const rx = 10 + Math.round(rand() * 3);
    const ry = 8 + Math.round(rand() * 2);
    drawTreeCluster(ctx, jitterX, cy, rx, ry, W, rand);
  }

  // Subtle distant terracotta cottage roof peaks tucked between canopy clusters (rows 30..38)
  const roofPeaks = [44, 148, 252];
  for (const rx of roofPeaks) {
    // Timber wall peek
    for (let y = 35; y <= 40; y++) {
      for (let dx = -4; dx <= 4; dx++) {
        px(ctx, rx + dx, y, dx > 2 ? '#8f6942' : '#c9a072', W);
      }
    }
    px(ctx, rx - 2, 37, '#e8f4fc', W);
    px(ctx, rx + 1, 37, '#d4e8f7', W);
    // Pitched terracotta shingle roof
    for (let h = 0; h < 5; h++) {
      const ry = 35 - h;
      const half = 6 - h;
      for (let dx = -half; dx <= half; dx++) {
        const col = h === 4 ? '#e09270' : dx <= 0 ? '#d67c5c' : '#b85c42';
        px(ctx, rx + dx, ry, col, W);
      }
    }
    // 1px stone chimney
    px(ctx, rx + 3, 30, '#8d96a3', W);
    px(ctx, rx + 3, 31, '#6d7582', W);
    px(ctx, rx + 3, 32, '#8d96a3', W);
  }

  // Front staggered sunlit tree crowns & shrub clusters
  for (let cx = 0; cx < W; cx += 13) {
    const jitterX = cx + Math.round((rand() - 0.5) * 5);
    const cy = 36 + Math.round((rand() - 0.5) * 3.5);
    const rx = 7 + Math.round(rand() * 2.5);
    const ry = 6 + Math.round(rand() * 1.5);
    drawTreeCluster(ctx, jitterX, cy, rx, ry, W, rand);
    // Occasional short trunk peek anchoring canopy into ground
    if (rand() < 0.45) {
      px(ctx, jitterX, 42, '#5c3e28', W);
      px(ctx, jitterX, 43, '#4a311f', W);
      px(ctx, jitterX + 1, 42, '#4a311f', W);
    }
  }

  // Rustic wooden rail fence segments peeking along rows 39..43
  for (const [fx0, fx1] of [
    [62, 92],
    [168, 206],
    [274, 306],
  ]) {
    for (let x = fx0; x <= fx1; x++) {
      if ((x - fx0) % 7 === 0) {
        for (let y = 39; y <= 43; y++) {
          px(ctx, x, y, y === 39 ? '#a17449' : '#6e4929', W);
        }
      }
      px(ctx, x, 40, '#a17449', W);
      px(ctx, x, 42, '#825934', W);
    }
  }

  // Low foreground shrub clusters with tiny cream & blush wildflower blossoms
  for (let x = 0; x < W; x += 9) {
    const sy = 41 + Math.round(rand() * 1.5);
    const sr = 3 + Math.round(rand() * 1.5);
    for (let dx = -sr; dx <= sr; dx++) {
      px(ctx, x + dx, sy, dx < 0 ? '#8fc060' : '#548748', W);
      px(ctx, x + dx, sy + 1, '#3a6840', W);
      if (Math.abs(dx) <= sr - 1) px(ctx, x + dx, sy - 1, '#699c52', W);
    }
    if (rand() < 0.55) {
      const fCol = rand() < 0.6 ? '#fff6d6' : '#ffd4de';
      px(ctx, x + Math.round((rand() - 0.5) * 2), sy - 1, fCol, W);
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
    const readIdx = (x: number, y: number) => (y * W + (((x % W) + W) % W)) * 4;

    for (let y = 18; y < 42; y++) {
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

        // Subtle outer-edge 1px sway (-X matching UNIFIED_WIND) on staggered crown clusters
        if (onOuter && ((frameIdx === 1 && bucket !== 0) || (frameIdx === 2 && bucket !== 2))) {
          const shift = frameIdx === 2 && (x % 9 === 0) ? 2 : 1;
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

        // Gentle sunlit leaf highlight shimmer inside upper crowns
        const isBright =
          (Math.abs(r - 0xb0) <= 2 && Math.abs(g - 0xd6) <= 2) ||
          (Math.abs(r - 0x8f) <= 2 && Math.abs(g - 0xc0) <= 2);
        if (isBright && ((x * 5 + y * 3 + frameIdx * 7) % 11 === 0)) {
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

/** Build HD-2D 3-layer procedural 2D pixel parallax backdrop sealing Sunny River Town's horizon. */
export function createTownBackdrop(): TownBackdropHandle {
  const group = new THREE.Group();
  group.name = 'TownPixelBackdrop';

  // Layer 1: Sky bands (1a) + drifting cumulus clouds (1b)
  const skyGroup = new THREE.Group();
  skyGroup.position.set(0, 0.85, -21.5);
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
  cloudMesh.position.z = 0.18; // z ≈ -21.32 world (slightly in front of sky bands)
  cloudMesh.renderOrder = -29;
  cloudMesh.castShadow = false;
  cloudMesh.receiveShadow = false;

  skyGroup.add(skyMesh, cloudMesh);
  group.add(skyGroup);

  // Layer 2: Mid-far rolling pixel mountains, valley river & unique East Windmill silhouette
  const mtnGeo = new THREE.PlaneGeometry(64.0, 10.8);
  const mtnTex = buildMountainsTexture();
  const mtnMat = makeBackdropMaterial(mtnTex, true);
  const mtnMesh = new THREE.Mesh(mtnGeo, mtnMat);
  mtnMesh.position.set(0, 1.2, -15.5);
  mtnMesh.rotation.x = -0.14;
  mtnMesh.renderOrder = -20;
  mtnMesh.castShadow = false;
  mtnMesh.receiveShadow = false;
  group.add(mtnMesh);

  // Layer 3: Near-edge dense pixel tree canopy wall sealing north cliff edge (3-frame UV atlas)
  const treeGeo = new THREE.PlaneGeometry(64.0, 6.4);
  const treeTex = buildTreeWallTexture();
  const treeMat = makeBackdropMaterial(treeTex, true);
  const treeMesh = new THREE.Mesh(treeGeo, treeMat);
  treeMesh.position.set(0, 1.35, -10.35);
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
      const camX = camera ? THREE.MathUtils.clamp(camera.position.x, -12, 12) : 0;
      skyGroup.position.x = camX * 0.8;
      mtnMesh.position.x = camX * 0.62;

      cloudOffset = (cloudOffset + stepDt * 0.0028 * wind) % 1;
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
      mtnMat.color.set(tintHex);
      treeMat.color.set(tintHex);
    },
    dispose() {
      skyGeo.dispose();
      mtnGeo.dispose();
      treeGeo.dispose();
      skyMat.dispose();
      cloudMat.dispose();
      mtnMat.dispose();
      treeMat.dispose();
      skyTex.dispose();
      cloudTex.dispose();
      mtnTex.dispose();
      treeTex.dispose();
    },
  };
}
