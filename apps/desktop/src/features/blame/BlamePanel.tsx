import { type BlameHunk, blameEmptyReason, type FileBlame } from '@bayon/core';
import {
  Badge,
  Button,
  ContextMenu,
  cn,
  DropdownMenuItem,
  Hint,
  PaneEmpty,
  PaneHeader,
  Spinner,
} from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertTriangle, Copy, GitCommitHorizontal, History, UserRoundSearch } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Group, Panel, useDefaultLayout } from 'react-resizable-panels';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { CommitMenuLabel, CopyCommitHashItem } from '@/components/CommitMenuLabel';
import { FileLabel } from '@/components/FileMenuLabel';
import { PathTip } from '@/components/FilePathLabel';
import { RelativeTime } from '@/components/RelativeTime';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { ipc } from '@/core/ipc';
import { BackToDiffButton } from '@/features/diff/DiffViewChrome';
import { lineWindow, MORE_CHARACTERS_PAD, stableCharWindow } from '@/features/diff/diffMeasure';
import { moreCharactersHtml } from '@/features/diff/diffShared';
import { fileViewSessionKey } from '@/features/file-view/fileViewContext';
import { useViewScrollPosition } from '@/features/file-view/useViewScrollPosition';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { type FileViewTarget, useUi } from '@/features/ui/store';
import {
  displayLineContent,
  embeddedLanguages,
  highlightLine,
  htmlFromRuns,
  isDesktop,
  languageOf,
  MAX_HIGHLIGHT_LENGTH,
  MONO_CHAR_W,
  runsFor,
} from '@/shared/highlight';
import { copyToClipboard } from '@/shared/opFeedback';
import { useDesktopHighlight } from '@/shared/rustHighlight';

const ROW_HEIGHT = 22;

function blameLineHtml(
  full: string,
  language: string | null,
  panX: number,
  viewW: number,
  runs: ReturnType<typeof runsFor>,
  epoch: number,
): string {
  void epoch;
  const win = lineWindow(full, panX, viewW);
  const body = isDesktop()
    ? htmlFromRuns(full, runs, win.start, win.end)
    : highlightLine(win.text, language || null);
  if (!win.hint) return body;
  return body + moreCharactersHtml(full.length - displayLineContent(full).length);
}

export function BlamePanel({ target }: { target: FileViewTarget | null }) {
  const path = useRepo((s) => s.repo?.path ?? '');
  const statusFile = useRepo((s) =>
    target ? (s.status?.files.find((f) => f.path === target.path) ?? undefined) : undefined,
  );
  const closeBlame = useUi((s) => s.closeBlame);
  const openFileHistory = useUi((s) => s.openFileHistory);
  const [blame, setBlame] = useState<FileBlame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panX, setPanX] = useState(0);
  const [viewW, setViewW] = useState(960);
  const [hovered, setHovered] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; hunk: BlameHunk } | null>(null);
  const metaScrollRef = useRef<HTMLDivElement>(null);
  const codeScrollRef = useRef<HTMLDivElement>(null);
  const syncingScroll = useRef(false);
  const seq = useRef(0);
  const splitLayout = useDefaultLayout({
    id: 'angkorgit-blame-cols-v1',
    storage: localStorage,
    onlySaveAfterUserInteractions: true,
    panelIds: ['blame-meta', 'blame-code'],
  });
  const empty = target
    ? blameEmptyReason(statusFile, target.oid ?? null)
    : 'Select a file to blame.';

  const file = target?.path;
  const targetRev = target?.oid ?? null;
  const readingTarget = { path: file ?? '', oid: targetRev ?? undefined };
  useViewScrollPosition(
    fileViewSessionKey(path, 'blame', readingTarget, 'code'),
    codeScrollRef,
    !!blame,
  );
  useViewScrollPosition(
    fileViewSessionKey(path, 'blame', readingTarget, 'meta'),
    metaScrollRef,
    !!blame,
  );
  useEffect(() => {
    if (!path || !file || empty) {
      setBlame(null);
      setError(null);
      return;
    }
    const mine = ++seq.current;
    setBlame(null);
    setError(null);
    ipc
      .fileBlame(path, file, targetRev)
      .then((result) => {
        if (seq.current === mine) setBlame(result);
      })
      .catch((e) => {
        if (seq.current === mine) setError((e as { message?: string }).message ?? String(e));
      });
  }, [path, file, targetRev, empty]);

  useEffect(() => {
    setPanX(0);
  }, [file]);

  useLayoutEffect(() => {
    if (!blame) return;
    const el = codeScrollRef.current;
    if (!el) return;
    const update = () => setViewW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [blame]);

  useEffect(() => {
    if (!blame) return;
    const el = codeScrollRef.current;
    if (!el) return;
    const maxX = MAX_HIGHLIGHT_LENGTH * MONO_CHAR_W + MORE_CHARACTERS_PAD;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const dx = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
      e.preventDefault();
      setPanX((x) => Math.min(Math.max(0, x + dx), maxX));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [blame]);

  const language = target ? languageOf(target.path) : '';
  const lineLangs = blame ? embeddedLanguages(blame.lines, language || null) : null;
  const desktopLines = useMemo(() => {
    if (!isDesktop() || !blame) return null;
    const langs = embeddedLanguages(blame.lines, language || null);
    return blame.lines.map((text, index) => ({
      key: {},
      text,
      language: (langs?.[index] ?? language) || null,
      kind: 'context',
    }));
  }, [blame, language]);
  const hunkOfLine: (BlameHunk | undefined)[] = [];
  for (const hunk of blame?.hunks ?? []) {
    for (let i = 0; i < hunk.lineCount; i++) hunkOfLine[hunk.startLine - 1 + i] = hunk;
  }
  const virtualizer = useVirtualizer({
    count: blame?.lines.length ?? 0,
    getScrollElement: () => codeScrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 24,
  });
  const blameItems = virtualizer.getVirtualItems();
  const colorEpoch = useDesktopHighlight(
    desktopLines,
    stableCharWindow(panX, viewW),
    blameItems.map((item) => item.index),
  );
  const syncScroll = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (!from || !to || syncingScroll.current || to.scrollTop === from.scrollTop) return;
    syncingScroll.current = true;
    to.scrollTop = from.scrollTop;
    syncingScroll.current = false;
  };

  const reveal = (rev: string, label: string) => {
    if (!path) return;
    void useGraph
      .getState()
      .revealCommit(path, rev)
      .then((found) => {
        if (!found) {
          toast.error(`${label} is not in the current graph`);
          return;
        }
        useUi.setState({ previewSurface: 'history' });
      });
  };
  const openCommit = (hunk: BlameHunk) => {
    if (!hunk.committed) return;
    closeBlame();
    reveal(hunk.oid, hunk.shortOid);
  };
  const rev = blame?.rev ?? target?.oid ?? null;

  return (
    <section
      className="relative flex h-full flex-col bg-transparent"
      aria-label={target ? `Blame of ${target.path}` : 'Blame'}
    >
      <PaneHeader>
        {target &&
          (rev ? (
            <Hint
              label={
                target.oid && blame?.rev && target.oid !== blame.rev
                  ? 'File is gone in that revision — last commit that still had it'
                  : `Blame at ${rev.slice(0, 7)}`
              }
            >
              <span>
                <Badge tone="info" className="font-mono">
                  at {rev.slice(0, 7)}
                </Badge>
              </span>
            </Hint>
          ) : (
            <Badge>Working copy</Badge>
          ))}
        {target && (
          <Hint label="File history">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="File history"
              onClick={() => openFileHistory(target.path)}
            >
              <History className="size-3.5" />
            </Button>
          </Hint>
        )}
        <div className="ml-auto flex items-center">
          <BackToDiffButton onBack={closeBlame} />
        </div>
      </PaneHeader>
      <PaneHeader>
        <UserRoundSearch className="size-4 shrink-0 text-muted" />
        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-xs">
          <span className="text-muted">Blame:</span>
          {target ? (
            <PathTip path={target.path} side="left" triggerClassName="min-w-0 flex-1">
              <FileLabel path={target.path} />
            </PathTip>
          ) : (
            <span className="text-muted">no file selected</span>
          )}
        </span>
      </PaneHeader>
      {empty ? (
        <PaneEmpty
          icon={<UserRoundSearch />}
          title={
            empty === 'This file has never been committed.'
              ? 'Nothing to blame'
              : 'Select a file to blame'
          }
          description={
            empty === 'This file has never been committed.'
              ? empty
              : 'Pick a file that already has commits.'
          }
        />
      ) : error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6">
          <AlertTriangle className="size-5 text-danger" aria-hidden />
          <p className="text-sm font-medium text-foreground">Could not load blame</p>
          <div className="flex w-full max-w-lg items-start gap-2 rounded-shape border border-border-subtle bg-surface-raised px-3 py-2">
            <pre className="min-w-0 flex-1 select-text whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
              {error}
            </pre>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Copy error"
              onClick={() => {
                void copyToClipboard(error, 'Copied');
              }}
            >
              <Copy className="size-3.5" />
            </Button>
          </div>
        </div>
      ) : !blame ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <Spinner />
        </div>
      ) : (
        <Group
          orientation="horizontal"
          id="angkorgit-blame-cols-v1"
          className="min-h-0 min-w-0 flex-1"
          defaultLayout={splitLayout.defaultLayout}
          onLayoutChanged={splitLayout.onLayoutChanged}
        >
          <Panel id="blame-meta" defaultSize="38%" minSize="18%" maxSize="70%" className="min-w-0">
            <div
              ref={metaScrollRef}
              className="h-full overflow-auto bg-surface font-mono text-xs"
              onScroll={() => syncScroll(metaScrollRef.current, codeScrollRef.current)}
            >
              <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
                {virtualizer.getVirtualItems().map((item) => {
                  const hunk = hunkOfLine[item.index];
                  const first = hunk?.startLine === item.index + 1;
                  const active = !!hunk && hovered === hunk.oid;
                  return (
                    <div
                      key={item.index}
                      className={cn(
                        'absolute left-0 flex w-full items-stretch',
                        first && item.index > 0 && 'border-t border-border-subtle',
                        active && 'bg-accent-5',
                      )}
                      style={{ top: item.start, height: ROW_HEIGHT }}
                      onMouseEnter={() => setHovered(hunk?.oid ?? null)}
                      onMouseLeave={() => setHovered(null)}
                      onContextMenu={(e) => {
                        if (!hunk) return;
                        e.preventDefault();
                        setMenu({ x: e.clientX, y: e.clientY, hunk });
                      }}
                    >
                      {first && hunk && (
                        <button
                          type="button"
                          data-testid="blame-hunk"
                          className="flex min-w-0 flex-1 items-center gap-2 px-2 text-left font-sans disabled:cursor-default"
                          title={hunk.committed ? hunk.summary : undefined}
                          aria-label={
                            hunk.committed ? `Open commit ${hunk.shortOid}` : 'Not committed yet'
                          }
                          disabled={!hunk.committed}
                          onClick={() => openCommit(hunk)}
                        >
                          {hunk.committed ? (
                            <Avatar name={hunk.authorName} email={hunk.authorEmail} size={16} />
                          ) : (
                            <span className="size-4 shrink-0 rounded-pill bg-accent-30" />
                          )}
                          <span
                            data-testid="author-name"
                            className={cn(
                              'min-w-0 flex-1 truncate',
                              hunk.committed ? 'text-foreground' : 'text-primary',
                            )}
                          >
                            {hunk.authorName}
                          </span>
                          {hunk.committed ? (
                            <RelativeTime
                              time={hunk.time}
                              className="w-[4.75rem] shrink-0 text-right text-faint"
                            />
                          ) : (
                            <span className="w-[4.75rem] shrink-0" />
                          )}
                          <span className="w-14 shrink-0 font-mono text-faint">
                            {hunk.committed ? hunk.shortOid : ''}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </Panel>
          <ResizeSeparator className="w-px" aria-label="Resize blame columns" />
          <Panel id="blame-code" minSize="30%" className="min-w-0">
            <div
              ref={codeScrollRef}
              className="h-full overflow-auto font-mono text-xs"
              onScroll={() => syncScroll(codeScrollRef.current, metaScrollRef.current)}
            >
              <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
                {virtualizer.getVirtualItems().map((item) => {
                  const hunk = hunkOfLine[item.index];
                  const first = hunk?.startLine === item.index + 1;
                  const active = !!hunk && hovered === hunk.oid;
                  return (
                    <div
                      key={item.index}
                      data-blame-line={item.index + 1}
                      className={cn(
                        'absolute left-0 flex w-full items-stretch whitespace-pre',
                        first && item.index > 0 && 'border-t border-border-subtle',
                        active && 'bg-accent-5',
                      )}
                      style={{ top: item.start, height: ROW_HEIGHT }}
                      onMouseEnter={() => setHovered(hunk?.oid ?? null)}
                      onMouseLeave={() => setHovered(null)}
                      onContextMenu={(e) => {
                        if (!hunk) return;
                        e.preventDefault();
                        setMenu({ x: e.clientX, y: e.clientY, hunk });
                      }}
                    >
                      <span className="w-12 shrink-0 select-none pr-2 text-right tabular-nums text-faint">
                        {item.index + 1}
                      </span>
                      <span
                        className="min-w-0 flex-1 overflow-hidden pl-2"
                        data-hl={colorEpoch}
                        dangerouslySetInnerHTML={{
                          __html: blameLineHtml(
                            blame?.lines?.[item.index] ?? '',
                            lineLangs?.[item.index] ?? language,
                            panX,
                            viewW,
                            desktopLines?.[item.index]
                              ? runsFor(desktopLines[item.index].key)
                              : undefined,
                            colorEpoch,
                          ),
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </Panel>
        </Group>
      )}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <CommitMenuLabel shortOid={menu.hunk.shortOid} summary={menu.hunk.summary} />
          <DropdownMenuItem disabled={!menu.hunk.committed} onClick={() => openCommit(menu.hunk)}>
            <GitCommitHorizontal /> Open commit {menu.hunk.shortOid}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!menu.hunk.committed}
            onClick={() => reveal(menu.hunk.oid, menu.hunk.shortOid)}
          >
            <UserRoundSearch /> Blame at this commit
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!menu.hunk.committed}
            onClick={() => reveal(`${menu.hunk.oid}^`, `${menu.hunk.shortOid}^`)}
          >
            <UserRoundSearch /> Blame before this commit
          </DropdownMenuItem>
          <CopyCommitHashItem oid={menu.hunk.oid} disabled={!menu.hunk.committed} />
        </ContextMenu>
      )}
    </section>
  );
}
