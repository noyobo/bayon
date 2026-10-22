import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { DEMO_UNAVAILABLE_AI_MODEL, demoCliRun } from '../../apps/desktop/src/core/demo';

const source = readFileSync(
  new URL('../../apps/desktop/src/features/commit/WorkingCopyPanel.tsx', import.meta.url),
  'utf8',
);

describe('commit AI controls', () => {
  it('keeps unavailable and empty-commit actions visible with connection guidance', () => {
    expect(source).not.toContain('showAi');
    expect(source).toContain('AI unavailable — test the connection in Settings → AI');
    expect(source.replace(/\s+/g, ' ')).toContain(
      '!aiReady || allowEmpty || reviewBusy || committing',
    );
    expect(source).not.toContain('aria-label="Open AI settings"');
    expect(source).not.toContain("openDialog('settings', 'ai')");
  });

  it('keeps the generation wand and length counter in the summary flex row', () => {
    const summaryRow = source.slice(
      source.indexOf('<EditableShell>'),
      source.indexOf('aria-label="Commit description"'),
    );
    expect(summaryRow).toContain('flex items-center gap-1 pr-1.5');
    expect(summaryRow).toContain('<WandSparkles');
    expect(summaryRow).not.toContain('absolute');
    expect(summaryRow).toContain('shrink-0 font-mono');
  });

  it('can reproduce an unavailable AI and recover through the demo CLI model override', () => {
    const failed = demoCliRun('ping', ['--model', DEMO_UNAVAILABLE_AI_MODEL]);
    expect(failed.status).toBe(1);
    expect(failed.stdout).toBe('');
    expect(failed.stderr).toContain('test the connection again');
    expect(demoCliRun('ping').status).toBe(0);
    expect(demoCliRun('commit message').stdout).toStartWith('feat:');
  });
});

describe('commit dialog AI generation', () => {
  const dialog = readFileSync(
    new URL('../../apps/desktop/src/features/commit/CommitBoxDialog.tsx', import.meta.url),
    'utf8',
  );

  it('offers the same wand and unavailable guidance without an extra settings button', () => {
    expect(dialog).toContain('<WandSparkles');
    expect(dialog).not.toContain('aria-label="Open AI settings"');
    expect(dialog).not.toContain("openDialog('settings', 'ai')");
    expect(dialog).toContain('AI unavailable — test the connection in Settings → AI');
    expect(dialog).toContain('ipc.commitSelectionPatch(path, selectionFiles)');
    expect(dialog).toContain('aiStyle.commit');
    expect(dialog).toContain('reword || allowEmpty');
  });

  it('discards late generation after closing or switching context and preserves manual edits', () => {
    expect(dialog).toContain('[open, path, reword?.oid]');
    expect(dialog).toContain('aiRunRef.current += 1');
    expect(dialog).toContain("(useCommitDraft.getState().drafts[path] ?? '') !== message");
    expect(dialog).toContain('setDraft(path, generated)');
    expect(dialog).toContain('if (aiBusy) return;');
  });
});
