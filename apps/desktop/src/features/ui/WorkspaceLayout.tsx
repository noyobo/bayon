import { previewKindFor } from '@bayon/core';
import { cn, IslandPanel, PaneEmpty, Spinner } from '@bayon/design-system';
import { FileText } from 'lucide-react';
import {
  Activity,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Group, Panel, useDefaultLayout, useGroupRef, usePanelRef } from 'react-resizable-panels';
import { scheduleBootLayout } from '@/app/bootLayout';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { CommitGraph } from '@/features/graph/CommitGraph';
import { useGraph } from '@/features/graph/store';
import { Inspector } from '@/features/inspector/Inspector';
import { WorkingCopyPane } from '@/features/inspector/WorkingCopyPane';
import { loadTerminalPanel } from '@/features/terminal/preload';
import { whenIdle } from '@/shared/idle';
import { takeDockLeft } from './columnArrows';
import { PreviewSurfaceTabs } from './PreviewSurfaceTabs';
import {
  type BrowserViewTarget,
  type MultiDiffTarget,
  type PreviewSurface,
  type RangeDiffTarget,
  useUi,
} from './store';
import { dockEmptyCopy, dockFileTarget, type FileView, workspaceView } from './workspace';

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
const HtmlPreview = lazy(() =>
  import('@/features/file-view/HtmlPreview').then((m) => ({ default: m.HtmlPreview })),
);
const MarkdownPreview = lazy(() =>
  import('@/features/file-view/MarkdownPreview').then((m) => ({ default: m.MarkdownPreview })),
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

/**
 * Floor for every column except the File view dock (#133). The dock has no floor:
 * the window has `minWidth`, the columns have this, the dock takes the remainder.
 */
const COLUMN_MIN_PX = 300;
/** Pixel cap, not a percentage — a % cap re-compresses a pinned width at narrow windows. */
const COLUMN_MAX_PX = 560;
/** History `right` wraps the Inspector column; inner groups do not lift its floor. */
const PREVIEW_RIGHT_HISTORY_MIN_PX = COLUMN_MIN_PX + 6;
/** Reset layout pins these; the File view takes whatever width is left. */
const FILE_LIST_PX = 400;
const INSPECTOR_PX = 360;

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

function Island({
  children,
  id,
  label,
  className,
}: {
  children: ReactNode;
  id: string;
  label: string;
  className?: string;
}) {
  return (
    <IslandPanel islandId={id} label={label} className={className}>
      {children}
    </IslandPanel>
  );
}

/** Plate marker. The island fill turns on only once this is in the tree. */
function DockReady({ children }: { children: ReactNode }) {
  return (
    <div data-dock-ready className="h-full min-h-0">
      {children}
    </div>
  );
}

function FileViewHost({
  fileView,
  browserView,
  repoPath,
  multiDiff,
  empty,
  surface,
  subjectKind,
}: {
  fileView: FileView | null;
  browserView: BrowserViewTarget | null;
  repoPath: string;
  multiDiff: MultiDiffTarget | null;
  empty: boolean;
  surface: PreviewSurface;
  subjectKind: 'none' | 'workingCopy' | 'commit' | 'stash';
}) {
  if (browserView)
    return (
      <Suspense fallback={<PaneFallback />}>
        <DockReady>
          <BrowserView target={browserView} />
        </DockReady>
      </Suspense>
    );
  if (multiDiff && (!fileView || fileView.kind === 'diff'))
    return (
      <Suspense fallback={<PaneFallback />}>
        <DockReady>
          <MultiDiffPanel key={multiDiff.oid} oid={multiDiff.oid} initialPath={multiDiff.path} />
        </DockReady>
      </Suspense>
    );
  const dockTarget = dockFileTarget(fileView);
  if (fileView?.kind === 'history' && dockTarget)
    return (
      <Suspense fallback={<PaneFallback />}>
        <DockReady>
          <FileHistoryPanel file={dockTarget.path} />
        </DockReady>
      </Suspense>
    );
  if (fileView?.kind === 'blame' && dockTarget)
    return (
      <Suspense fallback={<PaneFallback />}>
        <DockReady>
          <BlamePanel target={dockTarget} />
        </DockReady>
      </Suspense>
    );
  // The renderer follows the file: a document is read, an HTML page is served.
  if (fileView?.kind === 'preview' && dockTarget)
    return (
      <Suspense fallback={<PaneFallback />}>
        <DockReady>
          {previewKindFor(dockTarget.path) === 'markdown' ? (
            <MarkdownPreview repoPath={repoPath} file={dockTarget.path} />
          ) : (
            <HtmlPreview repoPath={repoPath} file={dockTarget.path} />
          )}
        </DockReady>
      </Suspense>
    );
  if (dockTarget)
    // The dock stays full height while the chunk arrives. A null fallback
    // collapsed the empty state, then the diff grew in afterwards.
    // DiffPanel sets data-dock-ready once it has something to paint.
    return (
      <Suspense fallback={<div className="h-full" />}>
        <DiffPanel target={dockTarget} />
      </Suspense>
    );
  if (empty) {
    const copy = dockEmptyCopy(surface, subjectKind);
    return (
      <PaneEmpty column icon={<FileText />} title={copy.title} description={copy.description} />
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
  const previewSurface = useUi((s) => s.previewSurface);
  const workspaceLayoutResetRequest = useUi((s) => s.workspaceLayoutResetRequest);
  const fileView = useUi((s) => s.fileView);
  const browserView = useUi((s) => s.browserView);
  const rangeDiff = useUi((s) => s.rangeDiff);
  const multiDiff = useUi((s) => s.multiDiff);
  const centerEditor = useUi((s) => s.centerEditor);
  const inspectorSubject = useGraph((s) => s.inspectorSubject);
  const view = workspaceView({ centerEditor });

  // Persist island geometry for the next cold-start shell (idle; hide flushes too).
  useEffect(() => {
    scheduleBootLayout(terminalOpen);
  }, [terminalOpen]);

  // Warm the xterm chunk while the workspace is idle; first open still spawns the PTY.
  useEffect(() => whenIdle(() => void loadTerminalPanel(), 2000), [repoPath]);
  useEffect(() => whenIdle(() => void loadDiffPanel(), 800), [repoPath]);

  const mainLayout = useSavedLayout(
    'angkorgit-preview-v3',
    terminalOpen ? ['main', 'terminal'] : ['main'],
  );
  const previewColsLayout = useSavedLayout('angkorgit-preview-cols-v2');
  const previewHistoryRightLayout = useSavedLayout('angkorgit-preview-history-right-v1');
  const previewColsRef = useGroupRef();
  const previewHistoryRightRef = useGroupRef();
  const fileListRef = usePanelRef();
  const inspectorRef = usePanelRef();
  const fileListResetApplied = useRef<number | null>(null);
  const inspectorResetApplied = useRef<number | null>(null);
  // Drop the saved percentage layout for this session so a remount uses the pixel defaults.
  const [usePixelDefaults, setUsePixelDefaults] = useState(false);

  const onMainLayoutChanged: typeof mainLayout.onLayoutChanged = (layout, meta) => {
    mainLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(terminalOpen);
  };
  const onPreviewColsChanged: typeof previewColsLayout.onLayoutChanged = (layout, meta) => {
    previewColsLayout.onLayoutChanged(layout, meta);
    if (meta.isUserInteraction) setUsePixelDefaults(false);
    scheduleBootLayout(terminalOpen);
  };
  const onPreviewHistoryRightChanged: typeof previewHistoryRightLayout.onLayoutChanged = (
    layout,
    meta,
  ) => {
    previewHistoryRightLayout.onLayoutChanged(layout, meta);
    if (meta.isUserInteraction) setUsePixelDefaults(false);
    scheduleBootLayout(terminalOpen);
  };

  const historySplit = previewSurface === 'history' && !multiDiff;
  useLayoutEffect(() => {
    if (workspaceLayoutResetRequest == null) return;
    if (
      fileListResetApplied.current !== workspaceLayoutResetRequest &&
      inspectorResetApplied.current !== workspaceLayoutResetRequest
    ) {
      clearSavedLayouts(PREVIEW_COLS_KEY, PREVIEW_HISTORY_RIGHT_KEY);
      setUsePixelDefaults(true);
    }
    if (fileListResetApplied.current !== workspaceLayoutResetRequest && fileListRef.current) {
      fileListRef.current.resize(FILE_LIST_PX);
      fileListResetApplied.current = workspaceLayoutResetRequest;
    }
    // History's Inspector is not mounted on Changes. Apply once it is.
    if (inspectorResetApplied.current !== workspaceLayoutResetRequest && inspectorRef.current) {
      inspectorRef.current.resize(INSPECTOR_PX);
      inspectorResetApplied.current = workspaceLayoutResetRequest;
    }
    scheduleBootLayout(terminalOpen);
  }, [
    workspaceLayoutResetRequest,
    historySplit,
    view.showDiffDock,
    terminalOpen,
    fileListRef,
    inspectorRef,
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
    <Island
      id="file-view"
      label="File view"
      // Fill arrives with the content. A plate on an empty suspense fallback
      // was a solid block, then the diff.
      className={cn(
        'bg-transparent shadow-none',
        'has-[[data-dock-ready]]:bg-island has-[[data-dock-ready]]:shadow-island',
      )}
    >
      <div
        className="h-full min-h-0"
        onKeyDownCapture={(event) => takeDockLeft(event, useUi.getState())}
      >
        <FileViewHost
          fileView={fileView}
          browserView={browserView}
          repoPath={repoPath}
          multiDiff={multiDiff}
          empty
          surface={previewSurface}
          subjectKind={inspectorSubject.kind}
        />
      </div>
    </Island>
  );
  // History's third column is Inspector | dock. MultiDiff already owns the
  // files, so drop Inspector and use the same 2-col shell as Changes.
  const previewColumns = (
    <Group
      orientation="horizontal"
      id="angkorgit-preview-cols-v2"
      groupRef={previewColsRef}
      defaultLayout={usePixelDefaults ? undefined : previewColsLayout.defaultLayout}
      onLayoutChanged={onPreviewColsChanged}
      className="h-full"
    >
      <Panel
        id="left"
        panelRef={fileListRef}
        defaultSize={FILE_LIST_PX}
        minSize={COLUMN_MIN_PX}
        groupResizeBehavior="preserve-pixel-size"
      >
        <Island id="preview-sidebar" label={previewSurface === 'changes' ? 'Changes' : 'History'}>
          <div className="flex h-full min-h-0 flex-col">
            <PreviewSurfaceTabs surface={previewSurface} />
            <div className="min-h-0 flex-1">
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
      <ResizeSeparator className="w-seam" />
      <Panel id="right" minSize={historySplit ? PREVIEW_RIGHT_HISTORY_MIN_PX : undefined}>
        {historySplit ? (
          <Group
            orientation="horizontal"
            id="angkorgit-preview-history-right-v1"
            groupRef={previewHistoryRightRef}
            defaultLayout={usePixelDefaults ? undefined : previewHistoryRightLayout.defaultLayout}
            onLayoutChanged={onPreviewHistoryRightChanged}
            className="h-full"
          >
            <Panel
              id="inspector"
              panelRef={inspectorRef}
              defaultSize={INSPECTOR_PX}
              minSize={COLUMN_MIN_PX}
              maxSize={COLUMN_MAX_PX}
              groupResizeBehavior="preserve-pixel-size"
            >
              <Island id="inspector" label="Inspector">
                <Inspector />
              </Island>
            </Panel>
            <ResizeSeparator className="w-seam" />
            <Panel id="diff">{fileDock}</Panel>
          </Group>
        ) : (
          fileDock
        )}
      </Panel>
    </Group>
  );

  const columns = view.showDiffDock ? (
    previewColumns
  ) : (
    <Island id="graph" label="Commit graph">
      {graph}
    </Island>
  );

  return (
    <div className="h-full" data-preview-surface={previewSurface}>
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
            <ResizeSeparator className="h-seam" />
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
