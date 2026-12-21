import {
  cn,
  findThemePair,
  THEME_PAIRS,
  THEMES,
  themeBase,
  themeForSystem,
} from '@bayon/design-system';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useSettings } from './store';

const modes = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'light', label: 'Light', Icon: Sun },
] as const;

export function ThemeModePicker() {
  const theme = useSettings((s) => s.theme);
  const followSystem = useSettings((s) => s.followSystem);
  const mode = followSystem ? 'system' : themeBase(theme);

  return (
    <div
      role="radiogroup"
      aria-label="Appearance mode"
      className="inline-flex rounded-shape border border-border bg-surface-raised p-0.5"
    >
      {modes.map(({ value, label, Icon }) => (
        <label key={value} className="relative cursor-pointer">
          <input
            type="radio"
            name="appearance-mode"
            value={value}
            checked={mode === value}
            className="peer sr-only"
            onChange={() => {
              const settings = useSettings.getState();
              if (value === 'system') {
                settings.setFollowSystem(true);
              } else {
                settings.setTheme(
                  themeForSystem(settings.theme, settings.themePairId, value === 'dark'),
                );
              }
            }}
          />
          <span className="flex items-center justify-center gap-1.5 rounded-shape-sm px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:text-foreground peer-checked:bg-surface peer-checked:text-foreground peer-checked:shadow-raised peer-focus-visible:ring-2 peer-focus-visible:ring-focus-ring">
            <Icon aria-hidden className="size-3.5" />
            {label}
          </span>
        </label>
      ))}
    </div>
  );
}

export function ThemeDots() {
  const theme = useSettings((s) => s.theme);
  const followSystem = useSettings((s) => s.followSystem);
  const themePairId = useSettings((s) => s.themePairId);
  const setThemePair = useSettings((s) => s.setThemePair);

  const mode = followSystem ? 'system' : themeBase(theme);
  const pairActiveId = followSystem
    ? (themePairId ?? findThemePair(theme)?.id)
    : findThemePair(theme)?.id;

  return (
    <div role="radiogroup" aria-label="Color theme" className="flex flex-wrap items-end gap-3">
      {THEME_PAIRS.map((pair) => {
        const light = THEMES.find((t) => t.id === pair.light);
        const dark = THEMES.find((t) => t.id === pair.dark);
        if (!light || !dark) return null;
        const selected = pairActiveId === pair.id;
        const preview = mode === 'light' ? light.swatch : dark.swatch;
        const paint = (role: 'bg' | 'island') =>
          mode === 'system'
            ? `linear-gradient(135deg, ${light.swatch[role]} 50%, ${dark.swatch[role]} 50%)`
            : preview[role];
        return (
          <label
            key={pair.id}
            className="group relative flex cursor-pointer flex-col items-center gap-1.5"
          >
            <input
              type="radio"
              name="theme-palette"
              checked={selected}
              value={pair.id}
              aria-label={`Theme: ${pair.label}`}
              onChange={() => setThemePair(pair.id)}
              className="peer sr-only"
            />
            <span
              className={cn(
                'flex size-9 items-center justify-center rounded-pill transition-transform group-hover:scale-110',
                'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-focus-ring',
                selected && 'ring-2 ring-chrome-foreground-70 ring-offset-2 ring-offset-background',
              )}
              style={{ background: paint('bg') }}
            >
              <span
                className="flex size-6 items-center justify-center gap-0.5 rounded-pill"
                style={{ background: paint('island') }}
              >
                {preview.dots.map((dot) => (
                  <span
                    key={dot}
                    className="size-1 rounded-pill ring-1 ring-chrome-black-20"
                    style={{ backgroundColor: dot }}
                  />
                ))}
              </span>
            </span>
            <span
              className={cn(
                'text-center text-xs leading-tight',
                selected ? 'font-medium text-primary' : 'text-muted',
              )}
            >
              {pair.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}
