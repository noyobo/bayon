import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { issueHref, issueNumbers, splitIssueRefs, stripTrailingIssueParens } from '@angkorgit/core';
import { expectOrder } from '../sourceOrder';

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
      'https://gitea.example.com/owner/repo/-/issues/64',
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
    expect(graph).toContain('issues={issueNumbers(commit.summary, commit.body)}');
    expect(history).toContain('IssueChips');
    expect(history).toContain('stripTrailingIssueParens');
    expect(history).toContain('issues={issueNumbers(commit.summary, commit.body)}');
  });
});

describe('issue link routing', () => {
  it('opens plain clicks in Browser view and keeps modified clicks external', () => {
    const source = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/components/IssueText.tsx'),
      'utf8',
    );
    expect(source).toContain('event.metaKey || event.ctrlKey');
    expect(source).toContain('useUi.getState().openBrowserView({ tabs, activeUrl: href })');
    expect(source).toContain('issues ?? issueNumbers(text)');
    expect(source).toContain('event.preventDefault()');
    expect(source).toContain('event.stopPropagation()');
  });

  it('renders commit issue tabs in an isolated Browser view in the file-view dock', () => {
    const workspace = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/ui/WorkspaceLayout.tsx'),
      'utf8',
    );
    const browser = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/forge/BrowserView.tsx'),
      'utf8',
    );
    expectOrder(workspace, 'if (browserView)', '<BrowserView target={browserView} />');
    expect(browser).toContain('<TabStrip');
    expect(browser).toContain('items={target.tabs.map');
    expect(browser).toContain('onClose={closeTab}');
    expect(browser).toContain('aria-label="Browser view"');
    expect(browser).toContain('aria-label="Open in external browser"');
    expect(browser).toContain('aria-label="Close Browser view"');
    expect(browser).toContain('aria-label="Copy error"');
    expect(browser).toContain('select-text whitespace-pre-wrap');
    expect(browser).toContain("listen('browser-view-load-started'");
    expect(browser).toContain("listen('browser-view-load-finished'");
    expect(browser).toContain('role="status"');
    expect(browser).toContain('Waiting for the remote page');

    const details = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    expect(details).toContain('issueNumbers(commit.summary, commit.body)');
    expect(details).toContain('issues={commitIssues}');

    const hover = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/CommitHoverCard.tsx'),
      'utf8',
    );
    expect(hover).toContain('IssueText');
    expect(hover).toContain('issueNumbers(commit.summary, commit.body)');
    expect(hover).toContain('issues={issues}');

    const capability = JSON.parse(
      readFileSync(
        join(import.meta.dir, '../../apps/desktop/src-tauri/capabilities/default.json'),
        'utf8',
      ),
    ) as { webviews?: string[]; windows?: string[]; permissions: string[] };
    expect(capability.webviews).toEqual(['main']);
    expect(capability.windows).toBeUndefined();
    expect(capability.permissions).not.toContain('core:webview:allow-create-webview');

    const commands = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src-tauri/src/commands.rs'),
      'utf8',
    );
    expect(commands).toContain('window.location.href = "angkorgit://browser-view/close"');
    expect(commands).toContain('event_app.emit("browser-view-escape", ())');
    expect(commands).toContain('load_app.emit("browser-view-load-started", ())');
    expect(commands).toContain('load_app.emit("browser-view-load-finished", ())');
  });
});
