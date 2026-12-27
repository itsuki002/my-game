import type { SceneMode } from '../bridge/SceneBridge';

export interface ModeToggleHandle {
  setMode: (mode: SceneMode) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

const BUTTON_LABELS: Record<SceneMode, string> = {
  EXPLORE: '进入推演',
  TACTICAL: '返回漫步',
};

export function mountModeToggle(
  container: HTMLElement,
  initialMode: SceneMode,
  onToggle: () => void,
): ModeToggleHandle {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mode-toggle-btn';
  btn.textContent = BUTTON_LABELS[initialMode];
  btn.classList.toggle('is-tactical', initialMode === 'TACTICAL');
  btn.addEventListener('click', onToggle);
  container.appendChild(btn);

  return {
    setMode(mode: SceneMode) {
      btn.textContent = BUTTON_LABELS[mode];
      btn.classList.toggle('is-tactical', mode === 'TACTICAL');
    },
    setVisible(visible: boolean) {
      btn.hidden = !visible;
      btn.style.display = visible ? '' : 'none';
    },
    dispose() {
      btn.removeEventListener('click', onToggle);
      btn.remove();
    },
  };
}
