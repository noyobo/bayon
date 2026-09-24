import { Button, cn, Hint } from '@bayon/design-system';
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Folder, FolderOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

function TreeLevel<T>({
  folder,
  depth,
  collapsed,
  onToggle,
  renderFile,
  renderFolderLeading,
  onFolderContextMenu,
}: {
  folder: FileTreeFolder<T>;
  depth: number;
  collapsed: Set<string>;
  onToggle: (path: string) => void;
  renderFile: (item: T, depth: number) => React.ReactNode;
  renderFolderLeading?: (folder: FileTreeFolder<T>) => React.ReactNode;
  onFolderContextMenu?: (event: React.MouseEvent, folder: FileTreeFolder<T>) => void;
}) {
  return (
    <>
      {folder.folders.map((child) => (
        <div key={child.path} className={fileRowAdjacentClass}>
          <div
            className={cn(fileRowClass, 'w-full text-muted hover:bg-list-hover')}
            style={{ paddingLeft: 8 + depth * 14 }}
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
              aria-label={`${collapsed.has(child.path) ? 'Expand' : 'Collapse'} ${child.path}`}
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-shape-sm outline-none focus-visible:bg-plate focus-visible:ring-0"
              onClick={() => onToggle(child.path)}
            >
              <ChevronRight
                className={cn(
                  'size-3 shrink-0 transition-transform',
                  !collapsed.has(child.path) && 'rotate-90',
                )}
              />
              {collapsed.has(child.path) ? (
                <Folder className="size-3 shrink-0" />
              ) : (
                <FolderOpen className="size-3 shrink-0" />
              )}
              <span className="min-w-0 flex-1 truncate text-left font-medium">{child.name}</span>
              <span className="text-[10px] text-faint">{child.count}</span>
            </button>
          </div>
          {!collapsed.has(child.path) && (
            <TreeLevel
              folder={child}
              depth={depth + 1}
              collapsed={collapsed}
              onToggle={onToggle}
              renderFile={renderFile}
              renderFolderLeading={renderFolderLeading}
              onFolderContextMenu={onFolderContextMenu}
            />
          )}
        </div>
      ))}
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
}: {
  items: T[];
  pathOf: (item: T) => string;
  renderFile: (item: T, depth: number) => React.ReactNode;
  renderFolderLeading?: (folder: FileTreeFolder<T>) => React.ReactNode;
  onFolderContextMenu?: (event: React.MouseEvent, folder: FileTreeFolder<T>) => void;
  fold?: FileTreeFold;
  onFoldState?: (state: FileTreeFoldState) => void;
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
  return (
    <TreeLevel
      folder={root}
      depth={0}
      collapsed={collapsed}
      onToggle={onToggle}
      renderFile={renderFile}
      renderFolderLeading={renderFolderLeading}
      onFolderContextMenu={onFolderContextMenu}
    />
  );
}
