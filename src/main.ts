import './style.css';
import { BIOME_LIST, getBiome } from './biomes';
import { createSceneBridge } from './bridge/SceneBridge';
import { initStationScene } from './render/SceneSetup';
import { mountCameraRotateControls } from './ui/CameraRotateControls';
import { mountEnemyInspector } from './ui/EnemyInspector';
import { mountModeToggle } from './ui/ModeToggle';
import { mountOverlayLabel } from './ui/OverlayLabel';
import { mountBiomeFadeOverlay, mountPortalPrompt } from './ui/PortalPrompt';
import { mountRoguelikeUI } from './ui/RoguelikeUI';
import { mountTacticalHUD } from './ui/TacticalHUD';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Missing #app mount node.');
}

const initialBiome = getBiome('town');
const sceneCtx = initStationScene(appRoot, initialBiome);
const bridge = createSceneBridge(sceneCtx);

const label = mountOverlayLabel(
  appRoot,
  BIOME_LIST.map((b) => ({ id: b.id, name: b.name })),
  bridge.getBiomeId(),
  bridge.getMode(),
  (biomeId) => bridge.switchBiome(biomeId),
  () => bridge.openRoguelikePrep(),
);

const toggle = mountModeToggle(appRoot, bridge.getMode(), () => bridge.toggleMode());
const rotateControls = mountCameraRotateControls(appRoot, bridge.getMode(), (step) =>
  bridge.rotateCamera(step),
);

const portalPrompt = mountPortalPrompt(appRoot, () => bridge.activateExplorePrompt());
const fadeOverlay = mountBiomeFadeOverlay(appRoot);

const hud = mountTacticalHUD(appRoot, {
  onSelectUnit: (id) => bridge.selectUnit(id),
  onSelectSkill: (skill) => bridge.selectSkill(skill),
  onUndo: () => bridge.undo(),
  onReset: () => bridge.reset(),
  onEndTurn: () => bridge.endTurn(),
  onReturnExplore: () => bridge.setMode('EXPLORE'),
});

const enemyInspector = mountEnemyInspector(appRoot, () => bridge.clearEnemyInspect());

const rogueUI = mountRoguelikeUI(appRoot, {
  onOpenPrep: () => bridge.openRoguelikePrep(),
  onToggleDepth: (id) => bridge.toggleRoguelikeDepth(id),
  onStartRun: () => bridge.startRoguelikeRun(),
  onChooseShard: (id) => bridge.chooseRoguelikeShard(id),
  onRestartRun: () => bridge.restartRoguelikeRun(),
  onExitToRpg: () => bridge.exitRoguelikeToRpg(),
});

const syncChrome = () => {
  const mode = bridge.getMode();
  const appMode = bridge.getAppMode();
  const snap = bridge.getRoguelikeSnapshot();
  const inRogueBattle = appMode === 'ROGUELIKE' && snap.phase === 'BATTLE';
  const showTactical = appMode === 'ROGUELIKE' ? inRogueBattle : mode === 'TACTICAL';

  rogueUI.setEntryVisible(appMode === 'RPG' && mode === 'EXPLORE');
  if (inRogueBattle && snap.currentNode) {
    label.setRoguelikeTitle(
      `深层 ${snap.nodeIndex + 1}/${snap.totalNodes} · ${snap.currentNode.shortTitle}`,
    );
  } else {
    label.setRoguelikeTitle(null);
    label.setState(bridge.getBiomeId(), mode, bridge.getActiveZoneName());
  }
  toggle.setMode(mode);
  rotateControls.setMode(mode);
  hud.setVisible(showTactical);
  if (!showTactical) enemyInspector.render(null);
  if (mode === 'TACTICAL' || appMode === 'ROGUELIKE') portalPrompt.hide();
};

rogueUI.render(bridge.getRoguelikeSnapshot());
syncChrome();

const unsubMode = bridge.onModeChange(() => syncChrome());
const unsubBiome = bridge.onBiomeChange(() => syncChrome());
const unsubRogue = bridge.onRoguelikeChange((snap) => {
  rogueUI.render(snap);
  syncChrome();
});

const unsubPortal = bridge.onPortalPromptChange((text) => {
  if (text && bridge.getAppMode() === 'RPG' && bridge.getMode() === 'EXPLORE') {
    portalPrompt.show(text);
  } else {
    portalPrompt.hide();
  }
});

const unsubFade = bridge.onFadeChange((faded) => {
  fadeOverlay.setFadedOut(faded);
});

const unsubHud = bridge.onHudChange((hudState) => hud.render(hudState));
const unsubToast = bridge.onToast((msg) => hud.showToast(msg));
const unsubApGain = bridge.onApGain((info) => hud.triggerApGain(info));
const unsubWorldFloat = bridge.onWorldFloat((ev) => hud.spawnWorldFloat(ev));
const unsubInspect = bridge.onEnemyInspect((data) =>
  enemyInspector.render(data, { roguelikeOffset: bridge.getAppMode() === 'ROGUELIKE' }),
);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unsubMode();
    unsubBiome();
    unsubRogue();
    unsubPortal();
    unsubFade();
    unsubHud();
    unsubToast();
    unsubApGain();
    unsubWorldFloat();
    unsubInspect();
    enemyInspector.dispose();
    rogueUI.dispose();
    hud.dispose();
    fadeOverlay.dispose();
    portalPrompt.dispose();
    rotateControls.dispose();
    toggle.dispose();
    label.dispose();
    bridge.dispose();
    sceneCtx.dispose();
    appRoot.innerHTML = '';
  });
}
