export interface AudioToggleHandle {
  setMuted: (muted: boolean) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

/**
 * Compact pixel-styled mute toggle button positioned inside .top-right-pills.
 * Remains accessible in explore, overworld combat, and deep simulation views.
 */
export function mountAudioToggle(
  parent: HTMLElement,
  initialMuted: boolean,
  onToggle: () => void,
): AudioToggleHandle {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'audio-toggle-btn';

  const apply = (muted: boolean) => {
    btn.dataset.muted = muted ? 'true' : 'false';
    btn.textContent = muted ? '🔇' : '🔊';
    btn.setAttribute('aria-label', muted ? '开启音效与环境音' : '静音音效与环境音');
    btn.title = muted ? '当前已静音（点击开启）' : '当前已开启音效（点击静音）';
  };

  apply(initialMuted);
  btn.addEventListener('click', onToggle);
  parent.appendChild(btn);

  return {
    setMuted: apply,
    setVisible(visible: boolean) {
      btn.style.display = visible ? 'inline-flex' : 'none';
    },
    dispose() {
      btn.removeEventListener('click', onToggle);
      btn.remove();
    },
  };
}
