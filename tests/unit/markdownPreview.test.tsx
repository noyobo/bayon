import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { DEMO_MARKDOWN_PATH } from '../../apps/desktop/src/core/demo';
import { MarkdownPreview } from '../../apps/desktop/src/features/file-view/MarkdownPreview';
import { useUi } from '../../apps/desktop/src/features/ui/store';

/**
 * The preview reads the demo file, so this renders what `bun run dev` renders:
 * GFM tables and task lists, a highlighted fenced block, and the source toggle.
 */
afterEach(() => {
  cleanup();
  useUi.setState({ fileView: null });
});

/** The pane reads the dock target, so the test has to open one. */
function openPreview() {
  useUi.setState({ fileView: { kind: 'preview', target: { path: DEMO_MARKDOWN_PATH } } });
}

describe('MarkdownPreview', () => {
  it('renders the document with GitHub-flavored blocks', async () => {
    openPreview();
    const view = render(<MarkdownPreview repoPath="/repo" file={DEMO_MARKDOWN_PATH} />);
    await waitFor(() => {
      expect(view.getByRole('heading', { level: 1 }).textContent).toBe('Architecture');
    });
    // A GFM table and a task list, both from remark-gfm.
    expect(view.getByRole('table')).toBeTruthy();
    expect(view.container.querySelectorAll('input[type="checkbox"]')).toHaveLength(3);
    // The fenced TypeScript block is highlighted, not plain text.
    expect(view.container.querySelector('.hljs-keyword')).toBeTruthy();
    // Raw HTML in the source would not survive; headings do, with an id for anchors.
    expect(view.container.querySelector('h2#boot-path')).toBeTruthy();
  });

  it('shows the source behind one toggle', async () => {
    openPreview();
    const view = render(<MarkdownPreview repoPath="/repo" file={DEMO_MARKDOWN_PATH} />);
    await waitFor(() => {
      expect(view.getByRole('heading', { level: 1 })).toBeTruthy();
    });
    fireEvent.click(view.getByRole('button', { name: 'Source' }));
    expect(view.container.textContent).toContain('# Architecture');
    expect(view.queryByRole('table')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Rendered' }));
    await waitFor(() => {
      expect(view.getByRole('table')).toBeTruthy();
    });
  });
});
