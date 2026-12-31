import {
  CONSUMABLES_LIST,
  CONSUMABLE_MAX_STACK,
  EQUIPMENT_LIST,
  EQUIPMENT_MAP,
  KEY_ITEM_MAP,
  MATERIALS_LIST,
  OVERWORLD_TUNING_RECIPES,
  canCraftTuningRecipe,
  getExplorationMemo,
  getOverworldSpeedMultiplier,
  getOverworldTuningBonuses,
  type ApplyTuningResult,
  type MaterialId,
  type RpgActionResult,
  type RpgProfileState,
  type TuningRecipeId,
} from '../logic/RpgInventory';
import type { AllyUnitId, EquipmentId, EquipmentSlot } from '../logic/types';

export interface InventoryUICallbacks {
  onEquipItem: (unitId: AllyUnitId, itemId: EquipmentId) => RpgActionResult;
  onUnequipSlot: (unitId: AllyUnitId, slot: EquipmentSlot) => RpgActionResult;
  onApplyTuning: (recipeId: TuningRecipeId) => ApplyTuningResult;
  onUiClick?: () => void;
  onVisibilityChange?: (open: boolean) => void;
}

export interface InventoryUIHandle {
  setEntryVisible: (visible: boolean) => void;
  updateProfile: (profile: RpgProfileState) => void;
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  dispose: () => void;
}

type InventoryTab = 'EQUIP' | 'BAG' | 'KEY_ITEMS' | 'TUNING';

const keyIconCache: Partial<Record<'slip' | 'wrench' | 'charm', string>> = {};
const materialIconCache: Partial<Record<MaterialId, string>> = {};

function getMaterialIconUrl(id: MaterialId): string {
  const cached = materialIconCache[id];
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 16, 16);
    if (id === 'dream_dust') {
      // Soft glowing amber-gold dust mote cluster in pixel squares
      ctx.fillStyle = '#9c7838';
      ctx.fillRect(4, 9, 8, 4);
      ctx.fillRect(5, 8, 6, 1);
      ctx.fillStyle = '#e8c468';
      ctx.fillRect(5, 9, 6, 3);
      ctx.fillRect(6, 5, 4, 2);
      ctx.fillStyle = '#fff3b8';
      ctx.fillRect(6, 10, 2, 1);
      ctx.fillRect(7, 4, 2, 2);
      ctx.fillRect(3, 5, 2, 2);
      ctx.fillRect(11, 6, 2, 2);
      ctx.fillRect(9, 2, 1, 2);
    } else if (id === 'mirror_shard') {
      // Crisp sky-cyan prism shard
      ctx.fillStyle = '#3a6e82';
      ctx.fillRect(7, 1, 2, 14);
      ctx.fillRect(5, 3, 6, 10);
      ctx.fillRect(4, 5, 8, 6);
      ctx.fillStyle = '#8ad8eb';
      ctx.fillRect(6, 3, 4, 10);
      ctx.fillRect(5, 5, 6, 6);
      ctx.fillStyle = '#e8fbff';
      ctx.fillRect(6, 4, 2, 6);
      ctx.fillRect(7, 2, 1, 2);
      ctx.fillStyle = '#5ba8bf';
      ctx.fillRect(9, 6, 2, 5);
    } else {
      // Coiled silver-blue starlight thread spool
      ctx.fillStyle = '#3a5078';
      ctx.fillRect(3, 3, 10, 10);
      ctx.fillStyle = '#6f96d1';
      ctx.fillRect(4, 4, 8, 8);
      ctx.fillStyle = '#bcd6fa';
      ctx.fillRect(5, 5, 6, 2);
      ctx.fillRect(4, 8, 7, 2);
      ctx.fillRect(6, 11, 6, 1);
      ctx.fillStyle = '#eef6ff';
      ctx.fillRect(5, 5, 2, 1);
      ctx.fillRect(11, 3, 3, 1);
      ctx.fillRect(13, 4, 1, 3);
      ctx.fillRect(2, 11, 2, 2);
    }
  }
  const url = canvas.toDataURL('image/png');
  materialIconCache[id] = url;
  return url;
}

function getKeyItemIconUrl(kind: 'slip' | 'wrench' | 'charm'): string {
  const cached = keyIconCache[kind];
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 16, 16);
    if (kind === 'slip') {
      // Folded cream paper slip with dark outline, crease, ink lines, and stamp dot
      ctx.fillStyle = '#9c8763';
      ctx.fillRect(2, 1, 11, 14);
      ctx.fillStyle = '#f2e5c9';
      ctx.fillRect(3, 2, 9, 12);
      // Folded corner & shadow crease
      ctx.fillStyle = '#d8c6a1';
      ctx.fillRect(9, 2, 3, 3);
      ctx.fillRect(3, 12, 9, 2);
      ctx.fillStyle = '#9c8763';
      ctx.fillRect(9, 5, 3, 1);
      ctx.fillRect(8, 2, 1, 3);
      ctx.fillRect(3, 7, 9, 1);
      // Writing ink lines
      ctx.fillStyle = '#4a3b2c';
      ctx.fillRect(4, 4, 3, 1);
      ctx.fillRect(4, 6, 4, 1);
      ctx.fillRect(4, 9, 6, 1);
      ctx.fillRect(4, 11, 4, 1);
      // Warm vermilion stamp dot
      ctx.fillStyle = '#b84a39';
      ctx.fillRect(9, 10, 2, 2);
    } else if (kind === 'charm') {
      // Brass pressure-gauge medallion with dial needle and cyan enamel core
      ctx.fillStyle = '#6e4c19';
      ctx.fillRect(4, 2, 8, 12);
      ctx.fillRect(2, 4, 12, 8);
      ctx.fillStyle = '#d9ad48';
      ctx.fillRect(4, 3, 8, 10);
      ctx.fillRect(3, 4, 10, 8);
      ctx.fillStyle = '#f7e094';
      ctx.fillRect(5, 3, 6, 1);
      ctx.fillRect(3, 5, 1, 5);
      // Inner enamel dial face
      ctx.fillStyle = '#2b5d69';
      ctx.fillRect(5, 5, 6, 6);
      ctx.fillStyle = '#9be8f2';
      ctx.fillRect(6, 6, 4, 4);
      // Red pressure indicator needle
      ctx.fillStyle = '#c2463a';
      ctx.fillRect(7, 6, 2, 1);
      ctx.fillRect(8, 7, 1, 2);
      ctx.fillStyle = '#ffe59c';
      ctx.fillRect(7, 7, 1, 1);
      // Hanging pin tab
      ctx.fillStyle = '#b88b32';
      ctx.fillRect(6, 1, 4, 2);
    } else {
      // Diagonal brass hex wrench with open jaw and hex ring head
      ctx.fillStyle = '#8c6220';
      // Upper-right jaw outline
      ctx.fillRect(9, 1, 5, 5);
      // Shaft outline
      ctx.fillRect(7, 5, 4, 3);
      ctx.fillRect(5, 7, 4, 3);
      ctx.fillRect(3, 9, 4, 3);
      // Lower-left hex head outline
      ctx.fillRect(1, 11, 5, 4);
      // Brass body fill
      ctx.fillStyle = '#d9a944';
      ctx.fillRect(10, 2, 3, 3);
      ctx.fillRect(8, 6, 2, 1);
      ctx.fillRect(6, 8, 2, 1);
      ctx.fillRect(4, 10, 2, 1);
      ctx.fillRect(2, 12, 3, 2);
      // Highlight bevel
      ctx.fillStyle = '#f5d678';
      ctx.fillRect(10, 2, 2, 1);
      ctx.fillRect(7, 7, 1, 1);
      ctx.fillRect(5, 9, 1, 1);
      ctx.fillRect(2, 12, 2, 1);
      // Cutout for open C-jaw & hex socket hole
      ctx.clearRect(12, 1, 2, 2);
      ctx.clearRect(11, 2, 1, 1);
      ctx.clearRect(3, 13, 1, 1);
    }
  }
  const url = canvas.toDataURL('image/png');
  keyIconCache[kind] = url;
  return url;
}

const ALLY_NAMES: Record<AllyUnitId, string> = {
  'ally-pusher': '行者',
  'ally-observer': '观测者',
};

export function mountInventoryUI(
  container: HTMLElement,
  entryMount: HTMLElement,
  statusMount: HTMLElement,
  callbacks: InventoryUICallbacks,
): InventoryUIHandle {
  // 1. Entry button in top-right actions bar
  const entryBtn = document.createElement('button');
  entryBtn.type = 'button';
  entryBtn.className = 'rpg-prep-btn';
  entryBtn.textContent = '🎒 整备';
  entryMount.appendChild(entryBtn);

  // 2. Compact gold + quest hint chip below top-right actions
  const miniStatus = document.createElement('div');
  miniStatus.className = 'rpg-mini-status';
  statusMount.appendChild(miniStatus);

  // 3. Modal drawer
  const backdrop = document.createElement('div');
  backdrop.className = 'rpg-modal-backdrop';
  backdrop.style.display = 'none';

  const modal = document.createElement('div');
  modal.className = 'rpg-modal';

  const header = document.createElement('div');
  header.className = 'rpg-modal-head';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'rpg-modal-title-wrap';
  const title = document.createElement('div');
  title.className = 'rpg-modal-title';
  title.textContent = '旅途整备';
  const goldBadge = document.createElement('span');
  goldBadge.className = 'rpg-gold-badge';
  titleWrap.append(title, goldBadge);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'enemy-inspector-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '关闭整备');
  header.append(titleWrap, closeBtn);

  const tabs = document.createElement('div');
  tabs.className = 'rpg-tabs';
  const tabEquip = document.createElement('button');
  tabEquip.type = 'button';
  tabEquip.className = 'rpg-tab';
  tabEquip.textContent = '随身装备';
  const tabBag = document.createElement('button');
  tabBag.type = 'button';
  tabBag.className = 'rpg-tab';
  tabBag.textContent = '战术背包';
  const tabKeyItems = document.createElement('button');
  tabKeyItems.type = 'button';
  tabKeyItems.className = 'rpg-tab';
  tabKeyItems.textContent = '物件';
  const tabTuning = document.createElement('button');
  tabTuning.type = 'button';
  tabTuning.className = 'rpg-tab';
  tabTuning.textContent = '调校';
  tabs.append(tabEquip, tabBag, tabKeyItems, tabTuning);

  const feedbackEl = document.createElement('div');
  feedbackEl.className = 'rpg-modal-feedback';
  feedbackEl.style.display = 'none';

  const body = document.createElement('div');
  body.className = 'rpg-modal-body';

  modal.append(header, tabs, feedbackEl, body);
  backdrop.appendChild(modal);
  container.appendChild(backdrop);

  let isModalOpen = false;
  let activeTab: InventoryTab = 'EQUIP';
  let activeAlly: AllyUnitId = 'ally-pusher';
  let activeSlot: EquipmentSlot = 'FOOTWEAR';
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

  const getOwner = (itemId: EquipmentId): AllyUnitId | null => {
    if (!currentProfile) return null;
    for (const id of ['ally-pusher', 'ally-observer'] as AllyUnitId[]) {
      const l = currentProfile.loadouts[id];
      if (l.footwear === itemId || l.keepsake === itemId) return id;
    }
    return null;
  };

  const renderMiniStatus = () => {
    if (!currentProfile) return;
    const speedNote = getOverworldSpeedMultiplier(currentProfile) > 1 ? ' · 🥾+15%' : '';
    let questNote = '';
    if (currentProfile.questState === 'ACCEPTED') questNote = ' · 待寻：黄铜包裹';
    else if (currentProfile.questState === 'PARCEL_FOUND') questNote = ' · 回林伯交付包裹';
    miniStatus.textContent = `🪙 ${currentProfile.gold} G${speedNote}${questNote}`;
  };

  const render = () => {
    if (!currentProfile) return;
    renderMiniStatus();
    goldBadge.textContent = `🪙 ${currentProfile.gold} G`;
    tabEquip.classList.toggle('is-active', activeTab === 'EQUIP');
    tabBag.classList.toggle('is-active', activeTab === 'BAG');
    tabKeyItems.classList.toggle('is-active', activeTab === 'KEY_ITEMS');
    tabTuning.classList.toggle('is-active', activeTab === 'TUNING');

    body.innerHTML = '';

    if (activeTab === 'EQUIP') {
      // Ally selector
      const allyRow = document.createElement('div');
      allyRow.className = 'rpg-ally-row';
      for (const allyId of ['ally-pusher', 'ally-observer'] as AllyUnitId[]) {
        const ab = document.createElement('button');
        ab.type = 'button';
        ab.className = `rpg-ally-btn${activeAlly === allyId ? ' is-active' : ''}`;
        ab.textContent = ALLY_NAMES[allyId];
        ab.addEventListener('click', () => {
          callbacks.onUiClick?.();
          activeAlly = allyId;
          render();
        });
        allyRow.appendChild(ab);
      }
      body.appendChild(allyRow);

      // Two slot cards side by side
      const loadout = currentProfile.loadouts[activeAlly];
      const slotGrid = document.createElement('div');
      slotGrid.className = 'equip-slot-grid';

      const slotDefs: Array<{ slot: EquipmentSlot; label: string; equipped: EquipmentId | null }> = [
        { slot: 'FOOTWEAR', label: '鞋履', equipped: loadout.footwear },
        { slot: 'KEEPSAKE', label: '随身物件', equipped: loadout.keepsake },
      ];
      for (const s of slotDefs) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `equip-slot-card${activeSlot === s.slot ? ' is-selected' : ''}`;
        const slotLbl = document.createElement('div');
        slotLbl.className = 'equip-slot-label';
        slotLbl.textContent = s.label;
        const slotVal = document.createElement('div');
        slotVal.className = 'equip-slot-value';
        slotVal.textContent = s.equipped ? EQUIPMENT_MAP[s.equipped].name : '未穿戴';
        card.append(slotLbl, slotVal);
        card.addEventListener('click', () => {
          callbacks.onUiClick?.();
          activeSlot = s.slot;
          render();
        });
        slotGrid.appendChild(card);
      }
      body.appendChild(slotGrid);

      // Owned items matching activeSlot
      const list = document.createElement('div');
      list.className = 'rpg-modal-list';
      const candidates = EQUIPMENT_LIST.filter(
        (item) => item.slot === activeSlot && currentProfile!.ownedEquipment.includes(item.id),
      );
      if (candidates.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'rpg-empty-hint';
        empty.textContent =
          activeSlot === 'FOOTWEAR'
            ? '暂无此类鞋履，可前往林伯杂货铺购买或探索高台宝箱。'
            : '暂无此类随身物件，可前往林伯杂货铺购买或完成委托。';
        list.appendChild(empty);
      } else {
        for (const item of candidates) {
          const owner = getOwner(item.id);
          const isWornByActive = owner === activeAlly;
          const isWornByOther = owner !== null && owner !== activeAlly;

          const card = document.createElement('div');
          card.className = `rpg-item-card${isWornByActive ? ' is-equipped' : ''}`;
          const info = document.createElement('div');
          info.className = 'rpg-item-info';
          const nameRow = document.createElement('div');
          nameRow.className = 'rpg-item-name-row';
          const name = document.createElement('span');
          name.className = 'rpg-item-name';
          name.textContent = item.name;
          nameRow.appendChild(name);
          if (isWornByActive) {
            const tag = document.createElement('span');
            tag.className = 'rpg-item-badge is-self';
            tag.textContent = '已穿戴';
            nameRow.appendChild(tag);
          } else if (isWornByOther && owner) {
            const tag = document.createElement('span');
            tag.className = 'rpg-item-badge is-other';
            tag.textContent = `由${ALLY_NAMES[owner]}穿戴`;
            nameRow.appendChild(tag);
          }
          const desc = document.createElement('div');
          desc.className = 'rpg-item-desc';
          desc.textContent = item.description;
          info.append(nameRow, desc);

          const actionBtn = document.createElement('button');
          actionBtn.type = 'button';
          actionBtn.className = `tactical-btn${isWornByActive ? '' : ' tactical-btn-primary'} rpg-buy-btn`;
          actionBtn.textContent = isWornByActive ? '卸下' : isWornByOther ? '转移' : '穿戴';
          actionBtn.addEventListener('click', () => {
            callbacks.onUiClick?.();
            const res = isWornByActive
              ? callbacks.onUnequipSlot(activeAlly, activeSlot)
              : callbacks.onEquipItem(activeAlly, item.id);
            showFeedback(res.message, res.ok);
          });
          card.append(info, actionBtn);
          list.appendChild(card);
        }
      }
      body.appendChild(list);
    } else if (activeTab === 'BAG') {
      const list = document.createElement('div');
      list.className = 'rpg-modal-list';
      for (const item of CONSUMABLES_LIST) {
        const count = currentProfile.consumables[item.id] ?? 0;
        const card = document.createElement('div');
        card.className = 'rpg-item-card';
        const info = document.createElement('div');
        info.className = 'rpg-item-info';
        const nameRow = document.createElement('div');
        nameRow.className = 'rpg-item-name-row';
        const name = document.createElement('span');
        name.className = 'rpg-item-name';
        name.textContent = item.name;
        const meta = document.createElement('span');
        meta.className = 'rpg-item-meta';
        meta.textContent = `${count}/${CONSUMABLE_MAX_STACK}`;
        nameRow.append(name, meta);
        const desc = document.createElement('div');
        desc.className = 'rpg-item-desc';
        desc.textContent = item.description;
        info.append(nameRow, desc);
        card.appendChild(info);
        list.appendChild(card);
      }
      body.appendChild(list);
    } else if (activeTab === 'KEY_ITEMS') {
      const list = document.createElement('div');
      list.className = 'rpg-modal-list';
      if (currentProfile.keyItems.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'rpg-empty-hint';
        empty.textContent = '暂无关键探索物件，试着在河镇、草坡与北旧城四处翻找或与街坊聊聊。';
        list.appendChild(empty);
      } else {
        for (const id of currentProfile.keyItems) {
          const meta = KEY_ITEM_MAP[id];
          if (!meta) continue;
          const card = document.createElement('div');
          card.className = 'rpg-item-card';

          const icon = document.createElement('img');
          icon.className = 'rpg-key-icon';
          icon.src = getKeyItemIconUrl(meta.iconKind);
          icon.alt = meta.name;

          const info = document.createElement('div');
          info.className = 'rpg-item-info';
          const nameRow = document.createElement('div');
          nameRow.className = 'rpg-item-name-row';
          const name = document.createElement('span');
          name.className = 'rpg-item-name';
          name.textContent = meta.name;
          const badge = document.createElement('span');
          badge.className = 'rpg-key-badge';
          badge.textContent = meta.keepPermanent ? '永久工具' : '关键物件';
          nameRow.append(name, badge);

          const desc = document.createElement('div');
          desc.className = 'rpg-item-desc';
          desc.textContent = meta.clue;
          info.append(nameRow, desc);

          card.append(icon, info);
          list.appendChild(card);
        }
      }
      body.appendChild(list);

      const matSection = document.createElement('div');
      matSection.className = 'rpg-material-section';
      const matTitle = document.createElement('div');
      matTitle.className = 'rpg-material-title';
      matTitle.textContent = '深层析出材料';
      const matGrid = document.createElement('div');
      matGrid.className = 'rpg-material-grid';
      for (const meta of MATERIALS_LIST) {
        const chip = document.createElement('div');
        chip.className = 'rpg-material-chip';
        const icon = document.createElement('img');
        icon.className = 'rpg-material-icon';
        icon.src = getMaterialIconUrl(meta.id);
        icon.alt = meta.name;
        const nameEl = document.createElement('span');
        nameEl.className = 'rpg-material-name';
        nameEl.textContent = meta.name;
        const countEl = document.createElement('span');
        countEl.className = 'rpg-material-count';
        countEl.textContent = `×${currentProfile.materials[meta.id] ?? 0}`;
        chip.append(icon, nameEl, countEl);
        matGrid.appendChild(chip);
      }
      matSection.append(matTitle, matGrid);
      body.appendChild(matSection);

      const memo = getExplorationMemo(
        currentProfile.quests.rusty_box_quest,
        currentProfile.keyItems,
      );
      if (memo) {
        const memoCard = document.createElement('div');
        memoCard.className = 'rpg-memo-card';
        const memoLabel = document.createElement('div');
        memoLabel.className = 'rpg-memo-label';
        memoLabel.textContent = '见闻备忘';
        const memoText = document.createElement('div');
        memoText.className = 'rpg-memo-text';
        memoText.textContent = memo;
        memoCard.append(memoLabel, memoText);
        body.appendChild(memoCard);
      }
    } else {
      // Stage 19A: Overworld Gear Tuning Workshop ('TUNING')
      const matSection = document.createElement('div');
      matSection.className = 'rpg-material-section rpg-tuning-mat-bar';
      const matHeader = document.createElement('div');
      matHeader.className = 'rpg-tuning-mat-head';
      const matTitle = document.createElement('span');
      matTitle.className = 'rpg-material-title';
      matTitle.textContent = '持有调校材料';
      const scopeNote = document.createElement('span');
      scopeNote.className = 'rpg-tuning-scope-pill';
      scopeNote.textContent = '仅表世界交锋生效';
      matHeader.append(matTitle, scopeNote);

      const matGrid = document.createElement('div');
      matGrid.className = 'rpg-material-grid';
      for (const meta of MATERIALS_LIST) {
        const chip = document.createElement('div');
        chip.className = 'rpg-material-chip';
        const icon = document.createElement('img');
        icon.className = 'rpg-material-icon';
        icon.src = getMaterialIconUrl(meta.id);
        icon.alt = meta.name;
        const nameEl = document.createElement('span');
        nameEl.className = 'rpg-material-name';
        nameEl.textContent = meta.name;
        const countEl = document.createElement('span');
        countEl.className = 'rpg-material-count';
        countEl.textContent = `×${currentProfile.materials[meta.id] ?? 0}`;
        chip.append(icon, nameEl, countEl);
        matGrid.appendChild(chip);
      }
      matSection.append(matHeader, matGrid);

      const totals = getOverworldTuningBonuses(currentProfile);
      const summaryParts: string[] = [];
      if (totals.overworldOpeningMoraleBonus > 0) {
        summaryParts.push(`开局士气 +${totals.overworldOpeningMoraleBonus}`);
      }
      if (totals.overworldClashPowerBonus > 0) {
        summaryParts.push(`交锋威力 +${totals.overworldClashPowerBonus}`);
      }
      if (totals.overworldDefenseBonus > 0) {
        summaryParts.push(`受击减伤 +${totals.overworldDefenseBonus}`);
      }
      if (summaryParts.length > 0) {
        const activeBar = document.createElement('div');
        activeBar.className = 'rpg-tuning-active-summary';
        activeBar.textContent = `当前已生效调校：${summaryParts.join(' · ')}`;
        matSection.appendChild(activeBar);
      }
      body.appendChild(matSection);

      const list = document.createElement('div');
      list.className = 'rpg-modal-list';
      for (const recipe of OVERWORLD_TUNING_RECIPES) {
        const isApplied = currentProfile.appliedTunings.includes(recipe.id);
        const craftCheck = canCraftTuningRecipe(currentProfile, recipe.id);
        let hasShortMaterial = false;
        for (const meta of MATERIALS_LIST) {
          const need = recipe.cost[meta.id] ?? 0;
          if (need > 0 && (currentProfile.materials[meta.id] ?? 0) < need) {
            hasShortMaterial = true;
            break;
          }
        }
        const missingTargetGear =
          Boolean(recipe.targetEquipmentId) &&
          !currentProfile.ownedEquipment.includes(recipe.targetEquipmentId!);

        const card = document.createElement('div');
        card.className = `rpg-item-card rpg-tuning-card${isApplied ? ' is-equipped' : ''}`;

        const info = document.createElement('div');
        info.className = 'rpg-item-info';

        const nameRow = document.createElement('div');
        nameRow.className = 'rpg-item-name-row';
        const nameEl = document.createElement('span');
        nameEl.className = 'rpg-item-name';
        nameEl.textContent = recipe.name;
        nameRow.appendChild(nameEl);

        const scopeTag = document.createElement('span');
        scopeTag.className = `rpg-tuning-tag${isApplied ? ' is-applied' : ''}`;
        scopeTag.textContent = isApplied ? '已生效 · 仅表世界交锋' : '仅表世界交锋生效';
        nameRow.appendChild(scopeTag);

        const descEl = document.createElement('div');
        descEl.className = 'rpg-item-desc';
        descEl.textContent = recipe.description;

        info.append(nameRow, descEl);

        if (recipe.targetEquipmentId) {
          const gearName = EQUIPMENT_MAP[recipe.targetEquipmentId]?.name ?? recipe.targetEquipmentId;
          const prereqEl = document.createElement('div');
          prereqEl.className = `rpg-tuning-prereq${missingTargetGear ? ' is-missing' : ' is-ready'}`;
          prereqEl.textContent = missingTargetGear
            ? `前置要求：需先取得「${gearName}」`
            : `绑定装备：${gearName}（已持有）`;
          info.appendChild(prereqEl);
        }

        const costRow = document.createElement('div');
        costRow.className = 'rpg-tuning-cost-row';
        for (const meta of MATERIALS_LIST) {
          const need = recipe.cost[meta.id] ?? 0;
          if (need <= 0) continue;
          const have = currentProfile.materials[meta.id] ?? 0;
          const enough = have >= need;

          const costChip = document.createElement('span');
          costChip.className = `rpg-tuning-cost-chip${isApplied || enough ? ' is-enough' : ' is-short'}`;
          const icon = document.createElement('img');
          icon.className = 'rpg-tuning-cost-icon';
          icon.src = getMaterialIconUrl(meta.id);
          icon.alt = meta.name;
          const txt = document.createElement('span');
          txt.textContent = `${meta.name} ${have}/${need}`;
          costChip.append(icon, txt);
          costRow.appendChild(costChip);
        }
        info.appendChild(costRow);

        const actionBtn = document.createElement('button');
        actionBtn.type = 'button';
        if (isApplied) {
          actionBtn.className = 'tactical-btn rpg-buy-btn rpg-tuning-btn is-tuned';
          actionBtn.textContent = '已调校';
          actionBtn.disabled = true;
        } else if (hasShortMaterial) {
          actionBtn.className = 'tactical-btn rpg-buy-btn rpg-tuning-btn is-disabled';
          actionBtn.textContent = '材料不足';
          actionBtn.disabled = true;
        } else if (!craftCheck.ok) {
          actionBtn.className = 'tactical-btn rpg-buy-btn rpg-tuning-btn is-disabled';
          actionBtn.textContent = '缺前置靴';
          actionBtn.disabled = true;
        } else {
          actionBtn.className = 'tactical-btn tactical-btn-primary rpg-buy-btn rpg-tuning-btn';
          actionBtn.textContent = '执行调校';
          actionBtn.addEventListener('click', () => {
            const res = callbacks.onApplyTuning(recipe.id);
            showFeedback(res.message, res.ok);
            render();
          });
        }

        card.append(info, actionBtn);
        list.appendChild(card);
      }
      body.appendChild(list);
    }
  };

  const setOpen = (next: boolean) => {
    isModalOpen = next;
    backdrop.style.display = next ? 'flex' : 'none';
    if (next) render();
    else if (feedbackTimer !== null) {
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
  const onTabEquip = () => {
    callbacks.onUiClick?.();
    activeTab = 'EQUIP';
    render();
  };
  const onTabBag = () => {
    callbacks.onUiClick?.();
    activeTab = 'BAG';
    render();
  };
  const onTabKeyItems = () => {
    callbacks.onUiClick?.();
    activeTab = 'KEY_ITEMS';
    render();
  };
  const onTabTuning = () => {
    callbacks.onUiClick?.();
    activeTab = 'TUNING';
    render();
  };

  entryBtn.addEventListener('click', onEntryClick);
  backdrop.addEventListener('click', onBackdropClick);
  closeBtn.addEventListener('click', onClose);
  tabEquip.addEventListener('click', onTabEquip);
  tabBag.addEventListener('click', onTabBag);
  tabKeyItems.addEventListener('click', onTabKeyItems);
  tabTuning.addEventListener('click', onTabTuning);

  return {
    setEntryVisible(visible: boolean) {
      entryBtn.style.display = visible ? 'inline-flex' : 'none';
      miniStatus.style.display = visible ? 'block' : 'none';
    },
    updateProfile(profile: RpgProfileState) {
      currentProfile = profile;
      renderMiniStatus();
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
      tabEquip.removeEventListener('click', onTabEquip);
      tabBag.removeEventListener('click', onTabBag);
      tabKeyItems.removeEventListener('click', onTabKeyItems);
      tabTuning.removeEventListener('click', onTabTuning);
      entryBtn.remove();
      miniStatus.remove();
      backdrop.remove();
    },
  };
}
