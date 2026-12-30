import './style.css';
import { OVERWORLD_BIOME_LIST, getBiome } from './biomes';
import { createSceneBridge } from './bridge/SceneBridge';
import { OVERWORLD_TO_BIOME_ID } from './logic/OverworldMap';
import {
  CHEST_MEADOW_ID,
  CHEST_PLATEAU_ID,
  RpgProfileManager,
} from './logic/RpgInventory';
import { initStationScene } from './render/SceneSetup';
import { mountCameraRotateControls } from './ui/CameraRotateControls';
import { mountDialogueUI } from './ui/DialogueUI';
import { mountEnemyInspector } from './ui/EnemyInspector';
import { mountInventoryUI } from './ui/InventoryUI';
import { mountModeToggle } from './ui/ModeToggle';
import { mountOverlayLabel } from './ui/OverlayLabel';
import { mountBiomeFadeOverlay, mountPortalPrompt } from './ui/PortalPrompt';
import { mountRoguelikeUI } from './ui/RoguelikeUI';
import { mountShopUI } from './ui/ShopUI';
import { mountTacticalHUD } from './ui/TacticalHUD';
import { mountWeatherToggle } from './ui/WeatherToggle';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Missing #app mount node.');
}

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
  () => bridge.openRoguelikePrep(),
);

// Top-right container housing 「🎒 整备」 & 「✦ 深层推演」 + compact gold/quest status
const topRightBar = document.createElement('div');
topRightBar.className = 'top-right-bar';
const topRightActions = document.createElement('div');
topRightActions.className = 'top-right-actions';
topRightBar.appendChild(topRightActions);
appRoot.appendChild(topRightBar);

const toggle = mountModeToggle(appRoot, bridge.getMode(), () => bridge.toggleMode());
const rotateControls = mountCameraRotateControls(appRoot, bridge.getMode(), (step) =>
  bridge.rotateCamera(step),
);

const portalPrompt = mountPortalPrompt(appRoot, () => bridge.activateExplorePrompt());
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

const dialogueUI = mountDialogueUI(appRoot, () => syncModalBlocked());
const shopUI = mountShopUI(appRoot, {
  onBuyConsumable: (id) => bridge.buyConsumable(id),
  onBuyEquipment: (id) => bridge.buyEquipment(id),
  onVisibilityChange: () => syncModalBlocked(),
});
const inventoryUI = mountInventoryUI(appRoot, topRightActions, topRightBar, {
  onEquipItem: (unitId, itemId) => bridge.equipItem(unitId, itemId),
  onUnequipSlot: (unitId, slot) => bridge.unequipSlot(unitId, slot),
  onVisibilityChange: () => syncModalBlocked(),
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

const weatherToggle = mountWeatherToggle(topRightBar, bridge.getWeather(), () => {
  bridge.cycleWeather();
});

syncModalBlocked = () => {
  bridge.setModalBlocked(dialogueUI.isOpen() || shopUI.isOpen() || inventoryUI.isOpen());
};

const syncChrome = () => {
  const mode = bridge.getMode();
  const appMode = bridge.getAppMode();
  const snap = bridge.getRoguelikeSnapshot();
  const inRogueBattle = appMode === 'ROGUELIKE' && snap.phase === 'BATTLE';
  const showTactical = appMode === 'ROGUELIKE' ? inRogueBattle : mode === 'TACTICAL';
  const showExploreTopRight = appMode === 'RPG' && mode === 'EXPLORE';
  const currentBiome = getBiome(bridge.getBiomeId());
  const showModeToggle =
    appMode === 'ROGUELIKE'
      ? inRogueBattle
      : currentBiome.hasTacticalMode !== false || mode === 'TACTICAL';

  topRightBar.style.display = showExploreTopRight ? 'flex' : 'none';
  inventoryUI.setEntryVisible(showExploreTopRight);
  rogueUI.setEntryVisible(showExploreTopRight);
  weatherToggle.setVisible(showExploreTopRight);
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
    inventoryUI.close();
  }
};

inventoryUI.updateProfile(bridge.getRpgProfile());
rogueUI.render(bridge.getRoguelikeSnapshot());
syncChrome();

const unsubMode = bridge.onModeChange(() => syncChrome());
const unsubBiome = bridge.onBiomeChange(() => syncChrome());
const unsubWeather = bridge.onWeatherChange((weather) => weatherToggle.setWeather(weather));
const unsubRogue = bridge.onRoguelikeChange((snap) => {
  rogueUI.render(snap);
  syncChrome();
});
const unsubRpgProfile = bridge.onRpgProfileChange((profile) => {
  inventoryUI.updateProfile(profile);
  shopUI.updateProfile(profile);
});

const unsubWorldInteract = bridge.onWorldInteract((item) => {
  if (dialogueUI.isOpen() || shopUI.isOpen() || inventoryUI.isOpen()) return;
  const profile = bridge.getRpgProfile();

  if (item.kind === 'npc_lin') {
    if (profile.questState === 'NOT_STARTED') {
      dialogueUI.open({
        speaker: '林伯 · 广场杂货铺',
        pages: [
          '哟，今天晴昼河镇阳光真好。出门推演前要带点热可可或者便携弹簧吗？',
          '对了，我刚才上北边高台送货，不小心把一只「黄铜包裹」落在东边木屋旁的草地上了，方便帮我找回来吗？',
        ],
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
        pages: ['黄铜包裹大概落在北侧高台东边木屋旁的草丛边上，麻烦你多留意一下啦。需要补给随时挑！'],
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
        pages: ['哎呀，你真把我的黄铜包裹找回来啦！里面是我祖父留下的老物件。'],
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
        pages: ['多亏有你帮我找回包裹。小店随时备着热可可、绷带和烟雾弹，挑点需要的吧！'],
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
        '顺着水岸东头的木拱门走过石桥，就是阳光通透的「风车草坡」；要是想探探深层里的奇异回响，在河边长椅小憩片刻就能进入「深层推演」呢。',
      ],
    });
    return;
  }

  if (item.kind === 'npc_chen') {
    const count = bridge.recordNpcTalk('npc-chen');
    const meadowOpened = profile.openedChests.includes(CHEST_MEADOW_ID);
    if (count === 1) {
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '呀，是从晴昼河镇走石桥上来的客人吧！今天坡上吹的南风正舒坦，风车转得不急不缓。',
          '平日里我替镇上林伯磨些面粉，顺便照看这架老风车。从坡边往西瞧，还能望见河镇那一排红瓦屋顶呢。',
          '对了，风车后头的草坪边留着一只旧木箱，旁边那几堆石叠路标也有些年头了——你有空绕过去歇歇脚、看看里头吧。',
        ],
      });
    } else if (!meadowOpened) {
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '顺着风车旁边的草坪绕到后头，就能看见那只旧木箱啦，里面的小玩意儿兴许用得上。',
        ],
      });
    } else {
      dialogueUI.open({
        speaker: '守风车的陈伯',
        pages: [
          '风车转轴上完油，下午就能安静转到日落啦。下回从晴昼镇上来吹风，随时找我聊天！',
        ],
      });
    }
    return;
  }

  if (item.kind === 'chest_plateau') {
    const res = bridge.openChest(CHEST_PLATEAU_ID);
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

  if (item.kind === 'quest_parcel') {
    const res = bridge.collectParcel();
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
    !inventoryUI.isOpen()
  ) {
    portalPrompt.show(text);
  } else {
    portalPrompt.hide();
  }
});

const unsubFade = bridge.onFadeChange((faded, tone) => {
  fadeOverlay.setFadedOut(faded, tone);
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
    unsubRogue();
    unsubRpgProfile();
    unsubWorldInteract();
    unsubPortal();
    unsubFade();
    unsubHud();
    unsubToast();
    unsubApGain();
    unsubWorldFloat();
    unsubInspect();
    dialogueUI.dispose();
    shopUI.dispose();
    inventoryUI.dispose();
    weatherToggle.dispose();
    enemyInspector.dispose();
    rogueUI.dispose();
    hud.dispose();
    fadeOverlay.dispose();
    portalPrompt.dispose();
    rotateControls.dispose();
    toggle.dispose();
    label.dispose();
    topRightBar.remove();
    bridge.dispose();
    sceneCtx.dispose();
    appRoot.innerHTML = '';
  });
}
