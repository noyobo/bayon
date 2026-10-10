import type { FileDiff } from '@bayon/core';
import { Button, Hint, PaneEmpty, PaneHeader, Separator, Stepper } from '@bayon/design-system';
import { ChevronsDownUp, ChevronsUpDown, FileText } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ipc } from '@/core/ipc';
import { fileViewSessionKey } from '@/features/file-view/fileViewContext';
import { createViewSession } from '@/features/file-view/viewSession';
import { CommitDetailsPopover } from '@/features/inspector/CommitDetailsPopover';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { CommitScopeToggle } from './CommitScopeToggle';
import { DiffOptionsToolbar } from './DiffOptionsToolbar';
import { DiffLoadError, DiffLoading } from './DiffViewChrome';
import { MultiDiffFile } from './MultiDiffFile';
import { MultiDiffFilePicker } from './MultiDiffFilePicker';
import { DIFF_STACK_LAYOUT_EVENT, stackedOffsetFromRoot } from './multiDiffScroll';
import { fileStepHints, wrapUnavailable } from './render/diffShared';
import { fileKey, useMultiDiffNavigation } from './useMultiDiffNavigation';

const stackPositions = createViewSession<{ path?: string; offset: number }>();

/**
 * Cursor-style stacked diffs for one commit (parent → commit).
 * Lives in the File dock so the Graph selection stays visible.
 */
export function MultiDiffPanel({ oid, initialPath }: { oid: string; initialPath?: string }) {
  const path = useRepo((s) => s.repo?.path) ?? '';
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const [diffs, setDiffs] = useState<FileDiff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedTarget = useRef('');
  const targetKey = fileViewSessionKey(path, 'multi', { path: '', oid });
  const all = useUi((s) => s.commitDiffScope === 'all');
  const setCommitDiffScope = useUi((s) => s.setCommitDiffScope);
  const savedStack = useRef(stackPositions.get(targetKey));
  const pendingPath = useRef(initialPath ?? savedStack.current?.path);

  useEffect(() => {
    if (!path || !oid) return;
    let cancelled = false;
    const targetKey = fileViewSessionKey(path, 'multi', { path: '', oid });
    const changedTarget = loadedTarget.current !== targetKey;
    if (changedTarget) {
      setLoading(true);
    }
    setError(null);

    void ipc
      .diffCommit(path, oid, undefined, ignoreWhitespace)
      .then((result) => {
        if (cancelled) return;
        loadedTarget.current = targetKey;
        setDiffs(result);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(String((err as { message?: string }).message ?? err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, oid, ignoreWhitespace, reloadKey]);

  const {
    scrollRef,
    collapsed,
    fileIndex,
    fileCount,
    allCollapsed,
    endPad,
    changeIndex,
    changeCount,
    flashChange,
    reportOffsets,
    toggleFile,
    toggleAll,
    jumpTo,
    locateFile,
    goFile,
    goChange,
  } = useMultiDiffNavigation(diffs, targetKey, !loading && all);
  const current = diffs[fileIndex];
  const currentText = current && !current.isBinary && !current.isImage ? current : null;

  useLayoutEffect(() => {
    if (!all || loading || !diffs.length) return;
    const picked = pendingPath.current;
    pendingPath.current = undefined;
    const root = scrollRef.current;
    const index = diffs.findIndex((diff) => diff.path === picked);
    if (!root || index < 0) return;
    const saved = savedStack.current;
    const offset = saved && saved.path === picked ? saved.offset : 0;
    locateFile(index);
    // Whole-file text loads lazily. Keep the file-relative anchor while earlier
    // files change height, until the reader takes over.
    const restore = () => {
      root.scrollTop = stackedOffsetFromRoot(root, index) + offset;
    };
    const frame = requestAnimationFrame(restore);
    const host = root.parentElement;
    const stop = () => {
      cancelAnimationFrame(frame);
      root.removeEventListener(DIFF_STACK_LAYOUT_EVENT, restore);
      host?.removeEventListener('wheel', stop);
      host?.removeEventListener('pointerdown', stop);
      host?.removeEventListener('keydown', stop);
    };
    root.addEventListener(DIFF_STACK_LAYOUT_EVENT, restore);
    host?.addEventListener('wheel', stop, { passive: true });
    host?.addEventListener('pointerdown', stop);
    host?.addEventListener('keydown', stop);
    return stop;
  }, [all, loading, diffs]);

  const rememberPosition = (index: number) => {
    const diff = diffs[index];
    if (!diff) return null;
    const root = scrollRef.current;
    stackPositions.set(targetKey, {
      path: diff.path,
      offset: root ? root.scrollTop - stackedOffsetFromRoot(root, index) : 0,
    });
    return { path: diff.path, oldPath: diff.oldPath, oid };
  };
  const showOne = () => {
    const target = rememberPosition(fileIndex);
    if (!target) return;
    setCommitDiffScope('file');
    const ui = useUi.getState();
    ui.closeMultiDiff();
    ui.openCenterDiff(target);
  };
  const openFollow = (index: number, kind: 'history' | 'blame', rev?: string | null) => {
    const target = rememberPosition(index);
    if (!target) return;
    const ui = useUi.getState();
    ui.openMultiDiff({ oid, path: target.path });
    ui.openCenterDiff(target);
    if (kind === 'history') ui.openFileHistory(target.path);
    else ui.openBlame(target.path, rev ?? null);
  };

  return (
    <div className="flex h-full flex-col bg-transparent">
      <PaneHeader className="flex-wrap">
        {!loading && !error && fileCount > 0 && (
          <Fragment>
            {fileCount > 1 && <CommitScopeToggle all onToggle={showOne} />}
            <DiffOptionsToolbar wrapUnavailable={!!currentText && wrapUnavailable(currentText)} />
            <Separator orientation="vertical" className="mx-1 h-4" />
            <Hint label={allCollapsed ? 'Expand all files' : 'Collapse all files'}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={allCollapsed ? 'Expand all files' : 'Collapse all files'}
                onClick={toggleAll}
              >
                {allCollapsed ? (
                  <ChevronsUpDown className="size-3.5" />
                ) : (
                  <ChevronsDownUp className="size-3.5" />
                )}
              </Button>
            </Hint>
          </Fragment>
        )}
        <CommitDetailsPopover repoPath={path} oid={oid} />
        {!loading && !error && fileCount > 0 && (
          <div className="ml-auto flex items-center gap-2 flex-wrap">
            {changeCount > 0 && (
              <Stepper
                noun="Change"
                axis="y"
                index={changeIndex}
                count={changeCount}
                onStep={goChange}
                prevHint="Previous change (P)"
                nextHint="Next change (N)"
              />
            )}
            <Stepper
              noun="File"
              readoutContent={
                <MultiDiffFilePicker files={diffs} index={fileIndex} onPick={jumpTo} />
              }
              index={fileIndex}
              count={fileCount}
              onStep={goFile}
              {...fileStepHints(fileIndex, fileCount)}
            />
          </div>
        )}
      </PaneHeader>

      {loading ? (
        <DiffLoading />
      ) : error ? (
        <DiffLoadError error={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : diffs.length === 0 ? (
        <PaneEmpty
          icon={<FileText />}
          title="No changes"
          description="This commit did not change any files."
        />
      ) : (
        <div
          ref={scrollRef}
          data-multi-scroll
          className="flex min-h-0 flex-1 flex-col gap-panel-gap overflow-y-auto bg-surface-raised p-panel"
        >
          {diffs.map((diff, index) => {
            const key = fileKey(diff);
            return (
              <MultiDiffFile
                key={key}
                diff={diff}
                index={index}
                selected={index === fileIndex}
                closed={collapsed.has(key)}
                onToggle={() => toggleFile(key, index)}
                onOpenFollow={(kind, rev) => openFollow(index, kind, rev)}
                repoPath={path}
                oid={oid}
                ignoreWhitespace={ignoreWhitespace}
                wholeFile={fullFileDiff && !collapsed.has(key)}
                viewportRef={scrollRef}
                onChangeOffsets={reportOffsets}
                flashChangeIndex={flashChange?.file === index ? flashChange.change : null}
              />
            );
          })}
          {endPad > 0 && <div aria-hidden className="shrink-0" style={{ height: endPad }} />}
        </div>
      )}
    </div>
  );
}
