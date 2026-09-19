import { afterEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { holdBootShell, logFirstPaint } from '../../apps/desktop/src/app/bootTheme';

describe('holdBootShell', () => {
  const originalSearch = window.location.search;

  afterEach(() => {
    window.history.replaceState({}, '', originalSearch || '/');
    document.getElementById('boot-shell')?.remove();
  });

  it('is true only for holdBootShell=1', () => {
    window.history.replaceState({}, '', '/?holdBootShell=1');
    expect(holdBootShell()).toBe(true);
    window.history.replaceState({}, '', '/?holdBootShell=0');
    expect(holdBootShell()).toBe(false);
    window.history.replaceState({}, '', '/');
    expect(holdBootShell()).toBe(false);
  });

  it('logFirstPaint keeps the shell when holdBootShell=1', () => {
    window.history.replaceState({}, '', '/?holdBootShell=1');
    const shell = document.createElement('div');
    shell.id = 'boot-shell';
    document.body.appendChild(shell);
    logFirstPaint('test');
    expect(document.getElementById('boot-shell')).toBe(shell);
  });

  it('index.html seeds a tip when holdBootShell=1 and no host stamp', () => {
    const html = readFileSync(join(import.meta.dir, '../../apps/desktop/index.html'), 'utf8');
    expect(html).toContain('holdBootShell=1');
    expect(html).toContain('Island skeleton preview');
  });
});
