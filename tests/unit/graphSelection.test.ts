import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/graph/store.ts'),
  'utf8',
);

describe('graph initial selection', () => {
  it('selects the first commit only when the working tree is clean', () => {
    expect(source).toContain(
      'if (get().selectedOid === null && useRepo.getState().status?.files.length === 0) {\n          get().select(page.commits[0]?.oid ?? null);\n        }',
    );
  });
});
