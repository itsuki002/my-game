import {
  buildQuestLogEntries,
  type QuestLogStatus,
} from '../logic/QuestLog';
import {
  OVERWORLD_GEAR_CATALOG,
  OVERWORLD_GEAR_MAP,
  RPG_CHARACTER_DEFS,
  RPG_CHARACTER_IDS,
  RPG_ELEMENT_META,
  RPG_GEAR_SLOTS,
  RPG_GEAR_SLOT_LABELS,
  RPG_SKILL_MAP,
  RPG_SKILL_SLOT_COUNT,
  RPG_TARGET_SCOPE_LABELS,
  computeCharacterStats,
  getCharacterSkillPool,
  getGearWearers,
  getLevelExpProgress,
  previewGearStatDiff,
  type GearActionResult,
  type OverworldGearId,
  type RpgCharacterId,
  type RpgGearSlot,
  type RpgProfileState,
  type RpgStatBlock,
  type SkillLoadoutActionResult,
} from '../logic/RpgInventory';

export interface CharacterPanelCallbacks {
  onEquipGear: (
    charId: RpgCharacterId,
    slot: RpgGearSlot,
    gearId: OverworldGearId,
  ) => GearActionResult;
  onUnequipGear: (charId: RpgCharacterId, slot: RpgGearSlot) => GearActionResult;
  onSetSkillSlot: (
    charId: RpgCharacterId,
    slotIndex: number,
    skillId: string,
  ) => SkillLoadoutActionResult;
  onUiClick?: () => void;
  onVisibilityChange?: (open: boolean) => void;
}

export interface CharacterPanelHandle {
  setEntryVisible: (visible: boolean) => void;
  updateProfile: (profile: RpgProfileState) => void;
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  dispose: () => void;
}

type PanelSubTab = 'GEAR' | 'SKILLS' | 'QUESTS';

const QUEST_STATUS_LABELS: Readonly<Record<QuestLogStatus, string>> = {
  ACTIVE: '进行中',
  UNDISCOVERED: '未触发',
  COMPLETED: '已完成',
};

const STAT_META: ReadonlyArray<{ key: keyof RpgStatBlock; label: string }> = [
  { key: 'maxHp', label: 'HP' },
  { key: 'maxSp', label: 'SP' },
  { key: 'atk', label: '攻' },
  { key: 'def', label: '防' },
  { key: 'spd', label: '速' },
];

/**
 * Portrait-first (390x844) overworld JRPG character progression, 4-slot gear diff preview,
 * 4-slot skill loadout, and structured quest log panel. Solid opaque pixel panels only.
 */
export function mountCharacterPanelUI(
  container: HTMLElement,
  entryMount: HTMLElement,
  callbacks: CharacterPanelCallbacks,
): CharacterPanelHandle {
  const entryBtn = document.createElement('button');
  entryBtn.type = 'button';
  entryBtn.className = 'rpg-prep-btn rpg-char-entry-btn';
  entryBtn.textContent = '👤 角色';
  entryMount.appendChild(entryBtn);

  const backdrop = document.createElement('div');
  backdrop.className = 'rpg-modal-backdrop';
  backdrop.style.display = 'none';

  const modal = document.createElement('div');
  modal.className = 'rpg-modal rpg-char-modal';

  const header = document.createElement('div');
  header.className = 'rpg-modal-head';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'rpg-modal-title-wrap';
  const title = document.createElement('div');
  title.className = 'rpg-modal-title';
  title.textContent = '角色养成';
  const scopeBadge = document.createElement('span');
  scopeBadge.className = 'rpg-tuning-scope-pill';
  scopeBadge.textContent = '表世界构筑';
  titleWrap.append(title, scopeBadge);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'enemy-inspector-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '关闭角色面板');
  header.append(titleWrap, closeBtn);

  const charRow = document.createElement('div');
  charRow.className = 'rpg-ally-row';

  const overviewCard = document.createElement('div');
  overviewCard.className = 'rpg-char-overview';

  const subTabs = document.createElement('div');
  subTabs.className = 'rpg-char-subtabs';
  const tabGear = document.createElement('button');
  tabGear.type = 'button';
  tabGear.className = 'rpg-tab';
  tabGear.textContent = '装备';
  const tabSkills = document.createElement('button');
  tabSkills.type = 'button';
  tabSkills.className = 'rpg-tab';
  tabSkills.textContent = '技能';
  const tabQuests = document.createElement('button');
  tabQuests.type = 'button';
  tabQuests.className = 'rpg-tab';
  tabQuests.textContent = '任务';
  subTabs.append(tabGear, tabSkills, tabQuests);

  const feedbackEl = document.createElement('div');
  feedbackEl.className = 'rpg-modal-feedback';
  feedbackEl.style.display = 'none';

  const body = document.createElement('div');
  body.className = 'rpg-modal-body';

  modal.append(header, charRow, overviewCard, subTabs, feedbackEl, body);
  backdrop.appendChild(modal);
  container.appendChild(backdrop);

  let isModalOpen = false;
  let activeChar: RpgCharacterId = 'traveler';
  let activeSubTab: PanelSubTab = 'GEAR';
  let activeSlot: RpgGearSlot = 'WEAPON';
  let activeSkillSlot = 0;
  let currentProfile: RpgProfileState | null = null;
  let feedbackTimer: number | null = null;

  const showFeedback = (msg: string, ok: boolean) => {
    feedbackEl.textContent = msg;
    feedbackEl.className = `rpg-modal-feedback${ok ? ' is-ok' : ' is-err'}`;
    feedbackEl.style.display = 'block';
    if (feedbackTimer !== null) {
      window.clearTimeout(feedbackTimer);
    }
    feedbackTimer = window.setTimeout(() => {
      feedbackEl.style.display = 'none';
      feedbackTimer = null;
    }, 1800);
  };

  const renderCharSwitcher = () => {
    charRow.innerHTML = '';
    if (!currentProfile) return;
    for (const cid of RPG_CHARACTER_IDS) {
      const def = RPG_CHARACTER_DEFS[cid];
      const member = currentProfile.rpgParty.members[cid];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rpg-ally-btn${activeChar === cid ? ' is-active' : ''}`;
      btn.textContent = `${def.name} · Lv.${member.level}`;
      btn.addEventListener('click', () => {
        callbacks.onUiClick?.();
        activeChar = cid;
        render();
      });
      charRow.appendChild(btn);
    }
  };

  const renderOverview = () => {
    overviewCard.innerHTML = '';
    if (!currentProfile) return;
    const def = RPG_CHARACTER_DEFS[activeChar];
    const member = currentProfile.rpgParty.members[activeChar];
    const stats = computeCharacterStats(currentProfile.rpgParty, activeChar, currentProfile);
    const expInfo = getLevelExpProgress(member.level, member.exp);

    const headRow = document.createElement('div');
    headRow.className = 'rpg-char-head-row';
    const nameGroup = document.createElement('div');
    nameGroup.className = 'rpg-char-name-group';
    const nameEl = document.createElement('span');
    nameEl.className = 'rpg-char-name';
    nameEl.textContent = def.name;
    const titleEl = document.createElement('span');
    titleEl.className = 'rpg-char-role-title';
    titleEl.textContent = def.title;
    nameGroup.append(nameEl, titleEl);

    const lvBadge = document.createElement('span');
    lvBadge.className = 'rpg-char-lv-badge';
    lvBadge.textContent = expInfo.isMaxLevel ? `Lv.${expInfo.level} MAX` : `Lv.${expInfo.level}`;
    headRow.append(nameGroup, lvBadge);

    const expRow = document.createElement('div');
    expRow.className = 'rpg-exp-row';
    const expLbl = document.createElement('span');
    expLbl.className = 'rpg-exp-label';
    expLbl.textContent = expInfo.isMaxLevel
      ? 'EXP 已满级'
      : `EXP ${expInfo.progressExp}/${expInfo.neededExp}`;
    const expTrack = document.createElement('div');
    expTrack.className = 'rpg-exp-track';
    const expFill = document.createElement('div');
    expFill.className = 'rpg-exp-fill';
    expFill.style.width = `${Math.round(expInfo.ratio * 100)}%`;
    expTrack.appendChild(expFill);
    expRow.append(expLbl, expTrack);

    const statGrid = document.createElement('div');
    statGrid.className = 'rpg-stat-grid';
    for (const meta of STAT_META) {
      const cell = document.createElement('div');
      cell.className = 'rpg-stat-cell';
      const k = document.createElement('span');
      k.className = 'rpg-stat-label';
      k.textContent = meta.label;
      const v = document.createElement('span');
      v.className = 'rpg-stat-value';
      v.textContent = String(stats.total[meta.key]);
      cell.append(k, v);
      statGrid.appendChild(cell);
    }

    overviewCard.append(headRow, expRow, statGrid);

    if (stats.tuningBadges.length > 0) {
      const badgeRow = document.createElement('div');
      badgeRow.className = 'rpg-char-tuning-row';
      for (const txt of stats.tuningBadges) {
        const chip = document.createElement('span');
        chip.className = 'ow-buff-badge';
        chip.textContent = `✦ ${txt}`;
        badgeRow.appendChild(chip);
      }
      overviewCard.appendChild(badgeRow);
    }
  };

  const renderGearTab = () => {
    if (!currentProfile) return;
    const party = currentProfile.rpgParty;
    const member = party.members[activeChar];

    const slotGrid = document.createElement('div');
    slotGrid.className = 'rpg-gear-slot-grid';
    for (const slot of RPG_GEAR_SLOTS) {
      const equippedId = member.gear[slot];
      const equippedItem = equippedId ? OVERWORLD_GEAR_MAP[equippedId] : null;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `equip-slot-card${activeSlot === slot ? ' is-selected' : ''}`;
      const lbl = document.createElement('div');
      lbl.className = 'equip-slot-label';
      lbl.textContent = RPG_GEAR_SLOT_LABELS[slot];
      const val = document.createElement('div');
      val.className = 'equip-slot-value';
      val.textContent = equippedItem ? equippedItem.name : '未穿戴';
      card.append(lbl, val);
      card.addEventListener('click', () => {
        callbacks.onUiClick?.();
        activeSlot = slot;
        render();
      });
      slotGrid.appendChild(card);
    }
    body.appendChild(slotGrid);

    const listTitle = document.createElement('div');
    listTitle.className = 'rpg-char-section-title';
    listTitle.textContent = `${RPG_GEAR_SLOT_LABELS[activeSlot]}候选（实时预览差值）`;
    body.appendChild(listTitle);

    const list = document.createElement('div');
    list.className = 'rpg-modal-list';
    const candidates = OVERWORLD_GEAR_CATALOG.filter(
      (item) => item.slot === activeSlot && (party.ownedGear[item.id] ?? 0) > 0,
    );

    if (candidates.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rpg-empty-hint';
      empty.textContent = `暂无可装备的${RPG_GEAR_SLOT_LABELS[activeSlot]}，可在表世界探索中获取。`;
      list.appendChild(empty);
    } else {
      for (const item of candidates) {
        const ownedCount = party.ownedGear[item.id] ?? 0;
        const wearers = getGearWearers(party, item.id);
        const isEquippedByActive = member.gear[activeSlot] === item.id;
        const otherWearer = wearers.find((cid) => cid !== activeChar) ?? null;
        const needsTransfer = !isEquippedByActive && wearers.length >= ownedCount && otherWearer !== null;

        const card = document.createElement('div');
        card.className = `rpg-item-card rpg-char-gear-card${isEquippedByActive ? ' is-equipped' : ''}`;

        const info = document.createElement('div');
        info.className = 'rpg-item-info';

        const nameRow = document.createElement('div');
        nameRow.className = 'rpg-item-name-row';
        const nameEl = document.createElement('span');
        nameEl.className = 'rpg-item-name';
        nameEl.textContent = item.name;
        nameRow.appendChild(nameEl);

        if (isEquippedByActive) {
          const b = document.createElement('span');
          b.className = 'rpg-item-badge is-self';
          b.textContent = '已穿戴';
          nameRow.appendChild(b);
        } else if (needsTransfer && otherWearer) {
          const b = document.createElement('span');
          b.className = 'rpg-item-badge is-other';
          b.textContent = `由${RPG_CHARACTER_DEFS[otherWearer].name}穿戴`;
          nameRow.appendChild(b);
        } else if (ownedCount > 1) {
          const b = document.createElement('span');
          b.className = 'rpg-item-meta';
          b.textContent = `持有×${ownedCount}`;
          nameRow.appendChild(b);
        }

        const descEl = document.createElement('div');
        descEl.className = 'rpg-item-desc';
        descEl.textContent = item.description;

        const diffRow = document.createElement('div');
        diffRow.className = 'rpg-diff-row';
        const targetPreviewId = isEquippedByActive ? null : item.id;
        const preview = previewGearStatDiff(
          party,
          activeChar,
          activeSlot,
          targetPreviewId,
          currentProfile,
        );
        let hasAnyDiff = false;
        for (const meta of STAT_META) {
          const delta = preview.diff[meta.key];
          if (delta === 0) continue;
          hasAnyDiff = true;
          const chip = document.createElement('span');
          chip.className = `rpg-diff-chip${delta > 0 ? ' is-pos' : ' is-neg'}`;
          chip.textContent = `${isEquippedByActive ? '卸下 ' : ''}${meta.label}${delta > 0 ? `+${delta}` : delta}`;
          diffRow.appendChild(chip);
        }
        if (!hasAnyDiff) {
          const chip = document.createElement('span');
          chip.className = 'rpg-diff-chip is-zero';
          chip.textContent = '属性一致';
          diffRow.appendChild(chip);
        }

        info.append(nameRow, descEl, diffRow);

        const actionBtn = document.createElement('button');
        actionBtn.type = 'button';
        actionBtn.className = `tactical-btn${isEquippedByActive ? '' : ' tactical-btn-primary'} rpg-buy-btn`;
        actionBtn.textContent = isEquippedByActive ? '卸下' : needsTransfer ? '转移' : '穿戴';
        actionBtn.addEventListener('click', () => {
          callbacks.onUiClick?.();
          const res = isEquippedByActive
            ? callbacks.onUnequipGear(activeChar, activeSlot)
            : callbacks.onEquipGear(activeChar, activeSlot, item.id);
          showFeedback(res.message, res.ok);
        });

        card.append(info, actionBtn);
        list.appendChild(card);
      }
    }
    body.appendChild(list);
  };

  const renderSkillsTab = () => {
    if (!currentProfile) return;
    const party = currentProfile.rpgParty;
    const member = party.members[activeChar];

    const slotGrid = document.createElement('div');
    slotGrid.className = 'rpg-skill-slot-grid';
    for (let i = 0; i < RPG_SKILL_SLOT_COUNT; i++) {
      const skillId = member.skillLoadout[i];
      const skill = skillId ? RPG_SKILL_MAP[skillId] : undefined;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `rpg-skill-slot-card${activeSkillSlot === i ? ' is-selected' : ''}`;

      const top = document.createElement('div');
      top.className = 'rpg-skill-slot-top';
      const idxEl = document.createElement('span');
      idxEl.className = 'rpg-skill-slot-idx';
      idxEl.textContent = `槽 ${i + 1}`;
      top.appendChild(idxEl);
      if (skill) {
        const em = RPG_ELEMENT_META[skill.element];
        const elemTag = document.createElement('span');
        elemTag.className = `rpg-elem-badge ${em.cssClass}`;
        elemTag.textContent = em.shortLabel;
        top.appendChild(elemTag);
      }

      const nameEl = document.createElement('div');
      nameEl.className = 'rpg-skill-slot-name';
      nameEl.textContent = skill ? skill.name : '空槽';

      const metaEl = document.createElement('div');
      metaEl.className = 'rpg-skill-slot-meta';
      metaEl.textContent = skill
        ? `SP ${skill.spCost} · ${skill.hitCount}段 · ${RPG_TARGET_SCOPE_LABELS[skill.targetScope]}`
        : '点选下方技能装配';

      card.append(top, nameEl, metaEl);
      card.addEventListener('click', () => {
        callbacks.onUiClick?.();
        activeSkillSlot = i;
        render();
      });
      slotGrid.appendChild(card);
    }
    body.appendChild(slotGrid);

    const listTitle = document.createElement('div');
    listTitle.className = 'rpg-char-section-title';
    listTitle.textContent = `${RPG_CHARACTER_DEFS[activeChar].name}技能池（替换至槽 ${activeSkillSlot + 1}）`;
    body.appendChild(listTitle);

    const list = document.createElement('div');
    list.className = 'rpg-modal-list';
    const pool = getCharacterSkillPool(activeChar);
    for (const skill of pool) {
      const unlocked = member.level >= skill.unlockLevel;
      const equippedIdx = member.skillLoadout.indexOf(skill.id);
      const isInCurrentSlot = equippedIdx === activeSkillSlot;
      const em = RPG_ELEMENT_META[skill.element];

      const card = document.createElement('div');
      card.className = `rpg-item-card rpg-skill-card${isInCurrentSlot ? ' is-equipped' : ''}${!unlocked ? ' is-locked' : ''}`;

      const info = document.createElement('div');
      info.className = 'rpg-item-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'rpg-item-name-row';
      const elemTag = document.createElement('span');
      elemTag.className = `rpg-elem-badge ${em.cssClass}`;
      elemTag.textContent = em.shortLabel;
      const nameEl = document.createElement('span');
      nameEl.className = 'rpg-item-name';
      nameEl.textContent = skill.name;
      const scopeTag = document.createElement('span');
      scopeTag.className = 'rpg-item-meta';
      scopeTag.textContent = `${RPG_TARGET_SCOPE_LABELS[skill.targetScope]} · SP ${skill.spCost} · ${skill.hitCount}段`;
      nameRow.append(elemTag, nameEl, scopeTag);

      if (!unlocked) {
        const lockTag = document.createElement('span');
        lockTag.className = 'rpg-lock-badge';
        lockTag.textContent = `Lv.${skill.unlockLevel} 解锁`;
        nameRow.appendChild(lockTag);
      } else if (equippedIdx >= 0) {
        const eqTag = document.createElement('span');
        eqTag.className = 'rpg-item-badge is-self';
        eqTag.textContent = `槽 ${equippedIdx + 1}`;
        nameRow.appendChild(eqTag);
      }

      const descEl = document.createElement('div');
      descEl.className = 'rpg-item-desc';
      descEl.textContent = skill.description;
      info.append(nameRow, descEl);

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      if (!unlocked) {
        actionBtn.className = 'tactical-btn rpg-buy-btn rpg-tuning-btn is-disabled';
        actionBtn.textContent = `Lv.${skill.unlockLevel}`;
        actionBtn.disabled = true;
      } else if (isInCurrentSlot) {
        actionBtn.className = 'tactical-btn rpg-buy-btn rpg-tuning-btn is-tuned';
        actionBtn.textContent = '当前槽位';
        actionBtn.disabled = true;
      } else {
        actionBtn.className = 'tactical-btn tactical-btn-primary rpg-buy-btn rpg-tuning-btn';
        actionBtn.textContent = equippedIdx >= 0 ? `与槽${equippedIdx + 1}互换` : `装入槽${activeSkillSlot + 1}`;
        actionBtn.addEventListener('click', () => {
          callbacks.onUiClick?.();
          const res = callbacks.onSetSkillSlot(activeChar, activeSkillSlot, skill.id);
          showFeedback(res.message, res.ok);
        });
      }

      card.append(info, actionBtn);
      list.appendChild(card);
    }
    body.appendChild(list);
  };

  const renderQuestsTab = () => {
    if (!currentProfile) return;
    const entries = buildQuestLogEntries(currentProfile);
    const activeCount = entries.filter((e) => e.status === 'ACTIVE').length;
    const completedCount = entries.filter((e) => e.status === 'COMPLETED').length;

    const summaryBar = document.createElement('div');
    summaryBar.className = 'rpg-quest-summary';
    summaryBar.textContent = `进行中 ${activeCount} · 已完成 ${completedCount} / ${entries.length}`;
    body.appendChild(summaryBar);

    const list = document.createElement('div');
    list.className = 'rpg-modal-list rpg-quest-list';

    for (const entry of entries) {
      const card = document.createElement('div');
      card.className = `rpg-quest-card is-${entry.status.toLowerCase()}`;

      const head = document.createElement('div');
      head.className = 'rpg-quest-head';

      const catTag = document.createElement('span');
      catTag.className = `rpg-quest-cat is-${entry.category.toLowerCase()}`;
      catTag.textContent = entry.category === 'MAIN' ? '主线' : '支线';

      const titleEl = document.createElement('span');
      titleEl.className = 'rpg-quest-title';
      titleEl.textContent = entry.title;

      const statusTag = document.createElement('span');
      statusTag.className = `rpg-quest-status is-${entry.status.toLowerCase()}`;
      statusTag.textContent = QUEST_STATUS_LABELS[entry.status];

      head.append(catTag, titleEl);
      if (entry.progressLabel) {
        const progTag = document.createElement('span');
        progTag.className = 'rpg-quest-progress';
        progTag.textContent = entry.progressLabel;
        head.appendChild(progTag);
      }
      head.appendChild(statusTag);

      const summaryEl = document.createElement('div');
      summaryEl.className = 'rpg-quest-desc';
      summaryEl.textContent = entry.summary;

      const nextEl = document.createElement('div');
      nextEl.className = `rpg-quest-next is-${entry.status.toLowerCase()}`;
      nextEl.textContent = `▸ ${entry.nextStepHint}`;

      const rewardEl = document.createElement('div');
      rewardEl.className = 'rpg-quest-reward';
      rewardEl.textContent = `奖励：${entry.rewardHint}`;

      card.append(head, summaryEl, nextEl, rewardEl);
      list.appendChild(card);
    }

    body.appendChild(list);
  };

  const render = () => {
    if (!currentProfile) return;
    const questEntries = buildQuestLogEntries(currentProfile);
    const activeQuestCount = questEntries.filter((e) => e.status === 'ACTIVE').length;
    tabQuests.textContent = activeQuestCount > 0 ? `任务 (${activeQuestCount})` : '任务';

    const inQuests = activeSubTab === 'QUESTS';
    charRow.style.display = inQuests ? 'none' : '';
    overviewCard.style.display = inQuests ? 'none' : '';
    if (!inQuests) {
      renderCharSwitcher();
      renderOverview();
    }

    tabGear.classList.toggle('is-active', activeSubTab === 'GEAR');
    tabSkills.classList.toggle('is-active', activeSubTab === 'SKILLS');
    tabQuests.classList.toggle('is-active', inQuests);
    body.innerHTML = '';
    if (activeSubTab === 'GEAR') {
      renderGearTab();
    } else if (activeSubTab === 'SKILLS') {
      renderSkillsTab();
    } else {
      renderQuestsTab();
    }
  };

  const setOpen = (next: boolean) => {
    if (isModalOpen === next) return;
    isModalOpen = next;
    backdrop.style.display = next ? 'flex' : 'none';
    if (next) {
      render();
    } else if (feedbackTimer !== null) {
      window.clearTimeout(feedbackTimer);
      feedbackTimer = null;
      feedbackEl.style.display = 'none';
    }
    callbacks.onVisibilityChange?.(next);
  };

  const onEntryClick = () => {
    callbacks.onUiClick?.();
    setOpen(true);
  };
  const onBackdropClick = (e: MouseEvent) => {
    if (e.target === backdrop) setOpen(false);
  };
  const onClose = () => {
    callbacks.onUiClick?.();
    setOpen(false);
  };
  const onTabGear = () => {
    callbacks.onUiClick?.();
    activeSubTab = 'GEAR';
    render();
  };
  const onTabSkills = () => {
    callbacks.onUiClick?.();
    activeSubTab = 'SKILLS';
    render();
  };
  const onTabQuests = () => {
    callbacks.onUiClick?.();
    activeSubTab = 'QUESTS';
    render();
  };

  entryBtn.addEventListener('click', onEntryClick);
  backdrop.addEventListener('click', onBackdropClick);
  closeBtn.addEventListener('click', onClose);
  tabGear.addEventListener('click', onTabGear);
  tabSkills.addEventListener('click', onTabSkills);
  tabQuests.addEventListener('click', onTabQuests);

  return {
    setEntryVisible(visible: boolean) {
      entryBtn.style.display = visible ? 'inline-flex' : 'none';
    },
    updateProfile(profile: RpgProfileState) {
      currentProfile = profile;
      if (isModalOpen) render();
    },
    open() {
      setOpen(true);
    },
    close() {
      setOpen(false);
    },
    isOpen() {
      return isModalOpen;
    },
    dispose() {
      if (feedbackTimer !== null) {
        window.clearTimeout(feedbackTimer);
        feedbackTimer = null;
      }
      entryBtn.removeEventListener('click', onEntryClick);
      backdrop.removeEventListener('click', onBackdropClick);
      closeBtn.removeEventListener('click', onClose);
      tabGear.removeEventListener('click', onTabGear);
      tabSkills.removeEventListener('click', onTabSkills);
      tabQuests.removeEventListener('click', onTabQuests);
      entryBtn.remove();
      backdrop.remove();
    },
  };
}
