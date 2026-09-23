import { cn, findThemePair, THEME_PAIRS, THEMES, useArrowFocusGroup } from '@bayon/design-system';
import { Moon, Sun } from 'lucide-react';
import { useSettings } from './store';

export function ThemeDots() {
  const theme = useSettings((s) => s.theme);
  const followSystem = useSettings((s) => s.followSystem);
  const themePairId = useSettings((s) => s.themePairId);
  const setTheme = useSettings((s) => s.setTheme);
  const setThemePair = useSettings((s) => s.setThemePair);
  const arrows = useArrowFocusGroup({ axis: 'horizontal' });

  const activePair = findThemePair(theme) ?? THEME_PAIRS.find((p) => p.id === themePairId) ?? null;
  const activeMeta = THEMES.find((t) => t.id === theme);
  const pairActiveId = followSystem ? themePairId : (activePair?.id ?? null);

  return (
    <div className="flex flex-col gap-2.5">
      <div
        role="radiogroup"
        aria-label="Color theme"
        className="flex flex-wrap items-end gap-3"
        {...arrows}
      >
        {THEME_PAIRS.map((pair) => {
          const light = THEMES.find((t) => t.id === pair.light);
          const dark = THEMES.find((t) => t.id === pair.dark);
          if (!light || !dark) return null;
          const selected = pairActiveId === pair.id;
          return (
            <button
              key={pair.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`Theme: ${pair.label}`}
              onClick={() => setThemePair(pair.id)}
              className={cn(
                'group flex flex-col items-center gap-1.5 rounded-shape outline-none',
                'focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              )}
            >
              <span
                className={cn(
                  'relative flex size-9 items-center justify-center rounded-pill transition-transform group-hover:scale-110',
                  selected &&
                    'ring-2 ring-chrome-foreground-70 ring-offset-2 ring-offset-background',
                )}
                style={{
                  background: `linear-gradient(135deg, ${light.swatch.bg} 50%, ${dark.swatch.bg} 50%)`,
                }}
              >
                <span
                  className="absolute inset-[5px] rounded-pill"
                  style={{
                    background: `linear-gradient(135deg, ${light.swatch.island} 50%, ${dark.swatch.island} 50%)`,
                  }}
                />
                <span className="relative z-10 flex gap-0.5">
                  {dark.swatch.dots.map((dot) => (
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
                  'max-w-[4.5rem] truncate text-center text-[11px] leading-tight',
                  selected ? 'font-medium text-primary' : 'text-muted',
                )}
              >
                {pair.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-xs text-muted">{activeMeta?.label ?? 'Theme'}</span>
        <div
          role="group"
          aria-label="Light or dark"
          aria-disabled={followSystem || undefined}
          className={cn(
            'inline-flex rounded-shape border border-border bg-surface-raised p-0.5',
            followSystem && 'pointer-events-none opacity-dim',
          )}
        >
          <button
            type="button"
            disabled={followSystem || !activePair}
            aria-pressed={activeMeta?.base === 'light'}
            aria-label="Light"
            onClick={() => activePair && setTheme(activePair.light)}
            className={cn(
              'inline-flex items-center gap-1 rounded-shape-sm px-2 py-1 text-[11px] transition-colors',
              activeMeta?.base === 'light'
                ? 'bg-surface text-foreground shadow-raised'
                : 'text-muted hover:text-foreground',
            )}
          >
            <Sun className="size-3" />
            Light
          </button>
          <button
            type="button"
            disabled={followSystem || !activePair}
            aria-pressed={activeMeta?.base === 'dark'}
            aria-label="Dark"
            onClick={() => activePair && setTheme(activePair.dark)}
            className={cn(
              'inline-flex items-center gap-1 rounded-shape-sm px-2 py-1 text-[11px] transition-colors',
              activeMeta?.base === 'dark'
                ? 'bg-surface text-foreground shadow-raised'
                : 'text-muted hover:text-foreground',
            )}
          >
            <Moon className="size-3" />
            Dark
          </button>
        </div>
      </div>
    </div>
  );
}
