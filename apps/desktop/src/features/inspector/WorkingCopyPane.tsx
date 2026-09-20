import { lazy } from 'react';
import { InspectorFileListTools } from './InspectorFileListTools';
import { InspectorShell, InspectorTitle } from './InspectorShell';

const WorkingCopyPanel = lazy(() =>
  import('@/features/commit/WorkingCopyPanel').then((m) => ({ default: m.WorkingCopyPanel })),
);

/**
 * The working copy column. Preview Changes owns its chrome through the surface tabs,
 * so that surface asks for no header.
 */
export function WorkingCopyPane({ showHeader = true }: { showHeader?: boolean }) {
  return (
    <InspectorShell
      header={
        showHeader ? (
          <>
            <InspectorTitle>Working copy</InspectorTitle>
            <div className="ml-auto flex items-center gap-0.5">
              <InspectorFileListTools />
            </div>
          </>
        ) : undefined
      }
    >
      <WorkingCopyPanel />
    </InspectorShell>
  );
}
