import { cn, Spinner, TabShoulder } from '@bayon/design-system';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { type PreviewSurface } from './store';
import { showChanges, showHistory } from './workspaceNavigation';

const SURFACES: { id: PreviewSurface; label: string }[] = [
  { id: 'changes', label: 'WORKING COPY' },
  { id: 'history', label: 'HISTORY' },
];

/** Changes / History tablist — full-width 50/50; the selected tab connects to the pane. */
export function PreviewSurfaceTabs({ surface }: { surface: PreviewSurface }) {
  const changeCount = useRepo((s) => s.status?.files.length ?? 0);
  const historyLoading = useGraph((s) => s.loading);

  return (
    // Gutter tone is --tab-gutter-a; h-10 is the 28px control row plus the 6px header inset.
    <div
      role="tablist"
      aria-label="Preview surface"
      className="flex h-10 w-full shrink-0 items-stretch bg-tab-gutter"
    >
      {SURFACES.map((tab, index) => {
        const selected = surface === tab.id;
        const first = index === 0;
        const last = index === SURFACES.length - 1;
        const badge = tab.id === 'changes' && changeCount > 0 ? changeCount : null;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`preview-tab-${tab.id}`}
            aria-selected={selected}
            aria-busy={tab.id === 'history' && historyLoading ? true : undefined}
            tabIndex={selected ? 0 : -1}
            className={cn(
              'group relative flex flex-1 items-center justify-center gap-1.5 text-xs tracking-wide transition-colors',
              'focus-visible:outline-none',
              selected
                ? cn(
                    'z-[1] rounded-t-island bg-island font-semibold text-foreground',
                    first && 'rounded-tl-none',
                    last && 'rounded-tr-none',
                  )
                : 'font-medium text-muted hover:text-foreground',
            )}
            title={tab.id === 'history' ? 'Double-click to jump to the top' : undefined}
            onClick={() => {
              if (tab.id === 'changes') showChanges();
              else if (surface !== 'history') showHistory();
            }}
            onDoubleClick={() => {
              if (tab.id === 'history') useGraph.getState().selectHome();
            }}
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
                document.getElementById(`preview-tab-${next.id}`)?.focus();
              });
            }}
          >
            {/* Fill stays square so the island can clip the corner. The ring follows that radius. */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-t-island opacity-0 ring-2 ring-inset ring-focus-ring group-focus-visible:opacity-100"
            />
            {selected && !first && <TabShoulder side="left" />}
            <span className="relative inline-flex items-center">
              {tab.id === 'history' && historyLoading ? (
                <Spinner className="absolute top-1/2 right-full mr-1.5 size-3.5 -translate-y-1/2" />
              ) : null}
              {tab.label}
            </span>
            {badge != null ? (
              <span className="rounded-shape-sm bg-surface-raised px-1 font-mono text-[10px] tabular-nums text-muted">
                {badge}
              </span>
            ) : null}
            {selected && !last && <TabShoulder side="right" />}
          </button>
        );
      })}
    </div>
  );
}
