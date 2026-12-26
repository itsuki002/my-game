import type * as THREE from 'three';
import { createCrispPixelTexture } from '../../render/PixelTextureGen';

export interface TownTextures {
  grassDusk: THREE.CanvasTexture;
  dirtPath: THREE.CanvasTexture;
  timberWall: THREE.CanvasTexture;
  roofShingle: THREE.CanvasTexture;
  cobbleWet: THREE.CanvasTexture;
  waterTile: THREE.CanvasTexture;
  houseWindowWarm: THREE.CanvasTexture;
  npcLinSprite: THREE.CanvasTexture;
  npcFishermanSprite: THREE.CanvasTexture;
  npcPainterSprite: THREE.CanvasTexture;
  interactBubbleTex: THREE.CanvasTexture;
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

/** Sunlit afternoon meadow grass with tiny wildflowers (32x32, tileable). */
function buildGrassDusk(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(881201);

  ctx.fillStyle = '#68964e';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.2) px(ctx, x, y, '#4f7a3b');
      else if (r > 0.8) px(ctx, x, y, '#86b562');
      else if (r > 0.965) px(ctx, x, y, '#99c46e');
    }
  }

  // Sunlit grass blade tufts
  for (let i = 0; i < 20; i++) {
    const gx = Math.floor(rand() * size);
    const gy = Math.floor(rand() * size);
    px(ctx, gx, gy, '#86b562');
    px(ctx, (gx + 1) % size, (gy + 1) % size, '#4f7a3b');
    if (rand() < 0.35) px(ctx, gx, (gy - 1 + size) % size, '#a7cf79');
  }

  // Subtle scattered cream & blush meadow wildflowers
  const flowers: Array<[number, number, string]> = [
    [5, 7, '#fff6d6'],
    [19, 12, '#ffd4de'],
    [11, 25, '#fff6d6'],
    [27, 21, '#ffe699'],
    [22, 4, '#ffd4de'],
  ];
  for (const [fx, fy, col] of flowers) {
    px(ctx, fx, fy, col);
    px(ctx, fx, (fy + 1) % size, '#4f7a3b');
  }

  return createCrispPixelTexture(canvas, true);
}

/** Warm sunlit ochre dirt lane with pale pebbles (32x32, tileable). */
function buildDirtPath(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(882403);

  ctx.fillStyle = '#c4a476';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.18) px(ctx, x, y, '#9e8056');
      else if (r > 0.84) px(ctx, x, y, '#d9bf94');
    }
  }

  for (let i = 0; i < 22; i++) {
    const sx = Math.floor(rand() * size);
    const sy = Math.floor(rand() * size);
    px(ctx, sx, sy, '#e3cca4');
    px(ctx, (sx + 1) % size, sy, rand() < 0.5 ? '#d9bf94' : '#9e8056');
  }

  return createCrispPixelTexture(canvas, true);
}

/** Honey-oak cottage timber boards with clean dark framing (32x32, tileable). */
function buildTimberWall(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(883607);

  ctx.fillStyle = '#c99c6b';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const plankEdge = y % 4 === 0;
    for (let x = 0; x < size; x++) {
      if (plankEdge) {
        px(ctx, x, y, '#7d5634');
      } else if (x % 16 === 0 || x % 16 === 15) {
        px(ctx, x, y, '#7d5634');
      } else {
        const r = rand();
        if (y % 4 === 1 && r < 0.62) px(ctx, x, y, '#e0bc8f');
        else if (r < 0.1) px(ctx, x, y, '#a17449');
        else if (r > 0.88) px(ctx, x, y, '#e0bc8f');
      }
    }
  }

  ctx.fillStyle = '#6e4929';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, 15, size, 2);

  return createCrispPixelTexture(canvas, true);
}

/** Warm sunlit terracotta roof shingles (32x32, tileable). */
function buildRoofShingle(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(884809);

  ctx.fillStyle = '#b85c42';
  ctx.fillRect(0, 0, size, size);

  const rowH = 4;
  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 4;
    for (let y = y0; y < y0 + rowH; y++) {
      for (let x = 0; x < size; x++) {
        const r = rand();
        if (y === y0 + rowH - 1) {
          px(ctx, x, y, '#733223');
        } else if ((x + offset) % 8 === 0) {
          px(ctx, x, y, '#733223');
        } else if (y === y0 && r < 0.7) {
          px(ctx, x, y, '#d67c5c');
        } else if (r < 0.12) {
          px(ctx, x, y, '#964430');
        } else if (r > 0.88) {
          px(ctx, x, y, '#e09270');
        }
      }
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** Bright sunlit limestone-slate cobblestone street (32x32, tileable). */
function buildCobbleWet(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(886013);

  ctx.fillStyle = '#a6aeb8';
  ctx.fillRect(0, 0, size, size);

  const rowH = 8;
  for (let row = 0; row < 4; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 5;
    for (let y = y0; y < y0 + rowH; y++) {
      for (let x = 0; x < size; x++) {
        const vJoint = (x + offset) % 10 === 0;
        if (y === y0 || vJoint) {
          px(ctx, x, y, '#6d7582');
        } else {
          const r = rand();
          if (y === y0 + 1 && r < 0.68) px(ctx, x, y, '#cbd2db');
          else if (y >= y0 + rowH - 2 && r < 0.4) px(ctx, x, y, '#8c95a3');
          else if (r < 0.14) px(ctx, x, y, '#8c95a3');
          else if (r > 0.86) px(ctx, x, y, '#d4dbe3');
        }
      }
    }
  }

  return createCrispPixelTexture(canvas, true);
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

export function generateTownTextures(): TownTextures {
  const grassDusk = buildGrassDusk();
  const dirtPath = buildDirtPath();
  const timberWall = buildTimberWall();
  const roofShingle = buildRoofShingle();
  const cobbleWet = buildCobbleWet();
  const waterTile = buildWaterTile();
  const houseWindowWarm = buildHouseWindowWarm();
  const npcLinSprite = buildNpcLinSprite();
  const npcFishermanSprite = buildNpcFishermanSprite();
  const npcPainterSprite = buildNpcPainterSprite();
  const interactBubbleTex = buildInteractBubbleTex();

  return {
    grassDusk,
    dirtPath,
    timberWall,
    roofShingle,
    cobbleWet,
    waterTile,
    houseWindowWarm,
    npcLinSprite,
    npcFishermanSprite,
    npcPainterSprite,
    interactBubbleTex,
    dispose() {
      grassDusk.dispose();
      dirtPath.dispose();
      timberWall.dispose();
      roofShingle.dispose();
      cobbleWet.dispose();
      waterTile.dispose();
      houseWindowWarm.dispose();
      npcLinSprite.dispose();
      npcFishermanSprite.dispose();
      npcPainterSprite.dispose();
      interactBubbleTex.dispose();
    },
  };
}
