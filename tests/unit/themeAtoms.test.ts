import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Atomic tokens are forbidden: color alpha, numeric opacity, the default radius scale, arbitrary radii.
 * Role utilities (`bg-list-selected`, `rounded-button`) are the paint path. Rule: AGENTS.md.
 */
const root = join(import.meta.dir, '../..');
const roots = ['apps/desktop/src', 'packages/design-system/src/components'];

const patterns: Array<{ name: string; re: RegExp; ceiling: number }> = [
  {
    name: 'color alpha',
    re: /\b(?:bg|text|border|ring|fill|stroke|outline|from|to|divide)-[a-zA-Z][\w-]*\/\d+/g,
    ceiling: 0,
  },
  {
    name: 'opacity step',
    re: /\bopacity-(?:5|10|15|20|25|30|40|50|60|70|75|80|90|95)\b/g,
    ceiling: 6,
  },
  {
    name: 'shared radius scale',
    re: /\brounded-(?:sm|md|lg|xl|2xl|3xl|full)\b/g,
    ceiling: 0,
  },
  {
    name: 'arbitrary radius',
    re: /\brounded-\[(?!var\(--)/g,
    ceiling: 3,
  },
];

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

function hits(re: RegExp): string[] {
  const found: string[] = [];
  for (const path of roots.flatMap((rel) => files(join(root, rel)))) {
    const text = readFileSync(path, 'utf8');
    const rel = path.slice(root.length + 1);
    for (const match of text.matchAll(re)) {
      const line = text.slice(0, match.index).split('\n').length;
      found.push(`${rel}:${line}: ${match[0]}`);
    }
  }
  return found;
}

describe('theme class atoms', () => {
  for (const { name, re, ceiling } of patterns) {
    it(`keeps ${name} at or under ${ceiling}`, () => {
      const found = hits(re);
      if (found.length > ceiling) {
        throw new Error(
          `${name} grew to ${found.length} (ceiling ${ceiling}). Add a token; do not raise the ceiling.\n${found.join('\n')}`,
        );
      }
      expect(found.length).toBeLessThanOrEqual(ceiling);
    });
  }

  it('states the rule where agents start', () => {
    const entry = readFileSync(join(root, 'AGENTS.md'), 'utf8');
    expect(entry).toContain('Forbidden: atomic tokens');
    expect(entry).toContain('rounded-md');
    expect(entry).toContain('themeAtoms.test.ts');
  });
});
