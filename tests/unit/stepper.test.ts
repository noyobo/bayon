import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const stepper = read('packages/design-system/src/components/Stepper.tsx');
const CALLERS = [
  'apps/desktop/src/features/diff/DiffPanel.tsx',
  'apps/desktop/src/features/diff/MultiDiffPanel.tsx',
  'apps/desktop/src/features/conflicts/ConflictResolver.tsx',
  'apps/desktop/src/features/graph/GraphFindBar.tsx',
] as const;

describe('Stepper', () => {
  it('derives the readout and both button labels from one noun', () => {
    expect(stepper).toContain("`${noun} ${position} of ${count}${truncated ? '+' : ''}`");
    expect(stepper).toContain('aria-label={`Previous ${noun.toLowerCase()}`}');
    expect(stepper).toContain('aria-label={`Next ${noun.toLowerCase()}`}');
    // A bare span with an aria-label is ignored; the pill has to be a group to be announced.
    expect(stepper).toContain('role="group"');
  });

  it('only disables the ends when the caller does not wrap', () => {
    expect(stepper).toContain(
      'const atStart = canPrevious === undefined ? !wrap && index <= 0 : !canPrevious',
    );
    expect(stepper).toContain(
      'const atEnd = canNext === undefined ? !wrap && index >= count - 1 : !canNext',
    );
  });

  it('is the single shape every stepping control uses', () => {
    for (const rel of CALLERS) {
      const src = read(rel);
      expect(src).toContain('<Stepper');
      // No call site keeps its own pill, chevrons, or "N of M" readout.
      expect(src).not.toContain('rounded-md border border-border-subtle bg-surface-raised px-1');
      expect(src).not.toMatch(/aria-label="(Previous|Next) (file|conflict|match)"/);
    }
  });

  it('keeps the [ and ] hints on both file toolbars, from one helper', () => {
    const shared = read('apps/desktop/src/features/diff/render/diffShared.tsx');
    expect(shared).toContain('export function fileStepHints');
    expect(shared).toContain('<Kbd>[</Kbd>');
    expect(shared).toContain('<Kbd>]</Kbd>');
    expect(shared).toContain("'At the first file'");
    for (const rel of CALLERS.slice(0, 2)) {
      expect(read(rel)).toContain('{...fileStepHints(');
    }
  });

  it('walks conflicts and matches on the vertical axis', () => {
    expect(read(CALLERS[2])).toContain('axis="y"');
    expect(read(CALLERS[3])).toContain('axis="y"');
    expect(read(CALLERS[3])).toContain('truncated={find.truncated}');
  });

  it('anchors the file stepper on the right so chrome growth never shoves it', () => {
    // Variable left chrome (long path, 9→10) must not walk the chevrons.
    expect(stepper).toContain('minWidth: `${String(count).length}ch`');
    for (const rel of CALLERS.slice(0, 3)) {
      expect(read(rel)).toContain('ml-auto flex items-center gap-2');
    }
  });
});

describe('conflict overlay', () => {
  const src = read('apps/desktop/src/features/conflicts/ConflictResolver.tsx');

  it('does not fade in, because switching files remounts it', () => {
    // RepositoryPage keys the overlay on the path to reset per-file state, so a mount
    // animation replayed on every step through the files.
    expect(src).not.toContain('motion.div');
    expect(src).not.toContain('initial={{ opacity: 0 }}');
    expect(src).not.toContain('ReducedMotion');
    expect(read('apps/desktop/src/features/repository/RepositoryPage.tsx')).toContain(
      '<ConflictResolver key={conflictFile}',
    );
  });
});
