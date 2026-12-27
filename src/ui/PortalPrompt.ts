export interface PortalPromptHandle {
  show: (label: string) => void;
  hide: () => void;
  dispose: () => void;
}

export function mountPortalPrompt(
  container: HTMLElement,
  onConfirm: () => void,
): PortalPromptHandle {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'portal-prompt-btn';
  btn.style.display = 'none';
  btn.addEventListener('click', onConfirm);
  container.appendChild(btn);

  return {
    show(label: string) {
      btn.textContent = label;
      btn.style.display = 'block';
    },
    hide() {
      btn.style.display = 'none';
    },
    dispose() {
      btn.removeEventListener('click', onConfirm);
      btn.remove();
    },
  };
}

export interface BiomeFadeHandle {
  setFadedOut: (faded: boolean, tone?: 'dark' | 'warm') => void;
  dispose: () => void;
}

export function mountBiomeFadeOverlay(container: HTMLElement): BiomeFadeHandle {
  const curtain = document.createElement('div');
  curtain.className = 'biome-fade-overlay';
  container.appendChild(curtain);

  return {
    setFadedOut(faded: boolean, tone: 'dark' | 'warm' = 'dark') {
      if (faded) {
        curtain.classList.toggle('is-warm-light', tone === 'warm');
      }
      curtain.classList.toggle('is-active', faded);
    },
    dispose() {
      curtain.remove();
    },
  };
}
