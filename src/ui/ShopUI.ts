import { JRPG_ITEM_META } from '../logic/OverworldJrpgBattle';
import {
  CONSUMABLES_LIST,
  CONSUMABLE_MAX_STACK,
  OVERWORLD_GEAR_MAP,
  RPG_GEAR_SLOT_LABELS,
  SHOP_GEAR_OFFERS,
  type OverworldGearId,
  type RpgActionResult,
  type RpgProfileState,
  type RpgStatBlock,
} from '../logic/RpgInventory';
import type { ConsumableId, EquipmentId } from '../logic/types';

export interface ShopUICallbacks {
  onBuyConsumable: (id: ConsumableId) => RpgActionResult;
  onBuyOverworldGear: (gearId: OverworldGearId) => RpgActionResult;
  onBuyEquipment?: (id: EquipmentId) => RpgActionResult;
  onPurchaseSuccess?: () => void;
  onUiClick?: () => void;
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

const STAT_META: ReadonlyArray<{ key: keyof RpgStatBlock; label: string }> = [
  { key: 'maxHp', label: 'HP' },
  { key: 'maxSp', label: 'SP' },
  { key: 'atk', label: '攻' },
  { key: 'def', label: '防' },
  { key: 'spd', label: '速' },
];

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
  tabs.className = 'rpg-tabs rpg-shop-tabs';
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
    }, 2100);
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
        desc.textContent = JRPG_ITEM_META[item.id]?.description ?? item.description;
        info.append(nameRow, desc);

        const buyBtn = document.createElement('button');
        buyBtn.type = 'button';
        buyBtn.className = 'tactical-btn tactical-btn-primary rpg-buy-btn';
        buyBtn.textContent = maxed ? '已满' : `${item.price} G`;
        buyBtn.disabled = maxed || cantAfford;
        buyBtn.addEventListener('click', () => {
          const res = callbacks.onBuyConsumable(item.id);
          if (res.ok) callbacks.onPurchaseSuccess?.();
          else callbacks.onUiClick?.();
          showFeedback(res.message, res.ok);
        });

        card.append(info, buyBtn);
        body.appendChild(card);
      }
    } else {
      for (const offer of SHOP_GEAR_OFFERS) {
        const meta = OVERWORLD_GEAR_MAP[offer.gearId];
        if (!meta) continue;
        const cap = meta.unique ? 1 : 9;
        const ownedCount = currentProfile.rpgParty.ownedGear[offer.gearId] ?? 0;
        const owned = ownedCount >= cap;
        const cantAfford = currentProfile.gold < offer.price;

        const card = document.createElement('div');
        card.className = `rpg-item-card rpg-char-gear-card${owned ? ' is-equipped' : ''}`;

        const info = document.createElement('div');
        info.className = 'rpg-item-info';

        const nameRow = document.createElement('div');
        nameRow.className = 'rpg-item-name-row';
        const name = document.createElement('span');
        name.className = 'rpg-item-name';
        name.textContent = meta.name;

        const slotTag = document.createElement('span');
        slotTag.className = 'rpg-shop-slot-pill';
        slotTag.textContent = RPG_GEAR_SLOT_LABELS[meta.slot];
        nameRow.append(name, slotTag);

        if (owned) {
          const ownedTag = document.createElement('span');
          ownedTag.className = 'rpg-item-badge is-self';
          ownedTag.textContent = '已持有';
          nameRow.appendChild(ownedTag);
        } else {
          const priceTag = document.createElement('span');
          priceTag.className = 'rpg-shop-price-pill';
          priceTag.textContent = `🪙 ${offer.price} G`;
          nameRow.appendChild(priceTag);
        }

        const statRow = document.createElement('div');
        statRow.className = 'rpg-diff-row';
        for (const st of STAT_META) {
          const delta = meta.stats[st.key] ?? 0;
          if (delta === 0) continue;
          const chip = document.createElement('span');
          chip.className = `rpg-diff-chip${delta > 0 ? ' is-pos' : ' is-neg'}`;
          chip.textContent = `${st.label}${delta > 0 ? `+${delta}` : delta}`;
          statRow.appendChild(chip);
        }

        const desc = document.createElement('div');
        desc.className = 'rpg-item-desc';
        desc.textContent = meta.description;
        info.append(nameRow, statRow, desc);

        const buyBtn = document.createElement('button');
        buyBtn.type = 'button';
        if (owned) {
          buyBtn.className = 'tactical-btn rpg-buy-btn rpg-shop-gear-btn is-owned';
          buyBtn.textContent = '已持有';
          buyBtn.disabled = true;
        } else if (cantAfford) {
          buyBtn.className = 'tactical-btn rpg-buy-btn rpg-shop-gear-btn is-poor';
          buyBtn.textContent = '金币不足';
          buyBtn.disabled = true;
        } else {
          buyBtn.className = 'tactical-btn tactical-btn-primary rpg-buy-btn rpg-shop-gear-btn';
          buyBtn.textContent = '购买';
          buyBtn.addEventListener('click', () => {
            const res = callbacks.onBuyOverworldGear(offer.gearId);
            if (res.ok) callbacks.onPurchaseSuccess?.();
            else callbacks.onUiClick?.();
            showFeedback(res.message, res.ok);
          });
        }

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
    if (e.target === backdrop) {
      callbacks.onUiClick?.();
      setOpen(false);
    }
  };
  const onClose = () => {
    callbacks.onUiClick?.();
    setOpen(false);
  };
  const onTabCons = () => {
    callbacks.onUiClick?.();
    activeTab = 'CONSUMABLES';
    render();
  };
  const onTabEquip = () => {
    callbacks.onUiClick?.();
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
