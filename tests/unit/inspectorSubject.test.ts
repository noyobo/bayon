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
  /** layout x surface x dirty — all eight, so no reader has to guess a ninth. */
  const cases: [Parameters<typeof showsWorkingCopy>[0], boolean][] = [
    [{ layout: 'standard', surface: 'changes', dirty: true }, true],
    [{ layout: 'standard', surface: 'changes', dirty: false }, false],
    [{ layout: 'standard', surface: 'history', dirty: true }, true],
    [{ layout: 'standard', surface: 'history', dirty: false }, false],
    [{ layout: 'preview', surface: 'changes', dirty: true }, true],
    [{ layout: 'preview', surface: 'changes', dirty: false }, true],
    [{ layout: 'preview', surface: 'history', dirty: true }, false],
    [{ layout: 'preview', surface: 'history', dirty: false }, false],
  ];

  for (const [where, expected] of cases) {
    it(`${where.layout}/${where.surface}/${where.dirty ? 'dirty' : 'clean'} -> ${expected}`, () => {
      expect(showsWorkingCopy(where)).toBe(expected);
    });
  }

  it('Preview Changes is the working copy even when clean — the boot-path bug', () => {
    const where = { layout: 'preview', surface: 'changes', dirty: false } as const;
    expect(subjectForSelection(null, where, never)).toEqual({ kind: 'workingCopy' });
  });

  it('Preview History has no WIP row, so an empty selection is nothing', () => {
    const where = { layout: 'preview', surface: 'history', dirty: true } as const;
    expect(subjectForSelection(null, where, never)).toEqual({ kind: 'none' });
  });

  it('Standard on a clean tree is nothing — the caller lands on HEAD', () => {
    const where = { layout: 'standard', surface: 'changes', dirty: false } as const;
    expect(subjectForSelection(null, where, never)).toEqual({ kind: 'none' });
  });

  it('a selected oid is a commit, or a stash when the store knows it as one', () => {
    const where = { layout: 'standard', surface: 'changes', dirty: true } as const;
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
    // Only History and Standard route through the subject; Changes cannot show a commit.
    expect(layout.match(/<Inspector \/>/g) ?? []).toHaveLength(2);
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
