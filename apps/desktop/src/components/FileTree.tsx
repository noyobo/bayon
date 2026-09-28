import { Button, cn, Hint } from '@bayon/design-system';
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Folder, FolderOpen } from 'lucide-react';
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { fileRowAdjacentClass, fileRowClass } from './FileListRow';

export interface FileTreeFolder<T> {
  name: string;
  path: string;
  folders: FileTreeFolder<T>[];
  files: T[];
  count: number;
}

function buildFileTree<T>(items: T[], pathOf: (item: T) => string): FileTreeFolder<T> {
  interface Node {
    name: string;
    path: string;
    folders: Map<string, Node>;
    files: T[];
  }
  const root: Node = { name: '', path: '', folders: new Map(), files: [] };
  for (const item of items) {
    const parts = pathOf(item).split('/');
    let node = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const name = parts[i];
      let child = node.folders.get(name);
      if (!child) {
        child = {
          name,
          path: node.path ? `${node.path}/${name}` : name,
          folders: new Map(),
          files: [],
        };
        node.folders.set(name, child);
      }
      node = child;
    }
    node.files.push(item);
  }
  const finalize = (node: Node): FileTreeFolder<T> => {
    let current = node;
    let name = node.name;
    while (name !== '' && current.folders.size === 1 && current.files.length === 0) {
      const only = [...current.folders.values()][0];
      name = `${name}/${only.name}`;
      current = only;
    }
    const folders = [...current.folders.values()]
      .map(finalize)
      .sort((a, b) => a.name.localeCompare(b.name));
    const files = [...current.files].sort((a, b) => pathOf(a).localeCompare(pathOf(b)));
    return {
      name,
      path: current.path,
      folders,
      files,
      count: files.length + folders.reduce((sum, f) => sum + f.count, 0),
    };
  };
  return finalize(root);
}

export function collectFolderItems<T>(folder: FileTreeFolder<T>): T[] {
  return [...folder.files, ...folder.folders.flatMap((child) => collectFolderItems(child))];
}

export type OutlineCursor = { kind: 'folder'; path: string } | { kind: 'file'; key: string };

type OutlineRow<T> =
  | { kind: 'folder'; path: string; expanded: boolean; parent: string | null }
  | { kind: 'file'; key: string; parent: string | null; item: T };

export type OutlineKeyResult =
  | { op: 'move'; cursor: OutlineCursor; further: boolean }
  | { op: 'expand'; path: string }
  | { op: 'collapse'; path: string }
  | { op: 'primary'; path: string; expanded: boolean; toggleOnly: boolean }
  | { op: 'eat' }
  | { op: 'pass' };

/** Folder cursor owns the row wash. The open file stays until the cursor lands on a file. */
export function fileHighlighted(folderCursor: string | null, fileActive: boolean): boolean {
  return folderCursor == null && fileActive;
}

function walkOutline<T>(
  folder: FileTreeFolder<T>,
  collapsed: ReadonlySet<string>,
  parent: string | null,
  fileKey: (item: T) => string,
  into: OutlineRow<T>[],
): OutlineRow<T>[] {
  for (const child of folder.folders) {
    const expanded = !collapsed.has(child.path);
    into.push({ kind: 'folder', path: child.path, expanded, parent });
    if (expanded) walkOutline(child, collapsed, child.path, fileKey, into);
  }
  for (const item of folder.files) into.push({ kind: 'file', key: fileKey(item), parent, item });
  return into;
}

export function outlineRows<T>(
  items: T[],
  pathOf: (item: T) => string,
  collapsed: ReadonlySet<string>,
  fileKey: (item: T) => string,
): OutlineRow<T>[] {
  return walkOutline(buildFileTree(items, pathOf), collapsed, null, fileKey, []);
}

function moved<T>(
  rows: readonly OutlineRow<T>[],
  index: number,
  further: boolean,
): OutlineKeyResult {
  const row = rows[index];
  if (!row) return { op: 'eat' };
  return {
    op: 'move',
    further,
    cursor:
      row.kind === 'folder' ? { kind: 'folder', path: row.path } : { kind: 'file', key: row.key },
  };
}

/** macOS outline keys. `pass` leaves Enter/Space on a file to the list. Arrows never pass.
 *  Enter and Space on a folder are `primary`. Space without a primary handler is eaten. */
export function outlineKey<T>(
  rows: readonly OutlineRow<T>[],
  cursor: OutlineCursor | null,
  key: string,
): OutlineKeyResult {
  const arrow =
    key === 'ArrowDown' || key === 'ArrowUp' || key === 'ArrowLeft' || key === 'ArrowRight';
  if (!arrow && key !== 'Enter' && key !== ' ') return { op: 'pass' };
  if (rows.length === 0) return { op: 'eat' };
  const index = !cursor
    ? -1
    : rows.findIndex((row) =>
        cursor.kind === 'folder'
          ? row.kind === 'folder' && row.path === cursor.path
          : row.kind === 'file' && row.key === cursor.key,
      );
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    const down = key === 'ArrowDown';
    const next = index < 0 ? (down ? 0 : rows.length - 1) : index + (down ? 1 : -1);
    return moved(rows, next, down ? next < rows.length - 1 : next > 0);
  }
  const row = index >= 0 ? rows[index] : undefined;
  if (key === 'ArrowRight') {
    if (!row || row.kind !== 'folder') return { op: 'eat' };
    if (!row.expanded) return { op: 'expand', path: row.path };
    const child = rows[index + 1];
    if (!child || child.parent !== row.path) return { op: 'eat' };
    return moved(rows, index + 1, index + 1 < rows.length - 1);
  }
  if (key === 'ArrowLeft') {
    if (!row) return { op: 'eat' };
    if (row.kind === 'folder' && row.expanded) return { op: 'collapse', path: row.path };
    if (!row.parent) return { op: 'eat' };
    const parentIndex = rows.findIndex(
      (entry) => entry.kind === 'folder' && entry.path === row.parent,
    );
    return { op: 'move', further: parentIndex > 0, cursor: { kind: 'folder', path: row.parent } };
  }
  if (!row || row.kind !== 'folder') return { op: 'pass' };
  return { op: 'primary', path: row.path, expanded: row.expanded, toggleOnly: key === ' ' };
}

export interface FileTreeHandle<T = unknown> {
  /** True when the list should consume the key. Does not move DOM focus. */
  onKeyDown: (event: { key: string }) => boolean;
  /** File rows currently on screen, in outline order. Folded folders are omitted. */
  visibleItems: () => T[];
}

function TreeLevel<T>({
  folder,
  depth,
  collapsed,
  selectedPath,
  onToggle,
  renderFile,
  renderFolderLeading,
  onFolderContextMenu,
}: {
  folder: FileTreeFolder<T>;
  depth: number;
  collapsed: Set<string>;
  selectedPath: string | null;
  onToggle: (path: string) => void;
  renderFile: (item: T, depth: number) => React.ReactNode;
  renderFolderLeading?: (folder: FileTreeFolder<T>) => React.ReactNode;
  onFolderContextMenu?: (event: React.MouseEvent, folder: FileTreeFolder<T>) => void;
}) {
  return (
    <>
      {folder.folders.map((child) => {
        const expanded = !collapsed.has(child.path);
        const selected = selectedPath === child.path;
        return (
          <div key={child.path} className={fileRowAdjacentClass}>
            <div
              className={cn(
                fileRowClass,
                'w-full',
                selected ? 'text-foreground' : 'text-muted hover:bg-list-hover',
              )}
              style={{ paddingLeft: 8 + depth * 14 }}
              data-selected-file-row={selected || undefined}
              onContextMenu={
                onFolderContextMenu
                  ? (event) => {
                      event.preventDefault();
                      onFolderContextMenu(event, child);
                    }
                  : undefined
              }
            >
              {renderFolderLeading?.(child)}
              <button
                type="button"
                tabIndex={-1}
                aria-expanded={expanded}
                aria-selected={selected}
                aria-label={`${expanded ? 'Collapse' : 'Expand'} ${child.path}`}
                data-folder-path={child.path}
                className="flex h-full min-w-0 flex-1 items-center gap-1.5 self-stretch rounded-shape-sm outline-none focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-inset focus-visible:ring-focus-ring"
                // Click must not focus the button. Arrow keys focus it.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onToggle(child.path)}
              >
                <ChevronRight
                  className={cn('size-3 shrink-0 transition-transform', expanded && 'rotate-90')}
                />
                {expanded ? (
                  <FolderOpen className="size-3 shrink-0" />
                ) : (
                  <Folder className="size-3 shrink-0" />
                )}
                <span className="min-w-0 flex-1 truncate text-left font-medium">{child.name}</span>
                <span className="text-[10px] text-faint">{child.count}</span>
              </button>
            </div>
            {expanded && (
              <TreeLevel
                folder={child}
                depth={depth + 1}
                collapsed={collapsed}
                selectedPath={selectedPath}
                onToggle={onToggle}
                renderFile={renderFile}
                renderFolderLeading={renderFolderLeading}
                onFolderContextMenu={onFolderContextMenu}
              />
            )}
          </div>
        );
      })}
      {folder.files.map((item) => renderFile(item, depth))}
    </>
  );
}

function folderPaths<T>(folder: FileTreeFolder<T>, into: string[] = []): string[] {
  for (const child of folder.folders) {
    into.push(child.path);
    folderPaths(child, into);
  }
  return into;
}

export interface FileTreeFold {
  epoch: number;
  mode: 'collapse' | 'expand';
}

export interface FileTreeFoldState {
  hasFolders: boolean;
  allCollapsed: boolean;
}

export const INITIAL_FOLD: FileTreeFold = { epoch: 0, mode: 'expand' };

export function nextFold(fold: FileTreeFold, mode: FileTreeFold['mode']): FileTreeFold {
  return { epoch: fold.epoch + 1, mode };
}

export function FileTreeFoldButton({
  state,
  onFold,
}: {
  state: FileTreeFoldState | null;
  onFold: (mode: FileTreeFold['mode']) => void;
}) {
  if (!state?.hasFolders) return null;
  const label = state.allCollapsed ? 'Expand all folders' : 'Collapse all folders';
  return (
    <Hint label={label}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        onClick={() => onFold(state.allCollapsed ? 'expand' : 'collapse')}
      >
        {state.allCollapsed ? (
          <ChevronsUpDown className="size-3.5" />
        ) : (
          <ChevronsDownUp className="size-3.5" />
        )}
      </Button>
    </Hint>
  );
}

export function treeIndent(depth: number): number {
  return 8 + depth * 14 + 14;
}

export function FileTree<T>({
  items,
  pathOf,
  renderFile,
  renderFolderLeading,
  onFolderContextMenu,
  fold,
  onFoldState,
  navRef,
  fileKey,
  folderCursor = null,
  activeFileKey = null,
  onFolderCursor,
  onActivateFile,
  onFolderPrimary,
}: {
  items: T[];
  pathOf: (item: T) => string;
  renderFile: (item: T, depth: number) => React.ReactNode;
  renderFolderLeading?: (folder: FileTreeFolder<T>) => React.ReactNode;
  onFolderContextMenu?: (event: React.MouseEvent, folder: FileTreeFolder<T>) => void;
  fold?: FileTreeFold;
  onFoldState?: (state: FileTreeFoldState) => void;
  navRef?: Ref<FileTreeHandle>;
  fileKey?: (item: T) => string;
  folderCursor?: string | null;
  activeFileKey?: string | null;
  onFolderCursor?: (path: string | null) => void;
  onActivateFile?: (item: T, further: boolean) => void;
  /** Enter on a folder. Absent callers keep Enter as expand/collapse. */
  onFolderPrimary?: (path: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const root = buildFileTree(items, pathOf);
  const paths = folderPaths(root);
  const pathsRef = useRef(paths);
  pathsRef.current = paths;
  // Only re-apply on Expand/Collapse all (epoch). A fresh `paths` array every
  // render must not re-pin the bulk fold and undo per-folder clicks.
  useEffect(() => {
    if (!fold || fold.epoch === 0) return;
    setCollapsed(fold.mode === 'collapse' ? new Set(pathsRef.current) : new Set());
  }, [fold?.epoch, fold?.mode]);
  const report = useRef(onFoldState);
  report.current = onFoldState;
  // `paths` is a new array every render. Depending on it re-reports, the parent
  // setStates, and the loop starves the file dock's first paint.
  const pathKey = paths.join('\0');
  useEffect(() => {
    const current = pathsRef.current;
    report.current?.({
      hasFolders: current.length > 0,
      allCollapsed: current.length > 0 && current.every((p) => collapsed.has(p)),
    });
  }, [pathKey, collapsed]);
  useEffect(() => () => report.current?.({ hasFolders: false, allCollapsed: false }), []);
  const onToggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  const snap = useRef({
    items,
    pathOf,
    collapsed,
    fileKey: fileKey ?? pathOf,
    folderCursor,
    activeFileKey,
    onFolderCursor,
    onActivateFile,
    onFolderPrimary,
  });
  snap.current = {
    items,
    pathOf,
    collapsed,
    fileKey: fileKey ?? pathOf,
    folderCursor,
    activeFileKey,
    onFolderCursor,
    onActivateFile,
    onFolderPrimary,
  };
  useImperativeHandle(navRef ?? null, () => ({
    visibleItems() {
      const s = snap.current;
      return outlineRows(s.items, s.pathOf, s.collapsed, s.fileKey).flatMap((row) =>
        row.kind === 'file' ? [row.item] : [],
      );
    },
    onKeyDown(event) {
      const s = snap.current;
      const rows = outlineRows(s.items, s.pathOf, s.collapsed, s.fileKey);
      const cursor: OutlineCursor | null = s.folderCursor
        ? { kind: 'folder', path: s.folderCursor }
        : s.activeFileKey
          ? { kind: 'file', key: s.activeFileKey }
          : null;
      const result = outlineKey(rows, cursor, event.key);
      if (result.op === 'pass') return false;
      if (result.op === 'expand' || result.op === 'collapse' || result.op === 'primary') {
        const path = result.path;
        if (result.op === 'primary' && s.onFolderPrimary) {
          s.onFolderPrimary(path);
          return true;
        }
        if (result.op === 'primary' && result.toggleOnly) return true;
        const expand = result.op === 'expand' || (result.op === 'primary' && !result.expanded);
        setCollapsed((prev) => {
          const next = new Set(prev);
          if (expand) next.delete(path);
          else next.add(path);
          return next;
        });
        return true;
      }
      // Horizontal eat is the panel's column jump. Other eats stay in the list.
      if (result.op === 'eat') {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') return false;
        return true;
      }
      const moved = result.cursor;
      if (moved.kind === 'folder') {
        s.onFolderCursor?.(moved.path);
        return true;
      }
      s.onFolderCursor?.(null);
      const file = rows.find((row) => row.kind === 'file' && row.key === moved.key);
      if (file?.kind === 'file') s.onActivateFile?.(file.item, result.further);
      return true;
    },
  }));
  return (
    <TreeLevel
      folder={root}
      depth={0}
      collapsed={collapsed}
      selectedPath={folderCursor}
      onToggle={onToggle}
      renderFile={renderFile}
      renderFolderLeading={renderFolderLeading}
      onFolderContextMenu={onFolderContextMenu}
    />
  );
}
