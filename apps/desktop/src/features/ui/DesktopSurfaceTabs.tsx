import { cn, PaneHeader } from '@angkorgit/design-system';
import { useRepo } from '@/features/repository/store';
import { type DesktopSurface } from './store';
import { showChanges, showHistory } from './workspaceNavigation';

const SURFACES: { id: DesktopSurface; label: string }[] = [
  { id: 'changes', label: 'CHANGES' },
  { id: 'history', label: 'HISTORY' },
];

/** Changes / History tablist — full-width 50/50; one underline slides between tabs. */
export function DesktopSurfaceTabs({ surface }: { surface: DesktopSurface }) {
  const changeCount = useRepo((s) => s.status?.files.length ?? 0);
  const activeIndex = SURFACES.findIndex((t) => t.id === surface);

  return (
    <PaneHeader className="gap-0 p-0">
      <div role="tablist" aria-label="Desktop surface" className="relative flex w-full">
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-0 h-px w-1/2 bg-primary transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(${activeIndex * 100}%)` }}
        />
        {SURFACES.map((tab) => {
          const selected = surface === tab.id;
          const badge = tab.id === 'changes' && changeCount > 0 ? changeCount : null;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`desktop-tab-${tab.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={cn(
                // h-10 = former PaneHeader (p-1.5 + h-7 tools); shared line sits on border-b.
                'relative flex h-10 flex-1 items-center justify-center gap-1.5 text-xs tracking-wide transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60',
                selected
                  ? 'font-semibold text-foreground'
                  : 'font-medium text-muted hover:text-foreground',
              )}
              onClick={() => (tab.id === 'changes' ? showChanges() : showHistory())}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                const i = SURFACES.findIndex((t) => t.id === surface);
                const next =
                  e.key === 'ArrowRight'
                    ? SURFACES[(i + 1) % SURFACES.length]
                    : SURFACES[(i - 1 + SURFACES.length) % SURFACES.length];
                if (next.id === 'changes') showChanges();
                else showHistory();
                requestAnimationFrame(() => {
                  document.getElementById(`desktop-tab-${next.id}`)?.focus();
                });
              }}
            >
              {tab.label}
              {badge != null ? (
                <span className="rounded bg-surface-raised px-1 font-mono text-[10px] tabular-nums text-muted">
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </PaneHeader>
  );
}
