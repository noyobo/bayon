import { afterEach, describe, expect, it } from 'bun:test';
import type { FileChangeStatus } from '@bayon/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useInspectorFileList } from '../../apps/desktop/src/features/inspector/useInspectorFileList';

afterEach(() => {
  cleanup();
});

type Row = { id: string; status: FileChangeStatus };

const groups = [
  { status: 'modified' as const, files: [{ id: 'a', status: 'modified' as const }] },
  { status: 'new' as const, files: [{ id: 'b', status: 'new' as const }] },
];

function key(name: string) {
  return {
    key: name,
    preventDefault() {},
    stopPropagation() {},
  };
}

function setup(
  over: Partial<{
    tree: boolean;
    grouped: boolean;
    currentKey: string | null;
    visible: string[];
    tryTreeKey: (event: { key: string }) => boolean;
  }> = {},
) {
  const lands: { key: string; mode: string }[] = [];
  const primaries: { status: FileChangeStatus; toggleOnly: boolean }[] = [];
  const visible = over.visible ?? ['a', 'b'];
  const hook = renderHook(() =>
    useInspectorFileList<string, Row>({
      tree: over.tree ?? false,
      grouped: over.grouped ?? false,
      groups,
      fileKey: (file) => file.id,
      currentKey: over.currentKey === undefined ? 'a' : over.currentKey,
      readVisibleKeys: () => visible,
      tryTreeKey: over.tryTreeKey ?? (() => false),
      onLand: (id, mode) => lands.push({ key: id, mode }),
      onPrimary: (status, toggleOnly) => primaries.push({ status, toggleOnly }),
    }),
  );
  return { ...hook, lands, primaries };
}

describe('Inspector file list', () => {
  it('lets the tree take the key before the group outline', () => {
    const seen: string[] = [];
    const { result, lands, primaries } = setup({
      tree: true,
      grouped: true,
      tryTreeKey: (event) => {
        seen.push(event.key);
        return true;
      },
    });
    let consumed = false;
    act(() => {
      consumed = result.current.onKeyDown(key('ArrowDown'));
    });
    expect(consumed).toBe(true);
    expect(seen).toEqual(['ArrowDown']);
    expect(lands).toEqual([]);
    expect(primaries).toEqual([]);
    expect(result.current.groupCursor).toBeNull();
  });

  it('moves onto a group title without landing on a file', () => {
    const { result, lands } = setup({ grouped: true, currentKey: 'b' });
    let consumed = false;
    act(() => {
      consumed = result.current.onKeyDown(key('ArrowUp'));
    });
    expect(consumed).toBe(true);
    expect(result.current.groupCursor).toBe('new');
    expect(lands).toEqual([]);
  });

  it('lands on a file, clears the outline, and reports follow mode', () => {
    const { result, lands } = setup({ grouped: true, currentKey: 'a' });
    act(() => {
      result.current.onKeyDown(key('ArrowDown'));
    });
    expect(result.current.groupCursor).toBe('new');
    expect(lands).toEqual([]);
    act(() => {
      result.current.onKeyDown(key('ArrowDown'));
    });
    expect(result.current.groupCursor).toBeNull();
    expect(result.current.folderCursor).toBeNull();
    expect(lands).toEqual([{ key: 'b', mode: 'now' }]);

    act(() => {
      result.current.onFolderCursor('src');
    });
    act(() => {
      result.current.land('a', 'now');
    });
    expect(result.current.folderCursor).toBeNull();
    expect(lands[1]).toEqual({ key: 'a', mode: 'now' });
  });

  it('passes primary through, including Space as toggle-only', () => {
    const { result, primaries } = setup({ grouped: true });
    act(() => {
      result.current.onKeyDown(key('ArrowUp'));
    });
    act(() => {
      result.current.onKeyDown(key('Enter'));
    });
    act(() => {
      result.current.onKeyDown(key(' '));
    });
    expect(primaries).toEqual([
      { status: 'modified', toggleOnly: false },
      { status: 'modified', toggleOnly: true },
    ]);
  });

  it('eats a flat arrow even when the visible list is empty', () => {
    const { result, lands } = setup({ visible: [], currentKey: null });
    let consumed = false;
    act(() => {
      consumed = result.current.onKeyDown(key('ArrowDown'));
    });
    expect(consumed).toBe(true);
    expect(lands).toEqual([]);
  });

  it('leaves Enter on a file for the surface', () => {
    const { result, primaries } = setup({ grouped: true, currentKey: 'a' });
    let consumed = true;
    act(() => {
      consumed = result.current.onKeyDown(key('Enter'));
    });
    expect(consumed).toBe(false);
    expect(primaries).toEqual([]);
  });
});
