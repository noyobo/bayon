import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { columnNeighbor } from '../../apps/desktop/src/features/ui/columnArrows';

const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');

describe('columnNeighbor', () => {
  const open = { multiDiff: false, dockOpen: true };
  const closed = { multiDiff: false, dockOpen: false };
  const multi = { multiDiff: true, dockOpen: true };

  it('jumps Changes between the working copy and the dock', () => {
    expect(columnNeighbor('changes', 'files', 'right', open)).toBe('dock');
    expect(columnNeighbor('changes', 'files', 'left', open)).toBeNull();
    expect(columnNeighbor('changes', 'files', 'right', closed)).toBeNull();
    expect(columnNeighbor('changes', 'dock', 'left', open)).toBe('files');
    expect(columnNeighbor('changes', 'dock', 'right', open)).toBeNull();
    expect(columnNeighbor('changes', 'graph', 'right', open)).toBeNull();
  });

  it('jumps History graph, commit files, then the dock', () => {
    expect(columnNeighbor('history', 'graph', 'right', open)).toBe('files');
    expect(columnNeighbor('history', 'graph', 'left', open)).toBeNull();
    expect(columnNeighbor('history', 'graph', 'right', closed)).toBe('files');
    expect(columnNeighbor('history', 'files', 'left', open)).toBe('graph');
    expect(columnNeighbor('history', 'files', 'right', open)).toBe('dock');
    expect(columnNeighbor('history', 'files', 'right', closed)).toBeNull();
    expect(columnNeighbor('history', 'dock', 'left', open)).toBe('files');
    expect(columnNeighbor('history', 'dock', 'right', open)).toBeNull();
  });

  it('skips commit files while MultiDiff owns that column', () => {
    expect(columnNeighbor('history', 'graph', 'right', multi)).toBe('dock');
    expect(columnNeighbor('history', 'dock', 'left', multi)).toBe('graph');
    expect(
      columnNeighbor('history', 'graph', 'right', { multiDiff: true, dockOpen: false }),
    ).toBeNull();
  });
});

describe('column arrow wiring', () => {
  it('lets a file list jump only after the outline leaves the key', () => {
    const tree = read('apps/desktop/src/components/FileTree.tsx');
    const list = read('apps/desktop/src/features/inspector/useInspectorFileList.ts');
    expect(tree).toContain(
      "if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') return false",
    );
    expect(list).toContain("result.op === 'eat'");
    expect(list).toContain("event.key === 'ArrowLeft' || event.key === 'ArrowRight'");
    expect(read('apps/desktop/src/features/graph/CommitGraph.tsx')).toContain(
      "takeColumnArrow(event, 'graph'",
    );
    expect(read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx')).toContain(
      "takeColumnArrow(e, 'files'",
    );
    expect(read('apps/desktop/src/features/inspector/CommitDetails.tsx')).toContain(
      "takeColumnArrow(e, 'files'",
    );
    expect(read('apps/desktop/src/features/ui/WorkspaceLayout.tsx')).toContain('takeDockLeft');
  });
});
