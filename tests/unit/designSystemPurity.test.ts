import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../packages/design-system/src');

const sources = readdirSync(root, { recursive: true })
  .map(String)
  .filter((name) => name.endsWith('.ts') || name.endsWith('.tsx'));

describe('design system stays props-driven', () => {
  it('reads no store and nothing app-internal', () => {
    // Guard the walk itself: an empty list would make the loop below vacuous.
    expect(sources.length).toBeGreaterThan(10);

    // A primitive that reads a store knows which screen it is on. That coupling is
    // what ADR-0025 traced #135 back to, so the boundary is enforced, not assumed.
    const offenders = sources.filter((name) => {
      const source = readFileSync(join(root, name), 'utf8');
      return source.includes('zustand') || source.includes("from '@/");
    });
    expect(offenders).toEqual([]);
  });
});
