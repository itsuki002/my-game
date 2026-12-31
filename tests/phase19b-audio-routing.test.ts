import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AMBIENCE_PROFILES,
  AUDIO_MUTED_STORAGE_KEY,
  loadAudioMuted,
  resolveAmbienceProfile,
  resolveFootstepSurface,
  sanitizeAudioMuted,
  saveAudioMuted,
  type AudioBiomeId,
  type AudioStorageLike,
  type AudioWeatherMode,
} from '../src/logic/AudioState.ts';

function createMemoryStorage(): AudioStorageLike & { store: Map<string, string> } {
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

const overworldBiomes: readonly AudioBiomeId[] = [
  'town',
  'meadow',
  'north_city',
  'wild_forest',
  'sluice_dungeon',
];

const expectedDryProfile: Record<
  Exclude<AudioBiomeId, 'station' | 'library'>,
  string
> = {
  town: 'town_sunny',
  meadow: 'meadow_breeze',
  north_city: 'north_city_street',
  wild_forest: 'forest_deep',
  sluice_dungeon: 'dungeon_sluice',
};

const weathers: readonly AudioWeatherMode[] = ['sunny', 'sunshower', 'breezy_overcast'];

// 1. Exhaustive ambience routing matrix: 5 overworld biomes x 3 weather modes x EXPLORE / OVERWORLD_COMBAT
for (const appMode of ['EXPLORE', 'OVERWORLD_COMBAT'] as const) {
  for (const biomeId of overworldBiomes) {
    for (const weatherMode of weathers) {
      const resolved = resolveAmbienceProfile({ appMode, biomeId, weatherMode });
      assert.ok(AMBIENCE_PROFILES.includes(resolved));

      if (biomeId === 'sluice_dungeon') {
        assert.equal(
          resolved,
          'dungeon_sluice',
          `sluice_dungeon must shield indoor ambience from ${weatherMode} in ${appMode}`,
        );
      } else if (weatherMode === 'sunshower') {
        assert.equal(
          resolved,
          'weather_rain',
          `outdoor biome ${biomeId} must route sunshower to weather_rain`,
        );
      } else {
        assert.equal(
          resolved,
          expectedDryProfile[biomeId as keyof typeof expectedDryProfile],
          `outdoor biome ${biomeId} under ${weatherMode} mismatch`,
        );
      }
    }
  }
}

// 2. ROGUELIKE strictly overrides every biome and weather to deep_sim_void
for (const biomeId of [...overworldBiomes, 'station', 'library'] as AudioBiomeId[]) {
  for (const weatherMode of weathers) {
    assert.equal(
      resolveAmbienceProfile({ appMode: 'ROGUELIKE', biomeId, weatherMode }),
      'deep_sim_void',
    );
  }
}

// Inner biomes outside explicit ROGUELIKE mode also map cleanly to deep_sim_void
assert.equal(
  resolveAmbienceProfile({ appMode: 'EXPLORE', biomeId: 'station', weatherMode: 'sunny' }),
  'deep_sim_void',
);
assert.equal(
  resolveAmbienceProfile({ appMode: 'EXPLORE', biomeId: 'library', weatherMode: 'breezy_overcast' }),
  'deep_sim_void',
);

// 3. Footstep surface mapping
assert.equal(resolveFootstepSurface('meadow'), 'grass');
assert.equal(resolveFootstepSurface('wild_forest'), 'grass');
assert.equal(resolveFootstepSurface('sluice_dungeon'), 'dungeon');
assert.equal(resolveFootstepSurface('town'), 'stone');
assert.equal(resolveFootstepSurface('north_city'), 'stone');
assert.equal(resolveFootstepSurface('station'), 'stone');
assert.equal(resolveFootstepSurface('library'), 'stone');

// 4. Mute preference sanitization & safe storage fallbacks
assert.equal(sanitizeAudioMuted(true), true);
assert.equal(sanitizeAudioMuted(1), true);
assert.equal(sanitizeAudioMuted('1'), true);
assert.equal(sanitizeAudioMuted('true'), true);
assert.equal(sanitizeAudioMuted(false), false);
assert.equal(sanitizeAudioMuted(0), false);
assert.equal(sanitizeAudioMuted('0'), false);
assert.equal(sanitizeAudioMuted('false'), false);
assert.equal(sanitizeAudioMuted(null), false);
assert.equal(sanitizeAudioMuted(undefined), false);
assert.equal(sanitizeAudioMuted('garbage'), false);

// Explicit null storage fallback (Node without localStorage)
assert.equal(loadAudioMuted(null), false);
assert.equal(saveAudioMuted(true, null), false);

// Throwing storage fallback
const throwingStorage: AudioStorageLike = {
  getItem() {
    throw new Error('storage blocked');
  },
  setItem() {
    throw new Error('storage full');
  },
};
assert.equal(loadAudioMuted(throwingStorage), false);
assert.equal(saveAudioMuted(true, throwingStorage), false);

// Round-trip persistence
const mem = createMemoryStorage();
assert.equal(loadAudioMuted(mem), false);
assert.equal(saveAudioMuted(true, mem), true);
assert.equal(mem.store.get(AUDIO_MUTED_STORAGE_KEY), '1');
assert.equal(loadAudioMuted(mem), true);
assert.equal(saveAudioMuted(false, mem), true);
assert.equal(mem.store.get(AUDIO_MUTED_STORAGE_KEY), '0');
assert.equal(loadAudioMuted(mem), false);

// 5. Isolation & zero-external-audio redlines
const audioStateSrc = fs.readFileSync(
  new URL('../src/logic/AudioState.ts', import.meta.url),
  'utf8',
);
assert.equal(/\bthree\b/i.test(audioStateSrc), false);
assert.equal(/\bwindow\b|\bdocument\b|\bAudioContext\b/.test(audioStateSrc), false);

const procAudioSrc = fs.readFileSync(
  new URL('../src/audio/ProceduralAudio.ts', import.meta.url),
  'utf8',
);
assert.equal(/https?:\/\//i.test(procAudioSrc), false);
assert.equal(/\.(mp3|wav|ogg)\b/i.test(procAudioSrc), false);

const rogueSrc = fs.readFileSync(
  new URL('../src/logic/RoguelikeRun.ts', import.meta.url),
  'utf8',
);
const tacticalSrc = fs.readFileSync(
  new URL('../src/logic/TacticalEngine.ts', import.meta.url),
  'utf8',
);
assert.equal(rogueSrc.includes('AudioState') || rogueSrc.includes('ProceduralAudio'), false);
assert.equal(tacticalSrc.includes('AudioState') || tacticalSrc.includes('ProceduralAudio'), false);

console.log('PASS: phase19b-audio-routing (all assertions green)');
