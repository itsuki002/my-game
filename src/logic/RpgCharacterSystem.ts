import {
  getOverworldTuningBonuses,
  type TuningBonusSource,
} from './DeepSimRewards.ts';
import type { KeyItemId } from './ExplorationQuest.ts';
import type { AllyUnitId, EquipmentId, RpgLoadoutMap } from './types';

export type RpgCharacterId = 'traveler' | 'observer';

export const RPG_CHARACTER_IDS: readonly RpgCharacterId[] = ['traveler', 'observer'];

export const RPG_MAX_LEVEL = 10;
export const RPG_SKILL_SLOT_COUNT = 4;

/** Cumulative EXP required to reach level (index = level - 1). */
export const RPG_EXP_TABLE: readonly number[] = [
  0, 40, 100, 185, 295, 435, 610, 825, 1085, 1400,
];

export interface RpgStatBlock {
  maxHp: number;
  maxSp: number;
  atk: number;
  def: number;
  spd: number;
}

export interface RpgCharacterDef {
  id: RpgCharacterId;
  name: string;
  title: string;
  baseStats: RpgStatBlock;
  growthPerLevel: RpgStatBlock;
}

export const RPG_CHARACTER_DEFS: Readonly<Record<RpgCharacterId, RpgCharacterDef>> = {
  traveler: {
    id: 'traveler',
    name: '行者',
    title: '前排斩风破盾手',
    baseStats: { maxHp: 64, maxSp: 22, atk: 15, def: 9, spd: 14 },
    growthPerLevel: { maxHp: 8, maxSp: 2, atk: 3, def: 2, spd: 2 },
  },
  observer: {
    id: 'observer',
    name: '观测者',
    title: '星光支援破盾手',
    baseStats: { maxHp: 54, maxSp: 34, atk: 12, def: 8, spd: 12 },
    growthPerLevel: { maxHp: 6, maxSp: 4, atk: 2, def: 2, spd: 2 },
  },
};

export type RpgGearSlot = 'WEAPON' | 'ARMOR' | 'FOOTWEAR' | 'ACCESSORY';

export const RPG_GEAR_SLOTS: readonly RpgGearSlot[] = [
  'WEAPON',
  'ARMOR',
  'FOOTWEAR',
  'ACCESSORY',
];

export const RPG_GEAR_SLOT_LABELS: Readonly<Record<RpgGearSlot, string>> = {
  WEAPON: '武器',
  ARMOR: '防具',
  FOOTWEAR: '鞋履',
  ACCESSORY: '饰品',
};

export type OverworldGearId =
  | 'traveler_dagger'
  | 'copper_longblade'
  | 'brass_astro_staff'
  | 'linen_cloak'
  | 'riveted_leather'
  | 'worn_leather_boots'
  | 'breeze_boots'
  | 'wind_chime_charm'
  | 'amber_brooch'
  | 'brass_pressure_charm'
  | 'tempered_gale_blade'
  | 'prism_observatory_rod'
  | 'river_guard_coat'
  | 'brass_plate_vest'
  | 'cobble_stride_boots'
  | 'sunlit_compass';

export interface OverworldGearItem {
  id: OverworldGearId;
  name: string;
  slot: RpgGearSlot;
  stats: Partial<RpgStatBlock>;
  description: string;
  unique?: boolean;
  starterOwned?: number;
  linkedLegacyEquipmentId?: EquipmentId;
  linkedKeyItemId?: KeyItemId;
}

export const OVERWORLD_GEAR_CATALOG: ReadonlyArray<OverworldGearItem> = [
  {
    id: 'traveler_dagger',
    name: '旅人短剑',
    slot: 'WEAPON',
    stats: { atk: 4, spd: 2 },
    description: '轻巧顺手的防身短剑，攻速均衡。',
    starterOwned: 1,
  },
  {
    id: 'copper_longblade',
    name: '铜纹长刃',
    slot: 'WEAPON',
    stats: { atk: 7, spd: -1 },
    description: '刃身刻有复古铜纹的重刃，攻击更高但略微偏沉。',
    unique: true,
    starterOwned: 1,
  },
  {
    id: 'brass_astro_staff',
    name: '黄铜观星杖',
    slot: 'WEAPON',
    stats: { atk: 3, maxSp: 6 },
    description: '嵌有小镜片的黄铜手杖，提升星光术式与 SP 上限。',
    unique: true,
    starterOwned: 1,
  },
  {
    id: 'linen_cloak',
    name: '亚麻旅人斗篷',
    slot: 'ARMOR',
    stats: { maxHp: 8, def: 3 },
    description: '透气耐磨的日常旅人斗篷，提供稳妥基础防护。',
    starterOwned: 2,
  },
  {
    id: 'riveted_leather',
    name: '铆钉皮甲',
    slot: 'ARMOR',
    stats: { maxHp: 14, def: 6, spd: -1 },
    description: '手工铜铆钉加固的厚皮甲，显著提升生存能力。',
    unique: true,
    starterOwned: 1,
  },
  {
    id: 'worn_leather_boots',
    name: '旧皮靴',
    slot: 'FOOTWEAR',
    stats: { def: 1, spd: 2 },
    description: '走惯石板路的柔软旧皮靴，步履轻快稳当。',
    starterOwned: 2,
  },
  {
    id: 'breeze_boots',
    name: '顺风轻皮靴',
    slot: 'FOOTWEAR',
    stats: { def: 2, spd: 5 },
    description: '风车检修箱所得轻皮靴：显著提升速度，且表世界漫步移速 +15%。',
    unique: true,
    linkedLegacyEquipmentId: 'breeze_boots',
  },
  {
    id: 'wind_chime_charm',
    name: '风铃护符',
    slot: 'ACCESSORY',
    stats: { maxSp: 4, spd: 3 },
    description: '晴昼河镇手作铜风铃，轻盈灵动，略微提升 SP 与速度。',
    unique: true,
    starterOwned: 1,
  },
  {
    id: 'amber_brooch',
    name: '暖阳琥珀胸针',
    slot: 'ACCESSORY',
    stats: { maxHp: 10, def: 2 },
    description: '暖阳色泽的树脂胸针，提升生命与防御，让旅途更有底气。',
    unique: true,
    starterOwned: 1,
  },
  {
    id: 'brass_pressure_charm',
    name: '黄铜稳压徽章',
    slot: 'ACCESSORY',
    stats: { maxHp: 12, atk: 3, def: 3 },
    description: '旧水闸暗渠守关宝箱所得铜徽：全面强化攻防，且表世界开局士气 +5。',
    unique: true,
    linkedKeyItemId: 'brass_pressure_charm',
  },
  {
    id: 'tempered_gale_blade',
    name: '淬风短刃',
    slot: 'WEAPON',
    stats: { atk: 10, spd: 3 },
    description: '河镇铁匠回火打磨的轻快短刃，兼顾高攻与先手速度，适合行者快速破盾。',
    unique: true,
  },
  {
    id: 'prism_observatory_rod',
    name: '棱镜观星杖',
    slot: 'WEAPON',
    stats: { atk: 6, maxSp: 12, spd: 1 },
    description: '杖头镶入清透玻璃棱镜，大幅扩充 SP 上限，适合观测者连续施放星光与疗愈术式。',
    unique: true,
  },
  {
    id: 'river_guard_coat',
    name: '河岸巡风大衣',
    slot: 'ARMOR',
    stats: { maxHp: 18, def: 7, spd: 1 },
    description: '防风厚帆布缝制的旅人长衣，防护扎实且不拖慢行动顺位，应对林地与暗渠精英更从容。',
    unique: true,
  },
  {
    id: 'brass_plate_vest',
    name: '铜片护胸背心',
    slot: 'ARMOR',
    stats: { maxHp: 26, def: 10, spd: -1 },
    description: '嵌有多层黄铜护片的重型旅人背心，显著提升生命与护甲，稳妥硬扛强敌蓄力。',
    unique: true,
  },
  {
    id: 'cobble_stride_boots',
    name: '石板轻踏靴',
    slot: 'FOOTWEAR',
    stats: { def: 3, spd: 4 },
    description: '专为石板街与潮湿暗渠加厚防滑底的精制短靴，提升防御与战斗敏捷。',
    unique: true,
  },
  {
    id: 'sunlit_compass',
    name: '晴昼铜罗盘',
    slot: 'ACCESSORY',
    stats: { maxSp: 8, atk: 3, spd: 3 },
    description: '刻着河镇晴昼纹样的袖珍黄铜罗盘，同步提升攻速与 SP 上限。',
    unique: true,
  },
];

export const OVERWORLD_GEAR_MAP: Readonly<Record<OverworldGearId, OverworldGearItem>> =
  Object.fromEntries(OVERWORLD_GEAR_CATALOG.map((g) => [g.id, g])) as Record<
    OverworldGearId,
    OverworldGearItem
  >;

export function isOverworldGearId(id: string): id is OverworldGearId {
  return id in OVERWORLD_GEAR_MAP;
}

export type RpgElementTag = 'SLASH' | 'STRIKE' | 'WIND' | 'STAR' | 'SUPPORT';
export type RpgSkillTargetScope =
  | 'SINGLE_ENEMY'
  | 'ALL_ENEMIES'
  | 'SINGLE_ALLY'
  | 'ALL_ALLIES'
  | 'SELF';
export type RpgSkillEffectTag =
  | 'NONE'
  | 'HEAL'
  | 'DEF_DOWN'
  | 'ATK_UP'
  | 'GUARD_STANCE'
  | 'BREAK_BONUS';

export const RPG_ELEMENT_META: Readonly<
  Record<RpgElementTag, { label: string; shortLabel: string; cssClass: string }>
> = {
  SLASH: { label: '斩击', shortLabel: '斩', cssClass: 'is-slash' },
  STRIKE: { label: '钝击', shortLabel: '击', cssClass: 'is-strike' },
  WIND: { label: '风', shortLabel: '风', cssClass: 'is-wind' },
  STAR: { label: '星光', shortLabel: '星', cssClass: 'is-star' },
  SUPPORT: { label: '支援', shortLabel: '援', cssClass: 'is-support' },
};

export const RPG_TARGET_SCOPE_LABELS: Readonly<Record<RpgSkillTargetScope, string>> = {
  SINGLE_ENEMY: '敌单',
  ALL_ENEMIES: '敌全',
  SINGLE_ALLY: '友单',
  ALL_ALLIES: '全队',
  SELF: '自身',
};

export interface RpgActiveSkill {
  id: string;
  ownerId: RpgCharacterId;
  name: string;
  spCost: number;
  element: RpgElementTag;
  targetScope: RpgSkillTargetScope;
  hitCount: 1 | 2 | 3;
  powerMultiplier: number;
  effectTag: RpgSkillEffectTag;
  unlockLevel: number;
  description: string;
}

export const RPG_SKILLS_CATALOG: ReadonlyArray<RpgActiveSkill> = [
  // Traveler (行者) — 6 skills
  {
    id: 'trv_quick_slash',
    ownerId: 'traveler',
    name: '迅风双斩',
    spCost: 5,
    element: 'SLASH',
    targetScope: 'SINGLE_ENEMY',
    hitCount: 2,
    powerMultiplier: 1.15,
    effectTag: 'NONE',
    unlockLevel: 1,
    description: '连续两次利落斩击，适合快速削减弱斩击敌人的护盾。',
  },
  {
    id: 'trv_gale_arc',
    ownerId: 'traveler',
    name: '回风弧扫',
    spCost: 8,
    element: 'WIND',
    targetScope: 'ALL_ENEMIES',
    hitCount: 1,
    powerMultiplier: 0.95,
    effectTag: 'NONE',
    unlockLevel: 1,
    description: '借风势横扫全体敌人，多怪同场时用于群体探弱与破风盾。',
  },
  {
    id: 'trv_guard_brace',
    ownerId: 'traveler',
    name: '沉步护势',
    spCost: 4,
    element: 'SUPPORT',
    targetScope: 'SELF',
    hitCount: 1,
    powerMultiplier: 0,
    effectTag: 'GUARD_STANCE',
    unlockLevel: 1,
    description: '收刃固守自身并大幅减伤，预判强敌蓄力大招前使用。',
  },
  {
    id: 'trv_break_thrust',
    ownerId: 'traveler',
    name: '裂甲突刺',
    spCost: 6,
    element: 'SLASH',
    targetScope: 'SINGLE_ENEMY',
    hitCount: 1,
    powerMultiplier: 1.35,
    effectTag: 'DEF_DOWN',
    unlockLevel: 1,
    description: '精准突刺并降低目标防御，适合在破盾爆发前铺垫伤害。',
  },
  {
    id: 'trv_wind_flurry',
    ownerId: 'traveler',
    name: '疾风三连',
    spCost: 11,
    element: 'WIND',
    targetScope: 'SINGLE_ENEMY',
    hitCount: 3,
    powerMultiplier: 1.3,
    effectTag: 'NONE',
    unlockLevel: 2,
    description: '连续三段疾风斩波，一口气击碎高盾精英的弱风护盾。',
  },
  {
    id: 'trv_shatter_finisher',
    ownerId: 'traveler',
    name: '破阵断锋',
    spCost: 14,
    element: 'SLASH',
    targetScope: 'SINGLE_ENEMY',
    hitCount: 2,
    powerMultiplier: 1.85,
    effectTag: 'BREAK_BONUS',
    unlockLevel: 4,
    description: '对破盾失衡目标触发高额终结加成，攒满蓄力后一击定音。',
  },
  // Observer (观测者) — 6 skills
  {
    id: 'obs_staff_bash',
    ownerId: 'observer',
    name: '观星连叩',
    spCost: 5,
    element: 'STRIKE',
    targetScope: 'SINGLE_ENEMY',
    hitCount: 2,
    powerMultiplier: 1.05,
    effectTag: 'NONE',
    unlockLevel: 1,
    description: '挥动观星杖连续两击，专克重甲与弱钝击敌人的护盾。',
  },
  {
    id: 'obs_star_mote',
    ownerId: 'observer',
    name: '双星微矢',
    spCost: 6,
    element: 'STAR',
    targetScope: 'SINGLE_ENEMY',
    hitCount: 2,
    powerMultiplier: 1.2,
    effectTag: 'NONE',
    unlockLevel: 1,
    description: '凝聚两束星光直射单体，稳定削减弱星光目标的护盾。',
  },
  {
    id: 'obs_warm_mend',
    ownerId: 'observer',
    name: '暖辉疗愈',
    spCost: 7,
    element: 'SUPPORT',
    targetScope: 'SINGLE_ALLY',
    hitCount: 1,
    powerMultiplier: 1.4,
    effectTag: 'HEAL',
    unlockLevel: 1,
    description: '以柔和星辉回复一名队友生命值，日常续航与急救核心。',
  },
  {
    id: 'obs_focus_hymn',
    ownerId: 'observer',
    name: '振奋咏调',
    spCost: 8,
    element: 'SUPPORT',
    targetScope: 'ALL_ALLIES',
    hitCount: 1,
    powerMultiplier: 0,
    effectTag: 'ATK_UP',
    unlockLevel: 1,
    description: '鼓舞全队提升攻击力，在破盾集中输出回合前施放最佳。',
  },
  {
    id: 'obs_starfall_rain',
    ownerId: 'observer',
    name: '落星骤雨',
    spCost: 12,
    element: 'STAR',
    targetScope: 'ALL_ENEMIES',
    hitCount: 2,
    powerMultiplier: 1.25,
    effectTag: 'NONE',
    unlockLevel: 2,
    description: '召唤两段星雨覆盖敌方全体，高效清理群怪并同步破星盾。',
  },
  {
    id: 'obs_radiant_choir',
    ownerId: 'observer',
    name: '晴光齐祷',
    spCost: 14,
    element: 'SUPPORT',
    targetScope: 'ALL_ALLIES',
    hitCount: 1,
    powerMultiplier: 1.25,
    effectTag: 'HEAL',
    unlockLevel: 4,
    description: '展开暖光法阵同时回复全队生命，应对小 Boss 群体高压攻势。',
  },
];

export const RPG_SKILL_MAP: Readonly<Record<string, RpgActiveSkill>> = Object.fromEntries(
  RPG_SKILLS_CATALOG.map((s) => [s.id, s]),
);

export function getCharacterSkillPool(charId: RpgCharacterId): RpgActiveSkill[] {
  return RPG_SKILLS_CATALOG.filter((s) => s.ownerId === charId);
}

export function getUnlockedCharacterSkills(
  charId: RpgCharacterId,
  level: number,
): RpgActiveSkill[] {
  return RPG_SKILLS_CATALOG.filter((s) => s.ownerId === charId && s.unlockLevel <= level);
}

export interface RpgCharacterGearSlots {
  WEAPON: OverworldGearId | null;
  ARMOR: OverworldGearId | null;
  FOOTWEAR: OverworldGearId | null;
  ACCESSORY: OverworldGearId | null;
}

export interface RpgCharacterProgress {
  id: RpgCharacterId;
  level: number;
  exp: number;
  currentHp: number;
  currentSp: number;
  gear: RpgCharacterGearSlots;
  skillLoadout: string[];
}

export interface RpgPartyState {
  members: Record<RpgCharacterId, RpgCharacterProgress>;
  ownedGear: Partial<Record<OverworldGearId, number>>;
}

export interface ComputedCharacterStats {
  total: RpgStatBlock;
  base: RpgStatBlock;
  growth: RpgStatBlock;
  gear: RpgStatBlock;
  tuning: RpgStatBlock;
  tuningBadges: string[];
}

export interface LevelExpProgress {
  level: number;
  exp: number;
  currentLevelFloor: number;
  nextLevelExp: number | null;
  progressExp: number;
  neededExp: number;
  ratio: number;
  isMaxLevel: boolean;
}

export interface CharacterLevelUpEntry {
  charId: RpgCharacterId;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
  unlockedSkills: RpgActiveSkill[];
}

export interface GrantPartyExpResult {
  expGranted: number;
  entries: CharacterLevelUpEntry[];
}

export interface GearActionResult {
  ok: boolean;
  message: string;
  transferredFrom?: RpgCharacterId;
  removedGearId?: OverworldGearId | null;
}

export interface GearStatDiffPreview {
  before: RpgStatBlock;
  after: RpgStatBlock;
  diff: RpgStatBlock;
}

export interface SkillLoadoutActionResult {
  ok: boolean;
  message: string;
  swappedWithSlot?: number;
}

export const ALLY_UNIT_TO_RPG_CHAR: Readonly<Record<AllyUnitId, RpgCharacterId>> = {
  'ally-pusher': 'traveler',
  'ally-observer': 'observer',
};

export const RPG_CHAR_TO_ALLY_UNIT: Readonly<Record<RpgCharacterId, AllyUnitId>> = {
  traveler: 'ally-pusher',
  observer: 'ally-observer',
};

function createEmptyStats(): RpgStatBlock {
  return { maxHp: 0, maxSp: 0, atk: 0, def: 0, spd: 0 };
}

function addStatsInto(target: RpgStatBlock, delta: Partial<RpgStatBlock>): void {
  target.maxHp += delta.maxHp ?? 0;
  target.maxSp += delta.maxSp ?? 0;
  target.atk += delta.atk ?? 0;
  target.def += delta.def ?? 0;
  target.spd += delta.spd ?? 0;
}

function clampStatFloor(stats: RpgStatBlock): RpgStatBlock {
  return {
    maxHp: Math.max(10, stats.maxHp),
    maxSp: Math.max(4, stats.maxSp),
    atk: Math.max(1, stats.atk),
    def: Math.max(0, stats.def),
    spd: Math.max(1, stats.spd),
  };
}

function computeStarterOwnedGear(): Partial<Record<OverworldGearId, number>> {
  const bag: Partial<Record<OverworldGearId, number>> = {};
  for (const item of OVERWORLD_GEAR_CATALOG) {
    if (item.starterOwned && item.starterOwned > 0) {
      bag[item.id] = item.starterOwned;
    }
  }
  return bag;
}

function computeTuningStatContrib(tuningSource?: TuningBonusSource | null): {
  stats: RpgStatBlock;
  badges: string[];
} {
  const stats = createEmptyStats();
  const badges: string[] = [];
  if (!tuningSource) {
    return { stats, badges };
  }
  const bonuses = getOverworldTuningBonuses(tuningSource);
  if (bonuses.overworldClashPowerBonus > 0) {
    const atkBonus = bonuses.overworldClashPowerBonus * 2;
    stats.atk += atkBonus;
    badges.push(`调校 攻+${atkBonus}`);
  }
  if (bonuses.overworldDefenseBonus > 0) {
    const defBonus = bonuses.overworldDefenseBonus * 2;
    stats.def += defBonus;
    badges.push(`调校 防+${defBonus}`);
  }
  if (bonuses.overworldOpeningMoraleBonus > 0) {
    const spdBonus = Math.floor(bonuses.overworldOpeningMoraleBonus / 2);
    const spBonus = Math.floor(bonuses.overworldOpeningMoraleBonus / 5) * 3;
    stats.spd += spdBonus;
    stats.maxSp += spBonus;
    if (spBonus > 0) badges.push(`调校 SP+${spBonus}`);
    if (spdBonus > 0) badges.push(`调校 速+${spdBonus}`);
  }
  return { stats, badges };
}

function computeStatsForGear(
  charId: RpgCharacterId,
  level: number,
  gearSlots: RpgCharacterGearSlots,
  tuningSource?: TuningBonusSource | null,
): ComputedCharacterStats {
  const def = RPG_CHARACTER_DEFS[charId];
  const safeLevel = Math.max(1, Math.min(RPG_MAX_LEVEL, Math.floor(level)));
  const levelsGained = safeLevel - 1;

  const base: RpgStatBlock = { ...def.baseStats };
  const growth: RpgStatBlock = {
    maxHp: def.growthPerLevel.maxHp * levelsGained,
    maxSp: def.growthPerLevel.maxSp * levelsGained,
    atk: def.growthPerLevel.atk * levelsGained,
    def: def.growthPerLevel.def * levelsGained,
    spd: def.growthPerLevel.spd * levelsGained,
  };
  const gear = createEmptyStats();
  for (const slot of RPG_GEAR_SLOTS) {
    const gearId = gearSlots[slot];
    if (!gearId) continue;
    const item = OVERWORLD_GEAR_MAP[gearId];
    if (!item) continue;
    addStatsInto(gear, item.stats);
  }
  const { stats: tuning, badges: tuningBadges } = computeTuningStatContrib(tuningSource);

  const total = clampStatFloor({
    maxHp: base.maxHp + growth.maxHp + gear.maxHp + tuning.maxHp,
    maxSp: base.maxSp + growth.maxSp + gear.maxSp + tuning.maxSp,
    atk: base.atk + growth.atk + gear.atk + tuning.atk,
    def: base.def + growth.def + gear.def + tuning.def,
    spd: base.spd + growth.spd + gear.spd + tuning.spd,
  });

  return { total, base, growth, gear, tuning, tuningBadges };
}

function defaultSkillLoadout(charId: RpgCharacterId): string[] {
  return getUnlockedCharacterSkills(charId, 1)
    .slice(0, RPG_SKILL_SLOT_COUNT)
    .map((s) => s.id);
}

export function createInitialRpgPartyState(): RpgPartyState {
  const ownedGear = computeStarterOwnedGear();
  const travelerGear: RpgCharacterGearSlots = {
    WEAPON: 'traveler_dagger',
    ARMOR: 'linen_cloak',
    FOOTWEAR: 'worn_leather_boots',
    ACCESSORY: null,
  };
  const observerGear: RpgCharacterGearSlots = {
    WEAPON: 'brass_astro_staff',
    ARMOR: 'linen_cloak',
    FOOTWEAR: 'worn_leather_boots',
    ACCESSORY: null,
  };
  const trvStats = computeStatsForGear('traveler', 1, travelerGear);
  const obsStats = computeStatsForGear('observer', 1, observerGear);

  return {
    members: {
      traveler: {
        id: 'traveler',
        level: 1,
        exp: 0,
        currentHp: trvStats.total.maxHp,
        currentSp: trvStats.total.maxSp,
        gear: travelerGear,
        skillLoadout: defaultSkillLoadout('traveler'),
      },
      observer: {
        id: 'observer',
        level: 1,
        exp: 0,
        currentHp: obsStats.total.maxHp,
        currentSp: obsStats.total.maxSp,
        gear: observerGear,
        skillLoadout: defaultSkillLoadout('observer'),
      },
    },
    ownedGear,
  };
}

export function computeLevelForExp(exp: number): number {
  const safeExp = Math.max(0, Math.floor(Number.isFinite(exp) ? exp : 0));
  let level = 1;
  for (let lv = 2; lv <= RPG_MAX_LEVEL; lv++) {
    if (safeExp >= RPG_EXP_TABLE[lv - 1]) {
      level = lv;
    } else {
      break;
    }
  }
  return level;
}

export function getLevelExpProgress(level: number, exp: number): LevelExpProgress {
  const safeLv = Math.max(1, Math.min(RPG_MAX_LEVEL, Math.floor(level)));
  const maxExp = RPG_EXP_TABLE[RPG_MAX_LEVEL - 1];
  const safeExp = Math.max(0, Math.min(maxExp, Math.floor(Number.isFinite(exp) ? exp : 0)));
  const currentLevelFloor = RPG_EXP_TABLE[safeLv - 1];
  if (safeLv >= RPG_MAX_LEVEL) {
    return {
      level: RPG_MAX_LEVEL,
      exp: maxExp,
      currentLevelFloor,
      nextLevelExp: null,
      progressExp: 1,
      neededExp: 1,
      ratio: 1,
      isMaxLevel: true,
    };
  }
  const nextLevelExp = RPG_EXP_TABLE[safeLv];
  const neededExp = Math.max(1, nextLevelExp - currentLevelFloor);
  const progressExp = Math.max(0, Math.min(neededExp, safeExp - currentLevelFloor));
  return {
    level: safeLv,
    exp: safeExp,
    currentLevelFloor,
    nextLevelExp,
    progressExp,
    neededExp,
    ratio: progressExp / neededExp,
    isMaxLevel: false,
  };
}

export function computeCharacterStats(
  party: RpgPartyState,
  charId: RpgCharacterId,
  tuningSource?: TuningBonusSource | null,
): ComputedCharacterStats {
  const member = party.members[charId];
  return computeStatsForGear(charId, member.level, member.gear, tuningSource);
}

export function addGearToParty(
  party: RpgPartyState,
  gearId: OverworldGearId,
  count = 1,
): void {
  const item = OVERWORLD_GEAR_MAP[gearId];
  if (!item) return;
  const current = Math.max(0, Math.floor(party.ownedGear[gearId] ?? 0));
  const next = current + Math.max(1, Math.floor(count));
  party.ownedGear[gearId] = item.unique ? Math.min(1, next) : Math.min(9, next);
}

export function getGearWearers(
  party: RpgPartyState,
  gearId: OverworldGearId,
): RpgCharacterId[] {
  const wearers: RpgCharacterId[] = [];
  for (const cid of RPG_CHARACTER_IDS) {
    const slots = party.members[cid].gear;
    if (RPG_GEAR_SLOTS.some((s) => slots[s] === gearId)) {
      wearers.push(cid);
    }
  }
  return wearers;
}

export function getOwnedGearIds(party: RpgPartyState): OverworldGearId[] {
  const ids: OverworldGearId[] = [];
  for (const item of OVERWORLD_GEAR_CATALOG) {
    if ((party.ownedGear[item.id] ?? 0) > 0) {
      ids.push(item.id);
    }
  }
  return ids;
}

export function getGearEquippedCount(
  party: RpgPartyState,
  gearId: OverworldGearId,
  excludeCharId?: RpgCharacterId,
): number {
  let count = 0;
  for (const cid of RPG_CHARACTER_IDS) {
    if (cid === excludeCharId) continue;
    const slots = party.members[cid].gear;
    for (const s of RPG_GEAR_SLOTS) {
      if (slots[s] === gearId) count += 1;
    }
  }
  return count;
}

function clampMemberVitals(
  party: RpgPartyState,
  charId: RpgCharacterId,
  tuningSource?: TuningBonusSource | null,
): void {
  const member = party.members[charId];
  const maxStats = computeCharacterStats(party, charId, tuningSource).total;
  member.currentHp = Math.max(1, Math.min(maxStats.maxHp, member.currentHp));
  member.currentSp = Math.max(0, Math.min(maxStats.maxSp, member.currentSp));
}

export function grantPartyExp(
  party: RpgPartyState,
  expAmount: number,
  tuningSource?: TuningBonusSource | null,
): GrantPartyExpResult {
  const gained = Math.max(0, Math.floor(Number.isFinite(expAmount) ? expAmount : 0));
  const maxExp = RPG_EXP_TABLE[RPG_MAX_LEVEL - 1];
  const entries: CharacterLevelUpEntry[] = [];

  for (const charId of RPG_CHARACTER_IDS) {
    const member = party.members[charId];
    const previousLevel = member.level;
    const nextExp = Math.min(maxExp, Math.max(0, member.exp + gained));
    const newLevel = computeLevelForExp(nextExp);
    member.exp = nextExp;
    member.level = Math.max(previousLevel, newLevel);

    const unlockedSkills =
      member.level > previousLevel
        ? RPG_SKILLS_CATALOG.filter(
            (s) =>
              s.ownerId === charId &&
              s.unlockLevel > previousLevel &&
              s.unlockLevel <= member.level,
          )
        : [];

    if (member.level > previousLevel) {
      const nextMax = computeCharacterStats(party, charId, tuningSource).total;
      member.currentHp = nextMax.maxHp;
      member.currentSp = nextMax.maxSp;
    }

    entries.push({
      charId,
      previousLevel,
      newLevel: member.level,
      leveledUp: member.level > previousLevel,
      unlockedSkills,
    });
  }

  return { expGranted: gained, entries };
}

export function equipGearItem(
  party: RpgPartyState,
  charId: RpgCharacterId,
  slot: RpgGearSlot,
  gearId: OverworldGearId,
  tuningSource?: TuningBonusSource | null,
): GearActionResult {
  const item = OVERWORLD_GEAR_MAP[gearId];
  if (!item) {
    return { ok: false, message: '未知的表世界装备' };
  }
  if (item.slot !== slot) {
    return { ok: false, message: `「${item.name}」无法装入${RPG_GEAR_SLOT_LABELS[slot]}槽` };
  }
  const owned = Math.max(0, Math.floor(party.ownedGear[gearId] ?? 0));
  if (owned < 1) {
    return { ok: false, message: `尚未拥有「${item.name}」` };
  }
  const member = party.members[charId];
  if (member.gear[slot] === gearId) {
    return { ok: true, message: `已穿戴「${item.name}」` };
  }

  let transferredFrom: RpgCharacterId | undefined;
  const otherWearers = getGearWearers(party, gearId).filter((id) => id !== charId);
  if (otherWearers.length >= owned) {
    const donorId = otherWearers[0];
    transferredFrom = donorId;
    party.members[donorId].gear[slot] = null;
    clampMemberVitals(party, donorId, tuningSource);
  }

  member.gear[slot] = gearId;
  clampMemberVitals(party, charId, tuningSource);

  return {
    ok: true,
    transferredFrom,
    message: transferredFrom
      ? `已将「${item.name}」从${RPG_CHARACTER_DEFS[transferredFrom].name}转交并穿戴`
      : `已穿戴「${item.name}」`,
  };
}

export function unequipGearSlot(
  party: RpgPartyState,
  charId: RpgCharacterId,
  slot: RpgGearSlot,
  tuningSource?: TuningBonusSource | null,
): GearActionResult {
  const member = party.members[charId];
  const prevId = member.gear[slot];
  if (!prevId) {
    return { ok: true, removedGearId: null, message: `${RPG_GEAR_SLOT_LABELS[slot]}槽已为空` };
  }
  member.gear[slot] = null;
  clampMemberVitals(party, charId, tuningSource);
  const prevItem = OVERWORLD_GEAR_MAP[prevId];
  return {
    ok: true,
    removedGearId: prevId,
    message: prevItem ? `已卸下「${prevItem.name}」` : '已卸下装备',
  };
}

export function previewGearStatDiff(
  party: RpgPartyState,
  charId: RpgCharacterId,
  slot: RpgGearSlot,
  nextGearId: OverworldGearId | null,
  tuningSource?: TuningBonusSource | null,
): GearStatDiffPreview {
  const member = party.members[charId];
  const before = computeStatsForGear(charId, member.level, member.gear, tuningSource).total;
  const trialGear: RpgCharacterGearSlots = {
    ...member.gear,
    [slot]: nextGearId,
  };
  const after = computeStatsForGear(charId, member.level, trialGear, tuningSource).total;
  return {
    before,
    after,
    diff: {
      maxHp: after.maxHp - before.maxHp,
      maxSp: after.maxSp - before.maxSp,
      atk: after.atk - before.atk,
      def: after.def - before.def,
      spd: after.spd - before.spd,
    },
  };
}

export function setSkillLoadoutSlot(
  party: RpgPartyState,
  charId: RpgCharacterId,
  slotIndex: number,
  skillId: string,
): SkillLoadoutActionResult {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= RPG_SKILL_SLOT_COUNT) {
    return { ok: false, message: '无效的技能槽位' };
  }
  const skill = RPG_SKILL_MAP[skillId];
  if (!skill || skill.ownerId !== charId) {
    return { ok: false, message: '该角色无法装配此技能' };
  }
  const member = party.members[charId];
  if (member.level < skill.unlockLevel) {
    return {
      ok: false,
      message: `「${skill.name}」需达到 Lv.${skill.unlockLevel} 解锁`,
    };
  }
  const currentInSlot = member.skillLoadout[slotIndex];
  if (currentInSlot === skillId) {
    return { ok: true, message: `「${skill.name}」已在当前槽位` };
  }
  const existingIdx = member.skillLoadout.indexOf(skillId);
  if (existingIdx >= 0) {
    member.skillLoadout[existingIdx] = currentInSlot;
    member.skillLoadout[slotIndex] = skillId;
    return {
      ok: true,
      swappedWithSlot: existingIdx,
      message: `已将「${skill.name}」与槽位 ${existingIdx + 1} 互换`,
    };
  }
  member.skillLoadout[slotIndex] = skillId;
  return {
    ok: true,
    message: `已将「${skill.name}」装入槽位 ${slotIndex + 1}`,
  };
}

function sanitizeSkillLoadout(
  charId: RpgCharacterId,
  level: number,
  rawLoadout: unknown,
): string[] {
  const unlocked = getUnlockedCharacterSkills(charId, level);
  const unlockedIds = new Set(unlocked.map((s) => s.id));
  const result: string[] = [];

  if (Array.isArray(rawLoadout)) {
    for (const id of rawLoadout) {
      if (
        typeof id === 'string' &&
        unlockedIds.has(id) &&
        !result.includes(id) &&
        result.length < RPG_SKILL_SLOT_COUNT
      ) {
        result.push(id);
      }
    }
  }
  for (const s of unlocked) {
    if (result.length >= RPG_SKILL_SLOT_COUNT) break;
    if (!result.includes(s.id)) {
      result.push(s.id);
    }
  }
  return result;
}

export interface LegacyPartySyncInput {
  ownedEquipment?: readonly EquipmentId[];
  keyItems?: readonly KeyItemId[];
  loadouts?: RpgLoadoutMap;
}

export function sanitizeRpgPartyState(
  raw: unknown,
  legacySync?: LegacyPartySyncInput,
): RpgPartyState {
  const base = createInitialRpgPartyState();
  const hasRawObject = Boolean(raw && typeof raw === 'object' && !Array.isArray(raw));
  const rawObj = hasRawObject ? (raw as Partial<RpgPartyState>) : {};

  // 1. Owned gear: preserve starter minimums, merge earned gear safely
  if (rawObj.ownedGear && typeof rawObj.ownedGear === 'object' && !Array.isArray(rawObj.ownedGear)) {
    for (const [key, val] of Object.entries(rawObj.ownedGear)) {
      if (!isOverworldGearId(key)) continue;
      if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) continue;
      const item = OVERWORLD_GEAR_MAP[key];
      const floor = item.starterOwned ?? 0;
      const cap = item.unique ? 1 : 9;
      base.ownedGear[key] = Math.min(cap, Math.max(floor, Math.floor(val)));
    }
  }

  // Sync legacy items already earned in Stage 19B or earlier saves
  if (legacySync?.ownedEquipment?.includes('breeze_boots')) {
    addGearToParty(base, 'breeze_boots', 1);
  }
  if (legacySync?.keyItems?.includes('brass_pressure_charm')) {
    addGearToParty(base, 'brass_pressure_charm', 1);
  }

  // 2. Members: sanitize level/exp/gear/skills while enforcing gear quantity invariants
  const rawMembers =
    rawObj.members && typeof rawObj.members === 'object' && !Array.isArray(rawObj.members)
      ? (rawObj.members as Record<string, unknown>)
      : null;

  const usedCounts: Partial<Record<OverworldGearId, number>> = {};
  const maxExp = RPG_EXP_TABLE[RPG_MAX_LEVEL - 1];

  for (const charId of RPG_CHARACTER_IDS) {
    const member = base.members[charId];
    const rm =
      rawMembers && rawMembers[charId] && typeof rawMembers[charId] === 'object'
        ? (rawMembers[charId] as Partial<RpgCharacterProgress>)
        : null;

    if (rm) {
      if (typeof rm.exp === 'number' && Number.isFinite(rm.exp) && rm.exp >= 0) {
        member.exp = Math.min(maxExp, Math.floor(rm.exp));
      }
      const expLv = computeLevelForExp(member.exp);
      if (typeof rm.level === 'number' && Number.isFinite(rm.level)) {
        member.level = Math.max(expLv, Math.min(RPG_MAX_LEVEL, Math.floor(rm.level)));
      } else {
        member.level = expLv;
      }

      if (rm.gear && typeof rm.gear === 'object' && !Array.isArray(rm.gear)) {
        const rg = rm.gear as unknown as Record<string, unknown>;
        for (const slot of RPG_GEAR_SLOTS) {
          const val = rg[slot];
          if (val === null) {
            member.gear[slot] = null;
          } else if (typeof val === 'string' && isOverworldGearId(val)) {
            const item = OVERWORLD_GEAR_MAP[val];
            const owned = Math.max(0, Math.floor(base.ownedGear[val] ?? 0));
            const used = usedCounts[val] ?? 0;
            if (item.slot === slot && owned > used) {
              member.gear[slot] = val;
              usedCounts[val] = used + 1;
            } else {
              member.gear[slot] = null;
            }
          }
        }
      }

      member.skillLoadout = sanitizeSkillLoadout(charId, member.level, rm.skillLoadout);

      const maxStats = computeStatsForGear(charId, member.level, member.gear).total;
      if (typeof rm.currentHp === 'number' && Number.isFinite(rm.currentHp)) {
        member.currentHp = Math.max(1, Math.min(maxStats.maxHp, Math.floor(rm.currentHp)));
      } else {
        member.currentHp = maxStats.maxHp;
      }
      if (typeof rm.currentSp === 'number' && Number.isFinite(rm.currentSp)) {
        member.currentSp = Math.max(0, Math.min(maxStats.maxSp, Math.floor(rm.currentSp)));
      } else {
        member.currentSp = maxStats.maxSp;
      }
    } else {
      // Track starter gear usage so invariants hold even when only one member existed
      for (const slot of RPG_GEAR_SLOTS) {
        const gid = member.gear[slot];
        if (!gid) continue;
        const owned = Math.max(0, Math.floor(base.ownedGear[gid] ?? 0));
        const used = usedCounts[gid] ?? 0;
        if (owned > used) {
          usedCounts[gid] = used + 1;
        } else {
          member.gear[slot] = null;
        }
      }
    }
  }

  // If migrating directly from a legacy Stage 19B save with no rpgParty field,
  // carry over currently equipped breeze_boots from legacy loadouts automatically.
  if (!hasRawObject && legacySync?.loadouts) {
    const pusherBoot = legacySync.loadouts['ally-pusher']?.footwear;
    const obsBoot = legacySync.loadouts['ally-observer']?.footwear;
    if (pusherBoot === 'breeze_boots' && (base.ownedGear.breeze_boots ?? 0) > 0) {
      equipGearItem(base, 'traveler', 'FOOTWEAR', 'breeze_boots');
    } else if (obsBoot === 'breeze_boots' && (base.ownedGear.breeze_boots ?? 0) > 0) {
      equipGearItem(base, 'observer', 'FOOTWEAR', 'breeze_boots');
    }
  }

  return base;
}
