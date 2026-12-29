import { CONSUMABLES_LIST } from '../logic/RpgInventory';
import type {
  ConsumableBag,
  ConsumableId,
  GameStatus,
  PreviewTone,
  SkillType,
} from '../logic/types';

export interface HUDUnitItem {
  id: string;
  name: string;
  role: 'OBSERVER' | 'PUSHER';
  hp: number;
  maxHp: number;
  hasMoved: boolean;
  hasActed: boolean;
  movesLeft?: number;
  maxMoves?: number;
  skillUsesLeft?: number;
  maxSkillUses?: number;
  freeMoveReady?: boolean;
  isEcho?: boolean;
}

export interface EchoSummonHUDState {
  visible: boolean;
  canSummon: boolean;
  active: boolean;
  reason?: 'NO_AP' | 'NO_SPACE';
  fallenName?: string;
}

export interface ApGainVisualEvent {
  amount: number;
  screenX?: number;
  screenY?: number;
}

export interface BossBarState {
  name: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  shieldActive: boolean;
  shieldBrokenThisTurn: boolean;
  anchored: boolean;
}

export type WorldFloatTone = 'damage' | 'friendly' | 'ap' | 'weaver' | 'shield' | 'boss';

export interface WorldFloatEvent {
  text: string;
  screenX: number;
  screenY: number;
  tone: WorldFloatTone;
}

export interface TacticalHUDState {
  turn: number;
  ap: number;
  maxAp: number;
  status: GameStatus;
  allies: HUDUnitItem[];
  selectedUnitId: string | null;
  selectedSkill: SkillType;
  availableSkills: SkillType[];
  usableSkills: SkillType[];
  canUndo: boolean;
  undoCount: number;
  previewText: string | null;
  previewTone?: PreviewTone;
  inputLocked?: boolean;
  showGuide: boolean;
  hideGuide?: boolean;
  suppressVictoryModal?: boolean;
  returnLabel?: string;
  showBagButton?: boolean;
  battleBag?: ConsumableBag;
  consumableUsedThisTurn?: boolean;
  activeConsumableId?: ConsumableId | null;
  victoryGoldGained?: number;
  bossBar?: BossBarState | null;
  displacementApCost?: number;
  echoSummon?: EchoSummonHUDState | null;
}

export interface TacticalHUDCallbacks {
  onSelectUnit: (unitId: string) => void;
  onSelectSkill: (skill: SkillType) => void;
  onSelectConsumable?: (id: ConsumableId | null) => void;
  onToggleEchoSummon?: () => void;
  onUndo: () => void;
  onReset: () => void;
  onEndTurn: () => void;
  onReturnExplore: () => void;
}

export interface TacticalHUDHandle {
  setVisible: (visible: boolean) => void;
  render: (state: TacticalHUDState) => void;
  showToast: (message: string) => void;
  triggerApGain: (info: ApGainVisualEvent) => void;
  spawnWorldFloat: (ev: WorldFloatEvent) => void;
  dispose: () => void;
}

export function mountTacticalHUD(
  container: HTMLElement,
  callbacks: TacticalHUDCallbacks,
): TacticalHUDHandle {
  const root = document.createElement('div');
  root.className = 'tactical-hud';
  root.style.display = 'none';

  // 0. Compact Boss top HP bar (shown only when a living BOSS_MIRROR is present)
  const bossBarEl = document.createElement('div');
  bossBarEl.className = 'boss-hp-bar';
  bossBarEl.style.display = 'none';
  bossBarEl.setAttribute('role', 'status');
  bossBarEl.setAttribute('aria-label', '首领状态');

  const bossHead = document.createElement('div');
  bossHead.className = 'boss-hp-head';
  const bossNameEl = document.createElement('span');
  bossNameEl.className = 'boss-hp-name';
  const bossPhaseEl = document.createElement('span');
  bossPhaseEl.className = 'boss-hp-phase';
  const bossBadgeEl = document.createElement('span');
  bossBadgeEl.className = 'boss-hp-badge';
  bossHead.append(bossNameEl, bossPhaseEl, bossBadgeEl);

  const bossBarRow = document.createElement('div');
  bossBarRow.className = 'boss-hp-segments-row';
  const bossSegmentsEl = document.createElement('div');
  bossSegmentsEl.className = 'boss-hp-segments';
  const bossCountEl = document.createElement('span');
  bossCountEl.className = 'boss-hp-count';
  bossBarRow.append(bossSegmentsEl, bossCountEl);
  bossBarEl.append(bossHead, bossBarRow);
  root.appendChild(bossBarEl);

  // 1. First-turn one-sentence micro-guide (top center)
  const guideEl = document.createElement('div');
  guideEl.className = 'tactical-guide';
  guideEl.textContent =
    '撞墙不再加伤；利用「识破」破除稳固/挂易伤，或推撞敌人触发互撞与误伤。';
  root.appendChild(guideEl);

  // 2. Preview / Toast pill (floats cleanly above bottom dock)
  const pillEl = document.createElement('div');
  pillEl.className = 'tactical-preview-pill';
  pillEl.style.opacity = '0';
  root.appendChild(pillEl);

  // 2.5 RPG-only floating consumable tray above the bottom dock
  const bagTray = document.createElement('div');
  bagTray.className = 'tactical-bag-tray';
  bagTray.style.display = 'none';
  root.appendChild(bagTray);

  // 3. Compact frosted bottom dock
  const dock = document.createElement('div');
  dock.className = 'tactical-dock';

  // Left: Turn & warm-gold AP dots
  const statusCol = document.createElement('div');
  statusCol.className = 'tactical-status';
  const turnLabel = document.createElement('span');
  turnLabel.className = 'tactical-turn';
  const inspectHintEl = document.createElement('span');
  inspectHintEl.className = 'tactical-inspect-hint';
  inspectHintEl.textContent = '长按异常体查看详情';
  const apRow = document.createElement('div');
  apRow.className = 'tactical-ap-row';
  const apLabel = document.createElement('span');
  apLabel.className = 'tactical-ap-label';
  apLabel.textContent = 'AP';
  const apDotsWrap = document.createElement('div');
  apDotsWrap.className = 'tactical-ap-dots';
  const apCount = document.createElement('span');
  apCount.className = 'tactical-ap-count';
  apRow.append(apLabel, apDotsWrap, apCount);
  statusCol.append(turnLabel, inspectHintEl, apRow);

  // Center: Ally selector + skill buttons
  const actionCol = document.createElement('div');
  actionCol.className = 'tactical-actions';
  const unitTabs = document.createElement('div');
  unitTabs.className = 'tactical-unit-tabs';
  const skillRow = document.createElement('div');
  skillRow.className = 'tactical-skill-row';
  actionCol.append(unitTabs, skillRow);

  // Right: Undo / Reset / End Turn
  const sysCol = document.createElement('div');
  sysCol.className = 'tactical-sys';

  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'tactical-btn tactical-btn-undo';
  undoBtn.textContent = '清醒回溯';
  undoBtn.addEventListener('click', callbacks.onUndo);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'tactical-btn';
  resetBtn.textContent = '重塑本局';
  resetBtn.addEventListener('click', callbacks.onReset);

  const endTurnBtn = document.createElement('button');
  endTurnBtn.type = 'button';
  endTurnBtn.className = 'tactical-btn tactical-btn-primary';
  endTurnBtn.textContent = '结束回合';
  endTurnBtn.addEventListener('click', callbacks.onEndTurn);

  sysCol.append(undoBtn, resetBtn, endTurnBtn);
  dock.append(statusCol, actionCol, sysCol);
  root.appendChild(dock);

  // 4. Victory / Defeat soft frosted modal
  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'tactical-modal-backdrop';
  modalBackdrop.style.display = 'none';

  const modalCard = document.createElement('div');
  modalCard.className = 'tactical-modal';
  const modalTitle = document.createElement('div');
  modalTitle.className = 'tactical-modal-title';
  const modalSub = document.createElement('div');
  modalSub.className = 'tactical-modal-sub';
  const modalBtns = document.createElement('div');
  modalBtns.className = 'tactical-modal-btns';

  const modalLeftBtn = document.createElement('button');
  modalLeftBtn.type = 'button';
  modalLeftBtn.className = 'tactical-btn';
  const modalRightBtn = document.createElement('button');
  modalRightBtn.type = 'button';
  modalRightBtn.className = 'tactical-btn tactical-btn-primary';
  modalBtns.append(modalLeftBtn, modalRightBtn);
  modalCard.append(modalTitle, modalSub, modalBtns);
  modalBackdrop.appendChild(modalCard);
  root.appendChild(modalBackdrop);

  container.appendChild(root);

  let currentStatus: GameStatus = 'PLAYING';
  let activePreviewText: string | null = null;
  let activePreviewTone: PreviewTone = 'neutral';
  let toastText: string | null = null;
  let toastTimer: number | null = null;
  let lastRenderedAp = 0;
  let apFlashUntil = 0;
  let apFlashFromIndex = 0;
  let bagTrayOpen = false;
  let lastRenderedState: TacticalHUDState | null = null;
  const floatTimers = new Set<number>();

  const clearFloats = () => {
    for (const timer of floatTimers) {
      window.clearTimeout(timer);
    }
    floatTimers.clear();
    root
      .querySelectorAll('.tactical-ap-float, .tactical-world-ap-float, .tactical-world-float')
      .forEach((el) => {
        el.remove();
      });
  };

  const updatePill = () => {
    const text = activePreviewText ?? toastText;
    const useTone = Boolean(activePreviewText);
    pillEl.classList.toggle('is-free', useTone && activePreviewTone === 'free');
    pillEl.classList.toggle('is-warn', useTone && activePreviewTone === 'warn');
    if (text) {
      pillEl.textContent = text;
      pillEl.style.display = 'block';
      pillEl.style.opacity = '1';
    } else {
      pillEl.style.opacity = '0';
      pillEl.style.display = 'none';
    }
  };

  const syncBagTray = (state: TacticalHUDState) => {
    const canShow =
      Boolean(state.showBagButton) &&
      state.status === 'PLAYING' &&
      bagTrayOpen;
    if (!canShow) {
      bagTray.style.display = 'none';
      pillEl.classList.remove('has-bag-tray');
      return;
    }

    const bag = state.battleBag;
    const used = Boolean(state.consumableUsedThisTurn);
    const locked = Boolean(state.inputLocked);
    const items = bag
      ? CONSUMABLES_LIST.filter((c) => (bag[c.id] ?? 0) > 0)
      : [];

    bagTray.innerHTML = '';
    if (items.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'tactical-bag-empty';
      empty.textContent = '背包为空（可在晴昼河镇林伯杂货铺购入）';
      bagTray.appendChild(empty);
    } else {
      for (const item of items) {
        const count = bag ? (bag[item.id] ?? 0) : 0;
        const isActive = state.activeConsumableId === item.id;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `tactical-bag-chip${isActive ? ' is-active' : ''}`;
        chip.textContent = `${item.name} ×${count}`;
        chip.title = item.description;
        chip.disabled = locked || used;
        chip.addEventListener('click', () => {
          callbacks.onSelectConsumable?.(isActive ? null : item.id);
        });
        bagTray.appendChild(chip);
      }
    }
    bagTray.style.display = 'flex';
    pillEl.classList.add('has-bag-tray');
  };

  modalLeftBtn.addEventListener('click', () => {
    if (currentStatus === 'DEFEAT') {
      callbacks.onUndo();
    } else {
      callbacks.onReturnExplore();
    }
  });
  modalRightBtn.addEventListener('click', () => {
    callbacks.onReset();
  });

  return {
    setVisible(visible: boolean) {
      root.style.display = visible ? 'block' : 'none';
      if (!visible) {
        if (toastTimer !== null) {
          window.clearTimeout(toastTimer);
          toastTimer = null;
        }
        clearFloats();
        apFlashUntil = 0;
        bagTrayOpen = false;
        bagTray.style.display = 'none';
        pillEl.classList.remove('has-bag-tray');
        toastText = null;
        activePreviewText = null;
        activePreviewTone = 'neutral';
        updatePill();
      }
    },

    render(state: TacticalHUDState) {
      lastRenderedState = state;
      currentStatus = state.status;
      activePreviewText = state.previewText;
      activePreviewTone = state.previewTone ?? 'neutral';
      const locked = Boolean(state.inputLocked);
      if (state.consumableUsedThisTurn || !state.showBagButton || state.status !== 'PLAYING') {
        bagTrayOpen = false;
      }
      updatePill();

      // Boss compact top HP bar (hidden outside Boss fights or when defeated)
      if (state.bossBar && state.status === 'PLAYING') {
        const bb = state.bossBar;
        bossBarEl.style.display = 'flex';
        bossBarEl.classList.toggle('is-phase-2', bb.phase === 2);
        bossNameEl.textContent = bb.name;
        bossPhaseEl.textContent = bb.phase === 2 ? '二阶段 · 裂镜重映' : '一阶段 · 完整镜面';
        if (bb.phase === 2) {
          bossBadgeEl.className = 'boss-hp-badge is-pushable';
          bossBadgeEl.textContent = '可推拉';
        } else if (bb.shieldActive) {
          bossBadgeEl.className = 'boss-hp-badge is-shield-active';
          bossBadgeEl.textContent = '镜盾激活';
        } else {
          bossBadgeEl.className = 'boss-hp-badge is-shield-broken';
          bossBadgeEl.textContent = '镜盾已碎';
        }
        bossSegmentsEl.innerHTML = '';
        for (let i = 0; i < bb.maxHp; i++) {
          const seg = document.createElement('span');
          seg.className = `boss-hp-seg${i < bb.hp ? ' is-filled' : ''}${bb.phase === 2 && i < bb.hp ? ' is-phase-2' : ''}`;
          bossSegmentsEl.appendChild(seg);
        }
        bossCountEl.textContent = `HP ${bb.hp}/${bb.maxHp}`;
      } else {
        bossBarEl.style.display = 'none';
      }

      // Micro-guide
      guideEl.classList.toggle(
        'is-hidden',
        !state.showGuide || Boolean(state.hideGuide) || state.status !== 'PLAYING',
      );

      // Turn & AP (including temporary overflow bonus dots)
      turnLabel.textContent = `第 ${state.turn} 回合`;
      if (state.ap < lastRenderedAp) {
        apFlashUntil = 0;
      }
      const now = performance.now();
      const shouldFlash = now < apFlashUntil;
      apDotsWrap.innerHTML = '';
      const totalDots = Math.max(state.maxAp, state.ap);
      for (let i = 0; i < totalDots; i++) {
        const dot = document.createElement('span');
        const isActive = i < state.ap;
        const isOverflow = i >= state.maxAp;
        const isGained = isActive && shouldFlash && i >= apFlashFromIndex;
        dot.className = `tactical-ap-dot${isActive ? ' is-active' : ''}${isOverflow ? ' is-overflow' : ''}${isGained ? ' is-gained' : ''}`;
        apDotsWrap.appendChild(dot);
      }
      apCount.textContent = `${state.ap}/${state.maxAp}`;
      apCount.classList.toggle('is-overflow', state.ap > state.maxAp);
      lastRenderedAp = state.ap;

      // Ally tabs
      unitTabs.innerHTML = '';
      for (const ally of state.allies) {
        const tab = document.createElement('button');
        tab.type = 'button';
        const isSelected = ally.id === state.selectedUnitId;
        const mLeft = ally.movesLeft ?? (ally.hasMoved ? 0 : 1);
        const sLeft = ally.skillUsesLeft ?? (ally.hasActed ? 0 : 2);
        const exhausted = mLeft <= 0 && sLeft <= 0;
        tab.className = `tactical-tab${ally.isEcho ? ' is-echo' : ''}${isSelected ? ' is-selected' : ''}${exhausted ? ' is-dim' : ''}`;
        tab.textContent = ally.isEcho
          ? `${ally.name} · 1次`
          : `${ally.name} ${ally.hp}/${ally.maxHp}`;
        tab.disabled = locked;
        tab.addEventListener('click', () => callbacks.onSelectUnit(ally.id));
        unitTabs.appendChild(tab);
      }

      // Skill buttons with remaining uses & AP cost (+ optional RPG-only bag toggle & Echo Borrowing)
      const selectedAlly = state.allies.find((a) => a.id === state.selectedUnitId);
      const selMovesLeft = selectedAlly
        ? (selectedAlly.movesLeft ?? (selectedAlly.hasMoved ? 0 : 1))
        : 0;
      const selMaxMoves = selectedAlly?.maxMoves ?? 1;
      const selSkillsLeft = selectedAlly
        ? (selectedAlly.skillUsesLeft ?? (selectedAlly.hasActed ? 0 : 2))
        : 0;
      const selMaxSkills = selectedAlly?.maxSkillUses ?? 2;
      const dispApCost = state.displacementApCost ?? 1;
      const dispCostLabel = dispApCost === 0 ? '0 AP (借势)' : `${dispApCost} AP`;
      const echoActive = Boolean(state.echoSummon?.active);
      skillRow.innerHTML = '';
      for (const skill of state.availableSkills) {
        const sBtn = document.createElement('button');
        sBtn.type = 'button';
        const isActive = !state.activeConsumableId && !echoActive && skill === state.selectedSkill;
        const disabled = locked || !state.usableSkills.includes(skill);
        sBtn.className = `tactical-btn tactical-skill-btn${isActive && !disabled ? ' is-active' : ''}`;
        if (skill === 'MOVE') {
          if (selMovesLeft <= 0) {
            sBtn.textContent = '已移动';
          } else {
            sBtn.textContent = `移动 (${selMovesLeft}/${selMaxMoves}) · 免费`;
          }
        } else if (skill === 'PUSH') {
          sBtn.textContent =
            selSkillsLeft <= 0 ? '已用尽' : `推撞 (${selSkillsLeft}/${selMaxSkills}) · ${dispCostLabel}`;
        } else if (skill === 'PULL') {
          sBtn.textContent =
            selSkillsLeft <= 0 ? '已用尽' : `牵引 (${selSkillsLeft}/${selMaxSkills}) · ${dispCostLabel}`;
        } else {
          sBtn.textContent =
            selSkillsLeft <= 0 ? '已用尽' : `识破 (${selSkillsLeft}/${selMaxSkills})`;
        }
        sBtn.disabled = disabled;
        sBtn.addEventListener('click', () => {
          bagTrayOpen = false;
          callbacks.onSelectSkill(skill);
        });
        skillRow.appendChild(sBtn);
      }

      if (state.echoSummon?.visible) {
        const echoBtn = document.createElement('button');
        echoBtn.type = 'button';
        const canEcho = state.echoSummon.canSummon && !locked && state.status === 'PLAYING';
        echoBtn.className = `tactical-btn tactical-skill-btn tactical-echo-btn${echoActive ? ' is-active' : ''}`;
        if (state.echoSummon.canSummon) {
          echoBtn.textContent = echoActive ? '取消残响借形' : '✦ 残响借形 (1 AP)';
        } else if (state.echoSummon.reason === 'NO_AP') {
          echoBtn.textContent = '残响借形 (AP 不足)';
        } else {
          echoBtn.textContent = '残响借形 (无空地)';
        }
        echoBtn.disabled = !canEcho;
        echoBtn.addEventListener('click', () => {
          bagTrayOpen = false;
          callbacks.onToggleEchoSummon?.();
        });
        skillRow.appendChild(echoBtn);
      }

      if (state.showBagButton) {
        const used = Boolean(state.consumableUsedThisTurn);
        const totalStock = state.battleBag
          ? CONSUMABLES_LIST.reduce((sum, c) => sum + (state.battleBag?.[c.id] ?? 0), 0)
          : 0;
        const bagBtn = document.createElement('button');
        bagBtn.type = 'button';
        bagBtn.className = `tactical-btn tactical-skill-btn tactical-bag-btn${bagTrayOpen || state.activeConsumableId ? ' is-active' : ''}`;
        bagBtn.textContent = used ? '道具 (0/1)' : `🎒 道具 (1/1)`;
        bagBtn.disabled = locked || state.status !== 'PLAYING' || used;
        bagBtn.title = totalStock > 0 ? `剩余 ${totalStock} 件道具` : '背包为空';
        bagBtn.addEventListener('click', () => {
          if (bagTrayOpen) {
            bagTrayOpen = false;
            if (state.activeConsumableId) {
              callbacks.onSelectConsumable?.(null);
            }
          } else {
            bagTrayOpen = true;
          }
          if (lastRenderedState) syncBagTray(lastRenderedState);
        });
        skillRow.appendChild(bagBtn);
      }

      syncBagTray(state);

      // System controls
      undoBtn.disabled = locked || !state.canUndo;
      undoBtn.textContent = state.undoCount > 0 ? `清醒回溯 (${state.undoCount})` : '清醒回溯';
      resetBtn.disabled = locked;
      endTurnBtn.disabled = locked || state.status !== 'PLAYING';
      endTurnBtn.textContent = locked ? '敌方行动中…' : '结束回合';

      // Victory / Defeat modal
      if (state.status === 'VICTORY' && !state.suppressVictoryModal) {
        modalBackdrop.style.display = 'flex';
        modalTitle.textContent = '幻觉已收束';
        const goldPart =
          state.victoryGoldGained && state.victoryGoldGained > 0
            ? ` · 获得 +${state.victoryGoldGained} G`
            : '';
        modalSub.textContent = `第 ${state.turn} 回合 · 所有真实异常体已收束${goldPart}`;
        modalLeftBtn.textContent = state.returnLabel ?? '返回站台漫步';
        modalRightBtn.textContent = '再次推演';
      } else if (state.status === 'DEFEAT') {
        modalBackdrop.style.display = 'flex';
        modalTitle.textContent = '意识陷入迷雾';
        modalSub.textContent = '可回溯至上一刻，或重新开始本局';
        modalLeftBtn.textContent = '清醒回溯';
        modalRightBtn.textContent = '再次推演';
      } else {
        modalBackdrop.style.display = 'none';
      }
    },

    showToast(message: string) {
      toastText = message;
      updatePill();
      if (toastTimer !== null) {
        window.clearTimeout(toastTimer);
      }
      toastTimer = window.setTimeout(() => {
        toastText = null;
        toastTimer = null;
        updatePill();
      }, 2400);
    },

    triggerApGain(info: ApGainVisualEvent) {
      if (info.amount <= 0) return;
      apFlashFromIndex = Math.max(0, lastRenderedAp - info.amount);
      apFlashUntil = performance.now() + 950;
      const dots = apDotsWrap.querySelectorAll('.tactical-ap-dot');
      dots.forEach((dot, idx) => {
        if (idx >= apFlashFromIndex && idx < lastRenderedAp) {
          dot.classList.remove('is-gained');
          void (dot as HTMLElement).offsetWidth;
          dot.classList.add('is-gained');
        }
      });

      const hudFloat = document.createElement('span');
      hudFloat.className = 'tactical-ap-float';
      hudFloat.textContent = `+${info.amount} AP`;
      apRow.appendChild(hudFloat);
      const t1 = window.setTimeout(() => {
        hudFloat.remove();
        floatTimers.delete(t1);
      }, 1050);
      floatTimers.add(t1);

      if (info.screenX !== undefined && info.screenY !== undefined) {
        const worldFloat = document.createElement('span');
        worldFloat.className = 'tactical-world-ap-float';
        worldFloat.textContent = `+${info.amount} AP`;
        worldFloat.style.left = `${info.screenX}px`;
        worldFloat.style.top = `${info.screenY}px`;
        root.appendChild(worldFloat);
        const t2 = window.setTimeout(() => {
          worldFloat.remove();
          floatTimers.delete(t2);
        }, 1100);
        floatTimers.add(t2);
      }
    },

    spawnWorldFloat(ev: WorldFloatEvent) {
      const el = document.createElement('span');
      el.className = `tactical-world-float is-${ev.tone}`;
      el.textContent = ev.text;
      el.style.left = `${ev.screenX}px`;
      el.style.top = `${ev.screenY}px`;
      root.appendChild(el);
      const t = window.setTimeout(() => {
        el.remove();
        floatTimers.delete(t);
      }, 1100);
      floatTimers.add(t);
    },

    dispose() {
      if (toastTimer !== null) {
        window.clearTimeout(toastTimer);
        toastTimer = null;
      }
      clearFloats();
      undoBtn.removeEventListener('click', callbacks.onUndo);
      resetBtn.removeEventListener('click', callbacks.onReset);
      endTurnBtn.removeEventListener('click', callbacks.onEndTurn);
      root.remove();
    },
  };
}
