import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const workflow = Bun.YAML.parse(read('.github/workflows/release.yml')) as {
  on: { workflow_dispatch: { inputs: { signing: { default: string } } } };
  jobs: Record<
    string,
    {
      environment?: string;
      if?: string;
      permissions?: { contents?: string };
      steps: { run?: string }[];
    }
  >;
};
const commands = Object.values(workflow.jobs)
  .flatMap((job) => job.steps.map((step) => step.run ?? ''))
  .join('\n');

describe('manual DMG release', () => {
  it('publishes the selected commit as a pre-release without replacing Latest', () => {
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
    expect(commands).toContain('--target "$GITHUB_SHA"');
    expect(commands).toContain('--prerelease --latest=false');
    expect(commands).toContain('--target universal-apple-darwin');
    expect(commands).toContain('hdiutil verify "$DMG"');
    expect(commands).toContain('"$DMG.sha256"');
  });

  it('isolates signing credentials on main and only grants publication rights to release', () => {
    const { build, sign, release } = workflow.jobs;
    expect(workflow.on.workflow_dispatch.inputs.signing.default).toBe('notarized');
    expect(sign.environment).toBe('macos-signing');
    expect(sign.if).toContain("github.ref == 'refs/heads/main'");
    expect(JSON.stringify(sign)).not.toContain('actions/checkout');
    for (const job of [build, release]) {
      expect(job.environment).toBeUndefined();
      expect(JSON.stringify(job)).not.toContain('secrets.APPLE_');
    }
    expect(build.permissions?.contents).not.toBe('write');
    expect(sign.permissions?.contents).not.toBe('write');
    expect(release.permissions?.contents).toBe('write');
    expect(release.if).toContain("needs.sign.result == 'success'");
  });

  it('verifies the signed image and staples accepted submissions before publishing', () => {
    const sign = workflow.jobs.sign.steps.map((step) => step.run ?? '').join('\n');
    expect(sign).toContain('security list-keychains -d user -s "$keychain"');
    expect(sign).toContain('security delete-keychain');
    expect(sign).toContain('--options runtime --timestamp');
    expect(sign).not.toContain('--sign -');
    expect(sign).toContain('notarytool submit');
    expect(sign).toContain('Accepted');
    expect(sign).toContain('stapler validate');
    expect(sign).toContain('codesign --verify');
    expect(sign).toContain('hdiutil verify');
  });

  it('shares one Beijing-time build label between the asset and the status bar', () => {
    expect(commands).toContain("TZ=Asia/Shanghai date '+%y.%m%d.%H%M'");
    expect(commands).toContain('version="${stamp}(${GITHUB_SHA:0:8})"');
    expect(commands).toContain('$DMG#Bayon-$BAYON_BUILD_VERSION.dmg');
    expect(read('apps/desktop/rspack.config.js')).toContain('process.env.BAYON_BUILD_VERSION');
    expect(read('apps/desktop/src/components/StatusBar.tsx')).toContain('__BUILD_VERSION__ ||');
  });
});
