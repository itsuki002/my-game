import type { SfxKind } from '../logic/AudioState';
import {
  JRPG_ITEM_META,
  JRPG_MAX_BOOST,
  type JrpgAllyUnit,
  type JrpgBattleEvent,
  type JrpgBattleState,
  type JrpgPlayerCommand,
} from '../logic/OverworldJrpgBattle';
import type { JrpgVictoryRewardSummary } from '../logic/OverworldJrpgLoot';
import {
  RPG_ELEMENT_META,
  RPG_TARGET_SCOPE_LABELS,
  type RpgActiveSkill,
} from '../logic/RpgCharacterSystem';
import type { ConsumableId } from '../logic/types';
import type { UnitScreenAnchor } from '../render/OverworldFormationView';

export interface OverworldCombatView {
  spawnId: string;
  enemyName: string;
  state: JrpgBattleState;
  latestEvents: JrpgBattleEvent[];
  activeBuffBadges?: string[];
  victoryReward?: JrpgVictoryRewardSummary | null;
  eventSeq: number;
}

export type FormationPlaybackCue =
  | { kind: 'lunge'; attackerId: string; targetId: string }
  | { kind: 'recoil'; unitId: string }
  | { kind: 'defeat'; unitId: string }
  | { kind: 'highlight'; unitIds: string[] };

export interface OverworldCombatOverlayCallbacks {
  onSubmitCommand: (command: JrpgPlayerCommand) => void;
  onRetreat: () => void;
  onClose: () => void;
  onPlaybackCue?: (cue: FormationPlaybackCue) => void;
  onSfx?: (kind: SfxKind, delayMs?: number) => void;
  onVisibilityChange?: (open: boolean) => void;
}

export interface OverworldCombatOverlayHandle {
  render: (view: OverworldCombatView | null) => void;
  updateAnchors: (anchors: Record<string, UnitScreenAnchor>) => void;
  isOpen: () => boolean;
  close: () => void;
  dispose: () => void;
}

type DockMode = 'MAIN' | 'SKILLS' | 'ITEMS' | 'TARGET_ENEMY' | 'TARGET_ALLY';

type PendingAction =
  | { kind: 'ATTACK'; boost: number }
  | { kind: 'SKILL'; skill: RpgActiveSkill; boost: number }
  | { kind: 'ITEM'; itemId: ConsumableId };

const CONSUMABLE_ORDER: readonly ConsumableId[] = [
  'HERB_BANDAGE',
  'HOT_COCOA',
  'SMOKE_BOMB',
  'POCKET_SPRING',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function eventDurationMs(ev: JrpgBattleEvent): number {
  switch (ev.type) {
    case 'TURN_START':
      return 340;
    case 'ACTION_CAST':
      return 380;
    case 'WEAKNESS_HIT':
      return 260;
    case 'SHIELD_BREAK':
      return 640;
    case 'HIT':
      return 360;
    case 'HEAL':
      return 420;
    case 'STATUS_APPLY':
      return 360;
    case 'ENEMY_CHARGE':
      return 600;
    case 'UNIT_DEFEATED':
      return 480;
    case 'BATTLE_END':
      return 560;
  }
}

/**
 * Stage 20B classic Octopath-style Break & Boost portrait-first (390x844) JRPG combat overlay.
 * Reuses OverworldFormationView projected anchors for overhead enemy cards and floating callouts.
 * Solid opaque pixel panels only.
 */
export function mountOverworldCombatOverlay(
  container: HTMLElement,
  callbacks: OverworldCombatOverlayCallbacks,
): OverworldCombatOverlayHandle {
  const root = document.createElement('div');
  root.className = 'ow-stage-root jrpg-stage-root';
  root.style.display = 'none';

  const anchorsLayer = document.createElement('div');
  anchorsLayer.className = 'ow-anchors-layer';
  root.appendChild(anchorsLayer);

  const topBar = document.createElement('div');
  topBar.className = 'ow-top-bar jrpg-top-bar';

  const topLeftCol = document.createElement('div');
  topLeftCol.className = 'ow-top-left-col jrpg-top-left';
  const roundPill = document.createElement('div');
  roundPill.className = 'ow-round-pill';
  const turnOrderStrip = document.createElement('div');
  turnOrderStrip.className = 'jrpg-turn-order';
  const buffStrip = document.createElement('div');
  buffStrip.className = 'ow-buff-strip';
  buffStrip.style.display = 'none';
  topLeftCol.append(roundPill, turnOrderStrip, buffStrip);

  const bannerSlot = document.createElement('div');
  bannerSlot.className = 'ow-clash-banner-slot';

  const playbackCtrls = document.createElement('div');
  playbackCtrls.className = 'ow-playback-ctrls jrpg-playback-ctrls';
  const speedBtn = document.createElement('button');
  speedBtn.type = 'button';
  speedBtn.className = 'ow-ctrl-btn';
  speedBtn.textContent = '1×';
  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'ow-ctrl-btn is-skip';
  skipBtn.textContent = '跳过';
  playbackCtrls.append(speedBtn, skipBtn);

  topBar.append(topLeftCol, bannerSlot, playbackCtrls);
  root.appendChild(topBar);

  const bottomDock = document.createElement('div');
  bottomDock.className = 'ow-bottom-dock jrpg-bottom-dock';
  root.appendChild(bottomDock);

  container.appendChild(root);

  let isOpenFlag = false;
  let currentView: OverworldCombatView | null = null;
  let lastEventSeq = -1;
  let latestAnchors: Record<string, UnitScreenAnchor> = {};

  let dockMode: DockMode = 'MAIN';
  let pendingAction: PendingAction | null = null;
  let boostLevel = 0;

  let isPlaying = false;
  let playbackEvents: JrpgBattleEvent[] = [];
  let playbackIndex = 0;
  let playbackTimer: number | null = null;
  let speedMul: 1 | 2 = 1;
  let endSfxPlayed = false;
  let levelUpSfxPlayed = false;

  interface PodRef {
    el: HTMLDivElement;
    floatLayer: HTMLDivElement;
    card?: HTMLDivElement;
    isEnemy: boolean;
  }
  const unitPods = new Map<string, PodRef>();

  const clearPlaybackTimer = () => {
    if (playbackTimer !== null) {
      window.clearTimeout(playbackTimer);
      playbackTimer = null;
    }
  };

  const setOpen = (next: boolean) => {
    if (isOpenFlag === next) return;
    isOpenFlag = next;
    root.style.display = next ? 'block' : 'none';
    callbacks.onVisibilityChange?.(next);
  };

  const getActiveAlly = (state: JrpgBattleState): JrpgAllyUnit | null => {
    if (state.status !== 'ONGOING') return null;
    const found = state.allies.find((a) => a.id === state.activeUnitId && !a.defeated);
    return found ?? null;
  };

  const getMaxBoostFor = (ally: JrpgAllyUnit | null): number => {
    if (!ally) return 0;
    return Math.max(0, Math.min(JRPG_MAX_BOOST, ally.bp));
  };

  const spawnFloatCallout = (
    unitId: string,
    text: string,
    tone: 'damage' | 'weak' | 'break' | 'heal' | 'status' | 'charge',
  ) => {
    const pod = unitPods.get(unitId);
    if (!pod) return;
    const tag = document.createElement('div');
    tag.className = `ow-float-tag jrpg-float is-${tone}`;
    tag.textContent = text;
    pod.floatLayer.appendChild(tag);
    window.setTimeout(() => {
      tag.remove();
    }, 820);
  };

  const positionPods = () => {
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;
    for (const [unitId, pod] of unitPods.entries()) {
      const anchor = latestAnchors[unitId];
      if (!anchor || !anchor.visible) {
        pod.el.style.opacity = '0';
        continue;
      }
      const x = clamp(anchor.headX, pod.isEnemy ? 74 : 50, Math.max(74, vw - (pod.isEnemy ? 74 : 50)));
      const y = clamp(anchor.headY - (pod.isEnemy ? 18 : 6), 88, Math.max(120, vh - 270));
      pod.el.style.opacity = '1';
      pod.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  };

  const ensureUnitPods = (state: JrpgBattleState) => {
    const expectedIds = new Set<string>([
      ...state.allies.map((a) => a.id),
      ...state.enemies.map((e) => e.id),
    ]);
    let mismatch = expectedIds.size !== unitPods.size;
    if (!mismatch) {
      for (const id of expectedIds) {
        if (!unitPods.has(id)) {
          mismatch = true;
          break;
        }
      }
    }
    if (!mismatch) return;

    anchorsLayer.innerHTML = '';
    unitPods.clear();

    for (const ally of state.allies) {
      const el = document.createElement('div');
      el.className = 'ow-unit-pod jrpg-ally-anchor';
      const floatLayer = document.createElement('div');
      floatLayer.className = 'ow-float-layer';
      el.appendChild(floatLayer);
      anchorsLayer.appendChild(el);
      unitPods.set(ally.id, { el, floatLayer, isEnemy: false });
    }

    for (const enemy of state.enemies) {
      const el = document.createElement('div');
      el.className = 'ow-unit-pod jrpg-enemy-pod';
      const floatLayer = document.createElement('div');
      floatLayer.className = 'ow-float-layer';
      const card = document.createElement('div');
      card.className = 'jrpg-enemy-card';
      card.addEventListener('click', () => {
        if (isPlaying || !currentView) return;
        const liveEnemy = currentView.state.enemies.find((x) => x.id === enemy.id);
        if (!liveEnemy || liveEnemy.defeated) return;
        if (dockMode === 'TARGET_ENEMY' && pendingAction) {
          commitPendingOnTarget(enemy.id);
        } else {
          const activeAlly = getActiveAlly(currentView.state);
          if (activeAlly && dockMode === 'MAIN') {
            callbacks.onSfx?.('ui_click');
            const clamped = Math.min(boostLevel, getMaxBoostFor(activeAlly));
            boostLevel = 0;
            callbacks.onSubmitCommand({
              type: 'ATTACK',
              targetId: enemy.id,
              boost: clamped,
            });
          }
        }
      });
      el.append(floatLayer, card);
      anchorsLayer.appendChild(el);
      unitPods.set(enemy.id, { el, floatLayer, card, isEnemy: true });
    }
  };

  const renderEnemyCards = (state: JrpgBattleState) => {
    const targetingEnemy = !isPlaying && dockMode === 'TARGET_ENEMY';
    for (const enemy of state.enemies) {
      const pod = unitPods.get(enemy.id);
      if (!pod || !pod.card) continue;
      pod.el.classList.toggle('is-defeated', enemy.defeated);
      pod.card.className = `jrpg-enemy-card${enemy.broken ? ' is-broken' : ''}${enemy.charging ? ' is-charging' : ''}${targetingEnemy && !enemy.defeated ? ' is-targetable' : ''}`;
      pod.card.innerHTML = '';

      const head = document.createElement('div');
      head.className = 'jrpg-enemy-head';
      const nameEl = document.createElement('span');
      nameEl.className = 'jrpg-enemy-name';
      nameEl.textContent = enemy.name;

      const shieldBadge = document.createElement('span');
      shieldBadge.className = `jrpg-shield-badge${enemy.broken ? ' is-broken' : ''}`;
      shieldBadge.textContent = enemy.broken ? 'BREAK!' : `🛡 ${enemy.shields}`;
      head.append(nameEl, shieldBadge);
      pod.card.appendChild(head);

      if (enemy.charging && !enemy.defeated) {
        const ch = document.createElement('div');
        ch.className = 'jrpg-charge-pill';
        ch.textContent = '⚡ 高压蓄力';
        pod.card.appendChild(ch);
      }

      const hpTrack = document.createElement('div');
      hpTrack.className = 'ow-hp-track';
      const hpFill = document.createElement('div');
      const pct = enemy.maxHp > 0 ? clamp((enemy.hp / enemy.maxHp) * 100, 0, 100) : 0;
      hpFill.className = `ow-hp-fill is-enemy${pct <= 28 ? ' is-low' : ''}`;
      hpFill.style.width = `${pct.toFixed(1)}%`;
      hpTrack.appendChild(hpFill);
      pod.card.appendChild(hpTrack);

      const foot = document.createElement('div');
      foot.className = 'jrpg-enemy-foot';
      const hpText = document.createElement('span');
      hpText.className = 'ow-hp-text';
      hpText.textContent = enemy.defeated ? '已击败' : `${enemy.hp}/${enemy.maxHp}`;

      const weakRow = document.createElement('div');
      weakRow.className = 'jrpg-weak-row';
      for (const elTag of enemy.weaknesses) {
        const em = RPG_ELEMENT_META[elTag];
        const tag = document.createElement('span');
        tag.className = `rpg-elem-badge jrpg-weak-tag ${em.cssClass}`;
        tag.textContent = em.shortLabel;
        weakRow.appendChild(tag);
      }
      foot.append(hpText, weakRow);
      pod.card.appendChild(foot);

      const statusBits: string[] = [];
      if (enemy.defDownTurns > 0) statusBits.push(`破甲${enemy.defDownTurns}`);
      if (enemy.defUpTurns > 0) statusBits.push(`硬化${enemy.defUpTurns}`);
      if (enemy.atkDownTurns > 0) statusBits.push(`烟雾${enemy.atkDownTurns}`);
      if (statusBits.length > 0 && !enemy.defeated) {
        const stRow = document.createElement('div');
        stRow.className = 'jrpg-status-row';
        for (const s of statusBits) {
          const sp = document.createElement('span');
          sp.className = 'jrpg-status-chip';
          sp.textContent = s;
          stRow.appendChild(sp);
        }
        pod.card.appendChild(stRow);
      }
    }
  };

  const getUnitShortName = (state: JrpgBattleState, id: string): string => {
    const a = state.allies.find((x) => x.id === id);
    if (a) return a.name;
    const e = state.enemies.find((x) => x.id === id);
    return e ? e.name.slice(0, 4) : id;
  };

  const renderTopBar = (state: JrpgBattleState) => {
    roundPill.textContent =
      state.status === 'ONGOING'
        ? `R${state.round}`
        : state.status === 'VICTORY'
          ? '胜利'
          : state.status === 'DEFEAT'
            ? '受挫'
            : '撤退';

    turnOrderStrip.innerHTML = '';
    if (state.status === 'ONGOING') {
      const remaining = state.turnOrder.slice(state.turnCursor, state.turnCursor + 5);
      remaining.forEach((uid, idx) => {
        const isAlly = state.allies.some((a) => a.id === uid);
        const chip = document.createElement('span');
        chip.className = `jrpg-order-chip${isAlly ? ' is-ally' : ' is-enemy'}${idx === 0 ? ' is-now' : ''}`;
        chip.textContent = getUnitShortName(state, uid);
        turnOrderStrip.appendChild(chip);
      });
    }

    const badges = currentView?.activeBuffBadges ?? [];
    buffStrip.innerHTML = '';
    if (badges.length > 0 && state.status === 'ONGOING' && !isPlaying) {
      buffStrip.style.display = 'flex';
      for (const b of badges.slice(0, 3)) {
        const chip = document.createElement('span');
        chip.className = 'ow-buff-badge';
        chip.textContent = `✦ ${b}`;
        buffStrip.appendChild(chip);
      }
    } else {
      buffStrip.style.display = 'none';
    }

    speedBtn.textContent = `${speedMul}×`;
    skipBtn.style.display = isPlaying ? 'inline-flex' : 'none';
    playbackCtrls.style.display = 'flex';

    bannerSlot.innerHTML = '';
    if (isPlaying) {
      const ev = playbackEvents[playbackIndex];
      if (ev && 'label' in ev && ev.label) {
        const banner = document.createElement('div');
        banner.className = `ow-clash-banner jrpg-event-banner is-${ev.type.toLowerCase()}`;
        banner.textContent = ev.label;
        bannerSlot.appendChild(banner);
      }
    }
  };

  const commitPendingOnTarget = (targetId: string) => {
    if (!pendingAction) return;
    callbacks.onSfx?.('ui_click');
    const action = pendingAction;
    pendingAction = null;
    dockMode = 'MAIN';
    boostLevel = 0;

    if (action.kind === 'ATTACK') {
      callbacks.onSubmitCommand({
        type: 'ATTACK',
        targetId,
        boost: action.boost,
      });
    } else if (action.kind === 'SKILL') {
      callbacks.onSubmitCommand({
        type: 'SKILL',
        skillId: action.skill.id,
        targetId,
        boost: action.boost,
      });
    } else if (action.kind === 'ITEM') {
      callbacks.onSubmitCommand({
        type: 'ITEM',
        itemId: action.itemId,
        targetId,
      });
    }
  };

  const renderAllyRow = (state: JrpgBattleState, activeAlly: JrpgAllyUnit | null): HTMLElement => {
    const row = document.createElement('div');
    row.className = 'jrpg-ally-row';
    const targetingAlly = !isPlaying && dockMode === 'TARGET_ALLY';

    for (const ally of state.allies) {
      const isActive = !isPlaying && activeAlly?.id === ally.id;
      const canTargetDefeated =
        pendingAction?.kind === 'ITEM' && pendingAction.itemId === 'HERB_BANDAGE';
      const targetable = targetingAlly && (!ally.defeated || canTargetDefeated);

      const card = document.createElement('div');
      card.className = `jrpg-ally-card${isActive ? ' is-active' : ''}${ally.defeated ? ' is-defeated' : ''}${targetable ? ' is-targetable' : ''}`;
      if (targetable) {
        card.addEventListener('click', () => commitPendingOnTarget(ally.id));
      }

      const head = document.createElement('div');
      head.className = 'jrpg-ally-head';
      const nameEl = document.createElement('span');
      nameEl.className = 'jrpg-ally-name';
      nameEl.textContent = `${ally.name}`;
      const bpPips = document.createElement('div');
      bpPips.className = 'jrpg-bp-pips';
      const spendPreview = isActive ? Math.min(boostLevel, ally.bp) : 0;
      for (let i = 0; i < ally.maxBp; i++) {
        const pip = document.createElement('span');
        const filled = i < ally.bp;
        const spending = filled && i >= ally.bp - spendPreview;
        pip.className = `jrpg-bp-pip${filled ? ' is-filled' : ''}${spending ? ' is-spending' : ''}`;
        bpPips.appendChild(pip);
      }
      head.append(nameEl, bpPips);

      const hpLine = document.createElement('div');
      hpLine.className = 'jrpg-vital-line';
      hpLine.innerHTML = `<span class="jrpg-vital-k">HP</span><span class="jrpg-vital-v">${ally.hp}/${ally.maxHp}</span>`;
      const hpTrack = document.createElement('div');
      hpTrack.className = 'ow-hp-track';
      const hpFill = document.createElement('div');
      const hpPct = ally.maxHp > 0 ? clamp((ally.hp / ally.maxHp) * 100, 0, 100) : 0;
      hpFill.className = `ow-hp-fill is-ally${hpPct <= 30 ? ' is-low' : ''}`;
      hpFill.style.width = `${hpPct.toFixed(1)}%`;
      hpTrack.appendChild(hpFill);

      const spLine = document.createElement('div');
      spLine.className = 'jrpg-vital-line';
      spLine.innerHTML = `<span class="jrpg-vital-k">SP</span><span class="jrpg-vital-v">${ally.sp}/${ally.maxSp}</span>`;
      const spTrack = document.createElement('div');
      spTrack.className = 'jrpg-sp-track';
      const spFill = document.createElement('div');
      const spPct = ally.maxSp > 0 ? clamp((ally.sp / ally.maxSp) * 100, 0, 100) : 0;
      spFill.className = 'jrpg-sp-fill';
      spFill.style.width = `${spPct.toFixed(1)}%`;
      spTrack.appendChild(spFill);

      card.append(head, hpLine, hpTrack, spLine, spTrack);

      const pills: string[] = [];
      if (ally.defending) pills.push('防');
      if (ally.guardStanceTurns > 0) pills.push(`护${ally.guardStanceTurns}`);
      if (ally.atkUpTurns > 0) pills.push(`攻+${ally.atkUpTurns}`);
      if (ally.priorityNextRound) pills.push('先');
      if (pills.length > 0) {
        const stRow = document.createElement('div');
        stRow.className = 'jrpg-status-row';
        for (const p of pills) {
          const sp = document.createElement('span');
          sp.className = 'jrpg-status-chip is-ally';
          sp.textContent = p;
          stRow.appendChild(sp);
        }
        card.appendChild(stRow);
      }

      row.appendChild(card);
    }
    return row;
  };

  const renderBottomDock = (state: JrpgBattleState) => {
    bottomDock.innerHTML = '';

    if (state.status !== 'ONGOING' && !isPlaying) {
      if (state.status === 'VICTORY') {
        const reward = currentView?.victoryReward ?? null;
        const expGained = reward ? reward.expGained : state.lootPreview.expGained;
        const goldGained = reward ? reward.goldGained : state.lootPreview.goldGained;
        const materialLabels =
          reward && reward.materialLabels.length > 0
            ? reward.materialLabels
            : state.lootPreview.items;
        const levelUps = reward?.levelUps ?? [];

        const strip = document.createElement('div');
        strip.className = 'ow-settlement-bar is-victory jrpg-victory-card';

        const head = document.createElement('div');
        head.className = 'jrpg-victory-head';
        const title = document.createElement('div');
        title.className = 'ow-settlement-title';
        title.textContent = '战斗胜利';
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'ow-btn is-primary';
        closeBtn.textContent = '返回探索';
        closeBtn.addEventListener('click', () => {
          callbacks.onSfx?.('ui_click');
          callbacks.onClose();
        });
        head.append(title, closeBtn);
        strip.appendChild(head);

        const lootRow = document.createElement('div');
        lootRow.className = 'jrpg-loot-row';

        const expChip = document.createElement('span');
        expChip.className = 'jrpg-loot-chip is-exp';
        expChip.textContent = `EXP +${expGained}`;
        lootRow.appendChild(expChip);

        const goldChip = document.createElement('span');
        goldChip.className = 'jrpg-loot-chip is-gold';
        goldChip.textContent = `🪙 +${goldGained} G`;
        lootRow.appendChild(goldChip);

        for (const label of materialLabels) {
          const matChip = document.createElement('span');
          matChip.className = 'jrpg-loot-chip is-mat';
          matChip.textContent = `✦ ${label}`;
          lootRow.appendChild(matChip);
        }
        strip.appendChild(lootRow);

        if (levelUps.length > 0) {
          const lvList = document.createElement('div');
          lvList.className = 'jrpg-levelup-list';
          for (const lv of levelUps) {
            const banner = document.createElement('div');
            banner.className = 'jrpg-levelup-banner';
            banner.textContent =
              lv.unlockedSkillNames.length > 0
                ? `🎉 ${lv.charName} Lv.${lv.fromLevel} → Lv.${lv.toLevel}！解锁新技能：${lv.unlockedSkillNames.join('、')}`
                : `🎉 ${lv.charName} Lv.${lv.fromLevel} → Lv.${lv.toLevel}！属性提升且 HP / SP 已回满`;
            lvList.appendChild(banner);
          }
          strip.appendChild(lvList);
        }

        const note = document.createElement('div');
        note.className = 'ow-settlement-desc';
        note.textContent = '战利品与状态已自动存档（返回晴昼河镇或北旧城自动休整）。';
        strip.appendChild(note);

        bottomDock.appendChild(strip);
        return;
      }

      const strip = document.createElement('div');
      strip.className = `ow-settlement-bar is-${state.status.toLowerCase()}`;

      const col = document.createElement('div');
      col.className = 'ow-settlement-text';
      const title = document.createElement('div');
      title.className = 'ow-settlement-title';
      title.textContent = state.status === 'DEFEAT' ? '暂时受挫' : '已安全撤退';
      const desc = document.createElement('div');
      desc.className = 'ow-settlement-desc';
      desc.textContent = '已以保底 1 HP 脱离战斗（2.5 秒免战保护）。';
      col.append(title, desc);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'ow-btn is-primary';
      closeBtn.textContent = '返回探索';
      closeBtn.addEventListener('click', () => {
        callbacks.onSfx?.('ui_click');
        callbacks.onClose();
      });

      strip.append(col, closeBtn);
      bottomDock.appendChild(strip);
      return;
    }

    const activeAlly = getActiveAlly(state);
    const card = document.createElement('div');
    card.className = 'ow-dock-card jrpg-dock-card';
    card.appendChild(renderAllyRow(state, activeAlly));

    if (isPlaying || !activeAlly) {
      const waitEl = document.createElement('div');
      waitEl.className = 'ow-playback-status';
      waitEl.textContent = isPlaying
        ? `演出回放 ${playbackIndex + 1}/${playbackEvents.length} · 右上角可切换 ${speedMul === 1 ? '2×' : '1×'} 或跳过`
        : '敌方行动中…';
      card.appendChild(waitEl);
      bottomDock.appendChild(card);
      return;
    }

    const maxBoost = getMaxBoostFor(activeAlly);
    boostLevel = clamp(boostLevel, 0, maxBoost);

    // BP Boost bar
    const boostBar = document.createElement('div');
    boostBar.className = 'jrpg-boost-bar';
    const minusBtn = document.createElement('button');
    minusBtn.type = 'button';
    minusBtn.className = 'jrpg-boost-step';
    minusBtn.textContent = '−';
    minusBtn.disabled = boostLevel <= 0;
    minusBtn.addEventListener('click', () => {
      callbacks.onSfx?.('ui_click');
      boostLevel = Math.max(0, boostLevel - 1);
      renderAll();
    });

    const boostText = document.createElement('div');
    boostText.className = 'jrpg-boost-text';
    const boostTitle = document.createElement('span');
    boostTitle.className = `jrpg-boost-title${boostLevel > 0 ? ' is-lit' : ''}`;
    boostTitle.textContent = `蓄力 BP ×${boostLevel}`;
    const boostHint = document.createElement('span');
    boostHint.className = 'jrpg-boost-hint';
    boostHint.textContent =
      boostLevel === 0
        ? '未蓄力下回合 +1 BP'
        : `普攻 ${1 + boostLevel} 连击 / 技能 +${Math.round(boostLevel * 35)}%`;
    boostText.append(boostTitle, boostHint);

    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'jrpg-boost-step is-plus';
    plusBtn.textContent = '+';
    plusBtn.disabled = boostLevel >= maxBoost;
    plusBtn.addEventListener('click', () => {
      callbacks.onSfx?.('ui_click');
      boostLevel = Math.min(maxBoost, boostLevel + 1);
      renderAll();
    });

    boostBar.append(minusBtn, boostText, plusBtn);
    card.appendChild(boostBar);

    const aliveEnemies = state.enemies.filter((e) => !e.defeated);

    if (dockMode === 'MAIN') {
      const cmdGrid = document.createElement('div');
      cmdGrid.className = 'jrpg-cmd-grid';

      const makeCmdBtn = (
        label: string,
        sub: string,
        cls: string,
        onClick: () => void,
      ) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `jrpg-cmd-btn ${cls}`;
        b.innerHTML = `<span class="jrpg-cmd-main">${label}</span><span class="jrpg-cmd-sub">${sub}</span>`;
        b.addEventListener('click', onClick);
        return b;
      };

      const basicMeta = RPG_ELEMENT_META[activeAlly.basicElement];
      cmdGrid.appendChild(
        makeCmdBtn('普攻', `${basicMeta.shortLabel} ×${1 + boostLevel}`, 'is-attack', () => {
          callbacks.onSfx?.('ui_click');
          if (aliveEnemies.length === 1) {
            const target = aliveEnemies[0];
            const spent = boostLevel;
            boostLevel = 0;
            callbacks.onSubmitCommand({ type: 'ATTACK', targetId: target.id, boost: spent });
          } else {
            pendingAction = { kind: 'ATTACK', boost: boostLevel };
            dockMode = 'TARGET_ENEMY';
            renderAll();
          }
        }),
      );
      cmdGrid.appendChild(
        makeCmdBtn('技能', `${activeAlly.skills.length}招`, 'is-skill', () => {
          callbacks.onSfx?.('ui_click');
          dockMode = 'SKILLS';
          renderAll();
        }),
      );
      const totalItems = CONSUMABLE_ORDER.reduce(
        (sum, id) => sum + (state.consumables[id] ?? 0),
        0,
      );
      cmdGrid.appendChild(
        makeCmdBtn('道具', `${totalItems}件`, 'is-item', () => {
          callbacks.onSfx?.('ui_click');
          dockMode = 'ITEMS';
          renderAll();
        }),
      );
      cmdGrid.appendChild(
        makeCmdBtn('防御', '减伤/先手', 'is-defend', () => {
          callbacks.onSfx?.('ui_click');
          boostLevel = 0;
          callbacks.onSubmitCommand({ type: 'DEFEND' });
        }),
      );
      cmdGrid.appendChild(
        makeCmdBtn('撤退', '安全脱离', 'is-retreat', () => {
          callbacks.onSfx?.('combat_retreat');
          boostLevel = 0;
          callbacks.onRetreat();
        }),
      );

      card.appendChild(cmdGrid);
    } else if (dockMode === 'SKILLS') {
      const subHead = document.createElement('div');
      subHead.className = 'jrpg-sub-head';
      subHead.innerHTML = `<span>${activeAlly.name} · 选择技能</span>`;
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'jrpg-back-btn';
      backBtn.textContent = '返回';
      backBtn.addEventListener('click', () => {
        callbacks.onSfx?.('ui_click');
        dockMode = 'MAIN';
        renderAll();
      });
      subHead.appendChild(backBtn);
      card.appendChild(subHead);

      const list = document.createElement('div');
      list.className = 'jrpg-sub-grid';
      for (const skill of activeAlly.skills) {
        const em = RPG_ELEMENT_META[skill.element];
        const canAfford = activeAlly.sp >= skill.spCost;
        const hitsWeak =
          skill.element !== 'SUPPORT' &&
          aliveEnemies.some((e) => e.weaknesses.includes(skill.element));

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = !canAfford;
        btn.className = `jrpg-sub-card${hitsWeak ? ' is-weak-match' : ''}${!canAfford ? ' is-disabled' : ''}`;

        const top = document.createElement('div');
        top.className = 'jrpg-sub-card-top';
        top.innerHTML = `<span class="rpg-elem-badge ${em.cssClass}">${em.shortLabel}</span><span class="jrpg-sub-name">${skill.name}</span><span class="jrpg-sub-cost">SP ${skill.spCost}</span>`;
        const meta = document.createElement('div');
        meta.className = 'jrpg-sub-meta';
        meta.textContent = `${RPG_TARGET_SCOPE_LABELS[skill.targetScope]} · ${skill.hitCount}段${hitsWeak ? ' · 克制!' : ''}`;
        const desc = document.createElement('div');
        desc.className = 'jrpg-sub-desc';
        desc.textContent = skill.description;
        btn.append(top, meta, desc);

        btn.addEventListener('click', () => {
          callbacks.onSfx?.('ui_click');
          const spent = boostLevel;
          if (skill.targetScope === 'SINGLE_ENEMY') {
            if (aliveEnemies.length === 1) {
              boostLevel = 0;
              dockMode = 'MAIN';
              callbacks.onSubmitCommand({
                type: 'SKILL',
                skillId: skill.id,
                targetId: aliveEnemies[0].id,
                boost: spent,
              });
            } else {
              pendingAction = { kind: 'SKILL', skill, boost: spent };
              dockMode = 'TARGET_ENEMY';
              renderAll();
            }
          } else if (skill.targetScope === 'SINGLE_ALLY') {
            pendingAction = { kind: 'SKILL', skill, boost: spent };
            dockMode = 'TARGET_ALLY';
            renderAll();
          } else {
            boostLevel = 0;
            dockMode = 'MAIN';
            callbacks.onSubmitCommand({
              type: 'SKILL',
              skillId: skill.id,
              boost: spent,
            });
          }
        });
        list.appendChild(btn);
      }
      card.appendChild(list);
    } else if (dockMode === 'ITEMS') {
      const subHead = document.createElement('div');
      subHead.className = 'jrpg-sub-head';
      subHead.innerHTML = '<span>选择随身道具</span>';
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'jrpg-back-btn';
      backBtn.textContent = '返回';
      backBtn.addEventListener('click', () => {
        callbacks.onSfx?.('ui_click');
        dockMode = 'MAIN';
        renderAll();
      });
      subHead.appendChild(backBtn);
      card.appendChild(subHead);

      const list = document.createElement('div');
      list.className = 'jrpg-sub-grid';
      for (const itemId of CONSUMABLE_ORDER) {
        const meta = JRPG_ITEM_META[itemId];
        const qty = state.consumables[itemId] ?? 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = qty <= 0;
        btn.className = `jrpg-sub-card${qty <= 0 ? ' is-disabled' : ''}`;
        btn.innerHTML = `<div class="jrpg-sub-card-top"><span class="jrpg-sub-name">${meta.name}</span><span class="jrpg-sub-cost">×${qty}</span></div><div class="jrpg-sub-desc">${meta.description}</div>`;
        btn.addEventListener('click', () => {
          callbacks.onSfx?.('ui_click');
          if (meta.needsAllyTarget) {
            pendingAction = { kind: 'ITEM', itemId };
            dockMode = 'TARGET_ALLY';
            renderAll();
          } else {
            dockMode = 'MAIN';
            boostLevel = 0;
            callbacks.onSubmitCommand({ type: 'ITEM', itemId });
          }
        });
        list.appendChild(btn);
      }
      card.appendChild(list);
    } else if (dockMode === 'TARGET_ENEMY') {
      const subHead = document.createElement('div');
      subHead.className = 'jrpg-sub-head';
      subHead.innerHTML = '<span>选择目标敌人（也可点头顶卡片）</span>';
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'jrpg-back-btn';
      backBtn.textContent = '返回';
      backBtn.addEventListener('click', () => {
        callbacks.onSfx?.('ui_click');
        pendingAction = null;
        dockMode = 'MAIN';
        renderAll();
      });
      subHead.appendChild(backBtn);
      card.appendChild(subHead);

      const list = document.createElement('div');
      list.className = 'jrpg-target-row';
      for (const e of aliveEnemies) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ow-btn is-primary';
        b.textContent = `${e.name} (🛡${e.broken ? '破' : e.shields})`;
        b.addEventListener('click', () => commitPendingOnTarget(e.id));
        list.appendChild(b);
      }
      card.appendChild(list);
    } else if (dockMode === 'TARGET_ALLY') {
      const subHead = document.createElement('div');
      subHead.className = 'jrpg-sub-head';
      subHead.innerHTML = '<span>选择友方目标</span>';
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'jrpg-back-btn';
      backBtn.textContent = '返回';
      backBtn.addEventListener('click', () => {
        callbacks.onSfx?.('ui_click');
        pendingAction = null;
        dockMode = 'MAIN';
        renderAll();
      });
      subHead.appendChild(backBtn);
      card.appendChild(subHead);

      const canRevive =
        pendingAction?.kind === 'ITEM' && pendingAction.itemId === 'HERB_BANDAGE';
      const list = document.createElement('div');
      list.className = 'jrpg-target-row';
      for (const a of state.allies) {
        if (a.defeated && !canRevive) continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ow-btn is-accent';
        b.textContent = `${a.name} (${a.hp}/${a.maxHp})`;
        b.addEventListener('click', () => commitPendingOnTarget(a.id));
        list.appendChild(b);
      }
      card.appendChild(list);
    }

    bottomDock.appendChild(card);
  };

  const emitFormationHighlights = (state: JrpgBattleState) => {
    if (isPlaying || state.status !== 'ONGOING') {
      callbacks.onPlaybackCue?.({ kind: 'highlight', unitIds: [] });
      return;
    }
    const ids: string[] = [];
    if (state.activeUnitId) ids.push(state.activeUnitId);
    callbacks.onPlaybackCue?.({ kind: 'highlight', unitIds: ids });
  };

  const renderAll = () => {
    if (!currentView) return;
    const state = currentView.state;
    ensureUnitPods(state);
    renderEnemyCards(state);
    renderTopBar(state);
    renderBottomDock(state);
    positionPods();
    emitFormationHighlights(state);
  };

  const finishPlayback = () => {
    clearPlaybackTimer();
    isPlaying = false;
    playbackEvents = [];
    playbackIndex = 0;
    if (!currentView) return;
    if (!endSfxPlayed && currentView.state.status !== 'ONGOING') {
      endSfxPlayed = true;
      callbacks.onSfx?.(
        currentView.state.status === 'VICTORY' ? 'combat_victory' : 'combat_retreat',
      );
      if (
        currentView.state.status === 'VICTORY' &&
        !levelUpSfxPlayed &&
        (currentView.victoryReward?.levelUps.length ?? 0) > 0
      ) {
        levelUpSfxPlayed = true;
        callbacks.onSfx?.('chest_open', 260);
      }
    }
    for (const u of [...currentView.state.allies, ...currentView.state.enemies]) {
      if (u.defeated) {
        callbacks.onPlaybackCue?.({ kind: 'defeat', unitId: u.id });
      }
    }
    dockMode = 'MAIN';
    pendingAction = null;
    renderAll();
  };

  const playCurrentEvent = () => {
    const ev = playbackEvents[playbackIndex];
    if (!ev || !currentView) {
      finishPlayback();
      return;
    }

    if (ev.type === 'ACTION_CAST' && ev.targetId) {
      callbacks.onPlaybackCue?.({ kind: 'lunge', attackerId: ev.unitId, targetId: ev.targetId });
    } else if (ev.type === 'WEAKNESS_HIT') {
      callbacks.onSfx?.('clash_hit');
      spawnFloatCallout(ev.targetId, `弱点 盾${ev.shieldsAfter}`, 'weak');
    } else if (ev.type === 'SHIELD_BREAK') {
      callbacks.onSfx?.('segment_shatter');
      callbacks.onPlaybackCue?.({ kind: 'recoil', unitId: ev.targetId });
      spawnFloatCallout(ev.targetId, ev.interruptedCharge ? 'BREAK! 打断!' : 'BREAK!', 'break');
    } else if (ev.type === 'HIT') {
      callbacks.onSfx?.('damage_hit');
      callbacks.onPlaybackCue?.({ kind: 'recoil', unitId: ev.targetId });
      spawnFloatCallout(
        ev.targetId,
        ev.isBroken ? `-${ev.amount}!` : `-${ev.amount}`,
        ev.isBroken ? 'break' : ev.isWeakness ? 'weak' : 'damage',
      );
    } else if (ev.type === 'HEAL') {
      callbacks.onSfx?.('tuning_craft');
      spawnFloatCallout(ev.targetId, ev.label, 'heal');
    } else if (ev.type === 'STATUS_APPLY') {
      spawnFloatCallout(ev.targetId, ev.label, 'status');
    } else if (ev.type === 'ENEMY_CHARGE') {
      callbacks.onSfx?.('clash_hit');
      spawnFloatCallout(ev.unitId, '⚡蓄力!', 'charge');
    } else if (ev.type === 'UNIT_DEFEATED') {
      callbacks.onPlaybackCue?.({ kind: 'defeat', unitId: ev.targetId });
    } else if (ev.type === 'BATTLE_END' && !endSfxPlayed) {
      endSfxPlayed = true;
      callbacks.onSfx?.(ev.outcome === 'VICTORY' ? 'combat_victory' : 'combat_retreat');
      if (
        ev.outcome === 'VICTORY' &&
        !levelUpSfxPlayed &&
        (currentView.victoryReward?.levelUps.length ?? 0) > 0
      ) {
        levelUpSfxPlayed = true;
        callbacks.onSfx?.('chest_open', 260);
      }
    }

    renderAll();

    playbackTimer = window.setTimeout(() => {
      playbackTimer = null;
      playbackIndex += 1;
      if (playbackIndex >= playbackEvents.length) {
        finishPlayback();
      } else {
        playCurrentEvent();
      }
    }, Math.max(120, Math.round(eventDurationMs(ev) / speedMul)));
  };

  const onSpeedClick = () => {
    callbacks.onSfx?.('ui_click');
    speedMul = speedMul === 1 ? 2 : 1;
    speedBtn.textContent = `${speedMul}×`;
  };
  const onSkipClick = () => {
    if (!isPlaying) return;
    callbacks.onSfx?.('ui_click');
    finishPlayback();
  };
  speedBtn.addEventListener('click', onSpeedClick);
  skipBtn.addEventListener('click', onSkipClick);

  const render = (view: OverworldCombatView | null) => {
    if (!view) {
      clearPlaybackTimer();
      isPlaying = false;
      playbackEvents = [];
      playbackIndex = 0;
      endSfxPlayed = false;
      levelUpSfxPlayed = false;
      lastEventSeq = -1;
      currentView = null;
      dockMode = 'MAIN';
      pendingAction = null;
      boostLevel = 0;
      unitPods.clear();
      anchorsLayer.innerHTML = '';
      bannerSlot.innerHTML = '';
      bottomDock.innerHTML = '';
      setOpen(false);
      return;
    }

    const isFreshSeq = view.eventSeq !== lastEventSeq;
    lastEventSeq = view.eventSeq;
    currentView = view;
    setOpen(true);

    if (
      isFreshSeq &&
      view.latestEvents.length > 0 &&
      !(view.state.status === 'RETREATED' && view.latestEvents.length === 1)
    ) {
      clearPlaybackTimer();
      playbackEvents = view.latestEvents;
      playbackIndex = 0;
      isPlaying = true;
      endSfxPlayed = false;
      levelUpSfxPlayed = false;
      dockMode = 'MAIN';
      pendingAction = null;
      playCurrentEvent();
      return;
    }

    clearPlaybackTimer();
    isPlaying = false;
    dockMode = 'MAIN';
    pendingAction = null;
    renderAll();
  };

  return {
    render,
    updateAnchors(anchors: Record<string, UnitScreenAnchor>) {
      latestAnchors = anchors;
      if (isOpenFlag) {
        positionPods();
      }
    },
    isOpen: () => isOpenFlag,
    close() {
      render(null);
    },
    dispose() {
      clearPlaybackTimer();
      speedBtn.removeEventListener('click', onSpeedClick);
      skipBtn.removeEventListener('click', onSkipClick);
      root.remove();
    },
  };
}
