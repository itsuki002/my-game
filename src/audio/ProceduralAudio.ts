import {
  loadAudioMuted,
  saveAudioMuted,
  type AmbienceProfileId,
  type FootstepSurface,
  type SfxKind,
} from '../logic/AudioState';

export interface PlaySfxOptions {
  surface?: FootstepSurface;
  delayMs?: number;
}

export interface ProceduralAudioHandle {
  isMuted: () => boolean;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => boolean;
  setAmbience: (profileId: AmbienceProfileId) => void;
  getAmbience: () => AmbienceProfileId;
  playSfx: (kind: SfxKind, options?: PlaySfxOptions) => void;
  unlock: () => void;
  dispose: () => void;
}

interface AmbiencePreset {
  filterType: BiquadFilterType;
  freq: number;
  q: number;
  noiseGain: number;
  droneFreq: number;
  droneGain: number;
}

const AMBIENCE_PRESETS: Record<AmbienceProfileId, AmbiencePreset> = {
  town_sunny: {
    filterType: 'bandpass',
    freq: 520,
    q: 0.9,
    noiseGain: 0.032,
    droneFreq: 110,
    droneGain: 0.0001,
  },
  meadow_breeze: {
    filterType: 'bandpass',
    freq: 680,
    q: 1.1,
    noiseGain: 0.044,
    droneFreq: 110,
    droneGain: 0.0001,
  },
  north_city_street: {
    filterType: 'lowpass',
    freq: 460,
    q: 0.7,
    noiseGain: 0.034,
    droneFreq: 98,
    droneGain: 0.0001,
  },
  forest_deep: {
    filterType: 'bandpass',
    freq: 580,
    q: 1.35,
    noiseGain: 0.05,
    droneFreq: 98,
    droneGain: 0.0001,
  },
  dungeon_sluice: {
    filterType: 'lowpass',
    freq: 290,
    q: 1.2,
    noiseGain: 0.055,
    droneFreq: 68,
    droneGain: 0.018,
  },
  weather_rain: {
    filterType: 'bandpass',
    freq: 1350,
    q: 0.65,
    noiseGain: 0.054,
    droneFreq: 110,
    droneGain: 0.0001,
  },
  deep_sim_void: {
    filterType: 'lowpass',
    freq: 240,
    q: 1.4,
    noiseGain: 0.024,
    droneFreq: 82.4,
    droneGain: 0.034,
  },
};

const MASTER_ACTIVE_GAIN = 0.82;
const FLOOR_GAIN = 0.0001;
const FOOTSTEP_THROTTLE_MS = 260;

function createSoftPinkNoiseBuffer(ctx: AudioContext, durationSec = 2.0): AudioBuffer {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Paul Kellet pink-noise approximation for warm, non-harsh breeze/rain textures
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let peak = 0.0001;

  for (let i = 0; i < sampleCount; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const sample = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    data[i] = sample;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
  }

  const norm = 0.72 / peak;
  for (let i = 0; i < sampleCount; i++) {
    data[i] *= norm;
  }
  return buffer;
}

function rampParam(param: AudioParam, target: number, now: number, durationSec: number): void {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(target, now + durationSec);
}

/**
 * Zero-external-link procedural Web Audio synthesizer providing gentle SFX
 * and smooth dual-world ambience beds tailored for mobile and desktop browsers.
 */
export function createProceduralAudio(): ProceduralAudioHandle {
  let muted = loadAudioMuted();
  let currentProfile: AmbienceProfileId = 'town_sunny';
  let disposed = false;
  let isPageHidden = typeof document !== 'undefined' ? document.hidden : false;
  let lastFootstepMs = 0;
  let stepToggle = false;
  let modTick = 0;

  let ctx: AudioContext | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let masterGain: GainNode | null = null;
  let sfxBus: GainNode | null = null;
  let ambienceBus: GainNode | null = null;
  let ambNoiseSource: AudioBufferSourceNode | null = null;
  let ambFilter: BiquadFilterNode | null = null;
  let ambNoiseGain: GainNode | null = null;
  let ambDroneOsc: OscillatorNode | null = null;
  let ambDroneFilter: BiquadFilterNode | null = null;
  let ambDroneGain: GainNode | null = null;
  let schedulerId: number | null = null;

  const stopScheduler = () => {
    if (schedulerId !== null && typeof window !== 'undefined') {
      window.clearInterval(schedulerId);
      schedulerId = null;
    }
  };

  const applyAmbiencePreset = (profileId: AmbienceProfileId, fadeSec: number) => {
    if (!ctx || !ambFilter || !ambNoiseGain || !ambDroneOsc || !ambDroneGain) return;
    const preset = AMBIENCE_PRESETS[profileId];
    const now = ctx.currentTime;
    ambFilter.type = preset.filterType;
    rampParam(ambFilter.frequency, preset.freq, now, fadeSec);
    rampParam(ambFilter.Q, preset.q, now, fadeSec);
    rampParam(ambNoiseGain.gain, preset.noiseGain, now, fadeSec);
    rampParam(ambDroneOsc.frequency, preset.droneFreq, now, fadeSec);
    rampParam(ambDroneGain.gain, preset.droneGain, now, fadeSec);
  };

  const scheduleTone = (
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    attackSec = 0.008,
  ) => {
    if (!ctx || !sfxBus) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + durationSec);
    }

    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(0.9, startTime);

    const safeAttack = Math.min(attackSec, durationSec * 0.45);
    gain.gain.setValueAtTime(FLOOR_GAIN, startTime);
    gain.gain.linearRampToValueAtTime(Math.max(FLOOR_GAIN, peakGain), startTime + safeAttack);
    gain.gain.exponentialRampToValueAtTime(FLOOR_GAIN, startTime + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(sfxBus);

    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore double disconnect on dispose
      }
    };

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.03);
  };

  const scheduleNoise = (
    startTime: number,
    durationSec: number,
    peakGain: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    q = 1.0,
    attackSec = 0.006,
  ) => {
    if (!ctx || !sfxBus || !noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), startTime);
    if (endFreq !== startFreq) {
      filter.frequency.linearRampToValueAtTime(Math.max(40, endFreq), startTime + durationSec);
    }
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    const safeAttack = Math.min(attackSec, durationSec * 0.4);
    gain.gain.setValueAtTime(FLOOR_GAIN, startTime);
    gain.gain.linearRampToValueAtTime(Math.max(FLOOR_GAIN, peakGain), startTime + safeAttack);
    gain.gain.exponentialRampToValueAtTime(FLOOR_GAIN, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxBus);

    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore double disconnect on dispose
      }
    };

    const maxOffset = Math.max(0, noiseBuffer.duration - durationSec - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(startTime, offset, durationSec + 0.04);
  };

  const scheduleAmbienceAccent = (
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    peakGain: number,
    attackSec: number,
    lowpassFreq: number,
  ) => {
    if (!ctx || !ambienceBus) return;
    const now = ctx.currentTime + 0.05;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpassFreq, now);
    filter.Q.setValueAtTime(1.1, now);

    gain.gain.setValueAtTime(FLOOR_GAIN, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + attackSec);
    gain.gain.exponentialRampToValueAtTime(FLOOR_GAIN, now + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ambienceBus);

    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };

    osc.start(now);
    osc.stop(now + durationSec + 0.04);
  };

  const startScheduler = () => {
    if (disposed || muted || isPageHidden || schedulerId !== null || typeof window === 'undefined') {
      return;
    }
    schedulerId = window.setInterval(() => {
      if (disposed || muted || isPageHidden || !ctx || ctx.state !== 'running' || !ambFilter) {
        return;
      }
      modTick += 1;
      const preset = AMBIENCE_PRESETS[currentProfile];
      const now = ctx.currentTime;
      const wave = 1 + Math.sin(modTick * 0.9) * 0.12;
      rampParam(ambFilter.frequency, preset.freq * wave, now, 1.3);

      if (currentProfile === 'dungeon_sluice' && modTick % 2 === 0 && Math.random() < 0.72) {
        const base = 1150 + Math.random() * 200;
        scheduleAmbienceAccent('sine', base, base + 500, 0.052, 0.042, 0.006, 2800);
      } else if (currentProfile === 'deep_sim_void' && modTick % 3 === 0) {
        const tone = modTick % 6 === 0 ? 329.63 : 246.94;
        scheduleAmbienceAccent('sine', tone, tone * 0.992, 1.2, 0.018, 0.3, 980);
      }
    }, 1450);
  };

  const ensureContext = (): AudioContext | null => {
    if (disposed) return null;
    if (ctx) return ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;

    try {
      const created = new AudioCtor();
      noiseBuffer = createSoftPinkNoiseBuffer(created, 2.0);

      masterGain = created.createGain();
      masterGain.gain.setValueAtTime(muted || isPageHidden ? FLOOR_GAIN : MASTER_ACTIVE_GAIN, created.currentTime);
      masterGain.connect(created.destination);

      sfxBus = created.createGain();
      sfxBus.gain.setValueAtTime(0.85, created.currentTime);
      sfxBus.connect(masterGain);

      ambienceBus = created.createGain();
      ambienceBus.gain.setValueAtTime(0.65, created.currentTime);
      ambienceBus.connect(masterGain);

      ambNoiseSource = created.createBufferSource();
      ambNoiseSource.buffer = noiseBuffer;
      ambNoiseSource.loop = true;

      ambFilter = created.createBiquadFilter();
      ambNoiseGain = created.createGain();

      ambNoiseSource.connect(ambFilter);
      ambFilter.connect(ambNoiseGain);
      ambNoiseGain.connect(ambienceBus);

      ambDroneOsc = created.createOscillator();
      ambDroneOsc.type = 'sine';
      ambDroneFilter = created.createBiquadFilter();
      ambDroneFilter.type = 'lowpass';
      ambDroneFilter.frequency.setValueAtTime(280, created.currentTime);
      ambDroneGain = created.createGain();

      ambDroneOsc.connect(ambDroneFilter);
      ambDroneFilter.connect(ambDroneGain);
      ambDroneGain.connect(ambienceBus);

      const preset = AMBIENCE_PRESETS[currentProfile];
      const now = created.currentTime;
      ambFilter.type = preset.filterType;
      ambFilter.frequency.setValueAtTime(preset.freq, now);
      ambFilter.Q.setValueAtTime(preset.q, now);
      ambNoiseGain.gain.setValueAtTime(preset.noiseGain, now);
      ambDroneOsc.frequency.setValueAtTime(preset.droneFreq, now);
      ambDroneGain.gain.setValueAtTime(preset.droneGain, now);

      ambNoiseSource.start(now);
      ambDroneOsc.start(now);

      ctx = created;
      if (!muted && !isPageHidden) {
        startScheduler();
      }
      return created;
    } catch {
      return null;
    }
  };

  const unlock = () => {
    if (disposed) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended' && !isPageHidden) {
      ac.resume().catch(() => {});
    }
    if (masterGain && !muted && !isPageHidden) {
      rampParam(masterGain.gain, MASTER_ACTIVE_GAIN, ac.currentTime, 0.16);
      applyAmbiencePreset(currentProfile, 0.35);
      startScheduler();
    }
  };

  const setMuted = (nextMuted: boolean) => {
    muted = nextMuted;
    saveAudioMuted(nextMuted);
    if (!ctx || !masterGain) {
      if (!nextMuted) {
        stopScheduler();
      }
      return;
    }
    const now = ctx.currentTime;
    if (muted || isPageHidden) {
      rampParam(masterGain.gain, FLOOR_GAIN, now, 0.08);
      stopScheduler();
    } else {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      rampParam(masterGain.gain, MASTER_ACTIVE_GAIN, now, 0.18);
      applyAmbiencePreset(currentProfile, 0.35);
      startScheduler();
    }
  };

  const toggleMuted = (): boolean => {
    const next = !muted;
    if (!next) {
      ensureContext();
    }
    setMuted(next);
    return muted;
  };

  const setAmbience = (profileId: AmbienceProfileId) => {
    if (currentProfile === profileId) return;
    currentProfile = profileId;
    applyAmbiencePreset(profileId, 0.5);
  };

  const playSfx = (kind: SfxKind, options?: PlaySfxOptions) => {
    if (disposed || muted || isPageHidden || !ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (kind === 'footstep') {
      if (nowMs - lastFootstepMs < FOOTSTEP_THROTTLE_MS) return;
      lastFootstepMs = nowMs;
      stepToggle = !stepToggle;
    }

    const delaySec = Math.max(0, (options?.delayMs ?? 0) / 1000);
    const t = ctx.currentTime + delaySec;

    switch (kind) {
      case 'ui_click':
        scheduleTone('triangle', 640, 420, t, 0.044, 0.1, 'lowpass', 1800, 0.005);
        break;

      case 'portal_transition':
        scheduleNoise(t, 0.36, 0.095, 'bandpass', 320, 860, 1.0, 0.06);
        scheduleNoise(t + 0.18, 0.22, 0.055, 'bandpass', 860, 420, 1.1, 0.04);
        scheduleTone('sine', 330, 440, t + 0.04, 0.28, 0.05, 'lowpass', 1400, 0.05);
        break;

      case 'footstep': {
        const pitch = stepToggle ? 0.94 : 1.06;
        const surface = options?.surface ?? 'stone';
        if (surface === 'grass') {
          scheduleNoise(t, 0.065, 0.065, 'bandpass', 440 * pitch, 340 * pitch, 1.2, 0.006);
          scheduleTone('sine', 96 * pitch, 58 * pitch, t, 0.055, 0.045, 'lowpass', 260, 0.005);
        } else if (surface === 'dungeon') {
          scheduleNoise(t, 0.048, 0.06, 'bandpass', 860 * pitch, 620 * pitch, 1.5, 0.005);
          scheduleTone('triangle', 220 * pitch, 115 * pitch, t, 0.046, 0.06, 'lowpass', 980, 0.005);
          scheduleNoise(t + 0.085, 0.055, 0.022, 'lowpass', 1100, 560, 0.9, 0.008);
        } else {
          scheduleNoise(t, 0.042, 0.055, 'bandpass', 1120 * pitch, 820 * pitch, 1.8, 0.004);
          scheduleTone('triangle', 270 * pitch, 145 * pitch, t, 0.045, 0.055, 'lowpass', 1300, 0.004);
        }
        break;
      }

      case 'wrench_turn':
        scheduleTone('triangle', 1180, 780, t, 0.055, 0.12, 'bandpass', 2100, 0.004);
        scheduleNoise(t, 0.042, 0.08, 'bandpass', 2100, 1400, 2.0, 0.004);
        scheduleTone('triangle', 1240, 820, t + 0.11, 0.055, 0.11, 'bandpass', 2100, 0.004);
        scheduleNoise(t + 0.11, 0.042, 0.075, 'bandpass', 2100, 1500, 2.0, 0.004);
        scheduleNoise(t + 0.16, 0.34, 0.11, 'lowpass', 360, 240, 1.2, 0.03);
        scheduleTone('sine', 150, 82, t + 0.16, 0.32, 0.08, 'lowpass', 380, 0.025);
        break;

      case 'chest_open':
        scheduleTone('triangle', 523.25, 523.25, t, 0.22, 0.11, 'lowpass', 2600, 0.008);
        scheduleTone('triangle', 659.25, 659.25, t + 0.075, 0.22, 0.11, 'lowpass', 2600, 0.008);
        scheduleTone('triangle', 783.99, 783.99, t + 0.15, 0.28, 0.11, 'lowpass', 2600, 0.008);
        break;

      case 'tuning_craft':
        scheduleTone('sine', 587.33, 587.33, t, 0.28, 0.09, 'lowpass', 3400, 0.008);
        scheduleTone('triangle', 880, 880, t + 0.055, 0.28, 0.08, 'lowpass', 3400, 0.008);
        scheduleTone('sine', 1174.66, 1174.66, t + 0.11, 0.3, 0.09, 'lowpass', 3800, 0.008);
        scheduleTone('sine', 1760, 1760, t + 0.165, 0.32, 0.065, 'lowpass', 4200, 0.008);
        break;

      case 'clash_hit':
        scheduleNoise(t, 0.044, 0.13, 'bandpass', 1900, 1150, 1.4, 0.004);
        scheduleTone('triangle', 1120, 860, t, 0.095, 0.08, 'lowpass', 3200, 0.004);
        scheduleTone('sine', 1680, 1290, t, 0.095, 0.065, 'lowpass', 3200, 0.004);
        break;

      case 'segment_shatter':
        scheduleNoise(t, 0.055, 0.08, 'highpass', 1600, 1100, 0.9, 0.004);
        scheduleTone('sine', 2080, 1780, t, 0.09, 0.09, 'lowpass', 4200, 0.004);
        scheduleTone('triangle', 1560, 1240, t + 0.035, 0.1, 0.09, 'lowpass', 3800, 0.004);
        scheduleTone('sine', 1220, 920, t + 0.07, 0.12, 0.085, 'lowpass', 3400, 0.004);
        break;

      case 'damage_hit':
        scheduleTone('sine', 155, 50, t, 0.125, 0.18, 'lowpass', 480, 0.005);
        scheduleNoise(t, 0.07, 0.1, 'lowpass', 480, 220, 0.9, 0.005);
        break;

      case 'combat_victory':
        scheduleTone('triangle', 392.0, 392.0, t, 0.18, 0.11, 'lowpass', 2400, 0.008);
        scheduleTone('triangle', 493.88, 493.88, t + 0.072, 0.18, 0.11, 'lowpass', 2400, 0.008);
        scheduleTone('triangle', 587.33, 587.33, t + 0.144, 0.2, 0.11, 'lowpass', 2400, 0.008);
        scheduleTone('triangle', 783.99, 783.99, t + 0.216, 0.34, 0.11, 'lowpass', 2400, 0.008);
        break;

      case 'combat_retreat':
        scheduleTone('sine', 329.63, 315, t, 0.18, 0.09, 'lowpass', 1800, 0.01);
        scheduleTone('sine', 261.63, 246, t + 0.095, 0.22, 0.085, 'lowpass', 1600, 0.01);
        scheduleNoise(t, 0.18, 0.04, 'lowpass', 620, 280, 0.8, 0.02);
        break;
    }
  };

  const onVisibilityChange = () => {
    if (disposed || typeof document === 'undefined') return;
    isPageHidden = document.hidden;
    if (!ctx || !masterGain) return;

    if (isPageHidden) {
      stopScheduler();
      rampParam(masterGain.gain, FLOOR_GAIN, ctx.currentTime, 0.08);
      ctx.suspend().catch(() => {});
    } else if (!muted) {
      ctx.resume().catch(() => {});
      rampParam(masterGain.gain, MASTER_ACTIVE_GAIN, ctx.currentTime, 0.25);
      startScheduler();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return {
    isMuted: () => muted,
    setMuted,
    toggleMuted,
    setAmbience,
    getAmbience: () => currentProfile,
    playSfx,
    unlock,
    dispose() {
      if (disposed) return;
      disposed = true;
      stopScheduler();

      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', unlock, { capture: true });
        window.removeEventListener('keydown', unlock, { capture: true });
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }

      try {
        ambNoiseSource?.stop();
      } catch {
        // ignore if already stopped
      }
      try {
        ambDroneOsc?.stop();
      } catch {
        // ignore if already stopped
      }
      for (const node of [
        ambNoiseSource,
        ambFilter,
        ambNoiseGain,
        ambDroneOsc,
        ambDroneFilter,
        ambDroneGain,
        sfxBus,
        ambienceBus,
        masterGain,
      ]) {
        try {
          node?.disconnect();
        } catch {
          // ignore
        }
      }
      ambNoiseSource = null;
      ambFilter = null;
      ambNoiseGain = null;
      ambDroneOsc = null;
      ambDroneFilter = null;
      ambDroneGain = null;
      sfxBus = null;
      ambienceBus = null;
      masterGain = null;
      noiseBuffer = null;

      if (ctx) {
        const toClose = ctx;
        ctx = null;
        toClose.close().catch(() => {});
      }
    },
  };
}
