import type { FileDiff } from '@bayon/core';
import { Button, PaneEmpty } from '@bayon/design-system';
import { FolderGit2 } from 'lucide-react';

const SUBPROJECT = /^Subproject commit ([0-9a-f]+)$/i;

/** Old and new gitlink SHAs from a `Subproject commit <oid>` diff. */
export function submoduleCommitEnds(diff: FileDiff | null): {
  oldOid: string | null;
  newOid: string | null;
} {
  let oldOid: string | null = null;
  let newOid: string | null = null;
  if (!diff) return { oldOid, newOid };
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      const match = SUBPROJECT.exec(line.content);
      if (!match) continue;
      if (line.kind === 'deletion') oldOid = match[1];
      else if (line.kind === 'addition') newOid = match[1];
    }
  }
  return { oldOid, newOid };
}

function shortOid(oid: string): string {
  return oid.slice(0, 7);
}

function submoduleDetail(pointerChanged: boolean, hasChanges: boolean): string {
  if (pointerChanged && hasChanges) {
    return 'The commit pointer changed, and there are uncommitted changes inside.';
  }
  if (pointerChanged) return 'The commit pointer changed.';
  if (hasChanges) return 'There are uncommitted changes inside.';
  return 'This folder is a submodule.';
}

export function SubmoduleDiff({
  diff,
  pointerChanged,
  hasChanges,
  url,
  onOpen,
}: {
  diff: FileDiff | null;
  pointerChanged: boolean;
  hasChanges: boolean;
  url: string | null;
  onOpen: () => void;
}) {
  const { oldOid, newOid } = submoduleCommitEnds(diff);
  return (
    <PaneEmpty
      icon={<FolderGit2 />}
      title="Submodule"
      description={submoduleDetail(pointerChanged, hasChanges)}
    >
      {oldOid || newOid ? (
        <div className="font-mono text-xs">
          {oldOid ? <p className="text-danger">{shortOid(oldOid)}</p> : null}
          {newOid ? <p className="text-success">{shortOid(newOid)}</p> : null}
        </div>
      ) : null}
      {url ? <p className="text-xs text-faint">{url}</p> : null}
      <Button size="sm" onClick={onOpen}>
        Open submodule
      </Button>
    </PaneEmpty>
  );
}
