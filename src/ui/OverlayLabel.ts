import type { BiomeId } from '../biomes/BiomeTypes';
import type { SceneMode } from '../bridge/SceneBridge';

export interface BiomeMenuOption {
  id: BiomeId;
  name: string;
}

export interface OverlayLabelHandle {
  setState: (biomeId: BiomeId, mode: SceneMode, zoneName?: string | null) => void;
  setRoguelikeTitle: (title: string | null) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function mountOverlayLabel(
  container: HTMLElement,
  biomes: BiomeMenuOption[],
  initialBiomeId: BiomeId,
  initialMode: SceneMode,
  onSelectBiome: (id: BiomeId) => void,
  onOpenRoguelike?: () => void,
): OverlayLabelHandle {
  const wrap = document.createElement('div');
  wrap.className = 'stage-badge-wrap';

  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'stage-badge';
  wrap.appendChild(badge);

  const menu = document.createElement('div');
  menu.className = 'biome-menu';
  menu.style.display = 'none';
  wrap.appendChild(menu);

  let currentBiomeId = initialBiomeId;
  let currentMode = initialMode;
  let currentZoneName: string | null = null;
  let roguelikeTitle: string | null = null;
  let menuOpen = false;

  const getName = (id: BiomeId) => biomes.find((b) => b.id === id)?.name ?? id;

  const renderMenu = () => {
    menu.innerHTML = '';
    for (const item of biomes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `biome-menu-item${item.id === currentBiomeId ? ' is-current' : ''}`;
      btn.textContent = item.id === currentBiomeId ? `· ${item.name}` : item.name;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        menuOpen = false;
        menu.style.display = 'none';
        if (item.id !== currentBiomeId && currentMode === 'EXPLORE') {
          onSelectBiome(item.id);
        }
      });
      menu.appendChild(btn);
    }

    if (onOpenRoguelike) {
      const divider = document.createElement('div');
      divider.className = 'biome-menu-divider';
      menu.appendChild(divider);

      const rogueBtn = document.createElement('button');
      rogueBtn.type = 'button';
      rogueBtn.className = 'biome-menu-item is-roguelike';
      rogueBtn.textContent = '✦ 深层推演 (肉鸽)';
      rogueBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        menuOpen = false;
        menu.style.display = 'none';
        onOpenRoguelike();
      });
      menu.appendChild(rogueBtn);
    }
  };

  const renderBadge = () => {
    if (roguelikeTitle) {
      menuOpen = false;
      menu.style.display = 'none';
      badge.classList.remove('is-interactive');
      badge.classList.add('is-roguelike');
      badge.disabled = true;
      badge.textContent = roguelikeTitle;
      return;
    }
    badge.classList.remove('is-roguelike');
    const biomeName = getName(currentBiomeId);
    if (currentMode === 'EXPLORE') {
      badge.classList.add('is-interactive');
      badge.disabled = false;
      badge.textContent = `${biomeName} · 漫步态 ${menuOpen ? '▴' : '▾'}`;
    } else {
      menuOpen = false;
      menu.style.display = 'none';
      badge.classList.remove('is-interactive');
      badge.disabled = true;
      badge.textContent = currentZoneName
        ? `${biomeName} · ${currentZoneName}`
        : `${biomeName} · 推演态`;
    }
    renderMenu();
  };

  const onBadgeClick = (e: MouseEvent) => {
    e.stopPropagation();
    if (roguelikeTitle || currentMode !== 'EXPLORE') return;
    menuOpen = !menuOpen;
    menu.style.display = menuOpen ? 'flex' : 'none';
    renderBadge();
  };

  const onDocClick = (e: MouseEvent) => {
    if (menuOpen && !wrap.contains(e.target as Node)) {
      menuOpen = false;
      menu.style.display = 'none';
      renderBadge();
    }
  };

  badge.addEventListener('click', onBadgeClick);
  document.addEventListener('click', onDocClick);
  container.appendChild(wrap);
  renderBadge();

  return {
    setState(biomeId: BiomeId, mode: SceneMode, zoneName: string | null = null) {
      currentBiomeId = biomeId;
      currentMode = mode;
      currentZoneName = zoneName;
      renderBadge();
    },
    setRoguelikeTitle(title: string | null) {
      roguelikeTitle = title;
      renderBadge();
    },
    setVisible(visible: boolean) {
      if (!visible && menuOpen) {
        menuOpen = false;
        menu.style.display = 'none';
      }
      wrap.style.display = visible ? '' : 'none';
    },
    dispose() {
      badge.removeEventListener('click', onBadgeClick);
      document.removeEventListener('click', onDocClick);
      wrap.remove();
    },
  };
}
