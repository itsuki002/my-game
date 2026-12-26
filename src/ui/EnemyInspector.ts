export interface EnemyTraitInfo {
  label: string;
  tone: 'anchor' | 'unfocus' | 'shield' | 'boss';
  desc: string;
}

export interface EnemyInspectData {
  unitId: string;
  name: string;
  hp: number;
  maxHp: number;
  traits: EnemyTraitInfo[];
  intentTitle: string;
  intentSummary: string;
  intentTone: 'attack' | 'sniper' | 'weaver' | 'idle' | 'boss';
}

export interface EnemyInspectorHandle {
  render: (
    data: EnemyInspectData | null,
    options?: { roguelikeOffset?: boolean; bossOffset?: boolean },
  ) => void;
  dispose: () => void;
}

export function mountEnemyInspector(
  container: HTMLElement,
  onClose: () => void,
): EnemyInspectorHandle {
  const card = document.createElement('div');
  card.className = 'enemy-inspector';
  card.style.display = 'none';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', '敌人详情');

  const header = document.createElement('div');
  header.className = 'enemy-inspector-head';

  const titleEl = document.createElement('div');
  titleEl.className = 'enemy-inspector-title';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'enemy-inspector-close';
  closeBtn.setAttribute('aria-label', '关闭敌人详情');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', onClose);

  header.append(titleEl, closeBtn);

  const traitsWrap = document.createElement('div');
  traitsWrap.className = 'enemy-inspector-traits';

  const intentBox = document.createElement('div');
  intentBox.className = 'enemy-inspector-intent';

  const intentHead = document.createElement('div');
  intentHead.className = 'enemy-inspector-intent-head';
  const intentTag = document.createElement('span');
  intentTag.className = 'enemy-inspector-intent-tag';
  intentTag.textContent = '本回合意图';
  const intentTitle = document.createElement('span');
  intentTitle.className = 'enemy-inspector-intent-title';
  intentHead.append(intentTag, intentTitle);

  const intentDesc = document.createElement('div');
  intentDesc.className = 'enemy-inspector-intent-desc';
  intentBox.append(intentHead, intentDesc);

  card.append(header, traitsWrap, intentBox);
  container.appendChild(card);

  return {
    render(
      data: EnemyInspectData | null,
      options?: { roguelikeOffset?: boolean; bossOffset?: boolean },
    ) {
      if (!data) {
        card.style.display = 'none';
        return;
      }

      card.classList.toggle('is-roguelike-offset', Boolean(options?.roguelikeOffset));
      card.classList.toggle('is-boss-offset', Boolean(options?.bossOffset));
      card.style.display = 'flex';
      titleEl.textContent = `${data.name} · HP ${data.hp}/${data.maxHp}`;

      traitsWrap.innerHTML = '';
      if (data.traits.length > 0) {
        traitsWrap.style.display = 'flex';
        for (const trait of data.traits) {
          const row = document.createElement('div');
          row.className = 'enemy-inspector-trait-row';

          const badge = document.createElement('span');
          badge.className = `enemy-trait-badge is-${trait.tone}`;
          badge.textContent = trait.label;

          const desc = document.createElement('span');
          desc.className = 'enemy-trait-desc';
          desc.textContent = trait.desc;

          row.append(badge, desc);
          traitsWrap.appendChild(row);
        }
      } else {
        traitsWrap.style.display = 'none';
      }

      intentBox.className = `enemy-inspector-intent is-${data.intentTone}`;
      intentTitle.textContent = data.intentTitle;
      intentDesc.textContent = data.intentSummary;
    },

    dispose() {
      closeBtn.removeEventListener('click', onClose);
      card.remove();
    },
  };
}
