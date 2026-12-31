import type { EquipmentId } from './types';

export type MaterialId = 'dream_dust' | 'mirror_shard' | 'star_thread';

export type MaterialBag = Record<MaterialId, number>;

export const MATERIAL_MAX_STACK = 99;
export const MAX_CLAIMED_DEEP_SIM_RUN_IDS = 128;

export interface MaterialMeta {
  id: MaterialId;
  name: string;
  description: string;
}

export const MATERIALS_LIST: ReadonlyArray<MaterialMeta> = [
  {
    id: 'dream_dust',
    name: '梦境微尘',
    description: '自深层推演带出的微光浮尘，可用于表世界随身装备的基础调校。',
  },
  {
    id: 'mirror_shard',
    name: '镜面碎晶',
    description: '深层回响中凝结的细小棱片，多在深入节点或击败镜面守卫后析出。',
  },
  {
    id: 'star_thread',
    name: '星纹丝线',
    description: '稀有的银蓝细线，可用于表世界高阶横向装备的细密缝补与加固。',
  },
];

export const MATERIAL_MAP: Readonly<Record<MaterialId, MaterialMeta>> = Object.fromEntries(
  MATERIALS_LIST.map((m) => [m.id, m]),
) as Record<MaterialId, MaterialMeta>;

export function isMaterialId(id: string): id is MaterialId {
  return id in MATERIAL_MAP;
}

export function createEmptyMaterialBag(): MaterialBag {
  return {
    dream_dust: 0,
    mirror_shard: 0,
    star_thread: 0,
  };
}

export function sanitizeMaterialBag(raw: unknown): MaterialBag {
  const bag = createEmptyMaterialBag();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return bag;
  const obj = raw as Record<string, unknown>;
  for (const meta of MATERIALS_LIST) {
    const val = obj[meta.id];
    if (typeof val === 'number' && Number.isFinite(val)) {
      bag[meta.id] = Math.max(0, Math.min(MATERIAL_MAX_STACK, Math.floor(val)));
    }
  }
  return bag;
}

export function sanitizeClaimedRunIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const dedup = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        dedup.add(trimmed);
      }
    }
  }
  const list = [...dedup];
  if (list.length > MAX_CLAIMED_DEEP_SIM_RUN_IDS) {
    return list.slice(list.length - MAX_CLAIMED_DEEP_SIM_RUN_IDS);
  }
  return list;
}

export interface DeepSimDropParams {
  depthReached: number;
  difficultyLevel: number;
  bossCleared: boolean;
}

/** Deterministic one-way material drop from a completed/ended Deep Simulation run. */
export function computeDeepSimMaterialDrop(params: DeepSimDropParams): MaterialBag {
  const depth = Math.max(0, Math.min(10, Math.floor(params.depthReached)));
  const diff = Math.max(0, Math.min(10, Math.floor(params.difficultyLevel)));
  const boss = Boolean(params.bossCleared);

  if (depth === 0 && !boss) {
    return createEmptyMaterialBag();
  }

  return {
    dream_dust: Math.min(MATERIAL_MAX_STACK, depth * 2 + Math.floor(diff / 2) + (boss ? 2 : 0)),
    mirror_shard: Math.min(
      MATERIAL_MAX_STACK,
      Math.floor(depth / 2) + (diff >= 3 && depth >= 2 ? 1 : 0) + (boss ? 2 : 0),
    ),
    star_thread: Math.min(
      MATERIAL_MAX_STACK,
      (boss ? 1 : 0) + (boss && diff >= 5 ? 1 : 0) + (diff >= 8 && depth >= 3 ? 1 : 0),
    ),
  };
}

export interface ClaimDeepSimRewardResult {
  ok: boolean;
  alreadyClaimed: boolean;
  message: string;
  appliedDrop: MaterialBag;
  materials: MaterialBag;
}

export interface RewardInventoryState {
  materials: MaterialBag;
  claimedDeepSimRunIds: string[];
}

export interface RewardInventoryManagerLike {
  claimDeepSimRewards: (runId: string, drop: Partial<MaterialBag>) => ClaimDeepSimRewardResult;
}

export function claimDeepSimRewardsToInventory(
  inventory: RewardInventoryState | RewardInventoryManagerLike,
  runId: string,
  drop: Partial<MaterialBag>,
): ClaimDeepSimRewardResult {
  if ('claimDeepSimRewards' in inventory && typeof inventory.claimDeepSimRewards === 'function') {
    return inventory.claimDeepSimRewards(runId, drop);
  }

  const state = inventory as RewardInventoryState;
  const normalizedRunId = typeof runId === 'string' ? runId.trim() : '';
  if (!normalizedRunId) {
    return {
      ok: false,
      alreadyClaimed: false,
      message: '无效的深层推演结算编号。',
      appliedDrop: createEmptyMaterialBag(),
      materials: { ...state.materials },
    };
  }

  if (state.claimedDeepSimRunIds.includes(normalizedRunId)) {
    return {
      ok: false,
      alreadyClaimed: true,
      message: '本次深层推演的材料奖励已领取过。',
      appliedDrop: createEmptyMaterialBag(),
      materials: { ...state.materials },
    };
  }

  const appliedDrop = createEmptyMaterialBag();
  for (const meta of MATERIALS_LIST) {
    const rawAmt = drop[meta.id];
    const gain = typeof rawAmt === 'number' && Number.isFinite(rawAmt) ? Math.max(0, Math.floor(rawAmt)) : 0;
    const before = state.materials[meta.id] ?? 0;
    const after = Math.max(0, Math.min(MATERIAL_MAX_STACK, before + gain));
    state.materials[meta.id] = after;
    appliedDrop[meta.id] = after - before;
  }

  state.claimedDeepSimRunIds.push(normalizedRunId);
  if (state.claimedDeepSimRunIds.length > MAX_CLAIMED_DEEP_SIM_RUN_IDS) {
    state.claimedDeepSimRunIds.splice(0, state.claimedDeepSimRunIds.length - MAX_CLAIMED_DEEP_SIM_RUN_IDS);
  }

  return {
    ok: true,
    alreadyClaimed: false,
    message: '已领取深层推演析出的表世界强化材料。',
    appliedDrop,
    materials: { ...state.materials },
  };
}

export type TuningRecipeId = 'tune_breeze_stride' | 'tune_prism_edge' | 'tune_starlight_lining';

export interface OverworldTuningBonus {
  overworldClashPowerBonus?: number;
  overworldDefenseBonus?: number;
  overworldOpeningMoraleBonus?: number;
}

export interface OverworldTuningRecipe {
  id: TuningRecipeId;
  name: string;
  description: string;
  targetEquipmentId?: EquipmentId;
  cost: Partial<MaterialBag>;
  bonus: OverworldTuningBonus;
}

/** Pure overworld horizontal tuning recipes (never read by RoguelikeRun or TacticalEngine). */
export const OVERWORLD_TUNING_RECIPES: ReadonlyArray<OverworldTuningRecipe> = [
  {
    id: 'tune_breeze_stride',
    name: '微尘鞋底打磨',
    description: '用梦境微尘打磨顺风轻皮靴鞋底，表世界交锋开局士气 +5（仅表世界生效）。',
    targetEquipmentId: 'breeze_boots',
    cost: { dream_dust: 4 },
    bonus: { overworldOpeningMoraleBonus: 5 },
  },
  {
    id: 'tune_prism_edge',
    name: '镜晶棱边镶嵌',
    description: '将镜面碎晶镶入护腕暗槽，表世界交锋有效威力 +1（仅表世界生效）。',
    cost: { dream_dust: 3, mirror_shard: 2 },
    bonus: { overworldClashPowerBonus: 1 },
  },
  {
    id: 'tune_starlight_lining',
    name: '星纹内衬缝补',
    description: '以星纹丝线缝加固旅行外套内衬，表世界交锋受击减伤 +1（仅表世界生效）。',
    cost: { dream_dust: 4, mirror_shard: 2, star_thread: 1 },
    bonus: { overworldDefenseBonus: 1 },
  },
];

export const OVERWORLD_TUNING_RECIPE_MAP: Readonly<Record<TuningRecipeId, OverworldTuningRecipe>> =
  Object.fromEntries(OVERWORLD_TUNING_RECIPES.map((r) => [r.id, r])) as Record<
    TuningRecipeId,
    OverworldTuningRecipe
  >;

export function isTuningRecipeId(id: string): id is TuningRecipeId {
  return id in OVERWORLD_TUNING_RECIPE_MAP;
}

export function sanitizeAppliedTunings(raw: unknown): TuningRecipeId[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<TuningRecipeId>();
  for (const item of raw) {
    if (typeof item === 'string' && isTuningRecipeId(item)) {
      valid.add(item);
    }
  }
  return [...valid];
}

export interface TuningInventoryState {
  materials: MaterialBag;
  ownedEquipment: EquipmentId[];
  appliedTunings: TuningRecipeId[];
}

export interface ApplyTuningResult {
  ok: boolean;
  message: string;
  recipeId?: TuningRecipeId;
  materials: MaterialBag;
  appliedTunings: TuningRecipeId[];
}

export interface TuningInventoryManagerLike {
  getState: () => TuningInventoryState;
  applyTuningRecipe: (recipeId: TuningRecipeId) => ApplyTuningResult;
}

function resolveTuningState(inventory: TuningInventoryState | TuningInventoryManagerLike): TuningInventoryState {
  if ('getState' in inventory && typeof inventory.getState === 'function') {
    return inventory.getState();
  }
  return inventory as TuningInventoryState;
}

export function canCraftTuningRecipe(
  inventory: TuningInventoryState | TuningInventoryManagerLike,
  recipeId: TuningRecipeId,
): { ok: boolean; reason?: string } {
  if (!isTuningRecipeId(recipeId)) {
    return { ok: false, reason: '未知的调校配方。' };
  }
  const state = resolveTuningState(inventory);
  const recipe = OVERWORLD_TUNING_RECIPE_MAP[recipeId];
  if (state.appliedTunings.includes(recipeId)) {
    return { ok: false, reason: `已完成调校「${recipe.name}」。` };
  }
  if (recipe.targetEquipmentId && !state.ownedEquipment.includes(recipe.targetEquipmentId)) {
    return { ok: false, reason: '尚未拥有对应的表世界装备。' };
  }
  for (const meta of MATERIALS_LIST) {
    const need = recipe.cost[meta.id] ?? 0;
    const have = state.materials[meta.id] ?? 0;
    if (have < need) {
      return { ok: false, reason: `${meta.name}不足（需要 ${need}，当前 ${have}）。` };
    }
  }
  return { ok: true };
}

export function applyTuningRecipe(
  inventory: TuningInventoryState | TuningInventoryManagerLike,
  recipeId: TuningRecipeId,
): ApplyTuningResult {
  if ('applyTuningRecipe' in inventory && typeof inventory.applyTuningRecipe === 'function') {
    return inventory.applyTuningRecipe(recipeId);
  }
  const state = inventory as TuningInventoryState;
  const check = canCraftTuningRecipe(state, recipeId);
  if (!check.ok) {
    return {
      ok: false,
      message: check.reason ?? '无法执行该调校配方。',
      materials: { ...state.materials },
      appliedTunings: [...state.appliedTunings],
    };
  }
  const recipe = OVERWORLD_TUNING_RECIPE_MAP[recipeId];
  for (const meta of MATERIALS_LIST) {
    const need = recipe.cost[meta.id] ?? 0;
    state.materials[meta.id] = Math.max(0, (state.materials[meta.id] ?? 0) - need);
  }
  state.appliedTunings.push(recipeId);
  return {
    ok: true,
    message: `已完成表世界调校「${recipe.name}」！`,
    recipeId,
    materials: { ...state.materials },
    appliedTunings: [...state.appliedTunings],
  };
}

export type TuningBonusSource =
  | readonly TuningRecipeId[]
  | { readonly appliedTunings: readonly TuningRecipeId[] }
  | { getState: () => { readonly appliedTunings: readonly TuningRecipeId[] } };

export function getOverworldTuningBonuses(
  source: TuningBonusSource,
): Required<OverworldTuningBonus> {
  let appliedTunings: readonly TuningRecipeId[];
  if (Array.isArray(source)) {
    appliedTunings = source;
  } else if ('getState' in source && typeof source.getState === 'function') {
    appliedTunings = source.getState().appliedTunings;
  } else {
    appliedTunings = (source as { readonly appliedTunings: readonly TuningRecipeId[] }).appliedTunings;
  }

  const totals: Required<OverworldTuningBonus> = {
    overworldClashPowerBonus: 0,
    overworldDefenseBonus: 0,
    overworldOpeningMoraleBonus: 0,
  };
  for (const id of appliedTunings) {
    const recipe = OVERWORLD_TUNING_RECIPE_MAP[id];
    if (!recipe) continue;
    totals.overworldClashPowerBonus += recipe.bonus.overworldClashPowerBonus ?? 0;
    totals.overworldDefenseBonus += recipe.bonus.overworldDefenseBonus ?? 0;
    totals.overworldOpeningMoraleBonus += recipe.bonus.overworldOpeningMoraleBonus ?? 0;
  }
  return totals;
}

