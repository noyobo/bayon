import { type BlameHunk, blameEmptyReason, type FileBlame } from '@angkorgit/core';
import {
  Badge,
  Button,
  cn,
  ContextMenu,
  DropdownMenuItem,
  Hint,
  Kbd,
  PaneEmpty,
  Spinner,
} from '@angkorgit/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  AlertTriangle,
  Copy,
  GitCommitHorizontal,
  History,
  UserRoundSearch,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Group, Panel, Separator, useDefaultLayout } from 'react-resizable-panels';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { CommitMenuLabel, CopyCommitHashItem } from '@/components/CommitMenuLabel';
import { FileTypeIcon } from '@/components/FileTypeIcon';
import { ipc } from '@/core/ipc';
import { LargeTextBlankslate } from '@/features/diff/DiffViewer';
import { isGatedLargeText, revealLargeDiff } from '@/features/diff/largeTextDiff';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { type FileViewTarget, useUi } from '@/features/ui/store';
import {
  highlightLine,
  languageOf,
  MAX_HIGHLIGHT_LENGTH,
  MONO_CHAR_W,
  windowedLineContent,
} from '@/shared/highlight';
import { RelativeTime } from '@/components/RelativeTime';
import { basename, dirname } from '@/shared/utils';

const ROW_HEIGHT = 22;

export function BlamePanel({ target }: { target: FileViewTarget | null }) {
  const path = useRepo((s) => s.repo?.path ?? '');
  const statusFile = useRepo((s) =>
    target ? (s.status?.files.find((f) => f.path === target.path) ?? undefined) : undefined,
  );
  const closeBlame = useUi((s) => s.closeBlame);
  const closeCenterDiff = useUi((s) => s.closeCenterDiff);
  const openFileHistory = useUi((s) => s.openFileHistory);
  const [blame, setBlame] = useState<FileBlame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, setRevealed] = useState(0);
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
    if (!blame || gated) return;
    const el = codeScrollRef.current;
    if (!el) return;
    const update = () => setViewW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [blame, gated]);

  useEffect(() => {
    if (!blame || gated) return;
    const el = codeScrollRef.current;
    if (!el) return;
    const maxX = MAX_HIGHLIGHT_LENGTH * MONO_CHAR_W;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const dx = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
      e.preventDefault();
      setPanX((x) => Math.min(Math.max(0, x + dx), maxX));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [blame, gated]);

  const gated = blame ? isGatedLargeText(blame.path, blame.lines) : false;
  const language = useMemo(() => (target ? languageOf(target.path) : ''), [target]);
  const hunkOfLine = useMemo(() => {
    const map: (BlameHunk | undefined)[] = [];
    for (const hunk of blame?.hunks ?? []) {
      for (let i = 0; i < hunk.lineCount; i++) map[hunk.startLine - 1 + i] = hunk;
    }
    return map;
  }, [blame]);
  const virtualizer = useVirtualizer({
    count: blame?.lines.length ?? 0,
    getScrollElement: () => codeScrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 24,
  });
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
        if (!found) toast.error(`${label} is not in the current graph`);
      });
  };
  const openCommit = (hunk: BlameHunk) => {
    if (!hunk.committed) return;
    closeBlame();
    closeCenterDiff();
    reveal(hunk.oid, hunk.shortOid);
  };
  const rev = blame?.rev ?? target?.oid ?? null;
  const dir = target ? dirname(target.path) : '';

  return (
    <section
      className="relative flex h-full flex-col bg-background"
      aria-label={target ? `Blame of ${target.path}` : 'Blame'}
    >
      {target && (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface px-3">
          {rev ? (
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
          )}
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
        </div>
      )}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface px-3">
        <UserRoundSearch className="size-4 shrink-0 text-muted" />
        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-xs">
          <span className="text-muted">Blame:</span>
          {target ? (
            <Fragment>
              <FileTypeIcon path={target.path} className="size-3.5" />
              <span className="min-w-0 truncate">
                <span className="font-medium text-foreground">{basename(target.path)}</span>
                {dir && <span className="ml-1.5 text-faint">{dir}</span>}
              </span>
            </Fragment>
          ) : (
            <span className="text-muted">no file selected</span>
          )}
        </span>
        <Hint
          label={
            <span className="flex items-center gap-1">
              Back to diff <Kbd>Esc</Kbd>
            </span>
          }
        >
          <Button variant="ghost" size="icon-sm" aria-label="Close blame" onClick={closeBlame}>
            <X className="size-4" />
          </Button>
        </Hint>
      </div>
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
      ) : gated && blame ? (
        <LargeTextBlankslate
          noun="blame"
          action="Show Blame"
          onShow={() => {
            revealLargeDiff(blame.path);
            setRevealed((n) => n + 1);
          }}
        />
      ) : error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6">
          <AlertTriangle className="size-5 text-danger" aria-hidden />
          <p className="text-sm font-medium text-foreground">Could not load blame</p>
          <div className="flex w-full max-w-lg items-start gap-2 rounded-md border border-border-subtle bg-surface-raised px-3 py-2">
            <pre className="min-w-0 flex-1 select-text whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
              {error}
            </pre>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Copy error"
              onClick={() => {
                void navigator.clipboard.writeText(error);
                toast.success('Copied');
              }}
            >
              <Copy className="size-3.5" />
            </Button>
          </div>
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
              className="h-full overflow-auto bg-surface/60 font-mono text-xs"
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
                        active && 'bg-primary/5',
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
                            <span className="size-4 shrink-0 rounded-full bg-primary/30" />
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
          <Separator
            className="group relative w-1.5 shrink-0 cursor-col-resize"
            aria-label="Resize blame columns"
          >
            <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border-subtle transition-colors group-hover:bg-primary/60 group-data-[resize-handle-state=drag]:bg-primary" />
          </Separator>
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
                        active && 'bg-primary/5',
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
                        dangerouslySetInnerHTML={{
                          __html: highlightLine(
                            windowedLineContent(blame?.lines?.[item.index] ?? '', panX, viewW),
                            language,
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
      {!empty && !error && !blame && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-10 flex items-center justify-center">
          <Spinner />
        </div>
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
