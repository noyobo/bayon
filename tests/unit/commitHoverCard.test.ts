import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Graph commit hover card', () => {
  it('wires CommitHoverTip on CommitRow and loads commitFiles for stats', () => {
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    const tip = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/CommitHoverCard.tsx'),
      'utf8',
    );
    expect(row).toContain('CommitHoverTip');
    expect(row).toContain('CommitHoverTipLazy');
    expect(row).toContain('hintDisabled');
    expect(tip).toContain('commitFiles');
    expect(tip).toContain("kind: 'commit'");
    expect(tip).toContain('Open on GitHub');
    expect(tip).toContain('disableHoverableContent={false}');
    expect(tip).not.toContain('@radix-ui/react-tooltip');
    expect(tip).toContain('@bayon/design-system');
    expect(tip).toContain('IssueText');
    expect(tip).toContain('issueNumbers(commit.summary, commit.body)');
    expect(tip).toContain('CommitBody');
    expect(tip).toContain('{refChips}');
    expect(tip).toContain('refChips={refChips}');
    expect(row).toContain('refChips={');
    expect(row).toContain('compact={false}');
    expect(tip).toContain('overflow-y-auto overscroll-contain');
    expect(tip).toContain('onWheel={(event) => event.stopPropagation()}');
    expect(tip).toMatch(
      /onContextMenu=\{\(e\) => \{\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);/,
    );
    expect(tip).toContain('whitespace-nowrap font-mono text-[11px]');
    expect(tip).toContain('flex select-text flex-col gap-2 px-3 pt-3 pb-2');
    expect(tip).toContain('select-text font-mono');
    const body = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/components/CommitBody.tsx'),
      'utf8',
    );
    expect(body).toContain('match(/^\\s*-\\s+(.*)$/)');
    expect(body).toContain('Tag');
    expect(body).toContain('size-2.5');
    const details = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    expect(details).toContain('<CommitBody text={commit.body}');
    expect(details).toContain("split('\\n').length > 6 ? 'flex-1' : 'shrink-0'");
  });

  it('seeds empty, short, and long bodies on nearby demo commits', () => {
    const demo = readFileSync(join(import.meta.dir, '../../apps/desktop/src/core/demo.ts'), 'utf8');
    expect(demo).toContain('DEMO_EMPTY_INDEX = 4');
    expect(demo).toContain('DEMO_SHORT_BODY');
    expect(demo).toContain('DEMO_RELEASE_BODY');
    expect(demo).toContain('i === DEMO_EMPTY_INDEX');
    expect(demo).toContain('i === DEMO_SHORT_INDEX');
    expect(demo).toContain('DEMO_RELEASE_INDEX = 2');
    expect(demo).toContain('chore(release): publish');
    expect(demo).toContain('@tuya-miniapp/tyml-compiler@2.0.4');
  });
});
