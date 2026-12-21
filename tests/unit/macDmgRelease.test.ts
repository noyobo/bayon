import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const workflow = Bun.YAML.parse(read('.github/workflows/release.yml')) as {
  on: Record<string, unknown>;
  jobs: { release: { steps: { run?: string }[] } };
};
const commands = workflow.jobs.release.steps.map((step) => step.run ?? '').join('\n');

describe('manual DMG release', () => {
  it('publishes the selected commit as a pre-release without replacing Latest', () => {
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
    expect(commands).toContain('--target "$GITHUB_SHA"');
    expect(commands).toContain('--prerelease --latest=false');
    expect(commands).toContain('--target universal-apple-darwin');
    expect(commands).toContain('hdiutil verify "$DMG"');
    expect(commands).toContain('"$DMG.sha256"');
  });

  it('shares one Beijing-time build label between the asset and the status bar', () => {
    expect(commands).toContain("TZ=Asia/Shanghai date '+%y.%m%d.%H%M'");
    expect(commands).toContain('version="${stamp}(${GITHUB_SHA:0:8})"');
    expect(commands).toContain('$DMG#Bayon-$BAYON_BUILD_VERSION.dmg');
    expect(read('apps/desktop/rspack.config.js')).toContain('process.env.BAYON_BUILD_VERSION');
    expect(read('apps/desktop/src/components/StatusBar.tsx')).toContain('__BUILD_VERSION__ ||');
  });
});
