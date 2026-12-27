import type { SceneMode } from '../bridge/SceneBridge';

export interface CameraRotateControlsHandle {
  setMode: (mode: SceneMode) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function mountCameraRotateControls(
  parent: HTMLElement,
  initialMode: SceneMode,
  onRotate: (stepDelta: -1 | 1) => void,
): CameraRotateControlsHandle {
  const wrap = document.createElement('div');
  wrap.className = 'cam-rotate-wrap';

  const ccwBtn = document.createElement('button');
  ccwBtn.type = 'button';
  ccwBtn.className = 'cam-rotate-btn';
  ccwBtn.textContent = '⟲';
  ccwBtn.setAttribute('aria-label', '逆时针旋转视角 45°');
  ccwBtn.title = '逆时针旋转 (Q)';

  const cwBtn = document.createElement('button');
  cwBtn.type = 'button';
  cwBtn.className = 'cam-rotate-btn';
  cwBtn.textContent = '⟳';
  cwBtn.setAttribute('aria-label', '顺时针旋转视角 45°');
  cwBtn.title = '顺时针旋转 (E)';

  const handleCcw = () => onRotate(-1);
  const handleCw = () => onRotate(1);

  ccwBtn.addEventListener('click', handleCcw);
  cwBtn.addEventListener('click', handleCw);

  wrap.appendChild(ccwBtn);
  wrap.appendChild(cwBtn);
  parent.appendChild(wrap);

  const setMode = (mode: SceneMode) => {
    wrap.classList.toggle('is-tactical', mode === 'TACTICAL');
  };

  const setVisible = (visible: boolean) => {
    wrap.style.display = visible ? 'flex' : 'none';
  };

  setMode(initialMode);

  return {
    setMode,
    setVisible,
    dispose() {
      ccwBtn.removeEventListener('click', handleCcw);
      cwBtn.removeEventListener('click', handleCw);
      wrap.remove();
    },
  };
}
