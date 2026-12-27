import * as THREE from 'three';

export interface MeadowTextures {
  meadowGrass: THREE.CanvasTexture;
  meadowPath: THREE.CanvasTexture;
  stoneWall: THREE.CanvasTexture;
  windmillPlaster: THREE.CanvasTexture;
  windmillRoof: THREE.CanvasTexture;
  sailCanvas: THREE.CanvasTexture;
  streamWater: THREE.CanvasTexture;
  signpostToTown: THREE.CanvasTexture;
  interactBubbleTex: THREE.CanvasTexture;
  npcChenSprite: THREE.CanvasTexture;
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

function createCrispPixelTexture(
  canvas: HTMLCanvasElement,
  repeat: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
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

/** Sunlit spring meadow grass with warm clover specks (32x32, tileable). */
function buildMeadowGrass(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(913001);

  ctx.fillStyle = '#7bb05c';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.16) px(ctx, x, y, '#629648');
      else if (r > 0.8) px(ctx, x, y, '#96c970');
      else if (r > 0.965) px(ctx, x, y, '#fff4cc');
    }
  }

  for (let i = 0; i < 16; i++) {
    const gx = Math.floor(rand() * size);
    const gy = 1 + Math.floor(rand() * (size - 2));
    px(ctx, gx, gy, '#a9db7e');
    px(ctx, gx, gy - 1, '#588c3f');
  }

  return createCrispPixelTexture(canvas, true);
}

/** Warm sandy hillside path (32x32, tileable). */
function buildMeadowPath(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(913019);

  ctx.fillStyle = '#cfb482';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.15) px(ctx, x, y, '#b39562');
      else if (r > 0.82) px(ctx, x, y, '#e3cca0');
    }
  }
  for (let i = 0; i < 10; i++) {
    const pxX = Math.floor(rand() * (size - 1));
    const pxY = Math.floor(rand() * (size - 1));
    px(ctx, pxX, pxY, '#9e8b6b');
    px(ctx, pxX + 1, pxY, '#e3cca0');
  }

  return createCrispPixelTexture(canvas, true);
}

/** Sunlit warm limestone masonry for terrace walls, steps & stone bridge (32x32, tileable). */
function buildStoneWall(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(913037);

  ctx.fillStyle = '#aba79c';
  ctx.fillRect(0, 0, size, size);

  const rowH = 8;
  for (let row = 0; row < 4; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 6;
    for (let y = y0; y < y0 + rowH; y++) {
      for (let x = 0; x < size; x++) {
        const vJoint = (x + offset) % 12 === 0;
        if (y === y0 || vJoint) {
          px(ctx, x, y, '#737067');
        } else {
          const r = rand();
          if (y === y0 + 1 && r < 0.65) px(ctx, x, y, '#cfcbc0');
          else if (r < 0.14) px(ctx, x, y, '#918d82');
          else if (r > 0.86) px(ctx, x, y, '#d9d5ca');
        }
      }
    }
  }

  return createCrispPixelTexture(canvas, true);
}

/** Warm cream stucco plaster with honey-oak timber beams for windmill tower (32x32, tileable). */
function buildWindmillPlaster(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(913053);

  ctx.fillStyle = '#f2e8d3';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.1) px(ctx, x, y, '#dfd2b6');
      else if (r > 0.9) px(ctx, x, y, '#faf5e8');
    }
  }
  ctx.fillStyle = '#855a34';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, 15, size, 2);
  ctx.fillRect(0, 0, 2, size);
  ctx.fillRect(15, 0, 2, size);

  return createCrispPixelTexture(canvas, true);
}

/** Sunlit terracotta shingles matching Sunny Town roofs (32x32, tileable). */
function buildWindmillRoof(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(913071);

  ctx.fillStyle = '#b85c42';
  ctx.fillRect(0, 0, size, size);

  const rowH = 4;
  for (let row = 0; row < size / rowH; row++) {
    const y0 = row * rowH;
    const offset = row % 2 === 0 ? 0 : 4;
    for (let y = y0; y < y0 + rowH; y++) {
      for (let x = 0; x < size; x++) {
        const r = rand();
        if (y === y0 + rowH - 1 || (x + offset) % 8 === 0) {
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

/** Cream linen windmill sail cloth with oak lattice ribs (32x32, clamped). */
function buildSailCanvas(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size);
  const rand = createRng(913097);

  ctx.fillStyle = '#f7efdc';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.12) px(ctx, x, y, '#e5d8bc');
      else if (r > 0.92) px(ctx, x, y, '#fffbf0');
    }
  }

  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, size - 2, size, 2);
  ctx.fillRect(0, 0, 2, size);
  ctx.fillRect(size - 2, 0, 2, size);
  for (let y = 8; y < size; y += 8) {
    ctx.fillRect(0, y, size, 1);
  }
  ctx.fillRect(15, 0, 2, size);

  return createCrispPixelTexture(canvas, false);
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

export function generateMeadowTextures(): MeadowTextures {
  const meadowGrass = buildMeadowGrass();
  const meadowPath = buildMeadowPath();
  const stoneWall = buildStoneWall();
  const windmillPlaster = buildWindmillPlaster();
  const windmillRoof = buildWindmillRoof();
  const sailCanvas = buildSailCanvas();
  const streamWater = buildStreamWater();
  const signpostToTown = buildSignpostToTown();
  const interactBubbleTex = buildInteractBubbleTex();
  const npcChenSprite = renderGridSprite(NPC_CHEN_SPRITE_ROWS, NPC_CHEN_SPRITE_PALETTE);

  return {
    meadowGrass,
    meadowPath,
    stoneWall,
    windmillPlaster,
    windmillRoof,
    sailCanvas,
    streamWater,
    signpostToTown,
    interactBubbleTex,
    npcChenSprite,
    dispose() {
      meadowGrass.dispose();
      meadowPath.dispose();
      stoneWall.dispose();
      windmillPlaster.dispose();
      windmillRoof.dispose();
      sailCanvas.dispose();
      streamWater.dispose();
      signpostToTown.dispose();
      interactBubbleTex.dispose();
      npcChenSprite.dispose();
    },
  };
}
