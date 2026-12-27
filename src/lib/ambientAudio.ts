import { getSharedAudioContext } from './focusTimer';

export type AmbientSoundId =
  | 'rain'
  | 'thunder'
  | 'city'
  | 'ocean'
  | 'fireplace'
  | 'forest'
  | 'cafe'
  | 'wind';

export interface AmbientSoundOption {
  id: AmbientSoundId;
  label: string;
  description: string;
}

export const AMBIENT_SOUNDS: AmbientSoundOption[] = [
  { id: 'rain', label: 'Rain', description: 'Steady rainfall patter' },
  { id: 'thunder', label: 'Thunder', description: 'Distant rolling storm' },
  { id: 'city', label: 'Night city', description: 'Soft distant street hum' },
  { id: 'ocean', label: 'Ocean waves', description: 'Slow rolling surf' },
  { id: 'fireplace', label: 'Fireplace', description: 'Warm hearth & crackle' },
  { id: 'forest', label: 'Forest', description: 'Breeze & distant birds' },
  { id: 'cafe', label: 'Cozy café', description: 'Muffled warm room tone' },
  { id: 'wind', label: 'Soft wind', description: 'Gentle drifting breeze' },
];

export type AmbientMix = Record<AmbientSoundId, number>;

export const EMPTY_AMBIENT_MIX: AmbientMix = {
  rain: 0,
  thunder: 0,
  city: 0,
  ocean: 0,
  fireplace: 0,
  forest: 0,
  cafe: 0,
  wind: 0,
};

export interface AmbientPreset {
  id: string;
  label: string;
  mix: Partial<AmbientMix>;
}

export const AMBIENT_PRESETS: AmbientPreset[] = [
  { id: 'storm', label: 'Stormy night', mix: { rain: 0.65, thunder: 0.5, fireplace: 0.3 } },
  { id: 'tokyo', label: 'City rain', mix: { rain: 0.55, city: 0.5 } },
  { id: 'coast', label: 'Coastal cabin', mix: { ocean: 0.65, wind: 0.25, fireplace: 0.35 } },
  { id: 'woods', label: 'Quiet woods', mix: { forest: 0.6, wind: 0.35 } },
];

export const AMBIENT_STORAGE_KEY = 'meldkin-ambient-mix';

export function loadAmbientMix(): AmbientMix {
  try {
    const raw = localStorage.getItem(AMBIENT_STORAGE_KEY);
    if (!raw) return { ...EMPTY_AMBIENT_MIX };
    const parsed = JSON.parse(raw) as Partial<AmbientMix>;
    const next: AmbientMix = { ...EMPTY_AMBIENT_MIX };
    (Object.keys(EMPTY_AMBIENT_MIX) as AmbientSoundId[]).forEach((id) => {
      const val = parsed[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        next[id] = Math.max(0, Math.min(1, val));
      }
    });
    return next;
  } catch {
    return { ...EMPTY_AMBIENT_MIX };
  }
}

export function saveAmbientMix(mix: AmbientMix): void {
  try {
    localStorage.setItem(AMBIENT_STORAGE_KEY, JSON.stringify(mix));
  } catch {
    // ignore storage errors
  }
}

interface ActiveTrack {
  masterGain: GainNode;
  cleanup: () => void;
}

function createNoiseBuffer(
  ctx: AudioContext,
  type: 'white' | 'pink' | 'brown',
  seconds = 4
): AudioBuffer {
  const length = ctx.sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'white') {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  } else if (type === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
  } else {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.4;
    }
  }

  return buffer;
}

class AmbientAudioEngine {
  private tracks = new Map<AmbientSoundId, ActiveTrack>();

  private buildTrack(ctx: AudioContext, id: AmbientSoundId): ActiveTrack {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const stopCallbacks: Array<() => void> = [];

    const addLoopNoise = (
      kind: 'white' | 'pink' | 'brown',
      filterType: BiquadFilterType,
      freq: number,
      gainVal: number,
      q = 0.8
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, kind, 4);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, ctx.currentTime);
      filter.Q.setValueAtTime(q, ctx.currentTime);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainVal, ctx.currentTime);
      src.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      src.start();
      stopCallbacks.push(() => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // ignore
        }
      });
      return { filter, gain: g };
    };

    const addLfo = (param: AudioParam, rateHz: number, amount: number) => {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(rateHz, ctx.currentTime);
      lfoGain.gain.setValueAtTime(amount, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(param);
      lfo.start();
      stopCallbacks.push(() => {
        try {
          lfo.stop();
          lfo.disconnect();
        } catch {
          // ignore
        }
      });
    };

    switch (id) {
      case 'rain': {
        // Layered rainfall: gentle hiss + mid body
        addLoopNoise('pink', 'bandpass', 1100, 0.36, 0.65);
        addLoopNoise('white', 'highpass', 3200, 0.06, 0.5);
        const low = addLoopNoise('brown', 'lowpass', 360, 0.16);
        addLfo(low.gain.gain, 0.09, 0.04);
        break;
      }

      case 'thunder': {
        // Subtle distant storm wind + randomized deep rolling thunderclaps
        addLoopNoise('brown', 'lowpass', 160, 0.12);
        let timerId: number | null = null;
        let disposed = false;

        const rumble = () => {
          if (disposed) return;
          try {
            const now = ctx.currentTime;
            const dur = 3.2 + Math.random() * 2.8;
            const src = ctx.createBufferSource();
            src.buffer = createNoiseBuffer(ctx, 'brown', 6);
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(110 + Math.random() * 90, now);
            filter.frequency.exponentialRampToValueAtTime(48, now + dur);

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, now);
            env.gain.exponentialRampToValueAtTime(0.55 + Math.random() * 0.25, now + 0.35 + Math.random() * 0.35);
            env.gain.exponentialRampToValueAtTime(0.18, now + dur * 0.55);
            env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            src.connect(filter);
            filter.connect(env);
            env.connect(masterGain);
            src.start(now);
            src.stop(now + dur + 0.1);
          } catch {
            // ignore
          }
          const nextDelay = 5500 + Math.random() * 9500;
          timerId = window.setTimeout(rumble, nextDelay);
        };

        // First gentle rumble shortly after enabling so user immediately hears thunder
        timerId = window.setTimeout(rumble, 450);
        stopCallbacks.push(() => {
          disposed = true;
          if (timerId !== null) window.clearTimeout(timerId);
        });
        break;
      }

      case 'city': {
        // Warm distant urban traffic bed + occasional passing car whoosh
        addLoopNoise('brown', 'lowpass', 280, 0.24);
        addLoopNoise('pink', 'bandpass', 520, 0.1, 0.9);
        let timerId: number | null = null;
        let disposed = false;

        const passBy = () => {
          if (disposed) return;
          try {
            const now = ctx.currentTime;
            const dur = 2.4 + Math.random() * 1.8;
            const src = ctx.createBufferSource();
            src.buffer = createNoiseBuffer(ctx, 'pink', 5);
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.Q.setValueAtTime(1.1, now);
            filter.frequency.setValueAtTime(220, now);
            filter.frequency.exponentialRampToValueAtTime(680, now + dur * 0.45);
            filter.frequency.exponentialRampToValueAtTime(210, now + dur);

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, now);
            env.gain.exponentialRampToValueAtTime(0.14, now + dur * 0.45);
            env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            src.connect(filter);
            filter.connect(env);
            env.connect(masterGain);
            src.start(now);
            src.stop(now + dur + 0.08);
          } catch {
            // ignore
          }
          timerId = window.setTimeout(passBy, 4200 + Math.random() * 6500);
        };
        timerId = window.setTimeout(passBy, 900);
        stopCallbacks.push(() => {
          disposed = true;
          if (timerId !== null) window.clearTimeout(timerId);
        });
        break;
      }

      case 'ocean': {
        const surf = addLoopNoise('pink', 'lowpass', 580, 0.26);
        addLfo(surf.gain.gain, 0.12, 0.18);
        addLfo(surf.filter.frequency, 0.12, 290);
        addLoopNoise('brown', 'lowpass', 180, 0.14);
        break;
      }

      case 'fireplace': {
        addLoopNoise('brown', 'lowpass', 240, 0.22);
        let timerId: number | null = null;
        let disposed = false;

        const crackle = () => {
          if (disposed) return;
          try {
            const now = ctx.currentTime;
            const dur = 0.02 + Math.random() * 0.05;
            const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const ch = buf.getChannelData(0);
            for (let i = 0; i < len; i++) {
              ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
            }
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1600 + Math.random() * 2600, now);
            filter.Q.setValueAtTime(1.8, now);
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.08 + Math.random() * 0.12, now);
            src.connect(filter);
            filter.connect(env);
            env.connect(masterGain);
            src.start(now);
          } catch {
            // ignore
          }
          timerId = window.setTimeout(crackle, 90 + Math.random() * 520);
        };
        timerId = window.setTimeout(crackle, 150);
        stopCallbacks.push(() => {
          disposed = true;
          if (timerId !== null) window.clearTimeout(timerId);
        });
        break;
      }

      case 'forest': {
        // Rustling leaves + occasional soft distant bird chirp
        const leaves = addLoopNoise('pink', 'bandpass', 1400, 0.12, 0.7);
        addLfo(leaves.gain.gain, 0.17, 0.05);
        let timerId: number | null = null;
        let disposed = false;

        const chirp = () => {
          if (disposed) return;
          try {
            const notes = Math.random() > 0.45 ? 2 : 1;
            for (let i = 0; i < notes; i++) {
              const now = ctx.currentTime + i * 0.18;
              const osc = ctx.createOscillator();
              const env = ctx.createGain();
              const base = 2400 + Math.random() * 1400;
              osc.type = 'sine';
              osc.frequency.setValueAtTime(base, now);
              osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.06);
              osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.13);
              env.gain.setValueAtTime(0.0001, now);
              env.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
              env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
              osc.connect(env);
              env.connect(masterGain);
              osc.start(now);
              osc.stop(now + 0.16);
            }
          } catch {
            // ignore
          }
          timerId = window.setTimeout(chirp, 2600 + Math.random() * 5200);
        };
        timerId = window.setTimeout(chirp, 600);
        stopCallbacks.push(() => {
          disposed = true;
          if (timerId !== null) window.clearTimeout(timerId);
        });
        break;
      }

      case 'cafe': {
        // Cozy muffled room tone & gentle murmur modulation
        const room = addLoopNoise('pink', 'bandpass', 620, 0.18, 0.95);
        addLfo(room.filter.frequency, 0.45, 160);
        addLfo(room.gain.gain, 0.31, 0.055);
        addLoopNoise('brown', 'lowpass', 240, 0.1);
        break;
      }

      case 'wind': {
        const breeze = addLoopNoise('pink', 'bandpass', 420, 0.22, 1.4);
        addLfo(breeze.filter.frequency, 0.11, 210);
        addLfo(breeze.gain.gain, 0.14, 0.1);
        break;
      }
    }

    return {
      masterGain,
      cleanup: () => {
        stopCallbacks.forEach((fn) => fn());
        try {
          masterGain.disconnect();
        } catch {
          // ignore
        }
      },
    };
  }

  public setVolume(id: AmbientSoundId, rawVolume: number): void {
    const vol = Math.max(0, Math.min(1, Number.isFinite(rawVolume) ? rawVolume : 0));
    if (vol <= 0.001) {
      this.stopTrack(id);
      return;
    }

    const ctx = getSharedAudioContext();
    if (!ctx) return;

    const apply = () => {
      let track = this.tracks.get(id);
      if (!track) {
        track = this.buildTrack(ctx, id);
        this.tracks.set(id, track);
      }
      track.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      track.masterGain.gain.setTargetAtTime(vol * 0.65, ctx.currentTime, 0.18);
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(apply).catch(() => {});
    } else {
      apply();
    }
  }

  public stopTrack(id: AmbientSoundId): void {
    const track = this.tracks.get(id);
    if (!track) return;
    this.tracks.delete(id);
    const ctx = getSharedAudioContext();
    if (ctx) {
      try {
        track.masterGain.gain.cancelScheduledValues(ctx.currentTime);
        track.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      } catch {
        // ignore
      }
      window.setTimeout(() => track.cleanup(), 350);
    } else {
      track.cleanup();
    }
  }

  public applyMix(mix: AmbientMix): void {
    (Object.keys(EMPTY_AMBIENT_MIX) as AmbientSoundId[]).forEach((id) => {
      this.setVolume(id, mix[id] ?? 0);
    });
  }

  public stopAll(): void {
    const ids = Array.from(this.tracks.keys());
    ids.forEach((id) => this.stopTrack(id));
  }
}

export const ambientAudio = new AmbientAudioEngine();
