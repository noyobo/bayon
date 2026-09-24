import { describe, expect, it } from 'bun:test';
import {
  appendGitignoreRule,
  escapeGitignorePattern,
  gitignoreFileMenu,
  gitignoreFolderMenu,
  pathMatchesGitignorePattern,
} from '@bayon/core';

describe('gitignoreFileMenu', () => {
  it('offers the file, nearest folders, and the extension', () => {
    const menu = gitignoreFileMenu('logs/debug/app.log');
    expect(menu.enabled).toBe(true);
    expect(menu.file).toEqual({
      label: 'Ignore File (Add to .gitignore)',
      pattern: 'logs/debug/app.log',
    });
    expect(menu.folders.map((entry) => entry.label)).toEqual(['/logs/debug', '/logs']);
    expect(menu.extension).toEqual({
      label: 'Ignore All .log Files (Add to .gitignore)',
      pattern: '*.log',
    });
  });

  it('omits the folder submenu for a root file and the extension when there is none', () => {
    expect(gitignoreFileMenu('Makefile').folders).toEqual([]);
    expect(gitignoreFileMenu('Makefile').extension).toBeNull();
    expect(gitignoreFileMenu('.env').extension).toBeNull();
  });

  it('disables ignore when the path is .gitignore', () => {
    expect(gitignoreFileMenu('.gitignore').enabled).toBe(false);
    expect(gitignoreFileMenu('nested/.gitignore').enabled).toBe(false);
  });

  it('escapes metacharacters on file patterns, not on the extension glob', () => {
    const path = 'dir/[never]!gonna*give#you?_.up.log';
    const menu = gitignoreFileMenu(path);
    expect(menu.file.pattern).toBe(escapeGitignorePattern(path));
    expect(menu.file.pattern).toBe('dir/\\[never\\]\\!gonna\\*give\\#you\\?_.up.log');
    expect(menu.folders[0]?.pattern).toBe('/dir');
    expect(menu.extension?.pattern).toBe('*.log');
  });
});

describe('gitignoreFolderMenu', () => {
  it('ignores the directory itself, then its parents, and has no extension', () => {
    const menu = gitignoreFolderMenu('logs/debug');
    expect(menu.enabled).toBe(true);
    expect(menu.extension).toBeNull();
    expect(menu.folders.map((entry) => entry.label)).toEqual(['/logs/debug', '/logs']);
    expect(menu.folders[0]?.pattern).toBe('/logs/debug');
  });

  it('escapes metacharacters on the directory pattern', () => {
    expect(gitignoreFolderMenu('dir/[logs]').folders[0]?.pattern).toBe('/dir/\\[logs\\]');
  });
});

describe('appendGitignoreRule', () => {
  it('appends a line and skips a duplicate', () => {
    expect(appendGitignoreRule('', '*.log')).toBe('*.log\n');
    expect(appendGitignoreRule('node_modules', '*.log')).toBe('node_modules\n*.log\n');
    expect(appendGitignoreRule('*.log\n', '*.log')).toBe('*.log\n');
  });

  it('keeps CRLF when the file already uses it', () => {
    expect(appendGitignoreRule('node_modules\r\n', '*.log')).toBe('node_modules\r\n*.log\r\n');
  });
});

describe('pathMatchesGitignorePattern', () => {
  it('matches the three patterns the menu writes', () => {
    expect(pathMatchesGitignorePattern('logs/debug/app.log', 'logs/debug/app.log')).toBe(true);
    expect(pathMatchesGitignorePattern('logs/debug/other.log', 'logs/debug/app.log')).toBe(false);
    expect(pathMatchesGitignorePattern('logs/debug/app.log', '/logs/debug')).toBe(true);
    expect(pathMatchesGitignorePattern('logs/debugging/app.log', '/logs/debug')).toBe(false);
    expect(pathMatchesGitignorePattern('src/app.log', '*.log')).toBe(true);
    expect(pathMatchesGitignorePattern('src/app.logo', '*.log')).toBe(false);
  });
});
