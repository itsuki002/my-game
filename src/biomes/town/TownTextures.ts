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

function makeCanvas(size = 32): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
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

/** Warm dusk meadow grass (32x32, tileable). */
function buildGrassDusk(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(881201);

  ctx.fillStyle = '#3b4b38';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.2) px(ctx, x, y, '#2a3629');
      else if (r > 0.82) px(ctx, x, y, '#586948');
      else if (r > 0.96) px(ctx, x, y, '#b58c58');
    }
  }

  // Hand-placed grass blade clusters for chunky retro texture
  for (let i = 0; i < 18; i++) {
    const gx = Math.floor(rand() * size);
    const gy = Math.floor(rand() * size);
    px(ctx, gx, gy, '#586948');
    px(ctx, (gx + 1) % size, (gy + 1) % size, '#2a3629');
    if (rand() < 0.35) px(ctx, gx, (gy - 1 + size) % size, '#b58c58');
  }

  return createCrispPixelTexture(canvas, true);
}

/** Rural village dirt road with ruts & pebbles (32x32, tileable). */
function buildDirtPath(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(882403);

  ctx.fillStyle = '#5c4a3a';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.18) px(ctx, x, y, '#403227');
      else if (r > 0.86) px(ctx, x, y, '#78634e');
    }
  }

  // Subtle scattered cobble pebbles
  for (let i = 0; i < 20; i++) {
    const sx = Math.floor(rand() * size);
    const sy = Math.floor(rand() * size);
    px(ctx, sx, sy, '#78634e');
    px(ctx, (sx + 1) % size, sy, rand() < 0.5 ? '#78634e' : '#403227');
  }

  return createCrispPixelTexture(canvas, true);
}

/** Rustic timber cottage wall boards with dark beam framing (32x32, tileable). */
function buildTimberWall(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(883607);

  ctx.fillStyle = '#614533';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const plankEdge = y % 4 === 0;
    for (let x = 0; x < size; x++) {
      if (plankEdge) {
        px(ctx, x, y, '#352319');
      } else if (x % 16 === 0 || x % 16 === 15) {
        px(ctx, x, y, '#352319');
      } else {
        const r = rand();
        if (y % 4 === 1 && r < 0.55) px(ctx, x, y, '#7a5b44');
        else if (r < 0.1) px(ctx, x, y, '#352319');
        else if (r > 0.9) px(ctx, x, y, '#7a5b44');
      }
    }
  }

  // Outer cross-beams top and bottom
  ctx.fillStyle = '#352319';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, 15, size, 2);

  return createCrispPixelTexture(canvas, true);
}

/** Staggered warm-brown/terracotta roof shingles (32x32, tileable). */
function buildRoofShingle(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(884809);

  ctx.fillStyle = '#5e322e';
  ctx.fillRect(0, 0, size, size);

  const rowH = 4;
  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 4;
    for (let y = y0; y < y0 + rowH; y++) {
      for (let x = 0; x < size; x++) {
        const r = rand();
        if (y === y0 + rowH - 1) {
          px(ctx, x, y, '#361b19');
        } else if ((x + offset) % 8 === 0) {
          px(ctx, x, y, '#361b19');
        } else if (y === y0 && r < 0.65) {
          px(ctx, x, y, '#7d443b');
        } else if (r < 0.12) {
          px(ctx, x, y, '#361b19');
        } else if (r > 0.88) {
          px(ctx, x, y, '#7d443b');
        }
      }
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** Damp riverside cobblestone street (32x32, tileable). */
function buildCobbleWet(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(886013);

  ctx.fillStyle = '#434959';
  ctx.fillRect(0, 0, size, size);

  const rowH = 8;
  for (let row = 0; row < 4; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 5;
    for (let y = y0; y < y0 + rowH; y++) {
      for (let x = 0; x < size; x++) {
        const vJoint = (x + offset) % 10 === 0;
        if (y === y0 || vJoint) {
          px(ctx, x, y, '#232733');
        } else {
          const r = rand();
          if (y === y0 + 1 && r < 0.62) px(ctx, x, y, '#5f687d');
          else if (y >= y0 + rowH - 2 && r < 0.42) px(ctx, x, y, '#303542');
          else if (r < 0.16) px(ctx, x, y, '#303542');
          else if (r > 0.88) px(ctx, x, y, '#5f687d');
        }
      }
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** Deep teal-blue river water with subtle pixel ripples (32x32, tileable). */
function buildWaterTile(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(887219);

  ctx.fillStyle = '#1a3b4a';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.22) px(ctx, x, y, '#122936');
      else if (r > 0.84) px(ctx, x, y, '#2a586b');
    }
  }

  // Horizontal wave crests for legible flowing current
  const waveRows = [4, 10, 17, 23, 29];
  for (const wy of waveRows) {
    const startX = Math.floor(rand() * size);
    const len = 7 + Math.floor(rand() * 7);
    for (let i = 0; i < len; i++) {
      const wx = (startX + i) % size;
      px(ctx, wx, wy, i > 1 && i < len - 2 && rand() > 0.5 ? '#4f8496' : '#2a586b');
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** Warm glowing cottage window with dark timber mullions (32x32, clamped). */
function buildHouseWindowWarm(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);

  ctx.fillStyle = '#291e19';
  ctx.fillRect(0, 0, size, size);

  for (let y = 3; y <= 28; y++) {
    for (let x = 3; x <= 28; x++) {
      const dx = (x - 15.5) / 13;
      const dy = (y - 17.5) / 13;
      const d = Math.hypot(dx, dy);
      const checker = (x + y) % 2 === 0;
      if (d < 0.48 || (d < 0.62 && checker)) px(ctx, x, y, '#fff0c2');
      else if (d < 0.92) px(ctx, x, y, '#ffaa44');
      else px(ctx, x, y, '#d97e29');
    }
  }

  // Crossbar mullions
  ctx.fillStyle = '#291e19';
  ctx.fillRect(15, 3, 2, 26);
  ctx.fillRect(3, 15, 26, 2);

  // Subtle lit sill highlight
  ctx.fillStyle = '#5c412c';
  ctx.fillRect(2, 29, 28, 1);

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

  return {
    grassDusk,
    dirtPath,
    timberWall,
    roofShingle,
    cobbleWet,
    waterTile,
    houseWindowWarm,
    dispose() {
      grassDusk.dispose();
      dirtPath.dispose();
      timberWall.dispose();
      roofShingle.dispose();
      cobbleWet.dispose();
      waterTile.dispose();
      houseWindowWarm.dispose();
    },
  };
}
