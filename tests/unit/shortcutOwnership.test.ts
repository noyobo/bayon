import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function frontendCombos(): string[] {
  const src = join(root, 'apps/desktop/src');
  const combos: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, name.name);
      if (name.isDirectory()) {
        walk(path);
        continue;
      }
      if (!name.name.endsWith('.ts') && !name.name.endsWith('.tsx')) continue;
      const text = readFileSync(path, 'utf8');
      for (const match of text.matchAll(/combo:\s*'([^']+)'/g)) {
        combos.push(match[1]!);
      }
    }
  };
  walk(src);
  return combos;
}

function menuAccelerators(): string[] {
  const menu = read('apps/desktop/src-tauri/src/menu.rs');
  return [...menu.matchAll(/Some\("([^"]+)"\)/g)].map((m) => m[1]!);
}

/** Expand CmdOrCtrl / mod into platform-specific modifier sets. */
function norms(combo: string, fromMenu: boolean): string[] {
  const parts = combo.split('+');
  const key = (parts.pop() ?? '').toLowerCase();
  const out: string[] = [];
  for (const plat of ['mac', 'win'] as const) {
    const mods: string[] = [];
    for (const part of parts) {
      const p = fromMenu ? part : part.toLowerCase();
      if (p === 'CmdOrCtrl' || p === 'mod') {
        mods.push(plat === 'mac' ? 'meta' : 'ctrl');
      } else if (p === 'Cmd' || p === 'meta') {
        mods.push('meta');
      } else if (p === 'Ctrl' || p === 'ctrl') {
        mods.push('ctrl');
      } else if (p === 'Alt' || p === 'alt') {
        mods.push('alt');
      } else if (p === 'Shift' || p === 'shift') {
        mods.push('shift');
      } else {
        mods.push(p.toLowerCase());
      }
    }
    out.push([...mods].sort().concat(key).join('+'));
  }
  return out;
}

describe('shortcut ownership', () => {
  it('does not bind native Control editing accelerators ahead of terminal input', () => {
    const menu = read('apps/desktop/src-tauri/src/menu.rs');
    expect(menu).toContain('if IS_MACOS { Some(accelerator) } else { None }');
    const repository = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    expect(repository).not.toContain('if (ui.terminalOpen) ui.toggleTerminal()');
    const edit = read('apps/desktop/src/features/diff/interaction/selectAllKey.ts');
    expect(edit).toContain('const cmd = editCommandForTarget(event, event.target)');
  });

  it('keeps native menu accelerators off combos the frontend already owns', () => {
    const front = new Set(frontendCombos().flatMap((c) => norms(c, false)));
    const collisions: string[] = [];
    for (const accel of menuAccelerators()) {
      for (const n of norms(accel, true)) {
        if (front.has(n)) collisions.push(`${accel} → ${n}`);
      }
    }
    expect(collisions).toEqual([]);
  });
});
