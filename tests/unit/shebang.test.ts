import { describe, expect, it } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, renderHook } from '@testing-library/react';
import {
  DEMO_SHEBANG_FILES,
  DEMO_SYNTAX_REPO_PATH,
  demoCommitSelectionDiff,
  demoFileText,
} from '@/core/demo';
import {
  diffHighlightLines,
  highlightedLineHtml,
  lineLanguage,
  prepareCommentStates,
} from '@/features/diff/render/diffShared';
import { useSettings } from '@/features/settings/store';
import { diffFileLanguages, languageOf } from '@/shared/highlight';
import { shebangLanguage } from '@/shared/shebang';
import { useFileLanguage } from '@/shared/useFileLanguage';

describe('shebang language detection', () => {
  for (const [header, expected] of [
    ['#!/usr/bin/env python3', 'python'],
    ['#!/usr/bin/python3.12 -u', 'python'],
    ['#!/opt/venv/bin/pypy3', 'python'],
    ['#! /bin/bash -eu', 'bash'],
    ['#!/bin/sh\r', 'bash'],
    ['#!/usr/bin/env -S node --no-warnings', 'javascript'],
    ['#!/usr/bin/env --split-string="node --no-warnings"', 'javascript'],
    ['#!/usr/bin/env -S "python3 -u"', 'python'],
    ['#!/usr/bin/env -i -u PYTHONPATH MODE=test python3 -u', 'python'],
    ['#!/usr/bin/env --unset=PYTHONPATH -- /opt/bin/python3', 'python'],
    ['#!/usr/bin/env ruby3.3', 'ruby'],
    ['#!/usr/bin/php8.3', 'php'],
  ]) {
    it(`recognizes ${header}`, () => {
      expect(shebangLanguage(header)).toBe(expected);
      expect(languageOf('scripts/tool', [], header)).toBe(expected);
    });
  }

  it('keeps user associations and known filenames ahead of header inference', () => {
    const header = '#!/usr/bin/env python3';
    expect(languageOf('tool', [{ pattern: 'tool', language: 'plaintext' }], header)).toBeNull();
    expect(languageOf('tool', [{ pattern: '*', language: 'ruby' }], header)).toBe('ruby');
    expect(languageOf('tool.js', [], header)).toBe('javascript');
    expect(languageOf('Dockerfile', [], header)).toBe('dockerfile');
    expect(languageOf('tool.unknown', [], header)).toBe('python');
    expect(languageOf('tool', [], null)).toBeNull();
  });

  it('does not infer from later lines, leading indentation, unknown interpreters or unsupported env flags', () => {
    for (const header of [
      '\n#!/usr/bin/env python3',
      ' #!/usr/bin/env python3',
      '\ufeff#!/usr/bin/env python3',
      '# python3',
      '#!/usr/bin/notpython3',
      '#!/usr/bin/env -u',
      '#!/usr/bin/env --unknown python3',
      '#!/usr/bin/env',
      '#!',
      `#!${' '.repeat(1024)}python3`,
    ])
      expect(shebangLanguage(header)).toBeNull();
    expect(shebangLanguage('#!/unknown\n#!/usr/bin/python3')).toBeNull();
  });

  it('updates full-file consumers when the first line or user override changes', () => {
    const original = useSettings.getState().fileAssociations;
    useSettings.getState().setFileAssociations([]);
    const hook = renderHook(({ first }) => useFileLanguage('scripts/tool', first), {
      initialProps: { first: '#!/usr/bin/env python3' },
    });
    try {
      expect(hook.result.current).toBe('python');
      hook.rerender({ first: '#!/usr/bin/env node' });
      expect(hook.result.current).toBe('javascript');
      act(() =>
        useSettings.getState().setFileAssociations([{ pattern: 'tool', language: 'plaintext' }]),
      );
      hook.rerender({ first: '#!/usr/bin/env python3' });
      expect(hook.result.current).toBeNull();
    } finally {
      hook.unmount();
      useSettings.getState().setFileAssociations(original);
    }
  });
});

describe('shebang in diff revisions', () => {
  it('uses the full-file header for demo hunks that start below line one in both paint paths', () => {
    for (const [path, text] of Object.entries(DEMO_SHEBANG_FILES)) {
      const diff = demoCommitSelectionDiff(DEMO_SYNTAX_REPO_PATH, path);
      expect(path.split('/').at(-1)).not.toContain('.');
      expect(diff.hunks[0].oldStart).toBe(3);
      expect(
        diff.hunks.flatMap((hunk) => hunk.lines).some((line) => line.content.startsWith('#!')),
      ).toBe(false);
      expect(demoFileText(path)).toBe(text);
      const sides = { newLines: text.split('\n') };
      const expected = path.endsWith('report') ? 'python' : 'javascript';
      const desktop = diffHighlightLines(diff, null, sides);
      expect(desktop.every((line) => line.language === expected)).toBe(true);
      prepareCommentStates(diff, null, sides);
      const line = diff.hunks[0].lines.find((line) => line.kind === 'addition')!;
      const html = highlightedLineHtml({
        text: line.content,
        language: lineLanguage(line, null),
        side: 'new',
        inComment: false,
        useWordDiff: false,
      });
      expect(html).toContain('hljs-');
      expect(diffFileLanguages(diff, null).size).toBe(0);
      const plaintext = [{ pattern: path.split('/').at(-1)!, language: 'plaintext' }];
      expect(
        diffHighlightLines(diff, null, sides, plaintext).every((line) => line.language === null),
      ).toBe(true);
      expect(prepareCommentStates(diff, null, sides, plaintext)).toBe(true);
      expect(lineLanguage(line, null)).toBeNull();
      expect(prepareCommentStates(diff, null, sides)).toBe(true);
      expect(lineLanguage(line, null)).toBe(expected);
    }
  });

  it('keeps old and new interpreters separate when the shebang changes', () => {
    const seed = demoCommitSelectionDiff(DEMO_SYNTAX_REPO_PATH, 'scripts/report');
    const diff: FileDiff = {
      ...seed,
      hunks: [
        {
          header: '@@ -1,2 +1,2 @@',
          oldStart: 1,
          oldLines: 2,
          newStart: 1,
          newLines: 2,
          lines: [
            { kind: 'deletion', oldLineNo: 1, newLineNo: null, content: '#!/usr/bin/env python3' },
            { kind: 'deletion', oldLineNo: 2, newLineNo: null, content: 'print("hello")' },
            { kind: 'addition', oldLineNo: null, newLineNo: 1, content: '#!/usr/bin/env node' },
            { kind: 'addition', oldLineNo: null, newLineNo: 2, content: 'console.log("hello");' },
          ],
        },
      ],
    };
    const painted = diffHighlightLines(diff, null, {
      newLines: ['#!/usr/bin/env node', 'console.log("hello");'],
    });
    expect(painted.map((line) => line.language)).toEqual([
      'python',
      'python',
      'javascript',
      'javascript',
    ]);
    diff.hunks[0].lines[2].content = '# no interpreter';
    expect(diffHighlightLines(diff, null).map((line) => line.language)).toEqual([
      'python',
      'python',
      null,
      null,
    ]);
  });

  it('uses each mixed working-copy hunk own file-side headers', () => {
    const seed = demoCommitSelectionDiff(DEMO_SYNTAX_REPO_PATH, 'scripts/report');
    const diff: FileDiff = { ...seed, hunks: seed.hunks.map((hunk) => ({ ...hunk })) };
    diff.hunks.push({ ...seed.hunks[0], lines: seed.hunks[0].lines.map((line) => ({ ...line })) });
    const sides = [
      { oldLines: ['#!/usr/bin/env python3'], newLines: ['#!/usr/bin/env python3'] },
      { oldLines: ['#!/bin/bash'], newLines: ['#!/usr/bin/env node'] },
    ];
    const result = diffFileLanguages(diff, null, sides);
    expect(result.get(diff.hunks[0].lines[1])).toBe('python');
    const second = diff.hunks[1].lines;
    expect(result.get(second.find((line) => line.kind === 'deletion')!)).toBe('bash');
    expect(result.get(second.find((line) => line.kind === 'addition')!)).toBe('javascript');
  });
});
