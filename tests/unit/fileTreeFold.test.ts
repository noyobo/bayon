import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement, type MouseEvent, useState } from 'react';
import {
  FileTree,
  type FileTreeFold,
  INITIAL_FOLD,
  nextFold,
} from '../../apps/desktop/src/components/FileTree';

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
