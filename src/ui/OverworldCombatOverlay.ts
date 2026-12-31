import type { SfxKind } from '../logic/AudioState';
import {
  buildClashPlaybackFrames,
  buildFinalDisplaySnapshot,
  previewClashMatchup,
  recommendSmartClashPairs,
  type ClashPlaybackFrame,
  type MatchupRating,
  type PlaybackUnitDisplayState,
} from '../logic/ClashPresentation';
import {
  computeClashPower,
  type ClashEventLog,
  type ClashPair,
  type ClashSkill,
  type ClashSkillKind,
  type OverworldCombatant,
  type OverworldEncounterState,
} from '../logic/OverworldCombat';
import type { UnitScreenAnchor } from '../render/OverworldFormationView';

export interface OverworldCombatView {
  spawnId: string;
  enemyName: string;
  previousState?: OverworldEncounterState;
  state: OverworldEncounterState;
  latestEvents: ClashEventLog[];
  activeBuffBadges?: string[];
}

export type FormationPlaybackCue =
  | { kind: 'lunge'; attackerId: string; targetId: string }
  | { kind: 'recoil'; unitId: string }
  | { kind: 'defeat'; unitId: string }
  | { kind: 'highlight'; unitIds: string[] };

export interface OverworldCombatOverlayCallbacks {
  onSubmitPairs: (pairs: ClashPair[]) => void;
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

const SVG_NS = 'http://www.w3.org/2000/svg';

const KIND_LABEL: Record<ClashSkillKind, string> = {
  STRIKE: '攻',
  GUARD: '防',
  COUNTER: '反',
};

const RATING_COLOR: Record<MatchupRating, string> = {
  ADVANTAGE: '#6ce6a8',
  EVEN: '#f5c86b',
  DISADVANTAGE: '#f47b72',
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function formatMoraleText(morale: number): string {
  if (morale > 0) return `士气 +${morale}`;
  if (morale < 0) return `士气 ${morale}`;
  return '士气 0';
}

function renderDiamondDots(
  parent: HTMLElement,
  total: number,
  remaining: number,
  shattered = false,
): void {
  const wrap = document.createElement('span');
  wrap.className = 'ow-diamonds';
  for (let i = 0; i < total; i++) {
    const dot = document.createElement('span');
    const isIntact = i < remaining;
    dot.className = `ow-diamond${isIntact ? ' is-intact' : ' is-broken'}${!isIntact && shattered ? ' is-shattered' : ''}`;
    dot.textContent = isIntact ? '◆' : '◇';
    wrap.appendChild(dot);
  }
  parent.appendChild(wrap);
}

function createSvgEl<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NS, tag);
}

function buildCurvePath(x1: number, y1: number, x2: number, y2: number, arch = -28): string {
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5 + arch;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function midPointOnQuad(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  arch = -28,
): { x: number; y: number } {
  const cx = (x1 + x2) * 0.5;
  const cy = (y1 + y2) * 0.5 + arch;
  return {
    x: 0.25 * x1 + 0.5 * cx + 0.25 * x2,
    y: 0.25 * y1 + 0.5 * cy + 0.25 * y2,
  };
}

interface UnitPodRefs {
  root: HTMLDivElement;
  intentBtn: HTMLButtonElement | null;
  nameEl: HTMLSpanElement;
  tagEl: HTMLSpanElement;
  hpFillEl: HTMLDivElement;
  hpTextEl: HTMLSpanElement;
  moraleEl: HTMLSpanElement;
  floatLayer: HTMLDivElement;
}

interface SvgLinkRefs {
  group: SVGGElement;
  outline: SVGPathElement;
  stroke: SVGPathElement;
  pillGroup: SVGGElement;
  pillRect: SVGRectElement;
  pillText: SVGTextElement;
  fromId: string;
  toId: string;
  arch: number;
}

function getEnemyIntentSkill(
  state: OverworldEncounterState,
  enemy: OverworldCombatant,
): { skill: ClashSkill; targetAllyId: string } | null {
  if (enemy.defeated) return null;
  const intent = state.enemyIntents.find((it) => it.enemyId === enemy.id);
  if (!intent) return null;
  const skill = enemy.skills.find((s) => s.id === intent.skillId) ?? enemy.skills[0];
  if (!skill) return null;
  return { skill, targetAllyId: intent.targetAllyId };
}

function findUnitDisplay(
  map: Record<string, PlaybackUnitDisplayState>,
  id: string,
  fallback?: string,
): PlaybackUnitDisplayState | null {
  return map[id] ?? (fallback ? map[fallback] ?? null : null);
}

/**
 * Stage 17B in-place overworld formation pairing lines & step-by-step clash playback overlay.
 * Portrait-first (390x844) + desktop friendly. Zero CSS blur filters.
 */
export function mountOverworldCombatOverlay(
  container: HTMLElement,
  callbacks: OverworldCombatOverlayCallbacks,
): OverworldCombatOverlayHandle {
  const root = document.createElement('div');
  root.className = 'ow-stage-root';
  root.style.display = 'none';

  const svg = createSvgEl('svg');
  svg.setAttribute('class', 'ow-clash-svg');
  svg.setAttribute('xmlns', SVG_NS);
  root.appendChild(svg);

  const anchorsLayer = document.createElement('div');
  anchorsLayer.className = 'ow-anchors-layer';
  root.appendChild(anchorsLayer);

  const topBar = document.createElement('div');
  topBar.className = 'ow-top-bar';
  const topLeftCol = document.createElement('div');
  topLeftCol.className = 'ow-top-left-col';
  const topLeftPill = document.createElement('div');
  topLeftPill.className = 'ow-round-pill';
  const buffStrip = document.createElement('div');
  buffStrip.className = 'ow-buff-strip';
  buffStrip.style.display = 'none';
  topLeftCol.append(topLeftPill, buffStrip);

  const clashBannerWrap = document.createElement('div');
  clashBannerWrap.className = 'ow-clash-banner-slot';
  const playbackCtrls = document.createElement('div');
  playbackCtrls.className = 'ow-playback-ctrls';

  const speedBtn = document.createElement('button');
  speedBtn.type = 'button';
  speedBtn.className = 'ow-ctrl-btn';
  speedBtn.textContent = '1×';

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'ow-ctrl-btn is-skip';
  skipBtn.textContent = '跳过';

  playbackCtrls.append(speedBtn, skipBtn);
  topBar.append(topLeftCol, clashBannerWrap, playbackCtrls);
  root.appendChild(topBar);

  const bottomDock = document.createElement('div');
  bottomDock.className = 'ow-bottom-dock';
  root.appendChild(bottomDock);

  container.appendChild(root);

  let isOpenFlag = false;
  let currentView: OverworldCombatView | null = null;
  let selectedAllyId = 'ally-pusher';
  let selectedSkillId: string | null = null;
  let pairsByAlly = new Map<string, ClashPair>();

  let isPlaying = false;
  let playbackFrames: ClashPlaybackFrame[] = [];
  let playbackIndex = 0;
  let playbackTimer: number | null = null;
  let speedMul: 1 | 2 = 1;
  let endSfxPlayedForPlayback = false;
  let lastRoundFingerprint = '';
  let latestAnchors: Record<string, UnitScreenAnchor> = {};
  let displaySnapshot: Record<string, PlaybackUnitDisplayState> = {};

  const unitPods = new Map<string, UnitPodRefs>();
  let svgLinks: SvgLinkRefs[] = [];
  const defeatedSignaled = new Set<string>();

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

  const getAliveAllies = (state: OverworldEncounterState) =>
    state.allies.filter((u) => !u.defeated);

  const getAliveEnemies = (state: OverworldEncounterState) =>
    state.enemies.filter((u) => !u.defeated);

  const ensureValidAllyAndSkill = (state: OverworldEncounterState) => {
    const aliveAllies = getAliveAllies(state);
    if (aliveAllies.length === 0) return;
    let ally = aliveAllies.find((u) => u.id === selectedAllyId);
    if (!ally) {
      ally = aliveAllies[0];
      selectedAllyId = ally.id;
    }
    const existingPair = pairsByAlly.get(ally.id);
    if (existingPair && ally.skills.some((s) => s.id === existingPair.attackerSkillId)) {
      selectedSkillId = existingPair.attackerSkillId;
    } else if (!selectedSkillId || !ally.skills.some((s) => s.id === selectedSkillId)) {
      selectedSkillId = ally.skills[0]?.id ?? null;
    }
  };

  const emitActiveHighlight = () => {
    if (!currentView || isPlaying || currentView.state.status !== 'ONGOING') {
      callbacks.onPlaybackCue?.({ kind: 'highlight', unitIds: [] });
      return;
    }
    const ids: string[] = [selectedAllyId];
    const pair = pairsByAlly.get(selectedAllyId);
    if (pair) ids.push(pair.defenderId);
    callbacks.onPlaybackCue?.({ kind: 'highlight', unitIds: ids });
  };

  const seedDefaultPairs = (state: OverworldEncounterState) => {
    pairsByAlly.clear();
    const recommended = recommendSmartClashPairs(state);
    for (const pair of recommended) {
      pairsByAlly.set(pair.attackerId, pair);
    }
    ensureValidAllyAndSkill(state);
  };

  const getCompletedPairs = (state: OverworldEncounterState): ClashPair[] => {
    const aliveAllies = getAliveAllies(state);
    const aliveEnemies = getAliveEnemies(state);
    if (aliveAllies.length === 0 || aliveEnemies.length === 0) return [];

    const fallbackList = recommendSmartClashPairs(state);
    const result: ClashPair[] = [];
    const claimedEnemyIds = new Set<string>();

    for (const ally of aliveAllies) {
      const chosen = pairsByAlly.get(ally.id);
      if (
        chosen &&
        aliveEnemies.some((e) => e.id === chosen.defenderId) &&
        ally.skills.some((s) => s.id === chosen.attackerSkillId)
      ) {
        const isFirst = !claimedEnemyIds.has(chosen.defenderId);
        claimedEnemyIds.add(chosen.defenderId);
        const enemy = aliveEnemies.find((e) => e.id === chosen.defenderId)!;
        const intent = getEnemyIntentSkill(state, enemy);
        result.push({
          attackerId: ally.id,
          attackerSkillId: chosen.attackerSkillId,
          defenderId: chosen.defenderId,
          defenderSkillId: isFirst ? intent?.skill.id ?? enemy.skills[0]?.id : null,
        });
      } else {
        const fb = fallbackList.find((p) => p.attackerId === ally.id);
        if (fb) {
          const isFirst = !claimedEnemyIds.has(fb.defenderId);
          claimedEnemyIds.add(fb.defenderId);
          result.push({
            ...fb,
            defenderSkillId: isFirst ? fb.defenderSkillId : null,
          });
        }
      }
    }
    return result;
  };

  const bindAllyToEnemy = (enemyId: string) => {
    if (!currentView || isPlaying || currentView.state.status !== 'ONGOING') return;
    const state = currentView.state;
    const ally = getAliveAllies(state).find((u) => u.id === selectedAllyId);
    const enemy = getAliveEnemies(state).find((u) => u.id === enemyId);
    if (!ally || !enemy) return;

    const skill = ally.skills.find((s) => s.id === selectedSkillId) ?? ally.skills[0];
    if (!skill) return;

    const intent = getEnemyIntentSkill(state, enemy);
    pairsByAlly.set(ally.id, {
      attackerId: ally.id,
      attackerSkillId: skill.id,
      defenderId: enemy.id,
      defenderSkillId: intent?.skill.id ?? enemy.skills[0]?.id,
    });

    // Advance selection conveniently if another alive ally is unpaired
    const nextUnpaired = getAliveAllies(state).find((u) => !pairsByAlly.has(u.id));
    if (nextUnpaired) {
      selectedAllyId = nextUnpaired.id;
      selectedSkillId = nextUnpaired.skills[0]?.id ?? null;
    }

    callbacks.onSfx?.('ui_click');
    renderAll();
  };

  const buildUnitPods = (state: OverworldEncounterState) => {
    anchorsLayer.innerHTML = '';
    unitPods.clear();

    const makePod = (unit: OverworldCombatant) => {
      const pod = document.createElement('div');
      pod.className = `ow-unit-pod${unit.team === 'ENEMY' ? ' is-enemy' : ' is-ally'}`;

      const floatLayer = document.createElement('div');
      floatLayer.className = 'ow-float-layer';
      pod.appendChild(floatLayer);

      let intentBtn: HTMLButtonElement | null = null;
      if (unit.team === 'ENEMY') {
        intentBtn = document.createElement('button');
        intentBtn.type = 'button';
        intentBtn.className = 'ow-intent-btn';
        intentBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          bindAllyToEnemy(unit.id);
        });
        pod.appendChild(intentBtn);
      }

      const plate = document.createElement('div');
      plate.className = 'ow-unit-plate';

      const headRow = document.createElement('div');
      headRow.className = 'ow-plate-head';
      const nameEl = document.createElement('span');
      nameEl.className = 'ow-plate-name';
      nameEl.textContent = unit.name;
      const tagEl = document.createElement('span');
      tagEl.className = 'ow-plate-tag';
      headRow.append(nameEl, tagEl);

      const hpTrack = document.createElement('div');
      hpTrack.className = 'ow-hp-track';
      const hpFillEl = document.createElement('div');
      hpFillEl.className = 'ow-hp-fill';
      hpTrack.appendChild(hpFillEl);

      const footRow = document.createElement('div');
      footRow.className = 'ow-plate-foot';
      const hpTextEl = document.createElement('span');
      hpTextEl.className = 'ow-hp-text';
      const moraleEl = document.createElement('span');
      moraleEl.className = 'ow-morale-pill';
      footRow.append(hpTextEl, moraleEl);

      plate.append(headRow, hpTrack, footRow);
      pod.appendChild(plate);
      anchorsLayer.appendChild(pod);

      unitPods.set(unit.id, {
        root: pod,
        intentBtn,
        nameEl,
        tagEl,
        hpFillEl,
        hpTextEl,
        moraleEl,
        floatLayer,
      });
    };

    for (const ally of state.allies) makePod(ally);
    for (const enemy of state.enemies) makePod(enemy);
  };

  const syncUnitPods = (state: OverworldEncounterState) => {
    const activeFrame = isPlaying ? playbackFrames[playbackIndex] : undefined;

    for (const unit of [...state.allies, ...state.enemies]) {
      const pod = unitPods.get(unit.id);
      if (!pod) continue;
      const disp = findUnitDisplay(displaySnapshot, unit.id) ?? {
        id: unit.id,
        name: unit.name,
        team: unit.team,
        hp: unit.hp,
        maxHp: unit.maxHp,
        morale: unit.morale,
        staggered: unit.staggered,
        defeated: unit.defeated,
      };

      pod.root.classList.toggle('is-defeated', disp.defeated);
      pod.root.classList.toggle('is-selected', !isPlaying && unit.id === selectedAllyId);
      pod.root.classList.toggle(
        'is-active-clash',
        Boolean(
          isPlaying &&
            activeFrame &&
            (activeFrame.attackerId === unit.id || activeFrame.defenderId === unit.id),
        ),
      );

      pod.nameEl.textContent = disp.name;
      if (disp.defeated) {
        pod.tagEl.textContent = '退场';
        pod.tagEl.className = 'ow-plate-tag is-defeat';
      } else if (disp.staggered) {
        pod.tagEl.textContent = '失衡';
        pod.tagEl.className = 'ow-plate-tag is-stagger';
      } else {
        pod.tagEl.textContent = '';
        pod.tagEl.className = 'ow-plate-tag';
      }

      const ratio = disp.maxHp > 0 ? clamp(disp.hp / disp.maxHp, 0, 1) : 0;
      pod.hpFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
      pod.hpFillEl.className = `ow-hp-fill${unit.team === 'ENEMY' ? ' is-enemy' : ' is-ally'}${ratio <= 0.3 ? ' is-low' : ''}`;
      pod.hpTextEl.textContent = `${disp.hp}/${disp.maxHp}`;

      pod.moraleEl.textContent = formatMoraleText(disp.morale);
      pod.moraleEl.className = `ow-morale-pill${disp.morale > 0 ? ' is-pos' : disp.morale < 0 ? ' is-neg' : ''}`;

      if (pod.intentBtn && unit.team === 'ENEMY') {
        const intentInfo = !disp.defeated && !isPlaying ? getEnemyIntentSkill(state, unit) : null;
        if (!intentInfo) {
          pod.intentBtn.style.display = 'none';
        } else {
          pod.intentBtn.style.display = 'flex';
          pod.intentBtn.innerHTML = '';
          const pwr = computeClashPower(unit, intentInfo.skill, intentInfo.skill.segments);
          const targetName =
            state.allies.find((a) => a.id === intentInfo.targetAllyId)?.name ?? '';
          const top = document.createElement('div');
          top.className = 'ow-intent-top';
          const sName = document.createElement('span');
          sName.className = 'ow-intent-name';
          sName.textContent = intentInfo.skill.name;
          renderDiamondDots(top, intentInfo.skill.segments, intentInfo.skill.segments);
          top.prepend(sName);

          const sub = document.createElement('div');
          sub.className = 'ow-intent-sub';
          sub.textContent = `威力 ${pwr} · → ${targetName}`;

          pod.intentBtn.append(top, sub);
          const pairedCount = Array.from(pairsByAlly.values()).filter(
            (p) => p.defenderId === unit.id,
          ).length;
          pod.intentBtn.classList.toggle('is-targeted', pairedCount > 0);
        }
      }
    }
  };

  const spawnFloatCallout = (unitId: string, text: string, tone: 'damage' | 'morale-pos' | 'morale-neg' | 'stagger') => {
    const pod = unitPods.get(unitId);
    if (!pod) return;
    const tag = document.createElement('div');
    tag.className = `ow-float-tag is-${tone}`;
    tag.textContent = text;
    pod.floatLayer.appendChild(tag);
    window.setTimeout(() => tag.remove(), Math.max(420, 760 / speedMul));
  };

  const rebuildSvgLinks = (state: OverworldEncounterState) => {
    svg.innerHTML = '';
    svgLinks = [];
    if (isPlaying || state.status !== 'ONGOING') return;

    const claimedEnemyIds = new Set<string>();
    const aliveAllies = getAliveAllies(state);
    const aliveEnemies = getAliveEnemies(state);

    // Draw player-configured pairing lines first
    let pairIdx = 0;
    for (const ally of aliveAllies) {
      const pair = pairsByAlly.get(ally.id);
      if (!pair) continue;
      const enemy = aliveEnemies.find((e) => e.id === pair.defenderId);
      const allySkill = ally.skills.find((s) => s.id === pair.attackerSkillId);
      if (!enemy || !allySkill) continue;

      const isPrimaryClash = !claimedEnemyIds.has(enemy.id);
      claimedEnemyIds.add(enemy.id);
      const intent = getEnemyIntentSkill(state, enemy);
      const preview = previewClashMatchup(
        ally,
        allySkill,
        enemy,
        isPrimaryClash ? intent?.skill ?? enemy.skills[0] ?? null : null,
      );
      const color = RATING_COLOR[preview.rating];

      const group = createSvgEl('g');
      const outline = createSvgEl('path');
      outline.setAttribute('fill', 'none');
      outline.setAttribute('stroke', 'rgba(10, 14, 22, 0.82)');
      outline.setAttribute('stroke-width', '5.5');
      outline.setAttribute('stroke-linecap', 'round');

      const stroke = createSvgEl('path');
      stroke.setAttribute('fill', 'none');
      stroke.setAttribute('stroke', color);
      stroke.setAttribute('stroke-width', '3');
      stroke.setAttribute('stroke-linecap', 'round');

      const pillGroup = createSvgEl('g');
      const pillTextLabel = preview.unopposed
        ? `${preview.label} · 直击`
        : `${preview.label} ${preview.allyPower}:${preview.enemyPower}`;
      const pillW = preview.unopposed ? 70 : 66;
      const pillRect = createSvgEl('rect');
      pillRect.setAttribute('x', (-pillW / 2).toFixed(1));
      pillRect.setAttribute('y', '-10');
      pillRect.setAttribute('width', `${pillW}`);
      pillRect.setAttribute('height', '20');
      pillRect.setAttribute('rx', '10');
      pillRect.setAttribute('fill', '#131926');
      pillRect.setAttribute('stroke', color);
      pillRect.setAttribute('stroke-width', '1.5');

      const pillText = createSvgEl('text');
      pillText.setAttribute('text-anchor', 'middle');
      pillText.setAttribute('dominant-baseline', 'central');
      pillText.setAttribute('fill', color);
      pillText.setAttribute('font-size', '10.5');
      pillText.setAttribute('font-weight', '700');
      pillText.textContent = pillTextLabel;

      pillGroup.append(pillRect, pillText);
      group.append(outline, stroke, pillGroup);
      svg.appendChild(group);

      svgLinks.push({
        group,
        outline,
        stroke,
        pillGroup,
        pillRect,
        pillText,
        fromId: ally.id,
        toId: enemy.id,
        arch: pairIdx % 2 === 0 ? -34 : 18,
      });
      pairIdx += 1;
    }

    // Draw subtle dashed warning lines for uncovered enemy intents
    for (const enemy of aliveEnemies) {
      if (claimedEnemyIds.has(enemy.id)) continue;
      const intent = getEnemyIntentSkill(state, enemy);
      if (!intent) continue;
      const target = aliveAllies.find((a) => a.id === intent.targetAllyId);
      if (!target) continue;

      const group = createSvgEl('g');
      const outline = createSvgEl('path');
      outline.setAttribute('fill', 'none');
      outline.setAttribute('stroke', 'rgba(10, 14, 22, 0.5)');
      outline.setAttribute('stroke-width', '3.5');
      outline.setAttribute('stroke-dasharray', '5 5');

      const stroke = createSvgEl('path');
      stroke.setAttribute('fill', 'none');
      stroke.setAttribute('stroke', 'rgba(244, 123, 114, 0.72)');
      stroke.setAttribute('stroke-width', '1.8');
      stroke.setAttribute('stroke-dasharray', '5 5');

      const pillGroup = createSvgEl('g');
      const pillRect = createSvgEl('rect');
      pillRect.setAttribute('x', '-26');
      pillRect.setAttribute('y', '-9');
      pillRect.setAttribute('width', '52');
      pillRect.setAttribute('height', '18');
      pillRect.setAttribute('rx', '9');
      pillRect.setAttribute('fill', '#2a1518');
      pillRect.setAttribute('stroke', '#f47b72');
      pillRect.setAttribute('stroke-width', '1');
      const pillText = createSvgEl('text');
      pillText.setAttribute('text-anchor', 'middle');
      pillText.setAttribute('dominant-baseline', 'central');
      pillText.setAttribute('fill', '#ffd0cb');
      pillText.setAttribute('font-size', '9.5');
      pillText.textContent = '未拦截';
      pillGroup.append(pillRect, pillText);
      group.append(outline, stroke, pillGroup);
      svg.appendChild(group);

      svgLinks.push({
        group,
        outline,
        stroke,
        pillGroup,
        pillRect,
        pillText,
        fromId: enemy.id,
        toId: target.id,
        arch: 24,
      });
    }
  };

  const positionAnchoredElements = () => {
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;
    const isNarrow = vw < 480;
    const padX = isNarrow ? 58 : 78;
    const minY = isNarrow ? 86 : 74;
    const maxY = isPlaying ? vh - 96 : vh - 248;

    const chestPos = new Map<string, { x: number; y: number; visible: boolean }>();

    for (const [unitId, pod] of unitPods.entries()) {
      const a = latestAnchors[unitId];
      if (!a || !a.visible) {
        pod.root.style.opacity = '0';
        continue;
      }
      pod.root.style.opacity = '1';
      const clampedX = clamp(a.headX, padX, Math.max(padX, vw - padX));
      const clampedY = clamp(a.headY - 8, minY, Math.max(minY, maxY));
      pod.root.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;

      chestPos.set(unitId, {
        x: clamp(a.chestX, 24, Math.max(24, vw - 24)),
        y: clamp(a.chestY, 44, Math.max(44, vh - 44)),
        visible: true,
      });
    }

    svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    for (const link of svgLinks) {
      const p1 = chestPos.get(link.fromId);
      const p2 = chestPos.get(link.toId);
      if (!p1 || !p2) {
        link.group.style.display = 'none';
        continue;
      }
      link.group.style.display = '';
      const d = buildCurvePath(p1.x, p1.y, p2.x, p2.y, link.arch);
      link.outline.setAttribute('d', d);
      link.stroke.setAttribute('d', d);
      const mid = midPointOnQuad(p1.x, p1.y, p2.x, p2.y, link.arch);
      link.pillGroup.setAttribute(
        'transform',
        `translate(${clamp(mid.x, 42, Math.max(42, vw - 42)).toFixed(1)}, ${clamp(mid.y, 68, Math.max(68, vh - 210)).toFixed(1)})`,
      );
    }
  };

  const renderTopBanner = () => {
    if (!currentView) return;
    const { state } = currentView;
    const statusLabel =
      state.status === 'ONGOING'
        ? `第 ${state.round} 回合`
        : state.status === 'VICTORY'
          ? '胜利'
          : state.status === 'DEFEAT'
            ? '受挫'
            : '已撤退';
    topLeftPill.textContent = `${currentView.enemyName} · ${isPlaying ? '交锋中' : statusLabel}`;

    const activeBadges = currentView.activeBuffBadges ?? [];
    buffStrip.innerHTML = '';
    if (activeBadges.length > 0 && state.status === 'ONGOING') {
      buffStrip.style.display = 'flex';
      for (const text of activeBadges) {
        const chip = document.createElement('span');
        chip.className = 'ow-buff-badge';
        chip.textContent = `✦ ${text}`;
        buffStrip.appendChild(chip);
      }
    } else {
      buffStrip.style.display = 'none';
    }

    playbackCtrls.style.display = isPlaying ? 'flex' : 'none';
    speedBtn.textContent = `${speedMul}×`;
    clashBannerWrap.innerHTML = '';

    if (!isPlaying) return;
    const frame = playbackFrames[playbackIndex];
    if (!frame) return;

    const banner = document.createElement('div');
    banner.className = `ow-clash-banner is-${frame.kind.toLowerCase()}`;

    if (frame.kind === 'CLASH_EXCHANGE' && frame.attackerId && frame.defenderId) {
      const atkName = displaySnapshot[frame.attackerId]?.name ?? frame.attackerId;
      const defName = displaySnapshot[frame.defenderId]?.name ?? frame.defenderId;

      const vsRow = document.createElement('div');
      vsRow.className = 'ow-vs-row';

      const atkSide = document.createElement('div');
      atkSide.className = `ow-vs-side is-ally${frame.clashResult === 'ATTACKER_WIN' ? ' is-win' : frame.shatteredUnitId === frame.attackerId ? ' is-lose' : ''}`;
      const atkMeta = document.createElement('div');
      atkMeta.className = 'ow-vs-meta';
      atkMeta.textContent = `${atkName} ${frame.attackerPower ?? 0}`;
      atkSide.appendChild(atkMeta);
      renderDiamondDots(
        atkSide,
        Math.max(frame.attackerSegmentsBefore ?? 1, frame.attackerSegmentsAfter ?? 0),
        frame.attackerSegmentsAfter ?? 0,
        frame.shatteredUnitId === frame.attackerId,
      );

      const vsMid = document.createElement('span');
      vsMid.className = 'ow-vs-emblem';
      vsMid.textContent = 'VS';

      const defSide = document.createElement('div');
      defSide.className = `ow-vs-side is-enemy${frame.clashResult === 'DEFENDER_WIN' ? ' is-win' : frame.shatteredUnitId === frame.defenderId ? ' is-lose' : ''}`;
      const defMeta = document.createElement('div');
      defMeta.className = 'ow-vs-meta';
      defMeta.textContent = `${frame.defenderPower ?? 0} ${defName}`;
      defSide.appendChild(defMeta);
      renderDiamondDots(
        defSide,
        Math.max(frame.defenderSegmentsBefore ?? 1, frame.defenderSegmentsAfter ?? 0),
        frame.defenderSegmentsAfter ?? 0,
        frame.shatteredUnitId === frame.defenderId,
      );

      vsRow.append(atkSide, vsMid, defSide);
      banner.appendChild(vsRow);
    }

    const head = document.createElement('div');
    head.className = 'ow-banner-headline';
    head.textContent = frame.headline;
    banner.appendChild(head);

    if (frame.subline) {
      const sub = document.createElement('div');
      sub.className = 'ow-banner-subline';
      sub.textContent = frame.subline;
      banner.appendChild(sub);
    }

    clashBannerWrap.appendChild(banner);
  };

  const renderBottomDock = () => {
    bottomDock.innerHTML = '';
    if (!currentView) return;
    const { state } = currentView;

    if (isPlaying) {
      const bar = document.createElement('div');
      bar.className = 'ow-playback-status';
      bar.textContent = `交锋演出 ${playbackIndex + 1}/${playbackFrames.length} · 点击右上角可切换 ${speedMul === 1 ? '2×' : '1×'} 或跳过`;
      bottomDock.appendChild(bar);
      return;
    }

    if (state.status !== 'ONGOING') {
      const strip = document.createElement('div');
      strip.className = `ow-settlement-bar is-${state.status.toLowerCase()}`;

      const textCol = document.createElement('div');
      textCol.className = 'ow-settlement-text';
      const title = document.createElement('div');
      title.className = 'ow-settlement-title';
      title.textContent =
        state.status === 'VICTORY'
          ? '交锋胜利'
          : state.status === 'DEFEAT'
            ? '暂时受挫'
            : '已安全撤退';
      const desc = document.createElement('div');
      desc.className = 'ow-settlement-desc';
      desc.textContent =
        state.status === 'VICTORY'
          ? '已击退该处敌影。'
          : state.status === 'DEFEAT'
            ? '暂退原地休整（2.5 秒免战保护，无永久损耗）。'
            : '已平稳脱离交锋（2.5 秒免战保护，无永久损耗）。';
      textCol.append(title, desc);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'ow-btn is-primary';
      closeBtn.textContent = '返回探索';
      closeBtn.addEventListener('click', () => {
        callbacks.onSfx?.('ui_click');
        callbacks.onClose();
      });

      strip.append(textCol, closeBtn);
      bottomDock.appendChild(strip);
      return;
    }

    const aliveAllies = getAliveAllies(state);
    const aliveEnemies = getAliveEnemies(state);
    const activeAlly = aliveAllies.find((u) => u.id === selectedAllyId) ?? aliveAllies[0];
    if (!activeAlly) return;

    const dockCard = document.createElement('div');
    dockCard.className = 'ow-dock-card';

    const hint = document.createElement('div');
    hint.className = 'ow-dock-hint';
    hint.textContent =
      aliveEnemies.length === 1
        ? `轻点技能即可对阵 ${aliveEnemies[0].name}，或点「智能配招」`
        : '点选技能后点击敌方意图连线，或点「智能配招」自动对位';
    dockCard.appendChild(hint);

    const allyTabs = document.createElement('div');
    allyTabs.className = 'ow-ally-tabs';
    for (const ally of state.allies) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = ally.defeated;
      const pair = pairsByAlly.get(ally.id);
      const targetName = pair
        ? state.enemies.find((e) => e.id === pair.defenderId)?.name ?? ''
        : '';
      btn.className = `ow-ally-tab${ally.id === activeAlly.id ? ' is-active' : ''}${pair ? ' is-paired' : ''}`;
      btn.textContent = ally.defeated
        ? `${ally.name} · 退场`
        : targetName
          ? `${ally.name} ✓ → ${targetName}`
          : `${ally.name} · 待配招`;
      btn.addEventListener('click', () => {
        callbacks.onSfx?.('ui_click');
        selectedAllyId = ally.id;
        const p = pairsByAlly.get(ally.id);
        selectedSkillId = p?.attackerSkillId ?? ally.skills[0]?.id ?? null;
        renderAll();
      });
      allyTabs.appendChild(btn);
    }
    dockCard.appendChild(allyTabs);

    const skillGrid = document.createElement('div');
    skillGrid.className = 'ow-skill-grid';
    for (const skill of activeAlly.skills) {
      const card = document.createElement('button');
      card.type = 'button';
      const isSelected = skill.id === selectedSkillId;
      card.className = `ow-skill-card is-kind-${skill.kind.toLowerCase()}${isSelected ? ' is-selected' : ''}`;

      const top = document.createElement('div');
      top.className = 'ow-skill-top';
      const name = document.createElement('span');
      name.className = 'ow-skill-name';
      name.textContent = skill.name;
      const badge = document.createElement('span');
      badge.className = `ow-kind-badge is-${skill.kind.toLowerCase()}`;
      badge.textContent = KIND_LABEL[skill.kind];
      top.append(name, badge);

      const mid = document.createElement('div');
      mid.className = 'ow-skill-mid';
      const effPower = computeClashPower(activeAlly, skill, skill.segments);
      const pwrEl = document.createElement('span');
      pwrEl.className = 'ow-skill-power';
      pwrEl.textContent = `威力 ${effPower}`;
      mid.appendChild(pwrEl);
      renderDiamondDots(mid, skill.segments, skill.segments);

      const desc = document.createElement('div');
      desc.className = 'ow-skill-desc';
      desc.textContent = skill.description;

      card.append(top, mid, desc);
      card.addEventListener('click', () => {
        callbacks.onSfx?.('ui_click');
        selectedSkillId = skill.id;
        const curPair = pairsByAlly.get(activeAlly.id);
        if (curPair && aliveEnemies.some((e) => e.id === curPair.defenderId)) {
          pairsByAlly.set(activeAlly.id, {
            ...curPair,
            attackerSkillId: skill.id,
          });
        } else if (aliveEnemies.length === 1) {
          const solo = aliveEnemies[0];
          const intent = getEnemyIntentSkill(state, solo);
          pairsByAlly.set(activeAlly.id, {
            attackerId: activeAlly.id,
            attackerSkillId: skill.id,
            defenderId: solo.id,
            defenderSkillId: intent?.skill.id ?? solo.skills[0]?.id,
          });
        }
        renderAll();
      });
      skillGrid.appendChild(card);
    }
    dockCard.appendChild(skillGrid);

    const actions = document.createElement('div');
    actions.className = 'ow-dock-actions';

    const retreatBtn = document.createElement('button');
    retreatBtn.type = 'button';
    retreatBtn.className = 'ow-btn';
    retreatBtn.textContent = '撤退';
    retreatBtn.addEventListener('click', () => {
      callbacks.onSfx?.('combat_retreat');
      callbacks.onRetreat();
    });

    const smartBtn = document.createElement('button');
    smartBtn.type = 'button';
    smartBtn.className = 'ow-btn is-accent';
    smartBtn.textContent = '智能配招';
    smartBtn.addEventListener('click', () => {
      callbacks.onSfx?.('ui_click');
      seedDefaultPairs(state);
      renderAll();
    });

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'ow-btn is-primary';
    startBtn.textContent = '开始交锋';
    startBtn.addEventListener('click', () => {
      callbacks.onSfx?.('ui_click');
      const pairs = getCompletedPairs(state);
      if (pairs.length > 0) {
        callbacks.onSubmitPairs(pairs);
      }
    });

    actions.append(retreatBtn, smartBtn, startBtn);
    dockCard.appendChild(actions);

    bottomDock.appendChild(dockCard);
  };

  const renderAll = () => {
    if (!currentView) return;
    syncUnitPods(currentView.state);
    rebuildSvgLinks(currentView.state);
    renderTopBanner();
    renderBottomDock();
    positionAnchoredElements();
    emitActiveHighlight();
  };

  const finishPlayback = () => {
    clearPlaybackTimer();
    isPlaying = false;
    playbackFrames = [];
    playbackIndex = 0;
    if (!currentView) return;

    if (!endSfxPlayedForPlayback && currentView.state.status !== 'ONGOING') {
      endSfxPlayedForPlayback = true;
      callbacks.onSfx?.(
        currentView.state.status === 'VICTORY' ? 'combat_victory' : 'combat_retreat',
      );
    }

    displaySnapshot = buildFinalDisplaySnapshot(currentView.state);
    for (const unit of [...currentView.state.allies, ...currentView.state.enemies]) {
      if (unit.defeated && !defeatedSignaled.has(unit.id)) {
        defeatedSignaled.add(unit.id);
        callbacks.onPlaybackCue?.({ kind: 'defeat', unitId: unit.id });
      }
    }

    if (currentView.state.status === 'ONGOING') {
      seedDefaultPairs(currentView.state);
    }
    renderAll();
  };

  const applyCurrentFrame = () => {
    const frame = playbackFrames[playbackIndex];
    if (!frame || !currentView) {
      finishPlayback();
      return;
    }

    displaySnapshot = frame.unitStates;

    if (frame.kind === 'CLASH_EXCHANGE' && frame.attackerId && frame.defenderId) {
      callbacks.onSfx?.('clash_hit');
      callbacks.onPlaybackCue?.({
        kind: 'lunge',
        attackerId: frame.attackerId,
        targetId: frame.defenderId,
      });
      callbacks.onPlaybackCue?.({
        kind: 'lunge',
        attackerId: frame.defenderId,
        targetId: frame.attackerId,
      });
      if (frame.shatteredUnitId) {
        callbacks.onSfx?.('segment_shatter', 75);
        callbacks.onPlaybackCue?.({ kind: 'recoil', unitId: frame.shatteredUnitId });
      }
      for (const ms of frame.moraleShifts) {
        if (ms.delta !== 0) {
          spawnFloatCallout(
            ms.unitId,
            `士气 ${ms.delta > 0 ? `+${ms.delta}` : ms.delta}`,
            ms.delta > 0 ? 'morale-pos' : 'morale-neg',
          );
        }
      }
    } else if (frame.kind === 'DAMAGE_HIT' && frame.damagePopup) {
      const pop = frame.damagePopup;
      callbacks.onSfx?.('damage_hit');
      callbacks.onPlaybackCue?.({
        kind: 'lunge',
        attackerId: pop.attackerId,
        targetId: pop.targetId,
      });
      callbacks.onPlaybackCue?.({ kind: 'recoil', unitId: pop.targetId });
      spawnFloatCallout(
        pop.targetId,
        pop.triggeredStagger ? `-${pop.damage} 失衡!` : `-${pop.damage}`,
        pop.triggeredStagger ? 'stagger' : 'damage',
      );
    } else if (frame.kind === 'UNIT_DEFEATED' && frame.defeatedUnitId) {
      if (!defeatedSignaled.has(frame.defeatedUnitId)) {
        defeatedSignaled.add(frame.defeatedUnitId);
        callbacks.onPlaybackCue?.({ kind: 'defeat', unitId: frame.defeatedUnitId });
      }
    } else if (frame.kind === 'COMBAT_END' && !endSfxPlayedForPlayback) {
      endSfxPlayedForPlayback = true;
      callbacks.onSfx?.(frame.endStatus === 'VICTORY' ? 'combat_victory' : 'combat_retreat');
    }

    renderAll();

    playbackTimer = window.setTimeout(() => {
      playbackTimer = null;
      playbackIndex += 1;
      if (playbackIndex >= playbackFrames.length) {
        finishPlayback();
      } else {
        applyCurrentFrame();
      }
    }, Math.max(120, Math.round(frame.durationMs / speedMul)));
  };

  const skipPlayback = () => {
    if (!isPlaying) return;
    callbacks.onSfx?.('ui_click');
    finishPlayback();
  };

  speedBtn.addEventListener('click', () => {
    callbacks.onSfx?.('ui_click');
    speedMul = speedMul === 1 ? 2 : 1;
    speedBtn.textContent = `${speedMul}×`;
  });
  skipBtn.addEventListener('click', skipPlayback);

  const render = (view: OverworldCombatView | null) => {
    if (!view) {
      clearPlaybackTimer();
      isPlaying = false;
      endSfxPlayedForPlayback = false;
      playbackFrames = [];
      playbackIndex = 0;
      currentView = null;
      lastRoundFingerprint = '';
      pairsByAlly.clear();
      defeatedSignaled.clear();
      unitPods.clear();
      svgLinks = [];
      anchorsLayer.innerHTML = '';
      svg.innerHTML = '';
      clashBannerWrap.innerHTML = '';
      bottomDock.innerHTML = '';
      setOpen(false);
      return;
    }

    const isFreshEncounter = currentView === null || currentView.spawnId !== view.spawnId;
    currentView = view;
    setOpen(true);

    if (isFreshEncounter || unitPods.size === 0) {
      defeatedSignaled.clear();
      for (const u of [...view.state.allies, ...view.state.enemies]) {
        if (u.defeated) defeatedSignaled.add(u.id);
      }
      buildUnitPods(view.state);
    }

    const fingerprint = `${view.spawnId}:${view.state.round}:${view.state.status}:${view.latestEvents.length}`;
    const shouldPlayEvents =
      !isFreshEncounter &&
      view.latestEvents.length > 0 &&
      fingerprint !== lastRoundFingerprint &&
      !(view.state.status === 'RETREATED' && view.latestEvents.length === 1);

    lastRoundFingerprint = fingerprint;

    if (shouldPlayEvents) {
      clearPlaybackTimer();
      const frames = buildClashPlaybackFrames(view.latestEvents, view.previousState ?? view.state);
      if (frames.length > 0) {
        playbackFrames = frames;
        playbackIndex = 0;
        isPlaying = true;
        endSfxPlayedForPlayback = false;
        callbacks.onPlaybackCue?.({ kind: 'highlight', unitIds: [] });
        applyCurrentFrame();
        return;
      }
    }

    clearPlaybackTimer();
    isPlaying = false;
    displaySnapshot = buildFinalDisplaySnapshot(view.state);
    if (view.state.status === 'ONGOING') {
      if (isFreshEncounter || pairsByAlly.size === 0) {
        seedDefaultPairs(view.state);
      } else {
        ensureValidAllyAndSkill(view.state);
      }
    }
    renderAll();
  };

  return {
    render,
    updateAnchors(anchors) {
      latestAnchors = anchors;
      if (!isOpenFlag) return;
      positionAnchoredElements();
    },
    isOpen: () => isOpenFlag,
    close() {
      render(null);
    },
    dispose() {
      clearPlaybackTimer();
      setOpen(false);
      root.remove();
    },
  };
}
