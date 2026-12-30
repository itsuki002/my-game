import { OVERWORLD_WEATHER_META, type OverworldWeather } from '../render/WeatherSystem';

export interface WeatherToggleHandle {
  setWeather: (weather: OverworldWeather) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

/**
 * Compact pixel-styled pill button mounted inside .top-right-bar (below gold/quest mini status)
 * so 390x844 mobile portrait stays completely uncluttered with zero overlap.
 */
export function mountWeatherToggle(
  parent: HTMLElement,
  initialWeather: OverworldWeather,
  onCycle: () => void,
): WeatherToggleHandle {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'weather-toggle-btn';

  const apply = (w: OverworldWeather) => {
    const meta = OVERWORLD_WEATHER_META[w];
    btn.dataset.weather = w;
    btn.textContent = `${meta.icon} ${meta.label}`;
    btn.setAttribute('aria-label', `切换天气：当前${meta.fullName}`);
    btn.title = `当前：${meta.fullName}（点击切换）`;
  };

  apply(initialWeather);
  btn.addEventListener('click', onCycle);
  parent.appendChild(btn);

  return {
    setWeather: apply,
    setVisible(visible: boolean) {
      btn.style.display = visible ? 'inline-flex' : 'none';
    },
    dispose() {
      btn.removeEventListener('click', onCycle);
      btn.remove();
    },
  };
}
