import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { demoFileBlame, demoFileDiff } from '@/core/demo';
import { flattenSplitDiff } from '@/features/diff/model/flatDiff';
import { INLINE_MARKER_WIDTH } from '@/features/diff/render/diffShared';
import { useUi } from '@/features/ui/store';
import { codeWhitespaceHtml } from '@/shared/codeWhitespace';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('visible code whitespace', () => {
  it('preserves tabs, spaces, escaped source and syntax / word highlight boundaries', () => {
    const html =
      '\t  <span class="hljs-keyword">const</span> x<span class="bg-diff-word-add"> = </span>&lt;Tag /&gt;  ';
    const marked = codeWhitespaceHtml(html);
    expect(textOf(marked)).toBe(textOf(html));
    expect(marked).toContain('<span class="code-tab">\t</span>');
    expect(marked).toContain('<span class="code-space"> </span>');
    expect(marked).toContain('<span class="hljs-keyword">const</span>');
    expect(marked).toContain('<span class="bg-diff-word-add">');
    expect(marked).toContain('&lt;Tag');
    expect(marked).not.toContain('·');
    expect(marked).not.toContain('→');
  });

  it('keeps actual empty lines empty and preserves whitespace-only lines', () => {
    expect(codeWhitespaceHtml('')).toBe('');
    expect(textOf(codeWhitespaceHtml(' \t  '))).toBe(' \t  ');
  });

  it('turns markers off without changing HTML or whitespace comparison', () => {
    const html = '\t  <span class="hljs-string">"a b"</span>  ';
    expect(codeWhitespaceHtml(html, false)).toBe(html);
    const previous = useUi.getState();
    try {
      useUi.setState({ showWhitespace: true, ignoreWhitespace: true });
      useUi.getState().setShowWhitespace(false);
      expect(useUi.getState().showWhitespace).toBe(false);
      expect(useUi.getState().ignoreWhitespace).toBe(true);
      expect(codeWhitespaceHtml(html, useUi.getState().showWhitespace)).toBe(html);
    } finally {
      useUi.setState({
        showWhitespace: previous.showWhitespace,
        ignoreWhitespace: previous.ignoreWhitespace,
      });
    }
    const options = read('apps/desktop/src/features/diff/DiffOptionsToolbar.tsx');
    expect(options).toContain('checked={showWhitespace}');
    expect(options).toContain('setShowWhitespace(v === true)');
    expect(read('apps/desktop/src/features/ui/store.ts')).toContain(
      'showWhitespace: state.showWhitespace',
    );
  });

  it('reserves the same compact inline marker width for painting and wrapping', () => {
    const source = read('apps/desktop/src/features/diff/render/diffShared.tsx');
    expect(source).toContain("before:content-['+']");
    expect(source).toContain("before:content-['−']");
    expect(INLINE_MARKER_WIDTH).toBe(12);
    expect(read('packages/design-system/src/tokens/diff.css')).toContain(
      `--diff-marker-width: ${INLINE_MARKER_WIDTH}px`,
    );
    expect(read('apps/desktop/src/features/diff/render/VirtualDiff.tsx')).toContain(
      'viewW - INLINE_MARKER_WIDTH',
    );
  });

  it('decorates code before the truncation hint and uses the same paint in blame and conflict', () => {
    const diff = read('apps/desktop/src/features/diff/render/diffShared.tsx');
    expect(diff).toContain('codeWhitespaceHtml(');
    const decoration = diff.indexOf('codeWhitespaceHtml(', diff.indexOf('const html ='));
    const hint = diff.indexOf('(showHint\n');
    expect(decoration).toBeGreaterThan(-1);
    expect(hint).toBeGreaterThan(decoration);
    expect(read('apps/desktop/src/features/blame/BlamePanel.tsx')).toContain(
      'codeWhitespaceHtml(body, showWhitespace)',
    );
    expect(read('apps/desktop/src/features/conflicts/ConflictResolver.tsx')).toContain(
      'codeWhitespaceHtml(html, showWhitespace)',
    );
    const css = read('packages/design-system/src/tokens/syntax.css');
    expect(css).toContain('content: "·" / "";');
    expect(css).toContain('content: "→" / "";');
    expect(css).toContain('user-select: none');
  });

  it('hatches missing split code rows without treating a real blank line as missing', () => {
    const src = read('apps/desktop/src/features/diff/render/VirtualDiff.tsx');
    expect(src).toContain(
      "if (!line) return gutter ? 'bg-diff-blank' : 'bg-diff-blank diff-empty'",
    );
    expect(src).toContain('backgroundPositionY: -item.start');
    const diffCss = read('packages/design-system/src/tokens/diff.css');
    expect(diffCss).toContain(
      'background-size: var(--diff-empty-stripe-tile) var(--diff-empty-stripe-tile)',
    );
    const rows = flattenSplitDiff(demoFileDiff).filter((row) => row.kind === 'pair');
    expect(rows.some((row) => row.left === null || row.right === null)).toBe(true);
    expect(rows.some((row, index) => row.left === null && rows[index + 1]?.left === null)).toBe(
      true,
    );
    expect(rows.some((row) => row.left?.content === '' && row.right?.content === '')).toBe(true);
    const contents = demoFileDiff.hunks.flatMap((hunk) => hunk.lines.map((line) => line.content));
    expect(contents.some((line) => line.startsWith('\t  '))).toBe(true);
    expect(contents.some((line) => line.startsWith('  '))).toBe(true);
    expect(demoFileBlame(demoFileDiff.path).lines.some((line) => line.startsWith('\t  '))).toBe(
      true,
    );
  });
});
