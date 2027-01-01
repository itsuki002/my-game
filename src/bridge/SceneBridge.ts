import * as THREE from 'three';
import { getBiome } from '../biomes';
import type {
  BiomeId,
  PortalAnchor,
  TacticalZone,
  WorldInteractable,
} from '../biomes/BiomeTypes';
import {
  resolveFootstepSurface,
  type FootstepSurface,
} from '../logic/AudioState';
import { canTriggerPortalTransition } from '../logic/JoystickMath';
import {
  advanceToNextAllyTurn,
  createJrpgBattle,
  executePlayerCommand,
  isSafeRestBiome,
  type JrpgBattleEvent,
  type JrpgBattleState,
  type JrpgPlayerCommand,
} from '../logic/OverworldJrpgBattle';
import {
  settleJrpgVictoryRewards,
  type JrpgVictoryRewardSummary,
} from '../logic/OverworldJrpgLoot';
import {
  BIOME_TO_OVERWORLD_ID,
  getOverworldRegion,
  isOverworldBiomeId,
  resolveOverworldPortal,
  type CardinalFacing,
} from '../logic/OverworldMap';
import {
  CHEST_FOREST_HIDDEN_ID,
  CHEST_MEADOW_ID,
  CHEST_NORTH_CITY_ALLEY_ID,
  CHEST_NORTH_CITY_STREET_ID,
  CHEST_PLATEAU_ID,
  DUNGEON_ENEMIES,
  RPG_VICTORY_GOLD,
  RpgProfileManager,
  SLUICE_DUNGEON_SIDE_CHEST_ID,
  claimDeepSimRewardsToInventory,
  computeDeepSimMaterialDrop,
  createDungeonEncounterTracker,
  createEmptyBag,
  getOverworldSpeedMultiplier,
  type ApplyTuningResult,
  type DungeonRewardClaimResult,
  type DungeonSideChestClaimResult,
  type GearActionResult,
  type MaterialBag,
  type OverworldGearId,
  type RpgActionResult,
  type RpgCharacterId,
  type RpgGearSlot,
  type RpgProfileState,
  type SkillLoadoutActionResult,
  type SluiceValveActionResult,
  type TuningRecipeId,
} from '../logic/RpgInventory';
import {
  LIBRARY_LAYOUTS,
  RoguelikeRun,
  STATION_LAYOUTS,
  type RoguelikeRunSnapshot,
} from '../logic/RoguelikeRun';
import { TacticalEngine, isBossMirrorShieldActive } from '../logic/TacticalEngine';
import {
  FOREST_ROAMING_ENEMIES,
  canTriggerRoamingEnemy,
  createForestEncounterTracker,
  findTriggeredRoamingEnemy,
  markRoamingEnemyDefeated,
  markRoamingEnemyRetreated,
  resetForestEncounterTracker,
  tickForestCooldowns,
} from '../logic/WildForestState';
import type {
  ActionFeedbackEvent,
  ActionPreview,
  AllyUnitId,
  ConsumableId,
  DifficultyLevel,
  EquipmentId,
  EquipmentSlot,
  ObserverPersonaId,
  PusherPersonaId,
  RpgBattleOptions,
  SkillType,
} from '../logic/types';
import {
  createOverworldFormationView,
  type OverworldFormationViewHandle,
  type UnitScreenAnchor,
} from '../render/OverworldFormationView';
import type { StationSceneContext } from '../render/SceneSetup';
import type { GridCell, PreviewVisual } from '../render/TacticalGrid';
import type {
  IntentVisualDesc,
  TileOverlayDesc,
  UnitVisualDesc,
} from '../render/TacticalUnitsView';
import type { OverworldWeather } from '../render/WeatherSystem';
import type { EnemyInspectData, EnemyTraitInfo } from '../ui/EnemyInspector';
import type {
  ApGainVisualEvent,
  BossBarState,
  HUDUnitItem,
  TacticalHUDState,
  WorldFloatEvent,
  WorldFloatTone,
} from '../ui/TacticalHUD';

export type SceneMode = 'EXPLORE' | 'TACTICAL';
export type AppMode = 'RPG' | 'ROGUELIKE';

export interface OverworldCombatSnapshot {
  battleId: string;
  spawnId: string;
  enemyName: string;
  state: JrpgBattleState;
  latestEvents: JrpgBattleEvent[];
  activeBuffBadges?: string[];
  victoryReward?: JrpgVictoryRewardSummary | null;
  eventSeq: number;
}

type ExplorePrompt =
  | { kind: 'portal'; portal: PortalAnchor; label: string }
  | { kind: 'anomaly'; zoneId: string; label: string }
  | { kind: 'interactable'; interactable: WorldInteractable; label: string };

export interface SceneBridgeHandle {
  getMode: () => SceneMode;
  getAppMode: () => AppMode;
  getBiomeId: () => BiomeId;
  getActiveZoneName: () => string | null;
  getRoguelikeSnapshot: () => RoguelikeRunSnapshot;
  getRpgProfile: () => RpgProfileState;
  getWeather: () => OverworldWeather;
  cycleWeather: () => OverworldWeather;
  setMode: (nextMode: SceneMode) => void;
  toggleMode: () => void;
  enterTacticalZone: (zoneId?: string) => void;
  switchBiome: (targetId: BiomeId, portalId?: string) => void;
  rotateCamera: (stepDelta: -1 | 1) => void;
  activatePortal: () => void;
  activateExplorePrompt: () => void;
  openRoguelikePrep: () => void;
  setRoguelikeDifficulty: (level: DifficultyLevel) => void;
  stepRoguelikeDifficulty: (delta: -1 | 1) => void;
  setRoguelikePusherPersona: (id: PusherPersonaId) => void;
  setRoguelikeObserverPersona: (id: ObserverPersonaId) => void;
  startRoguelikeRun: () => void;
  advanceRoguelikeNode: () => void;
  restartRoguelikeRun: () => void;
  exitRoguelikeToRpg: () => void;
  getLastDeepSimReward: () => MaterialBag | null;
  startForestEncounter: (spawnId: string) => boolean;
  submitJrpgCommand: (command: JrpgPlayerCommand) => void;
  retreatOverworldEncounter: () => void;
  closeOverworldEncounter: () => void;
  playFormationLunge: (attackerId: string, targetId: string) => void;
  playFormationHitRecoil: (unitId: string) => void;
  playFormationDefeatFade: (unitId: string) => void;
  setFormationHighlight: (unitIds: readonly string[]) => void;
  getOverworldEncounter: () => OverworldCombatSnapshot | null;
  toggleEchoSummon: () => void;
  buyConsumable: (id: ConsumableId) => RpgActionResult;
  buyEquipment: (id: EquipmentId) => RpgActionResult;
  buyOverworldGear: (gearId: OverworldGearId) => RpgActionResult;
  equipItem: (unitId: AllyUnitId, itemId: EquipmentId) => RpgActionResult;
  unequipSlot: (unitId: AllyUnitId, slot: EquipmentSlot) => RpgActionResult;
  applyTuningRecipe: (recipeId: TuningRecipeId) => ApplyTuningResult;
  equipPartyGear: (
    charId: RpgCharacterId,
    slot: RpgGearSlot,
    gearId: OverworldGearId,
  ) => GearActionResult;
  unequipPartyGear: (charId: RpgCharacterId, slot: RpgGearSlot) => GearActionResult;
  setPartySkillSlot: (
    charId: RpgCharacterId,
    slotIndex: number,
    skillId: string,
  ) => SkillLoadoutActionResult;
  openChest: (chestId: string) => RpgActionResult;
  recordNpcTalk: (npcId: string) => number;
  acceptParcelQuest: () => RpgActionResult;
  collectParcel: () => RpgActionResult;
  completeParcelQuest: () => RpgActionResult;
  inspectRustyBox: () => RpgActionResult;
  markRustyBoxNpcAsked: (npc: 'chen' | 'shopkeeper' | 'zhou') => void;
  searchTownSackPile: () => RpgActionResult;
  handOverFlourSlipToZhou: () => RpgActionResult;
  openRustyWindmillBox: () => RpgActionResult;
  unlockForestSluiceGate: () => SluiceValveActionResult;
  openDungeonBridgeValve: () => SluiceValveActionResult;
  openDungeonEastShortcutValve: () => SluiceValveActionResult;
  claimDungeonSideChest: () => DungeonSideChestClaimResult;
  claimDungeonBossReward: () => DungeonRewardClaimResult;
  setVirtualJoystickVector: (moveX: number, moveZ: number) => void;
  setModalBlocked: (blocked: boolean) => void;
  selectUnit: (unitId: string) => void;
  selectSkill: (skill: SkillType) => void;
  selectConsumable: (id: ConsumableId | null) => void;
  undo: () => void;
  reset: () => void;
  endTurn: () => void;
  clearEnemyInspect: () => void;
  onModeChange: (listener: (mode: SceneMode) => void) => () => void;
  onBiomeChange: (listener: (biomeId: BiomeId) => void) => () => void;
  onPortalPromptChange: (listener: (label: string | null) => void) => () => void;
  onFadeChange: (listener: (faded: boolean, tone?: 'dark' | 'warm') => void) => () => void;
  onHudChange: (listener: (state: TacticalHUDState) => void) => () => void;
  onToast: (listener: (message: string) => void) => () => void;
  onApGain: (listener: (info: ApGainVisualEvent) => void) => () => void;
  onWorldFloat: (listener: (ev: WorldFloatEvent) => void) => () => void;
  onEnemyInspect: (listener: (data: EnemyInspectData | null) => void) => () => void;
  onRoguelikeChange: (listener: (snapshot: RoguelikeRunSnapshot) => void) => () => void;
  onRpgProfileChange: (listener: (profile: RpgProfileState) => void) => () => void;
  onWorldInteract: (listener: (interactable: WorldInteractable) => void) => () => void;
  onOverworldEncounterChange: (
    listener: (snap: OverworldCombatSnapshot | null) => void,
  ) => () => void;
  onOverworldAnchorsChange: (
    listener: (anchors: Record<string, UnitScreenAnchor>) => void,
  ) => () => void;
  onWeatherChange: (listener: (weather: OverworldWeather) => void) => () => void;
  onAudioCue: (listener: (cue: SceneAudioCue) => void) => () => void;
  dispose: () => void;
}

export type SceneAudioCue =
  | { kind: 'footstep'; surface: FootstepSurface }
  | { kind: 'portal_transition' };

const BASE_FOV = 32;
const EXPLORE_DESKTOP_FOV = 36;
const EXPLORE_PITCH = THREE.MathUtils.degToRad(26.5);
const TACTICAL_PITCH = THREE.MathUtils.degToRad(56);
const EXPLORE_POLAR = Math.PI * 0.5 - EXPLORE_PITCH;
const TACTICAL_POLAR = Math.PI * 0.5 - TACTICAL_PITCH;

const YAW_STEP_RAD = Math.PI / 4; // 45° per step (8 fixed headings in tactical mode)
const EXPLORE_FIXED_YAW = 0; // Due south, looking toward -Z
const DEFAULT_TACTICAL_YAW_STEP_INDEX = 1; // 45° SE diagonal for Roguelike 「深层推演」
const ROTATE_DURATION = 0.32;

const TOWN_EXPLORE_BASE_DIST = 11.6;
const TOWN_EXPLORE_PORTRAIT_SCALE = 1.155;
const TOWN_EXPLORE_MIN_DIST = 9.5;
const TOWN_EXPLORE_MAX_DIST = 13.5;
const TOWN_EXPLORE_PORTRAIT_MIN_DIST = 11.0;
const TOWN_EXPLORE_PORTRAIT_MAX_DIST = 15.5;
const PORTRAIT_TOWN_MIN_HALF_WIDTH = 3.15;
const PORTRAIT_TOWN_MAX_FOV = 54;
const FOLLOW_TARGET_Y_OFFSET = 0.95;
const FOLLOW_TARGET_Z_LEAD = -1.1;

const SMALL_EXPLORE_BASE_DIST = 16.0;
const SMALL_EXPLORE_PORTRAIT_SCALE = 1.35;
const SMALL_EXPLORE_MIN_DIST = 8.0;
const SMALL_EXPLORE_MAX_DIST = 24.0;
const SMALL_EXPLORE_PORTRAIT_MIN_DIST = 9.0;
const SMALL_EXPLORE_PORTRAIT_MAX_DIST = 32.0;
const SMALL_TARGET_Y_OFFSET = 0.4;

const TACTICAL_BASE_DIST = 16.4;
const TACTICAL_PORTRAIT_SCALE = 1.35;
const TACTICAL_MIN_DIST = 9.5;
const TACTICAL_MAX_DIST = 24.0;
const TACTICAL_PORTRAIT_MIN_DIST = 10.5;
const TACTICAL_PORTRAIT_MAX_DIST = 32.0;

const TRANSITION_DURATION = 0.6;
const BIOME_FADE_MS = 350;
const TAP_THRESHOLD_PX = 14;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function offsetFromSpherical(
  yaw: number,
  pitch: number,
  dist: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const cosP = Math.cos(pitch);
  out.set(Math.sin(yaw) * cosP * dist, Math.sin(pitch) * dist, Math.cos(yaw) * cosP * dist);
  return out;
}

export function createSceneBridge(
  ctx: StationSceneContext,
  existingProfile?: RpgProfileManager,
): SceneBridgeHandle {
  // Note: Always read ctx.diorama, ctx.tacticalGrid, ctx.tacticalUnits dynamically
  // because ctx.loadBiome() and ctx.setActiveGridSpec() replace them.
  const { camera, renderer, controls, character, container } = ctx;

  const isLargeBiome = () => (ctx.currentBiome.worldWidth ?? 8) > 12;

  const getZonesForCurrentBiome = (): TacticalZone[] => {
    if (ctx.currentBiome.tacticalZones && ctx.currentBiome.tacticalZones.length > 0) {
      return ctx.currentBiome.tacticalZones;
    }
    const g = ctx.diorama.gridSpec;
    return [
      {
        id: `${ctx.currentBiome.id}-default`,
        name: '推演态',
        promptLabel: '进入推演',
        originX: g.originX,
        originZ: g.originZ,
        elevation: g.elevation ?? 0,
        cols: g.cols,
        rows: g.rows,
        cellSize: g.cellSize,
        stage: ctx.currentBiome.tacticalStage,
      },
    ];
  };

  const findNearestZone = (x: number, z: number): TacticalZone => {
    const zones = getZonesForCurrentBiome();
    let best = zones[0];
    let bestDistSq = Infinity;
    for (const zone of zones) {
      const cx = zone.originX + zone.cols * zone.cellSize * 0.5;
      const cz = zone.originZ + zone.rows * zone.cellSize * 0.5;
      const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = zone;
      }
    }
    return best;
  };

  const rpgProfile = existingProfile ?? new RpgProfileManager();
  const getRpgBattleOptions = (): RpgBattleOptions => {
    const p = rpgProfile.getState();
    return {
      loadouts: p.loadouts,
      battleBag: p.consumables,
    };
  };
  const facingToWorldDir = (facing: CardinalFacing): [number, number] => {
    if (facing === 'N') return [0, -1];
    if (facing === 'S') return [0, 1];
    if (facing === 'W') return [-1, 0];
    return [1, 0];
  };

  const getPortalsForDiorama = (): PortalAnchor[] => {
    const list =
      ctx.diorama.portals && ctx.diorama.portals.length > 0
        ? ctx.diorama.portals
        : [ctx.diorama.portal];
    return list.filter((p) => !p.isAvailable || p.isAvailable());
  };

  const getActiveOverworldEnemySpecs = () => {
    if (ctx.currentBiome.id === 'wild_forest') return FOREST_ROAMING_ENEMIES;
    if (ctx.currentBiome.id === 'sluice_dungeon') return DUNGEON_ENEMIES;
    return [];
  };

  const syncWorldInteractableVisuals = () => {
    const p = rpgProfile.getState();
    ctx.diorama.syncWorldState?.({
      chestOpened: p.openedChests.includes(CHEST_PLATEAU_ID),
      meadowChestOpened: p.openedChests.includes(CHEST_MEADOW_ID),
      northCityStreetChestOpened: p.openedChests.includes(CHEST_NORTH_CITY_STREET_ID),
      northCityAlleyChestOpened: p.openedChests.includes(CHEST_NORTH_CITY_ALLEY_ID),
      forestHiddenChestOpened: p.openedChests.includes(CHEST_FOREST_HIDDEN_ID),
      rustyBoxOpened: p.quests.rusty_box_quest.boxOpened,
      sackSlipTaken: p.quests.rusty_box_quest.slipTaken,
      parcelVisible: p.questState === 'ACCEPTED',
      forestSluiceOpened: p.sluiceDungeon.forestSluiceOpened,
      dungeonBridgeValveOpened: p.sluiceDungeon.dungeonBridgeValveOpened,
      dungeonEastShortcutOpened: p.sluiceDungeon.dungeonEastShortcutOpened,
      dungeonSideChestOpened:
        p.sluiceDungeon.dungeonSideChestOpened ||
        p.openedChests.includes(SLUICE_DUNGEON_SIDE_CHEST_ID),
      dungeonBossDefeated: p.sluiceDungeon.dungeonBossDefeated,
      dungeonRewardClaimed: p.sluiceDungeon.dungeonRewardClaimed,
    });
  };
  syncWorldInteractableVisuals();

  let activeZone: TacticalZone = getZonesForCurrentBiome()[0];
  let loadedZoneId: string | null = activeZone.id;
  const rpgEngine = new TacticalEngine(activeZone.stage, undefined, getRpgBattleOptions());
  const rogueEngine = new TacticalEngine(activeZone.stage);
  const rogueRun = new RoguelikeRun();

  let appMode: AppMode = 'RPG';
  const getEngine = () => (appMode === 'ROGUELIKE' ? rogueEngine : rpgEngine);
  let savedRpgState: { biomeId: BiomeId; heroX: number; heroZ: number } | null = null;
  let rewardTimer: number | null = null;

  let rpgProfileDirty = false;
  let isOverlayModalOpen = false;
  let activeConsumableId: ConsumableId | null = null;
  let isEchoSummonMode = false;
  let rpgVictoryRewarded = false;
  let victoryGoldGained = 0;

  let mode: SceneMode = 'EXPLORE';
  let isSwitchingBiome = false;
  let switchTimer: number | null = null;
  let isPlayingEnemyTurn = false;
  const playbackTimers: number[] = [];
  let selectedUnitId: string | null = 'ally-observer';
  let selectedSkill: SkillType = 'INSIGHT';
  let pendingTarget: GridCell | null = null;
  let hoveredCell: GridCell | null = null;
  let hoveredSince = 0;
  let inspectedEnemyId: string | null = null;
  let inspectPinned = false;
  let lastHudState: TacticalHUDState | null = null;
  let showGuide = true;
  let forcedPrompt: ExplorePrompt | null = null;
  let activePrompt: ExplorePrompt | null = null;
  let activePromptLabel: string | null = null;
  let forestTracker =
    ctx.currentBiome.id === 'sluice_dungeon'
      ? createDungeonEncounterTracker(rpgProfile.getState().sluiceDungeon.dungeonBossDefeated)
      : createForestEncounterTracker();
  let activeEncounter: OverworldCombatSnapshot | null = null;
  let formationView: OverworldFormationViewHandle | null = null;
  let preCombatExploreDist: number | null = null;
  let deepSimRunSeq = 0;
  let currentDeepSimRunId: string | null = null;
  let lastDeepSimReward: MaterialBag | null = null;

  const modeListeners = new Set<(mode: SceneMode) => void>();
  const biomeListeners = new Set<(biomeId: BiomeId) => void>();
  const portalListeners = new Set<(label: string | null) => void>();
  const fadeListeners = new Set<(faded: boolean, tone?: 'dark' | 'warm') => void>();
  const hudListeners = new Set<(state: TacticalHUDState) => void>();
  const toastListeners = new Set<(message: string) => void>();
  const apGainListeners = new Set<(info: ApGainVisualEvent) => void>();
  const worldFloatListeners = new Set<(ev: WorldFloatEvent) => void>();
  const inspectListeners = new Set<(data: EnemyInspectData | null) => void>();
  const roguelikeListeners = new Set<(snapshot: RoguelikeRunSnapshot) => void>();
  const rpgProfileListeners = new Set<(profile: RpgProfileState) => void>();
  const worldInteractListeners = new Set<(interactable: WorldInteractable) => void>();
  const overworldEncounterListeners = new Set<(snap: OverworldCombatSnapshot | null) => void>();
  const overworldAnchorListeners = new Set<
    (anchors: Record<string, UnitScreenAnchor>) => void
  >();
  const weatherListeners = new Set<(weather: OverworldWeather) => void>();
  const audioCueListeners = new Set<(cue: SceneAudioCue) => void>();

  character.setFootstepListener(() => {
    const surface = resolveFootstepSurface(ctx.currentBiome.id);
    for (const cb of audioCueListeners) {
      cb({ kind: 'footstep', surface });
    }
  });
  const projVec = new THREE.Vector3();

  const emitOverworldAnchors = (anchors: Record<string, UnitScreenAnchor>) => {
    for (const cb of overworldAnchorListeners) cb(anchors);
  };

  const syncRoamingEnemyVisuals = () => {
    const anchors = ctx.diorama.roamingEnemies;
    if (!anchors) return;
    for (const anchor of anchors) {
      if (activeEncounter && anchor.spawnId === activeEncounter.spawnId) {
        anchor.setRuntimeVisual({ defeated: true, cooldownRemainingSec: 0 });
        continue;
      }
      const runtime = forestTracker[anchor.spawnId];
      if (!runtime) continue;
      anchor.setRuntimeVisual(runtime);
    }
  };

  const disposeFormationView = () => {
    if (formationView) {
      ctx.scene.remove(formationView.group);
      formationView.dispose();
      formationView = null;
      emitOverworldAnchors({});
    }
    character.group.visible = mode === 'EXPLORE';
    controls.enabled = !transition && !isSwitchingBiome;
    syncRoamingEnemyVisuals();
  };

  const emitOverworldEncounter = () => {
    const snap = activeEncounter;
    for (const cb of overworldEncounterListeners) cb(snap);
  };

  const mintDeepSimRunId = () => {
    deepSimRunSeq += 1;
    currentDeepSimRunId = `deepsim_${Date.now().toString(36)}_${deepSimRunSeq}`;
    lastDeepSimReward = null;
  };

  const syncOverworldWalkSpeed = () => {
    const inOverworldExplore =
      appMode === 'RPG' && mode === 'EXPLORE' && isOverworldBiomeId(ctx.currentBiome.id);
    character.setSpeedMultiplier(
      inOverworldExplore ? getOverworldSpeedMultiplier(rpgProfile.getState()) : 1.0,
    );
  };

  const emitRpgProfile = () => {
    syncWorldInteractableVisuals();
    syncOverworldWalkSpeed();
    const p = rpgProfile.getState();
    for (const cb of rpgProfileListeners) cb(p);
  };

  const emitRoguelike = () => {
    const snap = rogueRun.getSnapshot();
    for (const cb of roguelikeListeners) cb(snap);
  };

  const settleDeepSimMaterialsIfNeeded = () => {
    if (!currentDeepSimRunId) return;
    const snap = rogueRun.getSnapshot();
    const bossCleared = snap.phase === 'ENDING';
    const depthReached = bossCleared
      ? snap.totalNodes
      : snap.phase === 'TRANSITION'
        ? snap.nodeIndex + 1
        : snap.nodeIndex;
    if (depthReached <= 0 && !bossCleared) return;

    const drop = computeDeepSimMaterialDrop({
      depthReached,
      difficultyLevel: snap.difficulty,
      bossCleared,
    });
    const res = claimDeepSimRewardsToInventory(rpgProfile, currentDeepSimRunId, drop);
    if (res.ok) {
      lastDeepSimReward = res.appliedDrop;
      emitRpgProfile();
    }
  };

  const clearRewardTimer = () => {
    if (rewardTimer !== null) {
      window.clearTimeout(rewardTimer);
      rewardTimer = null;
    }
  };

  let longPressTimer: number | null = null;
  let longPressPointerId: number | null = null;
  let longPressTriggered = false;
  let longPressStartX = 0;
  let longPressStartY = 0;
  let swallowNextClickUntil = 0;

  const cancelLongPress = (resetTriggered = false) => {
    if (longPressTimer !== null) {
      window.clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    longPressPointerId = null;
    if (resetTriggered) {
      longPressTriggered = false;
    }
  };

  const clearPlaybackTimers = () => {
    cancelLongPress(true);
    while (playbackTimers.length > 0) {
      const id = playbackTimers.pop();
      if (id !== undefined) window.clearTimeout(id);
    }
    isPlayingEnemyTurn = false;
  };

  const emitToast = (message: string) => {
    for (const cb of toastListeners) cb(message);
  };

  const projectCellToScreen = (
    col: number,
    row: number,
    yOffset = 0.9,
  ): { x: number; y: number } | null => {
    const world = ctx.tacticalGrid.cellToWorld(col, row);
    projVec.set(world.x, world.y + yOffset, world.z).project(camera);
    if (projVec.z < -1 || projVec.z > 1) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (projVec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-projVec.y * 0.5 + 0.5) * rect.height,
    };
  };

  const emitApGain = (amount: number, col?: number, row?: number) => {
    if (amount <= 0) return;
    const screen =
      col !== undefined && row !== undefined ? projectCellToScreen(col, row, 0.9) : null;
    const info: ApGainVisualEvent = {
      amount,
      screenX: screen?.x,
      screenY: screen?.y,
    };
    for (const cb of apGainListeners) cb(info);
  };

  const emitWorldFloat = (
    text: string,
    col: number,
    row: number,
    tone: WorldFloatTone,
    yPixelOffset = 0,
  ) => {
    const screen = projectCellToScreen(col, row, 0.98);
    if (!screen) return;
    const ev: WorldFloatEvent = {
      text,
      screenX: screen.x,
      screenY: screen.y + yPixelOffset,
      tone,
    };
    for (const cb of worldFloatListeners) cb(ev);
  };

  const buildEnemyInspectData = (unitId: string): EnemyInspectData | null => {
    const state = getEngine().getState();
    const unit = state.units.find((u) => u.id === unitId && u.team === 'ENEMY');
    if (!unit) return null;

    const traits: EnemyTraitInfo[] = [];
    if (unit.role === 'BOSS_MIRROR') {
      const phase = unit.bossPhase ?? 1;
      if (phase === 1) {
        const shieldUp = isBossMirrorShieldActive(state, unit);
        traits.push({
          label: shieldUp ? '双翼镜盾 · 激活' : '双翼镜盾 · 已碎',
          tone: 'shield',
          desc: shieldUp
            ? '场上尚有裂隙/幻像时，非互撞直接伤害 -1；拆穿全部幻觉或互撞可震碎镜盾。'
            : '本回合镜盾已碎裂，可造成全额直接伤害。',
        });
      } else {
        traits.push({
          label: '裂镜失稳',
          tone: 'boss',
          desc: '已失去稳固与镜盾，可被直接推撞或牵引，HP ≤ 3 后转入二阶段。',
        });
      }
    }
    if (unit.anchored) {
      traits.push({
        label: '稳固',
        tone: 'anchor',
        desc: '免疫直接推撞击退，需用「识破」或单位互撞破除。',
      });
    }
    if (unit.unfocused) {
      traits.push({
        label: '失焦易伤',
        tone: 'unfocus',
        desc: '下次受到任意伤害额外 +1。',
      });
    }
    if (unit.skipNextTurn) {
      traits.push({
        label: '错焦眩晕',
        tone: 'unfocus',
        desc: '受《错焦折射》友军误伤影响，失去稳固且下回合跳过行动。',
      });
    }

    const intent = state.intents.find((it) => it.enemyId === unit.id);
    // Keep PHANTOM_ENEMY strictly disguised as REAL_ENEMY (never spoil真伪)
    let displayName = unit.name;
    if (unit.role === 'PHANTOM_ENEMY' || unit.role === 'REAL_ENEMY') {
      displayName = '徘徊空风衣';
    }

    let intentTitle = unit.skipNextTurn ? '跳过行动' : '待机观察';
    let intentSummary = unit.skipNextTurn
      ? '受《错焦折射》影响，本回合跳过全部行动'
      : '本回合无直接攻击动作';
    let intentTone: EnemyInspectData['intentTone'] = 'idle';

    if (intent) {
      if (intent.kind === 'BOSS_CROSS_RAY') {
        intentTitle = '十字镜光';
        intentSummary = `十字折射光束（遇掩体/烟雾/首单位停止）· 伤害 ${intent.damage} · 命中每向首个单位`;
        intentTone = 'boss';
      } else if (intent.kind === 'BOSS_SWAP_RAY') {
        intentTitle = intent.swapTargetId ? '镜影换位' : '残镜光束';
        intentSummary = intent.swapTargetId
          ? `与幻像换位并折射单轴光束（伤害 ${intent.damage}）· 拆穿幻像可阻断换位`
          : `原地折射单轴光束（遇掩体/烟雾/首单位停止）· 伤害 ${intent.damage}`;
        intentTone = 'boss';
      } else if (intent.kind === 'SNIPER_RAY') {
        intentTitle = '失焦光柱';
        intentSummary = `直线失焦光柱（无视掩体）· 伤害 ${intent.damage} · 命中路径首个单位`;
        intentTone = 'sniper';
      } else if (intent.kind === 'REPOSITION') {
        if (unit.role === 'SNIPER_ENEMY') {
          intentTitle = '调整机位';
          intentSummary = '调整机位 · 移动 1 格寻找射界';
          intentTone = 'idle';
        } else {
          intentTitle = '调整站位';
          intentSummary = '调整站位 · 向中路移动 1 格寻找空地';
          intentTone = 'weaver';
        }
      } else if (intent.kind === 'WEAVER_RIFT' || intent.kind === 'WEAVER_PHANTOM') {
        intentTitle = intent.kind === 'WEAVER_RIFT' ? '滴落裂隙' : '映出风衣';
        intentSummary = '在预告空地滴落拟态裂隙 / 映出徘徊空风衣';
        intentTone = 'weaver';
      } else if (unit.role === 'ANCHOR_ENEMY') {
        intentTitle = '沉重撞击';
        intentSummary = `移动 1 格并沉重撞击 · 伤害 ${intent.damage}`;
        intentTone = 'attack';
      } else {
        intentTitle = '近战触碰';
        intentSummary = `移动 ${Math.max(1, intent.movePath.length)} 格并近战触碰 · 伤害 ${intent.damage}`;
        intentTone = 'attack';
      }
    }

    return {
      unitId: unit.id,
      name: displayName,
      hp: unit.hp,
      maxHp: unit.maxHp,
      traits,
      intentTitle,
      intentSummary,
      intentTone,
    };
  };

  const setInspectedEnemy = (enemyId: string | null, pinned = false) => {
    if (!enemyId) {
      if (inspectedEnemyId === null && !inspectPinned) return;
      inspectedEnemyId = null;
      inspectPinned = false;
      for (const cb of inspectListeners) cb(null);
      return;
    }
    const data = buildEnemyInspectData(enemyId);
    if (!data) {
      setInspectedEnemy(null);
      return;
    }
    inspectedEnemyId = enemyId;
    inspectPinned = pinned;
    for (const cb of inspectListeners) cb(data);
  };

  const setExplorePrompt = (prompt: ExplorePrompt | null) => {
    activePrompt = prompt;
    const label = prompt ? prompt.label : null;
    if (activePromptLabel === label) return;
    activePromptLabel = label;
    for (const cb of portalListeners) cb(label);
  };

  const isExploreRotationLocked = () => appMode === 'RPG' && mode === 'EXPLORE';

  let yawStepIndex = 0;
  let currentYaw = EXPLORE_FIXED_YAW;
  let yawAnim: {
    startYaw: number;
    endYaw: number;
    age: number;
    duration: number;
  } | null = null;

  let savedExploreDist = isLargeBiome() ? TOWN_EXPLORE_BASE_DIST : SMALL_EXPLORE_BASE_DIST;
  let savedTacticalDist = TACTICAL_BASE_DIST;

  const tmpOffset = new THREE.Vector3();

  interface ModeCameraParams {
    pitch: number;
    polar: number;
    scale: number;
    minDist: number;
    maxDist: number;
    baseFov: number;
    minHalfWidth: number;
    maxFov: number;
  }

  const getModeCameraParams = (targetMode: SceneMode, isPortrait: boolean): ModeCameraParams => {
    if (targetMode === 'TACTICAL') {
      return {
        pitch: TACTICAL_PITCH,
        polar: TACTICAL_POLAR,
        scale: isPortrait ? TACTICAL_PORTRAIT_SCALE : 1.0,
        minDist: isPortrait ? TACTICAL_PORTRAIT_MIN_DIST : TACTICAL_MIN_DIST,
        maxDist: isPortrait ? TACTICAL_PORTRAIT_MAX_DIST : TACTICAL_MAX_DIST,
        baseFov: BASE_FOV,
        minHalfWidth: 6.45,
        maxFov: 68,
      };
    }
    if (isLargeBiome()) {
      return {
        pitch: EXPLORE_PITCH,
        polar: EXPLORE_POLAR,
        scale: isPortrait ? TOWN_EXPLORE_PORTRAIT_SCALE : 1.0,
        minDist: isPortrait ? TOWN_EXPLORE_PORTRAIT_MIN_DIST : TOWN_EXPLORE_MIN_DIST,
        maxDist: isPortrait ? TOWN_EXPLORE_PORTRAIT_MAX_DIST : TOWN_EXPLORE_MAX_DIST,
        baseFov: EXPLORE_DESKTOP_FOV,
        minHalfWidth: PORTRAIT_TOWN_MIN_HALF_WIDTH,
        maxFov: PORTRAIT_TOWN_MAX_FOV,
      };
    }
    return {
      pitch: EXPLORE_PITCH,
      polar: EXPLORE_POLAR,
      scale: isPortrait ? SMALL_EXPLORE_PORTRAIT_SCALE : 1.0,
      minDist: isPortrait ? SMALL_EXPLORE_PORTRAIT_MIN_DIST : SMALL_EXPLORE_MIN_DIST,
      maxDist: isPortrait ? SMALL_EXPLORE_PORTRAIT_MAX_DIST : SMALL_EXPLORE_MAX_DIST,
      baseFov: BASE_FOV,
      minHalfWidth: 6.6,
      maxFov: 68,
    };
  };

  const computeFov = (dist: number, aspect: number, isPortrait: boolean, params: ModeCameraParams): number => {
    if (!isPortrait) return params.baseFov;
    const neededFov = THREE.MathUtils.radToDeg(
      2 * Math.atan(params.minHalfWidth / Math.max(dist * aspect, 0.1)),
    );
    return THREE.MathUtils.clamp(neededFov, params.baseFov, params.maxFov);
  };

  const computeExploreClampBounds = (
    dist: number,
    aspect: number,
    isPortrait: boolean,
    params: ModeCameraParams,
    targetY: number,
  ): { maxX: number; minZ: number; maxZ: number } => {
    const fov = computeFov(dist, aspect, isPortrait, params);
    const halfFovV = THREE.MathUtils.degToRad(fov) * 0.5;
    const halfW = dist * Math.tan(halfFovV) * aspect;
    const bounds = ctx.diorama.platformBounds;
    const isMeadow = ctx.currentBiome.id === 'meadow';
    const southFloorLimit = bounds.platformEdgeZ + (isMeadow ? 0.15 : 0.3);
    const heightAboveFloor = isMeadow ? FOLLOW_TARGET_Y_OFFSET : targetY;
    const maxZ =
      southFloorLimit -
      dist * Math.cos(params.pitch) +
      (heightAboveFloor + dist * Math.sin(params.pitch)) / Math.tan(params.pitch + halfFovV);
    const minZ = Math.min(bounds.minZ + (isMeadow ? 3.0 : 3.2), maxZ);
    const worldHalfX = (ctx.currentBiome.worldWidth ?? 26) * 0.5;
    const maxX = Math.max(0, worldHalfX + (isMeadow ? 1.4 : 0.6) - halfW);
    return { maxX, minZ, maxZ };
  };

  const clampExploreTarget = (
    target: THREE.Vector3,
    dist: number,
    aspect: number,
    isPortrait: boolean,
    params: ModeCameraParams,
  ): THREE.Vector3 => {
    if (!isLargeBiome()) return target;
    const { maxX, minZ, maxZ } = computeExploreClampBounds(
      dist,
      aspect,
      isPortrait,
      params,
      target.y,
    );
    target.x = THREE.MathUtils.clamp(target.x, -maxX, maxX);
    target.z = THREE.MathUtils.clamp(target.z, minZ, maxZ);
    return target;
  };

  const getExploreTarget = (
    dist: number,
    aspect: number,
    isPortrait: boolean,
    params: ModeCameraParams,
    out: THREE.Vector3,
  ): THREE.Vector3 => {
    const heroPos = character.getPosition();
    if (isLargeBiome()) {
      out.set(heroPos.x, heroPos.y + FOLLOW_TARGET_Y_OFFSET, heroPos.z + FOLLOW_TARGET_Z_LEAD);
      return clampExploreTarget(out, dist, aspect, isPortrait, params);
    }
    return out.set(heroPos.x * 0.35, heroPos.y + SMALL_TARGET_Y_OFFSET, heroPos.z * 0.35);
  };

  const applyAzimuthLock = () => {
    const locked = isExploreRotationLocked();
    controls.minAzimuthAngle = locked ? EXPLORE_FIXED_YAW : -Infinity;
    controls.maxAzimuthAngle = locked ? EXPLORE_FIXED_YAW : Infinity;
  };

  interface CameraPose {
    target: THREE.Vector3;
    position: THREE.Vector3;
    pitch: number;
    polar: number;
    dist: number;
    fov: number;
    minDistance: number;
    maxDistance: number;
  }

  const computePresetPose = (
    targetMode: SceneMode,
    w: number,
    h: number,
    zoneOverride?: TacticalZone,
  ): CameraPose => {
    const aspect = Math.max(w / Math.max(h, 1), 0.1);
    const isPortrait = aspect < 1;
    const params = getModeCameraParams(targetMode, isPortrait);

    let target: THREE.Vector3;
    let baseDist: number;
    if (targetMode === 'EXPLORE') {
      baseDist = savedExploreDist;
      const distPreview = THREE.MathUtils.clamp(
        baseDist * params.scale,
        params.minDist,
        params.maxDist,
      );
      target = getExploreTarget(distPreview, aspect, isPortrait, params, new THREE.Vector3());
    } else {
      const z = zoneOverride ?? activeZone;
      const cx = z.originX + z.cols * z.cellSize * 0.5;
      const cz = z.originZ + z.rows * z.cellSize * 0.5;
      target = new THREE.Vector3(cx, z.elevation - 0.35, cz + 0.2);
      baseDist = savedTacticalDist;
    }

    const dist = THREE.MathUtils.clamp(baseDist * params.scale, params.minDist, params.maxDist);
    const offset = offsetFromSpherical(currentYaw, params.pitch, dist, new THREE.Vector3());
    const fov = computeFov(dist, aspect, isPortrait, params);

    return {
      target,
      position: target.clone().add(offset),
      pitch: params.pitch,
      polar: params.polar,
      dist,
      fov,
      minDistance: params.minDist,
      maxDistance: params.maxDist,
    };
  };

  const applyPoseImmediate = (pose: CameraPose, aspect: number) => {
    controls.target.copy(pose.target);
    camera.position.copy(pose.position);
    camera.fov = pose.fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    controls.minPolarAngle = pose.polar;
    controls.maxPolarAngle = pose.polar;
    controls.minDistance = pose.minDistance;
    controls.maxDistance = pose.maxDistance;
    applyAzimuthLock();
    controls.update();
  };

  const rotateCamera = (stepDelta: -1 | 1) => {
    if (isSwitchingBiome || isExploreRotationLocked()) return;
    yawStepIndex += stepDelta;
    const targetYaw = yawStepIndex * YAW_STEP_RAD;
    yawAnim = {
      startYaw: currentYaw,
      endYaw: targetYaw,
      age: 0,
      duration: ROTATE_DURATION,
    };
  };

  // Snap camera cleanly onto the fixed due-south slight-top-down pose on initial mount
  {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const aspect = Math.max(w / Math.max(h, 1), 0.1);
    const initPose = computePresetPose('EXPLORE', w, h);
    applyPoseImmediate(initPose, aspect);
    if (isOverworldBiomeId(ctx.currentBiome.id)) {
      const def = getOverworldRegion(BIOME_TO_OVERWORLD_ID[ctx.currentBiome.id]);
      const [fx, fz] = facingToWorldDir(def.defaultSpawn.facing);
      character.setFacingWorldDir(fx, fz, camera);
    }
    ctx.setCutoutEnabled(true);
  }

  let portalPushAnim: {
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startDist: number;
    endDist: number;
    pitch: number;
    age: number;
    duration: number;
  } | null = null;

  let transition: {
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startPitch: number;
    endPitch: number;
    startYaw: number;
    endYaw: number;
    startDist: number;
    endDist: number;
    startFov: number;
    endFov: number;
    endPolar: number;
    endMinDistance: number;
    endMaxDistance: number;
    age: number;
    duration: number;
  } | null = null;

  const canUnitUseSkill = (unitId: string, skill: SkillType): boolean => {
    const engine = getEngine();
    const state = engine.getState();
    if (state.status !== 'PLAYING') return false;
    const unit = state.units.find((u) => u.id === unitId && u.team === 'ALLY');
    if (!unit) return false;
    if (skill === 'MOVE') return engine.getMovesLeft(unit.id) > 0;
    if (skill === 'PUSH' || skill === 'PULL') {
      return state.ap >= engine.getDisplacementApCost() && engine.getSkillUsesLeft(unit.id) > 0;
    }
    return (
      engine.getSkillUsesLeft(unit.id) > 0 &&
      (state.ap >= engine.getInsightRealApCost() ||
        engine.getValidTargets(unit.id, 'INSIGHT').length > 0)
    );
  };

  const ensureValidSelection = () => {
    const engine = getEngine();
    const state = engine.getState();
    const allies = state.units.filter((u) => u.team === 'ALLY');
    if (allies.length === 0) {
      selectedUnitId = null;
      return;
    }

    let current = allies.find((u) => u.id === selectedUnitId);
    if (!current) {
      current = allies[0];
      selectedUnitId = current.id;
    }

    const skills = engine.getSkillsForUnit(current.id);
    if (!skills.includes(selectedSkill) || !canUnitUseSkill(current.id, selectedSkill)) {
      const preferred: SkillType[] =
        current.role === 'OBSERVER' ? ['INSIGHT', 'MOVE'] : ['PUSH', 'PULL', 'MOVE'];
      const next = preferred.find((sk) => skills.includes(sk) && canUnitUseSkill(current!.id, sk));
      selectedSkill = next ?? skills[0] ?? 'MOVE';
    }
  };

  const buildPreviewVisual = (preview: ActionPreview | null): PreviewVisual | null => {
    if (!preview) return null;
    if (preview.echoSummon) {
      return {
        kind: 'ECHO',
        targetCell: { col: preview.targetX, row: preview.targetY },
      };
    }
    if (preview.consumableId) {
      return {
        kind: 'ITEM',
        targetCell: { col: preview.targetX, row: preview.targetY },
      };
    }
    if (!selectedUnitId) return null;
    const state = getEngine().getState();
    const actor = state.units.find((u) => u.id === selectedUnitId);

    const friendlyFireHighlight = preview.friendlyFire
      ? {
          victimCell: {
            col: preview.friendlyFire.victimX,
            row: preview.friendlyFire.victimY,
          },
          rayFromCell:
            preview.friendlyFire.rayFromX !== undefined &&
            preview.friendlyFire.rayFromY !== undefined
              ? {
                  col: preview.friendlyFire.rayFromX,
                  row: preview.friendlyFire.rayFromY,
                }
              : undefined,
        }
      : undefined;

    if (preview.skill === 'MOVE' && preview.movePath && actor) {
      return {
        kind: 'MOVE',
        targetCell: { col: preview.targetX, row: preview.targetY },
        movePath: [
          { col: actor.x, row: actor.y },
          ...preview.movePath.map((p) => ({ col: p.x, row: p.y })),
        ],
        friendlyFireHighlight,
      };
    }
    if ((preview.skill === 'PUSH' || preview.skill === 'PULL') && preview.pushResult) {
      const pr = preview.pushResult;
      if (pr.grappleLeap && actor && pr.actorMoveToX !== undefined && pr.actorMoveToY !== undefined) {
        return {
          kind: 'PULL',
          targetCell: { col: preview.targetX, row: preview.targetY },
          pushArrow: {
            fromCell: { col: actor.x, row: actor.y },
            toCell: { col: pr.actorMoveToX, row: pr.actorMoveToY },
            collided: false,
            isGrapple: true,
          },
          friendlyFireHighlight,
        };
      }
      const toCol =
        pr.collided || pr.blockedNoDamage ? pr.knockbackX + pr.dx : pr.knockbackX;
      const toRow =
        pr.collided || pr.blockedNoDamage ? pr.knockbackY + pr.dy : pr.knockbackY;
      return {
        kind: preview.skill,
        targetCell: { col: preview.targetX, row: preview.targetY },
        pushArrow: {
          fromCell: { col: preview.targetX, row: preview.targetY },
          toCell: { col: toCol, row: toRow },
          collided: pr.collided,
          blockedNoDamage: pr.blockedNoDamage,
          immuneAnchored: pr.immuneToKnockback,
        },
        recoilArrow:
          actor &&
          pr.recoilX !== undefined &&
          pr.recoilY !== undefined &&
          !pr.recoilBlocked
            ? {
                fromCell: { col: actor.x, row: actor.y },
                toCell: { col: pr.recoilX, row: pr.recoilY },
              }
            : undefined,
        friendlyFireHighlight,
      };
    }
    if (preview.skill === 'INSIGHT') {
      return {
        kind: 'INSIGHT',
        targetCell: { col: preview.targetX, row: preview.targetY },
        astralPullArrow:
          preview.astralPullFrom && preview.astralPullTo
            ? {
                fromCell: {
                  col: preview.astralPullFrom.x,
                  row: preview.astralPullFrom.y,
                },
                toCell: {
                  col: preview.astralPullTo.x,
                  row: preview.astralPullTo.y,
                },
              }
            : undefined,
        friendlyFireHighlight,
      };
    }
    return null;
  };

  const syncTacticalVisuals = (snapObserver = false) => {
    const engine = getEngine();
    const { tacticalGrid, tacticalUnits, currentBiome } = ctx;
    const state = engine.getState();
    const hidePhantomTell = engine.arePhantomTellsHidden();
    ensureValidSelection();

    const observer = state.units.find((u) => u.role === 'OBSERVER' && !u.isEcho);
    character.group.visible = mode !== 'TACTICAL' || Boolean(observer);
    if (observer && mode === 'TACTICAL') {
      const obsWorld = tacticalGrid.cellToWorld(observer.x, observer.y);
      if (snapObserver) {
        character.snapTo(obsWorld.x, obsWorld.z, 0.28);
      }
      character.setDimmed(
        engine.getMovesLeft(observer.id) <= 0 && engine.getSkillUsesLeft(observer.id) <= 0,
      );
    } else {
      character.setDimmed(false);
    }

    const activePusherPersona: PusherPersonaId =
      appMode === 'ROGUELIKE' ? rogueRun.getSnapshot().pusherPersona : 'DEFAULT';
    const activeObserverPersona: ObserverPersonaId =
      appMode === 'ROGUELIKE' ? rogueRun.getSnapshot().observerPersona : 'DEFAULT';
    const echoStatus =
      state.status === 'PLAYING'
        ? engine.getEchoSummonStatus()
        : { visible: false, canSummon: false, targets: [] as Array<{ x: number; y: number }> };
    if (isEchoSummonMode && !echoStatus.canSummon) {
      isEchoSummonMode = false;
    }

    const incomingDmg = state.status === 'PLAYING' ? engine.getIncomingDamageMap() : {};
    const unitDescs: UnitVisualDesc[] = state.units.map((u) => {
      const mLeft = u.team === 'ALLY' ? engine.getMovesLeft(u.id) : 0;
      const sLeft = u.team === 'ALLY' ? engine.getSkillUsesLeft(u.id) : 0;
      return {
        id: u.id,
        team: u.team,
        role: u.role,
        persona: u.role === 'PUSHER' ? activePusherPersona : 'DEFAULT',
        observerPersona: u.role === 'OBSERVER' ? activeObserverPersona : 'DEFAULT',
        isEcho: Boolean(u.isEcho),
        col: u.x,
        row: u.y,
        hp: u.hp,
        maxHp: u.maxHp,
        isPhantom: u.isPhantom,
        hidePhantomTell: u.isPhantom && hidePhantomTell,
        anchored: Boolean(u.anchored),
        unfocused: Boolean(u.unfocused),
        dimmed: u.team === 'ALLY' && mLeft <= 0 && sLeft <= 0,
        selected:
          u.id === selectedUnitId &&
          state.status === 'PLAYING' &&
          !isPlayingEnemyTurn &&
          !activeConsumableId &&
          !isEchoSummonMode,
        hasMoved: u.hasMoved,
        hasActed: u.hasActed,
        movesLeft: mLeft,
        skillUsesLeft: sLeft,
        incomingDamage: u.team === 'ALLY' ? (incomingDmg[u.id] ?? 0) : 0,
        bossPhase: u.role === 'BOSS_MIRROR' ? (u.bossPhase ?? 1) : undefined,
        mirrorShieldActive:
          u.role === 'BOSS_MIRROR' ? isBossMirrorShieldActive(state, u) : false,
      };
    });

    const intentDescs: IntentVisualDesc[] = [];
    for (const it of state.intents) {
      const enemy = state.units.find((u) => u.id === it.enemyId);
      if (!enemy) continue;
      let hitsEnemy = false;
      if (it.kind === 'BOSS_CROSS_RAY') {
        const branches = (it.crossRays ?? []).map((b) => {
          const hitU = b.hitUnitId
            ? state.units.find((u) => u.id === b.hitUnitId)
            : undefined;
          const bHitsEnemy = Boolean(hitU && hitU.team === 'ENEMY' && hitU.id !== enemy.id);
          return {
            fromCol: enemy.x,
            fromRow: enemy.y,
            rayPath: b.rayPath.map((p) => ({ col: p.x, row: p.y })),
            targetCol: b.targetX,
            targetRow: b.targetY,
            hitsEnemy: bHitsEnemy,
            hasHitTarget: Boolean(b.hitUnitId),
          };
        });
        hitsEnemy = branches.some((b) => b.hitsEnemy);
        intentDescs.push({
          enemyId: it.enemyId,
          kind: it.kind,
          fromCol: enemy.x,
          fromRow: enemy.y,
          movePath: [],
          targetCol: enemy.x,
          targetRow: enemy.y,
          crossRays: branches,
          hitsEnemy,
          hasHitTarget: branches.some((b) => b.hasHitTarget),
        });
        continue;
      }
      if (it.kind === 'BOSS_SWAP_RAY') {
        const swapTarget = it.swapTargetId
          ? state.units.find((u) => u.hp > 0 && u.id === it.swapTargetId)
          : undefined;
        const hitU = it.hitUnitId
          ? state.units.find((u) => u.id === it.hitUnitId)
          : undefined;
        hitsEnemy = Boolean(hitU && hitU.team === 'ENEMY' && hitU.id !== enemy.id);
        intentDescs.push({
          enemyId: it.enemyId,
          kind: it.kind,
          fromCol: enemy.x,
          fromRow: enemy.y,
          fireFromCol: it.attackFromX,
          fireFromRow: it.attackFromY,
          movePath: [],
          targetCol: it.targetX,
          targetRow: it.targetY,
          rayPath: it.rayPath?.map((p) => ({ col: p.x, row: p.y })),
          swapLink: swapTarget
            ? {
                fromCol: enemy.x,
                fromRow: enemy.y,
                toCol: swapTarget.x,
                toRow: swapTarget.y,
              }
            : undefined,
          hitsEnemy,
          hasHitTarget: Boolean(it.hitUnitId),
        });
        continue;
      }
      if (it.kind === 'SNIPER_RAY' && it.hitUnitId) {
        const hitU = state.units.find((u) => u.id === it.hitUnitId);
        hitsEnemy = Boolean(hitU && hitU.team === 'ENEMY' && hitU.id !== enemy.id);
      } else if (it.kind === 'MELEE') {
        const hitU = state.units.find(
          (u) => u.id !== enemy.id && u.x === it.targetX && u.y === it.targetY,
        );
        hitsEnemy = Boolean(hitU && hitU.team === 'ENEMY');
      }
      intentDescs.push({
        enemyId: it.enemyId,
        kind: it.kind,
        fromCol: enemy.x,
        fromRow: enemy.y,
        movePath: it.movePath.map((p) => ({ col: p.x, row: p.y })),
        targetCol: it.targetX,
        targetRow: it.targetY,
        rayPath: it.rayPath?.map((p) => ({ col: p.x, row: p.y })),
        hitsEnemy,
        hasHitTarget: Boolean(it.hitUnitId),
      });
    }

    const tileDescs: TileOverlayDesc[] = [];
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const t = state.grid[y][x];
        if (t === 'FAKE_RIFT' || t === 'LUCID_BRIDGE') {
          tileDescs.push({ col: x, row: y, kind: t });
        }
      }
    }
    if (appMode === 'ROGUELIKE') {
      const curNode = rogueRun.getCurrentNode();
      if (curNode?.layoutId) {
        const layout = [...STATION_LAYOUTS, ...LIBRARY_LAYOUTS].find(
          (l) => l.id === curNode.layoutId,
        );
        if (layout) {
          for (const [cx, cy] of layout.extraCover) {
            if (state.grid[cy]?.[cx] === 'OBSTACLE') {
              tileDescs.push({ col: cx, row: cy, kind: 'COVER' });
            }
          }
        }
      }
    }
    for (const s of state.smokeTiles) {
      tileDescs.push({ col: s.x, row: s.y, kind: 'SMOKE' });
    }
    for (const sp of state.springTiles) {
      tileDescs.push({ col: sp.x, row: sp.y, kind: 'SPRING' });
    }

    tacticalUnits.setPlayerTurnActive(!isPlayingEnemyTurn && state.status === 'PLAYING');
    tacticalUnits.syncState(unitDescs, intentDescs, tileDescs);
    ctx.requestShadowUpdate();

    if (appMode === 'RPG' && activeConsumableId && !rpgEngine.canUseConsumable(activeConsumableId)) {
      activeConsumableId = null;
    }

    if (mode === 'TACTICAL' && state.status === 'PLAYING') {
      if (isEchoSummonMode) {
        tacticalGrid.setValidTargets(
          echoStatus.targets.map((p) => ({ col: p.x, row: p.y })),
          'ECHO',
        );
      } else if (appMode === 'RPG' && activeConsumableId) {
        const valid = rpgEngine.getValidConsumableTargets(activeConsumableId);
        tacticalGrid.setValidTargets(
          valid.map((p) => ({ col: p.x, row: p.y })),
          'ITEM',
        );
      } else if (selectedUnitId) {
        const valid = engine.getValidTargets(selectedUnitId, selectedSkill);
        tacticalGrid.setValidTargets(
          valid.map((p) => ({ col: p.x, row: p.y })),
          selectedSkill,
        );
      } else {
        tacticalGrid.clearValidTargets();
      }
    } else {
      tacticalGrid.clearValidTargets();
    }

    let previewObj: ActionPreview | null = null;
    if (mode === 'TACTICAL' && pendingTarget && state.status === 'PLAYING') {
      if (isEchoSummonMode) {
        previewObj = engine.previewEchoSummon(pendingTarget.col, pendingTarget.row);
      } else if (appMode === 'RPG' && activeConsumableId) {
        previewObj = rpgEngine.previewConsumable(
          activeConsumableId,
          pendingTarget.col,
          pendingTarget.row,
        );
      } else if (selectedUnitId) {
        previewObj = engine.previewAction(
          selectedUnitId,
          selectedSkill,
          pendingTarget.col,
          pendingTarget.row,
        );
      }
      if (!previewObj) {
        pendingTarget = null;
      }
    }
    tacticalGrid.setActionPreview(buildPreviewVisual(previewObj));
    tacticalGrid.setHighlightedCell(pendingTarget);

    if (inspectedEnemyId) {
      const refreshed = buildEnemyInspectData(inspectedEnemyId);
      if (refreshed && state.status === 'PLAYING' && mode === 'TACTICAL') {
        for (const cb of inspectListeners) cb(refreshed);
      } else {
        setInspectedEnemy(null);
      }
    }

    const allies: HUDUnitItem[] = state.units
      .filter((u): u is typeof u & { role: 'OBSERVER' | 'PUSHER' } => u.team === 'ALLY')
      .map((u) => ({
        id: u.id,
        name: u.name,
        role: u.role,
        hp: u.hp,
        maxHp: u.maxHp,
        hasMoved: u.hasMoved,
        hasActed: u.hasActed,
        movesLeft: engine.getMovesLeft(u.id),
        maxMoves: engine.getMaxMoves(u.id),
        skillUsesLeft: engine.getSkillUsesLeft(u.id),
        maxSkillUses: engine.getMaxSkillUses(u.id),
        freeMoveReady: true,
        isEcho: Boolean(u.isEcho),
      }));

    const availableSkills = selectedUnitId ? engine.getSkillsForUnit(selectedUnitId) : [];
    const usableSkills = selectedUnitId
      ? availableSkills.filter((sk) => canUnitUseSkill(selectedUnitId!, sk))
      : [];

    const bossUnit = state.units.find((u) => u.hp > 0 && u.role === 'BOSS_MIRROR');
    const bossBar: BossBarState | null = bossUnit
      ? {
          name: bossUnit.name,
          hp: bossUnit.hp,
          maxHp: bossUnit.maxHp,
          phase: bossUnit.bossPhase ?? 1,
          shieldActive: isBossMirrorShieldActive(state, bossUnit),
          shieldBrokenThisTurn: Boolean(bossUnit.mirrorShieldBrokenThisTurn),
          anchored: Boolean(bossUnit.anchored),
        }
      : null;

    const hudState: TacticalHUDState = {
      turn: state.turn,
      ap: state.ap,
      maxAp: state.maxAp,
      status: state.status,
      allies,
      selectedUnitId,
      selectedSkill,
      availableSkills,
      usableSkills,
      canUndo: engine.canUndo(),
      undoCount: engine.getUndoCount(),
      previewText: previewObj ? `${previewObj.label} · 再次轻点确认` : null,
      previewTone: previewObj?.previewTone ?? 'neutral',
      inputLocked: isPlayingEnemyTurn,
      showGuide,
      hideGuide: appMode === 'ROGUELIKE',
      suppressVictoryModal: appMode === 'ROGUELIKE',
      showBagButton: appMode === 'RPG',
      battleBag: appMode === 'RPG' ? state.battleBag : undefined,
      consumableUsedThisTurn: appMode === 'RPG' ? state.consumableUsedThisTurn : false,
      activeConsumableId: appMode === 'RPG' ? activeConsumableId : null,
      victoryGoldGained: appMode === 'RPG' ? victoryGoldGained : 0,
      bossBar,
      displacementApCost: engine.getDisplacementApCost(),
      echoSummon: {
        visible: echoStatus.visible,
        canSummon: echoStatus.canSummon,
        active: isEchoSummonMode,
        reason: echoStatus.reason,
        fallenName: echoStatus.fallenName,
      },
      returnLabel:
        currentBiome.id === 'town'
          ? '返回河镇漫步'
          : currentBiome.id === 'meadow'
            ? '返回草坡漫步'
            : currentBiome.id === 'north_city'
              ? '返回北旧城漫步'
              : currentBiome.id === 'wild_forest'
                ? '返回林地漫步'
                : currentBiome.id === 'sluice_dungeon'
                  ? '返回暗渠漫步'
                  : currentBiome.id === 'station'
                    ? '返回站台漫步'
                    : '返回书库漫步',
    };
    lastHudState = hudState;

    for (const cb of hudListeners) cb(hudState);
  };

  const handleFeedback = (
    evt: ActionFeedbackEvent,
    snapObserver = false,
    skipEndTurnBursts = false,
    actorCell?: { col: number; row: number },
  ) => {
    const { tacticalUnits } = ctx;
    if (evt.kind !== 'INVALID' && evt.kind !== 'UNDO' && evt.kind !== 'RESET') {
      showGuide = false;
    }

    if (evt.kind === 'INSIGHT_RIFT' && evt.x !== undefined && evt.y !== undefined) {
      if (actorCell) tacticalUnits.playInsightBeam(actorCell.col, actorCell.row, evt.x, evt.y, false);
      tacticalUnits.spawnBurst(evt.x, evt.y, 'RIFT_SHATTER');
      if (evt.pulledUnitTo) {
        tacticalUnits.spawnBurst(evt.pulledUnitTo.x, evt.pulledUnitTo.y, 'UNFOCUS_MARK');
      }
      ctx.triggerJuice(0.08, 0.1);
    } else if (evt.kind === 'INSIGHT_PHANTOM' && evt.x !== undefined && evt.y !== undefined) {
      if (actorCell) tacticalUnits.playInsightBeam(actorCell.col, actorCell.row, evt.x, evt.y, false);
      tacticalUnits.spawnBurst(evt.x, evt.y, 'PHANTOM_DISSOLVE');
      if (evt.splashHits) {
        for (const hit of evt.splashHits) {
          tacticalUnits.spawnBurst(hit.x, hit.y, 'PUSH_SPARK');
        }
      }
      if (evt.pulledUnitTo) {
        tacticalUnits.spawnBurst(evt.pulledUnitTo.x, evt.pulledUnitTo.y, 'UNFOCUS_MARK');
      }
      ctx.triggerJuice(0.08, 0.12);
    } else if (evt.kind === 'INSIGHT_REAL' && evt.x !== undefined && evt.y !== undefined) {
      if (actorCell) tacticalUnits.playInsightBeam(actorCell.col, actorCell.row, evt.x, evt.y, false);
      tacticalUnits.spawnBurst(evt.x, evt.y, evt.brokeAnchor ? 'ANCHOR_BREAK' : 'UNFOCUS_MARK');
      ctx.triggerJuice(0.06, 0.09);
    } else if (evt.kind === 'ECHO_SUMMON' && evt.x !== undefined && evt.y !== undefined) {
      tacticalUnits.spawnBurst(evt.x, evt.y, 'BOSS_SWAP');
      emitWorldFloat('残响借形!', evt.x, evt.y, 'shield', -18);
      ctx.triggerJuice(0.06, 0.1);
    } else if (evt.kind === 'GRAPPLE_LEAP' && evt.x !== undefined && evt.y !== undefined) {
      if (actorCell) tacticalUnits.playDisplacementTrail(actorCell.col, actorCell.row, evt.x, evt.y, false);
      tacticalUnits.spawnBurst(evt.x, evt.y, 'UNFOCUS_MARK');
      ctx.triggerJuice(0.05, 0.08);
    } else if (evt.kind === 'PUSH_COLLISION' && evt.x !== undefined && evt.y !== undefined) {
      if (actorCell) tacticalUnits.playDisplacementTrail(actorCell.col, actorCell.row, evt.x, evt.y, true);
      tacticalUnits.spawnBurst(evt.x, evt.y, 'PUSH_SPARK');
      if (evt.brokeAnchor && evt.secondaryX !== undefined && evt.secondaryY !== undefined) {
        tacticalUnits.spawnBurst(evt.secondaryX, evt.secondaryY, 'ANCHOR_BREAK');
      }
      ctx.triggerJuice(0.08, 0.16);
    } else if (evt.kind === 'PUSH_HIT' && evt.x !== undefined && evt.y !== undefined) {
      if (actorCell) tacticalUnits.playDisplacementTrail(actorCell.col, actorCell.row, evt.x, evt.y, false);
      tacticalUnits.spawnBurst(evt.x, evt.y, 'PUSH_SPARK');
      ctx.triggerJuice(0.04, 0.08);
    } else if (evt.kind === 'CONSUMABLE_USE' && evt.x !== undefined && evt.y !== undefined) {
      tacticalUnits.spawnBurst(evt.x, evt.y, 'UNFOCUS_MARK');
      ctx.triggerJuice(0.04, 0.06);
    } else if (
      !skipEndTurnBursts &&
      evt.kind === 'END_TURN' &&
      evt.friendlyFireHits &&
      evt.friendlyFireHits.length > 0
    ) {
      for (const hit of evt.friendlyFireHits) {
        tacticalUnits.spawnBurst(hit.x, hit.y, 'SNIPER_SHOT');
      }
      ctx.triggerJuice(0.07, 0.12);
    }

    if (evt.cascadedPhantoms) {
      for (const cp of evt.cascadedPhantoms) {
        if (evt.x !== undefined && evt.y !== undefined) {
          tacticalUnits.playInsightBeam(evt.x, evt.y, cp.x, cp.y, true);
        }
        tacticalUnits.spawnBurst(cp.x, cp.y, 'PHANTOM_DISSOLVE');
      }
    }

    if (evt.echoDissolved && evt.echoDissolvedPos) {
      tacticalUnits.spawnBurst(
        evt.echoDissolvedPos.x,
        evt.echoDissolvedPos.y,
        'PHANTOM_DISSOLVE',
      );
      emitWorldFloat(
        '残响消散',
        evt.echoDissolvedPos.x,
        evt.echoDissolvedPos.y,
        'shield',
        -14,
      );
    }

    if (!skipEndTurnBursts && evt.spawnedRifts) {
      for (const rc of evt.spawnedRifts) {
        tacticalUnits.spawnBurst(rc.x, rc.y, 'RIFT_SHATTER');
      }
    }

    if (evt.shieldBroken && evt.shieldBrokenPos) {
      tacticalUnits.spawnBurst(evt.shieldBrokenPos.x, evt.shieldBrokenPos.y, 'MIRROR_SHATTER');
      emitWorldFloat('镜盾碎裂!', evt.shieldBrokenPos.x, evt.shieldBrokenPos.y, 'shield', -18);
      ctx.triggerJuice(0.08, 0.14);
    }

    if (evt.bossPhaseChangedTo === 2 && evt.bossPhasePos) {
      tacticalUnits.spawnBurst(evt.bossPhasePos.x, evt.bossPhasePos.y, 'BOSS_PHASE');
      emitWorldFloat('阶段二 · 裂镜重映!', evt.bossPhasePos.x, evt.bossPhasePos.y, 'boss', -36);
      ctx.triggerJuice(0.11, 0.18);
    }

    // Commit RPG victory reward BEFORE syncTacticalVisuals so modal displays +25 G immediately
    let victoryToast: string | null = null;
    if (appMode === 'RPG' && !rpgVictoryRewarded) {
      const st = rpgEngine.getState();
      if (st.status === 'VICTORY') {
        rpgVictoryRewarded = true;
        victoryGoldGained = RPG_VICTORY_GOLD;
        rpgProfile.commitBattleVictory(st.battleBag ?? createEmptyBag(), RPG_VICTORY_GOLD);
        emitRpgProfile();
        victoryToast = `战斗胜利！获得 +${RPG_VICTORY_GOLD} G`;
      }
    }

    if (victoryToast) {
      emitToast(victoryToast);
    } else if (evt.message) {
      emitToast(evt.message);
    }

    pendingTarget = null;
    syncTacticalVisuals(
      snapObserver ||
        evt.kind === 'MOVE' ||
        evt.kind === 'UNDO' ||
        evt.kind === 'RESET',
    );
    if (evt.apGained && evt.apGained > 0) {
      emitApGain(evt.apGained, evt.x, evt.y);
    }

    if (appMode === 'ROGUELIKE') {
      const st = rogueEngine.getState();
      if (st.status === 'VICTORY' && rogueRun.getSnapshot().phase === 'BATTLE') {
        clearRewardTimer();
        rewardTimer = window.setTimeout(() => {
          rewardTimer = null;
          const latest = rogueEngine.getState();
          if (
            appMode === 'ROGUELIKE' &&
            rogueRun.getSnapshot().phase === 'BATTLE' &&
            latest.status === 'VICTORY'
          ) {
            rogueRun.recordNodeVictory(
              latest.units,
              latest.turn,
              rogueEngine.getBattleUndoCount(),
            );
            settleDeepSimMaterialsIfNeeded();
            emitRoguelike();
          }
        }, 450);
      } else {
        clearRewardTimer();
      }
    }
  };

  const executeOnCell = (col: number, row: number) => {
    const engine = getEngine();
    if (isEchoSummonMode) {
      const evt = engine.executeEchoSummon(col, row);
      isEchoSummonMode = false;
      if (evt.echoSummonedUnitId) {
        selectedUnitId = evt.echoSummonedUnitId;
        const echoUnit = engine
          .getState()
          .units.find((u) => u.id === evt.echoSummonedUnitId);
        selectedSkill = echoUnit?.role === 'OBSERVER' ? 'INSIGHT' : 'PUSH';
      }
      handleFeedback(evt, false);
      return;
    }
    if (appMode === 'RPG' && activeConsumableId) {
      const itemId = activeConsumableId;
      activeConsumableId = null;
      const evt = rpgEngine.executeConsumable(itemId, col, row);
      handleFeedback(evt, false);
      return;
    }
    if (!selectedUnitId) return;
    const actorBefore = engine.getState().units.find((u) => u.id === selectedUnitId);
    const actorCell = actorBefore ? { col: actorBefore.x, row: actorBefore.y } : undefined;
    let evt: ActionFeedbackEvent;
    if (selectedSkill === 'MOVE') {
      evt = engine.executeMove(selectedUnitId, col, row);
    } else if (selectedSkill === 'INSIGHT') {
      evt = engine.executeInsight(selectedUnitId, col, row);
    } else if (selectedSkill === 'PULL') {
      evt = engine.executePull(selectedUnitId, col, row);
    } else {
      evt = engine.executePush(selectedUnitId, col, row);
    }
    handleFeedback(evt, evt.kind === 'MOVE' && selectedUnitId === 'ally-observer', false, actorCell);
  };

  const syncCharacterDustState = () => {
    const inOverworldExplore =
      appMode === 'RPG' && mode === 'EXPLORE' && isOverworldBiomeId(ctx.currentBiome.id);
    character.setDustEnabled(inOverworldExplore);
    ctx.setWeatherActive(inOverworldExplore);
    syncOverworldWalkSpeed();
  };

  const enterTacticalZone = (zoneId?: string) => {
    if (isSwitchingBiome) return;
    if (appMode === 'RPG' && ctx.currentBiome.hasTacticalMode === false) return;

    const zones = getZonesForCurrentBiome();
    const heroPos = character.getPosition();
    const targetZone =
      (zoneId ? zones.find((z) => z.id === zoneId) : undefined) ??
      findNearestZone(heroPos.x, heroPos.z);

    if (mode === 'TACTICAL' && targetZone.id === activeZone.id) return;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const currentAspect = Math.max(w / Math.max(h, 1), 0.1);
    const isPortrait = currentAspect < 1;

    const curVec = camera.position.clone().sub(controls.target);
    const startDist = Math.max(curVec.length(), 0.1);
    const startPitch = Math.asin(THREE.MathUtils.clamp(curVec.y / startDist, -1, 1));

    if (mode === 'EXPLORE' && !transition) {
      const exploreParams = getModeCameraParams('EXPLORE', isPortrait);
      savedExploreDist =
        THREE.MathUtils.clamp(startDist, exploreParams.minDist, exploreParams.maxDist) /
        exploreParams.scale;
    }

    activeZone = targetZone;
    const needsReload =
      loadedZoneId !== targetZone.id ||
      rpgEngine.getState().status !== 'PLAYING' ||
      (rpgProfileDirty && !rpgEngine.canUndo());
    if (needsReload) {
      ctx.setActiveGridSpec({
        originX: targetZone.originX,
        originZ: targetZone.originZ,
        cols: targetZone.cols,
        rows: targetZone.rows,
        cellSize: targetZone.cellSize,
        elevation: targetZone.elevation,
      });
      rpgEngine.loadStage(targetZone.stage, undefined, getRpgBattleOptions());
      rpgProfileDirty = false;
      rpgVictoryRewarded = false;
      victoryGoldGained = 0;
      activeConsumableId = null;
      selectedUnitId = 'ally-observer';
      selectedSkill = 'INSIGHT';
      showGuide = true;
      loadedZoneId = targetZone.id;
    }

    mode = 'TACTICAL';
    activeEncounter = null;
    disposeFormationView();
    emitOverworldEncounter();
    syncCharacterDustState();
    const pose = computePresetPose('TACTICAL', w, h, targetZone);

    controls.enabled = false;
    transition = {
      startTarget: controls.target.clone(),
      endTarget: pose.target,
      startPitch,
      endPitch: pose.pitch,
      startYaw: currentYaw,
      endYaw: currentYaw,
      startDist,
      endDist: pose.dist,
      startFov: camera.fov,
      endFov: pose.fov,
      endPolar: pose.polar,
      endMinDistance: pose.minDistance,
      endMaxDistance: pose.maxDistance,
      age: 0,
      duration: TRANSITION_DURATION,
    };

    pendingTarget = null;
    hoveredCell = null;
    cancelLongPress(true);
    setInspectedEnemy(null);
    forcedPrompt = null;
    setExplorePrompt(null);

    pressedKeys.clear();
    character.stopMovement();
    ctx.setCutoutEnabled(false);
    ctx.tacticalGrid.setTacticalActive(true);
    ctx.tacticalUnits.setVisible(true);
    syncTacticalVisuals(true);
    ctx.requestShadowUpdate();

    for (const listener of modeListeners) {
      listener(mode);
    }
  };

  const applyMode = (nextMode: SceneMode) => {
    if (isPlayingEnemyTurn) return;
    if (appMode === 'ROGUELIKE') {
      if (nextMode === 'EXPLORE') exitRoguelikeToRpg();
      return;
    }
    if (nextMode === mode || isSwitchingBiome) return;

    if (nextMode === 'TACTICAL') {
      enterTacticalZone();
      return;
    }

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const currentAspect = Math.max(w / Math.max(h, 1), 0.1);
    const isPortrait = currentAspect < 1;

    const curVec = camera.position.clone().sub(controls.target);
    const startDist = Math.max(curVec.length(), 0.1);
    const startPitch = Math.asin(THREE.MathUtils.clamp(curVec.y / startDist, -1, 1));

    if (!transition) {
      const tacParams = getModeCameraParams('TACTICAL', isPortrait);
      savedTacticalDist =
        THREE.MathUtils.clamp(startDist, tacParams.minDist, tacParams.maxDist) / tacParams.scale;
    }

    mode = 'EXPLORE';
    syncCharacterDustState();
    activeConsumableId = null;
    const normalizedStartYaw = Math.atan2(Math.sin(currentYaw), Math.cos(currentYaw));
    yawStepIndex = 0;
    yawAnim = null;
    currentYaw = normalizedStartYaw;
    const pose = computePresetPose('EXPLORE', w, h);

    controls.enabled = false;
    transition = {
      startTarget: controls.target.clone(),
      endTarget: pose.target,
      startPitch,
      endPitch: pose.pitch,
      startYaw: normalizedStartYaw,
      endYaw: EXPLORE_FIXED_YAW,
      startDist,
      endDist: pose.dist,
      startFov: camera.fov,
      endFov: pose.fov,
      endPolar: pose.polar,
      endMinDistance: pose.minDistance,
      endMaxDistance: pose.maxDistance,
      age: 0,
      duration: TRANSITION_DURATION,
    };

    pendingTarget = null;
    hoveredCell = null;
    cancelLongPress(true);
    setInspectedEnemy(null);
    forcedPrompt = null;
    setExplorePrompt(null);

    ctx.setCutoutEnabled(true);
    ctx.tacticalGrid.setTacticalActive(false);
    ctx.tacticalGrid.clearValidTargets();
    ctx.tacticalGrid.setActionPreview(null);
    ctx.tacticalGrid.setHighlightedCell(null);
    ctx.tacticalUnits.setVisible(false);
    character.setDimmed(false);
    ctx.requestShadowUpdate();

    for (const listener of modeListeners) {
      listener(mode);
    }
  };

  // --- Overworld Bidirectional Transition (0.28s camera push + warm fade -> dispose & swap -> fade in) ---
  const switchBiome = (targetId: BiomeId, portalId?: string) => {
    if (
      appMode === 'ROGUELIKE' ||
      isSwitchingBiome ||
      targetId === ctx.currentBiome.id ||
      mode !== 'EXPLORE' ||
      !isOverworldBiomeId(targetId)
    ) {
      return;
    }

    const fromRegion = isOverworldBiomeId(ctx.currentBiome.id)
      ? BIOME_TO_OVERWORLD_ID[ctx.currentBiome.id]
      : null;
    const toRegion = BIOME_TO_OVERWORLD_ID[targetId];
    const portalDef =
      fromRegion && portalId ? resolveOverworldPortal(fromRegion, portalId) : null;
    const spawn = portalDef ? portalDef.targetSpawn : getOverworldRegion(toRegion).defaultSpawn;

    isSwitchingBiome = true;
    controls.enabled = false;
    clearPlaybackTimers();
    setInspectedEnemy(null);
    pressedKeys.clear();
    character.stopMovement();
    character.setDustEnabled(false);
    forcedPrompt = null;
    setExplorePrompt(null);

    if (portalDef) {
      const startDist = Math.max(camera.position.distanceTo(controls.target), 1.0);
      const startTarget = controls.target.clone();
      const endTarget = startTarget
        .clone()
        .add(new THREE.Vector3(portalDef.exitDirection.x * 1.4, 0, portalDef.exitDirection.z * 1.4));
      portalPushAnim = {
        startTarget,
        endTarget,
        startDist,
        endDist: Math.max(6.2, startDist - 1.35),
        pitch: EXPLORE_PITCH,
        age: 0,
        duration: 0.28,
      };
    } else {
      portalPushAnim = null;
    }

    for (const cb of audioCueListeners) cb({ kind: 'portal_transition' });
    for (const cb of fadeListeners) cb(true, 'warm');

    if (switchTimer !== null) window.clearTimeout(switchTimer);
    switchTimer = window.setTimeout(() => {
      switchTimer = null;
      portalPushAnim = null;

      const targetBiome = getBiome(targetId);
      activeEncounter = null;
      preCombatExploreDist = null;
      disposeFormationView();
      ctx.loadBiome(targetBiome, { x: spawn.x, z: spawn.z });
      emitOverworldEncounter();
      if (targetId === 'wild_forest') {
        forestTracker = resetForestEncounterTracker();
      } else if (targetId === 'sluice_dungeon') {
        forestTracker = createDungeonEncounterTracker(
          rpgProfile.getState().sluiceDungeon.dungeonBossDefeated,
        );
      }
      syncWorldInteractableVisuals();
      syncRoamingEnemyVisuals();
      ctx.setObserverPersona('DEFAULT');
      syncCharacterDustState();
      rpgProfile.setCurrentRegion(toRegion);
      if (isSafeRestBiome(targetId) && rpgProfile.restPartyInSafeTown()) {
        emitToast('已回到安全城镇，队伍 HP / SP 已休整回满');
      }
      emitRpgProfile();

      activeZone = getZonesForCurrentBiome()[0];
      loadedZoneId = activeZone.id;
      rpgEngine.loadStage(activeZone.stage, undefined, getRpgBattleOptions());
      rpgProfileDirty = false;
      rpgVictoryRewarded = false;
      victoryGoldGained = 0;
      activeConsumableId = null;

      selectedUnitId = 'ally-observer';
      selectedSkill = 'INSIGHT';
      pendingTarget = null;
      hoveredCell = null;
      showGuide = true;

      yawStepIndex = 0;
      currentYaw = EXPLORE_FIXED_YAW;
      yawAnim = null;
      savedExploreDist = isLargeBiome() ? TOWN_EXPLORE_BASE_DIST : SMALL_EXPLORE_BASE_DIST;
      savedTacticalDist = TACTICAL_BASE_DIST;
      transition = null;

      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const aspect = Math.max(w / Math.max(h, 1), 0.1);
      const pose = computePresetPose('EXPLORE', w, h);
      applyPoseImmediate(pose, aspect);
      const [fx, fz] = facingToWorldDir(spawn.facing);
      character.setFacingWorldDir(fx, fz, camera);
      controls.enabled = true;
      ctx.setCutoutEnabled(true);

      for (const cb of biomeListeners) cb(targetBiome.id);
      ctx.requestShadowUpdate();

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          for (const cb of fadeListeners) cb(false, 'warm');
          isSwitchingBiome = false;
        });
      });
    }, 300);
  };

  // --- Phase 9 Standalone Roguelike Mode 「深层推演」 ---
  const loadRoguelikeNodeScene = () => {
    const node = rogueRun.getCurrentNode();
    if (!node || isSwitchingBiome) return;

    clearRewardTimer();
    clearPlaybackTimers();
    setInspectedEnemy(null);
    isSwitchingBiome = true;
    pressedKeys.clear();
    character.stopMovement();
    character.setDustEnabled(false);
    forcedPrompt = null;
    setExplorePrompt(null);

    for (const cb of fadeListeners) cb(true);

    if (switchTimer !== null) window.clearTimeout(switchTimer);
    switchTimer = window.setTimeout(() => {
      switchTimer = null;
      if (ctx.currentBiome.id !== node.biomeId) {
        ctx.loadBiome(getBiome(node.biomeId));
      }
      ctx.setObserverPersona(rogueRun.getSnapshot().observerPersona);

      const zones = getZonesForCurrentBiome();
      const targetZone = (node.zoneId ? zones.find((z) => z.id === node.zoneId) : undefined) ?? zones[0];
      activeZone = targetZone;
      loadedZoneId = targetZone.id;
      ctx.setActiveGridSpec({
        originX: targetZone.originX,
        originZ: targetZone.originZ,
        cols: targetZone.cols,
        rows: targetZone.rows,
        cellSize: targetZone.cellSize,
        elevation: targetZone.elevation,
      });

      const stageCfg = rogueRun.buildCurrentStageConfig();
      const battleRules = rogueRun.getCurrentBattleRules();
      rogueEngine.loadStage(stageCfg, battleRules);

      appMode = 'ROGUELIKE';
      mode = 'TACTICAL';
      syncCharacterDustState();
      selectedUnitId = 'ally-observer';
      selectedSkill = 'INSIGHT';
      isEchoSummonMode = false;
      pendingTarget = null;
      hoveredCell = null;

      yawStepIndex = DEFAULT_TACTICAL_YAW_STEP_INDEX;
      currentYaw = yawStepIndex * YAW_STEP_RAD;
      yawAnim = null;
      savedTacticalDist = TACTICAL_BASE_DIST;
      transition = null;

      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const aspect = Math.max(w / Math.max(h, 1), 0.1);
      const pose = computePresetPose('TACTICAL', w, h, targetZone);
      applyPoseImmediate(pose, aspect);
      controls.enabled = true;
      ctx.setCutoutEnabled(false);

      ctx.tacticalGrid.setTacticalActive(true);
      ctx.tacticalUnits.setVisible(true);
      syncTacticalVisuals(true);
      ctx.requestShadowUpdate();

      emitRoguelike();
      for (const listener of modeListeners) listener(mode);
      for (const cb of biomeListeners) cb(ctx.currentBiome.id);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          for (const cb of fadeListeners) cb(false);
          isSwitchingBiome = false;
        });
      });
    }, BIOME_FADE_MS);
  };

  const openRoguelikePrep = () => {
    if (isSwitchingBiome) return;
    clearRewardTimer();
    if (appMode === 'RPG') {
      const heroPos = character.getPosition();
      savedRpgState = {
        biomeId: ctx.currentBiome.id,
        heroX: heroPos.x,
        heroZ: heroPos.z,
      };
    }
    pressedKeys.clear();
    character.stopMovement();
    forcedPrompt = null;
    setExplorePrompt(null);
    rogueRun.openPrep();
    emitRoguelike();
  };

  const setRoguelikeDifficulty = (level: DifficultyLevel) => {
    rogueRun.setDifficulty(level);
    emitRoguelike();
  };

  const stepRoguelikeDifficulty = (delta: -1 | 1) => {
    rogueRun.stepDifficulty(delta);
    emitRoguelike();
  };

  const setRoguelikePusherPersona = (id: PusherPersonaId) => {
    rogueRun.setPusherPersona(id);
    emitRoguelike();
  };

  const setRoguelikeObserverPersona = (id: ObserverPersonaId) => {
    rogueRun.setObserverPersona(id);
    emitRoguelike();
  };

  const startRoguelikeRun = () => {
    if (isSwitchingBiome) return;
    mintDeepSimRunId();
    rogueRun.startRun();
    loadRoguelikeNodeScene();
  };

  const advanceRoguelikeNode = () => {
    if (isSwitchingBiome) return;
    if (rogueRun.advanceToNextNode()) {
      loadRoguelikeNodeScene();
    }
  };

  const restartRoguelikeRun = () => {
    if (isSwitchingBiome) return;
    mintDeepSimRunId();
    rogueRun.restartRun();
    loadRoguelikeNodeScene();
  };

  let encounterEventSeq = 0;
  let encounterBattleSeq = 0;
  const settledBattleIds = new Set<string>();

  const rememberSettledBattleId = (battleId: string) => {
    settledBattleIds.add(battleId);
    while (settledBattleIds.size > 128) {
      const oldest = settledBattleIds.values().next().value;
      if (oldest === undefined) break;
      settledBattleIds.delete(oldest);
    }
  };

  const finalizeJrpgBattleIfEnded = (
    battleId: string,
    spawnId: string,
    nextState: JrpgBattleState,
  ): JrpgVictoryRewardSummary | null => {
    if (nextState.status === 'ONGOING') return null;
    if (settledBattleIds.has(battleId)) {
      return activeEncounter?.battleId === battleId ? (activeEncounter.victoryReward ?? null) : null;
    }

    // CRITICAL ORDER: sync post-battle HP/SP and consumables BEFORE granting EXP,
    // so level-up full HP/SP refills are never overwritten by pre-level-up vitals.
    rpgProfile.syncAfterJrpgBattle({
      allies: nextState.allies.map((a) => ({ id: a.id, hp: a.hp, sp: a.sp })),
      consumables: nextState.consumables,
      outcome: nextState.status,
    });

    if (nextState.status === 'VICTORY') {
      markRoamingEnemyDefeated(forestTracker, spawnId);
      if (spawnId === 'dungeon_boss_automaton') {
        rpgProfile.markDungeonBossDefeated();
      }
      const defeatedIds = nextState.enemies
        .filter((e) => e.defeated)
        .map((e) => e.templateId);
      const victoryReward = settleJrpgVictoryRewards(rpgProfile, defeatedIds, {
        battleId,
        settledBattleIds,
      });
      nextState.lootPreview = {
        expGained: victoryReward.expGained,
        goldGained: victoryReward.goldGained,
        items: victoryReward.materialLabels,
      };
      emitRpgProfile();
      return victoryReward;
    }

    rememberSettledBattleId(battleId);
    if (nextState.status === 'DEFEAT' || nextState.status === 'RETREATED') {
      markRoamingEnemyRetreated(forestTracker, spawnId);
    }
    emitRpgProfile();
    return null;
  };

  const startForestEncounter = (spawnId: string): boolean => {
    if (
      appMode !== 'RPG' ||
      mode !== 'EXPLORE' ||
      (ctx.currentBiome.id !== 'wild_forest' && ctx.currentBiome.id !== 'sluice_dungeon') ||
      isSwitchingBiome ||
      activeEncounter !== null
    ) {
      return false;
    }
    if (!canTriggerRoamingEnemy(forestTracker, spawnId)) return false;
    const spec = getActiveOverworldEnemySpecs().find((s) => s.id === spawnId);
    if (!spec) return false;

    const profileSnap = rpgProfile.getState();
    const initialBattle = createJrpgBattle(profileSnap, spec.encounterEnemyIds);
    const opened = advanceToNextAllyTurn(initialBattle);
    const state = opened.state;
    const activeBuffBadges = state.openingBuffBadges;

    pressedKeys.clear();
    character.stopMovement();
    forcedPrompt = null;
    setExplorePrompt(null);

    const heroPos = character.getPosition();
    const roamingAnchor = ctx.diorama.roamingEnemies?.find((a) => a.spawnId === spawnId);
    const enemyPos = roamingAnchor
      ? roamingAnchor.getPosition().clone()
      : new THREE.Vector3(heroPos.x + 2.0, heroPos.y, heroPos.z);

    disposeFormationView();
    formationView = createOverworldFormationView({
      state,
      heroPos,
      enemyPos,
      platformBounds: ctx.diorama.platformBounds,
      obstacles: ctx.diorama.obstacles,
      getElevation: ctx.diorama.getElevation,
      textures: ctx.textures,
    });
    ctx.scene.add(formationView.group);
    character.group.visible = false;
    controls.enabled = false;
    preCombatExploreDist = savedExploreDist;

    encounterBattleSeq += 1;
    const battleId = `jrpg-${spec.id}-${encounterBattleSeq}`;
    const victoryReward = finalizeJrpgBattleIfEnded(battleId, spec.id, state);

    encounterEventSeq += 1;
    activeEncounter = {
      battleId,
      spawnId: spec.id,
      enemyName: spec.name,
      state,
      latestEvents: opened.events,
      activeBuffBadges,
      victoryReward,
      eventSeq: encounterEventSeq,
    };
    syncRoamingEnemyVisuals();
    emitOverworldEncounter();
    return true;
  };

  const submitJrpgCommand = (command: JrpgPlayerCommand) => {
    if (!activeEncounter || activeEncounter.state.status !== 'ONGOING') return;
    const res = executePlayerCommand(activeEncounter.state, command);
    const victoryReward = finalizeJrpgBattleIfEnded(
      activeEncounter.battleId,
      activeEncounter.spawnId,
      res.state,
    );
    encounterEventSeq += 1;
    activeEncounter = {
      ...activeEncounter,
      state: res.state,
      latestEvents: res.events,
      victoryReward: victoryReward ?? activeEncounter.victoryReward ?? null,
      eventSeq: encounterEventSeq,
    };
    syncRoamingEnemyVisuals();
    emitOverworldEncounter();
  };

  const retreatOverworldEncounter = () => {
    if (!activeEncounter || activeEncounter.state.status !== 'ONGOING') return;
    submitJrpgCommand({ type: 'RETREAT' });
  };

  const closeOverworldEncounter = () => {
    if (!activeEncounter) return;
    activeEncounter = null;
    disposeFormationView();
    emitOverworldEncounter();
  };

  const playFormationLunge = (attackerId: string, targetId: string) => {
    formationView?.playLunge(attackerId, targetId);
  };

  const playFormationHitRecoil = (unitId: string) => {
    formationView?.playHitRecoil(unitId);
  };

  const playFormationDefeatFade = (unitId: string) => {
    formationView?.playDefeatFade(unitId);
  };

  const setFormationHighlight = (unitIds: readonly string[]) => {
    formationView?.setHighlightedUnits(unitIds);
  };

  const toggleEchoSummon = () => {
    if (isPlayingEnemyTurn || mode !== 'TACTICAL') return;
    const engine = getEngine();
    const status = engine.getEchoSummonStatus();
    if (!status.visible) {
      isEchoSummonMode = false;
      syncTacticalVisuals(false);
      return;
    }
    if (!isEchoSummonMode && !status.canSummon) {
      emitToast(status.reason === 'NO_AP' ? 'AP 不足，无法召唤残响' : '周围无空地可投影残响');
      return;
    }
    activeConsumableId = null;
    pendingTarget = null;
    setInspectedEnemy(null);
    isEchoSummonMode = !isEchoSummonMode;
    syncTacticalVisuals(false);
  };

  function exitRoguelikeToRpg() {
    clearRewardTimer();
    clearPlaybackTimers();
    setInspectedEnemy(null);
    const phase = rogueRun.getSnapshot().phase;
    if (phase === 'PREP' && appMode === 'RPG') {
      rogueRun.exitToRpg();
      emitRoguelike();
      return;
    }
    if (isSwitchingBiome) return;

    settleDeepSimMaterialsIfNeeded();
    isSwitchingBiome = true;
    pressedKeys.clear();
    character.stopMovement();
    forcedPrompt = null;
    setExplorePrompt(null);
    for (const cb of fadeListeners) cb(true);

    if (switchTimer !== null) window.clearTimeout(switchTimer);
    switchTimer = window.setTimeout(() => {
      switchTimer = null;
      const restore = savedRpgState;
      savedRpgState = null;
      rogueRun.exitToRpg();
      appMode = 'RPG';
      mode = 'EXPLORE';

      if (restore && ctx.currentBiome.id !== restore.biomeId) {
        activeEncounter = null;
        preCombatExploreDist = null;
        disposeFormationView();
        ctx.loadBiome(getBiome(restore.biomeId), { x: restore.heroX, z: restore.heroZ });
      }
      syncRoamingEnemyVisuals();
      ctx.setObserverPersona('DEFAULT');
      syncCharacterDustState();
      syncWorldInteractableVisuals();

      const zones = getZonesForCurrentBiome();
      activeZone = zones[0];
      loadedZoneId = null; // ensure RPG stage spec re-syncs cleanly when re-entering tactical

      if (restore) {
        character.snapTo(restore.heroX, restore.heroZ, 0);
      }
      character.group.visible = true;

      selectedUnitId = 'ally-observer';
      selectedSkill = 'INSIGHT';
      activeConsumableId = null;
      isEchoSummonMode = false;
      pendingTarget = null;
      hoveredCell = null;

      yawStepIndex = 0;
      currentYaw = EXPLORE_FIXED_YAW;
      yawAnim = null;
      savedExploreDist = isLargeBiome() ? TOWN_EXPLORE_BASE_DIST : SMALL_EXPLORE_BASE_DIST;
      savedTacticalDist = TACTICAL_BASE_DIST;
      transition = null;

      ctx.tacticalGrid.setTacticalActive(false);
      ctx.tacticalGrid.clearValidTargets();
      ctx.tacticalGrid.setActionPreview(null);
      ctx.tacticalGrid.setHighlightedCell(null);
      ctx.tacticalUnits.setVisible(false);
      character.setDimmed(false);
      ctx.setCutoutEnabled(true);

      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const aspect = Math.max(w / Math.max(h, 1), 0.1);
      const pose = computePresetPose('EXPLORE', w, h);
      applyPoseImmediate(pose, aspect);
      controls.enabled = true;
      ctx.requestShadowUpdate();

      emitRoguelike();
      for (const listener of modeListeners) listener(mode);
      for (const cb of biomeListeners) cb(ctx.currentBiome.id);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          for (const cb of fadeListeners) cb(false);
          isSwitchingBiome = false;
        });
      });
    }, BIOME_FADE_MS);
  }

  const activateInteractable = (target: WorldInteractable) => {
    forcedPrompt = null;
    setExplorePrompt(null);
    pressedKeys.clear();
    character.stopMovement();
    for (const cb of worldInteractListeners) cb(target);
  };

  const activateExplorePromptImpl = () => {
    if (
      !activePrompt ||
      mode !== 'EXPLORE' ||
      appMode !== 'RPG' ||
      isOverlayModalOpen ||
      activeEncounter !== null ||
      isSwitchingBiome
    ) {
      return;
    }
    if (activePrompt.kind === 'portal') {
      const pos = character.getPosition();
      const check = canTriggerPortalTransition({
        playerX: pos.x,
        playerZ: pos.z,
        portalX: activePrompt.portal.position.x,
        portalZ: activePrompt.portal.position.z,
        interactRadius: activePrompt.portal.interactRadius,
        explicitConfirm: true,
        blocked: isOverlayModalOpen || isSwitchingBiome || activeEncounter !== null,
      });
      if (!check.allowed) return;
      switchBiome(activePrompt.portal.targetBiomeId, activePrompt.portal.portalId);
    } else if (activePrompt.kind === 'interactable') {
      activateInteractable(activePrompt.interactable);
    }
  };

  // --- Raycasting for Multi-Surface Terrain, Tactical Plane & Interactables ---
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const worldNormal = new THREE.Vector3();
  const tacticalPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const planeHit = new THREE.Vector3();

  const setRayFromPointer = (clientX: number, clientY: number): boolean => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    return true;
  };

  const pickInteractable = (clientX: number, clientY: number): WorldInteractable | null => {
    const list = ctx.diorama.interactables;
    if (!list || list.length === 0) return null;
    if (!setRayFromPointer(clientX, clientY)) return null;
    for (const item of list) {
      if (item.isAvailable && !item.isAvailable()) continue;
      const hits = raycaster.intersectObjects(item.hitMeshes, false);
      if (hits.length > 0) return item;
    }
    return null;
  };

  const pickWalkableTop = (clientX: number, clientY: number): THREE.Vector3 | null => {
    if (!setRayFromPointer(clientX, clientY)) return null;
    const targets = ctx.diorama.walkableMeshes ?? [ctx.diorama.platformMesh];
    const hits = raycaster.intersectObjects(targets, false);
    for (const hit of hits) {
      if (hit.face) {
        worldNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
        if (worldNormal.y > 0.4) {
          return hit.point;
        }
      }
    }
    return null;
  };

  const pickTacticalPlane = (clientX: number, clientY: number): THREE.Vector3 | null => {
    if (!setRayFromPointer(clientX, clientY)) return null;
    tacticalPlane.setComponents(0, 1, 0, -activeZone.elevation);
    return raycaster.ray.intersectPlane(tacticalPlane, planeHit) ? planeHit.clone() : null;
  };

  const isCellValidActionTarget = (col: number, row: number): boolean => {
    const engine = getEngine();
    if (isEchoSummonMode) {
      return engine.previewEchoSummon(col, row) !== null;
    }
    if (appMode === 'RPG' && activeConsumableId) {
      return rpgEngine.previewConsumable(activeConsumableId, col, row) !== null;
    }
    return (
      selectedUnitId !== null &&
      engine.previewAction(selectedUnitId, selectedSkill, col, row) !== null
    );
  };

  const pickStandeeUnitId = (clientX: number, clientY: number): string | null => {
    if (!setRayFromPointer(clientX, clientY)) return null;
    const meshes = ctx.tacticalUnits.getStandeeMeshes();
    if (meshes.length === 0) return null;
    const hits = raycaster.intersectObjects(meshes, false);
    for (const hit of hits) {
      const uid = hit.object.userData?.unitId;
      if (typeof uid === 'string' && uid.length > 0) return uid;
    }
    return null;
  };

  const pickEnemyAtPointer = (clientX: number, clientY: number) => {
    const state = getEngine().getState();
    const standeeId = pickStandeeUnitId(clientX, clientY);
    if (standeeId) {
      const byStandee = state.units.find(
        (u) => u.hp > 0 && u.team === 'ENEMY' && u.id === standeeId,
      );
      if (byStandee) return byStandee;
    }
    const point = pickTacticalPlane(clientX, clientY);
    if (!point) return null;
    const cell = ctx.tacticalGrid.worldToCell(point.x, point.z);
    if (!cell) return null;
    return (
      state.units.find(
        (u) => u.hp > 0 && u.team === 'ENEMY' && u.x === cell.col && u.y === cell.row,
      ) ?? null
    );
  };

  const pickTacticalCell = (clientX: number, clientY: number): GridCell | null => {
    const state = getEngine().getState();
    let standeeCell: GridCell | null = null;
    const standeeId = pickStandeeUnitId(clientX, clientY);
    if (standeeId) {
      const u = state.units.find((unit) => unit.hp > 0 && unit.id === standeeId);
      if (u) standeeCell = { col: u.x, row: u.y };
    }
    const point = pickTacticalPlane(clientX, clientY);
    const planeCell = point ? ctx.tacticalGrid.worldToCell(point.x, point.z) : null;

    if (standeeCell && planeCell) {
      if (standeeCell.col === planeCell.col && standeeCell.row === planeCell.row) {
        return standeeCell;
      }
      // Prefer planeCell only if planeCell is a valid target while standeeCell is not
      if (
        isCellValidActionTarget(planeCell.col, planeCell.row) &&
        !isCellValidActionTarget(standeeCell.col, standeeCell.row)
      ) {
        return planeCell;
      }
      return standeeCell;
    }
    return standeeCell ?? planeCell;
  };

  // --- Pointer Tap vs Orbit Drag Disambiguation (< 8px) & Mobile 350ms Long-Press Inspect ---
  const LONG_PRESS_MS = 350;
  const LONG_PRESS_MOVE_THRESHOLD_PX = 10;

  const activePointers = new Set<number>();
  let primaryPointerId: number | null = null;
  let downX = 0;
  let downY = 0;
  let wasMultiTouch = false;

  const dom = renderer.domElement;

  const onPointerDown = (e: PointerEvent) => {
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) {
      wasMultiTouch = true;
      cancelLongPress(true);
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) {
      primaryPointerId = null;
      return;
    }
    cancelLongPress(true);
    primaryPointerId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    wasMultiTouch = false;

    const inTacticalBattle =
      mode === 'TACTICAL' &&
      !isSwitchingBiome &&
      !isPlayingEnemyTurn &&
      !isOverlayModalOpen &&
      (appMode !== 'ROGUELIKE' || rogueRun.getSnapshot().phase === 'BATTLE') &&
      getEngine().getState().status === 'PLAYING';

    if (inTacticalBattle && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
      const hitEnemy = pickEnemyAtPointer(e.clientX, e.clientY);
      if (hitEnemy) {
        longPressPointerId = e.pointerId;
        longPressStartX = e.clientX;
        longPressStartY = e.clientY;
        const targetEnemyId = hitEnemy.id;
        longPressTimer = window.setTimeout(() => {
          longPressTimer = null;
          if (
            mode !== 'TACTICAL' ||
            isSwitchingBiome ||
            isPlayingEnemyTurn ||
            isOverlayModalOpen ||
            wasMultiTouch ||
            (appMode === 'ROGUELIKE' && rogueRun.getSnapshot().phase !== 'BATTLE')
          ) {
            return;
          }
          const alive = getEngine()
            .getState()
            .units.some((u) => u.hp > 0 && u.team === 'ENEMY' && u.id === targetEnemyId);
          if (!alive) return;
          longPressTriggered = true;
          setInspectedEnemy(targetEnemyId, true);
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(12);
          }
        }, LONG_PRESS_MS);
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (longPressTimer !== null && e.pointerId === longPressPointerId) {
      const moveDist = Math.hypot(e.clientX - longPressStartX, e.clientY - longPressStartY);
      if (moveDist > LONG_PRESS_MOVE_THRESHOLD_PX) {
        cancelLongPress(false);
      }
    }

    if (
      mode !== 'TACTICAL' ||
      isSwitchingBiome ||
      isPlayingEnemyTurn ||
      isOverlayModalOpen ||
      (appMode === 'ROGUELIKE' && rogueRun.getSnapshot().phase !== 'BATTLE') ||
      e.pointerType !== 'mouse' ||
      e.buttons !== 0
    ) {
      return;
    }
    const engine = getEngine();
    const state = engine.getState();
    if (state.status !== 'PLAYING') return;

    const cell = pickTacticalCell(e.clientX, e.clientY);
    if (!cell) {
      if (hoveredCell) {
        hoveredCell = null;
        pendingTarget = null;
        if (!inspectPinned) setInspectedEnemy(null);
        syncTacticalVisuals(false);
      }
      return;
    }

    const hoveredEnemy = pickEnemyAtPointer(e.clientX, e.clientY);
    if (!inspectPinned && !activeConsumableId && !isEchoSummonMode) {
      setInspectedEnemy(hoveredEnemy ? hoveredEnemy.id : null, false);
    }

    if (hoveredCell && hoveredCell.col === cell.col && hoveredCell.row === cell.row) {
      return;
    }

    hoveredCell = cell;
    hoveredSince = performance.now();

    if (isEchoSummonMode) {
      const preview = engine.previewEchoSummon(cell.col, cell.row);
      if (preview) {
        pendingTarget = cell;
        syncTacticalVisuals(false);
        return;
      }
    } else if (appMode === 'RPG' && activeConsumableId) {
      const preview = rpgEngine.previewConsumable(activeConsumableId, cell.col, cell.row);
      if (preview) {
        pendingTarget = cell;
        syncTacticalVisuals(false);
        return;
      }
    } else if (selectedUnitId) {
      const preview = engine.previewAction(selectedUnitId, selectedSkill, cell.col, cell.row);
      if (preview) {
        pendingTarget = cell;
        syncTacticalVisuals(false);
        return;
      }
    }
    if (pendingTarget) {
      pendingTarget = null;
      syncTacticalVisuals(false);
    } else {
      ctx.tacticalGrid.setActionPreview(null);
    }
    ctx.tacticalGrid.setHighlightedCell(cell);
  };

  const onPointerUp = (e: PointerEvent) => {
    activePointers.delete(e.pointerId);
    if (e.pointerId === longPressPointerId) {
      cancelLongPress(false);
    }
    if (longPressTriggered) {
      longPressTriggered = false;
      swallowNextClickUntil = performance.now() + 300;
      if (activePointers.size === 0) {
        primaryPointerId = null;
        wasMultiTouch = false;
      }
      return;
    }

    const modalBlocking =
      isOverlayModalOpen ||
      (rogueRun.getSnapshot().phase !== 'INACTIVE' && rogueRun.getSnapshot().phase !== 'BATTLE');
    if (
      primaryPointerId === e.pointerId &&
      !wasMultiTouch &&
      !isSwitchingBiome &&
      !isPlayingEnemyTurn &&
      !modalBlocking
    ) {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist < TAP_THRESHOLD_PX) {
        if (mode === 'EXPLORE') {
          const hitInteractable = pickInteractable(e.clientX, e.clientY);
          if (hitInteractable) {
            const pos = character.getPosition();
            const d = Math.hypot(
              pos.x - hitInteractable.position.x,
              pos.z - hitInteractable.position.z,
            );
            if (d <= hitInteractable.interactRadius) {
              activateInteractable(hitInteractable);
            } else {
              character.moveTo(hitInteractable.position.x, hitInteractable.position.z);
              const prompt: ExplorePrompt = {
                kind: 'interactable',
                interactable: hitInteractable,
                label: hitInteractable.label,
              };
              forcedPrompt = prompt;
              setExplorePrompt(prompt);
            }
          } else {
            // Canvas taps on or near portals never trigger map transitions; walk normally instead.
            const point = pickWalkableTop(e.clientX, e.clientY);
            if (point) {
              forcedPrompt = null;
              character.moveTo(point.x, point.z);
            }
          }
        } else {
          const engine = getEngine();
          const state = engine.getState();
          if (state.status !== 'PLAYING') {
            return;
          }
          const cell = pickTacticalCell(e.clientX, e.clientY);
          if (!cell) {
            pendingTarget = null;
            setInspectedEnemy(null);
            syncTacticalVisuals(false);
          } else {
            const isValidTarget = isCellValidActionTarget(cell.col, cell.row);

            if (isValidTarget) {
              const sameAsPending =
                pendingTarget !== null &&
                pendingTarget.col === cell.col &&
                pendingTarget.row === cell.row;
              const mouseSettledHover =
                e.pointerType === 'mouse' &&
                hoveredCell !== null &&
                hoveredCell.col === cell.col &&
                hoveredCell.row === cell.row &&
                performance.now() - hoveredSince >= 120;

              setInspectedEnemy(null);
              if (sameAsPending || mouseSettledHover) {
                executeOnCell(cell.col, cell.row);
              } else {
                pendingTarget = cell;
                syncTacticalVisuals(false);
              }
            } else {
              const clickedAlly = state.units.find(
                (u) => u.team === 'ALLY' && u.x === cell.col && u.y === cell.row,
              );
              setInspectedEnemy(null);
              if (isEchoSummonMode) {
                isEchoSummonMode = false;
                pendingTarget = null;
                syncTacticalVisuals(false);
              } else if (activeConsumableId) {
                activeConsumableId = null;
                pendingTarget = null;
                syncTacticalVisuals(false);
              } else if (clickedAlly) {
                selectedUnitId = clickedAlly.id;
                pendingTarget = null;
                syncTacticalVisuals(false);
              } else {
                pendingTarget = null;
                syncTacticalVisuals(false);
              }
            }
          }
        }
      }
    }
    if (activePointers.size === 0) {
      primaryPointerId = null;
      wasMultiTouch = false;
    }
  };

  const onPointerCancel = (e: PointerEvent) => {
    activePointers.delete(e.pointerId);
    if (e.pointerId === longPressPointerId) {
      cancelLongPress(true);
    }
    if (activePointers.size === 0) {
      primaryPointerId = null;
      wasMultiTouch = false;
    }
  };

  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerId === longPressPointerId) {
      cancelLongPress(true);
    }
  };

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  const onCanvasClick = (e: MouseEvent) => {
    if (performance.now() < swallowNextClickUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('pointercancel', onPointerCancel);
  dom.addEventListener('pointerleave', onPointerLeave);
  dom.addEventListener('contextmenu', onContextMenu);
  dom.addEventListener('click', onCanvasClick);

  // --- Desktop Keyboard WASD / Arrow Roaming & Q/E Stepped Rotation ---
  const pressedKeys = new Set<string>();
  const heldRotateKeys = new Set<string>();
  const keyForward = new THREE.Vector3();
  const keyRight = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  const onKeyDown = (e: KeyboardEvent) => {
    if (isOverlayModalOpen) return;
    const k = e.key.toLowerCase();
    if (
      appMode === 'RPG' &&
      mode === 'EXPLORE' &&
      activeEncounter === null &&
      !isSwitchingBiome &&
      !e.repeat &&
      activePrompt !== null &&
      (k === 'e' || e.code === 'Space' || k === ' ')
    ) {
      e.preventDefault();
      activateExplorePromptImpl();
      return;
    }
    if (k === 'q' || k === 'e') {
      if (e.ctrlKey || e.metaKey || e.altKey || isExploreRotationLocked()) return;
      if (!e.repeat && !heldRotateKeys.has(k) && !isSwitchingBiome) {
        heldRotateKeys.add(k);
        e.preventDefault();
        rotateCamera(k === 'q' ? -1 : 1);
      }
      return;
    }
    if (
      k === 'w' ||
      k === 'a' ||
      k === 's' ||
      k === 'd' ||
      k === 'arrowup' ||
      k === 'arrowdown' ||
      k === 'arrowleft' ||
      k === 'arrowright'
    ) {
      if (mode === 'EXPLORE' && !isSwitchingBiome) {
        e.preventDefault();
        pressedKeys.add(k);
        forcedPrompt = null;
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    pressedKeys.delete(k);
    heldRotateKeys.delete(k);
  };

  const onWindowBlur = () => {
    cancelLongPress(true);
    pressedKeys.clear();
    heldRotateKeys.clear();
    character.setVirtualJoystickVector(0, 0);
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      pressedKeys.clear();
      heldRotateKeys.clear();
      character.setVirtualJoystickVector(0, 0);
    }
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const onResize = (w: number, h: number) => {
    const aspect = Math.max(w / Math.max(h, 1), 0.1);
    const isPortrait = aspect < 1;

    if (transition) {
      const targetPose = computePresetPose(mode, w, h, activeZone);
      transition.endTarget.copy(targetPose.target);
      transition.endPitch = targetPose.pitch;
      transition.endDist = targetPose.dist;
      transition.endFov = targetPose.fov;
      transition.endPolar = targetPose.polar;
      transition.endMinDistance = targetPose.minDistance;
      transition.endMaxDistance = targetPose.maxDistance;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      return;
    }

    const params = getModeCameraParams(mode, isPortrait);
    const baseDist = mode === 'EXPLORE' ? savedExploreDist : savedTacticalDist;
    const dist = THREE.MathUtils.clamp(baseDist * params.scale, params.minDist, params.maxDist);

    if (mode === 'EXPLORE') {
      clampExploreTarget(controls.target, dist, aspect, isPortrait, params);
    }

    controls.minPolarAngle = params.polar;
    controls.maxPolarAngle = params.polar;
    controls.minDistance = params.minDist;
    controls.maxDistance = params.maxDist;
    applyAzimuthLock();

    offsetFromSpherical(currentYaw, params.pitch, dist, tmpOffset);
    camera.position.copy(controls.target).add(tmpOffset);
    camera.fov = computeFov(dist, aspect, isPortrait, params);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    controls.update();
  };

  const curOffset = new THREE.Vector3();
  const desiredFollowTarget = new THREE.Vector3();

  const onFrame = (dt: number, elapsed: number) => {
    if (yawAnim) {
      yawAnim.age += dt;
      const rawT = Math.min(yawAnim.age / yawAnim.duration, 1);
      currentYaw = THREE.MathUtils.lerp(yawAnim.startYaw, yawAnim.endYaw, easeOutCubic(rawT));
      if (rawT >= 1) {
        currentYaw = yawAnim.endYaw;
        yawAnim = null;
      }
    }

    if (portalPushAnim) {
      portalPushAnim.age += dt;
      const rawT = Math.min(portalPushAnim.age / portalPushAnim.duration, 1);
      const eased = easeInOutCubic(rawT);
      controls.target.lerpVectors(portalPushAnim.startTarget, portalPushAnim.endTarget, eased);
      const curDist = THREE.MathUtils.lerp(
        portalPushAnim.startDist,
        portalPushAnim.endDist,
        eased,
      );
      offsetFromSpherical(currentYaw, portalPushAnim.pitch, curDist, curOffset);
      camera.position.copy(controls.target).add(curOffset);
      camera.lookAt(controls.target);
    }

    if (transition) {
      transition.age += dt;
      const rawT = Math.min(transition.age / transition.duration, 1);
      const eased = easeInOutCubic(rawT);

      const curPitch = THREE.MathUtils.lerp(transition.startPitch, transition.endPitch, eased);
      const curDist = THREE.MathUtils.lerp(transition.startDist, transition.endDist, eased);
      currentYaw = THREE.MathUtils.lerp(transition.startYaw, transition.endYaw, eased);
      controls.target.lerpVectors(transition.startTarget, transition.endTarget, eased);
      offsetFromSpherical(currentYaw, curPitch, curDist, curOffset);
      camera.position.copy(controls.target).add(curOffset);
      camera.fov = THREE.MathUtils.lerp(transition.startFov, transition.endFov, eased);
      camera.updateProjectionMatrix();
      camera.lookAt(controls.target);

      if (rawT >= 1) {
        currentYaw = transition.endYaw;
        controls.minPolarAngle = transition.endPolar;
        controls.maxPolarAngle = transition.endPolar;
        controls.minDistance = transition.endMinDistance;
        controls.maxDistance = transition.endMaxDistance;
        applyAzimuthLock();
        transition = null;
        controls.enabled = true;
        controls.update();
      }
    }

    if (mode === 'EXPLORE' && !isSwitchingBiome) {
      // Keyboard roaming (paused while dialogue / shop / inventory modal is open)
      if (!isOverlayModalOpen && pressedKeys.size > 0) {
        let fwdInput = 0;
        let rightInput = 0;
        if (pressedKeys.has('w') || pressedKeys.has('arrowup')) fwdInput += 1;
        if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) fwdInput -= 1;
        if (pressedKeys.has('d') || pressedKeys.has('arrowright')) rightInput += 1;
        if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) rightInput -= 1;

        if (fwdInput !== 0 || rightInput !== 0) {
          camera.getWorldDirection(keyForward);
          keyForward.y = 0;
          if (keyForward.lengthSq() > 0.0001) {
            keyForward.normalize();
          } else {
            keyForward.set(0, 0, -1);
          }
          keyRight.crossVectors(keyForward, worldUp).normalize();
          character.setKeyboardDirection(
            keyForward.x * fwdInput + keyRight.x * rightInput,
            keyForward.z * fwdInput + keyRight.z * rightInput,
          );
        } else {
          character.setKeyboardDirection(0, 0);
        }
      } else {
        character.setKeyboardDirection(0, 0);
      }

      const pos = character.getPosition();

      // Forest & culvert roaming enemies: tick post-retreat cooldowns and trigger encounters on proximity
      if (
        (ctx.currentBiome.id === 'wild_forest' || ctx.currentBiome.id === 'sluice_dungeon') &&
        ctx.diorama.roamingEnemies
      ) {
        if (!isOverlayModalOpen && !activeEncounter && !isSwitchingBiome) {
          tickForestCooldowns(forestTracker, dt);
          syncRoamingEnemyVisuals();
          const triggeredId = findTriggeredRoamingEnemy(
            forestTracker,
            ctx.diorama.roamingEnemies.map((a) => {
              const ep = a.getPosition();
              return { spawnId: a.spawnId, x: ep.x, z: ep.z, aggroRadius: a.aggroRadius };
            }),
            pos.x,
            pos.z,
            getActiveOverworldEnemySpecs(),
          );
          if (triggeredId) {
            startForestEncounter(triggeredId);
          }
        } else {
          syncRoamingEnemyVisuals();
        }
      }

      // Combined proximity check for Portal Doors (prompt only, explicit confirm required) + Interactables
      let bestPrompt: ExplorePrompt | null = null;
      let bestDist = Infinity;

      for (const p of getPortalsForDiorama()) {
        const dp = Math.hypot(pos.x - p.position.x, pos.z - p.position.z);
        if (dp <= p.interactRadius && dp < bestDist) {
          bestDist = dp;
          bestPrompt = { kind: 'portal', portal: p, label: p.label };
        }
      }

      if (ctx.diorama.interactables) {
        for (const item of ctx.diorama.interactables) {
          if (item.isAvailable && !item.isAvailable()) continue;
          const di = Math.hypot(pos.x - item.position.x, pos.z - item.position.z);
          if (di <= item.interactRadius && di < bestDist) {
            bestDist = di;
            bestPrompt = { kind: 'interactable', interactable: item, label: item.label };
          }
        }
      }

      if (isOverlayModalOpen || activeEncounter !== null) {
        setExplorePrompt(null);
      } else if (bestPrompt) {
        setExplorePrompt(bestPrompt);
      } else if (forcedPrompt && forcedPrompt.kind !== 'portal') {
        if (
          forcedPrompt.kind === 'interactable' &&
          forcedPrompt.interactable.isAvailable &&
          !forcedPrompt.interactable.isAvailable()
        ) {
          forcedPrompt = null;
          setExplorePrompt(null);
        } else {
          setExplorePrompt(forcedPrompt);
        }
      } else {
        setExplorePrompt(null);
      }
    }

    // Lock fixed pitch + due-south yaw in explore (stepped yaw in tactical) while preserving wheel/pinch zoom
    if (!transition && !isSwitchingBiome) {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const aspect = Math.max(w / Math.max(h, 1), 0.1);
      const isPortrait = aspect < 1;
      const params = getModeCameraParams(mode, isPortrait);

      const rawDist = camera.position.distanceTo(controls.target);
      let effectiveDist = THREE.MathUtils.clamp(rawDist, params.minDist, params.maxDist);
      if (mode === 'EXPLORE' && activeEncounter && formationView) {
        const fc = formationView.getCenter();
        desiredFollowTarget.set(
          fc.x,
          fc.y + 0.56,
          fc.z + (isPortrait ? 0.92 : 0.48),
        );
        const targetAlpha = 1 - Math.exp(-7.5 * dt);
        controls.target.lerp(desiredFollowTarget, targetAlpha);
        const combatFocusDist = THREE.MathUtils.clamp(
          isPortrait ? 10.6 : 8.6,
          params.minDist * 0.72,
          params.maxDist,
        );
        effectiveDist = THREE.MathUtils.lerp(rawDist, combatFocusDist, targetAlpha);
      } else if (mode === 'EXPLORE') {
        if (preCombatExploreDist !== null) {
          const restoreDist = THREE.MathUtils.clamp(
            preCombatExploreDist * params.scale,
            params.minDist,
            params.maxDist,
          );
          const distAlpha = 1 - Math.exp(-6.5 * dt);
          effectiveDist = THREE.MathUtils.lerp(rawDist, restoreDist, distAlpha);
          if (Math.abs(effectiveDist - restoreDist) < 0.08) {
            effectiveDist = restoreDist;
            preCombatExploreDist = null;
          }
        } else {
          savedExploreDist = effectiveDist / params.scale;
        }
        getExploreTarget(effectiveDist, aspect, isPortrait, params, desiredFollowTarget);
        const alpha = 1 - Math.exp(-(isLargeBiome() ? 6.5 : 8.0) * dt);
        controls.target.lerp(desiredFollowTarget, alpha);
        clampExploreTarget(controls.target, effectiveDist, aspect, isPortrait, params);
      } else {
        savedTacticalDist = effectiveDist / params.scale;
        const z = activeZone;
        const cx = z.originX + z.cols * z.cellSize * 0.5;
        const cz = z.originZ + z.rows * z.cellSize * 0.5;
        controls.target.set(cx, z.elevation - 0.35, cz + 0.2);
      }

      controls.minPolarAngle = params.polar;
      controls.maxPolarAngle = params.polar;
      controls.minDistance = activeEncounter && formationView ? params.minDist * 0.7 : params.minDist;
      controls.maxDistance = params.maxDist;
      applyAzimuthLock();

      offsetFromSpherical(currentYaw, params.pitch, effectiveDist, curOffset);
      camera.position.copy(controls.target).add(curOffset);
      camera.lookAt(controls.target);

      const targetFov = computeFov(effectiveDist, aspect, isPortrait, params);
      if (Math.abs(targetFov - camera.fov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }

      if (formationView) {
        camera.updateMatrixWorld();
        const anchors = formationView.update(dt, elapsed, camera, w, h);
        emitOverworldAnchors(anchors);
      }
    } else if (formationView) {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.updateMatrixWorld();
      const anchors = formationView.update(dt, elapsed, camera, w, h);
      emitOverworldAnchors(anchors);
    }
  };

  syncCharacterDustState();
  ctx.setResizeHook(onResize);
  ctx.setFrameHook(onFrame);

  return {
    getMode: () => mode,
    getAppMode: () => appMode,
    getBiomeId: () => ctx.currentBiome.id,
    getActiveZoneName: () =>
      (ctx.currentBiome.tacticalZones?.length ?? 0) > 1 ? activeZone.name : null,
    getRoguelikeSnapshot: () => rogueRun.getSnapshot(),
    getRpgProfile: () => rpgProfile.getState(),
    getWeather: () => ctx.getOverworldWeather(),
    cycleWeather() {
      const next = ctx.cycleOverworldWeather();
      for (const cb of weatherListeners) cb(next);
      return next;
    },
    setMode: applyMode,
    toggleMode() {
      if (isPlayingEnemyTurn || isOverlayModalOpen) return;
      if (appMode === 'ROGUELIKE') {
        exitRoguelikeToRpg();
        return;
      }
      if (mode === 'EXPLORE' && ctx.currentBiome.hasTacticalMode === false) return;
      applyMode(mode === 'EXPLORE' ? 'TACTICAL' : 'EXPLORE');
    },
    enterTacticalZone,
    switchBiome,
    rotateCamera,
    activatePortal() {
      if (activePrompt?.kind === 'portal') {
        activateExplorePromptImpl();
      }
    },
    activateExplorePrompt: activateExplorePromptImpl,
    openRoguelikePrep,
    setRoguelikeDifficulty,
    stepRoguelikeDifficulty,
    setRoguelikePusherPersona,
    setRoguelikeObserverPersona,
    startRoguelikeRun,
    advanceRoguelikeNode,
    restartRoguelikeRun,
    exitRoguelikeToRpg,
    getLastDeepSimReward: () => (lastDeepSimReward ? { ...lastDeepSimReward } : null),
    startForestEncounter,
    submitJrpgCommand,
    retreatOverworldEncounter,
    closeOverworldEncounter,
    playFormationLunge,
    playFormationHitRecoil,
    playFormationDefeatFade,
    setFormationHighlight,
    getOverworldEncounter: () => activeEncounter,
    toggleEchoSummon,
    buyConsumable(id: ConsumableId) {
      const res = rpgProfile.buyConsumable(id);
      if (res.ok) {
        rpgProfileDirty = true;
        emitRpgProfile();
      }
      return res;
    },
    buyEquipment(id: EquipmentId) {
      const res = rpgProfile.buyEquipment(id);
      if (res.ok) {
        rpgProfileDirty = true;
        emitRpgProfile();
      }
      return res;
    },
    buyOverworldGear(gearId: OverworldGearId) {
      const res = rpgProfile.buyOverworldGear(gearId);
      if (res.ok) {
        emitRpgProfile();
      }
      return res;
    },
    equipItem(unitId: AllyUnitId, itemId: EquipmentId) {
      const res = rpgProfile.equipItem(unitId, itemId);
      if (res.ok) {
        rpgProfileDirty = true;
        emitRpgProfile();
      }
      return res;
    },
    unequipSlot(unitId: AllyUnitId, slot: EquipmentSlot) {
      const res = rpgProfile.unequipSlot(unitId, slot);
      if (res.ok) {
        rpgProfileDirty = true;
        emitRpgProfile();
      }
      return res;
    },
    openChest(chestId: string) {
      const res = rpgProfile.openChest(chestId);
      if (res.ok) {
        rpgProfileDirty = true;
        emitRpgProfile();
      }
      return res;
    },
    recordNpcTalk(npcId: string) {
      const count = rpgProfile.recordNpcTalk(npcId);
      emitRpgProfile();
      return count;
    },
    acceptParcelQuest() {
      const res = rpgProfile.acceptParcelQuest();
      if (res.ok) {
        emitRpgProfile();
      }
      return res;
    },
    collectParcel() {
      const res = rpgProfile.collectParcel();
      if (res.ok) {
        emitRpgProfile();
      }
      return res;
    },
    completeParcelQuest() {
      const res = rpgProfile.completeParcelQuest();
      if (res.ok) {
        rpgProfileDirty = true;
        emitRpgProfile();
      }
      return res;
    },
    inspectRustyBox() {
      const res = rpgProfile.inspectRustyBox();
      emitRpgProfile();
      return res;
    },
    markRustyBoxNpcAsked(npc: 'chen' | 'shopkeeper' | 'zhou') {
      rpgProfile.markRustyBoxNpcAsked(npc);
      emitRpgProfile();
    },
    searchTownSackPile() {
      const res = rpgProfile.searchTownSackPile();
      if (res.ok) {
        emitRpgProfile();
      }
      return res;
    },
    handOverFlourSlipToZhou() {
      const res = rpgProfile.handOverFlourSlipToZhou();
      if (res.ok) {
        emitRpgProfile();
      }
      return res;
    },
    openRustyWindmillBox() {
      const res = rpgProfile.openRustyWindmillBox();
      if (res.ok) {
        emitRpgProfile();
      }
      return res;
    },
    unlockForestSluiceGate() {
      const res = rpgProfile.unlockForestSluiceGate();
      emitRpgProfile();
      return res;
    },
    openDungeonBridgeValve() {
      const res = rpgProfile.openDungeonBridgeValve();
      emitRpgProfile();
      return res;
    },
    openDungeonEastShortcutValve() {
      const res = rpgProfile.openDungeonEastShortcutValve();
      emitRpgProfile();
      return res;
    },
    claimDungeonSideChest() {
      const res = rpgProfile.claimDungeonSideChest();
      emitRpgProfile();
      return res;
    },
    claimDungeonBossReward() {
      const res = rpgProfile.claimDungeonBossReward();
      emitRpgProfile();
      return res;
    },
    applyTuningRecipe(recipeId: TuningRecipeId) {
      const res = rpgProfile.applyTuningRecipe(recipeId);
      if (res.ok) {
        emitRpgProfile();
      }
      return res;
    },
    equipPartyGear(charId: RpgCharacterId, slot: RpgGearSlot, gearId: OverworldGearId) {
      const res = rpgProfile.equipPartyGear(charId, slot, gearId);
      if (res.ok) {
        syncOverworldWalkSpeed();
        emitRpgProfile();
      }
      return res;
    },
    unequipPartyGear(charId: RpgCharacterId, slot: RpgGearSlot) {
      const res = rpgProfile.unequipPartyGear(charId, slot);
      if (res.ok) {
        syncOverworldWalkSpeed();
        emitRpgProfile();
      }
      return res;
    },
    setPartySkillSlot(charId: RpgCharacterId, slotIndex: number, skillId: string) {
      const res = rpgProfile.setPartySkillSlot(charId, slotIndex, skillId);
      if (res.ok) {
        emitRpgProfile();
      }
      return res;
    },
    setVirtualJoystickVector(moveX: number, moveZ: number) {
      if (
        appMode !== 'RPG' ||
        mode !== 'EXPLORE' ||
        isOverlayModalOpen ||
        activeEncounter !== null ||
        isSwitchingBiome
      ) {
        character.setVirtualJoystickVector(0, 0);
        return;
      }
      character.setVirtualJoystickVector(moveX, moveZ);
      if (moveX !== 0 || moveZ !== 0) {
        forcedPrompt = null;
      }
    },
    setModalBlocked(blocked: boolean) {
      isOverlayModalOpen = blocked;
      if (blocked) {
        pressedKeys.clear();
        character.setVirtualJoystickVector(0, 0);
        character.stopMovement();
      }
    },
    selectUnit(unitId: string) {
      if (isPlayingEnemyTurn) return;
      activeConsumableId = null;
      isEchoSummonMode = false;
      selectedUnitId = unitId;
      pendingTarget = null;
      setInspectedEnemy(null);
      syncTacticalVisuals(false);
    },
    selectSkill(skill: SkillType) {
      if (isPlayingEnemyTurn) return;
      activeConsumableId = null;
      isEchoSummonMode = false;
      selectedSkill = skill;
      pendingTarget = null;
      setInspectedEnemy(null);
      syncTacticalVisuals(false);
    },
    selectConsumable(id: ConsumableId | null) {
      if (isPlayingEnemyTurn || appMode !== 'RPG' || mode !== 'TACTICAL') return;
      isEchoSummonMode = false;
      pendingTarget = null;
      setInspectedEnemy(null);
      if (!id) {
        activeConsumableId = null;
        syncTacticalVisuals(false);
        return;
      }
      if (id === 'HOT_COCOA') {
        activeConsumableId = null;
        const evt = rpgEngine.executeConsumable('HOT_COCOA');
        handleFeedback(evt, false);
        return;
      }
      if (rpgEngine.getValidConsumableTargets(id).length === 0) {
        activeConsumableId = null;
        emitToast(
          id === 'HERB_BANDAGE' ? '全员生命已满，无需使用草药绷带' : '当前没有可用目标格',
        );
        syncTacticalVisuals(false);
        return;
      }
      activeConsumableId = id;
      syncTacticalVisuals(false);
    },
    undo() {
      if (isPlayingEnemyTurn) return;
      activeConsumableId = null;
      isEchoSummonMode = false;
      setInspectedEnemy(null);
      const evt = getEngine().undo();
      handleFeedback(evt, true);
    },
    reset() {
      if (isPlayingEnemyTurn) return;
      activeConsumableId = null;
      isEchoSummonMode = false;
      setInspectedEnemy(null);
      let evt: ActionFeedbackEvent;
      if (appMode === 'RPG') {
        rpgEngine.loadStage(activeZone.stage, undefined, getRpgBattleOptions());
        rpgProfileDirty = false;
        rpgVictoryRewarded = false;
        victoryGoldGained = 0;
        evt = { kind: 'RESET', message: '已重塑本局' };
      } else {
        evt = rogueEngine.reset();
      }
      selectedUnitId = 'ally-observer';
      selectedSkill = 'INSIGHT';
      handleFeedback(evt, true);
    },
    endTurn() {
      if (isPlayingEnemyTurn) return;
      cancelLongPress(true);
      activeConsumableId = null;
      isEchoSummonMode = false;
      setInspectedEnemy(null);
      pendingTarget = null;
      const evt = getEngine().endTurn();
      const steps = evt.turnSteps;
      if (evt.kind !== 'END_TURN' || !steps || steps.length === 0) {
        handleFeedback(evt, true);
        return;
      }

      isPlayingEnemyTurn = true;
      ctx.tacticalUnits.setPlayerTurnActive(false);
      ctx.tacticalGrid.clearValidTargets();
      ctx.tacticalGrid.setActionPreview(null);
      ctx.tacticalGrid.setHighlightedCell(null);
      if (lastHudState) {
        const lockedState: TacticalHUDState = {
          ...lastHudState,
          previewText: null,
          previewTone: 'neutral',
          inputLocked: true,
        };
        for (const cb of hudListeners) cb(lockedState);
      }

      const stepMs =
        steps.length <= 3 ? 350 : Math.max(240, Math.floor(1050 / steps.length));

      steps.forEach((step, idx) => {
        const timerId = window.setTimeout(() => {
          if (step.toX !== step.fromX || step.toY !== step.fromY) {
            ctx.tacticalUnits.moveStandeeTo(step.enemyId, step.toX, step.toY);
          }

          if (step.kind === 'BOSS_CROSS_RAY') {
            for (const branch of step.crossRays ?? []) {
              if (branch.endX !== branch.fromX || branch.endY !== branch.fromY) {
                ctx.tacticalUnits.playSniperFlash(
                  branch.fromX,
                  branch.fromY,
                  branch.endX,
                  branch.endY,
                  branch.isFriendlyFire,
                  branch.isFriendlyFire ? undefined : '#e08aff',
                );
              }
              if (branch.damageDealt > 0 && branch.hitX !== undefined && branch.hitY !== undefined) {
                ctx.tacticalUnits.spawnBurst(branch.hitX, branch.hitY, 'BOSS_PHASE');
                emitWorldFloat(`-${branch.damageDealt} HP`, branch.hitX, branch.hitY, 'damage');
                if (branch.isFriendlyFire) {
                  emitWorldFloat('友军误伤!', branch.hitX, branch.hitY, 'friendly', -24);
                }
                if (branch.refractionStunned) {
                  emitWorldFloat('折射失稳 · 下回合跳过!', branch.hitX, branch.hitY, 'friendly', -42);
                }
              }
            }
            ctx.triggerJuice(0.08, 0.14);
            if (step.bossPhaseChangedTo === 2) {
              ctx.tacticalUnits.spawnBurst(step.toX, step.toY, 'BOSS_PHASE');
              emitWorldFloat('阶段二 · 裂镜重映!', step.toX, step.toY, 'boss', -38);
            }
          } else if (step.kind === 'BOSS_SWAP_RAY') {
            if (
              step.swapTargetId &&
              step.swapFromX !== undefined &&
              step.swapFromY !== undefined &&
              step.swapToX !== undefined &&
              step.swapToY !== undefined
            ) {
              ctx.tacticalUnits.playBossSwapFlash(
                step.swapFromX,
                step.swapFromY,
                step.swapToX,
                step.swapToY,
              );
              ctx.tacticalUnits.spawnBurst(step.swapFromX, step.swapFromY, 'BOSS_SWAP');
              ctx.tacticalUnits.spawnBurst(step.swapToX, step.swapToY, 'BOSS_SWAP');
              ctx.tacticalUnits.moveStandeeTo(step.enemyId, step.swapToX, step.swapToY);
              ctx.tacticalUnits.moveStandeeTo(step.swapTargetId, step.swapFromX, step.swapFromY);
              emitWorldFloat('镜影换位!', step.swapToX, step.swapToY, 'boss', -24);
            }
            ctx.tacticalUnits.playSniperFlash(
              step.toX,
              step.toY,
              step.rayEndX ?? step.targetX,
              step.rayEndY ?? step.targetY,
              step.isFriendlyFire,
              step.isFriendlyFire ? undefined : '#e08aff',
            );
            if (step.damageDealt > 0 && step.hitX !== undefined && step.hitY !== undefined) {
              ctx.tacticalUnits.spawnBurst(step.hitX, step.hitY, 'BOSS_PHASE');
              ctx.triggerJuice(0.07, 0.12);
              emitWorldFloat(`-${step.damageDealt} HP`, step.hitX, step.hitY, 'damage');
              if (step.isFriendlyFire) {
                emitWorldFloat('友军误伤!', step.hitX, step.hitY, 'friendly', -24);
              }
              if (step.refractionStunned) {
                emitWorldFloat('折射失稳 · 下回合跳过!', step.hitX, step.hitY, 'friendly', -42);
              }
            }
            if (
              step.spawnedKind === 'REAL_ENEMY' &&
              step.spawnedX !== undefined &&
              step.spawnedY !== undefined
            ) {
              ctx.tacticalUnits.playWeaverCast(step.enemyId, step.spawnedX, step.spawnedY, false);
              ctx.tacticalUnits.spawnBurst(step.spawnedX, step.spawnedY, 'PHANTOM_DISSOLVE');
              emitWorldFloat('映出空风衣', step.spawnedX, step.spawnedY, 'weaver');
            }
          } else if (step.kind === 'SNIPER_RAY') {
            ctx.tacticalUnits.playSniperFlash(
              step.toX,
              step.toY,
              step.rayEndX ?? step.targetX,
              step.rayEndY ?? step.targetY,
              step.isFriendlyFire,
            );
            if (step.damageDealt > 0 && step.hitX !== undefined && step.hitY !== undefined) {
              ctx.tacticalUnits.spawnBurst(step.hitX, step.hitY, 'SNIPER_SHOT');
              ctx.triggerJuice(0.06, 0.11);
              emitWorldFloat(`-${step.damageDealt} HP`, step.hitX, step.hitY, 'damage');
              if (step.isFriendlyFire) {
                emitWorldFloat('友军误伤!', step.hitX, step.hitY, 'friendly', -24);
              }
              if (step.refractionStunned) {
                emitWorldFloat('折射失稳 · 下回合跳过!', step.hitX, step.hitY, 'friendly', -42);
              }
            }
            if (step.bossPhaseChangedTo === 2 && step.hitX !== undefined && step.hitY !== undefined) {
              ctx.tacticalUnits.spawnBurst(step.hitX, step.hitY, 'BOSS_PHASE');
              emitWorldFloat('阶段二 · 裂镜重映!', step.hitX, step.hitY, 'boss', -38);
            }
          } else if (step.kind === 'MELEE') {
            ctx.tacticalUnits.playMeleeLunge(step.enemyId, step.targetX, step.targetY);
            if (step.damageDealt > 0 && step.hitX !== undefined && step.hitY !== undefined) {
              ctx.tacticalUnits.spawnBurst(step.hitX, step.hitY, 'PUSH_SPARK');
              ctx.triggerJuice(0.05, 0.09);
              emitWorldFloat(`-${step.damageDealt} HP`, step.hitX, step.hitY, 'damage');
              if (step.isFriendlyFire) {
                emitWorldFloat('友军误伤!', step.hitX, step.hitY, 'friendly', -24);
              }
            }
            if (step.bossPhaseChangedTo === 2 && step.hitX !== undefined && step.hitY !== undefined) {
              ctx.tacticalUnits.spawnBurst(step.hitX, step.hitY, 'BOSS_PHASE');
              emitWorldFloat('阶段二 · 裂镜重映!', step.hitX, step.hitY, 'boss', -38);
            }
          } else if (step.kind === 'REPOSITION') {
            emitWorldFloat('调整机位', step.toX, step.toY, 'weaver');
          } else {
            const isPhantomSpawn = step.spawnedKind === 'PHANTOM_ENEMY';
            ctx.tacticalUnits.playWeaverCast(
              step.enemyId,
              step.targetX,
              step.targetY,
              isPhantomSpawn,
            );
            ctx.tacticalUnits.spawnBurst(
              step.targetX,
              step.targetY,
              isPhantomSpawn ? 'PHANTOM_DISSOLVE' : 'RIFT_SHATTER',
            );
            emitWorldFloat(
              isPhantomSpawn ? '映出空风衣' : '滴落裂隙',
              step.targetX,
              step.targetY,
              'weaver',
            );
          }
        }, idx * stepMs);
        playbackTimers.push(timerId);
      });

      const doneId = window.setTimeout(() => {
        clearPlaybackTimers();
        handleFeedback(evt, true, true);
      }, steps.length * stepMs + 60);
      playbackTimers.push(doneId);
    },
    clearEnemyInspect() {
      setInspectedEnemy(null);
    },
    onModeChange(listener) {
      modeListeners.add(listener);
      return () => modeListeners.delete(listener);
    },
    onBiomeChange(listener) {
      biomeListeners.add(listener);
      return () => biomeListeners.delete(listener);
    },
    onPortalPromptChange(listener) {
      portalListeners.add(listener);
      return () => portalListeners.delete(listener);
    },
    onFadeChange(listener) {
      fadeListeners.add(listener);
      return () => fadeListeners.delete(listener);
    },
    onHudChange(listener) {
      hudListeners.add(listener);
      return () => hudListeners.delete(listener);
    },
    onToast(listener) {
      toastListeners.add(listener);
      return () => toastListeners.delete(listener);
    },
    onApGain(listener) {
      apGainListeners.add(listener);
      return () => apGainListeners.delete(listener);
    },
    onWorldFloat(listener) {
      worldFloatListeners.add(listener);
      return () => worldFloatListeners.delete(listener);
    },
    onEnemyInspect(listener) {
      inspectListeners.add(listener);
      return () => inspectListeners.delete(listener);
    },
    onRoguelikeChange(listener) {
      roguelikeListeners.add(listener);
      return () => roguelikeListeners.delete(listener);
    },
    onRpgProfileChange(listener) {
      rpgProfileListeners.add(listener);
      return () => rpgProfileListeners.delete(listener);
    },
    onWorldInteract(listener) {
      worldInteractListeners.add(listener);
      return () => worldInteractListeners.delete(listener);
    },
    onOverworldEncounterChange(listener) {
      overworldEncounterListeners.add(listener);
      return () => overworldEncounterListeners.delete(listener);
    },
    onOverworldAnchorsChange(listener) {
      overworldAnchorListeners.add(listener);
      return () => overworldAnchorListeners.delete(listener);
    },
    onWeatherChange(listener) {
      weatherListeners.add(listener);
      return () => weatherListeners.delete(listener);
    },
    onAudioCue(listener) {
      audioCueListeners.add(listener);
      return () => audioCueListeners.delete(listener);
    },
    dispose() {
      character.setFootstepListener(null);
      clearRewardTimer();
      clearPlaybackTimers();
      if (switchTimer !== null) {
        window.clearTimeout(switchTimer);
        switchTimer = null;
      }
      disposeFormationView();
      ctx.setFrameHook(null);
      ctx.setResizeHook(null);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerCancel);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.removeEventListener('contextmenu', onContextMenu);
      dom.removeEventListener('click', onCanvasClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      modeListeners.clear();
      biomeListeners.clear();
      portalListeners.clear();
      fadeListeners.clear();
      hudListeners.clear();
      toastListeners.clear();
      apGainListeners.clear();
      worldFloatListeners.clear();
      inspectListeners.clear();
      roguelikeListeners.clear();
      rpgProfileListeners.clear();
      worldInteractListeners.clear();
      overworldEncounterListeners.clear();
      overworldAnchorListeners.clear();
      weatherListeners.clear();
      audioCueListeners.clear();
      controls.enabled = true;
    },
  };
}
