import { OVERWORLD_TUNING_RECIPES } from './DeepSimRewards.ts';
import { getRustyBoxQuestPhase } from './ExplorationQuest.ts';
import type { RpgProfileState } from './RpgInventory.ts';
import { CHEST_FOREST_HIDDEN_ID } from './WildForestState.ts';

export type QuestCategory = 'MAIN' | 'SIDE';
export type QuestLogStatus = 'ACTIVE' | 'COMPLETED' | 'UNDISCOVERED';

export interface QuestLogEntry {
  id: string;
  title: string;
  category: QuestCategory;
  status: QuestLogStatus;
  summary: string;
  nextStepHint: string;
  rewardHint: string;
  progressLabel?: string;
}

const STATUS_SORT_RANK: Readonly<Record<QuestLogStatus, number>> = {
  ACTIVE: 0,
  UNDISCOVERED: 1,
  COMPLETED: 2,
};

/**
 * Pure aggregation of the 5 overworld quest/exploration tracks derived directly from saved profile state.
 */
export function buildQuestLogEntries(profile: RpgProfileState): QuestLogEntry[] {
  const entries: QuestLogEntry[] = [];

  // 1. Lin Bo's Brass Parcel (Sunny Town side quest)
  let parcelStatus: QuestLogStatus = 'UNDISCOVERED';
  let parcelNext = '前往【晴昼河镇】广场杂货铺，与林伯对话接取寻物委托。';
  if (profile.questState === 'COMPLETED') {
    parcelStatus = 'COMPLETED';
    parcelNext = '已完成：黄铜包裹已交还林伯。';
  } else if (profile.questState === 'PARCEL_FOUND') {
    parcelStatus = 'ACTIVE';
    parcelNext = '已拾取黄铜包裹，返回【晴昼河镇】广场杂货铺交付给林伯。';
  } else if (profile.questState === 'ACCEPTED') {
    parcelStatus = 'ACTIVE';
    parcelNext = '登上【晴昼河镇】北侧高台，在东边木屋旁的草地寻找遗落的黄铜包裹。';
  }
  entries.push({
    id: 'lin_parcel_quest',
    title: '《林伯的黄铜包裹》',
    category: 'SIDE',
    status: parcelStatus,
    summary: '晴昼河镇杂货铺的林伯上北高台送货时遗落了一只祖传黄铜包裹。',
    nextStepHint: parcelNext,
    rewardHint: '40 G · 随身物件「铜指虎」',
  });

  // 2. Stuck Windmill Inspection Box (Stage 16 cross-region main track)
  const q = profile.quests.rusty_box_quest;
  const rustyPhase = getRustyBoxQuestPhase(q);
  const hasWrench = profile.keyItems.includes('brass_wrench');
  const hasSlip = profile.keyItems.includes('flour_slip');
  let rustyStatus: QuestLogStatus = 'UNDISCOVERED';
  let rustyNext = '前往【风车草坡】查看大风车石基旁的生锈铁皮检修箱，或与守风车的陈伯交谈。';
  if (q.boxOpened) {
    rustyStatus = 'COMPLETED';
    rustyNext = '已完成：撬开了风车草坡大风车旁的旧检修箱。';
  } else if (rustyPhase === 'IN_PROGRESS' || hasWrench || hasSlip) {
    rustyStatus = 'ACTIVE';
    if (hasWrench || q.wrenchObtained) {
      rustyNext = '已拿到「六角黄铜扳手」，回【风车草坡】撬开大风车石基旁的旧检修箱。';
    } else if (hasSlip || q.slipTaken) {
      rustyNext = '已翻出「压皱的面粉提货单」，前往【北旧城】街角面包房交给周叔换取扳手。';
    } else if (q.shopkeeperAsked) {
      rustyNext = '林伯提示面粉提货单可能压在【晴昼河镇】杂货铺外的旧麻袋堆下，前去翻找。';
    } else if (q.zhouAsked) {
      rustyNext = '北旧城周叔借走了扳手，正等【晴昼河镇】杂货铺的面粉提货单，去问问林伯并翻找麻袋堆。';
    } else if (q.chenAsked) {
      rustyNext = '陈伯把扳手借给了【北旧城】面包房周叔，先去【晴昼河镇】林伯杂货铺打听面粉单子。';
    } else {
      rustyNext = '风车草坡大风车旁的铁皮检修箱锈死了，向守风车的陈伯打听趁手工具。';
    }
  }
  entries.push({
    id: 'rusty_windmill_box',
    title: '《卡死的风车检修箱》',
    category: 'MAIN',
    status: rustyStatus,
    summary: '串联风车草坡、晴昼河镇与北旧城的跨区日常解谜，最终取回永久黄铜扳手。',
    nextStepHint: rustyNext,
    rewardHint: '顺风轻皮靴（表世界移速+15%）· 永久工具「六角黄铜扳手」· 35 G',
  });

  // 3. Wild Forest Rusted Sluice Gate (Stage 18 gate unlock)
  const d = profile.sluiceDungeon;
  let gateStatus: QuestLogStatus = 'UNDISCOVERED';
  let gateNext = '穿过【风车草坡】东口进入【风声林地】，探查东北高台深处的锈蚀水闸铁门。';
  if (d.forestSluiceOpened) {
    gateStatus = 'COMPLETED';
    gateNext = '已完成：风声林地东北高台的旧水闸铁门已敞开，可随时进入旧水闸暗渠。';
  } else if (
    hasWrench ||
    profile.currentRegion === 'wild_forest' ||
    profile.openedChests.includes(CHEST_FOREST_HIDDEN_ID)
  ) {
    gateStatus = 'ACTIVE';
    gateNext = hasWrench
      ? '持「六角黄铜扳手」前往【风声林地】东北青石高台深处，拧开锈蚀旧水闸铁门。'
      : '【风声林地】东北高台有座锈蚀水闸，需先推进《卡死的风车检修箱》拿到「六角黄铜扳手」。';
  }
  entries.push({
    id: 'forest_sluice_gate',
    title: '《风声林地的锈蚀水闸》',
    category: 'MAIN',
    status: gateStatus,
    summary: '风声林地东北青石高台尽头封着一座旧水闸，需要专用黄铜扳手拧开阀门。',
    nextStepHint: gateNext,
    rewardHint: '永久打通第 5 张地图【旧水闸暗渠】入口',
  });

  // 4. Old Sluice Dungeon Labyrinth (Stage 18.2B dual valves + side chest + boss)
  const v1 = d.dungeonBridgeValveOpened;
  const v2 = d.dungeonEastShortcutOpened;
  const sideChest = d.dungeonSideChestOpened;
  const bossAndChest = d.dungeonBossDefeated && d.dungeonRewardClaimed;
  const dungeonDone = Number(v1) + Number(v2) + Number(sideChest) + Number(bossAndChest);
  let dungeonStatus: QuestLogStatus = 'UNDISCOVERED';
  let dungeonNext = '先拧开【风声林地】东北高台的锈蚀水闸，再深入【旧水闸暗渠】探索双阀与守关小 Boss。';
  if (dungeonDone === 4) {
    dungeonStatus = 'COMPLETED';
    dungeonNext = '已完成：双翼阀门已贯通，暗渠维修箱与守关水压偶宝箱均已收齐。';
  } else if (
    d.forestSluiceOpened ||
    profile.currentRegion === 'sluice_dungeon' ||
    v1 ||
    v2 ||
    sideChest ||
    d.dungeonBossDefeated ||
    d.dungeonRewardClaimed
  ) {
    dungeonStatus = 'ACTIVE';
    if (!v1 && !v2) {
      dungeonNext = '进入【旧水闸暗渠】，先去西翼蓄水回廊用扳手拧开 1 号主泄水阀放下中央主桥（或去东翼开 2 号捷径阀）。';
    } else if (!d.dungeonBossDefeated) {
      dungeonNext = '北翼圆拱大厅已贯通！整备后挑战守关小 Boss「失修黄铜水压偶」（弱斩/击/星，破盾打断蓄力）。';
    } else if (!d.dungeonRewardClaimed) {
      dungeonNext = '已击败黄铜水压偶！开启北翼大厅后方的「守关黄铜宝箱」领取奖励。';
    } else if (!v2) {
      dungeonNext = '去东翼泵房深处用扳手拧开 2 号侧翼检修阀，打通回环捷径。';
    } else if (!sideChest) {
      dungeonNext = '去东翼隐蔽石室开启「暗渠维修箱」，收集镜面碎晶与星纹丝线。';
    } else {
      dungeonNext = '去西翼蓄水回廊拧开 1 号主泄水阀，彻底贯通中央主铁闸桥。';
    }
  }
  entries.push({
    id: 'sluice_dungeon_labyrinth',
    title: '《旧水闸暗渠：双阀与黄铜水压偶》',
    category: 'MAIN',
    status: dungeonStatus,
    summary: '探索暗渠西翼主泄水阀与东翼捷径阀，搜刮维修箱并挑战镇守北翼大厅的黄铜水压偶。',
    nextStepHint: dungeonNext,
    rewardHint: '黄铜稳压徽章（开局+1 BP）· 强化材料套装',
    progressLabel: `${dungeonDone}/4`,
  });

  // 5. Old Frame Shop & Gear Tuning (Deep Sim materials + Stage 19A tuning loop)
  const tunedCount = profile.appliedTunings.length;
  const totalRecipes = OVERWORLD_TUNING_RECIPES.length;
  const hasMaterials =
    profile.materials.dream_dust > 0 ||
    profile.materials.mirror_shard > 0 ||
    profile.materials.star_thread > 0;
  const tuningDiscovered =
    tunedCount > 0 ||
    hasMaterials ||
    profile.claimedDeepSimRunIds.length > 0 ||
    (profile.npcDialogueProgress['npc-framer'] ?? 0) > 0 ||
    profile.currentRegion === 'north_city';
  let tuningStatus: QuestLogStatus = 'UNDISCOVERED';
  let tuningNext = '前往【北旧城】上层窄巷尽头的「旧镜框铺」，向沈老匠了解深层推演与装备调校。';
  if (tunedCount >= totalRecipes) {
    tuningStatus = 'COMPLETED';
    tuningNext = '已完成：全部 3 项表世界装备调校已激活生效。';
  } else if (tuningDiscovered) {
    tuningStatus = 'ACTIVE';
    if (tunedCount > 0) {
      tuningNext = `已完成 ${tunedCount}/${totalRecipes} 项调校；可在【北旧城】旧镜框铺推进深层推演或刷林地/暗渠敌人补齐材料，在「整备 → 调校」完成剩余配方。`;
    } else if (hasMaterials) {
      tuningNext = '已持有强化材料！打开右上角「整备 → 调校」分页，为表世界装备执行调校。';
    } else {
      tuningNext = '前往【北旧城】上层巷尾「旧镜框铺」进入深层推演（或击败林地/暗渠敌人）收集强化材料，再到「整备 → 调校」强化装备。';
    }
  }
  entries.push({
    id: 'frame_shop_gear_tuning',
    title: '《旧镜框铺与装备调校》',
    category: 'SIDE',
    status: tuningStatus,
    summary: '通过旧镜框铺深层推演或野外战斗收集材料，在背包「调校」页强化表世界战力。',
    nextStepHint: tuningNext,
    rewardHint: '解锁 3 项表世界永久攻防与开局 BP 调校增益',
    progressLabel: `${tunedCount}/${totalRecipes}`,
  });

  return entries
    .map((entry, idx) => ({ entry, idx }))
    .sort((a, b) => {
      const rankDiff = STATUS_SORT_RANK[a.entry.status] - STATUS_SORT_RANK[b.entry.status];
      return rankDiff !== 0 ? rankDiff : a.idx - b.idx;
    })
    .map((item) => item.entry);
}
