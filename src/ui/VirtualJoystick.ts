import { computeJoystickVector } from '../logic/JoystickMath';

export interface VirtualJoystickHandle {
  setVisible: (visible: boolean) => void;
  reset: () => void;
  isActive: () => boolean;
  dispose: () => void;
}

const MAX_RADIUS = 38;
const DEADZONE_RATIO = 0.14;

/**
 * Mobile portrait (390x844) pure-DOM pixel double-ring virtual joystick.
 * Hidden automatically on desktop pointer-fine wide viewports via CSS media query.
 * Strictly zero blur filters, zero canvas gradients, single pointerId capture.
 */
export function mountVirtualJoystick(
  container: HTMLElement,
  onVectorChange: (moveX: number, moveZ: number) => void,
): VirtualJoystickHandle {
  const root = document.createElement('div');
  root.className = 'vjoy-root';
  root.setAttribute('aria-label', '移动摇杆');

  const base = document.createElement('div');
  base.className = 'vjoy-base';

  const tickN = document.createElement('span');
  tickN.className = 'vjoy-tick is-n';
  const tickS = document.createElement('span');
  tickS.className = 'vjoy-tick is-s';
  const tickW = document.createElement('span');
  tickW.className = 'vjoy-tick is-w';
  const tickE = document.createElement('span');
  tickE.className = 'vjoy-tick is-e';

  const knob = document.createElement('div');
  knob.className = 'vjoy-knob';

  base.append(tickN, tickS, tickW, tickE, knob);
  root.appendChild(base);
  container.appendChild(root);

  let visible = true;
  let activePointerId: number | null = null;
  let lastMoveX = 0;
  let lastMoveZ = 0;

  const applyVector = (clientX: number, clientY: number) => {
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const res = computeJoystickVector(clientX - cx, clientY - cy, MAX_RADIUS, DEADZONE_RATIO);
    knob.style.transform = `translate3d(${res.clampedDx.toFixed(1)}px, ${res.clampedDy.toFixed(1)}px, 0)`;
    base.classList.toggle('is-active', res.active);
    if (res.moveX !== lastMoveX || res.moveZ !== lastMoveZ) {
      lastMoveX = res.moveX;
      lastMoveZ = res.moveZ;
      onVectorChange(res.moveX, res.moveZ);
    }
  };

  const reset = () => {
    const pointerToRelease = activePointerId;
    activePointerId = null;
    if (pointerToRelease !== null) {
      try {
        if (base.hasPointerCapture(pointerToRelease)) {
          base.releasePointerCapture(pointerToRelease);
        }
      } catch {
        // Ignore stale capture errors
      }
    }
    base.classList.remove('is-active');
    knob.style.transform = 'translate3d(0px, 0px, 0)';
    if (lastMoveX !== 0 || lastMoveZ !== 0) {
      lastMoveX = 0;
      lastMoveZ = 0;
      onVectorChange(0, 0);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!visible || activePointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();
    activePointerId = e.pointerId;
    try {
      base.setPointerCapture(e.pointerId);
    } catch {
      // Fallback safely if browser denies capture
    }
    applyVector(e.clientX, e.clientY);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerId !== activePointerId) return;
    e.preventDefault();
    e.stopPropagation();
    applyVector(e.clientX, e.clientY);
  };

  const onPointerEnd = (e: PointerEvent) => {
    if (e.pointerId !== activePointerId) return;
    e.preventDefault();
    e.stopPropagation();
    reset();
  };

  const onWindowBlur = () => {
    reset();
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      reset();
    }
  };

  base.addEventListener('pointerdown', onPointerDown);
  base.addEventListener('pointermove', onPointerMove);
  base.addEventListener('pointerup', onPointerEnd);
  base.addEventListener('pointercancel', onPointerEnd);
  base.addEventListener('lostpointercapture', onPointerEnd);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);

  return {
    setVisible(nextVisible: boolean) {
      visible = nextVisible;
      if (!nextVisible) {
        reset();
        root.classList.add('is-hidden');
      } else {
        root.classList.remove('is-hidden');
      }
    },
    reset,
    isActive: () => activePointerId !== null,
    dispose() {
      reset();
      base.removeEventListener('pointerdown', onPointerDown);
      base.removeEventListener('pointermove', onPointerMove);
      base.removeEventListener('pointerup', onPointerEnd);
      base.removeEventListener('pointercancel', onPointerEnd);
      base.removeEventListener('lostpointercapture', onPointerEnd);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      root.remove();
    },
  };
}
