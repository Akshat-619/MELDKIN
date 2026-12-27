import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Citrus,
  Flame,
  Grape,
  Moon,
  Palette,
  Paintbrush,
  Sparkles,
  SprayCan,
  Sun,
  SunMedium,
  Waves,
  Zap,
} from 'lucide-react';
import {
  CUSTOM_STARTER_PALETTES,
  DEFAULT_CUSTOM_PALETTE,
  loadCustomPalette,
  normalizeHex,
  type CustomThemePalette,
} from '../../lib/customTheme';

export type ThemeMode =
  | 'light'
  | 'yuzu'
  | 'warm'
  | 'guava'
  | 'dark'
  | 'plum'
  | 'matcha'
  | 'espresso'
  | 'wildstyle'
  | 'cyanriot'
  | 'spraybomb'
  | 'neonalley'
  | 'custom';

export interface ThemeOption {
  id: Exclude<ThemeMode, 'custom'>;
  label: string;
  description: string;
  group: 'light' | 'dark' | 'graffiti';
  isDark: boolean;
  canvasSwatch: string;
  accentSwatch: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'light',
    label: 'Paper',
    description: 'Pure studio white & ink',
    group: 'light',
    isDark: false,
    canvasSwatch: '#f8fafc',
    accentSwatch: '#0b192c',
    Icon: Sun,
  },
  {
    id: 'yuzu',
    label: 'Electric Yuzu',
    description: 'Sunlit lemon & acid olive',
    group: 'light',
    isDark: false,
    canvasSwatch: '#f5f268',
    accentSwatch: '#3f7a00',
    Icon: Citrus,
  },
  {
    id: 'warm',
    label: 'Tangerine Pop',
    description: 'Juicy mango & fiery orange',
    group: 'light',
    isDark: false,
    canvasSwatch: '#ffd194',
    accentSwatch: '#ea580c',
    Icon: Flame,
  },
  {
    id: 'guava',
    label: 'Berry Fizz',
    description: 'Dragonfruit pink & magenta',
    group: 'light',
    isDark: false,
    canvasSwatch: '#ffc2dc',
    accentSwatch: '#e11d74',
    Icon: Sparkles,
  },
  {
    id: 'dark',
    label: 'Carbon',
    description: 'Razor black & white',
    group: 'dark',
    isDark: true,
    canvasSwatch: '#0c0c0c',
    accentSwatch: '#ffffff',
    Icon: Moon,
  },
  {
    id: 'plum',
    label: 'Ultraviolet',
    description: 'Royal violet & hot magenta',
    group: 'dark',
    isDark: true,
    canvasSwatch: '#240b42',
    accentSwatch: '#f43f9e',
    Icon: Grape,
  },
  {
    id: 'matcha',
    label: 'Cyber Lime',
    description: 'Emerald teal & neon lime',
    group: 'dark',
    isDark: true,
    canvasSwatch: '#072b24',
    accentSwatch: '#b5ff2e',
    Icon: Zap,
  },
  {
    id: 'espresso',
    label: 'Lava Sunset',
    description: 'Crimson garnet & solar orange',
    group: 'dark',
    isDark: true,
    canvasSwatch: '#2b0c12',
    accentSwatch: '#ff6b2b',
    Icon: SunMedium,
  },
  {
    id: 'wildstyle',
    label: 'Wildstyle',
    description: 'Spray-chalk mural, cobalt & coral',
    group: 'graffiti',
    isDark: false,
    canvasSwatch: '#f6f0de',
    accentSwatch: '#ff4d1c',
    Icon: SprayCan,
  },
  {
    id: 'cyanriot',
    label: 'Cyan Riot',
    description: 'Electric sky wall & hot magenta',
    group: 'graffiti',
    isDark: false,
    canvasSwatch: '#dcf7ff',
    accentSwatch: '#e11d74',
    Icon: Waves,
  },
  {
    id: 'spraybomb',
    label: 'Street Bomb',
    description: 'Night concrete, neon pink & cyan',
    group: 'graffiti',
    isDark: true,
    canvasSwatch: '#14111c',
    accentSwatch: '#ff2e93',
    Icon: Paintbrush,
  },
  {
    id: 'neonalley',
    label: 'Neon Alley',
    description: 'Brick teal, toxic lime & violet',
    group: 'graffiti',
    isDark: true,
    canvasSwatch: '#0b161b',
    accentSwatch: '#c6ff00',
    Icon: Palette,
  },
];

export const ALL_THEME_IDS: ThemeMode[] = [...THEME_OPTIONS.map((o) => o.id), 'custom'];

export function isValidTheme(value: string | null): value is ThemeMode {
  return value !== null && ALL_THEME_IDS.includes(value as ThemeMode);
}

export function isDarkTheme(theme: ThemeMode, customPalette?: CustomThemePalette): boolean {
  if (theme === 'custom') {
    return (customPalette ?? loadCustomPalette()).base === 'dark';
  }
  const opt = THEME_OPTIONS.find((o) => o.id === theme);
  return opt ? opt.isDark : false;
}

interface ThemeSwitcherProps {
  theme: ThemeMode;
  onChange: (theme: ThemeMode, customPalette?: CustomThemePalette) => void;
  compact?: boolean;
  iconOnly?: boolean;
  fullWidth?: boolean;
  popoverPlacement?: 'bottom-right' | 'right-end' | 'left-end';
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  theme,
  onChange,
  compact = false,
  iconOnly = false,
  fullWidth = false,
  popoverPlacement = 'bottom-right',
}) => {
  const [open, setOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<'presets' | 'custom'>(
    theme === 'custom' ? 'custom' : 'presets'
  );
  const [hoveredId, setHoveredId] = useState<Exclude<ThemeMode, 'custom'> | null>(null);
  const [draft, setDraft] = useState<CustomThemePalette>(() => {
    try {
      return loadCustomPalette();
    } catch {
      return DEFAULT_CUSTOM_PALETTE;
    }
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const swatchRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (open) {
      setDraft(loadCustomPalette());
      setPanelTab(theme === 'custom' ? 'custom' : 'presets');
    } else {
      setHoveredId(null);
    }
  }, [open, theme]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const savedCustom = loadCustomPalette();
  const currentMeta =
    theme === 'custom'
      ? {
          id: 'custom' as const,
          label: savedCustom.name || 'Custom',
          description: 'Your custom color palette',
          isDark: savedCustom.base === 'dark',
          canvasSwatch: savedCustom.canvas,
          accentSwatch: savedCustom.brand,
          Icon: Palette,
        }
      : THEME_OPTIONS.find((opt) => opt.id === theme) ?? THEME_OPTIONS[0];

  const inspected =
    panelTab === 'custom'
      ? {
          label: draft.name.trim() || 'Custom',
          description: `${draft.base === 'dark' ? 'Dark' : 'Light'} custom palette`,
          isDark: draft.base === 'dark',
          canvasSwatch: draft.canvas,
          accentSwatch: draft.brand,
          secondarySwatch: draft.accent,
          Icon: Palette,
        }
      : (() => {
          const opt =
            (hoveredId && THEME_OPTIONS.find((o) => o.id === hoveredId)) ||
            (theme !== 'custom' && THEME_OPTIONS.find((o) => o.id === theme)) ||
            null;
          if (opt) {
            return {
              label: opt.label,
              description: opt.description,
              isDark: opt.isDark,
              canvasSwatch: opt.canvasSwatch,
              accentSwatch: opt.accentSwatch,
              secondarySwatch: opt.accentSwatch,
              Icon: opt.Icon,
            };
          }
          return {
            label: savedCustom.name || 'Custom',
            description: 'Your custom color palette',
            isDark: savedCustom.base === 'dark',
            canvasSwatch: savedCustom.canvas,
            accentSwatch: savedCustom.brand,
            secondarySwatch: savedCustom.accent,
            Icon: Palette,
          };
        })();

  const InspectedIcon = inspected.Icon;

  const lightOptions = THEME_OPTIONS.filter((o) => o.group === 'light');
  const darkOptions = THEME_OPTIONS.filter((o) => o.group === 'dark');
  const graffitiOptions = THEME_OPTIONS.filter((o) => o.group === 'graffiti');

  const handleSwatchKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    const total = THEME_OPTIONS.length;
    let nextIdx: number | null = null;
    switch (event.key) {
      case 'ArrowRight':
        nextIdx = (idx + 1) % total;
        break;
      case 'ArrowLeft':
        nextIdx = (idx - 1 + total) % total;
        break;
      case 'ArrowDown':
        nextIdx = (idx + 4) % total;
        break;
      case 'ArrowUp':
        nextIdx = (idx - 4 + total) % total;
        break;
      case 'Home':
        nextIdx = 0;
        break;
      case 'End':
        nextIdx = total - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const target = THEME_OPTIONS[nextIdx];
    swatchRefs.current[target.id]?.focus();
    setHoveredId(target.id);
  };

  const renderSwatchTile = (opt: ThemeOption) => {
    const active = opt.id === theme;
    const isLightAccent = opt.accentSwatch.toLowerCase() === '#ffffff';
    const optIndex = THEME_OPTIONS.findIndex((o) => o.id === opt.id);
    return (
      <button
        key={opt.id}
        ref={(el) => {
          swatchRefs.current[opt.id] = el;
        }}
        type="button"
        role="menuitemradio"
        aria-checked={active}
        aria-label={`${opt.label} — ${opt.description}`}
        title={opt.label}
        onMouseEnter={() => setHoveredId(opt.id)}
        onFocus={() => setHoveredId(opt.id)}
        onMouseLeave={() => setHoveredId(null)}
        onKeyDown={(e) => handleSwatchKeyDown(e, optIndex)}
        onClick={() => {
          onChange(opt.id);
          setOpen(false);
        }}
        className={`group relative aspect-square rounded-xl overflow-hidden border transition-all duration-150 cursor-pointer hover:scale-[1.06] active:scale-[0.98] ${
          active
            ? 'ring-2 ring-ink ring-offset-2 ring-offset-card border-transparent'
            : 'border-line-strong/50 hover:border-ink/60'
        }`}
        style={{
          background: `linear-gradient(135deg, ${opt.canvasSwatch} 0%, ${opt.canvasSwatch} 48%, ${opt.accentSwatch} 48%, ${opt.accentSwatch} 100%)`,
        }}
      >
        {active && (
          <span
            className="absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center shadow-xs"
            style={{
              backgroundColor: isLightAccent ? '#000000' : '#ffffff',
              color: isLightAccent ? '#ffffff' : '#000000',
            }}
          >
            <Check className="w-2.5 h-2.5" strokeWidth={3} />
          </span>
        )}
      </button>
    );
  };

  const applyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: CustomThemePalette = {
      name: draft.name.trim().slice(0, 24) || 'Custom',
      base: draft.base === 'light' ? 'light' : 'dark',
      canvas: normalizeHex(draft.canvas, DEFAULT_CUSTOM_PALETTE.canvas),
      brand: normalizeHex(draft.brand, DEFAULT_CUSTOM_PALETTE.brand),
      accent: normalizeHex(draft.accent, DEFAULT_CUSTOM_PALETTE.accent),
    };
    onChange('custom', cleaned);
    setOpen(false);
  };

  const popoverPositionClass =
    popoverPlacement === 'right-end'
      ? 'left-[calc(100%+12px)] bottom-0'
      : popoverPlacement === 'left-end'
        ? 'right-[calc(100%+12px)] bottom-0'
        : 'right-0 mt-2';

  return (
    <div ref={containerRef} className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Change theme (current: ${currentMeta.label})`}
        title={iconOnly ? `Theme: ${currentMeta.label}` : undefined}
        className={
          iconOnly
            ? 'group inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-subtle/70 hover:bg-surface-hover border border-line hover:border-line-strong text-ink transition-all cursor-pointer'
            : `inline-flex items-center ${fullWidth ? 'w-full justify-between' : ''} gap-2 h-9 px-2.5 sm:px-3 rounded-xl bg-subtle/80 hover:bg-surface-hover border border-line hover:border-line-strong text-ink transition-all cursor-pointer whitespace-nowrap`
        }
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`${iconOnly ? 'w-5 h-5 rounded-lg' : 'w-4 h-4 rounded-md'} border border-line-strong/70 shrink-0 overflow-hidden`}
            style={{
              background: `linear-gradient(135deg, ${currentMeta.canvasSwatch} 0%, ${currentMeta.canvasSwatch} 50%, ${currentMeta.accentSwatch} 50%, ${currentMeta.accentSwatch} 100%)`,
            }}
          />
          {!iconOnly && (
            <span
              className={`${compact ? 'hidden sm:inline' : 'inline'} text-xs font-medium text-ink max-w-[116px] truncate`}
            >
              {currentMeta.label}
            </span>
          )}
        </span>
        {!iconOnly && (
          <ChevronDown
            className={`w-3.5 h-3.5 text-muted shrink-0 transition-transform duration-150 ${
              popoverPlacement === 'right-end'
                ? open
                  ? 'rotate-90'
                  : '-rotate-90'
                : popoverPlacement === 'left-end'
                  ? open
                    ? '-rotate-90'
                    : 'rotate-90'
                  : open
                    ? 'rotate-180'
                    : ''
            }`}
            strokeWidth={2}
          />
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Choose appearance theme"
          className={`absolute ${popoverPositionClass} w-[min(296px,calc(100vw-24px))] rounded-2xl bg-card border border-line shadow-2xl p-3 z-50 space-y-3`}
        >
          {/* Live gradient preview header */}
          <div
            className="relative h-20 rounded-xl border border-line-strong/40 overflow-hidden flex flex-col justify-end p-3 transition-all duration-200"
            style={{
              background: `linear-gradient(125deg, ${inspected.canvasSwatch} 0%, ${inspected.canvasSwatch} 28%, ${inspected.accentSwatch} 68%, ${inspected.secondarySwatch} 100%)`,
            }}
          >
            <div className="flex items-end justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/55 backdrop-blur-sm text-white text-xs font-semibold leading-none max-w-[175px] truncate">
                <InspectedIcon className="w-3 h-3 shrink-0" strokeWidth={2} />
                <span className="truncate">{inspected.label}</span>
              </span>
              <span className="px-2 py-1 rounded-lg bg-black/55 backdrop-blur-sm text-white/90 text-[10px] leading-none shrink-0">
                {inspected.isDark ? 'Dark' : 'Light'}
              </span>
            </div>
          </div>

          {/* Presets vs Custom Palette Builder switcher */}
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-subtle">
            <button
              type="button"
              onClick={() => setPanelTab('presets')}
              className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                panelTab === 'presets' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              Themes &amp; Graffiti
            </button>
            <button
              type="button"
              onClick={() => setPanelTab('custom')}
              className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                panelTab === 'custom' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              Make your own
            </button>
          </div>

          {panelTab === 'presets' ? (
            <>
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-muted px-0.5">
                    Street Graffiti
                  </p>
                  <div className="grid grid-cols-4 gap-2.5">
                    {graffitiOptions.map(renderSwatchTile)}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-muted px-0.5">
                    Bright &amp; Tangy
                  </p>
                  <div className="grid grid-cols-4 gap-2.5">
                    {lightOptions.map(renderSwatchTile)}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-muted px-0.5">
                    Dark &amp; Punchy
                  </p>
                  <div className="grid grid-cols-4 gap-2.5">
                    {darkOptions.map(renderSwatchTile)}
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-divider space-y-1.5">
                <p className="text-[11px] text-muted truncate px-0.5">
                  {inspected.description}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-input border border-line">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-sm border border-line-strong/60 shrink-0"
                      style={{ backgroundColor: inspected.canvasSwatch }}
                    />
                    <span className="font-mono text-[10px] font-medium text-ink uppercase tabular-nums">
                      {inspected.canvasSwatch}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-input border border-line">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-sm border border-line-strong/60 shrink-0"
                      style={{ backgroundColor: inspected.accentSwatch }}
                    />
                    <span className="font-mono text-[10px] font-medium text-ink uppercase tabular-nums">
                      {inspected.accentSwatch}
                    </span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <form onSubmit={applyCustom} className="space-y-3">
              {/* Quick graffiti starter chips */}
              <div className="space-y-1">
                <p className="text-[10px] font-semibold text-muted px-0.5">Quick starters</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {CUSTOM_STARTER_PALETTES.map((starter) => (
                    <button
                      key={starter.name}
                      type="button"
                      onClick={() => setDraft({ ...starter })}
                      className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-line hover:border-line-strong bg-input text-left transition-colors cursor-pointer"
                    >
                      <span
                        aria-hidden="true"
                        className="w-3.5 h-3.5 rounded-sm shrink-0 border border-line-strong/50"
                        style={{
                          background: `linear-gradient(135deg, ${starter.canvas} 0%, ${starter.brand} 55%, ${starter.accent} 100%)`,
                        }}
                      />
                      <span className="text-[11px] font-medium text-ink truncate">
                        {starter.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Base mode & palette name */}
              <div className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  maxLength={24}
                  value={draft.name}
                  onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Palette name"
                  aria-label="Custom palette name"
                  className="col-span-7 px-2.5 py-1.5 rounded-lg bg-input border border-line text-xs text-ink placeholder:text-muted focus:outline-none focus:border-line-strong"
                />
                <div className="col-span-5 grid grid-cols-2 gap-0.5 p-0.5 rounded-lg bg-subtle">
                  {(['light', 'dark'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, base: mode }))}
                      className={`py-1 rounded-md text-[10px] font-semibold capitalize cursor-pointer transition-colors ${
                        draft.base === mode
                          ? 'bg-card text-ink shadow-xs'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Native color pickers */}
              <div className="space-y-2">
                {([
                  { key: 'canvas', label: 'Background' },
                  { key: 'brand', label: 'Buttons / Brand' },
                  { key: 'accent', label: 'Highlight / Accent' },
                ] as const).map(({ key, label }) => (
                  <div key={key} className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-body">{label}</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={normalizeHex(draft[key], DEFAULT_CUSTOM_PALETTE[key])}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        aria-label={`Pick ${label} color`}
                        className="w-7 h-7 rounded-md border border-line cursor-pointer bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        maxLength={7}
                        value={draft[key]}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        aria-label={`${label} hex code`}
                        className="w-[70px] px-2 py-1 rounded-lg bg-input border border-line font-mono text-[10px] text-ink uppercase tabular-nums focus:outline-none focus:border-line-strong"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-brand text-brand-fg hover:bg-brand-hover text-xs font-semibold transition-colors cursor-pointer"
              >
                Apply custom palette
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
