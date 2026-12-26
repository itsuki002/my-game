import {
  CONSUMABLES_LIST,
  CONSUMABLE_MAX_STACK,
  EQUIPMENT_LIST,
  EQUIPMENT_MAP,
  type RpgActionResult,
  type RpgProfileState,
} from '../logic/RpgInventory';
import type { AllyUnitId, EquipmentId, EquipmentSlot } from '../logic/types';

export interface InventoryUICallbacks {
  onEquipItem: (unitId: AllyUnitId, itemId: EquipmentId) => RpgActionResult;
  onUnequipSlot: (unitId: AllyUnitId, slot: EquipmentSlot) => RpgActionResult;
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

type InventoryTab = 'EQUIP' | 'BAG';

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
  tabs.append(tabEquip, tabBag);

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
    let questNote = '';
    if (currentProfile.questState === 'ACCEPTED') questNote = ' · 待寻：黄铜包裹';
    else if (currentProfile.questState === 'PARCEL_FOUND') questNote = ' · 回林伯交付包裹';
    miniStatus.textContent = `🪙 ${currentProfile.gold} G${questNote}`;
  };

  const render = () => {
    if (!currentProfile) return;
    renderMiniStatus();
    goldBadge.textContent = `🪙 ${currentProfile.gold} G`;
    tabEquip.classList.toggle('is-active', activeTab === 'EQUIP');
    tabBag.classList.toggle('is-active', activeTab === 'BAG');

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
    } else {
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

  const onEntryClick = () => setOpen(true);
  const onBackdropClick = (e: MouseEvent) => {
    if (e.target === backdrop) setOpen(false);
  };
  const onClose = () => setOpen(false);
  const onTabEquip = () => {
    activeTab = 'EQUIP';
    render();
  };
  const onTabBag = () => {
    activeTab = 'BAG';
    render();
  };

  entryBtn.addEventListener('click', onEntryClick);
  backdrop.addEventListener('click', onBackdropClick);
  closeBtn.addEventListener('click', onClose);
  tabEquip.addEventListener('click', onTabEquip);
  tabBag.addEventListener('click', onTabBag);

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
      entryBtn.remove();
      miniStatus.remove();
      backdrop.remove();
    },
  };
}
