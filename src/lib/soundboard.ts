import { getSharedAudioContext } from './focusTimer';

export type SoundboardCategory = 'funny' | 'serious' | 'jumpscare' | 'hype';

export type SoundboardSoundId =
  // Funny (6)
  | 'sad_trombone'
  | 'rimshot'
  | 'duck'
  | 'boing'
  | 'goofy_laugh'
  | 'record_scratch'
  // Serious (6)
  | 'vine_boom'
  | 'law_order'
  | 'suspense'
  | 'gavel'
  | 'heartbeat'
  | 'church_bell'
  // Jumpscare (8)
  | 'ghost_scream'
  | 'banshee_wail'
  | 'scream_synth'
  | 'demon_roar'
  | 'horror_sting'
  | 'whisper_ghost'
  | 'static_glitch'
  | 'door_slam'
  // Hype (6)
  | 'airhorn'
  | 'applause'
  | 'level_up'
  | 'drumroll'
  | 'crowd_ooo'
  | 'drop_bass';

export interface SoundboardCategoryMeta {
  id: SoundboardCategory;
  label: string;
}

export interface SoundboardItem {
  id: SoundboardSoundId;
  category: SoundboardCategory;
  code: string;
  label: string;
  tagline: string;
  loud?: boolean;
}

export const SOUNDBOARD_CATEGORIES: SoundboardCategoryMeta[] = [
  { id: 'funny', label: 'Funny' },
  { id: 'serious', label: 'Serious' },
  { id: 'jumpscare', label: 'Jumpscare' },
  { id: 'hype', label: 'Hype' },
];

export const SOUNDBOARD_SOUNDS: SoundboardItem[] = [
  // Funny
  { id: 'sad_trombone', category: 'funny', code: '01', label: 'Sad trombone', tagline: 'Wah-wah brass fall' },
  { id: 'rimshot', category: 'funny', code: '02', label: 'Rimshot', tagline: 'Acoustic ba-dum-tss' },
  { id: 'duck', category: 'funny', code: '03', label: 'Rubber duck', tagline: 'Squeaky double quack' },
  { id: 'boing', category: 'funny', code: '04', label: 'Cartoon boing', tagline: 'Bouncy spring wobble' },
  { id: 'goofy_laugh', category: 'funny', code: '05', label: 'Goofy laugh', tagline: 'Echoing ha-ha-ha' },
  { id: 'record_scratch', category: 'funny', code: '06', label: 'Vinyl scratch', tagline: 'Sudden DJ brake rip' },
  // Serious
  { id: 'vine_boom', category: 'serious', code: '01', label: 'Cinema boom', tagline: 'Heavy sub-bass drop' },
  { id: 'law_order', category: 'serious', code: '02', label: 'Dun-dun', tagline: 'Courtroom reveal hit' },
  { id: 'suspense', category: 'serious', code: '03', label: 'Plot twist', tagline: 'Tense string swell' },
  { id: 'gavel', category: 'serious', code: '04', label: 'Gavel slam', tagline: 'Triple wood bang' },
  { id: 'heartbeat', category: 'serious', code: '05', label: 'Heartbeat', tagline: 'Dread double-pulse' },
  { id: 'church_bell', category: 'serious', code: '06', label: 'Doom bell', tagline: 'Dark cathedral toll' },
  // Jumpscare
  { id: 'ghost_scream', category: 'jumpscare', code: '01', label: 'Ghost shriek', tagline: 'Echoing spirit scream', loud: true },
  { id: 'banshee_wail', category: 'jumpscare', code: '02', label: 'Banshee wail', tagline: 'Blood-curdling howl', loud: true },
  { id: 'scream_synth', category: 'jumpscare', code: '03', label: 'Sudden scream', tagline: 'Close-up panic shriek', loud: true },
  { id: 'demon_roar', category: 'jumpscare', code: '04', label: 'Demon growl', tagline: 'Deep possessed roar', loud: true },
  { id: 'horror_sting', category: 'jumpscare', code: '05', label: 'Screech sting', tagline: 'Knife-sharp violin stab', loud: true },
  { id: 'whisper_ghost', category: 'jumpscare', code: '06', label: 'Behind you', tagline: 'Eerie hiss & jump', loud: true },
  { id: 'static_glitch', category: 'jumpscare', code: '07', label: 'Cursed static', tagline: 'Violent TV burst', loud: true },
  { id: 'door_slam', category: 'jumpscare', code: '08', label: 'Creak & slam', tagline: 'Hinge creak + bang', loud: true },
  // Hype
  { id: 'airhorn', category: 'hype', code: '01', label: 'Stadium horn', tagline: 'Fat triple airhorn' },
  { id: 'applause', category: 'hype', code: '02', label: 'Big applause', tagline: 'Wide crowd cheer' },
  { id: 'level_up', category: 'hype', code: '03', label: 'Level up', tagline: 'Victory fanfare' },
  { id: 'drumroll', category: 'hype', code: '04', label: 'Drumroll', tagline: 'Snare roll & crash' },
  { id: 'crowd_ooo', category: 'hype', code: '05', label: 'Crowd OHHH', tagline: 'Roast reaction swell' },
  { id: 'drop_bass', category: 'hype', code: '06', label: 'Club drop', tagline: 'Punchy riser slam' },
];

const SOUNDBOARD_MAP = new Map<SoundboardSoundId, SoundboardItem>(
  SOUNDBOARD_SOUNDS.map((item) => [item.id, item])
);

export function getSoundboardItem(id: string): SoundboardItem | null {
  return SOUNDBOARD_MAP.get(id as SoundboardSoundId) ?? null;
}

export function isValidSoundboardId(id: string): id is SoundboardSoundId {
  return SOUNDBOARD_MAP.has(id as SoundboardSoundId);
}

export const SOUNDBOARD_STORAGE_MUTED_KEY = 'meldkin-soundboard-muted';
export const SOUNDBOARD_STORAGE_VOLUME_KEY = 'meldkin-soundboard-volume';

export function loadSoundboardMuted(): boolean {
  try {
    return localStorage.getItem(SOUNDBOARD_STORAGE_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveSoundboardMuted(muted: boolean): void {
  try {
    localStorage.setItem(SOUNDBOARD_STORAGE_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function loadSoundboardVolume(): number {
  try {
    const raw = Number(localStorage.getItem(SOUNDBOARD_STORAGE_VOLUME_KEY));
    if (!Number.isFinite(raw)) return 0.8;
    return Math.min(1, Math.max(0.1, raw));
  } catch {
    return 0.8;
  }
}

export function saveSoundboardVolume(volume: number): void {
  try {
    const clamped = Math.min(1, Math.max(0.1, volume));
    localStorage.setItem(SOUNDBOARD_STORAGE_VOLUME_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
}

// ─── Shared Studio DSP Caches (Reverb IRs, Saturation Curve, Noise) ─────────
type ReverbPreset = 'room' | 'hall' | 'crypt';

let cachedNoiseBuf: AudioBuffer | null = null;
const cachedIRs = new Map<ReverbPreset, AudioBuffer>();
let cachedDistCurve: Float32Array<ArrayBuffer> | null = null;
let cachedWarmCurve: Float32Array<ArrayBuffer> | null = null;

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuf && cachedNoiseBuf.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuf;
  }
  const len = Math.floor(ctx.sampleRate * 3.0);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  cachedNoiseBuf = buf;
  return buf;
}

function getReverbIR(ctx: AudioContext, preset: ReverbPreset): AudioBuffer {
  const existing = cachedIRs.get(preset);
  if (existing && existing.sampleRate === ctx.sampleRate) return existing;

  const duration = preset === 'room' ? 0.55 : preset === 'hall' ? 1.85 : 3.4;
  const decay = preset === 'room' ? 3.8 : preset === 'hall' ? 2.5 : 1.75;
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, decay);
      // Darker tail in the crypt so ghost screams echo with cold dread
      const raw = (Math.random() * 2 - 1) * env;
      const damp = preset === 'crypt' ? 0.25 : preset === 'hall' ? 0.45 : 0.65;
      lp = lp + damp * (raw - lp);
      data[i] = lp * (preset === 'crypt' ? 1.3 : 1.0);
    }
  }
  cachedIRs.set(preset, buf);
  return buf;
}

function getDistortionCurve(drive: number, warm = false): Float32Array<ArrayBuffer> {
  if (warm && cachedWarmCurve) return cachedWarmCurve;
  if (!warm && cachedDistCurve && drive === 40) return cachedDistCurve;

  const samples = 1024;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + drive) * x * Math.PI * 0.35) / (Math.PI + drive * Math.abs(x));
  }
  if (warm) cachedWarmCurve = curve;
  else if (drive === 40) cachedDistCurve = curve;
  return curve;
}

function createStudioBus(
  ctx: AudioContext,
  volume: number,
  reverb: ReverbPreset,
  wetMix: number
): { dry: GainNode; wet: GainNode; cleanup: () => void } {
  const clamped = Math.min(1, Math.max(0.05, volume));
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.setValueAtTime(-6, ctx.currentTime);
  limiter.knee.setValueAtTime(10, ctx.currentTime);
  limiter.ratio.setValueAtTime(10, ctx.currentTime);
  limiter.attack.setValueAtTime(0.002, ctx.currentTime);
  limiter.release.setValueAtTime(0.14, ctx.currentTime);

  const out = ctx.createGain();
  out.gain.setValueAtTime(clamped * 0.85, ctx.currentTime);
  limiter.connect(out);
  out.connect(ctx.destination);

  const dry = ctx.createGain();
  dry.gain.setValueAtTime(1, ctx.currentTime);
  dry.connect(limiter);

  const wet = ctx.createGain();
  wet.gain.setValueAtTime(wetMix, ctx.currentTime);
  const convolver = ctx.createConvolver();
  convolver.buffer = getReverbIR(ctx, reverb);
  wet.connect(convolver);
  convolver.connect(limiter);

  const cleanup = () => {
    window.setTimeout(() => {
      try {
        dry.disconnect();
        wet.disconnect();
        convolver.disconnect();
        limiter.disconnect();
        out.disconnect();
      } catch {
        // ignore cleanup errors
      }
    }, 5200);
  };

  return { dry, wet, cleanup };
}

function connectToBus(node: AudioNode, bus: { dry: GainNode; wet: GainNode }, sendWet = 0.35): void {
  node.connect(bus.dry);
  if (sendWet > 0) {
    const g = (node.context as AudioContext).createGain();
    g.gain.setValueAtTime(sendWet, node.context.currentTime);
    node.connect(g);
    g.connect(bus.wet);
  }
}

function addTone(
  ctx: AudioContext,
  bus: { dry: GainNode; wet: GainNode },
  opts: {
    type: OscillatorType;
    freq: number;
    endFreq?: number;
    offset: number;
    attack?: number;
    duration: number;
    gain: number;
    detune?: number;
    filterType?: BiquadFilterType;
    filterFreq?: number;
    filterEndFreq?: number;
    filterQ?: number;
    sendWet?: number;
    pan?: number;
    saturate?: boolean;
  }
): void {
  const t0 = ctx.currentTime + opts.offset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freq, t0);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, opts.endFreq), t0 + opts.duration);
  }
  if (opts.detune) osc.detune.setValueAtTime(opts.detune, t0);

  const attack = opts.attack ?? 0.01;
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t0 + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.duration);

  let tail: AudioNode = osc;
  if (opts.filterType && opts.filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(opts.filterFreq, t0);
    if (opts.filterEndFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.filterEndFreq), t0 + opts.duration);
    }
    filter.Q.setValueAtTime(opts.filterQ ?? 1.5, t0);
    tail.connect(filter);
    tail = filter;
  }
  if (opts.saturate) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getDistortionCurve(22, true);
    tail.connect(shaper);
    tail = shaper;
  }
  tail.connect(amp);
  tail = amp;

  if (opts.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan)), t0);
    tail.connect(panner);
    tail = panner;
  }

  connectToBus(tail, bus, opts.sendWet ?? 0.3);
  osc.start(t0);
  osc.stop(t0 + opts.duration + 0.06);
}

function addNoise(
  ctx: AudioContext,
  bus: { dry: GainNode; wet: GainNode },
  opts: {
    offset: number;
    attack?: number;
    duration: number;
    gain: number;
    filterType: BiquadFilterType;
    filterFreq: number;
    filterEndFreq?: number;
    filterQ?: number;
    sendWet?: number;
    pan?: number;
    distort?: number;
  }
): void {
  const t0 = ctx.currentTime + opts.offset;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const startOffset = Math.random() * Math.max(0.1, 2.5 - opts.duration);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.setValueAtTime(opts.filterFreq, t0);
  if (opts.filterEndFreq !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterEndFreq), t0 + opts.duration);
  }
  filter.Q.setValueAtTime(opts.filterQ ?? 1.2, t0);

  let tail: AudioNode = filter;
  if (opts.distort) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getDistortionCurve(opts.distort, false);
    tail.connect(shaper);
    tail = shaper;
  }

  const amp = ctx.createGain();
  const attack = opts.attack ?? 0.005;
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t0 + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.duration);

  src.connect(filter);
  tail.connect(amp);
  tail = amp;

  if (opts.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan)), t0);
    tail.connect(panner);
    tail = panner;
  }

  connectToBus(tail, bus, opts.sendWet ?? 0.35);
  src.start(t0, startOffset, opts.duration + 0.08);
  src.stop(t0 + opts.duration + 0.1);
}

// ─── Vocal Tract Formant Scream Helper (Makes ghost screams sound terrifying!) ──
function addVocalScream(
  ctx: AudioContext,
  bus: { dry: GainNode; wet: GainNode },
  opts: {
    offset: number;
    duration: number;
    baseFreq: number;
    peakFreq: number;
    endFreq: number;
    formants: [number, number, number];
    gain: number;
    chaosDepth: number;
    chaosRate: number;
    breathGain: number;
    distort?: number;
    pan?: number;
    sendWet?: number;
  }
): void {
  const t0 = ctx.currentTime + opts.offset;
  const dur = opts.duration;

  // Dual detuned sawtooth vocal cords + jagged harmonic overtone
  const cordA = ctx.createOscillator();
  const cordB = ctx.createOscillator();
  cordA.type = 'sawtooth';
  cordB.type = 'sawtooth';
  cordB.detune.setValueAtTime(19, t0);

  // Pitch trajectory: sharp terror spike -> trembling fall
  const spikeAt = t0 + Math.min(0.18, dur * 0.15);
  cordA.frequency.setValueAtTime(opts.baseFreq, t0);
  cordA.frequency.exponentialRampToValueAtTime(opts.peakFreq, spikeAt);
  cordA.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), t0 + dur);
  cordB.frequency.setValueAtTime(opts.baseFreq * 1.012, t0);
  cordB.frequency.exponentialRampToValueAtTime(opts.peakFreq * 0.99, spikeAt);
  cordB.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq * 1.02), t0 + dur);

  // Chaotic vocal cord tremor (FM shriek rattle)
  const vib = ctx.createOscillator();
  const vibGain = ctx.createGain();
  vib.type = 'triangle';
  vib.frequency.setValueAtTime(opts.chaosRate, t0);
  vib.frequency.linearRampToValueAtTime(opts.chaosRate * 1.45, t0 + dur * 0.6);
  vibGain.gain.setValueAtTime(opts.chaosDepth * 0.5, t0);
  vibGain.gain.linearRampToValueAtTime(opts.chaosDepth, spikeAt);
  vibGain.gain.exponentialRampToValueAtTime(Math.max(1, opts.chaosDepth * 0.25), t0 + dur);
  vib.connect(vibGain);
  vibGain.connect(cordA.frequency);
  vibGain.connect(cordB.frequency);

  // Breathy scream air noise mixed into the throat before formants
  const air = ctx.createBufferSource();
  air.buffer = getNoiseBuffer(ctx);
  const airGain = ctx.createGain();
  airGain.gain.setValueAtTime(opts.breathGain, t0);
  air.connect(airGain);

  // Pre-formant mix
  const throat = ctx.createGain();
  throat.gain.setValueAtTime(0.65, t0);
  cordA.connect(throat);
  cordB.connect(throat);
  airGain.connect(throat);

  // 3 parallel vowel formant filters (simulates screaming human/ghost throat)
  const formantMix = ctx.createGain();
  formantMix.gain.setValueAtTime(1.25, t0);
  opts.formants.forEach((fFreq, idx) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(fFreq, t0);
    bp.frequency.exponentialRampToValueAtTime(fFreq * (idx === 0 ? 1.18 : 0.85), t0 + dur);
    bp.Q.setValueAtTime(idx === 0 ? 3.2 : idx === 1 ? 4.8 : 6.0, t0);
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(idx === 0 ? 0.9 : idx === 1 ? 0.72 : 0.5, t0);
    throat.connect(bp);
    bp.connect(fg);
    fg.connect(formantMix);
  });

  // Analog screaming saturation
  const shaper = ctx.createWaveShaper();
  shaper.curve = getDistortionCurve(opts.distort ?? 45, false);

  // Dynamic terror envelope
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(opts.gain, t0 + Math.min(0.045, dur * 0.08));
  amp.gain.setValueAtTime(opts.gain * 0.94, t0 + dur * 0.55);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  let tail: AudioNode = shaper;
  formantMix.connect(shaper);
  shaper.connect(amp);
  tail = amp;

  if (opts.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(opts.pan, t0);
    panner.pan.linearRampToValueAtTime(-opts.pan * 0.6, t0 + dur);
    tail.connect(panner);
    tail = panner;
  }

  connectToBus(tail, bus, opts.sendWet ?? 0.68);
  cordA.start(t0);
  cordB.start(t0);
  vib.start(t0);
  air.start(t0, Math.random() * 0.8, dur + 0.1);
  const stopAt = t0 + dur + 0.08;
  cordA.stop(stopAt);
  cordB.stop(stopAt);
  vib.stop(stopAt);
  air.stop(stopAt);
}

function synthesizeSound(ctx: AudioContext, id: SoundboardSoundId, volume: number): void {
  const isScare =
    id === 'ghost_scream' ||
    id === 'banshee_wail' ||
    id === 'scream_synth' ||
    id === 'demon_roar' ||
    id === 'horror_sting' ||
    id === 'whisper_ghost' ||
    id === 'static_glitch' ||
    id === 'door_slam';

  const reverb: ReverbPreset = isScare ? 'crypt' : id === 'vine_boom' || id === 'church_bell' || id === 'airhorn' || id === 'crowd_ooo' ? 'hall' : 'room';
  const wetMix = isScare ? 0.58 : reverb === 'hall' ? 0.42 : 0.24;
  const bus = createStudioBus(ctx, volume, reverb, wetMix);

  switch (id) {
    // ═════════════════════════ FUNNY ════════════════════════════════════
    case 'sad_trombone': {
      const notes = [
        { f: 293.66, e: 282, t: 0, d: 0.34 },
        { f: 277.18, e: 266, t: 0.36, d: 0.34 },
        { f: 261.63, e: 250, t: 0.72, d: 0.34 },
        { f: 246.94, e: 205, t: 1.08, d: 1.15 },
      ];
      notes.forEach((n, idx) => {
        addTone(ctx, bus, {
          type: 'sawtooth',
          freq: n.f,
          endFreq: n.e,
          offset: n.t,
          attack: 0.045,
          duration: n.d,
          gain: 0.34,
          filterType: 'lowpass',
          filterFreq: idx === 3 ? 1050 : 1450,
          filterEndFreq: idx === 3 ? 420 : 950,
          filterQ: 2.8,
          saturate: true,
          sendWet: 0.32,
        });
        addTone(ctx, bus, {
          type: 'sawtooth',
          freq: n.f * 1.005,
          endFreq: n.e * 1.004,
          offset: n.t,
          attack: 0.05,
          duration: n.d,
          gain: 0.2,
          filterType: 'bandpass',
          filterFreq: 850,
          filterQ: 2.0,
          sendWet: 0.4,
        });
      });
      // Classic sad brass vibrato on the final groan
      const t0 = ctx.currentTime + 1.15;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      const amp = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(244, t0);
      osc.frequency.exponentialRampToValueAtTime(200, t0 + 1.1);
      lfo.frequency.setValueAtTime(5.8, t0);
      lfoG.gain.setValueAtTime(8.5, t0);
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, t0);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(0.22, t0 + 0.09);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
      osc.connect(lp);
      lp.connect(amp);
      connectToBus(amp, bus, 0.45);
      osc.start(t0);
      lfo.start(t0);
      osc.stop(t0 + 1.15);
      lfo.stop(t0 + 1.15);
      break;
    }

    case 'rimshot': {
      // Snappy snare (Ba)
      addTone(ctx, bus, { type: 'triangle', freq: 210, endFreq: 110, offset: 0, duration: 0.14, gain: 0.65, sendWet: 0.2 });
      addNoise(ctx, bus, { offset: 0, duration: 0.13, gain: 0.45, filterType: 'bandpass', filterFreq: 2100, filterQ: 1.1, sendWet: 0.3 });
      // Deep floor tom (Dum)
      addTone(ctx, bus, { type: 'sine', freq: 145, endFreq: 68, offset: 0.22, duration: 0.22, gain: 0.85, saturate: true, sendWet: 0.25 });
      addNoise(ctx, bus, { offset: 0.22, duration: 0.06, gain: 0.18, filterType: 'lowpass', filterFreq: 1200, sendWet: 0.2 });
      // Splash crash (Tss!)
      addNoise(ctx, bus, { offset: 0.43, attack: 0.003, duration: 0.72, gain: 0.52, filterType: 'highpass', filterFreq: 4800, sendWet: 0.45 });
      addNoise(ctx, bus, { offset: 0.43, attack: 0.003, duration: 0.48, gain: 0.28, filterType: 'bandpass', filterFreq: 9500, filterQ: 1.0, pan: 0.35, sendWet: 0.45 });
      break;
    }

    case 'duck': {
      [0, 0.25].forEach((offset, idx) => {
        const pitch = idx === 0 ? 790 : 860;
        addVocalScream(ctx, bus, {
          offset,
          duration: 0.2,
          baseFreq: pitch,
          peakFreq: pitch * 1.12,
          endFreq: pitch * 0.58,
          formants: [1150, 2100, 3200],
          gain: 0.52,
          chaosDepth: 16,
          chaosRate: 28,
          breathGain: 0.15,
          distort: 18,
          sendWet: 0.2,
        });
      });
      break;
    }

    case 'boing': {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      const amp = ctx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(140, t0);
      osc.frequency.exponentialRampToValueAtTime(590, t0 + 0.16);
      osc.frequency.exponentialRampToValueAtTime(220, t0 + 0.78);
      osc2.frequency.setValueAtTime(280, t0);
      osc2.frequency.exponentialRampToValueAtTime(1180, t0 + 0.16);
      osc2.frequency.exponentialRampToValueAtTime(440, t0 + 0.78);
      lfo.frequency.setValueAtTime(18, t0);
      lfo.frequency.linearRampToValueAtTime(11, t0 + 0.78);
      lfoG.gain.setValueAtTime(125, t0);
      lfoG.gain.exponentialRampToValueAtTime(14, t0 + 0.78);
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      lfoG.connect(osc2.frequency);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(0.75, t0 + 0.02);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.84);
      osc.connect(amp);
      const h = ctx.createGain();
      h.gain.setValueAtTime(0.28, t0);
      osc2.connect(h);
      h.connect(amp);
      connectToBus(amp, bus, 0.25);
      osc.start(t0);
      osc2.start(t0);
      lfo.start(t0);
      osc.stop(t0 + 0.88);
      osc2.stop(t0 + 0.88);
      lfo.stop(t0 + 0.88);
      break;
    }

    case 'goofy_laugh': {
      // Rhythmic bouncy vocal "HA-ha-ha-ha-HA!"
      const bursts = [
        { t: 0.0, f: 420, d: 0.14 },
        { t: 0.17, f: 380, d: 0.12 },
        { t: 0.32, f: 350, d: 0.12 },
        { t: 0.47, f: 390, d: 0.12 },
        { t: 0.62, f: 450, d: 0.22 },
      ];
      bursts.forEach((b, i) => {
        addVocalScream(ctx, bus, {
          offset: b.t,
          duration: b.d,
          baseFreq: b.f * 0.9,
          peakFreq: b.f * 1.15,
          endFreq: b.f * 0.8,
          formants: [780, 1480, 2600],
          gain: 0.48,
          chaosDepth: 12,
          chaosRate: 22,
          breathGain: 0.28,
          distort: 14,
          pan: i % 2 === 0 ? -0.18 : 0.18,
          sendWet: 0.32,
        });
      });
      break;
    }

    case 'record_scratch': {
      // Forward rip + backward scratch + sudden dead stop
      addTone(ctx, bus, {
        type: 'sawtooth',
        freq: 190,
        endFreq: 1350,
        offset: 0,
        attack: 0.004,
        duration: 0.12,
        gain: 0.46,
        filterType: 'bandpass',
        filterFreq: 1800,
        filterQ: 2.2,
        saturate: true,
        sendWet: 0.15,
      });
      addNoise(ctx, bus, {
        offset: 0,
        duration: 0.13,
        gain: 0.55,
        filterType: 'bandpass',
        filterFreq: 1400,
        filterEndFreq: 4200,
        filterQ: 2.0,
        distort: 20,
      });
      addTone(ctx, bus, {
        type: 'sawtooth',
        freq: 1180,
        endFreq: 110,
        offset: 0.13,
        attack: 0.004,
        duration: 0.19,
        gain: 0.5,
        filterType: 'bandpass',
        filterFreq: 2400,
        filterEndFreq: 750,
        filterQ: 2.4,
        saturate: true,
      });
      addNoise(ctx, bus, {
        offset: 0.13,
        duration: 0.21,
        gain: 0.58,
        filterType: 'bandpass',
        filterFreq: 3800,
        filterEndFreq: 680,
        filterQ: 1.8,
        distort: 24,
      });
      addTone(ctx, bus, { type: 'sine', freq: 140, endFreq: 36, offset: 0.31, duration: 0.25, gain: 0.45 });
      break;
    }

    // ═════════════════════════ SERIOUS ══════════════════════════════════
    case 'vine_boom': {
      addTone(ctx, bus, {
        type: 'sine',
        freq: 155,
        endFreq: 28,
        offset: 0,
        attack: 0.006,
        duration: 1.6,
        gain: 1.0,
        saturate: true,
        sendWet: 0.55,
      });
      addTone(ctx, bus, {
        type: 'triangle',
        freq: 98,
        endFreq: 24,
        offset: 0,
        attack: 0.006,
        duration: 1.35,
        gain: 0.65,
        filterType: 'lowpass',
        filterFreq: 260,
        filterEndFreq: 70,
        saturate: true,
        sendWet: 0.6,
      });
      addNoise(ctx, bus, {
        offset: 0,
        duration: 0.35,
        gain: 0.42,
        filterType: 'lowpass',
        filterFreq: 480,
        filterEndFreq: 80,
        distort: 30,
        sendWet: 0.65,
      });
      break;
    }

    case 'law_order': {
      [0, 0.36].forEach((offset, idx) => {
        const pitch = idx === 0 ? 116.54 : 98;
        const dur = idx === 0 ? 0.36 : 1.35;
        // Timpani punch
        addTone(ctx, bus, {
          type: 'sine',
          freq: pitch * 0.65,
          endFreq: pitch * 0.42,
          offset,
          attack: 0.005,
          duration: dur,
          gain: 0.9,
          saturate: true,
          sendWet: 0.45,
        });
        // Brass anvil chord
        [1, 1.5, 2].forEach((mult, j) => {
          addTone(ctx, bus, {
            type: 'sawtooth',
            freq: pitch * mult,
            endFreq: pitch * mult * 0.96,
            offset,
            attack: 0.008,
            duration: dur * 0.9,
            gain: j === 0 ? 0.34 : 0.18,
            detune: (j - 1) * 11,
            filterType: 'lowpass',
            filterFreq: 1350,
            filterEndFreq: 420,
            saturate: true,
            sendWet: 0.5,
          });
        });
        // Metallic clang transient
        addNoise(ctx, bus, {
          offset,
          duration: 0.18,
          gain: 0.42,
          filterType: 'bandpass',
          filterFreq: 680,
          filterQ: 2.2,
          sendWet: 0.55,
        });
      });
      break;
    }

    case 'suspense': {
      // Dissonant minor-second orchestral string swell + low dread bass
      const freqs = [110, 116.54, 155.56, 220, 233.08];
      freqs.forEach((f, i) => {
        addTone(ctx, bus, {
          type: 'sawtooth',
          freq: f,
          endFreq: f * 1.03,
          offset: 0,
          attack: 0.28,
          duration: 2.0,
          gain: 0.22,
          detune: (i - 2) * 14,
          filterType: 'lowpass',
          filterFreq: 420,
          filterEndFreq: 1800,
          filterQ: 2.5,
          pan: (i - 2) * 0.28,
          sendWet: 0.65,
        });
      });
      addTone(ctx, bus, { type: 'sine', freq: 55, endFreq: 44, offset: 0, attack: 0.12, duration: 2.1, gain: 0.72, sendWet: 0.5 });
      addNoise(ctx, bus, { offset: 0, attack: 0.2, duration: 1.9, gain: 0.18, filterType: 'bandpass', filterFreq: 2200, filterEndFreq: 5200, sendWet: 0.6 });
      break;
    }

    case 'gavel': {
      [0, 0.24, 0.52].forEach((offset, idx) => {
        addTone(ctx, bus, {
          type: 'triangle',
          freq: idx === 2 ? 250 : 280,
          endFreq: 75,
          offset,
          attack: 0.002,
          duration: 0.16,
          gain: idx === 2 ? 0.92 : 0.74,
          saturate: true,
          sendWet: 0.4,
        });
        addNoise(ctx, bus, {
          offset,
          duration: 0.1,
          gain: 0.6,
          filterType: 'bandpass',
          filterFreq: 1450,
          filterQ: 2.8,
          sendWet: 0.45,
        });
      });
      break;
    }

    case 'heartbeat': {
      // Three intensifying lub-dub pulses
      [
        { t: 0.0, g: 0.7 },
        { t: 0.72, g: 0.85 },
        { t: 1.32, g: 1.0 },
      ].forEach((p) => {
        addTone(ctx, bus, { type: 'sine', freq: 88, endFreq: 38, offset: p.t, attack: 0.015, duration: 0.24, gain: p.g, saturate: true, sendWet: 0.3 });
        addTone(ctx, bus, { type: 'sine', freq: 70, endFreq: 32, offset: p.t + 0.18, attack: 0.012, duration: 0.2, gain: p.g * 0.72, sendWet: 0.25 });
      });
      break;
    }

    case 'church_bell': {
      // Dark inharmonic cathedral bell toll
      const partials = [
        { r: 0.5, g: 0.65, d: 2.8 },
        { r: 1.0, g: 0.58, d: 2.4 },
        { r: 1.18, g: 0.42, d: 2.0 },
        { r: 1.5, g: 0.28, d: 1.7 },
        { r: 2.0, g: 0.24, d: 1.5 },
        { r: 2.75, g: 0.16, d: 1.1 },
      ];
      partials.forEach((p, idx) => {
        addTone(ctx, bus, {
          type: idx < 2 ? 'triangle' : 'sine',
          freq: 146.83 * p.r,
          offset: 0,
          attack: 0.004,
          duration: p.d,
          gain: p.g,
          detune: idx % 2 === 0 ? -4 : 5,
          sendWet: 0.68,
        });
      });
      addNoise(ctx, bus, { offset: 0, duration: 0.09, gain: 0.38, filterType: 'bandpass', filterFreq: 950, filterQ: 2.0, sendWet: 0.6 });
      break;
    }

    // ═════════════════════════ JUMPSCARE (HAUNTED & SCARY!) ════════════
    case 'ghost_scream': {
      // Massive sub-bass shock slam to startle the chest
      addTone(ctx, bus, {
        type: 'sine',
        freq: 185,
        endFreq: 28,
        offset: 0,
        attack: 0.002,
        duration: 1.1,
        gain: 0.95,
        saturate: true,
        sendWet: 0.6,
      });
      // Main haunting high ghost scream (vocal tract formants)
      addVocalScream(ctx, bus, {
        offset: 0.01,
        duration: 1.65,
        baseFreq: 680,
        peakFreq: 1380,
        endFreq: 490,
        formants: [920, 2150, 3450],
        gain: 0.78,
        chaosDepth: 95,
        chaosRate: 34,
        breathGain: 0.52,
        distort: 58,
        pan: -0.25,
        sendWet: 0.82,
      });
      // Delayed second spectral harmony scream sweeping from the opposite ear
      addVocalScream(ctx, bus, {
        offset: 0.09,
        duration: 1.75,
        baseFreq: 740,
        peakFreq: 1520,
        endFreq: 410,
        formants: [1080, 2400, 3800],
        gain: 0.58,
        chaosDepth: 115,
        chaosRate: 41,
        breathGain: 0.62,
        distort: 62,
        pan: 0.35,
        sendWet: 0.9,
      });
      // Sharp air gasp burst right at t=0
      addNoise(ctx, bus, {
        offset: 0,
        attack: 0.003,
        duration: 0.32,
        gain: 0.65,
        filterType: 'bandpass',
        filterFreq: 3100,
        filterEndFreq: 1200,
        filterQ: 1.4,
        distort: 38,
        sendWet: 0.75,
      });
      break;
    }

    case 'banshee_wail': {
      // Rising eerie wind inhale -> blood-curdling stereo double shriek
      addNoise(ctx, bus, {
        offset: 0,
        attack: 0.25,
        duration: 0.34,
        gain: 0.38,
        filterType: 'bandpass',
        filterFreq: 620,
        filterEndFreq: 3400,
        filterQ: 3.5,
        sendWet: 0.75,
      });
      addVocalScream(ctx, bus, {
        offset: 0.26,
        duration: 1.9,
        baseFreq: 540,
        peakFreq: 1850,
        endFreq: 320,
        formants: [980, 2600, 4100],
        gain: 0.85,
        chaosDepth: 140,
        chaosRate: 47,
        breathGain: 0.6,
        distort: 70,
        pan: -0.45,
        sendWet: 0.88,
      });
      addVocalScream(ctx, bus, {
        offset: 0.3,
        duration: 1.95,
        baseFreq: 585,
        peakFreq: 1710,
        endFreq: 270,
        formants: [840, 2280, 3650],
        gain: 0.68,
        chaosDepth: 120,
        chaosRate: 39,
        breathGain: 0.55,
        distort: 65,
        pan: 0.45,
        sendWet: 0.92,
      });
      // Violent sub drop hits right as the shriek peaks
      addTone(ctx, bus, { type: 'sine', freq: 160, endFreq: 24, offset: 0.26, attack: 0.002, duration: 1.4, gain: 0.98, saturate: true, sendWet: 0.6 });
      break;
    }

    case 'scream_synth': {
      // Zero-warning instant panicked scream directly in face
      addTone(ctx, bus, { type: 'sine', freq: 210, endFreq: 32, offset: 0, attack: 0.001, duration: 0.85, gain: 0.95, saturate: true });
      addVocalScream(ctx, bus, {
        offset: 0,
        duration: 1.15,
        baseFreq: 960,
        peakFreq: 1620,
        endFreq: 480,
        formants: [1100, 2500, 3900],
        gain: 0.95,
        chaosDepth: 105,
        chaosRate: 36,
        breathGain: 0.48,
        distort: 72,
        sendWet: 0.7,
      });
      addNoise(ctx, bus, { offset: 0, attack: 0.001, duration: 0.18, gain: 0.7, filterType: 'highpass', filterFreq: 1800, distort: 55, sendWet: 0.65 });
      break;
    }

    case 'demon_roar': {
      // Deep guttural possessed monster roar + sub rumble
      addTone(ctx, bus, { type: 'sawtooth', freq: 92, endFreq: 34, offset: 0, attack: 0.02, duration: 1.8, gain: 0.85, saturate: true, filterType: 'lowpass', filterFreq: 480, filterEndFreq: 140, sendWet: 0.65 });
      addVocalScream(ctx, bus, {
        offset: 0,
        duration: 1.75,
        baseFreq: 118,
        peakFreq: 162,
        endFreq: 52,
        formants: [320, 740, 1480],
        gain: 0.92,
        chaosDepth: 55,
        chaosRate: 24,
        breathGain: 0.78,
        distort: 82,
        pan: -0.2,
        sendWet: 0.72,
      });
      addVocalScream(ctx, bus, {
        offset: 0.06,
        duration: 1.68,
        baseFreq: 86,
        peakFreq: 124,
        endFreq: 42,
        formants: [260, 620, 1250],
        gain: 0.76,
        chaosDepth: 48,
        chaosRate: 19,
        breathGain: 0.82,
        distort: 88,
        pan: 0.2,
        sendWet: 0.78,
      });
      addNoise(ctx, bus, { offset: 0, attack: 0.015, duration: 1.5, gain: 0.52, filterType: 'bandpass', filterFreq: 540, filterEndFreq: 190, filterQ: 1.4, distort: 65, sendWet: 0.65 });
      break;
    }

    case 'horror_sting': {
      // Razor-sharp Psycho violin stab cluster + brutal impact
      addTone(ctx, bus, { type: 'sine', freq: 190, endFreq: 26, offset: 0, attack: 0.002, duration: 1.15, gain: 1.0, saturate: true, sendWet: 0.65 });
      const stab = [622.25, 659.25, 932.33, 1244.5, 1318.5, 1760];
      stab.forEach((f, i) => {
        addTone(ctx, bus, {
          type: 'sawtooth',
          freq: f,
          endFreq: f * (i % 2 === 0 ? 0.94 : 1.045),
          offset: i * 0.004,
          attack: 0.003,
          duration: 1.35,
          gain: 0.26,
          detune: (i - 2.5) * 19,
          filterType: 'bandpass',
          filterFreq: f * 1.4,
          filterQ: 2.2,
          pan: (i - 2.5) * 0.3,
          saturate: true,
          sendWet: 0.8,
        });
      });
      addNoise(ctx, bus, { offset: 0, attack: 0.002, duration: 0.26, gain: 0.68, filterType: 'highpass', filterFreq: 2200, distort: 48, sendWet: 0.75 });
      break;
    }

    case 'whisper_ghost': {
      // Eerie creeping whisper left -> right, then sudden close-up hiss scare!
      addNoise(ctx, bus, {
        offset: 0,
        attack: 0.12,
        duration: 0.75,
        gain: 0.36,
        filterType: 'bandpass',
        filterFreq: 1850,
        filterEndFreq: 3100,
        filterQ: 4.5,
        pan: -0.85,
        sendWet: 0.8,
      });
      addNoise(ctx, bus, {
        offset: 0.2,
        attack: 0.14,
        duration: 0.65,
        gain: 0.32,
        filterType: 'bandpass',
        filterFreq: 2600,
        filterEndFreq: 1400,
        filterQ: 5.0,
        pan: 0.85,
        sendWet: 0.85,
      });
      // Sudden terrifying jump hiss + phantom screech
      addTone(ctx, bus, { type: 'sine', freq: 180, endFreq: 28, offset: 0.82, attack: 0.002, duration: 0.9, gain: 0.98, saturate: true, sendWet: 0.6 });
      addVocalScream(ctx, bus, {
        offset: 0.82,
        duration: 0.95,
        baseFreq: 1120,
        peakFreq: 1750,
        endFreq: 590,
        formants: [1150, 2700, 4200],
        gain: 0.88,
        chaosDepth: 110,
        chaosRate: 44,
        breathGain: 0.85,
        distort: 68,
        sendWet: 0.8,
      });
      break;
    }

    case 'static_glitch': {
      [
        { t: 0.0, d: 0.16, f: 2400, g: 0.82 },
        { t: 0.19, d: 0.11, f: 4900, g: 0.78 },
        { t: 0.32, d: 0.62, f: 3400, g: 0.92 },
      ].forEach((b, i) => {
        addNoise(ctx, bus, {
          offset: b.t,
          attack: 0.001,
          duration: b.d,
          gain: b.g,
          filterType: 'bandpass',
          filterFreq: b.f,
          filterEndFreq: i === 2 ? 7800 : 1200,
          filterQ: 0.8,
          distort: 75,
          pan: i === 1 ? 0.5 : -0.3,
          sendWet: 0.45,
        });
        addTone(ctx, bus, {
          type: 'square',
          freq: i === 0 ? 1850 : i === 1 ? 3400 : 1320,
          endFreq: i === 2 ? 190 : 2800,
          offset: b.t,
          attack: 0.001,
          duration: b.d,
          gain: 0.34,
          saturate: true,
          sendWet: 0.5,
        });
      });
      addTone(ctx, bus, { type: 'sine', freq: 140, endFreq: 26, offset: 0.32, attack: 0.002, duration: 0.8, gain: 0.85, saturate: true });
      break;
    }

    case 'door_slam': {
      // Slow creepy wooden door creak before the massive slam!
      const t0 = ctx.currentTime;
      const creak = ctx.createOscillator();
      const creakLfo = ctx.createOscillator();
      const creakLfoG = ctx.createGain();
      const creakAmp = ctx.createGain();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(195, t0);
      creak.frequency.exponentialRampToValueAtTime(340, t0 + 0.62);
      creakLfo.frequency.setValueAtTime(22, t0);
      creakLfo.frequency.linearRampToValueAtTime(42, t0 + 0.62);
      creakLfoG.gain.setValueAtTime(28, t0);
      creakLfo.connect(creakLfoG);
      creakLfoG.connect(creak.frequency);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640, t0);
      bp.Q.setValueAtTime(6, t0);
      creakAmp.gain.setValueAtTime(0.0001, t0);
      creakAmp.gain.exponentialRampToValueAtTime(0.32, t0 + 0.1);
      creakAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.66);
      creak.connect(bp);
      bp.connect(creakAmp);
      connectToBus(creakAmp, bus, 0.72);
      creak.start(t0);
      creakLfo.start(t0);
      creak.stop(t0 + 0.68);
      creakLfo.stop(t0 + 0.68);

      // HUGE SLAM at 0.72s!
      addTone(ctx, bus, { type: 'sine', freq: 210, endFreq: 24, offset: 0.72, attack: 0.001, duration: 0.9, gain: 1.0, saturate: true, sendWet: 0.72 });
      addNoise(ctx, bus, { offset: 0.72, attack: 0.001, duration: 0.45, gain: 0.95, filterType: 'lowpass', filterFreq: 3200, filterEndFreq: 160, distort: 55, sendWet: 0.8 });
      // Metallic latch echo
      addNoise(ctx, bus, { offset: 0.72, attack: 0.001, duration: 0.16, gain: 0.55, filterType: 'bandpass', filterFreq: 2400, filterQ: 3.0, sendWet: 0.75 });
      break;
    }

    // ═════════════════════════ HYPE ═════════════════════════════════════
    case 'airhorn': {
      [0, 0.21, 0.44].forEach((offset, idx) => {
        const dur = idx === 2 ? 0.78 : 0.17;
        [466.16, 470, 587.33, 698.46, 932.33].forEach((f, j) => {
          addTone(ctx, bus, {
            type: 'sawtooth',
            freq: f,
            offset,
            attack: 0.005,
            duration: dur,
            gain: j >= 3 ? 0.16 : 0.22,
            detune: (j - 2) * 14,
            filterType: 'lowpass',
            filterFreq: 3400,
            saturate: true,
            pan: (j - 2) * 0.18,
            sendWet: 0.45,
          });
        });
      });
      break;
    }

    case 'applause': {
      for (let i = 0; i < 42; i++) {
        const offset = i * 0.042 + Math.random() * 0.028;
        const env = i < 6 ? 0.45 + i * 0.1 : i > 30 ? Math.max(0.18, 1 - (i - 30) * 0.08) : 0.92;
        addNoise(ctx, bus, {
          offset,
          attack: 0.002,
          duration: 0.055 + Math.random() * 0.04,
          gain: 0.34 * env,
          filterType: 'bandpass',
          filterFreq: 1100 + Math.random() * 1600,
          filterQ: 1.7,
          pan: Math.random() * 1.6 - 0.8,
          sendWet: 0.42,
        });
      }
      break;
    }

    case 'level_up': {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
      const times = [0, 0.08, 0.16, 0.24, 0.35, 0.43, 0.54];
      notes.forEach((f, i) => {
        const last = i === notes.length - 1;
        addTone(ctx, bus, {
          type: 'square',
          freq: f,
          offset: times[i],
          attack: 0.004,
          duration: last ? 0.65 : 0.095,
          gain: 0.24,
          filterType: 'lowpass',
          filterFreq: 3800,
          sendWet: 0.35,
        });
        addTone(ctx, bus, {
          type: 'triangle',
          freq: f * 2,
          offset: times[i],
          attack: 0.004,
          duration: last ? 0.55 : 0.08,
          gain: 0.12,
          sendWet: 0.45,
        });
      });
      break;
    }

    case 'drumroll': {
      for (let i = 0; i < 18; i++) {
        const t = i * 0.048;
        const amp = 0.18 + (i / 18) * 0.36;
        addNoise(ctx, bus, {
          offset: t,
          attack: 0.002,
          duration: 0.045,
          gain: amp,
          filterType: 'bandpass',
          filterFreq: 1900 + i * 75,
          filterQ: 1.2,
          pan: i % 2 === 0 ? -0.15 : 0.15,
          sendWet: 0.3,
        });
      }
      addTone(ctx, bus, { type: 'sine', freq: 180, endFreq: 58, offset: 0.88, duration: 0.38, gain: 0.92, saturate: true, sendWet: 0.45 });
      addNoise(ctx, bus, { offset: 0.88, attack: 0.002, duration: 0.95, gain: 0.62, filterType: 'highpass', filterFreq: 4200, sendWet: 0.55 });
      break;
    }

    case 'crowd_ooo': {
      // Multi-voice resonant "OOOOOOHH!!" roast reaction
      [
        { base: 146.83, peak: 220, pan: -0.6 },
        { base: 174.61, peak: 261.63, pan: -0.2 },
        { base: 196.0, peak: 293.66, pan: 0.2 },
        { base: 220.0, peak: 329.63, pan: 0.6 },
      ].forEach((v) => {
        addVocalScream(ctx, bus, {
          offset: Math.random() * 0.06,
          duration: 1.35,
          baseFreq: v.base,
          peakFreq: v.peak,
          endFreq: v.peak * 0.85,
          formants: [420, 820, 2400],
          gain: 0.38,
          chaosDepth: 10,
          chaosRate: 7,
          breathGain: 0.35,
          distort: 16,
          pan: v.pan,
          sendWet: 0.6,
        });
      });
      break;
    }

    case 'drop_bass': {
      // Short riser sweep -> massive punchy club bass slam
      addTone(ctx, bus, { type: 'sawtooth', freq: 140, endFreq: 980, offset: 0, attack: 0.04, duration: 0.42, gain: 0.3, filterType: 'lowpass', filterFreq: 900, filterEndFreq: 4200, sendWet: 0.45 });
      addNoise(ctx, bus, { offset: 0, attack: 0.04, duration: 0.42, gain: 0.28, filterType: 'highpass', filterFreq: 1200, filterEndFreq: 6800, sendWet: 0.4 });
      addTone(ctx, bus, { type: 'sine', freq: 165, endFreq: 34, offset: 0.44, attack: 0.002, duration: 1.15, gain: 1.0, saturate: true, sendWet: 0.42 });
      addTone(ctx, bus, { type: 'sawtooth', freq: 65.4, endFreq: 55, offset: 0.44, attack: 0.004, duration: 0.85, gain: 0.42, filterType: 'lowpass', filterFreq: 420, saturate: true, sendWet: 0.45 });
      addNoise(ctx, bus, { offset: 0.44, duration: 0.14, gain: 0.52, filterType: 'highpass', filterFreq: 3800, sendWet: 0.45 });
      break;
    }
  }

  bus.cleanup();
}

export function playSoundboardSfx(id: SoundboardSoundId, volume = 0.8): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      synthesizeSound(ctx, id, volume);
    } catch {
      // ignore playback errors
    }
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}
