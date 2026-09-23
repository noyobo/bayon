import { Button, Hint, PaneEmpty } from '@bayon/design-system';
import { GitCommitHorizontal, X } from 'lucide-react';
import { useEffect } from 'react';
import { useGraph } from '@/features/graph/store';
import { subjectOid } from '@/features/ui/inspectorSubject';
import { useUi } from '@/features/ui/store';
import { showChanges } from '@/features/ui/workspaceNavigation';
import { CommitPane } from './CommitPane';
import { InspectorShell, InspectorTitle } from './InspectorShell';
import { WorkingCopyPane } from './WorkingCopyPane';

/**
 * Routes the Inspector column on the explicit subject (ADR-0025). Preview Changes
 * mounts `WorkingCopyPane` directly from the layout, so it never reaches this switch.
 */
export function Inspector() {
  const subject = useGraph((s) => s.inspectorSubject);
  const oid = subjectOid(subject);

  useEffect(() => {
    // History with no commit has no file row. The dock clears with the selection.
    if (oid !== null) return;
    useUi.getState().closeCenterDiff();
  }, [oid]);

  switch (subject.kind) {
    case 'workingCopy':
      return <WorkingCopyPane />;
    case 'commit':
    case 'stash':
      return <CommitPane key={subject.oid} subject={subject} />;
    case 'none':
      return (
        <InspectorShell
          header={
            <>
              <InspectorTitle>Commit</InspectorTitle>
              <div className="ml-auto flex items-center gap-0.5">
                <Hint label="Back to working copy">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Back to working copy"
                    onClick={showChanges}
                  >
                    <X className="size-3.5" />
                  </Button>
                </Hint>
              </div>
            </>
          }
        >
          <PaneEmpty
            column
            icon={<GitCommitHorizontal />}
            title="No commit selected"
            description="Pick a commit in the graph to see its message and files."
          />
        </InspectorShell>
      );
  }
}
