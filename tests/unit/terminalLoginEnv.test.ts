import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Dock-launched apps miss login-shell PATH/LANG. Capture once via `-ilc`, then
 * apply before every PTY spawn — paint (a terminal opens) ≠ capability (tools
 * on PATH actually resolve).
 */
describe('terminal login-shell env', () => {
  const src = readFileSync(
    join(import.meta.dir, '../../apps/desktop/src-tauri/src/terminal.rs'),
    'utf8',
  );

  it('captures the login shell once and applies it on every default spawn', () => {
    expect(src).toContain('["-ilc"');
    expect(src).toContain('fn apply_user_env(cmd: &mut CommandBuilder)');
    // default_shell must call apply before the PTY starts (non-Windows path).
    const apply = src.indexOf('fn apply_user_env');
    const defaultShell = src.indexOf('fn default_shell');
    const call = src.indexOf('apply_user_env(&mut cmd)', defaultShell);
    expect(apply).toBeGreaterThan(-1);
    expect(defaultShell).toBeGreaterThan(apply);
    expect(call).toBeGreaterThan(defaultShell);
  });
});
