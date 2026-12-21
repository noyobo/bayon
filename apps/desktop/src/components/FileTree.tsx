import { Button, cn, Hint } from '@bayon/design-system';
import { ChevronsDownUp, ChevronsUpDown, Folder, FolderOpen } from 'lucide-react';
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { fileRowAdjacentClass, fileRowClass, treeIndent, treeRowStyle } from './FileListRow';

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
  if (key === 'Home') return moved(rows, 0, false);
  if (key === 'End') return moved(rows, rows.length - 1, false);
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
  managedFocus,
  collapsed,
  selectedPath,
  activePath,
  onToggle,
  renderFile,
  renderFolderLeading,
  onFolderContextMenu,
}: {
  folder: FileTreeFolder<T>;
  depth: number;
  managedFocus: boolean;
  collapsed: Set<string>;
  selectedPath: string | null;
  activePath: string | null;
  onToggle: (path: string, header: HTMLElement | null) => void;
  renderFile: (item: T, depth: number) => React.ReactNode;
  renderFolderLeading?: (folder: FileTreeFolder<T>) => React.ReactNode;
  onFolderContextMenu?: (event: React.MouseEvent, folder: FileTreeFolder<T>) => void;
}) {
  return (
    <>
      {folder.folders.map((child) => {
        const expanded = !collapsed.has(child.path);
        const selected = selectedPath === child.path;
        const active = selected || activePath?.startsWith(`${child.path}/`);
        return (
          <div key={child.path} className={cn(fileRowAdjacentClass, 'relative isolate')}>
            <div
              className={cn(
                fileRowClass,
                'peer/folder w-full',
                selected ? 'bg-list-selected text-foreground' : 'text-muted hover:bg-list-hover',
              )}
              style={treeRowStyle(depth)}
              data-tree-sticky={expanded ? depth : undefined}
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
                tabIndex={managedFocus ? -1 : 0}
                aria-expanded={expanded}
                aria-label={`${expanded ? 'Collapse' : 'Expand'} ${child.path}`}
                data-folder-path={child.path}
                className="flex h-full min-w-0 flex-1 items-center gap-[var(--list-gap)] self-stretch rounded-shape-sm outline-none focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-inset focus-visible:ring-focus-ring"
                // Keep pointer clicks from moving keyboard focus off the list.
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => onToggle(child.path, event.currentTarget.parentElement)}
              >
                {expanded ? (
                  <FolderOpen className="size-tree-folder shrink-0" />
                ) : (
                  <Folder className="size-tree-folder shrink-0" />
                )}
                <Hint
                  label={child.path}
                  side="right"
                  align="start"
                  triggerClassName="min-w-0 flex-1"
                >
                  <span className="truncate text-left font-medium">{child.name}</span>
                </Hint>
                <span className="shrink-0 text-xs text-faint tabular-nums">{child.count}</span>
              </button>
            </div>
            {expanded && (
              <TreeLevel
                folder={child}
                depth={depth + 1}
                managedFocus={managedFocus}
                collapsed={collapsed}
                selectedPath={selectedPath}
                activePath={activePath}
                onToggle={onToggle}
                renderFile={renderFile}
                renderFolderLeading={renderFolderLeading}
                onFolderContextMenu={onFolderContextMenu}
              />
            )}
            {expanded && (
              <span
                aria-hidden
                data-tree-guide={child.path}
                data-active={active || undefined}
                className={cn(
                  'pointer-events-none absolute top-[var(--list-height)] bottom-0 z-10 border-l',
                  active
                    ? 'border-tree-guide-active'
                    : 'border-border-subtle peer-hover/folder:border-border peer-focus-within/folder:border-border',
                  renderFolderLeading ? 'ml-tree-guide-checkbox' : 'ml-tree-guide',
                )}
                style={{ left: treeIndent(depth) }}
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
  // Commit keys include the revision. Resolve the actual path before matching ancestors.
  const activeIndex =
    folderCursor == null && activeFileKey != null
      ? items.findIndex((item) => (fileKey ?? pathOf)(item) === activeFileKey)
      : -1;
  const activePath = folderCursor ?? (activeIndex < 0 ? null : pathOf(items[activeIndex]));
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
  // Hidden descendants keep their fold state when the last visible folder closes.
  const hasFolders = root.folders.length > 0;
  const allCollapsed = hasFolders && root.folders.every((child) => collapsed.has(child.path));
  useEffect(() => {
    report.current?.({ hasFolders, allCollapsed });
  }, [hasFolders, allCollapsed]);
  useEffect(() => () => report.current?.({ hasFolders: false, allCollapsed: false }), []);
  const pinnedHeader = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    pinnedHeader.current?.scrollIntoView({ block: 'nearest' });
    pinnedHeader.current = null;
  }, [collapsed]);
  const onToggle = (path: string, header: HTMLElement | null) => {
    // The header starts at offset zero in its positioned branch until it sticks.
    if (header && header.offsetTop > 0) pinnedHeader.current = header;
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };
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
      managedFocus={navRef != null}
      collapsed={collapsed}
      selectedPath={folderCursor}
      activePath={activePath}
      onToggle={onToggle}
      renderFile={renderFile}
      renderFolderLeading={renderFolderLeading}
      onFolderContextMenu={onFolderContextMenu}
    />
  );
}
