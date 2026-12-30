import type * as THREE from 'three';
import {
  createContactShadowTexture,
  createCrispPixelTexture,
  createPixelPbrBuilder,
  createWaterGlintTexture,
  type PixelPbrMaps,
} from '../../render/PixelTextureGen';

export interface MeadowTextures {
  meadowGrass: PixelPbrMaps;
  meadowPath: PixelPbrMaps;
  stoneWall: PixelPbrMaps;
  stoneStep: PixelPbrMaps;
  windmillPlaster: PixelPbrMaps;
  windmillPlinth: PixelPbrMaps;
  windmillRoof: PixelPbrMaps;
  woodTimber: PixelPbrMaps;
  sailCanvas: PixelPbrMaps;
  streamWater: THREE.CanvasTexture;
  waterGlint: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  signpostToTown: THREE.CanvasTexture;
  signpostToForest: THREE.CanvasTexture;
  interactBubbleTex: THREE.CanvasTexture;
  npcChenSprite: THREE.CanvasTexture;
  rustyBoxMetal: THREE.CanvasTexture;
  rustyBoxInterior: THREE.CanvasTexture;
  dispose: () => void;
}

export const NPC_CHEN_SPRITE_PALETTE: Record<string, string> = {
  o: '#2b241b', // outline
  h: '#e6cb85', // straw hat light
  H: '#b89852', // straw hat shade
  r: '#8c5838', // hat ribbon
  s: '#ebbf99', // warm skin
  S: '#c99873', // skin shade
  e: '#2b231d', // eyes
  w: '#dad6ce', // tidy short beard
  c: '#f7f0e1', // cream shirt
  C: '#d9ceba', // shirt shade
  v: '#5f7349', // olive work vest
  V: '#425232', // vest shadow
  g: '#7b8f5c', // vest highlight
  p: '#4a4742', // work trousers
  b: '#593b25', // boots & belt
  k: '#d9b057', // brass buckle / oiling wrench
};

export const NPC_CHEN_SPRITE_ROWS: readonly string[] = [
  '........................',
  '........................',
  '.........oooooo.........',
  '.......oohhhhhhoo.......',
  '......ohhhhhhhhhho......',
  '......oHrrrrrrrrHo......',
  '...ooohHHHHHHHHHHhooo...',
  '..oHHHHHHHHHHHHHHHHHHo..',
  '...oooHhhhhhhhhhhHooo...',
  '......osssssssssso......',
  '......osessssessso......',
  '......oSssswssswSo......',
  '......owwwwwwwwwwo......',
  '.......oowwwwwwoo.......',
  '......oocvgvgvgvcoo.....',
  '.....occvvgvvgvvcco.....',
  '....occcvvVvvVvvccco....',
  '....oCCcvvvvvvvvcCCo....',
  '....ossovvvbbvvvosko....',
  '....ossovvkbkvvvooko....',
  '.....oo.ovvvvvvo.oko....',
  '........oVVVVVVo.oko....',
  '........ovvvvvvo..oo....',
  '........opopoppo........',
  '........op.o..po........',
  '........op.o..po........',
  '........op.o..po........',
  '........op.o..po........',
  '........ob.o..bo........',
  '.......oob.o..boo.......',
  '.......ooo.o..ooo.......',
  '........................',
];

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeCanvas(width: number, height = width): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D canvas context for MeadowTextures.');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function renderGridSprite(
  rows: readonly string[],
  palette: Record<string, string>,
): THREE.CanvasTexture {
  const h = rows.length;
  const w = rows[0].length;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return createCrispPixelTexture(canvas, false);
}

/** Sunlit meadow turf with multi-tone grass blades, moss shadows & wildflowers (64x64 PBR, tileable). */
function buildMeadowGrass(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(913001);

  b.fillRect(0, 0, size, size, '#78ad58', 132, 232);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const patch = Math.sin(x * 0.19 + 0.3) + Math.cos(y * 0.22 + 0.9);
      if (patch < -0.9 && r < 0.45) {
        b.set(x, y, '#527d42', 94, 244); // cool olive-moss shadow pocket
      } else if (r < 0.18) {
        b.set(x, y, '#5e8c48', 108, 240);
      } else if (r > 0.8) {
        b.set(x, y, '#86ba62', 154, 228);
      } else if (r > 0.93) {
        b.set(x, y, '#a5d46e', 178, 222);
      }
    }
  }

  // Sunlit grass blade tufts
  for (let i = 0; i < 60; i++) {
    const gx = Math.floor(rand() * size);
    const gy = Math.floor(rand() * size);
    b.set(gx, gy, rand() < 0.4 ? '#b6e07d' : '#a5d46e', 194, 220);
    b.set((gx + 1) % size, gy, '#86ba62', 160, 228);
    b.set(gx, (gy + 1) % size, '#527d42', 94, 246);
  }

  // Subtle scattered wildflowers anchored on dark stems
  for (let i = 0; i < 18; i++) {
    const fx = Math.floor(rand() * size);
    const fy = Math.floor(rand() * size);
    const roll = rand();
    const col = roll < 0.48 ? '#fff4cc' : roll < 0.78 ? '#ffd6de' : '#e8f4ff';
    b.set(fx, fy, col, 198, 220);
    b.set(fx, (fy + 1) % size, '#527d42', 98, 244);
  }

  return b.build(true, true);
}

/** Warm sandy hillside path with pebbles, worn ruts & scattered grass edge fringe (64x64 PBR, tileable). */
function buildMeadowPath(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(913019);

  b.fillRect(0, 0, size, size, '#cfb280', 136, 232);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const rut = Math.sin(x * 0.14 + 0.7) * 0.5 + Math.cos(y * 0.21) * 0.5;
      if (rut < -0.5 && r < 0.36) {
        b.set(x, y, '#94774c', 90, 244);
      } else if (r < 0.16) {
        b.set(x, y, '#a88b5b', 108, 240);
      } else if (r > 0.82) {
        b.set(x, y, '#dec699', 162, 226);
      }
    }
  }

  // Sunlit rounded pebbles with lower contact shadow
  for (let i = 0; i < 56; i++) {
    const sx = Math.floor(rand() * size);
    const sy = Math.floor(rand() * size);
    b.set(sx, sy, '#e8d6b0', 220, 218);
    b.set((sx + 1) % size, sy, rand() < 0.5 ? '#dec699' : '#a88b5b', 178, 226);
    b.set(sx, (sy + 1) % size, '#7f6747', 86, 245);
  }

  // Grass fringe specks along top & bottom rows (y=0..5, 58..63) softening path straight edges
  for (let x = 0; x < size; x++) {
    for (let dy = 0; dy < 6; dy++) {
      const chance = (6 - dy) * 0.14;
      if (rand() < chance) {
        b.set(x, dy, dy < 2 ? '#74a652' : '#588740', 170, 238);
      }
      if (rand() < chance) {
        b.set(x, size - 1 - dy, dy < 2 ? '#74a652' : '#588740', 170, 238);
      }
    }
  }

  return b.build(true, true);
}

/** Heavy limestone masonry terrace wall with moss seams & grounded damp base rows (64x32 PBR, clamped V). */
function buildStoneWall(): PixelPbrMaps {
  const W = 64;
  const H = 32;
  const b = createPixelPbrBuilder(W, H);
  const rand = createRng(913037);

  const palette = ['#b5b0a2', '#ccc7ba', '#9f9b90', '#aba698'];
  const rowH = 8;
  const brickW = 12;

  for (let row = 0; row < H / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 6;
    for (let x = 0; x < W; x++) {
      const bx = Math.floor((x + offset) / brickW);
      const bRand = createRng(913500 + row * 79 + (bx % 6) * 23);
      const tone = palette[Math.floor(bRand() * palette.length)];
      const isChipped = bRand() < 0.11;
      const chipRight = bRand() < 0.5;
      const localX = (x + offset) % brickW;

      for (let dy = 0; dy < rowH; dy++) {
        const y = y0 + dy;
        const seam = dy === 0 || localX === 0;
        const isBaseRoot = y >= 25;

        if (seam) {
          const moss = rand() < (y >= 20 ? 0.36 : 0.14);
          if (moss) {
            b.set(x, y, rand() < 0.55 ? '#527844' : '#416337', 40, 244);
          } else {
            b.set(x, y, isBaseRoot ? '#3b4039' : '#5e5c55', 28 + Math.floor(rand() * 14), isBaseRoot ? 168 : 242);
          }
          continue;
        }

        const r = rand();
        if (isBaseRoot) {
          const moss = r < (y >= 29 ? 0.32 : 0.18);
          const col = moss ? '#416337' : y >= 29 ? '#40473f' : '#5a5b52';
          b.set(x, y, col, 162 + Math.floor(r * 28), moss ? 238 : 134 + Math.floor(r * 32));
          continue;
        }

        const inChip = isChipped && dy === 1 && (chipRight ? localX >= brickW - 2 : localX <= 2);
        if (inChip) {
          b.set(x, y, r < 0.3 ? '#416337' : '#6c6a62', 88, 244);
          continue;
        }

        let col = tone;
        let bump = 176 + Math.floor(r * 34);
        let rough = 200 + Math.floor(r * 30);
        if (dy === 1) {
          col = '#dad5c8';
          bump = 216;
          rough = 198;
        } else if (dy === rowH - 1) {
          col = '#828078';
          bump = 158;
          rough = 224;
        } else if (r < 0.14) {
          col = '#918e85';
          bump = 160;
          rough = 226;
        }
        b.set(x, y, col, bump, rough);
      }
    }
  }

  return b.build(true, false);
}

/** Broad worn limestone flagstones for wide staircases & west stone bridge deck (64x64 PBR, tileable). */
function buildStoneStep(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(913043);

  const palette = ['#b8b3a6', '#ccc8bc', '#aaa59a', '#c2beb2'];
  const rowH = 16;
  const slabW = 16;

  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const sx = Math.floor((x + offset) / slabW);
      const sRand = createRng(913600 + row * 59 + (sx % 4) * 37);
      const tone = palette[Math.floor(sRand() * palette.length)];
      const localX = (x + offset) % slabW;

      for (let dy = 0; dy < rowH; dy++) {
        const y = y0 + dy;
        const seam = dy === 0 || localX === 0;
        if (seam) {
          const moss = rand() < 0.14;
          b.set(x, y, moss ? '#5a7d48' : '#646159', 36 + Math.floor(rand() * 10), moss ? 242 : 234);
          continue;
        }
        const r = rand();
        let col = tone;
        let bump = 178 + Math.floor(r * 24);
        let rough = 196 + Math.floor(r * 28);
        if (dy === 1) {
          col = '#dad6ca';
          bump = 208;
          rough = 194;
        } else if (dy === rowH - 1) {
          col = '#8c887e';
          bump = 165;
          rough = 222;
        } else if (r < 0.12) {
          col = '#9c988d';
          bump = 168;
          rough = 226;
        }
        b.set(x, y, col, bump, rough);
      }
    }
  }

  return b.build(true, true);
}

/** Warm cream stucco plaster with weathered ochre patches, oak half-timber & bottom root darkening (64x64 PBR, clamped V). */
function buildWindmillPlaster(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(913053);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      let col = '#f0e5ce';
      let bump = 128 + Math.floor(r * 28);
      let rough = 212 + Math.floor(r * 28);

      const patch = Math.sin(x * 0.18 + 0.4) * Math.cos(y * 0.15 + 0.8);
      if (patch < -0.45 && r < 0.55) {
        col = '#d1c1a3'; // weathered ochre stucco stain
        bump = 100;
        rough = 234;
      } else if (r < 0.12) {
        col = '#e3d5b8';
        bump = 118;
      } else if (r > 0.9) {
        col = '#faf4e6';
        bump = 156;
        rough = 208;
      }

      // Honey-oak half-timber beams with grain & knots
      const isBeamH = y < 4 || (y >= 30 && y < 34);
      const isBeamV = x < 4 || (x >= 30 && x < 34);
      if (isBeamH || isBeamV) {
        const edge = y === 0 || y === 3 || y === 30 || y === 33 || x === 0 || x === 3 || x === 30 || x === 33;
        const knot = (x === 17 && y === 31) || (x === 31 && y === 15);
        if (knot) {
          col = '#4a2f1a';
          bump = 114;
          rough = 238;
        } else {
          col = edge ? '#5e3d22' : r < 0.28 ? '#6b472b' : '#7a512e';
          bump = 202 + Math.floor(r * 18);
          rough = 208 + Math.floor(r * 24);
        }
      }

      // Bottom 8 rows (y=56..63): weathered darkening & moss grounding into stone plinth
      if (y >= 56) {
        const moss = r < (y >= 61 ? 0.26 : 0.1);
        if (y >= 61) {
          col = moss ? '#486b3c' : '#8a7d68';
          bump = 110 + Math.floor(r * 26);
          rough = moss ? 242 : 234;
        } else {
          col = moss ? '#527844' : '#b8a88d';
          bump = 118 + Math.floor(r * 24);
          rough = 232;
        }
      }

      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, false);
}

/** Chunky weathered foundation stones for hero windmill base with mossy contact-darkened foot (64x32 PBR, clamped V). */
function buildWindmillPlinth(): PixelPbrMaps {
  const W = 64;
  const H = 32;
  const b = createPixelPbrBuilder(W, H);
  const rand = createRng(913061);

  const palette = ['#9e9a8f', '#b5b0a4', '#8f8b81', '#a8a397'];
  const rowH = 8;
  const brickW = 14;

  for (let row = 0; row < H / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 7;
    for (let x = 0; x < W; x++) {
      const bx = Math.floor((x + offset) / brickW);
      const bRand = createRng(913700 + row * 89 + (bx % 5) * 41);
      const tone = palette[Math.floor(bRand() * palette.length)];
      const localX = (x + offset) % brickW;

      for (let dy = 0; dy < rowH; dy++) {
        const y = y0 + dy;
        const seam = dy === 0 || localX === 0;
        const isRoot = y >= 24;

        if (seam) {
          const moss = rand() < (y >= 18 ? 0.42 : 0.16);
          b.set(x, y, moss ? '#486b3c' : '#4a4842', 26 + Math.floor(rand() * 14), 240);
          continue;
        }

        const r = rand();
        if (isRoot) {
          const moss = r < (y >= 28 ? 0.36 : 0.2);
          b.set(
            x,
            y,
            moss ? '#486b3c' : y >= 28 ? '#4c4b44' : '#6b6961',
            168 + Math.floor(r * 34),
            moss ? 240 : 218 + Math.floor(r * 22),
          );
        } else {
          const col = dy === 1 ? '#cbc6ba' : dy === rowH - 1 ? '#7d7a72' : tone;
          b.set(x, y, col, dy === 1 ? 222 : 172 + Math.floor(r * 34), 202 + Math.floor(r * 28));
        }
      }
    }
  }

  return b.build(true, false);
}

/** Sunlit terracotta roof shingles matching Sunny River Town (64x64 PBR, tileable). */
function buildWindmillRoof(): PixelPbrMaps {
  const size = 64;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(913071);

  const rowH = 4;
  const tileW = 8;
  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 4;
    for (let x = 0; x < size; x++) {
      const tx = Math.floor((x + offset) / tileW);
      const tRand = createRng(913800 + row * 113 + (tx % 8) * 19);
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

/** Oak plank grain with longitudinal streaks, seams & knots (32x32 PBR, tileable). */
function buildWoodTimber(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(913083);

  for (let y = 0; y < size; y++) {
    const seamH = y % 8 === 0;
    for (let x = 0; x < size; x++) {
      if (seamH) {
        b.set(x, y, '#4f331e', 40, 234);
        continue;
      }
      const r = rand();
      const grain = Math.sin(x * 0.28 + y * 0.72) * 0.5 + 0.5;
      let col = '#9c6e44';
      let bump = 166 + Math.floor(r * 22);
      let rough = 198 + Math.floor(r * 24);
      if (y % 8 === 1 && r < 0.68) {
        col = '#c29364';
        bump = 192;
        rough = 194;
      } else if (grain < 0.3 || r < 0.14) {
        col = '#6b472b';
        bump = 144;
        rough = 222;
      }
      b.set(x, y, col, bump, rough);
    }
  }
  b.set(11, 4, '#3f2817', 110, 232);
  b.set(12, 4, '#5e4028', 124, 226);
  b.set(22, 19, '#3f2817', 110, 232);
  return b.build(true, true);
}

/** Woven cream linen windmill sail cloth with wind-fold shading & raised oak lattice ribs (32x32 PBR, clamped). */
function buildSailCanvas(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(913097);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const isRib =
        y < 2 || y >= size - 2 || x < 2 || x >= size - 2 || y % 8 === 0 || (x >= 15 && x < 17);
      if (isRib) {
        const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1 || x === 16;
        b.set(x, y, edge ? '#5c3b20' : '#7a5230', 198 + Math.floor(r * 20), 200 + Math.floor(r * 24));
      } else {
        // Woven cross-hatch + subtle diagonal wind-fold shading
        const weave = (x + y) % 2 === 0;
        const fold = (x + y * 0.5) % 9;
        let col = weave ? '#f7efdc' : '#eadec2';
        let bump = weave ? 148 : 124;
        let rough = 220 + Math.floor(r * 20);
        if (fold < 1.8) {
          col = '#ded0b2';
          bump = 116;
          rough = 238;
        } else if (r > 0.9) {
          col = '#fffbf0';
          bump = 156;
          rough = 214;
        }
        b.set(x, y, col, bump, rough);
      }
    }
  }

  return b.build(false, false);
}

/** Bright turquoise countryside brook (32x32, tileable). */
function buildStreamWater(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(913111);

  ctx.fillStyle = '#409fb8';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.2) px(ctx, x, y, '#2c8099');
      else if (r > 0.84) px(ctx, x, y, '#6bc2d6');
    }
  }

  for (const wy of [4, 11, 18, 25]) {
    const startX = Math.floor(rand() * size);
    const len = 6 + Math.floor(rand() * 7);
    for (let i = 0; i < len; i++) {
      const wx = (startX + i) % size;
      px(ctx, wx, wy, i > 1 && i < len - 2 && rand() > 0.4 ? '#dff7ff' : '#85d3e6');
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** Crisp wooden signpost pointing West (<-) back toward Sunny Town. */
function buildSignpostToTown(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(96, 48);
  ctx.fillStyle = '#5c3c22';
  ctx.fillRect(0, 0, 96, 48);
  ctx.fillStyle = '#a87c4f';
  ctx.fillRect(19, 3, 74, 42);
  ctx.beginPath();
  ctx.moveTo(19, 3);
  ctx.lineTo(3, 24);
  ctx.lineTo(19, 45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d4ad7d';
  ctx.fillRect(22, 6, 68, 5);
  ctx.fillStyle = '#755030';
  ctx.fillRect(22, 36, 68, 4);

  // Left pixel arrow
  ctx.fillStyle = '#3b2414';
  ctx.fillRect(18, 22, 14, 4);
  ctx.fillRect(18, 16, 4, 16);
  ctx.fillRect(14, 19, 4, 10);
  ctx.fillRect(10, 22, 4, 4);

  ctx.fillStyle = '#2d1c10';
  ctx.font = 'bold 14px "Noto Serif SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('晴昼镇', 37, 24);

  return createCrispPixelTexture(canvas, false);
}

/** Crisp 16x16 floating speech bubble icon. */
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

/** Weathered dark iron-olive maintenance box with pixel rust patches & rivets (32x32). */
function buildRustyBoxMetal(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(160101);

  ctx.fillStyle = '#4d575e';
  ctx.fillRect(0, 0, size, size);

  // Subtle metallic panel grain & edge bevels
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (x === 0 || y === 0 || x === size - 1 || y === size - 1) {
        px(ctx, x, y, '#2f363b');
      } else if (x === 1 || y === 1) {
        px(ctx, x, y, '#6a757d');
      } else if (x === size - 2 || y === size - 2) {
        px(ctx, x, y, '#3c444a');
      } else if (r < 0.16) {
        px(ctx, x, y, '#3c444a');
      } else if (r > 0.88) {
        px(ctx, x, y, '#5f6a73');
      }
    }
  }

  // Crisp pixel rust patches near seams & corners
  const rustClusters: Array<[number, number, number]> = [
    [5, 6, 4], [24, 9, 4], [8, 25, 5], [22, 23, 4], [15, 27, 3],
  ];
  for (const [cx, cy, rad] of rustClusters) {
    for (let y = Math.max(1, cy - rad); y < Math.min(size - 1, cy + rad); y++) {
      for (let x = Math.max(1, cx - rad); x < Math.min(size - 1, cx + rad); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= rad - (rand() * 1.4)) {
          px(ctx, x, y, rand() < 0.48 ? '#8f4a2e' : rand() < 0.8 ? '#a85c37' : '#6e3722');
        }
      }
    }
  }

  // Corner iron rivets
  for (const [rx, ry] of [[3, 3], [27, 3], [3, 27], [27, 27]]) {
    ctx.fillStyle = '#2d3338';
    ctx.fillRect(rx, ry, 2, 2);
    px(ctx, rx, ry, '#7c8791');
  }

  // Central horizontal seam bar
  ctx.fillStyle = '#333a40';
  ctx.fillRect(2, 15, size - 4, 2);
  return createCrispPixelTexture(canvas, false);
}

/** Dark oiled steel interior floor visible once the rusty box lid swings open (16x16). */
function buildRustyBoxInterior(): THREE.CanvasTexture {
  const size = 16;
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#202429';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#2b3036';
  ctx.fillRect(2, 2, 12, 12);
  // Empty boot impression recess & subtle brass oil sheen dots
  ctx.fillStyle = '#181b1f';
  ctx.fillRect(4, 5, 8, 6);
  px(ctx, 3, 3, '#4c545c');
  px(ctx, 12, 12, '#694e32');
  return createCrispPixelTexture(canvas, false);
}

function buildSignpostToForest(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(96, 48);
  ctx.fillStyle = '#5c3c22';
  ctx.fillRect(0, 0, 96, 48);
  ctx.fillStyle = '#a87c4f';
  ctx.fillRect(3, 3, 74, 42);
  ctx.beginPath();
  ctx.moveTo(77, 3);
  ctx.lineTo(93, 24);
  ctx.lineTo(77, 45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d4ad7d';
  ctx.fillRect(6, 6, 68, 5);
  ctx.fillStyle = '#755030';
  ctx.fillRect(6, 36, 68, 4);

  // Right pixel arrow
  ctx.fillStyle = '#2d4726';
  ctx.fillRect(64, 22, 14, 4);
  ctx.fillRect(74, 16, 4, 16);
  ctx.fillRect(78, 19, 4, 10);
  ctx.fillRect(82, 22, 4, 4);

  ctx.fillStyle = '#2d1c10';
  ctx.font = 'bold 13px "Noto Serif SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('风声林', 10, 24);

  return createCrispPixelTexture(canvas, false);
}

export function generateMeadowTextures(): MeadowTextures {
  const meadowGrass = buildMeadowGrass();
  const meadowPath = buildMeadowPath();
  const stoneWall = buildStoneWall();
  const stoneStep = buildStoneStep();
  const windmillPlaster = buildWindmillPlaster();
  const windmillPlinth = buildWindmillPlinth();
  const windmillRoof = buildWindmillRoof();
  const woodTimber = buildWoodTimber();
  const sailCanvas = buildSailCanvas();
  const streamWater = buildStreamWater();
  const waterGlint = createWaterGlintTexture(913777);
  const contactShadow = createContactShadowTexture();
  const signpostToTown = buildSignpostToTown();
  const signpostToForest = buildSignpostToForest();
  const interactBubbleTex = buildInteractBubbleTex();
  const npcChenSprite = renderGridSprite(NPC_CHEN_SPRITE_ROWS, NPC_CHEN_SPRITE_PALETTE);
  const rustyBoxMetal = buildRustyBoxMetal();
  const rustyBoxInterior = buildRustyBoxInterior();

  return {
    meadowGrass,
    meadowPath,
    stoneWall,
    stoneStep,
    windmillPlaster,
    windmillPlinth,
    windmillRoof,
    woodTimber,
    sailCanvas,
    streamWater,
    waterGlint,
    contactShadow,
    signpostToTown,
    signpostToForest,
    interactBubbleTex,
    npcChenSprite,
    rustyBoxMetal,
    rustyBoxInterior,
    dispose() {
      meadowGrass.dispose();
      meadowPath.dispose();
      stoneWall.dispose();
      stoneStep.dispose();
      windmillPlaster.dispose();
      windmillPlinth.dispose();
      windmillRoof.dispose();
      woodTimber.dispose();
      sailCanvas.dispose();
      streamWater.dispose();
      waterGlint.dispose();
      contactShadow.dispose();
      signpostToTown.dispose();
      signpostToForest.dispose();
      interactBubbleTex.dispose();
      npcChenSprite.dispose();
      rustyBoxMetal.dispose();
      rustyBoxInterior.dispose();
    },
  };
}
