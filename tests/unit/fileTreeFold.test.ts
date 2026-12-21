import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement, createRef, type MouseEvent, useState } from 'react';
import { FileListRow } from '../../apps/desktop/src/components/FileListRow';
import {
  FileTree,
  type FileTreeFold,
  type FileTreeHandle,
  fileHighlighted,
  INITIAL_FOLD,
  nextFold,
  outlineKey,
  outlineRows,
} from '../../apps/desktop/src/components/FileTree';
import { demoStatus } from '../../apps/desktop/src/core/demo';

afterEach(() => cleanup());

const files = [{ path: 'src/a.ts' }, { path: 'src/b.ts' }, { path: 'docs/readme.md' }];

function Harness() {
  const [fold, setFold] = useState<FileTreeFold>(INITIAL_FOLD);
  return createElement(
    'div',
    null,
    createElement(
      'button',
      {
        type: 'button',
        'aria-label': 'Collapse all folders',
        onClick: () => setFold((f) => nextFold(f, 'collapse')),
      },
      'Collapse',
    ),
    createElement(FileTree, {
      items: files,
      pathOf: (f: { path: string }) => f.path,
      fold,
      renderFile: (item: { path: string }) => createElement('div', { key: item.path }, item.path),
    }),
  );
}

describe('FileTree fold', () => {
  it('keeps sibling checkboxes aligned when a demo folder folds', () => {
    const items = demoStatus.files.filter((file) => file.path.startsWith('src/'));
    const { getByLabelText } = render(
      createElement(FileTree<(typeof items)[number]>, {
        items,
        pathOf: (file) => file.path,
        renderFolderLeading: () => createElement('input', { type: 'checkbox' }),
        renderFile: (file, depth) =>
          createElement(FileListRow, {
            key: file.path,
            path: file.path,
            treeDepth: depth,
            leading: createElement('input', { type: 'checkbox' }),
          }),
      }),
    );
    const core = getByLabelText('Collapse src/core');
    const branch = core.parentElement?.parentElement;
    const guide = ':scope > [data-tree-guide]';
    expect(branch?.querySelector(guide)?.getAttribute('aria-hidden')).toBe('true');
    expect(core.querySelectorAll('svg')).toHaveLength(1);
    fireEvent.click(core);
    expect(branch?.querySelector(guide)).toBeNull();
    const src = getByLabelText('Collapse src').parentElement?.parentElement;
    expect(src?.querySelector(guide)).toBeTruthy();
    const folder = getByLabelText('Expand src/core').parentElement;
    const file = getByLabelText('src/old-layout.tsx');
    expect(file.style.paddingLeft).not.toBe('');
    expect(file.style.paddingLeft).toBe(folder?.style.paddingLeft);
    expect(file.firstElementChild?.tagName).toBe('INPUT');
    expect(file.children[1].tagName).toBe('IMG');
    expect(getByLabelText('Expand src/core').querySelectorAll('svg')).toHaveLength(1);
  });

  it('pins expanded demo ancestors and follows the cursor across branches', () => {
    const items = demoStatus.files.filter((file) => file.path.startsWith('src/'));
    const tree = (folderCursor: string | null) =>
      createElement(FileTree<(typeof items)[number]>, {
        items,
        pathOf: (file) => file.path,
        fileKey: (file) => `commit:${file.path}`,
        activeFileKey: 'commit:src/features/graph/GraphCanvas.tsx',
        folderCursor,
        renderFile: (file) => createElement('div', { key: file.path }, file.path),
      });
    const view = render(tree(null));
    const active = () =>
      Array.from(view.container.querySelectorAll('[data-tree-guide][data-active]'), (guide) =>
        guide.getAttribute('data-tree-guide'),
      );
    expect(active()).toEqual(['src/features/graph', 'src/features', 'src']);
    const graph = view.getByLabelText('Collapse src/features/graph');
    expect(graph.parentElement?.getAttribute('data-tree-sticky')).toBe('2');
    view.rerender(tree('src/core'));
    expect(active()).toEqual(['src/core', 'src']);
    const header = graph.parentElement as HTMLElement;
    Object.defineProperty(header, 'offsetTop', { value: 50 });
    let scrolled = false;
    header.scrollIntoView = () => {
      scrolled = true;
    };
    fireEvent.click(graph);
    expect(scrolled).toBe(true);
    expect(
      view
        .getByLabelText('Expand src/features/graph')
        .parentElement?.hasAttribute('data-tree-sticky'),
    ).toBe(false);
    view.rerender(tree(null));
    expect(active()).toEqual(['src/features', 'src']);
  });

  it('offers Expand all when only hidden descendants remain expanded', () => {
    const states: boolean[] = [];
    const view = render(
      createElement(FileTree<{ path: string }>, {
        items: [{ path: 'src/a.ts' }, { path: 'src/lib/b.ts' }],
        pathOf,
        onFoldState: (state) => states.push(state.allCollapsed),
        renderFile: (item) => createElement('div', { key: item.path }, item.path),
      }),
    );
    fireEvent.click(view.getByRole('button', { name: 'Collapse src' }));
    expect(states.at(-1)).toBe(true);
    fireEvent.click(view.getByRole('button', { name: 'Expand src' }));
    expect(view.getByText('src/lib/b.ts')).toBeVisible();
  });

  it('reports fold state once, not on every parent render', () => {
    function Box() {
      const [state, setState] = useState<{ hasFolders: boolean; allCollapsed: boolean } | null>(
        null,
      );
      return createElement(
        'div',
        null,
        createElement('span', null, state?.hasFolders ? 'reported' : 'pending'),
        createElement(FileTree, {
          items: files,
          pathOf: (file: { path: string }) => file.path,
          onFoldState: setState,
          renderFile: (item: { path: string }) =>
            createElement('div', { key: item.path }, item.path),
        }),
      );
    }
    const view = render(createElement(Box));
    expect(view.getByText('reported')).toBeVisible();
    expect(view.getByText('src/a.ts')).toBeVisible();
  });

  it('right-click on a folder row reports that folder', () => {
    const seen: string[] = [];
    const view = render(
      createElement(FileTree, {
        items: files,
        pathOf: (file: { path: string }) => file.path,
        onFolderContextMenu: (_event: MouseEvent, folder: { path: string }) => {
          seen.push(folder.path);
        },
        renderFile: (item: { path: string }) => createElement('div', { key: item.path }, item.path),
      }),
    );
    fireEvent.contextMenu(view.getByRole('button', { name: 'Collapse src' }));
    expect(seen).toEqual(['src']);
    expect(view.getByText('src/a.ts')).toBeVisible();
  });

  it('keeps a single folder open after Collapse all', () => {
    const view = render(createElement(Harness));
    fireEvent.click(view.getByRole('button', { name: 'Collapse all folders' }));
    expect(view.queryByText('src/a.ts')).toBeNull();

    fireEvent.click(view.getByRole('button', { name: 'Expand src' }));
    expect(view.getByText('src/a.ts')).toBeVisible();
    expect(view.queryByText('docs/readme.md')).toBeNull();
  });
});

const pathOf = (file: { path: string }) => file.path;

describe('FileTree outline keys', () => {
  const rows = () => outlineRows(files, pathOf, new Set(), pathOf);

  it('moves Home and End to the first and last visible rows', () => {
    const visible = outlineRows(files, pathOf, new Set(['src']), pathOf);
    expect(outlineKey(visible, null, 'Home')).toMatchObject({
      cursor: { kind: 'folder', path: 'docs' },
    });
    expect(outlineKey(visible, null, 'End')).toMatchObject({
      cursor: { kind: 'folder', path: 'src' },
    });
    expect(outlineKey(rows(), null, 'End')).toMatchObject({
      cursor: { kind: 'file', key: 'src/b.ts' },
      further: false,
    });
  });

  it('moves up onto a folder and skips children of a collapsed folder', () => {
    const up = outlineKey(rows(), { kind: 'file', key: 'src/a.ts' }, 'ArrowUp');
    expect(up).toEqual({
      op: 'move',
      further: true,
      cursor: { kind: 'folder', path: 'src' },
    });
    const collapsed = outlineRows(files, pathOf, new Set(['docs']), pathOf);
    expect(collapsed.map((row) => (row.kind === 'folder' ? row.path : row.key))).toEqual([
      'docs',
      'src',
      'src/a.ts',
      'src/b.ts',
    ]);
    expect(outlineKey(collapsed, { kind: 'folder', path: 'src' }, 'ArrowUp')).toMatchObject({
      cursor: { kind: 'folder', path: 'docs' },
    });
  });

  it('expands with Right, then enters the first child, and Left returns to the parent', () => {
    expect(outlineKey(rows(), { kind: 'folder', path: 'docs' }, 'ArrowRight')).toMatchObject({
      cursor: { kind: 'file', key: 'docs/readme.md' },
    });
    const closed = outlineRows(files, pathOf, new Set(['docs']), pathOf);
    expect(outlineKey(closed, { kind: 'folder', path: 'docs' }, 'ArrowRight')).toEqual({
      op: 'expand',
      path: 'docs',
    });
    expect(outlineKey(rows(), { kind: 'file', key: 'docs/readme.md' }, 'ArrowLeft')).toEqual({
      op: 'move',
      further: false,
      cursor: { kind: 'folder', path: 'docs' },
    });
    expect(outlineKey(rows(), { kind: 'folder', path: 'src' }, 'ArrowLeft')).toEqual({
      op: 'collapse',
      path: 'src',
    });
    expect(outlineKey(closed, { kind: 'folder', path: 'docs' }, 'ArrowLeft')).toEqual({
      op: 'eat',
    });
  });

  it('Enter and Space on a folder are primary; Enter on a file passes through', () => {
    expect(outlineKey(rows(), { kind: 'folder', path: 'src' }, 'Enter')).toEqual({
      op: 'primary',
      path: 'src',
      expanded: true,
      toggleOnly: false,
    });
    const closed = outlineRows(files, pathOf, new Set(['docs']), pathOf);
    expect(outlineKey(closed, { kind: 'folder', path: 'docs' }, 'Enter')).toEqual({
      op: 'primary',
      path: 'docs',
      expanded: false,
      toggleOnly: false,
    });
    expect(outlineKey(rows(), { kind: 'folder', path: 'src' }, ' ')).toEqual({
      op: 'primary',
      path: 'src',
      expanded: true,
      toggleOnly: true,
    });
    expect(outlineKey(rows(), { kind: 'file', key: 'src/a.ts' }, 'Enter')).toEqual({ op: 'pass' });
    expect(outlineKey(rows(), { kind: 'file', key: 'src/a.ts' }, ' ')).toEqual({ op: 'pass' });
  });

  it('keeps the file wash off while a folder is the cursor', () => {
    expect(fileHighlighted('src', true)).toBe(false);
    expect(fileHighlighted(null, true)).toBe(true);
  });

  it('a pointer press on a folder label does not focus that button', () => {
    const view = render(
      createElement(FileTree, {
        items: files,
        pathOf,
        renderFile: (item: { path: string }) => createElement('div', { key: item.path }, item.path),
      }),
    );
    const folder = view.getByRole('button', { name: 'Collapse src' });
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    folder.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not take Tab or move focus onto a folder button', () => {
    const navRef = createRef<FileTreeHandle>();
    const view = render(
      createElement(
        'div',
        { tabIndex: 0 },
        createElement(FileTree, {
          items: files,
          pathOf,
          navRef,
          renderFile: (item: { path: string }) =>
            createElement('div', { key: item.path }, item.path),
        }),
      ),
    );
    const list = view.container.firstElementChild as HTMLElement;
    list.focus();
    navRef.current?.onKeyDown({ key: 'ArrowDown' });
    expect(document.activeElement).toBe(list);
    const folder = view.getByRole('button', { name: 'Collapse src' });
    expect(folder.tabIndex).toBe(-1);
    expect(folder.getAttribute('aria-expanded')).toBe('true');
  });
});
