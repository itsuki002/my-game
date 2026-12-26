import {
  CONSUMABLES_LIST,
  CONSUMABLE_MAX_STACK,
  EQUIPMENT_LIST,
  type RpgActionResult,
  type RpgProfileState,
} from '../logic/RpgInventory';
import type { ConsumableId, EquipmentId } from '../logic/types';

export interface ShopUICallbacks {
  onBuyConsumable: (id: ConsumableId) => RpgActionResult;
  onBuyEquipment: (id: EquipmentId) => RpgActionResult;
  onVisibilityChange?: (open: boolean) => void;
}

export interface ShopUIHandle {
  open: (profile: RpgProfileState) => void;
  close: () => void;
  isOpen: () => boolean;
  updateProfile: (profile: RpgProfileState) => void;
  dispose: () => void;
}

type ShopTab = 'CONSUMABLES' | 'EQUIPMENT';

export function mountShopUI(
  container: HTMLElement,
  callbacks: ShopUICallbacks,
): ShopUIHandle {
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
  title.textContent = '广场杂货铺';
  const goldBadge = document.createElement('span');
  goldBadge.className = 'rpg-gold-badge';
  titleWrap.append(title, goldBadge);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'enemy-inspector-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '关闭商店');
  header.append(titleWrap, closeBtn);

  const tabs = document.createElement('div');
  tabs.className = 'rpg-tabs';
  const tabCons = document.createElement('button');
  tabCons.type = 'button';
  tabCons.className = 'rpg-tab';
  tabCons.textContent = '消耗品';
  const tabEquip = document.createElement('button');
  tabEquip.type = 'button';
  tabEquip.className = 'rpg-tab';
  tabEquip.textContent = '装备';
  tabs.append(tabCons, tabEquip);

  const feedbackEl = document.createElement('div');
  feedbackEl.className = 'rpg-modal-feedback';
  feedbackEl.style.display = 'none';

  const body = document.createElement('div');
  body.className = 'rpg-modal-list';

  modal.append(header, tabs, feedbackEl, body);
  backdrop.appendChild(modal);
  container.appendChild(backdrop);

  let isModalOpen = false;
  let activeTab: ShopTab = 'CONSUMABLES';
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
    }, 2000);
  };

  const render = () => {
    if (!currentProfile) return;
    goldBadge.textContent = `🪙 ${currentProfile.gold} G`;
    tabCons.classList.toggle('is-active', activeTab === 'CONSUMABLES');
    tabEquip.classList.toggle('is-active', activeTab === 'EQUIPMENT');

    body.innerHTML = '';
    if (activeTab === 'CONSUMABLES') {
      for (const item of CONSUMABLES_LIST) {
        const owned = currentProfile.consumables[item.id] ?? 0;
        const maxed = owned >= CONSUMABLE_MAX_STACK;
        const cantAfford = currentProfile.gold < item.price;

        const card = document.createElement('div');
        card.className = 'rpg-item-card';

        const info = document.createElement('div');
        info.className = 'rpg-item-info';
        const nameRow = document.createElement('div');
        nameRow.className = 'rpg-item-name-row';
        const name = document.createElement('span');
        name.className = 'rpg-item-name';
        name.textContent = item.name;
        const count = document.createElement('span');
        count.className = 'rpg-item-meta';
        count.textContent = `持有 ${owned}/${CONSUMABLE_MAX_STACK}`;
        nameRow.append(name, count);
        const desc = document.createElement('div');
        desc.className = 'rpg-item-desc';
        desc.textContent = item.description;
        info.append(nameRow, desc);

        const buyBtn = document.createElement('button');
        buyBtn.type = 'button';
        buyBtn.className = 'tactical-btn tactical-btn-primary rpg-buy-btn';
        buyBtn.textContent = maxed ? '已满' : `${item.price} G`;
        buyBtn.disabled = maxed || cantAfford;
        buyBtn.addEventListener('click', () => {
          const res = callbacks.onBuyConsumable(item.id);
          showFeedback(res.message, res.ok);
        });

        card.append(info, buyBtn);
        body.appendChild(card);
      }
    } else {
      for (const item of EQUIPMENT_LIST) {
        if (item.source !== 'SHOP' || item.price === null) continue;
        const owned = currentProfile.ownedEquipment.includes(item.id);
        const cantAfford = currentProfile.gold < item.price;

        const card = document.createElement('div');
        card.className = 'rpg-item-card';

        const info = document.createElement('div');
        info.className = 'rpg-item-info';
        const nameRow = document.createElement('div');
        nameRow.className = 'rpg-item-name-row';
        const name = document.createElement('span');
        name.className = 'rpg-item-name';
        name.textContent = item.name;
        const slotTag = document.createElement('span');
        slotTag.className = 'rpg-item-meta';
        slotTag.textContent = owned
          ? `${item.slot === 'FOOTWEAR' ? '鞋履' : '随身物件'} · 已拥有`
          : item.slot === 'FOOTWEAR'
            ? '鞋履'
            : '随身物件';
        nameRow.append(name, slotTag);
        const desc = document.createElement('div');
        desc.className = 'rpg-item-desc';
        desc.textContent = item.description;
        info.append(nameRow, desc);

        const buyBtn = document.createElement('button');
        buyBtn.type = 'button';
        buyBtn.className = 'tactical-btn tactical-btn-primary rpg-buy-btn';
        buyBtn.textContent = owned ? '已购' : `${item.price} G`;
        buyBtn.disabled = owned || cantAfford;
        buyBtn.addEventListener('click', () => {
          const res = callbacks.onBuyEquipment(item.id);
          showFeedback(res.message, res.ok);
        });

        card.append(info, buyBtn);
        body.appendChild(card);
      }
    }
  };

  const setOpen = (next: boolean) => {
    isModalOpen = next;
    backdrop.style.display = next ? 'flex' : 'none';
    if (!next && feedbackTimer !== null) {
      window.clearTimeout(feedbackTimer);
      feedbackTimer = null;
      feedbackEl.style.display = 'none';
    }
    callbacks.onVisibilityChange?.(next);
  };

  const onBackdropClick = (e: MouseEvent) => {
    if (e.target === backdrop) setOpen(false);
  };
  const onClose = () => setOpen(false);
  const onTabCons = () => {
    activeTab = 'CONSUMABLES';
    render();
  };
  const onTabEquip = () => {
    activeTab = 'EQUIPMENT';
    render();
  };

  backdrop.addEventListener('click', onBackdropClick);
  closeBtn.addEventListener('click', onClose);
  tabCons.addEventListener('click', onTabCons);
  tabEquip.addEventListener('click', onTabEquip);

  return {
    open(profile: RpgProfileState) {
      currentProfile = profile;
      render();
      setOpen(true);
    },
    close() {
      setOpen(false);
    },
    isOpen() {
      return isModalOpen;
    },
    updateProfile(profile: RpgProfileState) {
      currentProfile = profile;
      if (isModalOpen) render();
    },
    dispose() {
      if (feedbackTimer !== null) {
        window.clearTimeout(feedbackTimer);
        feedbackTimer = null;
      }
      backdrop.removeEventListener('click', onBackdropClick);
      closeBtn.removeEventListener('click', onClose);
      tabCons.removeEventListener('click', onTabCons);
      tabEquip.removeEventListener('click', onTabEquip);
      backdrop.remove();
    },
  };
}
