import type { EquipmentId, RpgLoadoutMap } from './types';

export type KeyItemId = 'flour_slip' | 'brass_wrench' | 'brass_pressure_charm';

export interface KeyItemMeta {
  id: KeyItemId;
  name: string;
  clue: string;
  iconKind: 'slip' | 'wrench' | 'charm';
  keepPermanent: boolean;
}

export const KEY_ITEMS_LIST: ReadonlyArray<KeyItemMeta> = [
  {
    id: 'flour_slip',
    name: '压皱的面粉提货单',
    clue: '落款写着北旧城面包房周叔，在晴昼河镇杂货铺旁的旧麻袋底翻出来的。',
    iconKind: 'slip',
    keepPermanent: false,
  },
  {
    id: 'brass_wrench',
    name: '六角黄铜扳手',
    clue: '周叔归还的专用重型黄铜扳手，能拧开风车草坡的旧检修箱以及林地与暗渠里的六角水闸阀门。',
    iconKind: 'wrench',
    keepPermanent: true,
  },
  {
    id: 'brass_pressure_charm',
    name: '黄铜稳压徽章',
    clue: '旧水闸暗渠守关宝箱所得的精密稳压铜徽：表世界交锋开局全队士气 +5（不影响深层推演）。',
    iconKind: 'charm',
    keepPermanent: true,
  },
];

export const KEY_ITEM_MAP: Readonly<Record<KeyItemId, KeyItemMeta>> = Object.fromEntries(
  KEY_ITEMS_LIST.map((item) => [item.id, item]),
) as Record<KeyItemId, KeyItemMeta>;

export function isKeyItemId(id: string): id is KeyItemId {
  return id in KEY_ITEM_MAP;
}

export type RustyBoxQuestPhase = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export interface RustyBoxQuestState {
  boxInspected: boolean;
  chenAsked: boolean;
  shopkeeperAsked: boolean;
  zhouAsked: boolean;
  slipTaken: boolean;
  wrenchObtained: boolean;
  boxOpened: boolean;
}

export interface ExplorationQuestsState {
  rusty_box_quest: RustyBoxQuestState;
}

export const RUSTY_BOX_REWARD_GOLD = 35;
export const RUSTY_BOX_REWARD_EQUIPMENT: EquipmentId = 'breeze_boots';
export const OVERWORLD_BREEZE_BOOTS_MULTIPLIER = 1.15;

export function createInitialRustyBoxQuest(): RustyBoxQuestState {
  return {
    boxInspected: false,
    chenAsked: false,
    shopkeeperAsked: false,
    zhouAsked: false,
    slipTaken: false,
    wrenchObtained: false,
    boxOpened: false,
  };
}

export function sanitizeRustyBoxQuest(raw: unknown): RustyBoxQuestState {
  const base = createInitialRustyBoxQuest();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<Record<keyof RustyBoxQuestState, unknown>>;
  if (obj.boxInspected === true) base.boxInspected = true;
  if (obj.chenAsked === true) base.chenAsked = true;
  if (obj.shopkeeperAsked === true) base.shopkeeperAsked = true;
  if (obj.zhouAsked === true) base.zhouAsked = true;
  if (obj.slipTaken === true) base.slipTaken = true;
  if (obj.wrenchObtained === true) base.wrenchObtained = true;
  if (obj.boxOpened === true) base.boxOpened = true;
  return base;
}

export function getRustyBoxQuestPhase(q: RustyBoxQuestState): RustyBoxQuestPhase {
  if (q.boxOpened) return 'COMPLETED';
  if (
    q.boxInspected ||
    q.chenAsked ||
    q.shopkeeperAsked ||
    q.zhouAsked ||
    q.slipTaken ||
    q.wrenchObtained
  ) {
    return 'IN_PROGRESS';
  }
  return 'NOT_STARTED';
}

export function getExplorationMemo(
  q: RustyBoxQuestState,
  keyItems: readonly KeyItemId[],
): string | null {
  if (getRustyBoxQuestPhase(q) === 'NOT_STARTED') return null;
  if (q.boxOpened) return '已完成：撬开了风车草坡的旧检修箱';
  if (q.wrenchObtained || keyItems.includes('brass_wrench')) {
    return '已拿到「六角黄铜扳手」，回风车草坡撬开大风车旁的旧检修箱。';
  }
  if (q.slipTaken || keyItems.includes('flour_slip')) {
    return '捡到了落款周叔的「压皱的面粉提货单」，去北旧城面包房交给周叔。';
  }
  if (q.shopkeeperAsked) {
    return '林伯说面粉提货单大概掉在杂货铺旁的旧麻袋堆里，去翻找看看。';
  }
  if (q.zhouAsked) {
    return '北旧城周叔借走了风车扳手，正等着晴昼河镇杂货铺的面粉提货单。';
  }
  if (q.chenAsked) {
    return '陈伯把六角扳手借给北旧城周叔了，或许先去晴昼河镇杂货铺打听面粉单子。';
  }
  return '风车草坡大风车旁的铁皮检修箱锈死了，问问守风车的陈伯有没有趁手工具。';
}

/** Pure overworld movement speed multiplier (never affects tactical battle engine). */
export function getOverworldSpeedMultiplier(profile: {
  loadouts: RpgLoadoutMap;
  rpgParty?: { members: Record<string, { gear: { FOOTWEAR: string | null } }> };
}): number {
  const obsBoot = profile.loadouts['ally-observer']?.footwear;
  const pushBoot = profile.loadouts['ally-pusher']?.footwear;
  const trvPartyBoot = profile.rpgParty?.members?.traveler?.gear?.FOOTWEAR;
  const obsPartyBoot = profile.rpgParty?.members?.observer?.gear?.FOOTWEAR;
  if (
    obsBoot === 'breeze_boots' ||
    pushBoot === 'breeze_boots' ||
    trvPartyBoot === 'breeze_boots' ||
    obsPartyBoot === 'breeze_boots'
  ) {
    return OVERWORLD_BREEZE_BOOTS_MULTIPLIER;
  }
  return 1.0;
}
