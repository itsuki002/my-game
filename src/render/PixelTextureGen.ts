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
  enemySprite: THREE.CanvasTexture;
  anchorEnemySprite: THREE.CanvasTexture;
  weaverEnemySprite: THREE.CanvasTexture;
  sniperEnemySprite: THREE.CanvasTexture;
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

/** 7. Enemy ("执念体") pixel standee sprite (24x32 transparent, dark violet-black + crimson eyes). */
function buildEnemySprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#120e1b',
    b: '#221933',
    B: '#161124',
    v: '#3d2c59',
    V: '#533f75',
    r: '#e04f5f',
    R: '#ff8a95',
  };

  const rows: string[] = [
    '........................',
    '.........oooooo.........',
    '.......ooVvvvvVoo.......',
    '......oVvbbbbbvvVo......',
    '.....oVbBBBBBBbbvVo.....',
    '....oVbBBBBBBBBBbvVo....',
    '....oVbBBBBBBBBBBbvo....',
    '....oVbBBrrBBrrBBbvo....',
    '....oVbBBrRBBrrBBbvo....',
    '.....oVbbBBBBBBbbvo.....',
    '.....oVbBBBBBBBBbvo.....',
    '....oVvvbbBBBBbbvvVo....',
    '...oVvbvBBBBBBBBvbvVo...',
    '...oVbvvBBBBBBBBvvvVo...',
    '..oVbbvvBBbbbbBBvvbbVo..',
    '..oVbBvBBbvvvvbbBBvbVo..',
    '..oVbbvBBbvvvvbbBBvbVo..',
    '..oVbbvBBbBBBBbbBBvbVo..',
    '...obBvBBbBBBBbbBBvbo...',
    '...oVbvBBbbbbbbbBvbVo...',
    '...oVbbBBBBBBBBBBbbVo...',
    '....oVbBBBBvvBBBBbVo....',
    '....oVbBBBBvvBBBBbVo....',
    '....oVbBBBvvbbBBBbVo....',
    '....obvBBBvvbbBBBvoo....',
    '....oBovBBvobvBBvoBo....',
    '...oBo.oBvo.ovBo.oBo....',
    '...oo..oBo...oBo..oo....',
    '.......oBo...oBo........',
    '.......oBo...oBo........',
    '......obbo...obbo.......',
    '......oooo...oooo.......',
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

/** 10. Anchor Enemy ("重锚体") pixel standee (24x32, dark iron heavy cloak + pauldrons + gold trim). */
function buildAnchorEnemySprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#0f121a',
    c: '#282c38', // heavy iron cloak
    C: '#1b1e28', // cloak deep shadow
    a: '#3a4252', // armored steel pauldron / plate
    A: '#5d687d', // steel bevel highlight
    g: '#b38b47', // antique gold trim
    G: '#d4ad63', // gold highlight
    r: '#e04f5f', // dim crimson visor slit
    R: '#ff8a95',
  };

  // Every row strictly 24 chars, >=2 transparent pixels on left/right edges
  const rows: string[] = [
    '........................',
    '........................',
    '........oooooooo........',
    '.......oaaAAAAaao.......',
    '......oaAaaaaaaAao......',
    '......oaacCCCCcaao......',
    '......oacCCCCCCcao......',
    '......oacCrrrrCcao......',
    '......oacCrRRrCcao......',
    '......oacCCCCCCcao......',
    '....oo.oacCCCCcao.oo....',
    '...oAAooogGGGGgoooAAo...',
    '..oAaaAaoaaGGaaaoAaaAo..',
    '..oAaaaaocaggacooaaaaAo.',
    '..oaAAaaoccGGccooaAAaao.',
    '..oaaaAaoacAAcaoaaAAaao.',
    '..oCcaaaocCggCcoaaacCco.',
    '..oCCcaaoaCGGcaoaaacCCo.',
    '..oCCcCcoCCggCCocCcCCCo.',
    '..oCCcCcoCCggCCocCcCCCo.',
    '...oCCcCoCCCCCCoCCcCCo..',
    '...oCcCCoCCggCCoCCcCCo..',
    '...oCcCCoCCggCCoCCcCCo..',
    '...oCCCcoCCccCCocCCCo...',
    '...oCCcCoCCCCCCoCcCCo...',
    '...oCCcCoCCggCCoCcCCo...',
    '...oCCccoCaggacoCCCco...',
    '....oCCo.oCAACo.oCCo....',
    '....oCCo.oCAaCo.oCCo....',
    '....oooo.oCAACo.oooo....',
    '.........oaAAao.........',
    '.........oooooo.........',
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

/** 11. Weaver Enemy ("织梦者") pixel standee (24x32, hovering dark-violet robe + warped lantern). */
function buildWeaverEnemySprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#140e20',
    r: '#33244a', // dark-violet robe
    R: '#57417a', // robe rim highlight
    d: '#1d142b', // deep hood / robe shadow
    p: '#e8e0ff', // eerie pale eyes
    l: '#7cc9de', // warped cyan lantern glow
    L: '#d8f5ff', // lantern bright core
    m: '#9b74c7', // warped violet fringe
    g: '#8f7ba8', // lantern frame
  };

  // Bottom hem hovers 3px above ground plane for supernatural floating look
  const rows: string[] = [
    '........................',
    '..........oooo..........',
    '........ooRRRRoo........',
    '.......oRRrrrrRro.......',
    '......oRrddddddRro......',
    '......oRddddddddro......',
    '......oRddpddpddro......',
    '......oRddddddddro......',
    '.......oRddddddro.......',
    '.......ooRRrrRRoo.......',
    '......oRrrRmmRrrRo.oo...',
    '.....oRrRrrMMrrRroggo...',
    '.....oRrRrrrrrrRoglLgo..',
    '....oRrrdrRRRRrdrmlLlo..',
    '....oRrddrrrrrrdromLmo..',
    '....oRrdrrRmmRrrdroggo..',
    '....oRrdrrrrrrrrdrogmo..',
    '.....oddrRrrrrRrdrooo...',
    '.....oRdrRrrrrRrdro.....',
    '.....oRrdrRrrRrdrrro....',
    '.....oRrddrrrrrddrrro...',
    '....oRrddrrRRrrddrrro...',
    '....oRrdrrRmmRrrdrrro...',
    '...oRrdrrddMMddrrdrrro..',
    '...oRrdrrddrrddrrdrrro..',
    '...oRrdr.oRddRo.oRrRro..',
    '...oRro..oRddRo..oRro...',
    '....oo...oRdrRo...oo....',
    '..........oRro..........',
    '...........oo...........',
    '........................',
    '........................',
  ];

  // Add subtle lowercase 'm'/'M' mapping safety: ensure M renders violet highlight
  palette.M = '#c7a4f0';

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

/** 12. Sniper Enemy ("回声射手") pixel standee (24x32, tall slender silhouette + crimson optic). */
function buildSniperEnemySprite(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const palette: Record<string, string> = {
    o: '#10121a',
    c: '#2c303b', // slender slate coat
    C: '#4a5163', // coat shoulder/edge highlight
    d: '#181b24', // dark gunmetal / inner coat
    g: '#383f50', // rifle barrel steel
    r: '#ff4a5a', // prominent crimson aiming optic
    R: '#ff9ca6', // bright optic core
    b: '#202430', // boots
  };

  // Every row strictly 24 chars, >=2 transparent pixels on left/right edges
  const rows: string[] = [
    '........................',
    '.........ooooo..........',
    '........oCCCCCoo........',
    '.......oCccccccCo.......',
    '.......oCcddddcCo.......',
    '.......oCcdrrRcCo.......',
    '.......oCcdrrrrCo.......',
    '.......oCcddddcCo.......',
    '........oCccccCo........',
    '.........ooCCoo.........',
    '.......ooCCCCCCoo.......',
    '......oCccddddccCo......',
    '......oCcddddddccCo.....',
    '.....oCccdccccdcccCo....',
    '.....oCcdccddccdccCo....',
    '....oooooooooooooooooo..',
    '...ogggdggddddggdggo....',
    '....oCccddddddddccCo....',
    '.....oCcddccccddcCo.....',
    '......oCcdccccdcCo......',
    '......oCcdccccdcCo......',
    '......oCcdccccdcCo......',
    '......oCcdcoodcCCo......',
    '......oCccoo.ocCCo......',
    '......oCCo...oCCo.......',
    '......oCCo...oCCo.......',
    '......oCCo...oCCo.......',
    '......occo...occo.......',
    '......obbo...obbo.......',
    '......obbo...obbo.......',
    '.....obbbo...obbbo......',
    '.....ooooo...ooooo......',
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

export function generatePixelTextures(): PixelTextures {
  const stoneTile = buildStoneTile();
  const woodPlank = buildWoodPlank();
  const earthCrossSection = buildEarthCrossSection();
  const windowWarm = buildWindowWarm();
  const ballast = buildBallast();
  const signFace = buildSignFace();
  const observerSprite = buildObserverSprite();
  const pusherSprite = buildPusherSprite();
  const enemySprite = buildEnemySprite();
  const anchorEnemySprite = buildAnchorEnemySprite();
  const weaverEnemySprite = buildWeaverEnemySprite();
  const sniperEnemySprite = buildSniperEnemySprite();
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
    enemySprite,
    anchorEnemySprite,
    weaverEnemySprite,
    sniperEnemySprite,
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
      enemySprite.dispose();
      anchorEnemySprite.dispose();
      weaverEnemySprite.dispose();
      sniperEnemySprite.dispose();
      riftGlitchTex.dispose();
      lucidBridgeTex.dispose();
      walkRipple.dispose();
      anomalyRune.dispose();
    },
  };
}
