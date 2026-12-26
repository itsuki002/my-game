import './style.css';
import { BIOME_LIST, getBiome } from './biomes';
import { createSceneBridge } from './bridge/SceneBridge';
import { initStationScene } from './render/SceneSetup';
import { mountCameraRotateControls } from './ui/CameraRotateControls';
import { mountModeToggle } from './ui/ModeToggle';
import { mountOverlayLabel } from './ui/OverlayLabel';
import { mountBiomeFadeOverlay, mountPortalPrompt } from './ui/PortalPrompt';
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

hud.setVisible(bridge.getMode() === 'TACTICAL');

const unsubMode = bridge.onModeChange((mode) => {
  label.setState(bridge.getBiomeId(), mode, bridge.getActiveZoneName());
  toggle.setMode(mode);
  rotateControls.setMode(mode);
  hud.setVisible(mode === 'TACTICAL');
  if (mode === 'TACTICAL') portalPrompt.hide();
});

const unsubBiome = bridge.onBiomeChange((biomeId) => {
  label.setState(biomeId, bridge.getMode(), bridge.getActiveZoneName());
});

const unsubPortal = bridge.onPortalPromptChange((text) => {
  if (text) portalPrompt.show(text);
  else portalPrompt.hide();
});

const unsubFade = bridge.onFadeChange((faded) => {
  fadeOverlay.setFadedOut(faded);
});

const unsubHud = bridge.onHudChange((hudState) => hud.render(hudState));
const unsubToast = bridge.onToast((msg) => hud.showToast(msg));
const unsubApGain = bridge.onApGain((info) => hud.triggerApGain(info));

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unsubMode();
    unsubBiome();
    unsubPortal();
    unsubFade();
    unsubHud();
    unsubToast();
    unsubApGain();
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
