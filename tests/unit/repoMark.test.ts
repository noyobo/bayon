import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoGlow, repoMark } from '@bayon/core';

describe('repo mark', () => {
  it('takes the first letter of the first two hyphen or underscore segments', () => {
    expect(repoMark('mothra-framework').letters).toBe('MF');
    expect(repoMark('temple_ui').letters).toBe('TU');
    expect(repoMark('foo-bar-baz').letters).toBe('FB');
  });

  it('takes the first two characters of a single segment', () => {
    expect(repoMark('bayon').letters).toBe('BA');
    expect(repoMark('a').letters).toBe('A');
  });

  it('returns ? when the name is empty', () => {
    expect(repoMark('').letters).toBe('?');
    expect(repoMark('   ').letters).toBe('?');
    expect(repoMark('--').letters).toBe('?');
  });

  it('hashes the name onto graph lane 0–35 and stays stable', () => {
    const a = repoMark('bayon');
    const b = repoMark('bayon');
    const c = repoMark('temple-ui');
    expect(a.color).toBe(b.color);
    expect(a.color).toBeGreaterThanOrEqual(0);
    expect(a.color).toBeLessThan(36);
    expect(c.color).not.toBe(a.color);
  });

  it('spreads names that used to collapse onto one lane', () => {
    const colors = new Set(
      ['mothra-framework-v1', 'mothra-framework', 'bayon'].map((n) => repoMark(n).color),
    );
    expect(colors.size).toBe(3);
  });

  it('washes the window canvas with that lane', () => {
    const color = repoMark('bayon').color;
    const glow = repoGlow('bayon');
    expect(glow).toContain('at 0% 0%');
    expect(glow).toContain(`hsl(var(--graph-${color}) / 0.42)`);
    expect(glow).not.toContain('var(--accent)');
    expect(repoGlow('temple-ui')).not.toBe(glow);
  });
});

describe('repo glow wiring', () => {
  const pageSrc = readFileSync(
    join(import.meta.dir, '../../apps/desktop/src/features/repository/RepositoryPage.tsx'),
    'utf8',
  );
  const titleBarSrc = readFileSync(
    join(import.meta.dir, '../../apps/desktop/src/components/TitleBarOverlay.tsx'),
    'utf8',
  );
  const toolbarSrc = readFileSync(
    join(import.meta.dir, '../../apps/desktop/src/components/Toolbar.tsx'),
    'utf8',
  );

  it('keeps the wash in source and leaves it commented out', () => {
    expect(pageSrc).toContain('function RepoGlow');
    expect(pageSrc).toContain('repoGlow(name)');
    expect(pageSrc).toContain('{/* <RepoGlow name={repo.name} /> */}');
    expect(pageSrc).not.toMatch(/\n\s*<RepoGlow /);
    expect(titleBarSrc).not.toContain('repoGlow');
    expect(toolbarSrc).not.toContain('repoGlow');
  });
});
