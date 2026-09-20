import { PaneEmpty } from '@angkorgit/design-system';
import { GitCommitHorizontal } from 'lucide-react';
import { useEffect } from 'react';
import { useGraph } from '@/features/graph/store';
import { subjectOid } from '@/features/ui/inspectorSubject';
import { useUi } from '@/features/ui/store';
import { followFileSubject } from '@/features/ui/workspace';
import { CommitPane } from './CommitPane';
import { InspectorShell } from './InspectorShell';
import { WorkingCopyPane } from './WorkingCopyPane';

/**
 * Routes the Inspector column on the explicit subject (ADR-0025). Preview Changes
 * mounts `WorkingCopyPane` directly from the layout, so it never reaches this switch.
 */
export function Inspector() {
  const subject = useGraph((s) => s.inspectorSubject);
  const oid = subjectOid(subject);

  useEffect(() => {
    // Left a commit: Blame / File history keep the path, a Diff closes (ADR-0008).
    if (oid !== null) return;
    const { fileView, closeCenterDiff, openCenterDiff } = useUi.getState();
    const follow = followFileSubject(fileView, null);
    if (follow.action === 'close') closeCenterDiff();
    else if (follow.action === 'update') openCenterDiff({ path: follow.path, oid: follow.oid });
  }, [oid]);

  switch (subject.kind) {
    case 'workingCopy':
      return <WorkingCopyPane />;
    case 'commit':
    case 'stash':
      return <CommitPane key={subject.oid} subject={subject} />;
    case 'none':
      return (
        <InspectorShell>
          <PaneEmpty
            icon={<GitCommitHorizontal />}
            title="No commit selected"
            description="Pick a commit in the graph to see its message and files."
          />
        </InspectorShell>
      );
  }
}
