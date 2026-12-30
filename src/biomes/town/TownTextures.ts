import type * as THREE from 'three';
import {
  createContactShadowTexture,
  createCrispPixelTexture,
  createPixelPbrBuilder,
  createWaterGlintTexture,
  type PixelPbrMaps,
} from '../../render/PixelTextureGen';

export interface TownTextures {
  grassDusk: PixelPbrMaps;
  dirtPath: PixelPbrMaps;
  cobblePlaza: PixelPbrMaps;
  quayWallWet: PixelPbrMaps;
  cottageWall: PixelPbrMaps;
  timberGrain: PixelPbrMaps;
  roofShingle: PixelPbrMaps;
  waterTile: THREE.CanvasTexture;
  waterGlint: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  houseWindowWarm: THREE.CanvasTexture;
  npcLinSprite: THREE.CanvasTexture;
  npcFishermanSprite: THREE.CanvasTexture;
  npcPainterSprite: THREE.CanvasTexture;
  interactBubbleTex: THREE.CanvasTexture;
  burlapSackTex: THREE.CanvasTexture;
  paperSlipCornerTex: THREE.CanvasTexture;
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

function makeCanvas(
  width = 32,
  height = width,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to obtain 2D canvas context for town texture generation.');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

/** Sunlit afternoon turf with multi-tone grass blades, moss shadows & tiny wildflowers (64x64 PBR, tileable). */
function buildGrassDusk(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(881201);

  b.fillRect(0, 0, size, size, '#6d994e', 132, 234);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const patch = Math.sin(x * 0.21 + 0.5) + Math.cos(y * 0.19 + 1.2);
      if (patch < -0.85 && r < 0.45) {
        b.set(x, y, '#426636', 98, 244); // cool olive-moss hollow
      } else if (r < 0.18) {
        b.set(x, y, '#4d753b', 108, 242);
      } else if (r > 0.84) {
        b.set(x, y, '#7aa857', 156, 230);
      } else if (r > 0.94) {
        b.set(x, y, '#9bc969', 176, 224);
      }
    }
  }

  // Sunlit grass blade tufts (micro relief breaking up flat turf)
  for (let i = 0; i < 64; i++) {
    const gx = Math.floor(rand() * size);
    const gy = Math.floor(rand() * size);
    const hi = rand() < 0.35 ? '#add47a' : '#9bc969';
    b.set(gx, gy, hi, 190, 222);
    b.set((gx + 1) % size, gy, '#7aa857', 162, 230);
    b.set(gx, (gy + 1) % size, '#4d753b', 96, 244);
    b.set((gx + 1) % size, (gy + 1) % size, '#426636', 95, 246);
  }

  // Scattered cream, blush & golden wildflowers with dark stem anchors
  for (let i = 0; i < 16; i++) {
    const fx = Math.floor(rand() * size);
    const fy = Math.floor(rand() * size);
    const roll = rand();
    const col = roll < 0.45 ? '#fff6d6' : roll < 0.78 ? '#ffd4de' : '#ffe699';
    b.set(fx, fy, col, 195, 222);
    b.set(fx, (fy + 1) % size, '#426636', 102, 244);
  }

  return b.build(true, true);
}

/** Warm ochre dirt lane with pebbles, shaded divots & stray edge grass tufts (64x64 PBR, tileable). */
function buildDirtPath(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(882403);

  b.fillRect(0, 0, size, size, '#c7a676', 136, 232);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const rut = Math.sin(x * 0.16) * 0.5 + Math.cos(y * 0.25) * 0.5;
      if (rut < -0.5 && r < 0.35) {
        b.set(x, y, '#8a6c48', 92, 244); // shaded divot
      } else if (r < 0.16) {
        b.set(x, y, '#9a7b52', 108, 240);
      } else if (r > 0.82) {
        b.set(x, y, '#d4b88a', 158, 226);
      }
    }
  }

  // Pale sunlit pebbles with lower contact shadow
  for (let i = 0; i < 62; i++) {
    const sx = Math.floor(rand() * size);
    const sy = Math.floor(rand() * size);
    b.set(sx, sy, '#e5cfa6', 216, 218);
    b.set((sx + 1) % size, sy, rand() < 0.55 ? '#d4b88a' : '#9a7b52', 176, 224);
    b.set(sx, (sy + 1) % size, '#7f6544', 86, 244);
  }

  // Stray grass tufts along top & bottom rows softening path-grass boundaries
  for (let x = 0; x < size; x++) {
    for (let dy = 0; dy < 5; dy++) {
      const chance = (5 - dy) * 0.14;
      if (rand() < chance) {
        b.set(x, dy, dy < 2 ? '#689149' : '#4d753b', 168, 240);
      }
      if (rand() < chance) {
        b.set(x, size - 1 - dy, dy < 2 ? '#689149' : '#4d753b', 168, 240);
      }
    }
  }

  return b.build(true, true);
}

/** Hue-shifted limestone/slate cobblestone plaza with chipped corners & seam moss (64x64 PBR, tileable). */
function buildCobblePlaza(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(886013);

  const brickPalette = ['#abaeb4', '#c2beb2', '#b5a898', '#a3a8b0', '#bdb8aa'];
  const rowH = 8;
  const brickW = 10;

  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 5;

    for (let x = 0; x < size; x++) {
      const bx = Math.floor((x + offset) / brickW);
      const bRand = createRng(886100 + row * 97 + (bx % 7) * 31);
      const tone = brickPalette[Math.floor(bRand() * brickPalette.length)];
      const isChipped = bRand() < 0.11;
      const chipRight = bRand() < 0.5;
      const brickLocalX = (x + offset) % brickW;

      for (let dy = 0; dy < rowH; dy++) {
        const y = y0 + dy;
        const vJoint = brickLocalX === 0;
        const hJoint = dy === 0;

        if (vJoint || hJoint) {
          const mossHere = rand() < 0.14;
          if (mossHere) {
            b.set(x, y, rand() < 0.55 ? '#5a7d48' : '#47663b', 46, 248);
          } else {
            b.set(x, y, '#565d6a', 32 + Math.floor(rand() * 14), 242 + Math.floor(rand() * 8));
          }
          continue;
        }

        // Chipped old brick corner (~10% of bricks)
        const inChipCorner =
          isChipped &&
          dy === 1 &&
          (chipRight ? brickLocalX >= brickW - 2 : brickLocalX <= 2);
        if (inChipCorner) {
          const mossCorner = rand() < 0.3;
          b.set(x, y, mossCorner ? '#47663b' : '#656c78', 90, 244);
          continue;
        }

        const r = rand();
        let col = tone;
        let bump = 182 + Math.floor(r * 26);
        let rough = 200 + Math.floor(r * 24);

        if (dy === 1) {
          col = r < 0.72 ? '#d8d5cc' : '#cfd3d9';
          bump = 208 + Math.floor(r * 8);
          rough = 196 + Math.floor(r * 16);
        } else if (dy === rowH - 1) {
          col = '#7c8696'; // cool slate-blue lower bevel
          bump = 165;
          rough = 218 + Math.floor(r * 10);
        } else if (r < 0.12) {
          col = '#9498a1';
          bump = 168;
          rough = 222;
        } else if (r > 0.9) {
          col = '#d6d2c7';
          bump = 214;
          rough = 198;
        }
        b.set(x, y, col, bump, rough);
      }
    }
  }

  return b.build(true, true);
}

/** Riverside stone quay masonry with lower damp waterline stain, moss & reduced wet roughness (64x32 PBR, clamped V). */
function buildQuayWallWet(): PixelPbrMaps {
  const W = 64;
  const H = 32;
  const b = createPixelPbrBuilder(W, H);
  const rand = createRng(886509);

  const dryPalette = ['#a6a9ae', '#b8b3a6', '#9fa3a8', '#b0a698'];
  const rowH = 8;
  const brickW = 12;

  for (let row = 0; row < H / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 6;

    for (let x = 0; x < W; x++) {
      const bx = Math.floor((x + offset) / brickW);
      const bRand = createRng(886600 + row * 71 + (bx % 6) * 19);
      const dryTone = dryPalette[Math.floor(bRand() * dryPalette.length)];
      const localX = (x + offset) % brickW;

      for (let dy = 0; dy < rowH; dy++) {
        const y = y0 + dy;
        const isSeam = dy === 0 || localX === 0;
        const isWetZone = y >= 21;
        const isBaseRoot = y >= 28;

        if (isSeam) {
          const moss = (y >= 16 || rand() < 0.16) && rand() < 0.42;
          if (moss) {
            b.set(x, y, rand() < 0.5 ? '#567d4b' : '#416340', 42, 240);
          } else {
            b.set(x, y, isWetZone ? '#2e3c42' : '#585d66', 30 + Math.floor(rand() * 14), isWetZone ? 168 : 238);
          }
          continue;
        }

        const r = rand();
        if (isBaseRoot) {
          const moss = rand() < 0.28;
          b.set(
            x,
            y,
            moss ? '#416340' : '#36474d',
            162 + Math.floor(r * 24),
            moss ? 236 : 112 + Math.floor(r * 22), // damp grounded base (0.44..0.53)
          );
        } else if (isWetZone) {
          const moss = y >= 24 && r < 0.18;
          const col = moss ? '#567d4b' : dy === 1 ? '#57686e' : '#48575c';
          b.set(
            x,
            y,
            col,
            166 + Math.floor(r * 34),
            moss ? 234 : 118 + Math.floor(r * 30), // waterline damp sheen (0.46..0.58)
          );
        } else {
          let col = dryTone;
          let bump = 172 + Math.floor(r * 38);
          let rough = 200 + Math.floor(r * 30);
          if (dy === 1) {
            col = r < 0.7 ? '#d0ccc2' : '#c6cbd1';
            bump = 212;
            rough = 202;
          } else if (dy === rowH - 1) {
            col = '#7a808a';
            bump = 160;
            rough = 222;
          }
          b.set(x, y, col, bump, rough);
        }
      }
    }
  }

  return b.build(true, false);
}

/** Honey-oak half-timber cottage wall with plaster grain, wall-root contact darkening & stone plinth (64x64 PBR, clamped V). */
function buildCottageWall(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(883607);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      // Subtle plaster / weathered wood panel body
      let col = '#d8be98';
      let bump = 122 + Math.floor(r * 28);
      let rough = 214 + Math.floor(r * 26);
      if (r < 0.14) {
        col = '#b08c62';
        bump = 115;
        rough = 232;
      } else if (r < 0.42) {
        col = '#c9a87a';
        bump = 132;
      } else if (r > 0.9) {
        col = '#e4cfa8';
        bump = 148;
        rough = 208;
      }

      // Horizontal clapboard seam accents inside lower timber panels
      if (y >= 30 && y < 56 && y % 6 === 0) {
        col = '#8c6943';
        bump = 48;
        rough = 238;
      }

      // Half-timber oak beams (top lintel, mid tie beam, vertical posts)
      const isTopBeam = y < 4;
      const isMidBeam = y >= 28 && y < 32;
      const isPost = x < 4 || (x >= 30 && x < 34) || x >= 60;
      if (isTopBeam || isMidBeam || isPost) {
        const edge =
          y === 0 || y === 3 || y === 28 || y === 31 || x === 0 || x === 3 || x === 30 || x === 33 || x === 60 || x === 63;
        const knot = ((x === 16 && y === 29) || (x === 31 && y === 14) || (x === 48 && y === 2));
        if (knot) {
          col = '#4a2f1a';
          bump = 118;
          rough = 236;
        } else if (edge) {
          col = '#5e3d22';
          bump = 195;
          rough = 232;
        } else {
          col = r < 0.25 ? '#664326' : '#7a512e';
          bump = 206 + Math.floor(r * 14);
          rough = 206 + Math.floor(r * 22);
        }
      }

      // Bottom 8 rows (y=56..63): progressive wall-root contact darkening + stone kickboard + moss
      if (y >= 56) {
        const seam = y === 56 || x % 10 === 0;
        const moss = rand() < (y >= 61 ? 0.28 : 0.12);
        if (y >= 61) {
          col = moss ? '#4c6e3c' : seam ? '#3e352d' : '#594635';
          bump = seam ? 42 : 176 + Math.floor(r * 24);
          rough = moss ? 242 : 226;
        } else if (y >= 58) {
          col = moss ? '#4c6e3c' : seam ? '#4e5259' : r < 0.5 ? '#7c828a' : '#5b6169';
          bump = seam ? 44 : 184 + Math.floor(r * 20);
          rough = moss ? 240 : 216;
        } else {
          col = seam ? '#594635' : '#82664a';
          bump = seam ? 50 : 170;
          rough = 228;
        }
      }

      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, false);
}

/** Longitudinal oak timber plank grain with seams & knots (32x32 PBR, tileable). */
function buildTimberGrain(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(883901);

  for (let y = 0; y < size; y++) {
    const seamH = y % 8 === 0;
    const rowOff = (Math.floor(y / 8) % 2) * 16;
    for (let x = 0; x < size; x++) {
      const seamV = (x + rowOff) % 32 === 0;
      if (seamH || seamV) {
        b.set(x, y, '#4f331e', 40, 234);
        continue;
      }
      const r = rand();
      const streak = Math.sin(x * 0.25 + y * 0.85) * 0.5 + 0.5;
      let col = '#8f6239';
      let bump = 166 + Math.floor(r * 24);
      let rough = 200 + Math.floor(r * 24);
      if (y % 8 === 1 && r < 0.72) {
        col = '#b58555';
        bump = 192;
        rough = 196;
      } else if (streak < 0.28 || r < 0.14) {
        col = '#6b4628';
        bump = 144;
        rough = 220;
      } else if (r > 0.88) {
        col = '#b58555';
        bump = 186;
        rough = 198;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  // 3 tiny oval wood knots
  const knots: Array<[number, number]> = [
    [9, 4],
    [23, 12],
    [13, 27],
  ];
  for (const [kx, ky] of knots) {
    b.set(kx, ky, '#3f2817', 110, 232);
    b.set((kx + 1) % size, ky, '#4f331e', 124, 226);
    b.set(kx, (ky + 1) % size, '#6b4628', 136, 220);
  }

  return b.build(true, true);
}

/** Sunlit terracotta roof shingles with stepped ridge bump, weathered dark tiles & roof moss (64x64 PBR, tileable). */
function buildRoofShingle(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(884809);

  const rowH = 4;
  const tileW = 8;

  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 4;

    for (let x = 0; x < size; x++) {
      const tx = Math.floor((x + offset) / tileW);
      const tRand = createRng(884900 + row * 131 + (tx % 8) * 29);
      const roll = tRand();
      const aged = roll < 0.12;
      const baseCol = aged ? (roll < 0.06 ? '#7d3b2f' : '#8c4132') : '#ba5d42';
      const localX = (x + offset) % tileW;

      for (let dy = 0; dy < rowH; dy++) {
        const y = y0 + dy;
        const r = rand();
        if (dy === rowH - 1) {
          const moss = r < 0.07;
          b.set(x, y, moss ? '#577341' : '#6b2f24', 35, moss ? 238 : 236);
        } else if (localX === 0) {
          b.set(x, y, '#6b2f24', 45, 234);
        } else if (dy === 0) {
          b.set(x, y, aged ? '#a85a47' : r < 0.45 ? '#e39472' : '#db805e', 215, 202 + Math.floor(r * 14));
        } else if (dy === 1) {
          b.set(x, y, aged ? baseCol : r > 0.85 ? '#db805e' : baseCol, 175 + Math.floor(r * 10), 208 + Math.floor(r * 16));
        } else {
          b.set(x, y, r < 0.2 ? '#964430' : baseCol, 135 + Math.floor(r * 12), 218 + Math.floor(r * 16));
        }
      }
    }
  }

  return b.build(true, true);
}

/** Clear turquoise sunlit river water with bright sparkles (32x32, tileable). */
function buildWaterTile(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(887219);

  ctx.fillStyle = '#3d9ab3';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.2) px(ctx, x, y, '#297a94');
      else if (r > 0.84) px(ctx, x, y, '#60b8cc');
    }
  }

  const waveRows = [4, 10, 17, 23, 29];
  for (const wy of waveRows) {
    const startX = Math.floor(rand() * size);
    const len = 7 + Math.floor(rand() * 7);
    for (let i = 0; i < len; i++) {
      const wx = (startX + i) % size;
      px(ctx, wx, wy, i > 1 && i < len - 2 && rand() > 0.45 ? '#d9f6ff' : '#7ecfe0');
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** Sky-tinted daytime cottage window with cream curtains & timber mullions (32x32, clamped). */
function buildHouseWindowWarm(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);

  // Outer timber frame
  ctx.fillStyle = '#5c3c24';
  ctx.fillRect(0, 0, size, size);

  // Daytime sky reflection glass gradient
  for (let y = 3; y <= 28; y++) {
    for (let x = 3; x <= 28; x++) {
      if (y < 10) px(ctx, x, y, '#bce3f5');
      else if (y < 18) px(ctx, x, y, '#92c9e6');
      else px(ctx, x, y, '#689ec2');
    }
  }

  // Diagonal sunlight glint
  for (let i = 0; i < 10; i++) {
    px(ctx, 6 + i, 5 + i, '#eef9ff');
    if (i < 8) px(ctx, 7 + i, 5 + i, '#d8f1fc');
  }

  // Soft cream curtains flanking edges
  for (let y = 3; y <= 28; y++) {
    const fold = y < 18 ? 4 : y < 24 ? 3 : 2;
    for (let dx = 0; dx < fold; dx++) {
      px(ctx, 3 + dx, y, dx % 2 === 0 ? '#f7efe0' : '#e6d7be');
      px(ctx, 28 - dx, y, dx % 2 === 0 ? '#f7efe0' : '#e6d7be');
    }
  }

  // Timber crossbar mullions
  ctx.fillStyle = '#5c3c24';
  ctx.fillRect(15, 3, 2, 26);
  ctx.fillRect(3, 15, 26, 2);

  // Bright wooden sill
  ctx.fillStyle = '#a87d50';
  ctx.fillRect(2, 29, 28, 2);

  return createCrispPixelTexture(canvas, false);
}

function renderGridSprite(
  rows: readonly string[],
  palette: Readonly<Record<string, string>>,
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(24, 32);
  ctx.clearRect(0, 0, 24, 32);
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const color = palette[ch];
      if (!color) {
        throw new Error(`Unmapped pixel char '${ch}' at (${x},${y})`);
      }
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return createCrispPixelTexture(canvas, false);
}

/** Shopkeeper Lin Bo (24x32): straw hat, olive apron, warm cream vest. */
function buildNpcLinSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#2b2019', // outline
    h: '#e6c982', // straw hat light
    H: '#bfa059', // straw hat shadow
    r: '#b04d3c', // hat ribbon
    s: '#f0ccb0', // skin
    S: '#d6a98a', // skin shadow
    e: '#2e2420', // eyes
    w: '#f2e8d4', // shirt
    v: '#6e523a', // vest
    a: '#5d7a4f', // olive apron
    A: '#465e3b', // apron shadow
    p: '#524438', // trousers
    b: '#3b2b1e', // boots
    g: '#d9b25a', // brass coin/pouch
  };
  const rows: string[] = [
    '........................',
    '........................',
    '.........oooooo.........',
    '.......oohhhhhhoo.......',
    '......ohhhhhhhhhho......',
    '......oHrrrrrrrrHo......',
    '....ooHHHHHHHHHHHHoo....',
    '....oohhhhhhhHHHHHoo....',
    '......osssssssssso......',
    '......osessssessso......',
    '......osssssssssso......',
    '.......osSSooSSso.......',
    '......ooowwwwwwooo......',
    '.....ovwwaaaaaawwvo.....',
    '.....ovwwaaaaaawwvo.....',
    '....ovwwoaaggAowwwo.....',
    '....ovwwoaaaaaaowwwo....',
    '....oswwoaaAAaaowwso....',
    '....oswwoaaaaaaowwso....',
    '.....oo.oaaaaaa.oo......',
    '........oaAAaaAo........',
    '........oaaaaaa.........',
    '........oaaAAaa.........',
    '........oaaaaaa.........',
    '........opopopo.........',
    '........op.o.po.........',
    '........op.o.po.........',
    '........op.o.po.........',
    '........ob.o.bo.........',
    '.......oob.o.boo........',
    '.......ooo...ooo........',
    '........................',
  ];
  return renderGridSprite(rows, palette);
}

/** Old riverside fisherman (24x32): sun hat, blue-grey coat, bamboo pole tip. */
function buildNpcFishermanSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#1f252e', // outline
    h: '#d9be7c', // woven hat
    H: '#ab8d4f', // hat shade
    b: '#4c6d87', // coat mid
    B: '#354f63', // coat dark
    l: '#7297b5', // coat light
    s: '#e8c1a0', // skin
    e: '#252529', // eyes
    w: '#d9dce0', // beard
    W: '#aeb5bd', // beard shade
    p: '#3f454f', // trousers
    k: '#2e241b', // boots
    r: '#b08448', // bamboo rod
    c: '#a8d9e8', // bobber glint
  };
  const rows: string[] = [
    '........................',
    '...................rr...',
    '..................rr....',
    '........ooooooo...r.....',
    '......oohhhhhhho.r......',
    '.....oHHHHHHHHHHr.......',
    '...ooHHHHHHHHHHrHoo.....',
    '...oohhhhhhHHHrrhoo.....',
    '......osssssssro........',
    '......osessseero........',
    '......oowwwwwwoo........',
    '.......owWWWWwo.r.......',
    '......ooowWWwooor.......',
    '.....obllbbbbllbo.......',
    '....obllbbbbbbllbo......',
    '....oblbbBBBBbblbo......',
    '....oblbbbbbbbblbo......',
    '....osbbBBBBBBbbso......',
    '....osbbbbbbbbbbso......',
    '.....o.obbbbbbo.o.......',
    '.......obBBBBbo.........',
    '.......obbbbbbo.........',
    '.......obBBBBbo.........',
    '.......opopoppo.........',
    '.......op.o..po.........',
    '.......op.o..po.........',
    '.......op.o..po.........',
    '.......op.o..po.........',
    '.......ok.o..ko.........',
    '......ook.o..koo........',
    '......ooo.o..ooo...c....',
    '........................',
  ];
  return renderGridSprite(rows, palette);
}

/** Plateau sketching girl (24x32): burgundy beret, cream blouse, sketchbook & apron skirt. */
function buildNpcPainterSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#2b2024', // outline
    r: '#a84755', // beret main
    R: '#7d2f3a', // beret shade
    h: '#593d33', // hair
    H: '#785648', // hair highlight
    s: '#f5d5be', // skin
    e: '#2e2226', // eyes
    w: '#faf2e4', // cream blouse
    W: '#ded0ba', // blouse shade
    d: '#4f6d82', // skirt/pinafore
    D: '#385061', // skirt shade
    p: '#f7f1e3', // sketchbook page
    m: '#8f623e', // sketchbook cover/strap
    b: '#5c3c28', // shoes
    k: '#e396a2', // scarf ribbon
  };
  const rows: string[] = [
    '........................',
    '........................',
    '........ooooo...........',
    '......oorrrrroo.........',
    '.....orrrrrrrRro........',
    '.....oRRRRRRRRo.........',
    '......ohhhhhhho.........',
    '.....ohHhssssHho........',
    '.....ohosesseso.........',
    '.....ohosssssso.........',
    '......oohkkkkho.........',
    '......oohwwwWho.........',
    '.....owwwwwwwwwo........',
    '....owwwddmddwwwo.......',
    '....owwdpppppddwo.......',
    '....oswdpppppddwo.......',
    '....oswdpppppddwo.......',
    '.....owwdmmmddwo........',
    '......oddddddDo.........',
    '......oddddddDo.........',
    '......odddDDdDo.........',
    '.....oddddddddDo........',
    '.....odddDDdddDo........',
    '.....oddddddddDo........',
    '......ooooooooo.........',
    '........os.o.so.........',
    '........os.o.so.........',
    '........os.o.so.........',
    '........ob.o.bo.........',
    '.......oob.o.boo........',
    '.......ooo...ooo........',
    '........................',
  ];
  return renderGridSprite(rows, palette);
}

/** Crisp 16x16 floating pixel speech bubble with golden center dot. */
function buildInteractBubbleTex(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(16, 16);
  ctx.clearRect(0, 0, 16, 16);

  // Dark border rounded box
  ctx.fillStyle = '#33291e';
  ctx.fillRect(2, 2, 12, 9);
  ctx.fillRect(1, 3, 14, 7);
  // Tail
  ctx.fillRect(6, 11, 4, 2);
  ctx.fillRect(7, 13, 2, 1);

  // Cream fill
  ctx.fillStyle = '#fff9ec';
  ctx.fillRect(3, 3, 10, 7);
  ctx.fillRect(2, 4, 12, 5);
  ctx.fillRect(7, 10, 2, 2);

  // Three warm amber dots inside bubble
  ctx.fillStyle = '#d98a2b';
  ctx.fillRect(4, 6, 2, 2);
  ctx.fillRect(7, 6, 2, 2);
  ctx.fillRect(10, 6, 2, 2);

  return createCrispPixelTexture(canvas, false);
}

/** Coarse woven jute/burlap sack texture with twine tie & stitched seam (32x32). */
function buildBurlapSackTex(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(160207);

  ctx.fillStyle = '#b59363';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const weave = (x + y) % 2 === 0;
      const r = rand();
      if (y === 0 || y === size - 1 || x === 0 || x === size - 1) {
        px(ctx, x, y, '#735732');
      } else if (y === 6 || y === 7) {
        // Dark twine tie band near top
        px(ctx, x, y, y === 6 ? '#855830' : '#5e3c1f');
      } else if (weave && r < 0.35) {
        px(ctx, x, y, '#9c7b4d');
      } else if (!weave && r > 0.68) {
        px(ctx, x, y, '#c7a778');
      } else if (r < 0.14) {
        px(ctx, x, y, '#8f6f44');
      }
    }
  }
  // Vertical stitched seam accents
  for (let y = 9; y < size - 2; y += 3) {
    ctx.fillStyle = '#6e5230';
    ctx.fillRect(15, y, 2, 2);
  }
  return createCrispPixelTexture(canvas, false);
}

/** Crumpled cream flour delivery slip corner peeking under sack stack (16x16). */
function buildPaperSlipCornerTex(): THREE.CanvasTexture {
  const size = 16;
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#e3d3ad';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#f7eed2';
  ctx.fillRect(1, 1, 14, 13);
  // Crisp pixel ink handwriting lines & red stamp corner
  ctx.fillStyle = '#5e4733';
  ctx.fillRect(3, 4, 9, 1);
  ctx.fillRect(3, 7, 10, 1);
  ctx.fillRect(3, 10, 6, 1);
  ctx.fillStyle = '#b54c3c';
  ctx.fillRect(11, 10, 2, 2);
  return createCrispPixelTexture(canvas, false);
}

export function generateTownTextures(): TownTextures {
  const grassDusk = buildGrassDusk();
  const dirtPath = buildDirtPath();
  const cobblePlaza = buildCobblePlaza();
  const quayWallWet = buildQuayWallWet();
  const cottageWall = buildCottageWall();
  const timberGrain = buildTimberGrain();
  const roofShingle = buildRoofShingle();
  const waterTile = buildWaterTile();
  const waterGlint = createWaterGlintTexture(889101);
  const contactShadow = createContactShadowTexture();
  const houseWindowWarm = buildHouseWindowWarm();
  const npcLinSprite = buildNpcLinSprite();
  const npcFishermanSprite = buildNpcFishermanSprite();
  const npcPainterSprite = buildNpcPainterSprite();
  const interactBubbleTex = buildInteractBubbleTex();
  const burlapSackTex = buildBurlapSackTex();
  const paperSlipCornerTex = buildPaperSlipCornerTex();

  return {
    grassDusk,
    dirtPath,
    cobblePlaza,
    quayWallWet,
    cottageWall,
    timberGrain,
    roofShingle,
    waterTile,
    waterGlint,
    contactShadow,
    houseWindowWarm,
    npcLinSprite,
    npcFishermanSprite,
    npcPainterSprite,
    interactBubbleTex,
    burlapSackTex,
    paperSlipCornerTex,
    dispose() {
      grassDusk.dispose();
      dirtPath.dispose();
      cobblePlaza.dispose();
      quayWallWet.dispose();
      cottageWall.dispose();
      timberGrain.dispose();
      roofShingle.dispose();
      waterTile.dispose();
      waterGlint.dispose();
      contactShadow.dispose();
      houseWindowWarm.dispose();
      npcLinSprite.dispose();
      npcFishermanSprite.dispose();
      npcPainterSprite.dispose();
      interactBubbleTex.dispose();
      burlapSackTex.dispose();
      paperSlipCornerTex.dispose();
    },
  };
}
