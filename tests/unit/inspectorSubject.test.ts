import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type InspectorSubject,
  sameSubject,
  showsWorkingCopy,
  subjectForSelection,
  subjectOid,
} from '../../apps/desktop/src/features/ui/inspectorSubject';

const root = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const never = () => false;
const always = () => true;

describe('what an empty selection means (#135)', () => {
  const cases: [Parameters<typeof showsWorkingCopy>[0], boolean][] = [
    [{ surface: 'changes' }, true],
    [{ surface: 'history' }, false],
  ];

  for (const [where, expected] of cases) {
    it(`${where.surface} -> ${expected}`, () => {
      expect(showsWorkingCopy(where)).toBe(expected);
    });
  }

  it('Changes is the working copy even when the tree is clean', () => {
    const where = { surface: 'changes' } as const;
    expect(subjectForSelection(null, where, never)).toEqual({ kind: 'workingCopy' });
  });

  it('History has no working-copy stand-in, so an empty selection is nothing', () => {
    const where = { surface: 'history' } as const;
    expect(subjectForSelection(null, where, never)).toEqual({ kind: 'none' });
  });

  it('a selected oid is a commit, or a stash when the store knows it as one', () => {
    const where = { surface: 'history' } as const;
    expect(subjectForSelection('abc', where, never)).toEqual({ kind: 'commit', oid: 'abc' });
    expect(subjectForSelection('abc', where, always)).toEqual({ kind: 'stash', oid: 'abc' });
  });

  it('reads the oid off the two kinds that carry one', () => {
    expect(subjectOid({ kind: 'commit', oid: 'abc' })).toBe('abc');
    expect(subjectOid({ kind: 'stash', oid: 'abc' })).toBe('abc');
    expect(subjectOid({ kind: 'workingCopy' })).toBeNull();
    expect(subjectOid({ kind: 'none' })).toBeNull();
  });

  it('compares by value, since the trail builds a fresh object per step', () => {
    const commit: InspectorSubject = { kind: 'commit', oid: 'abc' };
    expect(sameSubject(commit, { kind: 'commit', oid: 'abc' })).toBe(true);
    expect(sameSubject(commit, { kind: 'commit', oid: 'def' })).toBe(false);
    expect(sameSubject(commit, { kind: 'stash', oid: 'abc' })).toBe(false);
    expect(sameSubject({ kind: 'workingCopy' }, { kind: 'none' })).toBe(false);
    expect(sameSubject({ kind: 'none' }, { kind: 'none' })).toBe(true);
  });
});

describe('the subject is stored, and the layout composes panes by name (#135)', () => {
  it('keeps the subject on the store beside the highlight', () => {
    const store = read('apps/desktop/src/features/graph/store.ts');
    expect(store).toContain('inspectorSubject: InspectorSubject');
    expect(store).not.toContain('inspectorOid');
    expect(read('apps/desktop/src/features/graph/subjectFollow.ts')).toContain(
      'subjectForSelection(oid, subjectPlace(), isStashOid)',
    );
  });

  it('gives the boot path no selection rule of its own', () => {
    const store = read('apps/desktop/src/features/graph/store.ts');
    const boot = read('apps/desktop/src/app/bootFrame.ts');
    expect(store).toContain('export function seedGraphTip(path: string, tip: CommitInfo): void');
    expect(boot).toContain('seedGraphTip(path, tip);');
    expect(boot).not.toContain('tip.oid : null');
  });

  it('re-homes on the one predicate rather than a local layout check', () => {
    const store = read('apps/desktop/src/features/graph/store.ts');
    expect(store).toContain('!showsWorkingCopy(subjectPlace())');
    expect(store).not.toContain('stayOnChanges');
  });

  it('mounts the working copy by name in Preview Changes', () => {
    const layout = read('apps/desktop/src/features/ui/WorkspaceLayout.tsx');
    expect(layout).toContain('<WorkingCopyPane showHeader={false} />');
    // Only History routes through the subject; Changes mounts the working copy by name.
    expect(layout.match(/<Inspector \/>/g) ?? []).toHaveLength(1);
  });

  it('leaves Inspector a router with no fetching of its own', () => {
    const inspector = read('apps/desktop/src/features/inspector/Inspector.tsx');
    expect(inspector).toContain('switch (subject.kind)');
    expect(inspector).toContain('<WorkingCopyPane />');
    expect(inspector).toContain('<CommitPane key={subject.oid} subject={subject} />');
    expect(inspector).not.toContain('ipc.');
  });

  it('caps the message pane instead of overriding its classes', () => {
    const details = read('apps/desktop/src/features/inspector/CommitDetails.tsx');
    expect(details).toContain("maxSize={messageCollapsed ? '32px' : undefined}");
    expect(details).not.toContain('!max-h-8');
  });
});
