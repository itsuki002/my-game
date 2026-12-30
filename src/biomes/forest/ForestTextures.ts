import type * as THREE from 'three';
import {
  createContactShadowTexture,
  createCrispPixelTexture,
  createPixelPbrBuilder,
  type PixelPbrMaps,
} from '../../render/PixelTextureGen';

export interface ForestTextures {
  forestMossGrass: PixelPbrMaps;
  forestDirtTrail: PixelPbrMaps;
  forestStoneSlab: PixelPbrMaps;
  forestBark: PixelPbrMaps;
  sluiceIronGate: PixelPbrMaps;
  sluiceStoneArch: PixelPbrMaps;
  contactShadow: THREE.CanvasTexture;
  signpostToMeadow: THREE.CanvasTexture;
  enemyBoarSprite: THREE.CanvasTexture;
  enemyBeetleSprite: THREE.CanvasTexture;
  enemyMothSprite: THREE.CanvasTexture;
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

function makeCanvas(width: number, height = width): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for forest textures.');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function renderGridSprite(
  rows: ReadonlyArray<string>,
  palette: Readonly<Record<string, string>>,
): THREE.CanvasTexture {
  const h = rows.length;
  const w = rows[0]?.length ?? 24;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return createCrispPixelTexture(canvas, false);
}

/** Sunny woodland moss turf with sunlit clover tufts & soft pine needles (32x32). */
function buildForestMossGrass(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(170201);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const wave = ((x * 3 + y * 5) % 11 === 0) ? 1 : 0;
      let col = '#689d4e';
      let bump = 128;
      let rough = 228;
      if (r < 0.16) {
        col = '#4c7a3b';
        bump = 104;
        rough = 240;
      } else if (r < 0.34) {
        col = '#5a8e43';
        bump = 116;
        rough = 234;
      } else if (r > 0.87) {
        col = '#8fc162';
        bump = 154;
        rough = 216;
      } else if (r > 0.72 || wave) {
        col = '#78ae56';
        bump = 142;
        rough = 222;
      }
      if (r > 0.965) {
        // Tiny warm-gold clover or dried needle fleck
        col = (x + y) % 2 === 0 ? '#d8cf84' : '#b78950';
        bump = 160;
        rough = 210;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, true);
}

/** Warm ochre forest footpath speckled with pebbles and fallen green/amber leaves (32x32). */
function buildForestDirtTrail(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(170202);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      let col = '#b59062';
      let bump = 126;
      let rough = 232;
      if (r < 0.14) {
        col = '#8e6c45';
        bump = 102;
        rough = 242;
      } else if (r < 0.32) {
        col = '#a37e52';
        bump = 114;
        rough = 236;
      } else if (r > 0.86) {
        col = '#cbb082';
        bump = 150;
        rough = 218;
      } else if (r > 0.955) {
        col = '#7f9c54';
        bump = 156;
        rough = 220;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  // Scattered flat stone pebbles
  for (const [px0, py0] of [[6, 8], [21, 14], [12, 25], [27, 4]]) {
    b.set(px0, py0, '#9fa6a8', 170, 206);
    b.set(px0 + 1, py0, '#858d91', 158, 214);
  }

  return b.build(true, true);
}

/** Mossy blue-grey woodland terrace wall & step slabs (32x32). */
function buildForestStoneSlab(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(170203);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 8);
    const inHorizJoint = y % 8 === 0;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const inVertJoint = (x + offset) % 16 === 0;
      const r = rand();
      if (inHorizJoint || inVertJoint) {
        // Subtle moss growing in lower joints
        const mossy = y < 10 || r > 0.62;
        b.set(x, y, mossy ? '#567844' : '#4a5259', 82, 246);
        continue;
      }
      let col = '#848f94';
      let bump = 138;
      let rough = 222;
      if (y % 8 === 1) {
        col = '#9ca8ad';
        bump = 158;
        rough = 212;
      } else if (y < 4 && r > 0.45) {
        col = '#67924f';
        bump = 152;
        rough = 232;
      } else if (r < 0.2) {
        col = '#6d787d';
        bump = 116;
        rough = 232;
      } else if (r > 0.85) {
        col = '#95a0a6';
        bump = 148;
        rough = 216;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, true);
}

/** Warm weathered cedar bark for fallen logs, stumps & trail posts (32x32). */
function buildForestBark(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(170204);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = x % 4;
      const r = rand();
      let col = '#6f4c32';
      let bump = 128;
      let rough = 236;
      if (grain === 0) {
        col = '#4c3220';
        bump = 96;
        rough = 246;
      } else if (grain === 1 && r > 0.35) {
        col = '#8a6142';
        bump = 154;
        rough = 224;
      } else if (r < 0.14) {
        col = '#5a3d27';
        bump = 110;
        rough = 242;
      } else if (y < 3 && r > 0.6) {
        col = '#638b48';
        bump = 160;
        rough = 232;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, true);
}

/** Dark weathered riveted iron floodgate with rust streaks (32x32). */
function buildSluiceIronGate(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(170205);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const border = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      const seam = x === 15 || x === 16 || y === 10 || y === 21;
      const r = rand();
      if (border || seam) {
        b.set(x, y, '#2a3036', 92, 232);
        continue;
      }
      let col = '#444e57';
      let bump = 132;
      let rough = 196;
      if (r < 0.18) {
        col = '#38414a';
        bump = 118;
        rough = 208;
      } else if (r > 0.86) {
        col = '#56626e';
        bump = 148;
        rough = 186;
      }
      if ((y > 18 && r > 0.72) || (Math.abs(x - 15) <= 2 && r > 0.55)) {
        col = r > 0.84 ? '#945232' : '#733e26';
        bump = 152;
        rough = 236;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  // Iron rivets along panels
  for (const ry of [4, 15, 26]) {
    for (const rx of [4, 12, 19, 27]) {
      b.set(rx, ry, '#73808c', 182, 170);
      b.set(rx, ry + 1, '#262b30', 100, 224);
    }
  }

  return b.build(false, false);
}

/** Cut-stone mossy arch surround for the old forest sluice gate (32x32). */
function buildSluiceStoneArch(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(170206);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 8);
    const hJoint = y % 8 === 0;
    const shift = row % 2 === 0 ? 0 : 6;
    for (let x = 0; x < size; x++) {
      const vJoint = (x + shift) % 12 === 0;
      const r = rand();
      if (hJoint || vJoint) {
        b.set(x, y, r > 0.5 ? '#4c6d3d' : '#40474d', 84, 246);
        continue;
      }
      let col = '#757f85';
      let bump = 136;
      let rough = 226;
      if (y < 6 && r > 0.38) {
        col = '#5a8847';
        bump = 156;
        rough = 232;
      } else if (r < 0.22) {
        col = '#5f696e';
        bump = 114;
        rough = 234;
      } else if (r > 0.82) {
        col = '#8c969c';
        bump = 150;
        rough = 216;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, true);
}

/** Wooden signpost pointing West (<-) back toward Windmill Meadow (96x48). */
function buildSignpostToMeadow(): THREE.CanvasTexture {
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
  ctx.font = 'bold 13px "Noto Serif SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('风车坡', 36, 24);

  return createCrispPixelTexture(canvas, false);
}

// 24x32 roaming pixel enemy sprites (original woodland designs)
const BOAR_ROWS: ReadonlyArray<string> = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '..........k..k..........',
  '.........kgkkgk.........',
  '........kkbbbbkk........',
  '.......kbBbbbbbkk.......',
  '......kBBbGbbbbbkk......',
  '.....kBBbbbbGbbBbbk.....',
  '....kBBbbbbbbbBBbbbk....',
  '...kBBbggggbBBbbbbbtk...',
  '...kBbbkbbkBBbbbbbbtk...',
  '..kBbbbbbBbbBbbbbbbtk...',
  '..kBbbwbbbbBbbbbbBbtk...',
  '..kBbwwkbbBbbbbbbBbk....',
  '..kBbbksskkBBBBBBbk.....',
  '...kBkkssskkkbbkbbk.....',
  '....kk..kk..kk..kk......',
  '........kb..kb..kb......',
  '........kb..kb..kb......',
  '........kb..kb..kb......',
  '........kk..kk..kk......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BOAR_PALETTE: Readonly<Record<string, string>> = {
  k: '#2c1e16',
  b: '#7a523b',
  B: '#9c6e52',
  g: '#4d7c3f',
  G: '#6fa054',
  w: '#f4ebd4',
  s: '#c97e6e',
  t: '#543526',
};

const BEETLE_ROWS: ReadonlyArray<string> = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '..........kk............',
  '.........khhk...........',
  '........khhk............',
  '.......khhk..kkkk.......',
  '......kkkkkkkmGGmkk.....',
  '.....kSSsSSmmGGmmGmk....',
  '....kSSSSSSmGGGGmGmmk...',
  '....kSssSSSmGGmmGGmMk...',
  '...kSSSSsSSmmGGGGmmmMk..',
  '...kSSSsSSSmGGGGmMMmMk..',
  '...kSSSSSSmMMMMmmMMmk...',
  '....kSSssSmMMMMMMMMk....',
  '....kSSkskMMMMkMMMk.....',
  '.....kk..kk..kk..kk.....',
  '.....kk..kk..kk..kk.....',
  '....k..kk..kk..kk..k....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BEETLE_PALETTE: Readonly<Record<string, string>> = {
  k: '#1f281f',
  h: '#d9c68d',
  m: '#4f8545',
  G: '#78b35a',
  M: '#355c33',
  S: '#4e5d6b',
  s: '#6c8091',
};

const MOTH_ROWS: ReadonlyArray<string> = [
  '........................',
  '........................',
  '........................',
  '........................',
  '..........k..k..........',
  '.........ka..ak.........',
  '........kk.kk.kk........',
  '....kkkk..kcck..kkkk....',
  '..kkLLLLkkcCCckkLLLLkk..',
  '.kLLwwLLLkcEEckLLLwwLLk.',
  '.kLwwwLLLLkcckLLLLwwwLk.',
  'kLLwwLLLLLLccLLLLLLwwLLk',
  'kLLLLLccLLLbbLLLccLLLLLk',
  'kLLLLLccLLkbbkLLccLLLLLk',
  '.kLLLLLLLkkbbkkLLLLLLLk.',
  '..kLLLLLLkBBBBkLLLLLLk..',
  '...kkLLLLkkbbkkLLLLkk...',
  '...kLLLLk..kk..kLLLLk...',
  '....kLllk......kllLk....',
  '....kllk........kllk....',
  '.....kk..........kk.....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const MOTH_PALETTE: Readonly<Record<string, string>> = {
  k: '#26333d',
  a: '#9fc5d6',
  c: '#c8eef5',
  C: '#ebfaff',
  E: '#ffdfa0',
  L: '#8ec4d4',
  l: '#5f91a3',
  w: '#f4f9fa',
  b: '#5c6b75',
  B: '#7d8f9c',
};

export function createForestEnemySpriteTexture(
  id: 'thorn_boar' | 'moss_beetle' | 'mist_moth',
): THREE.CanvasTexture {
  if (id === 'thorn_boar') return renderGridSprite(BOAR_ROWS, BOAR_PALETTE);
  if (id === 'moss_beetle') return renderGridSprite(BEETLE_ROWS, BEETLE_PALETTE);
  return renderGridSprite(MOTH_ROWS, MOTH_PALETTE);
}

export function generateForestTextures(): ForestTextures {
  const forestMossGrass = buildForestMossGrass();
  const forestDirtTrail = buildForestDirtTrail();
  const forestStoneSlab = buildForestStoneSlab();
  const forestBark = buildForestBark();
  const sluiceIronGate = buildSluiceIronGate();
  const sluiceStoneArch = buildSluiceStoneArch();
  const contactShadow = createContactShadowTexture();
  const signpostToMeadow = buildSignpostToMeadow();
  const enemyBoarSprite = renderGridSprite(BOAR_ROWS, BOAR_PALETTE);
  const enemyBeetleSprite = renderGridSprite(BEETLE_ROWS, BEETLE_PALETTE);
  const enemyMothSprite = renderGridSprite(MOTH_ROWS, MOTH_PALETTE);

  return {
    forestMossGrass,
    forestDirtTrail,
    forestStoneSlab,
    forestBark,
    sluiceIronGate,
    sluiceStoneArch,
    contactShadow,
    signpostToMeadow,
    enemyBoarSprite,
    enemyBeetleSprite,
    enemyMothSprite,
    dispose() {
      forestMossGrass.dispose();
      forestDirtTrail.dispose();
      forestStoneSlab.dispose();
      forestBark.dispose();
      sluiceIronGate.dispose();
      sluiceStoneArch.dispose();
      contactShadow.dispose();
      signpostToMeadow.dispose();
      enemyBoarSprite.dispose();
      enemyBeetleSprite.dispose();
      enemyMothSprite.dispose();
    },
  };
}
