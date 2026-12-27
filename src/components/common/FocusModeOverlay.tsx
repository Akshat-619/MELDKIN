import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  Check,
  CheckSquare,
  CloudLightning,
  CloudRain,
  Coffee,
  Eye,
  EyeOff,
  Flame,
  Infinity as InfinityIcon,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Timer,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import {
  AMBIENT_PRESETS,
  AMBIENT_SOUNDS,
  ambientAudio,
  EMPTY_AMBIENT_MIX,
  loadAmbientMix,
  saveAmbientMix,
  type AmbientMix,
  type AmbientSoundId,
} from '../../lib/ambientAudio';
import {
  FOCUS_ALARM_CATEGORIES,
  FOCUS_ALARM_SOUNDS,
  formatDurationLabel,
  formatFocusClock,
  hmsToSeconds,
  parseNonNegativeInt,
  playFocusAlarm,
  splitSecondsToHMS,
  type FocusAlarmCategory,
  type FocusAlarmSound,
  type FocusTimerMode,
} from '../../lib/focusTimer';
import type { ReadingGoal } from '../../types/ecosystem';

interface CustomDurationEditorProps {
  initialSeconds: number;
  onApply: (seconds: number) => void;
  onCancel?: () => void;
  compact?: boolean;
}

export const CustomDurationEditor: React.FC<CustomDurationEditorProps> = ({
  initialSeconds,
  onApply,
  onCancel,
  compact = false,
}) => {
  const initial = splitSecondsToHMS(initialSeconds);
  const [hoursStr, setHoursStr] = useState(String(initial.hours));
  const [minutesStr, setMinutesStr] = useState(String(initial.minutes));
  const [secondsStr, setSecondsStr] = useState(String(initial.seconds));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const parts = splitSecondsToHMS(initialSeconds);
    setHoursStr(String(parts.hours));
    setMinutesStr(String(parts.minutes));
    setSecondsStr(String(parts.seconds));
    setError(null);
  }, [initialSeconds]);

  const parsedTotal = hmsToSeconds(
    parseNonNegativeInt(hoursStr),
    parseNonNegativeInt(minutesStr),
    parseNonNegativeInt(secondsStr)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedTotal < 1) {
      setError('Enter at least 1 second.');
      return;
    }
    setError(null);
    onApply(parsedTotal);
  };

  const inputClass = compact
    ? 'w-full h-8 px-2 text-center font-mono text-xs bg-input border border-line rounded-md text-ink tabular-nums focus:bg-card focus:border-line-strong focus:outline-none'
    : 'w-full h-9 px-2.5 text-center font-mono text-sm font-medium bg-input border border-line rounded-lg text-ink tabular-nums focus:bg-card focus:border-line-strong focus:outline-none';

  return (
    <form
      onSubmit={handleSubmit}
      className={
        compact
          ? 'p-2.5 rounded-xl bg-subtle/70 border border-line space-y-2'
          : 'p-3.5 rounded-2xl bg-card border border-line shadow-xl space-y-2.5'
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-1 text-center">
          <span className="block text-[10px] font-mono uppercase tracking-wider text-muted">
            Hrs
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={hoursStr}
            onChange={(e) => {
              setHoursStr(e.target.value.replace(/[^0-9]/g, ''));
              if (error) setError(null);
            }}
            onFocus={(e) => e.currentTarget.select()}
            placeholder="0"
            aria-label="Hours (no limit)"
            className={inputClass}
          />
        </label>
        <label className="space-y-1 text-center">
          <span className="block text-[10px] font-mono uppercase tracking-wider text-muted">
            Min
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={minutesStr}
            onChange={(e) => {
              setMinutesStr(e.target.value.replace(/[^0-9]/g, ''));
              if (error) setError(null);
            }}
            onFocus={(e) => e.currentTarget.select()}
            placeholder="25"
            aria-label="Minutes (no limit)"
            className={inputClass}
          />
        </label>
        <label className="space-y-1 text-center">
          <span className="block text-[10px] font-mono uppercase tracking-wider text-muted">
            Sec
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={secondsStr}
            onChange={(e) => {
              setSecondsStr(e.target.value.replace(/[^0-9]/g, ''));
              if (error) setError(null);
            }}
            onFocus={(e) => e.currentTarget.select()}
            placeholder="0"
            aria-label="Seconds (no limit)"
            className={inputClass}
          />
        </label>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono text-muted truncate tabular-nums">
          {error ? (
            <span className="text-rose-500 font-sans">{error}</span>
          ) : parsedTotal > 0 ? (
            `Total: ${formatDurationLabel(parsedTotal)}`
          ) : (
            'No upper limit'
          )}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-2 py-1 text-[11px] font-medium text-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={parsedTotal < 1}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Set</span>
          </button>
        </div>
      </div>
    </form>
  );
};

const AMBIENT_SHORT_LABELS: Record<AmbientSoundId, string> = {
  rain: 'Rain',
  thunder: 'Thunder',
  city: 'City',
  ocean: 'Ocean',
  fireplace: 'Fire',
  forest: 'Forest',
  cafe: 'Café',
  wind: 'Wind',
};

const AMBIENT_ICONS: Record<AmbientSoundId, React.ComponentType<{ className?: string }>> = {
  rain: CloudRain,
  thunder: CloudLightning,
  city: Building2,
  ocean: Waves,
  fireplace: Flame,
  forest: Trees,
  cafe: Coffee,
  wind: Wind,
};

const BOTTOM_PRESETS: Array<{ label: string; seconds: number }> = [
  { label: '15m', seconds: 15 * 60 },
  { label: '25m', seconds: 25 * 60 },
  { label: '50m', seconds: 50 * 60 },
];

interface FocusModeOverlayProps {
  mode: FocusTimerMode;
  durationSeconds: number;
  seconds: number;
  running: boolean;
  label: string;
  soundEnabled: boolean;
  alarmSound: FocusAlarmSound;
  hourlyAlertEnabled: boolean;
  readingGoals?: ReadingGoal[];
  onToggleGoal?: (goalId: string) => void;
  onAddGoal?: (text: string) => void;
  onClose: () => void;
  onToggleRun: () => void;
  onReset: () => void;
  onSetMode: (mode: FocusTimerMode) => void;
  onSetDuration: (seconds: number) => void;
  onAddSeconds: (delta: number) => void;
  onChangeLabel: (label: string) => void;
  onToggleSound: () => void;
  onChangeAlarmSound: (sound: FocusAlarmSound) => void;
  onToggleHourlyAlert: () => void;
}

export const FocusModeOverlay: React.FC<FocusModeOverlayProps> = ({
  mode,
  durationSeconds,
  seconds,
  running,
  label,
  soundEnabled,
  alarmSound,
  hourlyAlertEnabled,
  readingGoals = [],
  onToggleGoal,
  onAddGoal,
  onClose,
  onToggleRun,
  onReset,
  onSetMode,
  onSetDuration,
  onAddSeconds,
  onChangeLabel,
  onToggleSound,
  onChangeAlarmSound,
  onToggleHourlyAlert,
}) => {
  const [showCustom, setShowCustom] = useState(false);
  const [showGoals, setShowGoals] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [alarmTab, setAlarmTab] = useState<FocusAlarmCategory>(() => {
    return FOCUS_ALARM_SOUNDS.find((s) => s.id === alarmSound)?.category ?? 'classic';
  });
  const [ambientMix, setAmbientMix] = useState<AmbientMix>(() => loadAmbientMix());
  const [ambientPlaying, setAmbientPlaying] = useState<boolean>(false);
  const [newGoalDraft, setNewGoalDraft] = useState('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );

  useEffect(() => {
    return () => {
      ambientAudio.stopAll();
    };
  }, []);

  useEffect(() => {
    saveAmbientMix(ambientMix);
  }, [ambientMix]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (showCustom) {
          setShowCustom(false);
        } else if (showGoals) {
          setShowGoals(false);
        } else {
          onClose();
        }
        return;
      }
      if (isTyping) return;
      if (event.code === 'Space') {
        event.preventDefault();
        onToggleRun();
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        onReset();
      } else if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault();
        setZenMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onToggleRun, onReset, showCustom, showGoals]);

  const activeAmbientIds = useMemo(
    () =>
      ambientPlaying
        ? (Object.keys(EMPTY_AMBIENT_MIX) as AmbientSoundId[]).filter(
            (id) => (ambientMix[id] ?? 0) > 0.01
          )
        : [],
    [ambientMix, ambientPlaying]
  );

  const handleToggleAmbientTrack = (id: AmbientSoundId) => {
    const current = ambientMix[id] ?? 0;
    const isOn = ambientPlaying && current > 0.01;
    const nextVal = isOn ? 0 : current > 0.01 ? current : 0.6;
    setAmbientMix((prev) => ({ ...prev, [id]: nextVal }));
    if (nextVal > 0.01) {
      setAmbientPlaying(true);
    }
    ambientAudio.setVolume(id, nextVal);
  };

  const handleAmbientSlider = (id: AmbientSoundId, value: number) => {
    setAmbientMix((prev) => ({ ...prev, [id]: value }));
    if (value > 0.01) {
      setAmbientPlaying(true);
    }
    ambientAudio.setVolume(id, value);
  };

  const handleApplyAmbientPreset = (presetMix: Partial<AmbientMix>) => {
    const isExactMatch = (Object.keys(EMPTY_AMBIENT_MIX) as AmbientSoundId[]).every((id) => {
      const expected = presetMix[id] ?? 0;
      return ambientPlaying && Math.abs((ambientMix[id] ?? 0) - expected) < 0.05;
    });
    if (isExactMatch) {
      setAmbientPlaying(false);
      setAmbientMix({ ...EMPTY_AMBIENT_MIX });
      ambientAudio.stopAll();
      return;
    }
    const next: AmbientMix = { ...EMPTY_AMBIENT_MIX, ...presetMix };
    setAmbientMix(next);
    setAmbientPlaying(true);
    ambientAudio.applyMix(next);
  };

  const handleStopAllAmbient = () => {
    setAmbientPlaying(false);
    setAmbientMix({ ...EMPTY_AMBIENT_MIX });
    ambientAudio.stopAll();
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Browser or iframe may block Fullscreen API
    }
  };

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newGoalDraft.trim();
    if (!clean || !onAddGoal) return;
    onAddGoal(clean);
    setNewGoalDraft('');
  };

  const visibleAlarmSounds = FOCUS_ALARM_SOUNDS.filter((s) => s.category === alarmTab);

  const formattedClock = formatFocusClock(seconds);
  const isComplete = mode === 'countdown' && seconds === 0;
  const progress =
    mode === 'countdown' && durationSeconds > 0
      ? Math.max(0, Math.min(1, (durationSeconds - seconds) / durationSeconds))
      : 0;

  const ringRadius = 148;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progress);
  const pendingGoalsCount = readingGoals.filter((g) => !g.done).length;

  const dialTicks = useMemo(() => {
    const items: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = [];
    for (let i = 0; i < 60; i++) {
      const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const major = i % 5 === 0;
      const rOuter = 164;
      const rInner = major ? 156 : 160;
      items.push({
        x1: 170 + Math.cos(angle) * rInner,
        y1: 170 + Math.sin(angle) * rInner,
        x2: 170 + Math.cos(angle) * rOuter,
        y2: 170 + Math.sin(angle) * rOuter,
        major,
      });
    }
    return items;
  }, []);

  const isPresetActive = (presetId: string) => {
    const preset = AMBIENT_PRESETS.find((p) => p.id === presetId);
    if (!preset || !ambientPlaying) return false;
    return (Object.keys(EMPTY_AMBIENT_MIX) as AmbientSoundId[]).every((id) => {
      const expected = preset.mix[id] ?? 0;
      return Math.abs((ambientMix[id] ?? 0) - expected) < 0.05;
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Focus mode studio"
      className="fixed inset-0 z-[90] h-dvh w-screen overflow-hidden flex flex-col bg-canvas canvas-texture text-ink"
    >
      {/* Subtle breathing glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 transition-opacity duration-1000 ${
          running ? 'opacity-100' : 'opacity-40'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 52%, color-mix(in srgb, var(--brand) 14%, transparent) 0%, transparent 56%)',
        }}
      />

      {/* Minimal Top Bar */}
      <header className="relative z-30 shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 h-14 border-b border-line/60 bg-card/55 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.16em] text-accent shrink-0">
            {mode === 'stopwatch' ? (
              <InfinityIcon className="w-3.5 h-3.5" />
            ) : (
              <Timer className="w-3.5 h-3.5" />
            )}
            <span>Focus mode</span>
          </span>
          {/* Quiet Atmosphere Presets in top bar */}
          {!zenMode && (
            <div className="hidden lg:flex items-center gap-1 pl-3 border-l border-line">
              {AMBIENT_PRESETS.map((preset) => {
                const active = isPresetActive(preset.id);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleApplyAmbientPreset(preset.mix)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-brand text-brand-fg'
                        : 'text-muted hover:text-ink hover:bg-subtle'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowGoals((prev) => !prev)}
            className={`h-8 px-2.5 sm:px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showGoals
                ? 'bg-accent-soft border-accent-line text-accent'
                : 'border-line bg-card/80 text-body hover:text-ink hover:border-line-strong'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Goals</span>
            <span className="font-mono text-[11px] tabular-nums">{pendingGoalsCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setZenMode((prev) => !prev)}
            title="Hide controls (Z)"
            className={`h-8 px-2.5 sm:px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              zenMode
                ? 'bg-brand text-brand-fg border-brand'
                : 'border-line bg-card/80 text-body hover:text-ink hover:border-line-strong'
            }`}
          >
            {zenMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{zenMode ? 'Controls' : 'Zen'}</span>
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit browser fullscreen' : 'Enter browser fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="hidden sm:inline-flex h-8 w-8 rounded-full border border-line bg-card/80 text-body hover:text-ink hover:border-line-strong items-center justify-center cursor-pointer transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-full border border-line bg-card text-xs font-semibold text-ink hover:bg-surface-hover inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {/* Main Centered Container (matches sketch: ONE rounded card with Left column, Center circular timer, Right 8-toggle column, and Bottom 5-toggle row INSIDE the frame) */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 lg:p-8">
        <div
          className={`relative w-full h-full flex flex-col justify-between rounded-[26px] sm:rounded-[34px] border-2 border-line-strong/75 bg-card/80 backdrop-blur-sm shadow-sm overflow-hidden transition-all duration-300 ${
            zenMode
              ? 'max-w-[680px] max-h-[580px] p-6 sm:p-8'
              : 'max-w-[1040px] max-h-[620px] p-3.5 sm:p-5 lg:p-6'
          }`}
        >
          {/* Top-Middle Area: Left Rail + Center Circular Timer + Right Rail */}
          <div className="flex-1 min-h-0 flex items-stretch gap-3 sm:gap-5">
            {/* ─── LEFT INSIDE RAIL: Alarm Category Switch + 4 Alarm Toggles ─── */}
            {!zenMode && (
              <aside
                aria-label="Alarm sound toggles"
                className="hidden md:flex flex-col justify-between w-[144px] lg:w-[164px] shrink-0 py-1"
              >
                {/* Master & Hourly compact switches */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-muted">
                      Alarm
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={onToggleSound}
                        aria-pressed={soundEnabled}
                        title={soundEnabled ? 'Mute alarm' : 'Unmute alarm'}
                        className={`w-6 h-6 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                          soundEnabled
                            ? 'bg-accent-soft border-accent-line text-accent'
                            : 'bg-subtle border-line text-muted hover:text-ink'
                        }`}
                      >
                        {soundEnabled ? (
                          <Volume2 className="w-3 h-3" />
                        ) : (
                          <VolumeX className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={onToggleHourlyAlert}
                        aria-pressed={hourlyAlertEnabled && soundEnabled}
                        title="Hourly alert in No limit mode"
                        className={`h-6 px-1.5 rounded-lg border text-[10px] font-mono font-semibold inline-flex items-center gap-0.5 cursor-pointer transition-colors ${
                          hourlyAlertEnabled && soundEnabled
                            ? 'bg-accent-soft border-accent-line text-accent'
                            : 'bg-subtle border-line text-muted hover:text-ink'
                        }`}
                      >
                        <Bell className="w-2.5 h-2.5" />
                        <span>1h</span>
                      </button>
                    </div>
                  </div>

                  {/* Category toggle 2x2 grid */}
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle/80 border border-line/70">
                    {FOCUS_ALARM_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setAlarmTab(cat.id)}
                        className={`py-1 rounded-lg text-[10px] font-semibold cursor-pointer transition-colors ${
                          alarmTab === cat.id
                            ? 'bg-card text-ink shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4 Rounded Alarm Toggle Buttons along the Left Wall */}
                <div className="flex flex-col gap-2.5 my-auto pt-2">
                  {visibleAlarmSounds.map((option) => {
                    const selected = option.id === alarmSound;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          onChangeAlarmSound(option.id);
                          playFocusAlarm(option.id, mode === 'stopwatch' ? 'hourly' : 'complete');
                        }}
                        title={option.description}
                        className={`h-11 sm:h-12 px-3 rounded-2xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                          selected
                            ? 'bg-brand text-brand-fg border-brand shadow-xs'
                            : 'bg-canvas/70 text-ink border-line-strong/70 hover:border-line-strong hover:bg-subtle/60'
                        }`}
                      >
                        <span className="text-xs font-semibold truncate">{option.label}</span>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            selected ? 'bg-brand-fg' : 'bg-line-strong'
                          }`}
                        />
                      </button>
                    );
                  })}
                  {visibleAlarmSounds.length < 4 && (
                    <button
                      type="button"
                      onClick={() =>
                        playFocusAlarm(alarmSound, mode === 'stopwatch' ? 'hourly' : 'complete')
                      }
                      className="h-11 sm:h-12 px-3 rounded-2xl border-2 border-dashed border-line-strong/70 bg-transparent text-muted hover:text-ink hover:border-line-strong text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span>Test sound</span>
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      playFocusAlarm(alarmSound, mode === 'stopwatch' ? 'hourly' : 'complete')
                    }
                    className="w-full h-8 rounded-xl border border-line bg-subtle/40 hover:bg-subtle text-[11px] font-mono uppercase tracking-wider text-muted hover:text-ink cursor-pointer transition-colors"
                  >
                    Preview
                  </button>
                </div>
              </aside>
            )}

            {/* ─── CENTER: Intention + Big Circular Timer Dial + Play/Reset ─── */}
            <section
              aria-label="Focus timer"
              className="flex-1 min-w-0 flex flex-col items-center justify-between gap-2 py-1"
            >
              {/* Intention input */}
              <div className="w-full max-w-sm text-center shrink-0">
                <input
                  type="text"
                  value={label}
                  onChange={(e) => onChangeLabel(e.target.value)}
                  maxLength={120}
                  placeholder="What are you focusing on?"
                  aria-label="Session focus intention"
                  className="w-full bg-transparent text-center font-display text-lg sm:text-xl font-semibold tracking-[-0.02em] text-ink placeholder:text-muted/60 border-b border-transparent hover:border-line focus:border-line-strong pb-1 focus:outline-none transition-colors"
                />
              </div>

              {/* Giant Circular Dial */}
              <div className="relative flex-1 min-h-0 flex items-center justify-center w-full">
                <div
                  className={`relative flex items-center justify-center ${
                    zenMode
                      ? 'w-[min(52dvh,360px)] h-[min(52dvh,360px)]'
                      : 'w-[min(45dvh,320px)] h-[min(45dvh,320px)]'
                  }`}
                >
                  <svg
                    viewBox="0 0 340 340"
                    className="absolute inset-0 w-full h-full"
                    aria-hidden="true"
                  >
                    {dialTicks.map((tick, idx) => (
                      <line
                        key={idx}
                        x1={tick.x1}
                        y1={tick.y1}
                        x2={tick.x2}
                        y2={tick.y2}
                        stroke={tick.major ? 'var(--border-strong)' : 'var(--border-subtle)'}
                        strokeWidth={tick.major ? 2 : 1}
                        strokeLinecap="round"
                      />
                    ))}
                    <circle
                      cx="170"
                      cy="170"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--border-strong)"
                      strokeWidth="3"
                      opacity="0.35"
                    />
                    <g transform="rotate(-90 170 170)">
                      {mode === 'countdown' ? (
                        <circle
                          cx="170"
                          cy="170"
                          r={ringRadius}
                          fill="none"
                          stroke="var(--brand)"
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={strokeDashoffset}
                          className="transition-[stroke-dashoffset] duration-700 ease-out"
                        />
                      ) : (
                        <circle
                          cx="170"
                          cy="170"
                          r={ringRadius}
                          fill="none"
                          stroke="var(--brand)"
                          strokeWidth="5"
                          strokeDasharray="12 16"
                          className={
                            running
                              ? 'opacity-85 animate-[spin_28s_linear_infinite] origin-[170px_170px]'
                              : 'opacity-45'
                          }
                        />
                      )}
                    </g>
                  </svg>

                  <div className="relative flex flex-col items-center text-center px-5">
                    <span
                      className={`font-mono font-semibold tracking-[-0.04em] text-ink tabular-nums leading-none ${
                        formattedClock.length > 7
                          ? 'text-[clamp(2rem,4.6dvh,2.9rem)]'
                          : formattedClock.length > 5
                            ? 'text-[clamp(2.4rem,6dvh,3.7rem)]'
                            : 'text-[clamp(3rem,8dvh,4.7rem)]'
                      }`}
                    >
                      {formattedClock}
                    </span>
                    <p className="mt-2 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.16em] text-muted">
                      {isComplete
                        ? 'Complete'
                        : running
                          ? mode === 'stopwatch'
                            ? hourlyAlertEnabled && soundEnabled
                              ? 'Hourly alarm on'
                              : 'Counting up'
                            : 'In focus'
                          : mode === 'stopwatch'
                            ? 'No limit'
                            : 'Ready'}
                    </p>
                    {mode === 'countdown' && !isComplete && (
                      <div className="mt-2.5 flex items-center gap-1">
                        {[
                          ['+1m', 60],
                          ['+5m', 300],
                          ['+15m', 900],
                        ].map(([tag, delta]) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => onAddSeconds(delta as number)}
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-line bg-canvas/80 text-[10px] font-mono text-body hover:text-ink hover:border-line-strong cursor-pointer transition-colors"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            <span>{(tag as string).slice(1)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Start / Pause / Reset + inline ambient sliders */}
              <div className="w-full flex flex-col items-center gap-2 shrink-0">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleRun}
                    className="h-10 sm:h-11 px-7 sm:px-9 rounded-full bg-brand text-brand-fg hover:bg-brand-hover font-semibold text-sm inline-flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                  >
                    {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>
                      {running
                        ? 'Pause'
                        : isComplete
                          ? 'Restart'
                          : mode === 'stopwatch' && seconds > 0
                            ? 'Resume'
                            : 'Start focus'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onReset}
                    aria-label="Reset timer"
                    title="Reset (R)"
                    className="h-10 w-10 sm:h-11 sm:w-11 rounded-full border-2 border-line-strong/70 bg-canvas/70 text-body hover:text-ink hover:border-line-strong inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                {!zenMode && activeAmbientIds.length > 0 && (
                  <div className="max-w-full flex items-center justify-center gap-2.5 flex-wrap py-1 px-3 rounded-full bg-subtle/60 border border-line/70">
                    {activeAmbientIds.slice(0, 4).map((id) => {
                      const Icon = AMBIENT_ICONS[id];
                      const pct = Math.round((ambientMix[id] ?? 0) * 100);
                      return (
                        <div key={id} className="inline-flex items-center gap-1">
                          <Icon className="w-3 h-3 text-accent shrink-0" />
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={pct}
                            onChange={(e) => handleAmbientSlider(id, Number(e.target.value) / 100)}
                            aria-label={`${AMBIENT_SHORT_LABELS[id]} volume`}
                            className="w-14 h-1 accent-[var(--brand)] cursor-pointer"
                          />
                        </div>
                      );
                    })}
                    {activeAmbientIds.length > 4 && (
                      <span className="text-[10px] font-mono text-muted">
                        +{activeAmbientIds.length - 4}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleStopAllAmbient}
                      aria-label="Stop all ambient sounds"
                      className="text-muted hover:text-ink cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* ─── RIGHT INSIDE RAIL: 8 Stacked Ambient Sound Toggles ─── */}
            {!zenMode && (
              <aside
                aria-label="Ambient sound toggles"
                className="hidden md:flex flex-col justify-between w-[132px] lg:w-[148px] shrink-0 py-1 gap-1.5"
              >
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-muted">
                    Ambient
                  </span>
                  {activeAmbientIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleStopAllAmbient}
                      className="text-[10px] font-mono text-accent hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5">
                  {AMBIENT_SOUNDS.map((sound) => {
                    const Icon = AMBIENT_ICONS[sound.id];
                    const active = ambientPlaying && (ambientMix[sound.id] ?? 0) > 0.01;
                    return (
                      <button
                        key={sound.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleToggleAmbientTrack(sound.id)}
                        title={sound.description}
                        className={`flex-1 min-h-[34px] max-h-[46px] px-3 rounded-xl border-2 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-all ${
                          active
                            ? 'bg-brand text-brand-fg border-brand shadow-xs'
                            : 'bg-canvas/70 text-ink border-line-strong/70 hover:border-line-strong hover:bg-subtle/60'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{AMBIENT_SHORT_LABELS[sound.id]}</span>
                        </span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            active ? 'bg-brand-fg' : 'bg-line-strong'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </aside>
            )}
          </div>

          {/* Mobile compact sound strips (<md only) */}
          {!zenMode && (
            <div className="md:hidden space-y-1.5 pt-2 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll">
                {AMBIENT_SOUNDS.map((sound) => {
                  const Icon = AMBIENT_ICONS[sound.id];
                  const active = ambientPlaying && (ambientMix[sound.id] ?? 0) > 0.01;
                  return (
                    <button
                      key={sound.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleAmbientTrack(sound.id)}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'bg-brand text-brand-fg border-brand' : 'bg-canvas/70 text-body border-line-strong/60'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{AMBIENT_SHORT_LABELS[sound.id]}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1 overflow-x-auto thin-scroll">
                {FOCUS_ALARM_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setAlarmTab(cat.id)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold shrink-0 cursor-pointer ${
                      alarmTab === cat.id ? 'bg-accent-soft text-accent' : 'text-muted'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
                <span className="w-px h-3 bg-line shrink-0" />
                {visibleAlarmSounds.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      onChangeAlarmSound(option.id);
                      playFocusAlarm(option.id, mode === 'stopwatch' ? 'hourly' : 'complete');
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold shrink-0 cursor-pointer ${
                      option.id === alarmSound ? 'bg-brand text-brand-fg' : 'bg-subtle/60 text-body'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ─── BOTTOM INSIDE ROW: 5 Evenly Spaced Rounded Toggles (matching sketch) ─── */}
          {!zenMode && (
            <div
              aria-label="Timer duration toggles"
              className="shrink-0 mt-3 pt-3 border-t border-divider/70 grid grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-3"
            >
              {BOTTOM_PRESETS.map((preset) => {
                const active =
                  mode === 'countdown' && durationSeconds === preset.seconds && !showCustom;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setShowCustom(false);
                      onSetMode('countdown');
                      onSetDuration(preset.seconds);
                    }}
                    className={`h-10 sm:h-11 rounded-2xl border-2 text-xs sm:text-sm font-mono font-semibold tabular-nums cursor-pointer transition-all ${
                      active
                        ? 'bg-brand text-brand-fg border-brand shadow-xs'
                        : 'bg-canvas/70 text-ink border-line-strong/70 hover:border-line-strong hover:bg-subtle/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={showCustom}
                onClick={() => setShowCustom((prev) => !prev)}
                className={`h-10 sm:h-11 px-2 rounded-2xl border-2 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  showCustom
                    ? 'bg-accent-soft text-accent border-accent-line'
                    : 'bg-canvas/70 text-ink border-line-strong/70 hover:border-line-strong hover:bg-subtle/60'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                <span>Custom</span>
              </button>
              <button
                type="button"
                aria-pressed={mode === 'stopwatch'}
                onClick={() => {
                  setShowCustom(false);
                  onSetMode('stopwatch');
                }}
                className={`h-10 sm:h-11 px-2 rounded-2xl border-2 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  mode === 'stopwatch'
                    ? 'bg-brand text-brand-fg border-brand shadow-xs'
                    : 'bg-canvas/70 text-ink border-line-strong/70 hover:border-line-strong hover:bg-subtle/60'
                }`}
              >
                <InfinityIcon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                <span className="truncate">No limit</span>
              </button>
            </div>
          )}

          {/* Inline Custom Duration Editor */}
          {showCustom && (
            <div className="absolute bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 z-30 w-[min(320px,calc(100%-2rem))]">
              <CustomDurationEditor
                initialSeconds={durationSeconds}
                onApply={(secs) => {
                  onSetMode('countdown');
                  onSetDuration(secs);
                  setShowCustom(false);
                }}
                onCancel={() => setShowCustom(false)}
              />
            </div>
          )}

          {/* Compact Goals Pop-panel inside card */}
          {showGoals && (
            <aside className="absolute top-4 right-4 z-30 w-[min(280px,calc(100%-2rem))] rounded-2xl bg-card border border-line shadow-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-ink">Session goals</h3>
                <button
                  type="button"
                  onClick={() => setShowGoals(false)}
                  aria-label="Close session goals"
                  className="text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {onAddGoal && (
                <form onSubmit={handleGoalSubmit} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newGoalDraft}
                    onChange={(e) => setNewGoalDraft(e.target.value)}
                    placeholder="Add a goal..."
                    aria-label="Add focus goal"
                    className="flex-1 min-w-0 h-8 px-2.5 text-xs bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newGoalDraft.trim()}
                    aria-label="Add goal"
                    className="h-8 w-8 rounded-lg bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 inline-flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
              {readingGoals.length === 0 ? (
                <p className="text-xs text-muted py-2 text-center">No goals yet.</p>
              ) : (
                <ul className="space-y-1 max-h-44 overflow-y-auto thin-scroll pr-1">
                  {readingGoals.map((goal) => (
                    <li key={goal.id}>
                      <button
                        type="button"
                        onClick={() => onToggleGoal?.(goal.id)}
                        className="w-full flex items-start gap-2 text-left text-xs text-body hover:text-ink cursor-pointer py-1"
                      >
                        {goal.done ? (
                          <CheckSquare className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5" />
                        )}
                        <span className={goal.done ? 'line-through text-muted' : ''}>
                          {goal.text}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          )}
        </div>
      </main>
    </div>
  );
};
