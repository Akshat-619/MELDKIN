export interface CustomThemePalette {
  name: string;
  base: 'light' | 'dark';
  canvas: string;
  brand: string;
  accent: string;
}

export const CUSTOM_THEME_STORAGE_KEY = 'meldkin-custom-theme';

export const DEFAULT_CUSTOM_PALETTE: CustomThemePalette = {
  name: 'My Palette',
  base: 'dark',
  canvas: '#12101c',
  brand: '#ff2e93',
  accent: '#00e5ff',
};

export const CUSTOM_STARTER_PALETTES: CustomThemePalette[] = [
  { name: 'Bubblegum', base: 'light', canvas: '#ffe8f5', brand: '#ff1f8f', accent: '#0096c7' },
  { name: 'Acid Tag', base: 'dark', canvas: '#101218', brand: '#d4ff00', accent: '#ff2e93' },
  { name: 'Sunset Spray', base: 'dark', canvas: '#210f1d', brand: '#ff6b2b', accent: '#facc15' },
  { name: 'Chrome Ice', base: 'light', canvas: '#eaf4ff', brand: '#1d4ed8', accent: '#e11d74' },
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHex(value: string): boolean {
  return HEX_RE.test(value.trim());
}

export function normalizeHex(value: string, fallback: string): string {
  const clean = value.trim();
  if (HEX_RE.test(clean)) return clean.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, '#000000').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function mixHex(a: string, b: string, amountB: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const t = Math.max(0, Math.min(1, amountB));
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

function toRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function readableForeground(bgHex: string): string {
  return relativeLuminance(bgHex) > 0.45 ? '#0b0b12' : '#ffffff';
}

export function loadCustomPalette(): CustomThemePalette {
  try {
    const raw = localStorage.getItem(CUSTOM_THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_PALETTE;
    const parsed = JSON.parse(raw) as Partial<CustomThemePalette>;
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 24) : 'My Palette',
      base: parsed.base === 'light' ? 'light' : 'dark',
      canvas: normalizeHex(parsed.canvas || '', DEFAULT_CUSTOM_PALETTE.canvas),
      brand: normalizeHex(parsed.brand || '', DEFAULT_CUSTOM_PALETTE.brand),
      accent: normalizeHex(parsed.accent || '', DEFAULT_CUSTOM_PALETTE.accent),
    };
  } catch {
    return DEFAULT_CUSTOM_PALETTE;
  }
}

export function saveCustomPalette(palette: CustomThemePalette): void {
  try {
    localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(palette));
  } catch {
    // ignore storage errors
  }
}

export function computeCustomThemeVars(palette: CustomThemePalette): Record<string, string> {
  const isDark = palette.base === 'dark';
  const canvas = normalizeHex(palette.canvas, DEFAULT_CUSTOM_PALETTE.canvas);
  const brand = normalizeHex(palette.brand, DEFAULT_CUSTOM_PALETTE.brand);
  const accent = normalizeHex(palette.accent, DEFAULT_CUSTOM_PALETTE.accent);

  const card = isDark ? mixHex(canvas, '#ffffff', 0.07) : mixHex(canvas, '#ffffff', 0.78);
  const subtle = isDark ? mixHex(canvas, '#ffffff', 0.13) : mixHex(canvas, brand, 0.1);
  const hover = isDark ? mixHex(canvas, '#ffffff', 0.18) : mixHex(canvas, brand, 0.15);
  const input = isDark ? mixHex(canvas, '#000000', 0.22) : mixHex(canvas, '#ffffff', 0.52);
  const active = isDark ? mixHex(canvas, brand, 0.28) : mixHex(canvas, brand, 0.22);

  const borderSubtle = isDark ? mixHex(canvas, '#ffffff', 0.1) : mixHex(canvas, '#000000', 0.08);
  const borderDefault = isDark ? mixHex(canvas, '#ffffff', 0.17) : mixHex(canvas, '#000000', 0.14);
  const borderStrong = isDark ? mixHex(canvas, '#ffffff', 0.3) : mixHex(canvas, '#000000', 0.26);

  const ink = isDark ? mixHex('#ffffff', canvas, 0.04) : mixHex('#0d0d14', canvas, 0.06);
  const body = isDark ? mixHex('#ffffff', canvas, 0.2) : mixHex('#1f2230', canvas, 0.14);
  const muted = isDark ? mixHex('#ffffff', canvas, 0.42) : mixHex('#4b5064', canvas, 0.12);

  const brandHover = isDark ? mixHex(brand, '#ffffff', 0.18) : mixHex(brand, '#000000', 0.16);
  const brandFg = readableForeground(brand);

  // Ensure accent text pops cleanly on card surfaces
  const cardLum = relativeLuminance(card);
  const accentLum = relativeLuminance(accent);
  const accentText =
    isDark && accentLum < 0.22
      ? mixHex(accent, '#ffffff', 0.45)
      : !isDark && accentLum > 0.48 && cardLum > 0.48
        ? mixHex(accent, '#000000', 0.38)
        : accent;
  const accentSurface = isDark ? mixHex(canvas, accent, 0.2) : mixHex('#ffffff', accent, 0.16);
  const accentBorder = isDark ? mixHex(canvas, accent, 0.46) : mixHex('#ffffff', accent, 0.45);

  return {
    'color-scheme': isDark ? 'dark' : 'light',
    '--surface-canvas': canvas,
    '--surface-card': card,
    '--surface-header': toRgba(card, 0.9),
    '--surface-subtle': subtle,
    '--surface-hover': hover,
    '--surface-input': input,
    '--surface-active': active,
    '--border-subtle': borderSubtle,
    '--border-default': borderDefault,
    '--border-strong': borderStrong,
    '--text-primary': ink,
    '--text-secondary': body,
    '--text-muted': muted,
    '--brand-primary': brand,
    '--brand-primary-hover': brandHover,
    '--brand-primary-fg': brandFg,
    '--accent-text': accentText,
    '--accent-surface': accentSurface,
    '--accent-border': accentBorder,
    '--dept-chilling-text': accentText,
    '--dept-chilling-bg': accentSurface,
    '--dept-chilling-border': accentBorder,
    '--dept-educational-text': accentText,
    '--dept-educational-bg': accentSurface,
    '--dept-educational-border': accentBorder,
    '--dept-social-text': isDark ? mixHex(brand, '#ffffff', 0.35) : mixHex(brand, '#000000', 0.2),
    '--dept-social-bg': isDark ? mixHex(canvas, brand, 0.2) : mixHex('#ffffff', brand, 0.14),
    '--dept-social-border': isDark ? mixHex(canvas, brand, 0.45) : mixHex('#ffffff', brand, 0.4),
    '--dept-professional-text': ink,
    '--dept-professional-bg': subtle,
    '--dept-professional-border': borderStrong,
    '--custom-glow-a': toRgba(brand, isDark ? 0.34 : 0.22),
    '--custom-glow-b': toRgba(accent, isDark ? 0.3 : 0.22),
  };
}

export const CUSTOM_THEME_CSS_KEYS = Object.keys(computeCustomThemeVars(DEFAULT_CUSTOM_PALETTE));

export function applyCustomThemeVars(palette: CustomThemePalette): void {
  const root = document.documentElement;
  const vars = computeCustomThemeVars(palette);
  Object.entries(vars).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });
}

export function clearCustomThemeVars(): void {
  const root = document.documentElement;
  CUSTOM_THEME_CSS_KEYS.forEach((key) => {
    root.style.removeProperty(key);
  });
}
