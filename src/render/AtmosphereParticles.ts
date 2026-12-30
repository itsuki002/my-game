import * as THREE from 'three';

export type ParticleMode = 'rain_dust' | 'golden_dust' | 'dusk_mist' | 'sunny_breeze' | 'none';

export interface AtmosphereBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface AtmosphereHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

interface MoteState {
  baseX: number;
  baseZ: number;
  y: number;
  vy: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  minY: number;
  maxY: number;
}

interface RainDropState {
  x: number;
  y: number;
  z: number;
  length: number;
  speed: number;
}

function createSoftMoteTexture(innerRgba: string, midRgba: string, outerRgba: string): THREE.CanvasTexture {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, innerRgba);
    grad.addColorStop(0.35, midRgba);
    grad.addColorStop(1.0, outerRgba);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildMoteLayer(
  count: number,
  lampAnchors: THREE.Vector3[],
  rand: () => number,
  opts: {
    color: string;
    size: number;
    opacity: number;
    minVy: number;
    maxVy: number;
    driftAmpMin: number;
    driftAmpMax: number;
    minY: number;
    maxY: number;
    innerRgba: string;
    midRgba: string;
    outerRgba: string;
    anchorRatio?: number;
    anchorRadiusMax?: number;
    area?: { minX: number; maxX: number; minZ: number; maxZ: number };
    blending?: THREE.Blending;
    windX?: number;
    windZ?: number;
  },
): {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.PointsMaterial;
  tex: THREE.CanvasTexture;
  positions: Float32Array;
  posAttr: THREE.BufferAttribute;
  motes: MoteState[];
  area: { minX: number; maxX: number; minZ: number; maxZ: number };
  windX: number;
  windZ: number;
} {
  const positions = new Float32Array(count * 3);
  const motes: MoteState[] = [];
  const anchorRatio = opts.anchorRatio ?? 0.7;
  const anchorRadiusMax = opts.anchorRadiusMax ?? 1.45;
  const area = opts.area ?? { minX: -3.4, maxX: 3.4, minZ: -3.0, maxZ: 1.8 };

  for (let i = 0; i < count; i++) {
    let baseX: number;
    let baseZ: number;
    let y: number;

    if (lampAnchors.length > 0 && i < Math.floor(count * anchorRatio)) {
      const anchor = lampAnchors[i % lampAnchors.length];
      const radius = 0.25 + rand() * anchorRadiusMax;
      const angle = rand() * Math.PI * 2;
      baseX = anchor.x + Math.cos(angle) * radius;
      baseZ = anchor.z + Math.sin(angle) * radius;
      y = opts.minY + rand() * Math.max(0.2, opts.maxY - opts.minY - 0.3);
    } else {
      baseX = area.minX + rand() * (area.maxX - area.minX);
      baseZ = area.minZ + rand() * (area.maxZ - area.minZ);
      y = opts.minY + rand() * (opts.maxY - opts.minY);
    }

    motes.push({
      baseX,
      baseZ,
      y,
      vy: opts.minVy + rand() * (opts.maxVy - opts.minVy),
      driftAmp: opts.driftAmpMin + rand() * (opts.driftAmpMax - opts.driftAmpMin),
      driftFreq: 0.3 + rand() * 0.42,
      phase: rand() * Math.PI * 2,
      minY: opts.minY,
      maxY: opts.maxY,
    });

    positions[i * 3] = baseX;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = baseZ;
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);

  const tex = createSoftMoteTexture(opts.innerRgba, opts.midRgba, opts.outerRgba);
  const mat = new THREE.PointsMaterial({
    color: opts.color,
    map: tex,
    size: opts.size,
    sizeAttenuation: true,
    transparent: true,
    opacity: opts.opacity,
    blending: opts.blending ?? THREE.AdditiveBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  return {
    points,
    geo,
    mat,
    tex,
    positions,
    posAttr,
    motes,
    area,
    windX: opts.windX ?? 0,
    windZ: opts.windZ ?? 0,
  };
}

export function createAtmosphereParticles(
  lampAnchors: THREE.Vector3[],
  mode: ParticleMode = 'rain_dust',
  platformEdgeZ = 2.2,
  bounds?: AtmosphereBounds,
): AtmosphereHandle {
  if (mode === 'none') {
    return {
      group: new THREE.Group(),
      update() {},
      dispose() {},
    };
  }

  const group = new THREE.Group();

  let seed =
    mode === 'rain_dust'
      ? 918273
      : mode === 'dusk_mist'
        ? 739151
        : mode === 'sunny_breeze'
          ? 342817
          : 514829;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const moteLayers: Array<ReturnType<typeof buildMoteLayer>> = [];

  if (mode === 'rain_dust') {
    const layer = buildMoteLayer(60, lampAnchors, rand, {
      color: '#ffd28a',
      size: 0.11,
      opacity: 0.72,
      minVy: 0.03,
      maxVy: 0.07,
      driftAmpMin: 0.08,
      driftAmpMax: 0.22,
      minY: 0.22,
      maxY: 2.55,
      innerRgba: 'rgba(255, 244, 214, 1.0)',
      midRgba: 'rgba(255, 210, 138, 0.72)',
      outerRgba: 'rgba(255, 210, 138, 0.0)',
    });
    group.add(layer.points);
    moteLayers.push(layer);
  } else if (mode === 'dusk_mist') {
    // 85 total particles (<= 90 mobile budget): 55 warm dusk gold + 30 waterfront mist flecks
    const area = bounds
      ? { minX: bounds.minX, maxX: bounds.maxX, minZ: bounds.minZ, maxZ: bounds.maxZ }
      : { minX: -11.5, maxX: 11.5, minZ: -8.5, maxZ: 8.5 };
    const goldLayer = buildMoteLayer(55, lampAnchors, rand, {
      color: '#ffd68a',
      size: 0.16,
      opacity: 0.76,
      minVy: 0.03,
      maxVy: 0.07,
      driftAmpMin: 0.14,
      driftAmpMax: 0.34,
      minY: bounds?.minY ?? 0.25,
      maxY: bounds?.maxY ?? 3.4,
      anchorRatio: 0.5,
      anchorRadiusMax: 2.6,
      area,
      innerRgba: 'rgba(255, 246, 214, 1.0)',
      midRgba: 'rgba(255, 214, 138, 0.72)',
      outerRgba: 'rgba(255, 200, 108, 0.0)',
    });
    const mistLayer = buildMoteLayer(30, [], rand, {
      color: '#a6c8d8',
      size: 0.24,
      opacity: 0.42,
      minVy: 0.015,
      maxVy: 0.04,
      driftAmpMin: 0.22,
      driftAmpMax: 0.52,
      minY: -0.1,
      maxY: 1.4,
      anchorRatio: 0,
      area: { minX: -11.5, maxX: 11.5, minZ: -0.5, maxZ: 6.8 },
      innerRgba: 'rgba(206, 232, 242, 0.92)',
      midRgba: 'rgba(166, 200, 216, 0.52)',
      outerRgba: 'rgba(140, 180, 200, 0.0)',
    });
    group.add(goldLayer.points, mistLayer.points);
    moteLayers.push(goldLayer, mistLayer);
  } else if (mode === 'sunny_breeze') {
    // 72 total particles (<= 80 daytime budget): 48 sunlit cream motes + 24 gentle pink/cream breeze petals
    const area = bounds
      ? { minX: bounds.minX, maxX: bounds.maxX, minZ: bounds.minZ, maxZ: bounds.maxZ }
      : { minX: -11.5, maxX: 11.5, minZ: -8.5, maxZ: 8.5 };
    const sunlitLayer = buildMoteLayer(48, [], rand, {
      color: '#fff9e8',
      size: 0.14,
      opacity: 0.68,
      minVy: 0.025,
      maxVy: 0.06,
      driftAmpMin: 0.16,
      driftAmpMax: 0.34,
      minY: bounds?.minY ?? 0.25,
      maxY: bounds?.maxY ?? 3.6,
      anchorRatio: 0,
      area,
      blending: THREE.NormalBlending,
      windX: 0.18,
      windZ: 0.06,
      innerRgba: 'rgba(255, 253, 240, 0.95)',
      midRgba: 'rgba(255, 244, 210, 0.56)',
      outerRgba: 'rgba(255, 244, 210, 0.0)',
    });
    const petalLayer = buildMoteLayer(24, [], rand, {
      color: '#ffdbe3',
      size: 0.18,
      opacity: 0.78,
      minVy: -0.22,
      maxVy: -0.1,
      driftAmpMin: 0.25,
      driftAmpMax: 0.48,
      minY: 0.15,
      maxY: bounds?.maxY ?? 3.8,
      anchorRatio: 0,
      area,
      blending: THREE.NormalBlending,
      windX: 0.38,
      windZ: 0.14,
      innerRgba: 'rgba(255, 232, 238, 0.96)',
      midRgba: 'rgba(255, 206, 220, 0.7)',
      outerRgba: 'rgba(255, 206, 220, 0.0)',
    });
    group.add(sunlitLayer.points, petalLayer.points);
    moteLayers.push(sunlitLayer, petalLayer);
  } else {
    const goldLayer = buildMoteLayer(60, lampAnchors, rand, {
      color: '#ffd98a',
      size: 0.11,
      opacity: 0.78,
      minVy: 0.035,
      maxVy: 0.075,
      driftAmpMin: 0.09,
      driftAmpMax: 0.22,
      minY: 0.22,
      maxY: 2.65,
      innerRgba: 'rgba(255, 246, 214, 1.0)',
      midRgba: 'rgba(255, 206, 118, 0.76)',
      outerRgba: 'rgba(255, 198, 96, 0.0)',
    });
    const fleckLayer = buildMoteLayer(20, lampAnchors, rand, {
      color: '#fff2c6',
      size: 0.15,
      opacity: 0.62,
      minVy: 0.025,
      maxVy: 0.055,
      driftAmpMin: 0.12,
      driftAmpMax: 0.28,
      minY: 0.35,
      maxY: 2.8,
      innerRgba: 'rgba(255, 250, 232, 0.95)',
      midRgba: 'rgba(255, 234, 178, 0.56)',
      outerRgba: 'rgba(255, 224, 152, 0.0)',
    });
    group.add(goldLayer.points, fleckLayer.points);
    moteLayers.push(goldLayer, fleckLayer);
  }

  // Optional rain layer (rain_dust mode only)
  let rainGeo: THREE.BufferGeometry | null = null;
  let rainMat: THREE.LineBasicMaterial | null = null;
  let rainPositions: Float32Array | null = null;
  let rainPosAttr: THREE.BufferAttribute | null = null;
  const drops: RainDropState[] = [];
  const rainDir = new THREE.Vector3(-0.14, -1.0, 0.04).normalize();

  const spawnDrop = (drop: RainDropState, randomHeight: boolean) => {
    drop.x = -4.8 + rand() * 10.2;
    drop.z = -4.2 + rand() * 9.2;
    drop.y = randomHeight ? rand() * 5.8 : 5.2 + rand() * 1.0;
    drop.length = 0.24 + rand() * 0.14;
    drop.speed = 6.0 + rand() * 2.5;
  };

  if (mode === 'rain_dust') {
    const rainCount = 180;
    rainPositions = new Float32Array(rainCount * 2 * 3);
    for (let i = 0; i < rainCount; i++) {
      const drop: RainDropState = { x: 0, y: 0, z: 0, length: 0.3, speed: 7.0 };
      spawnDrop(drop, true);
      drops.push(drop);

      const idx = i * 6;
      rainPositions[idx] = drop.x;
      rainPositions[idx + 1] = drop.y;
      rainPositions[idx + 2] = drop.z;
      rainPositions[idx + 3] = drop.x - rainDir.x * drop.length;
      rainPositions[idx + 4] = drop.y - rainDir.y * drop.length;
      rainPositions[idx + 5] = drop.z - rainDir.z * drop.length;
    }

    rainGeo = new THREE.BufferGeometry();
    rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
    rainGeo.setAttribute('position', rainPosAttr);

    rainMat = new THREE.LineBasicMaterial({
      color: '#a0b8d8',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    group.add(rainLines);
  }

  return {
    group,
    update(dt: number, elapsed: number) {
      for (const layer of moteLayers) {
        const count = layer.motes.length;
        const { minX, maxX, minZ, maxZ } = layer.area;
        for (let i = 0; i < count; i++) {
          const m = layer.motes[i];
          m.y += m.vy * dt;
          if (m.y > m.maxY) {
            m.y = m.minY;
          } else if (m.y < m.minY) {
            m.y = m.maxY;
          }
          if (layer.windX !== 0) {
            m.baseX += layer.windX * dt;
            if (m.baseX > maxX) m.baseX = minX;
            else if (m.baseX < minX) m.baseX = maxX;
          }
          if (layer.windZ !== 0) {
            m.baseZ += layer.windZ * dt;
            if (m.baseZ > maxZ) m.baseZ = minZ;
            else if (m.baseZ < minZ) m.baseZ = maxZ;
          }
          const x = m.baseX + Math.sin(elapsed * m.driftFreq + m.phase) * m.driftAmp;
          const z = m.baseZ + Math.cos(elapsed * m.driftFreq * 0.8 + m.phase * 1.3) * m.driftAmp;

          const idx = i * 3;
          layer.positions[idx] = x;
          layer.positions[idx + 1] = m.y;
          layer.positions[idx + 2] = z;
        }
        layer.posAttr.needsUpdate = true;
      }

      if (rainPositions && rainPosAttr) {
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          const step = d.speed * dt;
          d.x += rainDir.x * step;
          d.y += rainDir.y * step;
          d.z += rainDir.z * step;

          const resetFloor = d.z > platformEdgeZ ? -0.5 : 0.0;
          if (d.y < resetFloor) {
            spawnDrop(d, false);
          }

          const idx = i * 6;
          rainPositions[idx] = d.x;
          rainPositions[idx + 1] = d.y;
          rainPositions[idx + 2] = d.z;
          rainPositions[idx + 3] = d.x - rainDir.x * d.length;
          rainPositions[idx + 4] = d.y - rainDir.y * d.length;
          rainPositions[idx + 5] = d.z - rainDir.z * d.length;
        }
        rainPosAttr.needsUpdate = true;
      }
    },
    dispose() {
      for (const layer of moteLayers) {
        layer.geo.dispose();
        layer.mat.dispose();
        layer.tex.dispose();
      }
      rainGeo?.dispose();
      rainMat?.dispose();
    },
  };
}
