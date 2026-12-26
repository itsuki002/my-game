import type * as THREE from 'three';
import { createCrispPixelTexture } from '../../render/PixelTextureGen';

export interface LibraryTextures {
  libraryFloor: THREE.CanvasTexture;
  carpetTex: THREE.CanvasTexture;
  bookshelfTex: THREE.CanvasTexture;
  libraryBase: THREE.CanvasTexture;
  doorWoodTex: THREE.CanvasTexture;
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
    throw new Error('Failed to obtain 2D context for library pixel texture.');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

/** Warm walnut parquet wooden floor (32x32, seamlessly tileable). */
function buildLibraryFloor(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(401921);

  ctx.fillStyle = '#4a3222';
  ctx.fillRect(0, 0, size, size);

  const plankCount = 4;
  const h = size / plankCount;
  const joints = [6, 20, 11, 26];

  for (let i = 0; i < plankCount; i++) {
    const y0 = i * h;
    const jx = joints[i];
    const tintShift = i % 2 === 0 ? '#573b29' : '#4a3222';

    for (let y = y0 + 1; y < y0 + h; y++) {
      const gy = y - y0;
      for (let x = 0; x < size; x++) {
        if (x === jx) continue;
        const r = rand();
        if (gy === 1 && r < 0.55) {
          px(ctx, x, y, '#634530'); // waxed sheen highlight
        } else if ((gy === 3 || gy === 5) && r < 0.25) {
          px(ctx, x, y, '#3a2518');
        } else if (r > 0.9) {
          px(ctx, x, y, '#634530');
        } else {
          px(ctx, x, y, tintShift);
        }
      }
    }

    // Horizontal & vertical seams
    ctx.fillStyle = '#2b1c12';
    ctx.fillRect(0, y0, size, 1);
    ctx.fillRect(jx, y0, 1, h);
    // Tiny brass peg nails
    px(ctx, (jx - 2 + size) % size, y0 + 2, '#2b1c12');
    px(ctx, (jx + 2) % size, y0 + 5, '#2b1c12');
  }

  return createCrispPixelTexture(canvas, true);
}

/** Vintage burgundy carpet with antique gold border & corner motifs (64x48, clamped). */
function buildCarpetTex(): THREE.CanvasTexture {
  const w = 64;
  const h = 48;
  const { canvas, ctx } = makeCanvas(w, h);
  const rand = createRng(528491);

  // Outer burgundy fringe border
  ctx.fillStyle = '#47181d';
  ctx.fillRect(0, 0, w, h);

  // Main burgundy field
  ctx.fillStyle = '#5e2328';
  ctx.fillRect(2, 2, w - 4, h - 4);

  // Subtle woven diamond texture inside carpet
  for (let y = 4; y < h - 4; y++) {
    for (let x = 4; x < w - 4; x++) {
      if ((x + y) % 6 === 0 && rand() < 0.72) {
        px(ctx, x, y, '#521e22');
      } else if ((x - y + 64) % 8 === 0 && rand() < 0.22) {
        px(ctx, x, y, '#6c292e');
      }
    }
  }

  // Outer & inner antique gold border frames
  ctx.fillStyle = '#b89352';
  ctx.fillRect(3, 3, w - 6, 2);
  ctx.fillRect(3, h - 5, w - 6, 2);
  ctx.fillRect(3, 3, 2, h - 6);
  ctx.fillRect(w - 5, 3, 2, h - 6);

  ctx.fillStyle = '#d8b674';
  for (let x = 7; x < w - 7; x += 4) {
    px(ctx, x, 7, '#b89352');
    px(ctx, x, h - 8, '#b89352');
  }
  for (let y = 7; y < h - 7; y += 4) {
    px(ctx, 7, y, '#b89352');
    px(ctx, w - 8, y, '#b89352');
  }

  // Ornate pixel corner rosettes
  const corners: Array<[number, number]> = [
    [6, 6],
    [w - 9, 6],
    [6, h - 9],
    [w - 9, h - 9],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = '#d8b674';
    ctx.fillRect(cx, cy, 3, 3);
    px(ctx, cx + 1, cy + 1, '#5e2328');
  }

  // Center antique medallion motif
  const mx = w / 2 - 0.5;
  const my = h / 2 - 0.5;
  for (let y = 14; y < h - 14; y++) {
    for (let x = 20; x < w - 20; x++) {
      const m = Math.abs(x - mx) * 0.75 + Math.abs(y - my);
      if (m >= 6.8 && m <= 8.0) px(ctx, x, y, '#b89352');
      else if (m >= 3.2 && m <= 4.1) px(ctx, x, y, '#d8b674');
      else if (m < 3.2) px(ctx, x, y, '#47181d');
    }
  }

  return createCrispPixelTexture(canvas, false);
}

/** Packed antique mahogany bookshelf with colorful varied-height book spines (32x32, tileable). */
function buildBookshelfTex(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(884217);

  // Dark mahogany back recess
  ctx.fillStyle = '#22140c';
  ctx.fillRect(0, 0, size, size);

  const spineColors = [
    '#8c3034', // crimson
    '#32556b', // antique blue
    '#385c45', // forest green
    '#c9b38c', // aged cream
    '#a67a3c', // ochre leather
    '#5c3954', // plum
    '#6e452c', // chestnut
  ];

  // 3 horizontal shelf bays across 32px
  const shelves = [
    { top: 1, bottom: 10 },
    { top: 12, bottom: 20 },
    { top: 22, bottom: 30 },
  ];

  for (const shelf of shelves) {
    let x = 1;
    while (x < size - 2) {
      if (rand() < 0.08) {
        x += 1; // tiny gap between books
        continue;
      }
      const bookW = rand() < 0.35 ? 3 : 2;
      if (x + bookW > size - 1) break;
      const shelfH = shelf.bottom - shelf.top;
      const bookH = shelfH - Math.floor(rand() * 3);
      const yTop = shelf.bottom - bookH;
      const color = spineColors[Math.floor(rand() * spineColors.length)];

      ctx.fillStyle = color;
      ctx.fillRect(x, yTop, bookW, bookH);

      // Spine shadow & 1px gold embossed band
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(x + bookW - 1, yTop, 1, bookH);
      if (rand() < 0.65 && bookH >= 5) {
        ctx.fillStyle = '#d4b068';
        ctx.fillRect(x, yTop + 2, bookW, 1);
      }
      if (rand() < 0.3 && bookH >= 7) {
        ctx.fillStyle = '#d4b068';
        ctx.fillRect(x, shelf.bottom - 2, bookW, 1);
      }

      x += bookW;
    }

    // Wooden shelf lip & subtle upper highlight
    ctx.fillStyle = '#523422';
    ctx.fillRect(0, shelf.bottom, size, 1);
    ctx.fillStyle = '#3d2618';
    ctx.fillRect(0, shelf.bottom + 1, size, 1);
  }

  // Outer frame stiles
  ctx.fillStyle = '#3d2618';
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, 0, 1, size);
  ctx.fillRect(size - 1, 0, 1, size);

  return createCrispPixelTexture(canvas, true);
}

/** Library cutaway stone foundation base (32x32, tileable). */
function buildLibraryBase(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(331907);

  ctx.fillStyle = '#262124';
  ctx.fillRect(0, 0, size, size);

  // Upper oak molding lip right under floor edge
  ctx.fillStyle = '#362821';
  ctx.fillRect(0, 0, size, 4);
  ctx.fillStyle = '#1e1612';
  ctx.fillRect(0, 4, size, 1);

  // Stone block courses
  const rows = [5, 14, 23];
  for (let i = 0; i < rows.length; i++) {
    const ry = rows[i];
    ctx.fillStyle = '#1a1618';
    ctx.fillRect(0, ry, size, 1);
    const vOffset = i % 2 === 0 ? 0 : 8;
    ctx.fillRect(vOffset, ry, 1, 9);
    ctx.fillRect((vOffset + 16) % size, ry, 1, 9);
  }

  for (let y = 5; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.08) px(ctx, x, y, '#1a1618');
      else if (r > 0.91) px(ctx, x, y, '#3a3337');
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** Antique oak paneled return anchor door (24x32, clamped). */
function buildDoorWoodTex(): THREE.CanvasTexture {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);

  // Outer warm golden rim seam
  ctx.fillStyle = '#ffcf82';
  ctx.fillRect(0, 0, w, h);

  // Heavy dark timber frame
  ctx.fillStyle = '#2c1b11';
  ctx.fillRect(1, 1, w - 2, h - 1);

  // Inner oak door panels
  ctx.fillStyle = '#4f3422';
  ctx.fillRect(3, 3, w - 6, h - 4);

  // Recessed upper & lower decorative panels
  ctx.fillStyle = '#3b2517';
  ctx.fillRect(5, 5, w - 10, 10);
  ctx.fillRect(5, 18, w - 10, 10);

  ctx.fillStyle = '#63432e';
  ctx.fillRect(6, 6, w - 12, 1);
  ctx.fillRect(6, 19, w - 12, 1);

  // Subtle brass pull ring handle
  ctx.fillStyle = '#d9b061';
  ctx.fillRect(w - 7, 15, 2, 2);

  // Faint warm crack highlight down right side
  ctx.fillStyle = '#ffe4ad';
  ctx.fillRect(w - 2, 3, 1, h - 4);

  return createCrispPixelTexture(canvas, false);
}

export function generateLibraryTextures(): LibraryTextures {
  const libraryFloor = buildLibraryFloor();
  const carpetTex = buildCarpetTex();
  const bookshelfTex = buildBookshelfTex();
  const libraryBase = buildLibraryBase();
  const doorWoodTex = buildDoorWoodTex();

  return {
    libraryFloor,
    carpetTex,
    bookshelfTex,
    libraryBase,
    doorWoodTex,
    dispose() {
      libraryFloor.dispose();
      carpetTex.dispose();
      bookshelfTex.dispose();
      libraryBase.dispose();
      doorWoodTex.dispose();
    },
  };
}
