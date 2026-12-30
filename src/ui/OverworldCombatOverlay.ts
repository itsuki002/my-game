import {
  getMoralePowerBonus,
  type ClashEventLog,
  type OverworldCombatant,
  type OverworldEncounterState,
} from '../logic/OverworldCombat';

export interface OverworldCombatView {
  spawnId: string;
  enemyName: string;
  state: OverworldEncounterState;
  latestEvents: ClashEventLog[];
}

export interface OverworldCombatOverlayCallbacks {
  onStepRound: () => void;
  onRetreat: () => void;
  onClose: () => void;
  onVisibilityChange?: (open: boolean) => void;
}

export interface OverworldCombatOverlayHandle {
  render: (view: OverworldCombatView | null) => void;
  isOpen: () => boolean;
  close: () => void;
  dispose: () => void;
}

function findUnitName(state: OverworldEncounterState, unitId: string): string {
  return (
    state.allies.find((u) => u.id === unitId)?.name ??
    state.enemies.find((u) => u.id === unitId)?.name ??
    unitId
  );
}

function findSkillName(state: OverworldEncounterState, unitId: string, skillId: string): string {
  const unit =
    state.allies.find((u) => u.id === unitId) ?? state.enemies.find((u) => u.id === unitId);
  return unit?.skills.find((s) => s.id === skillId)?.name ?? skillId;
}

function formatEventLine(state: OverworldEncounterState, ev: ClashEventLog): string | null {
  switch (ev.type) {
    case 'ROUND_START':
      return `── 第 ${ev.round} 回合开始 ──`;
    case 'CLASH_STEP': {
      const a = findUnitName(state, ev.attackerId);
      const d = findUnitName(state, ev.defenderId);
      if (ev.result === 'TIE_CANCELLED') {
        return `${a}(${ev.attackerPower}) 与 ${d}(${ev.defenderPower}) 连续平局 3 次，收招抵消`;
      }
      if (ev.result === 'TIE') {
        return `${a}(${ev.attackerPower}) = ${d}(${ev.defenderPower}) 平局重拼 (${ev.consecutiveTies}/3)`;
      }
      const win = ev.result === 'ATTACKER_WIN' ? a : d;
      return `拼点：${a}(${ev.attackerPower}) vs ${d}(${ev.defenderPower}) → ${win}胜`;
    }
    case 'SEGMENT_SHATTER': {
      const t = findUnitName(state, ev.targetId);
      return `碎段：${t} 剩余 ${ev.segmentsAfter} 段`;
    }
    case 'MORALE_SHIFT': {
      if (ev.delta === 0) return null;
      const u = findUnitName(state, ev.unitId);
      const sign = ev.delta > 0 ? `+${ev.delta}` : `${ev.delta}`;
      return `士气：${u} ${sign}（${ev.moraleAfter}）`;
    }
    case 'DAMAGE_HIT': {
      const a = findUnitName(state, ev.attackerId);
      const t = findUnitName(state, ev.targetId);
      const tag = ev.unopposed ? '直击' : '追击';
      const stagger = ev.triggeredStagger ? ' · 失衡!' : '';
      return `${tag}：${a} → ${t} 造成 ${ev.damage} 伤（HP ${ev.hpAfter}）${stagger}`;
    }
    case 'UNIT_DEFEATED':
      return `退场：${ev.unitName} 已被击退`;
    case 'COMBAT_END':
      return ev.status === 'VICTORY'
        ? '战斗胜利！已击退林地敌影'
        : ev.status === 'DEFEAT'
          ? '队伍暂时受挫，撤回林径休整'
          : '已安全撤退（无永久属性损耗）';
  }
}

function buildUnitRow(
  unit: OverworldCombatant,
  intentText?: string,
): HTMLElement {
  const row = document.createElement('div');
  row.className = `ow-unit-card${unit.team === 'ENEMY' ? ' is-enemy' : ' is-ally'}${unit.defeated ? ' is-defeated' : ''}`;

  const top = document.createElement('div');
  top.className = 'ow-unit-top';
  const name = document.createElement('span');
  name.className = 'ow-unit-name';
  name.textContent = unit.name;
  const tags = document.createElement('span');
  tags.className = 'ow-unit-tags';
  if (unit.defeated) {
    tags.textContent = '退场';
  } else if (unit.staggered) {
    tags.textContent = '失衡';
  }
  top.append(name, tags);

  const stats = document.createElement('div');
  stats.className = 'ow-unit-stats';
  const mBonus = getMoralePowerBonus(unit.morale);
  const mSign = mBonus > 0 ? `+${mBonus}` : `${mBonus}`;
  stats.textContent = `HP ${unit.hp}/${unit.maxHp} · 士气 ${unit.morale}（威力${mSign}）`;

  row.append(top, stats);

  if (intentText && !unit.defeated) {
    const intent = document.createElement('div');
    intent.className = 'ow-unit-intent';
    intent.textContent = intentText;
    row.appendChild(intent);
  }
  return row;
}

/**
 * Stage 17A-2 decoupled temporary clash verification overlay (zero backdrop-filter, 390x844 safe).
 * Stage 17B can replace this module directly without touching WildForestState or OverworldCombat.
 */
export function mountOverworldCombatOverlay(
  container: HTMLElement,
  callbacks: OverworldCombatOverlayCallbacks,
): OverworldCombatOverlayHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'ow-combat-backdrop';
  backdrop.style.display = 'none';

  const card = document.createElement('div');
  card.className = 'ow-combat-card';
  backdrop.appendChild(card);
  container.appendChild(backdrop);

  let isModalOpen = false;

  const setOpen = (next: boolean) => {
    if (isModalOpen === next) return;
    isModalOpen = next;
    backdrop.style.display = next ? 'flex' : 'none';
    callbacks.onVisibilityChange?.(next);
  };

  const render = (view: OverworldCombatView | null) => {
    if (!view) {
      card.innerHTML = '';
      setOpen(false);
      return;
    }

    const { state, latestEvents } = view;
    card.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ow-combat-head';
    const title = document.createElement('div');
    title.className = 'ow-combat-title';
    title.textContent = `表世界试战 · ${view.enemyName}`;
    const badge = document.createElement('span');
    badge.className = `ow-combat-badge is-${state.status.toLowerCase()}`;
    badge.textContent =
      state.status === 'ONGOING'
        ? `第 ${state.round} 回合`
        : state.status === 'VICTORY'
          ? '胜利'
          : state.status === 'DEFEAT'
            ? '受挫'
            : '已撤退';
    head.append(title, badge);

    const unitsGrid = document.createElement('div');
    unitsGrid.className = 'ow-combat-sides';

    const allyCol = document.createElement('div');
    allyCol.className = 'ow-combat-col';
    const allyHead = document.createElement('div');
    allyHead.className = 'ow-col-label';
    allyHead.textContent = '我方';
    allyCol.appendChild(allyHead);
    for (const ally of state.allies) {
      const defSkill = ally.skills[0];
      const hint = defSkill ? `默认：${defSkill.name}（${defSkill.segments}段）` : undefined;
      allyCol.appendChild(buildUnitRow(ally, hint));
    }

    const enemyCol = document.createElement('div');
    enemyCol.className = 'ow-combat-col';
    const enemyHead = document.createElement('div');
    enemyHead.className = 'ow-col-label';
    enemyHead.textContent = '敌方意图';
    enemyCol.appendChild(enemyHead);
    for (const enemy of state.enemies) {
      const intent = state.enemyIntents.find((it) => it.enemyId === enemy.id);
      let intentText: string | undefined;
      if (intent && !enemy.defeated) {
        const sk = enemy.skills.find((s) => s.id === intent.skillId);
        const sName = sk?.name ?? findSkillName(state, enemy.id, intent.skillId);
        const seg = sk ? `${sk.segments}段` : '';
        intentText = `意图：${sName} ${seg} → ${findUnitName(state, intent.targetAllyId)}`;
      }
      enemyCol.appendChild(buildUnitRow(enemy, intentText));
    }

    unitsGrid.append(allyCol, enemyCol);

    const logBox = document.createElement('div');
    logBox.className = 'ow-combat-log';
    const logLines = (latestEvents.length > 0 ? latestEvents : state.eventHistory.slice(-10))
      .map((ev) => formatEventLine(state, ev))
      .filter((line): line is string => line !== null);
    if (logLines.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ow-log-line is-muted';
      empty.textContent = '遭遇已就绪：点击下方按钮按默认配对推进首回合，或随时安全撤退。';
      logBox.appendChild(empty);
    } else {
      for (const line of logLines.slice(-12)) {
        const div = document.createElement('div');
        div.className = 'ow-log-line';
        div.textContent = line;
        logBox.appendChild(div);
      }
    }

    const actions = document.createElement('div');
    actions.className = 'ow-combat-actions';
    if (state.status === 'ONGOING') {
      const stepBtn = document.createElement('button');
      stepBtn.type = 'button';
      stepBtn.className = 'tactical-btn tactical-btn-primary';
      stepBtn.textContent = '按默认配对推进一回合';
      stepBtn.addEventListener('click', callbacks.onStepRound);

      const retreatBtn = document.createElement('button');
      retreatBtn.type = 'button';
      retreatBtn.className = 'tactical-btn';
      retreatBtn.textContent = '安全撤退';
      retreatBtn.addEventListener('click', callbacks.onRetreat);

      actions.append(retreatBtn, stepBtn);
    } else {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'tactical-btn tactical-btn-primary';
      closeBtn.textContent = '返回林地';
      closeBtn.addEventListener('click', callbacks.onClose);
      actions.appendChild(closeBtn);
    }

    const note = document.createElement('div');
    note.className = 'ow-combat-note';
    note.textContent = '阶段 17A-2 临时验证卡（阶段 17B 将替换为原地列阵与拼点演出）';

    card.append(head, unitsGrid, logBox, actions, note);
    setOpen(true);
  };

  return {
    render,
    isOpen: () => isModalOpen,
    close: () => render(null),
    dispose() {
      backdrop.remove();
    },
  };
}
