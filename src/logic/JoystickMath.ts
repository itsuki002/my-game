export interface JoystickVectorResult {
  moveX: number;
  moveZ: number;
  magnitude: number;
  clampedDx: number;
  clampedDy: number;
  active: boolean;
}

export interface PortalConfirmCheckParams {
  playerX: number;
  playerZ: number;
  portalX: number;
  portalZ: number;
  interactRadius: number;
  explicitConfirm: boolean;
  blocked?: boolean;
}

export type PortalBlockReason = 'INVALID_COORDS' | 'BLOCKED' | 'OUT_OF_RANGE' | 'NOT_CONFIRMED';

export interface PortalConfirmCheckResult {
  allowed: boolean;
  inRange: boolean;
  distance: number;
  reason?: PortalBlockReason;
}

function cleanZero(v: number): number {
  return v === 0 ? 0 : v;
}

/**
 * Convert screen drag offset (dx, dy) into normalized fixed due-south world movement.
 * - Up (-dy) -> -Z (North)
 * - Down (+dy) -> +Z (South)
 * - Left (-dx) -> -X (West)
 * - Right (+dx) -> +X (East)
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzoneRatio = 0.14,
): JoystickVectorResult {
  if (
    !Number.isFinite(dx) ||
    !Number.isFinite(dy) ||
    !Number.isFinite(maxRadius) ||
    maxRadius <= 0
  ) {
    return {
      moveX: 0,
      moveZ: 0,
      magnitude: 0,
      clampedDx: 0,
      clampedDy: 0,
      active: false,
    };
  }

  const dz = Number.isFinite(deadzoneRatio)
    ? Math.max(0, Math.min(0.95, deadzoneRatio))
    : 0.14;

  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, maxRadius);
  const clampedDx = dist > 0 ? cleanZero((dx / dist) * clampedDist) : 0;
  const clampedDy = dist > 0 ? cleanZero((dy / dist) * clampedDist) : 0;
  const rawRatio = clampedDist / maxRadius;

  if (rawRatio <= dz || dist <= 0) {
    return {
      moveX: 0,
      moveZ: 0,
      magnitude: 0,
      clampedDx,
      clampedDy,
      active: false,
    };
  }

  const magnitude = Math.min(1, (rawRatio - dz) / (1 - dz));
  const ux = dx / dist;
  const uy = dy / dist;
  let moveX = ux * magnitude;
  let moveZ = uy * magnitude;

  const len = Math.hypot(moveX, moveZ);
  if (len > 1) {
    moveX /= len;
    moveZ /= len;
  }

  return {
    moveX: cleanZero(moveX),
    moveZ: cleanZero(moveZ),
    magnitude: cleanZero(magnitude),
    clampedDx,
    clampedDy,
    active: true,
  };
}

/**
 * Pure guard for overworld portal transitions:
 * never transitions on click or passive walk-by; requires both in-range AND explicitConfirm.
 */
export function canTriggerPortalTransition(
  params: PortalConfirmCheckParams,
): PortalConfirmCheckResult {
  const { playerX, playerZ, portalX, portalZ, interactRadius, explicitConfirm, blocked } = params;
  if (
    !Number.isFinite(playerX) ||
    !Number.isFinite(playerZ) ||
    !Number.isFinite(portalX) ||
    !Number.isFinite(portalZ) ||
    !Number.isFinite(interactRadius) ||
    interactRadius <= 0
  ) {
    return {
      allowed: false,
      inRange: false,
      distance: Infinity,
      reason: 'INVALID_COORDS',
    };
  }

  const distance = Math.hypot(playerX - portalX, playerZ - portalZ);
  const inRange = distance <= interactRadius;

  if (blocked) {
    return { allowed: false, inRange, distance, reason: 'BLOCKED' };
  }
  if (!inRange) {
    return { allowed: false, inRange: false, distance, reason: 'OUT_OF_RANGE' };
  }
  if (!explicitConfirm) {
    return { allowed: false, inRange: true, distance, reason: 'NOT_CONFIRMED' };
  }
  return { allowed: true, inRange: true, distance };
}
