import { PaneHeader, Spinner } from '@angkorgit/design-system';
import { type ReactNode, Suspense } from 'react';

/** The Inspector column every pane sits in: one label, an optional header, a lazy body. */
export function InspectorShell({ header, children }: { header?: ReactNode; children: ReactNode }) {
  return (
    <aside className="flex h-full flex-col bg-transparent" aria-label="Inspector">
      {header ? <PaneHeader>{header}</PaneHeader> : null}
      <div className="min-h-0 flex-1 overflow-hidden">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center">
              <Spinner className="size-4" />
            </div>
          }
        >
          {children}
        </Suspense>
      </div>
    </aside>
  );
}

/** Shared by both panes: the uppercase column title. */
export function InspectorTitle({ children }: { children: ReactNode }) {
  return (
    <span className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">
      {children}
    </span>
  );
}
