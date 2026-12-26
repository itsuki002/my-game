import {
  DEPTH_MODIFIERS,
  DEPTH_MODIFIER_MAP,
  MEMORY_SHARD_MAP,
  OBSERVER_PERSONAS,
  OBSERVER_PERSONA_MAP,
  PUSHER_PERSONAS,
  PUSHER_PERSONA_MAP,
  type RoguelikeRunSnapshot,
} from '../logic/RoguelikeRun';
import type {
  DepthModifierId,
  MemoryShardId,
  ObserverPersonaId,
  PusherPersonaId,
} from '../logic/types';

export interface PersonaAvatarMap {
  DEFAULT_PUSHER: string;
  CONDUCTOR: string;
  DEFAULT_OBSERVER: string;
  ASTRAL_LIBRARIAN: string;
}

export interface RoguelikeUICallbacks {
  onOpenPrep: () => void;
  onToggleDepth: (id: DepthModifierId) => void;
  onSelectPusherPersona: (id: PusherPersonaId) => void;
  onSelectObserverPersona: (id: ObserverPersonaId) => void;
  onStartRun: () => void;
  onChooseShard: (id: MemoryShardId) => void;
  onRestartRun: () => void;
  onExitToRpg: () => void;
}

export interface RoguelikeUIHandle {
  setEntryVisible: (visible: boolean) => void;
  render: (snapshot: RoguelikeRunSnapshot) => void;
  dispose: () => void;
}

export function mountRoguelikeUI(
  container: HTMLElement,
  callbacks: RoguelikeUICallbacks,
  entryMount?: HTMLElement,
  personaAvatars?: PersonaAvatarMap,
): RoguelikeUIHandle {
  // 1. RPG Explore top-right quick entry button
  const entryBtn = document.createElement('button');
  entryBtn.type = 'button';
  entryBtn.className = 'rogue-entry-btn';
  entryBtn.textContent = '✦ 深层推演';
  entryBtn.addEventListener('click', callbacks.onOpenPrep);
  (entryMount ?? container).appendChild(entryBtn);

  // 2. Compact in-battle active badges strip (equipped shards, persona & depth count)
  const activeBar = document.createElement('div');
  activeBar.className = 'rogue-active-bar';
  activeBar.style.display = 'none';
  const chipRow = document.createElement('div');
  chipRow.className = 'rogue-chip-row';
  const tooltipEl = document.createElement('div');
  tooltipEl.className = 'rogue-tooltip';
  tooltipEl.style.display = 'none';
  activeBar.append(chipRow, tooltipEl);
  container.appendChild(activeBar);

  // 3. Modal overlay for PREP / REWARD / ENDING
  const overlay = document.createElement('div');
  overlay.className = 'rogue-overlay';
  overlay.style.display = 'none';
  const panel = document.createElement('div');
  panel.className = 'rogue-panel';
  overlay.appendChild(panel);
  container.appendChild(overlay);

  let openTooltipKey: string | null = null;
  let lastSnapshot: RoguelikeRunSnapshot | null = null;

  const setTooltip = (key: string | null, title?: string, text?: string) => {
    if (!key || openTooltipKey === key) {
      openTooltipKey = null;
      tooltipEl.style.display = 'none';
      return;
    }
    openTooltipKey = key;
    tooltipEl.textContent = title && text ? `${title}：${text}` : (text ?? '');
    tooltipEl.style.display = 'block';
  };

  const renderActiveBar = (snapshot: RoguelikeRunSnapshot) => {
    if (snapshot.phase !== 'BATTLE') {
      activeBar.style.display = 'none';
      openTooltipKey = null;
      tooltipEl.style.display = 'none';
      return;
    }

    activeBar.style.display = 'flex';
    chipRow.innerHTML = '';

    const depthChip = document.createElement('button');
    depthChip.type = 'button';
    depthChip.className = 'rogue-chip is-depth';
    depthChip.textContent = `深度 ${snapshot.selectedDepths.length}`;
    depthChip.addEventListener('click', () => {
      if (snapshot.selectedDepths.length === 0) {
        setTooltip('depth', '失焦深度 0', '未勾选额外词条（常规结局《站台微光》）');
      } else {
        const names = snapshot.selectedDepths
          .map((id) => DEPTH_MODIFIER_MAP[id].name)
          .join(' / ');
        setTooltip('depth', `失焦深度 ${snapshot.selectedDepths.length}`, names);
      }
    });
    chipRow.appendChild(depthChip);

    if (snapshot.pusherPersona !== 'DEFAULT' || snapshot.observerPersona !== 'DEFAULT') {
      const pMeta = PUSHER_PERSONA_MAP[snapshot.pusherPersona];
      const oMeta = OBSERVER_PERSONA_MAP[snapshot.observerPersona];
      const parts: string[] = [];
      const details: string[] = [];
      if (snapshot.pusherPersona !== 'DEFAULT') {
        parts.push(pMeta.name);
        details.push(`${pMeta.name}（+ ${pMeta.gain} / - ${pMeta.debuff}）`);
      }
      if (snapshot.observerPersona !== 'DEFAULT') {
        parts.push(oMeta.name);
        details.push(`${oMeta.name}（+ ${oMeta.gain} / - ${oMeta.debuff}）`);
      }
      const personaChip = document.createElement('button');
      personaChip.type = 'button';
      personaChip.className = `rogue-chip is-persona${openTooltipKey === 'persona' ? ' is-open' : ''}`;
      personaChip.textContent = `扮演：${parts.join(' · ')}`;
      personaChip.addEventListener('click', () =>
        setTooltip('persona', '梦境扮演', details.join('；')),
      );
      chipRow.appendChild(personaChip);
    }

    if (snapshot.ownedShards.length === 0) {
      const emptyTag = document.createElement('span');
      emptyTag.className = 'rogue-chip-muted';
      emptyTag.textContent = '尚无记忆切片';
      chipRow.appendChild(emptyTag);
    } else {
      for (const id of snapshot.ownedShards) {
        const meta = MEMORY_SHARD_MAP[id];
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `rogue-chip${openTooltipKey === id ? ' is-open' : ''}`;
        chip.textContent = meta.name;
        chip.addEventListener('click', () => setTooltip(id, meta.name, meta.description));
        chipRow.appendChild(chip);
      }
    }
  };

  const buildPersonaSlot = <T extends string>(
    slotLabel: string,
    items: ReadonlyArray<{
      id: T;
      name: string;
      gain: string;
      debuff: string;
    }>,
    selectedId: T,
    getAvatar: (id: T) => string | undefined,
    onSelect: (id: T) => void,
  ): HTMLElement => {
    const slotWrap = document.createElement('div');
    slotWrap.className = 'rogue-persona-slot';

    const label = document.createElement('div');
    label.className = 'rogue-persona-slot-label';
    label.textContent = slotLabel;
    slotWrap.appendChild(label);

    const btnRow = document.createElement('div');
    btnRow.className = 'rogue-persona-btn-row';
    for (const meta of items) {
      const active = meta.id === selectedId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rogue-persona-btn${active ? ' is-selected' : ''}`;
      const avatarUrl = getAvatar(meta.id);
      if (avatarUrl) {
        const img = document.createElement('img');
        img.className = 'rogue-persona-avatar';
        img.src = avatarUrl;
        img.alt = meta.name;
        btn.appendChild(img);
      }
      const nameSpan = document.createElement('span');
      nameSpan.className = 'rogue-persona-name';
      nameSpan.textContent = meta.name;
      btn.appendChild(nameSpan);
      btn.addEventListener('click', () => onSelect(meta.id));
      btnRow.appendChild(btn);
    }
    slotWrap.appendChild(btnRow);

    const activeMeta = items.find((m) => m.id === selectedId) ?? items[0];
    const descBox = document.createElement('div');
    descBox.className = 'rogue-persona-desc';
    const gainLine = document.createElement('div');
    gainLine.className = 'rogue-persona-gain';
    gainLine.textContent = `+ ${activeMeta.gain}`;
    const debuffLine = document.createElement('div');
    debuffLine.className = 'rogue-persona-debuff';
    debuffLine.textContent = `- ${activeMeta.debuff}`;
    descBox.append(gainLine, debuffLine);
    slotWrap.appendChild(descBox);

    return slotWrap;
  };

  const renderPrep = (snapshot: RoguelikeRunSnapshot) => {
    panel.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'rogue-title';
    header.textContent = '深层推演 · 整备';
    const sub = document.createElement('div');
    sub.className = 'rogue-subtitle';
    sub.textContent = '3 节点连战（失焦站台 → 静默书库 → 水岸深层），选择扮演者与机制词条';

    // Dream Persona selector (above depth modifiers)
    const personaSection = document.createElement('div');
    personaSection.className = 'rogue-persona-section';
    const personaHead = document.createElement('div');
    personaHead.className = 'rogue-persona-head';
    const personaTitle = document.createElement('span');
    personaTitle.className = 'rogue-persona-title';
    personaTitle.textContent = '梦境扮演';
    const personaHint = document.createElement('span');
    personaHint.className = 'rogue-persona-hint';
    personaHint.textContent = '仅肉鸽模式生效 · 改变角色技能与代价';
    personaHead.append(personaTitle, personaHint);

    const personaGrid = document.createElement('div');
    personaGrid.className = 'rogue-persona-grid';
    personaGrid.append(
      buildPersonaSlot<PusherPersonaId>(
        '行者位',
        PUSHER_PERSONAS,
        snapshot.pusherPersona,
        (id) =>
          id === 'CONDUCTOR' ? personaAvatars?.CONDUCTOR : personaAvatars?.DEFAULT_PUSHER,
        callbacks.onSelectPusherPersona,
      ),
      buildPersonaSlot<ObserverPersonaId>(
        '观测者位',
        OBSERVER_PERSONAS,
        snapshot.observerPersona,
        (id) =>
          id === 'ASTRAL_LIBRARIAN'
            ? personaAvatars?.ASTRAL_LIBRARIAN
            : personaAvatars?.DEFAULT_OBSERVER,
        callbacks.onSelectObserverPersona,
      ),
    );
    personaSection.append(personaHead, personaGrid);

    const statusBar = document.createElement('div');
    statusBar.className = 'rogue-meta-row';
    const depthBadge = document.createElement('span');
    depthBadge.className = 'rogue-meta-badge';
    depthBadge.textContent = `失焦深度：${snapshot.selectedDepths.length}`;
    const endingHint = document.createElement('span');
    endingHint.className = `rogue-meta-badge${snapshot.selectedDepths.length >= 2 ? ' is-highlight' : ''}`;
    endingHint.textContent = `预计结局：${snapshot.previewEnding.title}`;
    statusBar.append(depthBadge, endingHint);

    const grid = document.createElement('div');
    grid.className = 'rogue-grid';
    for (const mod of DEPTH_MODIFIERS) {
      const active = snapshot.selectedDepths.includes(mod.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `rogue-card${active ? ' is-selected' : ''}`;
      const top = document.createElement('div');
      top.className = 'rogue-card-head';
      const name = document.createElement('span');
      name.className = 'rogue-card-name';
      name.textContent = `${active ? '◆ ' : '◇ '}${mod.name}`;
      const tag = document.createElement('span');
      tag.className = 'rogue-card-tag';
      tag.textContent = mod.shortTag;
      top.append(name, tag);
      const desc = document.createElement('div');
      desc.className = 'rogue-card-desc';
      desc.textContent = mod.description;
      card.append(top, desc);
      card.addEventListener('click', () => callbacks.onToggleDepth(mod.id));
      grid.appendChild(card);
    }

    const actions = document.createElement('div');
    actions.className = 'rogue-actions';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'tactical-btn';
    backBtn.textContent = '返回漫步';
    backBtn.addEventListener('click', callbacks.onExitToRpg);
    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'tactical-btn tactical-btn-primary';
    startBtn.textContent = '潜入深层';
    startBtn.addEventListener('click', callbacks.onStartRun);
    actions.append(backBtn, startBtn);

    panel.append(header, sub, personaSection, statusBar, grid, actions);
  };

  const renderReward = (snapshot: RoguelikeRunSnapshot) => {
    panel.innerHTML = '';
    const clearedNode = snapshot.currentNode?.shortTitle ?? `节点 ${snapshot.nodeIndex + 1}`;
    const header = document.createElement('div');
    header.className = 'rogue-title';
    header.textContent = `节点收束 · ${clearedNode}`;
    const sub = document.createElement('div');
    sub.className = 'rogue-subtitle';
    sub.textContent = `全队已恢复 +1 HP · 请从 3 枚「记忆切片」中选择 1 枚进入下一层（${snapshot.nodeIndex + 2}/${snapshot.totalNodes}）`;

    const grid = document.createElement('div');
    grid.className = 'rogue-grid is-reward';
    for (const id of snapshot.rewardChoices) {
      const meta = MEMORY_SHARD_MAP[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'rogue-card is-shard';
      const top = document.createElement('div');
      top.className = 'rogue-card-head';
      const name = document.createElement('span');
      name.className = 'rogue-card-name';
      name.textContent = `✦ ${meta.name}`;
      const tag = document.createElement('span');
      tag.className = 'rogue-card-tag';
      tag.textContent = meta.shortTag;
      top.append(name, tag);
      const desc = document.createElement('div');
      desc.className = 'rogue-card-desc';
      desc.textContent = meta.description;
      card.append(top, desc);
      card.addEventListener('click', () => callbacks.onChooseShard(id));
      grid.appendChild(card);
    }

    panel.append(header, sub, grid);
  };

  const renderEnding = (snapshot: RoguelikeRunSnapshot) => {
    panel.innerHTML = '';
    const ending = snapshot.ending ?? snapshot.previewEnding;
    const tag = document.createElement('div');
    tag.className = 'rogue-ending-kicker';
    tag.textContent = ending.subtitle;
    const header = document.createElement('div');
    header.className = 'rogue-title is-ending';
    header.textContent = ending.title;
    const body = document.createElement('div');
    body.className = 'rogue-ending-body';
    body.textContent = ending.body;

    const stats = document.createElement('div');
    stats.className = 'rogue-meta-row';
    const statTurn = document.createElement('span');
    statTurn.className = 'rogue-meta-badge';
    statTurn.textContent = `总回合 ${snapshot.totalTurns}`;
    const statUndo = document.createElement('span');
    statUndo.className = 'rogue-meta-badge';
    statUndo.textContent = `清醒回溯 ${snapshot.totalUndos}`;
    const statDepth = document.createElement('span');
    statDepth.className = 'rogue-meta-badge is-highlight';
    statDepth.textContent = `深度 ${snapshot.selectedDepths.length}`;
    stats.append(statTurn, statUndo, statDepth);

    const recap = document.createElement('div');
    recap.className = 'rogue-recap';

    const personaLine = document.createElement('div');
    personaLine.className = 'rogue-recap-line';
    personaLine.textContent = `扮演：${PUSHER_PERSONA_MAP[snapshot.pusherPersona].name} / ${OBSERVER_PERSONA_MAP[snapshot.observerPersona].name}`;

    const depthLine = document.createElement('div');
    depthLine.className = 'rogue-recap-line';
    depthLine.textContent =
      snapshot.selectedDepths.length > 0
        ? `词条：${snapshot.selectedDepths.map((id) => DEPTH_MODIFIER_MAP[id].name).join(' · ')}`
        : '词条：无';

    const shardLine = document.createElement('div');
    shardLine.className = 'rogue-recap-line';
    shardLine.textContent =
      snapshot.ownedShards.length > 0
        ? `切片：${snapshot.ownedShards.map((id) => MEMORY_SHARD_MAP[id].name).join(' · ')}`
        : '切片：无';
    recap.append(personaLine, depthLine, shardLine);

    const actions = document.createElement('div');
    actions.className = 'rogue-actions';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'tactical-btn';
    backBtn.textContent = '返回箱庭漫游';
    backBtn.addEventListener('click', callbacks.onExitToRpg);
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'tactical-btn tactical-btn-primary';
    replayBtn.textContent = '再来一局';
    replayBtn.addEventListener('click', callbacks.onRestartRun);
    actions.append(backBtn, replayBtn);

    panel.append(tag, header, body, stats, recap, actions);
  };

  return {
    setEntryVisible(visible: boolean) {
      entryBtn.style.display = visible ? 'inline-flex' : 'none';
    },

    render(snapshot: RoguelikeRunSnapshot) {
      lastSnapshot = snapshot;
      renderActiveBar(snapshot);

      if (snapshot.phase === 'PREP') {
        overlay.style.display = 'flex';
        renderPrep(snapshot);
      } else if (snapshot.phase === 'REWARD') {
        overlay.style.display = 'flex';
        renderReward(snapshot);
      } else if (snapshot.phase === 'ENDING') {
        overlay.style.display = 'flex';
        renderEnding(snapshot);
      } else {
        overlay.style.display = 'none';
      }
      void lastSnapshot;
    },

    dispose() {
      entryBtn.removeEventListener('click', callbacks.onOpenPrep);
      entryBtn.remove();
      activeBar.remove();
      overlay.remove();
    },
  };
}
