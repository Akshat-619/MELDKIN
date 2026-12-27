export type FocusTimerMode = 'countdown' | 'stopwatch';

export type FocusAlarmCategory = 'classic' | 'funny' | 'fancy' | 'aesthetic';

export type FocusAlarmSound =
  | 'chime'
  | 'bell'
  | 'digital'
  | 'gong'
  | 'duck'
  | 'airhorn'
  | 'boing'
  | 'retro'
  | 'westminster'
  | 'harp'
  | 'champagne'
  | 'lofi'
  | 'musicbox'
  | 'bowl';

export interface FocusAlarmOption {
  id: FocusAlarmSound;
  category: FocusAlarmCategory;
  label: string;
  description: string;
}

export const FOCUS_ALARM_CATEGORIES: Array<{
  id: FocusAlarmCategory;
  label: string;
}> = [
  { id: 'classic', label: 'Classic' },
  { id: 'funny', label: 'Funny' },
  { id: 'fancy', label: 'Fancy' },
  { id: 'aesthetic', label: 'Aesthetic' },
];

export const FOCUS_ALARM_SOUNDS: FocusAlarmOption[] = [
  // Classic
  { id: 'chime', category: 'classic', label: 'Soft chime', description: 'Warm ascending notes' },
  { id: 'bell', category: 'classic', label: 'Classic bell', description: 'Resonant desk bell' },
  { id: 'digital', category: 'classic', label: 'Digital alarm', description: 'Crisp triple beep' },
  { id: 'gong', category: 'classic', label: 'Deep gong', description: 'Low resonant tone' },
  // Funny
  { id: 'duck', category: 'funny', label: 'Rubber duck', description: 'Squeaky double quack' },
  { id: 'airhorn', category: 'funny', label: 'Airhorn', description: 'Hype stadium blast' },
  { id: 'boing', category: 'funny', label: 'Spring boing', description: 'Cartoon bounce wobble' },
  { id: 'retro', category: 'funny', label: 'Level up!', description: '8-bit victory jingle' },
  // Fancy
  { id: 'westminster', category: 'fancy', label: 'Westminster', description: 'Grand clock tower chime' },
  { id: 'harp', category: 'fancy', label: 'Crystal harp', description: 'Lush penthouse arpeggio' },
  { id: 'champagne', category: 'fancy', label: 'Champagne pop', description: 'Cork pop & sparkle' },
  // Aesthetic
  { id: 'lofi', category: 'aesthetic', label: 'Lo-fi Rhodes', description: 'Dreamy warm maj9 chord' },
  { id: 'musicbox', category: 'aesthetic', label: 'Music box', description: 'Delicate celesta melody' },
  { id: 'bowl', category: 'aesthetic', label: 'Singing bowl', description: 'Crystal meditation hum' },
];

export interface FocusTimerPrefs {
  mode: FocusTimerMode;
  durationSeconds: number;
  label: string;
  soundEnabled: boolean;
  alarmSound: FocusAlarmSound;
  hourlyAlertEnabled: boolean;
}

export const FOCUS_TIMER_STORAGE_KEY = 'meldkin-focus-timer';

export const DEFAULT_FOCUS_PREFS: FocusTimerPrefs = {
  mode: 'countdown',
  durationSeconds: 25 * 60,
  label: '',
  soundEnabled: true,
  alarmSound: 'bell',
  hourlyAlertEnabled: true,
};

export const FOCUS_PRESETS: Array<{ label: string; seconds: number }> = [
  { label: '15m', seconds: 15 * 60 },
  { label: '25m', seconds: 25 * 60 },
  { label: '50m', seconds: 50 * 60 },
  { label: '90m', seconds: 90 * 60 },
];

export function formatFocusClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
}

export function splitSecondsToHMS(totalSeconds: number): {
  hours: number;
  minutes: number;
  seconds: number;
} {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  return {
    hours: Math.floor(safe / 3600),
    minutes: Math.floor((safe % 3600) / 60),
    seconds: safe % 60,
  };
}

/**
 * Converts arbitrary non-negative hours/minutes/seconds into total seconds with no upper cap.
 */
export function hmsToSeconds(hours: number, minutes: number, seconds: number): number {
  const h = Number.isFinite(hours) && hours > 0 ? Math.floor(hours) : 0;
  const m = Number.isFinite(minutes) && minutes > 0 ? Math.floor(minutes) : 0;
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const total = h * 3600 + m * 60 + s;
  if (!Number.isFinite(total)) return 0;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, total));
}

export function parseNonNegativeInt(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.floor(num));
}

const VALID_ALARM_IDS = new Set<string>(FOCUS_ALARM_SOUNDS.map((s) => s.id));

function isValidAlarmSound(value: unknown): value is FocusAlarmSound {
  return typeof value === 'string' && VALID_ALARM_IDS.has(value);
}

export function loadFocusTimerPrefs(): FocusTimerPrefs {
  try {
    const raw = localStorage.getItem(FOCUS_TIMER_STORAGE_KEY);
    if (!raw) return DEFAULT_FOCUS_PREFS;
    const parsed = JSON.parse(raw) as Partial<FocusTimerPrefs>;
    const mode: FocusTimerMode = parsed.mode === 'stopwatch' ? 'stopwatch' : 'countdown';
    const durationSeconds =
      typeof parsed.durationSeconds === 'number' &&
      Number.isFinite(parsed.durationSeconds) &&
      parsed.durationSeconds >= 1
        ? Math.floor(parsed.durationSeconds)
        : DEFAULT_FOCUS_PREFS.durationSeconds;
    const label = typeof parsed.label === 'string' ? parsed.label.slice(0, 120) : '';
    const soundEnabled =
      typeof parsed.soundEnabled === 'boolean'
        ? parsed.soundEnabled
        : DEFAULT_FOCUS_PREFS.soundEnabled;
    const alarmSound: FocusAlarmSound = isValidAlarmSound(parsed.alarmSound)
      ? parsed.alarmSound
      : DEFAULT_FOCUS_PREFS.alarmSound;
    const hourlyAlertEnabled =
      typeof parsed.hourlyAlertEnabled === 'boolean'
        ? parsed.hourlyAlertEnabled
        : DEFAULT_FOCUS_PREFS.hourlyAlertEnabled;
    return { mode, durationSeconds, label, soundEnabled, alarmSound, hourlyAlertEnabled };
  } catch {
    return DEFAULT_FOCUS_PREFS;
  }
}

export function saveFocusTimerPrefs(prefs: FocusTimerPrefs): void {
  try {
    localStorage.setItem(FOCUS_TIMER_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

// Shared AudioContext so user gestures unlock alarm & ambient playback reliably
let sharedAudioCtx: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockFocusAudio(): void {
  const ctx = getSharedAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    type: OscillatorType;
    freq: number;
    endFreq?: number;
    startOffset: number;
    attack: number;
    duration: number;
    gain: number;
    detune?: number;
    filterFreq?: number;
    filterQ?: number;
  }
): void {
  const now = ctx.currentTime + opts.startOffset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);
  }
  if (opts.detune) osc.detune.setValueAtTime(opts.detune, now);

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(opts.gain, now + opts.attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  if (opts.filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opts.filterFreq, now);
    filter.Q.setValueAtTime(opts.filterQ ?? 1.2, now);
    osc.connect(filter);
    filter.connect(amp);
  } else {
    osc.connect(amp);
  }

  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.06);
}

function scheduleNoiseBurst(
  ctx: AudioContext,
  opts: {
    startOffset: number;
    duration: number;
    gain: number;
    filterType: BiquadFilterType;
    freq: number;
    endFreq?: number;
    q?: number;
  }
): void {
  const length = Math.max(1, Math.floor(ctx.sampleRate * opts.duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const now = ctx.currentTime + opts.startOffset;
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), now + opts.duration);
  }
  filter.Q.setValueAtTime(opts.q ?? 1, now);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(opts.gain, now + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start(now);
  src.stop(now + opts.duration + 0.04);
}

export function playFocusAlarm(
  sound: FocusAlarmSound = 'bell',
  variant: 'complete' | 'hourly' = 'complete'
): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      const isHourly = variant === 'hourly';

      switch (sound) {
        case 'chime': {
          const notes = isHourly ? [523.25, 783.99] : [523.25, 659.25, 783.99, 1046.5];
          notes.forEach((freq, idx) => {
            scheduleTone(ctx, {
              type: 'sine',
              freq,
              startOffset: idx * 0.14,
              attack: 0.03,
              duration: isHourly ? 1.1 : 1.35,
              gain: isHourly ? 0.12 : 0.13,
            });
          });
          break;
        }

        case 'bell': {
          const strikes = isHourly ? [0, 0.72] : [0, 0.68, 1.36];
          const baseFreq = isHourly ? 740 : 880;
          strikes.forEach((offset) => {
            scheduleTone(ctx, { type: 'sine', freq: baseFreq, startOffset: offset, attack: 0.008, duration: 1.5, gain: 0.16 });
            scheduleTone(ctx, { type: 'sine', freq: baseFreq * 2.0, startOffset: offset, attack: 0.006, duration: 0.75, gain: 0.06 });
            scheduleTone(ctx, { type: 'sine', freq: baseFreq * 2.756, startOffset: offset, attack: 0.006, duration: 0.45, gain: 0.035 });
          });
          break;
        }

        case 'digital': {
          const bursts = isHourly ? [0] : [0, 0.92];
          bursts.forEach((burstOffset) => {
            const beeps = isHourly ? [0, 0.2] : [0, 0.18, 0.36];
            beeps.forEach((beepOffset) => {
              scheduleTone(ctx, { type: 'triangle', freq: 1040, startOffset: burstOffset + beepOffset, attack: 0.006, duration: 0.13, gain: 0.15 });
              scheduleTone(ctx, { type: 'square', freq: 2080, startOffset: burstOffset + beepOffset, attack: 0.005, duration: 0.11, gain: 0.03 });
            });
          });
          break;
        }

        case 'gong': {
          const hits = isHourly ? [0] : [0, 1.15];
          hits.forEach((offset) => {
            scheduleTone(ctx, { type: 'sine', freq: 130.81, startOffset: offset, attack: 0.04, duration: 2.6, gain: 0.2 });
            scheduleTone(ctx, { type: 'sine', freq: 196.0, startOffset: offset, attack: 0.05, duration: 2.0, gain: 0.1 });
            scheduleTone(ctx, { type: 'sine', freq: 261.63, startOffset: offset + 0.02, attack: 0.04, duration: 1.5, gain: 0.05 });
          });
          break;
        }

        case 'duck': {
          // Squeaky playful rubber duck double-quack
          const quacks = isHourly ? [0] : [0, 0.34, 0.68];
          quacks.forEach((offset, idx) => {
            const base = idx % 2 === 0 ? 520 : 560;
            scheduleTone(ctx, {
              type: 'sawtooth',
              freq: base,
              endFreq: base * 1.65,
              startOffset: offset,
              attack: 0.015,
              duration: 0.09,
              gain: 0.12,
              filterFreq: 1350,
              filterQ: 2.2,
            });
            scheduleTone(ctx, {
              type: 'sawtooth',
              freq: base * 1.65,
              endFreq: base * 0.78,
              startOffset: offset + 0.08,
              attack: 0.01,
              duration: 0.14,
              gain: 0.11,
              filterFreq: 980,
              filterQ: 2.6,
            });
          });
          break;
        }

        case 'airhorn': {
          // Classic stadium hype triple burst
          const hits = isHourly ? [{ t: 0, d: 0.32 }] : [{ t: 0, d: 0.13 }, { t: 0.17, d: 0.13 }, { t: 0.34, d: 0.55 }];
          const freqs = [311.13, 392.0, 466.16, 622.25];
          hits.forEach(({ t, d }) => {
            freqs.forEach((f, i) => {
              scheduleTone(ctx, {
                type: 'sawtooth',
                freq: f,
                detune: i % 2 === 0 ? -7 : 9,
                startOffset: t,
                attack: 0.01,
                duration: d,
                gain: 0.048,
                filterFreq: 1800,
                filterQ: 0.9,
              });
            });
          });
          break;
        }

        case 'boing': {
          // Cartoon springy bounce using rapid pitch vibrato
          const bounces = isHourly ? [0] : [0, 0.52];
          bounces.forEach((offset) => {
            const now = ctx.currentTime + offset;
            const osc = ctx.createOscillator();
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            const amp = ctx.createGain();

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(175, now);
            osc.frequency.exponentialRampToValueAtTime(420, now + 0.12);
            osc.frequency.exponentialRampToValueAtTime(240, now + 0.45);

            lfo.type = 'sine';
            lfo.frequency.setValueAtTime(19, now);
            lfoGain.gain.setValueAtTime(55, now);
            lfoGain.gain.exponentialRampToValueAtTime(4, now + 0.46);
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);

            amp.gain.setValueAtTime(0.0001, now);
            amp.gain.exponentialRampToValueAtTime(0.22, now + 0.015);
            amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

            osc.connect(amp);
            amp.connect(ctx.destination);
            osc.start(now);
            lfo.start(now);
            osc.stop(now + 0.52);
            lfo.stop(now + 0.52);
          });
          break;
        }

        case 'retro': {
          // 8-bit level-up fanfare
          const notes = isHourly
            ? [
                { f: 523.25, t: 0, d: 0.09 },
                { f: 659.25, t: 0.09, d: 0.09 },
                { f: 783.99, t: 0.18, d: 0.22 },
              ]
            : [
                { f: 523.25, t: 0, d: 0.08 },
                { f: 659.25, t: 0.08, d: 0.08 },
                { f: 783.99, t: 0.16, d: 0.08 },
                { f: 1046.5, t: 0.24, d: 0.1 },
                { f: 783.99, t: 0.35, d: 0.09 },
                { f: 1046.5, t: 0.45, d: 0.42 },
              ];
          notes.forEach(({ f, t, d }) => {
            scheduleTone(ctx, { type: 'square', freq: f, startOffset: t, attack: 0.005, duration: d, gain: 0.055 });
            scheduleTone(ctx, { type: 'triangle', freq: f * 2, startOffset: t, attack: 0.005, duration: d, gain: 0.03 });
          });
          break;
        }

        case 'westminster': {
          // Grand clock tower quarter chime (E4 - C4 - D4 - G3)
          const notes = isHourly
            ? [
                { f: 659.25, t: 0 },
                { f: 523.25, t: 0.46 },
              ]
            : [
                { f: 659.25, t: 0 },
                { f: 523.25, t: 0.42 },
                { f: 587.33, t: 0.84 },
                { f: 392.0, t: 1.28 },
              ];
          notes.forEach(({ f, t }) => {
            scheduleTone(ctx, { type: 'sine', freq: f, startOffset: t, attack: 0.012, duration: 1.4, gain: 0.14 });
            scheduleTone(ctx, { type: 'sine', freq: f * 2, startOffset: t, attack: 0.01, duration: 0.75, gain: 0.04 });
            scheduleTone(ctx, { type: 'sine', freq: f * 3, startOffset: t, attack: 0.01, duration: 0.45, gain: 0.02 });
          });
          break;
        }

        case 'harp': {
          // Shimmering luxury penthouse harp arpeggio
          const notes = isHourly
            ? [523.25, 659.25, 783.99, 987.77]
            : [261.63, 329.63, 392.0, 493.88, 523.25, 659.25, 783.99, 987.77, 1046.5];
          notes.forEach((freq, idx) => {
            scheduleTone(ctx, {
              type: 'triangle',
              freq,
              startOffset: idx * 0.065,
              attack: 0.008,
              duration: 1.45,
              gain: 0.085,
            });
            scheduleTone(ctx, {
              type: 'sine',
              freq: freq * 2,
              startOffset: idx * 0.065,
              attack: 0.008,
              duration: 0.85,
              gain: 0.025,
            });
          });
          break;
        }

        case 'champagne': {
          // Cork pop + fizzy sparkle shimmer
          scheduleTone(ctx, { type: 'sine', freq: 240, endFreq: 760, startOffset: 0, attack: 0.005, duration: 0.065, gain: 0.22 });
          scheduleNoiseBurst(ctx, { startOffset: 0.04, duration: 0.09, gain: 0.14, filterType: 'bandpass', freq: 1800, endFreq: 4200, q: 1.4 });
          scheduleNoiseBurst(ctx, { startOffset: 0.12, duration: isHourly ? 0.6 : 1.15, gain: 0.045, filterType: 'highpass', freq: 4500 });
          const sparkles = isHourly ? [1318.5, 1760] : [1318.5, 1568, 1760, 2093, 2637];
          sparkles.forEach((f, idx) => {
            scheduleTone(ctx, {
              type: 'sine',
              freq: f,
              startOffset: 0.16 + idx * 0.085,
              attack: 0.008,
              duration: 0.55,
              gain: 0.06,
            });
          });
          break;
        }

        case 'lofi': {
          // Warm dreamy Fmaj9 electric piano chord
          const chord = isHourly ? [349.23, 440.0, 523.25] : [261.63, 329.63, 392.0, 493.88, 587.33];
          chord.forEach((freq, idx) => {
            scheduleTone(ctx, {
              type: 'sine',
              freq,
              detune: idx % 2 === 0 ? -3 : 4,
              startOffset: idx * 0.035,
              attack: 0.04,
              duration: isHourly ? 1.8 : 2.5,
              gain: 0.085,
            });
            scheduleTone(ctx, {
              type: 'triangle',
              freq: freq * 2,
              startOffset: idx * 0.035,
              attack: 0.02,
              duration: 0.9,
              gain: 0.015,
            });
          });
          break;
        }

        case 'musicbox': {
          // Delicate celesta music box phrase
          const notes = isHourly
            ? [1046.5, 1318.5, 1567.98]
            : [1046.5, 1318.5, 1174.66, 1567.98, 1318.5, 2093.0];
          notes.forEach((freq, idx) => {
            scheduleTone(ctx, { type: 'sine', freq, startOffset: idx * 0.19, attack: 0.005, duration: 1.15, gain: 0.085 });
            scheduleTone(ctx, { type: 'sine', freq: freq * 2, startOffset: idx * 0.19, attack: 0.004, duration: 0.45, gain: 0.028 });
          });
          break;
        }

        case 'bowl': {
          // Hypnotic Tibetan singing bowl overtones
          const dur = isHourly ? 2.6 : 3.8;
          scheduleTone(ctx, { type: 'sine', freq: 293.66, startOffset: 0, attack: 0.12, duration: dur, gain: 0.15 });
          scheduleTone(ctx, { type: 'sine', freq: 296.0, startOffset: 0, attack: 0.12, duration: dur, gain: 0.065 });
          scheduleTone(ctx, { type: 'sine', freq: 587.33, startOffset: 0.03, attack: 0.08, duration: dur * 0.85, gain: 0.05 });
          scheduleTone(ctx, { type: 'sine', freq: 880.0, startOffset: 0.06, attack: 0.06, duration: dur * 0.65, gain: 0.022 });
          break;
        }
      }
    } catch {
      // ignore audio synthesis failures
    }
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}

export function playFocusCompleteChime(): void {
  playFocusAlarm('chime', 'complete');
}
