import { issueHref, issueNumbers, splitIssueRefs, stripTrailingIssueParens } from '@angkorgit/core';
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('splitIssueRefs', () => {
  it('keeps plain text as one part', () => {
    expect(splitIssueRefs('feat: add worktrees')).toEqual([{ text: 'feat: add worktrees' }]);
    expect(splitIssueRefs('')).toEqual([{ text: '' }]);
  });

  it('splits conventional (#N) refs', () => {
    expect(splitIssueRefs('feat: compact the graph WIP row (#65)')).toEqual([
      { text: 'feat: compact the graph WIP row (' },
      { text: '#65', issue: 65 },
      { text: ')' },
    ]);
  });

  it('finds more than one ref', () => {
    expect(splitIssueRefs('Fixes #12 and #13')).toEqual([
      { text: 'Fixes ' },
      { text: '#12', issue: 12 },
      { text: ' and ' },
      { text: '#13', issue: 13 },
    ]);
  });

  it('does not treat hex colors or #0 as issues', () => {
    expect(splitIssueRefs('swatch #d97706')).toEqual([{ text: 'swatch #d97706' }]);
    expect(splitIssueRefs('see #0')).toEqual([{ text: 'see ' }, { text: '#0' }]);
  });
});

describe('issueHref', () => {
  it('is null without a usable remote', () => {
    expect(issueHref(null, 64)).toBeNull();
    expect(issueHref(undefined, 64)).toBeNull();
    expect(issueHref('', 64)).toBeNull();
    expect(issueHref('   ', 64)).toBeNull();
    expect(issueHref('/tmp/just-git-init', 64)).toBeNull();
  });

  it('builds a URL whenever the remote has a web host', () => {
    expect(issueHref('git@github.com:user/repo.git', 64)).toBe(
      'https://github.com/user/repo/issues/64',
    );
    expect(issueHref('https://gitea.example.com/owner/repo.git', 64)).toBe(
      'https://gitea.example.com/owner/repo/issues/64',
    );
    expect(issueHref('https://bitbucket.company.com/scm/proj/repo.git', 64)).toBe(
      'https://bitbucket.company.com/scm/proj/repo/issues/64',
    );
    expect(issueHref('git@github.com:user/repo.git', 0)).toBeNull();
  });
});

describe('issueNumbers', () => {
  it('dedupes across summary and body, first seen', () => {
    expect(issueNumbers('feat: foo (#68)', 'Closes #68. Fixes #12')).toEqual([68, 12]);
  });

  it('skips empty pieces', () => {
    expect(issueNumbers(null, '', undefined)).toEqual([]);
  });
});

describe('stripTrailingIssueParens', () => {
  it('drops conventional trailers', () => {
    expect(stripTrailingIssueParens('feat: edit remotes (#68)')).toBe('feat: edit remotes');
    expect(stripTrailingIssueParens('fix: two (#1) (#2)')).toBe('fix: two');
  });

  it('leaves mid-sentence refs', () => {
    expect(stripTrailingIssueParens('Fixes #12 and #13')).toBe('Fixes #12 and #13');
  });
});

describe('demo issue fixtures', () => {
  it('puts #N refs on HEAD, rotating subjects, and a body', () => {
    const demo = readFileSync(join(import.meta.dir, '../../apps/desktop/src/core/demo.ts'), 'utf8');
    expect(demo).toContain('feat: edit remotes and pick a remote (#68)');
    expect(demo).toContain('feat(graph): virtualize commit rows (#56)');
    expect(demo).toContain('Closes #67. Fixes #12 and #13.');
  });
});

describe('truncated rows pin issue chips', () => {
  it('graph and file history pin chips from summary and body', () => {
    const graph = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    const history = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/history/FileHistoryPanel.tsx'),
      'utf8',
    );
    expect(graph).toContain('IssueChips');
    expect(graph).toContain('stripTrailingIssueParens');
    expect(history).toContain('IssueChips');
    expect(history).toContain('stripTrailingIssueParens');
  });
});
