import type * as THREE from 'three';
import {
  createContactShadowTexture,
  createCrispPixelTexture,
  createPixelPbrBuilder,
  type PixelPbrMaps,
} from '../../render/PixelTextureGen';

export interface NorthCityTextures {
  redBrickWall: PixelPbrMaps;
  plasterWall: PixelPbrMaps;
  slateStreet: PixelPbrMaps;
  sidewalkBrick: PixelPbrMaps;
  alleyCobble: PixelPbrMaps;
  greyTileRoof: PixelPbrMaps;
  timberDark: PixelPbrMaps;
  retainingBrick: PixelPbrMaps;
  shopWindowWarm: THREE.CanvasTexture;
  residentialWindow: THREE.CanvasTexture;
  newsstandRack: THREE.CanvasTexture;
  bulletinBoardTex: THREE.CanvasTexture;
  drainGrateTex: THREE.CanvasTexture;
  signToTownTex: THREE.CanvasTexture;
  laundrySprites: THREE.CanvasTexture[];
  frameShopDoorTex: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  interactBubbleTex: THREE.CanvasTexture;
  npcZhouSprite: THREE.CanvasTexture;
  npcQianSprite: THREE.CanvasTexture;
  npcLinAuntSprite: THREE.CanvasTexture;
  npcFramerSprite: THREE.CanvasTexture;
  citizenLadySprite: THREE.CanvasTexture;
  citizenGentSprite: THREE.CanvasTexture;
  catNapSprite: THREE.CanvasTexture;
  catTailSprite: THREE.CanvasTexture;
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
  width: number,
  height = width,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to obtain 2D canvas context for north city texture generation.');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function renderGridSprite(
  rows: string[],
  palette: Record<string, string>,
  width = 24,
): THREE.CanvasTexture {
  const height = rows.length;
  const { canvas, ctx } = makeCanvas(width, height);
  ctx.clearRect(0, 0, width, height);
  for (let y = 0; y < height; y++) {
    const row = rows[y];
    for (let x = 0; x < Math.min(width, row.length); x++) {
      const ch = row[x];
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return createCrispPixelTexture(canvas, false);
}

/** 1. Warm retro red-brick running bond wall (64x64 PBR, tileable). */
function buildRedBrickWall(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(150101);
  const tones = ['#b45944', '#9e4b3a', '#c46b53', '#8c4234', '#ad5541'];
  const rowH = 8;
  const brickW = 16;

  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const bx = Math.floor((x + offset) / brickW);
      const bRand = createRng(150200 + row * 101 + (bx % 4) * 37);
      const baseCol = tones[Math.floor(bRand() * tones.length)];
      const lx = (x + offset) % brickW;

      for (let dy = 0; dy < rowH; dy++) {
        const y = y0 + dy;
        if (dy === 0 || lx === 0) {
          const m = rand();
          const mortarCol = m < 0.35 ? '#b3aa9c' : m < 0.72 ? '#a1988a' : '#8d8478';
          b.set(x, y, mortarCol, 38 + Math.floor(m * 16), 244 + Math.floor(m * 4));
          continue;
        }
        const r = rand();
        let col = baseCol;
        let bump = 178 + Math.floor(r * 24);
        let rough = 216 + Math.floor(r * 22);
        if (dy === 1) {
          col = r < 0.55 ? '#d07d63' : '#c46b53';
          bump = 208;
          rough = 210;
        } else if (dy === rowH - 1) {
          col = '#7a372b';
          bump = 148;
          rough = 232;
        } else if (r < 0.09) {
          col = '#8c4234';
          bump = 152;
          rough = 238;
        } else if (r > 0.92) {
          col = '#cb765e';
          bump = 204;
          rough = 214;
        }
        b.set(x, y, col, bump, rough);
      }
    }
  }
  return b.build(true, true);
}

/** 2. Cream-grey stucco wall over weathered red-brick wainscot skirt (64x32 PBR, clamped V). */
function buildPlasterWall(): PixelPbrMaps {
  const W = 64;
  const H = 32;
  const b = createPixelPbrBuilder(W, H);
  const rand = createRng(150307);
  const brickTones = ['#a85240', '#964636', '#b8614c'];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y < 22) {
        const r = rand();
        const col = r < 0.25 ? '#cfc6b2' : r > 0.82 ? '#eae3d4' : '#dfd7c6';
        b.set(x, y, col, 150 + Math.floor(r * 18), 220 + Math.floor(r * 18));
      } else if (y === 22) {
        // Stone trim band separating plaster from lower brick wainscot
        b.set(x, y, x % 12 === 0 ? '#8c887d' : '#c2beb0', 214, 212);
      } else if (y === 23) {
        b.set(x, y, '#827c70', 112, 236);
      } else {
        const row = Math.floor((y - 24) / 4);
        const off = row % 2 === 0 ? 0 : 4;
        const lx = (x + off) % 8;
        const ly = (y - 24) % 4;
        if (lx === 0 || ly === 0) {
          b.set(x, y, '#8e8478', 42, 244);
        } else {
          const brickCol = brickTones[(Math.floor((x + off) / 8) + row) % brickTones.length];
          b.set(x, y, y >= 30 ? '#74382c' : brickCol, 176, 226);
        }
      }
    }
  }
  return b.build(true, false);
}

/** 3. Worn early-modern stone flagstone road (64x64 PBR, tileable). */
function buildSlateStreet(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(150411);
  const stones = ['#9ea4ad', '#b0b4ba', '#8f96a0', '#b8b4a8', '#a6abb2'];
  const rowH = 8;
  const stoneW = 12;

  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const off = row % 2 === 0 ? 0 : 6;
    for (let x = 0; x < size; x++) {
      const bx = Math.floor((x + off) / stoneW);
      const sRand = createRng(150500 + row * 89 + (bx % 6) * 29);
      const tone = stones[Math.floor(sRand() * stones.length)];
      const chipped = sRand() < 0.12;
      const lx = (x + off) % stoneW;

      for (let dy = 0; dy < rowH; dy++) {
        const y = y0 + dy;
        if (dy === 0 || lx === 0) {
          b.set(x, y, rand() < 0.1 ? '#5b724f' : '#58606b', 34 + Math.floor(rand() * 14), 242 + Math.floor(rand() * 6));
          continue;
        }
        if (chipped && dy === 1 && lx <= 2) {
          b.set(x, y, '#6e7580', 88, 240);
          continue;
        }
        const r = rand();
        let col = tone;
        let bump = 178 + Math.floor(r * 26);
        let rough = 204 + Math.floor(r * 22);
        if (dy === 1) {
          col = '#c8c8c4';
          bump = 208;
          rough = 200;
        } else if (dy === rowH - 1) {
          col = '#7a828f';
          bump = 160;
          rough = 224;
        } else if (r < 0.1) {
          col = '#878e99';
          bump = 162;
          rough = 228;
        }
        b.set(x, y, col, bump, rough);
      }
    }
  }
  return b.build(true, true);
}

/** 4. Warm sandstone sidewalk pavers (64x64 PBR, tileable). */
function buildSidewalkBrick(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(150613);
  const tones = ['#c4b7a1', '#b5a68e', '#cfc3ae', '#bdb09a'];

  for (let row = 0; row < 8; row++) {
    const y0 = row * 8;
    const off = row % 2 === 0 ? 0 : 4;
    for (let x = 0; x < size; x++) {
      const lx = (x + off) % 8;
      const bx = Math.floor((x + off) / 8);
      const tCol = tones[(bx + row * 3) % tones.length];
      for (let dy = 0; dy < 8; dy++) {
        const y = y0 + dy;
        if (lx === 0 || dy === 0) {
          b.set(x, y, '#7b7060', 40, 244);
          continue;
        }
        const r = rand();
        let col = tCol;
        let bump = 180 + Math.floor(r * 20);
        let rough = 212 + Math.floor(r * 18);
        if (dy === 1) {
          col = '#ddd3c0';
          bump = 210;
          rough = 204;
        } else if (dy === 7) {
          col = '#998b76';
          bump = 158;
          rough = 226;
        }
        b.set(x, y, col, bump, rough);
      }
    }
  }
  return b.build(true, true);
}

/** 5. Warmer narrow residential alley brick-cobble (64x64 PBR, tileable). */
function buildAlleyCobble(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(150719);
  const tones = ['#a89d92', '#968d85', '#bab0a3', '#a09386'];

  for (let row = 0; row < 8; row++) {
    const y0 = row * 8;
    const off = row % 2 === 0 ? 0 : 5;
    for (let x = 0; x < size; x++) {
      const lx = (x + off) % 10;
      const bx = Math.floor((x + off) / 10);
      const tCol = tones[(bx * 5 + row * 7) % tones.length];
      for (let dy = 0; dy < 8; dy++) {
        const y = y0 + dy;
        if (lx === 0 || dy === 0) {
          b.set(x, y, rand() < 0.2 ? '#59744a' : '#5e5650', 36, 246);
          continue;
        }
        const r = rand();
        let col = tCol;
        let bump = 176 + Math.floor(r * 22);
        let rough = 214 + Math.floor(r * 22);
        if (dy === 1) {
          col = '#cbc1b4';
          bump = 204;
          rough = 206;
        } else if (dy === 7) {
          col = '#7a7068';
          bump = 156;
          rough = 230;
        }
        b.set(x, y, col, bump, rough);
      }
    }
  }
  return b.build(true, true);
}

/** 6. Vintage grey-blue clay tile roof (64x64 PBR, tileable). */
function buildGreyTileRoof(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(150823);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 8);
    const dy = y % 8;
    const off = row % 2 === 0 ? 0 : 4;
    for (let x = 0; x < size; x++) {
      const lx = (x + off) % 8;
      if (dy === 7) {
        b.set(x, y, '#2e3844', 44, 242);
      } else if (lx === 0) {
        b.set(x, y, '#3f4b5a', 96, 232);
      } else if (lx === 3 || lx === 4) {
        const r = rand();
        b.set(x, y, r < 0.35 ? '#758699' : '#68788a', 216, 204);
      } else {
        const r = rand();
        const col = dy <= 1 ? '#68788a' : dy >= 5 ? '#44505e' : r < 0.25 ? '#4b5868' : '#556373';
        b.set(x, y, col, 168 + (lx > 4 ? 10 : -10), 212 + Math.floor(r * 16));
      }
    }
  }
  return b.build(true, true);
}

/** 7. Warm dark timber grain for shop trim, doorframes & utility poles (64x64 PBR). */
function buildTimberDark(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(150929);

  for (let y = 0; y < size; y++) {
    const plankEdge = y % 16 === 0;
    for (let x = 0; x < size; x++) {
      if (plankEdge) {
        b.set(x, y, '#342318', 48, 244);
        continue;
      }
      const grain = Math.sin(x * 0.22 + y * 0.14) * 0.5 + 0.5;
      const r = rand();
      const col = grain > 0.72 || r > 0.85 ? '#735036' : grain < 0.28 ? '#473020' : '#5b3f29';
      b.set(x, y, col, 148 + Math.floor(grain * 42), 212 + Math.floor(r * 24));
    }
  }
  return b.build(true, true);
}

/** 8. Retaining wall combining weathered brick courses over stone plinth (64x32 PBR, clamped V). */
function buildRetainingBrick(): PixelPbrMaps {
  const W = 64;
  const H = 32;
  const b = createPixelPbrBuilder(W, H);
  const rand = createRng(151031);
  const brickTones = ['#9d5240', '#8d4838', '#ac5e49'];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y <= 2) {
        b.set(x, y, y === 0 ? '#cbc4b4' : y === 1 ? '#b2aa9a' : '#7f786c', 208 - y * 24, 212 + y * 8);
      } else if (y < 23) {
        const row = Math.floor((y - 3) / 5);
        const off = row % 2 === 0 ? 0 : 6;
        const lx = (x + off) % 12;
        const ly = (y - 3) % 5;
        if (lx === 0 || ly === 0) {
          b.set(x, y, rand() < 0.14 ? '#526b44' : '#787166', 42, 244);
        } else {
          const col = brickTones[(Math.floor((x + off) / 12) + row) % brickTones.length];
          b.set(x, y, ly === 1 ? '#b86852' : col, 178, 224);
        }
      } else {
        const lx = (x + (y >= 27 ? 6 : 0)) % 12;
        if (lx === 0 || y === 23 || y === 27) {
          b.set(x, y, '#4a4e46', 40, 246);
        } else {
          const shade = y >= 29 ? '#676b68' : '#7c7e79';
          b.set(x, y, rand() < 0.16 && y >= 28 ? '#4c6642' : shade, 172, 232);
        }
      }
    }
  }
  return b.build(true, false);
}

function buildShopWindowWarm(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(32, 32);
  ctx.fillStyle = '#473020';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#d9b574';
  ctx.fillRect(3, 3, 26, 26);
  // Warm interior glow bands & bread/shelf silhouettes
  ctx.fillStyle = '#f5dc9c';
  ctx.fillRect(4, 4, 24, 14);
  ctx.fillStyle = '#fff0c4';
  ctx.fillRect(5, 5, 10, 6);
  ctx.fillStyle = '#b57b42';
  ctx.fillRect(4, 18, 24, 2);
  ctx.fillRect(6, 15, 5, 3);
  ctx.fillRect(13, 14, 6, 4);
  ctx.fillRect(21, 15, 5, 3);
  ctx.fillStyle = '#996433';
  ctx.fillRect(4, 24, 24, 2);
  // Mullion grid
  ctx.fillStyle = '#473020';
  ctx.fillRect(15, 2, 2, 28);
  ctx.fillRect(2, 16, 28, 2);
  return createCrispPixelTexture(canvas, false);
}

function buildResidentialWindow(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(32, 32);
  ctx.fillStyle = '#5c412c';
  ctx.fillRect(0, 0, 32, 32);
  // Muted wooden side shutters hint
  ctx.fillStyle = '#4f6d5c';
  ctx.fillRect(1, 2, 3, 28);
  ctx.fillRect(28, 2, 3, 28);
  // Calm daytime glass
  ctx.fillStyle = '#95b9cf';
  ctx.fillRect(5, 4, 22, 24);
  ctx.fillStyle = '#b9d8e8';
  ctx.fillRect(6, 5, 9, 10);
  ctx.fillStyle = '#d8eef7';
  ctx.fillRect(7, 6, 5, 3);
  ctx.fillStyle = '#6f92a8';
  ctx.fillRect(5, 20, 22, 8);
  // Curtain hints
  ctx.fillStyle = '#efe8d8';
  ctx.fillRect(5, 4, 4, 24);
  ctx.fillRect(23, 4, 4, 24);
  // Mullions
  ctx.fillStyle = '#4d3522';
  ctx.fillRect(15, 3, 2, 26);
  ctx.fillRect(4, 15, 24, 2);
  // Sill
  ctx.fillStyle = '#cbc3b2';
  ctx.fillRect(2, 28, 28, 3);
  return createCrispPixelTexture(canvas, false);
}

function buildNewsstandRack(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(48, 24);
  ctx.fillStyle = '#2d473a';
  ctx.fillRect(0, 0, 48, 24);
  const colors = ['#f5f0e1', '#e8c468', '#d96b59', '#7bb0c9', '#f2e8c9', '#8cb574'];
  for (let row = 0; row < 2; row++) {
    const ry = 2 + row * 11;
    ctx.fillStyle = '#4f3a27';
    ctx.fillRect(1, ry + 8, 46, 2);
    for (let i = 0; i < 6; i++) {
      const mx = 2 + i * 7;
      ctx.fillStyle = colors[(i + row * 2) % colors.length];
      ctx.fillRect(mx, ry, 6, 8);
      ctx.fillStyle = '#33302c';
      ctx.fillRect(mx + 1, ry + 1, 4, 1);
      ctx.fillStyle = i % 2 === 0 ? '#78726a' : '#a8473e';
      ctx.fillRect(mx + 1, ry + 3, 4, 2);
      ctx.fillStyle = '#6e6a63';
      ctx.fillRect(mx + 1, ry + 6, 3, 1);
    }
  }
  return createCrispPixelTexture(canvas, false);
}

function buildBulletinBoardTex(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(48, 32);
  // Timber border & corkboard interior
  ctx.fillStyle = '#5c3c24';
  ctx.fillRect(0, 0, 48, 32);
  ctx.fillStyle = '#b38b5d';
  ctx.fillRect(3, 3, 42, 26);
  ctx.fillStyle = '#9e764a';
  for (let y = 4; y < 28; y += 3) {
    ctx.fillRect(4 + ((y * 7) % 13), y, 2, 1);
  }
  // 5 pinned paper notices
  const notes: Array<[number, number, number, number, string, string]> = [
    [5, 5, 11, 13, '#faf3e0', '#b84b3c'],
    [18, 6, 10, 11, '#f5e4b3', '#3b6e8c'],
    [31, 5, 11, 14, '#e6f0e8', '#c96f32'],
    [8, 20, 13, 7, '#f2e8d5', '#4f7a4b'],
    [25, 19, 14, 8, '#fae0d9', '#a6443e'],
  ];
  for (const [x, y, w, h, paper, pin] of notes) {
    ctx.fillStyle = '#6e4e31';
    ctx.fillRect(x + 1, y + 1, w, h);
    ctx.fillStyle = paper;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = pin;
    ctx.fillRect(x + Math.floor(w / 2), y + 1, 2, 2);
    ctx.fillStyle = '#5c554c';
    for (let ly = y + 4; ly < y + h - 1; ly += 2) {
      ctx.fillRect(x + 2, ly, w - 4, 1);
    }
  }
  return createCrispPixelTexture(canvas, false);
}

function buildDrainGrateTex(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(16, 16);
  ctx.fillStyle = '#40454d';
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = '#252930';
  ctx.fillRect(1, 1, 14, 14);
  for (let x = 2; x <= 12; x += 3) {
    ctx.fillStyle = '#5a606b';
    ctx.fillRect(x, 1, 1, 14);
  }
  ctx.fillStyle = '#5a606b';
  ctx.fillRect(1, 7, 14, 2);
  return createCrispPixelTexture(canvas, false);
}

function buildSignToTownTex(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(96, 48);
  ctx.fillStyle = '#243d32';
  ctx.fillRect(0, 0, 96, 48);
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(3, 3, 90, 42);
  ctx.fillStyle = '#2e5745';
  ctx.fillRect(5, 5, 86, 38);
  // Crisp downward pixel arrow on right side
  ctx.fillStyle = '#f5ecd8';
  ctx.fillRect(77, 14, 4, 14);
  ctx.fillRect(71, 24, 16, 4);
  ctx.fillRect(74, 28, 10, 4);
  ctx.fillRect(77, 32, 4, 4);
  ctx.fillStyle = '#faf4e6';
  ctx.font = 'bold 14px "Noto Serif SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('晴昼河镇', 11, 24);
  return createCrispPixelTexture(canvas, false);
}

function buildLaundrySprites(): THREE.CanvasTexture[] {
  const specs: Array<{ main: string; shade: string; hi: string; kind: number }> = [
    { main: '#8cc4e8', shade: '#669bbf', hi: '#bfe0f5', kind: 0 }, // pale-blue shirt
    { main: '#f7f1e3', shade: '#d9d0be', hi: '#fffef8', kind: 1 }, // cream bedsheet
    { main: '#cf6f59', shade: '#a34f3d', hi: '#e3907b', kind: 0 }, // terracotta cardigan
    { main: '#e6c25e', shade: '#bf993b', hi: '#f5db87', kind: 2 }, // mustard towel
    { main: '#7aa874', shade: '#568052', hi: '#a3c99d', kind: 3 }, // striped apron
  ];
  return specs.map(({ main, shade, hi, kind }) => {
    const { canvas, ctx } = makeCanvas(16, 20);
    ctx.clearRect(0, 0, 16, 20);
    // Wooden clothespins
    ctx.fillStyle = '#996a3d';
    ctx.fillRect(4, 0, 2, 3);
    ctx.fillRect(10, 0, 2, 3);

    if (kind === 0) {
      // Shirt / cardigan with short sleeves
      ctx.fillStyle = main;
      ctx.fillRect(3, 2, 10, 12);
      ctx.fillRect(1, 3, 2, 6);
      ctx.fillRect(13, 3, 2, 6);
      ctx.fillStyle = hi;
      ctx.fillRect(4, 3, 4, 8);
      ctx.fillStyle = shade;
      ctx.fillRect(10, 3, 3, 10);
      ctx.fillRect(3, 12, 10, 2);
      ctx.clearRect(6, 2, 4, 2);
    } else if (kind === 1) {
      // Long cream bedsheet
      ctx.fillStyle = main;
      ctx.fillRect(2, 2, 12, 16);
      ctx.fillStyle = hi;
      ctx.fillRect(3, 3, 4, 13);
      ctx.fillStyle = shade;
      ctx.fillRect(10, 3, 4, 15);
      ctx.fillRect(2, 16, 12, 2);
    } else if (kind === 2) {
      // Towel with dark stripe
      ctx.fillStyle = main;
      ctx.fillRect(3, 2, 10, 13);
      ctx.fillStyle = hi;
      ctx.fillRect(4, 3, 3, 10);
      ctx.fillStyle = shade;
      ctx.fillRect(10, 3, 3, 12);
      ctx.fillStyle = '#f7f1e3';
      ctx.fillRect(3, 11, 10, 2);
    } else {
      // Striped green apron
      ctx.fillStyle = main;
      ctx.fillRect(3, 2, 10, 14);
      ctx.fillStyle = '#f5f0e1';
      ctx.fillRect(3, 6, 10, 2);
      ctx.fillRect(3, 11, 10, 2);
      ctx.fillStyle = shade;
      ctx.fillRect(11, 2, 2, 14);
      ctx.fillStyle = hi;
      ctx.fillRect(4, 3, 2, 12);
    }
    return createCrispPixelTexture(canvas, false);
  });
}

function buildFrameShopDoorTex(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(24, 36);
  // Outer dark weathered timber casing
  ctx.fillStyle = '#33261d';
  ctx.fillRect(0, 0, 24, 36);
  // Ajar cyan-white restrained crack light along right edge
  ctx.fillStyle = '#9fe2f2';
  ctx.fillRect(18, 3, 3, 31);
  ctx.fillStyle = '#dcf8ff';
  ctx.fillRect(19, 4, 2, 29);
  ctx.fillStyle = '#6fbcd4';
  ctx.fillRect(17, 3, 1, 31);
  // Slightly ajar wooden door leaf
  ctx.fillStyle = '#523b2c';
  ctx.fillRect(3, 3, 14, 31);
  ctx.fillStyle = '#664a37';
  ctx.fillRect(5, 5, 10, 11);
  ctx.fillRect(5, 19, 10, 12);
  ctx.fillStyle = '#3d2a1f';
  ctx.fillRect(6, 6, 8, 9);
  ctx.fillRect(6, 20, 8, 10);
  // Brass knob
  ctx.fillStyle = '#d9b45b';
  ctx.fillRect(14, 18, 2, 2);
  // Small frame decal on upper glass panel
  ctx.fillStyle = '#8ccad9';
  ctx.fillRect(7, 8, 6, 5);
  ctx.fillStyle = '#d9b45b';
  ctx.fillRect(7, 7, 6, 1);
  ctx.fillRect(7, 13, 6, 1);
  return createCrispPixelTexture(canvas, false);
}

function buildInteractBubbleTex(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(16, 16);
  ctx.clearRect(0, 0, 16, 16);
  ctx.fillStyle = '#33291e';
  ctx.fillRect(2, 2, 12, 9);
  ctx.fillRect(1, 3, 14, 7);
  ctx.fillRect(6, 11, 4, 2);
  ctx.fillRect(7, 13, 2, 1);
  ctx.fillStyle = '#fff9ec';
  ctx.fillRect(3, 3, 10, 7);
  ctx.fillRect(2, 4, 12, 5);
  ctx.fillRect(7, 10, 2, 2);
  ctx.fillStyle = '#d98a2b';
  ctx.fillRect(4, 6, 2, 2);
  ctx.fillRect(7, 6, 2, 2);
  ctx.fillRect(10, 6, 2, 2);
  return createCrispPixelTexture(canvas, false);
}

/** Fixed NPC 1: 周叔 · 街角面包房老板 (white baker cap, warm shirt, flour-dusted apron). */
function buildNpcZhouSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#2b2019',
    w: '#faf6ec',
    W: '#dcd3c0',
    h: '#593e2b',
    s: '#f2cba9',
    e: '#261d17',
    t: '#c96f4b',
    T: '#a35134',
    a: '#f5efe2',
    A: '#d4cab6',
    p: '#4d4742',
    k: '#30231b',
    b: '#d99a4e',
  };
  const rows: string[] = [
    '........................',
    '.......oooooooooo.......',
    '......owwwwwwwwwwo......',
    '.....owwWWWWwwwwWwo.....',
    '.....owwwwwwwwwwwwo.....',
    '......oWWWWWWWWWWo......',
    '.......oohhhhhhho.......',
    '......ossssssssso.......',
    '......osessseesso.......',
    '......osssssssssso......',
    '......ooossssssoo.......',
    '.....otttaaaaaaatto.....',
    '....ottttaaaaaaattto....',
    '....otTTtaaaAaaatTto....',
    '....ossttaaaaaaattso....',
    '....ossttaAAaaaattso....',
    '.....o.oaaaaaaaaao.o....',
    '.......oaaaAbbbbbo......',
    '.......oaaAAbbbbbo......',
    '.......oaaaaaaaaao......',
    '.......oaaAAAAaaao......',
    '.......oaaaaaaaaao......',
    '.......opppoooppbo......',
    '.......opp.o..ppbo......',
    '.......opp.o..pp.o......',
    '.......opp.o..pp.o......',
    '.......opp.o..pp.o......',
    '.......ok..o...k.o......',
    '......ookk.o..kkoo......',
    '......oooo.o..oooo......',
    '........................',
    '........................',
  ];
  return renderGridSprite(rows, palette);
}

/** Fixed NPC 2: 钱伯 · 报刊亭大叔 (olive cap, glasses, slate vest, rolled newspaper). */
function buildNpcQianSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#222624',
    c: '#4e634f',
    C: '#384739',
    h: '#9aa0a6',
    s: '#ecc4a4',
    e: '#252629',
    g: '#dcebf2',
    w: '#ede6d8',
    v: '#59636e',
    V: '#3e464f',
    p: '#3f3d38',
    k: '#2b241d',
    n: '#f2ead9',
  };
  const rows: string[] = [
    '........................',
    '........................',
    '.......oooooooo.........',
    '......occcccccco........',
    '.....oCCCCcccccCo.......',
    '....ooCCCCCCCCCCoo......',
    '......oohhhhhhho........',
    '......osssssssso........',
    '......ogegssgego........',
    '......osssssssso........',
    '......oohhhsshoo........',
    '.....ovvvwwwwvvvo.......',
    '....ovvvvwwwwvvvvo......',
    '....ovVVvwwwwvVVvo......',
    '....owwwvVVVVvnnwo......',
    '....osswvvvvvvnnso......',
    '.....o.ovvvVVvnno.o.....',
    '.......ovvvvvvvvo.......',
    '.......ovVVvvVVvo.......',
    '.......ovvvvvvvvo.......',
    '.......oppppppppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......ok..o...ko.......',
    '......ookk.o..kko.......',
    '......oooo.o..ooo.......',
    '........................',
    '........................',
    '........................',
  ];
  return renderGridSprite(rows, palette);
}

/** Fixed NPC 3: 林婶 · 巷口大婶 (hair bun, warm cream collar, indigo blouse, sky apron). */
function buildNpcLinAuntSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#292124',
    h: '#45322c',
    H: '#63483f',
    s: '#f2cfb2',
    e: '#261e21',
    c: '#b85c52',
    b: '#546b8a',
    B: '#3b4e69',
    a: '#dcebf2',
    A: '#b6cfdb',
    p: '#3f4552',
    k: '#302520',
  };
  const rows: string[] = [
    '........................',
    '..........oooo..........',
    '.........ohHHho.........',
    '.......ooohhhhooo.......',
    '......ohHHhhhhhHho......',
    '.....ohhhhhhhhhhho......',
    '.....ohossssssssho......',
    '.....ohosessseeso.......',
    '.....o.osssssssso.......',
    '.......ooccccssoo.......',
    '......obbbbbbbbbo.......',
    '.....obbbbaaaabbbo......',
    '....obbbbaaaaaabbbo.....',
    '....obBBbaaaaaabBbo.....',
    '....ossbbaAAAAabbso.....',
    '....ossbbaaaaaabbso.....',
    '.....o.obaaaaaaao.o.....',
    '.......obaaAAaaao.......',
    '.......obaaaaaaao.......',
    '.......obAAAAAAao.......',
    '.......oppppppppo.......',
    '.......oppppppppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......okk.o..kko.......',
    '......ookk.o..kko.......',
    '......oooo.o..ooo.......',
    '........................',
    '........................',
    '........................',
  ];
  return renderGridSprite(rows, palette);
}

/** Fixed NPC 4: 沈老匠 · 旧镜框铺店主 (silver hair, charcoal coat, holding gilded frame). */
function buildNpcFramerSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#1d1f24',
    h: '#c4cad1',
    H: '#e2e6eb',
    s: '#e8c3a5',
    e: '#252930',
    w: '#ede8dc',
    c: '#444b54',
    C: '#2f353d',
    g: '#d9b155',
    m: '#9ad6e8',
    p: '#2f3338',
    k: '#211c19',
  };
  const rows: string[] = [
    '........................',
    '........................',
    '.......oooooooo.........',
    '......oHHHHHHHHo........',
    '.....ohHhHHHHhHho.......',
    '.....ohhhhhhhhhho.......',
    '......osssssssso........',
    '......osessseeso........',
    '......osssssssso........',
    '......oohhhhhhho........',
    '.....occcwwwwccco.......',
    '....occccwwwwcccco......',
    '....ocCCcggggggCCo......',
    '....osccgmmmmmmgco......',
    '....osccgmMMMMmgco......',
    '.....o.ogmmmmmmgo.o.....',
    '.......ocggggggco.......',
    '.......occcCCccco.......',
    '.......occcccccco.......',
    '.......ocCCccCCco.......',
    '.......oppppppppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......opp.o..ppo.......',
    '.......ok..o...ko.......',
    '......ookk.o..kko.......',
    '......oooo.o..ooo.......',
    '........................',
    '........................',
    '........................',
    '........................',
  ];
  palette.M = '#d8f4fc';
  return renderGridSprite(rows, palette);
}

/** Strolling Citizen 1: lower street lady carrying woven basket. */
function buildCitizenLadySprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#29221d',
    h: '#593c2e',
    H: '#785542',
    s: '#f5d2b5',
    e: '#261e1a',
    m: '#d9a94e',
    M: '#b58633',
    d: '#40536e',
    D: '#2d3d52',
    b: '#b5834a',
    v: '#6d994e',
    k: '#422c20',
  };
  const rows: string[] = [
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '.......oooooooo.........',
    '......ohHHHHhhho........',
    '.....ohhhhhhhhhho.......',
    '.....ohosssssssho.......',
    '.....ohosessseeso.......',
    '.....o.osssssssso.......',
    '.......ooommmmoo........',
    '......ommmmmmmmmo.......',
    '.....ommMMmmMMmmmo......',
    '....osmmmmmmmmmmmo......',
    '....osmmMMmmMMmmvv......',
    '.....o.ommmmmmmbbb......',
    '.......odddddddbbb......',
    '.......odDDddDDooo......',
    '.......oddddddddo.......',
    '......odddddddddo.......',
    '......oddDDddDDdo.......',
    '......odddddddddo.......',
    '.......os..o..so........',
    '.......os..o..so........',
    '.......ok..o..ko........',
    '......ook..o..koo.......',
    '......ooo..o..ooo.......',
    '........................',
    '........................',
  ];
  return renderGridSprite(rows, palette);
}

/** Strolling Citizen 2: upper alley gentleman in flat cap & tweed jacket. */
function buildCitizenGentSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#24201c',
    c: '#6e503b',
    C: '#4d3627',
    h: '#47362b',
    s: '#f0c9a8',
    e: '#241e1a',
    j: '#786e60',
    J: '#574f45',
    w: '#efe9dc',
    p: '#3c404a',
    k: '#2e241b',
    n: '#f5efe0',
  };
  const rows: string[] = [
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '.......oooooooo.........',
    '......occcccccco........',
    '.....oCCCCcccccCo.......',
    '....ooCCCCCCCCCCoo......',
    '......oohhhhhhho........',
    '......osssssssso........',
    '......osessseeso........',
    '......osssssssso........',
    '.....ojjjwwwwjjjo.......',
    '....ojjjjwwwwjjjjo......',
    '....ojJJjwwwwjJJjo......',
    '....ossjjjjjjjnnso......',
    '....ossjjJJjjjnnso......',
    '.....o.ojjjjjjjo.o......',
    '.......ojJJjjJjo........',
    '.......ojjjjjjjo........',
    '.......opppppppo........',
    '.......opp.o..po........',
    '.......opp.o..po........',
    '.......opp.o..po........',
    '.......opp.o..po........',
    '.......ok..o..ko........',
    '......ook..o..koo.......',
    '......ooo..o..ooo.......',
    '........................',
    '........................',
  ];
  return renderGridSprite(rows, palette);
}

/** Curled napping orange tabby cat (16x16). */
function buildCatNapSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#3d281c',
    f: '#e39649',
    F: '#c47633',
    l: '#f5c782',
    w: '#faf2e1',
    p: '#e8a2a2',
  };
  const rows: string[] = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '....oo...oo.....',
    '...ofoo.oofo....',
    '..oflfwwflfoo...',
    '..ofFfffffFFoo..',
    '..ofoooffofFFoo.',
    '..ofwllffFffFfo.',
    '...oowwllffffo..',
    '....ooooooooo...',
    '................',
    '................',
  ];
  return renderGridSprite(rows, palette, 16);
}

/** Striped orange cat tail (8x8) pivoted at bottom-left to wag gently. */
function buildCatTailSprite(): THREE.CanvasTexture {
  const palette: Record<string, string> = {
    o: '#3d281c',
    f: '#e39649',
    F: '#c47633',
  };
  const rows: string[] = [
    '....oo..',
    '...oFFo.',
    '...offo.',
    '..oFFo..',
    '..offo..',
    '.oFFo...',
    'offo....',
    'ooo.....',
  ];
  return renderGridSprite(rows, palette, 8);
}

export function generateNorthCityTextures(): NorthCityTextures {
  const redBrickWall = buildRedBrickWall();
  const plasterWall = buildPlasterWall();
  const slateStreet = buildSlateStreet();
  const sidewalkBrick = buildSidewalkBrick();
  const alleyCobble = buildAlleyCobble();
  const greyTileRoof = buildGreyTileRoof();
  const timberDark = buildTimberDark();
  const retainingBrick = buildRetainingBrick();
  const shopWindowWarm = buildShopWindowWarm();
  const residentialWindow = buildResidentialWindow();
  const newsstandRack = buildNewsstandRack();
  const bulletinBoardTex = buildBulletinBoardTex();
  const drainGrateTex = buildDrainGrateTex();
  const signToTownTex = buildSignToTownTex();
  const laundrySprites = buildLaundrySprites();
  const frameShopDoorTex = buildFrameShopDoorTex();
  const contactShadow = createContactShadowTexture();
  const interactBubbleTex = buildInteractBubbleTex();
  const npcZhouSprite = buildNpcZhouSprite();
  const npcQianSprite = buildNpcQianSprite();
  const npcLinAuntSprite = buildNpcLinAuntSprite();
  const npcFramerSprite = buildNpcFramerSprite();
  const citizenLadySprite = buildCitizenLadySprite();
  const citizenGentSprite = buildCitizenGentSprite();
  const catNapSprite = buildCatNapSprite();
  const catTailSprite = buildCatTailSprite();

  return {
    redBrickWall,
    plasterWall,
    slateStreet,
    sidewalkBrick,
    alleyCobble,
    greyTileRoof,
    timberDark,
    retainingBrick,
    shopWindowWarm,
    residentialWindow,
    newsstandRack,
    bulletinBoardTex,
    drainGrateTex,
    signToTownTex,
    laundrySprites,
    frameShopDoorTex,
    contactShadow,
    interactBubbleTex,
    npcZhouSprite,
    npcQianSprite,
    npcLinAuntSprite,
    npcFramerSprite,
    citizenLadySprite,
    citizenGentSprite,
    catNapSprite,
    catTailSprite,
    dispose() {
      redBrickWall.dispose();
      plasterWall.dispose();
      slateStreet.dispose();
      sidewalkBrick.dispose();
      alleyCobble.dispose();
      greyTileRoof.dispose();
      timberDark.dispose();
      retainingBrick.dispose();
      shopWindowWarm.dispose();
      residentialWindow.dispose();
      newsstandRack.dispose();
      bulletinBoardTex.dispose();
      drainGrateTex.dispose();
      signToTownTex.dispose();
      for (const tex of laundrySprites) tex.dispose();
      frameShopDoorTex.dispose();
      contactShadow.dispose();
      interactBubbleTex.dispose();
      npcZhouSprite.dispose();
      npcQianSprite.dispose();
      npcLinAuntSprite.dispose();
      npcFramerSprite.dispose();
      citizenLadySprite.dispose();
      citizenGentSprite.dispose();
      catNapSprite.dispose();
      catTailSprite.dispose();
    },
  };
}
