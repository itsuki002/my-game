export type AudioBiomeId =
  | 'town'
  | 'meadow'
  | 'north_city'
  | 'wild_forest'
  | 'sluice_dungeon'
  | 'station'
  | 'library';

export type AudioWeatherMode = 'sunny' | 'sunshower' | 'breezy_overcast';

export type AudioAppMode = 'EXPLORE' | 'OVERWORLD_COMBAT' | 'ROGUELIKE';

export type AmbienceProfileId =
  | 'town_sunny'
  | 'meadow_breeze'
  | 'north_city_street'
  | 'forest_deep'
  | 'dungeon_sluice'
  | 'weather_rain'
  | 'deep_sim_void';

export type FootstepSurface = 'grass' | 'stone' | 'dungeon';

export type SfxKind =
  | 'ui_click'
  | 'portal_transition'
  | 'footstep'
  | 'wrench_turn'
  | 'chest_open'
  | 'tuning_craft'
  | 'clash_hit'
  | 'segment_shatter'
  | 'damage_hit'
  | 'combat_victory'
  | 'combat_retreat';

export interface AudioStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface ResolveAmbienceParams {
  appMode: AudioAppMode;
  biomeId: AudioBiomeId;
  weatherMode: AudioWeatherMode;
}

export const AUDIO_MUTED_STORAGE_KEY = 'hd2d_audio_muted_v1';

export const AMBIENCE_PROFILES: readonly AmbienceProfileId[] = [
  'town_sunny',
  'meadow_breeze',
  'north_city_street',
  'forest_deep',
  'dungeon_sluice',
  'weather_rain',
  'deep_sim_void',
];

export function resolveAmbienceProfile(params: ResolveAmbienceParams): AmbienceProfileId {
  if (params.appMode === 'ROGUELIKE') {
    return 'deep_sim_void';
  }
  if (params.biomeId === 'sluice_dungeon') {
    return 'dungeon_sluice';
  }
  if (params.weatherMode === 'sunshower') {
    return 'weather_rain';
  }
  switch (params.biomeId) {
    case 'town':
      return 'town_sunny';
    case 'meadow':
      return 'meadow_breeze';
    case 'north_city':
      return 'north_city_street';
    case 'wild_forest':
      return 'forest_deep';
    case 'station':
    case 'library':
      return 'deep_sim_void';
  }
}

export function resolveFootstepSurface(biomeId: AudioBiomeId): FootstepSurface {
  if (biomeId === 'meadow' || biomeId === 'wild_forest') {
    return 'grass';
  }
  if (biomeId === 'sluice_dungeon') {
    return 'dungeon';
  }
  return 'stone';
}

export function sanitizeAudioMuted(raw: unknown): boolean {
  return raw === true || raw === 1 || raw === '1' || raw === 'true';
}

export function loadAudioMuted(storage?: AudioStorageLike | null): boolean {
  if (storage === null) {
    return false;
  }
  let target: AudioStorageLike | null = storage ?? null;
  if (!target) {
    try {
      if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
        target = (globalThis as { localStorage?: AudioStorageLike }).localStorage ?? null;
      }
    } catch {
      return false;
    }
  }
  try {
    return sanitizeAudioMuted(target?.getItem(AUDIO_MUTED_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function saveAudioMuted(muted: boolean, storage?: AudioStorageLike | null): boolean {
  if (storage === null) {
    return false;
  }
  let target: AudioStorageLike | null = storage ?? null;
  if (!target) {
    try {
      if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
        target = (globalThis as { localStorage?: AudioStorageLike }).localStorage ?? null;
      }
    } catch {
      return false;
    }
  }
  try {
    if (!target) {
      return false;
    }
    target.setItem(AUDIO_MUTED_STORAGE_KEY, muted ? '1' : '0');
    return true;
  } catch {
    return false;
  }
}
