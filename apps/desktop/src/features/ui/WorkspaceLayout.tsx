import { cn, IslandPanel, Kbd, PaneEmpty, Spinner } from '@bayon/design-system';
import { FileText } from 'lucide-react';
import { Activity, lazy, type ReactNode, Suspense, useEffect, useLayoutEffect } from 'react';
import { Group, Panel, useDefaultLayout, useGroupRef } from 'react-resizable-panels';
import { scheduleBootLayout } from '@/app/bootLayout';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { CommitGraph } from '@/features/graph/CommitGraph';
import { Inspector } from '@/features/inspector/Inspector';
import { WorkingCopyPane } from '@/features/inspector/WorkingCopyPane';
import { loadTerminalPanel } from '@/features/terminal/preload';
import { whenIdle } from '@/shared/idle';
import { PreviewSurfaceTabs } from './PreviewSurfaceTabs';
import { type BrowserViewTarget, type MultiDiffTarget, type RangeDiffTarget, useUi } from './store';
import { type FileView, workspaceView } from './workspace';

function loadDiffPanel() {
  return import('@/features/diff/DiffPanel').then((m) => ({ default: m.DiffPanel }));
}

const TerminalPanel = lazy(loadTerminalPanel);
const DiffPanel = lazy(loadDiffPanel);
const MultiDiffPanel = lazy(() =>
  import('@/features/diff/MultiDiffPanel').then((m) => ({ default: m.MultiDiffPanel })),
);
const RangeDiffPanel = lazy(() =>
  import('@/features/diff/RangeDiffPanel').then((m) => ({ default: m.RangeDiffPanel })),
);
const BlamePanel = lazy(() =>
  import('@/features/blame/BlamePanel').then((m) => ({ default: m.BlamePanel })),
);
const EditorPanel = lazy(() =>
  import('@/features/editor/EditorPanel').then((m) => ({ default: m.EditorPanel })),
);
const BrowserView = lazy(() =>
  import('@/features/forge/BrowserView').then((m) => ({ default: m.BrowserView })),
);
const FileHistoryPanel = lazy(() =>
  import('@/features/history/FileHistoryPanel').then((m) => ({ default: m.FileHistoryPanel })),
);

function PaneFallback() {
  return (
    <div className="flex h-full items-center justify-center">
      <Spinner className="size-4" />
    </div>
  );
}

const STANDARD_DIFF_DEFAULT = '48%';
/**
 * Floor for every column except the File view dock (#133). The dock has no floor:
 * the window has `minWidth`, the columns have this, the dock takes the remainder.
 */
const COLUMN_MIN_PX = 300;
/** Pixel cap, not a percentage — a % cap re-compresses a pinned width at narrow windows. */
const COLUMN_MAX_PX = 560;
/** Preview `right` under History wraps the Inspector column; inner groups do not lift its floor. */
const PREVIEW_RIGHT_HISTORY_MIN_PX = COLUMN_MIN_PX + 6;
const STANDARD_DEFAULT_LAYOUT = { graph: 28, inspector: 24, diff: 48 };
/** Shared left|right shell so Changes ↔ History keeps the same left width. */
const PREVIEW_DEFAULT_LAYOUT = { left: 32, right: 68 };
const PREVIEW_HISTORY_RIGHT_DEFAULT_LAYOUT = { inspector: 32, diff: 68 };

const STANDARD_COLS_KEY = 'react-resizable-panels:angkorgit-standard-cols-v1';
const PREVIEW_COLS_KEY = 'react-resizable-panels:angkorgit-preview-cols-v2';
const PREVIEW_HISTORY_RIGHT_KEY = 'react-resizable-panels:angkorgit-preview-history-right-v1';

function clearSavedLayouts(...keys: string[]) {
  try {
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // private mode / quota
  }
}

function useSavedLayout(id: string, panelIds?: string[]) {
  return useDefaultLayout({
    id,
    storage: localStorage,
    onlySaveAfterUserInteractions: true,
    panelIds,
  });
}

function Island({ children, id, label }: { children: ReactNode; id: string; label: string }) {
  return (
    <IslandPanel islandId={id} label={label}>
      {children}
    </IslandPanel>
  );
}

function FileViewHost({
  fileView,
  browserView,
  multiDiff,
  empty,
}: {
  fileView: FileView | null;
  browserView: BrowserViewTarget | null;
  multiDiff: MultiDiffTarget | null;
  empty: boolean;
}) {
  if (browserView)
    return (
      <Suspense fallback={<PaneFallback />}>
        <BrowserView target={browserView} />
      </Suspense>
    );
  if (multiDiff)
    return (
      <Suspense fallback={<PaneFallback />}>
        <MultiDiffPanel oid={multiDiff.oid} />
      </Suspense>
    );
  if (fileView?.kind === 'history')
    return (
      <Suspense fallback={<PaneFallback />}>
        <FileHistoryPanel file={fileView.target.path} />
      </Suspense>
    );
  if (fileView?.kind === 'blame')
    return (
      <Suspense fallback={<PaneFallback />}>
        <BlamePanel target={fileView.target} />
      </Suspense>
    );
  if (fileView)
    // The dock stays full height while the chunk arrives. A null fallback
    // collapsed the empty state, then the diff grew in afterwards.
    return (
      <Suspense fallback={<div className="h-full" />}>
        <DiffPanel target={fileView.target} />
      </Suspense>
    );
  if (empty) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title="Select a file to preview"
        description="Diff, Blame, and History open in this dock."
      >
        <p className="flex items-center gap-1.5 text-[11px] text-faint">
          <Kbd className="h-5 min-w-5 text-[10px]">↑</Kbd>
          <Kbd className="h-5 min-w-5 text-[10px]">↓</Kbd>
          <span>in Files</span>
        </p>
      </PaneEmpty>
    );
  }
  return null;
}

function GraphPane({
  repoPath,
  covered,
  rangeDiff,
  centerEditor,
}: {
  repoPath: string;
  covered: boolean;
  rangeDiff: RangeDiffTarget | null;
  centerEditor: string | null;
}) {
  return (
    <>
      <div className={covered ? 'hidden' : 'h-full'}>
        <CommitGraph key={repoPath} />
      </div>
      {centerEditor ? (
        <Suspense fallback={<PaneFallback />}>
          <EditorPanel key={centerEditor} file={centerEditor} />
        </Suspense>
      ) : rangeDiff ? (
        <Suspense fallback={<PaneFallback />}>
          <RangeDiffPanel
            fromOid={rangeDiff.fromOid}
            toOid={rangeDiff.toOid}
            fromLabel={rangeDiff.fromLabel}
            toLabel={rangeDiff.toLabel}
          />
        </Suspense>
      ) : null}
    </>
  );
}

function TerminalSlot() {
  return (
    <Suspense fallback={null}>
      <TerminalPanel />
    </Suspense>
  );
}

export function WorkspaceLayout({ repoPath }: { repoPath: string }) {
  const terminalOpen = useUi((s) => s.terminalOpen);
  const workspaceLayout = useUi((s) => s.workspaceLayout);
  const previewSurface = useUi((s) => s.previewSurface);
  const workspaceLayoutResetRequest = useUi((s) => s.workspaceLayoutResetRequest);
  const fileView = useUi((s) => s.fileView);
  const browserView = useUi((s) => s.browserView);
  const rangeDiff = useUi((s) => s.rangeDiff);
  const multiDiff = useUi((s) => s.multiDiff);
  const centerEditor = useUi((s) => s.centerEditor);
  const view = workspaceView({ centerEditor });

  // Persist island geometry for the next cold-start shell (idle; hide flushes too).
  useEffect(() => {
    scheduleBootLayout(workspaceLayout, terminalOpen);
  }, [workspaceLayout, terminalOpen]);

  // Warm the xterm chunk while the workspace is idle; first open still spawns the PTY.
  useEffect(() => whenIdle(() => void loadTerminalPanel(), 2000), [repoPath]);
  useEffect(() => whenIdle(() => void loadDiffPanel(), 800), [repoPath]);

  const mainLayout = useSavedLayout(
    'angkorgit-preview-v3',
    terminalOpen ? ['main', 'terminal'] : ['main'],
  );
  const standardColsLayout = useSavedLayout(
    'angkorgit-standard-cols-v1',
    multiDiff ? ['graph', 'diff'] : ['graph', 'inspector', 'diff'],
  );
  const previewColsLayout = useSavedLayout('angkorgit-preview-cols-v2');
  const previewHistoryRightLayout = useSavedLayout('angkorgit-preview-history-right-v1');
  const standardColsRef = useGroupRef();
  const previewColsRef = useGroupRef();
  const previewHistoryRightRef = useGroupRef();

  const onMainLayoutChanged: typeof mainLayout.onLayoutChanged = (layout, meta) => {
    mainLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };
  const onStandardLayoutChanged: typeof standardColsLayout.onLayoutChanged = (layout, meta) => {
    standardColsLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };
  const onPreviewColsChanged: typeof previewColsLayout.onLayoutChanged = (layout, meta) => {
    previewColsLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };
  const onPreviewHistoryRightChanged: typeof previewHistoryRightLayout.onLayoutChanged = (
    layout,
    meta,
  ) => {
    previewHistoryRightLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };

  useLayoutEffect(() => {
    if (workspaceLayoutResetRequest?.mode === 'standard') {
      clearSavedLayouts(STANDARD_COLS_KEY);
      standardColsRef.current?.setLayout(STANDARD_DEFAULT_LAYOUT);
      scheduleBootLayout('standard', terminalOpen);
    } else if (workspaceLayoutResetRequest?.mode === 'preview') {
      clearSavedLayouts(PREVIEW_COLS_KEY, PREVIEW_HISTORY_RIGHT_KEY);
      previewColsRef.current?.setLayout(PREVIEW_DEFAULT_LAYOUT);
      previewHistoryRightRef.current?.setLayout(PREVIEW_HISTORY_RIGHT_DEFAULT_LAYOUT);
      scheduleBootLayout('preview', terminalOpen);
    }
  }, [
    workspaceLayoutResetRequest,
    standardColsRef,
    previewColsRef,
    previewHistoryRightRef,
    terminalOpen,
  ]);

  const graph = (
    <GraphPane
      repoPath={repoPath}
      covered={view.graphCovered}
      rangeDiff={rangeDiff}
      centerEditor={centerEditor}
    />
  );

  const fileDock = (
    <Island id="file-view" label="File view">
      <FileViewHost fileView={fileView} browserView={browserView} multiDiff={multiDiff} empty />
    </Island>
  );
  // History's third column is Inspector | dock. MultiDiff already owns the
  // files, so drop Inspector and use the same 2-col shell as Changes.
  const previewHistorySplit = previewSurface === 'history' && !multiDiff;

  const previewColumns = (
    <Group
      orientation="horizontal"
      id="angkorgit-preview-cols-v2"
      groupRef={previewColsRef}
      defaultLayout={previewColsLayout.defaultLayout}
      onLayoutChanged={onPreviewColsChanged}
      className="h-full"
    >
      <Panel
        id="left"
        defaultSize="32%"
        minSize={COLUMN_MIN_PX}
        groupResizeBehavior="preserve-pixel-size"
      >
        <Island id="preview-sidebar" label={previewSurface === 'changes' ? 'Changes' : 'History'}>
          <div className="flex h-full min-h-0 flex-col">
            <PreviewSurfaceTabs surface={previewSurface} />
            <div className="relative min-h-0 flex-1">
              {previewSurface === 'changes' ? (
                // Named, not routed: this column is the working copy, so no subject can
                // put a commit here (#135). The tabs above are its chrome.
                <div className="h-full">
                  <WorkingCopyPane showHeader={false} />
                </div>
              ) : null}
              <Activity mode={previewSurface === 'history' ? 'visible' : 'hidden'}>
                <div className="h-full">{graph}</div>
              </Activity>
            </div>
          </div>
        </Island>
      </Panel>
      <ResizeSeparator className="w-1.5" />
      <Panel
        id="right"
        defaultSize="68%"
        minSize={previewHistorySplit ? PREVIEW_RIGHT_HISTORY_MIN_PX : undefined}
      >
        {previewHistorySplit ? (
          <Group
            orientation="horizontal"
            id="angkorgit-preview-history-right-v1"
            groupRef={previewHistoryRightRef}
            defaultLayout={previewHistoryRightLayout.defaultLayout}
            onLayoutChanged={onPreviewHistoryRightChanged}
            className="h-full"
          >
            <Panel
              id="inspector"
              defaultSize="32%"
              minSize={COLUMN_MIN_PX}
              maxSize={COLUMN_MAX_PX}
              groupResizeBehavior="preserve-pixel-size"
            >
              <Island id="inspector" label="Inspector">
                <Inspector />
              </Island>
            </Panel>
            <ResizeSeparator className="w-1.5" />
            <Panel id="diff" defaultSize="68%">
              {fileDock}
            </Panel>
          </Group>
        ) : (
          fileDock
        )}
      </Panel>
    </Group>
  );

  const columns = view.showDiffDock ? (
    workspaceLayout === 'preview' ? (
      previewColumns
    ) : (
      <Group
        orientation="horizontal"
        id="angkorgit-standard-cols-v1"
        groupRef={standardColsRef}
        defaultLayout={standardColsLayout.defaultLayout}
        onLayoutChanged={onStandardLayoutChanged}
        className="h-full"
      >
        <Panel
          id="graph"
          defaultSize="28%"
          minSize={COLUMN_MIN_PX}
          groupResizeBehavior="preserve-pixel-size"
        >
          <Island id="graph" label="Commit graph">
            {graph}
          </Island>
        </Panel>
        <ResizeSeparator className="w-1.5" />
        {!multiDiff && (
          <>
            <Panel
              id="inspector"
              defaultSize="24%"
              minSize={COLUMN_MIN_PX}
              maxSize={COLUMN_MAX_PX}
              groupResizeBehavior="preserve-pixel-size"
            >
              <Island id="inspector" label="Inspector">
                <Inspector />
              </Island>
            </Panel>
            <ResizeSeparator className="w-1.5" />
          </>
        )}
        <Panel id="diff" defaultSize={STANDARD_DIFF_DEFAULT}>
          {fileDock}
        </Panel>
      </Group>
    )
  ) : (
    <Island id="graph" label="Commit graph">
      {graph}
    </Island>
  );

  return (
    <div
      className="h-full bg-canvas"
      data-workspace-layout={workspaceLayout}
      data-preview-surface={workspaceLayout === 'preview' ? previewSurface : undefined}
    >
      <Group
        orientation="vertical"
        id="angkorgit-preview-v3"
        defaultLayout={mainLayout.defaultLayout}
        onLayoutChanged={onMainLayoutChanged}
        className="h-full"
      >
        <Panel id="main" minSize="30%">
          <div
            className={cn(
              'relative isolate h-full min-h-0 w-full px-island pt-island',
              !terminalOpen && 'pb-island',
            )}
          >
            {columns}
          </div>
        </Panel>
        {terminalOpen && (
          <>
            <ResizeSeparator className="h-1.5" />
            <Panel id="terminal" defaultSize="30%" minSize="12%" maxSize="60%">
              <div className="h-full px-island pb-island">
                <Island id="terminal" label="Terminal">
                  <TerminalSlot />
                </Island>
              </div>
            </Panel>
          </>
        )}
      </Group>
    </div>
  );
}
