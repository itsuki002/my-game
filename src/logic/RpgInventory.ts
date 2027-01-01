import {
  MATERIALS_LIST,
  MATERIAL_MAP,
  MATERIAL_MAX_STACK,
  MAX_CLAIMED_DEEP_SIM_RUN_IDS,
  OVERWORLD_TUNING_RECIPES,
  OVERWORLD_TUNING_RECIPE_MAP,
  applyTuningRecipe,
  canCraftTuningRecipe,
  claimDeepSimRewardsToInventory,
  computeDeepSimMaterialDrop,
  createEmptyMaterialBag,
  getOverworldTuningBonuses,
  isMaterialId,
  isTuningRecipeId,
  sanitizeAppliedTunings,
  sanitizeClaimedRunIds,
  sanitizeMaterialBag,
  type ApplyTuningResult,
  type ClaimDeepSimRewardResult,
  type DeepSimDropParams,
  type MaterialBag,
  type MaterialId,
  type MaterialMeta,
  type OverworldTuningBonus,
  type OverworldTuningRecipe,
  type TuningRecipeId,
} from './DeepSimRewards.ts';
import {
  KEY_ITEMS_LIST,
  KEY_ITEM_MAP,
  OVERWORLD_BREEZE_BOOTS_MULTIPLIER,
  RUSTY_BOX_REWARD_EQUIPMENT,
  RUSTY_BOX_REWARD_GOLD,
  createInitialRustyBoxQuest,
  getExplorationMemo,
  getOverworldSpeedMultiplier,
  getRustyBoxQuestPhase,
  isKeyItemId,
  sanitizeRustyBoxQuest,
  type ExplorationQuestsState,
  type KeyItemId,
  type KeyItemMeta,
  type RustyBoxQuestPhase,
  type RustyBoxQuestState,
} from './ExplorationQuest.ts';
import {
  isOverworldRegion,
  type OverworldRegionId,
} from './OverworldMap.ts';
import {
  BRASS_PRESSURE_CHARM_ID,
  BRASS_PRESSURE_CHARM_MORALE_BONUS,
  DUNGEON_BOSS_CHEST_POS,
  DUNGEON_BOSS_HALL_ELEVATION,
  DUNGEON_BRIDGE_VALVE_POS,
  DUNGEON_EAST_VALVE_POS,
  DUNGEON_ENEMIES,
  DUNGEON_GUIDE_PLAQUE_POS,
  DUNGEON_MIN_CORRIDOR_WIDTH,
  DUNGEON_SIDE_CHEST_POS,
  DUNGEON_SOUTH_PORTAL_POS,
  DUNGEON_SOUTH_PORTAL_RADIUS,
  DUNGEON_WALK_BOUNDS,
  DUNGEON_WEST_GALLERY_ELEVATION,
  DUNGEON_WORLD_DEPTH,
  DUNGEON_WORLD_WIDTH,
  FOREST_SLUICE_PORTAL_POS,
  FOREST_SLUICE_PORTAL_RADIUS,
  SLUICE_DUNGEON_BOSS_CHEST_ID,
  SLUICE_DUNGEON_CHEST_MATERIALS,
  SLUICE_DUNGEON_SIDE_CHEST_ID,
  SLUICE_DUNGEON_SIDE_CHEST_MATERIALS,
  createDungeonEncounterTracker,
  createInitialSluiceDungeonProgress,
  getDungeonElevation,
  getOverworldCharmMoraleBonus,
  isDungeonBridgePassable,
  isDungeonEastShortcutPassable,
  markDungeonBossDefeatedInState,
  sanitizeSluiceDungeonProgress,
  tryClaimDungeonBossReward,
  tryClaimDungeonSideChest,
  tryOpenDungeonBridgeValve,
  tryOpenDungeonEastShortcutValve,
  tryUnlockForestSluice,
  type DungeonRewardClaimResult,
  type DungeonSideChestClaimResult,
  type SluiceDungeonMutableState,
  type SluiceDungeonProgress,
  type SluiceValveActionResult,
} from './SluiceDungeonState.ts';
import {
  CHEST_FOREST_HIDDEN_ID,
  FOREST_HIDDEN_CHEST_MATERIALS,
  FOREST_HIDDEN_CHEST_POS,
  tryClaimForestHiddenChest,
  type ForestChestClaimResult,
} from './WildForestState.ts';
import {
  ALLY_UNIT_TO_RPG_CHAR,
  OVERWORLD_GEAR_CATALOG,
  OVERWORLD_GEAR_MAP,
  RPG_CHARACTER_DEFS,
  RPG_CHARACTER_IDS,
  RPG_ELEMENT_META,
  RPG_EXP_TABLE,
  RPG_GEAR_SLOTS,
  RPG_GEAR_SLOT_LABELS,
  RPG_MAX_LEVEL,
  RPG_SKILLS_CATALOG,
  RPG_SKILL_MAP,
  RPG_SKILL_SLOT_COUNT,
  RPG_TARGET_SCOPE_LABELS,
  addGearToParty,
  computeCharacterStats,
  computeLevelForExp,
  createInitialRpgPartyState,
  equipGearItem,
  getCharacterSkillPool,
  getGearEquippedCount,
  getGearWearers,
  getLevelExpProgress,
  getOwnedGearIds,
  getUnlockedCharacterSkills,
  grantPartyExp,
  isOverworldGearId,
  previewGearStatDiff,
  sanitizeRpgPartyState,
  setSkillLoadoutSlot,
  unequipGearSlot,
  type CharacterLevelUpEntry,
  type ComputedCharacterStats,
  type GearActionResult,
  type GearStatDiffPreview,
  type GrantPartyExpResult,
  type LevelExpProgress,
  type OverworldGearId,
  type OverworldGearItem,
  type RpgActiveSkill,
  type RpgCharacterDef,
  type RpgCharacterGearSlots,
  type RpgCharacterId,
  type RpgCharacterProgress,
  type RpgElementTag,
  type RpgGearSlot,
  type RpgPartyState,
  type RpgSkillEffectTag,
  type RpgSkillTargetScope,
  type RpgStatBlock,
  type SkillLoadoutActionResult,
} from './RpgCharacterSystem.ts';
import type {
  AllyUnitId,
  ConsumableBag,
  ConsumableId,
  EquipmentId,
  EquipmentSlot,
  QuestStatus,
  RpgLoadoutMap,
} from './types';

export {
  ALLY_UNIT_TO_RPG_CHAR,
  MATERIALS_LIST,
  OVERWORLD_GEAR_CATALOG,
  OVERWORLD_GEAR_MAP,
  RPG_CHARACTER_DEFS,
  RPG_CHARACTER_IDS,
  RPG_ELEMENT_META,
  RPG_EXP_TABLE,
  RPG_GEAR_SLOTS,
  RPG_GEAR_SLOT_LABELS,
  RPG_MAX_LEVEL,
  RPG_SKILLS_CATALOG,
  RPG_SKILL_MAP,
  RPG_SKILL_SLOT_COUNT,
  RPG_TARGET_SCOPE_LABELS,
  addGearToParty,
  computeCharacterStats,
  computeLevelForExp,
  createInitialRpgPartyState,
  equipGearItem,
  getCharacterSkillPool,
  getGearEquippedCount,
  getGearWearers,
  getLevelExpProgress,
  getOwnedGearIds,
  getUnlockedCharacterSkills,
  grantPartyExp,
  isOverworldGearId,
  previewGearStatDiff,
  sanitizeRpgPartyState,
  setSkillLoadoutSlot,
  unequipGearSlot,
  type CharacterLevelUpEntry,
  type ComputedCharacterStats,
  type GearActionResult,
  type GearStatDiffPreview,
  type GrantPartyExpResult,
  type LevelExpProgress,
  type OverworldGearId,
  type OverworldGearItem,
  type RpgActiveSkill,
  type RpgCharacterDef,
  type RpgCharacterGearSlots,
  type RpgCharacterId,
  type RpgCharacterProgress,
  type RpgElementTag,
  type RpgGearSlot,
  type RpgPartyState,
  type RpgSkillEffectTag,
  type RpgSkillTargetScope,
  type RpgStatBlock,
  type SkillLoadoutActionResult,
  MATERIAL_MAP,
  MATERIAL_MAX_STACK,
  MAX_CLAIMED_DEEP_SIM_RUN_IDS,
  OVERWORLD_TUNING_RECIPES,
  OVERWORLD_TUNING_RECIPE_MAP,
  applyTuningRecipe,
  canCraftTuningRecipe,
  claimDeepSimRewardsToInventory,
  computeDeepSimMaterialDrop,
  createEmptyMaterialBag,
  getOverworldTuningBonuses,
  isMaterialId,
  isTuningRecipeId,
  sanitizeAppliedTunings,
  sanitizeClaimedRunIds,
  sanitizeMaterialBag,
  KEY_ITEMS_LIST,
  KEY_ITEM_MAP,
  OVERWORLD_BREEZE_BOOTS_MULTIPLIER,
  RUSTY_BOX_REWARD_EQUIPMENT,
  RUSTY_BOX_REWARD_GOLD,
  createInitialRustyBoxQuest,
  getExplorationMemo,
  getOverworldSpeedMultiplier,
  getRustyBoxQuestPhase,
  isKeyItemId,
  sanitizeRustyBoxQuest,
  BRASS_PRESSURE_CHARM_ID,
  BRASS_PRESSURE_CHARM_MORALE_BONUS,
  DUNGEON_BOSS_CHEST_POS,
  DUNGEON_BOSS_HALL_ELEVATION,
  DUNGEON_BRIDGE_VALVE_POS,
  DUNGEON_EAST_VALVE_POS,
  DUNGEON_ENEMIES,
  DUNGEON_GUIDE_PLAQUE_POS,
  DUNGEON_MIN_CORRIDOR_WIDTH,
  DUNGEON_SIDE_CHEST_POS,
  DUNGEON_SOUTH_PORTAL_POS,
  DUNGEON_SOUTH_PORTAL_RADIUS,
  DUNGEON_WALK_BOUNDS,
  DUNGEON_WEST_GALLERY_ELEVATION,
  DUNGEON_WORLD_DEPTH,
  DUNGEON_WORLD_WIDTH,
  FOREST_SLUICE_PORTAL_POS,
  FOREST_SLUICE_PORTAL_RADIUS,
  SLUICE_DUNGEON_BOSS_CHEST_ID,
  SLUICE_DUNGEON_CHEST_MATERIALS,
  SLUICE_DUNGEON_SIDE_CHEST_ID,
  SLUICE_DUNGEON_SIDE_CHEST_MATERIALS,
  createDungeonEncounterTracker,
  createInitialSluiceDungeonProgress,
  getDungeonElevation,
  getOverworldCharmMoraleBonus,
  isDungeonBridgePassable,
  isDungeonEastShortcutPassable,
  markDungeonBossDefeatedInState,
  sanitizeSluiceDungeonProgress,
  tryClaimDungeonBossReward,
  tryClaimDungeonSideChest,
  tryOpenDungeonBridgeValve,
  tryOpenDungeonEastShortcutValve,
  tryUnlockForestSluice,
  CHEST_FOREST_HIDDEN_ID,
  FOREST_HIDDEN_CHEST_MATERIALS,
  FOREST_HIDDEN_CHEST_POS,
  tryClaimForestHiddenChest,
  type ApplyTuningResult,
  type ClaimDeepSimRewardResult,
  type DeepSimDropParams,
  type MaterialBag,
  type MaterialId,
  type MaterialMeta,
  type OverworldTuningBonus,
  type OverworldTuningRecipe,
  type TuningRecipeId,
  type ExplorationQuestsState,
  type KeyItemId,
  type KeyItemMeta,
  type RustyBoxQuestPhase,
  type RustyBoxQuestState,
  type DungeonRewardClaimResult,
  type DungeonSideChestClaimResult,
  type SluiceDungeonMutableState,
  type SluiceDungeonProgress,
  type SluiceValveActionResult,
  type ForestChestClaimResult,
};

export const CONSUMABLE_MAX_STACK = 5;
export const INITIAL_RPG_GOLD = 60;
export const RPG_VICTORY_GOLD = 25;
export const CHEST_PLATEAU_ID = 'plateau-chest';
export const CHEST_PLATEAU_GOLD = 30;
export const CHEST_MEADOW_ID = 'meadow-chest';
export const CHEST_MEADOW_GOLD = 35;
export const CHEST_MEADOW_CONSUMABLE: ConsumableId = 'POCKET_SPRING';
export const CHEST_NORTH_CITY_STREET_ID = 'north-city-street-chest';
export const CHEST_NORTH_CITY_STREET_GOLD = 25;
export const CHEST_NORTH_CITY_STREET_CONSUMABLE: ConsumableId = 'HOT_COCOA';
export const CHEST_NORTH_CITY_ALLEY_ID = 'north-city-alley-chest';
export const CHEST_NORTH_CITY_ALLEY_GOLD = 30;
export const CHEST_NORTH_CITY_ALLEY_CONSUMABLE: ConsumableId = 'SMOKE_BOMB';
export const QUEST_PARCEL_GOLD = 40;
export const RPG_STORAGE_KEY = 'hd2d_sunny_town_rpg_profile_v1';

export interface ConsumableMeta {
  id: ConsumableId;
  name: string;
  price: number;
  targetMode: 'INSTANT' | 'ALLY' | 'EMPTY_TILE';
  description: string;
}

export interface EquipmentMeta {
  id: EquipmentId;
  name: string;
  slot: EquipmentSlot;
  price: number | null;
  source: 'SHOP' | 'CHEST' | 'QUEST';
  description: string;
}

export interface RpgProfileState {
  gold: number;
  consumables: ConsumableBag;
  ownedEquipment: EquipmentId[];
  loadouts: RpgLoadoutMap;
  openedChests: string[];
  questState: QuestStatus;
  currentRegion: OverworldRegionId;
  npcDialogueProgress: Record<string, number>;
  keyItems: KeyItemId[];
  quests: ExplorationQuestsState;
  materials: MaterialBag;
  claimedDeepSimRunIds: string[];
  appliedTunings: TuningRecipeId[];
  sluiceDungeon: SluiceDungeonProgress;
  rpgParty: RpgPartyState;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const CONSUMABLES_LIST: ReadonlyArray<ConsumableMeta> = [
  {
    id: 'HOT_COCOA',
    name: '热可可',
    price: 15,
    targetMode: 'INSTANT',
    description: '立即回复 +1 AP（最高至上限 +2）。',
  },
  {
    id: 'HERB_BANDAGE',
    name: '草药绷带',
    price: 20,
    targetMode: 'ALLY',
    description: '为指定我方单位回复 2 HP（不超上限）。',
  },
  {
    id: 'SMOKE_BOMB',
    name: '烟雾弹',
    price: 25,
    targetMode: 'EMPTY_TILE',
    description: '在指定空地生成持续 1 回合的烟雾格（可通行，阻断错焦放映机光柱）。',
  },
  {
    id: 'POCKET_SPRING',
    name: '便携弹簧',
    price: 30,
    targetMode: 'EMPTY_TILE',
    description: '在指定空地埋设弹簧，任意单位移入或被推入时沿方向再弹飞 1 格（可触发互撞）。',
  },
];

export const EQUIPMENT_LIST: ReadonlyArray<EquipmentMeta> = [
  {
    id: 'BOOT_LIGHT',
    name: '轻便皮靴',
    slot: 'FOOTWEAR',
    price: 45,
    source: 'SHOP',
    description: '每场战斗第 1 回合，该角色可额外移动 1 次（移动 2/2）。',
  },
  {
    id: 'BOOT_CLEATS',
    name: '防滑钉鞋',
    slot: 'FOOTWEAR',
    price: 50,
    source: 'SHOP',
    description: '免疫位移击退，且主动移动范围 +1 格。',
  },
  {
    id: 'BOOT_WADING',
    name: '涉水短靴',
    slot: 'FOOTWEAR',
    price: null,
    source: 'CHEST',
    description: '移动时可跨越 1 格障碍物或裂隙。',
  },
  {
    id: 'breeze_boots',
    name: '顺风轻皮靴',
    slot: 'FOOTWEAR',
    price: null,
    source: 'QUEST',
    description: '轻巧透气的表世界旅行皮靴：表世界漫步移速 +15%（任意角色穿戴生效，不影响里世界战棋）。',
  },
  {
    id: 'KEEP_WATCH',
    name: '旧怀表',
    slot: 'KEEPSAKE',
    price: 55,
    source: 'SHOP',
    description: '战斗第 1 回合全队额外 +1 AP。',
  },
  {
    id: 'KEEP_KNUCKLE',
    name: '铜指虎',
    slot: 'KEEPSAKE',
    price: null,
    source: 'QUEST',
    description: '该角色推撞触发单位互撞时，碰撞双方额外 +1 伤害。',
  },
  {
    id: 'KEEP_WHISTLE',
    name: '急救哨',
    slot: 'KEEPSAKE',
    price: 40,
    source: 'SHOP',
    description: '每场战斗首次受击时抵消 1 点伤害。',
  },
];

export interface ShopGearOffer {
  gearId: OverworldGearId;
  price: number;
}

/** Town shop 4-slot overworld gear catalog (distinct from legacy deep-sim EQUIPMENT_LIST). */
export const SHOP_GEAR_OFFERS: ReadonlyArray<ShopGearOffer> = [
  { gearId: 'tempered_gale_blade', price: 85 },
  { gearId: 'prism_observatory_rod', price: 90 },
  { gearId: 'river_guard_coat', price: 80 },
  { gearId: 'brass_plate_vest', price: 110 },
  { gearId: 'cobble_stride_boots', price: 70 },
  { gearId: 'sunlit_compass', price: 95 },
];

export const SHOP_GEAR_OFFER_MAP: Readonly<Partial<Record<OverworldGearId, ShopGearOffer>>> =
  Object.fromEntries(SHOP_GEAR_OFFERS.map((o) => [o.gearId, o]));

export const CONSUMABLE_MAP: Readonly<Record<ConsumableId, ConsumableMeta>> = Object.fromEntries(
  CONSUMABLES_LIST.map((c) => [c.id, c]),
) as Record<ConsumableId, ConsumableMeta>;

export const EQUIPMENT_MAP: Readonly<Record<EquipmentId, EquipmentMeta>> = Object.fromEntries(
  EQUIPMENT_LIST.map((e) => [e.id, e]),
) as Record<EquipmentId, EquipmentMeta>;

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createEmptyBag(): ConsumableBag {
  return {
    HOT_COCOA: 0,
    HERB_BANDAGE: 0,
    SMOKE_BOMB: 0,
    POCKET_SPRING: 0,
  };
}

export function createInitialRpgProfile(): RpgProfileState {
  return {
    gold: INITIAL_RPG_GOLD,
    consumables: createEmptyBag(),
    ownedEquipment: [],
    loadouts: {
      'ally-observer': { footwear: null, keepsake: null },
      'ally-pusher': { footwear: null, keepsake: null },
    },
    openedChests: [],
    questState: 'NOT_STARTED',
    currentRegion: 'sunny_town',
    npcDialogueProgress: {},
    keyItems: [],
    quests: {
      rusty_box_quest: createInitialRustyBoxQuest(),
    },
    materials: createEmptyMaterialBag(),
    claimedDeepSimRunIds: [],
    appliedTunings: [],
    sluiceDungeon: createInitialSluiceDungeonProgress(),
    rpgParty: createInitialRpgPartyState(),
  };
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeLoadedProfile(raw: unknown): RpgProfileState {
  const base = createInitialRpgProfile();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<RpgProfileState>;

  if (typeof obj.gold === 'number' && Number.isFinite(obj.gold) && obj.gold >= 0) {
    base.gold = Math.floor(obj.gold);
  }
  if (obj.consumables && typeof obj.consumables === 'object') {
    for (const meta of CONSUMABLES_LIST) {
      const val = (obj.consumables as Record<string, unknown>)[meta.id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        base.consumables[meta.id] = Math.max(0, Math.min(CONSUMABLE_MAX_STACK, Math.floor(val)));
      }
    }
  }
  if (Array.isArray(obj.ownedEquipment)) {
    const valid = new Set<EquipmentId>();
    for (const item of obj.ownedEquipment) {
      if (typeof item === 'string' && item in EQUIPMENT_MAP) {
        valid.add(item as EquipmentId);
      }
    }
    base.ownedEquipment = [...valid];
  }
  const ownedSet = new Set(base.ownedEquipment);
  if (obj.loadouts && typeof obj.loadouts === 'object') {
    const used = new Set<EquipmentId>();
    for (const unitId of ['ally-observer', 'ally-pusher'] as AllyUnitId[]) {
      const slotRaw = (obj.loadouts as Record<string, unknown>)[unitId];
      if (!slotRaw || typeof slotRaw !== 'object') continue;
      const sr = slotRaw as { footwear?: unknown; keepsake?: unknown };
      if (
        typeof sr.footwear === 'string' &&
        ownedSet.has(sr.footwear as EquipmentId) &&
        EQUIPMENT_MAP[sr.footwear as EquipmentId].slot === 'FOOTWEAR' &&
        !used.has(sr.footwear as EquipmentId)
      ) {
        base.loadouts[unitId].footwear = sr.footwear as EquipmentId;
        used.add(sr.footwear as EquipmentId);
      }
      if (
        typeof sr.keepsake === 'string' &&
        ownedSet.has(sr.keepsake as EquipmentId) &&
        EQUIPMENT_MAP[sr.keepsake as EquipmentId].slot === 'KEEPSAKE' &&
        !used.has(sr.keepsake as EquipmentId)
      ) {
        base.loadouts[unitId].keepsake = sr.keepsake as EquipmentId;
        used.add(sr.keepsake as EquipmentId);
      }
    }
  }
  if (Array.isArray(obj.openedChests)) {
    base.openedChests = [...new Set(obj.openedChests.filter((c): c is string => typeof c === 'string'))];
  }
  if (
    obj.questState === 'NOT_STARTED' ||
    obj.questState === 'ACCEPTED' ||
    obj.questState === 'PARCEL_FOUND' ||
    obj.questState === 'COMPLETED'
  ) {
    base.questState = obj.questState;
  }
  if (typeof obj.currentRegion === 'string' && isOverworldRegion(obj.currentRegion)) {
    base.currentRegion = obj.currentRegion;
  } else {
    base.currentRegion = 'sunny_town';
  }
  if (obj.npcDialogueProgress && typeof obj.npcDialogueProgress === 'object' && !Array.isArray(obj.npcDialogueProgress)) {
    const progress: Record<string, number> = {};
    for (const [npcId, count] of Object.entries(obj.npcDialogueProgress)) {
      if (typeof count === 'number' && Number.isFinite(count) && count > 0) {
        progress[npcId] = Math.floor(count);
      }
    }
    base.npcDialogueProgress = progress;
  }
  if (Array.isArray(obj.keyItems)) {
    const validKeys = new Set<KeyItemId>();
    for (const item of obj.keyItems) {
      if (typeof item === 'string' && isKeyItemId(item)) {
        validKeys.add(item);
      }
    }
    base.keyItems = [...validKeys];
  }
  if (obj.quests && typeof obj.quests === 'object' && !Array.isArray(obj.quests)) {
    const qRaw = (obj.quests as Partial<ExplorationQuestsState>).rusty_box_quest;
    base.quests = {
      rusty_box_quest: sanitizeRustyBoxQuest(qRaw),
    };
  }
  base.materials = sanitizeMaterialBag(obj.materials);
  base.claimedDeepSimRunIds = sanitizeClaimedRunIds(obj.claimedDeepSimRunIds);
  base.appliedTunings = sanitizeAppliedTunings(obj.appliedTunings);
  base.sluiceDungeon = sanitizeSluiceDungeonProgress(obj.sluiceDungeon);
  if (base.openedChests.includes(SLUICE_DUNGEON_SIDE_CHEST_ID)) {
    base.sluiceDungeon.dungeonSideChestOpened = true;
  } else if (base.sluiceDungeon.dungeonSideChestOpened) {
    base.openedChests.push(SLUICE_DUNGEON_SIDE_CHEST_ID);
  }
  base.rpgParty = sanitizeRpgPartyState(obj.rpgParty, {
    ownedEquipment: base.ownedEquipment,
    keyItems: base.keyItems,
    loadouts: base.loadouts,
  });
  return base;
}

export interface RpgActionResult {
  ok: boolean;
  message: string;
  goldDelta?: number;
  equipmentGained?: EquipmentId;
  overworldGearGained?: OverworldGearId;
  consumableGained?: ConsumableId;
  keyItemGained?: KeyItemId;
  keyItemConsumed?: KeyItemId;
  materialsGained?: MaterialBag;
}

export class RpgProfileManager {
  private state: RpgProfileState;
  private storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
    this.state = this.loadFromStorage();
  }

  private loadFromStorage(): RpgProfileState {
    if (!this.storage) return createInitialRpgProfile();
    try {
      const text = this.storage.getItem(RPG_STORAGE_KEY);
      if (!text) return createInitialRpgProfile();
      return sanitizeLoadedProfile(JSON.parse(text));
    } catch {
      return createInitialRpgProfile();
    }
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(RPG_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota/sandbox failures
    }
  }

  public getState(): RpgProfileState {
    return cloneValue(this.state);
  }

  public buyConsumable(id: ConsumableId): RpgActionResult {
    const meta = CONSUMABLE_MAP[id];
    const current = this.state.consumables[id];
    if (current >= CONSUMABLE_MAX_STACK) {
      return { ok: false, message: `${meta.name}已达持有上限（${CONSUMABLE_MAX_STACK}）` };
    }
    if (this.state.gold < meta.price) {
      return { ok: false, message: `金币不足（需要 ${meta.price} G）` };
    }
    this.state.gold -= meta.price;
    this.state.consumables[id] = current + 1;
    this.persist();
    return { ok: true, message: `已购入「${meta.name}」`, goldDelta: -meta.price };
  }

  public buyEquipment(id: EquipmentId): RpgActionResult {
    const meta = EQUIPMENT_MAP[id];
    if (meta.price === null || meta.source !== 'SHOP') {
      return { ok: false, message: '该装备无法在商店购买' };
    }
    if (this.state.ownedEquipment.includes(id)) {
      return { ok: false, message: `已拥有「${meta.name}」` };
    }
    if (this.state.gold < meta.price) {
      return { ok: false, message: `金币不足（需要 ${meta.price} G）` };
    }
    this.state.gold -= meta.price;
    this.state.ownedEquipment.push(id);
    this.persist();
    return { ok: true, message: `已购入装备「${meta.name}」`, goldDelta: -meta.price, equipmentGained: id };
  }

  public buyOverworldGear(gearId: OverworldGearId): RpgActionResult {
    const offer = SHOP_GEAR_OFFER_MAP[gearId];
    const meta = OVERWORLD_GEAR_MAP[gearId];
    if (!offer || !meta) {
      return { ok: false, message: '该装备未在商店上架' };
    }
    const owned = Math.max(0, Math.floor(this.state.rpgParty.ownedGear[gearId] ?? 0));
    const cap = meta.unique ? 1 : 9;
    if (owned >= cap) {
      return { ok: false, message: `已持有「${meta.name}」` };
    }
    if (this.state.gold < offer.price) {
      return { ok: false, message: `金币不足（需要 ${offer.price} G）` };
    }
    this.state.gold -= offer.price;
    addGearToParty(this.state.rpgParty, gearId, 1);
    this.persist();
    return {
      ok: true,
      message: `已购入「${meta.name}」，可在「角色」面板穿戴！`,
      goldDelta: -offer.price,
      overworldGearGained: gearId,
    };
  }

  public addOverworldVictoryResources(
    coins: number,
    materials: Partial<MaterialBag>,
  ): { goldAdded: number; materialsAdded: MaterialBag } {
    const goldAdded = Math.max(0, Math.floor(Number.isFinite(coins) ? coins : 0));
    this.state.gold += goldAdded;

    const materialsAdded = createEmptyMaterialBag();
    let anyMatAdded = false;
    for (const meta of MATERIALS_LIST) {
      const raw = materials[meta.id] ?? 0;
      const gain = Math.max(0, Math.floor(Number.isFinite(raw) ? raw : 0));
      const before = this.state.materials[meta.id] ?? 0;
      const after = Math.min(MATERIAL_MAX_STACK, before + gain);
      this.state.materials[meta.id] = after;
      const delta = after - before;
      materialsAdded[meta.id] = delta;
      if (delta > 0) anyMatAdded = true;
    }

    if (goldAdded > 0 || anyMatAdded) {
      this.persist();
    }
    return { goldAdded, materialsAdded };
  }

  public getEquippedOwner(itemId: EquipmentId): AllyUnitId | null {
    for (const unitId of ['ally-observer', 'ally-pusher'] as AllyUnitId[]) {
      const l = this.state.loadouts[unitId];
      if (l.footwear === itemId || l.keepsake === itemId) return unitId;
    }
    return null;
  }

  public equipItem(unitId: AllyUnitId, itemId: EquipmentId): RpgActionResult {
    if (!this.state.ownedEquipment.includes(itemId)) {
      return { ok: false, message: '尚未拥有该装备' };
    }
    const meta = EQUIPMENT_MAP[itemId];
    // Auto-unequip if worn by the other ally
    const previousOwner = this.getEquippedOwner(itemId);
    if (previousOwner && previousOwner !== unitId) {
      if (meta.slot === 'FOOTWEAR') this.state.loadouts[previousOwner].footwear = null;
      else this.state.loadouts[previousOwner].keepsake = null;
    }
    const replacedItem =
      meta.slot === 'FOOTWEAR'
        ? this.state.loadouts[unitId].footwear
        : this.state.loadouts[unitId].keepsake;
    if (meta.slot === 'FOOTWEAR') {
      this.state.loadouts[unitId].footwear = itemId;
    } else {
      this.state.loadouts[unitId].keepsake = itemId;
    }
    if (itemId === 'breeze_boots') {
      addGearToParty(this.state.rpgParty, 'breeze_boots', 1);
      equipGearItem(
        this.state.rpgParty,
        ALLY_UNIT_TO_RPG_CHAR[unitId],
        'FOOTWEAR',
        'breeze_boots',
        this.state,
      );
    } else if (replacedItem === 'breeze_boots') {
      const charId = ALLY_UNIT_TO_RPG_CHAR[unitId];
      if (this.state.rpgParty.members[charId].gear.FOOTWEAR === 'breeze_boots') {
        unequipGearSlot(this.state.rpgParty, charId, 'FOOTWEAR', this.state);
      }
    }
    this.persist();
    const transferred = previousOwner && previousOwner !== unitId;
    return {
      ok: true,
      message: transferred ? `已将「${meta.name}」转移并穿戴` : `已穿戴「${meta.name}」`,
    };
  }

  public unequipSlot(unitId: AllyUnitId, slot: EquipmentSlot): RpgActionResult {
    const prevItem = slot === 'FOOTWEAR' ? this.state.loadouts[unitId].footwear : this.state.loadouts[unitId].keepsake;
    if (slot === 'FOOTWEAR') {
      this.state.loadouts[unitId].footwear = null;
    } else {
      this.state.loadouts[unitId].keepsake = null;
    }
    if (prevItem === 'breeze_boots') {
      const charId = ALLY_UNIT_TO_RPG_CHAR[unitId];
      if (this.state.rpgParty.members[charId].gear.FOOTWEAR === 'breeze_boots') {
        unequipGearSlot(this.state.rpgParty, charId, 'FOOTWEAR', this.state);
      }
    }
    this.persist();
    return { ok: true, message: '已卸下装备' };
  }

  public isChestOpened(chestId: string): boolean {
    return this.state.openedChests.includes(chestId);
  }

  public openChest(chestId: string): RpgActionResult {
    if (chestId === CHEST_FOREST_HIDDEN_ID) {
      const res = tryClaimForestHiddenChest(this.state);
      if (res.ok) {
        this.persist();
      }
      return {
        ok: res.ok,
        message: res.message,
        materialsGained: res.materialsGained,
      };
    }
    if (chestId === SLUICE_DUNGEON_SIDE_CHEST_ID) {
      const res = tryClaimDungeonSideChest(this.state);
      if (res.ok) {
        this.persist();
      }
      return {
        ok: res.ok,
        message: res.message,
        materialsGained: res.materialsGained,
      };
    }
    if (this.state.openedChests.includes(chestId)) {
      return { ok: false, message: '宝箱已经空了' };
    }
    if (chestId === CHEST_PLATEAU_ID) {
      this.state.openedChests.push(chestId);
      this.state.gold += CHEST_PLATEAU_GOLD;
      if (!this.state.ownedEquipment.includes('BOOT_WADING')) {
        this.state.ownedEquipment.push('BOOT_WADING');
      }
      this.persist();
      return {
        ok: true,
        message: `获得 ${CHEST_PLATEAU_GOLD} G 与鞋履「涉水短靴」`,
        goldDelta: CHEST_PLATEAU_GOLD,
        equipmentGained: 'BOOT_WADING',
      };
    }
    if (chestId === CHEST_MEADOW_ID) {
      this.state.openedChests.push(chestId);
      if (this.state.consumables[CHEST_MEADOW_CONSUMABLE] < CONSUMABLE_MAX_STACK) {
        this.state.gold += CHEST_MEADOW_GOLD;
        this.state.consumables[CHEST_MEADOW_CONSUMABLE] += 1;
        this.persist();
        return {
          ok: true,
          message: `获得 ${CHEST_MEADOW_GOLD} G 与「${CONSUMABLE_MAP[CHEST_MEADOW_CONSUMABLE].name}」×1`,
          goldDelta: CHEST_MEADOW_GOLD,
          consumableGained: CHEST_MEADOW_CONSUMABLE,
        };
      }
      if (this.state.consumables.HOT_COCOA < CONSUMABLE_MAX_STACK) {
        this.state.gold += CHEST_MEADOW_GOLD;
        this.state.consumables.HOT_COCOA += 1;
        this.persist();
        return {
          ok: true,
          message: `便携弹簧已满，改获 ${CHEST_MEADOW_GOLD} G 与「${CONSUMABLE_MAP.HOT_COCOA.name}」×1`,
          goldDelta: CHEST_MEADOW_GOLD,
          consumableGained: 'HOT_COCOA',
        };
      }
      const fallbackGold = CHEST_MEADOW_GOLD + 15;
      this.state.gold += fallbackGold;
      this.persist();
      return {
        ok: true,
        message: `随身道具已满，折换获得 ${fallbackGold} G`,
        goldDelta: fallbackGold,
      };
    }
    if (chestId === CHEST_NORTH_CITY_STREET_ID) {
      this.state.openedChests.push(chestId);
      if (this.state.consumables[CHEST_NORTH_CITY_STREET_CONSUMABLE] < CONSUMABLE_MAX_STACK) {
        this.state.gold += CHEST_NORTH_CITY_STREET_GOLD;
        this.state.consumables[CHEST_NORTH_CITY_STREET_CONSUMABLE] += 1;
        this.persist();
        return {
          ok: true,
          message: `获得 ${CHEST_NORTH_CITY_STREET_GOLD} G 与「${CONSUMABLE_MAP[CHEST_NORTH_CITY_STREET_CONSUMABLE].name}」×1`,
          goldDelta: CHEST_NORTH_CITY_STREET_GOLD,
          consumableGained: CHEST_NORTH_CITY_STREET_CONSUMABLE,
        };
      }
      if (this.state.consumables.HERB_BANDAGE < CONSUMABLE_MAX_STACK) {
        this.state.gold += CHEST_NORTH_CITY_STREET_GOLD;
        this.state.consumables.HERB_BANDAGE += 1;
        this.persist();
        return {
          ok: true,
          message: `热可可已满，改获 ${CHEST_NORTH_CITY_STREET_GOLD} G 与「${CONSUMABLE_MAP.HERB_BANDAGE.name}」×1`,
          goldDelta: CHEST_NORTH_CITY_STREET_GOLD,
          consumableGained: 'HERB_BANDAGE',
        };
      }
      const fallbackGold = CHEST_NORTH_CITY_STREET_GOLD + 15;
      this.state.gold += fallbackGold;
      this.persist();
      return {
        ok: true,
        message: `随身道具已满，折换获得 ${fallbackGold} G`,
        goldDelta: fallbackGold,
      };
    }
    if (chestId === CHEST_NORTH_CITY_ALLEY_ID) {
      this.state.openedChests.push(chestId);
      if (this.state.consumables[CHEST_NORTH_CITY_ALLEY_CONSUMABLE] < CONSUMABLE_MAX_STACK) {
        this.state.gold += CHEST_NORTH_CITY_ALLEY_GOLD;
        this.state.consumables[CHEST_NORTH_CITY_ALLEY_CONSUMABLE] += 1;
        this.persist();
        return {
          ok: true,
          message: `获得 ${CHEST_NORTH_CITY_ALLEY_GOLD} G 与「${CONSUMABLE_MAP[CHEST_NORTH_CITY_ALLEY_CONSUMABLE].name}」×1`,
          goldDelta: CHEST_NORTH_CITY_ALLEY_GOLD,
          consumableGained: CHEST_NORTH_CITY_ALLEY_CONSUMABLE,
        };
      }
      if (this.state.consumables.HERB_BANDAGE < CONSUMABLE_MAX_STACK) {
        this.state.gold += CHEST_NORTH_CITY_ALLEY_GOLD;
        this.state.consumables.HERB_BANDAGE += 1;
        this.persist();
        return {
          ok: true,
          message: `烟雾弹已满，改获 ${CHEST_NORTH_CITY_ALLEY_GOLD} G 与「${CONSUMABLE_MAP.HERB_BANDAGE.name}」×1`,
          goldDelta: CHEST_NORTH_CITY_ALLEY_GOLD,
          consumableGained: 'HERB_BANDAGE',
        };
      }
      const fallbackGold = CHEST_NORTH_CITY_ALLEY_GOLD + 15;
      this.state.gold += fallbackGold;
      this.persist();
      return {
        ok: true,
        message: `随身道具已满，折换获得 ${fallbackGold} G`,
        goldDelta: fallbackGold,
      };
    }
    return { ok: false, message: '未知的宝箱' };
  }

  public setCurrentRegion(regionId: OverworldRegionId): RpgActionResult {
    if (!isOverworldRegion(regionId)) {
      return { ok: false, message: '未知的表世界区域' };
    }
    this.state.currentRegion = regionId;
    this.persist();
    return { ok: true, message: `已切换至区域 ${regionId}` };
  }

  public recordNpcTalk(npcId: string): number {
    const next = (this.state.npcDialogueProgress[npcId] ?? 0) + 1;
    this.state.npcDialogueProgress[npcId] = next;
    this.persist();
    return next;
  }

  public getNpcTalkCount(npcId: string): number {
    return this.state.npcDialogueProgress[npcId] ?? 0;
  }

  public acceptParcelQuest(): RpgActionResult {
    if (this.state.questState !== 'NOT_STARTED') {
      return { ok: false, message: '已接取该委托' };
    }
    this.state.questState = 'ACCEPTED';
    this.persist();
    return { ok: true, message: '已接取支线《遗失的黄铜包裹》' };
  }

  public collectParcel(): RpgActionResult {
    if (this.state.questState !== 'ACCEPTED') {
      return { ok: false, message: '暂时没有需要拾取的包裹' };
    }
    this.state.questState = 'PARCEL_FOUND';
    this.persist();
    return { ok: true, message: '拾取了「遗失的黄铜包裹」' };
  }

  public completeParcelQuest(): RpgActionResult {
    if (this.state.questState !== 'PARCEL_FOUND') {
      return { ok: false, message: '尚未找回黄铜包裹' };
    }
    this.state.questState = 'COMPLETED';
    this.state.gold += QUEST_PARCEL_GOLD;
    if (!this.state.ownedEquipment.includes('KEEP_KNUCKLE')) {
      this.state.ownedEquipment.push('KEEP_KNUCKLE');
    }
    this.persist();
    return {
      ok: true,
      message: `完成《遗失的黄铜包裹》！获得 ${QUEST_PARCEL_GOLD} G 与随身物件「铜指虎」`,
      goldDelta: QUEST_PARCEL_GOLD,
      equipmentGained: 'KEEP_KNUCKLE',
    };
  }

  public hasKeyItem(id: KeyItemId): boolean {
    return this.state.keyItems.includes(id);
  }

  public addKeyItem(id: KeyItemId): RpgActionResult {
    if (!isKeyItemId(id)) {
      return { ok: false, message: '未知的关键物件' };
    }
    if (this.state.keyItems.includes(id)) {
      return { ok: false, message: `已持有「${KEY_ITEM_MAP[id].name}」` };
    }
    this.state.keyItems.push(id);
    this.persist();
    return {
      ok: true,
      message: `获得关键物件「${KEY_ITEM_MAP[id].name}」`,
      keyItemGained: id,
    };
  }

  public removeKeyItem(id: KeyItemId): RpgActionResult {
    const idx = this.state.keyItems.indexOf(id);
    if (idx < 0) {
      return { ok: false, message: '未持有该关键物件' };
    }
    if (KEY_ITEM_MAP[id].keepPermanent) {
      return { ok: false, message: '该永久工具不可移除' };
    }
    this.state.keyItems.splice(idx, 1);
    this.persist();
    return {
      ok: true,
      message: `已交付「${KEY_ITEM_MAP[id].name}」`,
      keyItemConsumed: id,
    };
  }

  public discardKeyItem(_id: KeyItemId): RpgActionResult {
    return { ok: false, message: '关键探索物件不可丢弃或售卖' };
  }

  public sellKeyItem(_id: KeyItemId): RpgActionResult {
    return { ok: false, message: '关键探索物件不可丢弃或售卖' };
  }

  public inspectRustyBox(): RpgActionResult {
    const q = this.state.quests.rusty_box_quest;
    if (q.boxOpened) {
      return { ok: true, message: '箱内已空，螺母涂上了新机油。' };
    }
    q.boxInspected = true;
    this.persist();
    return { ok: true, message: '铁皮检修箱的六角螺母已经锈死，徒手拧不动。' };
  }

  public markRustyBoxNpcAsked(npc: 'chen' | 'shopkeeper' | 'zhou'): void {
    const q = this.state.quests.rusty_box_quest;
    if (npc === 'chen') q.chenAsked = true;
    else if (npc === 'shopkeeper') q.shopkeeperAsked = true;
    else q.zhouAsked = true;
    this.persist();
  }

  public searchTownSackPile(): RpgActionResult {
    const q = this.state.quests.rusty_box_quest;
    if (q.slipTaken) {
      return { ok: false, message: '旧麻袋底已经翻遍了，没再发现别的单据。' };
    }
    q.slipTaken = true;
    if (!this.state.keyItems.includes('flour_slip')) {
      this.state.keyItems.push('flour_slip');
    }
    this.persist();
    return {
      ok: true,
      message: '在旧麻袋底翻出了「压皱的面粉提货单」！',
      keyItemGained: 'flour_slip',
    };
  }

  public handOverFlourSlipToZhou(): RpgActionResult {
    const q = this.state.quests.rusty_box_quest;
    if (q.wrenchObtained) {
      return { ok: false, message: '周叔已经把六角黄铜扳手交给你了。' };
    }
    if (!this.state.keyItems.includes('flour_slip')) {
      return { ok: false, message: '尚未找到「压皱的面粉提货单」。' };
    }
    const slipIdx = this.state.keyItems.indexOf('flour_slip');
    if (slipIdx >= 0) {
      this.state.keyItems.splice(slipIdx, 1);
    }
    if (!this.state.keyItems.includes('brass_wrench')) {
      this.state.keyItems.push('brass_wrench');
    }
    q.zhouAsked = true;
    q.slipTaken = true;
    q.wrenchObtained = true;
    this.persist();
    return {
      ok: true,
      message: '递交提货单，获得「六角黄铜扳手」！',
      keyItemGained: 'brass_wrench',
      keyItemConsumed: 'flour_slip',
    };
  }

  public openRustyWindmillBox(): RpgActionResult {
    const q = this.state.quests.rusty_box_quest;
    if (q.boxOpened) {
      return { ok: false, message: '箱内已空，螺母涂上了新机油。' };
    }
    if (!this.state.keyItems.includes('brass_wrench')) {
      q.boxInspected = true;
      this.persist();
      return { ok: false, message: '六角螺母已经锈死，需要趁手的六角黄铜扳手才能拧开。' };
    }
    q.boxInspected = true;
    q.boxOpened = true;
    this.state.gold += RUSTY_BOX_REWARD_GOLD;
    if (!this.state.ownedEquipment.includes(RUSTY_BOX_REWARD_EQUIPMENT)) {
      this.state.ownedEquipment.push(RUSTY_BOX_REWARD_EQUIPMENT);
    }
    addGearToParty(this.state.rpgParty, 'breeze_boots', 1);
    // Retain 'brass_wrench' permanently in keyItems
    this.persist();
    return {
      ok: true,
      message: `拧开了锈死的铁皮检修箱！获得「${EQUIPMENT_MAP[RUSTY_BOX_REWARD_EQUIPMENT].name}」与 ${RUSTY_BOX_REWARD_GOLD} G（「六角黄铜扳手」永久保留）`,
      goldDelta: RUSTY_BOX_REWARD_GOLD,
      equipmentGained: RUSTY_BOX_REWARD_EQUIPMENT,
    };
  }

  public getOverworldSpeedMultiplier(): number {
    return getOverworldSpeedMultiplier(this.state);
  }

  public getOverworldCharmMoraleBonus(): number {
    return getOverworldCharmMoraleBonus(this.state.keyItems);
  }

  public unlockForestSluiceGate(): SluiceValveActionResult {
    const res = tryUnlockForestSluice(this.state);
    if (res.ok) {
      this.persist();
    }
    return res;
  }

  public openDungeonBridgeValve(): SluiceValveActionResult {
    const res = tryOpenDungeonBridgeValve(this.state);
    if (res.ok) {
      this.persist();
    }
    return res;
  }

  public openDungeonEastShortcutValve(): SluiceValveActionResult {
    const res = tryOpenDungeonEastShortcutValve(this.state);
    if (res.ok) {
      this.persist();
    }
    return res;
  }

  public claimDungeonSideChest(): DungeonSideChestClaimResult {
    const res = tryClaimDungeonSideChest(this.state);
    if (res.ok) {
      this.persist();
    }
    return res;
  }

  public markDungeonBossDefeated(): { ok: boolean; newlyDefeated: boolean } {
    const res = markDungeonBossDefeatedInState(this.state);
    if (res.newlyDefeated) {
      this.persist();
    }
    return res;
  }

  public claimDungeonBossReward(): DungeonRewardClaimResult {
    const res = tryClaimDungeonBossReward(this.state);
    if (res.ok) {
      addGearToParty(this.state.rpgParty, 'brass_pressure_charm', 1);
      this.persist();
    }
    return res;
  }

  public grantPartyExp(exp: number): GrantPartyExpResult {
    const res = grantPartyExp(this.state.rpgParty, exp, this.state);
    if (res.expGranted > 0) {
      this.persist();
    }
    return res;
  }

  public equipPartyGear(
    charId: RpgCharacterId,
    slot: RpgGearSlot,
    gearId: OverworldGearId,
  ): GearActionResult {
    const res = equipGearItem(this.state.rpgParty, charId, slot, gearId, this.state);
    if (res.ok) {
      if (gearId === 'breeze_boots' && slot === 'FOOTWEAR') {
        const targetAlly: AllyUnitId = charId === 'traveler' ? 'ally-pusher' : 'ally-observer';
        const otherAlly: AllyUnitId = charId === 'traveler' ? 'ally-observer' : 'ally-pusher';
        if (this.state.loadouts[otherAlly].footwear === 'breeze_boots') {
          this.state.loadouts[otherAlly].footwear = null;
        }
        this.state.loadouts[targetAlly].footwear = 'breeze_boots';
      }
      this.persist();
    }
    return res;
  }

  public unequipPartyGear(charId: RpgCharacterId, slot: RpgGearSlot): GearActionResult {
    const res = unequipGearSlot(this.state.rpgParty, charId, slot, this.state);
    if (res.ok) {
      if (res.removedGearId === 'breeze_boots' && slot === 'FOOTWEAR') {
        const targetAlly: AllyUnitId = charId === 'traveler' ? 'ally-pusher' : 'ally-observer';
        if (this.state.loadouts[targetAlly].footwear === 'breeze_boots') {
          this.state.loadouts[targetAlly].footwear = null;
        }
      }
      this.persist();
    }
    return res;
  }

  public setPartySkillSlot(
    charId: RpgCharacterId,
    slotIndex: number,
    skillId: string,
  ): SkillLoadoutActionResult {
    const res = setSkillLoadoutSlot(this.state.rpgParty, charId, slotIndex, skillId);
    if (res.ok) {
      this.persist();
    }
    return res;
  }

  public getExplorationMemo(): string | null {
    return getExplorationMemo(this.state.quests.rusty_box_quest, this.state.keyItems);
  }

  public getMaterialCount(id: MaterialId): number {
    return this.state.materials[id] ?? 0;
  }

  public claimDeepSimRewards(runId: string, drop: Partial<MaterialBag>): ClaimDeepSimRewardResult {
    const res = claimDeepSimRewardsToInventory(this.state, runId, drop);
    if (res.ok) {
      this.persist();
    }
    return res;
  }

  public canCraftTuningRecipe(recipeId: TuningRecipeId): { ok: boolean; reason?: string } {
    return canCraftTuningRecipe(this.state, recipeId);
  }

  public applyTuningRecipe(recipeId: TuningRecipeId): ApplyTuningResult {
    const res = applyTuningRecipe(this.state, recipeId);
    if (res.ok) {
      this.persist();
    }
    return res;
  }

  public commitBattleVictory(remainingBag: ConsumableBag, goldReward = RPG_VICTORY_GOLD): void {
    for (const meta of CONSUMABLES_LIST) {
      const next = remainingBag[meta.id] ?? 0;
      this.state.consumables[meta.id] = Math.max(0, Math.min(CONSUMABLE_MAX_STACK, Math.floor(next)));
    }
    this.state.gold += Math.max(0, Math.floor(goldReward));
    this.persist();
  }

  public syncAfterJrpgBattle(payload: {
    allies: ReadonlyArray<{ id: RpgCharacterId; hp: number; sp: number }>;
    consumables: ConsumableBag;
    outcome: 'VICTORY' | 'DEFEAT' | 'RETREATED' | 'ONGOING';
  }): void {
    for (const a of payload.allies) {
      const member = this.state.rpgParty.members[a.id];
      if (!member) continue;
      const maxStats = computeCharacterStats(this.state.rpgParty, a.id, this.state).total;
      const safeHp = Number.isFinite(a.hp) ? Math.floor(a.hp) : 1;
      const safeSp = Number.isFinite(a.sp) ? Math.floor(a.sp) : 0;
      member.currentHp = Math.max(1, Math.min(maxStats.maxHp, safeHp));
      member.currentSp = Math.max(0, Math.min(maxStats.maxSp, safeSp));
    }
    for (const meta of CONSUMABLES_LIST) {
      const next = payload.consumables[meta.id] ?? 0;
      this.state.consumables[meta.id] = Math.max(0, Math.min(CONSUMABLE_MAX_STACK, Math.floor(next)));
    }
    this.persist();
  }

  public restPartyInSafeTown(): boolean {
    let rested = false;
    for (const charId of RPG_CHARACTER_IDS) {
      const member = this.state.rpgParty.members[charId];
      const maxStats = computeCharacterStats(this.state.rpgParty, charId, this.state).total;
      if (member.currentHp < maxStats.maxHp || member.currentSp < maxStats.maxSp) {
        member.currentHp = maxStats.maxHp;
        member.currentSp = maxStats.maxSp;
        rested = true;
      }
    }
    if (rested) {
      this.persist();
    }
    return rested;
  }

  public resetProfile(): void {
    this.state = createInitialRpgProfile();
    this.persist();
  }
}
