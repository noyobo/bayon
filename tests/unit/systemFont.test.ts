import { describe, expect, it } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const globals = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/app/globals.css'),
  'utf8',
);
const main = readFileSync(join(import.meta.dir, '../../apps/desktop/src/main.tsx'), 'utf8');
const font = join(import.meta.dir, '../../apps/desktop/src/fonts/InterVariable.woff2');

describe('Inter ss02 (#73)', () => {
  it('self-hosts full InterVariable and enables ss02', () => {
    expect(existsSync(font)).toBe(true);
    expect(globals).toContain('../fonts/InterVariable.woff2');
    expect(globals).toContain('"ss02" 1');
    expect(main).not.toContain('@fontsource-variable/inter');
  });

  it('re-applies ss02 on .font-sans so pre/code Preflight cannot strip it', () => {
    expect(globals).toMatch(/\.font-sans\s*\{[^}]*"ss02" 1/s);
  });
});
