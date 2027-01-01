import './style.css';
import { createProceduralAudio } from './audio/ProceduralAudio';
import { OVERWORLD_BIOME_LIST, getBiome } from './biomes';
import { createSceneBridge } from './bridge/SceneBridge';
import { resolveAmbienceProfile, type AudioAppMode } from './logic/AudioState';
import { OVERWORLD_TO_BIOME_ID } from './logic/OverworldMap';
import {
  CHEST_FOREST_HIDDEN_ID,
  CHEST_MEADOW_ID,
  CHEST_NORTH_CITY_ALLEY_ID,
  CHEST_NORTH_CITY_STREET_ID,
  CHEST_PLATEAU_ID,
  RpgProfileManager,
} from './logic/RpgInventory';
import { initStationScene } from './render/SceneSetup';
import { mountAudioToggle } from './ui/AudioToggle';
import { mountCameraRotateControls } from './ui/CameraRotateControls';
import { mountCharacterPanelUI } from './ui/CharacterPanelUI';
import { mountDialogueUI } from './ui/DialogueUI';
import { mountEnemyInspector } from './ui/EnemyInspector';
import { mountInventoryUI } from './ui/InventoryUI';
import { mountModeToggle } from './ui/ModeToggle';
import { mountOverlayLabel } from './ui/OverlayLabel';
import { mountOverworldCombatOverlay } from './ui/OverworldCombatOverlay';
import { mountBiomeFadeOverlay, mountPortalPrompt } from './ui/PortalPrompt';
import { mountRoguelikeUI } from './ui/RoguelikeUI';
import { mountShopUI } from './ui/ShopUI';
import { mountTacticalHUD } from './ui/TacticalHUD';
import { mountVirtualJoystick } from './ui/VirtualJoystick';
import { mountWeatherToggle } from './ui/WeatherToggle';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Missing #app mount node.');
}

const audio = createProceduralAudio();
const rpgProfile = new RpgProfileManager();
const initialBiome = getBiome(OVERWORLD_TO_BIOME_ID[rpgProfile.getState().currentRegion]);
const sceneCtx = initStationScene(appRoot, initialBiome);
const bridge = createSceneBridge(sceneCtx, rpgProfile);

const label = mountOverlayLabel(
  appRoot,
  OVERWORLD_BIOME_LIST.map((b) => ({ id: b.id, name: b.name })),
  bridge.getBiomeId(),
  bridge.getMode(),
  (biomeId) => bridge.switchBiome(biomeId),
);

// Top-right container housing 「🎒 整备」, compact gold/quest status, and weather + mute pills
const topRightBar = document.createElement('div');
topRightBar.className = 'top-right-bar';
const topRightActions = document.createElement('div');
topRightActions.className = 'top-right-actions';
topRightBar.appendChild(topRightActions);
appRoot.appendChild(topRightBar);

const toggle = mountModeToggle(appRoot, bridge.getMode(), () => {
  audio.playSfx('ui_click');
  bridge.toggleMode();
});
const rotateControls = mountCameraRotateControls(appRoot, bridge.getMode(), (step) => {
  audio.playSfx('ui_click');
  bridge.rotateCamera(step);
});

const portalPrompt = mountPortalPrompt(appRoot, () => {
  audio.playSfx('ui_click');
  bridge.activateExplorePrompt();
});
const fadeOverlay = mountBiomeFadeOverlay(appRoot);

const hud = mountTacticalHUD(appRoot, {
  onSelectUnit: (id) => bridge.selectUnit(id),
  onSelectSkill: (skill) => bridge.selectSkill(skill),
  onSelectConsumable: (id) => bridge.selectConsumable(id),
  onToggleEchoSummon: () => bridge.toggleEchoSummon(),
  onUndo: () => bridge.undo(),
  onReset: () => bridge.reset(),
  onEndTurn: () => bridge.endTurn(),
  onReturnExplore: () => bridge.setMode('EXPLORE'),
});

const enemyInspector = mountEnemyInspector(appRoot, () => bridge.clearEnemyInspect());

let syncModalBlocked = () => {};

const dialogueUI = mountDialogueUI(
  appRoot,
  () => syncModalBlocked(),
  () => audio.playSfx('ui_click'),
);
const shopUI = mountShopUI(appRoot, {
  onBuyConsumable: (id) => bridge.buyConsumable(id),
  onBuyOverworldGear: (gearId) => bridge.buyOverworldGear(gearId),
  onBuyEquipment: (id) => bridge.buyEquipment(id),
  onPurchaseSuccess: () => audio.playSfx('chest_open'),
  onUiClick: () => audio.playSfx('ui_click'),
  onVisibilityChange: () => syncModalBlocked(),
});
let inventoryUI: ReturnType<typeof mountInventoryUI> | null = null;
const characterPanelUI = mountCharacterPanelUI(appRoot, topRightActions, {
  onEquipGear: (charId, slot, gearId) => bridge.equipPartyGear(charId, slot, gearId),
  onUnequipGear: (charId, slot) => bridge.unequipPartyGear(charId, slot),
  onSetSkillSlot: (charId, slotIndex, skillId) =>
    bridge.setPartySkillSlot(charId, slotIndex, skillId),
  onUiClick: () => audio.playSfx('ui_click'),
  onVisibilityChange: (open) => {
    if (open) {
      portalPrompt.hide();
      dialogueUI.close();
      shopUI.close();
      inventoryUI?.close();
    }
    syncModalBlocked();
  },
});
inventoryUI = mountInventoryUI(appRoot, topRightActions, topRightBar, {
  onEquipItem: (unitId, itemId) => bridge.equipItem(unitId, itemId),
  onUnequipSlot: (unitId, slot) => bridge.unequipSlot(unitId, slot),
  onApplyTuning: (recipeId) => {
    const res = bridge.applyTuningRecipe(recipeId);
    audio.playSfx(res.ok ? 'tuning_craft' : 'ui_click');
    return res;
  },
  onUiClick: () => audio.playSfx('ui_click'),
  onVisibilityChange: (open) => {
    if (open) {
      characterPanelUI.close();
    }
    syncModalBlocked();
  },
});
const combatOverlay = mountOverworldCombatOverlay(appRoot, {
  onSubmitCommand: (cmd) => bridge.submitJrpgCommand(cmd),
  onRetreat: () => bridge.retreatOverworldEncounter(),
  onClose: () => bridge.closeOverworldEncounter(),
  onPlaybackCue: (cue) => {
    if (cue.kind === 'lunge') {
      bridge.playFormationLunge(cue.attackerId, cue.targetId);
    } else if (cue.kind === 'recoil') {
      bridge.playFormationHitRecoil(cue.unitId);
    } else if (cue.kind === 'defeat') {
      bridge.playFormationDefeatFade(cue.unitId);
    } else if (cue.kind === 'highlight') {
      bridge.setFormationHighlight(cue.unitIds);
    }
  },
  onSfx: (kind, delayMs) => {
    audio.playSfx(kind, delayMs ? { delayMs } : undefined);
  },
  onVisibilityChange: () => {
    syncModalBlocked();
    syncChrome();
  },
});

const rogueUI = mountRoguelikeUI(
  appRoot,
  {
    onOpenPrep: () => bridge.openRoguelikePrep(),
    onStepDifficulty: (delta) => bridge.stepRoguelikeDifficulty(delta),
    onSelectPusherPersona: (id) => bridge.setRoguelikePusherPersona(id),
    onSelectObserverPersona: (id) => bridge.setRoguelikeObserverPersona(id),
    onStartRun: () => bridge.startRoguelikeRun(),
    onAdvanceNode: () => bridge.advanceRoguelikeNode(),
    onRestartRun: () => bridge.restartRoguelikeRun(),
    onExitToRpg: () => bridge.exitRoguelikeToRpg(),
  },
  topRightActions,
  sceneCtx.getPersonaAvatars(),
);

const topRightPills = document.createElement('div');
topRightPills.className = 'top-right-pills';
topRightBar.appendChild(topRightPills);

const weatherToggle = mountWeatherToggle(topRightPills, bridge.getWeather(), () => {
  audio.playSfx('ui_click');
  bridge.cycleWeather();
});

const audioToggle = mountAudioToggle(topRightPills, audio.isMuted(), () => {
  const nextMuted = audio.toggleMuted();
  audioToggle.setMuted(nextMuted);
  if (!nextMuted) {
    audio.playSfx('ui_click');
  }
});

const virtualJoystick = mountVirtualJoystick(appRoot, (x, z) => {
  bridge.setVirtualJoystickVector(x, z);
});

syncModalBlocked = () => {
  bridge.setModalBlocked(
    dialogueUI.isOpen() ||
      shopUI.isOpen() ||
      Boolean(inventoryUI?.isOpen()) ||
      characterPanelUI.isOpen() ||
      combatOverlay.isOpen(),
  );
  syncChrome();
};

const syncAmbience = () => {
  const appMode = bridge.getAppMode();
  const snap = bridge.getRoguelikeSnapshot();
  const inOverworldCombat = bridge.getOverworldEncounter() !== null || combatOverlay.isOpen();
  const audioAppMode: AudioAppMode =
    appMode === 'ROGUELIKE' || snap.phase !== 'INACTIVE'
      ? 'ROGUELIKE'
      : inOverworldCombat
        ? 'OVERWORLD_COMBAT'
        : 'EXPLORE';
  audio.setAmbience(
    resolveAmbienceProfile({
      appMode: audioAppMode,
      biomeId: bridge.getBiomeId(),
      weatherMode: bridge.getWeather(),
    }),
  );
};

const syncChrome = () => {
  const mode = bridge.getMode();
  const appMode = bridge.getAppMode();
  const snap = bridge.getRoguelikeSnapshot();
  const inOverworldCombat = bridge.getOverworldEncounter() !== null || combatOverlay.isOpen();
  const inRogueBattle = appMode === 'ROGUELIKE' && snap.phase === 'BATTLE';
  const showTactical = appMode === 'ROGUELIKE' ? inRogueBattle : mode === 'TACTICAL';
  const showExploreTopRight =
    appMode === 'RPG' && mode === 'EXPLORE' && !inOverworldCombat && snap.phase === 'INACTIVE';
  const currentBiome = getBiome(bridge.getBiomeId());
  const showModeToggle = appMode === 'ROGUELIKE' && inRogueBattle;
  const anyModalOpen =
    dialogueUI.isOpen() ||
    shopUI.isOpen() ||
    Boolean(inventoryUI?.isOpen()) ||
    characterPanelUI.isOpen() ||
    combatOverlay.isOpen();

  topRightBar.style.display = 'flex';
  topRightBar.classList.toggle('is-audio-only', !showExploreTopRight);
  topRightActions.style.display = showExploreTopRight ? 'flex' : 'none';
  characterPanelUI.setEntryVisible(showExploreTopRight);
  inventoryUI?.setEntryVisible(showExploreTopRight);
  rogueUI.setEntryVisible(false);
  weatherToggle.setVisible(showExploreTopRight && currentBiome.id !== 'sluice_dungeon');
  audioToggle.setVisible(true);
  virtualJoystick.setVisible(
    appMode === 'RPG' &&
      mode === 'EXPLORE' &&
      !inOverworldCombat &&
      !anyModalOpen &&
      snap.phase === 'INACTIVE',
  );
  label.setVisible(!inOverworldCombat);
  if (inOverworldCombat) {
    portalPrompt.hide();
  }
  if (inRogueBattle && snap.currentNode) {
    label.setRoguelikeTitle(
      `N${snap.difficulty} · ${snap.nodeIndex + 1}/${snap.totalNodes} · ${snap.currentNode.shortTitle}`,
    );
  } else {
    label.setRoguelikeTitle(null);
    label.setState(bridge.getBiomeId(), mode, bridge.getActiveZoneName());
  }
  toggle.setMode(mode);
  toggle.setVisible(showModeToggle);
  rotateControls.setMode(mode);
  rotateControls.setVisible(showTactical);
  hud.setVisible(showTactical);
  if (!showTactical) enemyInspector.render(null);
  if (mode === 'TACTICAL' || appMode === 'ROGUELIKE') {
    portalPrompt.hide();
    dialogueUI.close();
    shopUI.close();
    inventoryUI?.close();
    characterPanelUI.close();
    combatOverlay.close();
  }
  syncAmbience();
};

characterPanelUI.updateProfile(bridge.getRpgProfile());
inventoryUI.updateProfile(bridge.getRpgProfile());
rogueUI.render(bridge.getRoguelikeSnapshot(), bridge.getLastDeepSimReward());
syncChrome();

const unsubMode = bridge.onModeChange(() => syncChrome());
const unsubBiome = bridge.onBiomeChange(() => syncChrome());
const unsubWeather = bridge.onWeatherChange((weather) => {
  weatherToggle.setWeather(weather);
  syncAmbience();
});
const unsubAudioCue = bridge.onAudioCue((cue) => {
  if (cue.kind === 'footstep') {
    audio.playSfx('footstep', { surface: cue.surface });
  } else if (cue.kind === 'portal_transition') {
    audio.playSfx('portal_transition');
  }
});
const unsubRogue = bridge.onRoguelikeChange((snap) => {
  rogueUI.render(snap, bridge.getLastDeepSimReward());
  syncChrome();
});
const unsubRpgProfile = bridge.onRpgProfileChange((profile) => {
  characterPanelUI.updateProfile(profile);
  inventoryUI?.updateProfile(profile);
  shopUI.updateProfile(profile);
});
const unsubEncounter = bridge.onOverworldEncounterChange((snap) => {
  if (snap) {
    portalPrompt.hide();
    dialogueUI.close();
    shopUI.close();
    inventoryUI?.close();
    characterPanelUI.close();
  }
  combatOverlay.render(snap);
  syncChrome();
});
const unsubAnchors = bridge.onOverworldAnchorsChange((anchors) => {
  combatOverlay.updateAnchors(anchors);
});

const unsubWorldInteract = bridge.onWorldInteract((item) => {
  if (
    dialogueUI.isOpen() ||
    shopUI.isOpen() ||
    Boolean(inventoryUI?.isOpen()) ||
    characterPanelUI.isOpen() ||
    combatOverlay.isOpen()
  ) {
    return;
  }
  const profile = bridge.getRpgProfile();

  if (item.kind === 'npc_lin') {
    const q = profile.quests.rusty_box_quest;
    const showSlipHint = !q.slipTaken && (q.boxInspected || q.chenAsked || q.zhouAsked);
    const slipHintPage =
      '对了，要是替北旧城周叔找那张面粉提货单——前两天卸货时风大，多半压在铺子外头那堆旧麻袋底下啦，你尽管去翻找。';
    if (showSlipHint) {
      bridge.markRustyBoxNpcAsked('shopkeeper');
    }
    const withHint = (pages: string[]): string[] =>
      showSlipHint ? [...pages, slipHintPage] : pages;

    if (profile.questState === 'NOT_STARTED') {
      dialogueUI.open({
        speaker: '林伯 · 广场杂货铺',
        pages: withHint([
          '哟，今天晴昼河镇阳光真好。出门逛镇子或探林地前要带点热可可或者便携弹簧吗？',
          '对了，我刚才上北边高台送货，不小心把一只「黄铜包裹」落在东边木屋旁的草地上了，方便帮我找回来吗？',
        ]),
        options: [
          {
            label: '看看商品',
            primary: true,
            onSelect: () => shopUI.open(bridge.getRpgProfile()),
          },
          {
            label: '接下委托',
            onSelect: () => {
              const res = bridge.acceptParcelQuest();
              dialogueUI.open({
                speaker: '林伯 · 广场杂货铺',
                pages: [`多谢啦！${res.message}。顺着石阶走上高台，往东边木屋南面草地找找就行。`],
              });
            },
          },
        ],
      });
    } else if (profile.questState === 'ACCEPTED') {
      dialogueUI.open({
        speaker: '林伯 · 广场杂货铺',
        pages: withHint([
          '黄铜包裹大概落在北侧高台东边木屋旁的草丛边上，麻烦你多留意一下啦。需要补给随时挑！',
        ]),
        options: [
          {
            label: '看看商品',
            primary: true,
            onSelect: () => shopUI.open(bridge.getRpgProfile()),
          },
          {
            label: '稍后再说',
            onSelect: () => {},
          },
        ],
      });
    } else if (profile.questState === 'PARCEL_FOUND') {
      dialogueUI.open({
        speaker: '林伯 · 广场杂货铺',
        pages: withHint(['哎呀，你真把我的黄铜包裹找回来啦！里面是我祖父留下的老物件。']),
        options: [
          {
            label: '交付包裹',
            primary: true,
            onSelect: () => {
              const res = bridge.completeParcelQuest();
              dialogueUI.open({
                speaker: '林伯 · 广场杂货铺',
                pages: [
                  `真是太感谢了！${res.message}。`,
                  '这枚铜指虎让行者带上吧，推撞把异常体撞到一块儿时格外趁手。',
                ],
              });
            },
          },
          {
            label: '看看商品',
            onSelect: () => shopUI.open(bridge.getRpgProfile()),
          },
        ],
      });
    } else {
      dialogueUI.open({
        speaker: '林伯 · 广场杂货铺',
        pages: withHint([
          '多亏有你帮我找回包裹。小店随时备着热可可、绷带和烟雾弹，挑点需要的吧！',
        ]),
        options: [
          {
            label: '看看商品',
            primary: true,
            onSelect: () => shopUI.open(bridge.getRpgProfile()),
          },
          {
            label: '随便逛逛',
            onSelect: () => {},
          },
        ],
      });
    }
    return;
  }

  if (item.kind === 'npc_fisherman') {
    dialogueUI.open({
      speaker: '老渔夫',
      pages: [
        '今天河水清得能看见水底石子，连石拱桥下的风都带着青草味儿。',
        '对了，前阵子我上北边高台砍柴，看见两栋木屋中间的树影底下藏着一只旧宝箱，你要是有空可以去瞧瞧。',
      ],
    });
    return;
  }

  if (item.kind === 'npc_painter') {
    dialogueUI.open({
      speaker: '写生少女',
      pages: [
        '河镇一到午后，屋瓦和石板的影子就会变得特别干净，很适合拿来画微缩风景呢。',
        '顺着水岸东头的木拱门走过石桥，就是阳光通透的「风车草坡」；往北走进「北旧城」的红砖窄巷，听说巷尾那间旧镜框铺里藏着奇异的回响呢。',
      ],
    });
    return;
  }

  if (item.kind === 'npc_chen') {
    const count = bridge.recordNpcTalk('npc-chen');
    const meadowOpened = profile.openedChests.includes(CHEST_MEADOW_ID);
    const q = profile.quests.rusty_box_quest;
    const hasWrench = profile.keyItems.includes('brass_wrench');
    if (q.boxOpened) {
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '哟，多亏你帮我把那只锈死的旧检修箱拧松了，螺母涂上新机油后往后都好开啦！',
          meadowOpened
            ? '箱里那双「顺风轻皮靴」穿上走三处镇子轻快得多，记得在「整备」里换上试试。'
            : '箱里那双「顺风轻皮靴」穿上走三处镇子轻快得多。对了，风车后头的旧木箱也别忘了瞧瞧。',
        ],
      });
    } else if (hasWrench || q.wrenchObtained) {
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '哎呀，你把那把「六角黄铜扳手」从周叔那儿拿回来啦！快去大风车石基旁试试拧开那只锈死的铁皮检修箱吧。',
        ],
      });
    } else if (q.boxInspected || q.zhouAsked || q.slipTaken) {
      bridge.markRustyBoxNpcAsked('chen');
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '你是说大风车石基旁那只生锈的铁皮检修箱？前两天上油时我把专用的「六角黄铜扳手」借给北旧城面包房的周叔了。',
          '周叔这阵子正等晴昼河镇林伯杂货铺的面粉提货单呢——你方便的话顺道去问问林伯，再去北旧城找周叔要回扳手吧。',
        ],
      });
    } else if (count === 1) {
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '呀，是从晴昼河镇走石桥上来的客人吧！今天坡上吹的南风正舒坦，风车转得不急不缓。',
          '平日里我替镇上林伯磨些面粉，顺便照看这架老风车。大风车石基旁那只铁皮检修箱最近也锈死了，等有空再找扳手拧开。',
          '对了，风车后头的草坪边留着一只旧木箱，旁边那几堆石叠路标也有些年头了——你有空绕过去歇歇脚、看看里头吧。',
        ],
      });
    } else if (!meadowOpened) {
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '顺着风车旁边的草坪绕到后头，就能看见那只旧木箱啦；石基旁边还有只锈死的铁皮检修箱，过阵子还得想办法打开。',
        ],
      });
    } else {
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '风车转轴上完油，下午就能安静转到日落啦。就是石基旁那只旧铁皮检修箱还卡着没开，下回从晴昼镇上来随时找我聊天！',
        ],
      });
    }
    return;
  }

  if (item.kind === 'chest_plateau') {
    const res = bridge.openChest(CHEST_PLATEAU_ID);
    if (res.ok) audio.playSfx('chest_open');
    dialogueUI.open({
      speaker: '高台旧宝箱',
      pages: [
        res.ok
          ? `打开了覆着微尘的旧木箱！${res.message}。可在右上角「整备」中为角色穿戴。`
          : res.message,
      ],
    });
    return;
  }

  if (item.kind === 'chest_meadow') {
    const res = bridge.openChest(CHEST_MEADOW_ID);
    if (res.ok) audio.playSfx('chest_open');
    dialogueUI.open({
      speaker: '草坡旧木箱',
      pages: [
        res.ok
          ? `打开了风车后方的旧木箱！${res.message}。可在右上角「整备」查看。`
          : res.message,
      ],
    });
    return;
  }

  if (item.kind === 'rusty_windmill_box') {
    const q = profile.quests.rusty_box_quest;
    const hasWrench = profile.keyItems.includes('brass_wrench');
    if (q.boxOpened) {
      dialogueUI.open({
        speaker: '铁皮检修箱',
        pages: ['箱内已空，螺母涂上了新机油，再不会卡死了。'],
      });
    } else if (hasWrench) {
      dialogueUI.open({
        speaker: '生锈的铁皮检修箱',
        pages: ['六角螺母锈迹斑斑，正好和你怀里的「六角黄铜扳手」严丝合缝。'],
        options: [
          {
            label: '使用【六角黄铜扳手】拧开',
            primary: true,
            onSelect: () => {
              const res = bridge.openRustyWindmillBox();
              if (res.ok) {
                audio.playSfx('wrench_turn');
                audio.playSfx('chest_open', { delayMs: 280 });
              }
              dialogueUI.open({
                speaker: '生锈的铁皮检修箱',
                pages: [
                  res.ok
                    ? `咔哒一声，锈死的铁皮箱盖向后掀开了！${res.message}。`
                    : res.message,
                  res.ok
                    ? '「顺风轻皮靴」可在右上角「整备」穿戴，仅提升表世界漫步移速 +15%；「六角黄铜扳手」则作为永久工具保留在「物件」栏里。'
                    : '去看看周围的线索吧。',
                ].filter(Boolean),
              });
            },
          },
          {
            label: '稍后再开',
            onSelect: () => {},
          },
        ],
      });
    } else {
      bridge.inspectRustyBox();
      dialogueUI.open({
        speaker: '生锈的铁皮检修箱',
        pages: ['箱扣上的六角螺母已经彻底锈死，徒手怎么也拧不动。去问问守风车的陈伯有没有趁手工具吧。'],
      });
    }
    return;
  }

  if (item.kind === 'town_sack_pile') {
    const q = profile.quests.rusty_box_quest;
    if (q.slipTaken) {
      dialogueUI.open({
        speaker: '旧麻袋货堆',
        pages: ['几只扎紧口的粗麻袋安静地堆在墙边，底下的单据已经翻出来收好了。'],
      });
    } else {
      dialogueUI.open({
        speaker: '旧麻袋货堆',
        pages: ['几只粗麻袋叠在杂货铺外头，麻袋底下的缝隙里好像露出一角压皱的白纸。'],
        options: [
          {
            label: '翻找旧麻袋堆',
            primary: true,
            onSelect: () => {
              const res = bridge.searchTownSackPile();
              if (res.ok) audio.playSfx('chest_open');
              dialogueUI.open({
                speaker: '旧麻袋货堆',
                pages: [
                  res.ok
                    ? `${res.message} 落款写着北旧城面包房周叔，顺道去交给周叔吧。`
                    : res.message,
                ],
              });
            },
          },
          {
            label: '先不管它',
            onSelect: () => {},
          },
        ],
      });
    }
    return;
  }

  if (item.kind === 'npc_zhou') {
    const count = bridge.recordNpcTalk('npc-zhou');
    const q = profile.quests.rusty_box_quest;
    const hasSlip = profile.keyItems.includes('flour_slip');
    if (hasSlip && !q.wrenchObtained) {
      dialogueUI.open({
        speaker: '周叔 · 街角面包房',
        pages: ['哎？你手里那张压皱的纸……看着倒像晴昼河镇那边一直没送来的面粉提货单！'],
        options: [
          {
            label: '递交【压皱的面粉提货单】',
            primary: true,
            onSelect: () => {
              const res = bridge.handOverFlourSlipToZhou();
              if (res.ok) audio.playSfx('chest_open');
              dialogueUI.open({
                speaker: '周叔 · 街角面包房',
                pages: [
                  res.ok
                    ? `可算找着这张单子啦，多谢你跑这一趟！${res.message}`
                    : res.message,
                  res.ok
                    ? '这把从风车草坡陈伯那儿借来的旧黄铜扳手我刚用完，劳你顺路还回去——要是坡上那只锈死的检修箱还没开，正巧拿它拧开！'
                    : '有空常来闻闻刚出炉的黑麦面包香。',
                ],
              });
            },
          },
          {
            label: '稍后再交',
            onSelect: () => {},
          },
        ],
      });
    } else if (q.boxOpened) {
      dialogueUI.open({
        speaker: '周叔 · 街角面包房',
        pages: [
          '听说你顺手把风车草坡的旧检修箱也拧开了？那可帮了陈伯大忙！下回出炉给你留一块刚烤好的黑麦面包。',
        ],
      });
    } else if (q.wrenchObtained) {
      dialogueUI.open({
        speaker: '周叔 · 街角面包房',
        pages: ['那把「六角黄铜扳手」厚实得很，正好能拧开风车草坡大风车旁锈死的铁皮检修箱，回去试试吧！'],
      });
    } else {
      bridge.markRustyBoxNpcAsked('zhou');
      dialogueUI.open({
        speaker: '周叔 · 街角面包房',
        pages:
          count === 1
            ? [
                '刚出炉的黑麦面包！隔半条砖街都能闻到这股焦香吧？',
                '唉，最近南边拉来的面粉又涨了一点，可街坊们早上就认这一口热乎的，我也实在不好意思涨价。',
                '对了，晴昼河镇杂货铺那边的面粉提货单还没送来，手头这把从风车草坡借来的旧黄铜扳手用完正想还回草坡呢。',
              ]
            : [
                '想歇脚就去东头街角茶座坐坐，配口热茶最舒服。',
                '对了，晴昼河镇杂货铺那边的面粉提货单还没送来，手头这把从风车草坡借来的旧黄铜扳手用完正想还回草坡呢。',
              ],
      });
    }
    return;
  }

  if (item.kind === 'npc_qian') {
    const count = bridge.recordNpcTalk('npc-qian');
    dialogueUI.open({
      speaker: '钱伯 · 老城报刊亭',
      pages:
        count === 1
          ? [
              '早报晚报刚理齐。老城这段日子太平得很，就是前几天夜里风大了些，电线杆嗡嗡响。',
              '顺着南口出城走到底就是晴昼河镇——那边河风湿润，不像咱们北旧城红砖墙晒了一下午暖烘烘的。',
            ]
          : ['公告栏上贴着面包房出炉时间和街坊失物招领，路过顺眼瞧瞧挺有意思的。'],
    });
    return;
  }

  if (item.kind === 'npc_lin_aunt') {
    bridge.recordNpcTalk('npc-lin-aunt');
    const weather = bridge.getWeather();
    const weatherLine =
      weather === 'sunshower'
        ? '哎呀，真飘起太阳雨啦！我得赶紧把二楼那床刚晒的床单收进来，湿透了可麻烦。'
        : weather === 'breezy_overcast'
          ? '这阵风吹得晾衣绳直晃，天也暗下来了——趁没落雨，床单差不多该收啰！'
          : '午后可别突然飘太阳雨，刚晒的床单还没收呢。这太阳晒得正好，再吹一阵就能叠起来。';
    dialogueUI.open({
      speaker: '林婶 · 巷口',
      pages: [weatherLine, '东边矮砖墙头上那只橘猫天天下午就在那儿打盹，叫它也不理人，尾巴倒晃得挺欢。'],
    });
    return;
  }

  if (item.kind === 'npc_framer') {
    bridge.recordNpcTalk('npc-framer');
    dialogueUI.open({
      speaker: '沈老匠 · 旧镜框铺',
      pages: [
        '修了一辈子旧镜框，最近这几面老镜子却不太安分……',
        '偶尔擦净镜面，里面会折射出没见过的黄昏站台和高耸书库的回响。你要是做好准备，推开里面那扇木门就能进入「深层推演」。',
      ],
      options: [
        {
          label: '推门进入深层推演',
          primary: true,
          onSelect: () => bridge.openRoguelikePrep(),
        },
        {
          label: '先在老城逛逛',
          onSelect: () => {},
        },
      ],
    });
    return;
  }

  if (item.kind === 'north_city_frame_shop') {
    dialogueUI.open({
      speaker: '巷尾 · 旧镜框铺',
      pages: ['半虚掩的旧木门缝里透出克制的青白微光，隐约听见远处电车进站与翻动书页的回响。'],
      options: [
        {
          label: '推门进入深层推演',
          primary: true,
          onSelect: () => bridge.openRoguelikePrep(),
        },
        {
          label: '暂不打扰',
          onSelect: () => {},
        },
      ],
    });
    return;
  }

  if (item.kind === 'north_city_bulletin') {
    dialogueUI.open({
      speaker: '街口木制公告栏',
      pages: [
        '【北旧城街坊告示】\n· 街角面包房：黑麦面包每日 07:30、15:00 出炉。\n· 南口直通「晴昼河镇」，步行过砖门即可往返。',
        '【生活提示】\n· 午后如遇太阳雨或阵风，请二楼住户及时收回晾晒床单。\n· 东巷矮墙常有橘猫打盹，轻抚即可，切勿投喂过咸小鱼干。',
      ],
    });
    return;
  }

  if (item.kind === 'north_city_cat') {
    dialogueUI.open({
      speaker: '矮墙上的小橘猫',
      pages: ['晒得暖烘烘的小橘猫眯着眼呼噜呼噜响，尾巴轻轻晃了两下，又把下巴搁回前爪继续打盹。'],
    });
    return;
  }

  if (item.kind === 'chest_north_city_street') {
    const res = bridge.openChest(CHEST_NORTH_CITY_STREET_ID);
    if (res.ok) audio.playSfx('chest_open');
    dialogueUI.open({
      speaker: '街角旧木箱',
      pages: [res.ok ? `打开了茶座巷边的旧木箱！${res.message}。` : res.message],
    });
    return;
  }

  if (item.kind === 'chest_north_city_alley') {
    const res = bridge.openChest(CHEST_NORTH_CITY_ALLEY_ID);
    if (res.ok) audio.playSfx('chest_open');
    dialogueUI.open({
      speaker: '巷角铁皮箱',
      pages: [res.ok ? `打开了上层窄巷里的铁皮箱！${res.message}。` : res.message],
    });
    return;
  }

  if (item.kind === 'chest_forest_hidden') {
    const res = bridge.openChest(CHEST_FOREST_HIDDEN_ID);
    if (res.ok) audio.playSfx('chest_open');
    dialogueUI.open({
      speaker: '林间遗落旧木箱',
      pages: [res.ok ? `${res.message}。` : res.message],
    });
    return;
  }

  if (item.kind === 'forest_sluice_gate') {
    const hasWrench = profile.keyItems.includes('brass_wrench');
    if (profile.sluiceDungeon.forestSluiceOpened) {
      dialogueUI.open({
        speaker: '旧水闸铁门',
        pages: ['厚重铁门已经敞开，沿着石拱阶道向前便可步入「旧水闸暗渠」。'],
      });
      return;
    }
    if (hasWrench) {
      dialogueUI.open({
        speaker: '锈蚀旧水闸铁门',
        pages: ['门扇中央的六角铜螺母与怀里的「六角黄铜扳手」恰好咬合，试试用力拧开它吧！'],
        options: [
          {
            label: '使用【六角黄铜扳手】拧开水闸',
            primary: true,
            onSelect: () => {
              const res = bridge.unlockForestSluiceGate();
              if (res.ok) audio.playSfx('wrench_turn');
              dialogueUI.open({
                speaker: '锈蚀旧水闸铁门',
                pages: [res.message],
              });
            },
          },
          {
            label: '暂不开启',
            onSelect: () => {},
          },
        ],
      });
    } else {
      dialogueUI.open({
        speaker: '锈蚀旧水闸铁门',
        pages: [
          '青苔覆满的石拱门里嵌着一扇厚重铁闸，金属阀门手轮早已锈死，徒手怎么也拧不动。',
          '阀芯是个硕大的六角铜螺母——听说北旧城面包房的周叔借走了专用「六角黄铜扳手」，去帮忙打听打听吧。',
        ],
      });
    }
    return;
  }

  if (item.kind === 'dungeon_guide_plaque') {
    const sd = profile.sluiceDungeon;
    const v1Status = sd.dungeonBridgeValveOpened ? '【已开启】' : '【未开启】';
    const v2Status = sd.dungeonEastShortcutOpened ? '【已开启】' : '【未开启】';
    dialogueUI.open({
      speaker: '水工区铜框导览铭牌',
      pages: [
        '黄铜边框内嵌着褪色的珐琅蓝图，标明了旧水闸暗渠的五区立体结构：',
        `【西翼蓄水回廊】绕过红砖隔墙登上西侧高台，拧动「1 号主泄水阀」${v1Status} 即可降下中央分格主水池的北向铁闸主桥。`,
        `【东翼泵房暗道】穿过铜管泵组，拧开「2 号侧翼检修阀」${v2Status} 可放通东翼直登【北翼圆拱水压大厅】的回环捷径；东翼隐蔽维修室里还留着早年的工具箱。`,
      ],
    });
    return;
  }

  if (item.kind === 'dungeon_bridge_valve') {
    const hasWrench = profile.keyItems.includes('brass_wrench');
    if (profile.sluiceDungeon.dungeonBridgeValveOpened) {
      dialogueUI.open({
        speaker: '1 号主泄水阀门',
        pages: ['1 号主泄水阀门已经完全开启，中央主水池通往北翼圆拱大厅的主铁闸桥已经放下。'],
      });
      return;
    }
    if (hasWrench) {
      dialogueUI.open({
        speaker: '1 号主泄水阀门',
        pages: ['西翼高台铜管旁的六角阀芯连着中央主水池的升降铁闸，正好能用「六角黄铜扳手」加力拧动。'],
        options: [
          {
            label: '使用【六角黄铜扳手】拧动 1 号主泄水阀',
            primary: true,
            onSelect: () => {
              const res = bridge.openDungeonBridgeValve();
              if (res.ok) audio.playSfx('wrench_turn');
              dialogueUI.open({
                speaker: '1 号主泄水阀门',
                pages: [res.message],
              });
            },
          },
          {
            label: '稍后再拧',
            onSelect: () => {},
          },
        ],
      });
    } else {
      dialogueUI.open({
        speaker: '1 号主泄水阀门',
        pages: ['1 号主泄水阀卡得很死，需要北旧城面包房周叔那把「六角黄铜扳手」才能拧动。'],
      });
    }
    return;
  }

  if (item.kind === 'dungeon_east_shortcut_valve') {
    const hasWrench = profile.keyItems.includes('brass_wrench');
    if (profile.sluiceDungeon.dungeonEastShortcutOpened) {
      dialogueUI.open({
        speaker: '2 号侧翼检修阀门',
        pages: ['2 号侧翼检修阀门已完全开启，东翼北口铁栅已经沉入地槽，可直登北翼圆拱大厅。'],
      });
      return;
    }
    if (hasWrench) {
      dialogueUI.open({
        speaker: '2 号侧翼检修阀门',
        pages: ['泵房旁路铜管上的六角阀芯控制着东翼北口的检修铁栅，用「六角黄铜扳手」即可拧开回环捷径。'],
        options: [
          {
            label: '使用【六角黄铜扳手】拧开 2 号检修阀',
            primary: true,
            onSelect: () => {
              const res = bridge.openDungeonEastShortcutValve();
              if (res.ok) audio.playSfx('wrench_turn');
              dialogueUI.open({
                speaker: '2 号侧翼检修阀门',
                pages: [res.message],
              });
            },
          },
          {
            label: '稍后再拧',
            onSelect: () => {},
          },
        ],
      });
    } else {
      dialogueUI.open({
        speaker: '2 号侧翼检修阀门',
        pages: ['2 号侧翼检修阀锈蚀严重，需要北旧城面包房周叔那把「六角黄铜扳手」才能拧动。'],
      });
    }
    return;
  }

  if (item.kind === 'dungeon_side_chest') {
    const res = bridge.claimDungeonSideChest();
    if (res.ok) audio.playSfx('chest_open');
    dialogueUI.open({
      speaker: '暗渠维修箱',
      pages: [res.ok ? `${res.message}。` : res.message],
    });
    return;
  }

  if (item.kind === 'dungeon_boss_chest') {
    const res = bridge.claimDungeonBossReward();
    if (res.ok) audio.playSfx('chest_open');
    dialogueUI.open({
      speaker: '守关黄铜宝箱',
      pages: [res.message],
    });
    return;
  }

  if (item.kind === 'forest_enemy' || item.kind === 'dungeon_enemy') {
    if (item.enemySpawnId) {
      bridge.startForestEncounter(item.enemySpawnId);
    }
    return;
  }

  if (item.kind === 'quest_parcel') {
    const res = bridge.collectParcel();
    if (res.ok) audio.playSfx('chest_open');
    dialogueUI.open({
      speaker: '草地中的发现',
      pages: [
        res.ok
          ? `${res.message}！包裹系着亮眼的黄铜扣，快回广场交给林伯吧。`
          : res.message,
      ],
    });
  }
});

const unsubPortal = bridge.onPortalPromptChange((text) => {
  if (
    text &&
    bridge.getAppMode() === 'RPG' &&
    bridge.getMode() === 'EXPLORE' &&
    !dialogueUI.isOpen() &&
    !shopUI.isOpen() &&
    !inventoryUI?.isOpen() &&
    !characterPanelUI.isOpen() &&
    !combatOverlay.isOpen()
  ) {
    portalPrompt.show(text);
  } else {
    portalPrompt.hide();
  }
});

const unsubFade = bridge.onFadeChange((faded, tone) => {
  fadeOverlay.setFadedOut(faded, tone);
  if (faded) {
    virtualJoystick.setVisible(false);
  } else {
    syncChrome();
  }
});

let hasBossBar = false;
const unsubHud = bridge.onHudChange((hudState) => {
  hasBossBar = Boolean(hudState.bossBar && hudState.status === 'PLAYING');
  hud.render(hudState);
});
const unsubToast = bridge.onToast((msg) => hud.showToast(msg));
const unsubApGain = bridge.onApGain((info) => hud.triggerApGain(info));
const unsubWorldFloat = bridge.onWorldFloat((ev) => hud.spawnWorldFloat(ev));
const unsubInspect = bridge.onEnemyInspect((data) =>
  enemyInspector.render(data, {
    roguelikeOffset: bridge.getAppMode() === 'ROGUELIKE',
    bossOffset: hasBossBar,
  }),
);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unsubMode();
    unsubBiome();
    unsubWeather();
    unsubAudioCue();
    unsubRogue();
    unsubRpgProfile();
    unsubEncounter();
    unsubAnchors();
    unsubWorldInteract();
    unsubPortal();
    unsubFade();
    unsubHud();
    unsubToast();
    unsubApGain();
    unsubWorldFloat();
    unsubInspect();
    virtualJoystick.dispose();
    dialogueUI.dispose();
    shopUI.dispose();
    characterPanelUI.dispose();
    inventoryUI?.dispose();
    combatOverlay.dispose();
    weatherToggle.dispose();
    audioToggle.dispose();
    audio.dispose();
    enemyInspector.dispose();
    rogueUI.dispose();
    hud.dispose();
    fadeOverlay.dispose();
    portalPrompt.dispose();
    rotateControls.dispose();
    toggle.dispose();
    label.dispose();
    topRightPills.remove();
    topRightBar.remove();
    bridge.dispose();
    sceneCtx.dispose();
    appRoot.innerHTML = '';
  });
}
