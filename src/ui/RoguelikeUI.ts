import {
  DREAM_LAW_MAP,
  OBSERVER_PERSONAS,
  OBSERVER_PERSONA_MAP,
  PUSHER_PERSONAS,
  PUSHER_PERSONA_MAP,
  getDifficultyCumulativeSummary,
  type RoguelikeRunSnapshot,
} from '../logic/RoguelikeRun';
import { MATERIALS_LIST, type MaterialBag } from '../logic/RpgInventory';
import type { ObserverPersonaId, PusherPersonaId } from '../logic/types';

export interface PersonaAvatarMap {
  DEFAULT_PUSHER: string;
  CONDUCTOR: string;
  DEFAULT_OBSERVER: string;
  ASTRAL_LIBRARIAN: string;
}

export interface RoguelikeUICallbacks {
  onOpenPrep: () => void;
  onStepDifficulty: (delta: -1 | 1) => void;
  onSelectPusherPersona: (id: PusherPersonaId) => void;
  onSelectObserverPersona: (id: ObserverPersonaId) => void;
  onStartRun: () => void;
  onAdvanceNode: () => void;
  onRestartRun: () => void;
  onExitToRpg: () => void;
}

export interface RoguelikeUIHandle {
  setEntryVisible: (visible: boolean) => void;
  render: (snapshot: RoguelikeRunSnapshot, rewardDrop?: MaterialBag | null) => void;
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

  // 2. Compact in-battle active badges strip (difficulty progress, Double-Edged Law capsule & persona)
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

  // 3. Modal overlay for PREP / TRANSITION / ENDING
  const overlay = document.createElement('div');
  overlay.className = 'rogue-overlay';
  overlay.style.display = 'none';
  const panel = document.createElement('div');
  panel.className = 'rogue-panel';
  overlay.appendChild(panel);
  container.appendChild(overlay);

  let openTooltipKey: string | null = null;
  let cumulativeOpen = false;

  const setTooltip = (key: string | null, lines?: string[]) => {
    if (!key || openTooltipKey === key) {
      openTooltipKey = null;
      tooltipEl.style.display = 'none';
      tooltipEl.innerHTML = '';
      if (lastSnapshot && lastSnapshot.phase === 'BATTLE') {
        renderActiveBar(lastSnapshot);
      }
      return;
    }
    openTooltipKey = key;
    tooltipEl.innerHTML = '';
    for (const line of lines ?? []) {
      const div = document.createElement('div');
      div.className = 'rogue-tooltip-line';
      if (line.startsWith('+ ')) div.classList.add('is-plus');
      else if (line.startsWith('- ')) div.classList.add('is-minus');
      div.textContent = line;
      tooltipEl.appendChild(div);
    }
    tooltipEl.style.display = 'flex';
    if (lastSnapshot && lastSnapshot.phase === 'BATTLE') {
      renderActiveBar(lastSnapshot);
    }
  };

  let lastSnapshot: RoguelikeRunSnapshot | null = null;

  const renderActiveBar = (snapshot: RoguelikeRunSnapshot) => {
    if (snapshot.phase !== 'BATTLE') {
      activeBar.style.display = 'none';
      openTooltipKey = null;
      tooltipEl.style.display = 'none';
      return;
    }

    activeBar.style.display = 'flex';
    chipRow.innerHTML = '';

    const diffChip = document.createElement('button');
    diffChip.type = 'button';
    diffChip.className = `rogue-chip is-depth${openTooltipKey === 'diff' ? ' is-open' : ''}`;
    diffChip.textContent = `N${snapshot.difficulty} · ${snapshot.nodeIndex + 1}/${snapshot.totalNodes}`;
    diffChip.addEventListener('click', () => {
      setTooltip('diff', [
        `N${snapshot.difficulty} · ${snapshot.difficultyMeta.name}`,
        ...getDifficultyCumulativeSummary(snapshot.difficulty),
      ]);
    });
    chipRow.appendChild(diffChip);

    const curNode = snapshot.currentNode;
    if (curNode?.law) {
      const law = DREAM_LAW_MAP[curNode.law];
      const lawChip = document.createElement('button');
      lawChip.type = 'button';
      lawChip.className = `rogue-chip is-law${openTooltipKey === 'law' ? ' is-open' : ''}`;
      lawChip.textContent = `律则：${law.name}`;
      lawChip.addEventListener('click', () => {
        const lines = [
          `《${law.name}》`,
          `+ 利：${law.benefit}`,
          `- 弊：${law.drawback}`,
        ];
        if (curNode.isBoss && law.bossNote) {
          lines.push(law.bossNote);
        }
        setTooltip('law', lines);
      });
      chipRow.appendChild(lawChip);
    } else {
      const noneTag = document.createElement('span');
      noneTag.className = 'rogue-chip-muted';
      noneTag.textContent = '本关无律则';
      chipRow.appendChild(noneTag);
    }

    if (snapshot.pusherPersona !== 'DEFAULT' || snapshot.observerPersona !== 'DEFAULT') {
      const pMeta = PUSHER_PERSONA_MAP[snapshot.pusherPersona];
      const oMeta = OBSERVER_PERSONA_MAP[snapshot.observerPersona];
      const parts: string[] = [];
      const details: string[] = [];
      if (snapshot.pusherPersona !== 'DEFAULT') {
        parts.push(pMeta.name);
        details.push(`${pMeta.name}：+ ${pMeta.gain} / - ${pMeta.debuff}`);
      }
      if (snapshot.observerPersona !== 'DEFAULT') {
        parts.push(oMeta.name);
        details.push(`${oMeta.name}：+ ${oMeta.gain} / - ${oMeta.debuff}`);
      }
      const personaChip = document.createElement('button');
      personaChip.type = 'button';
      personaChip.className = `rogue-chip is-persona${openTooltipKey === 'persona' ? ' is-open' : ''}`;
      personaChip.textContent = `扮演：${parts.join(' · ')}`;
      personaChip.addEventListener('click', () => setTooltip('persona', details));
      chipRow.appendChild(personaChip);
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
    const diff = snapshot.difficultyMeta;

    const header = document.createElement('div');
    header.className = 'rogue-title';
    header.textContent = '深层推演 · 整备';

    // Single-thumb N0~N10 difficulty stepper
    const stepperWrap = document.createElement('div');
    stepperWrap.className = 'rogue-stepper-wrap';

    const stepper = document.createElement('div');
    stepper.className = 'rogue-stepper';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'rogue-step-btn';
    prevBtn.textContent = '◀';
    prevBtn.setAttribute('aria-label', '降低难度');
    prevBtn.disabled = snapshot.difficulty <= 0;
    prevBtn.addEventListener('click', () => callbacks.onStepDifficulty(-1));

    const stepLabel = document.createElement('div');
    stepLabel.className = 'rogue-step-label';
    stepLabel.textContent = `N${snapshot.difficulty} · ${diff.name}`;

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'rogue-step-btn';
    nextBtn.textContent = '▶';
    nextBtn.setAttribute('aria-label', '提升难度');
    nextBtn.disabled = snapshot.difficulty >= 10;
    nextBtn.addEventListener('click', () => callbacks.onStepDifficulty(1));

    stepper.append(prevBtn, stepLabel, nextBtn);
    stepperWrap.appendChild(stepper);

    if (snapshot.highestClearedDifficulty !== null) {
      const recBadge = document.createElement('span');
      recBadge.className = 'rogue-meta-badge is-highlight';
      recBadge.textContent = `最高通关：N${snapshot.highestClearedDifficulty}`;
      stepperWrap.appendChild(recBadge);
    }

    // 2-line "本档新增" box + collapsible cumulative summary
    const addedBox = document.createElement('div');
    addedBox.className = 'rogue-diff-added';
    const addedTitle = document.createElement('span');
    addedTitle.className = 'rogue-diff-added-kicker';
    addedTitle.textContent = '本档新增';
    const addedText = document.createElement('div');
    addedText.className = 'rogue-diff-added-text';
    addedText.textContent = diff.addedSummary;
    addedBox.append(addedTitle, addedText);

    const details = document.createElement('details');
    details.className = 'rogue-diff-details';
    details.open = cumulativeOpen;
    details.addEventListener('toggle', () => {
      cumulativeOpen = details.open;
    });
    const summary = document.createElement('summary');
    summary.className = 'rogue-diff-summary';
    summary.textContent = `查看累计规则（${diff.totalNodes} 关 · 零数值膨胀 · 过关全队回满 HP）`;
    const list = document.createElement('div');
    list.className = 'rogue-diff-list';
    for (const line of getDifficultyCumulativeSummary(snapshot.difficulty)) {
      const item = document.createElement('div');
      item.className = 'rogue-diff-item';
      item.textContent = line;
      list.appendChild(item);
    }
    details.append(summary, list);

    // Dream Persona selector
    const personaSection = document.createElement('div');
    personaSection.className = 'rogue-persona-section';
    const personaHead = document.createElement('div');
    personaHead.className = 'rogue-persona-head';
    const personaTitle = document.createElement('span');
    personaTitle.className = 'rogue-persona-title';
    personaTitle.textContent = '梦境扮演';
    const personaHint = document.createElement('span');
    personaHint.className = 'rogue-persona-hint';
    personaHint.textContent = '与表世界完全隔离 · N0~N10 全开放';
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

    panel.append(header, stepperWrap, addedBox, details, personaSection, actions);
  };

  const renderTransition = (snapshot: RoguelikeRunSnapshot) => {
    panel.innerHTML = '';
    const clearedNode = snapshot.currentNode?.shortTitle ?? `第 ${snapshot.nodeIndex + 1} 关`;
    const nextNode = snapshot.nextNode;

    const header = document.createElement('div');
    header.className = 'rogue-title';
    header.textContent = `节点收束 · ${clearedNode}`;

    const healRow = document.createElement('div');
    healRow.className = 'rogue-meta-row';
    const healBadge = document.createElement('span');
    healBadge.className = 'rogue-meta-badge is-heal';
    healBadge.textContent = '全队 HP 已回满';
    const progBadge = document.createElement('span');
    progBadge.className = 'rogue-meta-badge';
    progBadge.textContent = `N${snapshot.difficulty} · 进度 ${snapshot.nodeIndex + 1}/${snapshot.totalNodes}`;
    healRow.append(healBadge, progBadge);

    const nextWrap = document.createElement('div');
    nextWrap.className = 'rogue-law-card';
    if (nextNode) {
      const nextHead = document.createElement('div');
      nextHead.className = 'rogue-card-head';
      const nextTitle = document.createElement('span');
      nextTitle.className = 'rogue-card-name';
      nextTitle.textContent = `下一关 (${snapshot.nodeIndex + 2}/${snapshot.totalNodes})：${nextNode.title}`;
      nextHead.appendChild(nextTitle);
      if (nextNode.formationName) {
        const fTag = document.createElement('span');
        fTag.className = 'rogue-card-tag';
        fTag.textContent = nextNode.formationName;
        nextHead.appendChild(fTag);
      }
      nextWrap.appendChild(nextHead);

      if (nextNode.law) {
        const law = DREAM_LAW_MAP[nextNode.law];
        const lawName = document.createElement('div');
        lawName.className = 'rogue-law-title';
        lawName.textContent = `双刃律则 · 《${law.name}》`;
        const plus = document.createElement('div');
        plus.className = 'rogue-law-plus';
        plus.textContent = `+ 利：${law.benefit}`;
        const minus = document.createElement('div');
        minus.className = 'rogue-law-minus';
        minus.textContent = `- 弊：${law.drawback}`;
        nextWrap.append(lawName, plus, minus);
        if (nextNode.isBoss && law.bossNote) {
          const note = document.createElement('div');
          note.className = 'rogue-law-note';
          note.textContent = law.bossNote;
          nextWrap.appendChild(note);
        }
      } else {
        const noLaw = document.createElement('div');
        noLaw.className = 'rogue-card-desc';
        noLaw.textContent = '本关无额外双刃律则。';
        nextWrap.appendChild(noLaw);
      }
    }

    const actions = document.createElement('div');
    actions.className = 'rogue-actions';
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'tactical-btn tactical-btn-primary';
    nextBtn.textContent = '进入下一关';
    nextBtn.addEventListener('click', callbacks.onAdvanceNode);
    actions.appendChild(nextBtn);

    panel.append(header, healRow, nextWrap, actions);
  };

  const renderEnding = (snapshot: RoguelikeRunSnapshot, rewardDrop?: MaterialBag | null) => {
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
    const statDiff = document.createElement('span');
    statDiff.className = 'rogue-meta-badge is-highlight';
    statDiff.textContent = `N${snapshot.difficulty} · ${snapshot.difficultyMeta.name}`;
    const statTurn = document.createElement('span');
    statTurn.className = 'rogue-meta-badge';
    statTurn.textContent = `总回合 ${snapshot.totalTurns}`;
    const statUndo = document.createElement('span');
    statUndo.className = 'rogue-meta-badge';
    statUndo.textContent = `清醒回溯 ${snapshot.totalUndos}`;
    stats.append(statDiff, statTurn, statUndo);

    const recap = document.createElement('div');
    recap.className = 'rogue-recap';

    const personaLine = document.createElement('div');
    personaLine.className = 'rogue-recap-line';
    personaLine.textContent = `扮演：${PUSHER_PERSONA_MAP[snapshot.pusherPersona].name} / ${OBSERVER_PERSONA_MAP[snapshot.observerPersona].name}`;

    const encounteredLaws = snapshot.route
      .map((n) => (n.law ? DREAM_LAW_MAP[n.law].name : null))
      .filter((n): n is string => n !== null);
    const lawLine = document.createElement('div');
    lawLine.className = 'rogue-recap-line';
    lawLine.textContent =
      encounteredLaws.length > 0 ? `历经律则：${encounteredLaws.join(' · ')}` : '历经律则：无';
    recap.append(personaLine, lawLine);

    const rewardItems = rewardDrop
      ? MATERIALS_LIST.filter((m) => (rewardDrop[m.id] ?? 0) > 0)
      : [];
    let rewardCard: HTMLElement | null = null;
    if (rewardDrop && rewardItems.length > 0) {
      rewardCard = document.createElement('div');
      rewardCard.className = 'rogue-reward-card';
      const rewardTitle = document.createElement('div');
      rewardTitle.className = 'rogue-reward-title';
      rewardTitle.textContent = '表世界材料析出（单向反哺）';
      const rewardRow = document.createElement('div');
      rewardRow.className = 'rogue-reward-row';
      for (const meta of rewardItems) {
        const chip = document.createElement('span');
        chip.className = 'rogue-reward-chip';
        chip.textContent = `${meta.name} +${rewardDrop[meta.id]}`;
        rewardRow.appendChild(chip);
      }
      rewardCard.append(rewardTitle, rewardRow);
    }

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

    if (rewardCard) {
      panel.append(tag, header, body, stats, recap, rewardCard, actions);
    } else {
      panel.append(tag, header, body, stats, recap, actions);
    }
  };

  return {
    setEntryVisible(visible: boolean) {
      entryBtn.style.display = visible ? 'inline-flex' : 'none';
    },

    render(snapshot: RoguelikeRunSnapshot, rewardDrop?: MaterialBag | null) {
      lastSnapshot = snapshot;
      renderActiveBar(snapshot);

      if (snapshot.phase === 'PREP') {
        overlay.style.display = 'flex';
        renderPrep(snapshot);
      } else if (snapshot.phase === 'TRANSITION') {
        overlay.style.display = 'flex';
        renderTransition(snapshot);
      } else if (snapshot.phase === 'ENDING') {
        overlay.style.display = 'flex';
        renderEnding(snapshot, rewardDrop);
      } else {
        overlay.style.display = 'none';
      }
    },

    dispose() {
      entryBtn.removeEventListener('click', callbacks.onOpenPrep);
      entryBtn.remove();
      activeBar.remove();
      overlay.remove();
    },
  };
}
