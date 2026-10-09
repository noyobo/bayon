import type { FileDiff } from '@bayon/core';
import { Button, Hint, PaneEmpty, PaneHeader, Separator, Stepper } from '@bayon/design-system';
import { ChevronsDownUp, ChevronsUpDown, FileText } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ipc } from '@/core/ipc';
import { FileViewIdentity } from '@/features/file-view/FileViewIdentity';
import { fileViewSessionKey } from '@/features/file-view/fileViewContext';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { CommitScopeToggle } from './CommitScopeToggle';
import { DiffOptionsToolbar } from './DiffOptionsToolbar';
import { DiffPanel } from './DiffPanel';
import { DiffLoadError, DiffLoading } from './DiffViewChrome';
import { fileStepHints, wrapUnavailable } from './diffShared';
import { MultiDiffFile } from './MultiDiffFile';
import { MultiDiffFilePicker } from './MultiDiffFilePicker';
import { DIFF_STACK_LAYOUT_EVENT, stackedOffsetFromRoot } from './multiDiffScroll';
import { fileKey, useMultiDiffNavigation } from './useMultiDiffNavigation';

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
  const all = useUi((s) => s.commitDiffScope === 'all');
  const setCommitDiffScope = useUi((s) => s.setCommitDiffScope);
  const [selectedPath, setSelectedPath] = useState(initialPath);
  const savedStack = useRef<{ path?: string; offset: number } | null>(null);
  const pendingPath = useRef(initialPath);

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

  const targetKey = fileViewSessionKey(path, 'multi', { path: '', oid });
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
    jumpTo(index);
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

  const showOne = () => {
    setSelectedPath(current?.path);
    const root = scrollRef.current;
    savedStack.current = {
      path: current?.path,
      offset: root ? root.scrollTop - stackedOffsetFromRoot(root, fileIndex) : 0,
    };
    setCommitDiffScope('file');
  };
  const showAll = () => {
    pendingPath.current = selectedPath;
    setCommitDiffScope('all');
  };
  const selected = diffs.find((diff) => diff.path === selectedPath) ?? diffs[0];
  if (!all && selected) {
    return (
      <DiffPanel
        target={{ path: selected.path, oldPath: selected.oldPath, oid }}
        commitReading={{ files: diffs, onFile: setSelectedPath, onShowAll: showAll }}
      />
    );
  }

  return (
    <div className="flex h-full flex-col bg-transparent">
      <PaneHeader className="flex-wrap">
        {!loading && !error && fileCount > 0 && (
          <Fragment>
            {fileCount > 1 && <CommitScopeToggle all onToggle={showOne} />}
            <DiffOptionsToolbar wrapUnavailable={!!currentText && wrapUnavailable(currentText)} />
            <Separator orientation="vertical" className="mx-1 h-4" />
            <Hint label={allCollapsed ? 'Expand all' : 'Collapse all'}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={allCollapsed ? 'Expand all' : 'Collapse all'}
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
        <FileViewIdentity mode="Commit" revision={oid.slice(0, 7)} />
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
          className="flex min-h-0 flex-1 flex-col gap-island overflow-y-auto"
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
