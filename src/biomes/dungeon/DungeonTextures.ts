import * as THREE from 'three';
import {
  createContactShadowTexture,
  createCrispPixelTexture,
  createPixelPbrBuilder,
  type PixelPbrMaps,
} from '../../render/PixelTextureGen';
import { createForestEnemySpriteTexture } from '../forest/ForestTextures';

export interface DungeonTextures {
  culvertBrick: PixelPbrMaps;
  culvertStoneFloor: PixelPbrMaps;
  culvertMossyCurb: PixelPbrMaps;
  culvertWater: THREE.CanvasTexture;
  spillwayFoam: THREE.CanvasTexture;
  ironBridgeDeck: PixelPbrMaps;
  brassChestTex: PixelPbrMaps;
  ironMaintenanceChestTex: PixelPbrMaps;
  waterworksGuidePlaque: THREE.CanvasTexture;
  signpostToForest: THREE.CanvasTexture;
  skylightRayTex: THREE.CanvasTexture;
  dampMistRibbonTex: THREE.CanvasTexture;
  dropletSparkleTex: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  enemyCrabSprite: THREE.CanvasTexture;
  enemyAutomatonSprite: THREE.CanvasTexture;
  enemyMothSprite: THREE.CanvasTexture;
  enemyBeetleSprite: THREE.CanvasTexture;
  dispose: () => void;
}

const BAYER_2X2 = [
  [0.0, 0.5],
  [0.75, 0.25],
] as const;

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

/** High-contrast vintage red-ochre culvert brick wall with mossy lower waterlines (32x32). */
function buildCulvertBrick(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182201);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 8);
    const inHorizJoint = y % 8 === 0;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const inVertJoint = (x + offset) % 16 === 0;
      const r = rand();
      if (inHorizJoint || inVertJoint) {
        const mossy = y > 21 && r > 0.28;
        b.set(x, y, mossy ? '#3e6248' : '#594e48', 82, 246);
        continue;
      }
      let col = '#a65d49';
      let bump = 140;
      let rough = 222;
      if (y % 8 === 1) {
        col = '#bf755e';
        bump = 160;
        rough = 210;
      } else if (r < 0.22) {
        col = '#8c4b3b';
        bump = 116;
        rough = 236;
      } else if (r > 0.84) {
        col = '#b56d57';
        bump = 152;
        rough = 216;
      }
      // Distinct mossy damp waterline along lower courses
      if (y >= 26 && r > 0.36) {
        col = r > 0.72 ? '#598255' : '#466949';
        bump = 148;
        rough = 234;
      } else if (y === 24 && r > 0.55) {
        // Pale mineral waterline trace
        col = '#b8c4be';
        rough = 212;
      }
      b.set(x, y, col, bump, rough);
    }
  }
  return b.build(true, true);
}

/** Bright, high-readability damp blue-grey dressed culvert flagstones (32x32). */
function buildCulvertStoneFloor(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182202);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 8);
    const hJoint = y % 8 === 0;
    const shift = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const vJoint = (x + shift) % 16 === 0;
      const r = rand();
      if (hJoint || vJoint) {
        b.set(x, y, r > 0.65 ? '#4c705d' : '#53606c', 86, 244);
        continue;
      }
      let col = '#a1b0bc';
      let bump = 138;
      let rough = 212;
      if (y % 8 === 1) {
        col = '#bccad4';
        bump = 158;
        rough = 198;
      } else if (r < 0.18) {
        col = '#8c9ba8';
        bump = 120;
        rough = 224;
      } else if (r > 0.85) {
        col = '#b3c1cc';
        bump = 150;
        rough = 204;
      }
      if ((x === 5 || x === 6) && y >= 11 && y <= 13) {
        col = '#c2dce4';
        rough = 148;
      }
      b.set(x, y, col, bump, rough);
    }
  }
  return b.build(true, true);
}

/** Dressed stone reservoir coping curb with emerald-moss waterline skirt (32x32). */
function buildCulvertMossyCurb(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182206);

  for (let y = 0; y < size; y++) {
    const vJoint = y < 22;
    for (let x = 0; x < size; x++) {
      const r = rand();
      if (vJoint && x % 16 === 0) {
        b.set(x, y, '#4a5761', 86, 242);
        continue;
      }
      if (y >= 23) {
        const mossCol = y >= 27 ? (r > 0.5 ? '#365f4c' : '#2a4d3f') : r > 0.45 ? '#55845b' : '#446d4c';
        b.set(x, y, mossCol, 146, 232);
        continue;
      }
      if (y === 22) {
        b.set(x, y, r > 0.4 ? '#c7dedb' : '#9bb5b8', 152, 196);
        continue;
      }
      const col = y <= 2 ? '#c0cdd6' : r < 0.22 ? '#84939e' : '#9baab5';
      b.set(x, y, col, y <= 2 ? 162 : 138, 210);
    }
  }
  return b.build(true, true);
}

/** Deep luminous emerald-turquoise reservoir water with crisp pixel caustic glints (32x32). */
function buildCulvertWater(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(182203);

  ctx.fillStyle = '#2d7d8f';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const wave = Math.sin((x * 0.35 + y * 0.22) * Math.PI * 0.5);
      if (r < 0.2 || wave < -0.65) {
        ctx.fillStyle = '#216575';
        ctx.fillRect(x, y, 1, 1);
      } else if (r > 0.84 || wave > 0.72) {
        ctx.fillStyle = '#3f96a8';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Crisp pixel ripple & skylight reflection bands
  const bands: Array<[number, number, number, string]> = [
    [2, 4, 8, '#87dbe6'],
    [17, 10, 7, '#b5eff5'],
    [7, 17, 10, '#78cfe0'],
    [20, 23, 8, '#c5f6fa'],
    [4, 28, 7, '#8de0eb'],
  ];
  for (const [bx, by, bw, col] of bands) {
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw, 1);
    ctx.fillStyle = '#52abc0';
    ctx.fillRect((bx + 1) % size, (by + 1) % size, Math.max(1, bw - 2), 1);
  }

  const tex = createCrispPixelTexture(canvas, true);
  tex.repeat.set(4.5, 4.5);
  return tex;
}

/** Outfall spillway white pixel foam & turbulent bubble strip (32x16, NormalBlending). */
function buildSpillwayFoam(): THREE.CanvasTexture {
  const W = 32;
  const H = 16;
  const { canvas, ctx } = makeCanvas(W, H);
  const rand = createRng(182207);
  ctx.clearRect(0, 0, W, H);

  for (let y = 0; y < H; y++) {
    const ny = y / (H - 1);
    for (let x = 2; x < W - 2; x++) {
      const edgeFade = Math.min((x - 1) / 5, (W - 2 - x) / 5, 1);
      const density = (1 - ny * 0.82) * edgeFade + (rand() - 0.5) * 0.25;
      const thresh = BAYER_2X2[y & 1][x & 1] * 0.36;
      if (density <= 0.22 + thresh) continue;
      ctx.fillStyle = density > 0.65 ? '#f2fcfe' : '#b5eaef';
      ctx.globalAlpha = density > 0.62 ? 0.92 : 0.62;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  return createCrispPixelTexture(canvas, false);
}

/** Riveted iron grate & stone walkway deck for the retractable culvert bridges (32x32). */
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
        b.set(x, y, '#967445', 166, 196);
        continue;
      }
      if (rib) {
        b.set(x, y, '#4a555e', 162, 188);
        continue;
      }
      const col = r < 0.25 ? '#69757e' : r > 0.8 ? '#8d99a3' : '#78848e';
      b.set(x, y, col, 128, 206);
    }
  }
  for (const [rx, ry] of [
    [3, 3],
    [28, 3],
    [3, 28],
    [28, 28],
    [15, 3],
    [15, 28],
  ]) {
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
  for (let y = 13; y <= 18; y++) {
    for (let x = 13; x <= 18; x++) {
      const inner = x >= 14 && x <= 17 && y >= 14 && y <= 17;
      b.set(x, y, inner ? '#f5dc8c' : '#855c20', 188, 148);
    }
  }
  return b.build(false, false);
}

/** Teal-painted cast-iron & copper-strapped maintenance chest for East Pump Vault (32x32). */
function buildIronMaintenanceChestTex(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182208);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const frame = x < 2 || x >= size - 2 || y < 2 || y >= size - 2;
      const strap = x === 8 || x === 9 || x === 22 || x === 23 || y === 14 || y === 15;
      const r = rand();
      if (frame || strap) {
        b.set(x, y, r > 0.7 ? '#c78a52' : '#966338', 166, 176);
        continue;
      }
      const col = r < 0.22 ? '#36545c' : r > 0.8 ? '#517882' : '#436670';
      b.set(x, y, col, 134, 208);
    }
  }
  for (let y = 12; y <= 17; y++) {
    for (let x = 13; x <= 18; x++) {
      b.set(x, y, x >= 14 && x <= 17 && y >= 13 && y <= 16 ? '#e8c26b' : '#6e4d26', 186, 152);
    }
  }
  return b.build(false, false);
}

/** Vintage brass-framed waterworks schematic plaque for South Collector Hall (96x64). */
function buildWaterworksGuidePlaque(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(96, 64);
  // Brass outer frame + slate-blue enamel blueprint plate
  ctx.fillStyle = '#8f6b2e';
  ctx.fillRect(0, 0, 96, 64);
  ctx.fillStyle = '#d6ae58';
  ctx.fillRect(2, 2, 92, 60);
  ctx.fillStyle = '#254252';
  ctx.fillRect(5, 5, 86, 54);

  // Corner brass rivets
  ctx.fillStyle = '#f2d588';
  for (const [rx, ry] of [
    [7, 7],
    [87, 7],
    [7, 55],
    [87, 55],
  ]) {
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Pixel schematic diagram: North Boss Hall (top), Central Pool, West Valve #1, East Shortcut #2
  ctx.fillStyle = '#8ad6e2';
  ctx.fillRect(36, 22, 24, 22); // central reservoir pool
  ctx.fillStyle = '#dceaf0';
  ctx.fillRect(46, 20, 4, 28); // central bridge causeway
  ctx.fillRect(22, 31, 52, 3); // cross causeway
  ctx.fillStyle = '#e8b85f';
  ctx.fillRect(28, 11, 40, 7); // north vaulted hall
  ctx.fillStyle = '#f07d5e';
  ctx.fillRect(14, 22, 7, 7); // west valve #1 marker
  ctx.fillRect(75, 22, 7, 7); // east valve #2 marker

  ctx.fillStyle = '#f5e7c4';
  ctx.font = 'bold 10px "Noto Serif SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('水工导览图', 23, 51);

  return createCrispPixelTexture(canvas, false);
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

/** Pixel-dithered skylight shaft texture (32x64, NormalBlending only, zero gradients). */
function buildSkylightRayTex(): THREE.CanvasTexture {
  const W = 32;
  const H = 64;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);

  for (let y = 0; y < H; y++) {
    const ny = y / (H - 1);
    const vFade = Math.min(1, ny / 0.14) * Math.pow(1 - ny, 1.18);
    for (let x = 0; x < W; x++) {
      const nx = Math.abs((x - 15.5) / 15.5);
      const hMask = Math.max(0, 1 - nx * nx);
      const streak = (x >= 10 && x <= 13) || (x >= 18 && x <= 20) ? 1.15 : 0.96;
      const strength = Math.min(1, hMask * vFade * streak);
      const thresh = BAYER_2X2[y & 1][x & 1] * 0.28;
      if (strength <= 0.1 + thresh * 0.35) continue;

      ctx.fillStyle = strength > 0.58 ? '#f4fcff' : '#d6f0f5';
      ctx.globalAlpha =
        strength > 0.72 ? 0.88 : strength > 0.46 ? 0.62 : strength > 0.26 ? 0.38 : 0.2;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  return createCrispPixelTexture(canvas, false);
}

/** Low-lying damp subterranean mist ribbon (64x16, pixel-dithered NormalBlending). */
function buildDampMistRibbonTex(): THREE.CanvasTexture {
  const W = 64;
  const H = 16;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);

  const lobes = [
    { cx: 16, cy: 8.5, rx: 14, ry: 5.5 },
    { cx: 32, cy: 7.6, rx: 18, ry: 6.2 },
    { cx: 48, cy: 8.6, rx: 14, ry: 5.4 },
  ];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (const l of lobes) {
        const d2 = ((x - l.cx) / l.rx) ** 2 + ((y - l.cy) / l.ry) ** 2;
        if (d2 < 1.0) s = Math.max(s, 1 - d2);
      }
      const thresh = BAYER_2X2[y & 1][x & 1] * 0.36;
      if (s <= 0.16 + thresh) continue;
      ctx.fillStyle = s > 0.6 ? '#ebfafc' : '#c6e8ef';
      ctx.globalAlpha = s > 0.62 ? 0.82 : 0.5;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  return createCrispPixelTexture(canvas, false);
}

/** Crisp 6x6 skylight water-droplet glint mote (NormalBlending). */
function buildDropletSparkleTex(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(6, 6);
  ctx.clearRect(0, 0, 6, 6);
  ctx.fillStyle = '#a6e8f5';
  ctx.globalAlpha = 0.6;
  ctx.fillRect(2, 0, 2, 6);
  ctx.fillRect(0, 2, 6, 2);
  ctx.fillStyle = '#f5feff';
  ctx.globalAlpha = 1.0;
  ctx.fillRect(2, 2, 2, 2);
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
  const culvertMossyCurb = buildCulvertMossyCurb();
  const culvertWater = buildCulvertWater();
  const spillwayFoam = buildSpillwayFoam();
  const ironBridgeDeck = buildIronBridgeDeck();
  const brassChestTex = buildBrassChestTex();
  const ironMaintenanceChestTex = buildIronMaintenanceChestTex();
  const waterworksGuidePlaque = buildWaterworksGuidePlaque();
  const signpostToForest = buildSignpostToForest();
  const skylightRayTex = buildSkylightRayTex();
  const dampMistRibbonTex = buildDampMistRibbonTex();
  const dropletSparkleTex = buildDropletSparkleTex();
  const contactShadow = createContactShadowTexture();
  const enemyCrabSprite = renderGridSprite(CRAB_ROWS, CRAB_PALETTE);
  const enemyAutomatonSprite = renderGridSprite(AUTOMATON_ROWS, AUTOMATON_PALETTE);
  const enemyMothSprite = createForestEnemySpriteTexture('mist_moth');
  const enemyBeetleSprite = createForestEnemySpriteTexture('moss_beetle');

  return {
    culvertBrick,
    culvertStoneFloor,
    culvertMossyCurb,
    culvertWater,
    spillwayFoam,
    ironBridgeDeck,
    brassChestTex,
    ironMaintenanceChestTex,
    waterworksGuidePlaque,
    signpostToForest,
    skylightRayTex,
    dampMistRibbonTex,
    dropletSparkleTex,
    contactShadow,
    enemyCrabSprite,
    enemyAutomatonSprite,
    enemyMothSprite,
    enemyBeetleSprite,
    dispose() {
      culvertBrick.dispose();
      culvertStoneFloor.dispose();
      culvertMossyCurb.dispose();
      culvertWater.dispose();
      spillwayFoam.dispose();
      ironBridgeDeck.dispose();
      brassChestTex.dispose();
      ironMaintenanceChestTex.dispose();
      waterworksGuidePlaque.dispose();
      signpostToForest.dispose();
      skylightRayTex.dispose();
      dampMistRibbonTex.dispose();
      dropletSparkleTex.dispose();
      contactShadow.dispose();
      enemyCrabSprite.dispose();
      enemyAutomatonSprite.dispose();
      enemyMothSprite.dispose();
      enemyBeetleSprite.dispose();
    },
  };
}
