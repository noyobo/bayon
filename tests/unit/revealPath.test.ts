import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('Windows reveal_path (#144)', () => {
  it('passes Explorer /select with backslashes via raw_arg', () => {
    const src = readFileSync(join(root, 'apps/desktop/src-tauri/src/commands.rs'), 'utf8');
    expect(src).toContain('path.replace(\'/\', "\\\\")');
    expect(src).toContain('CommandExt');
    expect(src).toContain('raw_arg(format!("/select,\\"');
  });
});
