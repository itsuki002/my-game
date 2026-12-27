import * as THREE from 'three';

export interface PixelTextures {
  stoneTile: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  earthCrossSection: THREE.CanvasTexture;
  windowWarm: THREE.CanvasTexture;
  ballast: THREE.CanvasTexture;
  signFace: THREE.CanvasTexture;
  observerSprite: THREE.CanvasTexture;
  pusherSprite: THREE.CanvasTexture;
  conductorSprite: THREE.CanvasTexture;
  astralLibrarianSprite: THREE.CanvasTexture;
  enemySprite: THREE.CanvasTexture;
  anchorEnemySprite: THREE.CanvasTexture;
  weaverEnemySprite: THREE.CanvasTexture;
  sniperEnemySprite: THREE.CanvasTexture;
  bossMirrorSprite: THREE.CanvasTexture;
  bossMirrorCrackedSprite: THREE.CanvasTexture;
  riftGlitchTex: THREE.CanvasTexture;
  lucidBridgeTex: THREE.CanvasTexture;
  walkRipple: THREE.CanvasTexture;
  anomalyRune: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic PRNG (Mulberry32) so pixel art looks identical every load. */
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
    throw new Error('Failed to obtain 2D canvas context for pixel texture generation.');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

/** Enforce razor-sharp nearest-neighbor pixel filtering on every generated texture. */
export function createCrispPixelTexture(
  canvas: HTMLCanvasElement,
  repeat = false,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** Clone a base pixel texture with custom UV repeat while preserving sharp nearest filtering. */
export function clonePixelTexture(
  base: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const cloned = base.clone();
  cloned.magFilter = THREE.NearestFilter;
  cloned.minFilter = THREE.NearestFilter;
  cloned.generateMipmaps = false;
  cloned.colorSpace = THREE.SRGBColorSpace;
  cloned.wrapS = THREE.RepeatWrapping;
  cloned.wrapT = THREE.RepeatWrapping;
  cloned.repeat.set(repeatX, repeatY);
  cloned.needsUpdate = true;
  return cloned;
}

export interface PixelPbrMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Enforce razor-sharp nearest-neighbor filtering with linear NoColorSpace for data maps (bump/roughness). */
export function createLinearDataTexture(
  canvas: HTMLCanvasElement,
  repeatS = false,
  repeatT = repeatS,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = repeatS ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.wrapT = repeatT ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function grayCss(byte: number): string {
  const v = Math.max(0, Math.min(255, Math.round(byte)));
  return `rgb(${v},${v},${v})`;
}

/** Synchronized offscreen builder producing pixel-aligned color (sRGB), bump (linear), and roughness (linear) maps. */
export function createPixelPbrBuilder(width: number, height = width) {
  const color = makeCanvas(width, height);
  const bump = makeCanvas(width, height);
  const rough = makeCanvas(width, height);

  return {
    width,
    height,
    colorCtx: color.ctx,
    bumpCtx: bump.ctx,
    roughCtx: rough.ctx,
    set(x: number, y: number, col: string, bumpByte: number, roughByte: number): void {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      if (ix < 0 || ix >= width || iy < 0 || iy >= height) return;
      color.ctx.fillStyle = col;
      color.ctx.fillRect(ix, iy, 1, 1);
      bump.ctx.fillStyle = grayCss(bumpByte);
      bump.ctx.fillRect(ix, iy, 1, 1);
      rough.ctx.fillStyle = grayCss(roughByte);
      rough.ctx.fillRect(ix, iy, 1, 1);
    },
    fillRect(
      x: number,
      y: number,
      w: number,
      h: number,
      col: string,
      bumpByte: number,
      roughByte: number,
    ): void {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const iw = Math.floor(w);
      const ih = Math.floor(h);
      color.ctx.fillStyle = col;
      color.ctx.fillRect(ix, iy, iw, ih);
      bump.ctx.fillStyle = grayCss(bumpByte);
      bump.ctx.fillRect(ix, iy, iw, ih);
      rough.ctx.fillStyle = grayCss(roughByte);
      rough.ctx.fillRect(ix, iy, iw, ih);
    },
    build(repeatS = true, repeatT = repeatS): PixelPbrMaps {
      const map = createCrispPixelTexture(color.canvas, repeatS);
      map.wrapS = repeatS ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      map.wrapT = repeatT ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      const bumpMap = createLinearDataTexture(bump.canvas, repeatS, repeatT);
      const roughnessMap = createLinearDataTexture(rough.canvas, repeatS, repeatT);
      return {
        map,
        bumpMap,
        roughnessMap,
        dispose() {
          map.dispose();
          bumpMap.dispose();
          roughnessMap.dispose();
        },
      };
    },
  };
}

/** Clone a PixelPbrMaps bundle with identical UV repeats/wrapping while preserving SRGB vs NoColorSpace. */
export function clonePixelPbrMaps(
  base: PixelPbrMaps,
  repeatX: number,
  repeatY: number,
  trackedTextures: THREE.Texture[],
  clampV = false,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const wrapT = clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;

  const cloneOne = (src: THREE.CanvasTexture, isData: boolean): THREE.CanvasTexture => {
    const tex = src.clone();
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = isData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = wrapT;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    trackedTextures.push(tex);
    return tex;
  };

  return {
    map: cloneOne(base.map, false),
    bumpMap: cloneOne(base.bumpMap, true),
    roughnessMap: cloneOne(base.roughnessMap, true),
  };
}

/** Procedural 64x64 transparent sunlit pixel sparkle overlay for daytime rivers & brooks. */
export function createWaterGlintTexture(seed: number): THREE.CanvasTexture {
  const size = 64;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(seed);
  ctx.clearRect(0, 0, size, size);

  // Subtle scattered warm-cream/pale-gold 1px dots & 2-5px horizontal shimmer bars
  for (let i = 0; i < 42; i++) {
    const gx = Math.floor(rand() * size);
    const gy = Math.floor(rand() * size);
    const len = rand() < 0.45 ? 1 : 2 + Math.floor(rand() * 4);
    const bright = rand() < 0.45 ? '#fffae6' : '#fff7d4';
    for (let dx = 0; dx < len; dx++) {
      const wx = (gx + dx) % size;
      px(ctx, wx, gy, dx === 0 || dx === len - 1 ? '#fff7d4' : bright);
    }
  }
  return createCrispPixelTexture(canvas, true);
}

/** Procedural 16x16 pixel-dithered warm-earth contact grounding pad (zero shadow-map cost). */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 16;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edgeDist = Math.min(x, y, size - 1 - x, size - 1 - y);
      if (edgeDist >= 3) {
        px(ctx, x, y, '#241d15');
      } else if (edgeDist === 2) {
        if ((x + y) % 2 === 0 || (x > 2 && x < size - 3 && y > 2 && y < size - 3)) {
          px(ctx, x, y, '#241d15');
        }
      } else if (edgeDist === 1) {
        if ((x + y) % 2 === 0) px(ctx, x, y, '#241d15');
      } else if ((x + y) % 4 === 0 && x > 1 && x < size - 2 && y > 1 && y < size - 2) {
        px(ctx, x, y, '#241d15');
      }
    }
  }
  return createCrispPixelTexture(canvas, false);
}

/** 1. Weathered damp stone brick tile (32x32, seamlessly tileable). */
function buildStoneTile(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(104729);

  // Base weathered stone
  ctx.fillStyle = '#4a4e5c';
  ctx.fillRect(0, 0, size, size);

  const brickRows = 4;
  const rowHeight = size / brickRows;

  // Damp wet blotches clustered per brick
  for (let row = 0; row < brickRows; row++) {
    const y0 = row * rowHeight;
    const offset = row % 2 === 0 ? 0 : 8;
    const vSeams = [offset, (offset + 16) % size];

    // Subtle per-brick brightness variation using palette colors
    for (let b = 0; b < 2; b++) {
      const bxStart = vSeams[b];
      const dampRoll = rand();
      for (let dx = 1; dx < 16; dx++) {
        const x = (bxStart + dx) % size;
        for (let dy = 1; dy < rowHeight; dy++) {
          const y = y0 + dy;
          const nearBottomOrSeam = dy >= rowHeight - 2 || dx === 1 || dx === 15;
          const r = rand();

          if (dampRoll > 0.45 && nearBottomOrSeam && r < 0.45) {
            px(ctx, x, y, '#353845');
          } else if (dy === 1 && dx > 1 && dx < 15 && r < 0.65) {
            // Crisp weathered top-edge highlight
            px(ctx, x, y, '#63697a');
          } else if (r < 0.14) {
            px(ctx, x, y, '#353845');
          } else if (r > 0.89) {
            px(ctx, x, y, '#63697a');
          }
        }
      }

      // Organic damp puddle spots inside brick face
      if (dampRoll > 0.3) {
        const sx = (bxStart + 3 + Math.floor(rand() * 9)) % size;
        const sy = y0 + 2 + Math.floor(rand() * 4);
        const w = 2 + Math.floor(rand() * 3);
        const h = 1 + Math.floor(rand() * 2);
        for (let oy = 0; oy < h; oy++) {
          for (let ox = 0; ox < w; ox++) {
            const tx = (sx + ox) % size;
            const ty = y0 + ((sy - y0 + oy) % (rowHeight - 1)) + 1;
            if (rand() < 0.8) px(ctx, tx, ty, '#353845');
          }
        }
      }
    }

    // Horizontal mortar seam
    for (let x = 0; x < size; x++) {
      px(ctx, x, y0, '#2c2f3a');
    }

    // Staggered vertical mortar seams
    for (const sx of vSeams) {
      for (let dy = 0; dy < rowHeight; dy++) {
        px(ctx, sx, y0 + dy, '#2c2f3a');
      }
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** 2. Dark aged wood planks (32x32, seamlessly tileable). */
function buildWoodPlank(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(229913);

  ctx.fillStyle = '#5c3d2e';
  ctx.fillRect(0, 0, size, size);

  const plankCount = 4;
  const plankHeight = size / plankCount;
  const buttJoints = [7, 21, 13, 27];

  for (let i = 0; i < plankCount; i++) {
    const y0 = i * plankHeight;
    const jointX = buttJoints[i];

    // Horizontal wood grain lines
    for (let y = y0 + 1; y < y0 + plankHeight; y++) {
      const grainY = y - y0;
      for (let x = 0; x < size; x++) {
        if (x === jointX) continue;
        const r = rand();
        if (grainY === 1 && r < 0.58) {
          // Broken upper-edge highlight
          px(ctx, x, y, '#734f3c');
        } else if ((grainY === 3 || grainY === 5) && r < 0.34) {
          px(ctx, x, y, '#3d261c');
        } else if (grainY === 6 && r < 0.22) {
          px(ctx, x, y, '#3d261c');
        } else if (r > 0.92) {
          px(ctx, x, y, '#734f3c');
        } else if (r < 0.08) {
          px(ctx, x, y, '#3d261c');
        }
      }
    }

    // Horizontal plank seam
    for (let x = 0; x < size; x++) {
      px(ctx, x, y0, '#3d261c');
    }

    // Vertical staggered butt joint + subtle nail dots
    for (let y = y0; y < y0 + plankHeight; y++) {
      px(ctx, jointX, y, '#3d261c');
    }
    const nailLeft = (jointX - 2 + size) % size;
    const nailRight = (jointX + 2) % size;
    px(ctx, nailLeft, y0 + 2, '#3d261c');
    px(ctx, nailLeft, y0 + 5, '#3d261c');
    px(ctx, nailRight, y0 + 2, '#3d261c');
    px(ctx, nailRight, y0 + 5, '#3d261c');
  }

  return createCrispPixelTexture(canvas, true);
}

/** 3. Diorama earth & bedrock cross-section (32x32, horizontally tileable). */
function buildEarthCrossSection(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(387419);

  // Organic stepped boundary between upper soil and lower bedrock
  const boundary: number[] = [];
  let current = 13;
  for (let x = 0; x < size; x++) {
    const step = rand();
    if (step < 0.25 && current > 11) current--;
    else if (step > 0.75 && current < 15) current++;
    boundary.push(current);
  }
  // Smooth wrap seam between x=31 and x=0
  boundary[size - 1] = Math.round((boundary[size - 2] + boundary[0]) * 0.5);

  for (let x = 0; x < size; x++) {
    const splitY = boundary[x];
    for (let y = 0; y < size; y++) {
      const r = rand();
      if (y < 2) {
        // Dark overhang lip immediately under platform edge
        px(ctx, x, y, r < 0.75 ? '#211f29' : '#262430');
      } else if (y < splitY) {
        // Upper soil stratum #33303d with pebbles
        if (r < 0.14) px(ctx, x, y, '#262430');
        else if (r > 0.92) px(ctx, x, y, '#4a4e5c');
        else px(ctx, x, y, '#33303d');
      } else if (y === splitY) {
        px(ctx, x, y, r < 0.6 ? '#262430' : '#18161f');
      } else {
        // Lower bedrock stratum #211f29 with strata fissures
        const fissureRow = y === 19 || y === 25 || y === 29;
        if (fissureRow && r < 0.45) {
          px(ctx, x, y, '#18161f');
        } else if (r < 0.12) {
          px(ctx, x, y, '#18161f');
        } else if (r > 0.94) {
          px(ctx, x, y, '#4a4e5c');
        } else if (r > 0.84) {
          px(ctx, x, y, '#33303d');
        } else {
          px(ctx, x, y, '#211f29');
        }
      }
    }
  }

  // Hand-placed small pebble clusters for stronger cutaway storytelling
  const pebbles: Array<[number, number, string]> = [
    [4, 6, '#4a4e5c'],
    [5, 6, '#262430'],
    [12, 8, '#4a4e5c'],
    [22, 5, '#4a4e5c'],
    [27, 9, '#4a4e5c'],
    [8, 21, '#33303d'],
    [9, 21, '#4a4e5c'],
    [19, 24, '#33303d'],
    [28, 17, '#4a4e5c'],
    [15, 27, '#33303d'],
  ];
  for (const [x, y, color] of pebbles) {
    px(ctx, x, y, color);
  }

  return createCrispPixelTexture(canvas, true);
}

/** 4. Warm glowing lattice window (32x32, clamped). */
function buildWindowWarm(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);

  // Outer dark timber frame #2b2420
  ctx.fillStyle = '#2b2420';
  ctx.fillRect(0, 0, size, size);

  // Subtle 1px lit bevel on lower sill lip
  for (let x = 2; x < size - 2; x++) {
    px(ctx, x, size - 3, '#3d2f28');
  }
  // Subtle inner vertical wood trim highlight
  for (let y = 3; y < size - 3; y++) {
    px(ctx, 2, y, '#3d2f28');
  }

  // Glowing interior region inside 3px outer frame
  const innerMin = 3;
  const innerMax = size - 4; // 28
  const centerX = 15.5;
  const centerY = 17.5;

  for (let y = innerMin; y <= innerMax; y++) {
    for (let x = innerMin; x <= innerMax; x++) {
      const dx = (x - centerX) / 13;
      const dy = (y - centerY) / 14;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const checker = (x + y) % 2 === 0;
      const upperFade = y < 9;

      if (dist < 0.44 || (dist < 0.56 && checker)) {
        px(ctx, x, y, '#fff0c2');
      } else if (dist < 0.88 && !(upperFade && dist > 0.72 && !checker)) {
        px(ctx, x, y, '#ffaa44');
      } else if (dist < 1.05 && checker) {
        px(ctx, x, y, '#ffaa44');
      } else {
        px(ctx, x, y, '#d9822b');
      }
    }
  }

  // Crisp 2px lattice mullion cross-bars (3x2 panes)
  ctx.fillStyle = '#2b2420';
  // Vertical center dividers (2px each at x=10..11 and x=20..21)
  ctx.fillRect(10, innerMin, 2, innerMax - innerMin + 1);
  ctx.fillRect(20, innerMin, 2, innerMax - innerMin + 1);
  // Horizontal divider (2px at y=15..16)
  ctx.fillRect(innerMin, 15, innerMax - innerMin + 1, 2);

  // Subtle warm rim catch-light pixel inside mullions
  ctx.fillStyle = '#5c3d2e';
  ctx.fillRect(innerMin, 14, 7, 1);
  ctx.fillRect(12, 14, 8, 1);
  ctx.fillRect(22, 14, 7, 1);

  return createCrispPixelTexture(canvas, false);
}

/** Crushed railway ballast gravel (32x32, tileable). */
function buildBallast(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(611953);

  const palette = ['#1f1e27', '#2c2b36', '#2c2b36', '#373543', '#373543', '#4a4e5c'];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const color = palette[Math.floor(rand() * palette.length)];
      px(ctx, x, y, color);
    }
  }

  // Scatter slightly larger 2x1 stone chips for chunky pixel legibility
  for (let i = 0; i < 42; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const color = rand() > 0.4 ? '#373543' : '#4a4e5c';
    px(ctx, x, y, color);
    px(ctx, (x + 1) % size, y, color);
    if (rand() > 0.5) px(ctx, x, (y + 1) % size, '#1f1e27');
  }

  return createCrispPixelTexture(canvas, true);
}

/** Retro enamel station sign faceplate (64x32, clamped). */
function buildSignFace(): THREE.CanvasTexture {
  const w = 64;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);

  // Outer dark bezel
  ctx.fillStyle = '#2b2420';
  ctx.fillRect(0, 0, w, h);

  // Aged ivory enamel face
  ctx.fillStyle = '#d9d0be';
  ctx.fillRect(2, 2, w - 4, h - 4);

  // Dark slate top and bottom trim stripes
  ctx.fillStyle = '#2c2f3a';
  ctx.fillRect(2, 2, w - 4, 4);
  ctx.fillRect(2, h - 6, w - 4, 4);

  // Subtle amber railway stripe bar across lower half
  ctx.fillStyle = '#d98a36';
  ctx.fillRect(4, h - 9, w - 8, 2);

  // Aged dust/corner pixels on enamel
  ctx.fillStyle = '#bfb49f';
  const scuffs: Array<[number, number]> = [
    [3, 7],
    [4, 7],
    [60, 7],
    [59, 8],
    [3, 21],
    [60, 21],
    [16, 8],
    [48, 20],
  ];
  for (const [x, y] of scuffs) {
    px(ctx, x, y, '#bfb49f');
  }

  // Stylized pixel-art station glyphs (abstract balanced railway kanji-like strokes)
  ctx.fillStyle = '#252830';
  const drawGlyph = (ox: number, oy: number, pattern: string[]) => {
    for (let r = 0; r < pattern.length; r++) {
      for (let c = 0; c < pattern[r].length; c++) {
        if (pattern[r][c] === '#') {
          px(ctx, ox + c, oy + r, '#252830');
        }
      }
    }
  };

  // Glyph 1: 失 (compact 7x9)
  drawGlyph(10, 10, [
    '...#...',
    '.#.###.',
    '.#.#...',
    '#######',
    '...#...',
    '#######',
    '..#.#..',
    '.#...#.',
    '#.....#',
  ]);
  // Glyph 2: 焦
  drawGlyph(22, 10, [
    '.#.###.',
    '##.#...',
    '.#####.',
    '.#.#...',
    '.#####.',
    '.#.#...',
    '.#####.',
    '.......',
    '#.#.#.#',
  ]);
  // Glyph 3: 站
  drawGlyph(35, 10, [
    '.#..#..',
    '###.#..',
    '...####',
    '#.#.#..',
    '.#..#..',
    '.#..###',
    '###.#.#',
    '#...#.#',
    '...####',
  ]);
  // Glyph 4: 台
  drawGlyph(47, 10, [
    '...#...',
    '..#.#..',
    '.#...#.',
    '######.',
    '.......',
    '.#####.',
    '.#...#.',
    '.#...#.',
    '.#####.',
  ]);

  // Small directional arrow dot on amber line
  ctx.fillStyle = '#252830';
  ctx.fillRect(54, h - 9, 4, 2);

  return createCrispPixelTexture(canvas, false);
}

/** 5. Observer pixel standee sprite (24x32 transparent, NearestFilter). */
function buildObserverSprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#161a24', // crisp silhouette outline
    h: '#252029', // dark hair
    H: '#3b3545', // hair highlight
    s: '#ebd0b4', // warm skin
    S: '#cfa987', // skin shadow
    e: '#181b26', // eyes
    f: '#e8c89e', // warm beige scarf base
    F: '#f5dfc0', // scarf highlight
    d: '#c4a074', // scarf shade / coat belt
    c: '#2c3548', // deep blue-grey trench coat
    C: '#1e2536', // trench coat shadow
    l: '#43506b', // trench coat rim highlight
    b: '#d4a85e', // brass buttons
    p: '#202636', // trousers
    k: '#1d212c', // dark boots
  };

  // Slight 3/4 stance facing right so the scarf tail trails clearly to the left
  const rows: string[] = [
    '........................',
    '.........oooooo.........',
    '.......oohHHHHhoo.......',
    '......ohHhhhhhhHho......',
    '.....ohhHHhhhhhhHho.....',
    '.....ohhhhhhhhhhhho.....',
    '.....ohhhshhshhhhho.....',
    '.....ohhsssssssssho.....',
    '......ohssessessho......',
    '......ohssessessho......',
    '......ohSsssssssSo......',
    '.......ooSssssSoo.......',
    '....oo..oFFFFFFoo.......',
    '...oFfoooFFfffffdo......',
    '..oFffdfFffffffffdo.....',
    '..odddoocFFfffffdco.....',
    '...ooo.oCCcFFffclco.....',
    '......oCCcccddfclcco....',
    '......oCclccbbccclco....',
    '.....oCCcclccccclccco...',
    '.....oCccclcbcccclcco...',
    '.....oCccclccccclccco...',
    '.....oCCccodddoccCcco...',
    '.....ooCccccccccclcoo...',
    '......oCccCccccclcco....',
    '......oCccCcoccclcco....',
    '......oCCcCo.oCclcco....',
    '.......oooo...ooooo.....',
    '........opoo..oopo......',
    '........opoo..oopo......',
    '.......okkkko.okkkko....',
    '.......oooooo.oooooo....',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (color) {
        px(ctx, x, y, color);
      }
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  // Allow clean horizontal UV flip (repeat.x = -1, offset.x = 1)
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp pixelated ground destination ripple (24x24 transparent). */
function buildWalkRipple(): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const cx = 11.5;
  const cy = 11.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist >= 8.3 && dist <= 9.6) {
        px(ctx, x, y, (x + y) % 2 === 0 ? '#fff2d6' : '#ffd996');
      } else if (dist >= 4.4 && dist <= 5.2 && (x === 11 || x === 12 || y === 11 || y === 12)) {
        px(ctx, x, y, '#fff2d6');
      }
    }
  }

  return createCrispPixelTexture(canvas, false);
}

/** Restrained pixelated diamond ground rune for unfocused anomaly anchor (24x24 transparent). */
function buildAnomalyRune(): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const cx = 11.5;
  const cy = 11.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const manhattan = Math.abs(x - cx) + Math.abs(y - cy);
      if (manhattan >= 9.0 && manhattan <= 10.2) {
        px(ctx, x, y, (x + y) % 2 === 0 ? '#ffd996' : '#7cc9de');
      } else if (manhattan >= 4.8 && manhattan <= 6.0) {
        px(ctx, x, y, '#7cc9de');
      } else if (manhattan <= 1.5) {
        px(ctx, x, y, '#ffd996');
      }
    }
  }

  return createCrispPixelTexture(canvas, false);
}

/** 6. Pusher ("行者") pixel standee sprite (24x32 transparent, warm brown cloak + lantern staff). */
function buildPusherSprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#161a24',
    c: '#6e4730',
    C: '#4a2d1d',
    l: '#8f6246',
    f: '#d6be9b',
    F: '#ead9be',
    s: '#e6c8ab',
    e: '#181b26',
    w: '#5c3b28',
    g: '#ffba52',
    G: '#fff0c2',
    k: '#1d212c',
  };

  const rows: string[] = [
    '........................',
    '........ooooooo.........',
    '......ooffFFFffoo.......',
    '.....ofFFcccccFFfo......',
    '....ofFclccccccCFfo.....',
    '....ofccCccccccCCfo.....',
    '....ofcCossossocCfo..oo.',
    '....ofcCssssesscCfo.ogGo',
    '....ofcCssssesscCfo.oGgo',
    '.....ocCssssssscCo...oo.',
    '......ooFsssssFoo...ow..',
    '.....ooFFFFfFFFFoo..ow..',
    '....oFFfFFfffFFFFfo.ow..',
    '...oFlcccFFfffccClo.ow..',
    '...oCclcccccccccCco.ow..',
    '..oCCclcccccccccCcoow...',
    '..oCcclccccccccCccsoo...',
    '..oCcCclccccccCccCCow...',
    '..oCccClcccccCccccow....',
    '..oCcccCccccCcccccow....',
    '..oCcccCccccCcccccow....',
    '...oCcCclcccCcccCco.....',
    '...oCccClcccCcccCco.....',
    '...oCCccCcccCccCCco.....',
    '....oCccCcccCccCco......',
    '....oCccCo.oCccCco......',
    '....oCCcCo.oCcCCco......',
    '.....oooo...ooooo.......',
    '......okoo..ooko........',
    '......okoo..ooko........',
    '.....okkkko.okkkko......',
    '.....oooooo.oooooo......',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 7. Misplaced Anomaly ("徘徊空风衣") pixel standee sprite (24x32, empty beige/khaki trench coat). */
function buildEnemySprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#1e1a18', // warm charcoal outline
    k: '#c8b89a', // old beige/khaki coat base
    K: '#e0d3ba', // shoulder/lapel highlight
    s: '#9c8a6e', // fabric fold mid-shadow
    S: '#73634c', // deep fold / under-collar shade
    v: '#262122', // hollow dark collar opening (empty & ownerless)
    b: '#594938', // belt leather & horn buttons
    g: '#c9a66b', // tarnished brass belt buckle
  };

  const rows: string[] = [
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........oooooooo........',
    '.......oKkvvvvkKo.......',
    '......oKksvvvvskKo......',
    '......oKSsvvvvsSKo......',
    '.....ooKksSvvSskKoo.....',
    '....oKKkksSvvSskkKKo....',
    '...oKkkkKkssSkKkkkkKo...',
    '...oKkkKkksbSskKkkkKo...',
    '...oKksKkkksskkkKsKKo...',
    '..oKksokkkbsskKkkosKko..',
    '..oKksokkkksskkkkosKko..',
    '..oKksokkkbsskKkkosKko..',
    '..okksokkkksskkkkoskko..',
    '..oksoobbbggbbbbbbsoko..',
    '..oksoosbSbbbsbSssboko..',
    '..ossookkkssSkkkksboko..',
    '..ovsookkkksskkkkosovo..',
    '...oo.okksKssKksko.oo...',
    '......okksksskksko......',
    '......okksSssSksko......',
    '......okksksskksko......',
    '......okksSooSssko......',
    '......ossSo..oSsso......',
    '......oSSo....oSSo......',
    '.......oo......oo.......',
    '........................',
    '........................',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 8. Glitching mimicked rift tile overlay (32x32 transparent, cyan/violet chromatic aberration). */
function buildRiftGlitchTex(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);
  const rand = createRng(774129);

  // Fractured dark diagonal void seam
  for (let y = 2; y < size - 2; y++) {
    const center = 15.5 + Math.sin(y * 0.42) * 4.5;
    const halfWidth = 2.6 + Math.abs(Math.sin(y * 0.31)) * 3.4;
    for (let x = 2; x < size - 2; x++) {
      const d = x - center;
      if (Math.abs(d) < halfWidth) {
        px(ctx, x, y, rand() < 0.25 ? '#261d38' : '#14111f');
      } else if (d >= -halfWidth - 1.5 && d <= -halfWidth) {
        px(ctx, x, y, '#7cc9de'); // cool cyan chromatic edge
      } else if (d >= halfWidth && d <= halfWidth + 1.5) {
        px(ctx, x, y, '#9b74c7'); // twilight violet chromatic edge
      }
    }
  }

  // Horizontal misaligned scanline shards
  const scanRows = [5, 11, 16, 22, 27];
  for (const sy of scanRows) {
    const shift = Math.floor(rand() * 8) - 4;
    const len = 10 + Math.floor(rand() * 10);
    const startX = Math.max(1, Math.min(size - len - 1, 11 + shift));
    const col = sy % 2 === 0 ? '#7cc9de' : '#8a6ab8';
    for (let i = 0; i < len; i++) {
      if (rand() < 0.72) px(ctx, startX + i, sy, col);
    }
  }

  // Subtle corner fracture brackets
  ctx.fillStyle = '#8a6ab8';
  ctx.fillRect(2, 2, 5, 1);
  ctx.fillRect(2, 2, 1, 5);
  ctx.fillRect(25, 29, 5, 1);
  ctx.fillRect(29, 25, 1, 5);
  ctx.fillStyle = '#7cc9de';
  ctx.fillRect(25, 2, 5, 1);
  ctx.fillRect(29, 2, 1, 5);
  ctx.fillRect(2, 29, 5, 1);
  ctx.fillRect(2, 25, 1, 5);

  return createCrispPixelTexture(canvas, false);
}

/** 9. Restored warm ivory-stone lucid bridge slab (32x32 opaque). */
function buildLucidBridgeTex(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(991237);

  ctx.fillStyle = '#8c7d6b';
  ctx.fillRect(0, 0, size, size);

  // Inner carved warm ivory stone slab
  ctx.fillStyle = '#c9baa2';
  ctx.fillRect(2, 2, size - 4, size - 4);

  // Soft pixel grain & upper highlights
  for (let y = 3; y < size - 3; y++) {
    for (let x = 3; x < size - 3; x++) {
      const r = rand();
      if (y === 3 || x === 3) {
        px(ctx, x, y, '#e8dcc8');
      } else if (y === size - 4 || x === size - 4) {
        px(ctx, x, y, '#a89882');
      } else if (r < 0.12) {
        px(ctx, x, y, '#b8a890');
      } else if (r > 0.88) {
        px(ctx, x, y, '#e2d4be');
      }
    }
  }

  // Restrained warm gold corner inlays & faint center seam
  const inlays: Array<[number, number]> = [
    [4, 4],
    [5, 4],
    [4, 5],
    [27, 4],
    [26, 4],
    [27, 5],
    [4, 27],
    [5, 27],
    [4, 26],
    [27, 27],
    [26, 27],
    [27, 26],
  ];
  for (const [x, y] of inlays) px(ctx, x, y, '#e6b974');

  ctx.fillStyle = '#e6b974';
  ctx.fillRect(15, 14, 2, 4);
  ctx.fillRect(14, 15, 4, 2);

  return createCrispPixelTexture(canvas, false);
}

/** 10. Misplaced Anomaly ("倒走落地钟") pixel standee (24x32, walnut grandfather clock + brass pendulum). */
function buildAnchorEnemySprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#16100e', // deep espresso outline
    w: '#4a2e1f', // walnut wood base
    W: '#694531', // walnut highlight molding
    d: '#2c1a11', // deep walnut shadow
    f: '#f2ead8', // warm ivory clock dial
    F: '#d4c6ab', // clock dial inner bezel shade
    k: '#1c181a', // dark clock hands & tick marks
    g: '#e5c16c', // antique gold pendulum & accents
    G: '#fff0b8', // gold glint highlight
    v: '#1e212b', // dark glass cabinet interior
    s: '#4c556b', // glass window specular glint
  };

  // Every row strictly 24 chars, >=2 transparent pixels on left/right edges
  const rows: string[] = [
    '........................',
    '...........oo...........',
    '..........ogGo..........',
    '........oooWWooo........',
    '......ooWWwwwwWWoo......',
    '.....oWwwddddddwwWo.....',
    '.....oWwddFFFFddwWo.....',
    '.....oWwdFfkkffFdwWo....',
    '.....oWwdffkfffkdwWo....',
    '.....oWwdkffkkffdwWo....',
    '.....oWwdffkffffdwWo....',
    '.....oWwdFfffffFdwWo....',
    '.....oWwddFFFFddwWo.....',
    '....ooWWwwwwwwwwWWoo....',
    '....oWdddggggggdddWo....',
    '.....oWwddvvvvddwWo.....',
    '.....oWwdvsggvvdwWo.....',
    '.....oWwdsvvgvvdwWo.....',
    '.....oWwdvvvgvvdwWo.....',
    '.....oWwdvvvgvvdwWo.....',
    '.....oWwdvvgGgvvdwWo....',
    '.....oWwdvvgGgvvdwWo....',
    '.....oWwdvvgggvvdwWo....',
    '.....oWwdvvvvvsvdwWo....',
    '.....oWwddvvvvddwWo.....',
    '.....oWwwddddddwwWo.....',
    '....oWWwwwwwwwwwwWWo....',
    '....oWwdWWWWWWWWdwWo....',
    '...oWwwddddddddddwwWo...',
    '...oWwwwwwwwwwwwwwwWo...',
    '...oddddddddddddddddo...',
    '...oooooooooooooooooo...',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 11. Misplaced Anomaly ("晴空滴雨伞") pixel standee (24x32, open indigo umbrella + glowing cyan raindrops). */
function buildWeaverEnemySprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#121926', // crisp dark navy outline
    u: '#284664', // indigo canopy midtone
    U: '#1b2f45', // deep indigo shadow fold
    h: '#4b749c', // wet canopy highlight
    H: '#7da6cc', // wet specular sheen
    r: '#162436', // canopy rib seam
    w: '#6e4730', // vintage wooden shaft & curved hook
    W: '#966547', // wood edge highlight
    g: '#d4ad63', // brass ferrule & runner collar
    d: '#8ee6ff', // glowing pale-cyan raindrop
    D: '#e4fbff', // raindrop bright specular pixel
  };

  // Hovering open umbrella with 4 pale-cyan glowing raindrops beneath
  const rows: string[] = [
    '........................',
    '...........oo...........',
    '..........oggo..........',
    '........oooUUooo........',
    '......ooHhhruuuUoo......',
    '.....oHhhhuuruuuuUo.....',
    '....oHhuuuurruuuuuUo....',
    '...oHhuuuurruuuuruuUo...',
    '..oHhuuuurruuuuuuruUUo..',
    '..ohuuuuurruuuuuuruUUo..',
    '..ouuuuuurruuuuuuruUUo..',
    '..oUUUUUUrUUUUUUUrUUUo..',
    '..oooUUooogggoooUUooo...',
    '.....oo...oWwo...oo.....',
    '..........oWwo..........',
    '....d.....oWwo....d.....',
    '...dDd....oWwo...dDd....',
    '....d.....oWwo....d.....',
    '..........oWwo..........',
    '.......d..oWwo..........',
    '......dDd.oWwo......d...',
    '.......d..oWwo.....dDd..',
    '..........oWwo......d...',
    '..........oWwo..........',
    '..........oWwo..oo......',
    '..........oWwo.oWwo.....',
    '..........oWwooWwo......',
    '...........oWWWWo.......',
    '............oooo........',
    '........................',
    '........................',
    '........................',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 12. Misplaced Anomaly ("错焦放映机") pixel standee (24x32, vintage film projector on metal tripod + glowing crimson lens). */
function buildSniperEnemySprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#12151c', // crisp dark outline
    m: '#3a404a', // slate-grey metal body & tripod
    M: '#5c6678', // metal highlight bevel
    d: '#232730', // deep chassis shadow
    f: '#191c24', // dark film reel interior
    s: '#8793a8', // metallic reel hub & spokes
    b: '#b88f54', // brass lens collar
    r: '#ff5b4d', // glowing crimson-orange out-of-focus lens light
    R: '#ffd9b3', // bright lens center glare
  };

  // Every row strictly 24 chars, >=2 transparent pixels on left/right edges
  const rows: string[] = [
    '........................',
    '........................',
    '.....ooooo..............',
    '....oMfffMo.............',
    '...oMfsfsfMo..oooo......',
    '...oMffsfMMo.oMffMo.....',
    '...oMfsfsfMooMfsfMo.....',
    '...oMfffffMo.oMffMo.....',
    '....oMfffMo...oooo......',
    '.....ooMMooooMMoo.......',
    '....oMMMMMMMMMMMo.......',
    '....oMmmmmmmmmmMoooboo..',
    '....oMmddMMddmmMobbrro..',
    '....oMmddssddmmMobbrRo..',
    '....oMmddddddmmMobbrRo..',
    '....oMmmmmmmmmmMobbrro..',
    '....oMdddddddddMoooboo..',
    '.....oooooooooooo.......',
    '........oMmo............',
    '........oMmo............',
    '.......oMoMmo...........',
    '.......oMoMmo...........',
    '......oMo.oMmo..........',
    '......oMo.oMoMo.........',
    '.....oMo..oMo.oMo.......',
    '.....oMo..oMo.oMo.......',
    '....oMo...oMo..oMo......',
    '....oMo...oMo..oMo......',
    '...oMo....oMo...oMo.....',
    '...oMo....oMo...oMo.....',
    '...odo....odo...odo.....',
    '...ooo....ooo...ooo.....',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 13. Dream Persona ("末班列车员") pixel standee (24x32, navy double-breasted uniform, gold peaked cap, amber signal lantern). */
function buildConductorSprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#121621', // crisp silhouette outline
    n: '#23395b', // deep sea-navy double-breasted uniform
    N: '#17253d', // uniform shadow
    l: '#365480', // uniform highlight lapel
    g: '#e5b85b', // gold cap trim & brass buttons
    G: '#fff0b8', // bright gold glint
    b: '#141d2e', // dark cap visor brim
    w: '#f0f2f5', // crisp white collar shirt
    h: '#231f28', // dark hair peeking under cap
    s: '#ebd0b4', // warm skin
    S: '#cfa987', // skin shadow
    e: '#181b26', // eyes
    a: '#f2b84b', // amber signal lantern glass
    A: '#fff2c2', // lantern bright core
    r: '#b88f54', // brass lantern frame / handle
    k: '#1a1e29', // dark trousers & boots
  };

  // Every row strictly 24 chars, cols 0..1 and 22..23 all '.'
  const rows: string[] = [
    '........................',
    '.......oooooooooo.......',
    '......onnnllllnnno......',
    '.....onnnnnGGnnnnno.....',
    '.....onnnnnGGnnnnno.....',
    '.....oggggggggggggo.....',
    '....oobbbbbbbbbbbboo....',
    '.....oohhhhhhhhhoo......',
    '.....oohssssssshoo......',
    '......osessesssso.......',
    '......osessesssso.......',
    '......oSsssssssSo.......',
    '.......ooSsssSoo........',
    '......onowwwwwoNo.......',
    '.....onNnwgggwNNo.......',
    '....onnnNngngNnnno......',
    '...onllnngnnngnllno.oo..',
    '...onllNngnnngnllNorro..',
    '...oNnnNngnnngnNnnoaAo..',
    '...oNnnNngnnngnNnnoAAo..',
    '...oNnnNngggngnNnsoaro..',
    '...oNnnNnnNNnnNnnNo.oo..',
    '....oNNnNnnnnNnnNo......',
    '....oNNnNngngNnnNo......',
    '....oNNnNnnnnNnnNo......',
    '.....oNnNnnnnNnNo.......',
    '.....oNNNo..oNNNo.......',
    '......oNo....oNo........',
    '......oko....oko........',
    '......oko....oko........',
    '.....okkko..okkko.......',
    '.....ooooo..ooooo.......',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 14. Dream Persona ("星象司书") pixel standee (24x32, pine-emerald capelet, pale gold hair, beret, cyan star-chart scroll). */
function buildAstralLibrarianSprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#141a1a', // crisp dark outline
    b: '#1f362f', // dark beret base
    B: '#325449', // beret highlight fold
    g: '#e5c16c', // brass star badge, clasp & scroll caps
    h: '#e8d29d', // pale golden long hair
    H: '#f7ecc9', // hair highlight sheen
    d: '#bfa46b', // hair shade
    s: '#f0d7be', // warm fair skin
    S: '#d1b092', // skin shadow
    e: '#212b2a', // eyes
    c: '#2b5848', // pine-emerald short capelet
    C: '#1c3b30', // capelet shadow fold
    l: '#3f7864', // capelet rim highlight
    p: '#22302d', // dark pleated skirt / sleeves
    P: '#172220', // skirt shadow
    q: '#8ee6ff', // cyan glowing star-chart scroll
    Q: '#e4fbff', // scroll bright starlight core
    k: '#231f24', // dark boots
  };

  // Every row strictly 24 chars, cols 0..1 and 22..23 all '.'
  const rows: string[] = [
    '........................',
    '........oooooooo........',
    '......ooBBBBBBBboo......',
    '.....oBBbbbgbbbbbo......',
    '.....obbbbbbbbbbbbo.....',
    '.....oohHHHHHHHhoo......',
    '....ohHhHhhhhhhHhho.....',
    '....ohHhhssssshhhho.....',
    '....ohhhssessesshho.....',
    '....ohdhssessesshdo.....',
    '....ohdhSsssssssSdo.....',
    '....ohddooSsssSoddo.....',
    '....ohddolllglloddo.....',
    '...ohdoolccccccclodo....',
    '...ohdocclccccccllco....',
    '...oodocclcccccclccCo...',
    '....oocclccgoooooCCco...',
    '....oCcclccogqqqgoCco...',
    '....oCCclccogqQqgoCco...',
    '....oCCcCccogQQqgosCo...',
    '.....oCCcCCogqqqgoCo....',
    '.....oCCoooogooooCCo....',
    '......oppPPPPPPpppo.....',
    '......opPppPPppPPpo.....',
    '......opPppPPppPPpo.....',
    '......opPppPPppPPpo.....',
    '......oPPppPPppPPPo.....',
    '.......ooooooooooo......',
    '........oko...oko.......',
    '........oko...oko.......',
    '.......okkko.okkko......',
    '.......ooooo.ooooo......',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Boss Phase 1 standee: intact walnut tri-fold standing mirror (24x32, >=2px L/R margins). */
function buildBossMirrorSprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  const palette: Record<string, string> = {
    '.': '',
    o: '#2b1910', // dark walnut outline / hinge
    w: '#4a2e1f', // walnut body
    W: '#6e4832', // walnut highlight
    g: '#b58d3d', // antique gold shadow
    G: '#e5c16c', // antique gold highlight
    d: '#5c7c92', // deep silver-blue glass
    b: '#7ea4bc', // mid silver-blue glass
    B: '#b8d8e8', // bright silver-blue glass
    s: '#e8f6ff', // diagonal specular shine
  };

  const rows = [
    '........................',
    '...........GG...........',
    '..........gGGg..........',
    '.........ooWWoo.........',
    '.......ooWWggWWoo.......',
    '......oWWwWWWWwWWo......',
    '..oooowWwoGGGGowWwoooo..',
    '..oWwoowwowBBwowwoowWo..',
    '..owwoobowBssBwoobowwo..',
    '..owboobowssBBwoobobwo..',
    '..owbBsoowsBBswoosBbwo..',
    '..owBsbowsBBbdwoobsBwo..',
    '..owbbbowsBbbdowobbbwo..',
    '..owbbbowBBbbdowobbbwo..',
    '..owbbdowBbbbdowobdbwo..',
    '..owbbdowBbsbdowobdbwo..',
    '..owdbdowbbssdowoddbwo..',
    '..owdbdowbsBbdowoddbwo..',
    '..owdbdowBbbbdowoddbwo..',
    '..owdbdowbbBbdowoddbwo..',
    '..owdbdowbbdBdowoddbwo..',
    '..owddwowbdddowowddowo..',
    '..oWWwoowWwwwwWwoowWWo..',
    '..oooowWooggggooWwoooo..',
    '......oWWwwwwwwWWo......',
    '......oooooooooooo......',
    '.......oWo....oWo.......',
    '.......oWo....oWo.......',
    '......owWwo..owWwo......',
    '.....oWWwwwoowwwWWo.....',
    '.....oooooooooooooo.....',
    '........................',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Boss Phase 2 standee: cracked tri-fold mirror with pale violet & warm gold shards (24x32, >=2px L/R margins). */
function buildBossMirrorCrackedSprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  const palette: Record<string, string> = {
    '.': '',
    o: '#2b1910', // dark walnut outline / hinge
    w: '#4a2e1f', // walnut body
    W: '#6e4832', // walnut highlight
    g: '#b58d3d', // antique gold shadow
    G: '#f2c46d', // warm gold refractive highlight
    d: '#4f5d78', // shadowed cracked glass
    b: '#7c8fb0', // muted steel-blue glass
    B: '#b4c9e0', // pale glass shard
    k: '#1c1624', // sharp dark fracture crack
    v: '#a674d6', // violet refraction
    V: '#d9a7ff', // bright pale violet shard
  };

  const rows = [
    '........................',
    '...........GG...........',
    '..........gVGg..........',
    '.........ooWWoo.........',
    '.......ooWWggWWoo.......',
    '......oWWwWWWWwWWo......',
    '..oooowWwoGvGgowWwoooo..',
    '..oWwoowwowkkwowwoowWo..',
    '..owwoobowVkBVwoobowwo..',
    '..owkBobowkGVkwoobkBwo..',
    '..owVkBowbBkkvwoobBkwo..',
    '..owbkbobBVkGdwoobkVwo..',
    '..owbbkobBVkkdowokbbwo..',
    '..owkkkowkkVvdowkGbbwo..',
    '..owbbdowBkGkdkwkbbbwo..',
    '..owVbdowGkVkbkkobdbwo..',
    '..owdbdowkkvvVkwoddbwo..',
    '..owkGdowBkkBkkwodGkwo..',
    '..owdkdowGkVkkbwokdkwo..',
    '..owdbdowbkBkkGwoddkwo..',
    '..owdbdowbkdVGkwoddvwo..',
    '..owddwowkdddowowddowo..',
    '..oWWwoowWwwwwWwoowWWo..',
    '..oooowWooggggooWwoooo..',
    '......oWWwwwwwwWWo......',
    '......oooooooooooo......',
    '.......oWo....oWo.......',
    '.......oWo....oWo.......',
    '......owWwo..owWwo......',
    '.....oWWwwwoowwwWWo.....',
    '.....oooooooooooooo.....',
    '........................',
  ];

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) px(ctx, x, y, color);
    }
  }

  const tex = createCrispPixelTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Convert a CanvasTexture's backing canvas into a PNG data URL for DOM pixel avatars. */
export function textureToDataUrl(tex: THREE.CanvasTexture): string {
  const img = tex.image as HTMLCanvasElement | undefined;
  if (img && typeof img.toDataURL === 'function') {
    return img.toDataURL('image/png');
  }
  return '';
}

export function generatePixelTextures(): PixelTextures {
  const stoneTile = buildStoneTile();
  const woodPlank = buildWoodPlank();
  const earthCrossSection = buildEarthCrossSection();
  const windowWarm = buildWindowWarm();
  const ballast = buildBallast();
  const signFace = buildSignFace();
  const observerSprite = buildObserverSprite();
  const pusherSprite = buildPusherSprite();
  const conductorSprite = buildConductorSprite();
  const astralLibrarianSprite = buildAstralLibrarianSprite();
  const enemySprite = buildEnemySprite();
  const anchorEnemySprite = buildAnchorEnemySprite();
  const weaverEnemySprite = buildWeaverEnemySprite();
  const sniperEnemySprite = buildSniperEnemySprite();
  const bossMirrorSprite = buildBossMirrorSprite();
  const bossMirrorCrackedSprite = buildBossMirrorCrackedSprite();
  const riftGlitchTex = buildRiftGlitchTex();
  const lucidBridgeTex = buildLucidBridgeTex();
  const walkRipple = buildWalkRipple();
  const anomalyRune = buildAnomalyRune();

  return {
    stoneTile,
    woodPlank,
    earthCrossSection,
    windowWarm,
    ballast,
    signFace,
    observerSprite,
    pusherSprite,
    conductorSprite,
    astralLibrarianSprite,
    enemySprite,
    anchorEnemySprite,
    weaverEnemySprite,
    sniperEnemySprite,
    bossMirrorSprite,
    bossMirrorCrackedSprite,
    riftGlitchTex,
    lucidBridgeTex,
    walkRipple,
    anomalyRune,
    dispose() {
      stoneTile.dispose();
      woodPlank.dispose();
      earthCrossSection.dispose();
      windowWarm.dispose();
      ballast.dispose();
      signFace.dispose();
      observerSprite.dispose();
      pusherSprite.dispose();
      conductorSprite.dispose();
      astralLibrarianSprite.dispose();
      enemySprite.dispose();
      anchorEnemySprite.dispose();
      weaverEnemySprite.dispose();
      sniperEnemySprite.dispose();
      bossMirrorSprite.dispose();
      bossMirrorCrackedSprite.dispose();
      riftGlitchTex.dispose();
      lucidBridgeTex.dispose();
      walkRipple.dispose();
      anomalyRune.dispose();
    },
  };
}
