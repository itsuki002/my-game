import * as THREE from 'three';
import type { PixelTextures } from './PixelTextureGen';
import type { ObstacleRect } from './StationDiorama';

export interface WalkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  platformEdgeZ: number;
}

export interface PixelCharacterHandle {
  group: THREE.Group;
  moveTo: (worldX: number, worldZ: number) => void;
  setKeyboardDirection: (worldDirX: number, worldDirZ: number) => void;
  setVirtualJoystickVector: (worldX: number, worldZ: number) => void;
  snapTo: (worldX: number, worldZ: number, duration?: number) => void;
  stopMovement: () => void;
  isCellWalkable: (worldX: number, worldZ: number) => boolean;
  reconfigure: (
    obstacles: ObstacleRect[],
    bounds: WalkBounds,
    spawnX: number,
    spawnZ: number,
    getElevation?: (x: number, z: number) => number,
    walkSpeed?: number,
  ) => void;
  setDimmed: (dimmed: boolean) => void;
  setSpriteTexture: (baseTex: THREE.CanvasTexture) => void;
  setFacingWorldDir: (dirX: number, dirZ: number, camera: THREE.Camera) => void;
  setDustEnabled: (enabled: boolean) => void;
  setFootstepListener: (listener: (() => void) | null) => void;
  clearDust: () => void;
  setSpeedMultiplier: (multiplier: number) => void;
  getPosition: () => THREE.Vector3;
  update: (dt: number, elapsed: number, camera: THREE.Camera) => void;
  dispose: () => void;
}

interface RippleState {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  duration: number;
}

interface DustPuffState {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  duration: number;
  vx: number;
  vy: number;
  vz: number;
}

const CHAR_WIDTH = 0.75;
const CHAR_HEIGHT = 1.0;
const CHAR_RADIUS = 0.26;
const DEFAULT_WALK_SPEED = 2.35;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function createPixelCharacter(
  textures: PixelTextures,
  obstacles: ObstacleRect[],
  bounds: WalkBounds,
  getElevation?: (x: number, z: number) => number,
  walkSpeed?: number,
): PixelCharacterHandle {
  const containerGroup = new THREE.Group();

  // Walkable platform interior bounds (updated dynamically when switching biomes)
  let activeObstacles: ObstacleRect[] = obstacles;
  let activeGetElevation: (x: number, z: number) => number = getElevation ?? (() => 0);
  let activeWalkSpeed = walkSpeed ?? DEFAULT_WALK_SPEED;
  let speedMultiplier = 1.0;
  let walkMinX = bounds.minX + 0.35;
  let walkMaxX = bounds.maxX - 0.35;
  let walkMinZ = bounds.minZ + 0.4;
  let walkMaxZ = bounds.platformEdgeZ - 0.28;

  // Clone texture so horizontal facing flip never mutates shared base texture
  let spriteTex = textures.observerSprite.clone();
  spriteTex.magFilter = THREE.NearestFilter;
  spriteTex.minFilter = THREE.NearestFilter;
  spriteTex.generateMipmaps = false;
  spriteTex.colorSpace = THREE.SRGBColorSpace;
  spriteTex.wrapS = THREE.RepeatWrapping;
  spriteTex.wrapT = THREE.ClampToEdgeWrapping;
  spriteTex.needsUpdate = true;

  // Real lit & shadow-casting Y-axis standee plane (NOT THREE.Sprite)
  const standeeGeo = new THREE.PlaneGeometry(CHAR_WIDTH, CHAR_HEIGHT);
  const standeeMat = new THREE.MeshStandardMaterial({
    map: spriteTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: spriteTex,
    emissiveIntensity: 0.24,
    alphaTest: 0.5,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.04,
  });
  const standeeMesh = new THREE.Mesh(standeeGeo, standeeMat);
  standeeMesh.position.y = CHAR_HEIGHT * 0.5;
  standeeMesh.castShadow = true;
  standeeMesh.receiveShadow = true;

  // Faint contact shadow disc keeps boots visually grounded right beneath lamps
  const contactGeo = new THREE.CircleGeometry(0.22, 16);
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = new THREE.MeshBasicMaterial({
    color: '#10121d',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const contactDisc = new THREE.Mesh(contactGeo, contactMat);
  contactDisc.position.y = 0.004;
  contactDisc.castShadow = false;
  contactDisc.receiveShadow = false;

  const root = new THREE.Group();
  // Start centered cleanly on open stone tile (3, 4) in front of the shelter & lamps
  root.position.set(-0.5, 0, 0.7);
  root.add(standeeMesh, contactDisc);
  containerGroup.add(root);

  // Reusable pool of 2 crisp pixelated walk-target ripples
  const rippleGeo = new THREE.PlaneGeometry(0.64, 0.64);
  rippleGeo.rotateX(-Math.PI / 2);
  const ripples: RippleState[] = [];
  for (let i = 0; i < 2; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: textures.walkRipple,
      color: '#fff2d6',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.position.y = 0.012;
    mesh.visible = false;
    containerGroup.add(mesh);
    ripples.push({ mesh, mat, active: false, age: 0, duration: 0.55 });
  }
  let nextRippleIdx = 0;

  const spawnRipple = (x: number, z: number) => {
    const ripple = ripples[nextRippleIdx % ripples.length];
    nextRippleIdx++;
    ripple.active = true;
    ripple.age = 0;
    ripple.mesh.position.set(x, activeGetElevation(x, z) + 0.018, z);
    ripple.mesh.scale.setScalar(0.45);
    ripple.mat.opacity = 0.85;
    ripple.mesh.visible = true;
  };

  // Fixed 8-puff 2x2 pixel warm-grey footstep dust pool (overworld EXPLORE mode only)
  const dustCanvas = document.createElement('canvas');
  dustCanvas.width = 4;
  dustCanvas.height = 4;
  const dustCtx = dustCanvas.getContext('2d');
  if (dustCtx) {
    dustCtx.imageSmoothingEnabled = false;
    dustCtx.fillStyle = '#bfb199';
    dustCtx.fillRect(0, 1, 4, 2);
    dustCtx.fillRect(1, 0, 2, 4);
    dustCtx.fillStyle = '#e2d7c2';
    dustCtx.fillRect(1, 1, 2, 2);
  }
  const dustTex = new THREE.CanvasTexture(dustCanvas);
  dustTex.magFilter = THREE.NearestFilter;
  dustTex.minFilter = THREE.NearestFilter;
  dustTex.generateMipmaps = false;
  dustTex.colorSpace = THREE.SRGBColorSpace;
  dustTex.needsUpdate = true;

  const dustGeo = new THREE.PlaneGeometry(0.14, 0.14);
  const dustPool: DustPuffState[] = [];
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: dustTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(dustGeo, mat);
    mesh.renderOrder = 6;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.visible = false;
    containerGroup.add(mesh);
    dustPool.push({ mesh, mat, active: false, age: 0, duration: 0.35, vx: 0, vy: 0.28, vz: 0 });
  }
  const dustThresholds = [0.56, 0.68, 0.6, 0.72];
  let dustEnabled = true;
  let footstepListener: (() => void) | null = null;
  let distSinceLastDust = 0;
  let dustStepIdx = 0;
  let nextDustIdx = 0;

  const clearDust = () => {
    distSinceLastDust = 0;
    for (const d of dustPool) {
      d.active = false;
      d.mesh.visible = false;
      d.mat.opacity = 0;
    }
  };

  const spawnDustStep = (x: number, y: number, z: number, moveDirX: number, moveDirZ: number) => {
    const count = (dustStepIdx & 1) === 0 ? 1 : 2;
    for (let k = 0; k < count; k++) {
      const puff = dustPool[nextDustIdx % dustPool.length];
      nextDustIdx++;
      const side = (k === 0 ? 1 : -1) * (count === 2 ? 0.08 : 0.03 * ((dustStepIdx & 2) ? 1 : -1));
      const perpX = -moveDirZ;
      const perpZ = moveDirX;
      puff.active = true;
      puff.age = 0;
      puff.duration = 0.35;
      puff.vx = -moveDirX * 0.14 + perpX * side * 1.4;
      puff.vy = 0.24 + (k * 0.08 + (dustStepIdx % 3) * 0.02);
      puff.vz = -moveDirZ * 0.14 + perpZ * side * 1.4;
      puff.mesh.position.set(
        x - moveDirX * 0.14 + perpX * side,
        y + 0.06,
        z - moveDirZ * 0.14 + perpZ * side,
      );
      puff.mesh.scale.setScalar(0.65);
      puff.mat.opacity = 0.56;
      puff.mesh.visible = true;
    }
    dustStepIdx++;
    footstepListener?.();
  };

  /** Clamp to platform inset and push cleanly out of obstacle AABBs (circle-vs-AABB). */
  const resolveWalkablePosition = (rawX: number, rawZ: number): { x: number; z: number } => {
    let x = THREE.MathUtils.clamp(rawX, walkMinX, walkMaxX);
    let z = THREE.MathUtils.clamp(rawZ, walkMinZ, walkMaxZ);

    for (let iter = 0; iter < 2; iter++) {
      for (const rect of activeObstacles) {
        const nearestX = THREE.MathUtils.clamp(x, rect.minX, rect.maxX);
        const nearestZ = THREE.MathUtils.clamp(z, rect.minZ, rect.maxZ);
        const dx = x - nearestX;
        const dz = z - nearestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < CHAR_RADIUS * CHAR_RADIUS) {
          if (distSq > 0.000001) {
            const dist = Math.sqrt(distSq);
            const push = CHAR_RADIUS - dist;
            x += (dx / dist) * push;
            z += (dz / dist) * push;
          } else {
            // Center is inside rect: push out along minimum penetration axis
            const dLeft = x - rect.minX;
            const dRight = rect.maxX - x;
            const dTop = z - rect.minZ;
            const dBottom = rect.maxZ - z;
            const minPen = Math.min(dLeft, dRight, dTop, dBottom);
            if (minPen === dLeft) x = rect.minX - CHAR_RADIUS;
            else if (minPen === dRight) x = rect.maxX + CHAR_RADIUS;
            else if (minPen === dTop) z = rect.minZ - CHAR_RADIUS;
            else z = rect.maxZ + CHAR_RADIUS;
          }
        }
      }
      x = THREE.MathUtils.clamp(x, walkMinX, walkMaxX);
      z = THREE.MathUtils.clamp(z, walkMinZ, walkMaxZ);
    }

    return { x, z };
  };

  const isCellWalkable = (worldX: number, worldZ: number): boolean => {
    if (worldX < walkMinX || worldX > walkMaxX || worldZ < walkMinZ || worldZ > walkMaxZ) {
      return false;
    }
    const margin = 0.18;
    for (const rect of activeObstacles) {
      if (
        worldX > rect.minX - margin &&
        worldX < rect.maxX + margin &&
        worldZ > rect.minZ - margin &&
        worldZ < rect.maxZ + margin
      ) {
        return false;
      }
    }
    return true;
  };

  // Movement & animation state
  let walkTarget: { x: number; z: number } | null = null;
  let blockedTime = 0;
  let keyDirX = 0;
  let keyDirZ = 0;
  let joyDirX = 0;
  let joyDirZ = 0;
  const resolveSplitAxisMove = (
    prevX: number,
    prevZ: number,
    stepX: number,
    stepZ: number,
  ): { x: number; z: number } => {
    const afterX = resolveWalkablePosition(prevX + stepX, prevZ);
    return resolveWalkablePosition(afterX.x, prevZ + stepZ);
  };
  let snapState: {
    startX: number;
    startZ: number;
    endX: number;
    endZ: number;
    age: number;
    duration: number;
  } | null = null;

  let facingLeft = false;
  let walkPhase = 0;

  const camForward = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  const setFacing = (left: boolean) => {
    if (facingLeft === left) return;
    facingLeft = left;
    if (facingLeft) {
      spriteTex.repeat.x = -1;
      spriteTex.offset.x = 1;
    } else {
      spriteTex.repeat.x = 1;
      spriteTex.offset.x = 0;
    }
  };

  return {
    group: containerGroup,

    moveTo(worldX: number, worldZ: number) {
      snapState = null;
      const resolved = resolveWalkablePosition(worldX, worldZ);
      walkTarget = resolved;
      blockedTime = 0;
      spawnRipple(resolved.x, resolved.z);
    },

    setKeyboardDirection(worldDirX: number, worldDirZ: number) {
      keyDirX = worldDirX;
      keyDirZ = worldDirZ;
      if (worldDirX !== 0 || worldDirZ !== 0) {
        walkTarget = null;
        snapState = null;
        blockedTime = 0;
      }
    },

    setVirtualJoystickVector(worldX: number, worldZ: number) {
      let x = Number.isFinite(worldX) ? worldX : 0;
      let z = Number.isFinite(worldZ) ? worldZ : 0;
      const m = Math.hypot(x, z);
      if (m > 1) {
        x /= m;
        z /= m;
      }
      joyDirX = x === 0 ? 0 : x;
      joyDirZ = z === 0 ? 0 : z;
      if (joyDirX !== 0 || joyDirZ !== 0) {
        walkTarget = null;
        snapState = null;
        blockedTime = 0;
      }
    },

    snapTo(worldX: number, worldZ: number, duration = 0.3) {
      walkTarget = null;
      keyDirX = 0;
      keyDirZ = 0;
      joyDirX = 0;
      joyDirZ = 0;
      blockedTime = 0;
      const resolved = resolveWalkablePosition(worldX, worldZ);
      snapState = {
        startX: root.position.x,
        startZ: root.position.z,
        endX: resolved.x,
        endZ: resolved.z,
        age: 0,
        duration: Math.max(duration, 0.01),
      };
    },

    stopMovement() {
      walkTarget = null;
      keyDirX = 0;
      keyDirZ = 0;
      joyDirX = 0;
      joyDirZ = 0;
      blockedTime = 0;
    },

    isCellWalkable,

    reconfigure(
      nextObstacles: ObstacleRect[],
      nextBounds: WalkBounds,
      spawnX: number,
      spawnZ: number,
      nextGetElevation?: (x: number, z: number) => number,
      nextWalkSpeed?: number,
    ) {
      activeObstacles = nextObstacles;
      activeGetElevation = nextGetElevation ?? (() => 0);
      activeWalkSpeed = nextWalkSpeed ?? DEFAULT_WALK_SPEED;
      walkMinX = nextBounds.minX + 0.35;
      walkMaxX = nextBounds.maxX - 0.35;
      walkMinZ = nextBounds.minZ + 0.4;
      walkMaxZ = nextBounds.platformEdgeZ - 0.28;
      walkTarget = null;
      snapState = null;
      keyDirX = 0;
      keyDirZ = 0;
      joyDirX = 0;
      joyDirZ = 0;
      blockedTime = 0;
      for (const r of ripples) {
        r.active = false;
        r.mesh.visible = false;
      }
      clearDust();
      const clamped = resolveWalkablePosition(spawnX, spawnZ);
      root.position.set(clamped.x, activeGetElevation(clamped.x, clamped.z), clamped.z);
      standeeMat.emissiveIntensity = 0.24;
    },

    setDustEnabled(enabled: boolean) {
      dustEnabled = enabled;
      if (!enabled) {
        clearDust();
      }
    },

    clearDust,

    setFootstepListener(listener: (() => void) | null) {
      footstepListener = listener;
    },

    setSpeedMultiplier(multiplier: number) {
      speedMultiplier = Math.max(0.5, multiplier);
    },

    setDimmed(dimmed: boolean) {
      standeeMat.emissiveIntensity = dimmed ? 0.1 : 0.24;
    },

    setSpriteTexture(baseTex: THREE.CanvasTexture) {
      const next = baseTex.clone();
      next.magFilter = THREE.NearestFilter;
      next.minFilter = THREE.NearestFilter;
      next.generateMipmaps = false;
      next.colorSpace = THREE.SRGBColorSpace;
      next.wrapS = THREE.RepeatWrapping;
      next.wrapT = THREE.ClampToEdgeWrapping;
      if (facingLeft) {
        next.repeat.x = -1;
        next.offset.x = 1;
      } else {
        next.repeat.x = 1;
        next.offset.x = 0;
      }
      next.needsUpdate = true;
      const prev = spriteTex;
      spriteTex = next;
      standeeMat.map = spriteTex;
      standeeMat.emissiveMap = spriteTex;
      standeeMat.needsUpdate = true;
      prev.dispose();
    },

    setFacingWorldDir(dirX: number, dirZ: number, camera: THREE.Camera) {
      camera.getWorldDirection(camForward);
      camForward.y = 0;
      if (camForward.lengthSq() > 0.0001) {
        camForward.normalize();
        camRight.crossVectors(camForward, worldUp).normalize();
      } else {
        camRight.set(1, 0, 0);
      }
      const screenRightDelta = dirX * camRight.x + dirZ * camRight.z;
      if (Math.abs(screenRightDelta) > 0.0001) {
        setFacing(screenRightDelta < 0);
      }
    },

    getPosition() {
      return root.position.clone();
    },

    update(dt: number, elapsed: number, camera: THREE.Camera) {
      let vx = 0;
      let vz = 0;
      let isMoving = false;

      if (snapState) {
        snapState.age += dt;
        const t = Math.min(snapState.age / snapState.duration, 1);
        const eased = easeOutCubic(t);
        const nextX = THREE.MathUtils.lerp(snapState.startX, snapState.endX, eased);
        const nextZ = THREE.MathUtils.lerp(snapState.startZ, snapState.endZ, eased);
        vx = nextX - root.position.x;
        vz = nextZ - root.position.z;
        root.position.x = nextX;
        root.position.z = nextZ;
        isMoving = t < 1 && Math.hypot(vx, vz) > 0.0005;
        if (t >= 1) {
          snapState = null;
        }
      } else if (keyDirX !== 0 || keyDirZ !== 0) {
        const len = Math.hypot(keyDirX, keyDirZ);
        const effSpeed = activeWalkSpeed * speedMultiplier;
        const stepX = (keyDirX / len) * effSpeed * dt;
        const stepZ = (keyDirZ / len) * effSpeed * dt;
        const prevX = root.position.x;
        const prevZ = root.position.z;
        const resolved = resolveSplitAxisMove(prevX, prevZ, stepX, stepZ);
        root.position.x = resolved.x;
        root.position.z = resolved.z;
        vx = resolved.x - prevX;
        vz = resolved.z - prevZ;
        isMoving = Math.hypot(vx, vz) > 0.0005;
      } else if (joyDirX !== 0 || joyDirZ !== 0) {
        const effSpeed = activeWalkSpeed * speedMultiplier;
        const stepX = joyDirX * effSpeed * dt;
        const stepZ = joyDirZ * effSpeed * dt;
        const prevX = root.position.x;
        const prevZ = root.position.z;
        const resolved = resolveSplitAxisMove(prevX, prevZ, stepX, stepZ);
        root.position.x = resolved.x;
        root.position.z = resolved.z;
        vx = resolved.x - prevX;
        vz = resolved.z - prevZ;
        isMoving = Math.hypot(vx, vz) > 0.0005;
      } else if (walkTarget) {
        const dx = walkTarget.x - root.position.x;
        const dz = walkTarget.z - root.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist <= 0.04) {
          walkTarget = null;
          blockedTime = 0;
        } else {
          const step = Math.min(activeWalkSpeed * speedMultiplier * dt, dist);
          const prevX = root.position.x;
          const prevZ = root.position.z;
          const resolved = resolveWalkablePosition(
            prevX + (dx / dist) * step,
            prevZ + (dz / dist) * step,
          );
          root.position.x = resolved.x;
          root.position.z = resolved.z;
          vx = resolved.x - prevX;
          vz = resolved.z - prevZ;

          const moved = Math.hypot(vx, vz);
          if (moved < step * 0.12) {
            blockedTime += dt;
            if (blockedTime > 0.18) {
              walkTarget = null;
              blockedTime = 0;
            }
          } else {
            blockedTime = 0;
            isMoving = true;
          }
        }
      }

      // Smoothly track terrain height (plateaus, stone stairs, arched bridge)
      const targetY = activeGetElevation(root.position.x, root.position.z);
      if (Math.abs(targetY - root.position.y) < 0.002) {
        root.position.y = targetY;
      } else {
        root.position.y = THREE.MathUtils.lerp(root.position.y, targetY, Math.min(dt * 18, 1));
      }

      // Compute camera horizontal right axis for crisp screen-relative sprite flipping
      camera.getWorldDirection(camForward);
      camForward.y = 0;
      if (camForward.lengthSq() > 0.0001) {
        camForward.normalize();
        camRight.crossVectors(camForward, worldUp).normalize();
      } else {
        camRight.set(1, 0, 0);
      }

      if (isMoving) {
        const screenRightDelta = vx * camRight.x + vz * camRight.z;
        if (Math.abs(screenRightDelta) > 0.0008) {
          setFacing(screenRightDelta < 0);
        }
      }

      // Strictly rotate around Y axis to face camera upright like a miniature tabletop standee
      root.rotation.y = Math.atan2(
        camera.position.x - root.position.x,
        camera.position.z - root.position.z,
      );

      // Idle breathing vs lively walking hop
      if (isMoving) {
        walkPhase += dt * 13.5;
        const hop = Math.abs(Math.sin(walkPhase));
        standeeMesh.position.y = CHAR_HEIGHT * 0.5 + hop * 0.075;
        standeeMesh.rotation.z = Math.sin(walkPhase) * 0.045;
        standeeMesh.scale.y = 1.0 - hop * 0.025;
        contactDisc.scale.setScalar(1.0 - hop * 0.12);
      } else {
        const breath = Math.sin(elapsed * 2.6);
        standeeMesh.position.y = CHAR_HEIGHT * 0.5 + breath * 0.012;
        standeeMesh.rotation.z = THREE.MathUtils.lerp(standeeMesh.rotation.z, 0, Math.min(dt * 12, 1));
        standeeMesh.scale.y = 1.0 + breath * 0.012;
        contactDisc.scale.setScalar(1.0);
      }

      // Accumulate walking distance for crisp pixel footstep dust puffs (EXPLORE only, skip snap glides)
      if (dustEnabled && isMoving && !snapState) {
        const moved = Math.hypot(vx, vz);
        if (moved > 0.0005) {
          distSinceLastDust += moved;
          const threshold = dustThresholds[dustStepIdx % dustThresholds.length];
          if (distSinceLastDust >= threshold) {
            distSinceLastDust -= threshold;
            spawnDustStep(root.position.x, root.position.y, root.position.z, vx / moved, vz / moved);
          }
        }
      } else if (!isMoving) {
        distSinceLastDust = Math.min(distSinceLastDust, 0.2);
      }

      // Tick footstep dust puff pool (rise, expand, fade out in 0.35s)
      for (const d of dustPool) {
        if (!d.active) continue;
        d.age += dt;
        const t = Math.min(d.age / d.duration, 1);
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.y = root.rotation.y;
        d.mesh.scale.setScalar(THREE.MathUtils.lerp(0.65, 1.35, t));
        d.mat.opacity = 0.56 * (1 - t);
        if (t >= 1) {
          d.active = false;
          d.mesh.visible = false;
          d.mat.opacity = 0;
        }
      }

      // Update destination ripple rings
      for (const r of ripples) {
        if (!r.active) continue;
        r.age += dt;
        const t = Math.min(r.age / r.duration, 1);
        const eased = easeOutCubic(t);
        r.mesh.scale.setScalar(THREE.MathUtils.lerp(0.45, 1.28, eased));
        r.mat.opacity = 0.85 * (1 - eased);
        if (t >= 1) {
          r.active = false;
          r.mesh.visible = false;
        }
      }
    },

    dispose() {
      footstepListener = null;
      standeeGeo.dispose();
      standeeMat.dispose();
      spriteTex.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      rippleGeo.dispose();
      for (const r of ripples) r.mat.dispose();
      dustGeo.dispose();
      dustTex.dispose();
      for (const d of dustPool) d.mat.dispose();
    },
  };
}
