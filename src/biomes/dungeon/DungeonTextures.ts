import * as THREE from 'three';
import {
  createContactShadowTexture,
  createCrispPixelTexture,
  createPixelPbrBuilder,
  type PixelPbrMaps,
} from '../../render/PixelTextureGen';

export interface DungeonTextures {
  culvertBrick: PixelPbrMaps;
  culvertStoneFloor: PixelPbrMaps;
  culvertWater: THREE.CanvasTexture;
  ironBridgeDeck: PixelPbrMaps;
  brassChestTex: PixelPbrMaps;
  signpostToForest: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  enemyCrabSprite: THREE.CanvasTexture;
  enemyAutomatonSprite: THREE.CanvasTexture;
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
    throw new Error('Failed to create 2D canvas context for dungeon textures.');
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
      const color = palette[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return createCrispPixelTexture(canvas, false);
}

/** Warm weathered vintage red-ochre culvert brick wall with damp lower mortar joints (32x32). */
function buildCulvertBrick(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(180001);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 8);
    const inHorizJoint = y % 8 === 0;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const inVertJoint = (x + offset) % 16 === 0;
      const r = rand();
      if (inHorizJoint || inVertJoint) {
        const damp = y > 22 && r > 0.35;
        b.set(x, y, damp ? '#4e5d52' : '#635852', 84, 246);
        continue;
      }
      let col = '#a25c49';
      let bump = 138;
      let rough = 224;
      if (y % 8 === 1) {
        col = '#ba735c';
        bump = 158;
        rough = 212;
      } else if (r < 0.2) {
        col = '#8b4c3d';
        bump = 118;
        rough = 236;
      } else if (r > 0.84) {
        col = '#b06a55';
        bump = 150;
        rough = 218;
      }
      if (y > 24 && r > 0.62) {
        col = '#6f6e52';
        rough = 232;
      }
      b.set(x, y, col, bump, rough);
    }
  }
  return b.build(true, true);
}

/** Bright, readable damp blue-grey dressed culvert flagstones (32x32). */
function buildCulvertStoneFloor(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(180002);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 8);
    const hJoint = y % 8 === 0;
    const shift = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const vJoint = (x + shift) % 16 === 0;
      const r = rand();
      if (hJoint || vJoint) {
        b.set(x, y, r > 0.72 ? '#5d7a6e' : '#586470', 88, 244);
        continue;
      }
      let col = '#9aa8b4';
      let bump = 138;
      let rough = 214;
      if (y % 8 === 1) {
        col = '#b5c2cc';
        bump = 156;
        rough = 200;
      } else if (r < 0.18) {
        col = '#8795a1';
        bump = 122;
        rough = 224;
      } else if (r > 0.86) {
        col = '#adb9c4';
        bump = 148;
        rough = 206;
      }
      // Subtle shallow moisture sheen flecks for daylight culvert look
      if ((x === 5 || x === 6) && y >= 11 && y <= 13) {
        col = '#b7d0da';
        rough = 150;
      }
      b.set(x, y, col, bump, rough);
    }
  }
  return b.build(true, true);
}

/** Luminous turquoise-teal shallow canal water with crisp pixel foam/ripple bands (32x32). */
function buildCulvertWater(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(180003);

  ctx.fillStyle = '#4c9eb2';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (r < 0.2) {
        ctx.fillStyle = '#3f8a9e';
        ctx.fillRect(x, y, 1, 1);
      } else if (r > 0.86) {
        ctx.fillStyle = '#62b6c8';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Horizontal pixel ripple bands
  const bands: Array<[number, number, number, string]> = [
    [2, 5, 8, '#8ed6e3'],
    [16, 11, 7, '#a8e6f0'],
    [8, 19, 10, '#82cfe0'],
    [22, 26, 6, '#aeeaf2'],
  ];
  for (const [bx, by, bw, col] of bands) {
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw, 1);
    ctx.fillStyle = '#5eb0c2';
    ctx.fillRect(bx + 1, by + 1, Math.max(1, bw - 2), 1);
  }

  const tex = createCrispPixelTexture(canvas, true);
  tex.repeat.set(6, 1);
  return tex;
}

/** Riveted iron grate & stone walkway deck for the retractable culvert bridge (32x32). */
function buildIronBridgeDeck(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(180004);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const border = x < 2 || x >= size - 2 || y < 2 || y >= size - 2;
      const rib = y % 8 === 0 || x % 8 === 0;
      const r = rand();
      if (border) {
        b.set(x, y, '#8f6f42', 166, 196);
        continue;
      }
      if (rib) {
        b.set(x, y, '#4a555e', 162, 188);
        continue;
      }
      const col = r < 0.25 ? '#66717a' : r > 0.8 ? '#87939c' : '#737f88';
      b.set(x, y, col, 128, 206);
    }
  }
  for (const [rx, ry] of [[3, 3], [28, 3], [3, 28], [28, 28], [15, 3], [15, 28]]) {
    b.set(rx, ry, '#d4af59', 190, 155);
  }
  return b.build(true, true);
}

/** Riveted brass-and-oak guard chest texture (32x32). */
function buildBrassChestTex(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(180005);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const frame = x < 3 || x >= size - 3 || y < 3 || y >= size - 3;
      const strap = x === 10 || x === 11 || x === 20 || x === 21 || y === 15 || y === 16;
      const r = rand();
      if (frame || strap) {
        b.set(x, y, r > 0.65 ? '#e0b857' : '#b88e35', 168, 165);
        continue;
      }
      const col = y % 4 === 0 ? '#6e4a2b' : r > 0.72 ? '#91643c' : '#7d5533';
      b.set(x, y, col, 132, 218);
    }
  }
  // Central brass pressure clasp
  for (let y = 13; y <= 18; y++) {
    for (let x = 13; x <= 18; x++) {
      const inner = x >= 14 && x <= 17 && y >= 14 && y <= 17;
      b.set(x, y, inner ? '#f5dc8c' : '#855c20', 188, 148);
    }
  }
  return b.build(false, false);
}

/** Wooden signpost pointing South (↓) back to Wild Forest (96x48). */
function buildSignpostToForest(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(96, 48);
  ctx.fillStyle = '#533924';
  ctx.fillRect(0, 0, 96, 48);
  ctx.fillStyle = '#9c754d';
  ctx.fillRect(3, 3, 90, 42);
  ctx.fillStyle = '#cfa778';
  ctx.fillRect(6, 6, 84, 5);
  ctx.fillStyle = '#6c4b2f';
  ctx.fillRect(6, 36, 84, 4);

  // Downward pixel arrow
  ctx.fillStyle = '#332012';
  ctx.fillRect(16, 14, 4, 14);
  ctx.fillRect(10, 24, 16, 4);
  ctx.fillRect(13, 28, 10, 4);
  ctx.fillRect(16, 32, 4, 4);

  ctx.fillStyle = '#2b1b0f';
  ctx.font = 'bold 13px "Noto Serif SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('风声林', 34, 24);

  return createCrispPixelTexture(canvas, false);
}

// 24x32 Elite: Rusty Sluice Crab (sluice_crab) facing left
const CRAB_ROWS: ReadonlyArray<string> = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '....kkk.................',
  '...kCCck......kkkkk.....',
  '..kCrrCck...kkrrrrrkk...',
  '.kCrrkCck..krRRRRRrrrk..',
  '.kCrk..kk.krRrrMMrrRrrk.',
  '.kCCck..kkrRRrMgMrRRrrk.',
  '..krrkk.krrRrrMMrrRrRrk.',
  '..kCrrk.krRkeekeeekRrrk.',
  '...krrkkkrrRrrrrrrrRrrk.',
  '....kkrrrRrrrrrrrrrRrrk.',
  '...krrkrrRRrrrrrrrRRkrk.',
  '..krk..krrRRRRRRRRrk.krk',
  '.krk...krk.krrrrrk...krk',
  '.kk...krk..kk...kk....kk',
  '......kk...kr...rk......',
  '...........kk...kk......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const CRAB_PALETTE: Readonly<Record<string, string>> = {
  k: '#241b17',
  r: '#8f4c34',
  R: '#b56746',
  C: '#d69754',
  c: '#a66d36',
  M: '#5c8a56',
  g: '#84b876',
  e: '#ffe29c',
};

// 32x40 Mini-Boss: Weathered Brass Hydraulic Automaton (bronze_automaton) facing left
const AUTOMATON_ROWS: ReadonlyArray<string> = [
  '................................',
  '................................',
  '..............kkkk..............',
  '.............kggggk.............',
  '............kgGGGGgk............',
  '.............kssssk.............',
  '...........kkkBBBBkkk...........',
  '..........kBbbbbbbbbBk..........',
  '.........kbBbbGGGGbbBbk.........',
  '.........kbBbkeCCekbBbk.........',
  '.........kbBbbGGGGbbBbk.........',
  '..........kbbBBBBBBbbk..........',
  '.......kkkkssBBBBBBsskkkk.......',
  '......kBBBBkkBggggBkkBBBBk......',
  '.....kBbbbBkbBggggBbkbBbbbBk....',
  '....kBbbBbk.kbBWWBbk.kbBbbBk....',
  '...kBbbBbk..kBWrWWBk..kbBbbBk...',
  '..kBbbBbk...kBWWrWBk...kbBbbBk..',
  '..kGGGGBk...kbBWWBbk...kBGGGGk..',
  '..kGGggk....kbbBBbbk....kggGGk..',
  '.kssGGssk...kBBBBBBk...kssGGssk.',
  '.kGGGGGGk...kbbssbbk...kGGGGGGk.',
  '.kGggggGk...kBBBBBBk...kGggggGk.',
  '..kGGGGk....kbBbbBbk....kGGGGk..',
  '..kkkkkk....kbBkkBbk....kkkkkk..',
  '............kBBkkBBk............',
  '...........kBbbkkbbBk...........',
  '...........kbBkkkBbbk...........',
  '...........kBbk..kbBk...........',
  '...........kBbk..kbBk...........',
  '..........kGGgk..kgGGk..........',
  '..........kBbbk..kbbBk..........',
  '..........kBbbk..kbbBk..........',
  '.........kGGGGk..kGGGGk.........',
  '.........kbbbbk..kbbbbk.........',
  '.........kkkkkk..kkkkkk.........',
  '................................',
  '................................',
  '................................',
  '................................',
];

const AUTOMATON_PALETTE: Readonly<Record<string, string>> = {
  k: '#1f1a16',
  b: '#8c6a38',
  B: '#b58d4e',
  g: '#5c8276',
  G: '#d8b464',
  s: '#636c75',
  W: '#e8f0f0',
  r: '#c94f3d',
  C: '#82f2ff',
  e: '#25313a',
};

export function createDungeonEnemySpriteTexture(
  id: 'sluice_crab' | 'bronze_automaton',
): THREE.CanvasTexture {
  if (id === 'sluice_crab') return renderGridSprite(CRAB_ROWS, CRAB_PALETTE);
  return renderGridSprite(AUTOMATON_ROWS, AUTOMATON_PALETTE);
}

export function generateDungeonTextures(): DungeonTextures {
  const culvertBrick = buildCulvertBrick();
  const culvertStoneFloor = buildCulvertStoneFloor();
  const culvertWater = buildCulvertWater();
  const ironBridgeDeck = buildIronBridgeDeck();
  const brassChestTex = buildBrassChestTex();
  const signpostToForest = buildSignpostToForest();
  const contactShadow = createContactShadowTexture();
  const enemyCrabSprite = renderGridSprite(CRAB_ROWS, CRAB_PALETTE);
  const enemyAutomatonSprite = renderGridSprite(AUTOMATON_ROWS, AUTOMATON_PALETTE);

  return {
    culvertBrick,
    culvertStoneFloor,
    culvertWater,
    ironBridgeDeck,
    brassChestTex,
    signpostToForest,
    contactShadow,
    enemyCrabSprite,
    enemyAutomatonSprite,
    dispose() {
      culvertBrick.dispose();
      culvertStoneFloor.dispose();
      culvertWater.dispose();
      ironBridgeDeck.dispose();
      brassChestTex.dispose();
      signpostToForest.dispose();
      contactShadow.dispose();
      enemyCrabSprite.dispose();
      enemyAutomatonSprite.dispose();
    },
  };
}
