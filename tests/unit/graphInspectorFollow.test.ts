import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('Graph inspector follows the commit cursor after idle', () => {
  it('moves the Graph highlight immediately and trails Inspector on keyboard idle', () => {
    const store = read('apps/desktop/src/features/graph/store.ts');
    const graph = read('apps/desktop/src/features/graph/CommitGraph.tsx');
    const inspector = read('apps/desktop/src/features/inspector/Inspector.tsx');
    const row = read('apps/desktop/src/features/graph/GraphRow.tsx');

    expect(store).toContain('inspectorSubject: InspectorSubject');
    expect(store).toContain('select: (oid: string | null, mode?: FileViewFollowMode) => void');
    expect(store).toContain('select: follow.select');
    expect(store).toContain('setSelection: follow.setSelection');
    expect(store).toContain('flushInspector: follow.flushInspector');
    const follow = read('apps/desktop/src/features/graph/subjectFollow.ts');
    expect(follow).toContain('createSubjectFollowActions');
    expect(follow).toContain('trailInspector');
    expect(follow).toContain('syncMultiDiffForSelection');
    expect(graph).toContain('g.select(next.oid, fileViewFollowMode(further != null))');
    expect(graph).toContain("useGraph.getState().setSelection(selectedOid, selectedOids, 'now')");
    expect(graph).not.toContain('useGraph.setState({ selectedOid');
    expect(inspector).toContain('const subject = useGraph((s) => s.inspectorSubject)');
    expect(inspector).not.toContain('const selectedOid = useGraph((s) => s.selectedOid)');
    expect(row).not.toContain('transition-colors');
  });
});
