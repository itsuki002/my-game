import {
  MATERIALS_LIST,
  MATERIAL_MAP,
  createEmptyMaterialBag,
  type MaterialBag,
} from './DeepSimRewards.ts';
import type { OverworldEnemyId } from './OverworldCombat.ts';
import {
  RPG_CHARACTER_DEFS,
  type GrantPartyExpResult,
  type RpgCharacterId,
} from './RpgCharacterSystem.ts';

export const MAX_SETTLED_JRPG_BATTLE_IDS = 128;

export interface JrpgEnemyLootEntry {
  exp: number;
  coins: number;
  materials: Partial<MaterialBag>;
}

/** Deterministic overworld battle loot table keyed by enemy template ID. */
export const JRPG_ENEMY_LOOT_TABLE: Readonly<Record<OverworldEnemyId, JrpgEnemyLootEntry>> = {
  thorn_boar: {
    exp: 24,
    coins: 16,
    materials: { dream_dust: 1 },
  },
  moss_beetle: {
    exp: 28,
    coins: 20,
    materials: { dream_dust: 1 },
  },
  mist_moth: {
    exp: 26,
    coins: 18,
    materials: { dream_dust: 1 },
  },
  sluice_crab: {
    exp: 60,
    coins: 45,
    materials: { dream_dust: 2, mirror_shard: 1 },
  },
  bronze_automaton: {
    exp: 120,
    coins: 100,
    materials: { dream_dust: 3, mirror_shard: 2, star_thread: 1 },
  },
};

export interface JrpgBattleLootSummary {
  expGained: number;
  goldGained: number;
  materialsGained: MaterialBag;
  itemLabels: string[];
}

export interface JrpgLevelUpBanner {
  charId: RpgCharacterId;
  charName: string;
  fromLevel: number;
  toLevel: number;
  unlockedSkillNames: string[];
}

export interface JrpgVictoryRewardSummary {
  expGained: number;
  goldGained: number;
  materialsGained: MaterialBag;
  materialLabels: string[];
  levelUps: JrpgLevelUpBanner[];
  settled: boolean;
}

export interface JrpgLootProfileTarget {
  grantPartyExp: (exp: number) => GrantPartyExpResult;
  addOverworldVictoryResources: (
    coins: number,
    materials: Partial<MaterialBag>,
  ) => { goldAdded: number; materialsAdded: MaterialBag };
}

export interface SettleJrpgRewardsOptions {
  battleId?: string;
  settledBattleIds?: Set<string>;
}

export function formatMaterialLabels(bag: Partial<MaterialBag>): string[] {
  const labels: string[] = [];
  for (const meta of MATERIALS_LIST) {
    const qty = Math.max(0, Math.floor(bag[meta.id] ?? 0));
    if (qty > 0) {
      labels.push(`${MATERIAL_MAP[meta.id].name} ×${qty}`);
    }
  }
  return labels;
}

export function computeJrpgBattleLoot(
  defeatedEnemyTemplateIds: readonly OverworldEnemyId[],
): JrpgBattleLootSummary {
  let expGained = 0;
  let goldGained = 0;
  const materialsGained = createEmptyMaterialBag();

  for (const id of defeatedEnemyTemplateIds) {
    const entry = JRPG_ENEMY_LOOT_TABLE[id];
    if (!entry) continue;
    expGained += entry.exp;
    goldGained += entry.coins;
    for (const meta of MATERIALS_LIST) {
      const qty = entry.materials[meta.id] ?? 0;
      if (qty > 0) {
        materialsGained[meta.id] += qty;
      }
    }
  }

  return {
    expGained,
    goldGained,
    materialsGained,
    itemLabels: formatMaterialLabels(materialsGained),
  };
}

function createZeroVictorySummary(): JrpgVictoryRewardSummary {
  return {
    expGained: 0,
    goldGained: 0,
    materialsGained: createEmptyMaterialBag(),
    materialLabels: [],
    levelUps: [],
    settled: false,
  };
}

/**
 * Settles victory EXP, gold, materials, and level-up skill unlocks for an overworld JRPG battle.
 * When `battleId` and `settledBattleIds` are supplied, duplicate calls for the same battle are ignored.
 */
export function settleJrpgVictoryRewards(
  profileManager: JrpgLootProfileTarget,
  defeatedEnemyTemplateIds: readonly OverworldEnemyId[],
  options?: SettleJrpgRewardsOptions,
): JrpgVictoryRewardSummary {
  const battleId = options?.battleId?.trim();
  const settledSet = options?.settledBattleIds;

  if (battleId && settledSet) {
    if (settledSet.has(battleId)) {
      return createZeroVictorySummary();
    }
  }

  if (defeatedEnemyTemplateIds.length === 0) {
    if (battleId && settledSet) {
      settledSet.add(battleId);
      while (settledSet.size > MAX_SETTLED_JRPG_BATTLE_IDS) {
        const oldest = settledSet.values().next().value;
        if (oldest === undefined) break;
        settledSet.delete(oldest);
      }
    }
    return createZeroVictorySummary();
  }

  if (battleId && settledSet) {
    settledSet.add(battleId);
    while (settledSet.size > MAX_SETTLED_JRPG_BATTLE_IDS) {
      const oldest = settledSet.values().next().value;
      if (oldest === undefined) break;
      settledSet.delete(oldest);
    }
  }

  const loot = computeJrpgBattleLoot(defeatedEnemyTemplateIds);
  const expRes = profileManager.grantPartyExp(loot.expGained);
  const levelUps: JrpgLevelUpBanner[] = [];

  for (const entry of expRes.entries) {
    if (!entry.leveledUp) continue;
    levelUps.push({
      charId: entry.charId,
      charName: RPG_CHARACTER_DEFS[entry.charId].name,
      fromLevel: entry.previousLevel,
      toLevel: entry.newLevel,
      unlockedSkillNames: entry.unlockedSkills.map((s) => s.name),
    });
  }

  const resAdded = profileManager.addOverworldVictoryResources(
    loot.goldGained,
    loot.materialsGained,
  );

  return {
    expGained: loot.expGained,
    goldGained: resAdded.goldAdded,
    materialsGained: resAdded.materialsAdded,
    materialLabels: formatMaterialLabels(resAdded.materialsAdded),
    levelUps,
    settled: true,
  };
}
