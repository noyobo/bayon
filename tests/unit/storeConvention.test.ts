import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const src = join(__dirname, '../../apps/desktop/src');
const features = join(src, 'features');

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, acc);
    else acc.push(path);
  }
  return acc;
}

describe('Zustand store convention', () => {
  it('does not use *Store.ts filenames', () => {
    expect(walk(features).filter((path) => path.endsWith('Store.ts'))).toEqual([]);
  });

  it('does not subscribe to a whole ui/repo/graph store', () => {
    const hits: string[] = [];
    for (const file of walk(src)) {
      if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
      if (file.endsWith('/store.ts')) continue;
      const text = readFileSync(file, 'utf8');
      for (const hook of ['useUi()', 'useRepo()', 'useGraph()']) {
        if (text.includes(hook)) hits.push(`${file.slice(src.length + 1)}: ${hook}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('routes accountList through useAccounts', () => {
    const allowed = new Set([join(src, 'core/ipc.ts'), join(src, 'features/settings/accounts.ts')]);
    const hits: string[] = [];
    for (const file of walk(src)) {
      if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
      if (allowed.has(file)) continue;
      if (readFileSync(file, 'utf8').includes('accountList(')) {
        hits.push(file.slice(src.length + 1));
      }
    }
    expect(hits).toEqual([]);
  });
});
