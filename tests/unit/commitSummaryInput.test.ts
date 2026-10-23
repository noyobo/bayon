import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8');
}

function field(source: string, tag: 'input' | 'Textarea', label: string): string {
  const match = source.match(new RegExp(`<${tag}\\b[\\s\\S]*?aria-label="${label}"[\\s\\S]*?/>`));
  if (!match) throw new Error(`no <${tag}> with aria-label="${label}"`);
  return match[0];
}

const COMMIT_BOXES = [
  'apps/desktop/src/features/commit/WorkingCopyPanel.tsx',
  'apps/desktop/src/features/commit/CommitBoxDialog.tsx',
];

describe('commit box summary input', () => {
  it('turns off capitalization on every commit summary field', () => {
    for (const rel of COMMIT_BOXES) {
      const summary = field(read(rel), 'input', 'Commit summary');
      expect(summary).toContain('autoComplete="off"');
      expect(summary).toContain('autoCorrect="off"');
      expect(summary).toContain('autoCapitalize="off"');
    }
  });

  it('keeps spell checking on both commit fields', () => {
    for (const rel of COMMIT_BOXES) {
      const source = read(rel);
      for (const [tag, label] of [
        ['input', 'Commit summary'],
        ['Textarea', 'Commit description'],
      ] as const) {
        const node = field(source, tag, label);
        expect(node).toContain('spellCheck');
        expect(node).not.toContain('spellCheck={false}');
      }
    }
  });
});
