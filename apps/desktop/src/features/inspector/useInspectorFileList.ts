import type { FileChangeStatus } from '@bayon/core';
import { useEffect, useRef, useState } from 'react';
import {
  groupOutlineKey,
  groupOutlineRows,
  useChangeGroupCollapse,
} from '@/components/FileStatusGroups';
import { type FileViewFollowMode, fileViewFollowMode } from '@/features/ui/fileViewFollow';

/** Keyboard event the list needs. Panels still own scrolling and hint dismissal. */
export type InspectorKeyEvent = {
  key: string;
  preventDefault: () => void;
  stopPropagation: () => void;
};

type Outline = {
  folder: string | null;
  group: FileChangeStatus | null;
};

/**
 * Outline cursor for one Inspector file list: folder, change group, or file.
 * Tree, then group outline, then flat arrows. Landing on a file clears the
 * outline and reports the follow mode. Enter/Space on a file pass through.
 */
export function useInspectorFileList<K extends string, T>({
  tree,
  grouped,
  groups,
  fileKey,
  currentKey,
  readVisibleKeys,
  tryTreeKey,
  onLand,
  onPrimary,
}: {
  tree: boolean;
  grouped: boolean;
  groups: readonly { status: FileChangeStatus; files: readonly T[] }[] | null;
  fileKey: (file: T) => K;
  currentKey: K | null;
  /** Filled after this hook returns, because the visible rows depend on `collapsed`. */
  readVisibleKeys: () => readonly K[];
  tryTreeKey: (event: InspectorKeyEvent) => boolean;
  onLand: (key: K, mode: FileViewFollowMode) => void;
  onPrimary: (status: FileChangeStatus, toggleOnly: boolean) => void;
}) {
  const [folderCursor, setFolderCursor] = useState<string | null>(null);
  const [groupCursor, setGroupCursor] = useState<FileChangeStatus | null>(null);
  const { collapsed, toggleGroup } = useChangeGroupCollapse();
  const outline = useRef<Outline>({ folder: null, group: null });
  const latest = useRef({
    tree,
    grouped,
    groups,
    fileKey,
    currentKey,
    readVisibleKeys,
    tryTreeKey,
    onLand,
    onPrimary,
    collapsed,
  });
  latest.current = {
    tree,
    grouped,
    groups,
    fileKey,
    currentKey,
    readVisibleKeys,
    tryTreeKey,
    onLand,
    onPrimary,
    collapsed,
  };
  outline.current = { folder: folderCursor, group: groupCursor };

  useEffect(() => {
    if (!tree) {
      outline.current = { ...outline.current, folder: null };
      setFolderCursor(null);
    }
  }, [tree]);
  useEffect(() => {
    if (!grouped) {
      outline.current = { ...outline.current, group: null };
      setGroupCursor(null);
    }
  }, [grouped]);

  const clearOutline = () => {
    outline.current = { folder: null, group: null };
    setFolderCursor(null);
    setGroupCursor(null);
  };

  const land = (key: K, mode: FileViewFollowMode) => {
    clearOutline();
    latest.current.onLand(key, mode);
  };

  const step = (direction: 1 | -1) => {
    const snap = latest.current;
    const keys = snap.readVisibleKeys();
    const index = snap.currentKey == null ? -1 : keys.indexOf(snap.currentKey);
    const nextIndex = index < 0 ? (direction === 1 ? 0 : keys.length - 1) : index + direction;
    const next = keys[nextIndex];
    if (next === undefined) return false;
    const further = direction === 1 ? nextIndex < keys.length - 1 : nextIndex > 0;
    land(next, fileViewFollowMode(further));
    return true;
  };

  const onKeyDown = (event: InspectorKeyEvent) => {
    const snap = latest.current;
    if (snap.tree && snap.tryTreeKey(event)) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    if (snap.grouped && snap.groups) {
      const rows = groupOutlineRows(snap.groups, snap.collapsed, snap.fileKey);
      const cursor = outline.current.group
        ? { kind: 'group' as const, status: outline.current.group }
        : snap.currentKey
          ? { kind: 'file' as const, key: snap.currentKey }
          : null;
      const result = groupOutlineKey(rows, cursor, event.key);
      if (result.op === 'pass') return false;
      // Horizontal eat is the panel's column jump. Other eats stay in the list.
      if (result.op === 'eat' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        return false;
      }
      event.preventDefault();
      event.stopPropagation();
      if (result.op === 'expand' || result.op === 'collapse') {
        toggleGroup(result.status);
        return true;
      }
      if (result.op === 'primary') {
        snap.onPrimary(result.status, result.toggleOnly);
        return true;
      }
      if (result.op !== 'move') return true;
      if (result.cursor.kind === 'group') {
        outline.current = { ...outline.current, group: result.cursor.status };
        setGroupCursor(result.cursor.status);
        return true;
      }
      land(result.cursor.key, fileViewFollowMode(result.further));
      return true;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      step(event.key === 'ArrowDown' ? 1 : -1);
      return true;
    }
    return false;
  };

  return {
    folderCursor,
    groupCursor,
    collapsed,
    toggleGroup,
    onFolderCursor: (path: string | null) => {
      outline.current = { ...outline.current, folder: path };
      setFolderCursor(path);
    },
    clearOutline,
    land,
    step,
    onKeyDown,
  };
}

/**
 * Arrow cursor on a title focuses that button. A file cursor returns focus to
 * the list shell. Mouse clicks do not come through here.
 */
export function useFocusOutline(
  rootRef: { readonly current: HTMLElement | null },
  cursor: { group: FileChangeStatus | null; folder: string | null },
) {
  const prevTitle = useRef(false);
  useEffect(() => {
    const root = rootRef.current;
    const onTitle = cursor.group != null || cursor.folder != null;
    const wasTitle = prevTitle.current;
    prevTitle.current = onTitle;
    if (!root) return;
    if (cursor.group) {
      root
        .querySelector<HTMLElement>(`[data-group-status="${cursor.group}"]`)
        ?.focus({ preventScroll: true });
      return;
    }
    if (cursor.folder) {
      root
        .querySelector<HTMLElement>(`[data-folder-path="${CSS.escape(cursor.folder)}"]`)
        ?.focus({ preventScroll: true });
      return;
    }
    if (wasTitle) root.focus({ preventScroll: true });
  }, [rootRef, cursor.group, cursor.folder]);
}
