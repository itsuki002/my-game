import * as THREE from 'three';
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
  forestWoodChest: PixelPbrMaps;
  sluiceIronGate: PixelPbrMaps;
  sluiceStoneArch: PixelPbrMaps;
  forestCreekWater: THREE.CanvasTexture;
  forestCanopyShade: THREE.CanvasTexture;
  forestMistRibbon: THREE.CanvasTexture;
  forestPollenMote: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  signpostToMeadow: THREE.CanvasTexture;
  signpostToSluice: THREE.CanvasTexture;
  enemyBoarSprite: THREE.CanvasTexture;
  enemyBeetleSprite: THREE.CanvasTexture;
  enemyMothSprite: THREE.CanvasTexture;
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

/** Deep ancient woodland moss floor with rich viridian shade & sunlit moss cushions (32x32). */
function buildForestMossGrass(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182001);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const cluster = Math.sin(x * 0.42 + y * 0.27) + Math.cos(x * 0.21 - y * 0.48);
      let col = '#44743b';
      let bump = 126;
      let rough = 234;
      if (r < 0.16 || cluster < -1.15) {
        col = '#2e542c';
        bump = 98;
        rough = 244;
      } else if (r < 0.38 || cluster < -0.45) {
        col = '#386334';
        bump = 112;
        rough = 238;
      } else if (r > 0.88 && cluster > 0.45) {
        col = '#72a853';
        bump = 158;
        rough = 218;
      } else if (r > 0.7 || cluster > 0.75) {
        col = '#598c45';
        bump = 144;
        rough = 226;
      }
      if (r > 0.962) {
        // Tiny fallen pine needle or pale woodland clover fleck
        col = (x + y) % 2 === 0 ? '#c8c47a' : '#8c663d';
        bump = 162;
        rough = 214;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, true);
}

/** Damp humus & fallen-leaf woodland footpath speckled with russet leaves and mossy pebbles (32x32). */
function buildForestDirtTrail(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182002);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const rut = Math.abs(((x + y * 0.35) % 16) - 8) < 2.2;
      let col = '#7b5b3e';
      let bump = 124;
      let rough = 236;
      if (r < 0.16 || (rut && r < 0.36)) {
        col = '#593f2a';
        bump = 98;
        rough = 245;
      } else if (r < 0.38) {
        col = '#6b4d34';
        bump = 112;
        rough = 240;
      } else if (r > 0.88) {
        col = '#997551';
        bump = 148;
        rough = 224;
      }
      // Fallen autumn/amber & mossy green leaves pressed into humus
      if (r > 0.94 && r <= 0.972) {
        col = '#b87a3d';
        bump = 154;
        rough = 220;
      } else if (r > 0.972) {
        col = (x + y) % 2 === 0 ? '#cfa154' : '#56803f';
        bump = 158;
        rough = 222;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  // Scattered damp bluestone trail pebbles
  for (const [px0, py0] of [
    [5, 7],
    [19, 13],
    [11, 24],
    [26, 5],
    [23, 27],
  ]) {
    b.set(px0, py0, '#859196', 172, 206);
    b.set((px0 + 1) % size, py0, '#6a767b', 158, 216);
  }

  return b.build(true, true);
}

/** Moss-cushioned ancient bluestone terrace walls & staircase slabs (32x32). */
function buildForestStoneSlab(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182003);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 8);
    const inHorizJoint = y % 8 === 0;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const inVertJoint = (x + offset) % 16 === 0;
      const r = rand();
      if (inHorizJoint || inVertJoint) {
        const mossy = y < 14 || r > 0.42;
        b.set(x, y, mossy ? '#3e6837' : '#3d474d', 80, 246);
        continue;
      }
      let col = '#6d7b82';
      let bump = 138;
      let rough = 224;
      if (y % 8 === 1 && r > 0.35) {
        col = '#88969e';
        bump = 160;
        rough = 212;
      } else if ((y % 8 <= 2 && r > 0.46) || (y < 5 && r > 0.3)) {
        col = r > 0.76 ? '#6ca150' : '#4f7f41';
        bump = 154;
        rough = 234;
      } else if (r < 0.24) {
        col = '#58656c';
        bump = 114;
        rough = 234;
      } else if (r > 0.84) {
        col = '#7f8e96';
        bump = 148;
        rough = 218;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, true);
}

/** Deep furrowed ancient bark with damp moss streaks for fallen-log bridge, logs & stumps (32x32). */
function buildForestBark(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182004);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = (x + (y % 5 === 0 ? 1 : 0)) % 4;
      const r = rand();
      let col = '#533824';
      let bump = 126;
      let rough = 238;
      if (grain === 0) {
        col = '#352114';
        bump = 92;
        rough = 248;
      } else if (grain === 1 && r > 0.32) {
        col = '#6d4b32';
        bump = 156;
        rough = 226;
      } else if (r < 0.18) {
        col = '#432c1c';
        bump = 108;
        rough = 244;
      }
      // Lush moss clinging along bark crevices
      if ((y < 5 && r > 0.42) || (grain === 2 && r > 0.86)) {
        col = r > 0.93 ? '#6da050' : '#4b7a3d';
        bump = 162;
        rough = 234;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, true);
}

/** Mossy weathered oak treasure chest with dark iron bands and brass lock plate (32x32). */
function buildForestWoodChest(): PixelPbrMaps {
  const size = 32;
  const b = createPixelPbrBuilder(size);
  const rand = createRng(182009);

  for (let y = 0; y < size; y++) {
    const isIronBand = xBandOrEdge(y, size);
    const plankSeam = y % 6 === 0;
    for (let x = 0; x < size; x++) {
      const r = rand();
      const sideStrap = x <= 2 || x >= size - 3 || x === 7 || x === 8 || x === 23 || x === 24;
      if (isIronBand || sideStrap) {
        const rust = r > 0.78 ? '#6b442d' : '#3a4249';
        b.set(x, y, rust, 156, 198);
        continue;
      }
      if (x >= 14 && x <= 17 && y >= 11 && y <= 16) {
        b.set(x, y, y === 14 && (x === 15 || x === 16) ? '#2b2118' : '#c99b42', 176, 168);
        continue;
      }
      if (plankSeam) {
        b.set(x, y, '#382416', 94, 244);
        continue;
      }
      let col = '#6e4a2e';
      let bump = 132;
      if (r < 0.2) {
        col = '#593b24';
        bump = 116;
      } else if (r > 0.82) {
        col = '#835a39';
        bump = 146;
      }
      if (y > 25 && r > 0.55) {
        col = '#4c793e';
        bump = 152;
      }
      b.set(x, y, col, bump, 230);
    }
  }

  return b.build(false, false);
}

function xBandOrEdge(y: number, size: number): boolean {
  return y <= 1 || y >= size - 2 || y === 12 || y === 13;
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
        b.set(x, y, r > 0.45 ? '#436938' : '#3d454b', 84, 246);
        continue;
      }
      let col = '#6f7980';
      let bump = 136;
      let rough = 226;
      if (y < 7 && r > 0.34) {
        col = '#548444';
        bump = 156;
        rough = 232;
      } else if (r < 0.22) {
        col = '#596368';
        bump = 114;
        rough = 234;
      } else if (r > 0.82) {
        col = '#879299';
        bump = 150;
        rough = 216;
      }
      b.set(x, y, col, bump, rough);
    }
  }

  return b.build(true, true);
}

/** Clear shallow woodland creek ripple texture with pixel caustics & submerged pebbles (32x32, RepeatWrapping). */
function buildForestCreekWater(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = createRng(182011);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = rand();
      const wave = Math.sin((x * 0.4 + y * 0.2) * Math.PI * 0.5) + Math.cos(y * 0.39);
      let col = '#2f767c';
      if (wave < -0.75 || r < 0.14) {
        col = '#225960';
      } else if (wave > 0.85 || r > 0.86) {
        col = '#439296';
      }
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Crisp stepped pixel ripple glints along flow direction (Z)
  const glints: Array<[number, number, number, string]> = [
    [4, 5, 3, '#97dedb'],
    [18, 9, 4, '#ccf5ef'],
    [10, 16, 3, '#97dedb'],
    [24, 21, 3, '#ccf5ef'],
    [6, 27, 4, '#97dedb'],
    [19, 29, 2, '#e8fffb'],
  ];
  for (const [gx, gy, len, col] of glints) {
    ctx.fillStyle = col;
    for (let i = 0; i < len; i++) {
      ctx.fillRect((gx + (i >> 1)) % size, (gy + i) % size, 1, 1);
    }
  }

  const tex = createCrispPixelTexture(canvas, true);
  tex.repeat.set(1.2, 5.5);
  return tex;
}

/** Multi-tone deep forest canopy shade patch (32x32, Bayer-dithered NormalBlending decal). */
function buildForestCanopyShade(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const lobes = [
    { cx: 16, cy: 16, rx: 13.2, ry: 11.8 },
    { cx: 9, cy: 13, rx: 7.4, ry: 6.6 },
    { cx: 23, cy: 17, rx: 7.0, ry: 6.2 },
    { cx: 15, cy: 22, rx: 6.8, ry: 5.4 },
    { cx: 17, cy: 9, rx: 6.6, ry: 5.2 },
  ];
  const leafGaps = [
    { cx: 13, cy: 12, r: 2.1 },
    { cx: 20, cy: 14, r: 1.8 },
    { cx: 16, cy: 19, r: 1.7 },
    { cx: 9, cy: 17, r: 1.5 },
  ];

  ctx.clearRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let density = 0;
      for (const l of lobes) {
        const d = Math.hypot((x - l.cx) / l.rx, (y - l.cy) / l.ry);
        if (d < 1.0) {
          density = Math.max(density, 1 - d);
        }
      }
      if (density <= 0) continue;

      let inGap = false;
      for (const g of leafGaps) {
        if (Math.hypot(x - g.cx, y - g.cy) < g.r) {
          inGap = true;
          break;
        }
      }
      if (inGap) continue;

      const thresh = BAYER_2X2[y & 1][x & 1] * 0.34;
      if (density <= 0.1 + thresh) continue;

      // Two-layer deep woodland shade: cool dark-pine umbra + mossy penumbra
      if (density > 0.52 + thresh * 0.25) {
        ctx.fillStyle = '#0f221b';
        ctx.globalAlpha = 0.94;
      } else {
        ctx.fillStyle = '#1b362b';
        ctx.globalAlpha = 0.64;
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  return createCrispPixelTexture(canvas, false);
}

/** Ground-hugging woodland mist ribbon (64x16, pixel-dithered edges, NormalBlending, ZERO gradients). */
function buildForestMistRibbon(): THREE.CanvasTexture {
  const W = 64;
  const H = 16;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);

  const puffs = [
    { cx: 16, cy: 8.5, rx: 14, ry: 5.5 },
    { cx: 32, cy: 7.5, rx: 18, ry: 6.2 },
    { cx: 48, cy: 8.8, rx: 14, ry: 5.2 },
  ];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let strength = 0;
      for (const p of puffs) {
        const d2 = ((x - p.cx) / p.rx) ** 2 + ((y - p.cy) / p.ry) ** 2;
        if (d2 < 1.0) {
          strength = Math.max(strength, 1 - d2);
        }
      }
      const thresh = BAYER_2X2[y & 1][x & 1] * 0.38;
      if (strength <= 0.16 + thresh) continue;

      ctx.fillStyle = strength > 0.58 ? '#eef8f2' : '#d2eae2';
      ctx.globalAlpha = strength > 0.62 ? 0.85 : 0.52;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  return createCrispPixelTexture(canvas, false);
}

/** Crisp 6x6 pixel luminescent woodland pollen mote (NormalBlending, soft chartreuse-gold core). */
function buildForestPollenMote(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(6, 6);
  ctx.clearRect(0, 0, 6, 6);
  ctx.fillStyle = '#d7f29c';
  ctx.globalAlpha = 0.55;
  ctx.fillRect(2, 0, 2, 6);
  ctx.fillRect(0, 2, 6, 2);
  ctx.fillRect(1, 1, 4, 4);
  ctx.fillStyle = '#fff9c4';
  ctx.globalAlpha = 1.0;
  ctx.fillRect(2, 2, 2, 2);
  return createCrispPixelTexture(canvas, false);
}

/** Pure fillRect wooden signpost pointing West (<-) back toward Windmill Meadow (96x48). */
function buildSignpostToMeadow(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(96, 48);
  ctx.fillStyle = '#4f331d';
  ctx.fillRect(0, 0, 96, 48);

  // Stepped pixel arrow board pointing left
  for (let y = 3; y < 45; y++) {
    const distMid = Math.abs(y - 24);
    const leftX = Math.min(19, 3 + Math.floor((distMid * 16) / 21));
    ctx.fillStyle = '#a4774a';
    ctx.fillRect(leftX, y, 93 - leftX, 1);
  }

  ctx.fillStyle = '#cfa776';
  ctx.fillRect(22, 6, 68, 4);
  ctx.fillStyle = '#6e4a2b';
  ctx.fillRect(22, 37, 68, 4);

  // Crisp left pixel arrow
  ctx.fillStyle = '#362011';
  ctx.fillRect(18, 22, 14, 4);
  ctx.fillRect(18, 16, 4, 16);
  ctx.fillRect(14, 19, 4, 10);
  ctx.fillRect(10, 22, 4, 4);

  ctx.fillStyle = '#2a190d';
  ctx.font = 'bold 13px "Noto Serif SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('风车坡', 36, 24);

  return createCrispPixelTexture(canvas, false);
}

/** Pure fillRect woodland trail signpost guiding toward North Sluice & SE Creek Bridge (96x48). */
function buildSignpostToSluice(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(96, 48);
  ctx.fillStyle = '#4a301c';
  ctx.fillRect(0, 0, 96, 48);
  ctx.fillStyle = '#966c43';
  ctx.fillRect(4, 4, 88, 40);
  ctx.fillStyle = '#537b41';
  ctx.fillRect(4, 4, 24, 5);
  ctx.fillRect(66, 4, 26, 4);
  ctx.fillStyle = '#c49b6c';
  ctx.fillRect(8, 8, 80, 3);
  ctx.fillStyle = '#69472a';
  ctx.fillRect(8, 37, 80, 3);

  ctx.fillStyle = '#28180c';
  ctx.font = 'bold 11px "Noto Serif SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('↑ 古阶水闸', 14, 18);
  ctx.fillText('➔ 溪涧木桥', 14, 32);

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
  const forestWoodChest = buildForestWoodChest();
  const sluiceIronGate = buildSluiceIronGate();
  const sluiceStoneArch = buildSluiceStoneArch();
  const forestCreekWater = buildForestCreekWater();
  const forestCanopyShade = buildForestCanopyShade();
  const forestMistRibbon = buildForestMistRibbon();
  const forestPollenMote = buildForestPollenMote();
  const contactShadow = createContactShadowTexture();
  const signpostToMeadow = buildSignpostToMeadow();
  const signpostToSluice = buildSignpostToSluice();
  const enemyBoarSprite = renderGridSprite(BOAR_ROWS, BOAR_PALETTE);
  const enemyBeetleSprite = renderGridSprite(BEETLE_ROWS, BEETLE_PALETTE);
  const enemyMothSprite = renderGridSprite(MOTH_ROWS, MOTH_PALETTE);

  return {
    forestMossGrass,
    forestDirtTrail,
    forestStoneSlab,
    forestBark,
    forestWoodChest,
    sluiceIronGate,
    sluiceStoneArch,
    forestCreekWater,
    forestCanopyShade,
    forestMistRibbon,
    forestPollenMote,
    contactShadow,
    signpostToMeadow,
    signpostToSluice,
    enemyBoarSprite,
    enemyBeetleSprite,
    enemyMothSprite,
    dispose() {
      forestMossGrass.dispose();
      forestDirtTrail.dispose();
      forestStoneSlab.dispose();
      forestBark.dispose();
      forestWoodChest.dispose();
      sluiceIronGate.dispose();
      sluiceStoneArch.dispose();
      forestCreekWater.dispose();
      forestCanopyShade.dispose();
      forestMistRibbon.dispose();
      forestPollenMote.dispose();
      contactShadow.dispose();
      signpostToMeadow.dispose();
      signpostToSluice.dispose();
      enemyBoarSprite.dispose();
      enemyBeetleSprite.dispose();
      enemyMothSprite.dispose();
    },
  };
}
