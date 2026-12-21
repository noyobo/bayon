import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { updateLabel } from '../../apps/desktop/src/features/updater/updateLabel';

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
      steps: { run?: string; if?: string }[];
    }
  >;
};
const commands = Object.values(workflow.jobs)
  .flatMap((job) => job.steps.map((step) => step.run ?? ''))
  .join('\n');

describe('manual PKG release', () => {
  it('keeps previews off Latest and publishes the selected commit', () => {
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
    expect(commands).toContain('--target "$GITHUB_SHA"');
    expect(commands).toContain('--prerelease --latest=false');
    expect(commands).toContain('--target universal-apple-darwin');
    expect(commands).toContain('pkgutil --expand "$PKG"');
    expect(commands).toContain('SHA256SUMS');
  });

  it('ships version-bound updates for both Mac architectures only after notarization', () => {
    const { build, sign, release } = workflow.jobs;
    const steps = sign.steps.filter((step) => step.run?.includes('Bayon.app.tar.gz'));
    expect(steps).toHaveLength(2);
    for (const step of steps) expect(step.if).toBe("inputs.signing == 'notarized'");
    for (const job of [build, release]) {
      expect(JSON.stringify(job)).not.toContain('secrets.TAURI_SIGNING');
    }
    expect(commands).toContain('stapler validate stage/Bayon.app');
    expect(commands).toContain('signer sign --app-version "$APP_VERSION"');
    expect(commands).toContain('flags=(--latest)');
    expect(commands).toContain('Bayon.app.tar.gz.sig latest.json');
    for (const arch of ['darwin-aarch64', 'darwin-x86_64']) expect(commands).toContain(arch);
    const config = JSON.parse(read('apps/desktop/src-tauri/tauri.conf.json'));
    expect(config.plugins.updater.requireSignedVersion).toBe(true);
    expect(config.plugins.updater.endpoints).toEqual([
      'https://github.com/noyobo/bayon/releases/latest/download/latest.json',
    ]);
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

  it('verifies the signed installer and staples accepted submissions before publishing', () => {
    const sign = workflow.jobs.sign.steps.map((step) => step.run ?? '').join('\n');
    expect(sign).toContain('security list-keychains -d user -s "$keychain"');
    expect(sign).toContain('security delete-keychain');
    expect(sign).toContain('--options runtime --timestamp');
    expect(sign).not.toContain('--sign -');
    expect(sign).toContain('notarytool submit');
    expect(sign).toContain('Accepted');
    expect(sign).toContain('stapler validate');
    expect(sign).toContain('codesign --verify');
    expect(sign).toContain('pkgutil --check-signature Bayon.pkg');
    expect(sign).toContain('productbuild --distribution');
    expect(sign).toContain('stapler validate Bayon.pkg');
    expect(sign).toContain('spctl --assess --type install');
    expect(commands).not.toContain('hdiutil');
  });

  it('offers the bundled CLI by default without replacing existing commands', () => {
    const prepare = read('scripts/macos/prepare.sh');
    expect(prepare).toContain('id="cli" title="Bayon command line tool" start_selected="true"');
    expect(prepare).toContain('Contents/Resources/bayon-cli');
    const script = read('scripts/macos/cli/postinstall');
    expect(script).toContain('[ -e "$dest" ] || [ -L "$dest" ]');
    expect(script).toContain('/bin/ln -s /Applications/Bayon.app/Contents/Resources/bayon-cli');
    expect(script).not.toContain('ln -sf');
  });

  it('retains zero padding and the hash only for the matching version', () => {
    const label = '27.0105.0908(1234ddff)';
    expect(updateLabel('27.105.908', label)).toBe(label);
    expect(updateLabel('27.105.909', label)).toBe('27.105.909');
    expect(updateLabel('27.105.908', undefined)).toBe('27.105.908');
    expect(updateLabel('27.105.908', 'invalid')).toBe('27.105.908');
  });

  it('shares one Beijing-time build label between the asset and the status bar', () => {
    expect(commands).toContain("TZ=Asia/Shanghai date '+%y.%m%d.%H%M'");
    expect(commands).toContain('version="${stamp}(${GITHUB_SHA:0:8})"');
    expect(commands).toContain('$PKG#Bayon-$BAYON_BUILD_VERSION.pkg');
    expect(read('apps/desktop/rspack.config.js')).toContain('process.env.BAYON_BUILD_VERSION');
    expect(read('apps/desktop/src/components/StatusBar.tsx')).toContain('__BUILD_VERSION__ ||');
  });
});
