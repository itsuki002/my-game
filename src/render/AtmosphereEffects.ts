import * as THREE from 'three';

/** Unified daytime breeze vector matching TownBackdrop (0.0028) & MeadowBackdrop (0.0026) cloud drift (East -> West). */
export const UNIFIED_WIND = {
  dirX: -0.92,
  dirZ: 0.39,
  cloudScrollU: 0.011,
  cloudScrollV: 0.0046,
} as const;

export interface AtmosphereWeatherMod {
  windStrength?: number;
  godRayScale?: number;
  cloudOpacity?: number;
  cloudSpeedScale?: number;
}

export interface AtmosphereEffectHandle {
  group: THREE.Group;
  update: (elapsed: number, dt: number, camera?: THREE.Camera, weather?: AtmosphereWeatherMod) => void;
  dispose: () => void;
}

export interface GodRayConfig {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  opacity: number;
  phase: number;
  tiltZ?: number;
}

export interface CloudQuadSpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface DappledShadowSpec {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  opacity?: number;
  phase: number;
}

export interface WaterReflectionSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  kind: 'bridge' | 'roof';
  opacity?: number;
}

export interface FishSwimSpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  speed: number;
  axis: 'x' | 'z';
  phase: number;
  size?: number;
}

export interface FoamStripSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  rotY?: number;
  phase: number;
}

export interface LeafDriftSpec {
  count: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  velX: number;
  velZ: number;
  seed?: number;
}

export interface WaterDepthSpec {
  reflections?: WaterReflectionSpec[];
  fish?: FishSwimSpec[];
  foamStrips?: FoamStripSpec[];
  leaves?: LeafDriftSpec;
  bobber?: { x: number; y: number; z: number };
}

export interface AmbientMoteSpec {
  count: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  color?: string;
  opacity?: number;
  speed?: number;
}

export interface ButterflyAnchor {
  x: number;
  y: number;
  z: number;
  radius: number;
  phase: number;
}

export interface DandelionPoolSpec {
  count: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  getGroundY: (x: number, z: number) => number;
}

export interface PigeonAnchor {
  x: number;
  y: number;
  z: number;
  radius?: number;
  phase: number;
}

const BAYER_2X2 = [
  [0.0, 0.5],
  [0.75, 0.25],
] as const;

function makeSeededRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makePixelCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
  }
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

function wrapCoord(value: number, min: number, max: number): number {
  const span = max - min;
  if (span <= 0) return min;
  let v = (value - min) % span;
  if (v < 0) v += span;
  return min + v;
}

function createResourceTracker() {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const insts: THREE.InstancedMesh[] = [];
  return {
    geo<T extends THREE.BufferGeometry>(g: T): T {
      geos.push(g);
      return g;
    },
    mat<T extends THREE.Material>(m: T): T {
      mats.push(m);
      return m;
    },
    tex<T extends THREE.Texture>(t: T): T {
      texs.push(t);
      return t;
    },
    inst<T extends THREE.InstancedMesh>(i: T): T {
      insts.push(i);
      return i;
    },
    dispose() {
      for (const i of insts) i.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}

/**
 * 1. Slanted afternoon God-Rays (pixel-dithered soft golden bands, AdditiveBlending, depthWrite: false).
 */
export function createGodRays(configs: GodRayConfig[]): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmosphereGodRays';
  const track = createResourceTracker();

  const beamTex = track.tex(
    makePixelCanvasTex(32, 64, (ctx) => {
      for (let y = 0; y < 64; y++) {
        const ny = y / 63;
        // Fade gently near top and bottom so beam blends naturally into sky and ground
        const vMask = Math.min(1, ny / 0.18) * Math.pow(1 - ny, 1.35);
        for (let x = 0; x < 32; x++) {
          const nx = Math.abs((x - 15.5) / 15.5);
          const hMask = Math.max(0, 1 - nx * nx);
          // Subtle inner streak variation
          const streak = x >= 11 && x <= 14 ? 1.16 : x >= 19 && x <= 21 ? 0.92 : 1.0;
          const strength = Math.min(1, hMask * vMask * streak);
          const thresh = BAYER_2X2[y & 1][x & 1] * 0.24;
          if (strength < 0.08 + thresh * 0.35) continue;
          const quantAlpha =
            strength > 0.72 + thresh * 0.18
              ? 1.0
              : strength > 0.45 + thresh * 0.2
                ? 0.72
                : strength > 0.24 + thresh * 0.2
                  ? 0.44
                  : 0.22;
          ctx.fillStyle = strength > 0.56 ? '#fff2c2' : '#ffe7a0';
          ctx.globalAlpha = quantAlpha;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    }),
  );

  const items = configs.map((cfg) => {
    const geo = track.geo(new THREE.PlaneGeometry(cfg.width, cfg.height));
    const mat = track.mat(
      new THREE.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        opacity: THREE.MathUtils.clamp(cfg.opacity, 0.05, 0.09),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cfg.x, cfg.y, cfg.z);
    mesh.rotation.set(-0.18, 0, cfg.tiltZ ?? 0.46);
    mesh.renderOrder = 8;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    return { mesh, mat, cfg };
  });

  return {
    group,
    update(elapsed: number, _dt: number, _camera?: THREE.Camera, weather?: AtmosphereWeatherMod) {
      const scale = Math.max(0, weather?.godRayScale ?? 1.0);
      group.visible = scale > 0.004;
      if (!group.visible) return;
      for (const it of items) {
        const pulse = Math.sin(elapsed * 0.55 + it.cfg.phase) * 0.014;
        it.mat.opacity = THREE.MathUtils.clamp((it.cfg.opacity + pulse) * scale, 0, 0.09);
        it.mesh.position.x = it.cfg.x + Math.sin(elapsed * 0.32 + it.cfg.phase) * 0.16;
      }
    },
    dispose() {
      track.dispose();
    },
  };
}

/**
 * 2. Full-map slow-sweeping pixel cloud shadow layer merged into 1 single BufferGeometry (1 Draw Call).
 */
export function createTerracedCloudShadow(
  quads: CloudQuadSpec[],
  opts?: { opacity?: number; tileSize?: number },
): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmosphereCloudShadow';
  const track = createResourceTracker();
  const tileSize = opts?.tileSize ?? 24;

  const cloudTex = track.tex(
    makePixelCanvasTex(
      64,
      64,
      (ctx) => {
        const lobes = [
          { cx: 18, cy: 20, rx: 14, ry: 9 },
          { cx: 28, cy: 23, rx: 11, ry: 8 },
          { cx: 12, cy: 25, rx: 9, ry: 7 },
          { cx: 48, cy: 46, rx: 13, ry: 9 },
          { cx: 40, cy: 42, rx: 10, ry: 7 },
          { cx: 56, cy: 43, rx: 8, ry: 6 },
          { cx: 6, cy: 50, rx: 7, ry: 6 },
          { cx: 54, cy: 14, rx: 9, ry: 6 },
        ];
        ctx.fillStyle = '#172b3e';
        for (let y = 0; y < 64; y++) {
          for (let x = 0; x < 64; x++) {
            let density = 0;
            for (const l of lobes) {
              // Toroidal distance for seamless RepeatWrapping
              let dx = Math.abs(x - l.cx);
              if (dx > 32) dx = 64 - dx;
              let dy = Math.abs(y - l.cy);
              if (dy > 32) dy = 64 - dy;
              const d2 = (dx * dx) / (l.rx * l.rx) + (dy * dy) / (l.ry * l.ry);
              if (d2 < 1.15) {
                density = Math.max(density, 1 - d2 / 1.15);
              }
            }
            const thresh = BAYER_2X2[y & 1][x & 1] * 0.45;
            if (density > 0.16 + thresh) {
              ctx.globalAlpha = density > 0.55 ? 0.92 : 0.62;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        ctx.globalAlpha = 1;
      },
      true,
    ),
  );

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < quads.length; i++) {
    const q = quads[i];
    const base = i * 4;
    // CCW upward-facing quad
    positions.push(
      q.minX, q.y, q.minZ,
      q.minX, q.y, q.maxZ,
      q.maxX, q.y, q.maxZ,
      q.maxX, q.y, q.minZ,
    );
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(
      q.minX / tileSize, -q.minZ / tileSize,
      q.minX / tileSize, -q.maxZ / tileSize,
      q.maxX / tileSize, -q.maxZ / tileSize,
      q.maxX / tileSize, -q.minZ / tileSize,
    );
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geo = track.geo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const baseOpacity = THREE.MathUtils.clamp(opts?.opacity ?? 0.075, 0.06, 0.09);
  const mat = track.mat(
    new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: baseOpacity,
      depthWrite: false,
      fog: false,
    }),
  );

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 5;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  group.add(mesh);

  let scrollU = 0;
  let scrollV = 0;

  return {
    group,
    update(_elapsed: number, dt = 0.016, _camera?: THREE.Camera, weather?: AtmosphereWeatherMod) {
      const stepDt = Math.min(Math.max(dt, 0), 0.05);
      const speedScale = weather?.cloudSpeedScale ?? 1.0;
      scrollU = (scrollU + stepDt * UNIFIED_WIND.cloudScrollU * speedScale) % 1;
      scrollV = (scrollV + stepDt * UNIFIED_WIND.cloudScrollV * speedScale) % 1;
      cloudTex.offset.x = scrollU;
      cloudTex.offset.y = scrollV;
      mat.opacity = THREE.MathUtils.clamp(weather?.cloudOpacity ?? baseOpacity, 0.04, 0.14);
    },
    dispose() {
      track.dispose();
    },
  };
}

/**
 * 3. Swaying dappled pixel tree shadows grounded tightly to each terrace/plaza elevation.
 */
export function createDappledShadows(spots: DappledShadowSpec[]): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmosphereDappledShadows';
  const track = createResourceTracker();

  const dappleTex = track.tex(
    makePixelCanvasTex(24, 24, (ctx) => {
      const clusters = [
        { cx: 12, cy: 12, r: 9.5 },
        { cx: 7, cy: 10, r: 5.2 },
        { cx: 17, cy: 13, r: 4.8 },
        { cx: 11, cy: 17, r: 4.5 },
      ];
      const gaps = [
        { cx: 10, cy: 9, r: 2.0 },
        { cx: 15, cy: 11, r: 1.8 },
        { cx: 12, cy: 15, r: 1.6 },
      ];
      ctx.fillStyle = '#1a3028';
      for (let y = 0; y < 24; y++) {
        for (let x = 0; x < 24; x++) {
          let inside = 0;
          for (const c of clusters) {
            const d = Math.hypot(x - c.cx, y - c.cy) / c.r;
            if (d < 1.0) inside = Math.max(inside, 1 - d);
          }
          if (inside <= 0) continue;
          let inGap = false;
          for (const g of gaps) {
            if (Math.hypot(x - g.cx, y - g.cy) < g.r) {
              inGap = true;
              break;
            }
          }
          if (inGap) continue;
          const thresh = BAYER_2X2[y & 1][x & 1] * 0.35;
          if (inside > 0.14 + thresh) {
            ctx.globalAlpha = inside > 0.48 ? 0.92 : 0.58;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.globalAlpha = 1;
    }),
  );

  const sharedGeo = track.geo(new THREE.PlaneGeometry(1, 1));
  sharedGeo.rotateX(-Math.PI / 2);

  const items = spots.map((sp) => {
    const mat = track.mat(
      new THREE.MeshBasicMaterial({
        map: dappleTex,
        transparent: true,
        opacity: THREE.MathUtils.clamp(sp.opacity ?? 0.16, 0.14, 0.22),
        depthWrite: false,
        fog: false,
      }),
    );
    const mesh = new THREE.Mesh(sharedGeo, mat);
    mesh.position.set(sp.x, sp.y, sp.z);
    mesh.scale.set(sp.rx, 1, sp.rz);
    mesh.renderOrder = 4;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    return { mesh, sp };
  });

  let windPhase = 0;

  return {
    group,
    update(elapsed: number, dt = 0.016, _camera?: THREE.Camera, weather?: AtmosphereWeatherMod) {
      const wind = Math.max(0.5, weather?.windStrength ?? 1.0);
      const stepDt = Math.min(Math.max(dt, 0), 0.05);
      windPhase += stepDt * 1.45 * (0.75 + 0.25 * wind);
      const ampScale = Math.min(1.9, wind);
      for (const it of items) {
        const sway = Math.sin(windPhase + it.sp.phase) * 0.08 * ampScale;
        it.mesh.position.x = it.sp.x + UNIFIED_WIND.dirX * sway;
        it.mesh.position.z = it.sp.z + UNIFIED_WIND.dirZ * sway;
        const b = 1.0 + Math.sin(elapsed * 1.1 + it.sp.phase * 1.3) * 0.025;
        it.mesh.scale.set(it.sp.rx * b, 1, it.sp.rz * b);
      }
    },
    dispose() {
      track.dispose();
    },
  };
}

/**
 * 4. Layered river / brook depth: fake flipped pixel reflections, swimming fish shadows,
 *    shoreline/pier white foam, drifting warm leaves, and optional fisherman bobber ripples.
 */
export function createWaterDepthLayer(spec: WaterDepthSpec): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmosphereWaterDepth';
  const track = createResourceTracker();
  const dummy = new THREE.Object3D();

  // 4a. Static pixel fake reflections (underneath translucent water, renderOrder 0)
  const reflectionItems: Array<{ mesh: THREE.Mesh; baseX: number; phase: number }> = [];
  if (spec.reflections && spec.reflections.length > 0) {
    const bridgeTex = track.tex(
      makePixelCanvasTex(32, 16, (ctx) => {
        for (let y = 0; y < 16; y++) {
          const jitter = (y & 1) === 0 ? 0 : 1;
          for (let x = 0; x < 32; x++) {
            const dx = (x - 15.5) / 14;
            const dy = (y - 1.5) / 12;
            const archDist = Math.hypot(dx, dy);
            if (archDist > 0.36 && archDist < 0.96 && y >= 1 && y <= 14) {
              ctx.fillStyle = y < 5 ? '#162c38' : '#1d3948';
              ctx.globalAlpha = y > 11 ? 0.45 : 0.85;
              const px = Math.min(31, Math.max(0, x + (y % 3 === 0 ? jitter : 0)));
              ctx.fillRect(px, y, 1, 1);
            }
          }
        }
        ctx.globalAlpha = 1;
      }),
    );

    const roofTex = track.tex(
      makePixelCanvasTex(32, 16, (ctx) => {
        // Inverted darkened red-tile gable roof reflection with horizontal ripple splits
        for (let y = 0; y < 16; y++) {
          if (y === 5 || y === 10 || y === 13) continue; // broken water ripple strips
          const halfW = Math.max(3, 14 - Math.floor(y * 0.65));
          const shift = ((y & 1) === 0 ? 0 : 1) - (y > 8 ? 1 : 0);
          for (let x = 16 - halfW; x < 16 + halfW; x++) {
            const px = Math.min(31, Math.max(0, x + shift));
            if (y < 3) {
              ctx.fillStyle = '#2a1d22'; // dark eaves band
            } else if ((x + y) % 3 === 0) {
              ctx.fillStyle = '#3b2021';
            } else {
              ctx.fillStyle = '#4e2624';
            }
            ctx.globalAlpha = Math.max(0.28, 0.92 - y * 0.045);
            ctx.fillRect(px, y, 1, 1);
          }
        }
        ctx.globalAlpha = 1;
      }),
    );

    const refGeo = track.geo(new THREE.PlaneGeometry(1, 1));
    refGeo.rotateX(-Math.PI / 2);

    spec.reflections.forEach((r, i) => {
      const mat = track.mat(
        new THREE.MeshBasicMaterial({
          map: r.kind === 'bridge' ? bridgeTex : roofTex,
          transparent: true,
          opacity: r.opacity ?? 0.5,
          depthWrite: false,
          fog: false,
        }),
      );
      const mesh = new THREE.Mesh(refGeo, mat);
      mesh.position.set(r.x, r.y, r.z);
      mesh.scale.set(r.w, 1, r.d);
      mesh.renderOrder = 0;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
      reflectionItems.push({ mesh, baseX: r.x, phase: i * 1.3 });
    });
  }

  // 4b. Swimming deep-cyan pixel fish shadows (single InstancedMesh, renderOrder 0)
  let fishInst: THREE.InstancedMesh | null = null;
  const fishSpecs = spec.fish ?? [];
  if (fishSpecs.length > 0) {
    const fishTex = track.tex(
      makePixelCanvasTex(16, 8, (ctx) => {
        ctx.fillStyle = '#0d2836';
        // Sleek pixel fish silhouette heading +X
        ctx.fillRect(11, 3, 3, 2); // snout
        ctx.fillRect(6, 2, 6, 4);  // body
        ctx.fillRect(5, 3, 2, 2);  // peduncle
        ctx.fillRect(2, 2, 3, 1);  // tail top
        ctx.fillRect(2, 5, 3, 1);  // tail bottom
        ctx.fillRect(3, 3, 2, 2);  // tail center
        ctx.fillStyle = '#183e50';
        ctx.fillRect(8, 1, 2, 1);  // dorsal edge
        ctx.fillRect(8, 6, 2, 1);  // belly fin
      }),
    );
    const fishGeo = track.geo(new THREE.PlaneGeometry(0.46, 0.23));
    fishGeo.rotateX(-Math.PI / 2);
    const fishMat = track.mat(
      new THREE.MeshBasicMaterial({
        map: fishTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        fog: false,
      }),
    );
    fishInst = track.inst(new THREE.InstancedMesh(fishGeo, fishMat, fishSpecs.length));
    fishInst.renderOrder = 0;
    fishInst.castShadow = false;
    fishInst.receiveShadow = false;
    group.add(fishInst);
  }

  // 4c. Shoreline & bridge-pier pixel white foam strips (renderOrder 2)
  const foamItems: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; spec: FoamStripSpec }> = [];
  if (spec.foamStrips && spec.foamStrips.length > 0) {
    const foamTex = track.tex(
      makePixelCanvasTex(32, 8, (ctx) => {
        const rand = makeSeededRand(7021);
        for (let x = 1; x < 31; x++) {
          const edgeFade = Math.min(1, x / 4, (31 - x) / 4);
          if (rand() < 0.78 * edgeFade) {
            ctx.fillStyle = '#eef9ff';
            ctx.globalAlpha = 0.75 * edgeFade;
            ctx.fillRect(x, 2 + (x % 3 === 0 ? 1 : 0), 1, 1);
          }
          if (rand() < 0.56 * edgeFade) {
            ctx.fillStyle = '#cbeaf5';
            ctx.globalAlpha = 0.55 * edgeFade;
            ctx.fillRect(x, 4 + (x % 2 === 0 ? 0 : 1), 1, 1);
          }
        }
        ctx.globalAlpha = 1;
      }),
    );
    const foamGeo = track.geo(new THREE.PlaneGeometry(1, 1));
    foamGeo.rotateX(-Math.PI / 2);
    for (const fs of spec.foamStrips) {
      const mat = track.mat(
        new THREE.MeshBasicMaterial({
          map: foamTex,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          fog: false,
        }),
      );
      const mesh = new THREE.Mesh(foamGeo, mat);
      mesh.position.set(fs.x, fs.y, fs.z);
      mesh.rotation.y = fs.rotY ?? 0;
      mesh.scale.set(fs.w, 1, fs.d);
      mesh.renderOrder = 2;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
      foamItems.push({ mesh, mat, spec: fs });
    }
  }

  // 4d. Drifting warm fallen leaves (single InstancedMesh, renderOrder 2)
  let leavesInst: THREE.InstancedMesh | null = null;
  const leafState: Array<{ x: number; z: number; phase: number; speedMul: number; scale: number; spin: number }> = [];
  const leafCfg = spec.leaves;
  if (leafCfg && leafCfg.count > 0) {
    const leafTex = track.tex(
      makePixelCanvasTex(8, 8, (ctx) => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(3, 1, 2, 1);
        ctx.fillRect(2, 2, 4, 2);
        ctx.fillRect(1, 3, 5, 2);
        ctx.fillRect(2, 5, 3, 1);
        ctx.fillStyle = '#d4d4d4';
        ctx.fillRect(3, 3, 2, 1);
        ctx.fillRect(2, 6, 1, 1); // tiny stem
      }),
    );
    const leafGeo = track.geo(new THREE.PlaneGeometry(0.18, 0.18));
    leafGeo.rotateX(-Math.PI / 2);
    const leafMat = track.mat(
      new THREE.MeshBasicMaterial({
        map: leafTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        fog: false,
      }),
    );
    leavesInst = track.inst(new THREE.InstancedMesh(leafGeo, leafMat, leafCfg.count));
    leavesInst.renderOrder = 2;
    leavesInst.castShadow = false;
    leavesInst.receiveShadow = false;

    const palette = ['#e6a64c', '#d97c46', '#c4ba58', '#f0be67'];
    const colorTmp = new THREE.Color();
    const rand = makeSeededRand(leafCfg.seed ?? 4199);
    for (let i = 0; i < leafCfg.count; i++) {
      leafState.push({
        x: leafCfg.minX + rand() * (leafCfg.maxX - leafCfg.minX),
        z: leafCfg.minZ + rand() * (leafCfg.maxZ - leafCfg.minZ),
        phase: rand() * Math.PI * 2,
        speedMul: 0.8 + rand() * 0.45,
        scale: 0.82 + rand() * 0.36,
        spin: (rand() - 0.5) * 0.9,
      });
      colorTmp.set(palette[i % palette.length]);
      leavesInst.setColorAt(i, colorTmp);
    }
    if (leavesInst.instanceColor) leavesInst.instanceColor.needsUpdate = true;
    group.add(leavesInst);
  }

  // 4e. Optional fisherman bobber + 2 staggered expanding pixel ripple rings
  let bobberMesh: THREE.Mesh | null = null;
  const bobberRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  const bobberPos = spec.bobber;
  if (bobberPos) {
    const bobberTex = track.tex(
      makePixelCanvasTex(4, 6, (ctx) => {
        ctx.fillStyle = '#d9483b';
        ctx.fillRect(0, 0, 4, 3);
        ctx.fillStyle = '#f8f4e8';
        ctx.fillRect(0, 3, 4, 3);
      }),
    );
    const bobberGeo = track.geo(new THREE.BoxGeometry(0.055, 0.085, 0.055));
    const bobberMat = track.mat(
      new THREE.MeshBasicMaterial({ map: bobberTex, fog: false }),
    );
    bobberMesh = new THREE.Mesh(bobberGeo, bobberMat);
    bobberMesh.position.set(bobberPos.x, bobberPos.y + 0.02, bobberPos.z);
    bobberMesh.renderOrder = 3;
    bobberMesh.castShadow = false;
    bobberMesh.receiveShadow = false;
    group.add(bobberMesh);

    const ringTex = track.tex(
      makePixelCanvasTex(16, 16, (ctx) => {
        ctx.fillStyle = '#eaf8ff';
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const d = Math.hypot(x - 7.5, y - 7.5);
            if (d >= 5.3 && d <= 6.8) {
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      }),
    );
    const ringGeo = track.geo(new THREE.PlaneGeometry(0.68, 0.68));
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const mat = track.mat(
        new THREE.MeshBasicMaterial({
          map: ringTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
        }),
      );
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.position.set(bobberPos.x, bobberPos.y, bobberPos.z);
      mesh.renderOrder = 2;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
      bobberRings.push({ mesh, mat, phase: i * 0.5 });
    }
  }

  return {
    group,
    update(elapsed: number, dt: number) {
      for (const r of reflectionItems) {
        r.mesh.position.x = r.baseX + Math.sin(elapsed * 1.6 + r.phase) * 0.03;
      }

      if (fishInst) {
        for (let i = 0; i < fishSpecs.length; i++) {
          const f = fishSpecs[i];
          const t = elapsed * f.speed + f.phase;
          const midX = (f.minX + f.maxX) * 0.5;
          const midZ = (f.minZ + f.maxZ) * 0.5;
          const ampX = (f.maxX - f.minX) * 0.46;
          const ampZ = (f.maxZ - f.minZ) * 0.42;

          let fx: number;
          let fz: number;
          let vx: number;
          let vz: number;
          if (f.axis === 'x') {
            fx = midX + Math.sin(t) * ampX;
            fz = midZ + Math.sin(t * 2.0 + 0.4) * ampZ * 0.55;
            vx = Math.cos(t) * ampX;
            vz = Math.cos(t * 2.0 + 0.4) * ampZ * 1.1;
          } else {
            fz = midZ + Math.sin(t) * ampZ;
            fx = midX + Math.sin(t * 2.0 + 0.4) * ampX * 0.55;
            vz = Math.cos(t) * ampZ;
            vx = Math.cos(t * 2.0 + 0.4) * ampX * 1.1;
          }

          const heading = Math.atan2(-vz, vx) + Math.sin(elapsed * 7.5 + f.phase) * 0.14;
          const s = f.size ?? 1.0;
          dummy.position.set(fx, f.y, fz);
          dummy.rotation.set(0, heading, 0);
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          fishInst.setMatrixAt(i, dummy.matrix);
        }
        fishInst.instanceMatrix.needsUpdate = true;
      }

      for (const f of foamItems) {
        const w = Math.sin(elapsed * 2.3 + f.spec.phase);
        const s = 1.0 + w * 0.07;
        f.mesh.scale.set(f.spec.w * s, 1, f.spec.d * (1.0 + w * 0.04));
        f.mat.opacity = 0.42 + w * 0.06;
      }

      if (leavesInst && leafCfg) {
        for (let i = 0; i < leafState.length; i++) {
          const lf = leafState[i];
          lf.x = wrapCoord(lf.x + leafCfg.velX * lf.speedMul * dt, leafCfg.minX, leafCfg.maxX);
          lf.z = wrapCoord(lf.z + leafCfg.velZ * lf.speedMul * dt, leafCfg.minZ, leafCfg.maxZ);
          const swayX = Math.sin(elapsed * 1.5 + lf.phase) * (leafCfg.velZ !== 0 ? 0.14 : 0.02);
          const swayZ = Math.cos(elapsed * 1.4 + lf.phase) * (leafCfg.velX !== 0 ? 0.1 : 0.02);
          dummy.position.set(lf.x + swayX, leafCfg.y, lf.z + swayZ);
          dummy.rotation.set(0, lf.phase + elapsed * lf.spin, 0);
          dummy.scale.setScalar(lf.scale);
          dummy.updateMatrix();
          leavesInst.setMatrixAt(i, dummy.matrix);
        }
        leavesInst.instanceMatrix.needsUpdate = true;
      }

      if (bobberMesh && bobberPos) {
        bobberMesh.position.y = bobberPos.y + 0.02 + Math.sin(elapsed * 2.9) * 0.018;
        const cycle = 2.6;
        for (const ring of bobberRings) {
          const t = ((elapsed / cycle) + ring.phase) % 1;
          const sc = 0.24 + t * 0.91;
          ring.mesh.scale.set(sc, 1, sc);
          ring.mat.opacity = 0.58 * (1 - t) * Math.min(1, t / 0.12);
        }
      }
    },
    dispose() {
      track.dispose();
    },
  };
}

/**
 * 5. Chimney smoke wisp pool (1 InstancedMesh, default 10 puffs across all chimneys).
 */
export function createChimneySmokePool(
  sources: Array<{ x: number; y: number; z: number }>,
  poolSize = 10,
): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmosphereChimneySmoke';
  const track = createResourceTracker();
  const dummy = new THREE.Object3D();

  const smokeTex = track.tex(
    makePixelCanvasTex(8, 8, (ctx) => {
      const cells: Array<[number, number, string]> = [
        [2, 1, '#f6f4ec'], [3, 1, '#f6f4ec'], [4, 1, '#f6f4ec'],
        [1, 2, '#f6f4ec'], [2, 2, '#f6f4ec'], [3, 2, '#f6f4ec'], [4, 2, '#f6f4ec'], [5, 2, '#dce4ea'],
        [1, 3, '#f6f4ec'], [2, 3, '#f6f4ec'], [3, 3, '#f6f4ec'], [4, 3, '#dce4ea'], [5, 3, '#dce4ea'], [6, 3, '#dce4ea'],
        [1, 4, '#dce4ea'], [2, 4, '#f6f4ec'], [3, 4, '#dce4ea'], [4, 4, '#dce4ea'], [5, 4, '#dce4ea'],
        [2, 5, '#dce4ea'], [3, 5, '#dce4ea'], [4, 5, '#dce4ea'],
      ];
      for (const [x, y, col] of cells) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }),
  );

  const geo = track.geo(new THREE.PlaneGeometry(0.46, 0.46));
  const mat = track.mat(
    new THREE.MeshBasicMaterial({
      map: smokeTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      fog: false,
    }),
  );

  const inst = track.inst(new THREE.InstancedMesh(geo, mat, poolSize));
  inst.renderOrder = 7;
  inst.castShadow = false;
  inst.receiveShadow = false;
  group.add(inst);

  const duration = 4.2;
  const puffMeta = Array.from({ length: poolSize }, (_, i) => ({
    src: sources[i % sources.length],
    offset: (i / poolSize) + (i % 2) * 0.08,
    phase: i * 1.7,
  }));

  return {
    group,
    update(elapsed: number, _dt: number, camera?: THREE.Camera, weather?: AtmosphereWeatherMod) {
      if (sources.length === 0) return;
      const wind = Math.max(0.5, weather?.windStrength ?? 1.0);
      const driftMul = 0.85 + 0.35 * wind;
      for (let i = 0; i < puffMeta.length; i++) {
        const p = puffMeta[i];
        const t = ((elapsed / duration) + p.offset) % 1;
        const px =
          p.src.x +
          UNIFIED_WIND.dirX * (1.35 * driftMul) * t +
          Math.sin(elapsed * 1.8 + p.phase) * (0.06 + 0.14 * t);
        const py = p.src.y + 1.45 * t;
        const pz =
          p.src.z +
          UNIFIED_WIND.dirZ * (1.35 * driftMul) * t +
          Math.cos(elapsed * 1.5 + p.phase) * 0.06 * t;

        // Smooth grow & shrink fade out at tail so single InstancedMesh fades cleanly
        let scale: number;
        if (t < 0.15) {
          scale = 0.22 + (t / 0.15) * 0.24;
        } else if (t < 0.72) {
          scale = 0.46 + ((t - 0.15) / 0.57) * 0.24;
        } else {
          const outT = (t - 0.72) / 0.28;
          scale = Math.max(0.001, 0.7 * (1 - outT));
        }

        dummy.position.set(px, py, pz);
        if (camera) {
          dummy.rotation.set(
            0,
            Math.atan2(camera.position.x - px, camera.position.z - pz),
            0,
          );
        } else {
          dummy.rotation.set(0, 0, 0);
        }
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      track.dispose();
    },
  };
}

/**
 * 6. Sunlit afternoon floating dust mote pool (1 InstancedMesh, 4x4 crisp pixel dots).
 */
export function createAmbientMotePool(spec: AmbientMoteSpec): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmosphereDustMotes';
  const track = createResourceTracker();
  const dummy = new THREE.Object3D();

  const moteTex = track.tex(
    makePixelCanvasTex(4, 4, (ctx) => {
      ctx.fillStyle = spec.color ?? '#fff7d6';
      ctx.globalAlpha = 0.65;
      ctx.fillRect(1, 0, 2, 4);
      ctx.fillRect(0, 1, 4, 2);
      ctx.globalAlpha = 1.0;
      ctx.fillRect(1, 1, 2, 2);
    }),
  );

  const geo = track.geo(new THREE.PlaneGeometry(0.11, 0.11));
  const mat = track.mat(
    new THREE.MeshBasicMaterial({
      map: moteTex,
      transparent: true,
      opacity: spec.opacity ?? 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );

  const inst = track.inst(new THREE.InstancedMesh(geo, mat, spec.count));
  inst.renderOrder = 7;
  inst.castShadow = false;
  inst.receiveShadow = false;
  group.add(inst);

  const rand = makeSeededRand(8831);
  const speedBase = spec.speed ?? 0.24;
  const motes = Array.from({ length: spec.count }, () => ({
    x: spec.minX + rand() * (spec.maxX - spec.minX),
    y: spec.minY + rand() * (spec.maxY - spec.minY),
    z: spec.minZ + rand() * (spec.maxZ - spec.minZ),
    speedMul: 0.65 + rand() * 0.7,
    bobFreq: 0.9 + rand() * 0.9,
    bobAmp: 0.08 + rand() * 0.14,
    phase: rand() * Math.PI * 2,
    baseScale: 0.7 + rand() * 0.55,
  }));

  return {
    group,
    update(elapsed: number, dt: number, camera?: THREE.Camera, weather?: AtmosphereWeatherMod) {
      const wind = Math.max(0.5, weather?.windStrength ?? 1.0);
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.x = wrapCoord(m.x + UNIFIED_WIND.dirX * speedBase * m.speedMul * wind * dt, spec.minX, spec.maxX);
        m.z = wrapCoord(m.z + UNIFIED_WIND.dirZ * speedBase * m.speedMul * wind * dt, spec.minZ, spec.maxZ);
        const py = m.y + Math.sin(elapsed * m.bobFreq + m.phase) * m.bobAmp;
        const twinkle = 0.78 + Math.sin(elapsed * 2.4 + m.phase) * 0.22;

        dummy.position.set(m.x, py, m.z);
        if (camera) {
          dummy.rotation.set(0, Math.atan2(camera.position.x - m.x, camera.position.z - m.z), 0);
        } else {
          dummy.rotation.set(0, 0, 0);
        }
        dummy.scale.setScalar(m.baseScale * twinkle);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      track.dispose();
    },
  };
}

/**
 * 7. Tiny white pixel butterflies fluttering along gentle Lissajous loops near flowers.
 */
export function createButterflyPool(anchors: ButterflyAnchor[]): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmosphereButterflies';
  const track = createResourceTracker();

  const wingTex = track.tex(
    makePixelCanvasTex(8, 8, (ctx) => {
      ctx.fillStyle = '#fffdf5';
      ctx.fillRect(0, 1, 5, 3);
      ctx.fillRect(1, 0, 3, 2);
      ctx.fillRect(0, 4, 4, 3);
      ctx.fillStyle = '#dbe8f2';
      ctx.fillRect(5, 1, 1, 2);
      ctx.fillRect(4, 2, 1, 2);
      ctx.fillRect(3, 5, 1, 2);
    }),
  );

  // Hinge geometry so rotation.y flaps cleanly from the body center
  const wingGeoL = track.geo(new THREE.PlaneGeometry(0.085, 0.075));
  wingGeoL.translate(-0.042, 0, 0);
  const wingGeoR = track.geo(new THREE.PlaneGeometry(0.085, 0.075));
  wingGeoR.translate(0.042, 0, 0);

  const wingMat = track.mat(
    new THREE.MeshBasicMaterial({
      map: wingTex,
      transparent: true,
      alphaTest: 0.25,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    }),
  );

  const items = anchors.map((a) => {
    const holder = new THREE.Group();
    const leftWing = new THREE.Mesh(wingGeoL, wingMat);
    const rightWing = new THREE.Mesh(wingGeoR, wingMat);
    leftWing.renderOrder = 7;
    rightWing.renderOrder = 7;
    leftWing.castShadow = false;
    leftWing.receiveShadow = false;
    rightWing.castShadow = false;
    rightWing.receiveShadow = false;
    rightWing.scale.x = -1;
    holder.add(leftWing, rightWing);
    holder.position.set(a.x, a.y, a.z);
    group.add(holder);
    return { holder, leftWing, rightWing, anchor: a };
  });

  return {
    group,
    update(elapsed: number) {
      for (const it of items) {
        const t = elapsed * 0.85 + it.anchor.phase;
        const nx = it.anchor.x + Math.sin(t) * it.anchor.radius;
        const nz = it.anchor.z + Math.sin(t * 2.0 + 0.6) * it.anchor.radius * 0.55;
        const ny = it.anchor.y + Math.sin(elapsed * 2.6 + it.anchor.phase) * 0.16;

        const vx = Math.cos(t) * it.anchor.radius;
        const vz = Math.cos(t * 2.0 + 0.6) * it.anchor.radius * 1.1;
        it.holder.position.set(nx, ny, nz);
        it.holder.rotation.set(0.28, Math.atan2(vx, vz), 0);

        const flap = Math.sin(elapsed * 18.0 + it.anchor.phase * 2.0) * 0.95;
        it.leftWing.rotation.y = flap;
        it.rightWing.rotation.y = -flap;
      }
    },
    dispose() {
      track.dispose();
    },
  };
}

/**
 * 8. Meadow wind-borne dandelion fluff (14) & pale-green grass bits (6) aligned with UNIFIED_WIND.
 */
export function createDandelionPool(spec: DandelionPoolSpec): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmosphereDandelions';
  const track = createResourceTracker();
  const dummy = new THREE.Object3D();

  const total = Math.max(2, spec.count);
  const fluffCount = Math.round(total * 0.7);
  const grassCount = Math.max(1, total - fluffCount);

  const fluffTex = track.tex(
    makePixelCanvasTex(8, 8, (ctx) => {
      ctx.fillStyle = '#fffef6';
      ctx.fillRect(3, 1, 2, 6);
      ctx.fillRect(1, 3, 6, 2);
      ctx.fillRect(2, 2, 4, 4);
      ctx.fillStyle = '#dce8d8';
      ctx.fillRect(3, 6, 1, 2);
    }),
  );

  const grassTex = track.tex(
    makePixelCanvasTex(8, 8, (ctx) => {
      ctx.fillStyle = '#9ad165';
      ctx.fillRect(1, 5, 2, 2);
      ctx.fillRect(2, 4, 2, 2);
      ctx.fillRect(4, 2, 2, 2);
      ctx.fillStyle = '#c2e88c';
      ctx.fillRect(5, 1, 2, 2);
    }),
  );

  const geo = track.geo(new THREE.PlaneGeometry(0.14, 0.14));
  const fluffMat = track.mat(
    new THREE.MeshBasicMaterial({
      map: fluffTex,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      fog: false,
    }),
  );
  const grassMat = track.mat(
    new THREE.MeshBasicMaterial({
      map: grassTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      fog: false,
    }),
  );

  const fluffInst = track.inst(new THREE.InstancedMesh(geo, fluffMat, fluffCount));
  const grassInst = track.inst(new THREE.InstancedMesh(geo, grassMat, grassCount));
  fluffInst.renderOrder = 7;
  grassInst.renderOrder = 7;
  fluffInst.castShadow = false;
  fluffInst.receiveShadow = false;
  grassInst.castShadow = false;
  grassInst.receiveShadow = false;
  group.add(fluffInst, grassInst);

  const rand = makeSeededRand(5591);
  const makeParticles = (n: number, speedMin: number, speedMax: number) =>
    Array.from({ length: n }, () => ({
      x: spec.minX + rand() * (spec.maxX - spec.minX),
      yOffset: 0.55 + rand() * Math.max(0.6, spec.maxY - spec.minY - 1.2),
      z: spec.minZ + rand() * (spec.maxZ - spec.minZ),
      speed: speedMin + rand() * (speedMax - speedMin),
      phase: rand() * Math.PI * 2,
      scale: 0.78 + rand() * 0.42,
      spin: (rand() - 0.5) * 2.4,
    }));

  const fluffs = makeParticles(fluffCount, 0.72, 1.05);
  const grasses = makeParticles(grassCount, 0.88, 1.15);

  const updateBatch = (
    inst: THREE.InstancedMesh,
    items: typeof fluffs,
    elapsed: number,
    dt: number,
    camera?: THREE.Camera,
    wind = 1.0,
  ) => {
    const tiltMul = Math.min(1.6, wind);
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      p.x = wrapCoord(p.x + UNIFIED_WIND.dirX * p.speed * wind * dt, spec.minX, spec.maxX);
      p.z = wrapCoord(p.z + UNIFIED_WIND.dirZ * p.speed * wind * dt, spec.minZ, spec.maxZ);
      const groundY = spec.getGroundY(p.x, p.z);
      const wave = Math.sin(elapsed * 2.1 + p.phase) * 0.22;
      const py = THREE.MathUtils.clamp(groundY + p.yOffset + wave, groundY + 0.35, spec.maxY);

      dummy.position.set(p.x, py, p.z);
      if (camera) {
        dummy.rotation.set(
          0,
          Math.atan2(camera.position.x - p.x, camera.position.z - p.z),
          Math.sin(elapsed * 1.8 + p.phase) * 0.35 * tiltMul + p.spin * 0.15,
        );
      } else {
        dummy.rotation.set(0, 0, elapsed * p.spin);
      }
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    update(elapsed: number, dt: number, camera?: THREE.Camera, weather?: AtmosphereWeatherMod) {
      const wind = Math.max(0.5, weather?.windStrength ?? 1.0);
      updateBatch(fluffInst, fluffs, elapsed, dt, camera, wind);
      updateBatch(grassInst, grasses, elapsed, dt, camera, wind);
    },
    dispose() {
      track.dispose();
    },
  };
}

/**
 * 9. Street-corner white pixel pigeons (2-frame 12x24 vertical sprite sheet, deterministic hop/flutter).
 */
export function createPigeonPool(anchors: PigeonAnchor[]): AtmosphereEffectHandle {
  const group = new THREE.Group();
  group.name = 'AtmospherePigeons';
  const track = createResourceTracker();

  const sheetTex = track.tex(
    makePixelCanvasTex(12, 24, (ctx) => {
      ctx.clearRect(0, 0, 12, 24);
      // Frame 0 (rows 0..11): perched / hopping white-grey pigeon
      // Soft body
      ctx.fillStyle = '#f5f6f8';
      ctx.fillRect(3, 5, 6, 4);
      ctx.fillRect(4, 4, 4, 1);
      ctx.fillRect(6, 2, 3, 3); // head
      // Grey wing & darker wingtip
      ctx.fillStyle = '#cfd5dc';
      ctx.fillRect(3, 6, 4, 2);
      ctx.fillStyle = '#7c8794';
      ctx.fillRect(2, 7, 3, 1);
      ctx.fillRect(1, 6, 2, 1); // tail
      // Neck sheen
      ctx.fillStyle = '#dce8ee';
      ctx.fillRect(6, 4, 2, 1);
      // Orange beak & eye
      ctx.fillStyle = '#e89548';
      ctx.fillRect(9, 3, 2, 1);
      ctx.fillStyle = '#252930';
      ctx.fillRect(8, 2, 1, 1);
      // Tiny legs
      ctx.fillStyle = '#d47f6e';
      ctx.fillRect(5, 9, 1, 2);
      ctx.fillRect(7, 9, 1, 2);

      // Frame 1 (rows 12..23): fluttering wings raised
      const oy = 12;
      ctx.fillStyle = '#f5f6f8';
      ctx.fillRect(3, oy + 6, 6, 3);
      ctx.fillRect(6, oy + 4, 3, 3); // head
      // Raised white/grey wings
      ctx.fillStyle = '#f5f6f8';
      ctx.fillRect(2, oy + 2, 4, 4);
      ctx.fillRect(5, oy + 1, 3, 4);
      ctx.fillStyle = '#cfd5dc';
      ctx.fillRect(1, oy + 3, 3, 2);
      ctx.fillRect(4, oy + 2, 3, 2);
      ctx.fillStyle = '#7c8794';
      ctx.fillRect(1, oy + 2, 2, 1);
      ctx.fillRect(5, oy + 1, 2, 1);
      ctx.fillRect(1, oy + 7, 2, 1); // tail
      // Beak, eye & tucked legs
      ctx.fillStyle = '#e89548';
      ctx.fillRect(9, oy + 5, 2, 1);
      ctx.fillStyle = '#252930';
      ctx.fillRect(8, oy + 4, 1, 1);
      ctx.fillStyle = '#d47f6e';
      ctx.fillRect(5, oy + 9, 1, 1);
      ctx.fillRect(7, oy + 9, 1, 1);
    }),
  );
  sheetTex.wrapS = THREE.ClampToEdgeWrapping;
  sheetTex.wrapT = THREE.ClampToEdgeWrapping;
  sheetTex.repeat.set(1, 0.5);
  sheetTex.offset.set(0, 0.5);

  const shadowTex = track.tex(
    makePixelCanvasTex(8, 6, (ctx) => {
      ctx.fillStyle = '#1d222b';
      ctx.fillRect(2, 1, 4, 4);
      ctx.fillRect(1, 2, 6, 2);
    }),
  );

  const bodyGeo = track.geo(new THREE.PlaneGeometry(0.32, 0.32));
  bodyGeo.translate(0, 0.16, 0);
  const shadowGeo = track.geo(new THREE.PlaneGeometry(0.24, 0.14));
  shadowGeo.rotateX(-Math.PI / 2);

  const shadowMat = track.mat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      fog: false,
    }),
  );

  interface PigeonState {
    mesh: THREE.Mesh;
    shadow: THREE.Mesh;
    tex: THREE.CanvasTexture;
    anchor: PigeonAnchor;
    radius: number;
    state: 'idle' | 'fly';
    timer: number;
    duration: number;
    startX: number;
    startZ: number;
    targetX: number;
    targetZ: number;
    curX: number;
    curZ: number;
    facingLeft: boolean;
    stepIdx: number;
    flapTimer: number;
    flapUp: boolean;
  }

  const rand = makeSeededRand(15109);
  const birds: PigeonState[] = anchors.map((a, idx) => {
    const birdTex = track.tex(sheetTex.clone());
    birdTex.magFilter = THREE.NearestFilter;
    birdTex.minFilter = THREE.NearestFilter;
    birdTex.generateMipmaps = false;
    birdTex.colorSpace = THREE.SRGBColorSpace;
    birdTex.wrapS = THREE.RepeatWrapping;
    birdTex.wrapT = THREE.ClampToEdgeWrapping;
    birdTex.repeat.set(1, 0.5);
    birdTex.offset.set(0, 0.5);
    birdTex.needsUpdate = true;

    const mat = track.mat(
      new THREE.MeshBasicMaterial({
        map: birdTex,
        transparent: true,
        alphaTest: 0.3,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(bodyGeo, mat);
    mesh.position.set(a.x, a.y, a.z);
    mesh.renderOrder = 7;
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.set(a.x, a.y + 0.015, a.z);
    shadow.renderOrder = 1;
    shadow.castShadow = false;
    shadow.receiveShadow = false;

    group.add(shadow, mesh);

    const idleDur = 5.0 + (idx % 3) * 1.15 + rand() * 1.4;
    return {
      mesh,
      shadow,
      tex: birdTex,
      anchor: a,
      radius: a.radius ?? 1.2,
      state: 'idle',
      timer: idx * 1.8,
      duration: idleDur,
      startX: a.x,
      startZ: a.z,
      targetX: a.x,
      targetZ: a.z,
      curX: a.x,
      curZ: a.z,
      facingLeft: idx % 2 === 1,
      stepIdx: idx,
      flapTimer: 0,
      flapUp: false,
    };
  });

  const applySpriteFrame = (b: PigeonState, flutterFrame: boolean) => {
    const rx = b.facingLeft ? -1 : 1;
    const ox = b.facingLeft ? 1 : 0;
    const oy = flutterFrame ? 0.0 : 0.5;
    if (b.tex.repeat.x !== rx || b.tex.offset.x !== ox || b.tex.offset.y !== oy) {
      b.tex.repeat.x = rx;
      b.tex.offset.x = ox;
      b.tex.offset.y = oy;
    }
  };

  return {
    group,
    update(elapsed: number, dt: number, camera?: THREE.Camera) {
      const stepDt = Math.min(Math.max(dt, 0), 0.05);
      for (const b of birds) {
        b.timer += stepDt;
        let liftY = 0;
        let flutter = false;

        if (b.state === 'idle') {
          const hopWave = Math.sin(elapsed * 4.2 + b.anchor.phase);
          const peckActive = Math.sin(elapsed * 0.9 + b.anchor.phase * 1.7) > 0.35;
          liftY = peckActive && hopWave > 0.72 ? (hopWave - 0.72) * 0.14 : 0;
          if (b.timer >= b.duration) {
            b.state = 'fly';
            b.timer = 0;
            b.duration = 1.35;
            b.startX = b.curX;
            b.startZ = b.curZ;
            b.stepIdx++;
            const ang = (b.stepIdx * 2.399 + b.anchor.phase) % (Math.PI * 2);
            const r = b.radius * (0.45 + 0.5 * ((b.stepIdx * 37) % 10) / 10);
            b.targetX = b.anchor.x + Math.cos(ang) * r;
            b.targetZ = b.anchor.z + Math.sin(ang) * r * 0.75;
            if (Math.abs(b.targetX - b.startX) > 0.04) {
              b.facingLeft = b.targetX < b.startX;
            }
            b.flapTimer = 0;
            b.flapUp = true;
          }
        } else {
          const t = Math.min(1, b.timer / b.duration);
          const eased = t * t * (3 - 2 * t);
          b.curX = THREE.MathUtils.lerp(b.startX, b.targetX, eased);
          b.curZ = THREE.MathUtils.lerp(b.startZ, b.targetZ, eased);
          liftY = Math.sin(t * Math.PI) * 0.65;
          b.flapTimer += stepDt;
          if (b.flapTimer >= 0.11) {
            b.flapTimer -= 0.11;
            b.flapUp = !b.flapUp;
          }
          flutter = b.flapUp;
          if (t >= 1) {
            b.state = 'idle';
            b.timer = 0;
            b.duration = 5.0 + ((b.stepIdx * 17) % 30) / 10;
            liftY = 0;
            flutter = false;
          }
        }

        b.mesh.position.set(b.curX, b.anchor.y + liftY, b.curZ);
        if (camera) {
          b.mesh.rotation.y = Math.atan2(
            camera.position.x - b.curX,
            camera.position.z - b.curZ,
          );
        }
        const shadowScale = Math.max(0.45, 1.0 - liftY * 0.7);
        b.shadow.position.set(b.curX, b.anchor.y + 0.015, b.curZ);
        b.shadow.scale.setScalar(shadowScale);
        applySpriteFrame(b, flutter);
      }
    },
    dispose() {
      track.dispose();
    },
  };
}
