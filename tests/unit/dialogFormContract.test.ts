import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8');
}

function collectDialogSources(): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, name.name);
      if (name.isDirectory()) {
        if (name.name === 'node_modules' || name.name === 'dist') continue;
        walk(path);
      } else if (
        name.name.endsWith('Dialog.tsx') ||
        name.name === 'confirm.tsx' ||
        name.name === 'profilePrompt.tsx' ||
        name.name === 'staleLocalsDialog.tsx' ||
        name.name === 'deleteBranchesDialog.tsx' ||
        name.name === 'branchSwitch.tsx'
      ) {
        files.push(path);
      }
    }
  };
  walk(join(root, 'apps/desktop/src'));
  return files;
}

/** Extract DialogFooter … </DialogFooter> blocks (non-greedy per file). */
function footerBlocks(source: string): string[] {
  const blocks: string[] = [];
  const re = /<DialogFooter\b[\s\S]*?<\/DialogFooter>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) blocks.push(match[0]!);
  return blocks;
}

describe('dialog form contract', () => {
  it('Button documents primary / secondary / tertiary / destructive roles', () => {
    const button = read('packages/design-system/src/components/Button.tsx');
    expect(button).toContain('**primary**');
    expect(button).toContain('**secondary**');
    expect(button).toContain('**tertiary**');
    expect(button).toContain('**destructive**');
    expect(button).toContain('primary:');
    expect(button).toContain('tertiary:');
    expect(button).toContain('destructive:');
    expect(button).toContain('choiceCardClass');
    expect(button).toContain('ChoiceCard');
    expect(button).not.toContain('outline:');
    expect(button).not.toContain('link:');
  });

  it('FormField and SettingCard Field share gap-field', () => {
    expect(read('packages/design-system/src/components/FormField.tsx')).toContain('gap-field');
    expect(read('apps/desktop/src/features/settings/SettingCard.tsx')).toContain('FormField');
  });

  it('prompt hosts use usePromptHost dismiss wiring', () => {
    expect(read('apps/desktop/src/components/createPromptStore.ts')).toContain('usePromptHost');
    for (const rel of [
      'apps/desktop/src/components/confirm.tsx',
      'apps/desktop/src/components/deleteBranchesDialog.tsx',
      'apps/desktop/src/components/profilePrompt.tsx',
      'apps/desktop/src/components/staleLocalsDialog.tsx',
      'apps/desktop/src/features/repository/branchSwitch.tsx',
    ]) {
      expect(read(rel), rel).toContain('usePromptHost');
    }
  });

  it('opts informational dialog text into native selection, including WebKit', () => {
    const dialog = read('packages/design-system/src/components/Dialog.tsx');
    for (const name of ['DialogTitle', 'DialogDescription', 'DialogBody']) {
      const start = dialog.indexOf(
        `export ${name === 'DialogBody' ? 'function' : 'const'} ${name}`,
      );
      const end = dialog.indexOf('export ', start + 7);
      expect(dialog.slice(start, end < 0 ? undefined : end)).toContain('data-select-scope');
    }
    const css = read('apps/desktop/src/app/globals.css');
    expect(css).toMatch(
      /\[data-select-scope\]\s*\{[^}]*-webkit-user-select: text;[^}]*user-select: text;/s,
    );
    expect(css).toMatch(
      /\[data-sonner-toast\] \[data-title\],[^}]*\[data-description\]\s*\{[^}]*-webkit-user-select: text;[^}]*user-select: text;/s,
    );
  });

  it('field-gap token exists for label stacks', () => {
    expect(read('packages/design-system/src/tokens/layout.css')).toContain('--field-gap:');
    expect(read('packages/design-system/src/theme.css')).toContain(
      '--spacing-field: var(--field-gap)',
    );
  });

  it('DialogFooter Cancel is never secondary; no outline variant left', () => {
    const paths = collectDialogSources();
    expect(paths.length).toBeGreaterThan(8);

    for (const abs of paths) {
      const source = readFileSync(abs, 'utf8');
      const rel = abs.slice(root.length + 1);

      expect(source, rel).not.toContain('variant="outline"');
      expect(source, rel).not.toContain("variant='outline'");

      for (const footer of footerBlocks(source)) {
        // Cancel / Not now / dismiss must not be secondary
        if (/Cancel|Not now|Cancelling/.test(footer)) {
          expect(footer, rel).not.toMatch(
            /variant="secondary"[^>]*>[\s\S]{0,40}(Cancel|Not now|Cancelling)/,
          );
          expect(footer, rel).not.toMatch(/(Cancel|Not now)[\s\S]{0,80}variant="secondary"/);
        }
        // Confirm path: ghost Cancel is expected when present
        if (footer.includes('Cancel')) {
          expect(footer, rel).toMatch(/variant="ghost"/);
        }
      }
    }
  });

  it('dialog-in scales in place and does not restack translate', () => {
    const preset = read('packages/design-system/src/theme.css');
    const dialog = preset.slice(
      preset.indexOf('@keyframes dialog-in'),
      preset.indexOf('@keyframes dialog-out'),
    );
    expect(dialog).toContain('scale: 0.97');
    expect(dialog).not.toContain('transform:');
    const shell = read('packages/design-system/src/components/Dialog.tsx');
    expect(shell).toContain('-translate-x-1/2 -translate-y-1/2');
    expect(shell).toContain('export const dialogMotionClass');
    expect(shell).toContain('data-[state=closed]:animate-dialog-out');
    expect(shell).toContain('export const dialogScrimClass');
    expect(shell).toContain('data-[state=closed]:animate-fade-out');
    expect(shell).toContain('className={dialogScrimClass}');
    expect(preset).toContain('--animate-dialog-out:');
  });

  it('Settings uses chrome=custom; CreatePr Cancel is ghost', () => {
    expect(read('apps/desktop/src/features/settings/SettingsDialog.tsx')).toContain(
      'chrome="custom"',
    );
    expect(read('apps/desktop/src/features/forge/CreatePrDialog.tsx')).toMatch(
      /DialogFooter[\s\S]*?variant="ghost"[\s\S]*?Cancel/,
    );
  });

  it('Create PR pushes an unpublished branch to the selected remote and keeps the form', () => {
    const src = read('apps/desktop/src/features/forge/CreatePrDialog.tsx');
    const push = src.slice(src.indexOf('const pushHead'), src.indexOf('const submit'));
    expect(push).toContain('remote: activeTargetName');
    expect(push).not.toContain('setTitle');
    expect(push).not.toContain('setBody');
    expect(src).toMatch(/notPushed && \([\s\S]*variant="secondary"[\s\S]*Push/);
  });
});
