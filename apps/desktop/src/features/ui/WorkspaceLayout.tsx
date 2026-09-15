import { cn, Kbd, PaneEmpty } from '@angkorgit/design-system';
import { FileText } from 'lucide-react';
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Group, Panel, type PanelImperativeHandle, useDefaultLayout } from 'react-resizable-panels';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { BlamePanel } from '@/features/blame/BlamePanel';
import { DiffPanel } from '@/features/diff/DiffPanel';
import { RangeDiffPanel } from '@/features/diff/RangeDiffPanel';
import { EditorPanel } from '@/features/editor/EditorPanel';
import { CommitGraph } from '@/features/graph/CommitGraph';
import { FileHistoryPanel } from '@/features/history/FileHistoryPanel';
import { Inspector } from '@/features/inspector/Inspector';
import { Sidebar } from '@/features/sidebar/Sidebar';
import { type RangeDiffTarget, useUi } from './store';
import { type FileView, workspaceView } from './workspace';

const TerminalPanel = lazy(() =>
  import('@/features/terminal/TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
);

// react-resizable-panels v4: numbers are px. `"28"`/`"28%"` = percent.
const SIDEBAR_DEFAULT_SIZE = '18%';
const INSPECTOR_DEFAULT_SIZE = '28%';
const INSPECTOR_MIN_SIZE = '20%';
const DIFF_DOCK_DEFAULT_SIZE = '48%';
/** Preview graph column floor — GraphFindBar is `w-72` + PaneHeader `px-3` + trailing icons. */
const PREVIEW_GRAPH_MIN_PX = 350;
const PREVIEW_INSPECTOR_MIN_PX = 300;

function useSavedLayout(id: string, panelIds?: string[]) {
  return useDefaultLayout({
    id,
    storage: localStorage,
    onlySaveAfterUserInteractions: true,
    panelIds,
  });
}

function FileViewHost({ fileView, empty }: { fileView: FileView | null; empty: boolean }) {
  if (fileView?.kind === 'history') return <FileHistoryPanel file={fileView.target.path} />;
  if (fileView?.kind === 'blame') return <BlamePanel target={fileView.target} />;
  if (fileView) return <DiffPanel target={fileView.target} />;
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
  diffInCenter,
  fileView,
  rangeDiff,
  centerEditor,
}: {
  repoPath: string;
  covered: boolean;
  diffInCenter: boolean;
  fileView: FileView | null;
  rangeDiff: RangeDiffTarget | null;
  centerEditor: string | null;
}) {
  return (
    <>
      <div className={covered ? 'hidden' : 'h-full'}>
        <CommitGraph key={repoPath} />
      </div>
      {centerEditor ? (
        <EditorPanel key={centerEditor} file={centerEditor} />
      ) : rangeDiff ? (
        <RangeDiffPanel
          fromOid={rangeDiff.fromOid}
          toOid={rangeDiff.toOid}
          fromLabel={rangeDiff.fromLabel}
          toLabel={rangeDiff.toLabel}
        />
      ) : (
        diffInCenter && <FileViewHost fileView={fileView} empty={false} />
      )}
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

const PREVIEW_SIDEBAR_MS = 300;

function previewSidebarReduceMotion(): boolean {
  return document.documentElement.classList.contains('reduce-motion');
}

function PreviewSidebar({ open }: { open: boolean }) {
  const close = useUi((s) => s.setPreviewSidebarOpen);
  const [present, setPresent] = useState(open);
  const [inPlace, setInPlace] = useState(false);
  const exiting = present && !open;

  useLayoutEffect(() => {
    if (open) {
      setPresent(true);
      return;
    }
    if (!present) return;
    const ms = previewSidebarReduceMotion() ? 0 : PREVIEW_SIDEBAR_MS;
    const id = window.setTimeout(() => {
      setPresent(false);
      setInPlace(false);
    }, ms);
    return () => window.clearTimeout(id);
  }, [open, present]);

  useEffect(() => {
    if (!present || exiting || inPlace) return;
    setInPlace(true);
  }, [present, exiting, inPlace]);

  useEffect(() => {
    if (!present || exiting) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) {
        close(false);
        return;
      }
      if (target.closest('[data-preview-sidebar]')) return;
      if (target.closest('[data-sidebar-toggle]')) return;
      if (target.closest('[data-radix-popper-content-wrapper]')) return;
      if (target.closest('[role="menu"]')) return;
      if (target.closest('[role="dialog"]')) return;
      if (target.closest('[data-command-palette-open]')) return;
      close(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [close, present, exiting]);

  if (!present) return null;

  return (
    <div className="absolute inset-0 z-50 isolate overflow-hidden">
      <div
        data-preview-sidebar
        className={cn(
          'absolute bottom-0 left-0 top-0 w-full border-r border-border bg-surface shadow-soft',
          inPlace && 'preview-sidebar-in',
          exiting && 'preview-sidebar-out',
        )}
        style={{
          transitionDuration: previewSidebarReduceMotion()
            ? '0ms'
            : `${PREVIEW_SIDEBAR_MS}ms`,
        }}
      >
        <Sidebar />
      </div>
    </div>
  );
}

function PreviewGraphSlot({
  children,
  sidebarOpen,
}: {
  children: ReactNode;
  sidebarOpen: boolean;
}) {
  return (
    <div className="relative h-full min-h-0 overflow-hidden">
      <div className="isolate z-0 h-full min-h-0">{children}</div>
      <PreviewSidebar open={sidebarOpen} />
    </div>
  );
}

export function WorkspaceLayout({ repoPath }: { repoPath: string }) {
  const layout = useUi((s) => s.layout);
  const sidebarOpenPref = useUi((s) => s.sidebarOpen);
  const previewSidebarOpen = useUi((s) => s.previewSidebarOpen);
  const conflictFile = useUi((s) => s.conflictFile);
  const terminalOpen = useUi((s) => s.terminalOpen);
  const fileView = useUi((s) => s.fileView);
  const rangeDiff = useUi((s) => s.rangeDiff);
  const centerEditor = useUi((s) => s.centerEditor);
  const view = workspaceView({
    layout,
    sidebarOpen: sidebarOpenPref,
    previewSidebarOpen,
    conflictFile,
    fileView,
    centerEditor,
  });

  const sidebarPanel = useRef<PanelImperativeHandle>(null);
  const inspectorPanel = useRef<PanelImperativeHandle>(null);
  const inspectorSizeBeforeFocus = useRef<number | null>(null);
  const mainLayout = useSavedLayout('angkorgit-main-v3');
  const centerLayout = useSavedLayout(
    'angkorgit-center-v3',
    terminalOpen ? ['graph', 'terminal'] : ['graph'],
  );
  const previewLayout = useSavedLayout(
    'angkorgit-preview-v3',
    terminalOpen ? ['main', 'terminal'] : ['main'],
  );
  const previewColsLayout = useSavedLayout('angkorgit-preview-cols-v3');

  // Preview remounts a different Group. showSidebar can stay false (file still
  // open), so collapse must also run when layout becomes standard.
  useEffect(() => {
    if (layout !== 'standard') return;
    const panel = sidebarPanel.current;
    if (!panel) return;
    if (view.showSidebar) {
      if (panel.isCollapsed()) panel.expand();
    } else if (!panel.isCollapsed()) {
      panel.collapse();
    }
  }, [layout, view.showSidebar, repoPath]);

  useLayoutEffect(() => {
    const panel = inspectorPanel.current;
    if (!panel) return;
    if (view.focusMode) {
      if (!panel.isCollapsed()) {
        const size = panel.getSize();
        inspectorSizeBeforeFocus.current = size.asPercentage;
        panel.collapse();
      }
    } else if (panel.isCollapsed()) {
      panel.expand();
      inspectorSizeBeforeFocus.current = null;
    }
  }, [view.focusMode, repoPath]);

  const graph = (
    <GraphPane
      repoPath={repoPath}
      covered={view.graphCovered}
      diffInCenter={view.diffInCenter}
      fileView={fileView}
      rangeDiff={rangeDiff}
      centerEditor={centerEditor}
    />
  );

  if (view.layout === 'preview') {
    return (
      <div className="h-full" data-workspace-layout="preview">
        <Group
          orientation="vertical"
          id="angkorgit-preview-v3"
          defaultLayout={previewLayout.defaultLayout}
          onLayoutChanged={previewLayout.onLayoutChanged}
        >
          <Panel id="main" minSize="30%">
            <div className="relative isolate h-full min-h-0 w-full">
              {view.showDiffDock ? (
                <Group
                  orientation="horizontal"
                  id="angkorgit-preview-cols-v3"
                  defaultLayout={previewColsLayout.defaultLayout}
                  onLayoutChanged={previewColsLayout.onLayoutChanged}
                >
                  <Panel id="graph" defaultSize="28%" minSize={PREVIEW_GRAPH_MIN_PX}>
                    <PreviewGraphSlot sidebarOpen={view.showPreviewSidebar}>
                      {graph}
                    </PreviewGraphSlot>
                  </Panel>
                  <ResizeSeparator className={cn('w-px', view.focusMode && 'hidden')} />
                  <Panel
                    panelRef={inspectorPanel}
                    id="inspector"
                    defaultSize="24%"
                    minSize={PREVIEW_INSPECTOR_MIN_PX}
                    maxSize="40%"
                    collapsible={view.focusMode}
                    collapsedSize={0}
                  >
                    {!view.focusMode && <Inspector />}
                  </Panel>
                  <ResizeSeparator className="w-px" />
                  <Panel id="diff" defaultSize={DIFF_DOCK_DEFAULT_SIZE} minSize="22%">
                    <FileViewHost fileView={fileView} empty />
                  </Panel>
                </Group>
              ) : (
                <PreviewGraphSlot sidebarOpen={view.showPreviewSidebar}>{graph}</PreviewGraphSlot>
              )}
            </div>
          </Panel>
          {terminalOpen && (
            <>
              <ResizeSeparator className="h-px" />
              <Panel id="terminal" defaultSize="30%" minSize="12%" maxSize="60%">
                <TerminalSlot />
              </Panel>
            </>
          )}
        </Group>
      </div>
    );
  }

  return (
    <div className="h-full" data-workspace-layout="standard">
      <Group
        orientation="horizontal"
        id="angkorgit-main-v3"
        defaultLayout={mainLayout.defaultLayout}
        onLayoutChanged={mainLayout.onLayoutChanged}
      >
        <Panel
          panelRef={sidebarPanel}
          id="sidebar"
          defaultSize={SIDEBAR_DEFAULT_SIZE}
          minSize="13%"
          maxSize="30%"
          collapsible
          collapsedSize={0}
        >
          {view.showSidebar && <Sidebar />}
        </Panel>
        <ResizeSeparator className={cn('w-px', !view.showSidebar && 'hidden')} />
        <Panel id="center" defaultSize="54%" minSize="30%">
          <Group
            orientation="vertical"
            id="angkorgit-center-v3"
            defaultLayout={centerLayout.defaultLayout}
            onLayoutChanged={centerLayout.onLayoutChanged}
          >
            <Panel id="graph" minSize="30%">
              {graph}
            </Panel>
            {terminalOpen && (
              <>
                <ResizeSeparator className="h-px" />
                <Panel id="terminal" defaultSize="30%" minSize="12%" maxSize="60%">
                  <TerminalSlot />
                </Panel>
              </>
            )}
          </Group>
        </Panel>
        <ResizeSeparator className={cn('w-px', view.focusMode && 'hidden')} />
        <Panel
          panelRef={inspectorPanel}
          id="inspector"
          defaultSize={INSPECTOR_DEFAULT_SIZE}
          minSize={INSPECTOR_MIN_SIZE}
          maxSize="45%"
          collapsible={view.focusMode}
          collapsedSize={0}
        >
          {!view.focusMode && <Inspector />}
        </Panel>
      </Group>
    </div>
  );
}
