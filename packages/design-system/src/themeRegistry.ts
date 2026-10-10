export type ThemeBase = 'dark' | 'light';
export type ThemePalette = Readonly<Record<string, string>>;
export type SemanticThemeToken = 'canvas' | 'island' | 'glass' | 'island-border';
export type SemanticThemeOverrides = Partial<Record<SemanticThemeToken, string>>;

const semanticAliases: Record<SemanticThemeToken, string> = {
  canvas: 'var(--background)',
  island: 'var(--surface)',
  glass: 'var(--surface)',
  'island-border': 'var(--border-subtle)',
};

const dark = {
  background: '221 39% 6%',
  surface: '221 39% 11%',
  'surface-raised': '220 28% 14%',
  'surface-overlay': '220 26% 16%',
  border: '218 20% 22%',
  'border-subtle': '219 24% 17%',
  foreground: '216 20% 92%',
  'muted-foreground': '218 12% 62%',
  'faint-foreground': '219 10% 44%',
  primary: '32 93% 50%',
  'primary-foreground': '30 90% 8%',
  danger: '0 84% 60%',
  'danger-foreground': '0 0% 100%',
  success: '142 71% 45%',
  info: '199 89% 48%',
  warning: '32 93% 50%',
  'diff-add-bg': '142 60% 45%',
  'diff-del-bg': '0 70% 58%',
  'syntax-keyword': '292 60% 68%',
  'syntax-string': '95 40% 62%',
  'syntax-number': '30 90% 65%',
  'syntax-function': '210 90% 70%',
  'syntax-variable': '200 70% 70%',
  'syntax-type': '40 80% 65%',
  'syntax-comment': '102 28% 55%',
  'shadow-soft': '0 8px 32px -12px rgb(0 0 0 / 0.55)',
  'shadow-island': '0 1px 0 rgb(255 255 255 / 0.04), 0 4px 16px -8px rgb(0 0 0 / 0.45)',
} as const;

const light = {
  background: '220 22% 94%',
  surface: '0 0% 100%',
  'surface-raised': '220 20% 99%',
  'surface-overlay': '0 0% 100%',
  border: '218 18% 86%',
  'border-subtle': '219 20% 91%',
  foreground: '221 39% 14%',
  'muted-foreground': '218 12% 40%',
  'faint-foreground': '219 10% 58%',
  primary: '32 93% 44%',
  'primary-foreground': '0 0% 100%',
  danger: '0 74% 50%',
  'danger-foreground': '0 0% 100%',
  success: '142 71% 35%',
  info: '200 90% 40%',
  warning: '32 93% 44%',
  'diff-add-bg': '142 60% 40%',
  'diff-del-bg': '0 70% 52%',
  'syntax-keyword': '292 70% 42%',
  'syntax-string': '95 60% 30%',
  'syntax-number': '30 90% 38%',
  'syntax-function': '210 90% 40%',
  'syntax-variable': '200 80% 34%',
  'syntax-type': '40 90% 34%',
  'syntax-comment': '122 55% 26%',
  'shadow-soft': '0 8px 32px -16px rgb(15 23 42 / 0.25)',
  'shadow-island': '0 1px 0 rgb(255 255 255 / 0.7), 0 4px 14px -6px rgb(15 23 42 / 0.12)',
} as const;

export const THEME_DEFINITIONS = [
  { id: 'dark', label: 'Bayon Dark', base: 'dark', palette: dark },
  { id: 'light', label: 'Bayon Light', base: 'light', palette: light },
  {
    id: 'angkor-dusk',
    label: 'Bayon Dusk',
    base: 'dark',
    palette: {
      background: '26 26% 6.5%',
      surface: '26 22% 9.5%',
      'surface-raised': '27 19% 12.5%',
      'surface-overlay': '28 18% 14.5%',
      border: '30 16% 21%',
      'border-subtle': '28 17% 15.5%',
      foreground: '36 28% 90%',
      'muted-foreground': '33 13% 62%',
      'faint-foreground': '31 9% 44%',
      'syntax-keyword': '292 52% 70%',
      'syntax-string': '88 38% 62%',
      'syntax-number': '32 88% 64%',
      'syntax-function': '210 82% 70%',
      'syntax-variable': '196 62% 70%',
      'syntax-type': '42 78% 64%',
      'shadow-soft': '0 8px 32px -12px rgb(10 6 2 / 0.6)',
      'shadow-island': '0 1px 0 rgb(255 255 255 / 0.04), 0 4px 16px -8px rgb(10 6 2 / 0.5)',
      ornament: '0.05',
    },
    semanticOverrides: { canvas: '26 26% 4.5%' },
  },
  {
    id: 'angkor-dawn',
    label: 'Bayon Dawn',
    base: 'light',
    palette: {
      background: '38 34% 93%',
      surface: '40 45% 97.5%',
      'surface-raised': '39 38% 95%',
      'surface-overlay': '42 50% 98.5%',
      border: '35 22% 80%',
      'border-subtle': '37 26% 87%',
      foreground: '27 32% 15%',
      'muted-foreground': '29 15% 37%',
      'faint-foreground': '31 11% 53%',
      'syntax-keyword': '292 68% 40%',
      'syntax-string': '92 58% 28%',
      'syntax-number': '28 88% 36%',
      'syntax-function': '212 85% 38%',
      'syntax-variable': '198 78% 32%',
      'syntax-type': '38 88% 32%',
      'shadow-soft': '0 8px 32px -16px rgb(64 44 22 / 0.28)',
      'shadow-island': '0 1px 0 rgb(255 255 255 / 0.8), 0 4px 14px -6px rgb(64 44 22 / 0.14)',
      ornament: '0.06',
    },
    semanticOverrides: { canvas: '38 30% 90%' },
  },
  {
    id: 'vscode-dark',
    label: 'VS Code Dark+',
    base: 'dark',
    palette: {
      background: '0 0% 11.8%',
      surface: '240 1.3% 14.7%',
      'surface-raised': '240 3.2% 18.2%',
      'surface-overlay': '0 0% 20%',
      border: '0 0% 27.1%',
      'border-subtle': '0 0% 20%',
      foreground: '0 0% 83.1%',
      'muted-foreground': '0 0% 61.6%',
      'faint-foreground': '0 0% 43.1%',
      'syntax-keyword': '207 61% 58.8%',
      'syntax-string': '17 46.7% 63.9%',
      'syntax-number': '99 27.9% 73.3%',
      'syntax-function': '60 41.7% 76.5%',
      'syntax-variable': '201 98% 80.4%',
      'syntax-type': '168 53.2% 54.7%',
      'syntax-comment': '102 29% 47%',
    },
  },
  {
    id: 'vscode-light',
    label: 'VS Code Light+',
    base: 'light',
    palette: {
      background: '0 0% 100%',
      surface: '0 0% 95.3%',
      'surface-raised': '0 0% 92.5%',
      'surface-overlay': '0 0% 100%',
      border: '0 0% 78.4%',
      'border-subtle': '0 0% 89.8%',
      foreground: '0 0% 20%',
      'muted-foreground': '0 0% 38%',
      'faint-foreground': '0 0% 55.7%',
      'syntax-keyword': '240 100% 50%',
      'syntax-string': '0 77.2% 36.1%',
      'syntax-number': '158 87.4% 28%',
      'syntax-function': '40 52.2% 31.2%',
      'syntax-variable': '233 100% 25.1%',
      'syntax-type': '194 60.2% 37.5%',
      'syntax-comment': '120 100% 25%',
    },
  },
  {
    id: 'github-dark',
    label: 'GitHub Dark',
    base: 'dark',
    palette: {
      background: '216 27.8% 7.1%',
      surface: '215 21.4% 11%',
      'surface-raised': '215 15.4% 15.3%',
      'surface-overlay': '215 17.6% 13.3%',
      border: '212 11.9% 21.4%',
      'border-subtle': '215 15.4% 15.3%',
      foreground: '210 17.4% 82%',
      'muted-foreground': '212 8.9% 58.2%',
      'faint-foreground': '215 7.9% 46.9%',
      'syntax-keyword': '4 100% 72.4%',
      'syntax-string': '207 100% 82.4%',
      'syntax-number': '208 100% 73.7%',
      'syntax-function': '269 100% 82.9%',
      'syntax-variable': '28 100% 67.1%',
      'syntax-type': '125 68.6% 70%',
    },
  },
  {
    id: 'github-light',
    label: 'GitHub Light',
    base: 'light',
    palette: {
      background: '0 0% 100%',
      surface: '210 28.6% 97.3%',
      'surface-raised': '210 23.5% 93.3%',
      'surface-overlay': '0 0% 100%',
      border: '210 17.5% 84.3%',
      'border-subtle': '210 23.5% 93.3%',
      foreground: '213 13.3% 16.3%',
      'muted-foreground': '212 9.8% 37.8%',
      'faint-foreground': '212 9% 58.6%',
      'syntax-keyword': '356 71.8% 47.3%',
      'syntax-string': '216 82.6% 22.5%',
      'syntax-number': '213 94.4% 35.1%',
      'syntax-function': '261 69.1% 59.4%',
      'syntax-variable': '23 100% 29.2%',
      'syntax-type': '138 70.7% 22.7%',
    },
  },
  {
    id: 'webstorm-light',
    label: 'WebStorm Light',
    base: 'light',
    palette: {
      background: '225 10% 92%',
      surface: '220 20% 98%',
      'surface-raised': '220 14% 95%',
      'surface-overlay': '0 0% 100%',
      border: '220 10% 80%',
      'border-subtle': '220 13% 88%',
      foreground: '220 6% 18%',
      'muted-foreground': '220 6% 39%',
      'faint-foreground': '220 5% 57%',
      'syntax-keyword': '223 100% 35%',
      'syntax-string': '128 91% 26%',
      'syntax-number': '230 82% 51%',
      'syntax-function': '190 100% 30%',
      'syntax-variable': '292 80% 32%',
      'syntax-type': '28 86% 35%',
      'shadow-soft': '0 8px 28px -16px rgb(35 40 50 / 0.3)',
      'shadow-island': '0 1px 0 rgb(255 255 255 / 0.9), 0 4px 14px -7px rgb(35 40 50 / 0.22)',
      ornament: '0.025',
    },
  },
  {
    id: 'webstorm-dark',
    label: 'WebStorm Dark',
    base: 'dark',
    palette: {
      background: '225 27% 6%',
      surface: '225 29% 11%',
      'surface-raised': '224 28% 15%',
      'surface-overlay': '223 25% 18%',
      border: '224 21% 26%',
      'border-subtle': '224 23% 19%',
      foreground: '228 20% 84%',
      'muted-foreground': '222 14% 60%',
      'faint-foreground': '222 14% 43%',
      'syntax-keyword': '21 51% 62%',
      'syntax-string': '128 29% 54%',
      'syntax-number': '185 63% 44%',
      'syntax-function': '209 88% 65%',
      'syntax-variable': '220 6% 75%',
      'syntax-type': '57 36% 54%',
      'shadow-soft': '0 8px 32px -14px rgb(0 0 0 / 0.72)',
      'shadow-island': '0 1px 0 rgb(255 255 255 / 0.035), 0 5px 18px -8px rgb(0 0 0 / 0.72)',
      ornament: '0.035',
    },
  },
  {
    id: 'xcode-dark',
    label: 'Xcode Dark',
    base: 'dark',
    palette: {
      // Chrome from MateoCerquetella/xcode-theme; editor darker than sidebar (Xcode Default).
      background: '216 6% 17%',
      surface: '216 7% 13%',
      'surface-raised': '216 6% 16%',
      'surface-overlay': '216 4% 19%',
      border: '216 4% 25%',
      'border-subtle': '216 6% 16%',
      foreground: '240 2% 88%',
      'muted-foreground': '209 11% 55%',
      'faint-foreground': '216 3% 42%',
      'syntax-keyword': '335 100% 74%',
      'syntax-string': '5 96% 68%',
      'syntax-number': '50 52% 61%',
      'syntax-function': '168 38% 62%',
      'syntax-variable': '193 55% 55%',
      'syntax-type': '168 73% 81%',
      'syntax-comment': '100 35% 62%',
    },
  },
  {
    id: 'xcode-light',
    label: 'Xcode Light',
    base: 'light',
    palette: {
      // Light chrome is single-source (vbaswin); white editor, cool-gray window.
      background: '216 5% 93%',
      surface: '0 0% 100%',
      'surface-raised': '216 5% 96%',
      'surface-overlay': '0 0% 100%',
      border: '216 5% 85%',
      'border-subtle': '216 5% 91%',
      foreground: '210 3% 14%',
      'muted-foreground': '208 11% 49%',
      'faint-foreground': '208 5% 65%',
      'syntax-keyword': '305 48% 46%',
      'syntax-string': '7 77% 46%',
      'syntax-number': '239 69% 50%',
      'syntax-function': '186 37% 39%',
      'syntax-variable': '198 94% 35%',
      'syntax-type': '185 45% 25%',
      'syntax-comment': '120 90% 26%',
    },
  },
] as const;

export type Theme = (typeof THEME_DEFINITIONS)[number]['id'];

export interface ThemeMeta {
  id: Theme;
  label: string;
  base: ThemeBase;
  swatch: { bg: string; island: string; fg: string; dots: [string, string, string] };
}

export interface ThemePair {
  id: string;
  label: string;
  light: Theme;
  dark: Theme;
}

export const THEME_PAIRS: ThemePair[] = [
  { id: 'angkor-era', label: 'Angkor Era', light: 'angkor-dawn', dark: 'angkor-dusk' },
  { id: 'github', label: 'GitHub', light: 'github-light', dark: 'github-dark' },
  { id: 'vscode', label: 'VS Code', light: 'vscode-light', dark: 'vscode-dark' },
  { id: 'webstorm', label: 'WebStorm', light: 'webstorm-light', dark: 'webstorm-dark' },
  { id: 'xcode', label: 'Xcode', light: 'xcode-light', dark: 'xcode-dark' },
];

const DEFAULT_THEME: Theme = 'angkor-dusk';
const BASE_THEME_IDS = new Set<Theme>(['dark', 'light']);
const selectableIds = new Set(THEME_PAIRS.flatMap((pair) => [pair.light, pair.dark] as Theme[]));

const accentPalettes = {
  crimson: {
    label: 'Crimson',
    dark: { primary: '0 84% 62%', 'primary-foreground': '0 90% 10%' },
    light: { primary: '0 72% 45%', 'primary-foreground': '0 0% 100%' },
  },
  gold: {
    label: 'Temple Gold',
    dark: { primary: dark.primary, 'primary-foreground': dark['primary-foreground'] },
    light: { primary: light.primary, 'primary-foreground': light['primary-foreground'] },
  },
  jade: {
    label: 'Jade',
    dark: { primary: '160 84% 42%', 'primary-foreground': '160 90% 8%' },
    light: { primary: '161 94% 30%', 'primary-foreground': '0 0% 100%' },
  },
  turquoise: {
    label: 'Turquoise',
    dark: { primary: '174 72% 42%', 'primary-foreground': '174 90% 8%' },
    light: { primary: '175 84% 28%', 'primary-foreground': '0 0% 100%' },
  },
  sapphire: {
    label: 'Sapphire',
    dark: { primary: '217 91% 63%', 'primary-foreground': '220 90% 10%' },
    light: { primary: '221 83% 45%', 'primary-foreground': '0 0% 100%' },
  },
  indigo: {
    label: 'Indigo',
    dark: { primary: '239 84% 67%', 'primary-foreground': '239 90% 10%' },
    light: { primary: '239 68% 48%', 'primary-foreground': '0 0% 100%' },
  },
  amethyst: {
    label: 'Amethyst',
    dark: { primary: '271 81% 66%', 'primary-foreground': '271 90% 10%' },
    light: { primary: '271 70% 46%', 'primary-foreground': '0 0% 100%' },
  },
  lotus: {
    label: 'Lotus',
    dark: { primary: '330 81% 62%', 'primary-foreground': '330 90% 10%' },
    light: { primary: '330 81% 43%', 'primary-foreground': '0 0% 100%' },
  },
} as const;

export type AccentId = keyof typeof accentPalettes | 'custom';

export function accentPrimary(id: string, base: ThemeBase): string | null {
  if (!(id in accentPalettes) || id === 'custom') return null;
  return accentPalettes[id as keyof typeof accentPalettes][base].primary;
}
/** Starting hue for the empty custom picker. Not stored until the user picks. */
export const DEFAULT_CUSTOM_ACCENT = '#f97316';

const ACCENT_IDS = new Set<string>([...Object.keys(accentPalettes), 'custom']);
const CUSTOM_ACCENT_HEX = /^#[0-9a-f]{6}$/i;

export function normalizeAccent(id: string | undefined | null): AccentId {
  if (id && ACCENT_IDS.has(id)) return id as AccentId;
  return 'gold';
}

/** Saved custom hex, or null when the user has never picked one. */
export function normalizeCustomAccent(value: string | undefined | null): string | null {
  if (value && CUSTOM_ACCENT_HEX.test(value)) return value.toLowerCase();
  return null;
}

/** Hex used to paint when accent is custom (falls back if storage is incomplete). */
export function resolveCustomAccent(value: string | undefined | null): string {
  return normalizeCustomAccent(value) ?? DEFAULT_CUSTOM_ACCENT;
}

export const ACCENTS: Array<{ id: AccentId; label: string; color: string }> = Object.entries(
  accentPalettes,
).map(([id, accent]) => ({
  id: id as AccentId,
  label: accent.label,
  color: hslTripletToHex(accent.dark.primary),
}));

const definitionsById = new Map(THEME_DEFINITIONS.map((theme) => [theme.id, theme]));

export const themeBase = (id: Theme): ThemeBase => definitionsById.get(id)?.base ?? 'dark';

/** Collapse removed or structural-only theme ids to a selectable default. */
export function normalizeTheme(id: string | undefined | null): Theme {
  if (id && selectableIds.has(id as Theme)) return id as Theme;
  return DEFAULT_THEME;
}

export function findThemePair(theme: Theme): ThemePair | null {
  return THEME_PAIRS.find((pair) => pair.light === theme || pair.dark === theme) ?? null;
}

/** Other side of this theme's pair, or null when the theme is not in a pair. */
export function oppositeTheme(theme: Theme): Theme | null {
  const pair = findThemePair(theme);
  if (!pair) return null;
  const next = themeBase(theme) === 'dark' ? pair.light : pair.dark;
  return next !== theme ? next : null;
}

export function themeForSystem(current: Theme, pairId: string | null, prefersDark: boolean): Theme {
  const pair = THEME_PAIRS.find(({ id }) => id === pairId) ?? findThemePair(current);
  return (prefersDark ? pair?.dark : pair?.light) ?? current;
}

export function effectiveThemePalette(id: Theme): ThemePalette {
  const definition = definitionsById.get(id);
  if (!definition) return resolveSemanticAliases(dark);
  const basePalette = definition.base === 'dark' ? dark : light;
  const palette = { ...basePalette, ...definition.palette };
  const overrides = 'semanticOverrides' in definition ? definition.semanticOverrides : undefined;
  return resolveSemanticAliases(palette, overrides);
}

/** Selectable themes only — structural `dark` / `light` bases stay in THEME_DEFINITIONS. */
export const THEMES: ThemeMeta[] = THEME_DEFINITIONS.filter(
  ({ id }) => !BASE_THEME_IDS.has(id),
).map(({ id, label, base }) => {
  const palette = effectiveThemePalette(id);
  return {
    id,
    label,
    base,
    swatch: {
      bg: hslTripletToHex(palette.canvas ?? palette.background),
      island: hslTripletToHex(palette.island ?? palette.surface),
      fg: hslTripletToHex(palette.foreground),
      dots: [
        hslTripletToHex(palette['syntax-keyword']),
        hslTripletToHex(palette['syntax-string']),
        hslTripletToHex(palette['syntax-function']),
      ],
    },
  };
});

function hexToHsl(hex: string): { h: number; s: number; l: number } | null {
  const match = hex.match(/^#([\da-f]{6})$/i);
  if (!match) return null;
  const raw = match[1];
  const r = Number.parseInt(raw.slice(0, 2), 16) / 255;
  const g = Number.parseInt(raw.slice(2, 4), 16) / 255;
  const b = Number.parseInt(raw.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h / 6) * 360, s: s * 100, l: l * 100 };
}

export const PRIMARY_FOREGROUND_STEPS = [90, 80, 70, 60, 50, 40, 30, 20, 10] as const;

const INK_ON_DARK = '0 0% 100%';
const INK_ON_LIGHT = '0 0% 8%';
/** White and black contrast are equal here. Below it, white ink wins. */
const INK_LUMINANCE = 0.179;

function tripletToRgb(value: string): [number, number, number] | null {
  const match = value.match(/^([\d.]+) ([\d.]+)% ([\d.]+)%$/);
  if (!match) return null;
  const h = Number(match[1]) / 360;
  const s = Number(match[2]) / 100;
  const l = Number(match[3]) / 100;
  const hue = (p: number, q: number, tRaw: number) => {
    const t = (tRaw + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channels = s === 0 ? [l, l, l] : [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)];
  return channels as [number, number, number];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const lin = (channel: number) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  const [r, g, b] = rgb.map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Choose the stronger neutral ink against an opaque color plate. */
export function foregroundOnColor(color: string): string | null {
  const rgb = tripletToRgb(color);
  if (!rgb) return null;
  const background = relativeLuminance(rgb);
  const lightContrast = 1.05 / (background + 0.05);
  const darkContrast = (background + 0.05) / 0.05;
  return lightContrast >= darkContrast ? INK_ON_DARK : '0 0% 0%';
}

/** One accent ink for all diff checks, adjusted against their composited plates. */
export function diffSelectionInk(primary: string, raised: string, foreground: string) {
  const accent = tripletToRgb(primary);
  const surface = tripletToRgb(raised);
  const neutral = tripletToRgb(foreground);
  if (!accent || !surface || !neutral) return null;
  const blend = (base: [number, number, number], alpha: number) =>
    accent.map((channel, i) => channel * alpha + base[i] * (1 - alpha)) as [number, number, number];
  const choose = (backgrounds: [number, number, number][]) => {
    const contrast = (ink: string) => {
      const luminance = relativeLuminance(tripletToRgb(ink)!);
      return Math.min(
        ...backgrounds.map((background) => {
          const bg = relativeLuminance(background);
          return (Math.max(luminance, bg) + 0.05) / (Math.min(luminance, bg) + 0.05);
        }),
      );
    };
    if (contrast(primary) >= 4.5) return primary;
    const [hue, saturation, rawLightness] = primary.split(' ');
    const lightness = Number.parseFloat(rawLightness);
    const steps = Array.from({ length: 101 }, (_, step) => step).sort(
      (a, b) => Math.abs(a - lightness) - Math.abs(b - lightness),
    );
    let best = primary;
    for (const step of steps) {
      const candidate = `${hue} ${saturation} ${step}%`;
      if (contrast(candidate) >= 4.5) return candidate;
      if (contrast(candidate) > contrast(best)) best = candidate;
    }
    return best;
  };
  const barBase = surface.map((channel, i) => channel * 0.96 + neutral[i] * 0.04) as [
    number,
    number,
    number,
  ];
  const ink = choose([
    blend(barBase, 0.08),
    blend(barBase, 0.2),
    blend(surface, 0.15),
    blend(surface, 0.1),
  ]);
  return {
    '--diff-change-bar-check': ink,
    '--diff-change-bar-check-on': ink,
    '--diff-line-check': ink,
  };
}

/**
 * Ink for `hsl(primary / step%)` painted on `surface`.
 * Each step is mixed in sRGB, then chosen by relative luminance.
 * ponytail: backdrop is the flat theme surface, not whatever sits under a glass menu.
 */
export function primaryForegroundScale(
  primary: string,
  surface: string,
): Record<(typeof PRIMARY_FOREGROUND_STEPS)[number], string> | null {
  const fg = tripletToRgb(primary);
  const bg = tripletToRgb(surface);
  if (!fg || !bg) return null;
  const scale = {} as Record<(typeof PRIMARY_FOREGROUND_STEPS)[number], string>;
  for (const step of PRIMARY_FOREGROUND_STEPS) {
    const alpha = step / 100;
    const mixed = fg.map((channel, i) => alpha * channel + (1 - alpha) * bg[i]) as [
      number,
      number,
      number,
    ];
    scale[step] = relativeLuminance(mixed) < INK_LUMINANCE ? INK_ON_DARK : INK_ON_LIGHT;
  }
  return scale;
}

/**
 * Hue and saturation stay as picked. Lightness is shoved into the preset band
 * (dark 42–63, light 30–48) so the fixed foreground stays readable.
 * ponytail: not a WCAG search — upgrade path is picking foreground from relative luminance.
 */
export function customAccentTokens(
  hex: string,
  base: ThemeBase,
): { primary: string; 'primary-foreground': string } | null {
  const hsl = hexToHsl(hex);
  if (!hsl) return null;
  const h = Math.round(hsl.h) % 360;
  const s = Math.round(hsl.s);
  const rounded = Math.round(hsl.l);
  const l =
    base === 'dark' ? Math.min(63, Math.max(42, rounded)) : Math.min(48, Math.max(30, rounded));
  const foreground = base === 'light' ? '0 0% 100%' : s < 8 ? '0 0% 8%' : `${h} 90% 10%`;
  return { primary: `${h} ${s}% ${l}%`, 'primary-foreground': foreground };
}

function hslTripletToHex(value: string): string {
  const match = value.match(/^([\d.]+) ([\d.]+)% ([\d.]+)%$/);
  if (!match) throw new Error(`Theme swatch token is not an HSL triplet: ${value}`);
  const [, hRaw, sRaw, lRaw] = match;
  const h = Number(hRaw) / 360;
  const s = Number(sRaw) / 100;
  const l = Number(lRaw) / 100;
  const hue = (p: number, q: number, tRaw: number) => {
    const t = (tRaw + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channels = s === 0 ? [l, l, l] : [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)];
  return `#${channels
    .map((channel) =>
      Math.round(channel * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function cssRule(selector: string, palette: ThemePalette, colorScheme?: ThemeBase): string {
  const declarations = Object.entries(palette).map(([token, value]) => `  --${token}: ${value};`);
  if (colorScheme) declarations.push(`  color-scheme: ${colorScheme};`);
  return `${selector} {\n${declarations.join('\n')}\n}`;
}

function resolveSemanticAliases(
  palette: ThemePalette,
  overrides: SemanticThemeOverrides = {},
): ThemePalette {
  return {
    ...palette,
    canvas: overrides.canvas ?? palette.background,
    island: overrides.island ?? palette.surface,
    glass: overrides.glass ?? palette.surface,
    'island-border': overrides['island-border'] ?? palette['border-subtle'],
  };
}

export function generateThemesCss(): string {
  const rules = [
    cssRule('.dark', { ...dark, ...semanticAliases }, 'dark'),
    ...Object.entries(accentPalettes)
      .filter(([id]) => id !== 'gold')
      .map(([id, accent]) =>
        cssRule(`.accent-${id}`, { ...accent.dark, accent: accent.dark.primary }),
      ),
    cssRule('.light', { ...light, ...semanticAliases }, 'light'),
    ...Object.entries(accentPalettes)
      .filter(([id]) => id !== 'gold')
      .map(([id, accent]) =>
        cssRule(`.light.accent-${id}`, { ...accent.light, accent: accent.light.primary }),
      ),
    ...THEME_DEFINITIONS.filter(({ id }) => id !== 'dark' && id !== 'light').map((theme) => {
      const overrides = 'semanticOverrides' in theme ? theme.semanticOverrides : undefined;
      return cssRule(`.theme-${theme.id}`, { ...theme.palette, ...overrides }, theme.base);
    }),
  ];
  return `/* Generated by scripts/generate-themes.ts. Do not edit directly. */\n\n${rules.join('\n\n')}\n`;
}
