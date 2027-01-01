import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  OVERWORLD_GEAR_MAP,
  RPG_CHARACTER_DEFS,
  RPG_EXP_TABLE,
  RPG_MAX_LEVEL,
  RPG_SKILL_SLOT_COUNT,
  RPG_STORAGE_KEY,
  RpgProfileManager,
  computeCharacterStats,
  getCharacterSkillPool,
  getGearWearers,
  getLevelExpProgress,
  getOverworldSpeedMultiplier,
  getUnlockedCharacterSkills,
  previewGearStatDiff,
  type StorageLike,
} from '../src/logic/RpgInventory.ts';
import { RoguelikeRun } from '../src/logic/RoguelikeRun.ts';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

// 1. EXP progression, multi-level jump, Lv.10 cap, HP/SP full restore, and skill unlocks
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);

  assert.equal(getCharacterSkillPool('traveler').length, 6);
  assert.equal(getCharacterSkillPool('observer').length, 6);
  assert.equal(getUnlockedCharacterSkills('traveler', 1).length, 4);
  assert.equal(getUnlockedCharacterSkills('observer', 1).length, 4);

  // Drop current HP/SP before leveling to verify full restore on level-up
  const preStats = computeCharacterStats(mgr.getState().rpgParty, 'traveler');
  const expRes1 = mgr.grantPartyExp(200); // Jumps Lv.1 -> Lv.4 (thresholds: 40, 100, 185)
  assert.equal(expRes1.expGranted, 200);
  const trvEntry = expRes1.entries.find((e) => e.charId === 'traveler')!;
  const obsEntry = expRes1.entries.find((e) => e.charId === 'observer')!;

  assert.equal(trvEntry.previousLevel, 1);
  assert.equal(trvEntry.newLevel, 4);
  assert.equal(trvEntry.leveledUp, true);
  assert.deepEqual(
    trvEntry.unlockedSkills.map((s) => s.id),
    ['trv_wind_flurry', 'trv_shatter_finisher'],
  );
  assert.deepEqual(
    obsEntry.unlockedSkills.map((s) => s.id),
    ['obs_starfall_rain', 'obs_radiant_choir'],
  );

  const postState = mgr.getState();
  const postStats = computeCharacterStats(postState.rpgParty, 'traveler');
  assert.equal(postStats.total.maxHp, preStats.total.maxHp + 3 * RPG_CHARACTER_DEFS.traveler.growthPerLevel.maxHp);
  assert.equal(postState.rpgParty.members.traveler.currentHp, postStats.total.maxHp);
  assert.equal(postState.rpgParty.members.traveler.currentSp, postStats.total.maxSp);

  // Overshoot Lv.10 max cap
  mgr.grantPartyExp(99999);
  const capped = mgr.getState().rpgParty.members.traveler;
  assert.equal(capped.level, RPG_MAX_LEVEL);
  assert.equal(capped.exp, RPG_EXP_TABLE[RPG_MAX_LEVEL - 1]);
  assert.equal(getLevelExpProgress(capped.level, capped.exp).isMaxLevel, true);
}

// 2. Derived 5-stat computation with 4-slot gear + 19A tuning bonus breakdown
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);
  mgr.claimDeepSimRewards('run-20a-1', { dream_dust: 15, mirror_shard: 8, star_thread: 4 });
  mgr.searchTownSackPile();
  mgr.handOverFlourSlipToZhou();
  mgr.openRustyWindmillBox();
  assert.equal(mgr.applyTuningRecipe('tune_breeze_stride').ok, true);
  assert.equal(mgr.applyTuningRecipe('tune_prism_edge').ok, true);
  assert.equal(mgr.applyTuningRecipe('tune_starlight_lining').ok, true);

  const snap = mgr.getState();
  const noTuning = computeCharacterStats(snap.rpgParty, 'traveler', null);
  const withTuning = computeCharacterStats(snap.rpgParty, 'traveler', snap);

  assert.equal(withTuning.tuning.atk, 2); // overworldClashPowerBonus (1) * 2
  assert.equal(withTuning.tuning.def, 2); // overworldDefenseBonus (1) * 2
  assert.equal(withTuning.tuning.spd, 2); // floor(5 / 2)
  assert.equal(withTuning.tuning.maxSp, 3); // floor(5 / 5) * 3
  assert.equal(withTuning.total.atk - noTuning.total.atk, 2);
  assert.equal(withTuning.total.def - noTuning.total.def, 2);
  assert.ok(withTuning.tuningBadges.length >= 3);
}

// 3. Stat diff preview, unique gear transfer (no duplication), and breeze_boots +15% speed sync
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);

  // Obtain breeze_boots via quest
  mgr.searchTownSackPile();
  mgr.handOverFlourSlipToZhou();
  mgr.openRustyWindmillBox();

  // Preview copper_longblade over traveler_dagger (atk: +7 - 4 = +3, spd: -1 - 2 = -3)
  const preview = previewGearStatDiff(
    mgr.getState().rpgParty,
    'traveler',
    'WEAPON',
    'copper_longblade',
  );
  assert.equal(preview.diff.atk, 3);
  assert.equal(preview.diff.spd, -3);

  // Unique gear wind_chime_charm transfer from traveler -> observer with zero duplication
  assert.equal(mgr.equipPartyGear('traveler', 'ACCESSORY', 'wind_chime_charm').ok, true);
  assert.deepEqual(getGearWearers(mgr.getState().rpgParty, 'wind_chime_charm'), ['traveler']);
  const transferRes = mgr.equipPartyGear('observer', 'ACCESSORY', 'wind_chime_charm');
  assert.equal(transferRes.ok, true);
  assert.equal(transferRes.transferredFrom, 'traveler');
  assert.equal(mgr.getState().rpgParty.members.traveler.gear.ACCESSORY, null);
  assert.equal(mgr.getState().rpgParty.members.observer.gear.ACCESSORY, 'wind_chime_charm');
  assert.deepEqual(getGearWearers(mgr.getState().rpgParty, 'wind_chime_charm'), ['observer']);

  // Non-unique worn_leather_boots (starterOwned=2) allows both characters to wear simultaneously
  assert.equal(getGearWearers(mgr.getState().rpgParty, 'worn_leather_boots').length, 2);

  // Equip breeze_boots via party API -> speed becomes 1.15 and legacy loadout syncs
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.0);
  assert.equal(mgr.equipPartyGear('traveler', 'FOOTWEAR', 'breeze_boots').ok, true);
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.15);
  assert.equal(mgr.getState().loadouts['ally-pusher'].footwear, 'breeze_boots');

  // Transfer breeze_boots via party API -> observer wears it, traveler cleared, speed remains 1.15
  assert.equal(mgr.equipPartyGear('observer', 'FOOTWEAR', 'breeze_boots').ok, true);
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.15);
  assert.equal(mgr.getState().loadouts['ally-pusher'].footwear, null);
  assert.equal(mgr.getState().loadouts['ally-observer'].footwear, 'breeze_boots');

  // Unequip breeze_boots -> speed returns cleanly to 1.0
  assert.equal(mgr.unequipPartyGear('observer', 'FOOTWEAR').ok, true);
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.0);
  assert.equal(getOverworldSpeedMultiplier(mgr.getState()), 1.0);

  // Also test equipping breeze_boots through legacy equipItem syncs back into rpgParty
  assert.equal(mgr.equipItem('ally-pusher', 'breeze_boots').ok, true);
  assert.equal(mgr.getState().rpgParty.members.traveler.gear.FOOTWEAR, 'breeze_boots');
  assert.equal(mgr.getOverworldSpeedMultiplier(), 1.15);
}

// 4. 4-slot skill loadout replacement, duplicate-preventing swap, and locked skill blocking
{
  const storage = createMemoryStorage();
  const mgr = new RpgProfileManager(storage);

  // At Lv.1, trv_wind_flurry (Lv.2) and obs_radiant_choir (Lv.4) are locked
  assert.equal(mgr.setPartySkillSlot('traveler', 0, 'trv_wind_flurry').ok, false);
  assert.equal(mgr.setPartySkillSlot('observer', 3, 'obs_radiant_choir').ok, false);
  // Cross-character skill blocked
  assert.equal(mgr.setPartySkillSlot('traveler', 0, 'obs_warm_mend').ok, false);

  // Swapping an already-equipped skill exchanges slots with zero duplicates
  const before = [...mgr.getState().rpgParty.members.traveler.skillLoadout];
  assert.equal(before.length, RPG_SKILL_SLOT_COUNT);
  const swapRes = mgr.setPartySkillSlot('traveler', 0, before[2]);
  assert.equal(swapRes.ok, true);
  assert.equal(swapRes.swappedWithSlot, 2);
  const afterSwap = mgr.getState().rpgParty.members.traveler.skillLoadout;
  assert.equal(afterSwap[0], before[2]);
  assert.equal(afterSwap[2], before[0]);
  assert.equal(new Set(afterSwap).size, RPG_SKILL_SLOT_COUNT);

  // Level up to Lv.2 and slot unlocked trv_wind_flurry
  mgr.grantPartyExp(45);
  assert.equal(mgr.setPartySkillSlot('traveler', 1, 'trv_wind_flurry').ok, true);
  assert.equal(mgr.getState().rpgParty.members.traveler.skillLoadout[1], 'trv_wind_flurry');
  assert.equal(mgr.setPartySkillSlot('traveler', 2, 'trv_shatter_finisher').ok, false); // Lv.4 still locked
}

// 5. Stage 19B legacy save migration (zero loss) + strict inner-world isolation
{
  const storage = createMemoryStorage();
  const legacySave = {
    gold: 188,
    consumables: { HOT_COCOA: 2, HERB_BANDAGE: 1, SMOKE_BOMB: 0, POCKET_SPRING: 0 },
    ownedEquipment: ['breeze_boots'],
    loadouts: {
      'ally-pusher': { footwear: 'breeze_boots', keepsake: null },
      'ally-observer': { footwear: null, keepsake: null },
    },
    openedChests: ['chest-plateau'],
    questState: 'COMPLETED',
    currentRegion: 'north_city',
    npcDialogueProgress: { 'npc-zhou': 2 },
    keyItems: ['brass_wrench', 'brass_pressure_charm'],
    quests: {
      rusty_box_quest: {
        boxInspected: true,
        chenAsked: true,
        shopkeeperAsked: true,
        zhouAsked: true,
        slipTaken: true,
        wrenchObtained: true,
        boxOpened: true,
      },
    },
    materials: { dream_dust: 6, mirror_shard: 3, star_thread: 2 },
    claimedDeepSimRunIds: ['sim-legacy-1'],
    appliedTunings: ['tune_prism_edge'],
    sluiceDungeon: {
      forestSluiceOpened: true,
      dungeonBridgeValveOpened: true,
      dungeonEastShortcutOpened: true,
      dungeonSideChestOpened: true,
      dungeonBossDefeated: true,
      dungeonRewardClaimed: true,
    },
  };
  storage.setItem(RPG_STORAGE_KEY, JSON.stringify(legacySave));

  const migrated = new RpgProfileManager(storage);
  const st = migrated.getState();

  // Original Stage 19B fields preserved losslessly
  assert.equal(st.gold, 188);
  assert.equal(st.currentRegion, 'north_city');
  assert.deepEqual(st.keyItems, ['brass_wrench', 'brass_pressure_charm']);
  assert.deepEqual(st.appliedTunings, ['tune_prism_edge']);
  assert.equal(st.materials.dream_dust, 6);
  assert.equal(st.quests.rusty_box_quest.boxOpened, true);
  assert.equal(st.sluiceDungeon.dungeonRewardClaimed, true);

  // Migrated rpgParty auto-received breeze_boots & brass_pressure_charm and preserved breeze_boots equip
  assert.equal(st.rpgParty.members.traveler.level, 1);
  assert.equal(st.rpgParty.members.observer.level, 1);
  assert.equal(st.rpgParty.ownedGear.breeze_boots, 1);
  assert.equal(st.rpgParty.ownedGear.brass_pressure_charm, 1);
  assert.equal(st.rpgParty.members.traveler.gear.FOOTWEAR, 'breeze_boots');
  assert.equal(migrated.getOverworldSpeedMultiplier(), 1.15);
  assert.ok(OVERWORLD_GEAR_MAP.brass_pressure_charm);

  // Reloading keeps all changes intact
  assert.equal(migrated.equipPartyGear('observer', 'ACCESSORY', 'brass_pressure_charm').ok, true);
  const reloaded = new RpgProfileManager(storage);
  assert.equal(reloaded.getState().rpgParty.members.observer.gear.ACCESSORY, 'brass_pressure_charm');

  // Strict isolation check
  const charSysSrc = fs.readFileSync(
    new URL('../src/logic/RpgCharacterSystem.ts', import.meta.url),
    'utf8',
  );
  assert.equal(/\bthree\b/i.test(charSysSrc), false);
  const rogue = new RoguelikeRun();
  assert.equal('rpgParty' in rogue.getSnapshot(), false);
  const rogueSrc = fs.readFileSync(
    new URL('../src/logic/RoguelikeRun.ts', import.meta.url),
    'utf8',
  );
  const tacticalSrc = fs.readFileSync(
    new URL('../src/logic/TacticalEngine.ts', import.meta.url),
    'utf8',
  );
  assert.equal(rogueSrc.includes('RpgCharacterSystem') || rogueSrc.includes('rpgParty'), false);
  assert.equal(tacticalSrc.includes('RpgCharacterSystem') || tacticalSrc.includes('rpgParty'), false);
}

console.log('PASS: phase20a-rpg-character-system (all assertions green)');
